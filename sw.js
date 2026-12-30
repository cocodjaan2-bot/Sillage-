const C='sillage-1798629658994',F=["./","files.json","app.css","app.js","arbre1.png","art1.jpg","art2.png","art3.jpg","art5.jpg","bois.jpg","fin-logo.jpg","fleur0.png","fleur1.png","fleur2.png","fleur3.png","fleur4.png","fleur5.png","icon.png","index.html","leo-bas.png","leo-haut.jpg","logo1.png","nuit.jpg","plaine.jpg","pre.jpg","quran.json","tex1.png","tex2.png","tex3.png","tex4.png","tex5.png","tex6.png"];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>Promise.all(F.map(f=>c.add(new Request(f,{cache:'reload'})).catch(()=>{})))))});
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim().then(()=>caches.match('index.html',{cacheName:C})).then(ok=>ok&&caches.keys().then(k=>Promise.all(k.filter(n=>n!==C&&n.startsWith('sillage')).map(n=>caches.delete(n)))))));
self.addEventListener('fetch',e=>{const q=e.request;if(q.method!=='GET'||!q.url.startsWith(self.location.origin))return;
e.respondWith(caches.open(C).then(async c=>{const hit=await c.match(q,{ignoreSearch:true,ignoreVary:true})||await caches.match(q,{ignoreSearch:true,ignoreVary:true});
const net=fetch(q.url,{cache:'no-cache'}).then(r=>{if(r.ok&&!r.redirected)c.put(q,r.clone());return r});
if(hit){e.waitUntil(net.catch(()=>{}));return hit}
return net.catch(()=>q.mode==='navigate'?caches.match('index.html'):Response.error())}))});