// Fliegt ganze Linienflüge von Parkposition zu Parkposition. Der Autopilot fliegt, der Copilot rollt, funkt und schaltet.
import {airports,loadGround} from '../test/load.js'
import {game} from '../src/spiel.js'
import {controls} from '../src/cockpit.js'
import {suggest} from '../src/flug.js'
import {LESSONS,SKY} from '../src/schule.js'
import {status} from '../src/checks.js'
import {local} from '../src/nav.js'
import {diff,clamp} from '../src/math.js'
const {ground}=await loadGround(),args=process.argv.slice(2),LOG=+process.env.LOG||0
const flights=(args.length?args:['EDDM-LOWS','LOWI-EDDM','LSZH-EDNY','EDNY-LSZH','LOWS-LOWI']).map(s=>s.split('-'))
for(const [a,b,start='stand',sky='wolkig',load] of flights){
 const wind={dir:260,kt:7},ap=id=>airports.find(x=>x.id===id),from=suggest(ap(a),'dep',wind),to=suggest(ap(b),'arr',wind)
 const task={id:'frei',title:a+' → '+b,from:a+'/'+from.name,to:b+'/'+to.name,at:{type:'runway',flaps:1},hour:12,day:100,free:true,help:{gear:true,flaps:true,fcu:true},w:{...LESSONS[0].w,...SKY[sky],wind},steps:[],
  flight:{start,seed:+process.env.SEED||3,radio:true,traffic:true,load:load?{pax:180,cargo:2500,fuel:9000}:{pax:140,cargo:1200,fuel:6000}}}
 const g=game(task,airports,ground),{P,A,C,S,M}=g;g.K=controls(P,A,S,{nd:{},mcduKey(){},pages:[]},C);g.K.look={};g.K.go=()=>{};let mark='',warn=new Set(),near=1e9,who=''
 const step=()=>{
  P.stick.x=P.stick.y=P.pedal=0;const q=g.current()
  if(q?.do&&(g.elapsed%2<.04))q.do(g)
  if(M.phase==='line'&&M.clear.takeoff&&!P.touch&&!q?.funk&&Math.abs(diff(P.hdg,g.from.brg))<4&&!M.auto){P.parking=false;P.brakes.fill(0);P.tiller=0;P.lever.fill(P.flex?.94:1);P.pedal=clamp(-local(g.from,P.pos[0],P.pos[2]).right*.02+diff(g.from.brg,P.hdg)*.05,-1,1)}
  if(!P.touch&&P.ias>P.speeds().vr&&!A.ap&&M.phase!=='in')P.stick.y=clamp(((A.guid.pitch||12)-P.pitch)*.12,-.6,.6)
  if(P.air&&P.ra>420&&!A.ap&&!P.touch)A.apOn()
  if(P.air&&P.ra>1500&&P.lever[0]>.9&&A.phase!=='goaround')P.lever.fill(.88)
  if(A.ap&&P.ra<1200&&P.ra>400&&A.phase==='approach'&&A.rwy.cat<3){A.apOff()}
  if(!A.ap&&P.air&&A.phase==='approach'&&A.dev){const {right}=local(g.to,P.pos[0],P.pos[2]),slope=Math.atan2(A.dev.path+3.1-P.pos[1],Math.max(P.gs*5.1,450))*57.3-g.to.gs
   P.stick.x=clamp((clamp(diff(g.to.brg-clamp(right*.061,-29,29),P.track)*2.1,-20,20)-P.roll)*.093,-1,1);P.stick.y=P.ra<50?.36:clamp((clamp(slope,-7,6)-P.gamma)*.165,-1,1)}
  if(P.ra<25&&A.phase==='approach')P.lever.fill(0)
  if(P.touch&&M.phase!=='in')P.lever.fill(0)
  if(P.touch&&P.gs>50){P.lever.fill(-.7);P.brakes.fill(.4);P.pedal=clamp((diff(g.to.brg,P.hdg)-local(g.to,P.pos[0],P.pos[2]).right*.25)*.1,-1,1)}else if(P.touch&&P.lever[0]<0)P.lever.fill(0)
 }
 for(let i=0;i<30*(+process.env.MAX||7200)&&!g.result;i++){
  g.tick(step)
  for(const w of S.warn)if(w.lvl>1)warn.add(w.id)
  for(const o of env(g))if(o.pos[1]>-1e4){const d=Math.hypot(...o.pos.map((v,k)=>v-P.pos[k]));if(d<near){near=d;who=o.name+' '+o.st+' in '+M.phase+' '+Math.round(g.t)+'s'}}
  const m=M.phase+' '+g.step;if(LOG&&m!==mark){mark=m;console.log(' ',Math.round(g.t)+'s',m,'von',g.task.steps.length,A.phase,'| s',Math.round(M.s),'/',Math.round(M.route?.len||0),'gs',Math.round(P.gs),'| ',g.M.rad.last?.t?.slice(0,130)||'')}
  if(LOG>1&&i%(30*LOG)===0)console.log('   ',Math.round(g.t),M.phase,g.step,A.phase,A.vert,Math.round(P.alt),Math.round(P.ias),Math.round((A.left||0)/1852),Math.round(M.s),'gs'+P.gs.toFixed(1),g.T.list.map(o=>o.st+(o.v|0)).join())
 }
 const ok=g.result?.pass&&near>30;console.log(a+'→'+b,start,sky,ok?'OK':'FEHLER',Math.round(g.t/60)+' min',g.result?.title||M.phase+' '+g.step+'/'+g.task.steps.length+': '+g.current()?.t+(g.current()?.check?status(g,g.current().check).filter(q=>!q.done).map(q=>q.t):''),'|',g.result?.reason||'','| Landung',g.result?.score,Math.round(g.result?.right??0)+' m','| nächstes Flugzeug',Math.round(near)+' m ('+who+') | Warnungen',[...warn].join()||'keine')
 if(!ok)process.exitCode=1
}
function env(g){return g.env.traffic.list}
