// Bewegliche Schalter im Cockpitbild: Aus dem Foto wird für jede Stellung ein kleines Bild gebaut.
// Alle Masse sind Bildpunkte im Foto, gemessen von der Mitte des Schalters.
const RAD=Math.PI/180
const TOGGLE={art:'kipp',r:[34,58],mitte:3},SMALL={art:'kipp',r:[31,38],mitte:0}
const TURN={
 ir1:{x:-17,y:-17,r:29,foto:-.6},ir2:{x:-17,y:-17,r:29,foto:-.6},ir3:{x:-17,y:-17,r:29,foto:-.6},
 wiperL:{x:-18,y:23,r:39,foto:.7},wiperR:{x:19,y:23,r:39,foto:.7},
 brU:{x:0,y:-9,r:17,foto:-.8},brL:{x:0,y:-7,r:17,foto:-.8}
}
const KIND={
 parking:{art:'park'},m1:{art:'master'},m2:{art:'master'},mode:{art:'mode'},
 // Diese drei zeigt das Foto senkrecht von vorn, der Hebel dazu kommt vom Nachbarschalter.
 strobe:{...TOGGLE,wie:'wing',foto:.5},beacon:{...TOGGLE,wie:'wing',foto:.5},nav:{...TOGGLE,wie:'wing',foto:.5},
 wing:TOGGLE,turnoff:TOGGLE,land:TOGGLE,nose:TOGGLE,dome:TOGGLE,seat:SMALL,smoke:SMALL,emer:SMALL,
 // Temperaturregler sind im echten Cockpit Drehknöpfe, im Foto aber Kippschalter.
 temp0:{art:'dreh',wie:'ir2'},temp1:{art:'dreh',wie:'ir2'},temp2:{art:'dreh',wie:'ir2'},cargoT:{art:'dreh',wie:'ir2'},
 ...Object.fromEntries(Object.keys(TURN).map(id=>[id,{art:'dreh'}]))
}
export const movable=id=>id in KIND
export function buildSwitches(find,photo){
 const cache=new Map()
 function build(c,q,v){
  const o=q.wie?find(q.wie):c,{img,k}=photo(c),R=q.art==='park'?96:q.art==='master'?80:64
  const make=()=>{const cv=document.createElement('canvas');cv.width=cv.height=R*2;const g=cv.getContext('2d');g.translate(R,R);return [cv,g]}
  const [cv,g]=make()
  // Ausschnitt des Fotos, dx und dy verschieben die Stelle, von der er stammt
  const put=(h,from=o,dx=0,dy=0)=>h.drawImage(img,(from.x-R+dx)*k,(from.y-R+dy)*k,2*R*k,2*R*k,-R,-R,2*R,2*R)
  // weicher Rand, damit keine Kante im Blech entsteht
  const soft=(path,edge,draw)=>{
   const [layer,h]=make();draw(h)
   const [mask,m]=make();m.filter='blur('+edge+'px)';m.beginPath();path(m);m.fill()
   h.setTransform(1,0,0,1,0,0);h.globalCompositeOperation='destination-in';h.drawImage(mask,0,0);g.drawImage(layer,-R,-R)
  }
  const cut=(path,draw)=>{g.save();g.beginPath();path(g);g.clip();draw(g);g.restore()}
  const box=(x,y,w,h,r=0)=>p=>p.roundRect(x,y,w,h,r),disc=(x,y,r)=>p=>p.arc(x,y,r,0,7)
  if(q.art==='kipp'){
   const [a,b]=q.r
   if(v===.5)soft(box(-a,-b,2*a,2*b,14),3,h=>put(h,q.foto===.5?c:find('strobe')))
   else soft(box(-a,q.mitte-b,2*a,2*b,14),3,h=>{if(v===1){h.translate(0,2*q.mitte);h.scale(1,-1)}put(h)})
  }
  if(q.art==='master')cut(box(-31,-75,60,154,6),h=>{if(!v){h.translate(0,4);h.scale(1,-1)}put(h)})
  if(q.art==='dreh'){
   const t=TURN[q.wie||c.id]
   if(q.wie)soft(box(-54,-56,102,102,30),4,h=>put(h))
   cut(disc(t.x,t.y,t.r),h=>{h.translate(t.x,t.y);h.rotate(t.foto-v);h.translate(-t.x,-t.y);put(h)})
  }
  if(q.art==='mode'){
   cut(p=>{p.moveTo(0,0);p.arc(0,0,58,-106*RAD,-74*RAD)},h=>{h.rotate(-38*RAD);put(h)})
   g.save();g.rotate(-v);cut(p=>{disc(0,0,28)(p);p.rect(-5,-49,10,30)},h=>put(h));g.restore()
  }
  if(q.art==='park'){
   // Hebel im Foto mit dem Blech daneben zudecken, dann Nabe und Hebel in der wirklichen Stellung zeichnen
   soft(box(-27,-76,52,158,10),4,h=>put(h,c,-58,0))
   for(const w of [0,90]){g.save();g.rotate(w*RAD);cut(p=>{p.arc(0,0,32,-52*RAD,52*RAD);p.lineTo(0,0);p.closePath();p.moveTo(0,0);p.arc(0,0,32,128*RAD,232*RAD);p.closePath()},h=>put(h));g.restore()}
   g.fillStyle='#20262c';g.beginPath();disc(0,0,24)(g);g.fill()
   g.save();g.rotate((v?1:-1)*42*RAD)
   g.save();g.shadowColor='rgba(5,10,16,.65)';g.shadowBlur=9;g.shadowOffsetX=5;g.shadowOffsetY=8;g.fillStyle='#d8d8d2';g.beginPath();box(-18,-65,35,134,9)(g);g.fill();g.restore()
   cut(box(-18.5,-65.5,36,136,9),h=>put(h));g.restore()
  }
  return {cv,R}
 }
 // Liefert das Bild zur jetzigen Stellung oder nichts, wenn das Foto schon stimmt.
 return c=>{
  const q=KIND[c.id];if(!q)return
  const v=c.angle?+c.angle().toFixed(2):c.flip()
  const same=q.art==='kipp'?v===(q.foto??0):q.art==='master'?v:q.art==='mode'?!v:q.art==='dreh'&&!q.wie&&Math.abs(v-TURN[c.id].foto)<.01
  if(same)return
  const key=c.id+' '+v;let s=cache.get(key)
  if(!s){if(cache.size>160)cache.clear();cache.set(key,s=build(c,q,v))}
  return s
 }
}
