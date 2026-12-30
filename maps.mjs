// Trail map source: ski runs, lifts and peaks from OpenStreetMap (ODbL), terrain heights from GSI Japan. Runs only when this file changes or by hand.
import {writeFileSync,mkdirSync} from 'node:fs';
const B={kiroro:[43.05,140.955,43.095,141.02],kokusai:[43.055,141.05,43.09,141.115],teine:[43.065,141.17,43.115,141.225],niseko:[42.835,140.615,42.90,140.74],rusutsu:[42.71,140.86,42.79,140.985],furano:[43.30,142.31,43.355,142.385],kamui:[43.68,142.16,43.72,142.215],asahidake:[43.635,142.78,43.675,142.86],nozawa:[36.885,138.43,36.945,138.50],madarao:[36.83,138.26,36.885,138.32],suginohara:[36.845,138.12,36.885,138.19],akakura:[36.87,138.135,36.905,138.19],seki:[36.90,138.12,36.925,138.165],arai:[36.965,138.13,37.02,138.21],happo:[36.685,137.79,36.72,137.845],goryu:[36.645,137.80,36.69,137.845],tsugaike:[36.74,137.82,36.785,137.88],cortina:[36.77,137.85,36.805,137.90]};
const UA={'User-Agent':'yukiku.jp trail maps (github.com/gramsdidit/snowgo-weather)'};
const X=Object.values(B).map(b=>[b[0]-.012,b[1]-.016,b[2]+.012,b[3]+.016]);// look a little past each box so nothing is cut off
const q='[out:json][timeout:170];('+X.map(b=>`way(${b})["piste:type"~"downhill"];way(${b})["aerialway"~"gondola|chair_lift|cable_car|mixed_lift|t-bar|platter|rope_tow|j-bar|drag_lift|magic_carpet"];way(${b})["landuse"="winter_sports"];node(${b})["natural"="peak"];`).join('')+');out tags geom;';
let o;for(const u of['https://overpass-api.de/api/interpreter','https://maps.mail.ru/osm/tools/overpass/api/interpreter']){try{const r=await fetch(u,{method:'POST',headers:{...UA,'Content-Type':'application/x-www-form-urlencoded'},body:'data='+encodeURIComponent(q)});if(!r.ok)throw Error(r.status);const j=await r.json();if(j.elements.length>500){o=j;console.log(u,o.elements.length);break}}catch(e){console.log(u,String(e))}}
if(!o)process.exit(1);
const tiles={},z=14,n=2**z,tx=l=>(l+180)/360*n,ty=l=>(1-Math.asinh(Math.tan(l*Math.PI/180))/Math.PI)/2*n;
const tile=(x,y)=>tiles[x+','+y]??=(async()=>{const r=await fetch(`https://cyberjapandata.gsi.go.jp/xyz/dem/${z}/${x}/${y}.txt`,{headers:UA});if(!r.ok)return null;return(await r.text()).trim().split('\n').map(l=>l.split(',').map(v=>v==='e'?null:+v))})();
const el=async(la,lo)=>{const X=tx(lo),Y=ty(la),t=await tile(Math.floor(X),Math.floor(Y));return t?.[Math.floor(Y%1*256)]?.[Math.floor(X%1*256)]??null};
const out={at:o.osm3s.timestamp_osm_base,box:B,w:[],peaks:[],area:[],dem:{}};
for(const e of o.elements){const t=e.tags||{};
 if(e.type==='node'){out.peaks.push({n:t.name,en:t['name:en'],ele:t.ele,p:[e.lat,e.lon]});continue}
 if(!e.geometry)continue;const g=e.geometry.map(p=>[+p.lat.toFixed(5),+p.lon.toFixed(5)]);
 if(t.landuse){out.area.push({n:t.name,en:t['name:en'],g});continue}
 const w={id:e.id,l:t.aerialway,d:t['piste:difficulty'],en:t['name:en']||t['piste:name:en'],n:t.name||t['piste:name'],ref:t.ref||t['piste:ref'],occ:t['aerialway:occupancy'],dis:t.disused||t.abandoned||t['disused:aerialway']||t.access,area:t.area==='yes'||undefined,g};
 if(t.aerialway){w.e0=Math.round(await el(...g[0]));w.e1=Math.round(await el(...g.at(-1)))}
 out.w.push(w)}
const N=64;for(const[k,b]of Object.entries(B)){const m=.015,c=[b[0]-m,b[1]-m*1.3,b[2]+m,b[3]+m*1.3],g=[];for(let r=0;r<N;r++){const a=[];for(let i=0;i<N;i++){const v=await el(c[0]+(c[2]-c[0])*r/(N-1),c[1]+(c[3]-c[1])*i/(N-1));a.push(v==null?null:Math.round(v))}g.push(a)}out.dem[k]={c,g}}
mkdirSync('mapout',{recursive:true});writeFileSync('mapout/maps-raw.json',JSON.stringify(out));console.log(out.w.length,out.peaks.length,out.area.length);
