import {buildSpeech} from './sprechen.js'
import {due} from './durchsagen.js'
import {LESSONS,SCENES,SKY} from './schule.js'
import {runway,buildRoute,ends} from './nav.js'
import {CITY as names,suggest} from './flug.js'
import {fuelPlan,takeoff,weights,headwind,crosswind,LIMIT} from './beladung.js'
import {CHECKS,status as checkStatus} from './checks.js'
import {ahead} from './geo.js'
import {pilot} from './wer.js'
import {PARTS} from './landung.js'
import {METERS,OVERVIEW,reading} from './lesen.js'
import {alarms} from './alarm.js'
import {clamp,NM,RAD,qrot} from './math.js'
import {Vector3} from 'three'
const $=id=>document.getElementById(id)
const read=id=>{try{return localStorage.getItem('flug.'+id)}catch{return null}}
const esc=t=>String(t).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'})[c])
const views={vorn:'Captain',mitte:'Cockpit',instrumente:'Anzeigen',fcu:'Autopilot',mcdu:'Rechner',decke:'Decke',konsole:'Konsole',fenster:'Fenster',links:'Links',rechts:'Rechts',aussen:'Außen'}
const screens={pfd:'Fluglage, Tempo und Höhe',nd:'Karte und Flugweg',ewd:'Triebwerke und Warnungen',sd:'Bordsysteme',isis:'Ersatzanzeige',mcdu:'Flugrechner',clock:'Uhr'}
const options=(values,v)=>Object.entries(values).map(([id,t])=>'<option value="'+id+'" '+(id===v?'selected':'')+'>'+t+'</option>').join('')
function button(parent,id,label,fn){
 const b=document.createElement('button');b.id=id;b.textContent=label;b.onclick=e=>{b.blur();fn(e)};$(parent).append(b);return b
}
export function buildUI({I,start,pause,rewind,speed,airports,resize}){
 let tab=0,g,F,K,step,mark,alarmed='',shown=null,guided=-1
 const cfg={units:false,stick:true,buttons:true,sound:true,speech:true,quality:'auto',livery:'blau',feel:matchMedia('(prefers-reduced-motion:reduce)').matches?'aus':'normal'}
 try{Object.assign(cfg,JSON.parse(read('cfg')||'{}'))}catch{}
 const save=()=>{try{localStorage.setItem('flug.cfg',JSON.stringify(cfg))}catch{}}
 const out={menu,cfg,begin,update,orbit:{yaw:25,pitch:12,d:52}}
 const look=id=>{g.outside=id==='aussen';if(!g.outside)F.go(id)}
 // Umschauen ohne Leiste: von der Decke über Fenster, Captain und Anzeigen bis zur Konsole
 const LEVELS=['decke','fenster','vorn','instrumente','konsole'],LEVEL={mitte:2,fcu:2,mcdu:4,links:2,rechts:2}
 function turn(dir){
  if(g.outside)return look('vorn')
  const v=F.view,i=LEVEL[v]??LEVELS.indexOf(v)
  if(dir==='links'||dir==='rechts')look(v===(dir==='links'?'rechts':'links')?'vorn':dir)
  else look(LEVELS[clamp(i+(dir==='hoch'?-1:1),0,4)])
 }
 // Wer über den Bildrand hinaus zieht, schaut in den nächsten Bereich.
 let pull=null
 function past([x,y]=[0,0],dx,dy){
  if(pull?.drag!==I.drag)pull={drag:I.drag,x:0,y:0}
  if(Math.abs(dy)>=Math.abs(dx))pull.y=y*pull.y<0?0:pull.y+y;else pull.x=x*pull.x<0?0:pull.x+x
  const n=F.current.n,v=F.view,to=Math.abs(pull.y)>90?pull.y>0?(n==='d'?'vorn':/[abl]/.test(n)?'decke':0):n==='c'?'vorn':/[abl]/.test(n)?'konsole':0:Math.abs(pull.x)>90&&/[abl]/.test(n)?pull.x>0?(v==='rechts'?'vorn':v!=='links'&&'links'):v==='links'?'vorn':v!=='rechts'&&'rechts':0
  if(to){look(to);pull.done=1}
 }
 function menu(){
  g=null
  $('tabs').replaceChildren()
  ;['Flugschule','Szenarien','Freier Flug','Einstellungen'].forEach((label,i)=>{
   button('tabs','tab'+i,label,()=>{tab=i;menu()}).classList.toggle('on',tab===i)
  })
  const el=$('content')
  $('menu').className='t'+tab
  if(tab<2){
   const list=tab?SCENES:LESSONS,done=list.filter(l=>read(l.id)).length,first=list.find(l=>!read(l.id))||list[0]
   if(!tab){ // Lektionen als Wegpunkte auf einer Flugbahn: rollen, steigen, reisen, landen
    const spots=[[7,88],[23,66],[40,38],[59,16],[77,42],[93,88]],i0=list.indexOf(first)
    el.innerHTML='<div class="lead"><h1>Dein Platz<br>im Cockpit</h1><p>Vom ersten Blick auf die Instrumente bis zur Landung. Dein Copilot zeigt dir jeden Schritt.</p><button class="primary" id="start">'+(done===6?'Lektion 1 wiederholen':done?'Weiter mit Lektion '+(i0+1):'Erste Lektion starten')+'</button></div><div id="path"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="ground" d="M0 88H100"/><path class="way" d="M0 88H7C14 88 17 78 23 66S33 46 40 38 51 16 59 16 71 28 77 42 85 88 93 88H100"/></svg><div id="list"></div></div><p class="progress">'+done+' von 6 Lektionen geschafft</p>'
    $('start').onclick=()=>start(first)
    list.forEach((l,i)=>{
     const b=button('list',l.id,'',()=>start(l)),ok=read(l.id);b.className=ok?'done':l===first?'next':''
     b.style.left=spots[i][0]+'%';b.style.setProperty('--y',spots[i][1]+'%')
     b.innerHTML='<i>'+(ok?'✓':i+1)+'</i><span><b>'+l.title+'</b><em>'+l.sub+'</em><em>etwa '+l.min+' Minuten</em></span>'
    })
   }else{ // Szenarien als Abflugtafel
    el.innerHTML='<div class="spread"><h1>Szenarien</h1><p class="progress">'+done+' von 13 geschafft</p></div><div id="board"><div class="row top"><span>Nr.</span><span>Flug</span><span>Stufe</span><span>Dauer</span><span>Status</span></div><div id="list"></div></div>'
    list.forEach((l,i)=>{
     const b=button('list',l.id,'',()=>intro(l)),ok=read(l.id);b.className='row'+(ok?' done':'');b.style.setProperty('--i',i)
     const flap=t=>'<span class="flap">'+[...t].map(c=>'<u>'+c+'</u>').join('')+'</span>'
     b.innerHTML=flap(String(i+1).padStart(2,'0'))+'<span class="what"><b>'+l.title+'</b><em>'+l.sub+'</em></span><span class="level" role="img" aria-label="Stufe '+l.level+' von 5">'+[1,2,3,4,5].map(n=>'<s class="'+(n<=l.level?'on':'')+'"></s>').join('')+'</span>'+flap(String(l.min).padStart(2,'0'))+'<span class="state">'+(ok?'Geschafft':'Bereit')+'</span>'
    })
   }
  }else if(tab===2)free(el)
  else{
   el.innerHTML='<h1>Einstellungen</h1><fieldset id="prefs"><label>Bildqualität<select id="quality">'+options({auto:'Automatisch',niedrig:'Niedrig',mittel:'Mittel',hoch:'Hoch'},cfg.quality)+'</select></label><label>Bewegung spüren<select id="feel">'+options({aus:'Aus',normal:'Normal',stark:'Stark'},cfg.feel)+'</select></label><label>Farben von Appenzell Air<select id="livery">'+options({blau:'Blau und Weiss',rot:'Rot und Grün'},cfg.livery)+'</select></label></fieldset><button id="manual">Legende & Anleitung</button> <button id="mine">Eigene Durchsagen</button>'
   $('quality').onchange=e=>{cfg.quality=e.target.value;save()}
   $('livery').onchange=e=>{cfg.livery=e.target.value;save()}
   $('feel').onchange=e=>{cfg.feel=e.target.value;save()}
   for(const [key,t] of Object.entries({units:'Tempo in km/h und Höhe in Metern',stick:'Steuerknüppel einblenden',buttons:'Schnelltasten einblenden',sound:'Ton',speech:'Stimmen für Anweisungen und Funk'})){
    const label=document.createElement('label')
    label.innerHTML=t+'<input type="checkbox" '+(cfg[key]?'checked':'')+'>'
    label.onchange=e=>{cfg[key]=e.target.checked;save()};$('prefs').append(label)
   }
   for(const [id,t,opts,v,set] of [['easy','Steuerung',{an:'Leicht (hält die Lage)',aus:'Echt wie im Airbus'},I.cfg.easy?'an':'aus',v=>I.cfg.easy=v==='an'],
    ['invert','Pfeiltasten',{aus:'↓ hebt die Nase (wie echt)',an:'↑ hebt die Nase'},I.cfg.invert?'an':'aus',v=>I.cfg.invert=v==='an'],
    ['sens','Empfindlichkeit',{'0.6':'Sanft','1':'Normal','1.4':'Kräftig'},String(I.cfg.sens),v=>I.cfg.sens=+v]]){
    const label=document.createElement('label');label.innerHTML=t+'<select id="'+id+'">'+options(opts,v)+'</select>'
    label.onchange=e=>{set(e.target.value);I.save()};$('prefs').append(label)
   }
   $('manual').onclick=legend;$('mine').onclick=talk.list
  }
 }
 function shut(){$('status').close();if(g){g.paused=false;out.mute(false)}}
 const talk=buildSpeech({dialog,close:shut,play:(q,name,preview)=>out.speak?.(q,g,name,preview,talk.note),hush:()=>out.hush?.(),game:()=>g})
 $('status').addEventListener('close',()=>talk.end())
 function dialog(html,label='Zurück',fn){
  const s=$('status');if(g){g.paused=true;out.mute(true)}
  s.innerHTML=html;button('status','close',label,()=>{if(fn){fn();return}shut()}).className='primary'
  if(!s.open)s.showModal();s.scrollTop=0
 }
 function intro(l){
  dialog('<small>Szenario · '+l.min+' Minuten</small><h2>'+l.title+'</h2><p>'+l.brief+'</p><p class="muted">'+l.steps[0].t+'</p>','Flug starten',()=>{shut();start(l)})
  button('status','cancel','Zurück',()=>$('status').close())
 }
 function free(el){
  const pick=(id,label,opts,v)=>'<label>'+label+'<select id="'+id+'">'+options(opts,v)+'</select></label>'
  const slide=(id,label,min,max,step,v)=>'<label>'+label+'<span class="slide"><input type="range" id="'+id+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+v+'"><output id="'+id+'V"></output></span></label>'
  el.innerHTML='<div class="pass '+cfg.livery+'"><strong class="line">Appenzell Air<em>Captain '+esc(talk.B.name)+'</em></strong><div><span>Von</span><b id="passA"></b><em id="nameA"></em></div><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M15 4Q16 0 17 4L18 12 30 19V22L18 18 17 26 21 29V31L16 30 11 31V29L15 26 14 18 2 22V19L14 12Z"/></svg><div><span>Nach</span><b id="passB"></b><em id="nameB"></em></div><p id="route"></p></div><div class="plan"><fieldset><legend>Strecke</legend>'+pick('from','Abflug',names,'EDDM')+pick('to','Ziel',names,'LSZH')+'<label id="detour">Alpenrunde · ca. 93 Minuten<input type="checkbox" id="scenic"></label>'+pick('place','Beginn',{stand:'Parkposition, Strom läuft',cold:'Parkposition, alles aus',runway:'Auf der Startbahn'},'stand')+pick('rwyDep','Startbahn',{},'')+pick('rwyArr','Landebahn',{},'')+pick('hour','Tageszeit',{6:'Morgens',13:'Mittags',18.5:'Abends',23:'Nachts'},'13')+'</fieldset><fieldset><legend>Wetter</legend>'+pick('weather','Wetter',{klar:'Klar',wolkig:'Einige Wolken',bedeckt:'Bedeckt',regen:'Regen',nebel:'Nebel',gewitter:'Gewitter',schnee:'Schnee'},'wolkig')+slide('windDir','Wind aus',10,360,10,260)+slide('windKt','Windstärke',0,38,1,7)+slide('windGust','Böen dazu',0,20,1,0)+'<p class="muted" id="windInfo"></p></fieldset><fieldset><legend>Beladung</legend>'+slide('pax','Passagiere',0,180,1,150)+slide('cargo','Fracht',0,9000,100,1500)+slide('fuel','Treibstoff',2000,18600,100,6000)+'<button id="fuelAuto">Treibstoff passend berechnen</button><p class="muted" id="loadInfo"></p></fieldset><fieldset><legend>An Bord</legend>'+pick('crew','Aufgaben',{team:'Kapitän mit Copilot',solo:'Alles selbst bedienen'},'team')+pick('radio','Funk',{an:'Mit Freigaben',aus:'Ohne Funk'},'an')+pick('others','Andere Flugzeuge',{an:'Ja',aus:'Nein'},'an')+pick('faults','Pannen',{aus:'Keine',an:'Eine Überraschung'},'aus')+'</fieldset></div><p id="planError" class="bad"></p><button class="primary" id="depart">Flug starten →</button>'
  const ap=id=>airports.find(p=>p.id===id);let auto=true
  function rwys(){ // Bahnen passend zum Wind vorschlagen
   for(const [id,sel,kind] of [['rwyDep','from','dep'],['rwyArr','to','arr']]){
    const a=ap($(sel).value),best=suggest(a,kind,wind()).name,old=$(id).dataset.ap===a.id?$(id).value:''
    $(id).innerHTML=options({'':'Nach Wind: '+best,...Object.fromEntries(ends(a).map(n=>[n+' ',n]))},old);$(id).dataset.ap=a.id
   }
  }
  const wind=()=>({dir:+$('windDir').value,kt:+$('windKt').value,gust:+$('windGust').value?+$('windKt').value+ +$('windGust').value:undefined})
  function plan(){
   const a=$('from').value,b=$('to').value,w=wind(),same=a===b
   for(const [id,u] of [['windDir','°'],['windKt',' Knoten'],['windGust',' Knoten'],['pax',''],['cargo',' kg'],['fuel',' kg']])$(id+'V').textContent=$(id).value+u
   rwys()
   const rw=(id,key,kind)=>{const n=$(id).value.trim();return n?runway(ap(key),n):suggest(ap(key),kind,w)}
   $('passA').textContent=a;$('passB').textContent=b;$('nameA').textContent=names[a];$('nameB').textContent=names[b]
   $('detour').hidden=a!=='EDDM'||b!=='LSZH'
   const scenic=!$('detour').hidden&&$('scenic').checked,from=rw('rwyDep',a,'dep'),to=rw('rwyArr',b,'arr')
   if(same){$('route').textContent='Bitte zwei verschiedene Orte wählen.';$('depart').disabled=true;return}
   const r=buildRoute({from,to,scenic}),pax=+$('pax').value,cargo=+$('cargo').value,need=fuelPlan(r.len,weights({pax,cargo,fuel:0}).zfw)
   if(auto)$('fuel').value=need.block
   $('fuelV').textContent=$('fuel').value+' kg'
   const load={pax,cargo,fuel:+$('fuel').value},q=weights(load),W={...LESSONS[0].w,...SKY[$('weather').value]},t=takeoff({mass:q.tow,rwy:from,wind:w,dT:W.dT||0,wet:!!W.wet})
   const say=(r,n)=>{const h=headwind(r,w),c=Math.abs(crosswind(r,w));return n+' '+r.name+': '+Math.round(Math.abs(h))+' Knoten '+(h<0?'Rückenwind':'Gegenwind')+', '+Math.round(c)+' von der Seite'}
   $('windInfo').textContent=say(from,'Start')+' · '+say(to,'Landung')
   $('loadInfo').textContent='Startgewicht '+(q.tow/1000).toFixed(1)+' t von '+LIMIT.mtow/1000+' t · Startstrecke etwa '+t.need+' m, Bahn '+Math.round(from.full)+' m · Mindestens '+need.min+' kg Treibstoff'
   $('route').textContent='Start auf Bahn '+from.name+', Landung auf Bahn '+to.name+' · '+Math.round(r.len/1000)+' km · etwa '+need.time+' Minuten in der Luft'
   const no=[...q.no];if(load.fuel<need.min)no.push('Zu wenig Treibstoff: mindestens '+need.min+' kg.');if(!t.ok)no.push('Die Startbahn ist für dieses Gewicht zu kurz.')
   if(q.tow-need.trip>LIMIT.mlw)no.push('Bei der Landung noch zu schwer: höchstens '+LIMIT.mlw+' kg. Weniger tanken oder weniger laden.')
   if(headwind(from,w)<-15||headwind(to,w)<-10)no.push('Zu viel Rückenwind auf der gewählten Bahn.')
   $('planError').textContent=no.join(' ');$('depart').disabled=no.length>0
   $('depart').onclick=()=>{
    const team=$('crew').value==='team'
    start({id:'frei',scenic,title:names[a]+' → '+names[b],from:a+'/'+from.name,to:b+'/'+to.name,at:{type:'runway',flaps:1},day:$('weather').value==='schnee'?20:100,hour:+$('hour').value,
     help:{gear:team,flaps:team,fcu:team},w:{...W,wind:w,aloft:{dir:w.dir+15,kt:w.kt*1.8+8},turb:Math.max(W.turb||0,w.kt/24+(w.gust?.4:0))},free:true,steps:[],
     flight:{start:$('place').value,radio:$('radio').value==='an',traffic:$('others').value==='an',faults:$('faults').value==='an',load,seed:1+Math.floor(Math.random()*1e6)}})
   }
  }
  for(const id of ['from','to','scenic','place','rwyDep','rwyArr','weather','crew'])$(id).onchange=plan
  for(const id of ['windDir','windKt','windGust','pax','cargo'])$(id).oninput=plan
  $('fuel').oninput=()=>{auto=false;plan()};$('fuelAuto').onclick=()=>{auto=true;plan()};plan()
 }
 function legend(){
  dialog('<small>A320neo · Legende</small><h2>So steuerst du</h2><p>Auf eine freie Stelle klicken und ziehen, um dich umzusehen. Mausrad oder zwei Finger zum Zoomen. Ein Klick vergrößert eine Anzeige. Mit „Captain“ kommst du zurück. Ziehst du über den Bildrand hinaus, schaust du zur Decke, zur Konsole oder zur Seite. Das geht auch mit Bild ↑, Bild ↓, Pos1 und Ende. Taste H gibt freie Sicht aus dem Fenster.</p><p><b>Fliegen</b> · Ziehe den Kreis links nach unten, um die Nase anzuheben. Schiebe ihn nach links oder rechts für eine Kurve. Der Balken daneben regelt den Schub.</p><p><b>Schalten</b> · Anklicken zum Umschalten. Drehknöpfe mit dem Mausrad verstellen. Drücken folgt dem Flugplan, Ziehen übernimmt deinen Wert. Auf dem Handy antippen und die Tasten nutzen.</p><p><b>Anzeige</b> · Blau ist Himmel, Braun Boden. Links Tempo in Knoten, rechts Höhe in Fuß. Auf der Karte folgt dein Flugzeug der grünen Linie. Gelbe Pfeile markieren das Ziel der Aufgabe.</p><p><b>Autopilot</b> · AP 1 hält den Flugweg. SPD ist das Tempo, HDG der Kurs, ALT die Höhe und V/S das Steigen oder Sinken pro Minute. CL ist die Schubstellung für den Steigflug.</p><p>↓ / ↑ Nase heben / senken · ← / → Kurve · Q/E lenken · W/S Schub · R Umkehrschub · B bremsen · P Parkbremse · G Fahrwerk · F / Umschalt+F Klappen · A Autopilot · X Wischer · T Schubregelung · L Landelicht · V Bremsklappen · M Maussteuerung · C Außenansicht · O Copilot rollt · N Lotsen rufen · K Kabine rufen · 8, 9, 0 Antworten · 1–7 Ansichten · +/− Zeit · Esc Pause</p>')
 }
 // Alle wichtigen Zahlen auf einem Bild, jede mit Nummer genau an ihrer Stelle
 function overview(){
  g.D.aim=null;g.D.pfd(1)
  dialog('<h2>Wo lese ich was ab?</h2><p class="muted">Das ist der linke Bildschirm vor dir, so wie er jetzt gerade aussieht.</p><canvas id="big" width="900" height="900"></canvas><ol id="places"></ol>','Zurück zum Flug')
  const c=$('big').getContext('2d');c.scale(1.5,1.5);c.drawImage(g.D.canvas.pfd,0,0)
  OVERVIEW.forEach((k,i)=>{
   const m=METERS[k],[x,y,w,h]=m.at(g),v=m.get(g)
   if(k!=='ra'||g.P.air&&v<2500)mark1(c,x,y,w,h,i+1)
   $('places').insertAdjacentHTML('beforeend','<li><b>'+m.n+': '+(k==='ra'&&v>=2500?'jetzt nicht zu sehen':(m.show?m.show(v):Math.round(v/(m.step||1))*(m.step||1))+(k==='roll'?'':m.u))+'</b><br>'+m.wo+'</li>')
  })
 }
 function mark1(c,x,y,w,h,n){
  c.strokeStyle='#ffcc72';c.lineWidth=3.5;c.beginPath();c.roundRect(x-w/2,y-h/2,w,h,9);c.stroke()
  if(!n)return
  const u=clamp(x-w/2,13,587),v=clamp(y-h/2,13,587);c.fillStyle='#ffcc72';c.beginPath();c.arc(u,v,13,0,7);c.fill();c.fillStyle='#111';c.font='bold 17px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillText(n,u,v+1)
 }
 // Aktuelle Zahl, Ziel, passende Taste, Lupe und Ring am echten Bildschirm
 function coach(q){
  const r=reading(g,q,{touch:I.used==='finger',invert:I.cfg.invert});$('read').hidden=!r;g.D.aim=r?.rows.filter(x=>x.v!=null)||null
  const ring=$('ring');ring.hidden=true
  if(!r)return
  const {m,k}=r.main,cv=g.D.canvas[m.s]||F.source(m.s),[x,y,w,h]=m.at(g)
  if($('read').dataset.k!==k){$('read').dataset.k=k;$('where').innerHTML='<b>Wo steht das?</b> '+m.wo}
  $('rows').innerHTML=r.rows.map(o=>'<div class="'+(o.ok?'good':o.ok===false?'miss':'')+(o===r.main?' main':'')+'"><span>'+o.name+'</span><b>'+esc(o.now)+'</b><span>'+(o.goal?(o.ok?'✓ ':'Ziel ')+esc(o.goal):'')+'</span></div>').join('')
  $('tipp').textContent=r.tip;$('tipp').className=r.done?'good':'';$('tipp').hidden=!r.tip
  $('hold').hidden=!r.hold;$('hold').firstChild.style.width=r.hold*100+'%'
  if(!$('detail').hidden&&cv){
   const L=$('lens'),c=L.getContext('2d'),[a,b,vw,vh]=m.view,s=Math.min(L.width/vw,L.height/vh)
   c.setTransform(1,0,0,1,0,0);c.fillStyle='#04060a';c.fillRect(0,0,L.width,L.height)
   c.setTransform(s,0,0,s,L.width/2-(a+vw/2)*s,L.height/2-(b+vh/2)*s);c.drawImage(cv,0,0);mark1(c,x,y,w,h)
  }
  const it=!g.outside&&F.current.items.find(i=>i.screen&&i.id===m.s);if(!it)return
  const at=(px,py)=>{const u=px/cv.width,v=py/cv.height,[A,B,C,D]=it.corners,p=i=>(A[i]*(1-u)+B[i]*u)*(1-v)+(D[i]*(1-u)+C[i]*u)*v,o=F.screen(p(0),p(1));return [(o.x+1)*innerWidth/2,(1-o.y)*innerHeight/2]}
  const [l,t]=at(x-w/2,y-h/2),[e,f]=at(x+w/2,y+h/2)
  if(e<0||l>innerWidth||f<0||t>innerHeight)return
  ring.hidden=false;ring.className=r.done?'good':'';Object.assign(ring.style,{left:l-4+'px',top:t-4+'px',width:e-l+8+'px',height:f-t+8+'px'})
  ring.firstChild.textContent=r.main.name+' '+r.main.now
 }
 // Du oder Autopilot: immer sichtbar, auch bei eingeklappter Anleitung
 let whoAt=-9
 function who(){
  const el=$('wer'),w=pilot(g,{touch:I.used==='finger',invert:I.cfg.invert}),k=w.who+w.t+w.n+w.b+w.part
  if(el.dataset.k===k||!w.now&&el.dataset.t!==w.t&&g.P.time>=whoAt&&g.P.time-whoAt<.9)return // kurze Wechsel nicht flackern lassen
  if(el.dataset.t!==w.t)whoAt=g.P.time;el.dataset.t=w.t
  if(w.now&&!el.classList.contains('now'))g.ton?.('chime')
  el.dataset.k=k;el.className=w.who+(w.now?' now':'');$('instruction').hidden=!!(w.now&&w.act&&/durchst|neu anf/.test(w.t))
  const [b,s,go,dots]=el.children;dots.hidden=!w.part;dots.innerHTML=w.part?'<em>Landung '+w.part+' von '+PARTS+'</em>'+Array.from({length:PARTS},(_,i)=>'<i class="'+(i+1<w.part?'ok':i+1===w.part?'on':'')+'"></i>').join(''):'';b.textContent=w.t;s.textContent=w.n;go.hidden=!w.b;go.textContent=w.b||'';go.onclick=()=>{go.blur();w.act?w.act():K.act('ap1')};el.onclick=e=>{if(w.c&&e.target!==go&&K.find(w.c)){look('vorn');K.show(w.c)}}
 }
 // Warnungen: Titel, Dringlichkeit, Erklärung und anklickbare Schritte
 function warn(){
  const l=alarms(g).filter(a=>!/AP OFF/.test(a.en)||g.A.lost?.why),el=$('alarm'),ids=l.map(a=>a.id)
  g.quiet=(g.quiet||[]).filter(id=>ids.includes(id))
  const top=l.find(a=>!g.quiet.includes(a.id))||l[0],small=top&&g.quiet.includes(top.id)
  el.hidden=!top;if(!top){if(alarmed&&(mark==='mWarn'||mark==='mCaut'))mark=null;alarmed='';el.dataset.k='';return}
  const hid=/^v-(terr|pull)/.test(top.id)&&g.env.hidden(g.P)
  const k=top.id+small+hid+top.steps.map(s=>+!!s.done)+ids
  if(alarmed!==top.id){alarmed=top.id;if(/^[a-z]/.test(top.id)&&!top.id.startsWith('v-')&&!g.task.steps.length)mark=top.lvl===3?'mWarn':'mCaut'}
  if(el.dataset.k===k)return
  el.dataset.k=k;el.className=(top.lvl===3?'red':'yellow')+(small?' small':'')
  const next=top.steps.findIndex(s=>!s.done)
  el.innerHTML='<div class="head"><span class="sign">'+(top.lvl===3?'SOFORT HANDELN':'BEACHTEN')+'</span><small>'+esc(top.en)+'</small></div><h3>'+esc(top.t)+'</h3>'+(small?'':'<p>'+esc(top.de)+(hid?' Du siehst ihn schlecht, weil er in Wolken, Nebel oder Dunst liegt. Vertrau der Warnung.':'')+'</p><div id="todo"></div>')+(l.length>1?'<p class="more">Ausserdem: '+l.filter(a=>a!==top).map(a=>esc(a.t)).join(' · ')+'</p>':'')
  if(!small)top.steps.forEach((s,i)=>{
   const b=document.createElement(s.c?'button':'div');b.className=s.done?'done':i===next?'next':'';b.innerHTML='<span>'+(s.done?'✓':i+1+'.')+' '+esc(s.de)+'</span>'+(s.c&&!s.done?'<em>Zeigen</em>':'')
   if(s.c)b.onclick=()=>{b.blur();if(K.find(s.c)){if(g.outside)look('vorn');K.show(s.c);mark=s.c}}
   $('todo').append(b)
  })
  const row=document.createElement('div');row.className='foot';el.append(row)
  const add=(t,fn)=>{const b=document.createElement('button');b.textContent=t;b.onclick=()=>{b.blur();fn()};row.append(b)}
  if(!small){add('Verstanden, Ton aus',()=>{g.quiet.push(top.id);g.S.cancel('warn');g.S.cancel('caution');el.dataset.k=''});if(!top.id.startsWith('v-'))add('Wo leuchtet es?',()=>{const id=top.lvl===3?'mWarn':'mCaut';if(g.outside)look('vorn');K.show(id);mark=id})}
  else add('Schritte zeigen',()=>{g.quiet=g.quiet.filter(i=>i!==top.id);el.dataset.k=''})
 }
 // Freie Sicht: In der Fenster-Ansicht und bei Bergwarnung rücken alle Karten vom Fenster weg.
 let danger='',calm=0
 function outlook(){
  const {P,S,env}=g,id=alarms(g).find(a=>/^v-(terr|pull)/.test(a.id))?.id,el=$('peak')
  if(id){
   calm=P.time
   if(!danger){danger='an';if(!g.outside&&!['vorn','fenster','mitte'].includes(F.view)){danger=F.view;F.go('vorn')}}
  }else if(danger&&(P.time-calm>4||P.time<calm)){if(danger!=='an'&&F.view==='vorn'&&!g.outside)F.go(danger);danger=''}
  const c=$('flight').classList;c.toggle('frei',!!danger||F.view==='fenster'&&!g.outside);c.toggle('berg',!!danger)
  $('free').classList.toggle('on',F.view==='fenster'&&!g.outside);$('turn').hidden=g.outside
  el.hidden=true;const k=S.terrain&&env.peak;if(!k||!danger||g.outside||!/[abl]/.test(F.current.n))return
  const [a,b,w,o]=P.q,e=qrot(P.q,-.53,1.45,-13.9),d=k.map((v,i)=>v-P.pos[i]-e[i]),h=F.head.clone().invert(),u=new Vector3(...qrot([-a,-b,-w,o],...d)).applyQuaternion(h),front=u.z<0;u.applyMatrix4(F.camera.projectionMatrix)
  if(!front||Math.abs(u.x)>.96||Math.abs(u.y)>.96)return
  el.hidden=false;el.style.left=(u.x+1)*50+'%';el.style.top=(1-u.y)*50+'%'
  el.firstChild.textContent='Berg · '+(Math.hypot(...d)/1000).toFixed(1).replace('.',',')+' km'
 }
 // Schritt mit mehreren Handgriffen: zeigt, was schon stimmt und was noch fehlt.
 function parts(q){
  if(g.M)return
  const el=$('check');el.hidden=!q?.parts;if(!q?.parts)return
  const l=q.parts.map(x=>({...x,done:!!x.ok(g)})),k=l.map(x=>x.done+x.now(g)).join()+g.step
  if(el.dataset.k===k)return
  el.dataset.k=k;el.replaceChildren()
  for(const x of l){const b=document.createElement('button');b.className=x.done?'done':'';b.innerHTML='<span>'+(x.done?'✓':'○')+' '+x.t+'</span><span>'+(x.done?'':x.now(g))+'</span>';b.onclick=()=>{b.blur();if(!x.done){if(g.outside)look('vorn');K.show(x.c);mark=x.c}};el.append(b)}
 }
 function begin(next,k,f){
  alarmed=danger='';pull=null
  g=next;K=k;F=f;step=guided=-1;mark=null
  $('read').dataset.k='';$('message').textContent='';$('detail').hidden=false;$('fold').textContent='−'
  $('tip').hidden=$('pointer').hidden=$('aim').hidden=true
  $('actions').hidden=!cfg.buttons;$('pad').hidden=$('thr').hidden=!cfg.stick
  I.mouse=I.brake=I.rev=false;I.touch={x:0,y:0,on:false}
  for(const p of Object.values(F.pages))for(const c of p.items)if(c.screen){
   c.n=screens[c.id.replace(/2$/,'')]||'Anzeige';c.t='Zum Vergrößern anklicken.';c.click=()=>K.show(c.id)
   if(!K.ctl.has(c.id))K.ctl.set(c.id,c)
  }
  // „Zeig mir“: führt durch alle offenen Handgriffe des Schritts, auch durch Checklisten und den Bordrechner.
  const target=()=>{
   const q=g.current()
   let id=q?.zeig?q.zeig(g):q?.c
   if(q?.parts)id=q.parts.find(x=>!x.ok(g))?.c||id
   if(id==='mcdu')id=g.mcdu?.next()||id
   if(id==='ir1')id=['ir1','ir2','ir3'].find(k=>!g.S.sw[k])||id
   if(id==='pumpL'){const off=q.check==='parking';id=['pumpL','pumpC','pumpR'].find(k=>off?g.S.sw[k]:!g.S.sw[k])||id}
   if(id==='land'&&q.check)id=q.check==='vacate'?g.S.sw.land?'land':'strobe':g.S.sw.land?'strobe':'land'
   if(id==='mode'&&g.task.id==='s13'&&g.step===12&&!g.S.sw.mode)id='apuBleed'
   return id
  }
  g.show=(again)=>{
   const q=g.current(),id=target();shown=id
   if(!again)guided=g.step
   if(id==='@aussen')return look('aussen')
   if(g.outside)look('vorn')
   if(id==='@funk'){mark=null;const f=$('funk');if(g.original?.flight.radio!==false)f.hidden=false;f.classList.remove('ruf');void f.offsetWidth;f.classList.add('ruf');return}
   if(id&&K.find(id)){K.show(id);mark=id}
   else F.go(typeof q?.w==='string'?q.w:'vorn')
  }
  g.guide=()=>{if(guided===g.step&&target()!==shown)g.show(true)}
  $('funk').hidden=!g.funk||g.original?.flight.radio===false;$('funk').dataset.n='';$('check').hidden=true;$('check').dataset.k=''
  $('history')?.remove()
  const history=button('detail','history','Bisherige Schritte',()=>{
   dialog('<h2>'+g.task.title+'</h2>'+g.task.steps.slice(0,g.step+1).map((q,i)=>'<p><b>'+(i+1)+'.</b> '+q.t+'</p>').join(''))
  });history.hidden=!g.task.steps.length
  $('keys').append(history);$('show').onclick=()=>g.show();$('help').onclick=()=>g.help()
  $('fold').onclick=()=>{if($('flight').classList.contains('frei')){look('vorn');return}$('detail').hidden=!$('detail').hidden;$('fold').textContent=$('detail').hidden?'+':'−'}
  $('bar').replaceChildren();$('actions').replaceChildren();g.outside=false
  const bar=(id,t,fn)=>button('bar',id,t,fn)
  bar('pause','Pause',pause);bar('plan','Flugplan',()=>{
   const r=g.A.route
   dialog('<small>Flugplan</small><h2>'+g.task.title+'</h2><p>'+(g.task.from||'In der Luft')+' → '+(g.to?g.to.ap+'/'+g.to.name:'Übungsgebiet')+'</p><p>'+(r?r.legs.map((l,i)=>i===g.A.i?'<b class="ok">'+l.name+'</b>':l.name).join(' → '):'Freies Üben')+'</p><p>Flugzeit '+Math.floor(g.t/60)+' Minuten</p>')
  });bar('legend','Legende',legend)
  if(g.M){bar('checks','Checkliste',()=>{g.showCheck=!g.showCheck;$('check').dataset.k=''});}
  bar('radioB','Funk',()=>{$('funk').hidden=!$('funk').hidden;phone()})
  bar('where1','Ablesen',overview);bar('pa','Durchsage',talk.list)
  bar('stick','Stick',()=>{$('pad').hidden=$('thr').hidden=!$('pad').hidden})
  bar('buttons','Tasten',()=>$('actions').hidden=!$('actions').hidden)
  $('bar').insertAdjacentHTML('beforeend','<span id="views"></span><select id="viewSel" aria-label="Ansicht wählen">'+options(views,'vorn')+'</select>')
  for(const [id,t] of Object.entries(views))button('views',id,t,()=>look(id))
  $('viewSel').onchange=e=>{look(e.target.value);e.target.blur()}
  bar('free','Freie Sicht',()=>look(F.view==='fenster'&&!g.outside?'vorn':'fenster'))
  $('turn').replaceChildren();for(const [d,t,n] of [['links','‹','Nach links schauen'],['hoch','⌃','Nach oben schauen'],['runter','⌄','Nach unten schauen'],['rechts','›','Nach rechts schauen']]){button('turn','turn'+d,t,()=>turn(d));$('turn'+d).ariaLabel=$('turn'+d).title=n}
  bar('out','−',()=>F.zoom(5));bar('in','+',()=>F.zoom(-5));bar('rate','1×',()=>speed());bar('back','↶ 30 s',rewind)
  bar('sound','Ton',()=>{cfg.sound=!cfg.sound;save();out.audio?.()})
  const act=(id,t,fn)=>button('actions',id,t,fn)
  for(const [id,t] of Object.entries({parking:'Parken',ap1:'AP 1',gear:'Fahrwerk',appr:'Anflug',flaps:'Klappen +',less:'Klappen −'}))act('btn'+id,t,()=>K.act(id==='less'?'flaps':id,'click',id==='less'?-1:1))
  act('toga','Vollgas',()=>thrust(1));act('idle','Leerlauf',()=>thrust(0));act('cl','CL',()=>thrust(.88))
  act('reverse','Umkehr',()=>{if(g.P.onGround)thrust(g.P.lever[0]<0?0:-.8)})
  for(const [id,t] of [['brake','Bremse'],['pedL','‹ Pedal'],['pedR','Pedal ›']]){
   const b=act(id,t,()=>{}),set=v=>{if(id==='brake')I.brake=v;else I.keys[v?'add':'delete'](id==='pedL'?'KeyQ':'KeyE')}
   b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);set(true)};b.onlostpointercapture=()=>set(false)
  }
  if(g.M)act('roll','Copilot rollt',()=>g.taxiHelp())
  act('arm','Spoiler',()=>K.act('splArm'))
  update(g,0)
  watch.observe($('bar'));watch.observe($('metrics'));watch.observe($('funk'))
 }
 // Die Leiste kann umbrechen: alles darüber rückt um ihre wirkliche Höhe nach oben.
 const watch=new ResizeObserver(()=>{for(const [k,id] of [['--bar','bar'],['--info','metrics'],['--funk','funk']])if($(id).offsetHeight)$('flight').style.setProperty(k,$(id).offsetHeight+'px')})
 function thrust(v){if(g){g.C.lever=null;g.P.lever.fill(clamp(v,g.P.onGround?-1:0,1))}}
 function use(p,d,shift,touch){
  if(g?.outside)return
  const c=K.pick(p);if(!c)return
  if(touch&&(c.turn||c.pull)){
   dialog('<h2>'+c.n+'</h2><p>'+c.t+'</p><b id="value"></b><br>','Fertig')
   const act=(how,dir,big)=>{K.act(c.id,how,dir,big);const f=g.A.fcu;$('value').textContent='Tempo '+(f.spd??'AUTO')+' · Kurs '+(f.hdg??'AUTO')+' · Höhe '+f.alt+' · Steigen '+(f.vs??'AUTO')}
   for(const [l,how,dir,big] of [['−−','turn',-1,true],['−','turn',-1],['+','turn',1],['++','turn',1,true],['Drücken','push',1],['Ziehen','pull',1],['Schalten','click',1]])if(c[how])button('status','set'+l,l,()=>act(how,dir,big))
  }else K.act(c.id,c.push?(d<0?'pull':'push'):'click',d,shift)
 }
 Object.assign(I.on,{
  zoom:d=>{if(g?.outside)out.orbit.d=clamp(out.orbit.d*(1+d*.02),24,400);else F?.zoom(d)},look:(x,y)=>{if(g){if(g.outside){out.orbit.yaw-=x*.3;out.orbit.pitch=clamp(out.orbit.pitch+y*.25,-20,85)}else if(!(pull?.done&&pull.drag===I.drag))past(F.pan(x,y),x,y);g.mem.look+=Math.hypot(x,y)/140}},
  wheel:(d,b,p)=>{if(!g||g.paused)return;if(g.outside)return out.orbit.d=clamp(out.orbit.d*(1-d*.08),24,400);const c=K.pick(p);if(c?.turn)K.act(c.id,'turn',d,b);else F.zoom(-d*2)},
  grab:p=>{if(g?.outside)return;const c=K?.pick(p);if(c?.id==='stick')return {drag:(dy,dx)=>{I.touch={on:true,x:clamp(I.touch.x+dx/46,-1,1),y:clamp(I.touch.y+dy/46,-1,1)}}};return c},
  click:use,thrust,push:d=>thrust(g.P.lever[0]+d),up:code=>{if(g&&['KeyW','KeyS'].includes(code))I.snap(g.P)},
  key:(code,shift)=>{
   if(!g||$('status').open)return
   if(code==='Escape')return pause()
   if(g.paused)return
   const id={KeyA:'ap1',KeyF:'flaps',KeyG:'gear',KeyP:'parking',KeyX:'wiperL',KeyT:'athr',KeyL:'land',KeyV:'spdbrk'}[code]
   if(id)K.act(id,'click',shift?-1:1)
   if(code==='KeyM')I.mouse=!I.mouse
   if(code==='KeyC')look(g.outside?'vorn':'aussen')
   if(code==='KeyH')look(F.view==='fenster'&&!g.outside?'vorn':'fenster')
   const dir={PageUp:'hoch',PageDown:'runter',Home:'links',End:'rechts'}[code];if(dir)turn(dir)
   if(code==='KeyO'&&g.M)g.taxiHelp()
   if(/^Digit[890]/.test(code)){const i='890'.indexOf(code.at(-1));if(g.talk.view())g.talk.pick(i);else if(g.funk?.on)g.funk.pick(i)}
   if(code==='KeyN'||code==='KeyK')call(code==='KeyN'?'funk':'kabine')
   if(/^Digit[1-7]/.test(code))look(Object.keys(views)[+code.at(-1)-1])
   if(['Equal','BracketRight','NumpadAdd','Minus','NumpadSubtract','Slash'].includes(code))speed(['Minus','NumpadSubtract','Slash'].includes(code)?-1:1)
  }
 })
 // Funk und Kabine: Gespräch, Antworten und die Knöpfe zum Rufen. Gibt es in jedem Flug.
 function phone(){
  const T=g.talk,v=T.view(),f=g.funk,o=f?.on?f.options().slice(0,3):[],tr=T.tray,R=T.rad
  if(v?.id==='ring'&&!$('funk').dataset.rang){$('funk').dataset.rang=1;$('funk').hidden=false;$('funk').classList.remove('ruf');void $('funk').offsetWidth;$('funk').classList.add('ruf')}
  if(v?.id!=='ring')delete $('funk').dataset.rang
  $('flight').classList.toggle('rede',!$('funk').hidden&&!!v)
  if($('funk').hidden)return
  const at=f?.on&&f.station||T.station(),key=[R.last?.n,at.name,v?.id,v?.items.map(x=>x.k),o.map(x=>x.k),tr.food,tr.drink,tr.eaten,tr.drunk].join('|')
  if($('funk').dataset.n===key)return
  $('funk').dataset.n=key
  const log=R.log.slice(-3);$('funkText').innerHTML='<small>'+at.name+(/\d/.test(at.freq||'')?' · '+at.freq:'')+'</small>'+(log.map((m,i)=>'<p class="'+(i<log.length-1?'old':'')+(m.inside?' innen':'')+'"><b>'+m.who+(m.inside&&m.who==='Du'?' an Kabine':'')+':</b> '+m.t+'</p>').join('')||'<p class="old">Noch kein Gespräch.</p>')
  const add=(box,html,fn,cls)=>{const b=document.createElement('button');b.innerHTML=html;if(cls)b.className=cls;b.onclick=()=>{b.blur();fn();phone()};box.append(b)},num=i=>i<3?'<kbd>'+'890'[i]+'</kbd> ':''
  $('funkKeys').replaceChildren();o.forEach((x,i)=>add($('funkKeys'),(v?'':num(i))+x.k,()=>f.pick(i)))
  const M=$('talkMenu');M.replaceChildren();M.hidden=!v
  if(v){const h=document.createElement('b');h.textContent=v.title;M.append(h);v.items.forEach((x,i)=>add(M,num(i)+x.k,()=>T.pick(i)));if(v.id!=='ring')add(M,v.back?'‹ Zurück':'Schließen',()=>v.back?T.open(v.back):T.close(),'leise')}
  const B=$('callKeys');B.replaceChildren()
  add(B,'<kbd>N</kbd> Lotsen rufen',()=>T.open('funk'),v&&['funk','umleiten'].includes(v.id)?'on':'');add(B,'<kbd>K</kbd> Kabine rufen',()=>T.open('kabine'),v&&['kabine','essen'].includes(v.id)?'on':'')
  if(tr.food&&tr.eaten<1)add(B,'Essen',()=>T.eat('food'));if(tr.drink&&tr.drunk<1)add(B,'Trinken',()=>T.eat('drink'))
  if(tr.food||tr.drink)add(B,'Tisch zeigen',()=>{if(g.outside)look('vorn');$('actions').hidden=true;F.go('instrumente',[2420,2440,38])})
 }
 const call=m=>{$('funk').hidden=!g.talk.open(m)&&!g.M;$('funk').dataset.n='';phone()}
 function mission(q){ // Checkliste und Rollhilfe
  const id=q?.check||g.showCheck&&g.checkId();$('check').hidden=!id
  if(id){
   const list=checkStatus(g,id),k=id+g.P.flapLever+list.map(x=>+x.done).join('')
   if($('check').dataset.k!==k){
    $('check').dataset.k=k;$('check').innerHTML='<b>'+CHECKS[id].t+'</b>'
    for(const x of list){const b=document.createElement('button');b.className=x.done?'done':'';b.innerHTML='<span>'+(x.done?'✓':'○')+' '+x.t+'</span><span>'+x.soll+(x.c==='flaps'&&!x.done?' · jetzt '+g.P.flapLever:'')+'</span>';b.onclick=()=>{b.blur();if(!x.done&&K.find(x.c)){look('vorn');K.show(x.c);mark=x.c}};$('check').append(b)}
   }
  }
  const t=g.turnInfo();$('taxi').hidden=!t;if(t)$('taxi').textContent=t
  const roll=$('btnroll');if(roll){roll.hidden=!(g.P.onGround&&g.M.route);roll.classList.toggle('on',g.M.auto)}
 }
 function update(next,delta){
  if(g!==next)return
  const {P,A,C,task}=g,q=g.current(),s=$('pointer')
  phone();if(g.M)mission(q);else $('taxi').hidden=true
  if(q?.live){$('taxi').hidden=false;$('taxi').textContent=q.live(g)}
  coach(q);who();warn();outlook();parts(q)
  if(!I.touch.on){const k=$('pad').offsetWidth*.31;$('dot').style.transform='translate('+P.stick.x*k+'px,'+P.stick.y*k+'px)'}
  if(step!==g.step){
   step=g.step;mark=null;guided=-1
   $('count').textContent=q?'Schritt '+(step+1)+' / '+task.steps.length:'Freier Flug'
   $('title').textContent=task.title
   $('instruction').textContent=q?.t||task.brief||'Du fliegst selbst. Der Flugplan zeigt die nächsten Ziele.'
   $('hint').textContent=((navigator.maxTouchPoints&&q?.touch)||q?.k||'').replace(/[↓↑]/g,c=>I.cfg.invert?c==='↓'?'↑':'↓':c)
   $('help').hidden=!q?.do;$('show').hidden=!q||!(q.c||q.w||q.zeig)
   if(task.id==='l1'&&step>0&&step<8||task.id==='s13'&&q?.c)g.show()
   else if(q?.w==='vorn')F.go('vorn')
  }
  g.guide()
  const c=K.find(mark),p=c&&F.screen(c.x,c.y)
  s.hidden=g.outside||!$('ring').hidden&&/^(pfd|fcu)/.test(mark||'')||!p||!F.current.items.includes(c)||Math.abs(p.x)>1||Math.abs(p.y)>1
  if(!s.hidden){s.style.left=(p.x+1)*50+'%';s.style.top=(1-p.y)*50+'%'}
  const aim=$('aim');aim.hidden=true
  if((task.gates||(g.M||task.free)&&!A.ap&&A.phase==='approach')&&A.dev&&A.dev.d<12000&&A.dev.d>300&&P.air&&F.view==='vorn'&&!g.outside){
   const r=g.to,d=Math.max(0,A.dev.d-650),[x,z]=ahead(r.tx,r.tz,r.brg,-d)
   const [a,b,c,w]=P.q,v=qrot([-a,-b,-c,w],x-P.pos[0],r.elev+3.1+d*Math.tan(r.gs*RAD)-P.pos[1],z-P.pos[2])
   const u=new Vector3(...v).project(F.camera)
   if(Math.abs(u.x)<1&&Math.abs(u.y)<1&&u.z>0){aim.hidden=false;aim.style.left=(u.x+1)*50+'%';aim.style.top=(1-u.y)*50+'%'}
  }
  $('rate').textContent=g.rate+'×';$('sound').textContent=cfg.sound?'Ton an':'Ton aus'
  const now=g.outside?'aussen':F.view;if($('viewSel').value!==now&&document.activeElement!==$('viewSel'))$('viewSel').value=now
  for(const k of Object.keys(views))$(k).classList.toggle('on',g.outside?k==='aussen':F.view===k)
  $('btnap1').classList.toggle('on',A.ap);$('btnparking').classList.toggle('on',P.parking)
  $('thr').firstChild.style.bottom=clamp(12+P.lever[0]*80,0,92)+'%'
  const route=task.to?(task.from?.split('/')[0]||'Flug')+' → '+(g.to?g.to.ap+'/'+g.to.name:task.to)+' · '+Math.round((P.air?A.left||0:P.touch?0:A.route?.len||0)/NM)+' NM':'A320neo'
  $('metrics').innerHTML=route+'<br>'+(cfg.units?Math.round(P.ias*1.852)+' km/h · '+Math.round(P.alt*.3048)+' m':Math.round(P.ias)+' kt · '+Math.round(P.alt)+' ft')+' · '+Math.round(A.magHdg())+'°<br>Klappen '+P.flapLever+' · Schub '+Math.round(P.lever[0]*100)+' %'+(!P.air&&!P.touch?' · Abheben '+Math.round(P.speeds().vr*(cfg.units?1.852:1)):'')
  const note=[A.note,C.said,g.call].filter(o=>o&&P.time-o.at<(o.dur||7)&&P.time>=o.at).sort((a,b)=>b.at-a.at)[0]
  const own=due(talk.B.list,g);if(own)out.speak?.(own,g,talk.B.name)
  $('message').textContent=I.mouse?'Maus steuert · M zum Beenden':note?.t||''
  const item=!g.outside&&K.pick(I.pointer),tip=$('tip')
  tip.hidden=!item||!!I.drag||I.used==='finger'||I.mouse
  if(!tip.hidden){
   tip.style.left=clamp((1+I.pointer.x)*innerWidth/2+15,4,innerWidth-280)+'px'
   tip.style.top=clamp((1-I.pointer.y)*innerHeight/2+18,5,innerHeight-158)+'px'
   tip.textContent=item.n+' · '+item.t+' '+(item.hint||'')
  }
 }
 menu();return out
}
