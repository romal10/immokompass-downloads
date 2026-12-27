/* Reproducible, educational valuation model. No formal Verkehrswert determination. */
(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.ValuationCore=api;})(typeof globalThis!=="undefined"?globalThis:this,function(){
 const isPositive=v=>typeof v==="number"&&Number.isFinite(v)&&v>0;
 const norm=v=>String(v??"").toLocaleLowerCase("de").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/ß/g,"ss").trim();
 const quantile=(arr,p)=>{const a=[...arr].sort((a,b)=>a-b),i=(a.length-1)*p,lo=Math.floor(i),hi=Math.ceil(i);return a[lo]+(a[hi]-a[lo])*(i-lo)};
 const weightedMedian=arr=>{const a=[...arr].sort((a,b)=>a.ppm-b.ppm),total=a.reduce((s,x)=>s+x.weight,0);let sum=0;for(let i=0;i<a.length;i++){sum+=a[i].weight;if(Math.abs(sum-total/2)<1e-10&&a[i+1])return(a[i].ppm+a[i+1].ppm)/2;if(sum>total/2)return a[i].ppm;}return a.at(-1).ppm;};
 function parseManual(raw,kind){
  const rows=[];for(const [i,line] of String(raw??"").split(/\n+/).entries()){
   if(!line.trim())continue;const parts=line.split(";").map(t=>t.trim());
   if(parts.length===1&&line.includes(",")){for(const s of line.split(",")){const ppm=Number(s.trim());if(!isPositive(ppm))throw Error("Ungültiger Vergleichswert in Zeile "+(i+1));rows.push({id:"manual-"+i+"-"+rows.length,ppm,kind,source:"Eigene Eingabe",manual:true});}continue}
   const ppm=Number(parts[0]),area=parts[1]?Number(parts[1]):null;
   if(!isPositive(ppm)||(parts[1]&&!isPositive(area)))throw Error("Ungültiger Vergleichswert in Zeile "+(i+1));
   if(parts[2]&&(!/^\d{4}-\d{2}-\d{2}$/.test(parts[2])||Number.isNaN(Date.parse(parts[2]))))throw Error("Ungültiges Datum in Zeile "+(i+1));
   rows.push({id:"manual-"+i,ppm,area,date:parts[2]||null,source:parts[3]||"Eigene Eingabe",kind,manual:true});
  }
  return rows;
 }
 function selectComparables(target,rows,opts={}){
  const now=opts.now??Date.now(),seen=new Set(),accepted=[],excluded=[];const targetLoc=norm(target.location),targetZip=/\b\d{5}\b/.exec(targetLoc)?.[0];
  for(const x of rows){
   let reason="";const ppm=x.ppm??(isPositive(x.price)&&isPositive(x.area)?x.price/x.area:null);
   const id=x.url||x.id||[x.source,ppm,x.area,x.date].join("|"),date=x.sourceUpdatedAt??x.date??x.updatedAt??x.lastSeen,dated=date?Date.parse(date):NaN,age=Number.isFinite(dated)?(now-dated)/86400000:null;
   const location=norm([x.zip,x.city,x.district].filter(Boolean).join(" "));const comparableLocation=x.manual|| (targetZip?String(x.zip)===targetZip:targetLoc&&location.includes(targetLoc));
   // Audited sale prices are not inferred from listing data.
   if(x.archived===true)reason="Archiviert";
   else if(target.id&&x.id===target.id||target.url&&x.url===target.url)reason="Bewertungsobjekt selbst";
   else if(seen.has(id))reason="Doppelte Quelle";
   else if((x.kind??"ask")!==target.kind)reason="Andere Preisart";
   else if(!x.manual&&x.transaction!=="buy")reason="Kein Kaufobjekt";
   else if(!x.manual&&x.type!==target.type)reason="Andere Objektart";
   else if(!comparableLocation)reason="Andere Lage";
   else if(!isPositive(ppm))reason="Preis / Fläche fehlt";
   else if(isPositive(x.area)&&Math.abs(x.area/target.area-1)>.40)reason="Fläche weicht mehr als 40 % ab";
   else if(age!=null&&(age < -1||age>730))reason="Veralteter / ungültiger Stichtag";
   if(reason){excluded.push({id,reason});continue}
   seen.add(id);
   const areaSimilarity=isPositive(x.area)?Math.max(.5,1-Math.abs(x.area/target.area-1)):.65;
   const ageWeight=age==null?.55:Math.max(.35,1-Math.max(0,age)/1000);
   accepted.push({...x,ppm,weight:areaSimilarity*ageWeight,age,date:date??null,source:x.source??"Offen"});
  }
  // With 8+ records, flag Tukey outliers; don't apply small-sample exclusion.
  if(accepted.length>=8){const values=accepted.map(x=>x.ppm),q1=quantile(values,.25),q3=quantile(values,.75),iqr=q3-q1;if(iqr>0){for(let i=accepted.length-1;i>=0;i--)if(accepted[i].ppm<q1-1.5*iqr||accepted[i].ppm>q3+1.5*iqr){excluded.push({id:accepted[i].id,reason:"Statistischer Ausreißer (1,5 × IQR)"});accepted.splice(i,1)}}}
  return {accepted,excluded};
 }
 function evaluate(target,rows,opts={}){
  if(!isPositive(target.area)||!norm(target.location)||!target.type||!["ask","sale"].includes(target.kind))return {ok:false,reason:"Ort, Objektart, positive Wohnfläche und Preisart sind erforderlich.",accepted:[],excluded:[]};
  const {accepted,excluded}=selectComparables(target,rows,opts);
  if(accepted.length<3)return {ok:false,reason:"Mindestens drei geeignete Vergleichsobjekte erforderlich; nach Filterung verbleiben "+accepted.length+".",accepted,excluded};
  const values=accepted.map(x=>x.ppm),median=weightedMedian(accepted),low=accepted.length>=6?quantile(values,.25):Math.min(...values),high=accepted.length>=6?quantile(values,.75):Math.max(...values);
  const dated=accepted.filter(x=>x.age!=null).length,areaKnown=accepted.filter(x=>isPositive(x.area)).length,dispersion=(high-low)/median;
  const manual=accepted.some(x=>x.manual);
  const uncertainty=(accepted.length<6||dated<accepted.length*.75||areaKnown<accepted.length*.75||dispersion>.3||manual)?"hoch":"mittel";
  return {ok:true,accepted,excluded,median,low,high,base:median*target.area,rangeLow:low*target.area,rangeHigh:high*target.area,rangeMethod:accepted.length>=6?"25.–75. Perzentil":"beobachtetes Minimum–Maximum",uncertainty,dated,areaKnown,dispersion,manual,sourceKind:target.kind,repairAdjusted:target.repair==null?null:Math.max(0,median*target.area-target.repair),offerGap:isPositive(target.price)?target.price/(median*target.area)-1:null};
 }
 function yieldModel(t){
  if(!isPositive(t.price)||!isPositive(t.rent))return {ok:false};
  const gross=t.rent*12/t.price;const allKnown=[t.owner,t.fees,t.repair,t.vacancy].every(v=>typeof v==="number"&&Number.isFinite(v)&&v>=0);
  if(!allKnown||t.vacancy>100||t.fees>100)return {ok:true,gross,net:null};
  const investment=t.price*(1+t.fees/100)+t.repair,annual=(t.rent*(1-t.vacancy/100)-t.owner)*12;
  return {ok:true,gross,net:annual/investment,annual,investment};
 }
 return {parseManual,selectComparables,evaluate,yieldModel,quantile,weightedMedian};
});
