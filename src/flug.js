// Ein ganzer Linienflug: Parkposition, Funk, Zurückschieben, Rollen, Start, Reise, Landung, Rollen, Abstellen.
import {FT,NM,KT,RAD,clamp,diff} from './math.js'
import {ahead,bearing,dist,magnetic} from './geo.js'
import {PREFER,TOWER,buildRoute,ends,local,runway} from './nav.js'
import {at,locate,names,nextTurn,onRunway,pickStand,pushFree,pushLen,pushPlan,pushPose,stands,steerAlong,surface,taxiIn,taxiOut} from './boden.js'
import {bestRunway,fuelPlan,takeoff,weights} from './beladung.js'
import {buildTraffic} from './verkehr.js'
import {CHECKS,complete,run,status} from './checks.js'
import {newTurn,sentence,serve} from './abfertigung.js'
import {SCENES} from './schule.js'
export const CITY={EDDM:'München',LSZH:'Zürich',LOWS:'Salzburg',LOWI:'Innsbruck',EDNY:'Friedrichshafen',EDJA:'Memmingen',EDDS:'Stuttgart',LOWL:'Linz'}
export const city=(ap)=>CITY[ap.id||ap]||ap.name||ap
const ZIFFER=['null','eins','zwo','drei','vier','fünf','sechs','sieben','acht','neun'],SELF='Appenzell drei zwo null'
export const say=n=>[...String(n)].map(c=>ZIFFER[c]??c).join(' ')
export const rw=n=>say(n.replace(/[LRC]/,''))+(n.endsWith('L')?' links':n.endsWith('R')?' rechts':n.endsWith('C')?' Mitte':'')
export const height=ft=>ft>=6000?'Flugfläche '+say(String(Math.round(ft/100)).padStart(3,'0')):say(Math.round(ft/1000)).replace('eins','ein')+'tausend Fuß'
export const weatherText=(env,P)=>{const w=env.weather.wind;return w.kt<3?'Wind schwach':'Wind '+say(String(Math.round(magnetic(w.dir,P.pos[0])/10)*10%360||360).padStart(3,'0'))+' Grad, '+say(Math.round(w.kt))+' Knoten'+(w.gust>w.kt+4?', Böen '+say(Math.round(w.gust)):'')}
export const runwaysFor=(ap,kind,wind)=>{const pref=(PREFER[ap.id]?.[kind]||[]),all=[...pref,...(kind==='dep'?ends(ap).filter(n=>!pref.includes(n)):[])];return all.map(n=>runway(ap,n))}
export const suggest=(ap,kind,wind)=>bestRunway(runwaysFor(ap,kind),wind)

