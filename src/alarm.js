// Klare deutsche Meldungen zu allen Warnungen: was ist los, wie eilig ist es, was ist zu tun, wo ist der Schalter.
const TITLE=[[/^fire(\d)/,i=>'Feuer in Triebwerk '+(+i+1)],[/^eng(\d)/,i=>'Triebwerk '+(+i+1)+' ausgefallen'],[/^dual/,()=>'Beide Triebwerke ausgefallen'],[/^over/,()=>'Zu schnell'],[/^emer/,()=>'Stromausfall: nur Notstrom'],
 [/^cfgF/,()=>'Klappen falsch für den Start'],[/^cfgSp/,()=>'Bodenspoiler nicht bereit'],[/^cfgA/,()=>'Autobremse nicht auf MAX'],[/^cfgP/,()=>'Parkbremse ist noch an'],[/^cfgS/,()=>'Bremsklappen sind draussen'],[/^gear/,()=>'Fahrwerk nicht ausgefahren'],
 [/^hydG/,()=>'Grüne Hydraulik ausgefallen'],[/^hydY/,()=>'Gelbe Hydraulik ausgefallen'],[/^gen(\d)/,i=>'Generator '+i+' ausgefallen'],[/^law/,()=>'Steuerung eingeschränkt'],[/^(elac|sec|fac)(\d)/,(n,i)=>'Steuerrechner '+n.toUpperCase()+' '+i+' ausgefallen'],
 [/^cargo(\d)/,i=>'Rauch im '+(i==='1'?'vorderen':'hinteren')+' Frachtraum'],[/^iceE(\d)/,i=>'Eis in Triebwerk '+(+i+1)],[/^gpws/,()=>'Bodenwarnung ist aus'],[/^ice/,()=>'Eis am Flügel'],[/^fuel/,()=>'Wenig Treibstoff'],[/^hot/,()=>'Bremsen sind heiss'],[/^ap/,()=>'Autopilot ist aus']]
const CTL=[[/^THR LEVER|^SPEED/,()=>'thrust'],[/^ENG MASTER (\d)/,i=>'m'+i],[/^ENG (\d) FIRE/,i=>'fire'+i],[/^AGENT 1/,(_,q)=>'agent'+(+q.id.at(-1)+1)+'1'],[/^AGENT FWD/,()=>'csmoke1'],[/^AGENT AFT/,()=>'csmoke2'],[/^ENG MODE/,()=>'mode'],[/^EMER/,()=>'ram'],
 [/^FLAPS/,()=>'flaps'],[/^GND SPLRS/,()=>'splArm'],[/^AUTO BRK/,()=>'ab3'],[/^PARK/,()=>'parking'],[/^SPD BRK/,()=>'spdbrk'],[/^L\/G/,()=>'gear'],[/^PTU/,()=>'ptu'],[/^GREEN/,()=>'hydG'],[/^YELLOW/,()=>'hydY'],[/^GEN (\d)/,i=>'gen'+i],[/^APU/,()=>'apuM'],
 [/^(ELAC|SEC|FAC) (\d)/,(n,_,i)=>n.toLowerCase()+i],[/^ELAC/,()=>'elac1'],[/^ENG (\d) ANTI/,i=>'aiE'+i],[/^ENG 1\+2 ANTI/,()=>'aiE1'],[/^WING/,()=>'aiW'],[/^GPWS/,()=>'gpws0'],[/^MAN PITCH UP/,()=>'stick'],[/^MAN PITCH/,()=>'trim']]
