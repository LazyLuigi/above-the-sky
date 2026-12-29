// The film as a video file: every image is computed one by one, then encoded by the browser itself, with its sound.
import { createWorld } from './world.js';
import { Muxer, ArrayBufferTarget, FileSystemWritableFileStreamTarget } from '../vendor/mp4-muxer.mjs';

const $ = (id) => document.getElementById(id),
  args = new URLSearchParams(location.search),
  END = 7020,
  COVER = 3256; // film time is counted in sixtieths of a second
const SIZES = {
  720: [1280, 720, 7e6],
  1080: [1920, 1080, 18e6],
  1440: [2560, 1440, 30e6],
  2160: [3840, 2160, 55e6],
}; // width, height, bits per second at 30 images per second
const step = (a, b, x) => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
const halton = (i, b) => {
  let f = 1,
    r = 0;
  for (; i > 0; i = Math.floor(i / b)) {
    f /= b;
    r += f * (i % b);
  }
  return r;
};
const channel = new MessageChannel(),
  waiting = [];
channel.port1.onmessage = () => waiting.shift()?.();
const breathe = () =>
  new Promise((done) => {
    waiting.push(done);
    channel.port2.postMessage(0);
  }); // lets the page live, even in a hidden tab
const say = (text) => {
    $('state').textContent = text;
  },
  progress = (p) => {
    $('bar').firstElementChild.style.width = p * 100 + '%';
    $('bar').setAttribute('aria-valuenow', Math.round(p * 100));
  };
const minutes = (s) => (s < 90 ? Math.max(1, Math.round(s)) + ' s' : Math.round(s / 60) + ' min');
for (const id of ['size', 'fps', 'look']) if (args.get(id)) $(id).value = args.get(id);
$('cover').checked = args.get('cover') === '1';

/* ---------- one image ---------- */
// how many moments are added up: smooth edges everywhere, slight motion blur after the opening shot, more samples when the jets go by
// A shorter shutter keeps the foreground snow and fingers separable while
// the helmet rolls. Preserve the full interval during the unhurried reveal.
function fallShutter(t) {
  const dive = step(100.32, 100.96, t) * (1 - step(101.57, 102.13, t));
  const stop = step(101.88, 102.14, t) * (1 - step(103.43, 103.81, t));
  return (
    0.91 -
    0.34 * dive -
    0.46 * stop -
    0.35 * step(104.4, 104.81, t) -
    0.21 * step(108.65, 108.92, t) * (1 - step(109.18, 109.45, t))
  );
}
const samples = (t) =>
  args.has('quick')
    ? [1, 0]
    : t >= 6019 && t < 6754
      ? [16, fallShutter(t / 60)]
      : t > 5628 && t < 5733
        ? [12, 0.55]
        : t > 5490
          ? [t > 5700 && t < 6430 ? 16 : 8, 0.91]
          : t < 1800
            ? [4, 0]
            : (t > 4820 && t < 5144) || (t > 5286 && t < 5346) || (t > 5402 && t < 5630)
              ? [12, 0.6]
              : [8, 0.6];
let world = null,
  X,
  Y,
  qa,
  qb;
function draw(t) {
  const m = world,
    [K, open] = samples(t),
    F = (m.S.F * m.W) / 1920,
    at = (k) => Math.min(END - 1, t + ((k + 0.5) / K - 0.5) * open),
    smoke = m.continuation.vapor;
  let exposure = 0;
  for (let k = 0; k < K; k++) exposure += m.pose(at(k)).e / K;
  for (let k = 0; k < K; k++) {
    const u = at(k),
      p = m.pose(u),
      eye = p.p.clone(),
      look = p.q
        .clone()
        .multiply(qa.setFromAxisAngle(Y, (halton(k + 1, 2) - 0.5) / F))
        .multiply(qb.setFromAxisAngle(X, (halton(k + 1, 3) - 0.5) / F));
    if (smoke) smoke.uJitter.value = ((t / 2) % 997) + k / K;
    m.setView(look, eye);
    m.U.uT.value = u;
    m.animate(u);
    m.setView(look, eye);
    m.renderFrame(exposure, k, K);
  }
}

