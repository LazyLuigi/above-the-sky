// Above the Sky: the film starts as soon as everything is ready. Tapping shows the three quality levels, dragging turns the head.
import { createWorld } from './world.js';

const $ = (id) => document.getElementById(id),
  canvas = $('c'),
  audio = $('a'),
  loadingScreen = $('loadingScreen'),
  qualityPanel = $('qualityPanel'),
  soundHint = $('sound'),
  endCard = $('endCard');
const N = 7020,
  FPS = 60,
  clampValue = (x, a, b) => Math.min(b, Math.max(a, x)),
  smoothStep = (a, b, x) => {
    const u = clampValue((x - a) / (b - a), 0, 1);
    return u * u * (3 - 2 * u);
  };
const touchDevice = matchMedia('(pointer: coarse)').matches,
  lightweight = touchDevice || (navigator.deviceMemory || 8) <= 4;
let world = null,
  frame = 0,
  state = 'loading',
  previousTime = 0,
  needsRedraw = true,
  video = null,
  soundEnabled = false; // loading, playing, paused, over, video

/* ---------- safety net ---------- */
// A phone that runs out of memory kills the page, then reloads it. A heartbeat detects interrupted sessions. Reduce the workload once before switching to video.
// Keep recovery and the quality profile separate from the main cut.
const initialTime = new URLSearchParams(location.search).has('ending') ? 79.5 : 0;
// The previous player wrote these four opaque storage tokens. Migrating them
// keeps quality preferences and crash recovery intact across upgrades.
const legacy = Object.freeze({
  recovery: 'ats-whiteout-temoin',
  active: 'vif',
  smooth: 'fluide',
  high: 'haute',
});
const VERSION = 11,
  RECOVERY_KEY = 'ats-whiteout-recovery',
  storageAreas = ['localStorage', 'sessionStorage'].flatMap((k) => {
    try {
      const c = globalThis[k];
      c.setItem(RECOVERY_KEY + '-test', '1');
      c.removeItem(RECOVERY_KEY + '-test');
      return [c];
    } catch {
      return [];
    }
  });
const lastSession =
    storageAreas
      .map((c) => {
        try {
          const o = JSON.parse(c.getItem(RECOVERY_KEY) ?? c.getItem(legacy.recovery));
          return o?.v === VERSION ? o : {};
        } catch {
          return {};
        }
      })
      .sort((a, b) => (b.t || 0) - (a.t || 0))[0] ?? {},
  interrupted = !!(lastSession.active ?? lastSession[legacy.active]) && Date.now() - lastSession.t < 6e5;
let failures = (Date.now() - (lastSession.t || 0) < 864e5 ? lastSession.n || 0 : 0) + (interrupted ? 1 : 0);
const resumeTime = initialTime || (interrupted && lastSession.T > 8 ? lastSession.T - 2 : 0);
const saveHeartbeat = (active) => {
  for (const c of storageAreas)
    try {
      c.setItem(
        RECOVERY_KEY,
        JSON.stringify({ v: VERSION, n: failures, active, t: Date.now(), T: Math.round(frame / FPS) })
      );
    } catch {
      /* never mind */
    }
};
const isActive = () => !document.hidden && !video && (state === 'loading' || state === 'playing'),
  lowPower = failures === 1 || (lightweight && !storageAreas.length);
setInterval(() => {
  if (isActive()) saveHeartbeat(true);
}, 2500);
addEventListener('pagehide', () => saveHeartbeat(false));

/* ---------- quality: how many pixels to compute, and how fine the vapour is ---------- */
const QUALITY_LEVELS = {
    smooth: { mp: lightweight ? 0.55 : 0.92, v: [0.34, 18, 2] },
    high: { mp: lightweight ? 1.2 : 2.1, v: lightweight ? [0.42, 26, 3] : [0.5, 44, 5] },
    ultra: { mp: lightweight ? 2.2 : 4.8, v: lightweight ? [0.55, 40, 4] : [0.75, 64, 5] },
  },
  QUALITY_KEY = 'ats-whiteout';
if (lowPower) {
  QUALITY_LEVELS.smooth.mp = 0.42;
  QUALITY_LEVELS.high.mp = 0.8;
  QUALITY_LEVELS.ultra.mp = 1.3;
}
let quality = null,
  chosen = false,
  dynamicScale = 1;
