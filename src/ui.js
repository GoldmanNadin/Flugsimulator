import {LESSONS,SCENES,SKY} from './schule.js'
import {PREFER,runway,buildRoute} from './nav.js'
import {ahead} from './geo.js'
import {clamp,NM,RAD,qrot} from './math.js'
import {Vector3} from 'three'
const $=id=>document.getElementById(id)
const read=id=>{try{return localStorage.getItem('flug.'+id)}catch{return null}}
const names={EDDM:'München',LSZH:'Zürich',LOWS:'Salzburg',LOWI:'Innsbruck',EDNY:'Friedrichshafen'}
const views={vorn:'Captain',mitte:'Cockpit',instrumente:'Anzeigen',fcu:'Autopilot',mcdu:'Rechner',decke:'Decke',konsole:'Konsole',links:'Links',rechts:'Rechts'}
const screens={pfd:'Fluglage, Tempo und Höhe',nd:'Karte und Flugweg',ewd:'Triebwerke und Warnungen',sd:'Bordsysteme',isis:'Ersatzanzeige',mcdu:'Flugrechner',clock:'Uhr'}
const options=(values,v)=>Object.entries(values).map(([id,t])=>'<option value="'+id+'" '+(id===v?'selected':'')+'>'+t+'</option>').join('')
function button(parent,id,label,fn){
 const b=document.createElement('button');b.id=id;b.textContent=label;b.onclick=e=>{b.blur();fn(e)};$(parent).append(b);return b
}
export function buildUI({I,start,pause,rewind,speed,airports,resize}){
 let tab=0,g,F,K,step,mark
 const cfg={units:true,stick:true,buttons:true,sound:true,speech:true,quality:'auto'}
 try{Object.assign(cfg,JSON.parse(read('cfg')||'{}'))}catch{}
 const save=()=>{try{localStorage.setItem('flug.cfg',JSON.stringify(cfg))}catch{}}
 const out={menu,cfg,begin,update}
 function menu(){
  g=null
  $('tabs').replaceChildren()
  ;['Flugschule','Szenarien','Freier Flug','Einstellungen'].forEach((label,i)=>{
   button('tabs','tab'+i,label,()=>{tab=i;menu()}).classList.toggle('on',tab===i)
  })
  const el=$('content')
  if(tab<2){
   const list=tab?SCENES:LESSONS,done=list.filter(l=>read(l.id)).length,first=list.find(l=>!read(l.id))||list[0]
   el.innerHTML=tab?'<small>Training · '+done+' von 13 geschafft</small><h1>Szenarien</h1><p class="muted">Wähle einen Flug aus. Vor dem Start kannst du die Aufgabe in Ruhe lesen.</p>':
    '<div class="hero"><small>Flugschule &nbsp; / &nbsp; Airbus A320neo</small><h1>Dein Platz<br>im Cockpit</h1><p>Vom ersten Blick auf die Instrumente bis zur Landung. Dein Copilot zeigt dir jeden Schritt.</p><button class="primary" id="start">'+(done?'Weiter mit Lektion '+first.id.slice(1):'Erste Lektion starten')+' &nbsp; →</button></div><div class="spread"><h2>Lektionen</h2><p class="muted">'+done+' von 6 geschafft</p></div>'
   if(!tab)$('start').onclick=()=>start(first)
   el.insertAdjacentHTML('beforeend','<div class="grid" id="list"></div>')
   list.forEach((l,i)=>{
    const b=button('list',l.id,'',()=>tab?intro(l):start(l))
    b.innerHTML='<div class="spread"><small>'+(read(l.id)?'✓ Geschafft':tab?'Stufe '+l.level+' / 5':'Lektion 0'+(i+1))+'</small><span class="muted">ca. '+l.min+' min</span></div><b>'+l.title+'</b><span class="muted">'+l.sub+'</span>'
   })
  }else if(tab===2)free(el)
  else{
   el.innerHTML='<h1>Einstellungen</h1><fieldset id="prefs"><label>Bildqualität<select id="quality">'+options({auto:'Automatisch',niedrig:'Niedrig',mittel:'Mittel',hoch:'Hoch'},cfg.quality)+'</select></label></fieldset><button id="manual">Legende & Anleitung</button>'
   $('quality').onchange=e=>{cfg.quality=e.target.value;save()}
   for(const [key,t] of Object.entries({units:'Tempo in km/h und Höhe in Metern',stick:'Steuerknüppel einblenden',buttons:'Schnelltasten einblenden',sound:'Ton',speech:'Anweisungen vorlesen'})){
    const label=document.createElement('label')
    label.innerHTML=t+'<input type="checkbox" '+(cfg[key]?'checked':'')+'>'
    label.onchange=e=>{cfg[key]=e.target.checked;save()};$('prefs').append(label)
   }
   $('manual').onclick=legend
  }
 }
 function dialog(html,label='Zurück',fn){
  const s=$('status');if(g){g.paused=true;out.mute(true)}
  s.innerHTML=html;button('status','close',label,()=>{s.close();if(g){g.paused=false;out.mute(false)};fn?.()}).className='primary'
  s.showModal()
 }
 function intro(l){
  dialog('<small>Szenario · '+l.min+' Minuten</small><h2>'+l.title+'</h2><p>'+l.brief+'</p><p class="muted">'+l.steps[0].t+'</p>','Flug starten',()=>start(l))
  button('status','cancel','Zurück',()=>$('status').close())
 }
 function free(el){
  el.innerHTML='<small>Flugplan · A320neo</small><h1>Freier Flug</h1><fieldset><label>Abflug<select id="from">'+options(names,'EDDM')+'</select></label><label>Ziel<select id="to">'+options(names,'LSZH')+'</select></label><label id="detour">Alpenrunde · ca. 93 Minuten<input type="checkbox" id="scenic"></label><label>Tageszeit<select id="hour">'+options({6:'Morgens',13:'Mittags',18.5:'Abends',23:'Nachts'},'18.5')+'</select></label><label>Wetter<select id="weather">'+options({klar:'Klar',wolkig:'Einige Wolken',bedeckt:'Bedeckt',regen:'Regen',nebel:'Nebel',gewitter:'Gewitter'},'wolkig')+'</select></label><label>Aufgaben<select id="crew">'+options({team:'Kapitän mit Copilot',solo:'Alles selbst bedienen'},'team')+'</select></label><p id="route"></p><button class="primary" id="depart">Flug starten →</button></fieldset><p class="muted">Du startest auf der Bahn. Der Copilot bedient im Team Klappen, Fahrwerk und die Höhenwahl. Du steuerst und regelst den Schub.</p>'
  function plan(){
   const a=$('from').value,b=$('to').value
   const rw=(ap,key)=>runway(airports.find(p=>p.id===ap),PREFER[ap][key][0])
   $('detour').hidden=a!=='EDDM'||b!=='LSZH'
   const scenic=!$('detour').hidden&&$('scenic').checked
   const from=rw(a,'dep'),to=rw(b,'arr'),r=buildRoute({from,to,scenic})
   $('route').textContent=a===b?'Bitte zwei verschiedene Orte wählen.':a+' · Bahn '+from.name+' → '+b+' · Bahn '+to.name+' · '+Math.round(r.len/1000)+' km · Echtzeit'
   $('depart').disabled=a===b
   $('depart').onclick=()=>{
    const team=$('crew').value==='team'
    start({id:'frei',scenic,title:names[a]+' → '+names[b],from:a+'/'+from.name,to:b+'/'+to.name,at:{type:'runway',flaps:1},ready:true,day:100,hour:+$('hour').value,
     help:{gear:team,flaps:team,fcu:team},w:{...LESSONS[0].w,...SKY[$('weather').value]},free:true,
     steps:[{t:'Parkbremse lösen, dann Vollgas. Halte die Maschine mit den Pedalen auf der Bahn.',ok:({P})=>!P.parking&&P.lever[0]>.93,c:'parking',k:'P, dann W halten'},
     {t:'Bei der angezeigten Startgeschwindigkeit vorsichtig ziehen und die Nase etwa 12° anheben.',ok:({P})=>P.air&&P.ra>400,k:'Pfeil nach unten'},
     {t:'Du fliegst. Mit AP 1 folgst du dem Flugplan. Ab 1.500 Fuß über Grund Schub auf CL zurücknehmen.',c:'ap1',ok:({P})=>P.ra>1500&&P.lever[0]<=.9}]})
   }
  }
  $('scenic').onchange=$('from').onchange=$('to').onchange=plan;plan()
 }
 function legend(){
  dialog('<small>A320neo · Legende</small><h2>So steuerst du</h2><p>Auf eine freie Stelle klicken und ziehen, um dich umzusehen. Mausrad oder zwei Finger zum Zoomen. Ein Klick vergrößert eine Anzeige. Mit „Captain“ kommst du zurück.</p><p><b>Fliegen</b> · Ziehe den Kreis links nach unten, um die Nase anzuheben. Schiebe ihn nach links oder rechts für eine Kurve. Der Balken daneben regelt den Schub.</p><p><b>Schalten</b> · Anklicken zum Umschalten. Drehknöpfe mit dem Mausrad verstellen. Drücken folgt dem Flugplan, Ziehen übernimmt deinen Wert. Auf dem Handy antippen und die Tasten nutzen.</p><p><b>Anzeige</b> · Blau ist Himmel, Braun Boden. Links Tempo in Knoten, rechts Höhe in Fuß. Auf der Karte folgt dein Flugzeug der grünen Linie. Gelbe Pfeile markieren das Ziel der Aufgabe.</p><p><b>Autopilot</b> · AP 1 hält den Flugweg. SPD ist das Tempo, HDG der Kurs, ALT die Höhe und V/S das Steigen oder Sinken pro Minute. CL ist die Schubstellung für den Steigflug.</p><p>↓ / ↑ Nase heben / senken · ← / → Kurve · Q/E lenken · W/S Schub · R Umkehrschub · B bremsen · P Parkbremse · G Fahrwerk · F / Umschalt+F Klappen · A Autopilot · X Wischer · T Schubregelung · L Landelicht · V Bremsklappen · M Maussteuerung · 1–7 Ansichten · +/− Zeit · Esc Pause</p>')
 }
 function begin(next,k,f){
  g=next;K=k;F=f;step=-1;mark=null
  $('message').textContent='';$('detail').hidden=false;$('fold').textContent='−'
  $('tip').hidden=$('pointer').hidden=$('aim').hidden=true
  $('actions').hidden=!cfg.buttons;$('pad').hidden=$('thr').hidden=!cfg.stick
  I.mouse=I.brake=I.rev=false;I.touch={x:0,y:0,on:false}
  for(const p of Object.values(F.pages))for(const c of p.items)if(c.screen){
   c.n=screens[c.id.replace(/2$/,'')]||'Anzeige';c.t='Zum Vergrößern anklicken.';c.click=()=>K.show(c.id)
   if(!K.ctl.has(c.id))K.ctl.set(c.id,c)
  }
  g.show=()=>{
   const q=g.current()
   let id=q?.c
   if(g.task.id==='l6'&&g.step===0&&g.P.flapLever===1)id=g.P.autobrake!==3?'ab3':'splArm'
   if(id==='ir1')id=['ir1','ir2','ir3'].find(k=>!g.S.sw[k])||id
   if(id==='pumpL')id=['pumpL','pumpC','pumpR'].find(k=>!g.S.sw[k])||id
   if(id==='mode'&&g.step===12&&!g.S.sw.mode)id='apuBleed'
   if(id&&K.find(id)){K.show(id);mark=id}
   else F.go(typeof q?.w==='string'?q.w:'vorn')
  }
  $('history')?.remove()
  const history=button('detail','history','Bisherige Schritte',()=>{
   dialog('<h2>'+g.task.title+'</h2>'+g.task.steps.slice(0,g.step+1).map((q,i)=>'<p><b>'+(i+1)+'.</b> '+q.t+'</p>').join(''))
  });history.hidden=!g.task.steps.length
  $('show').onclick=g.show;$('help').onclick=()=>g.help()
  $('fold').onclick=()=>{$('detail').hidden=!$('detail').hidden;$('fold').textContent=$('detail').hidden?'+':'−'}
  $('bar').replaceChildren();$('actions').replaceChildren()
  const bar=(id,t,fn)=>button('bar',id,t,fn)
  bar('pause','Pause',pause);bar('plan','Flugplan',()=>{
   const r=g.A.route
   dialog('<small>Flugplan</small><h2>'+g.task.title+'</h2><p>'+(g.task.from||'In der Luft')+' → '+(g.task.to||'Übungsgebiet')+'</p><p>'+(r?r.legs.map((l,i)=>i===g.A.i?'<b class="ok">'+l.name+'</b>':l.name).join(' → '):'Freies Üben')+'</p><p>Flugzeit '+Math.floor(g.t/60)+' Minuten</p>')
  });bar('legend','Legende',legend)
  bar('stick','Stick',()=>{$('pad').hidden=$('thr').hidden=!$('pad').hidden})
  bar('buttons','Tasten',()=>$('actions').hidden=!$('actions').hidden)
  for(const [id,t] of Object.entries(views))bar(id,t,()=>F.go(id))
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
  act('arm','Bremskl.',()=>K.act('splArm'))
  update(g,0)
 }
 function thrust(v){if(g){g.C.lever=null;g.P.lever.fill(clamp(v,g.P.onGround?-1:0,1))}}
 function use(p,d,shift,touch){
  const c=K.pick(p);if(!c)return
  if(touch&&(c.turn||c.pull)){
   dialog('<h2>'+c.n+'</h2><p>'+c.t+'</p><b id="value"></b><br>','Fertig')
   const act=(how,dir,big)=>{K.act(c.id,how,dir,big);const f=g.A.fcu;$('value').textContent='Tempo '+(f.spd??'AUTO')+' · Kurs '+(f.hdg??'AUTO')+' · Höhe '+f.alt+' · Steigen '+(f.vs??'AUTO')}
   for(const [l,how,dir,big] of [['−−','turn',-1,true],['−','turn',-1],['+','turn',1],['++','turn',1,true],['Drücken','push',1],['Ziehen','pull',1],['Schalten','click',1]])if(c[how])button('status','set'+l,l,()=>act(how,dir,big))
  }else K.act(c.id,c.push?(d<0?'pull':'push'):'click',d,shift)
 }
 Object.assign(I.on,{
  zoom:d=>F?.zoom(d),look:(x,y)=>{if(g){F.pan(x,y);g.mem.look+=Math.hypot(x,y)/140}},
  wheel:(d,b,p)=>{if(!g||g.paused)return;const c=K.pick(p);if(c?.turn)K.act(c.id,'turn',d,b);else F.zoom(-d*2)},
  grab:p=>{const c=K?.pick(p);if(c?.id==='stick')return {drag:(dy,dx)=>{I.touch={on:true,x:clamp(I.touch.x+dx/46,-1,1),y:clamp(I.touch.y+dy/46,-1,1)}}};return c},
  click:use,thrust,push:d=>thrust(g.P.lever[0]+d),up:code=>{if(g&&['KeyW','KeyS'].includes(code))I.snap(g.P)},
  key:(code,shift)=>{
   if(!g||$('status').open)return
   if(code==='Escape')return pause()
   if(g.paused)return
   const id={KeyA:'ap1',KeyF:'flaps',KeyG:'gear',KeyP:'parking',KeyX:'wiperL',KeyT:'athr',KeyL:'land',KeyV:'spdbrk'}[code]
   if(id)K.act(id,'click',shift?-1:1)
   if(code==='KeyM')I.mouse=!I.mouse
   if(/^Digit[1-7]/.test(code))F.go(Object.keys(views)[+code.at(-1)-1])
   if(['Equal','BracketRight','NumpadAdd','Minus','NumpadSubtract','Slash'].includes(code))speed(['Minus','NumpadSubtract','Slash'].includes(code)?-1:1)
  }
 })
 function update(next,delta){
  if(g!==next)return
  const {P,A,C,task}=g,q=g.current(),s=$('pointer')
  if(step!==g.step){
   step=g.step;mark=null
   $('count').textContent=q?'Schritt '+(step+1)+' / '+task.steps.length:'Freier Flug'
   $('title').textContent=task.title
   $('instruction').textContent=q?.t||task.brief||'Du fliegst selbst. Der Flugplan zeigt die nächsten Ziele.'
   $('hint').textContent=(navigator.maxTouchPoints&&q?.touch)||q?.k||''
   $('help').hidden=!q?.do;$('show').hidden=!q||!(q.c||q.w)
   if(task.id==='l1'&&step>0&&step<8||task.id==='s13'&&q?.c)g.show()
   else if(q?.w==='vorn')F.go('vorn')
  }
  const c=K.find(mark),p=c&&F.screen(c.x,c.y)
  s.hidden=!p||!F.current.items.includes(c)||Math.abs(p.x)>1||Math.abs(p.y)>1
  if(!s.hidden){s.style.left=(p.x+1)*50+'%';s.style.top=(1-p.y)*50+'%'}
  const aim=$('aim');aim.hidden=true
  if(task.gates&&A.dev&&A.dev.d<12000&&A.dev.d>300&&P.air&&F.view==='vorn'){
   const r=g.to,d=Math.max(0,A.dev.d-650),[x,z]=ahead(r.tx,r.tz,r.brg,-d)
   const [a,b,c,w]=P.q,v=qrot([-a,-b,-c,w],x-P.pos[0],r.elev+3.1+d*Math.tan(r.gs*RAD)-P.pos[1],z-P.pos[2])
   const u=new Vector3(...v).project(F.camera)
   if(Math.abs(u.x)<1&&Math.abs(u.y)<1&&u.z>0){aim.hidden=false;aim.style.left=(u.x+1)*50+'%';aim.style.top=(1-u.y)*50+'%'}
  }
  $('rate').textContent=g.rate+'×';$('sound').textContent=cfg.sound?'Ton an':'Ton aus'
  for(const k of Object.keys(views))$(k).classList.toggle('on',F.view===k)
  $('btnap1').classList.toggle('on',A.ap);$('btnparking').classList.toggle('on',P.parking)
  $('thr').firstChild.style.bottom=clamp(12+P.lever[0]*80,0,92)+'%'
  const route=task.to?(task.from?.split('/')[0]||'Flug')+' → '+task.to+' · '+Math.round((A.left||0)/NM)+' NM':'A320neo'
  $('metrics').innerHTML=route+'<br>'+(cfg.units?Math.round(P.ias*1.852)+' km/h · '+Math.round(P.alt*.3048)+' m':Math.round(P.ias)+' kt · '+Math.round(P.alt)+' ft')+' · '+Math.round(A.magHdg())+'°<br>Klappen '+P.flapLever+' · Schub '+Math.round(P.lever[0]*100)+' %'+(!P.air&&!P.touch?' · Abheben '+Math.round(P.speeds().vr*(cfg.units?1.852:1)):'')
  const note=[A.note,C.said,g.call].filter(o=>o&&P.time-o.at<7&&P.time>=o.at).sort((a,b)=>b.at-a.at)[0]
  $('message').textContent=I.mouse?'Maus steuert · M zum Beenden':note?.t||''
  const item=K.pick(I.pointer),tip=$('tip')
  tip.hidden=!item||!!I.drag||I.used==='finger'||I.mouse
  if(!tip.hidden){
   tip.style.left=clamp((1+I.pointer.x)*innerWidth/2+15,4,innerWidth-280)+'px'
   tip.style.top=clamp((1-I.pointer.y)*innerHeight/2+18,5,innerHeight-158)+'px'
   tip.textContent=item.n+' · '+item.t+' '+(item.hint||'')
  }
 }
 menu();return out
}
