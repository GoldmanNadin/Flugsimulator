// Am Boden: Rollwegenetz aus den echten Rollwegen, Parkpositionen, Wegsuche, Zurückschieben und Rollhilfe.
import {dock,inside,world} from './abfertigung.js'
import {bearing,dist,ahead} from './geo.js'
import {RAD,KT,clamp,diff,deg360} from './math.js'

const LANE=3                       // Rollwege, die näher beieinander enden, gehören zusammen (m)
const seg=(px,pz,a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz,t=l?clamp(((px-a[0])*dx+(pz-a[1])*dz)/l,0,1):0,x=a[0]+dx*t,z=a[1]+dz*t;return {t,x,z,d:dist(px,pz,x,z)}}
const nets=new Map()

export function network(ap){ // Knoten und Kanten. Rollwege werden an Kreuzungen und Einmündungen verbunden.
 if(nets.has(ap.id))return nets.get(ap.id)
 const S=[],cell=80,grid=new Map()
 const put=(i,s)=>{
  const x0=Math.floor((Math.min(s.a[0],s.b[0])-LANE)/cell),x1=Math.floor((Math.max(s.a[0],s.b[0])+LANE)/cell),z0=Math.floor((Math.min(s.a[1],s.b[1])-LANE)/cell),z1=Math.floor((Math.max(s.a[1],s.b[1])+LANE)/cell)
  for(let i2=x0;i2<=x1;i2++)for(let j=z0;j<=z1;j++){const k=i2+','+j;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(i)}
 }
 const add=(a,b,name,w,rwy)=>{if(dist(...a,...b)>.05){S.push({a,b,name,w,rwy,cut:[]});put(S.length-1,S.at(-1))}}
 for(const [pts,w,name] of ap.taxi)for(let i=1;i<pts.length;i++)add(pts[i-1],pts[i],name||'',w)
 for(const r of ap.runways)add(r.a,r.b,r.n.join('/'),r.w,r)
 for(const list of grid.values())for(let p=0;p<list.length;p++)for(let q=p+1;q<list.length;q++){
  const s=S[list[p]],o=S[list[q]],R=[s.b[0]-s.a[0],s.b[1]-s.a[1]],Q=[o.b[0]-o.a[0],o.b[1]-o.a[1]],X=R[0]*Q[1]-R[1]*Q[0]
  if(Math.abs(X)>1e-6){
   const dx=o.a[0]-s.a[0],dz=o.a[1]-s.a[1],t=(dx*Q[1]-dz*Q[0])/X,u=(dx*R[1]-dz*R[0])/X
   if(t>=0&&t<=1&&u>=0&&u<=1){const c=[s.a[0]+R[0]*t,s.a[1]+R[1]*t];s.cut.push([t,c]);o.cut.push([u,c]);continue}
  }
  // Der Rollweg endet knapp vor dem anderen
  const reach=s.rwy||o.rwy?30:LANE
  for(const [e,f] of [[s,o],[o,s]])for(const end of ['a','b']){
   const h=seg(...e[end],f.a,f.b)
   if(h.d<reach&&!e.rwy){f.cut.push([h.t,[h.x,h.z]]);e.cut.push([end==='a'?0:1,e[end],[h.x,h.z]])}
  }
 }
 const nodes=[],find=new Map(),near=(x,z)=>{
  const i=Math.round(x/2),j=Math.round(z/2)
  for(let a=-1;a<2;a++)for(let b=-1;b<2;b++){const n=find.get((i+a)+','+(j+b));if(n!=null&&dist(...nodes[n].p,x,z)<1.6)return n}
  nodes.push({p:[x,z],e:[]});find.set(i+','+j,nodes.length-1);return nodes.length-1
 }
 const link=(a,b,name,w,rwy)=>{if(a!==b&&!nodes[a].e.some(e=>e.to===b)){const d=dist(...nodes[a].p,...nodes[b].p);nodes[a].e.push({to:b,d,name,w,rwy});nodes[b].e.push({to:a,d,name,w,rwy})}}
 for(const s of S){
  const l=[[0,s.a],[1,s.b],...s.cut].sort((a,b)=>a[0]-b[0]);let last
  for(const [,c,to] of l){const n=near(...c);if(last!=null)link(last,n,s.name,s.w,s.rwy);if(to)link(n,near(...to),s.name,s.w);last=n}
 }
 // Nur das grösste zusammenhängende Netz zählt
 const mark=new Int32Array(nodes.length);let best=0,size=0,id=0
 nodes.forEach((_,i)=>{if(mark[i])return;const todo=[i];mark[i]=++id;let n=0;while(todo.length){const k=todo.pop();n++;for(const e of nodes[k].e)if(!mark[e.to]){mark[e.to]=id;todo.push(e.to)}}if(n>size){size=n;best=id}})
 nodes.forEach((n,i)=>n.on=mark[i]===best)
 const net={ap,nodes,size};nets.set(ap.id,net);return net
}
export function closest(net,x,z,ok=()=>true){ // nächster Punkt auf einem Rollweg
 let best=null
 net.nodes.forEach((n,i)=>{if(n.on)for(const e of n.e)if(e.to>i&&!e.rwy){const h=seg(x,z,n.p,net.nodes[e.to].p);if((!best||h.d<best.d)&&ok(h))best={...h,a:i,b:e.to,name:e.name}}})
 return best
}
export function path(net,start,goal){ // kürzester Weg mit Richtung. start, goal = [[Knoten, Anfangskosten, Anfangspunkt], …]. Spitzkehren sind verboten.
 const {nodes}=net,done=new Map(),heap=[],push=o=>{let i=heap.push(o)-1;while(i){const p=i-1>>1;if(heap[p].c<=heap[i].c)break;[heap[p],heap[i]]=[heap[i],heap[p]];i=p}}
 const pop=()=>{const r=heap[0],l=heap.pop();if(heap.length){heap[0]=l;let i=0;for(;;){let k=2*i+1;if(k>=heap.length)break;if(k+1<heap.length&&heap[k+1].c<heap[k].c)k++;if(heap[i].c<=heap[k].c)break;[heap[i],heap[k]]=[heap[k],heap[i]];i=k}}return r}
 const G=new Map(goal.map(([n,c])=>[n,c]))
 for(const [n,c,p] of start)push({n,c,brg:p?bearing(...p,...nodes[n].p):null,l:p?dist(...p,...nodes[n].p):0,prev:null})
 let end=null
 while(heap.length){
  const o=pop();if(o.goal){end=o.prev;break}
  const key=o.n+'|'+Math.round((o.brg??0)/45);if(done.has(key))continue;done.set(key,1)
  if(G.has(o.n))push({goal:1,c:o.c+G.get(o.n),prev:o})
  for(const e of nodes[o.n].e){
   const b=bearing(...nodes[o.n].p,...nodes[e.to].p),turn=o.brg==null?0:Math.abs(diff(b,o.brg))
   if(turn>115&&e.d>1.7&&!(e.rwy&&o.rwy))continue
   push({n:e.to,c:o.c+e.d*(e.rwy?2.5:1)+(turn>25?turn*.5:0),brg:e.d<4&&o.brg!=null?o.brg:b,prev:o,name:e.name,rwy:e.rwy})
  }
 }
 if(!end)return null
 const list=[];for(let o=end;o;o=o.prev)list.unshift({p:nodes[o.n].p,name:o.name||'',rwy:o.rwy});return list
}
// ---- Platz für das ganze Flugzeug ----
const BODY=(()=>{const o=[];for(let z=-16;z<=22;z+=3.8)o.push([0,z],[2.4,z],[-2.4,z]);for(let x=-18.6;x<=18.7;x+=3.1)o.push([x,-2+Math.abs(x)*.35],[x,4+Math.abs(x)*.25]);for(let x=-6;x<=6;x+=3)o.push([x,20]);return o})()
export const body=p=>BODY.map(([x,z])=>world(p,x,z)) // Umriss: Rumpf, Flügel und Leitwerk
const boxes=new Map()
export function inHall(ap,x,z){ // liegt der Punkt in einem Terminal?
 if(!boxes.has(ap.id))boxes.set(ap.id,ap.terminals.filter(([p])=>p.length>3).map(([p])=>{const X=p.map(v=>v[0]),Z=p.map(v=>v[1]);return [p,Math.min(...X),Math.max(...X),Math.min(...Z),Math.max(...Z)]}))
 return boxes.get(ap.id).some(([p,a,b,c,d])=>x>a&&x<b&&z>c&&z<d&&inside([x,z],p))
}
export const fits=(ap,p)=>!body(p).some(q=>inHall(ap,...q))
export function face(ap,x,z,an){ // Richtung, in der ein Flugzeug mit der Nase am Punkt frei steht. null: hier passt keines hin
 let near=Infinity,h=null,wall=null,nw=Infinity
 for(const [poly] of ap.terminals)poly.forEach((p,i)=>{
  const d=dist(x,z,...p);if(d<near){near=d;h=bearing(x,z,...p)}
  if(i){const s=seg(x,z,poly[i-1],p);if(s.d<nw&&s.d>.5){nw=s.d;wall=bearing(x,z,s.x,s.z)}}
 })
 if(an!=null)h=deg360(90+an/RAD)
 for(const a of an!=null?[h]:[h,wall,wall+20,wall-20,wall+40,wall-40])if(h!=null){const [px,pz]=ahead(x,z,a,-11);if(fits(ap,{x:px,z:pz,h:a}))return {h:deg360(a),near}}
 return null
}
export function pushFree(ap,s,route){const p=pushPlan(s,route);for(let u=0;u<pushLen(p);u+=5)if(!fits(ap,pushPose(s,p,u)))return false;return true}
// ---- Parkpositionen ----
export function stands(ap){ // brauchbare Positionen für den A320: Nase am Punkt, Richtung bekannt, Anschluss an einen Rollweg
 const net=network(ap);if(net.stands)return net.stands
 const out=[]
 for(const [x,z,name,an] of ap.stands){
  const f=face(ap,x,z,an);if(!f)continue
  const {h,near}=f
  if(out.some(o=>dist(o.nose[0],o.nose[1],x,z)<30))continue
  const nose=[x,z],pos=ahead(x,z,h,-11),tail=ahead(x,z,h,-38)
  const c=closest(net,...ahead(x,z,h,-60),q=>{const b=Math.abs(diff(bearing(...pos,q.x,q.z),h+180));return b<75&&dist(...pos,q.x,q.z)>24})
  if(!c||dist(...pos,c.x,c.z)>230)continue
  out.push({name:name||'P'+(out.length+1),nose,pos,h,tail,near,join:c})
 }
 return net.stands=out
}
export function noHouse(ap){ // Hier darf kein Haus aus der Karte stehen: in Terminals, auf Parkplätzen und dahinter, wo zurückgeschoben wird
 const near=new Map()
 for(const s of stands(ap))for(const u of [0,15,30,45]){const [x,z]=ahead(...s.pos,s.h,-u);for(const p of body({x,z,h:s.h})){const k=Math.floor(p[0]/100)+','+Math.floor(p[1]/100);if(!near.has(k))near.set(k,[]);near.get(k).push(p)}}
 return (x,z,a,b,an)=>{ // Mitte, halbe Länge, halbe Breite, Drehung
  if(inHall(ap,x,z))return true
  const c=Math.cos(an),s=Math.sin(an),i=Math.floor(x/100),j=Math.floor(z/100)
  for(let u=-1;u<2;u++)for(let v=-1;v<2;v++)for(const p of near.get((i+u)+','+(j+v))||[]){const dx=p[0]-x,dz=p[1]-z;if(Math.abs(dx*c+dz*s)<a+3&&Math.abs(dz*c-dx*s)<b+3)return true}
  return false
 }
}
export function pickStand(ap,seed=0,toward){
 const l=stands(ap).map(s=>({s,c:(s.near<90?0:200)+(dock(ap,{x:s.pos[0],z:s.pos[1],h:s.h})?0:250)+dist(...s.pos,s.join.x,s.join.z)+(toward?dist(...s.pos,...toward)*.02:0)})).sort((a,b)=>a.c-b.c).slice(0,12)
 return l.length?l[seed%l.length].s:null
}
// ---- Wege ----
const clean=(pts)=>{const o=[];for(const p of pts)if(!o.length||dist(...o.at(-1).p,...p.p)>1)o.push(p);return o}
function finish(points,extra={}){ // Abstände, Abzweige und Haltelinien
 const P=clean(points);let len=0
 P.forEach((q,i)=>{if(i)len+=dist(...P[i-1].p,...q.p);q.s=len})
 return {pts:P.map(q=>({x:q.p[0],z:q.p[1],s:q.s,name:q.name||'',rwy:!!q.rwy})),len,...extra}
}
export function onRunway(ap,x,z,margin=0){ // welche Piste liegt unter diesem Punkt?
 for(const r of ap.runways){const h=seg(x,z,r.a,r.b);if(h.d<r.w/2+margin)return r}
 return null
}
export function taxiOut(ap,stand,rwy){ // Parkposition → Startbahn, samt Haltepunkt davor
 const net=network(ap),c=stand.join,strip=ap.runways.find(r=>r.n.includes(rwy.name))
 const s=Math.sin(rwy.brg*RAD),k=-Math.cos(rwy.brg*RAD),along=p=>(p[0]-rwy.start[0])*s+(p[1]-rwy.start[1])*k
 const goal=net.nodes.map((n,i)=>[i,n]).filter(([,n])=>n.on&&n.e.some(e=>e.rwy===strip)&&n.e.some(e=>!e.rwy)&&along(n.p)<rwy.full*.55).map(([i,n])=>[i,Math.max(0,along(n.p))*3])
 const from=[c.x,c.z],route=path(net,[[c.a,dist(...from,...net.nodes[c.a].p),from],[c.b,dist(...from,...net.nodes[c.b].p),from]],goal)
 if(!route)return null
 const last=route.at(-1).p,far=dist(...stand.pos,...from)>110,p=[...(far?[{p:ahead(...stand.pos,stand.h,-58),name:'Vorfeld'}]:[]),{p:from,name:far?'Vorfeld':c.name},...route],line=rwy.brg
 // Fehlt vor der Einmündung viel Bahn, wird auf der Piste zurückgerollt und gewendet
 const a=along(last),back=a>450||a>200&&rwy.full-a<2300,at=(d,o=0)=>ahead(...rwy.start,line,d,o)
 if(back){
  const side=(p.at(-2).p[0]-last[0])*Math.cos(line*RAD)+(p.at(-2).p[1]-last[1])*Math.sin(line*RAD)>0?1:-1
  p.push(...[[a-60,side*4],[150,side*9],[95,side*7],[72,-side*2],[80,-side*13],[105,-side*13],[130,-side*5],[175,0],[215,0]].map(([d,o])=>({p:at(d,o),name:rwy.name,rwy:1})))
 }else for(const d of [30,90,150])p.push({p:at(a+d),name:rwy.name,rwy:1})
 const r=finish(p,{kind:'out',stand:stand.name,rwy:rwy.name,back})
 r.hold=holdPoint(ap,r,strip);r.entry=r.pts.find(q=>dist(q.x,q.z,...last)<2)?.s??r.len;return r
}
function holdPoint(ap,r,strip){ // letzter Punkt mit sicherem Abstand (75 m) vor der Startbahn
 for(let s=r.len;s>0;s-=3){const q=at(r,s);if(seg(q.x,q.z,strip.a,strip.b).d>75&&s<r.len-20){let all=true;for(let u=s;u>Math.max(0,s-20);u-=5)all&&=seg(...Object.values(at(r,u)).slice(0,2),strip.a,strip.b).d>70;if(all)return s}}
 return Math.max(0,r.len-150)
}
export function taxiIn(ap,x,z,hdg,rwy,stand){ // nach der Landung: nächste erreichbare Ausfahrt → Parkposition
 const net=network(ap),c=stand.join,strip=ap.runways.find(r=>r.n.includes(rwy.name))
 const goal=[[c.a,dist(c.x,c.z,...net.nodes[c.a].p)],[c.b,dist(c.x,c.z,...net.nodes[c.b].p)]]
 const s=Math.sin(hdg*RAD),k=-Math.cos(hdg*RAD),ahead2=net.nodes.map((n,i)=>[i,n]).filter(([,n])=>n.on&&n.e.some(e=>e.rwy===strip)&&n.e.some(e=>!e.rwy))
 const list=(min,sign)=>ahead2.map(([i,n])=>[i,((n.p[0]-x)*s+(n.p[1]-z)*k)*sign,n]).filter(q=>q[1]>min).map(([i,d,n])=>[i,d*1.6,sign>0?[x,z]:null,n])
 const on=onRunway(ap,x,z,10)
 let r=on&&path(net,list(60,1),goal)
 if(!r&&on)r=path(net,list(20,-1).map(q=>[q[0],q[1]+1500,null]),goal)
 if(!r){const q=closest(net,x,z);r=q&&path(net,[[q.a,dist(q.x,q.z,...net.nodes[q.a].p),null],[q.b,dist(q.x,q.z,...net.nodes[q.b].p),null]],goal)}
 if(!r)return null
 // Einbiegen auf die Parkposition: gerade auf den Haltepunkt zu
 const join=[c.x,c.z],pre=ahead(...stand.pos,stand.h,-Math.min(32,dist(...stand.pos,...join)*.6))
 return finish([{p:[x,z],name:rwy.name,rwy:1},...r,{p:join,name:c.name},{p:pre,name:'Stand '+stand.name},{p:stand.pos,name:'Stand '+stand.name}],{kind:'in',stand:stand.name,h:stand.h})
}
export function at(r,s){ // Punkt und Richtung nach s Metern
 const P=r.pts;let i=1;while(i<P.length-1&&P[i].s<s)i++
 const a=P[i-1],b=P[i],t=clamp((s-a.s)/Math.max(.01,b.s-a.s),0,1)
 return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,brg:bearing(a.x,a.z,b.x,b.z),i,name:b.name,rwy:b.rwy}
}
export function locate(r,x,z,near=0){ // wie weit auf dem Weg? near verhindert Sprünge auf eine andere Schleife
 let best=null
 for(let i=1;i<r.pts.length;i++){const a=r.pts[i-1],b=r.pts[i];if(b.s<near-60||a.s>near+160)continue;const h=seg(x,z,[a.x,a.z],[b.x,b.z]);if(!best||h.d<best.d)best={d:h.d,s:a.s+h.t*(b.s-a.s)}}
 return best||{d:999,s:near}
}
export function nextTurn(r,s){ // nächste Abzweigung als Text
 const P=r.pts;let i=1;while(i<P.length&&P[i].s<=s+4)i++
 for(;i<P.length-1;i++){
  let j=i,turn=0;const from=P[i].s
  while(j<P.length-1&&P[j].s-from<45){turn+=diff(bearing(P[j].x,P[j].z,P[j+1].x,P[j+1].z),bearing(P[j-1].x,P[j-1].z,P[j].x,P[j].z));j++}
  if(Math.abs(turn)>28)return {in:P[i].s-s,turn,name:P[Math.min(j,P.length-1)].name}
 }
 return {in:r.len-s,turn:0,name:P.at(-1).name}
}
export const names=r=>{const o=[];for(const p of r.pts)if(p.name&&!p.rwy&&p.name!==o.at(-1)&&!p.name.startsWith('Stand'))o.push(p.name);return o.filter((n,i)=>o.indexOf(n)===i)}

