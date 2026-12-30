/* Service worker di Bilancio Domestico.
   Va messo ACCANTO a index.html sullo stesso host (GitHub Pages, Vercel,
   ecc.) — da file:// i browser non lo registrano nemmeno, e la pagina lo
   prevede: nessun errore, solo niente offline.

   Cosa fa: mette in cache la pagina al primo caricamento e la serve
   da lì quando la rete manca. Non tocca mai i dati (localStorage):
   quelli restano indipendenti dalla cache e da questo file.

   La pagina lo registra come sw.js?v=<versione>: a ogni versione nuova
   parte una cache nuova e quella vecchia viene eliminata. */

const VERSION = new URL(self.location.href).searchParams.get('v') || 'base';
const PREFIX = 'bilancio-domestico-';
const CACHE = PREFIX + VERSION;
const SHELL = ['./', './index.html'];

self.addEventListener('install', event=>{
  event.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(SHELL.map(u => new Request(u, {cache:'reload'})))) // mai una copia vecchia dalla cache del browser
      .catch(()=>{}) // pagina con nome diverso o path diverso: si ignora, si popolerà da sola coi fetch
      .then(()=>self.skipWaiting())
  );
});

self.addEventListener('activate', event=>{
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k=>k.startsWith(PREFIX) && k!==CACHE).map(k=>caches.delete(k))))
      .then(()=>self.clients.claim())
  );
});

function store(key, res){
  if(!res.ok) return; // una pagina d'errore non deve sostituire quella buona
  const copy = res.clone();
  caches.open(CACHE).then(c=>c.put(key, copy)).catch(()=>{});
}

// network-first per la pagina stessa (così un aggiornamento arriva subito
// quando c'è rete), cache-first per le immagini e gli altri file dell'app.
self.addEventListener('fetch', event=>{
  const req = event.request;
  if(req.method !== 'GET') return;
  const url = new URL(req.url);
  // le chiamate ad altri siti (Telegram) e la verifica aggiornamenti non passano dalla cache
  if(url.origin !== self.location.origin || req.cache === 'no-store') return;

  if(req.mode === 'navigate'){
    const page = url.origin + url.pathname; // senza parametri: una sola copia per pagina
    event.respondWith((async () => {
      try{
        const res = await fetch(req);
        store(page, res);
        return res;
      }catch(e){
        // offline: la pagina esatta richiesta, o l'ultima versione nota della shell
        return (await caches.match(page))
          || (await caches.match('./index.html'))
          || (await caches.match('./'))
          || Response.error();
      }
    })());
    return;
  }

  event.respondWith(
    caches.match(req).then(cached => cached || fetch(req).then(res=>{
      store(req, res);
      return res;
    }))
  );
});
