import {pilot,TAKE} from './wer.js'
import {buildSound} from './ton.js'
import {LINES,stepLines} from './schule.js'
import {fill,voices} from './durchsagen.js'
import {PILOT,controller,file,plan} from './sprache.js'
const instructions=new Map(stepLines())
// Rang: Zurufe unterbrechen alles, Funk unterbricht den Lehrer, eine neue Anweisung ersetzt die alte. Der Rest wartet.
const CUTS={ruf:['ruf','funk','lehrer','sagt'],funk:['lehrer','sagt'],innen:['lehrer','sagt'],lehrer:['lehrer'],sagt:[]}
export function audio(cfg){
 const sound=buildSound(),voice=window.speechSynthesis
 let last,paused=true,pa=null,now=null,list=[]
 const german=()=>voice?.getVoices().find(v=>v.localService&&v.lang.startsWith('de'))
 // Aufnahmen für einen Satz suchen. Am Funk springt notfalls die andere Lotsenstimme ein.
 const recorded=(role,text)=>{for(const r of role==='turm'?['turm','radar']:role==='radar'?['radar','turm']:[role]){const p=plan(r,text);if(p?.every(o=>sound.has(o.id)))return p}return null}
 function stop(){const o=now;now=null;if(!o)return;clearInterval(o.poll);if(o.tts)voice.cancel();else sound.hush()}
 function run(){
  if(now||paused||pa&&!pa.preview)return
  const q=list.shift();if(!q)return
  if(performance.now()-q.at>15000)return run()
  const me=now=q,end=()=>{if(now!==me)return;clearInterval(me.poll);now=null;setTimeout(run,150)}
  const p=recorded(q.role,q.text)
  if(p){sound.say(p,{radio:q.kind==='funk',cabin:q.role==='crew',done:end});return}
  const v=german();if(!v||!window.SpeechSynthesisUtterance){end();return}
  voice.cancel();const u=new SpeechSynthesisUtterance(q.text);u.lang=v.lang;u.voice=v;u.rate=.98;u.onend=u.onerror=end;q.tts=u;voice.speak(u)
  let quiet=0;q.poll=setInterval(()=>{quiet=voice.speaking||voice.pending?0:quiet+1;if(quiet>3)end()},500)
 }
 function say(kind,role,text){
  if(!text||!cfg.sound||!cfg.speech||paused)return
  if(kind==='ruf'&&pa&&!pa.preview)hush() // Zurufe gehen vor, alles andere wartet das Ende der Durchsage ab
  const cut=CUTS[kind];list=list.filter(q=>!cut.includes(q.kind)).slice(-3);list.push({kind,role,text,at:performance.now()})
  if(now&&cut.includes(now.kind))stop()
  run()
 }
 function warn(text){if(paused||!cfg.sound)return;if(pa&&!pa.preview)hush();sound.warnVoice(file('gpws',text).slice(5))} // Stimme des Flugzeugs: spricht immer sofort
 function hush(){const o=pa;pa=null;if(o){clearTimeout(o.timer);clearInterval(o.poll);o.src?.stop();if(o.tts)voice.cancel();if(o.rec)sound.hush()}}
 // Eigene Durchsage abspielen. Gibt einen Hinweis zurück, wenn etwas fehlt.
 async function speak(q,g,name,preview,note){
  hush();stop();const text=fill(q.text,g,name);if(g&&!preview)g.call={at:g.P.time,t:text?'Durchsage: „'+text+'“':'Durchsage: '+q.title,dur:Math.max(7,text.length/14)}
  if(!cfg.sound){note?.('Der Ton ist ausgeschaltet.');return}
  const me=pa={preview},end=()=>{if(pa!==me)return;clearInterval(me.poll);pa=null;run()}
  try{sound.start()}catch{}
  const data=q.rec?q.data||await voices.get(q.id):null;if(pa!==me)return
  const gap=sound.ding()*1000
  me.timer=setTimeout(async()=>{
   if(data){const s=await sound.pa(data,end);if(pa!==me){s?.stop();return}if(s){me.src=s;return}note?.('Diese Aufnahme lässt sich nicht abspielen.')}
   const known=name.trim()===PILOT,p=text&&recorded('kabine',known?text:fill(q.text.replace(/Mein Name ist \{name\}, ich/i,'Ich'),g,'')) // Namen sind nicht aufgenommen
   if(p){me.rec=1;if(name&&!known&&/\{name\}/i.test(q.text))note?.('Die aufgenommene Stimme kennt deinen Namen nicht und sagt „Ihr Captain“.');sound.say(p,{cabin:true,done:end});return}
   const v=german();if(!text||!v||!window.SpeechSynthesisUtterance){if(text&&!v)note?.('Auf diesem Gerät gibt es keine deutsche Computerstimme. Nimm die Durchsage selbst auf.');if(g&&!preview&&text&&!v)g.call={at:g.P.time,t:'Keine deutsche Computerstimme gefunden. Text: „'+text+'“',dur:12};end();return}
   voice.cancel();const u=new SpeechSynthesisUtterance(text);u.lang=v.lang;u.voice=v;u.rate=.95;u.onend=u.onerror=end;me.tts=u;voice.speak(u)
   let quiet=0;me.poll=setInterval(()=>{quiet=voice.speaking||voice.pending?0:quiet+1;if(quiet>3)end()},500)
  },gap)
 }
 function pause(p){
  hush();stop();list=[]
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
  const announce=(kind,role,t)=>{if(!t)return;g.call={at:P.time,t};say(kind,role,t)}
  if(last!==g.step){last=g.step;say('lehrer','lehrer',instructions.get(task.id+'-'+last)||g.current()?.t)}
  if(C.said&&g.flags.said!==C.said.at){g.flags.said=C.said.at;announce('sagt','kopilot',C.said.t)}
  // Linienflug und freier Flug: gesprochener Hinweis zum Übernehmen, in den Übungen sagt es der Schritt selbst
  if((g.M||task.free)&&A.ap&&P.air&&!g.flags.take&&P.ra<=TAKE&&pilot(g).now){g.flags.take=1;say('lehrer','lehrer','Jetzt du! Autopilot aus und ruhig weiter auf die Bahn zu.')}
  if(P.ra>1500)g.flags.take=0
  const v=P.speeds()
  if(!P.touch&&P.onGround)for(const [key,kt] of [['hundert',100],['v1',v.v1],['rot',v.vr]]){
   if(P.ias>=kt&&!g.flags[key]){g.flags[key]=true;announce('ruf','kopilot',LINES.kopilot[key])}
  }
  const seen=g.flags.radio||0
  for(const m of g.talk?.rad.log||[])if(m.n>seen){g.flags.radio=m.n;if(m.p>P.time-3)say(m.inside?'innen':'funk',controller(m.who),m.t)}
  if(!g.M&&task.ready&&!g.flags.tower&&g.t>3){g.flags.tower=1;announce('funk','turm',LINES.turm.start)}
  if(!g.M&&A.phase==='approach'&&P.ra<1500&&!g.flags.land&&P.air){
   g.flags.land=1;announce('funk','turm',LINES.turm[task.id==='s6'?'nebel':task.id==='s11'?'regen':task.id==='s5'?'wind':'land'])
  }
  for(const id of S.calls.splice(0)){
   if(id==='cchord'||id==='chime')fx(id)
   else if(LINES.gpws[id]){g.call={at:P.time,t:LINES.gpws[id]};warn(LINES.gpws[id])}
   else announce('ruf','kopilot',LINES.kopilot[id]||id)
  }
 }
 return {fx,enable,pause,update,speak,hush}
}