// ---- Zurückschieben ----
export function pushPlan(stand,route){ // rückwärts gerade, dann im Bogen auf den Rollweg, bis die Nase in Rollrichtung zeigt
 const c=route.pts[0],first=route.pts.find(p=>p.s>12)||route.pts[1],goal=bearing(c.x,c.z,first.x,first.z),turn=diff(goal,stand.h),d=dist(...stand.pos,c.x,c.z)
 const r=clamp((d-8)/Math.max(.12,Math.tan(Math.min(Math.abs(turn),130)*RAD/2)),16,34),arc=Math.abs(turn)*RAD*r
 return {h0:stand.h,turn,r,straight:Math.max(4,d-r*Math.tan(Math.min(Math.abs(turn),130)*RAD/2)),arc,end:6}
}
export const pushLen=p=>p.straight+p.arc+p.end
export function pushPose(stand,p,s){ // Lage nach s Metern
 let a=ahead(...stand.pos,stand.h,-Math.min(s,p.straight)),h=stand.h
 if(s>p.straight){const u=Math.min(s-p.straight,p.arc),n=Math.max(1,Math.ceil(u/1.5));for(let i=0;i<n;i++){const step=u/n,dh=Math.sign(p.turn)*step/p.r/RAD;h+=dh/2;a=ahead(...a,h,-step);h+=dh/2}}
 if(s>p.straight+p.arc)a=ahead(...a,h,-(s-p.straight-p.arc))
 return {x:a[0],z:a[1],h:deg360(h)}
}

