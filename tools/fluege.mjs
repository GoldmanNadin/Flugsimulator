// Eingaben für vollständige Testflüge. Geprüft werden die regulären Ziele aus schule.js.
import {game} from '../src/spiel.js'
import {LESSONS,SCENES} from '../src/schule.js'
import {controls} from '../src/cockpit.js'
import {airports,loadGround} from '../test/load.js'
import {diff,clamp,RAD} from '../src/math.js'
import {local} from '../src/nav.js'
const {ground}=await loadGround(),only=process.argv.slice(2)
const limit=(v,m=1)=>clamp(v,-m,m)
for(const task of [...LESSONS,...SCENES]){
 const id=task.id
 if(only.length&&!only.includes(id))continue
 const g=game(task,airports,ground),{P,A,C,S,to,from}=g
 const K=g.K=controls(P,A,S,{nd:{}},C)
 K.look={pitch:0,yaw:0};K.go=()=>K.look.pitch=-.2
 K.onUse=g.use
 for(const name of ['pfd','nd'])K.ctl.set(name,{click(){}})
 const thrust=v=>{C.lever=null;P.lever.fill(v)}
 const roll=b=>P.stick.x=limit((b-P.roll)*.093)
 const gamma=v=>P.stick.y=limit((v-P.gamma)*.165)
 function approach(){
  const {right}=local(to,P.pos[0],P.pos[2]),d=A.dev
  if(!d)return
  const slope=Math.atan2(d.path+3.1-P.pos[1],Math.max(P.gs*.5144*10,450))/RAD-to.gs
  const dir=to.brg-limit(right*.061,29)
  roll(limit(diff(dir,P.track)*2.1,P.ra<75?6:25))
  gamma(limit(slope,6))
  if(P.ra<50&&P.gear>.9)P.stick.y=.36
  if(P.ra<25){thrust(0);P.pedal=limit(diff(to.brg,P.hdg)*.1)}
 }
 const step=()=>{
  const q=g.current(),s=g.step
  P.stick.x=P.stick.y=P.pedal=0
  if(P.touch){
   thrust(P.gs>65?-.7:0);P.brakes.fill(.72)
   P.pedal=limit((diff(to.brg,P.hdg)-local(to,P.pos[0],P.pos[2]).right*.25)*.1)
   return
  }
  if(id==='l1'){
   if(!s)g.mem.look+=.02
   if(s===4)P.stick.x=P.stick.y=.6
   else if(s===3)thrust(g.elapsed<1?.3:0)
   else if(q?.do&&g.elapsed<.04)q.do(g)
   return
  }
  if(id==='s13'||id==='l5'){if(q?.do&&g.elapsed<.04)q.do(g);return}
  if(id==='l2'){
   if(s===1||s===5)P.stick.y=limit(((s===1?10:20)-P.pitch)*.2)
   else if(s>1)gamma(0)
   if(s===3)roll(-25)
   if(s===4)roll(limit(diff(180,A.magHdg())*1.6,26))
   return
  }
  if(id==='s12'){
   if(S.tcas?.lvl===3){A.apOff();gamma(S.tcas.up?4:-4)}
   return
  }
  if(id==='s10'){
   if(!s){P.parking=false;thrust(1)}
   else {thrust(-1);P.brakes.fill(1);if(s>1)q.do(g)}
   return
  }
  if(id==='s1'){roll(21);gamma(P.alt<10800?2:0);return}
  if(task.at.type==='runway'&&['preflight','takeoff','climb'].includes(A.phase)){
   if(id==='l3'&&s<5||id==='l6'&&s<2){q.do?.(g);return}
   P.parking=false;thrust(P.ra>1500?.88:1)
   if(P.onGround)P.pedal=limit(-local(from,P.pos[0],P.pos[2]).right*.02)
   if(!A.ap&&P.ias>P.speeds().vr)P.stick.y=limit(((A.guid.pitch||12)-P.pitch)*.12,.6)
   if(P.air&&P.ra>90)P.gearLever=0
   if(P.ra>(id==='s8'?920:id==='l3'?1550:420)&&!A.ap&&id!=='s2'){P.stick.y=0;A.apOn()}
   if(id==='s8'&&s>=3)S.sw.m1=0
   return
  }
  if(id==='s11'&&!K.X.wiper)K.act('wiperL')
  if(id==='s7'&&s>=1){A.apOff();thrust(1);gamma(11);return}
  if(id==='s9'){
   const d=A.dev
   if(P.ra<3200&&d.d<6500){P.gearLever=1;P.flapLever=P.ias<170?3:2}
   P.brakeLever=P.ias>210?.6:0
   approach();return
  }
  if(id==='s8'&&A.phase==='approach'&&P.ra<1500)A.apOff()
  if(id==='l6'&&s===8)A.apOff()
  if(P.air&&!A.ap&&['s3','s5','s7','s11'].includes(id)&&!A.lost&&P.ra>300)A.apOn()
  if(!P.air)return
  if(A.ap){if(P.ra<24&&A.phase==='approach')thrust(0)}
  else approach()
 }
 for(let i=0;i<30*3000&&!g.result;i++){
  if(process.env.LOG&&i%(30*Number(process.env.LOG))===0)console.log(id,Math.floor(g.t),g.step,A.phase,A.lat,A.vert,...[P.ra,P.alt,P.ias,P.roll,P.pitch,P.vs,A.dev?.d,A.dev?.xtk].map(Math.round))
  g.tick(step)
  if(id==='s1'&&g.t>600)break
  if(g.t>400&&['l1','l2','l3','l5','s2','s7','s10','s12','s13'].includes(id))break
 }
 const pass=g.result?.pass||id==='s1'&&!g.current()&&P.air&&!P.strike
 console.log(id,pass?'OK':'FEHLER',g.step+'/'+task.steps.length,Math.round(g.t)+'s',g.result?.title||A.phase,Math.round(P.alt),Math.round(P.ias),g.result?.right!=null?Math.round(g.result.right)+' m, '+Math.round(g.result.vs)+' ft/min':'')
 if(!pass)process.exitCode=1
}
