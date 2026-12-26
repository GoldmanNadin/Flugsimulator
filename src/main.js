import * as T from 'three'
import {buildFoto,connect} from './foto.js'
import * as assets from './assets.js'
import {buildWorld,sunVector} from './world.js'
import {buildDisplays} from './displays.js'
import {buildInput} from './steuerung.js'
import {qrot,qmul} from './math.js'
import {game,dt} from './spiel.js'
import {audio} from './ansagen.js'
import {buildUI} from './ui.js'

const $=id=>document.getElementById(id)
const status=$('status'),menu=$('menu'),flight=$('flight')
const R=new T.WebGLRenderer({antialias:false})
document.body.prepend(R.domElement)
const I=buildInput(R.domElement,{pad:$('pad'),dot:$('dot'),thr:$('thr'),mouseY:0})
let uiElapsed=0,land,W,g,F,K,loading=false,previous=0,acc=0,ui
import {quality} from './leistung.js'
const perf=quality(R)
const matrix=new T.Matrix4()
function resize(){
 R.setSize(innerWidth,innerHeight)
 W?.resize(innerWidth,innerHeight);F?.resize(innerWidth/innerHeight)
}
resize();addEventListener('resize',resize)
function progress(n,label){
 status.innerHTML='<h2>'+label+'</h2><progress max="100" value="'+n+'"></progress> '+Math.round(n)+' %'
 if(!status.open)status.showModal()
}
async function start(task){
 if(loading)return
 sounds.enable();loading=true;flight.hidden=true;menu.hidden=true;g=null
 try{
  progress(3,'Landschaft laden')
  await new Promise(resolve=>setTimeout(resolve,80))
  land??=await assets.loadLand()
  progress(18,'Himmel und Gelände aufbauen')
  W??=await buildWorld(R,{bytes:assets.bytes,land},assets.airports)
  perf.init(W,ui.cfg.quality)
  const next=game(task,assets.airports,land.ground,W),{P,A,S,C,env}=next
  progress(38,'Flughafen laden')
  await W.load((next.from||next.to||{ap:'EDDM'}).ap);W.setWeather(env.weather)
  const D=next.D=buildDisplays(P,A,S,env)
  if(!F)F=await buildFoto(R,P,A,S,D,v=>progress(45+v*53,'Cockpit laden'))
  else F.bind(P,A,S,D)
  K=next.K=connect(F,P,A,S,D,C)
  next.ton=sounds.fx;K.onUse=(id,how)=>{next.use(id);sounds.fx(how==='turn'?'knob':['gear','flaps','thrust'].includes(id)?'lever':'click')};K.go=F.go
  Object.defineProperty(K,'look',{get:()=>({pitch:F.view==='vorn'?-.2:1,yaw:0})})
  resize();F.go('vorn');g=next;acc=0;I.keys.clear()
  ui?.begin(g,K,F);draw(.05);previous=performance.now();status.close();flight.hidden=false
 }catch(e){
  console.error(e);status.innerHTML='<h2>Laden fehlgeschlagen</h2><p></p><button>Zurück</button>'
  status.querySelector('p').textContent=e.message;status.querySelector('button').onclick=home
 }finally{loading=false}
}
function home(){sounds.pause(true);g=null;menu.hidden=false;flight.hidden=true;status.close();ui?.menu()}
function pause(){
 if(!g||g.result||loading)return
 g.paused=!g.paused;sounds.pause(g.paused);I.keys.clear()
 if(!g.paused){previous=performance.now();status.close();return}
 status.innerHTML='<h2>Pause</h2><button id="resume">Weiterfliegen</button><button id="rewind">30 s zurück</button><button id="end">Zum Menü</button>'
 status.showModal()
 $('resume').onclick=pause;$('rewind').onclick=rewind;$('end').onclick=home
}
function rewind(){if(g){g.rewind();previous=performance.now();sounds.pause(false);status.close();I.keys.clear();acc=0}}
function speed(dir=1){if(g)g.rate=dir>0?(g.rate===8?1:g.rate*2):Math.max(1,g.rate/2)}
function finish(){
 sounds.pause(true);const r=g.result
 if(r.pass)try{localStorage.setItem('flug.'+g.task.id,'1')}catch{}
 status.innerHTML='<h2>'+r.title+'</h2><p>'+r.reason+'</p>'+
 (r.score==null?'':'<p>Landung · '+r.score+'/100</p><p>Sinken '+Math.round(-r.vs)+' Fuß/min · '+Math.round(r.ias)+' Knoten</p><p>'+Math.round(Math.abs(r.right))+' m von der Mitte · '+Math.round(r.along)+' m nach Bahnbeginn</p>')+
 '<button id="end">Zum Menü</button><button id="again">Neu starten</button><button id="rewind">30 s zurück</button>'
 $('end').onclick=home;$('again').onclick=()=>start(g.task);$('rewind').onclick=rewind;status.showModal()
}
status.oncancel=e=>{e.preventDefault();if(!loading){if(g?.paused)pause();else status.close()}}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&g&&!g.paused)pause()})
function draw(delta){
 const {P,task,env}=g,l=F.head,eye=qrot(P.q,-.53,1.45,-13.9)
 W.day=task.day||170;W.hour=env.clock();W.sun.copy(sunVector(W.day,W.hour))
 if(F.current.n==='c'||F.current.n==='d')R.clear()
 else{
 W.update(delta,P.pos.map((v,i)=>v+eye[i]),qmul(P.q,l.toArray()),F.camera.fov,P.vel)
 W.wiper=K.X.wiper;W.render(matrix.makeRotationFromQuaternion(l));perf.sample(delta)
 }
 F.light(W.sun.y);F.render(delta)
}
function frame(now){
 requestAnimationFrame(frame)
 const delta=Math.min(2,Math.max(0,(now-previous)/1000));previous=now
 if(!g||g.paused||loading)return
 acc+=delta*g.rate
 while(acc>=dt&&!g.result){g.tick((P,d)=>I.update(P,d,true));acc-=dt}
 draw(delta)
 uiElapsed+=delta
 if(uiElapsed>=.05){sounds.update(g,uiElapsed);ui.update(g,uiElapsed);uiElapsed=0}
 if(g.result)finish()
}
requestAnimationFrame(frame)
ui=buildUI({I,start,pause,rewind,speed,airports:assets.airports,resize})

const sounds=audio(ui.cfg)
ui.audio=sounds.enable;ui.mute=sounds.pause
