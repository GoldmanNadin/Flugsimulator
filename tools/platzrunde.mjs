// Regelmäßiger Test der Handsteuerung. Ausschließlich Steuerknüppel, Pedale und Hebel.
// Die Eingaben werden berechnet, dieser Test ersetzt keinen menschlichen Testflug.
import {airports,loadGround} from '../test/load.js'
import {buildPlane} from '../src/plane.js'
import {runway,local} from '../src/nav.js'
import {diff,clamp} from '../src/math.js'
import assert from 'node:assert/strict'
const {ground}=await loadGround(),r=runway(airports.find(a=>a.id==='EDDM'),'26L')
const P=buildPlane({ground,wind:()=>[0,0,0],weather:{qnh:1013,dT:0}})
P.place({x:r.x,z:r.z,alt:null,hdg:r.brg,gear:1,flaps:1})
P.parking=false;P.lever.fill(1)
let leg=0
for(let i=0;i<30*1200;i++){
 const {along:x,right:y}=local(r,P.pos[0],P.pos[2])
 const steer=(v,max=1)=>clamp(v,-max,max)
 const hdg=diff(P.track,r.brg)
 if(process.env.LOG&&i%(30*+process.env.LOG)===0)console.log(leg, ...[P.time,x,y,hdg,P.roll,P.ra,P.ias,P.vs,P.lever[0]*100].map(Math.round))
 if(P.touch){
  P.lever.fill(0);P.brakes.fill(.72);P.stick.y=P.stick.x=0;P.pedal=steer(-hdg*.08-y*.02)
  if(P.gs<3)break
 }else if(!P.air){
  P.stick.y=P.ias>P.speeds().vr?.6:0
 }else{
  if(P.ra>100&&!leg)P.gearLever=0
  if(!leg&&x>6500)leg++
  if(leg===1&&y>6000)leg++
  if(leg===2&&x< -14000)leg++
  if(leg===3&&y<1800)leg++
  const dir=[0,90,180,-90,-steer(y*.055,33)][leg]
  const bank=steer(diff(dir,hdg)*1.6,26)
  P.stick.x=steer((bank-P.roll)*.09)
  if(leg>=3){P.gearLever=1;P.flapLever=P.ias<165?4:2}
  const target=leg>=3?143:172
  const path=-x*.0524+20
  const desired=leg===4&&path<920?steer((path+r.elev+3.1-P.pos[1])*.055-3,5):steer((900+r.elev-P.pos[1])*.04,11)
  P.stick.y=steer((desired-P.gamma)*.17)
  if(leg===4&&P.ra<50)P.stick.y=.41
  const v=(leg>=3?.48:.35)+(target-P.ias)*.024+desired*.034
  P.lever.fill(P.ra<26&&leg===4?0:clamp(v,0,1))
 }
 P.step(1/30)
 if(P.strike)break
}
assert.equal(P.strike,null);assert.ok(P.touch)
const result=local(r,P.touch.x,P.touch.z)
console.log('Platzrunde',Math.round(P.time),'s',result,P.touch.vs)
assert.ok(result.along>0&&result.along<r.len&&Math.abs(result.right)<r.w/2&&P.gs<4)
