const CACHE='red-ledger-shell-v14';
const SHELL=['./','./index.html','./style.css','./app.js','./geometry.js','./toolkit.js','./paper-grain.svg','./manifest.webmanifest','./icon.svg','./game-room.webp','./handwriting.woff','./handwriting-OFL.txt'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('red-ledger-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const req=e.request;if(req.method!=='GET'||new URL(req.url).origin!==self.location.origin)return;
 const url=new URL(req.url),scope=new URL(self.registration.scope);if(!url.pathname.startsWith(scope.pathname))return;
 if(req.mode==='navigate'){e.respondWith(caches.match(new URL('./index.html',scope)).then(c=>c||fetch(req)));return}
 if(SHELL.some(p=>new URL(p,scope).pathname===url.pathname)){e.respondWith(caches.match(req,{ignoreSearch:true}).then(c=>c||fetch(req)));return}
});
