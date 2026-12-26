import * as T from 'three'
import layout from '../assets/foto/flaechen.json'
import {clamp,RAD} from './math.js'
const files=import.meta.glob('../assets/foto/*.webp',{query:'?url',import:'default',eager:true})
const presets={
 vorn:['a',2600,1190,48], instrumente:['a',2630,1850,25], fcu:['a',3870,1400,16],
 mitte:['b',2720,1170,45],decke:['c',2048,1510,49],konsole:['d',2048,1400,53],
 mcdu:['d',1740,500,18],links:['l',1360,765,48],rechts:['l',1360,765,48]
}
export async function buildFoto(renderer,P,A,S,D,progress=()=>{}){
 const camera=new T.PerspectiveCamera(45,1,.01,8),head=new T.Quaternion(),pages={}
 const limit=Math.min(renderer.capabilities.maxTextureSize,(navigator.deviceMemory||8)<=4?3072:5500)
 let page,view,zoom,x,y,aspect=1
 const F={pages,camera,head,images:{},get current(){return page},get view(){return view}}
 for(const [i,n] of ['a','b','c','d','l','rad','schub','bremse','klappe'].entries()){
  const image=new Image();image.src=files['../assets/foto/'+n+'.webp'];await image.decode()
  const scale=Math.min(1,limit/image.width)
  const img=await createImageBitmap(image,{resizeWidth:Math.round(image.width*scale),resizeHeight:Math.round(image.height*scale),resizeQuality:'high'})
  F.images[n]=img;progress((i+1)/9)
  if(!layout[n])continue
  const spec=layout[n],[w,h]=spec.groesse,[cx,cy]=spec.geradeaus||[w/2,n==='b'?740:h/2]
  const f=spec.kamera?h/2/Math.tan(spec.kamera.blickwinkelSenkrecht*RAD/2):w/2/Math.tan((spec.blickwinkelWaagrecht||100)*RAD/2)
  const scene=new T.Scene(),group=new T.Group();scene.add(group)
  group.scale.set(1/f,-1/f,1);group.position.set(-cx/f,cy/f,-1)
  const map=new T.CanvasTexture(img);map.colorSpace=T.SRGBColorSpace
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
  x=X;y=Y;zoom=z;orient(x,y)
  camera.quaternion.copy(rot);camera.aspect=aspect;camera.fov=z;camera.updateProjectionMatrix();camera.updateMatrixWorld()
  head.setFromEuler(new T.Euler(page.spec.kamera?.neigung||0,(view==='links'?80:view==='rechts'?-80:0)*RAD,0,'YXZ')).multiply(rot)
 }
 F.go=(id,focus)=>{
  if(view&&renderer.domElement.isConnected&&view!==id){
   const old=document.createElement('canvas'),source=renderer.domElement
   old.width=source.width;old.height=source.height;old.getContext('2d').drawImage(source,0,0)
   old.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none'
   source.after(old);old.animate([{opacity:1},{opacity:0}],{duration:220}).onfinish=()=>old.remove()
  }
  const [n,X,Y,z]=presets[id]||presets.vorn;page=pages[n];view=id
  page.plate.scale.x=id==='rechts'?-1:1
  pose(...(focus||[X,Y,z]),true)
 }
 F.resize=(a)=>{aspect=a;pose(x,y,zoom,true)}
 F.pan=(dx,dy)=>{const k=page.f*2*Math.tan(zoom*RAD/2)/renderer.domElement.clientHeight;pose(x-dx*k,y-dy*k,zoom)}
 F.zoom=(delta)=>pose(x,y,zoom+delta)
 F.local=({x,y})=>{
  ray.set(x,y,.5).unproject(camera)
  return [page.cx-page.f*ray.x/ray.z,page.cy+page.f*ray.y/ray.z]
 }
 F.screen=(a,b)=>new T.Vector3((a-page.cx)/page.f,(page.cy-b)/page.f,-1).project(camera)
 F.render=(dt)=>{
  F.refresh?.(dt)
  const clear=renderer.autoClear;renderer.autoClear=false;renderer.render(page.scene,camera);renderer.autoClear=clear
 }
 screens(F,P,A,S,D);F.go('vorn');return F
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
  page.items.push({id,screen:true,x:(a[0]+points[2][0])/2,y:(a[1]+points[2][1])/2,w:W,h:H})
 }
 for(const page of Object.values(F.pages))for(const [id,points] of Object.entries(page.spec.bildschirme||{}))F.addDisplay(page,id,points)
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