/* ---------- the title at the end, as on the page ---------- */
function title(x, w, h, t) {
  const T = t / 60,
    o = step(113.35, 114.55, T) * step(116.57, 115.98, T);
  if (o <= 0) return;
  const s = h / 1080,
    line = (text, font, size, box, top, blur, shade) => {
      x.font = `${font.weight} ${size}px ${font.name}`;
      const m = x.measureText(text),
        a = m.fontBoundingBoxAscent,
        d = m.fontBoundingBoxDescent;
      x.shadowColor = shade;
      x.shadowBlur = blur * s;
      x.shadowOffsetY = s;
      x.fillText(text, w / 2, top + (box - a - d) / 2 + a);
    };
  const small = 34 * s,
    big = 112 * s,
    bottom = h * 0.91;
  x.save();
  x.globalAlpha = o;
  x.fillStyle = '#f4efe6';
  x.textAlign = 'center';
  x.textBaseline = 'alphabetic';
  line(
    '@theLazyLuigi',
    { weight: 500, name: 'BodyFont, sans-serif' },
    small,
    small * 1.3,
    bottom - small * 1.3,
    12,
    '#06101fc0'
  );
  line(
    'Above the Sky',
    { weight: 600, name: 'TitleFont, sans-serif' },
    big,
    big,
    bottom - small * 1.9 - big,
    22,
    '#06101fb0'
  );
  x.restore();
}

/* ---------- from screen colours to video colours ---------- */
// The usual format of video files (Rec. 709, limited range), computed on the graphics card: the result does not depend on the browser's own conversion.
function converter(source, w, h) {
  const gl = new OffscreenCanvas(1, 1).getContext('webgl2', { antialias: false }),
    W = w / 4,
    H = (h * 3) / 2,
    bytes = new Uint8Array((w * h * 3) / 2),
    shader = (type, text) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, text);
      gl.compileShader(s);
      return s;
    };
  const program = gl.createProgram();
  gl.attachShader(
    program,
    shader(
      gl.VERTEX_SHADER,
      `#version 300 es
void main(){gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.,0.,1.);}`
    )
  );
  gl.attachShader(
    program,
    shader(
      gl.FRAGMENT_SHADER,
      `#version 300 es
precision highp float;precision highp int;uniform sampler2D image;uniform ivec2 size;uniform float turn;out vec4 o;
const vec3 L=vec3(.2126,.7152,.0722);
float noise(int i){uint n=uint(i)*747796405u+uint(turn)*2891336453u;n=((n>>((n>>28u)+4u))^n)*277803737u;return float((n>>22u)^n)/4294967295.-.5;}
vec3 pair(ivec2 p){vec3 c=vec3(0);for(int y=0;y<2;y++)for(int x=0;x<2;x++)c+=texelFetch(image,p*2+ivec2(x,y),0).rgb;return c*.25;}
void main(){vec4 r;ivec2 q=ivec2(gl_FragCoord.xy);int area=size.x*size.y;for(int k=0;k<4;k++){int i=q.y*size.x+q.x*4+k;float v;
if(i<area)v=16.+219.*dot(texelFetch(image,ivec2(i%size.x,i/size.x),0).rgb,L);
else{int j=i-area,half_=size.x/2;bool red=j>=area/4;if(red)j-=area/4;vec3 c=pair(ivec2(j%half_,j/half_));float y=dot(c,L);v=128.+224.*(red?(c.r-y)/1.5748:(c.b-y)/1.8556);}
r[k]=(v+noise(i)*.9)/255.;}o=r;}`
    )
  );
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error('colour conversion: ' + gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const target = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, target);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, W, H);
  gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer());
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0);
  const image = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, image);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  gl.uniform2i(gl.getUniformLocation(program, 'size'), w, h);
  gl.viewport(0, 0, W, H);
  const turn = gl.getUniformLocation(program, 'turn');
  return {
    frame(n, fps) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.uniform1f(turn, n % 4096);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      return new VideoFrame(bytes, {
        format: 'I420',
        codedWidth: w,
        codedHeight: h,
        timestamp: Math.round((n * 1e6) / fps),
        duration: Math.round(1e6 / fps),
        colorSpace: { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false },
      });
    },
    close() {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}