const timing = { n: 0, s: 0 };
try {
  const stored = localStorage.getItem(QUALITY_KEY);
  const v = stored === legacy.smooth ? 'smooth' : stored === legacy.high ? 'high' : stored;
  if (QUALITY_LEVELS[v]) {
    quality = v;
    chosen = true;
  }
} catch {
  /* nothing saved */
}
if (lowPower) {
  quality = 'smooth';
  chosen = true;
}
function applyQuality() {
  if (!world) return;
  const w = canvas.clientWidth || innerWidth,
    h = canvas.clientHeight || innerHeight,
    q = QUALITY_LEVELS[quality ?? 'high'],
    dpr = Math.max(1, window.devicePixelRatio || 1),
    s =
      Math.min(Math.sqrt((q.mp * 1e6) / (w * h)), quality === 'ultra' ? Math.max(dpr, 2) : dpr) *
      dynamicScale,
    L = Math.max(2, Math.round((w * s) / 2) * 2),
    H = Math.max(2, Math.round((h * s) / 2) * 2);
  updateFraming(w, h);
  world.U.uL.value.x = (world.S.F / 960) * zoom;
  world.U.uL.value.z = H / L;
  world.setSize(L, H);
  const v = world.continuation?.vapor;
  if (v) {
    v.scaleFactor = q.v[0];
    v.uN.value = q.v[1];
    v.uLightSteps.value = q.v[2];
  }
  timing.n = timing.s = 0;
  needsRedraw = true;
}
function monitorFrameTime(dt) {
  // if the device struggles, a few less pixels, quietly
  if (dt > 0.4) return;
  timing.s += dt;
  if (++timing.n < 50) return;
  const m = timing.s / timing.n;
  timing.n = timing.s = 0;
  if (m > 0.034 && dynamicScale > 0.6) {
    dynamicScale *= 0.84;
    applyQuality();
  }
}

/* ---------- framing: the whole screen, in every orientation ---------- */
// Held upright, the screen shows much more height than the original video: the image tightens a little and the gaze lifts.
let zoom = 1,
  extraPitch = 0,
  portraitBlend = 0;
function updateFraming(w, h) {
  const r = h / w,
    F = world.S.F / 960,
    K = world.S.K,
    a = (s) => Math.atan(s * (1 + K * s * s));
  zoom = 1 + 0.26 * Math.max(0, r - 0.5625);
  extraPitch = Math.max(0, a(r / (F * zoom)) - a(0.5625 / F));
  portraitBlend = smoothStep(0.62, 1.15, r);
}
const sampleTable = (P) => (T) => {
  let i = 0;
  while (i < P.length - 2 && T >= P[i + 1][0]) i++;
  const a = P[i],
    b = P[i + 1],
    u = smoothStep(a[0], b[0], T);
  return a.slice(1).map((v, k) => v + (b[k + 1] - v) * u);
};
const bodyVisibility = sampleTable([
  [0, 1],
  [58.2, 1],
  [60.4, 0],
  [82.9, 0],
  [83.7, 1],
  [89.4, 1],
  [92.4, 0.8],
  [93.8, 0],
  [111.4, 0],
  [112.6, 1],
  [116.8, 1],
  [118.4, 0],
  [131, 0],
]); // is the body in view
const pitchOffset = (T) => {
  const k = bodyVisibility(T)[0];
  return extraPitch * 0.28 * (1 - k) + Math.max(0, extraPitch - 0.13) * k;
};

/* ---------- the viewer's head: finger or mouse, with a little inertia, never too far ---------- */
const head = { x: 0, y: 0, tx: 0, ty: 0, sx: 0, sy: 0, lastMove: 0 },
  lookLimits = sampleTable([
    [0, 0.36, 0.16],
    [30.5, 0.36, 0.16],
    [31.5, 0.6, 0.2],
    [58, 0.6, 0.2],
    [59, 0.85, 0.3],
    [83.2, 0.7, 0.25],
    [83.75, 0.34, 0.1],
    [89.3, 0.34, 0.1],
    [90, 0.6, 0.2],
    [111.8, 0.85, 0.3],
    [112.4, 0.4, 0.15],
    [117, 0.4, 0.15],
    [117.8, 0.85, 0.3],
    [131, 0.85, 0.3],
  ]);
const softLimit = (v, l) => l * Math.tanh(v / l),
  easeInput = (v) => Math.sign(v) * Math.abs(v) ** 1.35;
let drag = null,
  releasedAt = 0;
