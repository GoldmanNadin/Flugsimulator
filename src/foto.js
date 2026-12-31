import * as T from 'three'
import layout from '../assets/foto/flaechen.json'
import {clamp,RAD} from './math.js'
import files from 'virtual:foto'
const presets={
 vorn:['a',2600,1190,48], fenster:['a',2460,810,36], instrumente:['a',2630,1850,25], fcu:['a',3870,1400,16],
 mitte:['b',2720,1170,45],decke:['c',2048,1510,49],konsole:['d',2048,1400,53],
 mcdu:['d',1740,500,18],links:['l',1360,765,48],rechts:['l',1360,765,48]
}
export async function buildFoto(renderer,P,A,S,D,progress=()=>{}){
 const camera=new T.PerspectiveCamera(45,1,.01,8),head=new T.Quaternion(),pages={}
 const limit=Math.min(renderer.capabilities.maxTextureSize,(navigator.deviceMemory||8)<=4?2880:5500)
 let page,view,zoom,x,y,aspect=1
 const F={pages,camera,head,images:{},get current(){return page},get view(){return view}}
 for(const [i,n] of ['a','b','c','d','l','rad','schub','bremse','klappe','huhn','spatz','leer','kaffee','tasse','wasser'].entries()){
  const image=new Image();image.src='data:image/webp;base64,'+files[n+'.webp'];await image.decode()
  const scale=Math.min(1,limit/image.width)
  const img=await createImageBitmap(image,{resizeWidth:Math.round(image.width*scale),resizeHeight:Math.round(image.height*scale),resizeQuality:'high'})
  image.removeAttribute("src");F.images[n]=img;progress((i+1)/15)
  if(!layout[n])continue
  const spec=layout[n],[w,h]=spec.groesse,[cx,cy]=spec.geradeaus||[w/2,n==='b'?740:h/2]
  const f=spec.kamera?h/2/Math.tan(spec.kamera.blickwinkelSenkrecht*RAD/2):w/2/Math.tan((spec.blickwinkelWaagrecht||100)*RAD/2)
  const scene=new T.Scene(),group=new T.Group();scene.add(group)
  group.scale.set(1/f,-1/f,1);group.position.set(-cx/f,cy/f,-1)
  const map=new T.CanvasTexture(img);map.colorSpace=T.SRGBColorSpace;map.generateMipmaps=false;map.minFilter=T.LinearFilter
  const mat=new T.MeshBasicMaterial({map,transparent:true,side:T.DoubleSide,depthTest:false,depthWrite:false,toneMapped:false})
  const plate=new T.Mesh(new T.PlaneGeometry(w,h),mat);plate.position.set(w/2,h/2,0)
  group.add(plate);group.updateMatrixWorld()
  pages[n]={n,spec,w,h,cx,cy,f,scene,group,mat,plate,items:[]}
 }
 const ray=new T.Vector3(),rot=new T.Quaternion()
 function orient(X,Y){
  const {cx,cy,f}=page
  rot.setFromEuler(new T.Euler(Math.atan2(cy-Y,Math.hypot(f,X-cx)),Math.atan2(cx-X,f),0,'YXZ'))
 }
 // Grenzen aus allen vier Randstrahlen des Objektivs ermitteln.
 function fits(X,Y,z){
  orient(X,Y)
  const v=Math.tan(z*RAD/2),{w,h,cx,cy,f}=page
  for(const a of [-1,1])for(const b of [-1,1]){
   ray.set(a*v*aspect,b*v,-1).applyQuaternion(rot)
   const u=cx-ray.x*f/ray.z,t=cy+ray.y*f/ray.z
   if(ray.z>=0||u<1||t<1||u>w-1||t>h-1)return false
  }
  return true
 }
 function pose(X,Y,z,allowShrink=false){
  const {w,h,n}=page
  X=clamp(X,0,w);Y=clamp(Y,0,h)
  z=clamp(z,n==='b'?24:n==='a'&&Y>2380?20:8,78)
  if(allowShrink)while(z>9&&!fits(X,Y,z))z-=.75
  if(!fits(X,Y,z)){
   let a=0,b=1
   while(z>4&&!fits(w/2,h/2,z))z-=.5
   for(let j=0;j<14;j++){const m=(a+b)/2;if(fits(w/2+(X-w/2)*m,h/2+(Y-h/2)*m,z))a=m;else b=m}
   X=w/2+(X-w/2)*a;Y=h/2+(Y-h/2)*a
  }
  F.changed=true;x=X;y=Y;zoom=z;orient(x,y)
  camera.quaternion.copy(rot);camera.aspect=aspect;camera.fov=z;camera.updateProjectionMatrix();camera.updateMatrixWorld()
  head.setFromEuler(new T.Euler(page.spec.kamera?.neigung||0,(view==='links'?80:view==='rechts'?-80:0)*RAD,0,'YXZ')).multiply(rot)
 }
 F.go=(id,focus)=>{
  const [n,X,Y,z]=presets[id]||presets.vorn;page=pages[n];view=id
  page.plate.scale.x=id==='rechts'?-1:1
  pose(...(focus||[X,Y,z]),true)
 }
 F.resize=(a)=>{aspect=a;pose(x,y,zoom,true)}
 F.pan=(dx,dy)=>{const k=page.f*2*Math.tan(zoom*RAD/2)/renderer.domElement.clientHeight;const a=x-dx*k,b=y-dy*k;pose(a,b,zoom);return [(x-a)/k,(y-b)/k]} // Rest, der über den Bildrand hinausgeht
 F.zoom=(delta)=>pose(x,y,zoom+delta)
 F.local=({x,y})=>{
  ray.set(x,y,.5).unproject(camera)
  return [page.cx-page.f*ray.x/ray.z,page.cy+page.f*ray.y/ray.z]
 }
 F.screen=(a,b)=>new T.Vector3((a-page.cx)/page.f,(page.cy-b)/page.f,-1).project(camera)
 F.light=sun=>{
  const day=clamp(sun*3,0,1),night=clamp(-sun*8,0,1)*(S.sw.dome&&S.elec.dc?.38:1)
  const c=page.mat.color
  c.setRGB(1+.32*day-.92*night,1+.39*day-.89*night,1+.52*day-.80*night)
  F.filter='brightness('+Math.round(100+day*16-night*61)+'%)'
 }
 let since=0
 F.render=(dt)=>{
  F.refresh?.(dt)
  const clear=renderer.autoClear;renderer.autoClear=false;renderer.render(page.scene,camera);renderer.autoClear=clear;since+=dt
  if(F.changed||since>=.049){F.changed=false;since=0;F.overlay?.()}
 }
 F.bind=(p,a,s,d)=>{F.dispose?.();screens(F,p,a,s,d)};F.bind(P,A,S,D);F.go('vorn');return F
}

