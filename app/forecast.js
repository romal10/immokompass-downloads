"use strict";
const UsageForecast=(()=>{
 const inputs={rent:"",vacancy:5,reimbursement:0,nightPrice:80,nights:0,platform:15,nightCost:10,shortFixed:100,otherHome:0,rentGrowth:0,costGrowth:0,buildingBase:"",afaRate:"",deductible:"",taxRate:"",lossUse:"no",services:0,craft:0,taxDue:""};
 const optional=(v)=>v===""||v==null?null:Number(v);
 const numeric=v=>Math.max(0,Number(v)||0);
 const clamp=(v,max)=>Math.min(max,numeric(v));
 function simulate(model,settings){
  const years=model.years,rate=model.interest/1200;
  let debt=model.debt,remainingBasis=optional(settings.buildingBase);
  const annual=[];
  for(let y=0;y<years;y++){
   let interest=0,principal=0;
   for(let m=0;m<12;m++){
    const charge=debt*rate,pay=Math.min(debt+charge,model.payment);
    interest+=charge;principal+=Math.max(0,pay-charge);debt=Math.max(0,debt+charge-pay);
   }
   const factor=(1+clamp(settings.costGrowth,20)/100)**y,rentFactor=(1+clamp(settings.rentGrowth,20)/100)**y;
   const cost=model.running*12*factor,repayment=interest+principal;
   const rent=optional(settings.rent),rates=optional(settings.taxRate),afaRate=optional(settings.afaRate),deductible=optional(settings.deductible);
   const afa=remainingBasis===null||afaRate===null?null:Math.min(remainingBasis,numeric(settings.buildingBase)*clamp(afaRate,100)/100);
   if(afa!==null)remainingBasis-=afa;
   const eligibleCredit=Math.min(4000,numeric(settings.services)*.2)+Math.min(1200,numeric(settings.craft)*.2);
   const ownCredit=eligibleCredit===0?0:optional(settings.taxDue)===null?null:Math.min(numeric(settings.taxDue),eligibleCredit);
   const longRevenue=rent===null?null:(rent+numeric(settings.reimbursement))*12*(1-clamp(settings.vacancy,100)/100)*rentFactor;
   const shortRevenue=numeric(settings.nightPrice)*clamp(settings.nights,30)*12*rentFactor;
   const shortCosts=(shortRevenue*clamp(settings.platform,100)/100+clamp(settings.nights,30)*numeric(settings.nightCost)*12*factor+numeric(settings.shortFixed)*12*factor);
   function scenario(revenue,extra,own=false){
    const cash=revenue===null?null:revenue-cost-extra-repayment;
    const taxable=own||revenue===null||afa===null||deductible===null?null:revenue-interest-Math.min(cost,deductible*12*factor)-extra-afa;
    const tax=own?(ownCredit===null?null:-ownCredit):taxable===null||rates===null?null:taxable>=0?taxable*clamp(rates,100)/100:settings.lossUse==="yes"?taxable*clamp(rates,100)/100:0;
    const afterTax=cash===null||tax===null?null:cash-tax;
    return {revenue,operating:cost+extra,repayment,interest,principal,cash,taxable,tax,afterTax,householdCash:cash===null?null:cash-(own?0:numeric(settings.otherHome)*12),householdAfterTax:afterTax===null?null:afterTax-(own?0:numeric(settings.otherHome)*12)};
   }
   annual.push({year:y+1,debt,afa,own:scenario(0,0,true),long:scenario(longRevenue,0),short:scenario(shortRevenue,shortCosts)});
  }
  return annual;
 }
 const money=v=>v==null?'Offen':fmt(v,2);
 const field=(key,label,max,step=1)=>`<label>${esc(label)}<input type="number" data-forecast="${key}" min="0" ${max!=null?'max="'+max+'"':''} step="${step}" value="${esc(inputs[key])}" placeholder="Offen"></label>`;
 function markup(){return `<section class="panel forecast-panel" id="usageForecast"><h2>Nutzung vergleichen · Prognose</h2><p>Was bleibt von der Miete nach Kreditrate und laufenden Kosten? Alle Szenarien nutzen denselben Kaufpreis und das gewählte Darlehen.</p><div class="forecast-inputs">
 ${field('rent','Dauervermietung: Kaltmiete / Monat (€)',null,1)}${field('vacancy','Mietausfall (%)',100)}${field('reimbursement','Nebenkosten-Erstattung / Monat (€)',null)}${field('otherHome','Eigene alternative Wohnkosten / Monat (€)',null)}
 ${field('nightPrice','Airbnb: Nettoerlös pro Nacht (€)',null)}${field('nights','Belegte Nächte / Monat',30)}${field('platform','Plattform / variable Gebühren (%)',100)}${field('nightCost','Zusatzkosten je Nacht (€)',null)}${field('shortFixed','Zusätzliche Airbnb-Fixkosten / Monat (€)',null)}${field('rentGrowth','Einnahmenwachstum p. a. (%)',20,.1)}${field('costGrowth','Kostenwachstum p. a. (%)',20,.1)}</div>
 <details class="forecast-tax"><summary>Steuerannahmen und erforderliche Unterlagen</summary><p>Für die Vermietung gehören nur tatsächlich abzugsfähige Beträge in das Modell. Beträge ohne Belege oder mit gemischter Nutzung gesondert prüfen.</p><div class="forecast-inputs">${field('buildingBase','AfA-Bemessungsgrundlage Gebäude (€)',null)}${field('afaRate','Bestätigter AfA-Satz jährlich (%)',100,.1)}${field('deductible','Abzugsfähiger Anteil laufender Kosten / Monat (€)',null)}${field('taxRate','Persönlicher Grenzsteuersatz (%)',100,.1)}<label>Verlust steuerlich nutzbar?<select data-forecast="lossUse"><option value="no" ${inputs.lossUse==='no'?'selected':''}>Ungeklärt / nein</option><option value="yes" ${inputs.lossUse==='yes'?'selected':''}>Ja, im Modell</option></select></label>${field('services','Eigennutzung: begünstigte Dienstleistungen / Jahr (€)',null)}${field('craft','Eigennutzung: begünstigte Handwerker-Arbeitskosten / Jahr (€)',null)}${field('taxDue','Verfügbare Einkommensteuer für § 35a / Jahr (€)',null)}</div><p class="inline-note">AfA nur für Gebäude, nicht für Boden; Beginn, Satz und Bemessungsgrundlage anhand Kaufvertrag, Aufteilung und Fertigstellung klären. Bei Eigennutzung fließen nur die eingegebenen begünstigten Kosten im Rahmen des § 35a ein. Die Kosten müssen bereits in den laufenden Ausgaben enthalten sein. Der persönliche Grenzsteuersatz bildet hier nur ein vereinfachtes Modell.</p></details><div id="forecastResults" aria-live="polite"></div>
 <div class="forecast-documents"><h3>Steuererklärung · Daten und Belege</h3><div class="forecast-document-grid"><article><h4>Eigennutzung</h4><p>Rechnungen und Banküberweisungen für haushaltsnahe Dienstleistungen und Handwerkerleistungen, getrennte Arbeitskosten, WEG-/Hausgeldabrechnung. Anlage Haushaltsnahe Aufwendungen. Bei qualifizierten energetischen Maßnahmen ggf. Anlage Energetische Maßnahmen (§ 35c); Förderungen und Doppelerfassung prüfen.</p></article><article><h4>Dauervermietung</h4><p>Anlage V je Objekt. Mietverträge, Zahlungen und Umlagen, Kaufvertrag, Gebäude-/Bodenaufteilung, AfA, Erhaltungsaufwand, Zinsbescheinigung, Hausgeldabrechnung, Grundsteuer und Versicherung. Tilgung ist Vermögensaufbau und keine Werbungskostenposition.</p></article><article><h4>Airbnb / Ferienvermietung</h4><p>Anlage V und V-FeWo bei Vermietungseinkünften. Buchungen, Selbstnutzung, Leerstand, Plattformabrechnungen, Gebühren, Reinigung, Nebenkosten und Rechnungen erfassen. Umsatzsteuer, örtliche Genehmigungen und mögliche gewerbliche Einordnung gesondert prüfen; bei Gewerbebetrieb können Anlage G und EÜR erforderlich sein.</p></article></div><p class="inline-note">Offizielle Grundlagen: <a target="_blank" rel="noopener noreferrer" href="https://www.gesetze-im-internet.de/estg/__7.html">§ 7 AfA</a> · <a target="_blank" rel="noopener noreferrer" href="https://www.gesetze-im-internet.de/estg/__9.html">§ 9 Werbungskosten</a> · <a target="_blank" rel="noopener noreferrer" href="https://www.gesetze-im-internet.de/estg/__21.html">§ 21 Vermietung</a> · <a target="_blank" rel="noopener noreferrer" href="https://www.gesetze-im-internet.de/estg/__35a.html">§ 35a</a> · <a target="_blank" rel="noopener noreferrer" href="https://www.gesetze-im-internet.de/estg/__35c.html">§ 35c</a> · <a target="_blank" rel="noopener noreferrer" href="https://www.gesetze-im-internet.de/ustg_1980/__4.html">Umsatzsteuer</a> · <a target="_blank" rel="noopener noreferrer" href="https://www.elster.de/eportal/helpGlobal?themaGlobal=help_est_ufa_10_2026">ELSTER-Hilfe</a>.</p></div></section>`;}
 const scenarios={own:"Selbst bewohnen",long:"Dauervermietung",short:"Airbnb"};
 function render(model){
  const el=document.querySelector('#forecastResults');if(!el)return;
  const annual=simulate(model,inputs),first=annual[0],last=annual.at(-1),entries=Object.entries(scenarios);
  const total=(key,field)=>annual.some(r=>r[key][field]===null)?null:annual.reduce((sum,r)=>sum+r[key][field],0);
  const monthlyMetrics=[['Einnahmen','revenue'],['Laufende Kosten','operating'],['Kreditrate','repayment'],['Zinsanteil','interest'],['Tilgungsanteil','principal'],['Cashflow vor Steuer','cash'],['Steuereffekt (+ Belastung / − Entlastung)','tax'],['Cashflow nach Steuer','afterTax'],['Haushalt inkl. eigener anderer Wohnung','householdAfterTax']];
  const bars=entries.map(([key,title])=>{const cash=first[key].cash;return [title,cash===null?null:cash/12]});const extent=Math.max(1,...bars.map(([,v])=>Math.abs(v||0)));
  const graph=bars.map(([label,value])=>`<div class="forecast-bar-row"><span>${label}</span><div class="forecast-bar-track"><span class="${value<0?'negative':'positive'}" style="width:${value==null?0:Math.abs(value)/extent*50}%"></span></div><strong>${money(value)}</strong></div>`).join("");
  el.innerHTML=`<h3>Monatlicher Cashflow im ersten Jahr</h3><div class="forecast-bars">${graph}</div><div class="forecast-table"><table><thead><tr><th>Durchschnitt pro Monat · Jahr 1</th>${entries.map(([,label])=>'<th>'+label+'</th>').join('')}</tr></thead><tbody>${monthlyMetrics.map(([label,field])=>`<tr><th>${label}</th>${entries.map(([key])=>{const value=first[key][field];return `<td class="${['cash','afterTax','householdAfterTax'].includes(field)&&value<0?'forecast-loss':''}">${money(value===null?null:value/12)}</td>`}).join('')}</tr>`).join('')}</tbody></table></div>
  <div class="forecast-table"><table><thead><tr><th>Steuerrechnung · Jahr 1</th>${entries.map(([,label])=>'<th>'+label+'</th>').join('')}</tr></thead><tbody><tr><th>AfA (modelliert)</th><td>—</td><td>${money(first.afa)}</td><td>${money(first.afa)}</td></tr><tr><th>Steuerliches Ergebnis</th>${entries.map(([key])=>'<td>'+money(first[key].taxable)+'</td>').join('')}</tr><tr><th>Geschätzte Steueränderung</th>${entries.map(([key])=>'<td>'+money(first[key].tax)+'</td>').join('')}</tr></tbody></table></div>
  <h3>Prognose über ${annual.length} Jahre</h3><div class="forecast-summary">${entries.map(([key,title])=>`<article><h4>${title}</h4><small>Cashflow vor Steuer</small><strong class="${total(key,'cash')<0?'forecast-loss':''}">${money(total(key,'cash'))}</strong><small>Cashflow nach Steuer</small><strong>${money(total(key,'afterTax'))}</strong></article>`).join('')}</div><p class="inline-note">Restschuld am Ende: ${money(last.debt)} · Getilgt: ${money(model.debt-last.debt)}. Monatliche Darlehensrate basiert auf konstanter Anfangsrate; Zinsbindung, Anschlusszins und tatsächliche Tilgung können abweichen. Einmalige Erwerbskosten und Eigenkapital sind in der Hauptrechnung separat berücksichtigt.</p><div class="forecast-table"><table><thead><tr><th>Jahr</th><th>Restschuld</th>${entries.map(([,label])=>'<th>'+label+' · Cashflow vor Steuer</th>').join('')}</tr></thead><tbody>${annual.map(r=>`<tr><th>${r.year}</th><td>${money(r.debt)}</td>${entries.map(([key])=>`<td class="${r[key].cash<0?'forecast-loss':''}">${money(r[key].cash)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="inline-note">Steuerbeträge bleiben offen, solange nötige Angaben fehlen. Verluste werden nur bei bestätigter steuerlicher Nutzbarkeit als Entlastung modelliert. Airbnb-Erlöse und Gebühren sind netto einzugeben; Umsatzsteuer und Gewerbesteuer werden separat geprüft. Keine garantierte Rendite oder verbindliche Steuerberechnung.</p>`;
 }
 let lastModel=null;
 function update(model){lastModel=model;render(model);}
 function bind(){const el=document.querySelector('#usageForecast');if(!el)return;el.addEventListener('input',event=>{const input=event.target;if(!input.dataset.forecast||!input.validity.valid)return;inputs[input.dataset.forecast]=input.value;if(lastModel)render(lastModel);});}
 function reportRows(){if(!lastModel)return [];const annual=simulate(lastModel,inputs);return [["Jahr","Restschuld","Eigennutzung Cashflow","Vermietung Cashflow","Airbnb Cashflow"],...annual.map(r=>[r.year,r.debt,...[r.own,r.long,r.short].map(s=>s.cash===null?"Offen":s.cash)]),["Annahmen"],...Object.entries(inputs).map(([k,v])=>[k,v===""?"Offen":v])];}
 return {simulate,markup,update,bind,reportRows};
})();
if(typeof module==='object'&&module.exports)module.exports=UsageForecast;