function updateLook(dt, h) {
  if (!drag && h - releasedAt > 700) {
    const k = Math.exp(-dt * 1.2);
    head.tx *= k;
    head.ty *= k;
  }
  if (h - head.lastMove > 2600) head.sx = head.sy = 0; // it comes back by itself
  const k = 1 - Math.exp(-dt * (drag ? 16 : 5)),
    x = head.x,
    y = head.y;
  head.x += (head.tx + head.sx - x) * k;
  head.y += (head.ty + head.sy - y) * k;
  if (Math.abs(head.x - x) + Math.abs(head.y - y) > 1e-5) needsRedraw = true;
}
let q1, q2, q3, vB, X, Y;
function draw(t) {
  const p = world.pose(t),
    T = t / FPS,
    [d, b] = lookLimits(T),
    portrait = extraPitch > 0.2,
    gx = head.x,
    gy = head.y,
    rx = softLimit(gx, gx > 0 ? 0.85 : d),
    ry = softLimit(gy, gy > 0 ? 0.5 : portrait ? b * (1 - 0.6 * bodyVisibility(T)[0]) : b) + pitchOffset(T);
  world.U.uT.value = t;
  world.U.uMode.value = 0;
  q3.copy(p.q);
  vB.copy(p.p);
  world.animate(t, false);
  if (Math.abs(rx) + Math.abs(ry) > 0.0005) {
    world.lookAround(true);
    q3.premultiply(q1.setFromAxisAngle(Y, rx)).multiply(q2.setFromAxisAngle(X, ry));
  }
  world.settings.dome.value = 1 - 0.9 * Math.max(portraitBlend, smoothStep(0.05, 0.4, ry));
  world.setView(q3, vB);
  world.renderFrame(p.e);
  const o = Math.round(smoothStep(113.35, 114.55, T) * smoothStep(116.57, 115.98, T) * 100) / 100;
  if (o !== titleOpacity) {
    titleOpacity = o;
    endCard.style.opacity = o;
  }
}
let titleOpacity = -1;

/* ---------- sound: browsers wait for a gesture; any tap will do, even while loading ---------- */
const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
let soundtrack = null;
async function loadAudio(onProgress) {
  const r = await fetch('assets/film.mp3');
  if (!r.ok) throw new Error('film.mp3 ' + r.status);
  if (!r.body?.getReader) {
    const b = await r.blob();
    onProgress(1);
    return URL.createObjectURL(b);
  }
  const l = r.body.getReader(),
    m = [];
  let n = 0;
  for (;;) {
    const { done, value } = await l.read();
    if (done) break;
    m.push(value);
    n += value.length;
    onProgress(Math.min(1, n / (Number(r.headers.get('content-length')) || 3745581)));
  }
  onProgress(1);
  return URL.createObjectURL(new Blob(m, { type: 'audio/mpeg' }));
}
function unlockAudio() {
  // called inside a gesture: playback is allowed from then on
  if (video) {
    video.muted = false;
    soundEnabled = true;
    soundHint.classList.remove('visible');
    if (video.paused && !document.hidden && state === 'video') video.play().catch(() => {});
    return;
  }
  if (soundEnabled) return;
  if (state === 'playing' && soundtrack) {
    audio.currentTime = frame / FPS;
    audio.play().then(onAudioStart, () => {});
    return;
  }
  if (!audio.src) audio.src = soundtrack ?? SILENCE;
  audio.play().then(
    () => {
      if (state !== 'playing') {
        audio.pause();
        audio.currentTime = 0;
      }
      onAudioStart();
    },
    () => {}
  );
}
function onAudioStart() {
  soundEnabled = true;
  soundHint.classList.remove('visible');
  if (state === 'loading') {
    const m = $('promptText');
    m.querySelector('span').textContent = 'Sound on';
    m.animate([{ opacity: 1 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }], {
      duration: 2200,
      fill: 'forwards',
    });
  }
}
function startAudio() {
  if (!soundtrack) return;
  if (audio.src !== soundtrack) audio.src = soundtrack;
  audio.currentTime = frame / FPS;
  audio.play().then(onAudioStart, () => {
    soundEnabled = false;
    soundHint.classList.add('visible');
    setTimeout(() => soundHint.classList.remove('visible'), 9000);
  });
}