// Bildschirme werden getrennt vom Hintergrund aktualisiert.
function surface(page,points,map,additive=true,order=2){
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(points.flatMap(([x,y])=>[x,y,0]),3))
 geo.setAttribute('uv',new T.Float32BufferAttribute([0,1,1,1,1,0,0,0],2))
 geo.setIndex([0,1,2,0,2,3])
 const material=new T.MeshBasicMaterial({map,transparent:true,side:T.DoubleSide,toneMapped:false,
  blending:additive?T.AdditiveBlending:T.NormalBlending,depthWrite:false,depthTest:false})
 const mesh=new T.Mesh(geo,material);mesh.renderOrder=order;page.group.add(mesh);return mesh
}
function screens(F,P,A,S,D){
 const textures={},shows=[],aux={}
 const fields={qnhFenster:[224,92],fcuLinks:[512,76],fcuRechts:[512,76],uhrOben:[192,62],uhrMitte:[224,62],uhrUnten:[192,62]}
 for(const [id,[width,height]] of Object.entries(fields))aux[id]=Object.assign(document.createElement('canvas'),{width,height})
 for(const [id,cv] of Object.entries({...D.canvas,...aux})){
  const tex=textures[id]=new T.CanvasTexture(cv)
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
 }
 F.addDisplay=(page,id,points)=>{
  const name=id.replace(/2$/,''),tex=textures[name]
  if(!tex)return
  const [a,b,,d]=points,W=Math.hypot(b[0]-a[0],b[1]-a[1]),H=Math.hypot(d[0]-a[0],d[1]-a[1])
  const aspect=W/H*tex.image.height/tex.image.width
  const sx=Math.min(1,1/aspect),sy=Math.min(1,aspect)
  const corners=points.map((p,i)=>p.map((v,j)=>v+(points[[1,0,3,2][i]][j]-v)*(1-sx)/2+(points[3-i][j]-v)*(1-sy)/2))
  const mesh=surface(page,corners,tex)
  shows.push({page,id,name,mesh})
  page.items.push({id,screen:true,corners,x:(a[0]+points[2][0])/2,y:(a[1]+points[2][1])/2,w:W,h:H})
 }
 for(const page of Object.values(F.pages))for(const [id,points] of Object.entries(page.spec.bildschirme||{}))F.addDisplay(page,id,points)
 F.source=id=>aux[id]||D.canvas[id] // Bild eines Bildschirms für die Lupe
 F.dispose=()=>{for(const {page,mesh} of shows){page.group.remove(mesh);mesh.geometry.dispose();mesh.material.dispose()}for(const tex of Object.values(textures))tex.dispose();for(const p of Object.values(F.pages))p.items=[];F.layer?.remove()}
 const two=v=>String(Math.floor(v)%60).padStart(2,'0')
 function paint(id){
  const cv=aux[id],g=cv.getContext('2d')
  g.clearRect(0,0,cv.width,cv.height)
  if(id.startsWith('fcu')){
   g.drawImage(D.canvas.fcu,id==='fcuLinks'?0:512,0,512,128,0,0,512,76);return
  }
  if(id==='uhrMitte'){g.drawImage(D.canvas.clock,0,35,128,58,0,0,224,62);return}
  g.fillStyle=id==='qnhFenster'?'#ffbf6b':'#65ff94'
  g.font='bold '+(id==='qnhFenster'?76:51)+'px monospace';g.textAlign='center';g.textBaseline='middle'
  g.fillText(id==='qnhFenster'?A.fcu.qnh:id==='uhrOben'?two(P.time/60)+':'+two(P.time):two(P.time/3600)+':'+two(P.time/60),cv.width/2,cv.height/2)
 }
 let timer=0,previous
 F.refresh=dt=>{
  D.update(dt);timer+=dt
  if(timer<.05&&previous===F.current)return
  previous=F.current;timer=0
  const p=S.power,seen=new Set()
  for(const {page,id,name,mesh} of shows){
   if(page!==previous)continue
   const power=/^(nd|pfd)/.test(id)?p[id.length===name.length?id+'1':id]:/^(isis|uhr)/.test(name)?S.elec.dc:p[name]??p.fcu
   mesh.visible=!!power
   if(!power||seen.has(name))continue
   seen.add(name)
   if(aux[name]){
    if(name.startsWith('fcu'))D.fcu(1)
    if(name==='uhrMitte')D.clock(1)
    paint(name)
   }else D[({nd:'navd',mcdu:'mcduDraw'})[name]||name](power)
   textures[name].needsUpdate=true
  }
 }
}

