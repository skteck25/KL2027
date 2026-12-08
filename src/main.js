import * as THREE from 'three';
import { TARGET, parts } from './countdown.js';
import { drawBackdrop } from './city.js';
import { unlock, setSound, soundOn, sfxLaunch, sfxBurst } from './sound.js';

const $ = id => document.getElementById(id);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const q = new URLSearchParams(location.search);
const target = q.has('t') ? Date.now() + Number(q.get('t')) * 1000 : TARGET; // ?t=8 -> test the finale in 8 s
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const PAL = { pink: hex('#f56ba8'), yellow: hex('#ffc72b'), ice: hex('#8cd1f2'), orange: hex('#f2732a'), cream: hex('#f5f0db'), white: hex('#ffffff') };
const PAIRS = [['pink', 'cream'], ['yellow', 'white'], ['ice', 'pink'], ['orange', 'yellow'], ['cream', 'ice'], ['yellow', 'orange'], ['pink', 'yellow']];

const renderer = new THREE.WebGLRenderer({ canvas: $('fx'), alpha: true, antialias: false });
renderer.setClearColor(0, 0);
const scene = new THREE.Scene();
const cam = new THREE.OrthographicCamera(0, 1, 0, 1, -1, 1); // 1 unit = 1 css px, y points down
const t0 = performance.now();
const now = () => (performance.now() - t0) / 1000;

// ---- bursts: every particle's path is computed on the GPU from its birth time ----
const MAXB = 40, PER = 128, N = MAXB * PER; // at most 40 live bursts; the oldest is recycled
const A = { aOrigin: [2], aVel: [2], aBirth: [1], aLife: [1], aColor: [3], aSize: [1], aSeed: [1] };
const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
for (const [k, [n]] of Object.entries(A)) { A[k] = new THREE.BufferAttribute(new Float32Array(N * n), n); geo.setAttribute(k, A[k]); }
A.aBirth.array.fill(-1e4); A.aLife.array.fill(1);
const uniforms = { uTime: { value: 0 }, uPx: { value: 1 } };
const points = new THREE.Points(geo, new THREE.ShaderMaterial({
  uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `
    attribute vec2 aOrigin; attribute vec2 aVel; attribute float aBirth, aLife, aSize, aSeed; attribute vec3 aColor;
    uniform float uTime, uPx; varying vec3 vC; varying float vA;
    void main() {
      float t = uTime - aBirth, k = 2.2;
      if (t < 0. || t > aLife) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; vA = 0.; return; }
      vec2 p = aOrigin + aVel * (1. - exp(-k * t)) / k + vec2(0., 30. * t * t);
      float f = 1. - t / aLife;
      vA = pow(clamp(f * 1.7, 0., 1.), 1.2) * (.8 + .25 * sin(uTime * 28. + aSeed * 6.28)) * min(1., t * 30. + .3);
      vC = aColor;
      gl_PointSize = aSize * uPx * 1.7 * (.6 + .4 * f);
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 0., 1.);
    }`,
  fragmentShader: `
    varying vec3 vC; varying float vA;
    void main() {
      float c = 1. - clamp(length(gl_PointCoord - .5) * 2., 0., 1.);
      float a = c * c * vA * 1.4; // soft halo, hot white core
      if (a < .01) discard;
      gl_FragColor = vec4(mix(vC * 1.4, vec3(1.), c * c * c), a);
    }`,
}));
points.frustumCulled = false;
scene.add(points);

