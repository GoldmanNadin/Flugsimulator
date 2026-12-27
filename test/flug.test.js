import test from 'node:test'
import assert from 'node:assert/strict'
import {airports,loadGround} from './load.js'
import {game} from '../src/spiel.js'
import {LESSONS,SKY} from '../src/schule.js'
import {CHECKS} from '../src/checks.js'
import {info} from '../src/info.js'
const {ground}=await loadGround()
const make=(f={},from='LOWS/15',to='EDDM/26R',help={gear:true,flaps:true,fcu:true})=>game({id:'frei',title:'Test',from,to,at:{type:'runway',flaps:1},hour:12,free:true,help,w:{...LESSONS[0].w,...SKY.wolkig,wind:{dir:150,kt:6}},steps:[],flight:{start:'stand',seed:4,load:{pax:140,cargo:1000,fuel:5500},...f}},airports,ground)
const go=(g,s,until)=>{for(let i=0;i<s*30;i++){const q=g.current();if(q?.do&&g.elapsed%2<.04)q.do(g);g.tick();if(until?.(g))return true}return false}
test('Vom Parkplatz bis zur Startfreigabe',()=>{
 const g=make();assert.ok(!g.P.eng[0].on&&g.P.parking)
 assert.ok(go(g,200,g=>g.M.phase==='start'),'zurückgeschoben');assert.ok(g.M.clear.push)
 assert.ok(go(g,200,g=>g.M.phase==='taxi'),'Rollen');assert.ok(g.P.eng[0].on&&g.P.eng[1].on);assert.ok(g.P.tos&&g.A.perf.block===5500)
 assert.ok(go(g,900,g=>g.M.clear.takeoff),'Startfreigabe');assert.deepEqual(g.M.hits,[]);assert.ok(!g.P.strike)
})
test('30 s zurück stellt Funk, Verkehr und Schlepper wieder her',()=>{
 const g=make();go(g,300,g=>g.M.phase==='push'&&g.M.push>8)
 const t=g.t,push=g.M.push,x=g.T.list.map(o=>[...o.pos]),clear=g.M.clear;for(let i=0;i<30*29;i++)g.tick()
 assert.ok(g.M.push>push+5);g.rewind();assert.ok(Math.abs(g.t-t)<2.1);assert.ok(Math.abs(g.M.push-push)<3)
 assert.equal(g.M.clear,clear);g.T.list.forEach((o,i)=>assert.ok(o.pos[1]<-1e4&&x[i][1]<-1e4||Math.hypot(o.pos[0]-x[i][0],o.pos[2]-x[i][2])<160));go(g,1);assert.ok(Number.isFinite(g.P.pos[0]))
})
test('Falsche Rückmeldung und Start ohne Freigabe fallen auf',()=>{
 const g=make({},undefined,undefined,{});g.funk.pick(0);go({...g,current:()=>null},0);for(let i=0;i<30*5;i++)g.tick()
 assert.ok(g.M.rad.pending);g.funk.pick(g.funk.options().findIndex(o=>!o.ok&&!o.repeat));assert.equal(g.M.hits.length,1);assert.ok(!g.M.clear.push)
 g.funk.pick(g.funk.options().findIndex(o=>o.ok));assert.ok(g.M.clear.push)
 const r=make({start:'runway'},undefined,undefined,{});r.P.parking=false;r.P.lever.fill(1);for(let i=0;i<30*25;i++)r.tick();assert.ok(r.M.hits.includes('Ohne Startfreigabe losgerollt'))
})
test('Bordrechner: eintippen, Vorschlag, Fehler, neues Ziel',()=>{
 const g=make(),m=g.mcdu,type=t=>{for(const c of t)m.key(c)}
 m.key('INIT');type('SWR44');m.key('L3');assert.equal(g.A.perf.flt,'SWR44');assert.equal(m.scratch,'')
 type('XX');m.key('R1');assert.equal(m.msg.t,'FORMAT ERROR');m.key('CLR');m.key('CLR');m.key('CLR');assert.equal(m.scratch,'')
 type('240');m.key('L6');assert.equal(g.A.route.cruise,24000)
 type('LOWS/LSZH');m.key('R1');assert.equal(g.to.ap,'LSZH');assert.equal(g.A.route.to.ap,'LSZH')
 m.key('PERF');type('138');m.key('L1');assert.equal(g.P.tos.v1,138);m.key('L2');assert.ok(g.P.tos.vr>120)
 for(const p of ['FPLN','PERF','PROG','INIT','DIR','FUEL','RAD','ATC','DATA','SEC']){m.key(p);assert.ok(m.view().rows.length>3,p);m.draw({},()=>{});m.key('NEXT');m.draw({},()=>{})}
 m.key('FPLN');const n=g.A.route.legs.length;type('SBG');m.key('L2');assert.equal(g.A.route.legs.length,n+1);assert.ok(Number.isFinite(g.A.route.len))
})
test('Checklisten zeigen auf beschriebene Schalter und lassen sich abarbeiten',()=>{
 for(const l of Object.values(CHECKS))for(const q of l.list){assert.ok(q.c&&q.soll&&q.do);assert.ok(info(q.c),q.c)}
})
