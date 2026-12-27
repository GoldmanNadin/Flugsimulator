// Beladung und Leistung: Gewichte, Startgeschwindigkeiten, Startstrecke, FLEX-Temperatur und Treibstoffbedarf.
// Die Formeln sind an dieses Flugmodell angepasst (siehe test/beladung.test.js) und nicht für echte Flüge gedacht.
import {clamp,sqrt,KT,G,RAD,cos,smooth} from './math.js'
import {A320} from './plane.js'
export const LIMIT={mtow:79000,mlw:67400,mzfw:64300,pax:180,hold:9400,fuel:18600}
const BAG=13,PAX=84                       // Gepäck im Frachtraum, Person mit Handgepäck (kg)
export function weights({pax,cargo,fuel}){
 const load=pax*(PAX+BAG)+cargo,zfw=A320.empty+load,tow=zfw+fuel,no=[]
 if(pax*BAG+cargo>LIMIT.hold)no.push('Im Frachtraum ist nur Platz für '+LIMIT.hold+' kg samt Gepäck.')
 if(zfw>LIMIT.mzfw)no.push('Zu viel Ladung: ohne Treibstoff sind höchstens '+LIMIT.mzfw+' kg erlaubt.')
 if(tow>LIMIT.mtow)no.push('Zu schwer zum Starten: höchstens '+LIMIT.mtow+' kg.')
 return {load,zfw,tow,no}
}
const CL={1:2.08,2:2.32,3:2.56}           // höchster Auftrieb in 1+F, 2 und 3
export const stall=(mass,conf=1)=>sqrt(2*mass*G/(1.225*A320.S*CL[conf]))/KT
export function fuelPlan(meters,zfw){ // Strecke, Ausweichflughafen, Reserve und Rollen in kg
 const nm=meters/1852,k=.72+.28*zfw/60000,trip=Math.round((nm*4.7+650)*k),alternate=Math.round(900*k),final=Math.round(1150*k),taxi=200,cont=Math.max(150,Math.round(trip*.05))
 const min=trip+alternate+final+taxi+cont
 return {trip,alternate,final,taxi,cont,min,block:Math.min(LIMIT.fuel,Math.ceil((min+400)/100)*100),time:Math.round(nm/6.6+13)}
}
export const headwind=(rwy,wind)=>wind.kt*cos((wind.dir-rwy.brg)*RAD)
export const crosswind=(rwy,wind)=>wind.kt*Math.sin((wind.dir-rwy.brg)*RAD)
export function takeoff({mass,rwy,len,wind={kt:0,dir:0},dT=0,conf=1,wet=false}){
 const s=stall(mass,conf),vr=Math.round(1.13*s-1),v2=Math.round(1.13*s+4),oat=Math.round(15-.0065*rwy.elev+dT)
 const head=headwind(rwy,wind),room=(len??rwy.full)-60
 const thin=(1+rwy.elev/9500)*(1+Math.max(0,dT)*.004)
 const base=1660*(mass/64736)**1.6*{1:1,2:.965,3:.935}[conf]*thin*(head>0?1-head*.006:1-head*.022)*(wet?1.06:1)
 const need=k=>base*1.15/k               // k = Anteil am vollen Startschub, 15 % Sicherheit
 const limit=Math.max(.75,smooth(50000,79000,mass)*.1+.75)
 let k=clamp(base*1.15/(room*.94),limit,1);const ok=need(1)<=room
 let flex=wet||wind.kt>25?null:Math.round(clamp(30+(1-k)*140,0,65));if(flex!=null&&(k>.985||flex<=oat+2)){flex=null}
 if(flex==null)k=1
 return {v1:Math.max(105,vr-(wet?9:3)),vr,v2,flex,oat,need:Math.round(need(k)/10)*10,room:Math.round(room),ok,conf,full:Math.round(need(1)/10)*10}
}
export const flexThrust=t=>clamp(1-(t-30)/140,.75,1)                  // Schubanteil zur angenommenen Temperatur
export const flexLever=t=>clamp((88*flexThrust(t)**(1/2.4)-19.5)/68.5,.8,.94) // passende Stellung im Schubregler
export const flexN1=t=>19.5+flexLever(t)*68.5
export function bestRunway(rwys,wind){ // Vorzugsbahn, solange sie höchstens 5 Knoten Rückenwind hat
 const l=rwys.filter(Boolean);if(!l.length)return null
 const pref=l.find(r=>headwind(r,wind)>=-5&&Math.abs(crosswind(r,wind))<=25)
 return pref||[...l].sort((a,b)=>headwind(b,wind)-headwind(a,wind))[0]
}
