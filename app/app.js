"use strict";
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const fmt=(v,d=0)=>v==null||!Number.isFinite(Number(v))?"Offen":new Intl.NumberFormat("de-DE",{style:"currency",currency:"EUR",minimumFractionDigits:d,maximumFractionDigits:d}).format(Number(v));
const num=(v,d=1)=>v==null?"—":new Intl.NumberFormat("de-DE",{maximumFractionDigits:d}).format(v);
const esc=v=>String(v??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const safeUrl=v=>{try{const u=new URL(v);return ["https:","http:"].includes(u.protocol)?u.href:"#"}catch{return "#"}};
const read=(k,fallback)=>{try{return JSON.parse(localStorage.getItem("immokompass:"+k))??fallback}catch{return fallback}};
const save=(k,v)=>{if(globalThis.persistIK?.(k,v))return;try{localStorage.setItem("immokompass:"+k,JSON.stringify(v))}catch{toast("Lokaler Speicher ist nicht verfügbar.")}};
let inventory=LISTINGS, saved=new Set(read("saved",[])), compared=new Set(read("compare",[])), checks=read("checks",{}), mode="buy", view="search", selectedDetail=null;
const resultPageSize=6;
let resultPage=1,loadedThrough=1,similarPage=0,previousFilters="";
let filters={location:"",type:"",budget:"",transaction:"",rooms:"",area:"",fee:"",energy:"",noCommission:false,knownPrice:false,excludeArchived:true,sort:"relevance"};
const modes={buy:"Kaufen",rent:"Mieten",commercial:"Gewerbe",business:"Unternehmen"};
const types={buy:["Haus","Wohnung","Mehrfamilienhaus","Grundstück"],rent:["Haus","Wohnung"],commercial:["Ladenfläche","Büro","Gastronomie","Lager / Halle"],business:["Gastronomie","Einzelhandel","Kiosk / Späti","Bäckerei","Friseur / Beauty","Dienstleistung","Handwerk","Onlinehandel","Unternehmensnachfolge"]};
const liveListings=new Map();
const currentLiveIds=new Set();
const all=()=>[...new Map([...inventory,...liveListings.values()].map(o=>[o.id,o])).values()].filter(o=>o&&o.id&&Germany.point(o));
const searchRows=()=>all().filter(o=>!o.live||currentLiveIds.has(o.id));
const byId=id=>all().find(o=>o.id===id);
const label=o=>o.transaction==="offer"?"Konditionen offen":o.transaction==="rent"?(o.category==="commercial"?"Gewerbemiete":"Miete"):o.transaction==="business"?"Betriebsübernahme":o.category==="commercial"?"Gewerbekauf":"Kauf";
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
 $("#compareDock").classList.toggle("hidden",compared.size===0||view==="compare"||view==="desk");
}
function syncMode(){
 $$(".category").forEach(b=>{b.classList.toggle("active",b.dataset.mode===mode);b.setAttribute("aria-pressed",b.dataset.mode===mode)});
 $("#type").innerHTML='<option value="">Alle Objektarten</option>'+[...new Set([...types[mode],...all().filter(o=>o.category===mode&&o.type).map(o=>o.type)])].map(t=>'<option>'+esc(t)+'</option>').join("");
 $("#type").value=filters.type;
 const source=$("#sourceFilter"),selectedSource=source.value;source.innerHTML='<option value="">Alle Anbieter</option>'+[...new Set([...all().filter(o=>o.category===mode).map(o=>o.source),...(mode==="buy"?["Objelio","Immobilien Center Aalen","immoriver"]:mode==="commercial"?["Sauer Gewerbeimmobilien","Immobilien Center Aalen","immoriver"]:mode==="rent"?["Immokralle","Immobilien Center Aalen","immoriver"]:[])])].sort().map(v=>'<option>'+esc(v)+'</option>').join("");source.value=selectedSource;
 $("#categoryHint").textContent=({buy:"Eigentumswohnungen, Häuser und Grundstücke",rent:"Wohnungen und Häuser zur Miete",commercial:"Ladenflächen, Büros, Hallen und Grundstücke",business:"Unternehmen zur Übernahme"})[mode];
 $("#budgetLabel").textContent=mode==="rent"?"Mietpreis bis / Monat":mode==="commercial"?"Preis bis (€)":mode==="business"?"Kaufpreis bis":"Kaufpreis bis";
 if($("#filterHeading"))$("#filterHeading").textContent=({buy:"Kauffilter",rent:"Mietfilter",commercial:"Gewerbefilter",business:"Unternehmensfilter"})[mode];
 $("#keyword").placeholder=({buy:"z. B. Garten, Balkon",rent:"z. B. Einbauküche",commercial:"z. B. Laden, Büro, Lager",business:"z. B. Café, Handwerk"})[mode];
 $("#areaFilter")?.classList.toggle("hidden",mode==="business");
 if(mode==="business")$("#area").value="";
 $("#transactionFilter").classList.toggle("hidden",mode!=="commercial");
 $("#roomsFilter").classList.toggle("hidden",mode==="commercial"||mode==="business");
 $("#feeFilter").classList.toggle("hidden",mode!=="buy");
 $("#energyFilter").classList.toggle("hidden",mode==="business");
 $("#businessFilters").classList.toggle("hidden",mode!=="business");
 if(mode!=="commercial") $("#transaction").value="";
 if(mode==="commercial"||mode==="business") $("#rooms").value="";
 if(mode!=="buy") $("#fee").value="";
 if(mode==="business") $("#energy").value="";
}
function readFilters(){
 filters={location:$("#location").value.trim(),type:$("#type").value,budget:$("#budget").value,minPrice:$("#minPrice").value,source:$("#sourceFilter").value,keyword:$("#keyword").value.trim(),minRevenue:mode==="business"?$("#minRevenue").value:"",minProfit:mode==="business"?$("#minProfit").value:"",maxBusinessRent:mode==="business"?$("#maxBusinessRent").value:"",minEmployees:mode==="business"?$("#minEmployees").value:"",fresh:$("#freshOnly").checked,transaction:$("#transaction").value,rooms:$("#rooms").value,area:$("#area").value,fee:$("#fee").value,energy:$("#energy").value,noCommission:$("#noCommission").checked,knownPrice:$("#knownPrice").checked,excludeArchived:$("#excludeArchived").checked,sort:$("#sort").value};
 filters.place=Germany.resolve(filters.location);
 filters.radius=Number($("#radius").value)||0;
 if(filters.radius&&!filters.location)filters.place.error="Für den Umkreis bitte zuerst Ort oder PLZ eingeben.";
}
function matches(o,ignoreLocation=false){
 if(o.category!==mode)return false;
 const f=filters;
 if(ignoreLocation!==true&&!Germany.matches(o,f.place,f.radius))return false;
 if(f.source&&f.source!==o.source)return false;if(f.fresh&&((!o.feedId&&!o.live)||o.archived||!o.lastSeen||Date.now()-Date.parse(o.lastSeen)>7*86400000))return false;
 if(f.minPrice!==""&&(o.price==null||o.price<Number(f.minPrice)))return false;
 if(f.keyword){const text=normalize([o.title,o.type,o.sector,o.city,o.district,o.description,o.condition,...(o.pros||[]),...(o.cons||[])].filter(Boolean).join(" "));if(!normalize(f.keyword).split(/\s+/).every(word=>text.includes(word)))return false;}
 for(const [filter,field,direction] of [['minRevenue','annualRevenue',1],['minProfit','annualProfit',1],['maxBusinessRent','monthlyRent',-1],['minEmployees','employees',1]])if(f[filter]!==""&&(typeof o[field]!=="number"||direction*(o[field]-Number(f[filter]))<0))return false;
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
 if(o.transaction==="offer")return metric("Grundstück",o.land!=null?num(o.land)+" m²":"Offen")+metric("Kauf / Miete","Offen");
 if(o.transaction==="buy"){return metric("Modell-Kreditrate / Monat",o.price!=null?fmt(rate(o.price)):"Offen")+metric(o.fee!=null?"Hausgeld / Monat":"Hausgeld / Betrieb",o.fee!=null?fmt(o.fee):"Offen",o.fee>450)}
 if(o.transaction==="rent"){return metric(o.category==="commercial"?"Nettomiete / Monat":"Warmmiete / Monat",o.category==="commercial"?fmt(o.price):fmt(o.warm))+metric(o.deposit!=null?"Kaution":"Nebenkosten / Heizung",o.deposit!=null?fmt(o.deposit):o.warm!=null&&o.price!=null?fmt(o.warm-o.price):"Offen")}
 return metric("Kaufpreis / Ablöse",fmt(o.price))+metric("Ertragsnachweis","Offen",true)
}
function card(o){
 const unit=o.price!=null&&o.area>0?fmt(o.price/o.area,o.transaction==="rent"?2:0)+"/m²":"";
 const status=titleStatus(o),active=saved.has(o.id),compare=compared.has(o.id);
 return '<article class="property-card" data-id="'+esc(o.id)+'"><div class="card-head"><div class="tag-row">'+badge(label(o),"green")+badge(o.type)+badge(o.live?"Aktuelles Angebot":o.feedId?"Datenfeed":o.example?"Beispiel · kein echtes Angebot":"Gespeichertes Angebot",o.live?"green":"warn")+badge(status,o.archived||status.includes("prüfen")?"warn":"")+'</div><button class="save-icon '+(active?"on":"")+'" type="button" aria-pressed="'+active+'" data-save="'+esc(o.id)+'" aria-label="'+(active?"Aus Merkliste entfernen":"In Merkliste speichern")+'">'+(active?"♥":"♡")+'</button></div>'+(o.live&&o.photos?.[0]?'<img class="live-property-photo" loading="lazy" referrerpolicy="no-referrer" src="'+esc(safeUrl(o.photos[0]))+'" alt="Objektfoto">':'')+'<p class="card-location"><span class="pin" aria-hidden="true">⌖</span>'+esc((o.zip?o.zip+" ":"")+o.city+(o.district?" · "+o.district:""))+'</p><h3><a class="listing-title" target="_blank" rel="noopener noreferrer" href="'+esc(safeUrl(o.url))+'">'+esc(o.title)+'</a></h3><div class="price-row"><div class="price">'+(o.price==null?(o.pricePerArea!=null?fmt(o.pricePerArea,2)+" / m²":"Preis auf Anfrage"):fmt(o.price))+'<small>'+esc(o.pricePerArea!=null?"":priceLabel(o))+'</small></div><div class="per-unit">'+esc(unit)+'</div></div><div class="specs">'+(o.area!=null?'<span>▧ <strong>'+num(o.area,2)+' m²</strong></span>':'<span>Fläche offen</span>')+(o.rooms!=null?'<span>⌑ <strong>'+num(o.rooms)+' Zi.</strong></span>':'')+(o.energy?'<span>▤ <strong>'+esc(o.energy)+'</strong></span>':'')+(o.commission===0?'<span><strong>Provisionsfrei</strong></span>':'')+'</div><div class="cost-strip">'+costMetrics(o)+'</div><div class="card-analysis">'+point(o.pros?.[0]??"Angaben vom Originalportal")+point(o.cons?.[0]??"Noch nicht geprüft",true)+'</div><div class="card-bottom"><div class="card-source"><span>'+esc(o.source)+' · '+esc(o.updatedAt??"Datum offen")+'</span><a target="_blank" rel="noopener noreferrer" href="'+esc(safeUrl(o.url))+'">Original ansehen</a></div><div class="card-actions"><a class="primary" target="_blank" rel="noopener noreferrer" href="'+esc(safeUrl(o.url))+'">Originalanzeige öffnen</a><button class="secondary" data-detail="'+esc(o.id)+'">Kosten & Risiken</button><button class="secondary '+(compare?"selected":"")+'" data-compare="'+esc(o.id)+'" aria-pressed="'+compare+'">'+(compare?"✓ Ausgewählt":"+ Vergleich")+'</button>'+(o.transaction==='buy'?'<button class="secondary" data-plan-property="'+esc(o.id)+'">Finanzplan erstellen</button>':'')+'</div></div></article>'
}
function renderPortals(){
 const {place,radius,type,budget,minPrice,rooms,transaction,keyword}=filters;
 $("#portalPanel").hidden=!!place.error;
 $("#portalPanel").classList.toggle("hidden",!!place.error);
 if(place.error){$("#portalLinks").innerHTML="";$("#portalText").textContent="";return}
 const terms=[place.label,radius&&radius+" km",modes[mode],type,keyword,...(mode==="business"?[filters.minRevenue!==""&&"Jahresumsatz ab "+filters.minRevenue+" €",filters.minProfit!==""&&"Jahresgewinn ab "+filters.minProfit+" €",filters.maxBusinessRent!==""&&"Monatsmiete bis "+filters.maxBusinessRent+" €",filters.minEmployees!==""&&"ab "+filters.minEmployees+" Mitarbeiter"]:[]),transaction&&modes[transaction],rooms&&"ab "+rooms+" Zimmer",minPrice&&"ab "+minPrice+" €",budget&&"bis "+budget+" €",!minPrice&&!budget&&"ohne Preislimit"].filter(Boolean).join(" · ");
 $("#portalText").dataset.terms=terms;
 $("#portalText").textContent=terms+". Budget, Umkreis und weitere Filter bitte im Portal prüfen und ergänzen.";
 const local={
  Pinneberg:["schleswig-holstein/pinneberg-kreis/pinneberg",785],
  Hamburg:["hamburg/hamburg",9409],Berlin:["berlin/berlin",3331],
  München:["bayern/muenchen",6411],
  "Clausthal-Zellerfeld":["niedersachsen/goslar-kreis/clausthal-zellerfeld",2844]
 }[place.city];
 const area=local?place.city:"Deutschland";
 const statePaths={BW:"baden-wuerttemberg",BY:"bayern",BE:"berlin/berlin",BB:"brandenburg",HB:"bremen",HH:"hamburg/hamburg",HE:"hessen",MV:"mecklenburg-vorpommern",NI:"niedersachsen",NW:"nordrhein-westfalen",RP:"rheinland-pfalz",SL:"saarland",SN:"sachsen",ST:"sachsen-anhalt",SH:"schleswig-holstein",TH:"thueringen"};
 const route=mode==="commercial"?"gewerbeimmobilien":mode==="rent"?(type==="Haus"?"haus-mieten":"wohnung-mieten"):({Haus:"haus-kaufen",Wohnung:"wohnung-kaufen",Grundstück:"grundstueck-kaufen"}[type]||"immobilie-kaufen");
 const scout="https://www.immobilienscout24.de/Suche/de/";
 const scoutQuery=new URLSearchParams();
 if(minPrice||budget)scoutQuery.set("price",(minPrice||"0")+"-"+(budget||""));
 if(rooms)scoutQuery.set("numberofrooms",rooms+"-");
 const query=scoutQuery.toString();
 const links=mode==="business"?[["nexxt-change","Verkaufsangebote · Deutschland","https://www.nexxt-change.org/suche/verkaufsangebote"]]:[
  ["ImmoScout24",({buy:"Kauf",rent:"Mietwohnungen",commercial:"Gewerbe"})[mode]+" · "+area,scout+(local?local[0]+"/":"")+route],
  ["Kleinanzeigen","Alle Immobilien · "+area,"https://www.kleinanzeigen.de/s-immobilien/"+(local?local[0].split("/").pop()+"/c195l"+local[1]:"c195")]
 ];
 if(!local&&place.state&&mode!=="business")links.unshift(["ImmoScout24","Bundesland "+place.state+" · alle Immobilien",scout+statePaths[place.state]+"/immobilien"]);
 if(mode==="rent"&&type!=="Wohnung")links.push(["ImmoScout24","Häuser zur Miete · Deutschland",scout+"haus-mieten"]);
 if(mode==="buy"&&["Haus","Wohnung","Grundstück"].includes(type))links.push(["ImmoScout24",type+" · Deutschland",scout+({Haus:"haus",Wohnung:"wohnung",Grundstück:"grundstueck"})[type]+"-kaufen"]);
 if(mode!=="business")links.push(["Maklersuche","Weitere regionale Makler und Privatangebote","https://www.google.com/search?q="+encodeURIComponent([place.label,type||"Immobilien",mode==="rent"?"mieten":mode==="commercial"?"Gewerbeimmobilien":"kaufen",budget&&"bis "+budget+" EUR",rooms&&rooms+" Zimmer","Makler Angebote"].filter(Boolean).join(" "))],["immowelt","Deutschland · weitere Angebote","https://www.immowelt.de/"],["meinestadt.de","Regionale Immobilien","https://www.meinestadt.de/deutschland/immobilien"],["ohne-makler.net","Private Immobilienangebote","https://www.ohne-makler.net/"]);
 else{const businessQuery=[place.label,type||"Geschäft übernehmen",keyword,"Unternehmensnachfolge",budget&&"bis "+budget+" EUR"].filter(Boolean).join(" ");links.push(["Kleinanzeigen","Geschäfte & Betriebsübernahmen","https://www.kleinanzeigen.de/s-suchanfrage.html?keywords="+encodeURIComponent(businessQuery)],["Facebook","Marketplace · regionale Suche","https://www.facebook.com/marketplace/search/?query="+encodeURIComponent(businessQuery)],["DUB","Unternehmensbörse","https://www.dub.de/"]);}
 $("#portalLinks").innerHTML=links.map(([,desc,url],index)=>'<a class="portal-link" target="_blank" rel="noopener noreferrer" href="'+esc(url.startsWith(scout)&&query?url+'?'+query:url)+'"><strong>'+esc(links[index][0])+'</strong><small>'+esc(desc)+'</small><span class="link-button">Suche öffnen ↗</span></a>').join("");
}
function renderResults(){
 readFilters();const signature=JSON.stringify([mode,filters]);
 if(signature!==previousFilters){resultPage=1;loadedThrough=1;similarPage=0;previousFilters=signature;}
 const sourceScope=$("#resultScope").value;
 const eligible=searchRows().filter(matches);
 const items=sorted(eligible.filter(o=>sourceScope==="live"?o.live:sourceScope==="local"?!o.live:true));$("#filterSummary").textContent=items.length+" passende Anzeigen · Filter aktiv angewendet";const liveCount=eligible.filter(o=>o.live).length,localCount=eligible.length-liveCount;
 $("#resultsTitle").textContent=(mode==="commercial"?"Gewerbeimmobilien":mode==="business"?"Unternehmen finden":mode==="rent"?"Mietobjekte finden":"Immobilien zum Kauf")+(filters.place.error?"":" · "+filters.place.label+(filters.radius?" + "+filters.radius+" km":""));
 $("#searchCoverage").innerHTML="";$("#nearbyModes").innerHTML="";$("#resultPagination").innerHTML="";$("#similarResults").innerHTML="";
 if(filters.place.error){
  $("#resultsSubtitle").textContent=filters.place.error;
  $("#results").innerHTML="";
  renderPortals();updateCounts();return;
 }
 const nearby=searchRows().filter(o=>!o.archived&&Germany.matches(o,filters.place,filters.radius));
 const {minPrice,budget,type}=filters;
 if(minPrice!==""&&budget!==""&&Number(minPrice)>Number(budget)){
  $("#resultsSubtitle").textContent="Der Mindestpreis darf nicht über dem Höchstpreis liegen.";$("#results").innerHTML="";renderPortals();updateCounts();return;
 }
 const priceLabel=minPrice!==""&&budget!==""?fmt(Number(minPrice))+" – "+fmt(Number(budget)):minPrice!==""?"Ab "+fmt(Number(minPrice)):budget!==""?"Bis "+fmt(Number(budget)):"Alle Preise · kein Limit";
 
 const cityMatches=filters.place.zip&&filters.place.city&&!filters.radius?searchRows().filter(o=>matches(o,true)&&Germany.matches(o,Germany.resolve(filters.place.city))):[];
 const broaderCity=cityMatches.length>items.length?`<button class="secondary" data-city="${esc(filters.place.city)}">Ganz ${esc(filters.place.city)} (${cityMatches.length})</button>`:"";
 const range=liveCount+" Live-Angebote · "+localCount+" gespeicherte Angebote";
 $("#searchCoverage").innerHTML='<div><strong>'+esc(priceLabel)+'</strong><span>'+esc(modes[mode]+" · "+(type||"Alle Objektarten"))+' · '+esc(filters.place.label+(filters.radius?" + "+filters.radius+" km":""))+'</span><small>'+esc(range)+'</small></div><div class="search-coverage-actions">'+(type?'<button class="secondary" data-search-all-types>Alle Objektarten</button>':'')+broaderCity+(filters.location?'<button class="secondary" data-search-radius>Umkreis erweitern</button><button class="secondary" data-city="">Deutschlandweit</button>':'')+(items.length<6?'<button class="primary" id="coveragePortals">Weitere Angebote suchen</button>':'')+'</div>';

 
 const categoryLinks=Object.entries(modes).filter(([m])=>m!==mode&&nearby.some(o=>o.category===m)).map(([m,title])=>'<button type="button" data-mode="'+m+'">'+esc(title)+'</button>');
 if(categoryLinks.length)$("#nearbyModes").innerHTML='<small>Andere Suchkategorie wechseln</small>'+categoryLinks.join("");
 $("#resultsSubtitle").textContent=items.length+" passende "+(items.length===1?"Anzeige":"Anzeigen")+" für diese Suche"+(filters.radius?" · Luftlinie zwischen Orts- oder PLZ-Mittelpunkten":"");
 const pages=Math.max(1,Math.ceil(items.length/resultPageSize));
 resultPage=Math.min(resultPage,pages);loadedThrough=Math.min(Math.max(resultPage,loadedThrough),pages);
 const start=(resultPage-1)*resultPageSize,end=Math.min(loadedThrough*resultPageSize,items.length);
 $("#results").innerHTML=items.length?items.slice(start,end).map(card).join(""):'<div class="empty"><h3>Dein Suchprofil ist bereit</h3><p>Für diese Suchkriterien wurden keine Angebote gefunden. Erweitere den Umkreis oder passe die Filter an.</p><button class="secondary" id="emptyReset">Filter zurücksetzen</button><button class="secondary" id="emptyPortals">Portalangebote suchen</button></div>';
 renderPagination(items.length,start,end,pages);
 renderSimilar(items,loadedThrough===pages);
 renderPortals();updateCounts();
}
function renderPagination(count,start,end,pages){
 if(!count)return;
 const visible=[...new Set([1,resultPage-1,resultPage,resultPage+1,loadedThrough,pages])].filter(n=>n>=1&&n<=pages).sort((a,b)=>a-b);
 const button=(page,text,disabled=false,current=false)=>`<button type="button" class="${current?'selected':''}" data-result-page="${page}" ${disabled?'disabled':''} ${current?'aria-current="page"':''}>${text}</button>`;
 $("#resultPagination").innerHTML=`<div class="pagination-info">${start+1}–${end} von ${count} Anzeigen</div><div class="pagination-links">${button(resultPage-1,'‹ Zurück',resultPage===1)}${visible.map((page,i)=>(i&&page-visible[i-1]>1?'<span>…</span>':'')+button(page,page,false,page===resultPage)).join('')}${button(resultPage+1,'Weiter ›',resultPage===pages)}</div>${loadedThrough<pages?'<button type="button" class="primary pagination-more" data-result-more>Weitere Anzeigen laden</button>':'<p class="pagination-end">Alle passenden lokalen Anzeigen geladen.</p>'}`;
}
function renderSimilar(items,atEnd){
 if(!atEnd||!filters.location||filters.place.error)return;
 const ids=new Set(items.map(o=>o.id));
 const scope=$("#resultScope").value;
 const alternatives=sorted(searchRows().filter(o=>!ids.has(o.id)&&matches(o,true)&&!Germany.matches(o,filters.place,filters.radius)&&(scope==="live"?o.live:scope==="local"?!o.live:true)));
 if(!alternatives.length)return;
 
 const visible=alternatives.slice(0,similarPage*resultPageSize);
 $("#similarResults").innerHTML=`<div class="similar-heading"><h2>Ähnliche Anzeigen in anderen Orten</h2><p>Gleiche Suchkriterien, außerhalb des gewählten Orts oder Umkreises.</p></div>${visible.length?'<div class="list-grid">'+visible.map(card).join("")+'</div>':''}${visible.length<alternatives.length?`<button type="button" class="secondary pagination-more" data-similar-more>${visible.length?'Weitere ähnliche Anzeigen laden':'Ähnliche Anzeigen anzeigen'}</button>`:`<p class="pagination-end">${visible.length} ähnliche Anzeigen geladen.</p>`}`;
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
const comparePreferences={priority:"budget",monthlyBudget:"",people:"",minArea:""};
const compareKnown=value=>typeof value==="number"&&Number.isFinite(value)&&value>=0;
function comparisonMetrics(o){
 const cost=o.price;
 const monthly=o.transaction==="rent"?(compareKnown(o.warm)?o.warm+(compareKnown(o.parking)?o.parking:0):null):o.transaction==="buy"&&compareKnown(o.price)&&compareKnown(o.fee)?rate(o.price)+o.fee:null;
 const unit=compareKnown(o.price)&&o.area>0?o.price/o.area:null;
 const energy=["A+","A","B","C","D","E","F","G","H"].indexOf(o.energy);
 const missing=[o.price,o.area,o.rooms,o.energy,o.transaction==="rent"?o.warm:o.fee].filter(v=>v==null||v==="").length;
 return {cost,monthly,unit,energy:energy<0?null:energy,missing};
}
function comparisonGroups(items){
 const result=[];
 for(const [key,title] of [["rent","Miete"],["buy","Kauf"],["business","Unternehmensübernahme"]]){
  const rows=items.filter(o=>o.transaction===key).map(o=>({o,...comparisonMetrics(o)}));
  if(rows.length)result.push({key,title,rows});
 }
 return result;
}
function comparisonChart(rows,title,read,format){
 const values=rows.map(read),max=Math.max(1,...values.filter(compareKnown));
 return `<section class="comparison-chart"><h3>${esc(title)}</h3>${rows.map((r,i)=>{
  const v=values[i],known=compareKnown(v);
  return `<div class="comparison-chart-row"><div><span class="comparison-dot comparison-color-${i}"></span><span>${esc(r.o.title)}</span><strong>${known?esc(format(v)):"Offen"}</strong></div><div class="comparison-track" aria-hidden="true">${known?`<span class="comparison-color-${i}" style="width:${v/max*100}%"></span>`:'<span class="comparison-unknown"></span>'}</div></div>`;
 }).join("")}</section>`;
}
function comparisonPriority(row,priority){
 const {o}=row;
 if(priority==="space")return o.area>0?-o.area:null;
 if(priority==="energy")return row.energy;
 if(priority==="certainty")return row.missing;
 return compareKnown(row.monthly)?row.monthly:null;
}
function comparisonRecommendation(group){
 const p=comparePreferences,rows=group.rows;
 const eligible=rows.filter(r=>!r.o.archived&&(!p.monthlyBudget||compareKnown(r.monthly)&&r.monthly<=Number(p.monthlyBudget))&&(!p.minArea||compareKnown(r.o.area)&&r.o.area>=Number(p.minArea))&&(!p.people||compareKnown(r.o.rooms)&&r.o.rooms>=Number(p.people)));
 const ranked=eligible.filter(r=>comparisonPriority(r,p.priority)!=null).sort((a,b)=>comparisonPriority(a,p.priority)-comparisonPriority(b,p.priority));
 if(!ranked.length)return '<p class="comparison-no-fit">Für diese Priorität und Anforderungen ist kein passender Vergleich mit ausreichend bekannten Daten möglich. Ergänze die offenen Angaben im Originalexposé.</p>';
 const first=ranked[0],tied=ranked.filter(r=>comparisonPriority(r,p.priority)===comparisonPriority(first,p.priority));
 const why={budget:()=>fmt(first.monthly)+" monatlich laut den vorliegenden Kostenangaben bzw. dem Kaufmodell",space:()=>num(first.o.area,1)+" m² bekannte Fläche",energy:()=>"Energieklasse "+first.o.energy,certainty:()=>first.missing+" offene Kernangaben"}[p.priority]();
 const label=tied.length>1?"Gleichauf bei deiner Priorität":ranked.length===1?"Passendes Objekt mit auswertbaren Angaben":"Führend bei deiner Priorität";
 return `<div class="comparison-pick"><div><span class="eyebrow">${esc(label)}</span><h3>${tied.map(r=>esc(r.o.title)).join(" · ")}</h3><p>${esc(why)}. ${ranked.length} von ${rows.length} ausgewählten Objekten für diese Bewertung auswertbar.</p></div><button class="secondary" data-detail="${esc(first.o.id)}">Objektdetails</button></div>`;
}
function comparisonAnalysis(items){
 const p=comparePreferences;
 return comparisonGroups(items).map(group=>{
  const {rows,key,title}=group;
  const priceTitle=key==="rent"?"Kaltmiete pro Monat":key==="buy"?"Kaufpreis":"Kaufpreis / Ablöse";
  return `<div class="comparison-group"><div class="comparison-section-title"><h2>${esc(title)} · Entscheidungshilfe</h2><span>${rows.length} ${rows.length===1?"Objekt":"Objekte"}</span></div>${comparisonRecommendation(group)}
   <div class="comparison-charts">${comparisonChart(rows,priceTitle,r=>r.cost,v=>fmt(v))}${key!=="business"?comparisonChart(rows,key==="rent"?"Warmmiete inkl. bekanntem Stellplatz":"Modellrate + bekanntes Hausgeld",r=>r.monthly,v=>fmt(v)):""}${comparisonChart(rows,"Preis je m²",r=>r.unit,v=>fmt(v,2)+"/m²")}${comparisonChart(rows,"Wohn- / Nutzfläche",r=>r.o.area,v=>num(v,1)+" m²")}</div>
   <p class="inline-note">Miete und Kauf werden getrennt ausgewertet. Fehlende Angaben erscheinen als offen. Beim Kauf enthält das Monatsmodell 4,99 % Sollzins und 2 % Anfangstilgung; weitere Kosten und Eigenkapital sind gesondert zu prüfen.</p>
   <div class="comparison-cards">${rows.map((r,i)=>{
    const o=r.o,region=REGIONS[o.city];
    const fit=[];
    if(p.monthlyBudget)fit.push(compareKnown(r.monthly)?(r.monthly<=Number(p.monthlyBudget)?"Monatsbudget eingehalten":"Monatsbudget um "+fmt(r.monthly-Number(p.monthlyBudget))+" überschritten"):"Monatliche Gesamtkosten offen");
    if(p.minArea)fit.push(compareKnown(o.area)?(o.area>=Number(p.minArea)?"Gewünschte Fläche erreicht":"Gewünschte Fläche unterschritten"):"Wohnfläche offen");
    if(p.people)fit.push(compareKnown(o.rooms)?(o.rooms>=Number(p.people)?"Zimmerwunsch erfüllt":"Zu wenige Zimmer"):"Zimmeranzahl offen");
    const cheaper=rows.filter(x=>x!==r&&compareKnown(x.cost));
    const difference=compareKnown(r.cost)&&cheaper.length?r.cost-Math.min(...cheaper.map(x=>x.cost)):null;
    const positives=[...o.pros,...(difference!=null&&difference<0?["Günstigster bekannter Angebotspreis in dieser Auswahl"]:[])];
    const negatives=[...o.cons,...(difference>0?[fmt(difference)+" teurer als das günstigste andere Angebot"+(key==="rent"?" pro Monat":"")]:[]),...(o.archived?["Archiviert: Verfügbarkeit prüfen"]:[])];
    return `<article class="panel comparison-card"><div class="comparison-card-head"><span class="comparison-dot comparison-color-${i}"></span><div><h3>${esc(o.title)}</h3><small>${esc(o.zip+" "+o.city)}</small></div></div><div class="comparison-card-kpis"><div><small>${esc(priceTitle)}</small><strong>${fmt(r.cost)}</strong></div><div><small>Energieklasse</small><strong>${esc(o.energy||"Offen")}</strong></div></div>${fit.length?`<h4>Deine Anforderungen</h4><ul class="comparison-list">${fit.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`:""}<h4>Was dafür spricht</h4>${positives.length?positives.map(x=>point(x)).join(""):'<p class="inline-note">Keine konkreten Vorteile dokumentiert.</p>'}<h4>Was du abwägen solltest</h4>${negatives.length?negatives.map(x=>point(x,true)).join(""):'<p class="inline-note">Weitere Risiken beim Anbieter klären.</p>'}<h4>Standort &amp; Alltag</h4><p>${esc(region?.summary||"Konkrete Mikrolage, Arbeitswege, Einkauf und Lärm vor Ort prüfen.")}</p>${r.missing?`<p class="comparison-missing">${r.missing} von 5 Kernangaben offen. Vor einer Entscheidung nachfragen.</p>`:""}<button class="secondary" data-detail="${esc(o.id)}">Details, Kosten &amp; Risiken</button></article>`;
   }).join("")}</div></div>`;
 }).join("");
}
function compareControls(){
 const p=comparePreferences;
 return `<section class="panel comparison-controls"><div><h2>Was ist dir wichtig?</h2><p>Setze deine Prioritäten und vergleiche die Objekte aus deiner Perspektive.</p></div><div class="comparison-inputs"><label>Priorität<select data-comparison="priority">${Object.entries({budget:"Monatliche Kosten",space:"Mehr Platz",energy:"Energieeffizienz",certainty:"Vollständige Angaben"}).map(([value,label])=>`<option value="${value}" ${p.priority===value?"selected":""}>${label}</option>`).join("")}</select></label><label>Monatsbudget (€)<input data-comparison="monthlyBudget" type="number" min="0" value="${esc(p.monthlyBudget)}" placeholder="Optional"></label><label>Zimmer mindestens<input data-comparison="people" type="number" min="1" step="1" value="${esc(p.people)}" placeholder="Optional"></label><label>Fläche mindestens (m²)<input data-comparison="minArea" type="number" min="0" value="${esc(p.minArea)}" placeholder="Optional"></label></div></section><div id="comparisonAnalysis"></div>`;
}

function renderCompare(){const items=all().filter(o=>compared.has(o.id));$("#compareContent").innerHTML=items.length?'<div class="notice"><span class="notice-icon">i</span><div>Rate ist nur das Modell aus Zins + Anfangstilgung; laufende Betriebskosten und Sanierung sind nicht enthalten. Fehlende Angaben sind nicht null Euro.</div></div>'+compareControls()+'<h2 class="comparison-table-title">Alle Objektdaten im Detail</h2>'+compareRows(items):'<div class="empty"><h3>Noch keine Immobilien ausgewählt</h3><p>Wähle bei einem Angebot „+ Vergleich“ aus. Du kannst bis zu vier Objekte nebeneinander prüfen.</p><button class="primary" data-view="search">Zur Suche</button></div>';if(items.length){$("#comparisonAnalysis").innerHTML=comparisonAnalysis(items);for(const field of $$("[data-comparison]"))field.addEventListener("input",()=>{comparePreferences[field.dataset.comparison]=field.value;$("#comparisonAnalysis").innerHTML=comparisonAnalysis(items)})}}
function setView(next,options={}){
 view=next;$(".compare-dock").classList.toggle("hidden",next==="compare"||!compared.size);
 $$(".view").forEach(el=>el.classList.toggle("hidden",el.id!==next+"Page"));$$(".nav-link").forEach(b=>b.classList.toggle("active",b.dataset.view===next));
 if(next==="desk")Desk.open();else if(next==="saved")renderSaved();else if(next==="compare")renderCompare();else if(next==="calculator")renderMiniCalc(options.calcMode??"buy",options.property);else if(next==="valuation"){if(!$("#valueCity").value)$("#valueCity").value=$("#location").value;regionalMarket()}else renderResults();
 updateCounts();if(!options.noScroll)window.scrollTo({top:0,behavior:"instant"});
}
function refresh(){if(view==="search")renderResults();if(view==="saved")renderSaved();if(view==="compare")renderCompare();if($("#detailDialog").open&&selectedDetail)renderDetail(byId(selectedDetail),true);updateCounts()}
function toggleSave(id){if(!byId(id))return;if(saved.has(id)){saved.delete(id);toast("Aus der Merkliste entfernt")}else{saved.add(id);toast("In der Merkliste gespeichert")}save("saved",[...saved]);refresh()}
function toggleCompare(id){if(!byId(id))return;if(compared.has(id))compared.delete(id);else{if(compared.size>=4){toast("Maximal vier Objekte vergleichen.");return}compared.add(id)}save("compare",[...compared]);refresh()}
function resetFilters(keepLocation=false){if(!keepLocation){$("#location").value="";$("#radius").value="";manualLocation()}$("#type").value="";$("#budget").value="";$("#minPrice").value="";for(const id of ["keyword","minRevenue","minProfit","maxBusinessRent","minEmployees"])$("#"+id).value="";$("#sourceFilter").value="";$("#freshOnly").checked=false;$("#rooms").value="";$("#area").value="";$("#fee").value="";$("#transaction").value="";$("#energy").value="";$("#noCommission").checked=false;$("#knownPrice").checked=false;$("#excludeArchived").checked=true;$("#sort").value="relevance";$("#resultScope").value="";renderResults();requestLiveSearch(true)}
function changeMode(next){if(!modes[next])return;mode=next;filters.type="";$("#budget").value="";$("#minPrice").value="";for(const id of ["keyword","minRevenue","minProfit","maxBusinessRent","minEmployees"])$("#"+id).value="";$("#sourceFilter").value="";$("#freshOnly").checked=false;$("#rooms").value="";$("#fee").value="";$("#transaction").value="";$("#energy").value="";$("#noCommission").checked=false;$("#area").value="";syncMode();renderResults();requestLiveSearch(true)}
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
 }else if(rent){costBlock='<div class="detail-grid">'+metric(o.priceKind==="reported-rent"?"Mietpreis laut Quelle":o.category==="commercial"?"Nettomiete":"Kaltmiete",fmt(o.price))+metric("Warmmiete",fmt(o.warm))+metric("Kaution",fmt(o.deposit))+metric("Optionaler Stellplatz",fmt(o.parking))+metric("Nebenkosten",o.warm!=null&&o.price!=null?fmt(o.warm-o.price):"Offen")+'</div><p class="inline-note">Mietkosten laut Anzeige. Strom, Stellplatz und weitere Vertragskosten können zusätzlich anfallen; Gewerbemieten ggf. zzgl. Umsatzsteuer.</p><button class="primary" data-mini-property="'+esc(o.id)+'" data-mini-mode="'+(o.category==="commercial"?"business":"rent")+'">Kostenmodell öffnen</button>'}
 else if(o.transaction==="offer")costBlock='<p>Die Fläche ist zur Vermarktung gemeldet. Kauf, Miete, Preis und genaue Vertragsbedingungen beim Originalanbieter erfragen.</p>';
 else costBlock='<div class="detail-grid">'+metric("Kaufpreis / Ablöse",fmt(o.price))+metric("Jahresumsatz",fmt(o.annualRevenue))+metric("Jahresgewinn",fmt(o.annualProfit))+metric("Monatliche Gewerbemiete",fmt(o.monthlyRent))+metric("Mitarbeiter",o.employees??"Offen")+metric("Verbindlichkeiten",fmt(o.liabilities))+metric("Mietvertrag","Prüfen")+metric("Bewertung","Offen")+'</div><p class="inline-note">Betriebsübernahme ist keine Grundstücksfinanzierung. Kaufpreis, Ertrag, Vermögenswerte, Verbindlichkeiten und Working Capital separat prüfen.</p><button class="primary" data-mini-property="'+esc(o.id)+'" data-mini-mode="business">Betriebsrechnung öffnen</button>';
 $("#detailContent").innerHTML='<div class="detail-top"><div class="detail-badges">'+badge(label(o),"green")+badge(o.type)+badge(titleStatus(o),o.archived?"warn":"")+'</div><h2>'+esc(o.title)+'</h2><p class="card-location"><span class="pin">⌖</span>'+esc((o.zip?o.zip+" ":"")+o.city+(o.district?" · "+o.district:""))+'</p><div class="price">'+fmt(o.price)+'<small>'+esc(priceLabel(o))+'</small></div><div class="detail-cta"><a class="primary" target="_blank" rel="noopener noreferrer" href="'+esc(safeUrl(o.url))+'">Originalexposé & Kontakt</a><button class="secondary" data-save="'+esc(o.id)+'">'+(saved.has(o.id)?"♥ Gemerkt":"♡ Merken")+'</button><button class="secondary" data-compare="'+esc(o.id)+'">'+(compared.has(o.id)?"✓ Im Vergleich":"+ Vergleichen")+'</button></div><div class="source-box"><strong>'+esc(o.status)+'</strong> · '+esc(o.source)+' · '+("Stand: "+esc(o.updatedAt??"Datum offen"))+'. Verfügbarkeit und Daten direkt beim Anbieter bestätigen. Bewerbungen und Dokumente ausschließlich dort einreichen.</div></div>'+
 '<section class="detail-section"><h3>Objektdaten</h3>'+(o.live&&o.photos?.length?'<div class="live-property-gallery">'+o.photos.map(p=>'<img loading="lazy" referrerpolicy="no-referrer" src="'+esc(safeUrl(p))+'" alt="Objektfoto">').join('')+'</div>':'')+(o.description?'<p>'+esc(o.description)+'</p>':'')+evidence(o)+'<div class="detail-grid">'+metric("Fläche",o.area!=null?num(o.area,2)+" m²":"Offen")+metric("Zimmer",o.rooms!=null?num(o.rooms):"Offen")+metric("Grundstück",o.land!=null?num(o.land)+" m²":"Offen")+metric("Baujahr",o.year??"Offen")+metric("Energieklasse",o.energy??"Offen")+metric("Heizung",o.heating??"Offen")+'</div><p><strong>Zustand:</strong> '+esc(o.condition??"Offen")+'</p><p><strong>Verfügbar:</strong> '+esc(o.available??"Offen – beim Anbieter prüfen")+'</p></section>'+
 '<section class="detail-section"><h3>Vorteile und Risiken</h3><div class="split"><div class="analysis-box"><h4>Was spricht dafür?</h4>'+o.pros.map(t=>point(t)).join("")+'</div><div class="analysis-box"><h4>Was muss geprüft werden?</h4>'+o.cons.map(t=>point(t,true)).join("")+'</div></div></section>'+
 '<section class="detail-section"><h3>'+ (buy?"Kaufnebenkosten & Finanzierung":rent?"Monatliche Kosten & Mietvertrag":biz?"Betriebsdaten & Wirtschaftlichkeit":"Vermarktung & Konditionen")+'</h3>'+costBlock+'</section>'+
 '<section class="detail-section"><h3>'+ (biz?"Übernahme und Betrieb":rent?"Miete und Vertragsbedingungen":"Sanierung, Vermietung & Airbnb")+'</h3><p><strong>Prüfbedarf:</strong> '+esc(o.repair)+'</p><p><strong>'+ (buy?"Mietpotenzial":biz?"Mietvertrag / Betrieb":"Mietkosten") +':</strong> '+esc(o.rental)+'</p>'+(buy&&o.category==="buy"?'<p><strong>Airbnb:</strong> Nur für eine zulässige, separate Einheit relevant. Genehmigung, WEG-Regeln, Gästebeiträge und Vergleichspreise prüfen. Basisszenario ohne Airbnb; im Finanzierungsrechner kann ein eigener Stresstest ergänzt werden.</p>':'')+'</section>'+
 '<section class="detail-section"><h3>Standortqualität · '+esc(o.city)+'</h3>'+localMarket(o)+'<p>'+esc(loc.summary)+'</p><div class="split"><div class="analysis-box"><h4>Standortchancen</h4>'+loc.pros.map(t=>point(t)).join("")+'</div><div class="analysis-box"><h4>Standortrisiken</h4>'+loc.cons.map(t=>point(t,true)).join("")+'</div></div><p><strong>Langfristig:</strong> '+esc(o.value)+' '+esc(loc.outlook)+'</p><a class="secondary" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(o.zip+" "+o.city+(o.district?" "+o.district:""))+'">Lage auf Karte prüfen</a> '+(loc.source?'<a class="link-button" target="_blank" rel="noopener noreferrer" href="'+esc(safeUrl(loc.source))+'">'+esc(loc.sourceName)+'</a>':'')+'</section>'+
 '<section class="detail-section"><h3>Besichtigungs- & Prüfcheckliste</h3><div class="checklist">'+checkList(o).map((t,i)=>'<label><input type="checkbox" data-check-id="'+esc(o.id)+'" data-check-index="'+i+'" '+(checks[o.id]?.includes(i)?"checked":"")+'><span>'+esc(t)+'</span></label>').join("")+'</div></section>'+
 '<section class="detail-section"><h3>Nächster Schritt</h3><p>Die Angaben sind ein Prüfrahmen, keine individuelle Kaufempfehlung oder Wertermittlung. Kontaktiere den Originalanbieter, bevor du Unterlagen, Geld oder persönliche Daten übermittelst.</p><a class="primary" target="_blank" rel="noopener noreferrer" href="'+esc(safeUrl(o.url))+'">Zum Originalanbieter</a>'+'</section>';
 if(keep)$("#detailDialog").scrollTop=oldScroll;
}
function openDetail(id){const o=byId(id);if(!o)return;renderDetail(o);$("#detailDialog").showModal();$("#detailDialog").scrollTop=0}
const defaultCalc={price:279000,state:"Schleswig-Holstein",commission:3.57,notary:1.5,registry:.5,financeFees:false,equity:0,repair:20000,financeRepair:0,zins:4.99,tilgung:2,houseFee:251,other:150,income:0,friendWarm:0,friendCosts:200,vacancy:10,nightPrice:80,nights:0,airCosts:35,airFixed:100,household:0,existingRent:0,living:1800,otherDebt:0,reserve:300,availableCash:0,energyArea:0,energyNeed:0,energyPrice:0,upgrade:0,levy:0,recovered:0,years:10,fullTerm1:25,fullTerm2:30};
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
function calcField(key,label,step=1,help=""){return '<label><span>'+esc(label)+'</span><input data-calc="'+key+'" min="'+(["years","fullTerm1","fullTerm2"].includes(key)?1:0)+'" '+(["years","fullTerm1","fullTerm2"].includes(key)?'max="50"':key==="nights"?'max="30"':["vacancy","airCosts"].includes(key)?'max="100"':'')+' type="number" step="'+step+'" value="'+esc(calc[key])+'">'+(help?'<small>'+esc(help)+'</small>':'')+'</label>'}
function renderCalculator(prop){
 calcMode="buy";$$("[data-calc-mode]").forEach(b=>b.classList.toggle("active",b.dataset.calcMode==="buy"));
 if(prop){calc={...defaultCalc,energyArea:prop.area??0,energyClass:prop.energy,price:prop.price??0,state:prop.state??defaultCalc.state,commission:prop.commission??0,houseFee:prop.fee??0};calc.selected=prop.title+(prop.price==null?" · Preis offen, bitte ergänzen":"");calc.unknownCommission=prop.commission==null;calc.unknownFee=prop.fee==null}
 $("#calculatorContent").innerHTML='<div class="calc-layout"><div class="panel"><h2>Deine Finanzierung</h2>'+(calc.selected?'<div class="state-banner"><strong>'+esc(calc.selected)+'</strong> · Objekt übernommen'+(calc.unknownCommission?" · Courtage offen (0 als Platzhalter)":"")+(calc.unknownFee?" · Hausgeld offen (0 als Platzhalter)":"")+'</div>':'')+'<div class="calc-fields">'+calcField("price","Kaufpreis (€)")+'<label><span>Bundesland</span><select data-calc="state">'+Object.entries(STATES).map(([k,v])=>'<option value="'+esc(k)+'" '+(calc.state===k?"selected":"")+'>'+esc(k)+' · '+num(v,1)+' %</option>').join("")+'</select></label>'+calcField("commission","Käufercourtage (%)",.01)+calcField("notary","Notar (%)",.1,"Modellwert")+calcField("registry","Grundbuch (%)",.1,"Modellwert")+calcField("repair","Sonstige Sanierung (€)",1000)+calcField("upgrade","Energetische Maßnahmen (€)",500,"Nicht im übrigen Budget erfassen")+calcField("levy","WEG-Sonderumlage (€)",100,"Einmalig aus Eigenmitteln")+calcField("financeRepair","Davon mitfinanziert (€)",1000,"Maximal Sanierungsbudget")+calcField("equity","Eigenkapital (€)",.01,"Je nach gewähltem Finanzierungsmodell")+calcField("zins","Sollzins (%)",.01)+calcField("tilgung","Anfangstilgung (%)",.1)+calcField("years","Analysezeitraum (Jahre)")+calcField("fullTerm1","Volltilgung – Laufzeit 1 (Jahre)")+calcField("fullTerm2","Volltilgung – Laufzeit 2 (Jahre)")+calcField("houseFee","Hausgeld inklusive Rücklage (€ / Monat)")+calcField("recovered","Davon erstattet (€ / Monat)",1,"Nur bei Vermietung, nicht doppelt als Miete erfassen")+calcField("energyArea","Energiebezugsfläche (m²)",1,"Fläche laut Ausweis prüfen · Klasse "+(calc.energyClass||"offen"))+calcField("energyNeed","Endenergie (kWh/m² im Jahr)",1,"Nur separat bezahlte Energie eintragen")+calcField("energyPrice","Arbeitspreis (€/kWh)",.01,"Ohne Grundpreis, nicht doppelt im Hausgeld zählen")+calcField("other","Weitere laufende Kosten (€ / Monat)",10,"Nicht doppelt mit Hausgeld zählen")+calcField("household","Haushaltsnetto (€ / Monat)",100)+calcField("existingRent","Weiterlaufende eigene Miete (€)",50)+calcField("living","Lebenshaltung und Fixkosten (€)",50,"Ohne Wohnkosten und Kredite")+calcField("otherDebt","Weitere Kreditraten (€)",50)+calcField("reserve","Monatlicher Sicherheitspuffer (€)",50)+calcField("availableCash","Verfügbare Ersparnisse (€)",1000,"Nur für diesen Kauf verfügbares Kapital")+'</div><h3>Vermietung – optional</h3><div class="calc-fields">'+calcField("income","Andere Kaltmieten (€ / Monat)",50)+calcField("friendWarm","Warmmiete Freund / Einheit (€)",50)+calcField("friendCosts","Davon Betriebskosten (€)",10)+calcField("vacancy","Abschlag für Mietausfall (%)",1)+'</div><h3>Airbnb-Stresstest – optional</h3><p class="inline-note">Nur rechtlich zulässige, separate Einheit. Keine Doppelzählung mit Langzeitmieten. Voreinstellung: keine Einnahmen.</p><div class="calc-fields">'+calcField("nightPrice","Preis je Nacht (€)",5)+calcField("nights","Gebuchte Nächte / Monat",1)+calcField("airCosts","Variable Kosten (%)",1)+calcField("airFixed","Zusätzliche Fixkosten (€)",10)+'</div><p class="calc-note">Mieteinnahmen sind nicht garantiert. Bitte bei Mietobjekten keine Kaufrechnung verwenden; eine Betriebsübernahme erfordert eine separate Unternehmensbewertung.</p></div><div><div class="panel" id="calcOutput"></div><div class="panel" style="margin-top:20px"><h2>Wertentwicklung: Szenarien</h2><div id="valueOutput"></div><p class="calc-note">Stresstest auf Kaufpreis im gewählten Analysezeitraum, nominal, ohne Sanierung, Inflation, Tilgung, Verkaufs- und Steuerkosten; keine Prognose.</p></div><div class="panel" style="margin-top:20px"><h2>Finanzierungspartner</h2><div id="providerOutput"></div><h3>Was Banken zusätzlich prüfen</h3><p class="inline-note">Eigenkapital, Einkommen, Bonität, weitere Kredite und Objektwert. Eine 100-%-Finanzierung des Kaufpreises ist nur ein Modell, keine Zusage.</p><p class="inline-note">Zinsbindung/Restschuld und mögliche Anschlussfinanzierung beachten. Keine individuelle Finanzberatung.</p></div></div></div>';
 if(typeof ExposeAnalysis!=="undefined")ExposeAnalysis.mount(prop);
 if(typeof UsageForecast!=="undefined"){$("#calculatorContent").insertAdjacentHTML("beforeend",UsageForecast.markup());UsageForecast.bind();if(typeof ExposeAnalysis!=="undefined")ExposeAnalysis.syncRent();}
 calculate();
}
function calculate(){
 const n=k=>Math.max(0,Number(calc[k])||0),p=n("price"),repair=n("repair")+n("upgrade"),repairFin=Math.min(repair,n("financeRepair")),taxP=STATES[calc.state]??0,steuer=p*taxP/100,notar=p*n("notary")/100,registry=p*n("registry")/100,broker=p*n("commission")/100,fees=steuer+notar+registry+broker,eq=Math.min(p+(calc.financeFees?fees:0),n("equity")),debt=p+(calc.financeFees?fees:0)-eq+repairFin,cash=eq+(calc.financeFees?0:fees)+repair-repairFin+n("levy"),rateP=rate(debt,n("zins"),n("tilgung")),energy=n("energyArea")*n("energyNeed")*n("energyPrice")/12,recovered=Math.min(n("houseFee"),n("recovered")),running=n("houseFee")+n("other")+energy,housing=running+rateP,friend=Math.max(0,n("friendWarm")-n("friendCosts")),rent=(n("income")+friend+recovered)*(1-Math.min(100,n("vacancy"))/100),nights=Math.min(30,n("nights")),gross=nights*n("nightPrice"),air=nights?gross*(1-Math.min(100,n("airCosts"))/100)-n("airFixed"):0,after=housing-rent-air,transition=after+n("existingRent"),remaining=n("household")-transition,withoutAir=housing-rent+n("existingRent"),rest=n("household")-withoutAir;
 const row=(l,v,cls="")=>'<tr class="'+cls+'"><td>'+esc(l)+'</td><td>'+esc(v)+'</td></tr>';
 const years=validYears(calc.years,10),term1=validYears(calc.fullTerm1,25),term2=validYears(calc.fullTerm2,30);
 const amort=(years)=>{const i=n("zins")/1200;return i===0?debt/(years*12):debt*i/(1-(1+i)**(-years*12))};
 const ratio=housing>0?Math.max(0,Math.min(100,rateP/housing*100)):0;
 $("#calcOutput").innerHTML='<h2>Deine Modellrechnung</h2><div class="calc-kpi"><small>Monatliche Belastung vor Mieteinnahmen</small><strong>'+fmt(housing)+'</strong><small>Kreditrate '+fmt(rateP)+' + laufende Kosten '+fmt(running)+'</small></div><div class="mini-bar"><span style="width:'+ratio+'%;background:#16745e"></span><span style="width:'+(100-ratio)+'%;background:#b4d8c0"></span></div><div class="bar-legend"><span style="--bar:#16745e">Kreditrate</span><span style="--bar:#b4d8c0">Eigentümerkosten</span></div><table class="calc-result-table"><tbody>'+[
 row("Grunderwerbsteuer ("+num(taxP,1)+" %)",fmt(steuer)),row("Notar",fmt(notar,2)),row("Grundbuch",fmt(registry,2)),row("Courtage",fmt(broker)),row("Nebenkosten in % des Kaufpreises",p?num(fees/p*100,2)+" %":"Offen"),row("Hausgeld nach Erstattung vor Ausfall / Monat",fmt(n("houseFee")-recovered)),row("Separate Energie / Monat",energy?fmt(energy):"Nicht angesetzt"),row("WEG-Sonderumlage einmalig",fmt(n("levy"))),row("Sanierung einschließlich Energie",fmt(repair)),row("Kaufnebenkosten gesamt",fmt(fees,2),"total"),row("Gesamter Kapitalbedarf inkl. Sanierung",fmt(p+fees+repair+n("levy")),"total"),row("Erforderliche Eigenmittel (Modell)",fmt(cash),"total"),row("Darlehen",fmt(debt,2)),row("Mietbeitrag nach Abschlag",fmt(rent)),row("Airbnb-Beitrag (vor Steuer)",fmt(air)),row("Monatlich nach Vermietung",fmt(after),"total"),row("Mit weiterlaufender eigener Miete",fmt(transition),"total"),row("Ohne Airbnb, inkl. eigener Miete",fmt(withoutAir)),row("Verbleibendes Netto nach Wohnkosten",n("household")>0?fmt(remaining):"Einkommen ergänzen","total"),row("Rest ohne Airbnb",n("household")>0?fmt(rest):"Offen")
 ].join("")+'</tbody></table><h3>Weitere Finanzierungsszenarien</h3><div class="scenario-grid"><div class="scenario"><small>4 % Zins + '+num(n("tilgung"),1)+' %</small><strong>'+fmt(rate(debt,4,n("tilgung")))+'</strong><small>Kreditrate / Monat</small></div><div class="scenario highlight"><small>'+num(n("zins"),2)+' % + '+num(n("tilgung"),1)+' %</small><strong>'+fmt(rateP)+'</strong><small>Kreditrate / Monat</small></div><div class="scenario"><small>6 % Zins + '+num(n("tilgung"),1)+' %</small><strong>'+fmt(rate(debt,6,n("tilgung")))+'</strong><small>Kreditrate / Monat</small></div></div><table class="calc-result-table"><tbody>'+row("Volltilgung in "+term1+" Jahren",fmt(amort(term1)))+row("Volltilgung in "+term2+" Jahren",fmt(amort(term2)))+'</tbody></table><p class="calc-note">Volltilger: konstante Sollzinsen für die ganze Laufzeit; real ist Zinsbindung ggf. kürzer. Lebenshaltung, Einkommensteuer, größere Reparaturen, Strom und weitere Kredite ggf. zusätzlich. Negatives Ergebnis bedeutet modellierten Überschuss, keine garantierte Rendite.</p>';
 $("#calcOutput").insertAdjacentHTML("beforeend",investmentModel({debt,rateP,n,rent,housing,repair,total:p+fees+repair+n("levy")}));
 if(typeof ExposeAnalysis!=="undefined")ExposeAnalysis.update({p,steuer,notar,registry,broker,fees,eq,debt,cash,rateP,running,years});
 if(typeof UsageForecast!=="undefined")UsageForecast.update({debt,interest:n("zins"),payment:rateP,running,years});
 if(typeof renderProviders==="function")renderProviders({debt,p,cash,housing,rest,remaining,available:n("availableCash"),free:n("household")-n("living")-n("otherDebt")-n("reserve")-n("existingRent"),housingCosts:running,rateP,rate:n("zins"),repayment:n("tilgung")});
 $("#valueOutput").innerHTML='<div class="scenario-grid"><div class="scenario"><small>−2 % jährlich</small><strong>'+fmt(p*.98**years)+'</strong></div><div class="scenario"><small>0 % jährlich</small><strong>'+fmt(p)+'</strong></div><div class="scenario"><small>+2 % jährlich</small><strong>'+fmt(p*1.02**years)+'</strong></div></div>';
}
document.addEventListener("click",e=>{
 const b=e.target.closest("button,a[data-view]");if(!b)return;
 if(b.dataset.view){e.preventDefault();setView(b.dataset.view);return}
 if(b.dataset.mode){changeMode(b.dataset.mode);return}
 if(b.dataset.calcMode){renderMiniCalc(b.dataset.calcMode);return}
 if(b.dataset.miniProperty){const o=byId(b.dataset.miniProperty);$("#detailDialog").close();if(o)setView("calculator",{property:o,calcMode:b.dataset.miniMode});return}
 if(b.dataset.city!==undefined){$("#location").value=b.dataset.city;manualLocation();$("#radius").value=b.dataset.city?"25":"";renderResults();requestLiveSearch();$("#resultsAnchor").scrollIntoView({behavior:"smooth"});return}
 if(b.dataset.save){toggleSave(b.dataset.save);return}
 if(b.dataset.compare){toggleCompare(b.dataset.compare);return}
 if(b.dataset.detail){openDetail(b.dataset.detail);return}
 if(b.dataset.close){$("#"+b.dataset.close).close();return}
 if(b.dataset.planProperty){const o=byId(b.dataset.planProperty);if(o){if($("#detailDialog").open)$("#detailDialog").close();setView("desk");Desk.fromProperty(o);}return}
 if(b.dataset.finance){const o=byId(b.dataset.finance);$("#detailDialog").close();if(o)setView("calculator",{property:o});return}
 if(b.id==="applyFilters"){renderResults();requestLiveSearch(true);$(".results-heading").scrollIntoView?.({behavior:"smooth"});return}
 if(b.id==="navPrev"||b.id==="navNext"){$("#mainNav").scrollBy?.({left:b.id==="navPrev"?-220:220,behavior:"smooth"});return}
 if(b.id==="resetFilters"||b.id==="emptyReset"){resetFilters();return}
 if(b.dataset.resultPage){resultPage=Number(b.dataset.resultPage);loadedThrough=resultPage;renderResults();$("#resultsAnchor").scrollIntoView({behavior:"smooth"});return;}
 if(b.dataset.resultMore!==undefined){loadedThrough++;renderResults();return;}
 if(b.dataset.similarMore!==undefined){similarPage++;renderResults();return;}
 if(b.dataset.searchAllTypes!==undefined){$("#type").value="";renderResults();requestLiveSearch(true);return;}
 if(b.dataset.searchRadius!==undefined){const distances=[5,10,25,50,100];$("#radius").value=String(distances.find(n=>n>filters.radius)||100);renderResults();requestLiveSearch(true);return;}
 if(b.id==="coveragePortals"||b.id==="emptyPortals"){$("#portalPanel").open=true;$("#portalPanel").scrollIntoView({behavior:"smooth"});return}
 if(b.id==="clearCompare"){compared.clear();save("compare",[]);refresh();return}
});
$("#resultScope").addEventListener("change",()=>{resultPage=1;loadedThrough=1;similarPage=0;renderResults();});
$("#searchForm").addEventListener("submit",e=>{e.preventDefault();renderResults();requestLiveSearch(true);$("#resultsAnchor").scrollIntoView({behavior:"smooth"})});
["radius","type","budget","minPrice","keyword","minRevenue","minProfit","maxBusinessRent","minEmployees","sourceFilter","freshOnly","transaction","rooms","area","fee","energy","noCommission","knownPrice","excludeArchived","sort"].forEach(id=>$("#"+id).addEventListener("change",()=>{renderResults();requestLiveSearch();}));
let requestId=0;
function manualLocation(){
 requestId++;
 $("#geoStatus").textContent="Deutschland · Ort oder PLZ manuell eingeben.";
}
function suggestLocations(input){
 $("#cities").innerHTML=Germany.suggest(input.value).map(v=>'<option value="'+esc(v)+'"></option>').join("");
}
$("#location").addEventListener("input",()=>{manualLocation();const value=$("#location").value.trim();$("#radius").value=value&&!/^\d{5}(?:\s|$)/.test(value)?"25":"";suggestLocations($("#location"))});
$("#location").addEventListener("change",()=>{renderResults();requestLiveSearch();});
$("#locate").addEventListener("click",()=>{
 const id=++requestId;
 const fallback=()=>{
  if(id!==requestId)return;
  $("#geoStatus").textContent="Standort nicht verfügbar oder außerhalb Deutschlands. Bitte Ort oder PLZ manuell eingeben.";
  $("#location").focus?.();
 };
 $("#geoStatus").textContent="Standort wird einmalig ermittelt …";
 try {
  if(!globalThis.navigator?.geolocation)return fallback();
  navigator.geolocation.getCurrentPosition(({coords})=>{
   if(id!==requestId)return;
   $("#radius").value="25";
   const p=Germany.nearest(coords);
   if(!p)return fallback();
   const city=p[5]||p[1];
   const cityPlace=Germany.resolve(city);
   $("#location").value=cityPlace.error?p[0]+" "+p[1]:city;
   $("#geoStatus").textContent="Nächster Ort laut Ortsdaten · alle PLZ des gewählten Orts, sofern eindeutig. Koordinaten werden nicht gespeichert.";
   renderResults();requestLiveSearch();
  },fallback,{timeout:10000,maximumAge:60000,enableHighAccuracy:false});
 }catch{fallback()}
});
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

