// Forma service worker. Rutas relativas al scope.
const VERSION = 'forma-v3';
const VENDOR_CACHE = 'forma-vendor-v1';

const IMG_IDS = ['Band_Assisted_Pull-Up', 'Barbell_Bench_Press_-_Medium_Grip', 'Barbell_Squat', 'Bent_Over_Barbell_Row', 'Bodyweight_Squat', 'Butt_Lift_Bridge', 'Dumbbell_Bicep_Curl', 'Dumbbell_Lunges', 'Dumbbell_Shoulder_Press', 'Leg_Extensions', 'Leg_Press', 'Leverage_Chest_Press', 'Plank', 'Pushups', 'Romanian_Deadlift', 'Seated_Cable_Rows', 'Seated_Leg_Curl', 'Side_Lateral_Raise', 'Triceps_Pushdown_-_Rope_Attachment', 'Wide-Grip_Lat_Pulldown'];

const SHELL = [
  './', 'index.html', 'css/app.css',
  'js/app.js', 'js/ui.js', 'js/icons.js', 'js/store.js', 'js/motion.js', 'js/guide.js', 'js/data/poses.js', 'js/data/guides.js', 'js/body.js', 'js/body-data.js',
  'js/data/exercises.js', 'js/data/equipment.js',
  'js/engine/routine.js', 'js/engine/pose.js', 'js/engine/rules.js',
  'js/views/onboarding.js', 'js/views/home.js', 'js/views/library.js', 'js/views/exercise.js',
  'js/views/settings.js', 'js/views/workout.js', 'js/views/technique.js',
  'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png',
  ...IMG_IDS.flatMap(id => [`img/ex/${id}-0.jpg`, `img/ex/${id}-1.jpg`]),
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
    const keep = [VERSION, VENDOR_CACHE];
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