export const control=(t,q)=>{for(const [r,f] of CTL){const m=r.exec(t);if(m)return f(m[1],q,m[2])}}
const now=(id,t,en,de,...steps)=>({id,lvl:3,t,en,de,steps:steps.map(([de,c])=>({de,c}))})
const pull=['Autopilot aus, Nase kräftig hoch','stick'],toga=['Schubhebel ganz nach vorn','thrust']
// Was die Warnstimme auf Englisch ruft
export const VOICE={
 pullup:now('v-pull','Boden voraus! Sofort hochziehen','PULL UP','Du sinkst viel zu schnell auf den Boden zu.',pull,toga),
 terrainpull:now('v-terr','Berg voraus! Sofort hochziehen','TERRAIN AHEAD, PULL UP','Vor dir ist ein Berg, höher als dein Flugweg.',pull,toga),
 terrain:{...now('v-terr2','Berg voraus','TERRAIN AHEAD','Dein Flugweg führt auf einen Berg zu.',['Steigen oder wegdrehen','stick']),lvl:2},
 sinkrate:{...now('v-sink','Zu schnelles Sinken','SINK RATE','Du sinkst zu schnell für diese Höhe.',['Nase leicht anheben','stick']),lvl:2},
 dontsink:{...now('v-dont','Nicht sinken','DON’T SINK','Nach dem Start verlierst du wieder Höhe.',['Nase anheben','stick']),lvl:2},
 toolowgear:now('v-gear','Zu tief ohne Fahrwerk','TOO LOW, GEAR','Du bist fast am Boden, aber die Räder sind drin.',['Fahrwerk ausfahren (Taste G) oder durchstarten','gear']),
 toolowflaps:now('v-flap','Zu tief ohne Landeklappen','TOO LOW, FLAPS','Für die Landung sind die Klappen zu wenig weit draussen.',['Klappen ausfahren (Taste F) oder durchstarten','flaps']),
 glideslope:{...now('v-gs','Zu tief auf dem Anflug','GLIDESLOPE','Du bist unter dem Gleitweg zur Landebahn.',['Nase leicht anheben, weniger sinken','stick']),lvl:2},
 bankangle:{...now('v-bank','Zu starke Schräglage','BANK ANGLE','Das Flugzeug ist über 45 Grad geneigt.',['Flügel gerade stellen','stick']),lvl:2},
 speed:now('v-speed','Zu langsam','SPEED, SPEED, SPEED','Du verlierst Fahrt. Bald trägt der Flügel nicht mehr.',['Schub erhöhen','thrust'],['Nase leicht senken','stick'])
}
export function alarms(g){
 const {P,S}=g,l=[]
 if(P.stall&&P.air&&P.ra>5)l.push(now('stall','Strömungsabriss! Nase runter','STALL','Der Flügel trägt nicht mehr, du fällst.',['Nase nach unten drücken','stick'],['Danach Schub geben','thrust']))
 if(S.shearOn)l.push(now('shear','Scherwind! Durchstarten','WINDSHEAR','Der Wind dreht schlagartig und drückt dich nach unten.',['Schubhebel ganz nach vorn','thrust'],['Dem grünen Kreuz nach oben folgen','stick'],['Fahrwerk und Klappen so lassen']))
 const t=S.tcas
 if(t?.lvl===3)l.push(now('tcas','Zusammenstoss droht: '+(t.up?'STEIGEN':'SINKEN'),t.up?'CLIMB':'DESCEND','Ein anderes Flugzeug kommt auf gleicher Höhe.',['Autopilot aus (Taste A)','ap1'],[(t.up?'Nase hoch':'Nase runter')+', bis der Zeiger ganz rechts im grünen Feld steht','stick']))
 else if(t)l.push({id:'traffic',lvl:2,t:'Flugzeug in der Nähe',en:'TRAFFIC',de:'Schau auf die Karte und mach dich bereit auszuweichen.',steps:[{de:'Auf der Karte ansehen',c:'nd'}]})
 const v=S.voice;if(v&&P.time-v.at<4&&P.time>=v.at&&VOICE[v.id]&&P.air)l.push(VOICE[v.id])
 if(S.elec.dc)for(const q of S.warn){
  const T=TITLE.find(([r])=>r.test(q.id)),m=T&&T[0].exec(q.id)
  l.push({id:q.id,lvl:q.lvl,t:T?T[1](m[1],m[2]):q.title,en:q.title,de:q.de,steps:q.steps.map(s=>({de:s.de,c:control(s.t,q),done:s.done}))})
 }
 return l.sort((a,b)=>b.lvl-a.lvl)
}
