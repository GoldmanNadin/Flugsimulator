import assert from 'node:assert/strict'
import {game} from '../src/spiel.js'
import {LESSONS} from '../src/schule.js'
import {loadGround,airports} from '../test/load.js'
const {ground}=await loadGround(),g=game({end:'Ankunft in Zürich',id:'frei',to:'LSZH/14',from:'EDDM/26L',w:LESSONS[0].w,steps:[],free:true,scenic:true,at:{type:'runway',flaps:1},ready:true},airports,ground)
const {P,A,C}=g
P.parking=false;P.lever.fill(1);C.help.fly=true
console.log('km',Math.round(A.route.len/1000))
for(let i=0;i<30*7000&&!g.result;i++){
 if(P.ias>P.speeds().vr&&A.phase==='takeoff'&&!A.ap)P.stick.y=Math.max(-.5,Math.min(.6,(A.guid.pitch-P.pitch)*.12))
 if(P.ra>300&&!A.ap&&!A.lost){P.stick.y=0;A.apOn()}
 if(P.touch&&P.gs<40)P.brakes.fill(.6)
 g.tick()
 if(i%9000===0)console.log(g.t|0,A.phase,A.next?.name,P.alt|0,P.fuel|0)
}
console.log(g.t,g.result)
assert.ok(g.result?.pass&&g.t>3600)
