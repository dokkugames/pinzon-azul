// Permite jugar sin conexión una vez abierto el juego, y que el móvil lo trate como una app.
// Estrategia:
//  - la página (index.html): primero se pide a internet, para que una versión nueva entre a la primera;
//    si no hay conexión o tarda más de 3 segundos, se usa la guardada;
//  - lo demás (código, iconos): lo guardado, que es rápido (cada versión tiene sus propios nombres
//    de archivo, así que nunca se mezclan); si no está, se descarga y se guarda.
// El número de versión lo pone solo `npm run build` (en desarrollo no se usa): al cambiar, se borra todo
// lo de la versión anterior.
const CACHE = 'pinzon-azul-20261203-201502';
// todo lo que hace falta para jugar sin conexión: la lista de archivos de esta versión la pone también `npm run build`
const BASICOS = ['./', './index.html', './manifest.webmanifest', './icono-192.png', './icono-512.png', ...["./assets/index-BMSStOea.js"]];

// algunos servidores marcan las respuestas «según quién las pida» (Vary): sin esto, el código guardado no se
// reconocía al pedirlo la página y, sin conexión, el juego no arrancaba
const SIN_VARY = { ignoreVary: true };

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASICOS)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((claves) => Promise.all(claves.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/** Pide a internet y guarda la respuesta (si es buena). */
async function deRed(cache, peticion) {
  const resp = await fetch(peticion);
  if (resp.ok) cache.put(peticion, resp.clone());
  return resp;
}

self.addEventListener('fetch', (e) => {
  const peticion = e.request;
  if (peticion.method !== 'GET' || new URL(peticion.url).origin !== self.location.origin) return;
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      if (peticion.mode === 'navigate') {
        // la página: internet primero, con un límite de espera
        const guardada = () => cache.match(peticion, SIN_VARY).then((r) => r || cache.match('./index.html', SIN_VARY));
        const red = deRed(cache, peticion);
        red.catch(() => {}); // si gana lo guardado y luego internet falla, sin avisos de error
        const espera = new Promise((ok) => setTimeout(ok, 3000)).then(guardada);
        try {
          const r = await Promise.race([red, espera]);
          if (r) return r;
          return await red; // nada guardado: esperar a internet lo que haga falta
        } catch {
          return (await guardada()) || Response.error();
        }
      }
      const guardado = await cache.match(peticion, SIN_VARY);
      return guardado || deRed(cache, peticion);
    }),
  );
});
