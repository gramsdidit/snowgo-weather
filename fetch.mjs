// Reads free, openly licensed forecasts (CC BY 4.0) through a local copy of Open-Meteo and saves one small file for the planner.
import fs from 'node:fs';
const API=process.env.API||'http://127.0.0.1:8080', OUT=process.env.OUT||'out', OLD=process.env.OLD||'';
const SPOTS=[{"id": "kiroro", "lat": 43.075, "lon": 140.985, "el": 900}, {"id": "kokusai", "lat": 43.072, "lon": 141.087, "el": 900}, {"id": "teine", "lat": 43.08, "lon": 141.19, "el": 800}, {"id": "yotei", "lat": 42.827, "lon": 140.811, "el": 1200}, {"id": "annupuri", "lat": 42.862, "lon": 140.659, "el": 1000}, {"id": "rusutsu", "lat": 42.748, "lon": 140.893, "el": 750}, {"id": "furano", "lat": 43.325, "lon": 142.345, "el": 800}, {"id": "kamui", "lat": 43.703, "lon": 142.187, "el": 500}, {"id": "biei", "lat": 43.434, "lon": 142.648, "el": 1300}, {"id": "asahidake", "lat": 43.653, "lon": 142.8, "el": 1400}, {"id": "nozawa", "lat": 36.92, "lon": 138.45, "el": 1300}, {"id": "madarao", "lat": 36.853, "lon": 138.285, "el": 1150}, {"id": "suginohara", "lat": 36.865, "lon": 138.155, "el": 1300}, {"id": "akakura", "lat": 36.887, "lon": 138.16, "el": 1100}, {"id": "seki", "lat": 36.908, "lon": 138.147, "el": 1050}, {"id": "arai", "lat": 36.99, "lon": 138.17, "el": 1000}, {"id": "happo", "lat": 36.693, "lon": 137.808, "el": 1400}, {"id": "goryu", "lat": 36.658, "lon": 137.822, "el": 1250}, {"id": "tsugaike", "lat": 36.767, "lon": 137.86, "el": 1300}, {"id": "cortina", "lat": 36.787, "lon": 137.878, "el": 1150}];
const MODELS=[['jma_seamless','JMA',.5],['ecmwf_ifs025','ECMWF',.25],['gfs_seamless','GFS',.25]];
const PAST=60, V=['temperature_2m','rain','snowfall','wind_gusts_10m','cloud_cover','freezing_level_height'];
const sum=a=>a.reduce((x,y)=>x+(y||0),0), jst=(d=new Date())=>new Date(d.getTime()+9*36e5).toISOString();
const fluff=c=>Math.min(15,Math.max(8,8-.6*(c??-3)))/7;
const cum=(time,v,y)=>{const o=[];let s=0;const a=time.indexOf(y+'-11-01');for(let i=a;i>=0&&i<time.length&&o.length<181;i++){if(v[i]==null)break;s+=v[i];o.push(Math.round(s*10)/10)}return o};
let ownH;

