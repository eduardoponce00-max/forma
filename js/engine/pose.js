// Envoltorio de MediaPipe PoseLandmarker (local, sin red). Carga perezosa.
const WASM_DIR = new URL('../../vendor/mediapipe/wasm', import.meta.url).href;
const MODEL = new URL('../../vendor/mediapipe/pose_landmarker_full.task', import.meta.url).href;
const BUNDLE = '../../vendor/mediapipe/vision_bundle.mjs';

let cache = null;        // Promise<{lmk, delegate, mod, fileset}>
let lastTs = 0;          // los timestamps de MediaPipe deben crecer siempre, también entre análisis

async function create(mod, fileset, delegate) {
  return mod.PoseLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL, delegate },
    runningMode: 'VIDEO',
    numPoses: 1,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5
  });
}

export async function loadPose(onProgress) {
  if (cache) return (await cache).lmk;
  cache = (async () => {
    onProgress?.(0.05);
    const mod = await import(BUNDLE);
    onProgress?.(0.25);
    const fileset = await mod.FilesetResolver.forVisionTasks(WASM_DIR);
    onProgress?.(0.45);
    let lmk, delegate = 'GPU';
    try { lmk = await create(mod, fileset, 'GPU'); }
    catch (e) { delegate = 'CPU'; lmk = await create(mod, fileset, 'CPU'); }
    onProgress?.(1);
    return { lmk, delegate, mod, fileset };
  })();
  try { return (await cache).lmk; }
  catch (e) { cache = null; throw e; }
}

// Si la GPU "carga" pero falla al detectar (pasa en algunos iOS/Android), pasa a CPU.
async function fallbackToCpu() {
  const cur = await cache;
  if (cur.delegate === 'CPU') return false;
  try { cur.lmk.close(); } catch (e) {}
  cur.lmk = await create(cur.mod, cur.fileset, 'CPU');
  cur.delegate = 'CPU';
  return true;
}

const wait = ms => new Promise(r => setTimeout(r, ms));

function waitReady(v) {
  return new Promise((resolve, reject) => {
    let kicked = false, finished = false;
    const finish = (err) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer); clearInterval(poll);
      ['loadeddata', 'canplay', 'loadedmetadata', 'error'].forEach(ev => v.removeEventListener(ev, onEv));
      err ? reject(err) : resolve();
    };
    const ready = () => v.readyState >= 2 && v.videoWidth > 0;
    const kick = () => {
      // Algunas versiones de iOS no permiten seek hasta que el video haya "reproducido" un instante
      if (kicked) return; kicked = true;
      try {
        const p = v.play();
        if (p && p.then) p.then(() => { v.pause(); try { v.currentTime = 0; } catch (e) {} }).catch(() => {});
      } catch (e) {}
    };
    const onEv = (e) => {
      if (e.type === 'error') return finish(new Error('video'));
      if (ready()) finish();
      else if (e.type === 'loadedmetadata') setTimeout(() => { if (!ready()) kick(); }, 400);
    };
    ['loadeddata', 'canplay', 'loadedmetadata', 'error'].forEach(ev => v.addEventListener(ev, onEv));
    const poll = setInterval(() => { if (ready()) finish(); }, 150);
    const timer = setTimeout(() => finish(new Error('video')), 20000);
    if (ready()) finish();
  });
}

function seek(v, t) {
  return new Promise(resolve => {
    let done = false;
    const fin = () => {
      if (done) return; done = true;
      v.removeEventListener('seeked', fin); clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(fin, 2500);
    if (Math.abs(v.currentTime - t) < 0.001) { setTimeout(fin, 30); return; }
    v.addEventListener('seeked', fin);
    try { v.currentTime = t; } catch (e) { fin(); }
  });
}

export async function analyzeVideo(file, { fps = 12, maxSec = 60, onProgress } = {}) {
  await loadPose();
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true; video.defaultMuted = true;
  video.playsInline = true; video.preload = 'auto';
  video.setAttribute('playsinline', ''); video.setAttribute('webkit-playsinline', ''); video.setAttribute('muted', '');
  video.style.cssText = 'position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0;pointer-events:none';
  document.body.appendChild(video);
  const cleanup = () => { try { video.pause(); video.removeAttribute('src'); video.load(); } catch (e) {} video.remove(); };

  try {
    video.src = url;
    video.load();
    await waitReady(video);
    if (!isFinite(video.duration)) {
      // WebM sin duración en metadatos (algunas grabadoras Android): forzar cálculo
      await new Promise(res => {
        const t = setTimeout(res, 4000);
        video.addEventListener('durationchange', function f() {
          if (isFinite(video.duration)) { clearTimeout(t); video.removeEventListener('durationchange', f); res(); }
        });
        try { video.currentTime = 1e7; } catch (e) { res(); }
      });
      await seek(video, 0);
    }
    if (!isFinite(video.duration) || video.duration <= 0) throw new Error('video');

    const duration = Math.min(video.duration, maxSec);
    const total = Math.max(2, Math.floor(duration * fps));
    const step = 1 / fps;
    const base = lastTs;
    const frames = [];
    let cur = await cache;

    for (let i = 0; i < total; i++) {
      const t = i * step;
      await seek(video, Math.min(t, Math.max(0, video.duration - 0.01)));
      for (let k = 0; k < 6 && video.readyState < 2; k++) await wait(50);
      const ts = base + Math.round(t * 1000) + 1;
      let res;
      try { res = cur.lmk.detectForVideo(video, ts); }
      catch (e) {
        if (i < 3 && await fallbackToCpu()) { cur = await cache; res = cur.lmk.detectForVideo(video, ts); }
        else throw e;
      }
      lastTs = ts;
      const l = res && res.landmarks && res.landmarks[0];
      frames.push({
        t,
        lm: l ? l.map(p => ({ x: p.x, y: p.y, z: p.z, visibility: p.visibility == null ? 1 : p.visibility })) : null
      });
      onProgress?.((i + 1) / total);
    }
    const out = { frames, width: video.videoWidth, height: video.videoHeight, duration, url };
    cleanup();
    return out;
  } catch (e) {
    cleanup();
    URL.revokeObjectURL(url);
    throw e;
  }
}
