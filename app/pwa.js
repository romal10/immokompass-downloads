"use strict";
let installPrompt;
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();installPrompt=e;document.querySelector("#installApp").hidden=false});
document.querySelector("#installApp").addEventListener("click",async()=>{if(installPrompt){await installPrompt.prompt();installPrompt=null;document.querySelector("#installApp").hidden=true}});
window.addEventListener("appinstalled",()=>{document.querySelector("#installApp").hidden=true});
if("serviceWorker" in navigator&&(location.protocol==="https:"||location.hostname==="localhost"||location.hostname==="127.0.0.1"))window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));

"use strict";
const Planning=(()=>{
 const cents=x=>Math.round(x*100);
 const money=c=>Math.round(c)/100;
 const initial=()=>({name:"Beispiel · Wohnung",start:new Date().getFullYear(),years:30,price:300000,fees:32000,repair:15000,
  rent:1400,costs:320,reserve:100,vacancy:5,growth:1.5,loans:[loan()]});
 function loan(){return {amount:240000,rate:3.8,term:30,fixed:10,next:4.5,extra:0,special:0,month:12}}
 function annuity(balance,rate,months){
  const i=rate/1200;
  return i===0?Math.round(balance/months):Math.round(balance*i/(-Math.expm1(-months*Math.log1p(i))));
 }
 function schedule(l,shock=0){
  const n=l.term*12;
  if(!Number.isInteger(l.term)||l.term<1||l.term>50||l.fixed<1||l.fixed>l.term||!Number.isInteger(l.fixed)||
     !Number.isInteger(l.month)||l.month<1||l.month>600||
     ![l.rate,l.next].every(v=>Number.isFinite(v)&&v>=0&&v<=30)||
     ![l.extra,l.special,l.amount].every(v=>Number.isFinite(v)&&v>=0&&v<=1e9)||l.amount<=0)
    throw Error('Laufzeit, Zinsbindung, Betrag und Zinssätze prüfen.');
  let balance=cents(l.amount),rate=l.rate,payment=annuity(balance,rate,n);
  const rows=[];
  for(let m=1;m<=n&&balance>0;m++){
   if(m===l.fixed*12+1){
    rate=l.next+shock;
    payment=annuity(balance,rate,n-m+1);
   }
   const interest=Math.round(balance*rate/1200);
   const principal=m===n?balance:Math.min(balance,Math.max(0,payment-interest));
   const extra=Math.min(balance-principal,(m%12===0?cents(l.extra):0)+(m===l.month?cents(l.special):0));
   balance-=principal+extra;
   rows.push({m,rate,interest:money(interest),principal:money(principal),extra:money(extra),balance:money(balance),payment:money(interest+principal+extra)});
  }
  return rows;
 }
 function calculate(p){
  if(!p.loans.length||p.loans.length>8||!Number.isInteger(p.years)||p.years<1||p.years>50||
    !Number.isInteger(p.start)||p.start<1900||p.start>2200||p.price<=0||
    p.vacancy>100||p.growth>20||![p.price,p.fees,p.repair,p.rent,p.costs,p.reserve,p.vacancy,p.growth].every(x=>Number.isFinite(x)&&x>=0&&x<=1e9))
    throw Error("Objektdaten und Zeitraum prüfen.");
  const months=p.loans.map(l=>schedule(l)),stress=p.loans.map(l=>schedule(l,2));
  const years=[];
  for(let y=0;y<p.years;y++){
   const year={year:p.start+y,interest:0,principal:0,extra:0,debt:0,stress:0};
   for(let j=0;j<months.length;j++){
    const end=12*(y+1);
    for(const row of months[j].slice(end-12,end)){
     for(const k of ['interest','principal','extra'])year[k]+=row[k];
    }
    year.debt+=months[j][end-1]?.balance||0;
    for(const row of stress[j].slice(end-12,end))year.stress+=row.payment;
   }
   year.costs=p.costs*12*(1+p.growth/100)**y;
   year.reserve=p.reserve*12;
   year.rent=p.rent*12*(1-p.vacancy/100);
   year.expenses=year.costs+year.reserve+year.interest+year.principal+year.extra;
   year.cash=year.rent-year.expenses;
   year.stress=year.rent*.8-year.costs*1.1-year.reserve-year.stress;
   year.yield=(year.rent-year.costs-year.reserve)*100/(p.price+p.fees+p.repair);
   for(const k of Object.keys(year))year[k]=money(cents(year[k]));
   years.push(year);
  }
  return {months,years,equity:money(cents(p.price+p.fees+p.repair-p.loans.reduce((a,l)=>a+l.amount,0)))};
 }
 return {initial,loan,calculate,schedule};
})();

