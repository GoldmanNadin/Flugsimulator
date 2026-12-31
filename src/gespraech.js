// Gespräche: jederzeit die Lotsen oder die Kabine rufen, selbst angerufen werden, Essen und Trinken im Cockpit.
// Der ganze Zustand liegt in g.flags.talk und enthält nur Daten. So stimmt er auch nach „30 s zurück“.
import {FT,diff} from './math.js'
import {bearing,dist} from './geo.js'
import {CITY,city,height,rw,say,weatherText} from './flug.js'
import {CREW} from './sprache.js'
const SELF='Appenzell drei zwo null',COOK=70,DRINK=35 // Zeit bis zum Servieren in s
export const FOOD={huhn:'Hühnchen mit Reis',spatz:'Käsespätzle'},DRINKS={kaffee:'Kaffee',wasser:'Wasser'}
export function buildTalk(g){
 const {P,A,S,env,airports}=g
 const s=()=>g.flags.talk??={queue:[],ring:null,menu:null,orders:[],tray:{food:null,eaten:0,drink:null,drunk:0,at:-99},jobs:[],once:{},next:20,rad:{log:[],n:0,last:null},n:0}
 const rad=()=>g.M?g.M.rad:s().rad
 function last(who,t,inside){const R=rad();R.last={who,t,at:P.time,n:++R.n,inside};R.log.push({who,t,at:g.t,n:R.n,p:P.time,inside});if(R.log.length>14)R.log.shift()}
 const later=(sec,who,t,inside,then)=>s().queue.push({at:g.t+sec,who,t,inside,then:then||null})
 // ---- Lage ----
 const near=()=>[...airports].sort((a,b)=>dist(a.x,a.z,P.pos[0],P.pos[2])-dist(b.x,b.z,P.pos[0],P.pos[2]))[0]
 const station=()=>g.funk?.now()||{name:(CITY[near().id]||near().id)+(P.onGround||P.ra<1500?' Turm':' Radar')}
 const climbing=()=>['takeoff','goaround'].includes(A.phase)||A.phase==='climb'&&P.alt<10000
 const landing=()=>P.air&&(A.phase==='approach'||A.phase==='descent'&&P.alt<10000)
 // Unter 10.000 Fuß, beim Rollen und bei Alarm sitzt die Crew angeschnallt.
 const seated=()=>P.air?climbing()||landing()||alarm():P.gs>2||P.towed||['push','start','taxi','hold','line'].includes(g.M?.phase)
 const alarm=()=>S.warn.some(w=>w.lvl===3)
 const free=()=>{const R=rad();return !R.pending&&!R.soon&&!R.later&&!s().ring&&!s().queue.length&&g.t-(R.log.at(-1)?.at??-99)>14}
 const shaky=()=>(env.weather.turb||0)>.9
 // Nächstes Flugzeug in der Luft: wo ist es von uns aus?
 function traffic(max=26000){
  let best=null;for(const o of env.traffic?.list||[]){if(o.ground||o.st==='off'||!o.pos||o.pos[1]<-1000||o.pos[1]>14000)continue;const d=dist(o.pos[0],o.pos[2],P.pos[0],P.pos[2]);if(d<max&&d>300&&(!best||d<best.d))best={o,d}}
  if(!best)return null
  const a=diff(bearing(P.pos[0],P.pos[2],best.o.pos[0],best.o.pos[2]),P.hdg),h=(best.o.pos[1]-P.pos[1])/FT
  return 'Verkehr '+(Math.abs(a)<40?'vor':Math.abs(a)>140?'hinter':a<0?'links von':'rechts von')+' Ihnen, '+say(Math.max(1,Math.round(best.d/1000)))+' Kilometer, '+(h>300?'etwas höher':h<-300?'etwas tiefer':'auf gleicher Höhe')
 }
 // Abkürzung nur, wenn der gerade Weg sicher über allen Bergen liegt
 function shortcut(){
  const l=A.route?.legs,q=l?.[A.i+1];if(!P.air||A.phase!=='cruise'||!q||q.rwy||q.gsFix)return null
  for(let i=0;i<=40;i++){const k=i/40;if(env.ground(P.pos[0]+(q.x-P.pos[0])*k,P.pos[2]+(q.z-P.pos[2])*k)>P.pos[1]-600)return null}
  return A.i+1
 }
 const others=()=>g.M&&P.air&&g.M.phase==='air'&&!g.M.clear.app&&!climbing()?env.desk.others.filter(a=>a.id!==g.to?.ap).slice(0,4):[]
 // ---- Lotsen rufen ----
 function radio(text,answer,then){
  const n=station().name;if(g.M)g.M.rad.station=null
  last('Du',n+', '+SELF+', '+text+(/[!?]$/.test(text)?'':'.'))
  const a=typeof answer==='function'?answer():answer;later(3.5,n,SELF+', '+a+(/[!?]$/.test(a)?'':'.'),false,then||null)
 }
 const run={
  direct(){const i=shortcut();if(i)A.direct(i)},
  prior(){if(g.M)g.M.clear.prio=true},
  mayday(){if(g.M)g.M.rad.soon={id:'mayday',at:g.t+.1}},
  seat(){S.sw.seat=1},
  cabin(){s().once.landing=1;s().jobs.push({at:g.t+45,id:'bereit'})},
  better(){s().jobs.push({at:g.t+240,id:'besser'})}
 }
 const talkTo=()=>{
  const R=rad(),o=[],add=(k,fn)=>o.push({k,run:fn}),heard=[...R.log].reverse().find(m=>!m.inside&&m.who!=='Du'&&!/hören Sie mich|ich wiederhole/.test(m.t))
  if(heard)add('Bitte wiederholen',()=>radio('bitte wiederholen','ich wiederhole: '+heard.t.replace(SELF+', ','').replace(/[.]$/,'')))
  add('Wetter und Wind',()=>radio('erbitten Wetter',()=>weatherText(env,P)+', Luftdruck '+say(env.weather.qnh)))
  const land=g.to&&(P.air||g.M?.phase==='in')
  if(g.to||g.from)add('Welche Bahn?',()=>radio('welche Bahn bekommen wir?',()=>'Erwarten Sie Bahn '+rw((land?g.to:g.from||g.to).name)))
  add('Verkehr in der Nähe?',()=>radio('haben wir Verkehr in der Nähe?',()=>traffic()||'kein Verkehr in Ihrer Nähe'))
  if(P.air&&A.route){
   add('Direkter Weg',()=>{const ok=shortcut();radio('erbitten den direkten Weg',ok?'Genehmigt. Fliegen Sie direkt zum nächsten Wegpunkt':'das geht gerade nicht. Bitte bleiben Sie auf Ihrem Weg',ok&&'direct')})
   if(others().length)o.push({k:'Anderer Flughafen …',menu:'umleiten'})
  }
  if(P.air&&!(g.M?.clear.prio||s().once.prio))add('Kranker Fluggast',()=>{s().once.prio=1;radio('wir haben einen kranken Fluggast und erbitten Vorrang','verstanden. Sie haben Vorrang, der Rettungswagen steht bereit','prior')})
  if(P.air&&!g.M?.clear.mayday)o.push({k:'Notfall: Mayday',run(){
   last('Du','Mayday, Mayday, Mayday! '+SELF+'.');if(g.funk?.on)later(2,null,null,false,'mayday');else later(2.5,station().name,SELF+', Notfall verstanden. Alle anderen Flugzeuge weichen aus. Alle Bahnen sind für Sie frei, Feuerwehr steht bereit.')}})
  add('Funkprobe',()=>radio('Funkprobe','ich höre Sie laut und deutlich'))
  add('Danke sagen',()=>radio('vielen Dank für die Hilfe','gern geschehen. Guten Flug!'))
  return o
 }
 const divert=()=>others().map(a=>({k:a.name+' · '+Math.round(a.d/1000)+' km',run(){
  const ok=env.desk.replan(null,a.id)
  radio('erbitten Umleitung nach '+a.name,()=>ok?'Genehmigt. Neues Ziel '+a.name+'. Erwarten Sie Bahn '+rw(g.to.name):'das geht gerade nicht. Bitte bleiben Sie auf Ihrem Weg')
 }}))
 // ---- Kabine rufen ----
 const cabin=(text,id,then)=>{last('Du',text,true);later(1.6,'Kabine',CREW[id],true,then||null)}
 function order(what,text){
  const q=s(),t=q.tray,k=FOOD[what]?'food':'drink',busy=q.orders.some(o=>(FOOD[o.what]?'food':'drink')===k)
  const no=seated()?'nein':busy?'unterwegs':t[k]&&t[k==='food'?'eaten':'drunk']<1?'voll':null
  cabin(text,no||'gern');if(!no)q.orders.push({what,at:g.t+(k==='food'?COOK:DRINK)})
 }
 const crewMenu=()=>{
  const o=[{k:'Kaffee bestellen',run:()=>order('kaffee','Hallo Kabine, einen Kaffee bitte!')},{k:'Essen bestellen …',menu:'essen'},{k:'Wasser bestellen',run:()=>order('wasser','Hallo Kabine, ein Glas Wasser bitte!')},
   {k:'Wie geht es den Fluggästen?',run:()=>cabin('Hallo Kabine, wie geht es den Fluggästen?',P.air?'gut':'boden')},{k:'Alle anschnallen',run(){run.seat();cabin('Hallo Kabine, bitte alle anschnallen!','hin')}}]
  if(P.air&&!climbing()&&!landing()&&!s().once.service)o.push({k:'Service beginnen',run(){s().once.service=1;cabin('Hallo Kabine, ihr könnt mit dem Service beginnen!','los')}})
  if(P.air&&['descent','approach'].includes(A.phase)&&!s().once.landing)o.push({k:'Kabine für Landung vorbereiten',run(){run.cabin();cabin('Hallo Kabine, bitte alles für die Landung vorbereiten!','machen')}})
  return o
 }
 const meals=()=>[{k:FOOD.huhn,run:()=>order('huhn','Ich nehme das Hühnchen mit Reis.')},{k:FOOD.spatz,run:()=>order('spatz','Ich nehme die Käsespätzle.')}]
 // ---- Anrufe an dich ---- when: wann, a: Antworten [Text, Reaktion der Gegenseite, Wirkung]
 const parked=()=>g.M?.phase==='gate',cruise=()=>P.air&&A.phase==='cruise'&&!seated()
 const CALLS={
  kaffee:{crew:1,when:()=>parked()&&!g.M.turn.done&&g.M.turn.t>14&&!s().tray.drink&&!s().orders.length,a:()=>[['Ja, sehr gern!','gern',()=>s().orders.push({what:'kaffee',at:g.t+DRINK})],['Nein danke, gerade nicht','melden']]},
  bereitDa:{atc:1,when:()=>parked()&&g.M.turn.done&&!g.M.clear.push,say:()=>'guten Tag! Sagen Sie Bescheid, wenn Sie bereit sind.',a:()=>[['guten Tag, wir melden uns','alles klar, bis später']]},
  start:{crew:1,when:()=>g.M?.phase==='start'||g.M?.phase==='taxi',a:()=>[['Alles klar, vielen Dank!']]},
  service:{crew:1,when:()=>P.air&&!seated()&&['climb','cruise'].includes(A.phase)&&!s().once.service,a:()=>[['Ja, macht das bitte','los'],['Noch nicht, es wackelt noch','sitzen',()=>{s().again={id:'service',at:g.t+300}}]]},
  hunger:{crew:1,when:()=>cruise()&&!s().tray.food&&!s().orders.length&&(A.left||1e9)>80000,a:()=>[['Ich nehme das Hühnchen mit Reis','gern',()=>s().orders.push({what:'huhn',at:g.t+COOK})],['Ich nehme die Käsespätzle','gern',()=>s().orders.push({what:'spatz',at:g.t+COOK})],['Nein danke, gerade nicht','melden']]},
  wie:{atc:1,when:cruise,say:()=>'wie ist der Flug bei Ihnen? Haben Sie Turbulenzen?',a:()=>[['hier oben ist alles ruhig','danke, ich gebe das weiter'],['hier wackelt es ein wenig','danke, ich gebe das weiter']]},
  kind:{crew:1,when:()=>cruise(),a:()=>[['Wir fliegen gerade auf '+height(P.alt),'strahlt'],['Nein danke, gerade nicht','melden']]},
  verkehr:{atc:1,when:()=>P.air&&!climbing()&&!landing()&&!!traffic(15000),say:()=>traffic(15000)+'.',a:()=>[['Verkehr in Sicht','danke, ich gebe das weiter'],['wir sehen ihn noch nicht','alles klar, bis später']]},
  unruhig:{atc:1,when:()=>cruise()&&shaky(),say:()=>'Achtung, vor Ihnen ist die Luft unruhig. Bitte schnallen Sie sich an.',a:()=>[['danke für die Information',null,run.seat]]},
  wackelt:{crew:1,when:()=>P.air&&!climbing()&&!landing()&&shaky(),a:()=>[['Ja, macht das bitte','hin',run.seat],['Nein, das ist gleich vorbei','melden']]},
  schlecht:{crew:1,when:()=>cruise()&&g.t>900,a:()=>[['Gebt dem Gast bitte Wasser. Ich fliege ganz ruhig','machen',run.better],['Alles klar, vielen Dank!','machen',run.better]]},
  hoeren:{atc:1,when:()=>cruise()&&g.t>1500,say:()=>'hören Sie mich?',a:()=>[['laut und deutlich','alles klar, bis später']]},
  ziel:{atc:1,when:()=>P.air&&g.to&&A.phase==='descent'&&!landing(),say:()=>'das Wetter in '+city(airports.find(a=>a.id===g.to.ap))+': '+weatherText(env,P)+', Luftdruck '+say(env.weather.qnh)+'.',a:()=>[['danke für die Information']]},
  landung:{crew:1,when:()=>P.air&&g.to&&['descent','approach'].includes(A.phase)&&P.ra>3500,a:()=>[['Ja, macht das bitte','machen',run.cabin]]},
  besser:{crew:1,job:1,a:()=>[['Schön, das freut mich!']]},bereit:{crew:1,job:1,a:()=>[['Alles klar, vielen Dank!']]},
  schoen:{crew:1,when:()=>P.touch&&P.onGround&&P.gs<20&&!P.hits.some(h=>h.vs<-480),a:()=>[['Schön, das freut mich!']]},
  hart:{crew:1,when:()=>P.touch&&P.onGround&&P.gs<20&&P.hits.some(h=>h.vs<-480),a:()=>[['Alles klar, vielen Dank!']]}
 }
 function ring(id){
  const c=CALLS[id],q=s(),who=c.crew?'Kabine':station().name;q.once[id]=1;q.ring={id,at:g.t,who,a:c.a().map(x=>x[0])};q.menu=null
  if(c.crew)g.ton?.('seat');last(who,c.crew?CREW[id]:SELF+', '+c.say(),!!c.crew);q.next=g.t+75+(++q.n*37+(g.M?.seed||3)*13)%80
 }
 function reply(i){
  const q=s(),r=q.ring,c=CALLS[r?.id],k=r?.a[i];if(k==null)return
  const [,ans,fx]=c.a()[i]||[];q.ring=null
  last('Du',c.crew?k+(/[!?]$/.test(k)?'':'.'):k+', '+SELF+'.',!!c.crew);fx?.()
  if(ans)later(c.crew?1.6:3,r.who,c.crew?CREW[ans]:SELF+', '+ans+'.',!!c.crew)
 }
 // ---- Servieren und abräumen ----
 function eat(k){const t=s().tray,[a,b]=k==='food'?['food','eaten']:['drink','drunk'];if(!t[a]||t[b]>=1)return false;t[b]=Math.min(1,t[b]+.25);if(done(t))s().clearAt=g.t+20;return true}
 const done=t=>(!t.food||t.eaten>=1)&&(!t.drink||t.drunk>=1)
 function serve(){
  const q=s(),t=q.tray,any=t.food||t.drink,go=seated()
  const o=q.orders.find(o=>g.t>=o.at)
  if(o&&!go&&!q.ring){
   q.orders.splice(q.orders.indexOf(o),1);if(!any)t.at=P.time
   if(FOOD[o.what]){t.food=o.what;t.eaten=0}else{t.drink=o.what;t.drunk=0}
   q.clearAt=null;g.ton?.('click');last('Kabine',CREW[FOOD[o.what]?'essen':o.what+'Da'],true)
  }
  const soon=landing()||!P.air&&go
  if(soon&&!any)q.orders.length=0
  if(any&&!q.queue.length&&(soon||done(t)&&q.clearAt&&g.t>q.clearAt&&!q.ring)){Object.assign(t,{food:null,eaten:0,drink:null,drunk:0});q.clearAt=null;q.orders.length=0;last('Kabine',CREW[soon?'tisch':'weg'],true)}
 }
 function tick(){
  const q=s(),R=rad()
  if(q.queue.length&&g.t-(R.log.at(-1)?.at??-9)>.4){
   const i=q.queue.findIndex(o=>g.t>=o.at),o=q.queue[i]
   if(o){q.queue.splice(i,1);if(typeof o.t==='string')last(o.who,o.t,o.inside);if(o.then)run[o.then]?.()}
  }
  serve()
  if(q.ring&&g.t-q.ring.at>40){const c=CALLS[q.ring.id];if(c.atc&&!q.ring.twice){q.ring.twice=1;q.ring.at=g.t;last(q.ring.who,SELF+', hören Sie mich?')}else q.ring=null}
  if(!g.M||g.t<q.next||!free()||alarm()||climbing()||g.result)return
  if(P.air&&P.ra<1500)return
  const j=q.jobs.find(j=>g.t>=j.at);if(j){q.jobs.splice(q.jobs.indexOf(j),1);return ring(j.id)}
  if(q.again&&g.t>q.again.at){q.once[q.again.id]=0;q.again=null}
  const id=Object.keys(CALLS).find(id=>!CALLS[id].job&&!q.once[id]&&(CALLS[id].crew||g.funk.on)&&CALLS[id].when());if(id)ring(id)
 }
 // ---- Was gerade zur Wahl steht ----
 const lists={funk:talkTo,kabine:crewMenu,essen:meals,umleiten:divert},titles={funk:'Was möchtest du fragen?',kabine:'Was möchtest du der Kabine sagen?',essen:'Was möchtest du essen?',umleiten:'Wohin möchtest du?'}
 const view=()=>{
  const q=s();if(q.ring&&!q.menu)return {id:'ring',title:q.ring.who+' wartet auf deine Antwort',items:q.ring.a.map((k,i)=>({k,run:()=>reply(i)}))}
  if(!q.menu)return null
  return {id:q.menu,title:titles[q.menu],back:q.menu==='essen'?'kabine':q.menu==='umleiten'?'funk':null,items:lists[q.menu]()}
 }
 const pick=i=>{const v=view(),o=v?.items[i];if(!o)return false;if(o.menu)s().menu=o.menu;else{s().menu=null;o.run()}return true}
 return {get tray(){return s().tray},get rad(){return rad()},get state(){return s()},CALLS,station,view,pick,ring,tick,eat,open(m){const q=s(),same=q.ring&&!!CALLS[q.ring.id].crew===(m==='kabine');q.menu=same||q.menu===m?null:m;return q.menu||q.ring},close(){s().menu=null},order,seated}
}
