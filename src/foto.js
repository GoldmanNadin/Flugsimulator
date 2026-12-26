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
 F.go('vorn');return F
}
