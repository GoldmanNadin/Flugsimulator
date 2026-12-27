import {buildSound} from './ton.js'
import {LINES,stepLines} from './schule.js'
const instructions=new Map(stepLines())
export function audio(cfg){
 const sound=buildSound(),voice=window.speechSynthesis
 let last,paused=true
 function say(text,cut=true,lang='de'){
  if(!text||!cfg.sound||!cfg.speech||!voice||!window.SpeechSynthesisUtterance||paused)return
  const local=voice.getVoices().filter(v=>v.localService),pick=l=>local.find(v=>v.lang.startsWith(l)),chosen=pick(lang)||pick('de')
  if(!chosen)return
  if(cut)voice.cancel();else if(voice.speaking)return
  const u=new SpeechSynthesisUtterance(text);u.lang=chosen.lang;u.voice=chosen;u.rate=.98;voice.speak(u)
 }
 function pause(p){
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
  const announce=(t,cut,lang)=>{if(!t)return;g.call={at:P.time,t};say(t,cut,lang)}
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
 return {fx,enable,pause,update}
}