// ---- Rollen lassen: Der Copilot folgt der Linie ----
export function steerAlong(P,r,s,stopAt,dt,m={}){ // m merkt sich den Bremswunsch
 const v=P.gs*KT,look=clamp(6+v*1.3,8,26),nose=ahead(P.pos[0],P.pos[2],P.hdg,5),q=at(r,Math.min(r.len,s+5+look))
 const err=s+5+look>r.len?diff(at(r,r.len).brg,P.hdg)+0:diff(bearing(...nose,q.x,q.z),P.hdg)
 P.tiller=clamp(err*.03,-1,1);P.pedal=clamp(err*.02,-1,1)
 let bend=0;for(let u=4;u<60;u+=8)bend=Math.max(bend,Math.abs(diff(at(r,Math.min(r.len,s+u+8)).brg,at(r,Math.min(r.len,s+u)).brg))*(u<30?1:.6))
 const left=Math.max(0,stopAt-s),want=Math.min(bend>12?4.5:bend>5?7:P.gs>0&&at(r,s).rwy?11:10,Math.sqrt(2*.45*Math.max(0,left-1)))
 const over=v-want;P.brakes.fill(left<1.2?.7:over>.6?clamp(over*.16,.06,.5):0)
 const lever=left<1.2||over>-.2?0:clamp(-over*.045,.02,.13);m.lever=(m.lever||0)+clamp(lever-(m.lever||0),-.25*dt,.1*dt);P.lever[0]=P.lever[1]=m.lever
 return left<2&&v<.4
}
// Gras neben den befestigten Flächen bremst stark
export function surface(airports){
 const cache=new Map()
 return (x,z)=>{
  const key=Math.round(x/4)*1e6+Math.round(z/4);let v=cache.get(key);if(v!=null)return v
  v=0
  const ap=airports.find(a=>Math.abs(a.x-x)<4500&&Math.abs(a.z-z)<4500)
  if(ap&&!onRunway(ap,x,z,9)){
   const inside=poly=>{let c=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const [a,b]=poly[i],[d,e]=poly[j];if(b>z!==e>z&&x<(d-a)*(z-b)/(e-b)+a)c=!c}return c}
   v=closest(network(ap),x,z)?.d<26||ap.aprons.some(inside)||ap.stands.some(s=>dist(s[0],s[1],x,z)<(ap.stands.length<9?170:70))||stands(ap).some(s=>seg(x,z,s.pos,[s.join.x,s.join.z]).d<60)?0:1
  }
  if(cache.size>4000)cache.clear()
  cache.set(key,v);return v
 }
}
