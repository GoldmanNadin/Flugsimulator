import test from 'node:test'
import assert from 'node:assert/strict'
import {airports,loadGround} from './load.js'
import {game} from '../src/spiel.js'
import {LESSONS,SCENES} from '../src/schule.js'
const {ground}=await loadGround()
test('Alle Aufgaben laden und pausieren',()=>{
 for(const t of [...LESSONS,...SCENES]){
  const g=game(t,airports,ground)
  g.K={X:{}};g.tick()
  assert.ok(Number.isFinite(g.P.alt),t.id)
  g.paused=true;const time=g.t;g.tick();assert.equal(g.t,time)
 }
})
test('30 Sekunden zurück vor dem Vogelschlag',()=>{
 const g=game(SCENES[8],airports,ground)
 for(let i=0;i<960;i++)g.tick()
 assert.ok(g.flags.birds)
 g.rewind()
 assert.ok(Math.abs(g.t-2)<.01)
 assert.ok(!g.flags.birds&&!g.P.eng[0].fail)
 for(let i=0;i<180;i++)g.tick()
 assert.ok(g.flags.birds&&g.P.eng[0].fail)
})
