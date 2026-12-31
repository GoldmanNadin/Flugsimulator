// Landeführung: Für jeden Moment vom Sinkflug bis zum Stillstand genau eine Anweisung, dazu ein Knopf, der sie ausführt.
import {abs,atan2,clamp,diff,FT,KT,NM,RAD} from './math.js'
import {local} from './nav.js'
import {DET} from './auto.js'
const ft=v=>(Math.max(0,Math.round(v/10)*10)).toLocaleString('de-DE')+' Fuss'
const far=m=>m>9500?Math.round(m/1000)+' km':m>1500?(m/1000).toFixed(1).replace('.',',')+' km':Math.max(0,Math.round(m/50)*50)+' m'
const NAMES=['0','1','2','3','voll'],MAX=[226,197,180,172] // Tempo, unter dem die nächste Klappenstufe raus darf
export const PARTS=6,FLARE=55 // Fuss: etwas früher als im echten Flug, damit Zeit zum Lesen und Reagieren bleibt
const low=g=>Math.ceil(g.to.elevFt/1000)*1000+3000
export const starAlt=g=>Math.max(g.A.route.legs.filter(l=>l.star&&l.alt).at(-1)?.alt||0,low(g)-1000) // Höhe, in der der Leitstrahl beginnt
export function descend(g){const {A}=g;A.fcu.alt=starAlt(g);A.fcu.spd=null;A.pushAlt()}
export function steeper(g){const {A,to}=g;A.fcu.alt=Math.ceil((to.elevFt+1500)/100)*100;A.app=true;A.vertArm=['G/S'];A.pullVs(-1900)}
export function loop(g){ // Runde fliegen und noch einmal landen
 const {A}=g;A.app=A.landMode=false;A.latArm=null;A.vertArm=[];A.fcu.hdg=A.fcu.spd=null;A.around()
 const h=Math.max(...A.route.legs.filter(q=>/^GA/.test(q.name)&&q.alt).map(q=>q.alt),A.route.legs.find(q=>q.star&&q.alt)?.alt||5000,low(g));g.flags.loop=1;A.fcu.alt=h;A.pullAlt();return h
}
export function retry(g){ // Knopf „Durchstarten“ oder „Neu anfliegen“: alles auf einmal, wie im Notfall der Copilot
 const {P,A,C}=g;P.brakeLever=0;if(!A.athr)A.athrOn();g.flags.again=1
 if(P.ra<1500){P.lever.fill(DET.toga);A.goAround()}else{C.lever=DET.clb;g.again(true);g.flags.again=0}
 if(!A.ap&&!A.apOn(1))A.apWait=1;else if(P.ra<100)A.apWait=1
}
export function landingTick(g){
 const {P,A,C}=g
 if(g.flags.loop&&(P.touch||/^(GA4|FI)/.test(A.next?.name||'')||A.left<14*NM)){g.flags.loop=0;if(!P.touch&&(C.help.fcu||C.help.fly)&&A.ap&&A.lat==='NAV'&&A.indicated()>starAlt(g)+300)descend(g)} // Runde fertig: wieder hinunter
 if(!g.flags.again||P.ra<=1500||A.phase==='goaround')return
 g.flags.again=0;C.lever=DET.clb;if(A.phase==='climb')g.again(true)
}
// Gibt null zurück, solange die Landung noch kein Thema ist.
export function landing(g,o={}){
 const {P,A,C,M,to,task}=g;if(!to||!A.route||P.towed||!(P.air||P.touch))return null
 const D=A.dev||{d:1e6,gs:0,xtk:0},l=local(to,P.pos[0],P.pos[2]),touch=o.touch,down=o.invert?'↑':'↓',up=o.invert?'↓':'↑'
 const now=(part,t,n,b,act,c)=>({t:'JETZT '+t,n,b,act,c,part,now:true}),calm=(part,t,n,x)=>({t,n,part,...x})
 const key=(k,t)=>touch?t:'Taste '+k,power=P.eng.some(e=>e.on&&!e.fail)
 // ---- Aufgesetzt ----
 if(P.touch){
  if(P.gs<=30)return null
  if(P.lever[0]>.03&&A.phase!=='goaround')return now(6,'Schub auf 0','Du hast aufgesetzt. '+(touch?'Schubregler ganz nach unten.':'Taste S halten, bis der Schub auf 0 steht.')+' Sonst hüpft das Flugzeug weiter.','Schub auf 0',()=>{C.lever=null;P.lever.fill(0)},'thrust')
  if(A.phase!=='goaround'&&P.onGround){
   if(P.gs>75&&P.lever[0]>-.2&&power)return now(6,'Umkehrschub',(touch?'„Umkehr“ halten':'Taste R halten')+'. Mit Q und E auf der Mittellinie bleiben.',null,null,'thrust')
   if(P.gs>75)return calm(6,'Gut, so weiter bremsen','Mit Q und E auf der Mittellinie bleiben. Dazu '+key('B','„Bremse“')+' halten.')
   return now(6,'bremsen',key('B','„Bremse“')+' halten, noch '+Math.round(P.gs)+' Knoten. Unter 30 Knoten von der Bahn rollen.')
  }
  if(A.phase!=='goaround')return calm(6,'Nase ruhig halten','Das Flugzeug setzt gleich wieder auf.')
 }
 if(A.phase==='goaround'){
  if(!A.ap)return now(1,'steigen','Schub ganz nach vorn (W), Nase auf 15 Grad heben ('+(touch?'Kreis nach unten':'mit '+down)+').','Autopilot an',()=>{P.lever.fill(DET.toga);if(P.ra<100||!A.apOn(1))A.apWait=1})
  if(!C.help.gear&&P.gearLever&&P.vs>250)return now(1,'Fahrwerk einfahren',key('G','„Fahrwerk“')+' drücken.','Fahrwerk ein',()=>{P.gearLever=0},'gear')
  return calm(1,'Durchstarten läuft','Der Autopilot steigt. Danach fliegt er eine Runde und du landest noch einmal. Mit + geht die Zeit schneller.',{who:'auto'})
 }
 if(!power||A.phase==='takeoff')return null // Ohne Triebwerke gilt die Aufgabe, nicht der normale Ablauf
 const near=D.d>0&&D.d<18000&&abs(diff(to.brg,P.track))<60&&abs(D.xtk)<3500,last=A.i>=A.route.legs.length-1
 // ---- Über der Bahn oder schon vorbei ----
 if(last&&D.d<-300&&P.ra<1500&&l.along<to.len&&abs(l.right)<600&&abs(diff(to.brg,P.track))<40&&(P.ra>FLARE||to.len-l.along<800))
  return now(1,'durchstarten','Du bist '+(P.ra>FLARE?'zu hoch und schon über der Bahn':'zu weit hinten auf der Bahn')+'. Hier nicht mehr landen: Vollgas, Nase hoch, neuer Versuch.','Durchstarten',()=>retry(g),'thrust')
 if(D.d<-300&&last&&(M||A.phase==='approach')&&P.ra>35)
  return now(1,'neu anfliegen','Du bist am Flughafen vorbei. Der Knopf bringt dich in einer Runde zurück zur Bahn.','Neu anfliegen',()=>retry(g))
 const route=!!(M||task.gates||task.land),down1=/DES|G\/S|FLARE/.test(A.vert||'')||A.vert==='V/S'&&P.vs<-300
 if(A.ap&&A.vert==='FLARE'&&P.ra<35)return P.lever[0]>.03?now(6,'Schub auf 0',(touch?'Schubregler ganz nach unten.':'Taste S halten.')+' Der Autopilot landet, nichts am Stick machen.','Schub auf 0',()=>{P.lever.fill(0)},'thrust'):calm(6,'Autopilot landet','Gleich setzt er auf.',{who:'auto'})
 if(!A.ap&&P.ra<FLARE&&(near||D.d<=0&&D.d>-1500)){
  if(P.lever[0]>.03)return now(6,'Schub auf 0 und Nase leicht heben',(touch?'Schubregler ganz nach unten, Kreis leicht nach unten.':'Taste S halten und kurz '+down+' drücken.')+' Dann setzt es auf.',null,null,'thrust')
  return now(6,'Nase leicht heben','Sanft '+(touch?'den Kreis nach unten':down)+', nicht reissen. Gleich setzt es auf.')
 }
 // ---- Reiseflug und Sinkflug ----
 if(route){
  const team=C.help.fcu||C.help.fly,late=A.phase==='approach'&&!g.flags.loop&&A.left<24*NM&&P.alt>starAlt(g)+800
  if(A.ap&&A.lat==='HDG'&&A.latArm!=='LOC'&&(abs(A.xtk)>5000||A.i>1&&A.legLeft<=0))return now(2,'zurück auf die Route','Das Flugzeug fliegt nur geradeaus. Auf den HDG-Knopf drücken, dann folgt es der grünen Linie zur Bahn.','Auf die Route',()=>A.pushHdg(),'fcuHdg')
  if(A.left<12*NM&&A.phase!=='descent'&&!A.vert?.startsWith('G/S')&&(P.alt-to.elevFt)/650>A.left/NM&&A.phase!=='takeoff'&&P.ra>1500)
   return now(1,'neu anfliegen','Du bist zu hoch für diese Landung: '+ft(P.ra)+', nur noch '+far(A.left)+'. Der Knopf fliegt eine Runde, dann klappt es.','Neu anfliegen',()=>retry(g))
  if(!down1&&A.left<200*NM&&(A.phase==='cruise'||A.phase==='climb'&&A.vert==='ALT'||late)&&(A.tod<(team?-4:4)*NM||late))
   return now(1,'sinken',A.ap?'Noch '+far(A.left)+' bis zur Bahn. ALT-Knopf auf '+starAlt(g)+' drehen und draufdrücken.':'Noch '+far(A.left)+' bis zur Bahn. Schub zurück (S) und Nase leicht senken bis '+ft(starAlt(g))+'.','Sinkflug starten',()=>{descend(g);if(!A.ap)A.apOn(1)},'fcuAlt')
  if(A.phase!=='descent'&&A.phase!=='approach')return !A.ap||A.tod>30*NM?null:calm(1,'Autopilot fliegt','Sinken beginnt in '+far(Math.max(0,A.tod))+'. Ich sage es dir.',{who:'auto'})
  if(A.left>18*NM&&P.ra>1000&&P.vs>-300&&(P.gearLever||P.flapLever)){ // in der Runde nach dem Durchstarten: Flugzeug wieder „sauber“ machen
   if(P.gearLever&&!C.help.gear)return now(1,'Fahrwerk einfahren',key('G','„Fahrwerk“')+' drücken.','Fahrwerk ein',()=>{P.gearLever=0},'gear')
   const v=P.speeds();if(P.flapLever&&!C.help.flaps&&P.ias>[0,v.s,v.f,v.f,v.vls][P.flapLever]-3)return now(1,'Klappen einfahren',touch?'„Klappen −“ antippen.':'Umschalt und F drücken.','Klappen ein',()=>{P.flapLever=Math.max(0,P.flapLever-1)},'flaps')
  }
  if(A.ap&&A.lat==='HDG'&&A.latArm!=='LOC'&&A.left<70*NM)return now(2,'zurück auf die Route','Das Flugzeug fliegt nur geradeaus. Auf den HDG-Knopf drücken, dann folgt es der grünen Linie zur Bahn.','Auf die Route',()=>A.pushHdg(),'fcuHdg')
 }else if(!near&&A.phase!=='approach')return null
 // ---- Leitstrahl ----
 const beam=A.lat?.startsWith('LOC'),glide=A.vert?.startsWith('G/S')
 if(A.ap&&to.ils&&!A.app&&!beam&&A.left<A.faf+(C.help.fcu?4:6)*NM&&A.i>=A.route.legs.length-2)return now(3,'APPR drücken','Dann führt der Leitstrahl das Flugzeug zur Bahn.','APPR drücken',()=>{if(!A.app)A.appr()},'appr')
 if(A.ap&&beam&&!glide&&A.vert!=='FLARE'&&D.gs>1.4&&D.d<A.faf+2*NM){
  if(D.d<4*NM||D.gs>6)return now(1,'neu anfliegen','Du bist zu hoch für diese Landung. Der Knopf fliegt eine Runde, dann klappt es.','Neu anfliegen',()=>retry(g))
  if(P.vs>-1400)return now(3,'schneller sinken','Du bist über dem Leitstrahl. Mit dem V/S-Knopf auf −1900 kommst du von oben hinein.','Schneller sinken',()=>steeper(g),'fcuVs')
  return calm(3,'Autopilot fliegt','Er sinkt schneller, bis er den Leitstrahl trifft.',{who:'auto'})
 }
 // ---- Klappen und Fahrwerk, wenn der Copilot sie nicht macht oder zu spät dran ist ----
 const f=P.flapLever,mine=!C.help.flaps&&!C.help.fly,close=A.left<4.5*NM||P.ra<1500&&A.left<6*NM,ap=A.phase==='approach'
 if(ap&&(!C.help.gear&&!C.help.fly&&(A.left<7.5*NM||glide&&f>1)||close)&&!P.gearLever&&P.ias<245)return now(4,'Fahrwerk ausfahren',key('G','„Fahrwerk“')+' drücken.','Fahrwerk aus',()=>{P.gearLever=1;P.spoilArmed=true;P.autobrake||=2},'gear')
 if(ap&&f<4&&(mine&&A.left<[17,11,8,7][f]*NM||close&&P.ra>150)){
  const vt=MAX[f]
  if(P.ias<vt)return now(4,'Klappen '+NAMES[f+1],key('F','„Klappen +“')+' einmal drücken.','Klappen '+NAMES[f+1],()=>{P.flapLever=Math.min(4,P.flapLever+1)},'flaps')
  if(close||A.left<[13,9,7,6][f]*NM)return calm(4,'Zu schnell für die Klappen','Erst unter '+vt+' Knoten, jetzt '+Math.round(P.ias)+'. '+(A.athr&&A.fcu.spd==null?'Der Schub regelt das gleich.':'Schub zurück (S).'))
 }
 if(A.ap)return calm(beam?5:2,'Autopilot fliegt',null,{who:'auto'}) // Text zum Ausschalten kommt aus wer.js
 // ---- Von Hand zur Bahn ----
 const angle=atan2((P.pos[1]-3.1-to.elev),Math.max(D.d,1))/RAD
 if(near&&D.d<9000&&P.ra>300&&angle>to.gs+3)return now(1,'neu anfliegen','Du bist zu hoch: '+ft(P.ra)+', nur noch '+far(D.d)+' bis zur Bahn. So steil geht es nicht. Der Knopf fliegt eine Runde, dann klappt es.','Neu anfliegen',()=>retry(g))
 if(!near&&ap&&P.ra<1000&&A.left<6*NM)return now(1,'durchstarten','Du fliegst nicht auf die Bahn zu und bist schon tief. Vollgas, Nase hoch, neuer Versuch.','Durchstarten',()=>retry(g),'thrust')
 if(!near||D.d>14000)return ap||A.phase==='descent'?calm(2,'Du steuerst','Am einfachsten: Autopilot an, er fliegt dich genau vor die Bahn.',{b:'Autopilot an'}):null
 const left=clamp(D.xtk*(D.d<4000?.09:.061),-25,25),turn=diff(to.brg-left,P.track)-P.roll*.4,slope=atan2(D.path+3.1-P.pos[1],Math.max(P.gs*KT*9,450))/RAD-to.gs,lift=clamp(slope,-7,6)-P.gamma
 const rest='Noch '+far(D.d)+' bis zur Bahn, '+ft(P.ra)+' hoch.',v=P.speeds()
 if(P.ra<300&&D.d>0&&(abs(D.xtk)>14+D.d*.05||(P.pos[1]-3.1-D.path)/FT>90+D.d*.05))
  return now(1,'durchstarten','Du bist '+(abs(D.xtk)>14+D.d*.05?'neben der Bahn':'zu hoch')+'. Das ist kein Fehler, echte Piloten machen das auch.','Durchstarten',()=>retry(g),'thrust')
 if(P.ias<v.vls-3)return now(5,'mehr Schub','Du bist zu langsam: '+Math.round(P.ias)+' Knoten. '+(touch?'Schubregler hoch.':'Taste W.'),null,null,'thrust')
 if(!A.athr&&P.ias>v.vapp+22&&f===4)return calm(5,'Etwas weniger Schub','Du bist zu schnell: '+Math.round(P.ias)+' statt '+Math.round(v.vapp)+' Knoten. '+(touch?'Schubregler etwas runter.':'Taste S kurz.'))
 const v1=abs(lift)/1.1,h1=abs(turn)/clamp(D.d/1400,1.3,3.5)
 if(Math.max(v1,h1)>1){
  if(h1>v1){const r=turn>0;return calm(5,r?'Etwas nach rechts ►':'◄ Etwas nach links',(touch?'Kreis leicht nach '+(r?'rechts':'links'):'Taste '+(r?'→':'←')+' kurz')+', dann loslassen. '+rest)}
  return lift>0?calm(5,'▲ Nase etwas höher',(touch?'Kreis leicht nach unten':'Taste '+down+' kurz')+', dann loslassen. '+rest):calm(5,'▼ Nase etwas tiefer',(touch?'Kreis leicht nach oben':'Taste '+up+' kurz')+', dann loslassen. '+rest)
 }
 return calm(5,'Gut so, nichts ändern',rest+' Bei 50 Fuss: Schub auf 0 und Nase leicht heben.')
}
