// Gesprochene Sätze: Jede Rolle hat eine eigene Stimme. Feste Sätze sind ganz aufgenommen,
// veränderliche (Bahn, Höhe, Rollweg, Wind) werden aus aufgenommenen Stücken zusammengesetzt.
import {LINES,stepLines} from './schule.js'
import {CHECKS} from './checks.js'
const NATO='Alfa Bravo Charlie Delta Echo Foxtrot Golf Hotel India Juliett Kilo Lima Mike November Oscar Papa Quebec Romeo Sierra Tango Uniform Victor Whiskey X-Ray Yankee Zulu'.split(' ')
const DIGIT=['null','eins','zwo','drei','vier','fünf','sechs','sieben','acht','neun'],SIDE={l:'links',r:'rechts',c:'Mitte'}
const CITIES=['München','Zürich','Salzburg','Innsbruck','Friedrichshafen','Memmingen','Stuttgart','Linz']
const SELF='Appenzell drei zwo null',NAMES=['Lufthansa','Austrian','Speedbird','Air France','KLM','Eurowings']
const HIGH=['ein','zwo','drei','vier','fünf','sechs'].map(n=>n+'tausend Fuß')
const WAYS=['Vorfeld','Exit','Link','Center','West','Maint Area','Turn Pad','SSH','Blue','Orange']
const TENS=['zehn','zwanzig','dreissig','vierzig','fünfzig','sechzig','siebzig','achtzig','neunzig'],ONES=['null','eins','zwei','drei','vier','fünf','sechs','sieben','acht','neun']
const number=n=>n<10?ONES[n]:n===10?'zehn':n===11?'elf':n===12?'zwölf':n<20?{16:'sechzehn',17:'siebzehn'}[n]||ONES[n%10]+'zehn':n%10?(n%10===1?'ein':ONES[n%10])+'und'+TENS[n/10-1|0]:TENS[n/10-1]
// Reihenfolge und Wortlaut bestimmen die Dateinamen in assets/ton. Neues nur ergänzen, dann neu aufnehmen.
const both=[SELF,...DIGIT,...Object.values(SIDE),'Flugfläche',...HIGH,...CITIES,'ruft Sie','ich wiederhole','negativ','Bitte richtig wiederholen','Luftdruck','über','Bahn']
// Gespräche auf Wunsch: Fragen an die Lotsen, ihre Antworten und eigene Anrufe
const lotse=['ich höre Sie laut und deutlich','kein Verkehr in Ihrer Nähe','Verkehr','links von Ihnen','rechts von Ihnen','vor Ihnen','hinter Ihnen','etwas höher','etwas tiefer','auf gleicher Höhe','Kilometer','Erwarten Sie Bahn',
 'verstanden. Sie haben Vorrang, der Rettungswagen steht bereit','das geht gerade nicht. Bitte bleiben Sie auf Ihrem Weg','gern geschehen. Guten Flug!',
 'hören Sie mich?','das Wetter in','alles klar, bis später']
