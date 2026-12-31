import test from 'node:test'
import assert from 'node:assert/strict'
import {airports,loadGround} from './load.js'
import {game} from '../src/spiel.js'
import {controls} from '../src/cockpit.js'
import {movable} from '../src/schalter.js'
import {LESSONS} from '../src/schule.js'
const {ground}=await loadGround()
const make=id=>{const g=game(LESSONS.find(l=>l.id===id),airports,ground);g.K=controls(g.P,g.A,g.S,{nd:{}},g.C);g.K.look={};g.K.go=()=>{};return g}
test('Jeder Kippschalter und Drehknopf auf Konsole und Decke bewegt sich im Bild',()=>{
 // Lautstärke- und Funkknöpfe haben keinen Strich, das Trimmrad ist ein Rad ohne Stellung.
 const g=make('l6'),still=[...g.K.ctl.values()].filter(c=>c.zone!=='a'&&(c.angle||c.flip)&&!movable(c.id)&&!/^(audio|radio)/.test(c.id)).map(c=>c.id)
 assert.deepEqual(still,[])
})
test('Startschritt: „Zeig mir“ führt erst zur Parkbremse, dann zum Schub',()=>{
 for(const id of ['l3','l6']){
  const g=make(id),q=g.task.steps.find(s=>/^Parkbremse lösen und Startschub/.test(s.t));if(!q)continue
  assert.equal(q.zeig(g),'parking');assert.match(q.live(g),/PARK BRK/);g.K.act('parking')
  assert.equal(g.P.parking,false);assert.equal(q.zeig(g),'thrust')
 }
})