/* ---------- sequence ---------- */
let screenLock = null;
const keepAwake = () => {
  navigator.wakeLock?.request('screen').then(
    (v) => {
      screenLock = v;
    },
    () => {}
  );
};
function beginPlayback(T = 0) {
  frame = T * FPS;
  state = 'playing';
  previousTime = performance.now();
  needsRedraw = true;
  loadingScreen.classList.add('fadeOut');
  startAudio();
  keepAwake();
  setTimeout(hideLoader, 1800);
}
function hideLoader() {
  if (state === 'loading' || state === 'ended') return;
  loadingScreen.hidden = true;
  dawn.release();
}
function finishPlayback() {
  state = 'ended';
  if (!video) {
    failures = 0;
    saveHeartbeat(false);
  }
  audio.pause();
  screenLock?.release().catch(() => {});
  showQualityPanel(false);
  dawn.paint();
  loadingScreen.hidden = false;
  loadingScreen.classList.add('replay');
  loadingScreen.removeAttribute('role');
  $('promptText')
    .getAnimations()
    .forEach((a) => a.cancel());
  $('promptText').innerHTML = `<span>${touchDevice ? 'Tap' : 'Click'} to replay</span>`;
  requestAnimationFrame(() => requestAnimationFrame(() => loadingScreen.classList.remove('fadeOut')));
}
const MOVIE_BYTES = 41994552;
/* the film as a video: when 3D is not possible, it carries on from the same spot */
function useVideoFallback(T = 0) {
  if (video) return;
  const starting = state === 'loading';
  state = 'video';
  world = null;
  audio.pause();
  audio.removeAttribute('src');
  showQualityPanel(false);
  endCard.style.opacity = 0;
  saveHeartbeat(false);
  video = document.createElement('video');
  video.id = 'v';
  video.playsInline = true;
  video.setAttribute('webkit-playsinline', '');
  video.preload = 'auto';
  canvas.after(video);
  canvas.style.display = 'none';
  if (T > 0)
    video.addEventListener(
      'loadedmetadata',
      () => {
        video.currentTime = T;
      },
      { once: true }
    );
  const showLoadError = () => {
    $('promptText').innerHTML =
      '<span>The film could not load. Check your connection, then try again.</span>';
    loadingScreen.hidden = false;
    loadingScreen.classList.remove('fadeOut');
  };
  // streamed if the server can send byte ranges; otherwise the film is loaded whole, with the same light bar
  (async () => {
    const e = await fetch('assets/film.mp4', { headers: { Range: 'bytes=0-1' } });
    if (e.status === 206) {
      e.body?.cancel().catch(() => {});
      video.src = 'assets/film.mp4';
      return;
    }
    if (!e.ok) throw new Error('film.mp4 ' + e.status);
    const l = e.body.getReader(),
      m = [],
      t = +e.headers.get('content-length') || MOVIE_BYTES;
    let n = 0;
    for (;;) {
      const { done, value } = await l.read();
      if (done) break;
      m.push(value);
      n += value.length;
      if (starting) dawn.onProgress(Math.min(0.95, (n / t) * 0.95));
    }
    video.src = URL.createObjectURL(new Blob(m, { type: 'video/mp4' }));
  })().catch(showLoadError);
  const playMovie = () => {
    video.muted = !soundEnabled;
    video.play().then(
      () => {
        if (soundEnabled) return;
        video.muted = false;
        if (video.paused) {
          video.muted = true;
          video.play().catch(() => {});
          soundHint.classList.add('visible');
          setTimeout(() => soundHint.classList.remove('visible'), 9000);
        } else soundEnabled = true;
      },
      () => {
        video.muted = true;
        video.play().catch(() => {});
        soundHint.classList.add('visible');
      }
    );
    if (starting) {
      dawn.onProgress(1);
      setTimeout(() => {
        loadingScreen.classList.add('fadeOut');
        setTimeout(hideLoader, 1800);
      }, 900);
    }
    keepAwake();
  };
  if (starting) {
    const bufferProgress = () => {
      if (state === 'video' && loadingScreen.hidden === false && video.buffered.length)
        dawn.onProgress(Math.min(0.95, video.buffered.end(video.buffered.length - 1) / 10));
    };
    video.addEventListener('progress', bufferProgress);
  }
  if (video.readyState > 2) playMovie();
  else video.addEventListener('canplay', playMovie, { once: true });
  video.addEventListener('ended', finishPlayback);
  video.addEventListener('click', unlockAudio);
  video.addEventListener('error', showLoadError);
}
function replay() {
  if (video) {
    state = 'video';
    video.currentTime = initialTime;
    video.muted = false;
    soundEnabled = true;
    video.play().catch(() => {});
    loadingScreen.classList.add('fadeOut');
    setTimeout(hideLoader, 1800);
    keepAwake();
  } else {
    unlockAudio();
    beginPlayback(initialTime);
  }
}
function setPaused(b) {
  if (video) {
    if (state === 'video') b ? video.pause() : video.play().catch(() => {});
    return;
  }
  if (b && state === 'playing') {
    state = 'pause';
    audio.pause();
  } else if (!b && state === 'pause') {
    state = 'playing';
    previousTime = performance.now();
    if (soundEnabled) startAudio();
    keepAwake();
  }
  needsRedraw = true;
}
function tick(h) {
  if (video) return;
  requestAnimationFrame(tick);
  if (!world || state === 'loading' || state === 'ended') return;
  const elapsed = (h - previousTime) / 1000,
    dt = clampValue(elapsed, 0, 0.1);
  previousTime = h;
  updateLook(dt, h);
  if (state === 'playing') {
    frame += dt * FPS;
    if (soundEnabled && !audio.paused) {
      const d = audio.currentTime * FPS - frame;
      if (Math.abs(d) < 20) frame += d * 0.08;
      else if (Math.abs(d) < N - 40) audio.currentTime = frame / FPS;
    }
    needsRedraw = true;
    monitorFrameTime(elapsed);
    if (frame >= N - 1) {
      frame = N - 1;
      draw(frame);
      finishPlayback();
      return;
    }
  }
  if (needsRedraw) {
    needsRedraw = false;
    draw(frame);
  }
}