const oben=['Genehmigt. Fliegen Sie direkt zum nächsten Wegpunkt','Genehmigt. Neues Ziel','danke, ich gebe das weiter','Achtung, vor Ihnen ist die Luft unruhig. Bitte schnallen Sie sich an','wie ist der Flug bei Ihnen? Haben Sie Turbulenzen?']
// Bahnnummern am Stück klingen flüssiger als einzelne Ziffern
const strips=['null acht','zwo sechs','eins fünf','drei drei','eins sechs','drei vier','null sechs','zwo vier','null sieben','zwo fünf','eins null','zwo acht','eins vier','drei zwo','null acht links','null acht rechts','zwo sechs links','zwo sechs rechts']
export const PILOT='George Benjamin Bradshaw' // so heisst der Captain, solange kein anderer Name eingetragen ist
export const CREW={
 kaffee:'Guten Tag, Captain! Wir sind noch beim Einsteigen. Möchten Sie einen Kaffee?',gern:'Sehr gern! Ich bringe es Ihnen gleich.',melden:'Alles klar. Melden Sie sich einfach, wenn Sie etwas brauchen.',
 start:'Captain, alle sitzen und sind angeschnallt. Die Kabine ist bereit für den Start.',service:'Captain, dürfen wir aufstehen und mit dem Service beginnen?',los:'Danke! Dann fangen wir gleich an.',sitzen:'In Ordnung, wir bleiben noch sitzen.',
 hunger:'Captain, haben Sie Hunger? Heute gibt es Hühnchen mit Reis oder Käsespätzle.',kind:'Captain, ein Kind in Reihe zwölf möchte wissen, wie hoch wir gerade fliegen.',strahlt:'Das Kind strahlt! Vielen Dank, Captain.',
 schlecht:'Captain, einem Fluggast ist schlecht. Was sollen wir tun?',machen:'Machen wir. Ich sage Ihnen Bescheid, wie es weitergeht.',besser:'Captain, dem Fluggast geht es wieder gut.',
 wackelt:'Captain, hier hinten wackelt es ganz schön. Sollen sich alle wieder anschnallen?',hin:'Ist gut. Alle setzen sich hin und schnallen sich an.',landung:'Captain, sollen wir die Kabine für die Landung vorbereiten?',bereit:'Captain, die Kabine ist bereit für die Landung.',
 schoen:'Wir stehen! Das war ein schöner Flug, Captain.',hart:'Huch, das war eine harte Landung! Aber allen geht es gut, Captain.',
 essen:'Bitte schön, Captain, Ihr Essen. Guten Appetit!',kaffeeDa:'Bitte schön, Captain, Ihr Kaffee. Vorsicht, er ist heiss.',wasserDa:'Bitte schön, Captain, Ihr Wasser.',
 weg:'Hat es geschmeckt? Ich nehme alles wieder mit.',tisch:'Captain, ich räume den Tisch jetzt ab. Es geht gleich los.',nein:'Das geht gerade nicht, Captain. Wir müssen sitzen bleiben. Fragen Sie bitte später noch einmal.',
 gut:'Den Fluggästen geht es gut. Viele schauen aus dem Fenster.',boden:'Den Fluggästen geht es gut. Alle freuen sich auf den Flug.',voll:'Sie haben schon etwas auf dem Tisch, Captain. Essen Sie erst einmal auf.',unterwegs:'Ihre Bestellung ist schon unterwegs, Captain.'}