/* ---------- encoders ---------- */
const LEVELS = [
  ['1f', 3600, 108000, 17e6],
  ['20', 5120, 216000, 25e6],
  ['28', 8192, 245760, 25e6],
  ['2a', 8704, 522240, 62e6],
  ['32', 22080, 589824, 168e6],
  ['33', 36864, 983040, 3e8],
  ['34', 36864, 2073600, 3e8],
]; // H.264 levels: blocks per image, blocks and bits per second
async function videoSetup(width, height, fps, bitrate) {
  const blocks = Math.ceil(width / 16) * Math.ceil(height / 16),
    levels = LEVELS.filter((l) => l[1] >= blocks && l[2] >= blocks * fps && l[3] >= bitrate).map((l) => l[0]);
  for (const hardwareAcceleration of ['prefer-hardware', 'no-preference'])
    for (const profile of ['6400', '4d00', '42e0', '4200'])
      for (const level of levels) {
        const setup = {
          codec: `avc1.${profile}${level}`,
          width,
          height,
          bitrate,
          framerate: fps,
          bitrateMode: 'variable',
          latencyMode: 'quality',
          hardwareAcceleration,
          avc: { format: 'avc' },
        };
        try {
          if ((await VideoEncoder.isConfigSupported(setup)).supported) return setup;
        } catch {
          /* next one */
        }
      }
  throw new Error(
    'This browser cannot write H.264 video at this size. Use a recent Google Chrome, or a smaller size.'
  );
}
async function soundSetup() {
  if (!globalThis.AudioEncoder) return null;
  for (const [name, codec] of [
    ['aac', 'mp4a.40.2'],
    ['opus', 'opus'],
  ])
    for (const bitrate of [256000, 192000, 128000]) {
      const setup = { codec, sampleRate: 48000, numberOfChannels: 2, bitrate };
      try {
        if ((await AudioEncoder.isConfigSupported(setup)).supported) return { name, setup };
      } catch {
        /* next one */
      }
    }
  return null;
}
async function sound(from, to) {
  // the soundtrack between two moments of the film, in 48 kHz stereo
  const bytes = await (await fetch('assets/film.mp3')).arrayBuffer(),
    all = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(bytes),
    a = Math.round((from / 60) * 48000),
    n = Math.round(((to - from) / 60) * 48000);
  return [0, 1].map((c) => {
    const d = new Float32Array(n),
      s = all.getChannelData(Math.min(c, all.numberOfChannels - 1));
    d.set(s.subarray(a, Math.min(s.length, a + n)));
    return d;
  });
}

/* ---------- the whole film ---------- */
let running = false,
  halt = false;
async function render(from, to, label) {
  if (running || !world) return;
  const size = $('size').value,
    fps = Number($('fps').value),
    look = $('look').value,
    cover = $('cover').checked,
    [w, h, rate] = SIZES[size],
    total = Math.round(((to - from) / 60) * fps);
  const name = `Above the Sky ${size}p ${fps} ${look}${label}.mp4`;
  let stream = null,
    writer = null,
    muxer = null;
  running = true;
  halt = false;
  $('save').hidden = true;
  const controls = [$('go'), $('test'), $('size'), $('fps'), $('look'), $('cover')];
  controls.forEach((c) => {
    c.disabled = true;
  });
  try {
    if (globalThis.showSaveFilePicker && !args.has('auto')) {
      say('Choose where to save the video.');
      stream = await (
        await showSaveFilePicker({
          suggestedName: name,
          types: [{ description: 'Video', accept: { 'video/mp4': ['.mp4'] } }],
        })
      ).createWritable();
    }
    say('Getting ready...');
    $('stop').hidden = false;
    const lock = await navigator.wakeLock?.request('screen').catch(() => null);
    const setup = await videoSetup(w, h, fps, Math.round(rate * (fps > 30 ? 1.6 : 1))),
      track = await soundSetup(),
      target = stream ? new FileSystemWritableFileStreamTarget(stream) : new ArrayBufferTarget(),
      seconds = (to - from) / 60;
    muxer = new Muxer({
      target,
      video: { codec: 'avc', width: w, height: h, frameRate: fps },
      ...(track ? { audio: { codec: track.name, numberOfChannels: 2, sampleRate: 48000 } } : {}),
      fastStart: stream
        ? { expectedVideoChunks: total + 4, expectedAudioChunks: Math.ceil(seconds * 60) + 16 }
        : 'in-memory',
    });
    let trouble = null;
    const video = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: (e) => {
        trouble = e;
      },
    });
    video.configure(setup);
    world.settings.grading.value = look === 'graded' ? 1 : 0;
    world.settings.halo.value = look === 'graded' ? 0.07 : 0;
    world.settings.grain.value = look === 'graded' ? 0.008 : 0;
    world.setSize(w, h);
    const flat = new OffscreenCanvas(w, h),
      x = flat.getContext('2d', { alpha: false }),
      view = $('view').getContext('2d', { alpha: false }),
      colours = converter(flat, w, h),
      start = performance.now();
    let done = 0,
      shown = 0;
    for (let n = 0; n < total && !halt; n++) {
      const t = cover && !n ? COVER : from + (n * 60) / fps;
      draw(t);
      x.drawImage($('c'), 0, 0);
      title(x, w, h, t);
      const image = colours.frame(n, fps);
      video.encode(image, { keyFrame: n % (fps * 2) === 0 || (cover && n === 1) });
      image.close();
      done = n + 1;
      while (video.encodeQueueSize > 3 && !trouble) await new Promise((q) => setTimeout(q, 4));
      if (trouble) throw trouble;
      const now = performance.now();
      if (now - shown > 400) {
        shown = now;
        view.drawImage(flat, 0, 0, 1280, 720);
        progress(done / total);
        const left = ((now - start) / 1000 / done) * (total - done);
        say(
          `Image ${done} of ${total}, ${done < 20 ? 'measuring the speed' : 'about ' + minutes(left) + ' left'}. Keep this tab in front.`
        );
        if (!document.hidden)
          await Promise.race([new Promise(requestAnimationFrame), new Promise((q) => setTimeout(q, 60))]);
      }
      await breathe();
    }
    say('Adding the sound...');
    await video.flush();
    video.close();
    colours.close();
    if (track && done) {
      const [l, r] = await sound(from, from + (done * 60) / fps),
        audio = new AudioEncoder({
          output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
          error: (e) => {
            trouble = e;
          },
        });
      audio.configure(track.setup);
      for (let i = 0; i < l.length; i += 4800) {
        const n = Math.min(4800, l.length - i),
          both = new Float32Array(n * 2);
        both.set(l.subarray(i, i + n));
        both.set(r.subarray(i, i + n), n);
        const part = new AudioData({
          format: 'f32-planar',
          sampleRate: 48000,
          numberOfFrames: n,
          numberOfChannels: 2,
          timestamp: Math.round((i / 48000) * 1e6),
          data: both,
        });
        audio.encode(part);
        part.close();
        if (!(i % 480000)) await breathe();
      }
      await audio.flush();
      audio.close();
      if (trouble) throw trouble;
    }
    muxer.finalize();
    const spent = minutes((performance.now() - start) / 1000),
      note = !track
        ? ' This browser could not write the sound: use a recent Google Chrome.'
        : track.name === 'opus'
          ? ' The sound is in Opus format, which QuickTime cannot play: use Google Chrome on a Mac to get AAC.'
          : '';
    if (stream) {
      await stream.close();
      stream = null;
      say(`Done in ${spent}: "${name}" is saved.${note}`);
    } else {
      const file = new Blob([target.buffer], { type: 'video/mp4' });
      $('save').href = URL.createObjectURL(file);
      $('save').download = name;
      $('save').hidden = false;
      globalThis.result = file;
      if (args.has('auto')) $('save').click();
      say(`Done in ${spent}: ${Math.max(1, Math.round(file.size / 1e6))} MB. Click "Save the video".${note}`);
    }
    progress(1);
    lock?.release().catch(() => {});
  } catch (e) {
    await stream?.abort().catch(() => {});
    console.error(e);
    progress(0);
    say(e.name === 'AbortError' ? 'Cancelled. Nothing was written.' : 'It stopped: ' + e.message);
  } finally {
    running = false;
    $('stop').hidden = true;
    controls.forEach((c) => {
      c.disabled = false;
    });
  }
}
$('stop').onclick = () => {
  halt = true;
};
$('go').onclick = () => render(0, END, '');
$('test').onclick = () => render(4920, 5220, ' test'); // the test covers the jets, the heaviest moment
addEventListener('beforeunload', (e) => {
  if (running) e.preventDefault();
});

