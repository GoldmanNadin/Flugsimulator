// Abfertigung am Boden: Einsteigen, Gepäck, Tanken, Verpflegung, Schlepper und Einweiser.
// Alles folgt allein aus der Zeit in M.turn, damit „30 s zurück“ auch hier stimmt. Masse in Metern vom Flugzeug aus: x rechts, z nach hinten.
import {RAD,clamp,smooth} from './math.js'
import {bearing,dist} from './geo.js'

export const TURN=170,GONE=26             // Dauer der Abfertigung (gerafft) und Zeit zum Wegfahren in s
const DOOR=[-1.98,-12.35],SILL=3.02       // vordere linke Tür: Lage und Höhe über Boden
export const world=(b,x,z)=>{const s=Math.sin(b.h*RAD),c=Math.cos(b.h*RAD);return [b.x+x*c-z*s,b.z+x*s+z*c]}
const cross=(a,b,c,d)=>{const o=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);return o(a,b,c)*o(a,b,d)<0&&o(c,d,a)*o(c,d,b)<0}
export const inside=(p,poly)=>{let k=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const [a,b]=poly[i],[d,e]=poly[j];if(b>p[1]!==e>p[1]&&p[0]<(d-a)*(p[1]-b)/(e-b)+a)k=!k}return k}
const cache=new Map()
export function dock(ap,b){ // Wo kommt die Fluggastbrücke aus dem Terminal? null: zu weit weg, dann gibt es eine Treppe
 const key=ap.id+Math.round(b.x)+','+Math.round(b.z);if(cache.has(key))return cache.get(key)
 const D=world(b,...DOOR),s=Math.sin(b.h*RAD),c=Math.cos(b.h*RAD);let best=null
 const near=ap.terminals.filter(([o])=>{let a=1e9,c=-1e9,e=1e9,f=-1e9;for(const [x,z] of o){a=Math.min(a,x);c=Math.max(c,x);e=Math.min(e,z);f=Math.max(f,z)}return D[0]>a-48&&D[0]<c+48&&D[1]>e-48&&D[1]<f+48})
 for(const [poly,h] of near){
  if(h<5||poly.length<4)continue
  for(let i=1;i<poly.length;i++){const [p,q]=[poly[i-1],poly[i]],l=dist(...p,...q);for(let t=0;t<=1;t+=Math.min(1,2/Math.max(l,1))){
   const x=p[0]+(q[0]-p[0])*t,z=p[1]+(q[1]-p[1])*t,d=dist(x,z,...D);if(d<9||d>44||best&&d>=best.d)continue
   const lx=(x-b.x)*c+(z-b.z)*s,lz=-(x-b.x)*s+(z-b.z)*c              // im Bild des Flugzeugs
   if(lx>-5||lz>-4||lx<-26)continue                                 // links vorn, vor dem Flügel
   if(near.some(([o])=>o.some((v,k)=>k&&cross([x+(D[0]-x)*.06,z+(D[1]-z)*.06],D,o[k-1],v))))continue
   best={d,at:[x,z],h}
  }}
 }
 if(best&&near.some(([o])=>inside(D,o)))best=null
 cache.set(key,best);return best
}
export function room(ap,b){ // freier Platz vor der Nase bis zum nächsten Gebäude
 const n=world(b,0,-16.2),e=world(b,0,-60);let m=44
 for(const [poly] of ap.terminals)for(let i=1;i<poly.length;i++)if(cross(n,e,poly[i-1],poly[i])){const [p,q]=[poly[i-1],poly[i]],rx=e[0]-n[0],rz=e[1]-n[1],sx=q[0]-p[0],sz=q[1]-p[1],t=((p[0]-n[0])*sz-(p[1]-n[1])*sx)/(rx*sz-rz*sx);m=Math.min(m,t*44)}
 return m
}
export const newTurn=()=>({t:0,done:false,fast:false,off:0,gpu:0,at:null})
export function progress(M,load){ // was ist schon fertig? Anteile 0…1
 const t=M.turn?.t??TURN,p=(a,b)=>clamp((t-a)/(b-a),0,1)
 return {pax:Math.round(p(12,128)*load.pax),of:load.pax,bags:p(4,112),fuel:p(0,92),food:p(0,60),doors:p(134,TURN)}
}
export function sentence(M,load){
 const q=progress(M,load);if(!M.turn||M.turn.done)return null
 if(q.doors>0)return 'Alle sind an Bord. Türen schliessen, Fahrzeuge fahren weg.'
 return 'Einsteigen '+q.pax+' von '+q.of+' · Gepäck '+(q.bags<1?Math.round(q.bags*100)+' %':'fertig')+' · Tanken '+(q.fuel<1?Math.round(q.fuel*100)+' %':'fertig')
}
export function serve(g,dt){ // läuft bei jedem Rechenschritt
 const M=g.M,T=M.turn;if(!T)return
 if(M.phase==='gate'){
  T.t=Math.min(TURN,T.t+dt*(T.fast?14:1))
  if(T.t>=TURN&&!T.done){T.done=true;g.C.said={t:'Einsteigen beendet, Türen sind zu. Wir sind bereit zum Zurückschieben.',at:g.P.time};g.ton?.('chime')}
 }
 if(T.done&&(!g.S.sw.ext||M.phase!=='gate'))T.gpu+=dt
 if(M.phase==='push')T.at=null
 else if(['start','taxi','hold','line'].includes(M.phase)){T.at??={x:g.P.pos[0],z:g.P.pos[2],h:g.P.hdg};T.off+=dt}
}
// Weg eines Fahrzeugs aus Punkten [x,z], nach s Metern
function spot(pts,s){let i=1;for(;i<pts.length-1;i++){const l=dist(...pts[i-1],...pts[i]);if(s<=l)break;s-=l}const [a,b]=[pts[i-1],pts[i]],l=dist(...a,...b),k=clamp(s/l,0,1);return [a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k]}
function along(pts,s){const p=spot(pts,s),a=spot(pts,Math.max(0,s-2.5)),b=spot(pts,s+2.5);return {x:p[0],z:p[1],h:bearing(...(dist(...a,...p)<.05&&dist(...b,...p)<.05?pts.at(-2):a),...b)}}
const length=pts=>pts.reduce((m,p,i)=>i?m+dist(...pts[i-1],...p):0,0)
const run=t=>t<4?t*t*.7:11.2+(t-4)*5.6     // anfahren, dann rund 20 km/h
export function crew(g){ // Liste aller Dinge, die gerade zu sehen sind: {k: Art, x, z, h, …}
 const M=g.M,out=[];if(!M)return out
 const P=g.P,now=g.t,find=id=>g.airports.find(a=>a.id===id)
 const put=(b,k,x,z,h=0,o={})=>{const [wx,wz]=world(b,x,z);out.push({k,x:wx,z:wz,h:b.h+h,...o})}
 const man=(b,x,z,h,o={})=>put(b,'man',x,z,h,{walk:0,arm:0,seed:x*3+z,...o})
 const T=M.turn
 if(T&&M.stand&&!M.left&&dist(P.pos[0],P.pos[2],...M.stand.pos)<900){
  const ap=find(g.from.ap),b={x:M.stand.pos[0],z:M.stand.pos[1],h:M.stand.h},t=T.t,d=dock(ap,b),load=g.env.desk.sheet.given,q=progress(M,load),fwd=room(ap,b)
  // Fahrzeuge fahren rechts hinaus und hinter dem Heck vorbei davon
  const leave=(k,x,z,h,at,way,o={},back=0)=>{const s=t-at;if(s<=0)return put(b,k,x,z,h,o);const r=run(s),pts=[[x,z],...way];if(r<length(pts)-1){const w=along(pts,r),turn=smooth(back,back+(back?7:5),r);put(b,k,w.x,w.z,h+(((w.h-h)%360+540)%360-180)*turn,{...o,go:r})}}
  const exit=[[17.5,-3],[18.5,12],[17,30],[4,44],[-40,48]]
  bridge(out,b,d,q.doors,ap)
  // Tanken unter dem rechten Flügel
  leave('fuel',12.4,-9.5,180,96,[[14,2],[18.5,14],[17,30],[4,44],[-40,48]])
  if(t<92){hose(put,b,[11.4,-6],[9.6,-1.2]);man(b,10.6,-2.6,20,{arm:1.6})}else if(t<100)man(b,10.6+(t-92)*.2,-3-(t-92)*.8,350,{walk:1})
  // Verpflegung an der vorderen rechten Tür: Der Kasten senkt sich vor dem Wegfahren
  leave('food',6.9,-12.35,270,70,[[12,-14],[16.5,-6],...exit.slice(1)],{lift:1.62*(1-smooth(58,69,t))},5)
  // Gepäck am hinteren Frachtraum
  leave('belt',6.3,8.1,270,118,[[9,10],[18.5,14],...exit.slice(2)],{lift:1-smooth(112,117,t)},3)
  for(let i=0;i<4;i++){const gone=t-121,x=11.4,z=3+i*3.5;if(gone<=0)put(b,i?'cart':'tug',x,z,0,{fill:i?clamp(3.2*(1-q.bags)-(3-i),0,1):0});else{const pts=[[x,24],[x,3],[13,-1],[17.5,2],[18.5,14],[17,30],[4,46],[-40,50]],r=run(gone)+21-i*3.5;if(r<length(pts)-1){const w=along(pts,r);put(b,i?'cart':'tug',w.x,w.z,w.h,{fill:0})}}}
  if(t>4&&t<112)for(let i=0;i<5;i++){const f=((t*.16+i/5)%1),x=9.4-f*6.8;put(b,'bag',x,8.1,i*40%90-45,{y:.95+f*1.28,tint:i+Math.floor(t*.16+i/5)*5})}
  if(t<116){man(b,10.1,6.6,80,{arm:t<112?1+.6*Math.sin(now*2.2):0});man(b,3.4,9.6,300,{arm:.6})}
  // Bodenstrom neben der Nase
  if(T.gpu<14){const r=run(T.gpu),w=along([[3.3,-17.4],[9,-19],[16,-10],[18.5,8]],r);if(r<36){put(b,'gpu',w.x,w.z,T.gpu?w.h:90,{});if(!T.gpu)hose(put,b,[2.2,-17],[.4,-13.6])}}
  // Kegel an Flügelspitzen, Triebwerken und Heck
  if(t<150)for(const [x,z] of [[18.6,3.4],[-18.6,3.4],[7.4,-7.8],[-7.4,-7.8],[0,23]])put(b,'cone',x,z)
  if(M.phase==='gate')for(const s of [-1,1])for(const o of [-1,1])put(b,'chock',s*3.8,1.6+o*.85)
  if(!d)stairs(put,man,b,t,q,load)
  // Schlepper: kommt zum Schluss, schiebt mit und fährt dann weg
  const a=M.phase==='gate'?b:M.phase==='push'?{x:P.pos[0],z:P.pos[2],h:P.hdg}:T.at
  if(a){
   const come=smooth(138,162,t),off=T.off>7?run((T.off-7)*.8):0
   if(!off)put(a,'push',(1-come)*(fwd>17?0:20),-14.7-(1-come)*(fwd>17?Math.min(13,fwd-7):0),0,{})
   else{const w=along([[0,-14.7],[0,-24],[8,-31],[19,-26],[24,-8],[25,60]],off);if(off<100)put(a,'push',w.x,w.z,w.h)}
   // Mitarbeiter mit Kopfhörer geht mit und winkt zum Abschied
   if(t>120){const s=smooth(4,16,T.off),x=-4.2-s*8.5,z=-17-s*7;if(T.off<70&&dist(P.pos[0],P.pos[2],a.x,a.z)<60)man(a,x,z,T.off>16?150:s>0&&s<1?-55:180,{walk:M.phase==='push'&&P.gs>.2||s>0&&s<1?1:0,arm:T.off>16&&T.off<30?2.7+.35*Math.sin(now*5):0,wand:1})}
  }
 }
 if(M.inStand&&P.touch){ // Ankunft: Der Einweiser wartet, Fahrzeuge stehen am Rand bereit
  const s=M.inStand,b={x:s.pos[0],z:s.pos[1],h:s.h},ap=find(g.to.ap),near=dist(P.pos[0],P.pos[2],b.x,b.z);if(near>1500)return out
  const d=dock(ap,b),fwd=room(ap,b),still=near<9&&P.gs<.5&&P.parking,w=M.docked||0
  bridge(out,b,d,1-smooth(3,20,w),ap)
  const side=fwd<9,stop=near<2.5||P.gs<.3&&near<9
  man(b,side?-9.5:0,-16.4-(side?1:Math.min(12,fwd-3)),side?150:180,{arm:near>140?0:stop?3:2.15+.75*Math.sin(now*3.4),wand:1})
  put(b,'fuel',23,-10,180);for(let i=0;i<4;i++)put(b,i?'cart':'tug',20.6,4+i*3.5,0,{fill:0});put(b,'belt',22.5,20,0,{lift:0})
  man(b,19.4,-3,270);man(b,19.6,2,270)
  if(w>4){for(const q of [-1,1])for(const o of [-1,1])put(b,'chock',q*3.8,1.6+o*.85);if(!d)put(b,'stair',-6.2-9*(1-smooth(4,16,w)),-12.35,90)}
  if(still&&!P.eng[0].on)put(b,'gpu',3.3+6*(1-smooth(2,10,w)),-17.6,90)
 }
 return out
}
function hose(put,b,p,q){const l=dist(...p,...q);put(b,'hose',(p[0]+q[0])/2,(p[1]+q[1])/2,bearing(...p,...q),{len:l})}
export function bridge(out,b,d,away,ap){ // away 0: angedockt, 1: zurückgezogen
 if(!d)return
 const D=world(b,-2.35-away*7.2,-12.35-away*2.2),l=dist(...d.at,...D),h=bearing(...d.at,...D),base=l>16?.48:.4,half=l*base+1.5
 const p=f=>[d.at[0]+(D[0]-d.at[0])*f,d.at[1]+(D[1]-d.at[1])*f],one=p(half/2/l),two=p((l*base*.9+l)/2/l),leg=p(1-3.4/l)
 out.push({k:'tube',x:one[0],z:one[1],h,y:SILL,len:half,wide:1.12},{k:'tube',x:two[0],z:two[1],h,y:SILL,len:l-l*base*.9-1.2,wide:1},{k:'cab',x:D[0],z:D[1],h:b.h,y:SILL},{k:'leg',x:leg[0],z:leg[1],h},{k:'drum',x:d.at[0],z:d.at[1],h})
}
function stairs(put,man,b,t,q,load){ // Treppe und Bus, wenn kein Terminal in der Nähe ist
 const off=t-138;put(b,'stair',-6.2-(off>0?Math.min(12,run(off)*.6):0),-12.35,90)
 const bus=off-4;if(bus<20)put(b,'bus',-22,-12+(bus>0?run(bus):0),180)
 if(q.pax>=load.pax)return
 // Fahrgäste gehen vom Bus zur Treppe und hinauf
 const path=20.4-9.6+7.6
 for(let i=0;i<16;i++){const s=((t*1.25+i*path/16)%path),id=Math.floor((t*1.25+i*path/16)/path)*16+i;if(t*1.25<s-2)continue
  const x=-20.4+s,climb=clamp((x+9.6)/6.4,0,1);man(b,Math.min(x,-2.2),-12.35+Math.sin(id*7.3)*.55*(1-climb*.6),90,{walk:1,y:climb*SILL,pax:1+id%6,seed:id*1.7})}
}
