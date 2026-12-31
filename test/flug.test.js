import test from 'node:test'
import assert from 'node:assert/strict'
import {airports,loadGround} from './load.js'
import {game} from '../src/spiel.js'
import {LESSONS,SKY} from '../src/schule.js'
import {CHECKS} from '../src/checks.js'
import {info} from '../src/info.js'
import {buildRoute,pathAlt} from '../src/nav.js'
import {suggest} from '../src/flug.js'
import {ahead} from '../src/geo.js'
import {FT,NM} from '../src/math.js'
import {crew,dock,progress,TURN} from '../src/abfertigung.js'
import {stands} from '../src/boden.js'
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
 const g=make({},undefined,undefined,{});assert.ok(!g.funk.options().some(o=>/schieb/i.test(o.k)),'erst nach dem Einsteigen');g.M.turn.fast=true;for(let i=0;i<30*14;i++)g.tick();assert.ok(g.M.turn.done);g.funk.pick(0);go({...g,current:()=>null},0);for(let i=0;i<30*5;i++)g.tick()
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
test('Alle Strecken zwischen den Flughäfen: Höhe, Berge und Länge passen',()=>{
 const wind={dir:260,kt:7};let n=0
 for(const a of airports)for(const b of airports)if(a!==b){
  const r=buildRoute({from:suggest(a,'dep',wind),to:suggest(b,'arr',wind)}),L=r.legs,name=a.id+'→'+b.id;n++
  let d=0;for(let i=1;i<L.length;i++){assert.ok(L[i].d<260000&&L[i].pa>0,name)
   for(let t=0;t<=1;t+=.05){const x=L[i-1].x+(L[i].x-L[i-1].x)*t,z=L[i-1].z+(L[i].z-L[i-1].z)*t,s=d+L[i].d*t,left=L[i].d*(1-t),alt=Math.min(a.elev/FT+s/NM*260,pathAlt(r,i,left)),over=alt-ground(x,z)/FT
    if(s>9000&&s<r.len-16000&&![a.id,b.id].includes('LOWI'))assert.ok(over>1000,`${name} ${L[i].name}: nur ${Math.round(over)} ft über Grund`)}
   d+=L[i].d}
 }
 assert.equal(n,airports.length*(airports.length-1))
})
test('Zurückschieben endet auf vielen Parkpositionen sauber',()=>{
 for(const [from,to] of [['LSZH/28','EDDM/26R'],['EDNY/24','LSZH/14'],['EDDS/25','LOWL/26'],['EDJA/24','LOWS/15']])for(const seed of [1,4,7,9]){
  const g=make({seed},from,to);assert.ok(go(g,260,g=>g.M.phase==='start'),from+' '+g.M.stand?.ref);assert.ok(g.P.parking)
 }
})
test('Durchstarten: der Turm führt zu einem neuen Anflug',()=>{
 const g=make({start:'runway'},'LOWS/33','LOWL/26'),{P,A,M}=g,r=g.to
 const [x,z]=ahead(r.x,r.z,r.brg,-2*NM);M.phase='final';M.left=true;M.clear.land=M.clear.app=M.clear.climb=M.clear.desc=M.clear.takeoff=true
 P.place({x,z,hdg:r.brg,alt:r.elev+700,ias:140,gear:1,flaps:3});P.parking=false;A.phase='approach';A.i=A.route.legs.length-1;A.lat='LOC';A.apOn();P.lever.fill(1)
 for(let i=0;i<30*240&&!M.arounds;i++){g.tick();if(P.ra>1500)P.lever.fill(.88)}
 assert.equal(M.arounds,1);assert.equal(M.phase,'air');assert.ok(!M.clear.land);assert.equal(A.lat,'NAV');assert.ok(A.ap)
 for(let i=0;i<30*900&&M.phase!=='final';i++)g.tick()
 assert.equal(M.phase,'final');assert.ok(M.clear.land||M.told||M.rad.pending||M.rad.soon,'wieder im Anflug')
})
test('Abfertigung: Einsteigen läuft, wartet und geht 30 s zurück',()=>{
 const g=make(),load=g.env.desk.sheet.given,wait=s=>{for(let i=0;i<30*s;i++)g.tick()}
 g.P.parking=false;wait(1);assert.ok(g.P.parking&&g.M.phase==='gate','Bremse bleibt zu, solange die Türen offen sind')
 wait(60);const a=progress(g.M,load).pax;assert.ok(a>20&&a<load.pax);const kinds=new Set(crew(g).map(o=>o.k));for(const k of ['fuel','tug','cart','belt','food','man','cone','chock'])assert.ok(kinds.has(k),k)
 wait(29);assert.ok(progress(g.M,load).pax>a);g.rewind();assert.ok(Math.abs(progress(g.M,load).pax-a)<5)
 wait(TURN);assert.ok(g.M.turn.done);assert.equal(progress(g.M,load).pax,load.pax)
 for(const o of crew(g))assert.ok([o.x,o.z,o.h].every(Number.isFinite),o.k)
})
test('Fluggastbrücken gibt es nur nahe am echten Terminal',()=>{
 let n=0;for(const a of airports)for(const s of stands(a)){const d=dock(a,{x:s.pos[0],z:s.pos[1],h:s.h});if(d){n++;assert.ok(d.d>=9&&d.d<=44&&d.h>=5)}}
 assert.ok(n>80,'Brücken: '+n)
})
