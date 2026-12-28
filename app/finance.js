"use strict";
const financingProviders=[
 {name:"Interhyp",kind:"Unabhängiger Finanzierungsvergleich",url:"https://www.interhyp.de/",detail:"Angebote verschiedener Finanzierungspartner vergleichen."},
 {name:"Dr. Klein",kind:"Finanzierungsvermittlung",url:"https://www.drklein.de/baufinanzierung.html",detail:"Beratung und Vergleich von Finanzierungsangeboten."},
 {name:"ING",kind:"Bank",url:"https://www.ing.de/baufinanzierung/",detail:"Eigene Baufinanzierungsangebote prüfen."},
 {name:"Sparkasse",kind:"Regionaler Bankkontakt",url:"https://www.sparkasse.de/pk/produkte/immobilie/baufinanzierung.html",detail:"Regionale Beratung und Objektfinanzierung."},
 {name:"Commerzbank",kind:"Bank",url:"https://www.commerzbank.de/privatkunden/produkte/baufinanzierung/",detail:"Baufinanzierung und Beratung."},
 {name:"KfW",kind:"Förderprogramme",url:"https://www.kfw.de/inlandsfoerderung/Privatpersonen/",detail:"Fördervoraussetzungen für Kauf, Neubau und Sanierung abgleichen; Antrag meist über Finanzierungspartner."},
 {name:"Verbraucherzentrale",kind:"Unabhängige Verbraucherberatung",url:"https://www.verbraucherzentrale.de/wissen/geld-versicherungen/bau-und-immobilienfinanzierung",detail:"Budget und Finanzierung vor der Vermittlung kritisch prüfen."}
];
function renderProviders(c){
 const el=$("#providerOutput");if(!el)return;
 const entered=Number(calc.household)>0;
 const residual=c.free-c.housing;const stress=c.free-(c.debt*(c.rate+2+c.repayment)/1200+c.housingCosts);
 const cap=Math.max(0,c.free-c.housingCosts);const maxDebt=(c.rate+c.repayment)>0?cap*1200/(c.rate+c.repayment):0;
 const risky=!entered||residual<0||stress<0||c.available<c.cash||c.p<=0||c.debt/c.p>.9;
 const order=risky?[6,0,1,5,3,2,4]:[0,1,3,2,4,5,6];
 el.innerHTML='<div class="state-banner"><strong>'+(!entered?'Nettoeinkommen ergänzen':risky?'Zuerst Budget und Risiken klären':'Modellbudget positiv – Konditionen vergleichen')+'</strong><p>Ohne ungesicherte Miet- und Airbnb-Einnahmen; keine Bankzusage.</p></div><div class="detail-grid">'+metric("Max. modellierte Kreditrate",entered?fmt(cap):"Offen")+metric("Freies Budget nach allen Kosten",entered?fmt(residual):"Offen",residual<0)+metric("Rest bei +2 %-Punkten Zins",entered?fmt(stress):"Offen",stress<0)+metric("Eigenmittel-Lücke",fmt(Math.max(0,c.cash-c.available)),c.cash>c.available)+metric("Modell-Darlehensrahmen",entered?fmt(maxDebt):"Offen")+'</div><p class="inline-note">Reihenfolge nach Bedarf, nicht nach Bankkonditionen, Einkommenstarif oder Annahmewahrscheinlichkeit. Keine Provision oder Zusage; Eingaben bleiben im Rechner.</p><div class="provider-list">'+order.map(i=>{const x=financingProviders[i];return '<a class="provider-card" href="'+x.url+'" target="_blank" rel="noopener noreferrer"><strong>'+esc(x.name)+'</strong><small>'+esc(x.kind)+'</small><p>'+esc(x.detail)+'</p><span>Offizielle Website ↗</span></a>'}).join("")+'</div>';
}
function renderQuality(t){
 const quality=[
 ["Lage",Boolean(t.location),"Konkrete Mikrolage, Verkehr, Schulen und Nachfrage prüfen."],
 ["Wohnfläche",t.area>0,"Genehmigte Wohnfläche und Grundriss bestätigen."],
 ["Baujahr",t.year>0,"Baujahr, Modernisierung, Dach und Leitungen prüfen."],
 ["Zustand",Boolean(t.condition),t.condition==="sanierung"?"Sanierung priorisieren, Angebote und Bausubstanz prüfen.":"Zustandsprüfung durch Besichtigung und Fachkundige."],
 ["Energie",Boolean(t.energy),["F","G","H"].includes(t.energy)?"Hoher energetischer Prüfbedarf; Energieausweis und Heizkosten prüfen.":"Energieausweis, Heizung und Verbrauch bestätigen."],
 ["Kaufpreis",t.price>0,"Originalangebot und Kaufnebenkosten bestätigen."],
 ["Sanierung",t.repair!=null,"Kostenangebote erstellen; keine Schätzung als Tatsache verwenden."],
 ["Eigentümerkosten",t.fee!=null,"Hausgeld, Rücklagen, nicht umlagefähige Kosten, Sonderumlagen prüfen."]
 ];const count=quality.filter(x=>x[1]).length;
 $("#valuationQuality").innerHTML='<h2>Objektqualität & Prüfung</h2><div class="state-banner"><strong>'+count+' von '+quality.length+' Bewertungsmerkmalen angegeben</strong><p>Vollständigkeit der Daten, kein Qualitätsurteil über die Immobilie.</p></div><div class="report-meter"><span style="width:'+(count/quality.length*100)+'%"></span></div>'+quality.map(([name,known,description])=>'<div class="report-check"><strong class="report-quality '+(known?'':'warning')+'">'+(known?'Bekannt':'Offen')+'</strong><div><strong>'+esc(name)+'</strong><br><small>'+esc(description)+'</small></div></div>').join("");
}
function renderYield(t){
 const r=ValuationCore.yieldModel(t),el=$("#valuationYield");
 el.innerHTML='<h2>Wirtschaftlichkeit</h2>'+(!r.ok?'<p>Für die Bruttomietrendite müssen Kaufpreis und bestätigte monatliche Kaltmiete bekannt sein.</p>':'<div class="detail-grid">'+metric("Bruttomietrendite (Kaufpreis)",num(r.gross*100,2)+" %")+metric("Netto-Rendite vor Steuer & Finanzierung",r.net==null?"Offen":num(r.net*100,2)+" %")+metric("Gesamtinvestition",r.investment==null?"Offen":fmt(r.investment))+metric("Modell-Nettoertrag / Jahr",r.annual==null?"Offen":fmt(r.annual))+'</div><p class="inline-note">Netto-Modell nur bei vollständiger Angabe von Kaufnebenkosten, Sanierung, Eigentümerkosten und Leerstand. Keine künftige Miet- oder Renditezusage.</p>');
 if(t.price>0)el.innerHTML+='<h3>10-Jahres-Szenarien (nominal)</h3><div class="scenario-grid"><div class="scenario"><small>−2 % p. a.</small><strong>'+fmt(t.price*.98**10)+'</strong></div><div class="scenario highlight"><small>0 % p. a.</small><strong>'+fmt(t.price)+'</strong></div><div class="scenario"><small>+2 % p. a.</small><strong>'+fmt(t.price*1.02**10)+'</strong></div></div><p class="inline-note">Reine Stresstests, keine Prognose; ohne Steuern, Kauf-/Verkaufskosten und Finanzierung.</p>';
}
function renderValuation(target,report){
 const out=$("#valuationResult");
 if(!report.ok){out.innerHTML='<h2>Keine belastbare Modellspanne</h2><p class="state-banner">'+esc(report.reason)+'</p><p>Keine Zahl wird aus fehlenden, unpassenden oder veralteten Angaben erzeugt. Bitte geeignete Vergleichswerte ergänzen.</p>'+renderExcluded(report);return;}
 const pct=report.offerGap==null?"Offen":(report.offerGap>0?"+":"")+num(report.offerGap*100,1)+" %";
 const desc=report.sourceKind==="sale"?"Eigene, als Kaufpreise gekennzeichnete Datensätze (nicht verifiziert)":"Angebotspreis-Indikation – keine Verkaufspreise";
 out.innerHTML='<h2>Bewertungsbericht</h2><span class="report-quality warning">Unsicherheit: '+esc(report.uncertainty)+'</span><div class="calc-kpi"><small>'+esc(desc)+'</small><strong>'+fmt(report.base)+'</strong><small>Gewichteter Median '+fmt(report.median)+'/m² · '+report.accepted.length+' geeignete Vergleiche</small></div><div class="scenario-grid"><div class="scenario"><small>Untere Spanne</small><strong>'+fmt(report.rangeLow)+'</strong></div><div class="scenario highlight"><small>Orientierung</small><strong>'+fmt(report.base)+'</strong></div><div class="scenario"><small>Obere Spanne</small><strong>'+fmt(report.rangeHigh)+'</strong></div></div><p class="inline-note">Spanne: '+esc(report.rangeMethod)+'; keine statistische Konfidenzgrenze. Nicht automatisch auf andere Mikrolagen übertragbar.</p><div class="detail-grid">'+metric("Angebot vs. Modell-Median",pct)+metric("Separater Sanierungsabschlag",report.repairAdjusted==null?"Offen":fmt(report.repairAdjusted))+metric("Zeitangaben vorhanden",report.dated+" / "+report.accepted.length)+metric("Flächenangaben vorhanden",report.areaKnown+" / "+report.accepted.length)+'</div><div class="market-info">Sanierungsabschlag als separates Szenario nur für noch nicht eingepreiste Arbeiten; keine doppelte Berücksichtigung. Lage, Alter, Qualität, Grundstück und Rechte müssen fachlich nachbewertet werden.</div><h3>Verwendete Vergleiche</h3><div class="report-comps"><table><thead><tr><th>Quelle</th><th>€/m²</th><th>Fläche</th><th>Hausgeld</th><th>Datenstand</th></tr></thead><tbody>'+report.accepted.map(x=>'<tr><td>'+(x.url?'<a target="_blank" rel="noopener noreferrer" href="'+esc(safeUrl(x.url))+'">'+esc(x.source)+'</a>':esc(x.source))+'</td><td>'+fmt(x.ppm)+'</td><td>'+(x.area?num(x.area)+" m²":"Offen")+'</td><td>'+(typeof x.fee==='number'?fmt(x.fee)+'/Mon.':'Offen')+'</td><td>'+esc(x.date?String(x.date).slice(0,10):"Offen")+'</td></tr>').join("")+'</tbody></table></div><p class="inline-note">Datenstand bezeichnet die verfügbare Beobachtung, nicht zwingend das Veröffentlichungs- oder Kaufdatum. Hausgeldangaben müssen auf gleiche Kostenbestandteile geprüft werden.</p>'+(report.accepted.some(x=>typeof target.fee==='number'&&typeof x.fee==='number'&&Math.abs(x.fee-target.fee)>100&&Math.abs(x.fee-target.fee)>target.fee*.3)?'<p class="state-banner">Hausgelder der Vergleiche weichen erheblich ab. Gesamtkosten und Rücklagen gesondert vergleichen.</p>':'')+renderExcluded(report)+'<p class="inline-note">Methode: gewichteter Median, Gewichtung nach Flächenähnlichkeit und Datenalter; bei mindestens acht Vergleichsobjekten statistische Ausreißerprüfung (1,5 × IQR). Keine Verkehrswertermittlung nach ImmoWertV, kein Beleihungswert.</p><button class="secondary" id="printValuation">Bewertungsbericht drucken / PDF</button>';
 $("#printValuation").addEventListener("click",()=>window.print());
}
function renderExcluded(r){if(!r.excluded.length)return "";const reasons={};r.excluded.forEach(x=>reasons[x.reason]=(reasons[x.reason]??0)+1);return '<h3>Ausgeschlossene Vergleiche</h3><p class="inline-note">'+Object.entries(reasons).map(([k,v])=>esc(k)+": "+v).join(" · ")+'</p>'}
const optionalValNumber=id=>{const value=$(id).value.trim(),n=Number(value);return value!==""&&Number.isFinite(n)&&n>=0?n:null;};
$("#valueCalc").addEventListener("click",()=>{
 const place=regionalMarket();
 const raw=$("#valueComps").value.trim();
 const target={location:$("#valueCity").value.trim(),type:$("#valueType").value,kind:$("#valueKind").value||"ask",area:optionalValNumber("#valueArea"),price:optionalValNumber("#valuePrice"),repair:optionalValNumber("#valueRepair"),year:optionalValNumber("#valueYear"),energy:$("#valueEnergy").value,condition:$("#valueCondition").value,land:optionalValNumber("#valueLand"),fee:optionalValNumber("#valueFee"),rent:optionalValNumber("#valueRent"),owner:optionalValNumber("#valueOwner"),vacancy:optionalValNumber("#valueVacancy"),fees:optionalValNumber("#valueFees")};
 renderQuality(target);renderYield(target);
 try{
  const rows=raw?ValuationCore.parseManual(raw,target.kind):target.kind==="sale"?[]:all().filter(o=>place.center&&Germany.matches(o,place)&&!(o.price===target.price&&o.area===target.area));
  renderValuation(target,ValuationCore.evaluate(target,rows));
 }catch(error){$("#valuationResult").textContent=error.message;}
});

