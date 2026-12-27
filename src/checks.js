// Checklisten je Flugabschnitt. Der Copilot liest vor, jeder Punkt prüft den echten Schalterstand.
const i=(t,soll,ok,c,run)=>({t,soll,ok,c,do:run})
export const CHECKS={
 cockpit:{t:'Vor dem Anlassen',list:[
  i('Flugrechner','EINGETRAGEN',g=>g.mcdu.ready().init&&g.mcdu.ready().perf,'PERFk',g=>g.mcdu.fill()),
  i('Anschnallzeichen','AN',({S})=>S.sw.seat,'seat',({S})=>{S.sw.seat=1}),
  i('Rotes Warnlicht','AN',({S})=>S.sw.beacon,'beacon',({S})=>{S.sw.beacon=1}),
  i('Treibstoffpumpen','AN',({S})=>S.sw.pumpL&&S.sw.pumpC&&S.sw.pumpR,'pumpL',({S})=>{S.sw.pumpL=S.sw.pumpC=S.sw.pumpR=1}),
  i('Parkbremse','GESETZT',({P})=>P.parking,'parking',({P})=>{P.parking=true})]},
 after:{t:'Nach dem Anlassen',list:[
  i('Anlassschalter','NORM',({S})=>S.sw.mode===0,'mode',({S})=>{S.sw.mode=0}),
  i('Zapfluft Hilfsturbine','AUS',({S})=>!S.sw.apuBleed,'apuBleed',({S})=>{S.sw.apuBleed=0}),
  i('Hilfsturbine','AUS',({S})=>!S.sw.apuM,'apuM',({S})=>{S.sw.apuM=0;S.sw.apuS=0}),
  i('Bodenspoiler','SCHARF',({P})=>P.spoilArmed,'splArm',({P})=>{P.spoilArmed=true}),
  i('Klappen','STARTSTELLUNG',({P,A})=>P.flapLever===(A.perf?.conf||1),'flaps',({P,A})=>{P.flapLever=A.perf?.conf||1}),
  i('Enteisung Triebwerke','NACH BEDARF',({S,P})=>!S.nip||P.aiE[0]&&P.aiE[1],'aiE1',({S})=>{S.sw.aiE1=S.sw.aiE2=1})]},
 takeoff:{t:'Vor dem Start',list:[
  i('Autobremse','MAX',({P})=>P.autobrake===3,'ab3',({P})=>{P.autobrake=3}),
  i('T.O CONFIG','GEPRÜFT',({flags})=>flags.config,'cfg',g=>{g.S.cfgTest=g.P.time;g.flags.config=1}),
  i('Landelicht und Blitzlicht','AN',({S})=>S.sw.land&&S.sw.strobe,'land',({S})=>{S.sw.land=1;S.sw.nose=2;S.sw.strobe=2}),
  i('Klappen','STARTSTELLUNG',({P,A})=>P.flapLever===(A.perf?.conf||1),'flaps',({P,A})=>{P.flapLever=A.perf?.conf||1})]},
 climb:{t:'Nach dem Start',list:[
  i('Fahrwerk','EIN',({P})=>!P.gearLever,'gear',({P})=>{P.gearLever=0}),
  i('Klappen','NULL',({P})=>!P.flapLever,'flaps',({P})=>{if(P.ias>P.speeds().s)P.flapLever=0}),
  i('Bodenspoiler','ENTSCHÄRFT',({P})=>!P.spoilArmed,'splArm',({P})=>{P.spoilArmed=false}),
  i('Höhenmesser','GESTELLT',({A})=>A.fcu.std||A.indicated()<5400,'baroL',({A})=>{A.fcu.std=true})]},
 approach:{t:'Anflug',list:[
  i('Höhenmesser','ORTSDRUCK',({A})=>!A.fcu.std,'baroL',({A})=>{A.fcu.std=false}),
  i('Anschnallzeichen','AN',({S})=>S.sw.seat,'seat',({S})=>{S.sw.seat=1}),
  i('Landelicht','AN',({S})=>S.sw.land,'land',({S})=>{S.sw.land=1;S.sw.nose=2}),
  i('Autobremse','GEWÄHLT',({P})=>P.autobrake>0,'ab2',({P})=>{P.autobrake=2})]},
 landing:{t:'Landung',list:[
  i('Fahrwerk','AUS, DREI GRÜNE',({P})=>P.gear===1,'gear',({P})=>{P.gearLever=1}),
  i('Klappen','LANDESTELLUNG',({P})=>P.flapLever>=3,'flaps',({P,A})=>{if(P.ias<A.target+25)P.flapLever=Math.min(4,P.flapLever+1)}),
  i('Bodenspoiler','SCHARF',({P})=>P.spoilArmed,'splArm',({P})=>{P.spoilArmed=true})]},
 vacate:{t:'Nach der Landung',list:[
  i('Klappen','NULL',({P})=>!P.flapLever,'flaps',({P})=>{P.flapLever=0}),
  i('Bodenspoiler','ENTSCHÄRFT',({P})=>!P.spoilArmed,'splArm',({P})=>{P.spoilArmed=false}),
  i('Landelicht und Blitzlicht','AUS',({S})=>!S.sw.land&&S.sw.strobe<2,'land',({S})=>{S.sw.land=0;S.sw.nose=1;S.sw.strobe=1}),
  i('Hilfsturbine','START',({S})=>S.sw.apuM&&(S.sw.apuS||S.apu.avail),'apuM',({S})=>{S.sw.apuM=S.sw.apuS=1})]},
 parking:{t:'Parken',list:[
  i('Parkbremse','GESETZT',({P})=>P.parking,'parking',({P})=>{P.parking=true}),
  i('Triebwerke','AUS',({P,S})=>!S.sw.m1&&!S.sw.m2&&!P.eng[0].on&&!P.eng[1].on,'m1',({S})=>{S.sw.m1=S.sw.m2=0}),
  i('Anschnallzeichen','AUS',({S})=>!S.sw.seat,'seat',({S})=>{S.sw.seat=0}),
  i('Rotes Warnlicht','AUS',({S})=>!S.sw.beacon,'beacon',({S})=>{S.sw.beacon=0}),
  i('Treibstoffpumpen','AUS',({S})=>!S.sw.pumpL&&!S.sw.pumpC&&!S.sw.pumpR,'pumpL',({S})=>{S.sw.pumpL=S.sw.pumpC=S.sw.pumpR=0})]}
}
export const status=(g,id)=>CHECKS[id].list.map(q=>({...q,done:!!q.ok(g)}))
export const complete=(g,id)=>CHECKS[id].list.every(q=>q.ok(g))
export const run=(g,id)=>CHECKS[id].list.forEach(q=>{if(!q.ok(g))q.do(g)})