function validYears(value,fallback){const years=Number(value);return Number.isInteger(years)&&years>=1&&years<=50?years:fallback;}
function investmentModel({debt,rateP,n,rent,housing,repair,total}) {
 const interest = n("zins")/1200,years=validYears(n("years"),10);
 let balance = debt;
 for(let month=0;month<years*12;month++) balance=Math.max(0,balance*(1+interest)-rateP);
 const margin = n("nightPrice")*(1-Math.min(100,n("airCosts"))/100);
 const nightsNeeded = Math.max(0,housing-rent+n("airFixed"));
 const nights = nightsNeeded===0 ? 0 : margin>0 ? Math.ceil(nightsNeeded/margin) : Infinity;
 const stress = housing+debt*2/1200-rent*.8;
 return '<h3>Investition im Stresstest</h3><div class="detail-grid">'+
   metric("Restschuld nach "+years+" Jahren",fmt(balance))+
   metric("Sanierung mit 20 % Puffer",fmt(repair*1.2))+
   metric("Zusätzliche Eigenmittel im Stressfall",fmt(repair*.2))+
   metric("Objektüberschuss vor Kredit und Steuern / Jahr",fmt((rent-housing+rateP)*12))+metric("Mietbeitrag inkl. Erstattungen pro Jahr / Gesamtkosten",total>0&&n("price")>0?num(rent*1200/total,2)+" %":"Offen")+
   metric("Monatlicher Fehlbetrag im Stressfall",fmt(Math.max(0,stress)),stress>0)+
   metric("Airbnb zur Kostendeckung / Monat",nights>30?"Nicht erreichbar":nights+" Nächte",nights>30)+
   '</div><p class="inline-note">Restschuld bei konstanter Rate und konstantem Zins. Stressfall ab Kauf mit 2 Prozentpunkten mehr Zins, 20 % weniger Mietbeitrag und ohne Airbnb. Sanierungspuffer einmalig separat. Airbnb deckt im Basismodell die verbleibenden Objektkosten inklusive Kreditrate und Zusatzkosten bei maximal 30 Nächten. Vor Steuern, ohne private Ausgaben.</p>';
}

