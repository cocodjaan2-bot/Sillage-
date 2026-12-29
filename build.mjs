import { readFileSync as r, writeFileSync as w, mkdirSync, rmSync, cpSync, readdirSync } from 'fs';
import { execSync as x } from 'child_process';
rmSync('site', { recursive: true, force: true }); mkdirSync('site'); cpSync('public', 'site', { recursive: true }); cpSync('quran.json', 'site/quran.json');
x('npx esbuild src/App.tsx --bundle --minify --target=safari15 --define:process.env.NODE_ENV=\\"production\\" --loader:.woff2=dataurl --loader:.woff=empty --external:plaine.jpg --outfile=site/app.js');
const fonts = r('site/app.css', 'utf8');
x('npx tailwindcss -i src/index.css -o site/app.css --minify');
w('site/app.css', fonts + r('site/app.css', 'utf8'));
w('site/index.html', '<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="apple-mobile-web-app-capable" content="yes"><title>Sillage</title><link rel="apple-touch-icon" href="icon.png"><link rel="stylesheet" href="app.css"><body><div id="root"></div><script src="app.js"></script><script>if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js")</script></body></html>');
const files = readdirSync('site');
// Réseau d'abord (pour recevoir les mises à jour), copie locale hors connexion.
w('site/sw.js', `const C='sillage-files',F=${JSON.stringify(['./', ...files])};
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(F)))});
self.addEventListener('fetch',e=>{const q=e.request;if(q.method!=='GET'||!q.url.startsWith(self.location.origin))return;
e.respondWith(fetch(q,{cache:'no-cache'}).then(r=>{if(r.ok){const k=r.clone();caches.open(C).then(c=>c.put(q,k))}return r}).catch(()=>caches.match(q,{ignoreSearch:true})))});`);
