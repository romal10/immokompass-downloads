const CACHE="immokompass-v3.0.0-responsive-search";
const FILES=["./","./index.html","./style.css","./data.js","./places.js","./geo.js","./app.js","./finance.js","./pwa.js","./valuation-core.js","./forecast.js","./manifest.webmanifest","./assets/hero.png","./assets/icon-192.png","./assets/icon-512.png"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("immokompass-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{const url=new URL(e.request.url);if(e.request.method!=="GET"||url.origin!==self.location.origin||url.pathname.startsWith("/api/"))return;e.respondWith(fetch(e.request).catch(()=>caches.match(e.request).then(r=>r|| (e.request.mode==="navigate"?caches.match("./index.html"):Response.error()))))});
