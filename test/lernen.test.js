import test from 'node:test'
import assert from 'node:assert/strict'
import {airports,loadGround} from './load.js'
import {game} from '../src/spiel.js'
import {LESSONS,SCENES} from '../src/schule.js'
import {METERS,reading} from '../src/lesen.js'
import {alarms,control,VOICE} from '../src/alarm.js'
import {controls} from '../src/cockpit.js'
const {ground}=await loadGround()
const start=(t,easy=true)=>{const g=game(t,airports,ground);g.K={X:{},act(){},go(){}};g.P.easy=easy;return g}
const hold=(g,x,y,s)=>{for(let i=0;i<s*30;i++){g.P.stick.x=x;g.P.stick.y=y;g.tick()}}
for(const easy of [true,false])test('Nase und Neigung bleiben nach dem Loslassen stehen, Steuerung '+(easy?'leicht':'echt'),()=>{
 const g=start(LESSONS[1],easy);hold(g,0,.62,1.5);hold(g,0,0,1);const p=g.P.pitch;assert.ok(p>6)
 hold(g,0,0,8);assert.ok(Math.abs(g.P.pitch-p)<.8,p+' → '+g.P.pitch)
 hold(g,-.62,0,2);hold(g,0,0,1);const r=g.P.roll;assert.ok(r<-8);hold(g,0,0,6);assert.ok(Math.abs(g.P.roll-r)<2,r+' → '+g.P.roll)
})
test('Lektion 2 gelingt, wenn man nur den angezeigten Tasten folgt',()=>{
 const g=start(LESSONS[1]);let x=0,y=0
 for(let i=0;i<30*300&&!g.result;i++){
  const tip=reading(g,g.current())?.tip||''
  if(i%6===0){x=tip.startsWith('←')?-.62:tip.startsWith('→')?.62:0;y=tip.startsWith('↓')||tip.startsWith('Weiter ziehen')?.62:tip.startsWith('↑')?-.62:0}
  g.P.stick.x=x;g.P.stick.y=y;g.tick()
 }
 assert.ok(g.result?.pass,'Schritt '+(g.step+1)+' '+JSON.stringify(reading(g,g.current())?.rows.map(r=>r.now+' / '+r.goal)))
})
test('Jede Ablesehilfe hat eine Stelle, einen Text und gültige Werte',()=>{
 for(const l of [...LESSONS,...SCENES]){const g=start(l);g.tick();for(const q of l.steps)for(const r of reading(g,q)?.rows||[]){assert.ok(METERS[r.k].wo&&r.now&&!/NaN|undefined/.test(r.now+(r.goal??'')),l.id+r.now+r.goal);assert.ok(METERS[r.k].at(g).every(Number.isFinite))}}
})
test('Alle Pannen erscheinen auf Deutsch, die Schritte zeigen auf echte Schalter',()=>{
 const g=start(LESSONS[1]),{P,A,S,C}=g,K=controls(P,A,S,{nd:{}},C),seen=new Set(),check=()=>{for(const a of alarms(g)){seen.add(a.id);assert.notEqual(a.t,a.en,a.id);assert.ok(a.de);for(const s of a.steps){assert.ok(s.de);if(s.c&&s.c!=='nd')assert.ok(K.ctl.has(s.c),a.id+' → '+s.c)}}}
 for(const k of ['fire1','fire2','eng1','eng2','hydG','hydY','gen1','gen2','elac1','sec1','fac2','cargo1','cargo2']){S.fail[k]=1;for(let i=0;i<20;i++)g.tick();check();delete S.fail[k]}
 for(const k of ['fire0','fire1','hydG','hydY','gen1','gen2','elac1','cargo1','cargo2'])assert.ok(seen.has(k),k+' fehlt: '+[...seen])
 for(const v of Object.values(VOICE))for(const s of v.steps)assert.ok(!s.c||K.ctl.has(s.c),v.id+' → '+s.c)
 assert.equal(control('AGENT 1',{id:'fire1'}),'agent21')
})