/* ---------- tap: the three levels ---------- */
let panelTimer = 0;
const QUALITY_OPTIONS = [...qualityPanel.querySelectorAll('input')];
function showQualityPanel(b, ms = 4200) {
  clearTimeout(panelTimer);
  qualityPanel.classList.toggle('visible', b);
  qualityPanel.inert = !b;
  if (b) {
    soundHint.classList.remove('visible');
    panelTimer = setTimeout(() => showQualityPanel(false), ms);
  }
}
const syncSelection = () =>
  QUALITY_OPTIONS.forEach((c) => {
    c.checked = c.value === quality;
  });
QUALITY_OPTIONS.forEach((c) => {
  c.onchange = () => {
    quality = c.value;
    dynamicScale = 1;
    try {
      localStorage.setItem(QUALITY_KEY, quality);
    } catch {
      /* never mind */
    }
    applyQuality();
    showQualityPanel(true, 1500);
  };
});
qualityPanel.addEventListener('pointerdown', () => showQualityPanel(true));
canvas.addEventListener('pointerdown', (e) => {
  if (drag || !world) return;
  drag = {
    id: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    a: head.tx,
    b: head.ty,
    t: performance.now(),
    moved: false,
  };
  head.sx = head.sy = 0;
  canvas.setPointerCapture?.(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (drag?.id === e.pointerId) {
    const l = Math.max(360, Math.min(innerWidth, 1100)),
      dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 9) return;
    if (!drag.moved) {
      drag.moved = true;
      drag.x = e.clientX;
      drag.y = e.clientY;
      return;
    }
    head.tx = clampValue(drag.a + (dx / l) * 1.25, -1.4, 1.4);
    head.ty = clampValue(drag.b + (dy / l) * 1.25, -0.9, 0.9);
    needsRedraw = true;
  } else if (e.pointerType === 'mouse' && !drag) {
    head.sx = -easeInput(clampValue((e.clientX / innerWidth) * 2 - 1, -1, 1)) * 0.3;
    head.sy = -easeInput(clampValue((e.clientY / innerHeight) * 2 - 1, -1, 1)) * 0.16;
    head.lastMove = performance.now();
  }
});
const releaseDrag = (e) => {
  if (drag?.id !== e.pointerId) return;
  const g = drag;
  drag = null;
  releasedAt = performance.now();
  if (e.type === 'pointerup' && !g.moved) {
    unlockAudio();
    showQualityPanel(!qualityPanel.classList.contains('visible'));
  }
};
canvas.addEventListener('pointerup', releaseDrag);
canvas.addEventListener('pointercancel', releaseDrag);
for (const e of ['click', 'touchend'])
  for (const o of [canvas, qualityPanel])
    o.addEventListener(
      e,
      () => {
        if (world && state !== 'ended') unlockAudio();
      },
      { passive: true }
    );