let slot = 0, W, H, BR, cityTop;
function burst(x, y, { size = rand(.6, 1.3), pair = pick(PAIRS), kind = pick(['rays', 'ring', 'stars', 'dots']), sound = true } = {}) {
  const R = BR * size, v = R * 2.2 / .92, [c1, c2] = pair;
  if (sound) sfxBurst(x / W, size);
  const i0 = (slot++ % MAXB) * PER, born = now();
  let n = 0;
  A.aBirth.array.fill(-1e4, i0, i0 + PER);
  const put = (ang, spd, delay, c, size, life) => {
    if (n >= PER) return;
    const i = i0 + n++;
    A.aOrigin.array.set([x, y], i * 2); A.aVel.array.set([Math.cos(ang) * spd, Math.sin(ang) * spd], i * 2);
    A.aBirth.array[i] = born + delay; A.aLife.array[i] = life; A.aSize.array[i] = size; A.aSeed.array[i] = Math.random();
    A.aColor.array.set(PAL[c], i * 3);
  };
  const trail = (ang, spd, c, size, life) => { for (let j = 0; j < 3; j++) put(ang, spd, j * .045, c, size - j * .8, life - j * .1); };
  if (kind === 'rays') for (let i = 0; i < 34; i++) trail(i / 34 * 6.283 + rand(-.05, .05), v * rand(.65, 1.05), i % 5 ? c1 : c2, 4.8, 1.6);
  else if (kind === 'ring') {
    for (let i = 0; i < 40; i++) put(i / 40 * 6.283, v * .95, 0, c2, 3.6, 1.6);
    for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; put(a, v * .6, 0, c1, 4.4, 1.4); put(a, v * .6, .05, c1, 3.4, 1.3); }
  } else if (kind === 'stars') for (let i = 0; i < 28; i++) {
    const a = i / 28 * 6.283 + rand(-.1, .1), s = v * rand(.5, 1);
    trail(a, s, c1, 4.2, 1.6); if (Math.random() < .6) put(a, s * 1.02, 0, c2, 6.5, 1.8);
  } else for (let i = 0; i < 90; i++) put(rand(0, 6.283), v * Math.sqrt(Math.random()), 0, Math.random() < .25 ? c2 : c1, rand(2.6, 4.6), rand(1.3, 1.9));
  for (const k in A) A[k].needsUpdate = true; // shortcut: re-uploads all 5k particles per burst, fine at ~8 bursts/s
}

// the big one: a huge three-layer shell, then a cascade of small bursts around it
function combo(x, y) {
  const pair = pick(PAIRS);
  sfxBurst(x / W, 2.2, 'big');
  burst(x, y, { size: 2.4, pair, kind: 'rays', sound: false });
  burst(x, y, { size: 1.8, pair: [pair[1], pair[0]], kind: 'ring', sound: false });
  burst(x, y, { size: 1.2, pair, kind: 'stars', sound: false });
  for (let i = 0, n = Math.round(rand(6, 9)), t = 150; i < n; i++, t += rand(70, 150)) setTimeout(() => {
    const a = rand(0, 6.283), d = BR * rand(1.6, 3);
    burst(x + Math.cos(a) * d, Math.min(y + Math.sin(a) * d, cityTop - 20), { size: rand(.6, .95), pair: Math.random() < .5 ? pair : pick(PAIRS) });
  }, t);
}

// the grandest one: a huge multi-layer shell, a flash of light, and a long cascade across the whole sky
function grandCombo(x, y) {
  const pair = pick(PAIRS), pair2 = pick(PAIRS);
  sfxBurst(x / W, 3, 'grand');
  if (!reduce) $('flash').animate([{ opacity: .22 }, { opacity: 0 }], { duration: 700 });
  burst(x, y, { size: 3.3, pair, kind: 'rays', sound: false });
  burst(x, y, { size: 3.3, pair: pair2, kind: 'rays', sound: false });
  burst(x, y, { size: 2.6, pair: [pair[1], pair[0]], kind: 'ring', sound: false });
  burst(x, y, { size: 2, pair: pair2, kind: 'stars', sound: false });
  burst(x, y, { size: 1.3, pair, kind: 'dots', sound: false });
  for (let i = 0, n = Math.round(rand(14, 18)), t = 200; i < n; i++, t += rand(60, 130)) setTimeout(() => {
    const a = rand(0, 6.283), d = BR * rand(2.2, 5);
    burst(Math.max(20, Math.min(W - 20, x + Math.cos(a) * d)), Math.max(60, Math.min(cityTop - 20, y + Math.sin(a) * d)),
      { size: rand(.7, 1.3), pair: Math.random() < .5 ? pair : pick(PAIRS) });
  }, t);
}

