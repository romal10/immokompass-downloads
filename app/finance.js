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
$("#valueCalc").addEventListener("click",()=>{
 const city=normalize($("#valueCity").value),type=$("#valueType").value,area=Number($("#valueArea").value),price=Number($("#valuePrice").value),repair=Math.max(0,Number($("#valueRepair").value)||0);
 const raw=$("#valueComps").value.trim();
 let values=raw?raw.split(/[;,\s]+/).filter(Boolean).map(Number):all().filter(o=>!o.archived&&o.transaction==="buy"&&o.type===type&&(normalize(o.city)===city||o.zip===city)&&o.area>0&&o.price>0&&!(o.price===price&&o.area===area)).map(o=>o.price/o.area);
 const out=$("#valuationResult");
 if(!(area>0)||values.length<3||values.some(v=>!Number.isFinite(v)||v<=0)){out.innerHTML='<h2>Keine belastbare Schätzung</h2><p>Mindestens drei gültige, geeignete Vergleichspreise und eine positive Wohnfläche sind erforderlich. Fehlende Angaben werden nicht erfunden.</p>';return;}
 values=values.sort((a,b)=>a-b);const mid=Math.floor(values.length/2),median=values.length%2?values[mid]:(values[mid-1]+values[mid])/2;
 const base=median*area;const adj=Math.max(0,base-repair);
 out.innerHTML='<h2>Unverbindliche Modellspanne</h2><div class="calc-kpi"><small>Median der Vergleichsangebote × Wohnfläche</small><strong>'+fmt(base)+'</strong><small>'+values.length+' Vergleichswerte · '+fmt(median)+'/m² · '+(raw?'eigene Eingabe':'lokaler Angebotsbestand')+'</small></div><div class="scenario-grid"><div class="scenario"><small>Niedrig</small><strong>'+fmt(values[0]*area)+'</strong></div><div class="scenario highlight"><small>Median</small><strong>'+fmt(base)+'</strong></div><div class="scenario"><small>Hoch</small><strong>'+fmt(values.at(-1)*area)+'</strong></div></div><div class="detail-grid">'+metric("Nach einfachem Sanierungsabschlag",fmt(adj))+metric("Sanierung je m²",fmt(repair/area,2))+metric("Angebot inkl. Arbeiten über / unter Median",price>0?fmt(price+repair-base):"Offen",price>0&&price+repair>base)+metric("Spannweite relativ zum Median",num((values.at(-1)-values[0])/median*100)+" %")+metric("Angebot gegenüber Median",price>0?num((price/base-1)*100,1)+" %":"Offen")+'</div><p class="inline-note">Angebotspreise, keine Transaktionspreise. Sanierung ist ein pauschaler Szenarioabschlag und kann bereits im Vergleichspreis berücksichtigt sein. Keine belastbare Aussage über Verkehrswert, Beleihungswert oder Wertsteigerung.</p>';
});
