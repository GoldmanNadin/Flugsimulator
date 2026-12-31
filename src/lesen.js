// Ablesehilfe: sagt zu jedem Lernschritt, welche Zahl zählt, wo sie genau steht, wie sie jetzt ist und welche Taste hilft.
// Orte sind Punkte auf dem Fluglage-Bildschirm (600 × 600) oder in den Fenstern des Autopiloten (512 × 76).
import {abs,clamp,deg360,diff,RAD,round} from './math.js'
const vz=f=>{const a=abs(f),y=a<1000?a*.055:a<2000?55+(a-1000)*.032:87+(Math.min(a,6000)-2000)*.0065;return 300-Math.sign(f)*y}
const course=v=>String(round(deg360(v))%360||360).padStart(3,'0')
// at = [Mitte x, Mitte y, Breite, Höhe] der Markierung, view = Ausschnitt der Lupe (4:3)
export const METERS={
 pitch:{n:'Nase',s:'pfd',u:'°',get:g=>g.P.pitch,at:()=>[285,300,60,44],view:[165,210,240,180],
  wo:'Mitte des linken Bildschirms. Das gelbe Kästchen ist deine Nase. Die weisse Linie, auf der es liegt, ist die Gradzahl. Blau heisst Nase oben, braun heisst Nase unten.'},
 roll:{n:'Neigung',s:'pfd',u:'°',get:g=>g.P.roll,at:g=>{const a=clamp(-g.P.roll,-70,70)*RAD;return [285+136*Math.sin(a),300-136*Math.cos(a),38,38]},view:[145,110,280,210],
  show:v=>abs(v)<.5?'gerade':round(abs(v))+'° '+(v<0?'links':'rechts'),
  wo:'Oben am Rand der blauen Kugel. Das gelbe Dreieck wandert an den Strichen entlang: Die Striche stehen für 10, 20, 30 und 45 Grad.'},
 alt:{n:'Höhe',s:'pfd',u:' Fuss',get:g=>g.A.indicated(),at:()=>[498,300,100,72],view:[410,233,180,135],step:10,
  wo:'Rechts neben der blauen Kugel, im gelben Rahmen. Das ist deine Höhe in Fuss.'},
 vs:{n:'Steigen',s:'pfd',u:' Fuss/min',get:g=>g.P.vs,at:g=>[572,vz(g.P.vs)+(abs(g.P.vs)>200?g.P.vs>0?-10:10:0),50,40],view:[312,192,288,216],step:50,
  show:v=>abs(v)<50?'0':(v>0?'+':'−')+round(abs(v)/50)*50,
  wo:'Ganz rechts am Rand. Der Zeiger waagrecht heisst: weder steigen noch sinken. Die kleine Zahl daneben mal 100 ergibt Fuss pro Minute.'},
 hdg:{n:'Kurs',s:'pfd',u:'°',get:g=>g.A.magHdg(),at:()=>[285,526,64,50],view:[185,432,200,150],show:course,turn:true,
  wo:'Ganz unten am Bildschirm, unter dem gelben Strich. Die Zahlen sind ohne letzte Null: 18 heisst 180.'},
 ias:{n:'Tempo',s:'pfd',u:' Knoten',get:g=>g.P.ias,at:()=>[72,300,96,48],view:[0,225,200,150],
  wo:'Links neben der blauen Kugel, beim gelben Strich. Das graue Band läuft durch, der gelbe Strich zeigt auf dein Tempo.'},
 ra:{n:'Höhe über Boden',s:'pfd',u:' Fuss',get:g=>g.P.ra,at:()=>[285,440,92,38],view:[165,345,240,180],step:10,
  wo:'Unten in der blauen und braunen Kugel, die grüne Zahl. Sie erscheint erst unter 2500 Fuss über dem Boden.'},
 fcuSpd:{n:'SPD-Fenster',s:'fcuLinks',u:' Knoten',get:g=>g.A.fcu.spd,at:()=>[110,46,150,54],view:[0,0,280,76],wo:'Oben unter der Frontscheibe, im linken Fenster unter SPD.'},
 fcuHdg:{n:'HDG-Fenster',s:'fcuLinks',u:'°',get:g=>g.A.fcu.hdg,at:()=>[360,46,150,54],view:[232,0,280,76],show:course,turn:true,wo:'Oben unter der Frontscheibe, im linken Fenster unter HDG.'},
 fcuAlt:{n:'ALT-Fenster',s:'fcuRechts',u:' Fuss',get:g=>g.A.fcu.alt,at:()=>[218,46,215,54],view:[70,0,280,76],wo:'Oben unter der Frontscheibe, im rechten Fenster unter ALT.'}
}
export const OVERVIEW=['ias','pitch','roll','alt','vs','hdg','ra']
const text=(m,v)=>v==null?'– – –':m.show?m.show(v):String(round(v/(m.step||1))*(m.step||1)).replace('-','−')
// Welche Bewegung bringt die Zahl zum Ziel?
function action(k,d,g,o){
 const up=o.touch?'Kreis nach unten ziehen':(o.invert?'↑':'↓')+' drücken',down=o.touch?'Kreis nach oben schieben':(o.invert?'↓':'↑')+' drücken'
 const left=o.touch?'Kreis nach links':'← drücken',right=o.touch?'Kreis nach rechts':'→ drücken'
 if(k==='vs'&&g.P.vsGo!=null&&!g.A.ap){
  const rest=g.P.vs+d-g.P.vsGo;if(abs(rest)<Math.min(200,o.tol||200))return 'Loslassen und warten, der Zeiger kommt nach'
  d=rest
 }
 if(k==='pitch'||k==='vs')return d>0?up+': Nase hoch':down+': Nase runter'
 if(k==='roll')return d<0?left+': nach links neigen':right+': nach rechts neigen'
 if(k==='hdg'){
  const bank=g.P.roll
  if(abs(d)<abs(bank)*.45&&d*bank>0)return bank<0?right+': Flügel gerade stellen':left+': Flügel gerade stellen'
  if(d*bank>0&&abs(bank)>10)return 'Gut so. Warten, die Zahl läuft'
  return d<0?left+': Linkskurve':right+': Rechtskurve'
 }
 if(k==='fcuAlt'||k==='fcuSpd'||k==='fcuHdg')return o.touch?'Knopf antippen, dann '+(d>0?'+':'−'):'Mausrad über dem Knopf '+(d>0?'nach oben':'nach unten')
 return ''
}
// z eines Schritts: {m, v, tol} oder {m} zum blossen Ablesen. v darf eine Funktion sein.
export function reading(g,q,o={}){
 if(!q?.z)return null
 const rows=[q.z].flat().map(z=>{
  const m=METERS[z.m],now=m.get(g),v=typeof z.v==='function'?z.v(g):z.v,tol=z.tol||0
  if(v==null)return {k:z.m,m,name:m.n,now:text(m,now)+(now==null||m.show&&z.m==='roll'?'':m.u),ok:null}
  const d=now==null?1:m.turn?diff(v,now):v-now,ok=now!=null&&(z.min?d<=0:abs(d)<=tol)
  return {k:z.m,m,v,d,ok,name:m.n,now:text(m,now)+(now==null||z.m==='roll'?'':m.u),goal:(z.min?'mindestens ':'')+text(m,v)+(z.m==='roll'?'':m.u),
   do:ok?'':z.do||action(z.m,d,g,{...o,tol})}
 })
 const open=rows.find(r=>r.ok===false),main=open||rows[0],stick=rows.some(r=>r.ok!=null&&/^(pitch|roll|vs)$/.test(r.k))
 return {rows,main,done:!open&&rows.some(r=>r.ok),tip:open?open.do:rows.some(r=>r.ok)?stick&&(abs(g.P.stick.x)>.03||abs(g.P.stick.y)>.03)?'Jetzt loslassen!':'Passt! So lassen':'',
  hold:!open&&q.hold?clamp(g.held/q.hold,0,1):0}
}
