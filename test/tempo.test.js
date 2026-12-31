// Overspeed: Wer tut, was die Warnung sagt, muss sie auch loswerden.
import test from 'node:test'
import assert from 'node:assert/strict'
import {airports,loadGround} from './load.js'
import {game} from '../src/spiel.js'
import {LESSONS,SCENES} from '../src/schule.js'
const {ground}=await loadGround(),L=LESSONS.find(l=>l.id==='l2')
function fly(at,set){
 const g=game({...L,at:{...L.at,...at},steps:[],free:true,events:null},airports,ground),{P,A,S}=g;g.K={X:{},look:{}}
 for(let i=0;i<30;i++)g.tick();set(g)
 const lever=P.lever[0];let calls=0,was=false,cut=false
 for(let i=0;i<30*180;i++){
  g.tick(()=>{P.stick.x=P.stick.y=0;if(S.over){cut=true;for(const s of S.warn.find(w=>w.id==='over')?.steps||[]){if(s.done)continue
   if(s.t==='SPEED')P.lever.fill(0);if(s.t==='FLAPS'&&i%60===0)P.flapLever--;if(s.t==='SPD BRK')P.brakeLever=1;if(s.t.startsWith('MAN PITCH'))P.stick.y=.25}}
   else if(cut){P.lever.fill(lever);P.brakeLever=0;cut=false}})
  if(S.over&&!was)calls++;was=S.over
 }
 assert.ok(!S.over,'Warnung ist am Ende weg');return calls
}
test('Klappen draussen und Steigschub: Warnung kommt höchstens einmal',()=>assert.ok(fly({alt:9000,ias:240},g=>{g.P.flapLever=1;g.P.lever.fill(.88)})<=1))
test('Schubregler zielt nie über das Klappentempo',()=>assert.equal(fly({alt:9000,ias:225},g=>{g.P.flapLever=1;g.P.lever.fill(.88);g.A.athrOn();g.A.apOn();g.A.pullSpd(280)}),0))
test('Autopilot sinkt nicht in die Übergeschwindigkeit',()=>assert.equal(fly({alt:30000,ias:290},g=>{g.P.lever.fill(.88);g.A.fcu.alt=5000;g.A.athrOn();g.A.apOn();g.A.pullVs(-6000)}),0))
test('Triebwerksstart: Die Anleitung nennt jeden fehlenden Handgriff und führt zum Ziel',()=>{
 for(const off of [{},{apuBleed:0},{apuM:0},{mode:0},{fire2:1},{apuBleed:0,mode:0,bat1:0}]){
  const t=SCENES.find(s=>s.id==='s13'),g=game(t,airports,ground),{P,S}=g;g.K={X:{},look:{}}
  Object.assign(S.sw,{bat1:1,bat2:1,ext:1,apuM:1,apuS:1,apuBleed:1,mode:1,pumpL:1,pumpC:1,pumpR:1},off)
  let n=0;for(let i=0;i<30*150&&!P.eng[1].on;i++){g.tick();const q=S.startInfo(1);assert.ok(q.t);if(i%30===0&&q.c&&q.c!=='ewd'&&!(q.c==='apuS'&&S.sw.apuS)&&!(q.c==='m2'&&S.sw.m2)){S.sw[q.c]=q.c==='fire2'?0:1;n++}}
  assert.ok(P.eng[1].on,JSON.stringify(off)+' '+S.startInfo(1).t);assert.ok(n<8)
 }
})
test('Notschub hört mit genug Fahrt auf und führt nie in eine endlose Übergeschwindigkeit',()=>{
 const g=game({...L,at:{...L.at,alt:9000,ias:200},steps:[],free:true,events:null},airports,ground),{P,A,S}=g;g.K={X:{},look:{}}
 P.lever.fill(0);A.athrOn();P.brakeLever=1;let seen=false,over=0
 for(let i=0;i<30*400;i++){g.tick(()=>{P.stick.x=0;P.stick.y=!seen?1:0});if(P.floor)seen=true;else if(seen&&!A.ap)A.apOn();if(S.over)over++}
 assert.ok(seen,'Notschub ist angesprungen');assert.ok(!P.floor);assert.equal(over,0);assert.ok(P.lever[0]>.8&&P.brakeLever===0);assert.ok(P.ias>P.speeds().vls&&P.ra>1500)
})
