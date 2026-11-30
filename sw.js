// Bump the number on EVERY change so phones pick up the new version.
const CACHE='bmc-v9';
const SHELL=['./','./index.html','./manifest.webmanifest','./style.css','./app.js','./config.js','./icons.js','./fb-app.js','./fb-auth.js','./fb-firestore.js','./logo.png','./brand.jpg'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
// network first; cache only as offline fallback; Firebase goes straight to the network
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin||r.url.includes('version.txt'))return;
e.respondWith(fetch(r.url,{cache:'no-store',credentials:'same-origin'}).then(x=>{if(x.ok){const c=x.clone();caches.open(CACHE).then(k=>k.put(r,c));}return x;}).catch(()=>caches.match(r,{ignoreSearch:true}).then(m=>m||(r.mode==='navigate'?caches.match('./index.html'):Response.error()))));});