"use strict";
const Reports=(()=>{
 const encode=s=>new TextEncoder().encode(s);
 const xml=s=>String(s).replace(/[\x00-\x1f]/g," ").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
 const le=(n,len=4)=>Array.from({length:len},(_,i)=>(n>>>(8*i))&255);
 const short=n=>le(n,2);
 function zip(entries){
  let offset=0,files=[],directory=[];
  for(const [path,text] of Object.entries(entries)){
   const data=encode(text),name=encode(path);
   let crc=-1;
   for(const x of data){crc^=x;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
   const fields=[...short(20),...short(0),...short(0),...short(0),...short(33),...le(~crc),...le(data.length),...le(data.length),...short(name.length),...short(0)];
   const header=new Uint8Array([...le(0x04034b50),...fields,...name]);
   files.push(header,data);
   directory.push(...le(0x02014b50),...short(20),...fields,...Array(10).fill(0),...le(offset),...name);
   offset+=header.length+data.length;
  }
  const count=Object.keys(entries).length;
  return new Blob([...files,new Uint8Array(directory),new Uint8Array([...le(0x06054b50),...le(0),...short(count),...short(count),...le(directory.length),...le(offset),...short(0)])],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
 }
 function excel(rows){
  const ns="http://schemas.openxmlformats.org/",rel=ns+"officeDocument/2006/relationships",ss=ns+"spreadsheetml/2006/main";
  const relation=(type,target)=>'<Relationships xmlns="'+ns+'package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+type+'" Target="'+target+'"/></Relationships>';
  const sheet=rows.map((r,i)=>'<row r="'+(i+1)+'">'+r.map(v=>typeof v==='number'&&Number.isFinite(v)?'<c><v>'+v+'</v></c>':'<c t="inlineStr"><is><t>'+xml(v)+'</t></is></c>').join('')+'</row>').join('');
  return zip({
   '[Content_Types].xml':'<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
   '_rels/.rels':relation('officeDocument','xl/workbook.xml'),
   'xl/workbook.xml':'<workbook xmlns="'+ss+'" xmlns:r="'+rel+'"><sheets><sheet name="ImmoKompass" sheetId="1" r:id="rId1"/></sheets></workbook>',
   'xl/_rels/workbook.xml.rels':relation('worksheet','worksheets/sheet1.xml'),
   'xl/worksheets/sheet1.xml':'<worksheet xmlns="'+ss+'"><cols><col min="1" max="1" width="36" customWidth="1"/><col min="2" max="20" width="22" customWidth="1"/></cols><sheetData>'+sheet+'</sheetData></worksheet>'
  });
 }
 // ASCII PDF structure with WinAnsi hex strings keeps text separate from operators.
 function pdf(rows,images=[]){
  const hex=s=>Array.from(s,c=>{const code=c.codePointAt(0);return (c==='€'?128:c==='–'?150:c==='·'?183:code>255?63:code).toString(16).padStart(2,'0')}).join('');
  const lines=rows.flatMap(row=>row.map(v=>typeof v==='number'?v.toLocaleString('de-DE',{maximumFractionDigits:2}):String(v)).join('  |  ').replace(/\s+/g,' ').match(/.{1,134}/gu)||[' ']);
  const objects=['','<< /Type /Catalog /Pages 2 0 R >>','','<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>'];
  const pages=[];
  for(let i=0;i<lines.length;i+=34){
   const id=objects.length;
   pages.push(id+' 0 R');
   const body='BT 0.06 0.27 0.21 rg /F 14 Tf 34 554 Td <'+hex('ImmoKompass   /   '+String(rows[0][0]).slice(0,55)+'   /   '+pages.length)+'> Tj /F 9 Tf 0 -12 Td 14 TL '+lines.slice(i,i+34).map(s=>'T* <'+hex(s)+'> Tj').join(' ')+' ET';
   objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F 3 0 R >> >> /Contents '+(id+1)+' 0 R >>','<< /Length '+body.length+' >>\nstream\n'+body+'\nendstream');
  }
  for(const image of images){
   const id=objects.length,bytes=atob(image.url.split(',')[1]);
   const encoded=Array.from(bytes,c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join('')+'>';
   const scale=Math.min(754/image.width,470/image.height),width=image.width*scale,height=image.height*scale;
   const body=`BT /F 12 Tf 44 550 Td <${hex(image.name.slice(0,100))}> Tj ET q ${width} 0 0 ${height} ${(842-width)/2} ${(530-height)/2} cm /Photo Do Q`;
   pages.push(id+' 0 R');
   objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F 3 0 R >> /XObject << /Photo ${id+2} 0 R >> >> /Contents ${id+1} 0 R >>`,`<< /Length ${body.length} >>\nstream\n${body}\nendstream`,`<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCIIHexDecode /DCTDecode] /Length ${encoded.length} >>\nstream\n${encoded}\nendstream`);
  }
  objects[2]='<< /Type /Pages /Kids [ '+pages.join(' ')+' ] /Count '+pages.length+' >>';
  let out='%PDF-1.4\n',xref='xref\n0 '+objects.length+'\n0000000000 65535 f \n';
  for(let i=1;i<objects.length;i++){
   xref+=String(out.length).padStart(10,'0')+' 00000 n \n';
   out+=i+' 0 obj\n'+objects[i]+'\nendobj\n';
  }
  return new Blob([out+xref+'trailer\n<< /Size '+objects.length+' /Root 1 0 R >>\nstartxref\n'+out.length+'\n%%EOF\n'],{type:'application/pdf'});
 }
 function download(blob,name){
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
 }
 return {excel,pdf,download};
})();

"use strict";
const Desk=(()=>{
 const el=$("#deskBody"),msg=$("#deskMessage");
 let account=null,workspace={},tab="plans",plan=Planning.initial(),result,series="interest",year=0,chosen="",current=-1;
 const money=x=>fmt(x,2);
 const status=text=>{msg.textContent=text;msg.hidden=!text};
 const button=(action,label,primary=false)=>`<button type="button" class="${primary?"primary":"secondary"}" data-action="${esc(action)}">${esc(label)}</button>`;
 const option=(value,label,selected)=>`<option value="${esc(value)}" ${value===selected?"selected":""}>${esc(label)}</option>`;
 const field=(title,key,value,min=0,max=1000000000,step=.01)=>`<label>${esc(title)}<input type="number" data-plan="${key}" value="${esc(value)}" min="${min}" max="${max}" step="${step}" required></label>`;
 const tabs={plans:"Finanzpläne",assets:"Objektakten",reports:"Berichte"};
 const categories={identity:"Identität",schufa:"SCHUFA",income:"Einkommen",bank:"Bankunterlagen",seller:"Verkäufer",finance:"Finanzierung"};
 const roles={customer:"Kunde",finance:"Finanzberatung",tax:"Steuerberatung",admin:"Administration"};
 const progress={invited:"Eingeladen",accepted:"Angenommen",review:"In Prüfung",missing:"Rückfrage",done:"Abgeschlossen",revoked:"Widerrufen"};
 const date=t=>new Date(Number(t)).toLocaleString("de-DE");
 let privatePanel=null;
 function show(next){
  tab=next;
  $("#deskTabs").innerHTML=Object.entries(tabs).map(([k,v])=>`<button type="button" data-action="tab:${k}" aria-pressed="${k===tab}">${v}</button>`).join("");
  $("#deskIdentity").textContent=account?account.login+" · "+roles[account.role]:"Lokales Beispiel · nicht angemeldet";
  if(tab==="plans")drawPlan();
  else if(tab==="assets")assets();
  else if(tab==="reports")reportPanel();
  else privatePanel?.render(tab);
 }
 function propertyPicker(){
  const rows=all().filter(o=>o.transaction==='buy'&&(saved.has(o.id)||compared.has(o.id)||searchRows().includes(o)&&matches(o)));
  return `<div class="desk-property-picker"><label>Immobilie aus deiner Suche oder Merkliste<select id="deskProperty"><option value="">Objekt auswählen</option>${rows.map(o=>option(o.id,o.title+' · '+fmt(o.price),plan.property?.id)).join('')}</select></label>${button("importProperty","Objekt übernehmen",true)}${plan.property?`<div class="desk-property-detail"><strong>${esc(plan.property.title)}</strong><small>${esc(plan.property.location)} · ${esc(plan.property.source)} · <a href="${esc(safeUrl(plan.property.url))}" target="_blank" rel="noopener noreferrer">Originalangebot</a></small><small>Rechenannahmen prüfen. Offene Miete und Kosten werden zunächst mit 0 modelliert. Darlehen entspricht zunächst dem Kaufpreis.</small></div>`:'<small>Wähle ein Kaufobjekt, um die Daten und Berichte daran auszurichten.</small>'}</div>`;
 }
 function fromProperty(o){
  if(!o||o.transaction!=='buy')return;
  const p=Planning.initial(),price=o.price??0;
  plan={...p,name:o.title.slice(0,70),price,fees:price*((STATES[o.state]??0)+2+(o.commission??0))/100,repair:0,rent:o.actualRent??o.estimatedRent??0,costs:o.fee??0,reserve:0,loans:[{...Planning.loan(),amount:price}],property:{id:o.id,title:o.title,location:[o.zip,o.city,o.district].filter(Boolean).join(' '),source:o.source,url:o.url,price:o.price??null,area:o.area??null,rooms:o.rooms??null,fee:o.fee??null,commission:o.commission??null}};
  chosen=o.id;current=-1;year=0;show('plans');
 }
 function propertyRows(){const o=plan.property;return o?[["Objekt",o.title],["Lage",o.location],["Quelle",o.source],["Originalangebot",o.url],["Angebotspreis",o.price??"Offen"],["Fläche m²",o.area??"Offen"],["Zimmer",o.rooms??"Offen"],["Hausgeld",o.fee??"Offen"],["Courtage %",o.commission??"Offen"]]:[];}
 function drawPlan(){
  const p=plan;
  el.innerHTML=`<div class="ik-two"><section class="panel"><div class="ik-title"><h2>Mein Finanzplan</h2>${button("new","Neu")}</div>
   ${propertyPicker()}<div class="ik-row">${(workspace.plans||[]).map((v,i)=>button("load:"+i,v.name,i===current)).join("")}</div>
   <form id="planForm"><label>Planname<input id="planName" maxlength="70" required value="${esc(p.name)}"></label>
   <div class="ik-grid">${field("Startjahr","start",p.start,1900,2200,1)}${field("Analysejahre","years",p.years,1,50,1)}
   ${field("Kaufpreis €","price",p.price,1)}${field("Kaufnebenkosten €","fees",p.fees)}${field("Modernisierung €","repair",p.repair)}${field("Kaltmiete €/Monat","rent",p.rent)}
   ${field("Eigentümerkosten €/Monat","costs",p.costs)}${field("Rücklage €/Monat","reserve",p.reserve)}
   ${field("Leerstand %","vacancy",p.vacancy,0,100)}${field("Kostenanstieg % p. a.","growth",p.growth,0,20)}</div>
   <p class="inline-note">Eigentümerkosten inklusive nicht umgelegtem Hausgeld und Versicherung, ohne separate Rücklage.</p>
   ${p.loans.map((l,i)=>`<fieldset><legend>Darlehen ${i+1}</legend><div class="ik-grid">
   ${field("Kredit €",i+".amount",l.amount,1)}${field("Sollzins % p. a.",i+".rate",l.rate,0,30)}
   ${field("Laufzeit Jahre",i+".term",l.term,1,50,1)}${field("Zinsbindung Jahre",i+".fixed",l.fixed,1,l.term,1)}
   ${field("Anschlusszins %",i+".next",l.next,0,30)}${field("Jeden Dezember €",i+".extra",l.extra)}
   ${field("Einmalig zusätzlich €",i+".special",l.special)}${field("Im Kreditmonat",i+".month",l.month,1,600,1)}</div>
   ${p.loans.length>1?button("drop:"+i,"Darlehen entfernen"):""}</fieldset>`).join("")}
   <div class="ik-row">${p.loans.length<8?button("loan","+ Darlehen"):""}<button type="submit" class="primary">Berechnen</button>${button("savePlan",account?"Plan speichern":"Für Sitzung merken")}</div></form></section>
   <section><div class="panel" id="planResult"></div><div class="panel"><h3>Annahmen & Grenzen</h3><p>Alle Konditionen sind Modellannahmen. Es wurden keine Zinsen oder Zusagen durch eine Bank bestätigt. Start im Januar, monatliche Annuität, Sonderzahlungen nach der Rate. Bei Ablauf der Bindung wird die Rate für die Restlaufzeit neu berechnet.</p>
   <p>Stressfall ab Anschlussfinanzierung mit zwei Prozentpunkten mehr Zins. Im gesamten Zeitraum 20 % weniger Mietertrag und 10 % höhere laufende Kosten. Vor Steuern, ohne Wertsteigerung.</p></div></section></div>`;
  $("#planForm").onsubmit=e=>{e.preventDefault();recalculate()};
  $("#planForm").oninput=e=>{
   const input=e.target;
   if(input.dataset.plan?.endsWith(".term")&&input.validity.valid){
    const index=input.dataset.plan.split(".")[0];
    const fixed=$('[data-plan="'+index+'.fixed"]');
    fixed.max=input.value;
    if(fixed.valueAsNumber>input.valueAsNumber)fixed.value=input.value;
   }
   recalculate(false);
  };
  recalculate();
 }
 function readPlan(){
  if(!$("#planForm"))return;
  plan.name=$("#planName").value.trim();
  for(const input of $$("[data-plan]")){
   const [key,sub]=input.dataset.plan.split(".");
   if(sub)plan.loans[key][sub]=input.valueAsNumber;
   else plan[key]=input.valueAsNumber;
  }
 }
 function recalculate(interactive=true){
  const form=$("#planForm");
  if(!(interactive?form.reportValidity():form.checkValidity())){
   result=null;$("#planResult").textContent="Bitte gültige Werte eingeben.";return false;
  }
  readPlan();
  try{
   result=Planning.calculate(plan);
   year=Math.min(year,result.years.length-1);
   summary();return true;
  }catch(e){result=null;$("#planResult").textContent=e.message;return false}
 }
 const charts={interest:["Zins und Tilgung","interest","principal","extra"],debt:["Restschuld","debt"],expenses:["Ausgaben","costs","reserve","interest","principal","extra"],yield:["Objektrendite","yield"],stress:["Cashflow & Risiko","cash","stress"]};
 const names={interest:"Zins",principal:"Tilgung",extra:"Sondertilgung",debt:"Restschuld",costs:"Betrieb",reserve:"Rücklage",yield:"Rendite",cash:"Basis",stress:"Stress"};
 function summary(){
  const y=result.years[year],fields=charts[series].slice(1);
  const max=Math.max(1,...result.years.flatMap(t=>fields.map(k=>Math.abs(t[k]))));
  const unit=v=>series==="yield"?num(v,2)+" %":fmt(v);
  const bars=result.years.map((t,i)=>`<button type="button" data-action="year:${i}" aria-label="${t.year} · ${fields.map(k=>names[k]+" "+unit(t[k])).join(", ")}" aria-pressed="${year===i}" title="${t.year} · ${fields.map(k=>unit(t[k])).join(" / ")}">${fields.map((k,j)=>`<i class="c${j} ${t[k]<0?"loss":""}" style="height:${Math.abs(t[k])/max*49}%"></i>`).join("")}</button>`).join("");
  $("#planResult").innerHTML=`<p class="eyebrow">Jahresblick · ${y.year}</p><div class="calc-kpi"><small>Cashflow vor Steuern</small><strong>${money(y.cash)}</strong><small>Stressfall ${money(y.stress)}</small></div>
  <div class="detail-grid">${metric(result.equity<0?"Überfinanzierung":"Eigenmittel bei Kauf",money(Math.abs(result.equity)),result.equity<0)}${metric("Restschuld Jahresende",money(y.debt))}${metric("Ausgaben inkl. Kredit",money(y.expenses))}${metric("Rendite vor Kredit¹",unitPercent(y.yield))}</div>
  <label>Diagramm<select id="chartKind">${Object.entries(charts).map(([k,v])=>option(k,v[0],series)).join("")}</select></label>
  <div class="ik-chart">${bars}</div><div class="ik-title"><small>${plan.start}</small><small>Jahr auswählen</small><small>${result.years.at(-1).year}</small></div>
  <div class="ik-key">${fields.map((k,j)=>`<span><i class="c${j}"></i>${names[k]} · ${unit(y[k])}</span>`).join("")}</div>
  <label>Jahr<select id="planYear">${result.years.map((v,i)=>option(i,v.year,year)).join("")}</select></label>
  <p class="inline-note">¹ Jahresmiete abzüglich Leerstand, Betrieb und Rücklage geteilt durch Kaufpreis, Nebenkosten und Modernisierung.</p>
  ${result.months.map((rows,i)=>`<details><summary>Darlehen ${i+1} · ${y.year} · Monatsplan</summary>${table([["Monat","Zins %","Zinsen","Tilgung","Extra","Rate inkl. Extra","Restschuld"],...rows.slice(year*12,year*12+12).map(r=>[r.m,num(r.rate,2),...[r.interest,r.principal,r.extra,r.payment,r.balance].map(money)])])}</details>`).join("")}
  ${button("tab:reports","Berichte öffnen")}`;
  $("#chartKind").onchange=e=>{series=e.target.value;summary()};
  $("#planYear").onchange=e=>{year=Number(e.target.value);summary()};
 }
 const unitPercent=v=>num(v,2)+" %";
 function table(rows){
  return '<div class="ik-table" tabindex="0"><table>'+rows.map((r,i)=>"<tr>"+r.map(v=>i?"<td>"+esc(v)+"</td>":"<th>"+esc(v)+"</th>").join("")+"</tr>").join("")+"</table></div>";
 }
 const requirements=o=>o.transaction==="business"?["Jahresabschlüsse","BWA","Verträge und Verbindlichkeiten"]:o.transaction==="rent"?["Mietvertragsentwurf","Nebenkostenabrechnung","Energieausweis"]:["Grundbuchauszug","Flurkarte","Energieausweis","Grundriss und Wohnflächenberechnung","Baugenehmigung","Sanierungsnachweise",...(o.type==="Wohnung"?["Teilungserklärung","WEG-Protokolle","Wirtschaftsplan und Rücklagen"]:[])];
 function review(o){
  const record=workspace.files?.[o.id]||{};
  const missing=requirements(o).filter(x=>!record.received?.includes(x));
  const flags=[...o.cons,...(o.price==null?["Preis offen"]:[]),...(o.archived?["Archiviert"]:[]),...(["F","G","H"].includes(o.energy)?["Energetische Sanierung prüfen"]:[])];
  return {record,missing,flags};
 }
 function assets(){
  const list=all().filter(o=>saved.has(o.id)||workspace.files?.[o.id]);
  const o=list.find(v=>v.id===chosen)||list[0];
  if(!o){el.innerHTML='<section class="panel"><h2>Objektakten</h2><p>Merke ein Objekt mit dem Herzsymbol in der Suche.</p><button class="primary" data-view="search">Zur Suche</button></section>';return}
  chosen=o.id;
  const {record,missing,flags}=review(o);
  el.innerHTML=`<div class="ik-two"><section class="panel"><h2>Sammlungen</h2>${list.sort((a,b)=>(workspace.files?.[a.id]?.group||"").localeCompare(workspace.files?.[b.id]?.group||"")).map(v=>`<div class="ik-object"><small>${esc(workspace.files?.[v.id]?.group||"Unsortiert")} · ${esc(v.city)}</small>${button("choose:"+v.id,v.title,v.id===chosen)}</div>`).join("")}
   </section><section class="panel"><p class="eyebrow">${esc(o.city)} · ${fmt(o.price)}</p><h2>${esc(o.title)}</h2>
   <label>Sammlung<input id="groupName" maxlength="64" value="${esc(record.group||"")}"></label>
   <label>Private Notiz<textarea maxlength="3000" id="privateNote">${esc(record.note||"")}</textarea></label>
   <h3>Unterlagen · ${missing.length} offen</h3><p>Haken bedeutet erhalten, keine Echtheitsprüfung.</p>
   ${requirements(o).map(v=>`<label class="ik-check"><input type="checkbox" name="received" value="${esc(v)}" ${missing.includes(v)?"":"checked"}>${esc(v)}</label>`).join("")}
   <h3>Risiken prüfen</h3>${flags.map(t=>point(t,true)).join("")}
   <div class="ik-row">${button("saveFile","Akte speichern",true)}${o.transaction==="buy"?button("planProperty","Finanzplan erstellen"):""}${button("value","Bewertung") }${button("link","Originallink kopieren")}</div>
   <details><summary>Anonyme Zusammenfassung</summary><p id="publicText">${esc(publicText(o))}</p><label class="ik-check"><input type="checkbox" id="approved">Ich gebe genau diesen Text für den Export frei.</label>${button("summary","Text lokal exportieren")}</details></section></div>`;
 }
 function publicText(o){
  const type=Object.values(types).flat().includes(o.type)?o.type:"Immobilie";
  return ["Deutschland",modes[o.category],type,o.area>0?Math.floor(o.area/50)*50+" bis unter "+(Math.floor(o.area/50)+1)*50+" m²":"Fläche offen","Angebotsdaten ohne Verfügbarkeitsgarantie"].join(" · ");
 }
 function report(kind){
  const header=[["Modellannahmen · EUR · keine bestätigten Bankkonditionen"],...propertyRows()];
  if(kind==="comparison")return [["Objektvergleich"],["Objekt","Ort","Angebot","Preis","Fläche m²","Hausgeld","Original"],...all().filter(o=>compared.size?compared.has(o.id):o.id===plan.property?.id).map(o=>[o.title,o.city,label(o),o.price??"Offen",o.area??"Offen",o.fee??"Offen",safeUrl(o.url)])];
  if(kind==="risk")return [["Prüfung und Risiken"],["Objekt","Kategorie","Prüfpunkt"],...all().filter(o=>saved.has(o.id)||workspace.files?.[o.id]||o.id===plan.property?.id).flatMap(o=>{
   const {missing,flags}=review(o);
   return [[o.title,"Unterlagen offen",missing.length],...missing.map(v=>[o.title,"Fehlt",v]),...flags.map(v=>[o.title,"Risiko",v])];
  })];
  const r=Planning.calculate(plan);
  if(kind==="tax"){
   const y=r.years[year]||r.years[0];
   return [["Jahresübersicht für Steuerberatung",plan.name,y.year],...header,["Planwerte, keine Steuererklärung. Belege und Abzugsfähigkeit gesondert prüfen."],
    ["Miete nach Leerstand",y.rent],["Betriebskosten",y.costs],["Rücklage",y.reserve],["Zinsen",y.interest],["Tilgung",y.principal],["Sondertilgung",y.extra],["Cashflow",y.cash],["Restschuld",y.debt],
    ["Kredit","Monat","Zinsen","Tilgung","Sonderzahlung"],...r.months.flatMap((rows,i)=>rows.slice(year*12,year*12+12).map(v=>[i+1,v.m,v.interest,v.principal,v.extra]))];
  }
  return [["Finanzierung",plan.name],...header,["Kaufpreis","Nebenkosten","Arbeiten","Eigenmittel"],[plan.price,plan.fees,plan.repair,r.equity],
   ["Darlehen","Betrag","Zins %","Jahre","Bindung","Folgezins %","Extra p.a.","Einmal","Monat"],...plan.loans.map((l,i)=>[i+1,l.amount,l.rate,l.term,l.fixed,l.next,l.extra,l.special,l.month]),
   ["Jahr","Miete","Kosten","Rücklage","Zins","Tilgung","Extra","Rest","Cashflow","Stress","Rendite %"],...r.years.map(y=>[y.year,y.rent,y.costs,y.reserve,y.interest,y.principal,y.extra,y.debt,y.cash,y.stress,y.yield]),
   ["Darlehen","Monat","Zins %","Zinsen","Tilgung","Extra","Gesamt","Restschuld"],...r.months.flatMap((rows,i)=>rows.map(m=>[i+1,m.m,m.rate,m.interest,m.principal,m.extra,m.payment,m.balance]))];
 }
 function reportPanel(){
  el.innerHTML=`<section class="panel"><h2>Berichte</h2><p>Aktiver Plan · ${esc(plan.name)} · Jahr ${plan.start+year}. Unverschlüsselte Exporte nur auf geschütztem Storage speichern.</p>${plan.property?`<div class="desk-property-detail"><strong>${esc(plan.property.title)}</strong><small>${esc(plan.property.location)} · ${esc(plan.property.source)}</small></div>`:""}${Object.entries({finance:"Finanzierung und Tilgungspläne",comparison:"Objektvergleich",risk:"Dokumente und Risiken",tax:"Jahresprüfung Steuerberatung"}).map(([k,v])=>`<div class="ik-object ik-title"><strong>${v}</strong><div class="ik-row">${button("pdf:"+k,"PDF")}${button("excel:"+k,"Excel")}</div></div>`).join("")}</section>`;
 }
 async function store(){
  if(account)await privatePanel.save();
  status(account?"Im Konto gespeichert.":"Nur in dieser Sitzung. Zur dauerhaften Speicherung mit einem lokalen Konto anmelden.");
 }
 async function action(a,arg){
  status("");
  if(a==="tab"){if(tab==="plans"&&["reports"].includes(arg)&&!recalculate())return;show(arg);return}
  if(a==="importProperty"){const o=byId($("#deskProperty").value);if(!o)throw Error("Bitte eine Immobilie auswählen.");fromProperty(o);return}
  if(a==="planProperty"){fromProperty(byId(chosen));return}
  if(a==="year"){year=Number(arg);summary();return}
  if(a==="loan"||a==="drop"){
   readPlan();
   if(a==="loan")plan.loans.push(Planning.loan());else plan.loans.splice(Number(arg),1);
   drawPlan();return;
  }
  if(a==="load"||a==="new"){
   current=a==="new"?-1:Number(arg);
   plan=current<0?Planning.initial():structuredClone(workspace.plans[current]);year=0;drawPlan();return;
  }
  if(a==="savePlan"){
   if(!recalculate())return;
   workspace.plans??=[];
   if(current<0)current=workspace.plans.length;
   workspace.plans[current]=structuredClone(plan);
   await store();drawPlan();return;
  }
  if(a==="choose"){chosen=arg;assets();return}
  const o=byId(chosen);
  if(a==="saveFile"){
   workspace.files??={};
   workspace.files[o.id]={group:$("#groupName").value,note:$("#privateNote").value,received:$$('[name="received"]:checked').map(i=>i.value)};
   await store();assets();return;
  }
  if(a==="value"){
   setView("valuation");$("#valueCity").value=o.zip;$("#valueCity").dispatchEvent(new Event("input"));
   $("#valueArea").value=o.area||"";$("#valuePrice").value=o.transaction==="buy"?o.price||"":"";
   $("#valueType").value=o.type;regionalMarket();return;
  }
  if(a==="link"){await navigator.clipboard.writeText(safeUrl(o.url));status("Originallink kopiert.");return}
  if(a==="summary"){
   if(!$("#approved").checked)throw Error("Text zuerst ausdrücklich freigeben.");
   Reports.download(new Blob([publicText(o)],{type:"text/plain"}),"ImmoKompass-Kurzprofil.txt");
   $("#approved").checked=false;return;
  }
  if(a==="excel"||a==="pdf"){
   const rows=report(arg);
   if(rows.length<=2)throw Error("Bitte zuerst Objekte auswählen.");
   Reports.download(Reports[a](rows),"ImmoKompass-"+arg+"."+(a==="excel"?"xlsx":"pdf"));return;
  }
  await privatePanel?.action(a,arg);
 }
 $("#deskPage").addEventListener("click",e=>{
  const btn=e.target.closest("[data-action]");if(!btn)return;
  action(...btn.dataset.action.split(/:(.*)/)).catch(err=>status(err.message));
 });
 const open=()=>show(tab);
 return {open,fromProperty,attach(panel){privatePanel=panel;Object.assign(tabs,{profile:"Konto",vault:"Tresor",access:"Freigaben"})},
  session(data){account=data;workspace=data?.workspace||{};if(data?.role==="admin")tabs.management="Administration";else if(["finance","tax"].includes(data?.role))tabs.management="Meine Kunden";else delete tabs.management;if(data)tabs.notifications="Nachrichten";else delete tabs.notifications;current=workspace.plans?.length?0:-1;plan=current<0?Planning.initial():structuredClone(workspace.plans[0]);year=0;chosen="";result=null},
  context:()=>({account,workspace,el,show,status,button,roles,categories,option,progress,date,table,tab})};
})();
