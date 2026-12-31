import test from 'node:test'
import assert from 'node:assert/strict'
import {airports} from './load.js'
import {MAX,due,fill,open} from '../src/durchsagen.js'
const box=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}}
const flight=()=>({flags:{},airports,from:{ap:'EDDM'},to:{ap:'LOWS'},env:{clock:()=>14.5,weather:{dT:0}},M:{phase:'gate',turn:{t:0,done:false}},A:{phase:'takeoff',left:92600},P:{alt:32808,gs:432,ra:0,onGround:true,air:false,touch:false}})
test('Eigene Durchsagen bleiben gespeichert, lassen sich ändern und löschen',()=>{
 const s=box(),b=open(s),n=b.list.length;b.name='Nadin';assert.ok(b.put({id:'x',title:' Hallo ',text:'a'.repeat(MAX+50),when:'quatsch',rec:false}))
 const c=open(s);assert.equal(c.name,'Nadin');assert.equal(c.list.length,n+1);const q=c.list.at(-1);assert.equal(q.title,'Hallo');assert.equal(q.text.length,MAX);assert.equal(q.when,'hand')
 c.drop('x');assert.equal(open(s).list.length,n);s.setItem('flug.durchsagen','kaputt');assert.equal(open(s).list.length,4)
 assert.equal(open({getItem(){throw Error()},setItem(){throw Error()}}).save(),false)
})
test('Platzhalter werden durch die Werte des Flugs ersetzt',()=>{
 assert.equal(fill('{name}: {start} nach {Ziel}, {hoehe} m, {tempo} km/h, {minuten} min, {uhrzeit} Uhr, {fremd}',flight(),'Nadin'),'Nadin: München nach Salzburg, 10000 m, 800 km/h, 7 min, 14 Uhr 30, {fremd}')
 assert.ok(!/undefined|NaN/.test(fill('{ziel} {hoehe} {minuten} {temperatur} {uhrzeit}',null)))
})
test('Automatische Durchsagen kommen zur richtigen Zeit und nur einmal',()=>{
 const l=['einsteigen','fertig','start','reise','sinken','gelandet','hand'].map(w=>({id:w,when:w,text:w})),g=flight(),next=()=>due(l,g)?.id;assert.equal(next(),undefined)
 g.M.turn.t=20;assert.equal(next(),'einsteigen');assert.equal(next(),undefined);g.M.turn.done=true;assert.equal(next(),'fertig')
 Object.assign(g.P,{air:true,onGround:false,ra:5000});g.M.phase='air';assert.equal(next(),'start');g.A.phase='cruise';assert.equal(next(),'reise');g.A.phase='descent';assert.equal(next(),'sinken')
 Object.assign(g.P,{air:false,onGround:true,touch:true,gs:20,ra:0});assert.equal(next(),'gelandet');assert.equal(next(),undefined)
})