import {controls} from './cockpit.js'
import {buildSwitches} from './schalter.js'
export function connect(F,P,A,S,D,C){
 const K=controls(P,A,S,D,C),ctx=document.createElement('canvas')
 ctx.style.cssText='position:fixed;inset:0;pointer-events:none;width:100%;height:100%'
 F.layer=ctx;document.body.append(ctx)
 const g=ctx.getContext('2d')
 function place({zone,x,y}){
  if(zone==='a')return {x,y,k:1}
  const p=F.pages[zone==='c'?'c':'d'],cam=p.spec.kamera
  const [w,h,Y,Z,u,v]=zone==='c'?[560,760,.523,-.15,Math.sin(.19),Math.cos(.19)]:
   zone==='mc'?[456,262,-.775,-.555,.42,-1]:[456,950,-.838,.02,.03,-1]
  const dy=(h/2-y)/1000/Math.hypot(u,v)
  const vec=new T.Vector3((x-w/2)/1000,Y+u*dy-cam.y,Z+v*dy-cam.z).applyAxisAngle(new T.Vector3(1,0,0),-cam.neigung)
  const k=-p.f/vec.z
  return {x:p.cx+k*vec.x,y:p.cy-k*vec.y,k:k/1000}
 }
 for(const c of K.ctl.values()){
  const page=F.pages[c.zone==='mc'?'d':c.zone],box=page.spec.bedienteile?.[c.id]
  if(box){
   const [x,y,a,b]=box;Object.assign(c,{x:(x+a)/2,y:(y+b)/2,w:a-x,h:b-y})
  }else if(c.zone==='a'&&c.id!=='stick')continue
  else {Object.assign(c,place(c));c.w*=c.k;c.h*=c.k}
  page.items.push(c);c.page=page.n
 }
 for(const c of K.labels)Object.assign(c,place(c))
 // Essen und Trinken stehen auf dem ausgezogenen Tisch vor dir. Anklicken heisst zugreifen.
 const tray=()=>D.game?.talk?.tray,TABLE=[[2075,2330],[2705,2330],[2830,2800],[1950,2800]]
 for(const [id,n,k,x,y,r] of [['teller','Essen','food',2270,2585,215],['becher','Getränk','drink',2640,2545,132]]){
  const c={id,n,t:'Anklicken: '+(k==='food'?'einen Bissen essen.':'einen Schluck trinken.'),page:'a',x,y,r,k,get w(){return tray()?.[k]?r*2:0},get h(){return tray()?.[k]?r*1.3:0},click(){D.game.talk.eat(k)}}
  K.ctl.set(id,c);F.pages.a.items.push(c)
 }
 function table(at){
  const t=tray();if(!t||!t.food&&!t.drink)return
  const k=clamp((P.time-t.at)/1.2,0,1),out=k*k*(3-2*k),[a,b,c,d]=TABLE.map(q=>[q[0]-2390,q[1]-2560]),y=v=>a[1]+(v-a[1])*out
  g.save();at(2390,2560);g.filter=F.filter||'none'
  const q=g.createLinearGradient(0,a[1],0,y(d[1]));q.addColorStop(0,'#12161b');q.addColorStop(.12,'#2a313a');q.addColorStop(1,'#414a55')
  g.beginPath();g.moveTo(...a);g.lineTo(...b);g.lineTo(b[0]+(c[0]-b[0])*out,y(c[1]));g.lineTo(a[0]+(d[0]-a[0])*out,y(d[1]));g.closePath()
  g.shadowColor='#000c';g.shadowBlur=26;g.shadowOffsetY=10;g.fillStyle=q;g.fill();g.shadowColor='transparent'
  g.lineWidth=7;g.strokeStyle='#66717f';g.stroke();g.lineWidth=3;g.strokeStyle='#1a2027';g.stroke()
  if(out>.95)for(const c of [K.ctl.get('teller'),K.ctl.get('becher')]){
   const v=t[c.k];if(!v)continue
   const part=c.k==='food'?t.eaten:t.drunk,r=c.k==='drink'&&v==='wasser'?c.r*.72:c.r
   at(c.x,c.y);g.scale(1,.62)
   g.fillStyle='#0008';g.beginPath();g.ellipse(9,16,r*1.02,r*1.02,0,0,7);g.fill()
   g.filter=(F.filter||'')+' brightness(.8) saturate(.92)'
   const draw=(n,x=0)=>{if(x)g.globalAlpha=x;g.drawImage(F.images[n],-r,-r,2*r,2*r);g.globalAlpha=1}
   if(c.k==='food'){ // Bissen für Bissen wird der leere Teller sichtbar, mit ungleichmäßigem Rand
    draw(part<1?v:'leer');if(part>0&&part<1){g.save();g.beginPath();for(let i=0;i<Math.round(part*28);i++){const a=.35-i*.224,q=r*(.42+.2*Math.sin(i*2.4)),s=r*(.24+.05*Math.sin(i*5.1));for(const z of [q,q*.45,q+r*.3]){const x=Math.cos(a)*z,y=Math.sin(a)*z;g.moveTo(x+s,y);g.arc(x,y,s,0,7)}}g.clip();draw('leer');g.restore()}
   }else if(v==='kaffee'){draw('tasse');if(part<1)draw('kaffee',1-part*.75)}
   else draw('wasser',1-part*.45)
   if(v==='kaffee'&&part<1){ // Dampf
    g.filter='none';for(let i=0;i<3;i++){const u=(P.time*.35+i/3)%1,x=-12+Math.sin(P.time*1.3+i*2)*16+i*9,y=-u*190,r=46+u*50,w=g.createRadialGradient(x,y,0,x,y,r);w.addColorStop(0,'rgba(235,240,245,'+(.22*Math.sin(u*3.14)*(1-part)).toFixed(3)+')');w.addColorStop(1,'rgba(235,240,245,0)');g.fillStyle=w;g.fillRect(x-r,y-r,2*r,2*r)}
    g.filter=F.filter||'none'
   }
  }
  g.restore()
 }
 K.find=id=>K.ctl.get(id)||Object.values(F.pages).flatMap(p=>p.items).find(c=>c.id===id)
 K.show=id=>{
  const c=K.find(id);if(!c)return
  const n=c.page||Object.values(F.pages).find(p=>p.items.includes(c)).n
  F.go(({a:'instrumente',c:'decke',d:'konsole',b:'mitte'})[n],[c.x,c.y,c.screen?15:c.w>200?24:12])
 }
 K.pick=pos=>{
  if(!pos)return
  const [x,y]=F.local(pos)
  return F.current.items.filter(c=>Math.abs(x-c.x)<c.w*.54&&Math.abs(y-c.y)<c.h*.54).sort((a,b)=>a.w*a.h-b.w*b.h)[0]
 }
 const moved=buildSwitches(id=>K.ctl.get(id),c=>{const p=F.pages[c.page];return {img:F.images[c.page],k:F.images[c.page].width/p.w}})
 const colors={w:'#fff4da',g:'#56ff9b',r:'#ff4d35',b:'#71eaff',a:'#ffb048'}
 const widths=new Map()
 // Breite eines Textes bei Schriftgrösse 1, damit jede Aufschrift in ihren Knopf passt.
 const wide=t=>{let w=widths.get(t);if(w==null){g.font='600 100px Arial';widths.set(t,w=g.measureText(t).width/100)}return w}
 const ink=(t,x,y,size,color=colors.a,align='center')=>{
  if(!t)return
  if(F.rects){const w=wide(t)*size,m=g.getTransform();F.rects.push({t,x:x-(align==='left'?0:align==='right'?w:w/2),y:y-size*.36,w,h:size*.72,m})}
  g.fillStyle=g.shadowColor=color;g.shadowBlur=2;g.font='600 '+size+'px Arial';g.textAlign=align;g.textBaseline='middle'
  g.fillText(t,x,y);g.shadowBlur=0
 }
 // Name eines Bedienteils: auf der Taste selbst oder darüber auf der Tafel, nie über den Rand.
 function name(c,items){
  if(c.lines)return c.lines
  const {w,h}=c
  let lines=c.label.split('\n'),size,max=w*.8
  if(c.over){
   size=h*.2;max=w*2.1
   for(const o of items)if(o!==c&&o.over&&o.label&&Math.abs(o.y-c.y)<h*.6)max=Math.min(max,Math.abs(o.x-c.x)-h*.09)
  }else size=c.st?Math.min(h*.42,10):Math.min(h*.42,w*.42)
  if(lines.length===1&&wide(c.label)*size>max&&/ /.test(c.label)){const k=c.label.lastIndexOf(' ');lines=[c.label.slice(0,k),c.label.slice(k+1)]}
  if(!c.over&&lines.length>1)size=Math.min(size,h*.25)
  size=Math.min(size,...lines.map(t=>max/wide(t)))
  return c.lines=lines.map((t,i)=>[t,c.over?-h/2-size*(lines.length-i-.5)*1.08-h*.05:(i-(lines.length-1)/2)*size*1.1+(c.st&&h>30?h*.1:0),size])
 }
 const moves={rad:()=>[0,P.gearLever?0:-95],schub:()=>[0,-P.lever[0]*(P.lever[0]<0?100:440)],klappe:()=>[0,90*P.flapLever],bremse:()=>[0,365*P.brakeLever]}
 F.overlay=()=>{
  const W=innerWidth,H=innerHeight,{n,spec,w,items}=F.current,img=F.images[n]
  const res=Math.min(1.5,devicePixelRatio)
  if(ctx.width!==Math.round(W*res)||ctx.height!==Math.round(H*res)){ctx.width=Math.round(W*res);ctx.height=Math.round(H*res)}
  g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,ctx.width,ctx.height)
  function at(x,y){
   const a=F.screen(x,y),b=F.screen(x+1,y),c=F.screen(x,y+1),u=ctx.width/2,v=ctx.height/2
   g.setTransform((b.x-a.x)*u,(a.y-b.y)*v,(c.x-a.x)*u,(a.y-c.y)*v,(a.x+1)*u,(1-a.y)*v)
  }
  if(n==='a')table(at)
  for(const c of items){
   if(c.screen||c.k&&!(c.angle||c.flip||c.used!=null))continue
   const {x,y,w:b,h,id}=c
   const center=F.screen(x,y);if(Math.abs(center.x)>1.4||Math.abs(center.y)>1.4)continue
   at(x,y)
   const r=Math.min(b,h)/2
   if(c.k){ // Schalter auf Konsole und Decke: das passende Bild zur Stellung, kurz aufleuchten beim Anklicken
    const s=c.zone==='a'?null:moved(c)
    if(s){g.filter=F.filter||'none';g.drawImage(s.cv,-s.R,-s.R);g.filter='none'}
    if(c.used!=null&&P.time-c.used<.25&&P.time>=c.used){g.fillStyle='#ffbc5344';g.fillRect(-b/2,-h/2,b,h)}
    continue
   }
   if(c.angle||c.flip?.()||id==='stick'&&(P.stick.x||P.stick.y)){
    g.save();g.filter=F.filter||'none';g.beginPath();g.ellipse(0,0,b*.5,h*.5,0,0,7);g.clip()
    if(c.angle)g.rotate(-c.angle())
    if(c.flip){const f=c.flip();if(f===1)g.scale(1,-1);if(f===.5)g.scale(1,.6)}
    if(id==='stick')g.translate(P.stick.x*28,P.stick.y*30)
    const k=img.width/w
    g.drawImage(img,(x-b/2)*k,(y-h/2)*k,b*k,h*k,-b/2,-h/2,b,h);g.restore()
   }
   if(c.used!=null&&P.time-c.used<.25&&P.time>=c.used){g.fillStyle='#ffbc5344';g.fillRect(-b/2,-h/2,b,h)}
   if(c.label&&n!=='a')for(const [t,v,size] of name(c,items))ink(t,0,v,size)
   if(S.elec.dc||/^bat|ext/.test(id))c.st?.()?.forEach((v,i)=>{if(v&&!(n==="a"&&v[1]==="w"))ink(v[0],0,v[0]==='▬▬▬'?-h*.24:c.over||n==='a'||id.startsWith('fire')?(i-.5)*h*.36:-h*.3,Math.min(h*.28,b*.7/wide(v[0])),colors[v[1]])})
   if(id==='splArm'&&P.spoilArmed)ink('ARMED',0,0,Math.min(12,b*.6/wide('ARMED')),colors.g)
  }
  for(const l of K.labels)if((l.zone==='mc'?'d':l.zone)===n&&l.t){
   const a=F.screen(l.x,l.y);if(Math.abs(a.x)>1.1||Math.abs(a.y)>1.1)continue
   at(l.x,l.y);const t=typeof l.t==='function'?l.t():l.t
   t.split('\n').forEach((s,i)=>ink(s,0,i*l.size*l.k,l.size*l.k,colors.a,l.align))
  }
  if(S.elec.dc)for(const [x,y,u,v] of Object.values(spec.lampen||{})){
   at((x+u)/2,(y+v)/2);if(P.gear>.99)ink('▼',0,0,29,colors.g);else if(P.gear>0)ink('UNLK',0,0,15,colors.r)
  }
  for(const [key,[x,y,b,h]] of Object.entries(spec.hebel||{})){
   const id=key.split('.')[0],[dx,dy]=moves[id]().map(v=>v*(spec.hebelMass||1))
   at(x+dx+b/2,y+dy+h/2);g.save();g.filter=F.filter||'none';g.drawImage(F.images[id],-b/2,-h/2,b,h);g.restore()
  }
 }
 return K
}