var liveTimer,liveRequest=0,lastLiveSignature='',liveCursor=null;
function requestLiveSearch(force=false,cursor=null){
 clearTimeout(liveTimer);const request=++liveRequest;const status=$('#liveSearchStatus');
 if(!['buy','commercial','rent','business'].includes(mode)||filters.place?.error){currentLiveIds.clear();lastLiveSignature='';status.textContent='';renderResults();return;}
 const place=filters.place,number=v=>v===''?undefined:Number(v);
 const body={category:mode,source:filters.source||undefined,transaction:filters.transaction||undefined,city:place.city||undefined,zip:place.zip||undefined,radius:filters.radius||undefined,type:filters.type||undefined,budget:number(filters.budget),minPrice:number(filters.minPrice),area:number(filters.area),rooms:number(filters.rooms)};
 if(mode==='business')Object.assign(body,{source:filters.source||undefined,keyword:filters.keyword||undefined,minRevenue:number(filters.minRevenue),minProfit:number(filters.minProfit),maxBusinessRent:number(filters.maxBusinessRent),minEmployees:number(filters.minEmployees),noCommission:filters.noCommission?'true':undefined,knownPrice:filters.knownPrice?'true':undefined,fresh:filters.fresh?'true':undefined,sort:filters.sort});
 const signature=JSON.stringify(body);if(!cursor&&!force&&signature===lastLiveSignature){status.textContent=searchRows().filter(o=>o.live&&matches(o)).length+' passende Live-Angebote für diese Filter.';return;}
 if(!cursor){currentLiveIds.clear();liveCursor=null;lastLiveSignature='';renderResults();}
 status.textContent='Angebote werden gesucht …';
 liveTimer=setTimeout(async()=>{try{const response=await fetch('https://mrxs-imac.snake-mulley.ts.net/api/public/live-search',{method:'POST',headers:{'Content-Type':'application/json','X-ImmoKompass':'local'},body:cursor?JSON.stringify({...body,cursor}):signature});const data=await response.json();if(!response.ok||!Array.isArray(data.listings))throw Error('Live-Suche derzeit nicht verfügbar');if(request!==liveRequest)return;
 const states={BW:'Baden-Württemberg',BY:'Bayern',BE:'Berlin',BB:'Brandenburg',HB:'Bremen',HH:'Hamburg',HE:'Hessen',MV:'Mecklenburg-Vorpommern',NI:'Niedersachsen',NW:'Nordrhein-Westfalen',RP:'Rheinland-Pfalz',SL:'Saarland',SN:'Sachsen',ST:'Sachsen-Anhalt',SH:'Schleswig-Holstein',TH:'Thüringen'};
 for(const row of data.listings){const point=Germany.point(row);if(point){liveListings.set(row.id,{...row,state:states[point[4]]});currentLiveIds.add(row.id);}}
 liveCursor=data.nextCursor||null;lastLiveSignature=signature;filters.type=$('#type').value;syncMode();renderResults();const matching=searchRows().filter(o=>o.live&&matches(o)).length;status.textContent=matching+' passende aktuelle Angebote · '+data.listings.length+' Anbieter-Ergebnisse geprüft (Ort, Objektart und Filter abgeglichen).'+(data.total>data.listings.length?' Weitere Angebote ggf. beim Anbieter.':'');if(mode==='business'&&data.sourceUnavailable)status.textContent='Keine passenden Angebote aus freigegebenen Unternehmens-Datenfeeds. Die kostenlose bundesweite Nachfolgebörse kannst du direkt durchsuchen.';if(data.unavailableProviders)status.append(document.createTextNode(' · Einige Quellen vorübergehend nicht erreichbar.'));if(data.moreUrl&&safeUrl(data.moreUrl)!=='#'){const link=document.createElement('a');link.href=safeUrl(data.moreUrl);link.target='_blank';link.rel='noopener noreferrer';link.textContent=mode==='business'?' Bundesweite Unternehmensbörse öffnen ↗':' Alle Angebote beim Anbieter ↗';status.append(link);}if(liveCursor){const button=document.createElement('button');button.className='secondary';button.textContent=mode==='business'?'Weitere Unternehmensangebote laden':'Weitere aktuelle Angebote laden';button.onclick=()=>requestLiveSearch(true,liveCursor);status.append(button);}if(mode==='rent'&&data.listings.some(o=>o.locationPrecision==='city'))status.append(document.createTextNode(' · Bei einigen Mietangeboten ist die PLZ offen. Entfernungen sind dort nicht bestätigt.'));
 }catch{if(request===liveRequest)status.textContent='Aktuelle Angebote konnten gerade nicht geladen werden. Falls das dauerhaft so bleibt, blockiert möglicherweise ein Werbe-/Tracking-Blocker, ein privater Modus oder eine Netzwerkfilterung die Live-Verbindung – versuche es ohne Erweiterungen, in einem anderen Browser oder nutze unten die externen Portale. Gespeicherte Anzeigen bleiben sichtbar.';}},300);
}
