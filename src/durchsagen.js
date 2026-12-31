// Eigene Durchsagen an die Fluggäste: Texte, Platzhalter und der Zeitpunkt. Alles bleibt auf diesem Gerät.
import {city} from './flug.js'
import {FT} from './math.js'
import {PILOT} from './sprache.js'
export const WHEN={hand:'Nur auf Knopfdruck',einsteigen:'Beim Einsteigen',fertig:'Wenn alle an Bord sind',start:'Nach dem Start',reise:'Im Reiseflug',sinken:'Beim Sinkflug',gelandet:'Nach der Landung'}
export const WORDS={name:'Dein Name',ziel:'Zielort',start:'Startort',hoehe:'Höhe in Metern',tempo:'Tempo in km/h',minuten:'Restliche Flugzeit',uhrzeit:'Uhrzeit',temperatur:'Temperatur am Ziel'}
const FIRST=[
 ['Begrüssung','hand','Guten Tag, meine Damen und Herren, und herzlich willkommen an Bord von Appenzell Air. Mein Name ist {name}, ich bin heute Ihr Captain auf dem Flug nach {ziel}. Bitte schnallen Sie sich an und lehnen Sie sich zurück.'],
 ['Reiseflug','hand','Hier spricht {name} aus dem Cockpit. Wir fliegen jetzt {hoehe} Meter hoch und sind {tempo} Kilometer pro Stunde schnell. In rund {minuten} Minuten sind wir in {ziel}.'],
 ['Sinkflug','hand','Meine Damen und Herren, wir beginnen jetzt mit dem Sinkflug nach {ziel}. Dort sind es {temperatur} Grad. Bitte schnallen Sie sich wieder an.'],
 ['Nach der Landung','hand','Willkommen in {ziel}. Es ist {uhrzeit} Uhr. Bitte bleiben Sie angeschnallt, bis das Flugzeug steht. Vielen Dank, dass Sie mit Appenzell Air geflogen sind.'],
]
export const MAX=600
export function open(store=globalThis.localStorage){ // Liste lesen und speichern
 let d=null;try{d=JSON.parse(store.getItem('flug.durchsagen'))}catch{}
 const ok=d&&Array.isArray(d.list),B={name:ok&&typeof d.name==='string'&&d.name.trim()||PILOT,list:ok?d.list.filter(q=>q&&q.id&&typeof q.text==='string'):FIRST.map(([title,when,text],i)=>({id:'v'+i,title,when,text,rec:false}))}
 B.save=()=>{try{store.setItem('flug.durchsagen',JSON.stringify({name:B.name===PILOT?'':B.name,list:B.list}));return true}catch{return false}}
 B.put=q=>{q.title=q.title.trim().slice(0,40)||'Durchsage';q.text=q.text.trim().slice(0,MAX);if(!WHEN[q.when])q.when='hand';const i=B.list.findIndex(o=>o.id===q.id);if(i<0)B.list.push(q);else B.list[i]=q;return B.save()}
 B.drop=id=>{B.list=B.list.filter(q=>q.id!==id);return B.save()}
 return B
}
export function fill(text,g,name=''){ // Platzhalter durch die Werte dieses Flugs ersetzen
 const P=g?.P,A=g?.A,clock=g?.env?.clock?.()??12,min=Math.floor(clock*60+.5)%1440,to=g?.to&&g.airports.find(a=>a.id===g.to.ap)
 const v={name:name||'Ihr Captain',ziel:to?city(to):'unserem Ziel',start:g?.from?city(g.from.ap):'unserem Startort',
  hoehe:P?Math.round(P.alt*FT/100)*100:10000,tempo:P?Math.round(P.gs*1.852/10)*10:800,
  minuten:A&&P&&A.left>0&&P.gs>100?Math.max(1,Math.round(A.left/(P.gs*.5144)/60)):'wenigen',
  uhrzeit:Math.floor(min/60)+(min%60?' Uhr '+min%60:''),temperatur:Math.round(15+(g?.env?.weather?.dT||0)-(to?.elev||400)*.0065)}
 return text.replace(/\{(\p{L}+)\}/gu,(m,k)=>v[k.toLowerCase()]??m).replace(/(Uhr \d+) Uhr/g,'$1')
}
const TEST={
 einsteigen:g=>g.M?.phase==='gate'&&g.M.turn.t>12&&!g.M.turn.done,
 fertig:g=>['gate','push'].includes(g.M?.phase)&&g.M.turn?.done,
 start:g=>g.P.air&&!g.P.touch&&g.P.ra>3500&&g.flags.paBoden,
 reise:g=>g.P.air&&g.A.phase==='cruise'&&g.P.ra>3500,
 sinken:g=>g.P.air&&g.A.phase==='descent'&&g.P.ra>3500,
 gelandet:g=>g.P.touch&&g.P.onGround&&g.P.gs<30,
}
export function due(list,g){ // Welche Durchsage ist jetzt von selbst dran? Jede kommt nur einmal je Flug.
 if(g.P.onGround&&!g.P.touch)g.flags.paBoden=1
 const q=list.find(q=>TEST[q.when]&&!g.flags['pa'+q.id]&&TEST[q.when](g));if(q)g.flags['pa'+q.id]=1
 return q||null
}
// ---- Aufnahmen der eigenen Stimme liegen in der Datenbank des Browsers ----
const kept=new Map()
const base=()=>new Promise((ok,no)=>{const r=indexedDB.open('flug',1);r.onupgradeneeded=()=>r.result.createObjectStore('stimme');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})
const ask=async(mode,fn)=>{const d=await base();try{return await new Promise((ok,no)=>{const t=d.transaction('stimme',mode),r=fn(t.objectStore('stimme'));t.oncomplete=()=>ok(r.result);t.onerror=t.onabort=()=>no(t.error)})}finally{d.close()}}
export const voices={
 async get(id){if(kept.has(id))return kept.get(id);try{return await ask('readonly',s=>s.get(id))||null}catch{return null}},
 async put(id,data){kept.set(id,data);try{await ask('readwrite',s=>s.put(data,id));return true}catch{return false}}, // false: nur bis zum Schliessen gemerkt
 async drop(id){kept.delete(id);try{await ask('readwrite',s=>s.delete(id))}catch{}},
}