document.documentElement.addEventListener('mouseleave', () => {
  head.sx = head.sy = 0;
});
loadingScreen.addEventListener('click', () => {
  if (state === 'ended') replay();
  else unlockAudio();
});
addEventListener('keydown', (e) => {
  if (e.target.matches('input') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === ' ') {
    e.preventDefault();
    if (state === 'ended') replay();
    else if (state === 'loading') unlockAudio();
    else setPaused(video ? !video.paused : state === 'playing');
  }
});
let contextLost = false;
document.addEventListener('visibilitychange', () => {
  saveHeartbeat(isActive());
  if (!document.hidden && contextLost) useVideoFallback(frame / FPS);
  else setPaused(document.hidden);
});
let resizeTimer = 0;
addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(applyQuality, 60);
});
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  contextLost = true;
  failures++;
  if (!document.hidden) useVideoFallback(frame / FPS);
}); // the graphics card gave up: the video takes over, nothing is reloaded
document.addEventListener('contextmenu', (e) => e.preventDefault());

/* ---------- loading ---------- */
const parts = { m: 0, s: 0 },
  updateProgress = () => {
    if (!video) dawn.onProgress(((parts.m * 28.3 + parts.s * 3.05) / 31.35) * 0.93);
  },
  delay = (ms) => new Promise((q) => setTimeout(q, ms));
async function load() {
  saveHeartbeat(true);
  const audioReady = loadAudio((f) => {
    parts.s = f;
    updateProgress();
  }).then(
    (u) => {
      soundtrack = u;
    },
    () => {
      parts.s = 1;
      updateProgress();
    }
  );
  const m = await createWorld(canvas, {
    lightweight: lightweight || lowPower,
    lowPower,
    onProgress: (f) => {
      parts.m = Math.max(parts.m, f);
      updateProgress();
    },
  });
  await audioReady;
  if (video) return;
  dawn.onProgress(0.96);
  await delay(60);
  const T = m.THREE;
  q1 = new T.Quaternion();
  q2 = new T.Quaternion();
  q3 = new T.Quaternion();
  vB = new T.Vector3();
  X = new T.Vector3(1, 0, 0);
  Y = new T.Vector3(0, 1, 0);
  m.settings.grading.value = 1;
  m.settings.halo.value = lowPower ? 0 : 0.07;
  world = m;
  // everything is prepared ahead so nothing stutters during the film; then the device is timed to pick the starting level
  applyQuality();
  const w = m.W,
    h = m.H;
  m.setSize(192, 108);
  for (const s of [32.9, 34.5, 40, 66.5, 82.5, 84.3, 86, 90.5, 94.8, 101]) {
    draw(s * FPS);
    await delay(0);
    if (video) return;
  }
  m.setSize(w, h);
  if (!chosen) {
    const gl = m.renderer.getContext(),
      b = new Uint8Array(4),
      sampleFrame = (s) => {
        draw(s * FPS);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b);
      };
    sampleFrame(32.9);
    const t0 = performance.now(),
      L = [33, 48, 70.5, 82.7];
    for (const s of L) sampleFrame(s);
    const ms = (performance.now() - t0) / L.length;
    quality = !lightweight && ms < 8 ? 'ultra' : ms < 25 ? 'high' : 'smooth';
  }
  syncSelection();
  applyQuality();
  draw(resumeTime * FPS);
  dawn.onProgress(1);
  await delay(1050);
  if (video) return;
  requestAnimationFrame((t) => {
    previousTime = t;
    tick(t);
  });
  beginPlayback(resumeTime);
  if (document.hidden) setPaused(true);
}
if (failures > 1) useVideoFallback(resumeTime);
else
  load().catch((e) => {
    console.error(e);
    useVideoFallback(resumeTime);
  });
globalThis.page = {
  get world() {
    return world;
  },
  get failures() {
    return failures;
  },
  get video() {
    return video;
  },
  useVideoFallback,
  get state() {
    return state;
  },
  get frame() {
    return frame;
  },
  get quality() {
    return quality;
  },
  get soundEnabled() {
    return soundEnabled;
  },
  seek(t) {
    frame = t;
    if (!audio.paused) audio.currentTime = t / FPS;
    needsRedraw = true;
  },
  draw,
  setPaused,
  applyQuality,
  head,
  pitchOffset,
};
