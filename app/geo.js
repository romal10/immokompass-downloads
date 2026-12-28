"use strict";
// Keep location processing on the device. Coordinates never enter the search URL.
const Germany = (() => {
 const byZip=new Map(), byName=new Map(), suggestions=[];
 const key=s=>String(s).trim().toLowerCase().replace(/ß/g,"ss")
  .replace(/([aou])e/g,"$1").normalize("NFD").replace(/[\u0300-\u036f]/g,"")
  .replace(/[\s,.-]+/g," ").trim();
 function index(map,k,p){
  if(!map.has(k))map.set(k,[]);
  map.get(k).push(p);
 }
 for(const p of PLACES){
  index(byZip,p[0],p);
  index(byName,key(p[1]),p);
  if(p[5])index(byName,key(p[5]),p);
  suggestions.push([key(p[1]),p[0]+' '+p[1]]);
 }
 const aliases={munich:"München",cologne:"Köln",nuremberg:"Nürnberg",frankfurt:"Frankfurt am Main"};
 const named=s=>key(Object.hasOwn(aliases,key(s))?aliases[key(s)]:s);
 function km(a,b){
  const rad=Math.PI/180;
  const h=Math.sin((a[2]-b[2])*rad/2)**2+Math.cos(a[2]*rad)*Math.cos(b[2]*rad)*Math.sin((a[3]-b[3])*rad/2)**2;
  return 12742*Math.asin(Math.sqrt(Math.min(1,h)));
 }
 function point(o){
  if(o.country && o.country!=="DE")return;
  const rows=byZip.get(o.zip)||[], city=key(o.city);
  if(o.live&&o.locationPrecision==='city'&&!o.zip)return byName.get(city)?.[0];
  return rows.find(p=>key(p[1])===city)||rows.find(p=>key(p[5])===city);
 }
 function resolve(value){
  const text=value.trim();
  if(!text)return {rows:[],label:"Deutschland"};
  const zip=text.match(/(?:^|[\s,])(\d{5})(?=$|[\s,])/)?.[1];
  const name=named(zip?text.replace(zip,""):text);
  const rows=(zip?byZip.get(zip):byName.get(name))||[];
  const hits=name?rows.filter(p=>key(p[1])===name||key(p[5])===name):rows;
  if(!hits.length)return {error:"Ort oder PLZ in Deutschland nicht gefunden. Bitte einen Vorschlag auswählen."};
  const first=hits[0], city=first[5]||first[1];
  const center=[null,null,...[2,3].map(i=>hits.reduce((s,p)=>s+p[i],0)/hits.length)];
  if(!zip && name!=="hamburg" && hits.some(p=>km(p,center)>40 || p[4]!==first[4]))
   return {error:"Mehrere Orte mit diesem Namen. Bitte die fünfstellige PLZ ergänzen."};
  const shared=!name && hits.some(p=>(p[5]||p[1])!==city);
  return {rows:hits,zip,name,center,city:shared?"":city,state:first[4],
   label:shared?zip+" · mehrere Orte":[zip,city].filter(Boolean).join(" ")};
 }
 function matches(o,place,radius=0){
  if(place.error)return false;
  const p=point(o);
  if(!p)return false;
  if(!place.center)return true;
  if(o.live&&o.locationPrecision==='city'&&!o.zip)return !place.zip&&(key(place.city)===key(o.city)||place.rows.includes(p)||key(place.city)===key(p[5]));
  if(radius)return km(p,place.center)<=radius;
  return place.rows.includes(p)||place.rows.some(r=>r[0]===o.zip && key(r[5])===key(o.city));
 }
 function suggest(input){
  const text=input.trim(), query=named(text);
  if(!query)return [];
  const out=[];
  for(const [name,label] of suggestions){
   if(name.startsWith(query)||label.startsWith(text))out.push(label);
   if(out.length>=15)break;
  }
  return out;
 }
 function contains(ring,x,y){
  let inside=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
   const [a,b]=ring[i],[c,d]=ring[j];
   if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside;
  }
  return inside;
 }
 function nearest({latitude,longitude}){
  if(!BORDER.some(poly=>contains(poly[0],longitude,latitude)&&!poly.slice(1).some(r=>contains(r,longitude,latitude))))return null;
  let best,dist=Infinity;
  for(const p of PLACES){
   const d=km(p,[null,null,latitude,longitude]);
   if(d<dist){best=p;dist=d;}
  }
  return best;
 }
 return {resolve,point,matches,suggest,nearest,km};
})();