export function buildFlight(g){
 const {P,A,S,C,env,task,airports}=g,f=task.flight,apOf=id=>airports.find(a=>a.id===id),home=apOf(g.from.ap)
 const team=!!task.help?.fcu,radio=f.radio!==false
 const load=f.load||{pax:150,cargo:1500,fuel:6500},sheet={...weights(load),given:load,plan:null}
 const M=g.M={phase:f.start==='runway'?'line':'gate',seed:f.seed||7,stand:null,inStand:null,route:null,s:0,push:null,clear:{},hits:[],chk:{},rad:{log:[],pending:null,station:null,n:0},auto:false,left:false,vacated:false,phaseAt:0}
 if(f.start!=='runway'){M.stand=(f.stand&&stands(home).find(s=>s.name===f.stand))||pickStand(home,f.seed||0);if(!M.stand)M.phase='line'}
 if(M.stand){M.route=taxiOut(home,M.stand,g.from);for(let i=1;i<12&&!(M.route&&pushFree(home,M.stand,M.route));i++){const s=pickStand(home,(f.seed||0)+i),r=taxiOut(home,s,g.from);if(r&&(!M.route||pushFree(home,s,r))){M.stand=s;M.route=r}} // Schleppweg frei von Gebäuden
 if(!M.route){M.stand=null;M.phase='line'}}
 if(M.stand){M.plan=pushPlan(M.stand,M.route);M.turn=newTurn()}
 env.soft=surface(airports)
 const altn=()=>[...airports].filter(a=>a.id!==g.to?.ap).sort((a,b)=>dist(a.x,a.z,g.to.x,g.to.z)-dist(b.x,b.z,g.to.x,g.to.z))[0]
 const plan=()=>{sheet.plan=fuelPlan(A.route.len,sheet.zfw)};plan()
 const T=g.T=f.traffic===false?null:buildTraffic(g)
 const firstAlt=(()=>{ // erste Höhe: sicher über den Bergen
  let h=g.from.elevFt+4500;for(const l of A.route.legs.slice(0,-2)){if(dist(l.x,l.z,g.from.x,g.from.z)>55000)break;for(let a=0;a<360;a+=45)h=Math.max(h,env.ground(...ahead(l.x,l.z,a,4000))/FT+2500);if(l.alt)h=Math.max(h,l.alt)}
  return Math.min(A.route.cruise,Math.ceil(h/1000)*1000)
 })()
 M.first=firstAlt
 // ---- Freihalten: eigene Position, Schleppweg und Rollweg ----
 function keep(){
  const l=T?T.keep:[];for(const [s,r] of [[M.stand,M.route],[M.inStand,M.phase==='in'?M.route:null]])if(s){l.push(s.pos);if(r)for(let u=0;u<r.len;u+=25){const q=at(r,u);l.push([q.x,q.z])}}
  if(M.plan)for(let u=0;u<pushLen(M.plan);u+=12){const p=pushPose(M.stand,M.plan,u);l.push([p.x,p.z])}
  if(P.touch&&M.route)T?.sweep(M.route)
  env.world?.free?.(l)
 }
 // ---- Aufstellen ----
 g.place=()=>{
  P.load=sheet.load
  if(M.stand){
   const cold=f.start==='cold'
   P.place({x:M.stand.pos[0],z:M.stand.pos[1],hdg:M.stand.h,alt:null,gear:1,flaps:0,engines:false,fuel:load.fuel});P.parking=true
   S.reset(cold)
   if(!cold){Object.assign(S.sw,{m1:0,m2:0,apuM:1,apuS:1,apuBleed:1,beacon:0,strobe:1,seat:1});S.apu={n:100,egt:380,avail:true};P.eng.forEach(e=>Object.assign(e,{on:false,n1:0,n2:0,egt:40,ff:0}));for(let i=0;i<90;i++){P.step(1/30);S.update(1/30)}S.calls.length=0}
  }else{P.place({x:g.from.x,z:g.from.z,hdg:g.from.brg,alt:null,gear:1,flaps:1,engines:true,fuel:load.fuel});P.parking=true;P.spoilArmed=true;P.autobrake=3;S.reset(false);S.sw.land=1;S.sw.nose=2;S.sw.strobe=2}
  P.time=0;A.fcu.alt=radio?firstAlt:A.route.cruise;C.limit=radio?firstAlt:null;keep()
 }
 // ---- Bordrechner-Unterlagen ----
 env.desk={sheet,clear:radio?M.clear:null,get altn(){return g.to&&altn()?.id},get others(){return airports.filter(a=>a.id!==g.to?.ap).map(a=>({id:a.id,name:city(a),d:dist(a.x,a.z,P.pos[0],P.pos[2])})).sort((a,b)=>a.d-b.d)},
  calc:conf=>takeoff({mass:P.mass(),rwy:g.from,wind:env.weather.wind,dT:env.weather.dT||0,conf,wet:!!env.weather.wet}),
  replan(a,b){ // neues Ziel
   if(a&&a!==g.from.ap||P.touch||!apOf(b)||b===g.from.ap&&!P.air)return false
   const to=suggest(apOf(b),'arr',env.weather.wind);if(!to)return false
   const route=buildRoute({from:g.from,to,cruise:P.air?Math.max(A.fcu.alt,Math.min(A.route.cruise,16000)):undefined}),q=A.fcu.hdg;g.to=to;A.setRoute(route);plan();M.clear.land=M.clear.app=false;M.clear.desc=false
   if(P.air){const i=route.legs.findIndex((l,k)=>k&&!l.dep&&(l.star||l.rwy||l.gsFix));A.direct(Math.max(1,i));A.fcu.hdg=q;if(q!=null)A.lat='HDG'}
   return true
  }}
 // ---- Funk ----
 const wind=()=>weatherText(env,P)
 const station=()=>{const ap=['gate','push','start','taxi'].includes(M.phase)?home:P.touch||M.phase==='final'?apOf(g.to.ap):home,c=city(ap);if(P.touch&&M.vacated||['gate','push','start','taxi'].includes(M.phase))return {name:c+' Rollkontrolle',freq:'GND'};if(P.air&&P.ra>1200&&!(M.phase==='final'))return {name:(A.left<60*NM&&['descent','approach'].includes(A.phase)?city(apOf(g.to.ap))+' Anflug':c+' Radar'),freq:'RADAR'};const t=TOWER[ap.id];return {name:t?.[0]||c+' Turm',freq:t?.[1]?.toFixed(3)||'TWR'}}
 const other=n=>{const l=ends(apOf((P.touch||M.phase==='final'?g.to:g.from).ap));return l.find(x=>x!==n)||n}
 const crossing=r=>{const ap=apOf((M.phase==='in'?g.to:g.from).ap),o=[];for(let s=0;s<(r.hold??r.len);s+=15){const q=at(r,s);if(q.rwy)continue;const h=onRunway(ap,q.x,q.z,0);if(h&&!h.n.includes(M.phase==='in'?'':g.from.name)&&!o.includes(h))o.push(h)}return o.map(h=>h.n[0])}
 const via=r=>{const n=names(r);return n.length?'über '+(n.length>5?[...n.slice(0,3),...n.slice(-2)]:n).join(', '):'über das Vorfeld'}
 const CLR={ // Freigabe: Text, richtige und falsche Rückmeldung, Wirkung
  push:()=>({t:`Anlassen und Zurückschieben genehmigt, Abflugbahn ${rw(g.from.name)}, Luftdruck ${say(env.weather.qnh)}, steigen Sie zuerst auf ${height(firstAlt)}`,good:`Anlassen und Zurückschieben genehmigt, Bahn ${rw(g.from.name)}, zuerst ${height(firstAlt)}`,bad:`Zurückschieben genehmigt, Bahn ${rw(other(g.from.name))}, steigen auf ${height(A.route.cruise+2000)}`}),
  taxi:()=>{const x=crossing(M.route);return {t:`Rollen Sie zum Rollhalt Bahn ${rw(g.from.name)} ${via(M.route)}${x.length?', kreuzen Sie Bahn '+x.map(rw).join(' und '):''}`,good:`Rollen zum Rollhalt Bahn ${rw(g.from.name)} ${via(M.route)}`,bad:`Rollen auf die Bahn ${rw(g.from.name)} und starten`}},
  takeoff:()=>({t:`${wind()}, Bahn ${rw(g.from.name)}, Start frei`,good:`Start frei, Bahn ${rw(g.from.name)}`,bad:`Verstanden, wir warten vor Bahn ${rw(g.from.name)}`}),
  climb:()=>({t:`${city(home)} Radar, identifiziert. Steigen Sie auf ${height(A.route.cruise)}`,good:`Steigen auf ${height(A.route.cruise)}`,bad:`Steigen auf ${height(A.route.cruise-3000)}`}),
  desc:()=>({t:`Sinken Sie auf ${height(low())}, Luftdruck ${say(env.weather.qnh)}`,good:`Sinken auf ${height(low())}, Luftdruck ${say(env.weather.qnh)}`,bad:`Sinken auf ${height(Math.max(2000,low()-2000))}`}),
  app:()=>({t:`Frei zum ${g.to.ils?'ILS-Anflug':'Anflug'} Bahn ${rw(g.to.name)}. Melden Sie sich dann beim Turm`,good:`Frei zum Anflug Bahn ${rw(g.to.name)}`,bad:`Frei zum Anflug Bahn ${rw(other(g.to.name))}`}),
  land:()=>({t:`${wind()}, Bahn ${rw(g.to.name)}, Landung frei`,good:`Landung frei, Bahn ${rw(g.to.name)}`,bad:`Landung frei, Bahn ${rw(other(g.to.name))}`}),
  stand:()=>{const x=crossing(M.route);return {t:`Willkommen in ${city(apOf(g.to.ap))}. Rollen Sie zur Parkposition ${M.inStand.name} ${via(M.route)}${x.length?', kreuzen Sie Bahn '+x.map(rw).join(' und '):''}`,good:`Rollen zur Position ${M.inStand.name} ${via(M.route)}`,bad:'Wir rollen zur nächsten freien Position'}},
  level:()=>({t:`Genehmigt. Neue Reiseflughöhe ${height(M.want)}`,good:`Neue Höhe ${height(M.want)}`,bad:`Neue Höhe ${height(M.want-3000)}`}),
  mayday:()=>({t:`Notfall verstanden. Alle anderen Flugzeuge weichen aus. Alle Bahnen sind für Sie frei, Feuerwehr steht bereit`,good:'Danke. Wir melden uns',bad:'War nur ein Versehen'})
 }
 const low=()=>{const l=A.route.legs.filter(l=>l.star).at(-1)?.alt;return l??5000}
 const R=M.rad,last=(who,t)=>{R.last={who,t,at:P.time,n:++R.n};R.log.push({who,t,at:g.t,n:R.n,p:P.time});if(R.log.length>14)R.log.shift()}
 function ask(id){R.pending={id,at:g.t,...CLR[id](),flip:(R.n*7+3)%2,tries:0};R.station=station();last(R.station.name,SELF+', '+R.pending.t+'.')}
 function grant(id){
  M.clear[id]=true;if(id==='climb'||id==='desc'||id==='level'){const h=id==='climb'?A.route.cruise:id==='desc'?low():M.want;M.clear.alt=h;if(id==='level'){A.route.cruise=h}C.limit=h;if(team&&P.air&&id!=='desc'){A.fcu.alt=h;A.pushAlt()}}
  if(id==='push')M.clear.alt=firstAlt
  if(id==='mayday')M.clear.land=true
 }
 function pick(i){
  const o=options()[i];if(!o)return
  if(R.pending){
   const p=R.pending;if(o.say){last('Du',o.k+', '+SELF+'.');R.quiet=g.t+1.2}
   if(o.ok){R.pending=null;grant(p.id)}
   else if(o.repeat){p.at=g.t;p.tries++;last(R.station.name,SELF+', ich wiederhole: '+p.t+'.')}
   else{M.hits.push('Freigabe falsch wiederholt');p.at=g.t;last(R.station.name,SELF+', negativ! '+p.t+'. Bitte richtig wiederholen.')}
  }else o.run()
 }
 const request=(k,id,busy)=>({k,run(){R.station=station();last('Du',R.station.name+', '+SELF+', '+k+'.');const b=busy?.();if(b){R.later={id,at:g.t+12};last(R.station.name,SELF+', '+b+'.')}else R.soon={id,at:g.t+3.5}}})
 const running=()=>P.eng[0].on&&P.eng[1].on
 function options(){
  if(R.pending){const p=R.pending,l=[{k:p.good,ok:1,say:1},{k:p.bad,say:1}];if(p.flip)l.reverse();return [...l,{k:'Bitte wiederholen',repeat:1}]}
  if(R.soon||R.later)return []
  const o=[]
  if(!radio)return o
  if(M.phase==='gate'&&M.turn.done&&!M.clear.push&&S.elec.dc)o.push(request('Position '+M.stand.name+', erbitten Anlassen und Zurückschieben','push'))
  if(M.stand&&['start','taxi'].includes(M.phase)&&!M.clear.taxi&&running())o.push(request('erbitten Rollen','taxi'))
  if((M.phase==='hold'||M.phase==='line'||M.phase==='taxi'&&M.route.hold-M.s<180)&&!M.clear.takeoff)o.push(request('Rollhalt Bahn '+rw(g.from.name)+', abflugbereit','takeoff',blocked))
  if(P.touch&&P.onGround&&M.vacated&&M.inStand&&!M.clear.stand)o.push(request('Bahn '+rw(g.to.name)+' verlassen, erbitten Rollen','stand'))
  if(P.air&&A.phase==='cruise'&&M.clear.climb&&!M.clear.desc&&A.tod>30*NM)for(const d of [2000,-2000]){const h=A.route.cruise+d;if(h>=12000&&h<=37000)o.push({k:'Erbitten '+height(h),run(){M.want=h;last('Du',SELF+', erbitten '+height(h)+'.');R.soon={id:'level',at:g.t+4}}})}
  if(P.air&&S.warn.some(w=>w.lvl===3)&&!M.clear.mayday)o.push({k:'Mayday, Mayday, Mayday! Wir haben einen Notfall',run(){last('Du','Mayday, Mayday, Mayday! '+SELF+'.');R.soon={id:'mayday',at:g.t+2}}})
  if(P.touch&&P.onGround&&P.gs<3)o.push({k:'Flug hier beenden',run:()=>done('Der Flug endet hier auf dem Flugplatz.')})
  return o
 }
 const blocked=()=>{if(P.touch)return;const o=T?.busy(g.from,7400);return o&&(o.st==='final'?'warten Sie, '+o.name+' landet noch vor Ihnen':'warten Sie, '+o.name+' ist noch auf der Bahn')}
 env.desk.funk={now:station,on:radio,get last(){return R.last},get station(){return R.station||station()},options,pick,get log(){return R.log}}
 g.funk=env.desk.funk
 function funk(dt){
  // Durchgestartet oder viel zu hoch über der Bahn: der Turm führt zu einem neuen Anflug
  if(M.phase==='final'&&P.air&&!P.touch&&A.rwy&&A.route){
   const l=local(g.to,...[P.pos[0],P.pos[2]]),over=l.along>-600&&P.ra>600&&Math.abs(l.right)<4000&&A.phase!=='goaround',away=A.phase==='climb'
   if(over||away){
    A.app=A.landMode=false;A.latArm=null;A.vertArm=[];A.fcu.hdg=null;A.around();const h=Math.max(A.route.legs.find(q=>q.star&&q.alt)?.alt||5000,Math.ceil(g.to.elevFt/1000)*1000+3000)
    A.fcu.alt=h;A.pullAlt();M.arounds=(M.arounds||0)+1;M.told=false;M.clear.app=M.clear.land=!radio;R.pending=R.soon=R.later=null;C.limit=null;go('air');R.station=station()
    last(R.station.name,SELF+(away?', Durchstarten verstanden':', Sie sind zu hoch, brechen Sie den Anflug ab')+'. Fliegen Sie auf '+height(h)+' zum Gegenanflug für einen neuen Anflug.')
   }
  }
  if(!radio){for(const k of ['push','taxi','takeoff','climb','desc','app','land','stand'])M.clear[k]=true;C.limit=null;return}
  if(R.soon&&g.t>R.soon.at){const {id}=R.soon;R.soon=null;ask(id)}
  if(R.later&&g.t>R.later.at){if(blocked())R.later.at=g.t+4;else{const {id}=R.later;R.later=null;ask(id)}}
  const p=R.pending
  if(p&&g.t-p.at>(team?11:28)){if(team)pick(options().findIndex(o=>o.ok));else{p.at=g.t;p.tries++;last(R.station.name,SELF+', '+city(home)+' ruft Sie. '+p.t+'.')}}
  if(!p&&!R.soon&&P.air&&!P.touch){
   if(M.left&&!M.clear.climb&&P.ra>1300)ask('climb')
   else if(M.clear.climb&&!M.clear.desc&&A.phase==='cruise'&&A.tod<14*NM||!M.clear.desc&&M.left&&A.left<45*NM&&!['climb','takeoff'].includes(A.phase)||!M.clear.desc&&A.phase==='descent')ask('desc')
   else if(M.clear.desc&&!M.clear.app&&A.left<24*NM)ask('app')
   else if((M.clear.app||P.ra<2500&&A.left<8*NM)&&!M.clear.land&&A.left<8*NM&&P.vs<200){
    const o=T?.busy(g.to,1e5,false);M.phase='final'
    if(!o||A.left<1.4*NM)ask('land');else if(!M.told){M.told=true;R.station=station();last(R.station.name,SELF+', setzen Sie den Anflug fort. '+o.name+' ist vor Ihnen.')}
   }
  }
  // Prüfen, ob Freigaben eingehalten werden
  const hit=(k,t,call)=>{if(M['h'+k])return;M['h'+k]=true;M.hits.push(t);R.station=station();last(R.station.name,SELF+', '+call)}
  if(!M.clear.takeoff&&!P.touch&&P.onGround){
   if(P.gs>45&&onRunway(home,P.pos[0],P.pos[2]))hit('to','Ohne Startfreigabe losgerollt','halten Sie sofort an! Sie haben keine Startfreigabe.')
   else if(M.route&&M.phase!=='line'&&M.s>M.route.hold+45&&onRunway(home,P.pos[0],P.pos[2]))hit('rwy','Ohne Freigabe auf die Bahn gerollt','Achtung, Sie sind ohne Freigabe auf der Bahn!')
  }
  if(M.stand&&!M.clear.taxi&&M.phase==='start'&&P.gs>6&&!P.towed)hit('taxi','Ohne Rollfreigabe gerollt','Sie haben noch keine Rollfreigabe. Bitte anhalten.')
  if(P.air&&M.clear.alt&&!M.clear.desc&&A.indicated()>M.clear.alt+350&&P.vs>200)hit('alt'+M.clear.alt,'Freigegebene Höhe überschritten','prüfen Sie Ihre Höhe. Freigegeben ist '+height(M.clear.alt)+'.')
  if(P.touch&&!M.clear.land)hit('land','Ohne Landefreigabe gelandet','Sie sind ohne Freigabe gelandet. Bitte melden Sie sich beim nächsten Mal.')
 }
 // ---- Boden ----
 const go=p=>{if(M.phase!==p){if(g.D)g.D.nd.range=p==='air'?20:p==='final'?10:p==='in'?10:g.D.nd.range;M.phase=p;M.phaseAt=g.t}}
 function done(reason){
  const used=Math.round((P.fuel0-P.fuel)/10)*10,min=Math.round(g.t/60),h=[...new Set(M.hits)]
  g.finish('Flug beendet',`${reason} ${city(apOf(g.from.ap))} nach ${P.touch&&g.to?city(apOf(g.to.ap)):'unterwegs'}, ${min} Minuten, ${used} kg Treibstoff.`+(radio?h.length?' Aufgefallen: '+h.join('. ')+'.':' Alle Freigaben eingehalten.':''),true)
 }
 const stopAt=()=>M.phase==='in'?M.clear.stand||!M.vacated?M.route.len:(M.gap??=M.s+30):M.clear.takeoff?M.route.len-15:M.clear.taxi?M.route.hold:0
 const holdOn=()=>stopAt()-M.s<5||T&&T.ahead(M.route,M.s)<70
 function groundwork(dt){
  serve(g,dt)
  if(P.parking)M.chock=0
  if(M.phase==='gate'&&!P.parking&&!M.turn.done)P.brakes.fill(1) // Bremsklötze halten das Flugzeug
  if(M.phase==='gate'&&!P.parking&&!M.turn.done&&!M.chock){M.chock=1;C.said={t:'Noch nicht, die Türen sind offen. Wir warten, bis alle eingestiegen sind.',at:P.time}}
  if(M.phase==='gate'&&M.clear.push&&!P.parking&&M.turn.done){go('push');M.push=0;M.v=0}
  if(M.phase==='push'){
   const total=pushLen(M.plan),goal=P.parking||M.push>=total?0:Math.min(1.4,.25+M.push*.1,.2+(total-M.push)*.25);M.v+=clamp(goal-M.v,-.6*dt,.35*dt)
   if(!P.brakes.some(b=>b>.3)){const a=pushPose(M.stand,M.plan,M.push),b=pushPose(M.stand,M.plan,M.push+=M.v*dt);P.towed={v:-M.v,w:diff(b.h,a.h)*RAD/dt};if(M.v<.01)P.towed={v:0,w:0};P.tiller=0
    const e=[P.pos[0]-a.x,P.pos[2]-a.z];if(Math.hypot(...e)<4){P.pos[0]-=e[0]*dt;P.pos[2]-=e[1]*dt}}else P.towed={v:0,w:0}
   if(M.push>=total-2&&M.v<.03||M.push>=total-.05){P.towed={v:0,w:0};if(P.parking){P.towed=null;go('start')}else if(!M.tug){M.tug=1;C.said={t:'Zurückschieben beendet. Parkbremse setzen, der Schlepper hängt ab.',at:P.time}}}
  }
  if(M.phase==='start'&&M.clear.taxi)go('taxi')
  if(M.route&&!M.left&&['start','taxi','hold'].includes(M.phase)){
   const q=locate(M.route,P.pos[0],P.pos[2],M.s);M.s=q.d<40?q.s:M.s;M.offset=q.d
   if(M.phase==='taxi'&&M.route.hold-M.s<14&&P.gs<8)go('hold')
   if((M.phase==='hold'||M.phase==='taxi')&&M.s>M.route.hold+40)go('line')
  }
  if(M.phase==='line'&&M.route&&!P.air&&!P.touch){const q=locate(M.route,P.pos[0],P.pos[2],M.s);if(q.d<40)M.s=q.s;M.offset=q.d}
  if(P.air&&!P.touch&&P.ra>50&&!M.left){M.left=true;M.auto=false;go('air')}
  // Nach der Landung
  if(P.touch&&P.onGround&&g.to){
   const ap=airports.find(a=>dist(a.x,a.z,P.pos[0],P.pos[2])<6000)
   if(!ap)return
   const strip=onRunway(ap,P.pos[0],P.pos[2],4)
   if(M.phase==='air'||M.phase==='final'){go('in');M.route=null;M.s=0}
   if(M.phase==='in'&&ap.id===g.to.ap){
    if(!M.inStand)M.inStand=pickStand(ap,f.seed||1,[P.pos[0],P.pos[2]])
    const lost=M.route&&M.offset>45&&P.gs>2&&P.gs<30&&g.t>(M.again||0)
    if(M.inStand&&(!M.route&&P.gs<48||lost)){
     const way=s=>taxiIn(ap,P.pos[0],P.pos[2],P.hdg,g.to,s);M.route=way(M.inStand)
     if(!M.clear.stand||!radio)for(let i=1;i<12&&M.route&&T?.taken(M.route,M.inStand);i++){const s=pickStand(ap,(f.seed||1)+i,M.touchAt||[P.pos[0],P.pos[2]]),q=way(s);if(q&&!T.taken(q,s)){M.inStand=s;M.route=q}}
     M.s=0;M.offset=0;M.again=g.t+8;keep();g.newRoute?.()}
    if(M.route){const q=locate(M.route,P.pos[0],P.pos[2],M.s);if(q.d<45)M.s=q.s;M.offset=q.d}
    if(!strip&&P.gs<40&&!M.vacated&&!onRunway(ap,P.pos[0],P.pos[2],22)){M.vacated=true;if(radio){R.station=station();last(R.station.name,SELF+', willkommen am Boden. Melden Sie sich zum Rollen.')}}
   }
   if(P.gs<.5&&P.parking&&!P.eng[0].on&&!P.eng[1].on&&!strip&&complete(g,'parking')&&!g.result)M.parked=(M.parked||0)+dt;else M.parked=0
   const atStand=M.inStand&&dist(...M.inStand.pos,P.pos[0],P.pos[2])<8
   if(atStand&&P.gs<.5&&P.parking&&!P.eng[0].on&&!P.eng[1].on){if(!M.docked)C.said={t:'Triebwerke sind aus. Fluggastbrücke oder Treppe kommt, dann dürfen alle aussteigen.',at:P.time};M.docked=(M.docked||0)+dt}
   if(M.parked>2&&(!atStand||M.docked>22))done(M.inStand&&dist(...M.inStand.pos,P.pos[0],P.pos[2])<8?'Du stehst auf deiner Parkposition '+M.inStand.name+'.':'Du hast sicher abgestellt.')
  }
  // Copilot rollt
  if(M.auto){
   if(P.parking&&M.waits){if(!holdOn())P.parking=M.waits=false}
   else if(!M.route||P.parking||!P.onGround||P.towed||!running()||P.gs>45&&!P.touch)M.auto=false
   else{
    const stop=stopAt(),gap=T?T.ahead(M.route,M.s):1e9,mem=M.mem??={}
    if(P.touch&&P.gs>35){P.brakes.fill(.35)}
    else if(!steerAlong(P,M.route,M.s,Math.min(stop,M.s+Math.max(0,gap-45)),dt,mem)){}
    else if(stop<M.route.len-16||M.s<stop-4){P.parking=M.waits=true;P.brakes.fill(0)}
    else{M.auto=false;P.lever=[0,0];P.tiller=0;if(M.phase==='in'){P.parking=true;P.brakes.fill(0)}else P.brakes.fill(.6)}
   }
  }
 }
 g.taxiHelp=()=>{if(!M.route||!P.onGround)return;M.auto=!M.auto;M.waits=false;if(M.auto)P.parking=false;C.said={t:M.auto?'Ich rolle für dich. Lenken oder Bremsen übernimmt wieder du.':'Du hast die Steuerung am Boden.',at:P.time}}
 g.turnInfo=()=>{ // Rollhilfe als Satz
  if(M.phase==='gate')return sentence(M,load)
  if(!M.route||!P.onGround||P.towed||!['start','taxi','hold','line','in'].includes(M.phase))return null
  if(M.phase==='in'&&!M.clear.stand&&M.vacated)return null
  const to=M.phase==='in'?M.route.len:M.route.hold,left=to-M.s,q=nextTurn(M.route,M.s),m=d=>d>95?Math.round(d/50)*50:Math.round(d/10)*10
  if(M.offset>18)return 'Du bist '+Math.round(M.offset)+' m neben der Rollstrecke. Folge der grünen Linie auf der Karte.'
  if(left>0&&left<q.in)return M.phase==='in'?'Noch '+m(left)+' m bis zur Parkposition '+M.inStand.name:'Noch '+m(left)+' m bis zum Rollhalt'
  if(M.phase!=='in'&&left<=0)return 'Auf die Bahn '+g.from.name+' einbiegen und auf der Mittellinie ausrichten'
  return q.in<12?(q.turn<0?'Jetzt links':'Jetzt rechts')+(q.name?' auf '+q.name:''):'In '+m(q.in)+' m '+(q.turn<0?'links':'rechts')+(q.name?' auf '+q.name:'')
 }
 // Auf Wunsch eine unangekündigte Panne nach dem Start
 if(f.faults){M.seed=(M.seed*48271)%2147483647;const kinds=['gen1','cargo2','elac1','fac1','sec2','out2','cargo1'];M.fault={id:kinds[M.seed%kinds.length],at:120+M.seed%780}}
 const trouble=()=>{const q=M.fault;if(!q||!P.air||P.ra<1500||(M.airAt??=g.t)+q.at>g.t)return;M.fault=null;if(q.id==='out2')S.fail1('eng2');else S.fail[q.id]=1}
 g.missionTick=dt=>{trouble();funk(dt);groundwork(dt);T?.update(dt);if(S.cfgTest!=null&&P.time-S.cfgTest<1)g.flags.config=1}
 // ---- Schritte der Anleitung ----
 const first=()=>{const i=options().findIndex(o=>!o.repeat&&!/beenden|Erbitten Flug|Mayday/.test(o.k));return i}
 const answer=()=>{if(R.pending)pick(options().findIndex(o=>o.ok));else{const i=first();if(i>=0)pick(i)}}
 const roll=()=>P.parking?'parking':P.gs<2?'thrust':'nd' // erst losrollen, dann der grünen Linie auf der Karte folgen
 const talk=(t,ok)=>({t,k:'Tasten 8, 9 und 0 oder im Funkfenster antippen',ok,do:answer,zeig:()=>'@funk',funk:1,min:.5})
 const check=(id,t='')=>({t:(t?t+' ':'')+'Checkliste „'+CHECKS[id].t+'“ durchgehen.',k:'Jeder offene Punkt lässt sich im Fenster „Checkliste“ antippen',ok:()=>complete(g,id),do:()=>run(g,id),zeig:()=>status(g,id).find(x=>!x.done)?.c,check:id,min:.5})
 const cold=SCENES.find(s=>s.id==='s13').steps,steps=[]
 if(M.stand){
  if(f.start==='cold')steps.push(...cold.slice(0,9).filter(q=>q.c!=='beacon'))
  steps.push({t:'Trage im Bordrechner Gewicht und Startdaten ein: INIT, dann PERF. Die Zeilentaste ohne Eingabe übernimmt den Vorschlag.',zeig:()=>g.mcdu.next()||'mcdu',k:'„Zeig mir“ führt dich Taste für Taste',ok:()=>g.mcdu.ready().init&&g.mcdu.ready().perf,do:()=>g.mcdu.fill(),min:.5})
  steps.push(check('cockpit'))
  steps.push({t:'Warte, bis alle eingestiegen sind und Gepäck und Treibstoff an Bord sind. Mit C siehst du von aussen zu.',k:'„Copilot, mach das“ geht schneller',ok:()=>M.turn.done,do:()=>{M.turn.fast=true},zeig:()=>'@aussen',min:.5})
  if(radio)steps.push(talk('Bitte die Rollkontrolle um das Zurückschieben und bestätige die Freigabe.',()=>M.clear.push))
  steps.push({t:'Parkbremse lösen. Der Schlepper schiebt dich zurück. Am Ende die Parkbremse wieder setzen.',c:'parking',k:'Taste P',ok:()=>M.phase!=='gate'&&M.phase!=='push',do:()=>{if(M.phase==='gate')P.parking=false;else if(M.push>=pushLen(M.plan)-.1)P.parking=true}})
  steps.push(...cold.slice(9,12),check('after'))
  if(radio)steps.push(talk('Bitte um die Rollfreigabe und bestätige den Weg.',()=>M.clear.taxi))
  steps.push({t:'Rolle zum Rollhalt vor Bahn '+g.from.name+'. Wenig Schub, höchstens 20 Knoten, in Kurven 10. Die grüne Linie auf der Karte zeigt den Weg.',k:'Q und E lenken, W Schub, B bremsen',zeig:roll,ok:()=>M.phase==='hold'||M.phase==='line'||M.route.hold-M.s<60,do:()=>{if(!M.auto)g.taxiHelp()},w:'vorn'})
  steps.push(check('takeoff'))
 }
 if(radio)steps.push(talk('Melde dem Turm, dass du abflugbereit bist, und warte auf die Startfreigabe.',()=>M.clear.takeoff))
 if(M.stand)steps.push({t:'Rolle auf die Bahn und richte die Nase auf die Mittellinie aus.',k:'Q und E lenken',zeig:roll,ok:()=>onRunway(home,P.pos[0],P.pos[2],-8)&&Math.abs(diff(P.hdg,g.from.brg))<4&&!M.auto,do:()=>{if(!M.auto)g.taxiHelp()},w:'vorn'})
 const detent=()=>P.flex?.925:.96
 steps.push({t:'Parkbremse lösen und Startschub setzen: FLX, wenn eine FLEX-Temperatur eingetragen ist, sonst ganz nach vorn (TOGA). Mit den Pedalen auf der Mitte bleiben.',k:'P, dann W halten',zeig:()=>P.parking?'parking':'thrust',ok:()=>!P.parking&&P.lever[0]>detent()},
  {t:'Bei VR vorsichtig ziehen und die Nase auf etwa 12 bis 15 Grad anheben.',zeig:()=>'stick',k:'Pfeil nach unten',ok:()=>P.air&&P.ra>400},
  {t:'Mit AP 1 folgst du dem Flugplan. Ab 1.500 Fuß über Grund Schub auf CL zurücknehmen.',zeig:()=>A.ap&&P.ra>1500?'thrust':'ap1',ok:()=>P.ra>1500&&P.lever[0]<=.9},check('climb'),
  {t:'Reiseflug. Beobachte Karte, Treibstoff und Funk. Mit + läuft die Zeit schneller.',zeig:()=>'nd',ok:()=>P.touch||A.left<24*NM&&A.phase!=='climb'},check('approach'),
  {t:'Anflug. Klappen und Fahrwerk rechtzeitig ausfahren und die Landefreigabe bestätigen.',zeig:()=>P.flapLever<2?'flaps':!P.gearLever?'gear':P.flapLever<3?'flaps':'@funk',ok:()=>P.touch||P.gear===1&&P.flapLever>=3},check('landing'),
  {t:'Landen. Danach Umkehrschub und bremsen, bis du Rollgeschwindigkeit hast.',zeig:()=>'thrust',k:'S bis Leerlauf, dann R',ok:()=>P.touch&&P.onGround&&P.gs<35},
  {t:'Rolle bei der nächsten Abzweigung von der Bahn.',k:'Q und E lenken',zeig:roll,ok:()=>M.vacated,do:()=>{if(!M.auto)g.taxiHelp()},w:'vorn'})
 if(radio)steps.push(talk('Melde dich bei der Rollkontrolle und bestätige den Weg zur Parkposition.',()=>M.clear.stand))
 steps.push(check('vacate'),{t:'Rolle zu deiner Parkposition und halte auf dem Punkt an.',k:'Q und E lenken, B bremsen',zeig:roll,ok:()=>M.inStand&&dist(...M.inStand.pos,P.pos[0],P.pos[2])<8&&P.gs<1,do:()=>{if(!M.auto)g.taxiHelp()},w:'vorn'},check('parking'))
 g.task={...task,steps};g.original=task
 g.checkId=()=>g.current()?.check||(!P.air?P.touch?M.vacated?M.clear.stand&&M.route&&M.route.len-M.s<40?'parking':'vacate':'vacate':!running()?'cockpit':M.phase==='hold'||M.phase==='line'?'takeoff':'after':A.phase==='approach'?'landing':A.phase==='descent'?'approach':'climb')
 g.restoreMission=()=>keep()
 void bearing;void KT
 return M
}
