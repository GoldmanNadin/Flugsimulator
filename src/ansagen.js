import {buildSound} from './ton.js'
import {LINES,stepLines} from './schule.js'
import {fill,voices} from './durchsagen.js'
const instructions=new Map(stepLines())
export function audio(cfg){
 const sound=buildSound(),voice=window.speechSynthesis
 let last,paused=true,pa=null,wait=[]
 function say(text,cut=true,lang='de',urgent=false){
  if(pa&&!pa.preview&&!paused){if(!urgent){wait=[...wait.slice(-1),[text,cut,lang]];return}hush()} // Warnungen gehen vor, alles andere wartet
  if(!text||!cfg.sound||!cfg.speech||!voice||!window.SpeechSynthesisUtterance||paused)return
  const local=voice.getVoices().filter(v=>v.localService),pick=l=>local.find(v=>v.lang.startsWith(l)),chosen=pick(lang)||pick('de')
  if(!chosen)return
  if(cut)voice.cancel();else if(voice.speaking)return
  const u=new SpeechSynthesisUtterance(text);u.lang=chosen.lang;u.voice=chosen;u.rate=.98;voice.speak(u)
 }
 const german=()=>{const l=voice?.getVoices().filter(v=>v.localService&&v.lang.startsWith('de'))||[];return l[0]}
 function hush(){const o=pa;pa=null;wait=[];if(o){clearTimeout(o.timer);clearInterval(o.poll);o.src?.stop();if(o.tts)voice.cancel()}}
 // Eigene Durchsage abspielen. Gibt einen Hinweis zurück, wenn etwas fehlt.
 async function speak(q,g,name,preview,note){
  hush();const text=fill(q.text,g,name);if(g&&!preview)g.call={at:g.P.time,t:text?'Durchsage: „'+text+'“':'Durchsage: '+q.title,dur:Math.max(7,text.length/14)}
  if(!cfg.sound){note?.('Der Ton ist ausgeschaltet.');return}
  const me=pa={preview},end=()=>{if(pa!==me)return;clearInterval(me.poll);pa=null;const w=wait;wait=[];w.forEach((a,i)=>say(a[0],!i&&a[1],a[2]))}
  try{sound.start()}catch{}
  if(!preview||paused)voice?.cancel()
  const data=q.rec?q.data||await voices.get(q.id):null;if(pa!==me)return
  const gap=sound.ding()*1000
  me.timer=setTimeout(async()=>{
   if(data){const s=await sound.pa(data,end);if(pa!==me){s?.stop();return}if(s){me.src=s;return}note?.('Diese Aufnahme lässt sich nicht abspielen.')}
   const v=german();if(!text||!v||!window.SpeechSynthesisUtterance){if(text&&!v)note?.('Auf diesem Gerät gibt es keine deutsche Computerstimme. Nimm die Durchsage selbst auf.');if(g&&!preview&&text&&!v)g.call={at:g.P.time,t:'Keine deutsche Computerstimme gefunden. Text: „'+text+'“',dur:12};end();return}
   voice.cancel();const u=new SpeechSynthesisUtterance(text);u.lang=v.lang;u.voice=v;u.rate=.95;u.onend=u.onerror=end;me.tts=u;voice.speak(u)
   let quiet=0;me.poll=setInterval(()=>{quiet=voice.speaking||voice.pending?0:quiet+1;if(quiet>3)end()},500)
  },gap)
 }
 function pause(p){
  hush()
  paused=p||!cfg.sound
  if(paused)voice?.cancel()
  sound.pause(paused)
 }
 function enable(){
  if(cfg.sound)try{sound.start()}catch(e){console.warn('Ton steht nicht zur Verfügung.',e)}
  pause(false);last=null
 }
 function fx(name){if(!paused)sound.fx(name)}
 function update(g,d){
  const {P,S,A,C,K,task,env}=g
  if(!paused)sound.update(d,P,S,A,env.world,K,true,false)
  const announce=(t,cut,lang)=>{if(!t)return;g.call={at:P.time,t};say(t,cut,lang,cut)}
  if(last!==g.step){last=g.step;say(instructions.get(task.id+'-'+last)||g.current()?.t)}
  if(C.said&&g.flags.said!==C.said.at){g.flags.said=C.said.at;announce(C.said.t,false)}
  const v=P.speeds()
  if(!P.touch&&P.onGround)for(const [key,kt] of [['hundert',100],['v1',v.v1],['rot',v.vr]]){
   if(P.ias>=kt&&!g.flags[key]){g.flags[key]=true;announce(LINES.kopilot[key],true)}
  }
  const radio=g.M?.rad.last
  if(radio&&radio.n!==g.flags.radio){g.flags.radio=radio.n;if(radio.at>P.time-2)say(radio.t,true)}
  if(!g.M&&task.ready&&!g.flags.tower&&g.t>3){g.flags.tower=1;announce(LINES.turm.start,false)}
  if(!g.M&&A.phase==='approach'&&P.ra<1500&&!g.flags.land&&P.air){
   g.flags.land=1;announce(LINES.turm[task.id==='s6'?'nebel':task.id==='s11'?'regen':task.id==='s5'?'wind':'land'],false)
  }
  for(const id of S.calls.splice(0)){
   if(id==='cchord'||id==='chime')fx(id)
   else announce(LINES.gpws[id]||LINES.kopilot[id]||id,true,LINES.gpws[id]?'en':'de')
  }
 }
 return {fx,enable,pause,update,speak,hush}
}
