// Bordrechner (MCDU): Tippen in die unterste Zeile, dann mit den Zeilentasten einsetzen. Seiten wie im A320, etwas vereinfacht.
import {bearing,dist,magnetic} from './geo.js'
import {BEACONS,ILS,SINK} from './nav.js'
import {FT,NM,clamp,deg360} from './math.js'
import {LIMIT,flexLever,flexN1,flexThrust} from './beladung.js'

const G='#22e54a',C='#1fd6ea',M='#ee74f5',A='#ff9d24',W='#f1f4f4'
const p3=v=>String(Math.round(v)).padStart(3,'0'),fl=ft=>'FL'+p3(ft/100),hdg=h=>p3(Math.round(deg360(h))%360||360),t1=kg=>(kg/1000).toFixed(1)
export const PAGES=['FPLN','PERF','PROG','INIT','DIR','FUEL','RAD','ATC','DATA','SEC']
export function relegs(R){ // Längen und Höhen der Strecke neu rechnen
 const l=R.legs;R.len=0
 for(let i=1;i<l.length;i++)R.len+=l[i].d=dist(l[i-1].x,l[i-1].z,l[i].x,l[i].z)
 for(let i=l.length-1;i>=0;i--){const n=l[i+1];l[i].pa=l[i].alt??(n?Math.min(R.cruise,n.pa+(l[i].dep?0:n.d/NM*SINK)):R.cruise)}
}
export function buildMcdu(P,auto,S,env){
 const m={page:'FPLN',sub:0,scroll:0,scratch:'',msg:null},perf=()=>auto.perf??={},desk=()=>env.desk||{}
 const say=t=>m.msg={t,at:P.time},legs=()=>auto.route?.legs||[]
 const dash=(v,f=x=>x)=>v==null?'---':f(v)
 // Eine Zeile: l/r = Wert, sl/sr = Titel darüber, dl/dr = Taste gedrückt (bekommt die Eingabe). Rückgabe false = unzulässig.
 const pages={
  INIT(){
   const R=auto.route,f=perf(),d=desk(),s=d.sheet
   if(m.sub)return {t:'INIT FUEL PREDICTION',rows:[
    {sl:'TAXI',l:'0.2',sr:'ZFW /ZFWCG',r:f.zfw?t1(f.zfw)+' /25.0':'□□.□ /□□.□',rc:f.zfw?C:A,dr:x=>{const v=x?+x.split('/')[0]:s&&s.zfw/1000;if(!(v>=44&&v<=64.3))return false;f.zfw=v*1000}},
    {sl:'TRIP /TIME',l:s?t1(s.plan.trip)+' /'+p3(s.plan.time).padStart(4,'0'):'---',sr:'BLOCK',r:f.block?t1(f.block):'□□.□',rc:f.block?C:A,dr:x=>{const v=x?+x:P.fuel/1000;if(!(v>0&&v<=18.6))return false;f.block=v*1000}},
    {sl:'RTE RSV',l:s?t1(s.plan.cont):'---',lc:G},
    {sl:'ALTN',l:s?t1(s.plan.alternate):'---',lc:G,sr:'TOW /LW',r:f.zfw&&f.block?t1(f.zfw+f.block-200)+' /'+t1(f.zfw+f.block-200-(s?.plan.trip||0)):'---',rc:G},
    {sl:'FINAL /TIME',l:s?t1(s.plan.final)+' /0030':'---',lc:G,sr:'EXTRA',r:s&&f.block?t1(f.block-s.plan.min):'---',rc:s&&f.block&&f.block<s.plan.min?A:G},
    {l:'<INIT A',lc:W,dl:()=>{m.sub=0}}]}
   return {t:'INIT',rows:[
    {sl:'CO RTE',l:R?.from&&R.to?R.from.ap+R.to.ap:'□□□□□□□□',lc:R?C:A,sr:'FROM/TO',r:R?(R.from?.ap||'----')+'/'+(R.to?.ap||'----'):'□□□□/□□□□',rc:R?C:A,dr:x=>{if(!x)return true;const q=/^([A-Z]{4})\/([A-Z]{4})$/.exec(x);if(!q||!d.replan?.(q[1],q[2]))return false}},
    {sl:'ALTN',l:d.altn||'----',sr:'IRS',r:S.aligned?'ALIGNED':'ALIGN '+Math.round(Math.max(...S.ir)*100)+'%',rc:S.aligned?G:A},
    {sl:'FLT NBR',l:f.flt||'□□□□□□□□',lc:f.flt?C:A,dl:x=>{f.flt=x||'APZ320'}},
    {sl:'LAT',l:env.pos?.[0]||'',lc:G,sr:'LONG',r:env.pos?.[1]||'',rc:G},
    {sl:'COST INDEX',l:f.ci!=null?String(f.ci):'□□□',lc:f.ci!=null?C:A,dl:x=>{const v=x?+x:30;if(!(v>=0&&v<=999))return false;f.ci=v},sr:'WIND',r:env.weather.aloft?hdg(env.weather.aloft.dir)+'/'+p3(env.weather.aloft.kt):''},
    {sl:'CRZ FL/TEMP',l:R?fl(R.cruise)+' /'+Math.round(15-.00198*R.cruise+(env.weather.dT||0))+'°':'-----',dl:x=>{if(!R)return false;if(!x)return true;const v=+x.replace(/^FL/,'').split('/')[0]*(+x.replace(/^FL/,'').split('/')[0]<1000?100:1);if(!(v>=5000&&v<=39000))return false;R.cruise=v;relegs(R);if(!P.air&&!d.clear?.alt)auto.fcu.alt=v},r:'INIT B>',rc:W,dr:()=>{m.sub=1}}]}
  },
  PERF(){
   const v=P.speeds(),f=perf(),d=desk(),ap=['approach','descent','goaround'].includes(auto.phase),conf=clamp(f.conf||P.flapLever||1,1,3),c=!P.air&&!P.touch?d.calc?.(conf):null
   if(ap||m.sub)return {t:'APPR',rows:[
    {sl:'QNH',l:String(f.qnh??env.weather.qnh),dl:x=>{const q=x?+x:env.weather.qnh;if(!(q>940&&q<1060))return false;f.qnh=q},sr:'FINAL',r:(auto.rwy?.ils?'ILS':'')+(auto.rwy?.name||'--'),rc:G},
    {sl:'TEMP',l:Math.round(15-.00198*(auto.rwy?.elevFt||0)+(env.weather.dT||0))+'°',sr:'',r:'F='+Math.round(v.f),rc:G},
    {sl:'MAG WIND',l:hdg(magnetic(env.weather.wind.dir,P.pos[0]))+'°/'+Math.round(env.weather.wind.kt),r:'S='+Math.round(v.s),rc:G},
    {sl:'TRANS FL',l:'FL70',r:'O='+Math.round(v.dot),rc:G},
    {sl:'VAPP',l:String(Math.round(v.vapp+clamp((env.weather.wind.kt||0)/3-5,0,10))),sr:'LDG CONF',r:'FULL*'},
    {l:m.sub&&!ap?'<PREV PHASE':'VLS='+Math.round(v.vls),lc:m.sub&&!ap?W:G,dl:()=>{m.sub=0},sr:'DH',r:String(auto.dh),dr:x=>{if(x&&+x>=0&&+x<1200)auto.dh=+x;else return !x}}]}
   const speed=(k,lo)=>x=>{const n=x?+x:c?.[k];if(!(n>=lo&&n<=180))return false;const s=P.tos||{v1:v.v1,vr:v.vr,v2:v.v2};f[k]=n;P.tos={...s,[k]:n}},V=k=>f[k]?String(f[k]):'□□□'
   return {t:P.air?auto.phase==='takeoff'?'TAKE OFF':auto.phase==='cruise'?'CRZ':'CLB':'TAKE OFF',rows:[
    {sl:'V1',l:V('v1'),lc:f.v1?C:A,dl:speed('v1',90),c:c?'('+c.v1+')':'',sr:'RWY',r:auto.route?.from?.name||'--',rc:G},
    {sl:'VR',l:V('vr'),lc:f.vr?C:A,dl:speed('vr',95),c:c?'('+c.vr+')':'',sr:'TO SHIFT',r:'[  ]'},
    {sl:'V2',l:V('v2'),lc:f.v2?C:A,dl:speed('v2',100),c:c?'('+c.v2+')':'',sr:'FLAPS/THS',r:f.conf?f.conf+'/UP0.5':'[ ]/[  ]',dr:x=>{const n=x?+x[0]:P.flapLever||1;if(!(n>=1&&n<=3))return false;f.conf=n}},
    {sl:'TRANS ALT',l:'5000',sr:'FLEX TO TEMP',c:c?(c.flex?'('+c.flex+'°)':'(TOGA)'):'',r:f.flex?f.flex+'°':'[  ]°',dr:x=>{if(x==='CLR'){f.flex=P.flex=null;return}const n=x?+x.replace('F',''):c?.flex;if(!n){say('VOLLER SCHUB NOETIG: TOGA');return}if(!(n>=30&&n<=65))return false;f.flex=n;P.flex=flexLever(n)}},
    {sl:'THR RED/ACC',l:'1500/1500',sr:'ENG OUT ACC',r:'1500'},
    {l:'F='+Math.round(v.f)+' S='+Math.round(v.s)+' O='+Math.round(v.dot),lc:G,r:'APPR>',rc:W,dr:()=>{m.sub=1}}]}
  },
  FPLN(){
   const L=legs(),st=Math.max(0,Math.max(0,auto.i-1)+m.scroll),rows=[]
   for(let i=0;i<5;i++){
    const l=L[st+i];if(!l){rows.push(i===(L.length?0:2)||L[st+i-1]?{l:'-----END OF F-PLN-----',lc:W}:{});continue}
    const k=st+i,act=k===auto.i
    rows.push({sl:k&&l.d?hdg(magnetic(bearing(L[k-1].x,L[k-1].z,l.x,l.z),l.x))+'°   '+(l.d/NM).toFixed(0)+'NM':'',l:l.name,lc:act?W:G,sr:act?'AKTIV':'',r:(k<=auto.i&&P.air?'---':'250')+'/'+(l.alt?l.alt>5400?fl(l.alt):Math.round(l.alt):l.pa?fl(l.pa):'-----'),rc:l.alt?M:G,
     dl:x=>{
      if(!x)return true
      if(x==='CLR'){if(l.rwy||l.gsFix||k<auto.i)return false;if(k===auto.i&&P.air)return false;L.splice(k,1);relegs(auto.route);return}
      const b=BEACONS[x]||L.find(q=>q.name===x);if(!b||k<Math.max(1,auto.i))return false
      L.splice(k,0,{name:x,x:b.x,z:b.z});relegs(auto.route)
     },
     dr:x=>{if(!x)return true;if(x==='CLR'){if(l.rwy||l.gsFix)return false;delete l.alt;relegs(auto.route);return}const n=+x.replace(/^.*\//,'').replace(/^FL/,''),v=n<1000?n*100:n;if(l.rwy||!(v>=1000&&v<=39000))return false;l.alt=v;relegs(auto.route)}})
   }
   const e=L.at(-1);rows.push(e?.rwy?{sl:'DEST',l:e.rwy.ap+e.rwy.name,lc:W,cs:'DIST',c:auto.left?(auto.left/NM).toFixed(0):((auto.route.len||0)/NM).toFixed(0),sr:'EFOB',r:t1(efob()),rc:efob()<1500?A:G}:{})
   return {t:(perf().flt||'')+'  '+(auto.route?.from?.ap||'PPOS')+' → '+(auto.route?.to?.ap||'----'),rows}
  },
  DIR(){
   const L=legs(),st=Math.max(1,auto.i+m.scroll),go=i=>{auto.direct(i);if(P.air)auto.pushHdg();m.page='FPLN';m.scroll=0},rows=[{sl:'DIR TO',l:'*[     ]',dl:x=>{const i=L.findIndex(l=>l.name===x);if(i>0)return go(i);const b=BEACONS[x];if(!b||!auto.route)return false;L.splice(auto.i,0,{name:x,x:b.x,z:b.z});relegs(auto.route);go(auto.i)}}]
   for(let i=0;i<5;i++){const l=L[st+i];rows.push(l?{l:'←'+l.name,lc:C,dl:()=>go(st+i),r:l.alt?fl(l.alt):'',rc:M}:{})}
   return {t:'DIR TO',rows}
  },
  PROG(){
   const max=clamp(39800-(P.mass()-60000)*.42,28000,39800),opt=Math.min(max-2000,37000)
   return {t:auto.phase.toUpperCase()+'  '+(perf().flt||''),rows:[
    {sl:'CRZ',l:fl(auto.route?.cruise||auto.fcu.alt),cs:'OPT',c:fl(Math.round(opt/500)*500),sr:'REC MAX',r:fl(Math.round(max/500)*500),rc:M},
    {l:auto.vdev!=null&&auto.vert==='DES'?'VDEV '+(auto.vdev>0?'+':'')+Math.round(auto.vdev)+' FT':'',lc:G},
    {sl:'NÄCHSTER PUNKT',l:auto.next?.name||'---',lc:W,sr:'BIS LANDUNG',r:auto.left?(auto.left/NM).toFixed(1)+' NM':'---',rc:G},
    {sl:'BRG /DIST',l:auto.next?hdg(magnetic(bearing(P.pos[0],P.pos[2],auto.next.x,auto.next.z),P.pos[0]))+'° /'+(dist(P.pos[0],P.pos[2],auto.next.x,auto.next.z)/NM).toFixed(1):'---',lc:G,sr:'SINKFLUG IN',r:auto.phase==='cruise'&&auto.tod<1e8?(Math.max(0,auto.tod)/NM).toFixed(0)+' NM':'---',rc:G},
    {l:'GPS PRIMARY',lc:G,sr:'EFOB',r:t1(efob()),rc:G},{l:'ACCUR HIGH',lc:G}]}
  },
  FUEL(){
   const s=desk().sheet,d=efob()
   return {t:'FUEL PRED',rows:[
    {sl:'AT',l:auto.route?.to?.ap||'----',lc:G,cs:'NM',c:auto.left?(auto.left/NM).toFixed(0):'---',sr:'EFOB',r:t1(d),rc:d<1500?A:G},
    {sl:'ALTN',l:desk().altn||'----',lc:G,sr:'EFOB',r:t1(Math.max(0,d-(s?.plan.alternate||900))),rc:G},
    {sl:'RTE RSV',l:t1(s?.plan.cont||150),sr:'FINAL',r:t1(s?.plan.final||1150)+' /0030'},
    {sl:'F.USED',l:t1(P.fuel0-P.fuel),lc:G,sr:'ZFW',r:t1(P.mass()-P.fuel),rc:G},
    {sl:'FOB',l:t1(P.fuel),lc:G,sr:'GW',r:t1(P.mass()),rc:P.mass()>LIMIT.mtow?A:G},
    {sl:'EXTRA',l:t1(d-(s?.plan.alternate||900)-(s?.plan.final||1150)),lc:d<(s?.plan.alternate||900)+(s?.plan.final||1150)?A:G}]}
  },
  RAD(){
   const r=auto.rwy||auto.route?.from,near=Object.values(BEACONS).filter(b=>b.kind==='VOR').map(b=>({...b,d:dist(P.pos[0],P.pos[2],b.x,b.z)})).sort((a,b)=>a.d-b.d)
   return {t:'RADIO NAV',rows:[
    {sl:'VOR1/FREQ',l:near[0].name+'/'+near[0].f.toFixed(2),sr:'FREQ/VOR2',r:near[1].f.toFixed(2)+'/'+near[1].name},
    {sl:'DIST',l:(near[0].d/NM).toFixed(1)+' NM',lc:G,sr:'DIST',r:(near[1].d/NM).toFixed(1)+' NM',rc:G},
    {sl:'LS /FREQ',l:r?.ils?r.ils+'/'+r.freq.toFixed(2):'[   ]/[     ]',lc:r?.ils?C:A,sr:'GLEITWEG',r:r?.ils?ILS[r.ap][r.name][2].toFixed(2)+'°':'---',rc:G},
    {sl:'CRS',l:r?hdg(r.mag)+'°':'---'},{},{}]}
  },
  ATC(){
   const f=desk().funk;if(!f)return {t:'ATC COMM',rows:[{l:'KEIN FUNK IN DIESEM FLUG',lc:W}]}
   const o=f.options(),t=f.last?.t||'',lines=[];let z=''
   for(const w of t.toUpperCase().split(' ')){if((z+w).length>30){lines.push(z);z=''}z+=w+' '}lines.push(z)
   return {t:'ATC COMM  '+f.station.freq,small:lines.slice(0,5),rows:[{},{},{},...[0,1,2].map(i=>o[i]?{l:'<'+o[i].k.toUpperCase().slice(0,32),lc:W,dl:()=>f.pick(i)}:{})]}
  },
  DATA(){return {t:'A320-251N',rows:[{sl:'ENG',l:'LEAP-1A26',lc:G},{sl:'ACTIVE NAV DATA BASE',l:'NUR SIMULATOR',lc:C},{sl:'ZUL. STARTGEWICHT',l:t1(LIMIT.mtow),lc:G,sr:'LANDEGEWICHT',r:t1(LIMIT.mlw),rc:G},{sl:'ZUL. OHNE TREIBSTOFF',l:t1(LIMIT.mzfw),lc:G},{},{sl:'IDLE/PERF',l:'+0.0/+0.0',lc:G}]}},
  SEC(){const l=(desk().others||[]).slice(0,5);return {t:'SEC F-PLN · ANDERES ZIEL',rows:l.map(id=>({l:'←'+id.id+'  '+id.name.toUpperCase(),lc:C,r:(id.d/NM).toFixed(0)+' NM',rc:G,dl:()=>{if(desk().replan?.(null,id.id)){m.page='FPLN';m.scroll=0}else return false}}))}}
 }
 const efob=()=>Math.max(0,P.fuel-(auto.left||auto.route?.len||0)/NM*4.9-(P.air?0:700))
 m.view=()=>(pages[m.page]||pages.FPLN)()
 m.key=k=>{
  if(PAGES.includes(k)){m.page=k;m.sub=m.scroll=0;m.msg=null}
  else if(k==='AIRP'){m.page='FPLN';m.scroll=Math.max(0,legs().length-Math.max(0,auto.i-1)-3)}
  else if(k==='UP')m.scroll=Math.min(m.scroll+1,Math.max(0,legs().length-2-Math.max(0,auto.i-1)))
  else if(k==='DOWN')m.scroll=Math.max(m.scroll-1,-Math.max(0,auto.i-1))
  else if(k==='NEXT')m.sub=m.sub?0:1
  else if(k==='CLR'){if(m.msg)m.msg=null;else if(m.scratch==='CLR')m.scratch='';else if(m.scratch)m.scratch=m.scratch.slice(0,-1);else m.scratch='CLR'}
  else if(k==='OVFY')m.scratch=''
  else if(k==='SP')m.scratch+=' '
  else if(k==='±')m.scratch=/-$/.test(m.scratch)?m.scratch.slice(0,-1)+'+':m.scratch+'-'
  else if(/^[LR][1-6]$/.test(k)){
   const row=m.view().rows[k[1]-1],f=row?.[k[0]==='L'?'dl':'dr'];if(!f){if(m.scratch)say('NOT ALLOWED');return}
   const r=f(m.scratch.trim());if(r===false)say(m.scratch?'FORMAT ERROR':'NOT ALLOWED');else if(m.scratch&&r!==true)m.scratch=''
  }else if(k.length===1){if(m.scratch==='CLR')m.scratch='';m.msg=null;m.scratch=(m.scratch+k).slice(0,22)}
 }
 // Der Copilot trägt alles ein: Gewicht, Treibstoff, Geschwindigkeiten und FLEX
 m.fill=(what='all')=>{
  const old=[m.page,m.sub,m.scratch];m.scratch=''
  const press=(page,sub,keys)=>{m.page=page;m.sub=sub;for(const k of keys)m.key(k)}
  if(what!=='perf'){press('INIT',0,['L3','L5']);press('INIT',1,['R1','R2'])}
  if(what!=='init')press('PERF',0,['L1','L2','L3','R3','R4'])
  ;[m.page,m.sub,m.scratch]=old
 }
 // Nächste Taste für „Zeig mir“, bis alles eingetragen ist
 m.next=()=>{
  const f=perf(),r=m.ready()
  if(!r.init){if(m.page!=='INIT')return 'INITkey';if(!f.flt)return m.sub?'NEXTkey':'L3k';if(!m.sub)return 'NEXTkey';return f.zfw?'R2k':'R1k'}
  if(!r.perf){if(m.page!=='PERF')return 'PERFkey';if(m.sub)return 'NEXTkey';return f.v1?f.vr?'L3k':'L2k':'L1k'}
  return null
 }
 m.ready=()=>{const f=perf();return {init:!!(f.flt&&f.zfw&&f.block),perf:!!(f.v1&&f.vr&&f.v2)}}
 m.draw=(g,txt)=>{
  const v=m.view();txt(g,v.t,240,22,W,22,'center')
  v.rows.forEach((r,i)=>{const y=74+i*58;if(r.sl)txt(g,r.sl,14,y-22,W,15);if(r.sr)txt(g,r.sr,466,y-22,W,15,'right');if(r.cs)txt(g,r.cs,250,y-22,W,15,'center');if(r.l)txt(g,r.l,8,y,r.lc||C,25);if(r.c)txt(g,r.c,r.cs?250:150,y,r.cs?G:W,r.cs?25:20,r.cs?'center':'left');if(r.r)txt(g,r.r,472,y,r.rc||C,25,'right')})
  v.small?.forEach((s,i)=>txt(g,s,10,62+i*28,G,20))
  const note=m.msg&&P.time-m.msg.at<6&&P.time>=m.msg.at?m.msg.t:null
  txt(g,note||m.scratch,8,418,note?A:W,note?20:25)
 }
 return m
}
void FT;void flexThrust;export {flexN1}
