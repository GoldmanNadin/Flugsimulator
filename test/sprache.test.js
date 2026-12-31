import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {airports} from './load.js'
import {TEXT,plan,controller} from '../src/sprache.js'
import {LINES,stepLines} from '../src/schule.js'
import {names,pickStand,stands,taxiOut,taxiIn} from '../src/boden.js'
import {ends,runway} from '../src/nav.js'
import {city,say} from '../src/flug.js'
import {fill} from '../src/durchsagen.js'
import {RAD} from '../src/math.js'
const there=(role,text)=>{const p=plan(role,text);assert.ok(p,role+' kann das nicht sagen: '+text);for(const o of p)assert.ok(existsSync(new URL('../assets/ton/'+o.id+'.mp3',import.meta.url)),'Aufnahme fehlt: '+o.id);return p}
test('Alle Sätze von Fluglehrer, Flugzeug, Copilot, Turm, Radar, Funk und Kabine sind aufgenommen',()=>{
 for(const [role,l] of Object.entries(TEXT))for(const t of l)there(role,t)
 for(const [role,l] of [['lehrer',stepLines().map(l=>l[1])],['gpws',LINES.gpws],['kopilot',LINES.kopilot],['turm',LINES.turm]])for(const t of Object.values(l))assert.equal(there(role,t).length,1,t)
})
test('Jeder Rollweg, jede Position und jede Bahn lässt sich aussprechen',()=>{
 for(const ap of airports){
  for(const s of stands(ap))for(const role of ['turm','du'])there(role,(role==='du'?'Position ':'Rollen Sie zur Parkposition ')+s.name)
  for(const [,,n] of ap.taxi)if(n)for(const role of ['turm','du'])there(role,'über '+n)
  for(const n of ends(ap)){
   const r=runway(ap,n),s=pickStand(ap,1),o=taxiOut(ap,s,r),i=taxiIn(ap,r.x+Math.sin(r.brg*RAD)*1400,r.z-Math.cos(r.brg*RAD)*1400,r.brg,r,s)
   for(const w of [o,i])if(names(w).length)there('turm','Rollen Sie zum Rollhalt Bahn '+say(n.replace(/\D/,''))+' über '+names(w).join(', '))
  }
  there('turm','Appenzell drei zwo null, '+city(ap)+' ruft Sie.')
 }
})
test('Höhen, Zahlen und Durchsagen werden richtig zerlegt',()=>{
 const w=(r,t)=>there(r,t).map(o=>o.id.slice(r.length+1)).join(' ')
 assert.equal(w('kopilot','Weiter steigen auf 24000 Fuss'),'weiter-steigen-auf flugflaeche zwo vier null')
 assert.equal(w('kopilot','Sinkflug auf 3500 Fuss'),'sinkflug-auf drei tausend fuenf hundert fuss')
 assert.equal(w('kopilot','Klappen FULL'),'klappen-voll');assert.equal(w('turm','Lufthansa 217'),'lufthansa zwo eins sieben')
 assert.equal(w('kabine','-3'),'minus drei');assert.equal(w('kabine','Es ist 14 Uhr 5'),'es-ist vierzehn uhr fuenf')
 for(let n=0;n<13000;n+=n<60?1:100)there('kabine',String(n));for(let n=0;n<1000;n+=10)there('kabine',String(n))
 there('kabine',fill('Willkommen in {ziel}. Es ist {uhrzeit} Uhr.',{P:{alt:0,gs:0},A:{},to:{ap:'LOWS'},airports,env:{clock:()=>14.5}}))
 assert.equal(plan('kabine','Heute gibt es Käsefondue.'),null)
 assert.equal(controller('Du'),'du');assert.equal(controller('München Radar'),'radar');assert.equal(controller('Turm Linz'),'turm')
})