const marketSources={
 Pinneberg:["Gutachterausschuss Kreis Pinneberg","https://www.schleswig-holstein.de/gaa/DE/wir_ueber_uns/Gutachterausschuesse/gaPinneberg.html"],
 "Clausthal-Zellerfeld":["Gutachterausschuss · Geschäftsstelle Goslar","https://www.lgln.niedersachsen.de/startseite/wir_uber_uns_amp_organisation/organisation_amp_kontakt/rd_northeim/katasteramt_goslar/katasteramt-goslar-und-geschaftsstelle-gutachterausschuss-ansprechpersonen-160478.html"],
 Hamburg:["Immobilienmarktbericht Hamburg 2026 · Abschnitt 3.3","https://dokumente.hamburg.de/resource/blob/1166868/3039802c93be48167a41165fd07eb17b/d-immobilienmarktbericht-2026-data.pdf#page=41",6345],
 Berlin:["Gutachterausschuss Berlin · Bericht 2025/26","https://www.berlin.de/gutachterausschuss/_assets/amarktinformationen/amarktanalyse/04-03-010-2500.pdf?ts=1785761756#page=59",5511],
 München:["Gutachterausschuss München","https://stadt.muenchen.de/infos/gutachterausschussmuenchen.html"]
};
function regionalMarket(){
 const place=Germany.resolve($("#valueCity").value);
 const source=marketSources[place.city]||(place.state==="NI"?["Grundstücksmarktberichte Niedersachsen","https://immobilienmarkt.niedersachsen.de/grundstuecksmarktberichte"]:null);
 $("#regionalLinks").innerHTML=source?'<a rel="noopener noreferrer" target="_blank" href="'+esc(source[1])+'">'+esc(source[0])+' ↗</a>':esc(place.error||"Örtlichen Ausschuss und Stichtag über das Landesportal prüfen.");
 const readNumber=id=>Math.max(0,Number($("#"+id).value)||0);
 const plot=readNumber("plot"),brw=readNumber("brw"),date=$("#brwDate").value;
 const amount=readNumber("valuePrice"),area=readNumber("valueArea");
 const official=$("#valueType").value==="Wohnung"&&source?.[2];
 const manual=readNumber("reportPrice");
 let html="";
 if(place.center){
  if(official)html+='<p>Eigentumswohnungen · Stadtmittel 2025 '+fmt(official)+'/m²'+(place.city==="Berlin"?" (ohne Paketverkäufe)":"")+'. Keine Bewertung der Mikrolage.</p>';
  const benchmark=manual||official;
  if(benchmark&&amount&&area)html+=metric("Angebot gegenüber "+(manual?"eigener Marktreferenz":"Stadtmittel 2025"),num((amount/area/benchmark-1)*100,1)+" %");
  if(plot||brw)html+=plot&&brw&&date?metric("Bodenwert zum "+date+" · einfache Näherung",fmt(plot*brw)):"<p>Grundstücksfläche, Richtwert und Stichtag ergänzen.</p>";
 }else if(plot||brw||manual)html="<p>Bitte zuerst einen deutschen Ort auswählen.</p>";
 $("#landResult").innerHTML=html+"<p class='inline-note'>Richtwert × Grundstücksfläche ohne Anpassungen. Bodenwert separat betrachten, nicht zum Wohnungsvergleich addieren. Eingaben aus BORIS-D und Marktbericht selbst prüfen.</p>";
 return place;
}
for(const id of ["valueCity","valueType","valueArea","valuePrice","plot","brw","brwDate","reportPrice","valueComps","valueRepair","valueKind","valueYear","valueEnergy","valueCondition","valueLand","valueFee","valueRent","valueOwner","valueVacancy","valueFees"]){
 $("#"+id).addEventListener("input",()=>{
  if(id==="valueCity"){
   suggestLocations($("#valueCity"));
   for(const k of ["plot","brw","brwDate","reportPrice","valueComps"])$("#"+k).value="";
  }
  $("#valuationResult").innerHTML="<p>Angaben geändert. Bitte neu berechnen.</p>";
  regionalMarket();
 });
}