const wait=ms=>new Promise(r=>setTimeout(r,ms)), rd=(x,n)=>x==null?null:Math.round(x*10**n)/10**n;
async function get(p){let e;for(let i=0;i<4;i++){try{const r=await fetch(API+p,{signal:AbortSignal.timeout(240e3)}),j=await r.json();if(!r.ok||j.error)throw Error(j.reason||r.status);return j}catch(x){e=x;console.log('retry',String(x).slice(0,160));await wait(5000)}}throw e}
function blend(h){
 const o={},per={};
 for(const m of MODELS){const S=h['snowfall_'+m[0]],C=h['temperature_2m_'+m[0]];if(S)h['snowfall_'+m[0]]=S.map((x,i)=>x==null?null:x*fluff(C?.[i]))}
 for(const v of V)o[v]=h.time.map((_,i)=>{const a=MODELS.map(m=>[h[v+'_'+m[0]]?.[i],m[2]]).filter(x=>x[0]!=null);if(!a.length)return null;
  return v==='wind_gusts_10m'?Math.max(...a.map(x=>x[0])):sum(a.map(x=>x[0]*x[1]))/sum(a.map(x=>x[1]))});
 h.time.forEach((t,i)=>{if(!i)return;const k=h.time[i-1].slice(0,10);per[k]??=MODELS.map(()=>null);MODELS.forEach((m,j)=>{const x=h['snowfall_'+m[0]]?.[i];if(x!=null)per[k][j]=(per[k][j]||0)+x})});
 return {o,per};
}
fs.mkdirSync(OUT,{recursive:true});
// overnight snow for each morning, 5 pm to 8 am in Japan, the same sum the planner shows. The powder alerts read this small file.
const N={at:Date.now(),night:{}}, nights=(time,v,from)=>{const o={};time.forEach((t,i)=>{const h=+t.slice(11,13),k=h>=18?new Date(Date.parse(t.slice(0,10)+'T00:00Z')+864e5).toISOString().slice(0,10):h<=8?t.slice(0,10):null;if(i&&k&&k>=from)o[k]=(o[k]||0)+(v[i]||0)});for(const k in o)o[k]=rd(o[k],1);return o};
const W={at:Date.now(),day:jst().slice(0,10),start:null,n:0,from:(PAST-2)*24,spots:{}}, bad=[];
for(const s of SPOTS){
 const j=await get(`/v1/forecast?latitude=${s.lat}&longitude=${s.lon}&elevation=${s.el}&hourly=${V}&models=${MODELS.map(m=>m[0])}&timezone=Asia%2FTokyo&past_days=${PAST}&forecast_days=6`);
 const h=j.hourly,{o,per}=blend(h);W.start??=h.time[0];W.n=h.time.length;
 if(h.time[0]!==W.start||h.time.length!==(PAST+6)*24)bad.push(s.id+' hours');
 // refuse to save a broken file: every model must cover the next 3 days, and the numbers must be sane
 const a=PAST*24;for(const m of MODELS)for(const v of ['temperature_2m','snowfall']){const x=h[v+'_'+m[0]]?.slice(a,a+72)||[];if(x.filter(y=>y!=null).length<66)bad.push(s.id+' '+m[1]+' '+v)}
 const T=o.temperature_2m.slice(a-72,a+96);if(T.some(x=>x==null||x<-50||x>45))bad.push(s.id+' temperature');
 const f=PAST-2,first=h.time[f*24].slice(0,10);
 W.spots[s.id]={t:o.temperature_2m.map(x=>rd(x,2)),r:o.rain.map(x=>rd(x,3)),s:o.snowfall.map(x=>rd(x,3)),g:o.wind_gusts_10m.map(x=>rd(x,1)),c:o.cloud_cover.slice(W.from).map(x=>rd(x,0)),f:o.freezing_level_height.slice(W.from).map(x=>rd(x,0)),by:Object.fromEntries(Object.entries(per).filter(x=>x[0]>=first).map(([k,x])=>[k,x.map(y=>rd(y,2))]))};
 N.night[s.id]=nights(h.time,o.snowfall,W.day);
 console.log(s.id,'next 5 days, cm:',rd(sum(o.snowfall.slice(a+1,a+121)),0));
}
if(bad.length){console.error('NOT SAVED:',bad.join(', '));process.exit(1)}
fs.writeFileSync(OUT+'/weather.json',JSON.stringify(W));
fs.writeFileSync(OUT+'/night.json',JSON.stringify(N));
// season history: ten past seasons are fixed, so they are read once and kept
try{
 const t=jst().slice(0,10),Y=+t.slice(5,7)>=11?+t.slice(0,4):+t.slice(0,4)-1;let old=null;try{old=JSON.parse(fs.readFileSync(OLD+'/history.json'))}catch{}
 if(old?.Y===Y&&old.day===t){fs.writeFileSync(OUT+'/history.json',JSON.stringify(old))}
 else{const H={Y,day:t,spots:{}},add=(s,n)=>new Date(Date.parse(s+'T00:00Z')+n*864e5).toISOString().slice(0,10);
  const e=add(t,-2),end=e<Y+1+'-05-31'?e:Y+1+'-05-31',u=(s,a,b)=>`/v1/archive?latitude=${s.lat}&longitude=${s.lon}&start_date=${a}&end_date=${b}&daily=snowfall_sum&models=era5&timezone=Asia%2FTokyo`;
  for(const s of SPOTS){let past=old?.Y===Y?old.spots[s.id]?.past:null;
   if(!past){const j=await get(u(s,`${Y-10}-11-01`,`${Y}-05-31`));past=[];for(let y=Y-10;y<Y;y++)past.push({y,c:cum(j.daily.time,j.daily.snowfall_sum,y)})}
   const j=await get(u(s,Y+'-11-01',end));H.spots[s.id]={past,cur:cum(j.daily.time,j.daily.snowfall_sum,Y)}}
  fs.writeFileSync(OUT+'/history.json',JSON.stringify(H))}
}catch(x){console.log('history skipped:',String(x));try{fs.copyFileSync(OLD+'/history.json',OUT+'/history.json')}catch{}}
console.log('saved',fs.statSync(OUT+'/weather.json').size,'bytes');
