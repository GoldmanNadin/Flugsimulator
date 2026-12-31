// Fenster für eigene Durchsagen: Liste, Text schreiben, Stimme aufnehmen
import {MAX,WHEN,WORDS,fill,open,voices} from './durchsagen.js'
const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]),$=id=>document.getElementById(id)
export function buildSpeech({dialog,close,play,hush,game}){
 const B=open();let rec=null
 const end=()=>{const r=rec;rec=null;if(r){clearInterval(r.timer);r.stop()}}
 const say=t=>{if($('paNote'))$('paNote').textContent=t}
 function list(){
  end();hush()
  dialog('<h2>Deine Durchsagen</h2><p class="muted">'+(game()?'Tippe auf eine Durchsage. Das Fenster geht zu und alle an Bord hören sie.':'Hier schreibst du Durchsagen. Im Flug findest du sie unten in der Leiste unter „Durchsage“.')+'</p><label class="paName">Dein Name als Captain<input id="paName" maxlength="40" value="'+esc(B.name)+'" placeholder="So stellst du dich vor"></label><div id="paList"></div>',game()?'Zurück zum Flug':'Zurück')
  $('paName').oninput=e=>{B.name=e.target.value.trim();B.save()}
  B.list.forEach(q=>{
   const row=document.createElement('div');row.className='pa'
   row.innerHTML='<button class="go"><b>'+esc(q.title)+'</b><em>'+(q.rec?'Deine Aufnahme':'Wird vorgelesen')+' · '+WHEN[q.when]+'</em></button><button class="ed">Ändern</button>'
   row.children[0].onclick=()=>{if(game()){close();play(q,B.name)}else play(q,B.name,true)};row.children[1].onclick=()=>edit(q);$('paList').append(row)
  })
  const b=document.createElement('button');b.id='paNew';b.textContent='Neue Durchsage';b.onclick=()=>edit();$('close').before(b)
 }
 function edit(old){
  hush();const q=old?{...old}:{id:'e'+Date.now().toString(36),title:'',text:'',when:'hand',rec:false};let data=null,gone=false
  dialog('<h2>'+(old?'Durchsage ändern':'Neue Durchsage')+'</h2><label class="tall">Name<input id="paTitle" maxlength="40" value="'+esc(q.title)+'" placeholder="Zum Beispiel: Schöne Aussicht"></label><label class="tall">Text<textarea id="paText" rows="5" maxlength="'+MAX+'" placeholder="Was möchtest du sagen?">'+esc(q.text)+'</textarea></label><p class="muted">Diese Wörter füllt der Simulator im Flug selbst aus:</p><div id="paWords"></div><label>Wann<select id="paWhen">'+Object.entries(WHEN).map(([k,t])=>'<option value="'+k+'"'+(k===q.when?' selected':'')+'>'+t+'</option>').join('')+'</select></label><h3>Mit deiner Stimme</h3><div id="paRec"><button id="paMic">Aufnehmen</button><button id="paFile">Tondatei wählen</button><button id="paDel">Aufnahme löschen</button></div><input id="paPick" type="file" accept="audio/*" hidden><p id="paNote" role="status"></p><button id="paTry">Anhören</button><button id="paSave">Speichern</button>'+(old?'<button id="paDrop">Durchsage löschen</button>':''),'Zurück zur Liste',list)
  const text=$('paText'),has=()=>!!data||q.rec&&!gone,show=()=>{$('paDel').hidden=!has();$('paMic').textContent=rec?'Aufnahme beenden':has()?'Neu aufnehmen':'Aufnehmen'}
  const state=()=>say(has()?'Deine Aufnahme wird abgespielt.':'Ohne Aufnahme liest eine Computerstimme deinen Text vor.')
  const word=document.createDocumentFragment();for(const [k,t] of Object.entries(WORDS)){const b=document.createElement('button');b.textContent=t;b.onclick=()=>{text.setRangeText('{'+k+'}',text.selectionStart,text.selectionEnd,'end');text.focus()};word.append(b)}
  $('paWords').append(word);show();state()
  $('paMic').onclick=async()=>{
   if(rec){end();show();return}
   hush()
   if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){say('Dieser Browser kann hier nicht aufnehmen. Wähle eine Tondatei aus oder öffne die Datei in Chrome.');return}
   let mic;try{mic=await navigator.mediaDevices.getUserMedia({audio:true})}catch(e){say(e.name==='NotFoundError'?'Kein Mikrofon gefunden.':'Das Mikrofon ist nicht erlaubt. Erlaube es im Browser und versuche es noch einmal.');return}
   if(!$('paMic')||rec){mic.getTracks().forEach(t=>t.stop());return}
   const m=new MediaRecorder(mic),parts=[],me={left:90,stop(){if(m.state!=='inactive')m.stop();mic.getTracks().forEach(t=>t.stop())}}
   m.ondataavailable=e=>{if(e.data.size)parts.push(e.data)}
   m.onstop=async()=>{const d=await new Blob(parts,{type:m.mimeType}).arrayBuffer();if(d.byteLength&&$('paText')===text){data=d;gone=false;show();say('Aufnahme fertig. Hör sie dir an und tippe dann auf Speichern.')}}
   rec=me;m.start();show();say('Sprich jetzt. Noch 90 Sekunden.');me.timer=setInterval(()=>{if(--me.left<=0){end();show()}else say('Sprich jetzt. Noch '+me.left+' Sekunden.')},1000)
  }
  $('paFile').onclick=()=>$('paPick').click()
  $('paPick').onchange=async e=>{const f=e.target.files[0];if(!f)return;if(f.size>12e6){say('Die Datei ist zu gross. Erlaubt sind 12 MB.');return}end();data=await f.arrayBuffer();gone=false;show();say('„'+f.name+'“ ist gewählt. Hör sie dir an und tippe dann auf Speichern.')}
  $('paDel').onclick=()=>{data=null;gone=true;show();state()}
  const take=()=>{end();q.title=$('paTitle').value;q.text=text.value;q.when=$('paWhen').value}
  $('paTry').onclick=()=>{take();show();if(!has()&&!q.text.trim()){say('Schreibe zuerst einen Text oder nimm deine Stimme auf.');return}play({...q,rec:has(),data},B.name,true)}
  $('paSave').onclick=async()=>{
   take();if(rec===null&&!has()&&!q.text.trim()){say('Schreibe zuerst einen Text oder nimm deine Stimme auf.');return}
   let ok=true;if(data)ok=await voices.put(q.id,data);else if(gone)await voices.drop(q.id)
   q.rec=has();const kept=B.put(q);list()
   if(!ok||!kept)$('paList').insertAdjacentHTML('beforebegin','<p class="warn">Dein Browser konnte das nicht dauerhaft speichern. Es gilt nur, bis du die Seite schliesst.</p>')
  }
  if(old)$('paDrop').onclick=()=>{const b=$('paDrop');if(!b.dataset.sure){b.dataset.sure=1;b.textContent='Wirklich löschen?';return}voices.drop(q.id);B.drop(q.id);list()}
 }
 return {list,end,B,note:say,text:(q,g)=>fill(q.text,g,B.name)}
}