/* ---------- start ---------- */
try {
  if (!globalThis.VideoEncoder)
    throw new Error('this browser is too old to write a video. Use a recent Google Chrome.');
  const m = await createWorld($('c'), { measure: true, onProgress: (p) => progress(p) }),
    T = m.THREE;
  X = new T.Vector3(1, 0, 0);
  Y = new T.Vector3(0, 1, 0);
  qa = new T.Quaternion();
  qb = new T.Quaternion();
  const smoke = m.continuation.vapor;
  if (smoke) {
    smoke.scaleFactor = 1;
    smoke.frozen = true;
    smoke.uSmoothing.value = 1;
    smoke.uN.value = 32;
  }
  await Promise.all([document.fonts.load('600 112px TitleFont'), document.fonts.load('500 34px BodyFont')]);
  world = m;
  m.settings.grading.value = 1;
  m.settings.halo.value = 0.07;
  m.setSize(1280, 720);
  draw(COVER);
  $('view').getContext('2d', { alpha: false }).drawImage($('c'), 0, 0, 1280, 720);
  progress(0);
  $('go').disabled = $('test').disabled = false;
  say('Ready. Start with the 5-second test.');
  if (args.has('auto')) {
    const start = Math.max(0, Math.min(END - 2, Number(args.get('from')) || 0));
    const stop = Math.min(END, Number(args.get('to')) || END);
    if (stop > start) render(start, stop, '');
    else say('Choose an end frame after the start frame.');
  }
} catch (e) {
  console.error(e);
  say('The scene could not start: ' + e.message);
}
globalThis.video = {
  get world() {
    return world;
  },
  get running() {
    return running;
  },
  draw,
  render,
};
