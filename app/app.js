"use strict";
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const fmt=(v,d=0)=>v==null||!Number.isFinite(Number(v))?"Offen":new Intl.NumberFormat("de-DE",{style:"currency",currency:"EUR",minimumFractionDigits:d,maximumFractionDigits:d}).format(Number(v));
const num=(v,d=1)=>v==null?"—":new Intl.NumberFormat("de-DE",{maximumFractionDigits:d}).format(v);
const esc=v=>String(v??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const safeUrl=v=>{try{const u=new URL(v);return ["https:","http:"].includes(u.protocol)?u.href:"#"}catch{return "#"}};
const read=(k,fallback)=>{try{return JSON.parse(localStorage.getItem("immokompass:"+k))??fallback}catch{return fallback}};
const save=(k,v)=>{try{localStorage.setItem("immokompass:"+k,JSON.stringify(v))}catch{toast("Lokaler Speicher ist nicht verfügbar.")}};
let inventory=LISTINGS, saved=new Set(read("saved",[])), compared=new Set(read("compare",[])), checks=read("checks",{}), mode="buy", view="search", selectedDetail=null;
let filters={location:"",type:"",budget:"",transaction:"",rooms:"",area:"",fee:"",energy:"",noCommission:false,knownPrice:false,excludeArchived:true,sort:"relevance"};
const modes={buy:"Kaufen",rent:"Mieten",commercial:"Gewerbe",business:"Unternehmen"};
const types={buy:["Haus","Wohnung","Mehrfamilienhaus","Grundstück"],rent:["Haus","Wohnung"],commercial:["Ladenfläche","Büro","Gastronomie","Lager / Halle"],business:["Gastronomie","Unternehmensnachfolge"]};
const all=()=>inventory.filter(o=>o&&o.id);
const byId=id=>all().find(o=>o.id===id);
const label=o=>o.transaction==="rent"?(o.category==="commercial"?"Gewerbemiete":"Miete"):o.transaction==="business"?"Betriebsübernahme":o.category==="commercial"?"Gewerbekauf":"Kauf";
const rate=(p,z=4.99,t=2)=>Number(p)*(z+t)/1200;
const tax=o=>STATES[o.state]??null;
const cost=o=>o.price!=null&&tax(o)!=null&&o.commission!=null?o.price*(1+(tax(o)+2+o.commission)/100):null;
const getMonth=o=>o.transaction==="buy"&&o.price!=null?rate(o.price)+(o.fee??0):o.transaction==="rent"?(o.warm??o.price):null;
const normalize=v=>String(v??"").toLocaleLowerCase("de").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/ß/g,"ss").trim();
const titleStatus=o=>o.archived?"Archiviert":o.status.includes("prüfen")?"Verfügbarkeit prüfen":"Laut Anbieter";
const priceLabel=o=>o.transaction==="rent"?" / Monat":o.transaction==="business"?"":"";
function toast(message){const el=$("#toast");el.textContent=message;el.classList.add("visible");clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove("visible"),3000)}
function updateCounts(){
 const ids=new Set(all().map(o=>o.id));saved=new Set([...saved].filter(id=>ids.has(id)));compared=new Set([...compared].filter(id=>ids.has(id)));
 $("#savedCount").textContent=saved.size;$("#compareCount").textContent=compared.size;$("#dockTitle").textContent=compared.size+" im Vergleich";
 $("#compareDock").classList.toggle("hidden",compared.size===0||view==="compare");
}
function syncMode(){
 $$(".category").forEach(b=>{b.classList.toggle("active",b.dataset.mode===mode);b.setAttribute("aria-pressed",b.dataset.mode===mode)});
 $("#type").innerHTML='<option value="">Alle Objektarten</option>'+[...new Set([...types[mode],...all().filter(o=>o.category===mode&&o.type).map(o=>o.type)])].map(t=>'<option>'+esc(t)+'</option>').join("");
 $("#type").value=filters.type;
 $("#budgetLabel").textContent=mode==="rent"?"Kaltmiete bis / Monat":mode==="commercial"?"Preis bis (€)":mode==="business"?"Kaufpreis bis":"Kaufpreis bis";
 $("#transactionFilter").classList.toggle("hidden",mode!=="commercial");
 $("#roomsFilter").classList.toggle("hidden",mode==="commercial"||mode==="business");
 $("#feeFilter").classList.toggle("hidden",mode!=="buy"&&mode!=="commercial");
 $("#energyFilter").classList.toggle("hidden",mode==="business");
 if(mode!=="commercial") $("#transaction").value="";
 if(mode==="commercial"||mode==="business") $("#rooms").value="";
 if(mode!=="buy"&&mode!=="commercial") $("#fee").value="";
 if(mode==="business") $("#energy").value="";
}
function readFilters(){
 filters={location:$("#location").value.trim(),type:$("#type").value,budget:$("#budget").value,transaction:$("#transaction").value,rooms:$("#rooms").value,area:$("#area").value,fee:$("#fee").value,energy:$("#energy").value,noCommission:$("#noCommission").checked,knownPrice:$("#knownPrice").checked,excludeArchived:$("#excludeArchived").checked,sort:$("#sort").value};
}
function matches(o){
 if(o.category!==mode)return false;
 const f=filters,hay=normalize([o.city,o.zip,o.district,o.state,REGIONS[o.city]?.area].join(" "));
 if(f.location&&!normalize(f.location).split(/[\s,]+/).every(t=>/^\d+$/.test(t)?String(o.zip).startsWith(t):hay.includes(t)))return false;
 if(f.type&&f.type!==o.type)return false;if(f.transaction&&f.transaction!==o.transaction)return false;
 if(f.budget!==""&&(o.price==null||o.price>Number(f.budget)))return false;
 if(f.rooms!==""&&(o.rooms==null||o.rooms<Number(f.rooms)))return false;
 if(f.area!==""&&(o.area==null||o.area<Number(f.area)))return false;
 if(f.fee!==""&&(o.fee==null||o.fee>Number(f.fee)))return false;
 if(f.noCommission&&o.commission!==0)return false;if(f.knownPrice&&o.price==null)return false;if(f.excludeArchived&&o.archived)return false;
 if(f.energy){const groups={good:["A+","A","B","C"],medium:["D","E"],low:["F","G","H"]};if(!groups[f.energy].includes(o.energy))return false}
 return true;
}
function sorted(items){
 const arr=[...items];const val=(o,key)=>key==="monthly"?getMonth(o):o[key];
 const order=(key,desc=false)=> (a,b)=>{const x=val(a,key),y=val(b,key);if(x==null&&y==null)return 0;if(x==null)return 1;if(y==null)return -1;return desc?y-x:x-y};
 if(filters.sort==="priceAsc")arr.sort(order("price"));if(filters.sort==="priceDesc")arr.sort(order("price",true));if(filters.sort==="area")arr.sort(order("area",true));if(filters.sort==="monthly")arr.sort(order("monthly"));
 return arr;
}
function badge(t,cls=""){return '<span class="tag '+cls+'">'+esc(t)+'</span>'}
function point(t,negative=false){return '<div class="point '+(negative?'negative':'')+'"><i aria-hidden="true">'+(negative?'!':'✓')+'</i><span>'+esc(t)+'</span></div>'}
function metric(name,value,warn=false){return '<div class="metric '+(warn?'warn':'')+'"><small>'+esc(name)+'</small><strong>'+esc(value)+'</strong></div>'}
function costMetrics(o){
 if(o.transaction==="buy"){return metric("Modell-Kreditrate / Monat",o.price!=null?fmt(rate(o.price)):"Offen")+metric(o.fee!=null?"Hausgeld / Monat":"Hausgeld / Betrieb",o.fee!=null?fmt(o.fee):"Offen",o.fee>450)}
 if(o.transaction==="rent"){return metric(o.category==="commercial"?"Nettomiete / Monat":"Warmmiete / Monat",o.category==="commercial"?fmt(o.price):fmt(o.warm))+metric(o.deposit!=null?"Kaution":"Nebenkosten / Heizung",o.deposit!=null?fmt(o.deposit):o.warm!=null&&o.price!=null?fmt(o.warm-o.price):"Offen")}
 return metric("Kaufpreis / Ablöse",fmt(o.price))+metric("Ertragsnachweis","Offen",true)
}
function card(o){
 const unit=o.price!=null&&o.area>0?fmt(o.price/o.area,o.transaction==="rent"?2:0)+"/m²":"";
 const status=titleStatus(o),active=saved.has(o.id),compare=compared.has(o.id);
 return '<article class="property-card" data-id="'+esc(o.id)+'"><div class="card-head"><div class="tag-row">'+badge(label(o),"green")+badge(o.type)+badge(status,o.archived||status.includes("prüfen")?"warn":"")+'</div><button class="save-icon '+(active?"on":"")+'" type="button" aria-pressed="'+active+'" data-save="'+esc(o.id)+'" aria-label="'+(active?"Aus Merkliste entfernen":"In Merkliste speichern")+'">'+(active?"♥":"♡")+'</button></div><p class="card-location"><span class="pin" aria-hidden="true">⌖</span>'+esc(o.zip+" "+o.city+(o.district?" · "+o.district:""))+'</p><h3><a class="listing-title" target="_blank" rel="noopener noreferrer" href="'+esc(safeUrl(o.url))+'">'+esc(o.title)+'</a></h3><div class="price-row"><div class="price">'+(o.price==null?"Preis auf Anfrage":fmt(o.price))+'<small>'+esc(priceLabel(o))+'</small></div><div class="per-unit">'+esc(unit)+'</div></div><div class="specs">'+(o.area!=null?'<span>▧ <strong>'+num(o.area,2)+' m²</strong></span>':'<span>Fläche offen</span>')+(o.rooms!=null?'<span>⌑ <strong>'+num(o.rooms)+' Zi.</strong></span>':'')+(o.energy?'<span>▤ <strong>'+esc(o.energy)+'</strong></span>':'')+(o.commission===0?'<span><strong>Provisionsfrei</strong></span>':'')+'</div><div class="cost-strip">'+costMetrics(o)+'</div><div class="card-analysis">'+point(o.pros?.[0]??"Angaben vom Originalportal")+point(o.cons?.[0]??"Noch nicht geprüft",true)+'</div><div class="card-bottom"><div class="card-source"><span>'+esc(o.source)+' · '+esc(o.updatedAt??"Datum offen")+'</span><a target="_blank" rel="noopener noreferrer" href="'+esc(safeUrl(o.url))+'">Original ansehen</a></div><div class="card-actions"><a class="primary" target="_blank" rel="noopener noreferrer" href="'+esc(safeUrl(o.url))+'">Originalanzeige öffnen</a><button class="secondary" data-detail="'+esc(o.id)+'">Kosten & Risiken</button><button class="secondary '+(compare?"selected":"")+'" data-compare="'+esc(o.id)+'" aria-pressed="'+compare+'">'+(compare?"✓ Ausgewählt":"+ Vergleich")+'</button></div></div></article>'
}
function renderPortals(){
 const region=filters.location||"Deutschland",type=filters.type||({buy:"Haus Wohnung",rent:"Wohnung Haus",commercial:"Gewerbe Laden Büro",business:"Unternehmensnachfolge Betrieb"})[mode],action=mode==="buy"?"kaufen":mode==="rent"?"mieten":mode==="commercial"?(filters.transaction==="buy"?"kaufen":filters.transaction==="rent"?"mieten":"kaufen mieten"):"kaufen";
 const terms=[region,type,action,filters.rooms&&filters.rooms+" Zimmer",filters.budget&&"bis "+filters.budget+" Euro"].filter(Boolean).join(" ");
 const portals=mode==="business"?[["nexxt-change","nexxt-change.org","Unternehmensnachfolge"],["DUB","dub.de","Unternehmen kaufen"],["Kleinanzeigen","kleinanzeigen.de","Geschäftsangebote"]]:[["ImmoScout24","immobilienscout24.de","Immobilienportal"],["immowelt","immowelt.de","Immobiliensuche"],["Kleinanzeigen","kleinanzeigen.de","Private und gewerbliche Angebote"]];
 $("#portalText").dataset.terms=terms;
 $("#portalText").textContent="Suchprofil zum Kopieren: "+terms+". Filter auf dem Zielportal erneut setzen.";
 $("#portalLinks").innerHTML=portals.map(([name,domain,desc])=>{
   const url=domain==="kleinanzeigen.de"
     ? "https://www.kleinanzeigen.de/s-"+encodeURIComponent([region,type,action].join("-").replace(/[^a-zA-Z0-9äöüÄÖÜß-]+/g,"-"))+"/k0"
     : "https://www."+domain+"/";
   return '<a class="portal-link" target="_blank" rel="noopener noreferrer" href="'+esc(url)+'"><strong>'+esc(name)+'</strong><small>'+esc(desc)+'</small><span class="link-button">'+(domain==="kleinanzeigen.de"?"Stichwortsuche":"Portal öffnen")+' ↗</span></a>';
 }).join("");
}
function renderResults(){
 readFilters();const items=sorted(all().filter(matches));const total=all().filter(o=>o.category===mode&&!o.archived).length;
 $("#resultsTitle").textContent=(mode==="commercial"?"Gewerbeimmobilien":mode==="business"?"Unternehmen finden":mode==="rent"?"Mietobjekte finden":"Immobilien zum Kauf")+(filters.location?" in "+filters.location:"");
 $("#resultsSubtitle").textContent=items.length+" passende "+(items.length===1?"Anzeige":"Anzeigen")+" in der recherchierten Auswahl · "+total+" "+(total===1?"Eintrag":"Einträge")+" in dieser Kategorie";
 $("#results").innerHTML=items.length?items.map(card).join(""):'<div class="empty"><h3>Dein Suchprofil ist bereit</h3><p>Die Demo enthält keine Inserate. Kopiere dein Suchprofil und öffne unten ein Portal.</p><button class="secondary" id="emptyReset">Filter zurücksetzen</button><button class="secondary" id="emptyPortals">Portalangebote suchen</button></div>';
 renderPortals();updateCounts();
}
function renderSaved(){const items=all().filter(o=>saved.has(o.id));$("#savedResults").innerHTML=items.length?items.map(card).join(""):'<div class="empty"><h3>Deine Merkliste ist leer</h3><p>Speichere interessante Angebote mit dem Herzsymbol.</p><button class="primary" data-view="search">Zur Suche</button></div>'}
function compareRows(items){
 const v=(o,key,format=esc)=>o[key]!=null?format(o[key]):"Offen";
 const costs=(o)=>o.transaction==="buy"?(cost(o)!=null?fmt(cost(o)):"Offen (Courtage/Steuer prüfen)"):o.transaction==="rent"?fmt(o.warm):"Nicht anwendbar";
 const rows=[
 ["Angebotsart",o=>esc(label(o))],["Ort",o=>esc(o.zip+" "+o.city)],["Preis",o=>esc(fmt(o.price)+priceLabel(o))],["Wohn-/Nutzfläche",o=>v(o,"area",n=>num(n,2)+" m²")],["Zimmer",o=>v(o,"rooms",n=>num(n))],["Hausgeld/Monat",o=>v(o,"fee",fmt)],["Käufercourtage",o=>v(o,"commission",n=>num(n,2)+" %")],["Kauf inkl. modellierter Nebenkosten / Warmmiete",o=>esc(costs(o))],["Kreditrate (4,99% + 2%) / Monat",o=>o.transaction==="buy"&&o.price!=null?esc(fmt(rate(o.price))):"Nicht anwendbar"],["Energie / Baujahr",o=>esc((o.energy??"Offen")+" / "+(o.year??"Offen"))],["Zustand",o=>esc(o.condition??"Offen")],["Vorteile",o=>o.pros.map(t=>point(t)).join("")],["Risiken",o=>o.cons.map(t=>point(t,true)).join("")],["Vermietung / Nutzung",o=>esc(o.rental)],["Sanierungs-/Prüfbedarf",o=>esc(o.repair)],["Langfristige Perspektive",o=>esc(o.value)],["Quelle",o=>'<a class="link-button" target="_blank" rel="noopener noreferrer" href="'+esc(safeUrl(o.url))+'">'+esc(o.source)+'</a>']
 ];
 return '<div class="compare-table-wrap"><table class="compare-table"><thead><tr><th>Merkmal</th>'+items.map(o=>'<th>'+esc(o.title)+'<strong>'+fmt(o.price)+esc(priceLabel(o))+'</strong><button class="text-btn" data-compare="'+esc(o.id)+'">Entfernen</button></th>').join("")+'</tr></thead><tbody>'+rows.map(([name,render])=>'<tr><td>'+esc(name)+'</td>'+items.map(o=>'<td>'+render(o)+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>'
}
function renderCompare(){const items=all().filter(o=>compared.has(o.id));$("#compareContent").innerHTML=items.length?'<div class="notice"><span class="notice-icon">i</span><div>Rate ist nur das Modell aus Zins + Anfangstilgung; laufende Betriebskosten und Sanierung sind nicht enthalten. Fehlende Angaben sind nicht null Euro.</div></div>'+compareRows(items):'<div class="empty"><h3>Noch keine Immobilien ausgewählt</h3><p>Wähle bei einem Angebot „+ Vergleich“ aus. Du kannst bis zu vier Objekte nebeneinander prüfen.</p><button class="primary" data-view="search">Zur Suche</button></div>'}
function setView(next,options={}){
 view=next;$(".compare-dock").classList.toggle("hidden",next==="compare"||!compared.size);
 $$(".view").forEach(el=>el.classList.toggle("hidden",el.id!==next+"Page"));$$(".nav-link").forEach(b=>b.classList.toggle("active",b.dataset.view===next));
 if(next==="saved")renderSaved();else if(next==="compare")renderCompare();else if(next==="calculator")renderMiniCalc(options.calcMode??"buy",options.property);else if(next==="valuation"){}else renderResults();
 updateCounts();if(!options.noScroll)window.scrollTo({top:0,behavior:"instant"});
}
function refresh(){if(view==="search")renderResults();if(view==="saved")renderSaved();if(view==="compare")renderCompare();if($("#detailDialog").open&&selectedDetail)renderDetail(byId(selectedDetail),true);updateCounts()}
function toggleSave(id){if(!byId(id))return;if(saved.has(id)){saved.delete(id);toast("Aus der Merkliste entfernt")}else{saved.add(id);toast("In der Merkliste gespeichert")}save("saved",[...saved]);refresh()}
function toggleCompare(id){if(!byId(id))return;if(compared.has(id))compared.delete(id);else{if(compared.size>=4){toast("Maximal vier Objekte vergleichen.");return}compared.add(id)}save("compare",[...compared]);refresh()}
function resetFilters(keepLocation=false){if(!keepLocation)$("#location").value="";$("#type").value="";$("#budget").value="";$("#rooms").value="";$("#area").value="";$("#fee").value="";$("#transaction").value="";$("#energy").value="";$("#noCommission").checked=false;$("#knownPrice").checked=false;$("#excludeArchived").checked=true;$("#sort").value="relevance";renderResults()}
function changeMode(next){if(!modes[next])return;mode=next;filters.type="";$("#budget").value="";$("#rooms").value="";$("#fee").value="";$("#transaction").value="";$("#energy").value="";$("#noCommission").checked=false;$("#area").value="";syncMode();renderResults()}
function checkList(o){
 const common=["Originalexposé, Preis, Verfügbarkeit und Adresse bestätigen","Grundriss, genehmigte Fläche und Zustand prüfen","Energieausweis, Heizung, laufende Kosten und Versicherung klären"];
 if(o.transaction==="business")return ["Verkaufsumfang: Anteile, einzelne Vermögenswerte, Immobilien?","Jahresabschlüsse, BWA, nachhaltigen Gewinn und Verbindlichkeiten prüfen","Kaufpreis, Inventar und Warenbestand separat bewerten","Personal, Lieferverträge, Konzession und Genehmigungen prüfen","Vermietervertrag, Zustimmung, Restlaufzeit und Verlängerungsoptionen prüfen","Steuer- und Rechtsberatung einholen"];
 if(o.category==="commercial")return [...common,"Zulässige Nutzung, Brandschutz, Schallschutz und Barrierefreiheit klären","Laufkundschaft, Einzugsgebiet, Anlieferung und Wettbewerb prüfen","Vertragslaufzeit, Umsatzsteuer, Makler, Kaution und Umbauangebote vergleichen","Unternehmensplan mit Break-even und Liquiditätspuffer kalkulieren"];
 if(o.transaction==="rent")return [...common,"Warmmiete, Strom, Stellplatz, Kaution und Nebenkostenabrechnung klären","Mietvertragslaufzeit, Index-/Staffelmiete und Kündigungsbedingungen lesen","Schimmel, Fenster, Geräusche und Übergabeprotokoll prüfen","Bewerbung direkt beim Originalanbieter einreichen"];
 return [...common,"Grundbuch, Baulasten, ggf. Denkmalschutz und Altlasten anfordern","Dach, Feuchte, Elektrik, Leitungen, Heizung und Statik prüfen","WEG: Wirtschaftsplan, Protokolle, Rücklagen und Sonderumlagen anfordern","Mietverträge, Kaltmieten, Leerstand sowie zulässige Nutzung prüfen","Schul- und Arbeitswege, Einkauf und Lärm vor Ort testen","Handwerkerangebote und verbindliche Finanzierung einholen"];
}
function evidence(o) {
 const labels={price:"Preis",area:"Fläche",rooms:"Zimmer",year:"Baujahr",energy:"Energieklasse",fee:"Hausgeld",commission:"Courtage"};
 const verified=Object.keys(labels).filter(k=>o[k]!=null && Array.isArray(o.verifiedFields) && o.verifiedFields.includes(k)).map(k=>labels[k]);
 const note=verified.length ? "Vom Datenlieferanten als geprüft markiert: "+verified.join(", ")+". Übrige Angaben laut Exposé." : "Angaben laut Exposé, nicht unabhängig bestätigt.";
 return '<p>'+esc(note)+' „Offen“ bedeutet, dass kein Wert vorliegt.</p>';
}
function renderDetail(o,keep=false){
 if(!o)return;selectedDetail=o.id;const oldScroll=$("#detailDialog").scrollTop;const loc=REGIONS[o.city]??{summary:"Die konkrete Objektlage und Mikrolage sind noch nicht bewertet. Infrastruktur, Fahrzeiten, Nachfrage und Umweltbelastungen selbst prüfen.",pros:["Potenzial hängt von konkreter Lage und Nachfrage ab"],cons:["Keine recherchierten Standortdaten vorhanden"],outlook:"Keine belastbare Wertprognose ohne Vergleichskäufe."};
 const buy=o.transaction==="buy",rent=o.transaction==="rent",biz=o.transaction==="business";
 let costBlock="";
 if(buy){const p=o.price,t=tax(o),notar=p!=null?p*.02:null,prov=p!=null&&o.commission!=null?p*o.commission/100:null,steuer=p!=null&&t!=null?p*t/100:null,base=p!=null&&notar!=null&&steuer!=null?p+notar+steuer:null;
 costBlock='<div class="detail-grid">'+metric("Kaufpreis",fmt(p))+metric("Grunderwerbsteuer "+(t!=null?num(t,1)+" %":""),fmt(steuer))+metric("Notar & Grundbuch (2 % Modell)",fmt(notar))+metric("Käufercourtage",fmt(prov))+metric("Kauf inkl. Nebenkosten"+(o.commission==null?" (ohne Courtage)":""),fmt(cost(o)??base))+metric("Kreditrate bei 4,99 % + 2 %",p!=null?fmt(rate(p)):"Offen")+metric("Hausgeld je Monat",fmt(o.fee),o.fee>450)+metric("Rate + bekanntes Hausgeld*",p!=null?fmt(rate(p)+(o.fee??0)):"Offen")+metric("Sanierung","Offen",true)+'</div><p class="inline-note">*Genannte Hausgeldwerte werden addiert; bei fehlendem Hausgeld wird nur die Rate gezeigt. Sonstige Betriebs-, Instandhaltungs-, Umzugs- und Sanierungskosten sind nicht enthalten. Finanzierung des Kaufpreises, Nebenkosten bar; keine Bankkonditionen. Notar/Grundbuch pauschal 2 %.</p><button class="primary" data-finance="'+esc(o.id)+'">Mit diesem Objekt rechnen</button>';
 }else if(rent){costBlock='<div class="detail-grid">'+metric(o.category==="commercial"?"Nettomiete":"Kaltmiete",fmt(o.price))+metric("Warmmiete",fmt(o.warm))+metric("Kaution",fmt(o.deposit))+metric("Optionaler Stellplatz",fmt(o.parking))+metric("Nebenkosten",o.warm!=null&&o.price!=null?fmt(o.warm-o.price):"Offen")+'</div><p class="inline-note">Mietkosten laut Anzeige. Strom, Stellplatz und weitere Vertragskosten können zusätzlich anfallen; Gewerbemieten ggf. zzgl. Umsatzsteuer.</p><button class="primary" data-mini-property="'+esc(o.id)+'" data-mini-mode="'+(o.category==="commercial"?"business":"rent")+'">Kostenmodell öffnen</button>'}
 else costBlock='<div class="detail-grid">'+metric("Kaufpreis / Ablöse",fmt(o.price))+metric("Jahresumsatz","Offen")+metric("Nachhaltiger Gewinn","Offen")+metric("Verbindlichkeiten","Offen")+metric("Mietvertrag","Prüfen")+metric("Bewertung","Offen")+'</div><p class="inline-note">Betriebsübernahme ist keine Grundstücksfinanzierung. Kaufpreis, Ertrag, Vermögenswerte, Verbindlichkeiten und Working Capital separat prüfen.</p><button class="primary" data-mini-property="'+esc(o.id)+'" data-mini-mode="business">Betriebsrechnung öffnen</button>';
 $("#detailContent").innerHTML='<div class="detail-top"><div class="detail-badges">'+badge(label(o),"green")+badge(o.type)+badge(titleStatus(o),o.archived?"warn":"")+'</div><h2>'+esc(o.title)+'</h2><p class="card-location"><span class="pin">⌖</span>'+esc(o.zip+" "+o.city+(o.district?" · "+o.district:""))+'</p><div class="price">'+fmt(o.price)+'<small>'+esc(priceLabel(o))+'</small></div><div class="detail-cta"><a class="primary" target="_blank" rel="noopener noreferrer" href="'+esc(safeUrl(o.url))+'">Originalexposé & Kontakt</a><button class="secondary" data-save="'+esc(o.id)+'">'+(saved.has(o.id)?"♥ Gemerkt":"♡ Merken")+'</button><button class="secondary" data-compare="'+esc(o.id)+'">'+(compared.has(o.id)?"✓ Im Vergleich":"+ Vergleichen")+'</button></div><div class="source-box"><strong>'+esc(o.status)+'</strong> · '+esc(o.source)+' · '+("Stand: "+esc(o.updatedAt??"Datum offen"))+'. Verfügbarkeit und Daten direkt beim Anbieter bestätigen. Bewerbungen und Dokumente ausschließlich dort einreichen.</div></div>'+
 '<section class="detail-section"><h3>Objektdaten</h3>'+evidence(o)+'<div class="detail-grid">'+metric("Fläche",o.area!=null?num(o.area,2)+" m²":"Offen")+metric("Zimmer",o.rooms!=null?num(o.rooms):"Offen")+metric("Grundstück",o.land!=null?num(o.land)+" m²":"Offen")+metric("Baujahr",o.year??"Offen")+metric("Energieklasse",o.energy??"Offen")+metric("Heizung",o.heating??"Offen")+'</div><p><strong>Zustand:</strong> '+esc(o.condition??"Offen")+'</p><p><strong>Verfügbar:</strong> '+esc(o.available??"Offen – beim Anbieter prüfen")+'</p></section>'+
 '<section class="detail-section"><h3>Vorteile und Risiken</h3><div class="split"><div class="analysis-box"><h4>Was spricht dafür?</h4>'+o.pros.map(t=>point(t)).join("")+'</div><div class="analysis-box"><h4>Was muss geprüft werden?</h4>'+o.cons.map(t=>point(t,true)).join("")+'</div></div></section>'+
 '<section class="detail-section"><h3>'+ (buy?"Kaufnebenkosten & Finanzierung":rent?"Monatliche Kosten & Mietvertrag":"Betriebsdaten & Wirtschaftlichkeit")+'</h3>'+costBlock+'</section>'+
 '<section class="detail-section"><h3>'+ (biz?"Übernahme und Betrieb":rent?"Miete und Vertragsbedingungen":"Sanierung, Vermietung & Airbnb")+'</h3><p><strong>Prüfbedarf:</strong> '+esc(o.repair)+'</p><p><strong>'+ (buy?"Mietpotenzial":biz?"Mietvertrag / Betrieb":"Mietkosten") +':</strong> '+esc(o.rental)+'</p>'+(buy&&o.category==="buy"?'<p><strong>Airbnb:</strong> Nur für eine zulässige, separate Einheit relevant. Genehmigung, WEG-Regeln, Gästebeiträge und Vergleichspreise prüfen. Basisszenario ohne Airbnb; im Finanzierungsrechner kann ein eigener Stresstest ergänzt werden.</p>':'')+'</section>'+
 '<section class="detail-section"><h3>Standortqualität · '+esc(o.city)+'</h3>'+localMarket(o)+'<p>'+esc(loc.summary)+'</p><div class="split"><div class="analysis-box"><h4>Standortchancen</h4>'+loc.pros.map(t=>point(t)).join("")+'</div><div class="analysis-box"><h4>Standortrisiken</h4>'+loc.cons.map(t=>point(t,true)).join("")+'</div></div><p><strong>Langfristig:</strong> '+esc(o.value)+' '+esc(loc.outlook)+'</p><a class="secondary" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(o.zip+" "+o.city+(o.district?" "+o.district:""))+'">Lage auf Karte prüfen</a> '+(loc.source?'<a class="link-button" target="_blank" rel="noopener noreferrer" href="'+esc(safeUrl(loc.source))+'">'+esc(loc.sourceName)+'</a>':'')+'</section>'+
 '<section class="detail-section"><h3>Besichtigungs- & Prüfcheckliste</h3><div class="checklist">'+checkList(o).map((t,i)=>'<label><input type="checkbox" data-check-id="'+esc(o.id)+'" data-check-index="'+i+'" '+(checks[o.id]?.includes(i)?"checked":"")+'><span>'+esc(t)+'</span></label>').join("")+'</div></section>'+
 '<section class="detail-section"><h3>Nächster Schritt</h3><p>Die Angaben sind ein Prüfrahmen, keine individuelle Kaufempfehlung oder Wertermittlung. Kontaktiere den Originalanbieter, bevor du Unterlagen, Geld oder persönliche Daten übermittelst.</p><a class="primary" target="_blank" rel="noopener noreferrer" href="'+esc(safeUrl(o.url))+'">Zum Originalanbieter</a>'+'</section>';
 if(keep)$("#detailDialog").scrollTop=oldScroll;
}
function openDetail(id){const o=byId(id);if(!o)return;renderDetail(o);$("#detailDialog").showModal();$("#detailDialog").scrollTop=0}
const defaultCalc={price:279000,state:"Schleswig-Holstein",commission:3.57,notary:2,equity:0,repair:20000,financeRepair:0,zins:4.99,tilgung:2,houseFee:251,other:150,income:0,friendWarm:0,friendCosts:200,vacancy:10,nightPrice:80,nights:0,airCosts:35,airFixed:100,household:0,existingRent:0,living:1800,otherDebt:0,reserve:300,availableCash:0};
let calc={...defaultCalc},calcMode="buy";
let rentCalc={cold:1380,utilities:300,extra:100,deposit:4140,moving:1500,net:0,increase:2};
let bizCalc={purchase:50000,fitout:20000,stock:10000,reserve:10000,rent:2500,other:1200,payroll:3500,debt:600,revenue:15000,variable:32,vat:0};
function varField(obj,k,label,step=1){return '<label><span>'+esc(label)+'</span><input type="number" min="0" step="'+step+'" data-mini-calc="'+k+'" value="'+esc(obj[k])+'"></label>'}
function renderMiniCalc(next,prop){
 calcMode=next;$$("[data-calc-mode]").forEach(b=>b.classList.toggle("active",b.dataset.calcMode===next));
 if(next==="buy"){renderCalculator(prop);return}
 if(prop&&next==="rent"){rentCalc={...rentCalc,cold:prop.price??0,utilities:prop.warm!=null&&prop.price!=null?Math.max(0,prop.warm-prop.price):0,extra:prop.parking??100,deposit:prop.deposit??0}}
 if(prop&&next==="business"){bizCalc={...bizCalc,purchase:prop.transaction==="business"?(prop.price??0):0,rent:prop.transaction==="rent"?(prop.price??0):0}}
 const r=next==="rent";const fields=r?[["cold","Kaltmiete (€ / Monat)"],["utilities","Heizung & Nebenkosten (€ / Monat)"],["extra","Strom, Stellplatz & Sonstiges (€ / Monat)"],["deposit","Kaution (€)"],["moving","Umzug & Einrichtung (€)"],["net","Haushaltsnetto (€ / Monat)"],["increase","Mietanstieg pro Jahr (%)",.1]]:[["purchase","Übernahmepreis / Ablöse (€)"],["fitout","Umbau & Ausstattung (€)"],["stock","Warenbestand / Eröffnung (€)"],["reserve","Liquiditätspuffer (€)"],["rent","Gewerbemiete netto (€ / Monat)"],["other","Sonstige Fixkosten netto (€ / Monat)"],["payroll","Personal inkl. Nebenkosten (€ / Monat)"],["debt","Kreditdienst (€ / Monat)"],["revenue","Umsatz netto (€ / Monat)"],["variable","Wareneinsatz / variable Kosten (%)",.1],["vat","Nicht abzugsfähige Zusatzkosten (€ / Monat)"]];
 $("#calculatorContent").innerHTML='<div class="calc-layout"><div class="panel"><h2>'+(r?"Mietkosten planen":"Betrieb und Standort kalkulieren")+'</h2><p class="inline-note">'+(r?"Warmmiete, Nebenkosten und Kaution sind getrennt. Voreinstellungen sind frei gewählte Beispielwerte.":"Separates Rechenmodell für Ladenmiete und Unternehmensübernahme. Voreinstellungen sind rein illustrative Annahmen, keine Prognose. Netto-Beträge, soweit anwendbar.")+'</p><div class="calc-fields">'+fields.map(([k,l,s])=>varField(r?rentCalc:bizCalc,k,l,s)).join("")+'</div><p class="calc-note">'+(r?"Mietsteigerung ist ein Rechenbeispiel, keine Zusage oder rechtliche Bewertung.":"Bei einem Kauf von Gewerbeimmobilien die Kreditrate aus dem Immobilienrechner ergänzen. Eigentümergehalt, Steuern, Geschäftsrisiken, Abschreibungen und weitere Kosten separat prüfen.")+'</p></div><div class="panel" id="miniOutput"></div></div>';
 calculateMini();
}
function calculateMini(){
 const r=calcMode==="rent",o=r?rentCalc:bizCalc,n=k=>Math.max(0,+o[k]||0);
 const row=(l,v)=>'<tr><td>'+esc(l)+'</td><td>'+esc(fmt(v))+'</td></tr>';
 if(r){const monthly=n("cold")+n("utilities")+n("extra"),initial=n("deposit")+n("moving")+monthly;
 $("#miniOutput").innerHTML='<h2>Monatliche Wohnkosten</h2><div class="calc-kpi"><small>Gesamtbudget / Monat</small><strong>'+fmt(monthly)+'</strong><small>Inklusive modellierter Nebenkosten</small></div><table class="calc-result-table"><tbody>'+row("Warmmiete",n("cold")+n("utilities"))+row("Weitere monatliche Kosten",n("extra"))+row("Kaution",n("deposit"))+row("Einmalbedarf inkl. erster Monatskosten",initial)+row("Restliches Haushaltsnetto",n("net")-monthly)+row("Modellkosten nach 5 Jahren",n("cold")*(1+n("increase")/100)**5+n("utilities")+n("extra"))+'</tbody></table><p class="calc-note">Kaution ist gebundenes Kapital, nicht automatisch ein endgültiger Aufwand. Mietanstieg betrifft hier nur die Kaltmiete.</p>';
 }else {const fixed=n("rent")+n("other")+n("payroll")+n("debt")+n("vat"),variable=Math.min(100,n("variable"))/100,contribution=n("revenue")*(1-variable),result=contribution-fixed,breakeven=variable<1?fixed/(1-variable):null;
 $("#miniOutput").innerHTML='<h2>Modell-Cashflow pro Monat</h2><div class="calc-kpi"><small>Vor Steuern und Unternehmerlohn</small><strong>'+fmt(result)+'</strong><small>Rechenbeispiel, kein nachgewiesener Gewinn</small></div><table class="calc-result-table"><tbody>'+row("Erforderliches Startkapital (Modell)",n("purchase")+n("fitout")+n("stock")+n("reserve"))+row("Nettoumsatz",n("revenue"))+row("Variable Kosten",n("revenue")*variable)+row("Deckungsbeitrag",contribution)+row("Fixkosten inkl. Kreditdienst",fixed)+row("Break-even-Umsatz / Monat",breakeven)+row("Cashflow bei 20 % Umsatzrückgang",n("revenue")*.8*(1-variable)-fixed)+'</tbody></table><p class="calc-note">Keine Ertragswertberechnung. Prüfe Jahresabschlüsse, BWA, Mietvertrag, Personal, Genehmigungen und tatsächliche Liquiditätsplanung.</p>';
 }
}
function calcField(key,label,step=1,help=""){return '<label><span>'+esc(label)+'</span><input data-calc="'+key+'" min="0" '+(key==="nights"?'max="30"':["vacancy","airCosts"].includes(key)?'max="100"':'')+' type="number" step="'+step+'" value="'+esc(calc[key])+'">'+(help?'<small>'+esc(help)+'</small>':'')+'</label>'}
function renderCalculator(prop){
 calcMode="buy";$$("[data-calc-mode]").forEach(b=>b.classList.toggle("active",b.dataset.calcMode==="buy"));
 if(prop){calc={...defaultCalc,price:prop.price??0,state:prop.state??defaultCalc.state,commission:prop.commission??0,houseFee:prop.fee??0};calc.selected=prop.title+(prop.price==null?" · Preis offen, bitte ergänzen":"");calc.unknownCommission=prop.commission==null;calc.unknownFee=prop.fee==null}
 $("#calculatorContent").innerHTML='<div class="calc-layout"><div class="panel"><h2>Deine Finanzierung</h2>'+(calc.selected?'<div class="state-banner"><strong>'+esc(calc.selected)+'</strong> · Objekt übernommen'+(calc.unknownCommission?" · Courtage offen (0 als Platzhalter)":"")+(calc.unknownFee?" · Hausgeld offen (0 als Platzhalter)":"")+'</div>':'')+'<div class="calc-fields">'+calcField("price","Kaufpreis (€)")+'<label><span>Bundesland</span><select data-calc="state">'+Object.entries(STATES).map(([k,v])=>'<option value="'+esc(k)+'" '+(calc.state===k?"selected":"")+'>'+esc(k)+' · '+num(v,1)+' %</option>').join("")+'</select></label>'+calcField("commission","Käufercourtage (%)",.01)+calcField("notary","Notar & Grundbuch (%)",.1,"Pauschales Rechenmodell")+calcField("repair","Sanierungsbudget (€)",1000)+calcField("financeRepair","Davon mitfinanziert (€)",1000,"Maximal Sanierungsbudget")+calcField("equity","Eigenkapital auf Kaufpreis (€)",1000,"Nebenkosten separat")+calcField("zins","Sollzins (%)",.01)+calcField("tilgung","Anfangstilgung (%)",.1)+calcField("houseFee","Hausgeld (€ / Monat)")+calcField("other","Weitere laufende Kosten (€ / Monat)",10,"Nicht doppelt mit Hausgeld zählen")+calcField("household","Haushaltsnetto (€ / Monat)",100)+calcField("existingRent","Weiterlaufende eigene Miete (€)",50)+calcField("living","Lebenshaltung und Fixkosten (€)",50,"Ohne Wohnkosten und Kredite")+calcField("otherDebt","Weitere Kreditraten (€)",50)+calcField("reserve","Monatlicher Sicherheitspuffer (€)",50)+calcField("availableCash","Verfügbare Ersparnisse (€)",1000,"Nur für diesen Kauf verfügbares Kapital")+'</div><h3>Vermietung – optional</h3><div class="calc-fields">'+calcField("income","Andere Kaltmieten (€ / Monat)",50)+calcField("friendWarm","Warmmiete Freund / Einheit (€)",50)+calcField("friendCosts","Davon Betriebskosten (€)",10)+calcField("vacancy","Abschlag für Mietausfall (%)",1)+'</div><h3>Airbnb-Stresstest – optional</h3><p class="inline-note">Nur rechtlich zulässige, separate Einheit. Keine Doppelzählung mit Langzeitmieten. Voreinstellung: keine Einnahmen.</p><div class="calc-fields">'+calcField("nightPrice","Preis je Nacht (€)",5)+calcField("nights","Gebuchte Nächte / Monat",1)+calcField("airCosts","Variable Kosten (%)",1)+calcField("airFixed","Zusätzliche Fixkosten (€)",10)+'</div><p class="calc-note">Mieteinnahmen sind nicht garantiert. Bitte bei Mietobjekten keine Kaufrechnung verwenden; eine Betriebsübernahme erfordert eine separate Unternehmensbewertung.</p></div><div><div class="panel" id="calcOutput"></div><div class="panel" style="margin-top:20px"><h2>Wertentwicklung: Szenarien</h2><div id="valueOutput"></div><p class="calc-note">10-Jahres-Stresstest auf Kaufpreis, nominal, ohne Sanierung, Inflation, Tilgung, Verkaufs- und Steuerkosten; keine Prognose.</p></div><div class="panel" style="margin-top:20px"><h2>Finanzierungspartner</h2><div id="providerOutput"></div><h3>Was Banken zusätzlich prüfen</h3><p class="inline-note">Eigenkapital, Einkommen, Bonität, weitere Kredite und Objektwert. Eine 100-%-Finanzierung des Kaufpreises ist nur ein Modell, keine Zusage.</p><p class="inline-note">Zinsbindung/Restschuld und mögliche Anschlussfinanzierung beachten. Keine individuelle Finanzberatung.</p></div></div></div>';
 calculate();
}
function calculate(){
 const n=k=>Math.max(0,Number(calc[k])||0),p=n("price"),eq=Math.min(p,n("equity")),repair=n("repair"),repairFin=Math.min(repair,n("financeRepair")),debt=p-eq+repairFin,taxP=STATES[calc.state]??0,steuer=p*taxP/100,notar=p*n("notary")/100,broker=p*n("commission")/100,fees=steuer+notar+broker,cash=eq+fees+repair-repairFin,rateP=rate(debt,n("zins"),n("tilgung")),housing=n("houseFee")+n("other")+rateP,friend=Math.max(0,n("friendWarm")-n("friendCosts")),rent=(n("income")+friend)*(1-Math.min(100,n("vacancy"))/100),nights=Math.min(30,n("nights")),gross=nights*n("nightPrice"),air=nights?gross*(1-Math.min(100,n("airCosts"))/100)-n("airFixed"):0,after=housing-rent-air,transition=after+n("existingRent"),remaining=n("household")-transition,withoutAir=housing-rent+n("existingRent"),rest=n("household")-withoutAir;
 const row=(l,v,cls="")=>'<tr class="'+cls+'"><td>'+esc(l)+'</td><td>'+esc(v)+'</td></tr>';
 const amort=(years)=>{const i=n("zins")/1200;return i===0?debt/(years*12):debt*i/(1-(1+i)**(-years*12))};
 const ratio=housing>0?Math.max(0,Math.min(100,rateP/housing*100)):0;
 $("#calcOutput").innerHTML='<h2>Deine Modellrechnung</h2><div class="calc-kpi"><small>Monatliche Belastung vor Mieteinnahmen</small><strong>'+fmt(housing)+'</strong><small>Kreditrate '+fmt(rateP)+' + laufende Kosten '+fmt(n("houseFee")+n("other"))+'</small></div><div class="mini-bar"><span style="width:'+ratio+'%;background:#16745e"></span><span style="width:'+(100-ratio)+'%;background:#b4d8c0"></span></div><div class="bar-legend"><span style="--bar:#16745e">Kreditrate</span><span style="--bar:#b4d8c0">Eigentümerkosten</span></div><table class="calc-result-table"><tbody>'+[
 row("Grunderwerbsteuer ("+num(taxP,1)+" %)",fmt(steuer)),row("Notar & Grundbuch",fmt(notar)),row("Courtage",fmt(broker)),row("Kaufnebenkosten gesamt",fmt(fees),"total"),row("Gesamter Kapitalbedarf inkl. Sanierung",fmt(p+fees+repair),"total"),row("Erforderliche Eigenmittel (Modell)",fmt(cash),"total"),row("Darlehen",fmt(debt)),row("Mietbeitrag nach Abschlag",fmt(rent)),row("Airbnb-Beitrag (vor Steuer)",fmt(air)),row("Monatlich nach Vermietung",fmt(after),"total"),row("Mit weiterlaufender eigener Miete",fmt(transition),"total"),row("Ohne Airbnb, inkl. eigener Miete",fmt(withoutAir)),row("Verbleibendes Netto nach Wohnkosten",n("household")>0?fmt(remaining):"Einkommen ergänzen","total"),row("Rest ohne Airbnb",n("household")>0?fmt(rest):"Offen")
 ].join("")+'</tbody></table><h3>Weitere Finanzierungsszenarien</h3><div class="scenario-grid"><div class="scenario"><small>4 % Zins + '+num(n("tilgung"),1)+' %</small><strong>'+fmt(rate(debt,4,n("tilgung")))+'</strong><small>Kreditrate / Monat</small></div><div class="scenario highlight"><small>'+num(n("zins"),2)+' % + '+num(n("tilgung"),1)+' %</small><strong>'+fmt(rateP)+'</strong><small>Kreditrate / Monat</small></div><div class="scenario"><small>6 % Zins + '+num(n("tilgung"),1)+' %</small><strong>'+fmt(rate(debt,6,n("tilgung")))+'</strong><small>Kreditrate / Monat</small></div></div><table class="calc-result-table"><tbody>'+row("Volltilgung in 25 Jahren",fmt(amort(25)))+row("Volltilgung in 30 Jahren",fmt(amort(30)))+'</tbody></table><p class="calc-note">Volltilger: konstante Sollzinsen für die ganze Laufzeit; real ist Zinsbindung ggf. kürzer. Lebenshaltung, Einkommensteuer, größere Reparaturen, Strom und weitere Kredite ggf. zusätzlich. Negatives Ergebnis bedeutet modellierten Überschuss, keine garantierte Rendite.</p>';
 $("#calcOutput").insertAdjacentHTML("beforeend",investmentModel({debt,rateP,n,rent,housing,repair,total:p+fees+repair}));
 if(typeof renderProviders==="function")renderProviders({debt,p,cash,housing,rest,remaining,available:n("availableCash"),free:n("household")-n("living")-n("otherDebt")-n("reserve")-n("existingRent"),housingCosts:n("houseFee")+n("other"),rateP,rate:n("zins"),repayment:n("tilgung")});
 $("#valueOutput").innerHTML='<div class="scenario-grid"><div class="scenario"><small>−2 % jährlich</small><strong>'+fmt(p*.98**10)+'</strong></div><div class="scenario"><small>0 % jährlich</small><strong>'+fmt(p)+'</strong></div><div class="scenario"><small>+2 % jährlich</small><strong>'+fmt(p*1.02**10)+'</strong></div></div>';
}
document.addEventListener("click",e=>{
 const b=e.target.closest("button,a[data-view]");if(!b)return;
 if(b.dataset.view){e.preventDefault();setView(b.dataset.view);return}
 if(b.dataset.mode){changeMode(b.dataset.mode);return}
 if(b.dataset.calcMode){renderMiniCalc(b.dataset.calcMode);return}
 if(b.dataset.miniProperty){const o=byId(b.dataset.miniProperty);$("#detailDialog").close();if(o)setView("calculator",{property:o,calcMode:b.dataset.miniMode});return}
 if(b.dataset.city!==undefined){$("#location").value=b.dataset.city;renderResults();$("#resultsAnchor").scrollIntoView({behavior:"smooth"});return}
 if(b.dataset.save){toggleSave(b.dataset.save);return}
 if(b.dataset.compare){toggleCompare(b.dataset.compare);return}
 if(b.dataset.detail){openDetail(b.dataset.detail);return}
 if(b.dataset.close){$("#"+b.dataset.close).close();return}
 if(b.dataset.finance){const o=byId(b.dataset.finance);$("#detailDialog").close();if(o)setView("calculator",{property:o});return}
 if(b.id==="resetFilters"||b.id==="emptyReset"){resetFilters();return}
 if(b.id==="emptyPortals"){$("#portalPanel").scrollIntoView({behavior:"smooth"});return}
 if(b.id==="clearCompare"){compared.clear();save("compare",[]);refresh();return}
});
$("#searchForm").addEventListener("submit",e=>{e.preventDefault();renderResults();$("#resultsAnchor").scrollIntoView({behavior:"smooth"})});
["type","budget","transaction","rooms","area","fee","energy","noCommission","knownPrice","excludeArchived","sort"].forEach(id=>$("#"+id).addEventListener("change",renderResults));
$("#location").addEventListener("change",renderResults);
$("#copyProfile").addEventListener("click",async()=>{
 try {
   await navigator.clipboard.writeText($("#portalText").dataset.terms);
   toast("Suchprofil kopiert");
 } catch { toast("Bitte Suchprofil markieren und kopieren."); }
});
document.addEventListener("change",e=>{const el=e.target;if(el.dataset.checkId){let arr=checks[el.dataset.checkId]??[];const i=+el.dataset.checkIndex;arr=el.checked?[...new Set([...arr,i])]:arr.filter(a=>a!==i);checks[el.dataset.checkId]=arr;save("checks",checks)}if(el.dataset.calc){calc[el.dataset.calc]=el.value;calculate()}});
document.addEventListener("input",e=>{if(e.target.dataset.calc){calc[e.target.dataset.calc]=e.target.value;calculate()}if(e.target.dataset.miniCalc){(calcMode==="rent"?rentCalc:bizCalc)[e.target.dataset.miniCalc]=e.target.value;calculateMini()}});
$("#detailDialog").addEventListener("click",e=>{if(e.target===$("#detailDialog"))$("#detailDialog").close()});
syncMode();renderResults();updateCounts();


function localMarket(o) {
 if (o.transaction === "business") return '<p>Für die Übernahme Laufkundschaft, Wettbewerb und Vertragslaufzeit vor Ort prüfen.</p>';
 const peers = all().filter(x => x.id !== o.id && !x.archived && x.city === o.city &&
   x.type === o.type && x.transaction === o.transaction && x.category === o.category &&
   x.area > 0 && x.price > 0).map(x => x.price/x.area).sort((a,b)=>a-b);
 const count = peers.length;
 const median = count >= 3 ? (peers[Math.floor((count-1)/2)]+peers[Math.floor(count/2)])/2 : null;
 const gap = median && o.price > 0 && o.area > 0 ? (o.price/o.area/median-1)*100 : null;
 return '<p class="inline-note">Gleiche Stadt, Objektart und Vertragsart · '+count+' weitere Angebote mit Flächenpreis</p>'+
   (median ? '<div class="detail-grid">'+metric("Angebotsmedian / m²"+priceLabel(o),fmt(median,2))+
    metric("Abweichung vom Median",gap==null?"Offen":num(gap)+" %")+'</div><p>Unbereinigt um Zustand und Mikrolage.</p>'
    : '<p>Preisvergleich offen – mindestens drei Vergleichsangebote erforderlich.</p>');
}

function investmentModel({debt,rateP,n,rent,housing,repair,total}) {
 const interest = n("zins")/1200;
 let balance = debt;
 for(let month=0;month<120;month++) balance=Math.max(0,balance*(1+interest)-rateP);
 const margin = n("nightPrice")*(1-Math.min(100,n("airCosts"))/100);
 const nightsNeeded = Math.max(0,housing-rent+n("airFixed"));
 const nights = nightsNeeded===0 ? 0 : margin>0 ? Math.ceil(nightsNeeded/margin) : Infinity;
 const stress = housing+debt*2/1200-rent*.8;
 return '<h3>Investition im Stresstest</h3><div class="detail-grid">'+
   metric("Restschuld nach 10 Jahren",fmt(balance))+
   metric("Sanierung mit 20 % Puffer",fmt(repair*1.2))+
   metric("Zusätzliche Eigenmittel im Stressfall",fmt(repair*.2))+
   metric("Mietbeitrag pro Jahr / Gesamtkosten",total>0&&n("price")>0?num(rent*1200/total,2)+" %":"Offen")+
   metric("Monatlicher Fehlbetrag im Stressfall",fmt(Math.max(0,stress)),stress>0)+
   metric("Airbnb zur Kostendeckung / Monat",nights>30?"Nicht erreichbar":nights+" Nächte",nights>30)+
   '</div><p class="inline-note">Restschuld bei konstanter Rate und konstantem Zins. Stressfall ab Kauf mit 2 Prozentpunkten mehr Zins, 20 % weniger Mietbeitrag und ohne Airbnb. Sanierungspuffer einmalig separat. Airbnb deckt im Basismodell die verbleibenden Objektkosten inklusive Kreditrate und Zusatzkosten bei maximal 30 Nächten. Vor Steuern, ohne private Ausgaben.</p>';
}