// ---- rockets: a bright head and a short tail, rising from the skyline to the tap point ----
const RMAX = 48, rockets = [];
const rGeo = new THREE.BufferGeometry();
const rPos = new THREE.BufferAttribute(new Float32Array(RMAX * 6 * 3), 3), rA = new THREE.BufferAttribute(new Float32Array(RMAX * 6), 1), rS = new THREE.BufferAttribute(new Float32Array(RMAX * 6), 1);
rGeo.setAttribute('position', rPos); rGeo.setAttribute('aA', rA); rGeo.setAttribute('aS', rS);
const rPts = new THREE.Points(rGeo, new THREE.ShaderMaterial({
  uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `attribute float aA, aS; uniform float uPx; varying float vA;
    void main() { vA = aA; gl_PointSize = aS * uPx; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
  fragmentShader: `varying float vA; void main() { float a = smoothstep(1., .3, length(gl_PointCoord - .5) * 2.) * vA; gl_FragColor = vec4(1., .97, .9, a); }`,
}));
rPts.frustumCulled = false;
scene.add(rPts);

// Every 4th-6th rocket is the big combo shell, every 10th-16th the grand one (counts are random).
// Rockets start at a random spot on the skyline and arc to the target.
const countdown = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
let sinceBig = 0, nextBig = countdown(4, 6), sinceGrand = 0, nextGrand = q.has('g') ? +q.get('g') : countdown(10, 16); // ?g=2 -> grand shell on the 2nd launch (testing)
function launch(x, y) {
  sinceBig++; sinceGrand++;
  const kind = sinceGrand >= nextGrand ? 'grand' : sinceBig >= nextBig ? 'big' : 'small';
  if (kind === 'grand') { sinceGrand = sinceBig = 0; nextGrand = countdown(10, 16); nextBig = countdown(4, 6); x = Math.max(W * .3, Math.min(W * .7, x)); }
  else if (kind === 'big') { sinceBig = 0; nextBig = countdown(4, 6); }
  y = Math.min(y, cityTop - 14, kind === 'grand' ? H * .34 : kind === 'big' ? H * .4 : Infinity);
  if (rockets.length >= RMAX) { const o = rockets.shift(); burst(o.x1, o.y1); }
  const y0 = cityTop + 6, x0 = Math.max(12, Math.min(W - 12, x + rand(-W * .3, W * .3)));
  rockets.push({ x0, y0, x1: x, y1: y, cx: (x0 + x) / 2 + rand(-100, 100), cy: y0 + (y - y0) * rand(.35, .7),
    wob: rand(3, 10), wf: rand(2, 5), ph: rand(0, 6.283), born: now(), dur: .45 + (y0 - y) / H * .3 + (kind === 'grand' ? .6 : kind === 'big' ? .3 : 0), kind });
  sfxLaunch(x0 / W, kind === 'grand' ? 1.8 : kind === 'big' ? 1.4 : 1);
}
const at = (r, p) => { // point on the arc at progress p (eased), with a little side-to-side wobble that dies out at both ends
  const e = 1 - (1 - Math.max(0, Math.min(1, p))) ** 2, u = 1 - e;
  return [u * u * r.x0 + 2 * u * e * r.cx + e * e * r.x1 + r.wob * Math.sin(r.ph + e * r.wf * 6.283) * Math.sin(e * Math.PI),
    u * u * r.y0 + 2 * u * e * r.cy + e * e * r.y1];
};

// ---- tap / hold ----
let launched = 0, pointer = null, timer;
function fire(e, jitter = 0) {
  if (e.clientY > cityTop) return; // tapping the city does nothing
  const x = e.clientX + rand(-jitter, jitter), y = e.clientY + rand(-jitter, jitter);
  launch(x, y);
  const r = document.createElement('div');
  r.className = 'ripple'; r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px';
  r.onanimationend = () => r.remove(); document.body.append(r);
  $('n').textContent = ++launched; $('pill').hidden = false; $('hint').style.opacity = 0;
  if (!reduce) navigator.vibrate?.(8);
}
addEventListener('pointerdown', e => {
  if (e.button > 0) return;
  unlock(); clearInterval(timer); pointer = e; fire(e);
  if (!reduce) timer = setInterval(() => (pointer ? fire(pointer, 14) : clearInterval(timer)), 120); // hold to keep firing
});
const release = () => { pointer = null; clearInterval(timer); };
// no button down any more (e.g. released outside the window) -> stop firing
addEventListener('pointermove', e => { if (pointer) e.buttons ? (pointer = e) : release(); });
for (const ev of ['pointerup', 'pointercancel', 'blur', 'visibilitychange']) addEventListener(ev, release);

// ---- sound toggle ----
const snd = $('snd');
const paint = () => { snd.classList.toggle('off', !soundOn()); snd.setAttribute('aria-pressed', soundOn()); };
snd.addEventListener('pointerdown', e => { e.stopPropagation(); unlock(); setSound(!soundOn()); paint(); }); // not a tap on the sky
paint();

// ---- countdown + finale ----
let finished = false;
function finale() {
  $('count').hidden = true; $('done').hidden = false; $('hint').style.opacity = 0;
  const end = Date.now() + 20000, bottom = $('hud').getBoundingClientRect().bottom + 20;
  const id = setInterval(() => {
    if (Date.now() > end) return clearInterval(id);
    launch(rand(30, W - 30), rand(bottom, cityTop - 40));
  }, reduce ? 700 : 150);
}
function tick() {
  const ms = target - Date.now(), p = parts(ms);
  if (p) for (const k in p) $(k).textContent = String(p[k]).padStart(2, '0');
  else if (!finished) {
    finished = true;
    if (-ms < 30000) finale(); else { $('count').hidden = true; $('done').hidden = false; $('hint').style.opacity = 0; } // opened long after midnight
  }
}
tick(); setInterval(tick, 250);

// ---- layout + loop ----
function resize() {
  W = innerWidth; H = innerHeight;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr); renderer.setSize(W, H);
  uniforms.uPx.value = dpr;
  Object.assign(cam, { left: 0, right: W, top: 0, bottom: H }); cam.updateProjectionMatrix();
  BR = 36 + Math.min(W, H) * .04;
  cityTop = drawBackdrop($('bg'), W, H, dpr);
}
addEventListener('resize', resize); resize();

renderer.setAnimationLoop(() => {
  const t = now();
  uniforms.uTime.value = t;
  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i];
    if ((t - r.born) / r.dur >= 1) { ({ small: burst, big: combo, grand: grandCombo })[r.kind](r.x1, r.y1); rockets.splice(i, 1); }
  }
  rA.array.fill(0);
  rockets.forEach((r, i) => {
    const p = (t - r.born) / r.dur;
    for (let j = 0; j < 6; j++) { // head, then 5 fading tail points that follow the same arc
      const k = i * 6 + j, [px, py] = at(r, p - j * .03);
      rPos.array.set([px, py, 0], k * 3); rA.array[k] = [1, .7, .5, .35, .22, .12][j]; rS.array[k] = ({ small: 5, big: 8, grand: 11 })[r.kind] - j * (r.kind === 'small' ? .6 : 1);
    }
  });
  rPos.needsUpdate = rA.needsUpdate = rS.needsUpdate = true;
  renderer.render(scene, cam);
});
