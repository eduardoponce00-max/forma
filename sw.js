// Forma service worker. Rutas relativas al scope.
const VERSION = 'forma-v5';
const VENDOR_CACHE = 'forma-vendor-v1';
// Fotos de ejercicios y guías JSON: caché persistente, cache-first, se guarda al verlas.
// No se borra al subir VERSION (el activate la conserva).
const MEDIA_CACHE = 'forma-media';

const MACHINE_IDS = ['leg-press', 'hack-squat', 'smith', 'leg-extension', 'leg-curl', 'hip-abductor', 'hip-adductor', 'calf-machine', 'chest-press', 'pec-deck', 'shoulder-press-machine', 'lat-pulldown', 'cable-row', 'cable-tower', 'assisted-pullup', 'tbar-row', 'leverage-row', 'preacher', 'ab-machine', 'back-extension', 'pullup-bar', 'dip-station', 'bench', 'squat-rack', 'treadmill', 'bike', 'elliptical', 'rower', 'stair', 'pendulum-squat', 'biceps-curl-machine', 'ghd', 'captains-chair', 'trx', 'plyo-box', 'sled', 'battle-ropes', 'air-bike'];

const SHELL = [
  './', 'index.html', 'css/app.css',
  'js/app.js', 'js/dom-guard.js', 'js/ui.js', 'js/icons.js', 'js/store.js', 'js/motion.js', 'js/guide.js', 'js/data/poses.js', 'js/data/guides.js', 'js/body.js', 'js/body-data.js',
  'js/data/exercises.js', 'js/data/equipment.js',
  'js/engine/routine.js', 'js/engine/pose.js', 'js/engine/rules.js',
  'js/views/onboarding.js', 'js/views/home.js', 'js/views/routines.js', 'js/views/library.js', 'js/views/exercise.js',
  'js/views/settings.js', 'js/views/workout.js', 'js/views/technique.js',
  'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png',
  ...MACHINE_IDS.map(id => `img/machines/${id}.jpg`),
];

const VENDOR = [
  'vendor/mediapipe/vision_bundle.mjs',
  'vendor/mediapipe/wasm/vision_wasm_internal.js',
  'vendor/mediapipe/wasm/vision_wasm_internal.wasm',
  'vendor/mediapipe/pose_landmarker_full.task',
];

async function addBatch(cache, urls, size) {
  for (let i = 0; i < urls.length; i += size) {
    const batch = urls.slice(i, i + size);
    try {
      await cache.addAll(batch);
    } catch (_) {
      // Un archivo faltante no debe romper el lote: reintentar uno a uno.
      await Promise.all(batch.map(u => cache.add(u).catch(() => {})));
    }
  }
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await addBatch(cache, SHELL, 8);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keep = [VERSION, VENDOR_CACHE, MEDIA_CACHE];
    for (const k of await caches.keys()) if (!keep.includes(k)) await caches.delete(k);
    await self.clients.claim();
    // Vendor en segundo plano: no se espera.
    caches.open(VENDOR_CACHE).then(async c => {
      for (const u of VENDOR) {
        try { if (!(await c.match(u))) await c.add(u); } catch (_) {}
      }
    });
  })());
});

const isVendor = url => url.pathname.includes('/vendor/');
const isMedia = url => /\/img\/ex\//.test(url.pathname) || /\/data\/guide\//.test(url.pathname);

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Navegación: red primero, index.html en caché sin conexión.
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res && res.ok) {
          const c = await caches.open(VERSION);
          c.put('index.html', res.clone()).catch(() => {});
        }
        return res;
      } catch (_) {
        return (await caches.match('index.html')) || (await caches.match('./')) || Response.error();
      }
    })());
    return;
  }

  // Vendor: cache-first en su caché propia.
  if (isVendor(url)) {
    event.respondWith((async () => {
      const hit = await caches.match(req, { ignoreSearch: true });
      if (hit) return hit;
      const res = await fetch(req);
      if (res && res.ok && res.status === 200) {
        const c = await caches.open(VENDOR_CACHE);
        c.put(req, res.clone()).catch(() => {});
      }
      return res;
    })());
    return;
  }

  // Fotos de ejercicios y guías: cache-first en 'forma-media'; se guardan la primera vez que se ven.
  if (isMedia(url)) {
    event.respondWith((async () => {
      const cache = await caches.open(MEDIA_CACHE);
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      const res = await fetch(req);
      if (res && res.ok && res.status === 200) cache.put(req, res.clone()).catch(() => {});
      return res;
    })());
    return;
  }

  // Propio: cache-first; html/js/css con revalidación en segundo plano.
  const swr = /\.(html|js|mjs|css|webmanifest)$/.test(url.pathname);
  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const hit = await cache.match(req, { ignoreSearch: true });
    const refresh = (!hit || swr) ? fetch(req).then(res => {
      if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
      return res;
    }) : null;
    if (hit) {
      if (refresh) event.waitUntil(refresh.catch(() => {}));
      return hit;
    }
    return refresh;
  })());
});
