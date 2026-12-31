// Wer fliegt gerade: du oder der Autopilot? Und wann wechselt das? Genau eine Antwort für jeden Moment.
import {clamp} from './math.js'
export const OFF=500,TAKE=560,ON=400 // Fuss über dem Boden: ausschalten, Hinweis erscheint, wieder einschalten möglich
const ft=v=>(Math.max(0,Math.round(v/10)*10)).toLocaleString('de-DE')+' Fuss'
const fogged=w=>Math.min(w?.vis??1e5,w?.fog?.vis??1e5)<1000
export function pilot(g,o={}){
 const {P,A,M,task,env}=g,q=g.current(),wants=q?.c==='ap1',cl=o.invert?'↑':'↓'
 const pull=o.touch?'den Kreis nach unten ziehen':'mit '+cl+' ziehen',steer=o.touch?'mit dem Kreis links':'mit den Pfeiltasten'
 const key=o.touch?'AP 1 antippen':'Taste A',you=(n,x)=>({who:'du',t:'Du steuerst',n,...x}),auto=(n,x)=>({who:'auto',t:'Autopilot fliegt',n,...x})
 if(P.towed)return {who:'auto',t:'Der Schlepper schiebt',n:'Du musst nichts lenken.'}
 if(!P.air){
  if(A.lat==='ROLL OUT'&&A.ap)return auto('Er hält die Mitte der Bahn. Du bremst: Umkehrschub (R), dann Bremse (B).')
  if(M?.auto)return {who:'auto',t:'Der Copilot rollt',n:'Mit Q, E oder B übernimmst du wieder.'}
  if(P.touch)return you('Q und E lenken, B bremst.')
  if(P.gs>40)return you('Auf der Mittellinie bleiben (Q und E). Bei „Rotieren“ sanft '+pull+'.')
  return you('Am Boden lenkst du mit Q und E, B bremst.')
 }
 const to=g.to,dev=A.dev,near=to&&P.ra<3000&&(A.phase==='approach'||A.landMode||A.vert?.startsWith('G/S')||dev&&dev.d>0&&dev.d<18000&&P.gearLever)&&A.phase!=='takeoff'&&A.phase!=='goaround'
 const blind=to?.cat===3&&fogged(env.weather)
 if(A.ap){
  if(wants&&!q.ok(g))return auto('Jetzt bist du dran. '+(o.touch?'':'Taste A drücken, dann ')+(o.touch?'Danach ':'')+steer+' steuern.',{t:'JETZT Autopilot ausschalten',now:true,b:'Autopilot aus'})
  if(blind)return auto('Heute landet er selbst, weil du nichts siehst. Nicht ausschalten. '+(P.ra<60?'JETZT Schub auf 0 (S).':'Bei „Retard“ Schub auf 0 (S).'))
  if(near&&P.ra<=TAKE)return auto((o.touch?'':'Taste A drücken. ')+'Danach steuerst du '+steer+' auf die Bahn.',{t:'JETZT Autopilot ausschalten',now:true,b:'Autopilot aus'})
  if(near)return auto('Ausschalten bei '+OFF+' Fuss über dem Boden, noch '+ft(P.ra-OFF)+'.')
  if(to&&!M&&!task.free&&!task.land&&!task.gates&&!/final/.test(task.at?.type)&&!task.steps.slice(g.step).some(q=>q.c==='ap1'))return auto('In dieser Übung bleibt er an. Hände weg vom Stick.')
  return auto(to&&A.route?'Du schaltest ihn erst kurz vor der Landung aus, bei '+OFF+' Fuss über dem Boden. Ich sage es dir.':'Nichts am Stick machen. Selbst steuern: erst '+key+'.')
 }
 if(A.apWait)return you('Der Autopilot ist vorgewählt und übernimmt gleich.')
 if(wants&&!q.ok(g)&&P.ra>=100)return you(key+(o.touch?'.':' drücken.')+' Danach die Hände vom Stick.',{t:'JETZT Autopilot einschalten',now:true,b:'Autopilot an'})
 if(near&&P.ra<=2500){
  if(P.ra<35)return you('Sanft '+pull+' und Schub auf 0 (S).',{t:'JETZT Nase leicht heben',now:true})
  return you('Auf die Bahn zielen. Bei 30 Fuss sanft '+pull+', noch '+ft(clamp(P.ra-30,0,9999))+'.')
 }
 const uses=M||task.free||task.steps.slice(g.step).some(s=>s.c==='ap1')
 if(!uses)return you('Diese Übung fliegst du von Hand, '+steer+'.')
 if(P.ra<ON)return you('Autopilot einschalten ab '+ON+' Fuss über dem Boden, noch '+ft(ON-P.ra)+'.')
 return you('Du kannst jetzt an den Autopilot abgeben: '+key+'.',{b:'Autopilot an'})
}