export const TEXT={
 gpws:Object.values(LINES.gpws),
 lehrer:[...stepLines().map(l=>l[1]),
  'Trage im Bordrechner Gewicht und Startdaten ein: INIT, dann PERF. Die Zeilentaste ohne Eingabe übernimmt den Vorschlag.',
  'Warte, bis alle eingestiegen sind und Gepäck und Treibstoff an Bord sind. Mit C siehst du von aussen zu.',
  'Bitte die Rollkontrolle um das Zurückschieben und bestätige die Freigabe.',
  'Parkbremse lösen. Der Schlepper schiebt dich zurück. Am Ende die Parkbremse wieder setzen.',
  'Bitte um die Rollfreigabe und bestätige den Weg.',
  'Rolle zum Rollhalt vor Bahn','Wenig Schub, höchstens 20 Knoten, in Kurven 10. Die grüne Linie auf der Karte zeigt den Weg.',
  'Melde dem Turm, dass du abflugbereit bist, und warte auf die Startfreigabe.',
  'Rolle auf die Bahn und richte die Nase auf die Mittellinie aus.',
  'Parkbremse lösen und Startschub setzen: FLX, wenn eine FLEX-Temperatur eingetragen ist, sonst ganz nach vorn (TOGA). Mit den Pedalen auf der Mitte bleiben.',
  'Bei VR vorsichtig ziehen und die Nase auf etwa 12 bis 15 Grad anheben.',
  'Mit AP 1 folgst du dem Flugplan. Ab 1.500 Fuß über Grund Schub auf CL zurücknehmen.',
  'Reiseflug. Beobachte Karte, Treibstoff und Funk. Mit + läuft die Zeit schneller.',
  'Anflug. Klappen und Fahrwerk rechtzeitig ausfahren und die Landefreigabe bestätigen.',
  'Landen. Danach Umkehrschub und bremsen, bis du Rollgeschwindigkeit hast.',
  'Rolle bei der nächsten Abzweigung von der Bahn.',
  'Melde dich bei der Rollkontrolle und bestätige den Weg zur Parkposition.',
  'Rolle zu deiner Parkposition und halte auf dem Punkt an.',
  ...Object.values(CHECKS).map(c=>'Checkliste „'+c.t+'“ durchgehen.'),...DIGIT,...Object.values(SIDE)],
 kopilot:[...Object.values(LINES.kopilot),
  'Einsteigen beendet, Türen sind zu. Wir sind bereit zum Zurückschieben.','Noch nicht, die Türen sind offen. Wir warten, bis alle eingestiegen sind.',
  'Zurückschieben beendet. Parkbremse setzen, der Schlepper hängt ab.','Triebwerke sind aus. Fluggastbrücke oder Treppe kommt, dann dürfen alle aussteigen.',
  'Ich rolle für dich. Lenken oder Bremsen übernimmt wieder du.','Du hast die Steuerung am Boden.',
  'Klappen auf eins einfahren','Klappen auf zwei einfahren','Klappen auf drei einfahren',
  'Positive Steigrate, Fahrwerk ein','Schubhebel auf CLIMB','Fahrwerk aus, Bremsklappen scharf','Bremsklappen','Sinkflug auf','Weiter steigen auf','Anflug scharf geschaltet',
  'Höhenmesser auf Standard','Höhenmesser auf',...DIGIT,'Flugfläche','tausend','hundert','Fuß'],
 crew:Object.values(CREW),
 turm:[...both,...Object.values(LINES.turm),
  'Anlassen und Zurückschieben genehmigt','Abflugbahn','steigen Sie zuerst auf','Rollen Sie zum Rollhalt Bahn','über das Vorfeld','kreuzen Sie Bahn','und',
  'Wind schwach','Wind','Grad','Knoten','Böen','Start frei','Landung frei','Willkommen in','Rollen Sie zur Parkposition',
  'Notfall verstanden. Alle anderen Flugzeuge weichen aus. Alle Bahnen sind für Sie frei, Feuerwehr steht bereit',
  'willkommen am Boden. Melden Sie sich zum Rollen','warten Sie','landet noch vor Ihnen','ist noch auf der Bahn','setzen Sie den Anflug fort','ist vor Ihnen',
  'halten Sie sofort an! Sie haben keine Startfreigabe.','Achtung, Sie sind ohne Freigabe auf der Bahn!','Sie haben noch keine Rollfreigabe. Bitte anhalten.',
  'prüfen Sie Ihre Höhe. Freigegeben ist','Sie sind ohne Freigabe gelandet. Bitte melden Sie sich beim nächsten Mal.',
  'Durchstarten verstanden','Sie sind zu hoch, brechen Sie den Anflug ab','Fliegen Sie auf','zum Gegenanflug für einen neuen Anflug',...NAMES,...NATO,...WAYS,...lotse,...strips,'guten Tag! Sagen Sie Bescheid, wenn Sie bereit sind'],
 radar:[...both,'Radar, identifiziert. Steigen Sie auf','Sinken Sie auf','Frei zum ILS-Anflug Bahn','Frei zum Anflug Bahn','Melden Sie sich dann beim Turm','Genehmigt. Neue Reiseflughöhe',
  'Notfall verstanden. Alle anderen Flugzeuge weichen aus. Alle Bahnen sind für Sie frei, Feuerwehr steht bereit',
  'prüfen Sie Ihre Höhe. Freigegeben ist','Durchstarten verstanden','Sie sind zu hoch, brechen Sie den Anflug ab','Fliegen Sie auf','zum Gegenanflug für einen neuen Anflug',...NAMES,'Wind schwach','Wind','Grad','Knoten','Böen',...lotse,...oben,...strips],
 du:[...both.filter(t=>!/Sie|wiederhol|negativ/.test(t)),'Turm','Radar','Anflug','Rollkontrolle','Position','erbitten Anlassen und Zurückschieben','erbitten Rollen','erbitten','abflugbereit','Rollhalt Bahn','verlassen',
  'Mayday, Mayday, Mayday!','Wir haben einen Notfall','Anlassen und Zurückschieben genehmigt','Zurückschieben genehmigt','zuerst','steigen auf','Sinken auf',
  'Rollen zum Rollhalt Bahn','über das Vorfeld','Rollen auf die Bahn','und starten','Start frei','Landung frei','Verstanden, wir warten vor Bahn','Frei zum Anflug Bahn',
  'Rollen zur Position','Wir rollen zur nächsten freien Position','Neue Höhe','Danke. Wir melden uns','War nur ein Versehen',...NATO,...WAYS,...strips,
  'Funkprobe','erbitten Wetter','erbitten den direkten Weg','haben wir Verkehr in der Nähe?','welche Bahn bekommen wir?','erbitten Umleitung nach','wir haben einen kranken Fluggast und erbitten Vorrang','vielen Dank für die Hilfe','bitte wiederholen',
  'laut und deutlich','hier oben ist alles ruhig','hier wackelt es ein wenig','Verkehr in Sicht','wir sehen ihn noch nicht','danke für die Information','guten Tag, wir melden uns',
  'Hallo Kabine, einen Kaffee bitte!','Hallo Kabine, ein Glas Wasser bitte!','Hallo Kabine, wie geht es den Fluggästen?','Hallo Kabine, bitte alle anschnallen!','Hallo Kabine, ihr könnt mit dem Service beginnen!','Hallo Kabine, bitte alles für die Landung vorbereiten!',
  'Ich nehme das Hühnchen mit Reis','Ich nehme die Käsespätzle','Nein danke, gerade nicht','Ja, sehr gern!','Ja, macht das bitte','Alles klar, vielen Dank!','Noch nicht, es wackelt noch','Nein, das ist gleich vorbei','Wir fliegen gerade auf','Gebt dem Gast bitte Wasser. Ich fliege ganz ruhig','Schön, das freut mich!'],
 kabine:[PILOT,'Guten Tag, meine Damen und Herren, und herzlich willkommen an Bord von Appenzell Air.','Mein Name ist','ich bin heute Ihr Captain auf dem Flug nach','Bitte schnallen Sie sich an und lehnen Sie sich zurück.',
  'Hier spricht','Ihr Captain','aus dem Cockpit. Wir fliegen jetzt','Meter hoch und sind','Kilometer pro Stunde schnell. In rund','wenigen','Minuten sind wir in',
  'Meine Damen und Herren, wir beginnen jetzt mit dem Sinkflug nach','Dort sind es','Grad. Bitte schnallen Sie sich wieder an.','Willkommen in','Es ist','Uhr','minus',
  'Bitte bleiben Sie angeschnallt, bis das Flugzeug steht. Vielen Dank, dass Sie mit Appenzell Air geflogen sind.',
  ...CITIES,...Array.from({length:60},(_,i)=>number(i)),'sechzig','siebzig','achtzig','neunzig','hundert','tausend'],
}
const parts=t=>[...t.replace(/ß/g,'ss').matchAll(/(?<![\p{L}\d])-\d+|\p{L}*\d*[\p{L}\d]+/gu)].map((m,i,l)=>({w:m[0].toLowerCase(),end:/^[^\p{L}\d]*[.!?:]/u.test(t.slice(m.index+m[0].length))?.32:/^[^\p{L}\d]*,/u.test(t.slice(m.index+m[0].length))?.16:0}))
const slug=t=>parts(t).map(p=>p.w).join('-').replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue')
const code=t=>{const s=slug(t);let h=0;for(const c of s)h=(h*31+c.charCodeAt(0))>>>0;return s.length>40?s.slice(0,32)+'-'+h.toString(36):s}
export const file=(role,t)=>role+'-'+code(t)
const book={}
for(const [role,l] of Object.entries(TEXT)){const m=book[role]={map:new Map(),max:1};for(const t of l){const k=parts(t).map(p=>p.w);m.map.set(k.join(' '),file(role,t));m.max=Math.max(m.max,k.length)}}
const low=l=>l.flatMap(t=>parts(t).map(p=>p.w))
function open(role,w,next){ // Zahlen und Kürzel in sprechbare Wörter zerlegen
 if(/^-?\d+$/.test(w)){
  let n=+w;if(role==='kopilot'&&next==='fuss')return low(n>=6000?['Flugfläche',...String(Math.round(n/100)).padStart(3,'0')].map(c=>DIGIT[c]??c):[n>=1000&&DIGIT[n/1000|0],n>=1000&&'tausend',n%1000>=100&&DIGIT[n%1000/100|0],n%1000>=100&&'hundert'].filter(Boolean)).concat(n>=6000?['']:[])
  if(role!=='kabine')return low([...w].map(c=>DIGIT[c]))
  const o=n<0?['minus']:[];n=Math.abs(n);if(n>=1000){o.push(number(n/1000|0),'tausend');n%=1000;if(!n)return low(o)}
  if(n>=100){if(n>=200)o.push(number(n/100|0));o.push('hundert');n%=100;if(!n)return low(o)}
  return n>60&&n%10?null:low([...o,number(n)])
 }
 const m=w.match(/^(\d\d)([lrc])$/);if(m&&role==='lehrer')return low([...[...m[1]].map(c=>DIGIT[c]),SIDE[m[2]]])
 return /^(?=.{1,5}$)([a-z]{0,2}\d+[a-z]?|[a-z]{1,2})$/.test(w)?low([...w].map(c=>DIGIT[c]??NATO[c.charCodeAt(0)-97])):null
}
export function plan(role,text){ // Liste der Aufnahmen mit Pausen, oder null, wenn ein Wort fehlt
 const b=book[role],all=b?.map.get(parts(text||'').map(p=>p.w).join(' '));if(all)return [{id:all,gap:0}] // ganzer Satz aufgenommen
 const l=parts((text||'').replace(/Klappen FULL/,'Klappen voll').replace(/(Klappen(?: auf)?) ([123])/,(m,a,n)=>a+' '+ONES[n])),o=[];if(!b||!l.length)return null
 const find=i=>{for(let n=Math.min(b.max,l.length-i);n>0;n--){const id=b.map.get(l.slice(i,i+n).map(p=>p.w).join(' '));if(id)return {id,n}}}
 for(let i=0,guard=0;i<l.length;){
  if(!l[i].w){i++;continue}
  const q=find(i);if(q){i+=q.n;o.push({id:q.id,gap:l[i-1].end});continue}
  const s=!l[i].open&&++guard<200&&open(role,l[i].w,l[i+1]?.w);if(!s||!s.length)return null
  const skip=s.at(-1)==='';if(skip)s.pop();l.splice(i,skip?2:1,...s.map((w,k)=>({w,open:1,end:k<s.length-1?0:skip?l[i+1].end:l[i].end})))
 }
 return o
}
export const controller=who=>who==='Du'?'du':who==='Kabine'?'crew':/Radar|Anflug/.test(who)?'radar':'turm'
