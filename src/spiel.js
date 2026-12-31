import {buildPlane} from './plane.js'
import {buildAuto,DET} from './auto.js'
import {buildCopilot} from './copilot.js'
import {buildWind} from './air.js'
import {buildSystems} from './systems.js'
import {buildRoute,runway,local} from './nav.js'
import {ahead} from './geo.js'
import {buildFlight} from './flug.js'
import {landingTick,loop} from './landung.js'
import {buildMcdu} from './mcdu.js'
import {buildTalk} from './gespraech.js'
import {FT,NM,RAD,clamp} from './math.js'

export const dt=1/30
const data=o=>Object.fromEntries(Object.entries(o).filter(([,v])=>typeof v!=='function'))
function restore(o,s){
 for(const k of Object.keys(data(o)))if(!(k in s))delete o[k]
 for(const [k,v] of Object.entries(s)){
  if((k==='sw'||k==='fail'||k==='fcu')&&o[k]){
   for(const prop of Object.keys(o[k]))delete o[k][prop]
   Object.assign(o[k],v)
  }else o[k]=v
 }
}
export function game(task,airports,ground,world){
 const rw=key=>{if(key){const [ap,n]=key.split('/');return runway(airports.find(a=>a.id===ap),n)}}
 const from=rw(task.from),to=rw(task.to),at=task.at,w=structuredClone(task.w)
 const g={task,airports,from,to,t:0,rate:1,step:0,flags:{},mem:{look:0},elapsed:0,held:0,paused:false,result:null}
 const final=at.type==='final',grounded=at.type==='runway'
 const before=(d,off=0)=>ahead(to.tx,to.tz,to.brg,-d*NM,off)
 if(w.burstAt){const [x,z]=before(w.burstAt.d);w.burst={...w.burstAt,x,z}}
 const env=g.env={ground,world,traffic:world?.traffic||{list:[]},weather:w,clock:()=>task.hour+g.t/3600,
  inCloud:pos=>w.clouds.some(c=>pos[1]>c.base&&pos[1]<c.top),
  shearNow:p=>w.burst&&Math.hypot(p.pos[0]-w.burst.x,p.pos[2]-w.burst.z)<w.burst.r*1.6,
  ahead:p=>{ // Berg auf dem Flugweg; env.peak merkt sich die Stelle für die Markierung im Fenster
   env.peak=null
   for(const t of [8,16,25]){const x=p.pos[0]+p.vel[0]*t,z=p.pos[2]+p.vel[2]*t,y=ground(x,z);if(y>p.pos[1]+p.vel[1]*t-40){env.peak=[x,y,z];return t<17?2:1}}
  },
  hidden:p=>{ // Steckt der Berg in Wolken oder Nebel?
   const k=env.peak;if(!k)return false
   const d=Math.hypot(k[0]-p.pos[0],k[2]-p.pos[2]),lo=Math.min(k[1],p.pos[1]),hi=Math.max(k[1],p.pos[1])
   return d>(w.vis||4e4)*.7||!!w.fog&&lo<w.fog.top&&d>w.fog.vis||w.clouds.some(c=>c.cover>=.5&&hi>c.base&&lo<c.top)||!!world?.inCloud?.(p.pos)
  }
 }
 env.wind=buildWind(w,env).at
 const P=g.P=buildPlane(env),A=g.A=buildAuto(P,env),S=g.S=buildSystems(P,A,env),C=g.C=buildCopilot(P,A)
 Object.assign(C.help,task.help)
 const route=to||from?buildRoute({from,to,scenic:task.scenic}):null
 if(route)A.setRoute(route)
 A.fcu.qnh=w.qnh;A.fcu.alt=route?.cruise||5000
 if(grounded){
  P.place({x:from.x,z:from.z,hdg:from.brg,alt:null,gear:1,flaps:at.flaps||0,engines:!at.cold,fuel:6500})
  P.parking=true;P.spoilArmed=!!task.ready;P.autobrake=task.ready?3:0
 }else{
  const [x,z]=final?before(at.d,at.off):[at.x,at.z]
  const alt=at.alt??(to.elevFt+Math.tan(to.gs*RAD)*at.d*NM/FT)
  P.place({x,z,alt:alt*FT,hdg:final?to.brg:at.hdg,ias:at.ias||145,flaps:at.flaps,gear:at.gear,gamma:final&&!at.alt?-to.gs:0})
  P.parking=false;P.spoilArmed=final;P.autobrake=final?2:0
  A.phase=final?'approach':'cruise';A.fcu.alt=Math.round(alt/100)*100;A.holdAt=alt;A.vert='ALT'
  if(final){
   A.direct(route.legs.length-1)
   if(!at.alt)A.pullVs(P.vs)
   if(task.app)A.appr()
  }else {if(route)A.direct(1);A.pullHdg();A.pullSpd(at.ias)}
  if(task.help?.athr){P.lever=[DET.clb,DET.clb];A.athrOn()}
  if(at.ap)A.apOn()
 }
 S.reset(!!at.cold);world?.clearJets();g.finish=finish
 g.again=()=>loop(g)
 g.mcdu=buildMcdu(P,A,S,env)
 if(task.flight){buildFlight(g);g.place();if(P.eng[0].on)g.mcdu.fill();else A.holdAt=null}
 g.talk=buildTalk(g)
 if(task.intruder){
  const vel=P.vel.map((v,i)=>i===1?0:-v)
  const o={pos:P.pos.map((v,i)=>v-vel[i]*96),vel,hdg:P.hdg+180}
  world?world.addJet(o):env.traffic.list.push(o)
 }
 g.fail=k=>S.fail1(k)
 g.used=id=>g.mem[id]===true
 g.use=id=>g.mem[id]=true
 g.current=()=>g.task.steps[g.step]
 g.help=()=>{const q=g.current();if(task.id==='l4'&&g.step===6)g.flags.brake=true;if(q?.do)q.do(g);else g.show?.()}
 const saved=[],stateKeys=['step','mem','held','elapsed','flags','t']
 function save(){
  saved.push(structuredClone({models:[P,A,S,C].map(data),private:[P,A,S].map(o=>o.memory()),wiper:g.K?.X.wiper,
   pos:env.traffic.list[0]?.pos,mission:g.M,traffic:g.T?.save(),to:g.to&&[g.to.ap,g.to.name],state:stateKeys.map(k=>g[k])}))
  if(saved.length>32)saved.shift()
 }
 g.rewind=()=>{
  if(!saved.length)return
  const i=Math.max(0,saved.findLastIndex(s=>s.state.at(-1)<=g.t-29.99)),s=structuredClone(saved[i])
  saved.splice(i+1);[P,A,S,C].forEach((o,j)=>{restore(o,s.models[j]);o.memory?.(s.private[j])})
  if(g.K)g.K.X.wiper=s.wiper||0
  if(g.M){
   for(const k of Object.keys(g.M))if(!(k in s.mission))delete g.M[k]
   const {clear,rad,...rest}=s.mission
   for(const k of Object.keys(g.M.clear))delete g.M.clear[k]
   for(const k of Object.keys(g.M.rad))delete g.M.rad[k]
   Object.assign(g.M,rest);Object.assign(g.M.clear,clear);Object.assign(g.M.rad,rad);g.T?.load(s.traffic)
   if(s.to)g.to=runway(airports.find(a=>a.id===s.to[0]),s.to[1]);if(A.rwy)A.rwy=g.to
   g.restoreMission()
  }else if(s.pos)env.traffic.list[0].pos=s.pos
  stateKeys.forEach((k,i)=>g[k]=s.state[i]);g.paused=false;g.result=null;g.rate=1
 }
 function finish(title,reason,pass){
  const to=g.to;g.result={title,reason,pass}
  if(P.touch&&to){
   const {x,z,vs,ias}=P.touch,{along,right}=local(to,x,z)
   const score=clamp(Math.round(100-Math.abs(right)*2-Math.abs(along-350)/32-Math.max(0,Math.abs(vs)-130)/9-Math.abs(ias-140)),0,100)
   Object.assign(g.result,{vs,ias,along,right,score})
   if(Math.abs(right)>to.w/2||along<0||along>to.len)Object.assign(g.result,{title:'Neben der Bahn',reason:'Versuche den Anflug noch einmal.',pass:false})
  }
  g.paused=true
 }
 g.tick=(input)=>{
  if(g.paused||g.result)return
  if(!saved.length||g.t-saved.at(-1).state.at(-1)>.999)save()
  g.t+=dt;g.elapsed+=dt
  input?.(P,dt)
  if(g.flags.brake)P.brakes.fill(.72)
  if(task.pattern&&!g.flags.pattern&&A.phase==='climb'&&!S.sw.m1){
   g.flags.pattern=true;A.around();A.fcu.alt=5000;A.pullAlt()
  }
  if(task.ground)P.parking=true
  if(g.M)g.missionTick(dt)
  else for(const o of env.traffic.list)for(let i=0;i<3;i++)o.pos[i]+=o.vel[i]*dt
  g.talk.tick()
  P.step(dt);A.update(dt);C.update(dt);S.update(dt);landingTick(g)
  task.events?.forEach((e,i)=>{if(!g.flags[i]&&e.at(g)){g.flags[i]=1;e.do(g)}})
  if(P.touch&&P.touch.vs< -1100)return finish('Harte Landung','Die Maschine ist zu schnell gesunken. Versuche es mit weniger Sinkgeschwindigkeit.',false)
  if(P.strike)return finish('Flug unterbrochen','Ein Teil des Flugzeugs hat den Boden berührt. Du kannst es noch einmal versuchen.',false)
  const q=g.current()
  if(q){
   const ok=q.ok(g);g.held=ok?g.held+dt:0
   if(ok&&g.elapsed>=(q.min??(q.hot?.6:1.6))&&g.held>=(q.hold||0)){
    g.step++;g.mem={look:0};g.held=g.elapsed=0
   }
  }
  if(P.touch&&P.onGround&&P.gs<5&&to&&!g.M&&(task.land||task.free||task.gates)){
   if(!g.current()||task.free)return finish('Flug beendet',task.end||'Du bist gelandet und zum Stehen gekommen.',true)
   if(P.time-P.touch.t>100)return finish('Gelandet','Es fehlen noch Schritte aus der Aufgabe.',false)
  }
  if(!g.current()&&!task.free&&!task.land)finish('Aufgabe geschafft',task.end||task.sub,true)
 }
 return g
}
