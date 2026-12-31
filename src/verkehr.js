// Andere Flugzeuge: Sie parken, werden zurückgeschoben, rollen, starten, landen und fliegen vorbei.
// Der ganze Zustand steckt in einfachen Daten, damit „30 s zurück“ auch hier funktioniert.
import {FT,NM,RAD,clamp,diff,toward} from './math.js'
import {ahead,bearing,dist} from './geo.js'
import {at,network,onRunway,pickStand,pushFree,pushLen,pushPlan,pushPose,stands,taxiIn,taxiOut} from './boden.js'
import {local} from './nav.js'
const AWAY=-1e5,EYE=3.35,CALL=['Lufthansa','Austrian','Speedbird','Air France','KLM','Eurowings']
export function buildTraffic(g){
 const {env,P}=g,T={list:[],keep:[]},ground=env.ground,rnd=()=>{g.M.seed=(g.M.seed*16807)%2147483647;return g.M.seed/2147483647}
 const add=(kind,i)=>{const o={kind,pos:[0,AWAY,0],vel:[0,0,0],hdg:0,pitch:0,roll:0,ground:true,st:'off',next:0,livery:i%5,gear:kind!=='cruise',land:kind==='arr',v:0,s:0,name:CALL[i%CALL.length]+' '+(217+i*131)};T.list.push(o);env.world?env.world.addJet(o):env.traffic.list.push(o);return o}
 ;['cruise','cruise','cruise','dep','dep','arr','arr'].forEach(add)
 const off=(o,wait)=>{Object.assign(o,{st:'off',pos:[0,AWAY,0],vel:[0,0,0],ground:true,next:g.t+wait,route:null,wait:0})}
 const used=()=>[g.M.stand,g.M.inStand,...T.list.map(o=>o.stand)].filter(Boolean).map(s=>s.name)
 T.runway=ap=>{ // Bahn für die anderen: nach Möglichkeit die zweite Bahn in gleicher Richtung
  const own=g.from?.ap===ap.id&&!P.touch?g.from:g.to?.ap===ap.id?g.to:g.from;return own?.ap===ap.id?own:null
 }
 const inway=o=>{ // steht jemand im Weg?
  for(const q of [{pos:P.pos,me:1},...T.list]){
   if(q===o||q.pos[1]<-1e4||q.pos[1]>o.pos[1]+30)continue
   const d=dist(o.pos[0],o.pos[2],q.pos[0],q.pos[2]);if(d<(q.me?95:80)&&Math.abs(diff(bearing(o.pos[0],o.pos[2],q.pos[0],q.pos[2]),o.hdg))<50&&(q.me||(o.wait||0)<45))return true
  }
  return false
 }
 T.clash=(r,own)=>{ // kommt mir dieser Rollweg entgegen?
  if(!own)return false
  for(let s=0;s<r.len;s+=45){const a=at(r,s);if(a.rwy)continue;for(let u=0;u<own.len;u+=45){const b=at(own,u);if(!b.rwy&&dist(a.x,a.z,b.x,b.z)<48&&Math.abs(diff(a.brg,b.brg))>110)return true}}
  return false
 }
 const crosses=(r,own)=>{ // kommt dieser Weg dem Spieler irgendwo nahe?
  for(let s=0;s<r.hold;s+=20){const a=at(r,s);for(let u=0;u<own.len;u+=20){const b=at(own,u);if(dist(a.x,a.z,b.x,b.z)<70)return true}}
  return false
 }
 const gap=(route,x,z)=>{let m=1e9;for(let u=0;u<route.len;u+=8){const q=at(route,u);m=Math.min(m,dist(q.x,q.z,x,z))}return m}
 // Liegt eine belegte oder angesteuerte Parkposition an diesem Weg oder direkt neben dem Ziel?
 T.taken=(route,s)=>T.list.some(o=>o.stand&&['roll','taxi','park'].includes(o.st)&&(gap(route,...o.stand.pos)<45||dist(...o.stand.pos,...s.pos)<50))
 T.sweep=route=>{for(const o of T.list)if(o.st==='park'&&gap(route,o.pos[0],o.pos[2])<40&&dist(o.pos[0],o.pos[2],P.pos[0],P.pos[2])>200)off(o,200)}
 T.busy=(rwy,reach=7000,strict=true)=>T.list.find(o=>o.strip===rwy.ap+rwy.name&&(['lineup','takeoff','roll'].includes(o.st)&&(o.st!=='takeoff'||o.pos[1]<rwy.elev+(strict?90:25))||o.st==='final'&&o.d<reach))
 const place=(o,x,z,h,alt=null)=>{o.pos=[x,(alt??ground(x,z)+EYE),z];o.hdg=h}
 const stand=(ap,filter=()=>true)=>{const no=used(),mine=[g.M.stand,g.M.inStand].filter(Boolean),l=stands(ap).filter(s=>!no.includes(s.name)&&s.near<140&&mine.every(m=>dist(...s.pos,...m.pos)>50)&&filter(s));return l.length?l[Math.floor(rnd()*l.length)]:null}
 T.start=(o,ap,rwy)=>{ // ein Abflug: fertig zum Zurückschieben
  for(let i=0;i<5;i++){
   const s=stand(ap,s=>!g.M.stand||dist(...s.pos,...g.M.stand.pos)>140);if(!s)return false
   const r=taxiOut(ap,s,rwy);if(!r||!pushFree(ap,s,r)||(P.touch?crosses(r,g.M.route):T.clash(r,g.M.route)))continue
   Object.assign(o,{st:'push',stand:s,route:r,plan:pushPlan(s,r),s:0,v:0,ground:true,strip:rwy.ap+rwy.name,pitch:0});place(o,...s.pos,s.h);T.keep.push(s.pos);env.world?.free?.(T.keep);return true
  }
  return false
 }
 T.land=(o,rwy,d)=>{Object.assign(o,{st:'final',d,v:72,ground:false,strip:rwy.ap+rwy.name,route:null,stand:null,pitch:2});return true}
 const give=o=>{ // Vorfahrt: Wer in den Rollweg des Spielers einbiegt, wartet, solange der Spieler zuerst dort ist
  const M=g.M,R=M.route;if(!R||!P.onGround||P.towed||P.gs<2||dist(o.pos[0],o.pos[2],P.pos[0],P.pos[2])>260)return false
  const mine=[];for(let w=0;w<=170;w+=10)mine.push(at(R,Math.min(R.len,M.s+w)))
  for(let u=0;u<=120;u+=8){const q=at(o.route,Math.min(o.route.len,o.s+u)),i=mine.findIndex(p=>dist(p.x,p.z,q.x,q.z)<34);if(i>=0)return u>=30&&i*10/(P.gs*.5144)<u/Math.max(3,o.v)+10}
  return false
 }
 const go=(o,dt,limit)=>{ // auf dem Rollweg fahren
  const q=at(o.route,o.s),n=at(o.route,Math.min(o.route.len,o.s+22)),bend=Math.abs(diff(n.brg,q.brg)),left=limit-o.s,stop=inway(o)||give(o)
  o.wait=stop?(o.wait||0)+dt:Math.max(0,(o.wait||0)-dt*2)
  o.v=toward(o.v,stop?0:Math.min(bend>12?4.5:9,Math.sqrt(2*.5*Math.max(0,left))),dt*(stop?1.6:.7));o.s=Math.min(limit,o.s+o.v*dt)
  const p=at(o.route,o.s),h=at(o.route,Math.min(o.route.len,o.s+9));o.hdg+=clamp(diff(o.s+9<o.route.len?bearing(p.x,p.z,h.x,h.z):p.brg,o.hdg),-22*dt,22*dt);place(o,p.x,p.z,o.hdg)
  o.vel=[Math.sin(o.hdg*RAD)*o.v,0,-Math.cos(o.hdg*RAD)*o.v]
  if(o.wait>150)off(o,120)
  return left<1
 }
 T.update=dt=>{
  const ap=g.airports.find(a=>dist(a.x,a.z,P.pos[0],P.pos[2])<30000),rwy=ap&&T.runway(ap)
  const leaving=g.from&&ap?.id===g.from.ap&&!P.touch&&!g.M.left,near=g.to&&ap?.id===g.to.ap&&P.air&&!leaving
  for(const o of T.list){
   if(o.kind==='cruise'){ // Überflieger mit sicherem Abstand
    if(o.st==='off'){
     if(g.t<o.next||!P.air||P.ra<4000)continue
     const h=rnd()*360,side=(rnd()<.5?-1:1)*(3500+rnd()*9000),b=ahead(P.pos[0],P.pos[2],P.track??P.hdg,22000,side),dh=(rnd()<.5?-1:1)*(rnd()<.5?1000:2000)*FT
     const y=Math.round((P.pos[1]+dh)/(1000*FT))*1000*FT;if(y<ground(...b)+1500||Math.abs(y-P.pos[1])<250)continue
     const [x,z]=ahead(...b,h,-9000);Object.assign(o,{st:'fly',ground:false,v:215,hdg:h,pitch:2,pos:[x,y,z]})
    }
    o.vel=[Math.sin(o.hdg*RAD)*o.v,0,-Math.cos(o.hdg*RAD)*o.v];o.pos=o.pos.map((v,i)=>v+o.vel[i]*dt)
    if(dist(o.pos[0],o.pos[2],P.pos[0],P.pos[2])>62000||Math.abs(P.vs)>300&&Math.abs(o.pos[1]-P.pos[1])<280&&dist(o.pos[0],o.pos[2],P.pos[0],P.pos[2])>9000)off(o,40)
    continue
   }
   if(o.st==='off'){
    if(g.t<o.next||!rwy)continue
    if(o.kind==='dep'){if(leaving&&!g.M.clear.takeoff)T.start(o,ap,rwy)||(o.next=g.t+60);else if(P.touch&&g.M.phase==='in'&&g.M.route)T.start(o,ap,rwy)||(o.next=g.t+60)}
    else{
     const other=T.list.some(q=>q!==o&&q.kind==='arr'&&(q.st==='final'||q.st==='roll'))
     if(other||P.air&&(g.M.clear.prio||g.M.clear.mayday))continue
     if(leaving&&!g.M.clear.takeoff&&g.M.phase!=='hold')T.land(o,rwy,14000)
     else if(near&&A(g)<17*NM&&A(g)>13*NM)T.land(o,rwy,7600)
    }
    continue
   }
   if(o.away!==undefined&&!ap)off(o,30)
   const r=rwy&&o.strip===rwy.ap+rwy.name?rwy:null
   if(!r&&['final','roll','lineup','takeoff','hold'].includes(o.st)){off(o,60);continue}
   const mine=r&&onRunway(ap,P.pos[0],P.pos[2],4)&&P.pos[1]<r.elev+12
   if(o.st==='final'){
    if(mine&&o.d<3200||P.air&&(g.M.clear.prio||g.M.clear.mayday)&&g.M.left||g.M.clear.takeoff&&!g.M.left&&o.d<4500&&leaving)o.st='around'
    else{
     o.d-=o.v*dt;const [x,z]=ahead(r.tx,r.tz,r.brg,-o.d),h=Math.max(0,o.d)*Math.tan(r.gs*RAD);place(o,x,z,r.brg,r.elev+EYE+Math.max(0,h*(h<8?.8:1)));o.vel=[Math.sin(r.brg*RAD)*o.v,-3.7,-Math.cos(r.brg*RAD)*o.v];o.pitch=h<12?5:2
     if(o.d<=0){
      Object.assign(o,{st:'roll',ground:true,roll0:0})
      const p=ahead(r.tx,r.tz,r.brg,1180)
      for(let i=0;i<6;i++){const s=stand(ap,s=>!g.M.route||!P.touch||gap(g.M.route,...s.pos)>45),q=s&&taxiIn(ap,...p,r.brg,r,s);if(!q||T.clash(q,g.M.route))continue;o.stand=s;o.route=q;o.join=1180;T.keep.push(s.pos);env.world?.free?.(T.keep);break}
     }
    }
   }
   if(o.st==='roll'){
    o.v=Math.max(o.route?11:16,o.v-2.25*dt);o.roll0+=o.v*dt;const [x,z]=ahead(r.tx,r.tz,r.brg,o.roll0);place(o,x,z,r.brg);o.pitch=Math.max(0,5-o.roll0/40);o.vel=[Math.sin(r.brg*RAD)*o.v,0,-Math.cos(r.brg*RAD)*o.v]
    if(o.route&&o.roll0>=o.join){o.st='taxi';o.s=0}else if(!o.route&&o.roll0>r.len-250)off(o,200)
   }else if(o.st==='taxi'){if(go(o,dt,o.route.len)){o.st='park';o.vel=[0,0,0];o.hdg=o.stand.h;o.next=g.t+1500}}
   else if(o.st==='park'){if(g.t>o.next&&dist(o.pos[0],o.pos[2],P.pos[0],P.pos[2])>1500)off(o,60)}
   else if(o.st==='push'){const near=dist(o.pos[0],o.pos[2],P.pos[0],P.pos[2])<130;o.s+=near?0:Math.min(1.3,.2+o.s*.1)*dt;const p=pushPose(o.stand,o.plan,o.s);place(o,p.x,p.z,p.h);if(o.s>=pushLen(o.plan)){o.st='start';o.next=g.t+70}}
   else if(o.st==='start'){if(g.t>o.next){o.st='out';o.s=Math.max(0,nearest(o));o.v=0}}
   else if(o.st==='out'){if(o.s>=o.route.hold-1)o.st='hold';else go(o,dt,o.route.hold)}
   else if(o.st==='hold'){
    const player=g.M.clear.takeoff&&!g.M.left||mine||near&&A(g)<6*NM||P.touch&&!g.M.vacated
    if(!T.list.some(q=>q!==o&&q.strip===o.strip&&(['lineup','takeoff','roll'].includes(q.st)&&(q.st!=='takeoff'||q.pos[1]<r.elev+200)||q.st==='final'&&q.d<5500))&&!player)o.st='lineup'
   }else if(o.st==='lineup'){if(go(o,dt,o.route.len)){o.st='takeoff';o.v=0;o.run=local2(r,o)}}
   else if(o.st==='takeoff'){
    o.v=Math.min(82,o.v+(o.v<76?2.2:.6)*dt);o.run+=o.v*dt;const up=o.v>75;o.climb=up?toward(o.climb||0,12.5,dt*2):0;o.pitch=up?toward(o.pitch,13,dt*3):0;o.hdg=r.brg
    const [x,z]=ahead(...r.start,r.brg,o.run);o.pos=[x,Math.max(ground(x,z)+EYE,o.pos[1]+o.climb*dt),z];o.vel=[Math.sin(r.brg*RAD)*o.v,o.climb,-Math.cos(r.brg*RAD)*o.v];o.ground=o.climb<3;if(o.pos[1]>r.elev+1300||o.run>22000)off(o,150)
   }else if(o.st==='around'){o.climb=toward(o.climb||-3.7,11,dt*3);o.pitch=10;o.vel=[Math.sin(o.hdg*RAD)*o.v,o.climb,-Math.cos(o.hdg*RAD)*o.v];o.pos=o.pos.map((v,i)=>v+o.vel[i]*dt);if(o.pos[1]>r.elev+1200)off(o,90)}
  }
 }
 const nearest=o=>{let best=1e9,s=0;for(let u=0;u<o.route.hold;u+=4){const p=at(o.route,u),d=dist(p.x,p.z,o.pos[0],o.pos[2]);if(d<best){best=d;s=u}if(u>250)break}return s}
 const local2=(r,o)=>(o.pos[0]-r.start[0])*Math.sin(r.brg*RAD)-(o.pos[2]-r.start[1])*Math.cos(r.brg*RAD)
 T.save=()=>T.list.map(o=>({...o}));T.load=l=>T.list.forEach((o,i)=>{for(const k of Object.keys(o))if(!(k in l[i]))delete o[k];Object.assign(o,l[i])})
 T.ahead=(route,s)=>{ // Abstand zum nächsten Flugzeug auf meinem Rollweg
  let best=1e9;for(const o of T.list)if(o.ground&&o.st!=='park'&&o.pos[1]>AWAY/2)for(let u=20;u<260;u+=12){const q=at(route,Math.min(route.len,s+u));if(dist(q.x,q.z,o.pos[0],o.pos[2])<30){best=Math.min(best,u);break}}
  return best
 }
 void network;void pickStand;return T
}
const A=g=>g.A.left??1e9
