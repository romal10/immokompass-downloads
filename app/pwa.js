"use strict";
let installPrompt;
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();installPrompt=e;document.querySelector("#installApp").hidden=false});
document.querySelector("#installApp").addEventListener("click",async()=>{if(installPrompt){await installPrompt.prompt();installPrompt=null;document.querySelector("#installApp").hidden=true}});
window.addEventListener("appinstalled",()=>{document.querySelector("#installApp").hidden=true});
if("serviceWorker" in navigator&&(location.protocol==="https:"||location.hostname==="localhost"||location.hostname==="127.0.0.1"))window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
