// Synthesised firework sounds (Web Audio, no audio files). Every call picks a random variation.
// A real shell is: sharp bang + low thump + a long rumbling echo, and glitter shells add a crackle.
let ctx, master, rev, noise, last = 0;
const LEVEL = .7; // headroom: the big combo shell stacks several bangs
let on = localStorage.getItem('kl2027-sound') !== '0';
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const weighted = list => { let r = Math.random() * list.reduce((s, [, w]) => s + w, 0); for (const [k, w] of list) if ((r -= w) < 0) return k; };

export const soundOn = () => on;
export function setSound(v) {
  on = v; localStorage.setItem('kl2027-sound', v ? '1' : '0');
  if (master) master.gain.value = v ? LEVEL : 0;
}

// Browsers only allow audio after a tap, so call this from a pointer event.
export function unlock() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain(); master.gain.value = on ? LEVEL : 0;
    const comp = ctx.createDynamicsCompressor(); // keeps a busy finale from clipping
    master.connect(comp); comp.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // echo off the buildings: 2.4 s of fading noise as a reverb impulse
    const len = ctx.sampleRate * 2.4, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const x = ir.getChannelData(c); for (let i = 0; i < len; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.5; }
    rev = ctx.createConvolver(); rev.buffer = ir;
    const wet = ctx.createGain(); wet.gain.value = .7;
    rev.connect(wet); wet.connect(master);
  }
  if (ctx.state === 'suspended') ctx.resume();
}

// one shaped voice -> pan -> master, plus a send to the echo; `src` is an oscillator or noise source
function voice(src, t, attack, decay, peak, pan, filter, send) {
  const g = ctx.createGain(), p = ctx.createStereoPanner(), s = ctx.createGain();
  g.gain.setValueAtTime(.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(.0001, t + attack + decay);
  p.pan.value = Math.max(-1, Math.min(1, pan)); s.gain.value = send;
  (filter ? (src.connect(filter), filter) : src).connect(g); g.connect(p); p.connect(master); p.connect(s); s.connect(rev);
  src.start(t); src.stop(t + attack + decay + .05);
}
function hiss(t, dur, type, f0, f1, peak, pan, { q = 1, attack = .005, send = .3 } = {}) {
  const s = ctx.createBufferSource(); s.buffer = noise;
  const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  voice(s, t, attack, dur, peak, pan, f, send);
}
const ready = () => ctx && on && ctx.state === 'running';

// rocket going up: a muffled mortar "thoomp", then a hissing motor that climbs in pitch, often with a thin whistle
export function sfxLaunch(x, k = 1) { // x: 0 (left) .. 1 (right); k > 1 for the bigger shells
  if (!ready()) return;
  const t = ctx.currentTime, pan = (x * 2 - 1) * .7;
  hiss(t, .18, 'lowpass', rand(500, 800), 90, .5 * k, pan, { attack: .003, send: .2 });
  hiss(t + .02, .5 * k, 'bandpass', rand(500, 800), rand(2500, 3500), .2 * k, pan, { q: 1.2, attack: .06, send: .15 });
  hiss(t + .02, .45 * k, 'highpass', 3000, 5500, .08 * k, pan, { attack: .08, send: .1 }); // sparks
  if (k > 1 || Math.random() < .55) {
    const o = ctx.createOscillator(), lfo = ctx.createOscillator(), depth = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(rand(1200, 1700), t); o.frequency.exponentialRampToValueAtTime(rand(3200, 4200), t + .45 * k);
    lfo.frequency.value = rand(14, 24); depth.gain.value = 60; lfo.connect(depth); depth.connect(o.frequency); // wobble
    voice(o, t + .02, .08, .4 * k, .05, pan, null, .2); lfo.start(t); lfo.stop(t + 1);
  }
}

// The bang is all filtered noise (a pitched sine drop sounds like a kick drum, not an explosion):
// a sharp crack, a muffled body, a low punch, then a long rolling echo. f = pitch of the body (lower = bigger shell).
function bang(t, pan, v, f, { crack = 1, punch = 1, rumble = 1, tail = rand(1.2, 2) } = {}) {
  hiss(t, .06, 'lowpass', rand(9000, 12000), 2000, .9 * v * crack, pan, { attack: .0005, send: .25 });   // crack
  hiss(t, .1, 'highpass', 2500, 6000, .4 * v * crack, pan, { attack: .0005, send: .3 });                 // sizzle on top of the crack
  hiss(t + .004, .35, 'lowpass', 2200 * f, 260, .7 * v, pan, { q: .5, attack: .003, send: .4 });          // body
  hiss(t + .004, .55, 'lowpass', 320 * f, 55, .9 * v * punch, pan, { q: .5, attack: .006, send: .35 });  // low punch you feel
  hiss(t + .05, tail, 'lowpass', 900, 90, .4 * v * rumble, pan, { attack: .08, send: .8 });               // rolling echo
}
function crackle(t, pan, v, n, span) { // glitter: many tiny clicks, thickest at the start
  for (let i = 0; i < n; i++) hiss(t + Math.random() ** 1.8 * span, rand(.012, .04), 'bandpass', rand(2500, 9000), rand(1800, 5000), rand(.12, .4) * v, pan + rand(-.25, .25), { q: 2, attack: .001, send: .2 });
}

// size 0.6..1.3 scales volume and pitch (bigger = lower, louder); kind 'big' / 'grand' are the combo shells
export function sfxBurst(x, size = 1, kind) {
  if (!ready()) return;
  const t = ctx.currentTime;
  if (t - last < .035) return; // many bursts in the same instant would only add mud
  last = t;
  const pan = (x * 2 - 1) * .7, v = .55 + size * .3, f = 1.3 - size * .3;
  switch (kind || weighted([['shell', 35], ['glitter', 25], ['salute', 15], ['double', 15], ['distant', 10]])) {
    case 'big':
      bang(t, pan, 1.5, .7, { punch: 1.2, tail: 3 });
      bang(t + .22, pan - .3, 1, .85, { tail: 2 }); bang(t + .4, pan + .3, .9, .9, { tail: 2 });
      crackle(t + .3, pan, 1, 70, 2.5);
      break;
    case 'grand':
      bang(t, pan, 1.45, .6, { punch: 1.2, tail: 4 });
      [[.18, -.4], [.34, .4], [.52, -.2], [.7, .2]].forEach(([d, p], i) => bang(t + d, pan + p, .95 - i * .08, .75 + i * .05, { tail: 2.5 }));
      crackle(t + .3, pan, .9, 130, 3.5);
      break;
    case 'glitter': bang(t, pan, v * .7, f, { tail: 1 }); crackle(t + .1, pan, v, Math.round(rand(25, 50)), rand(1.2, 2)); break;
    case 'salute': bang(t, pan, v * 1.15, f * .9, { crack: 1.4, rumble: .5, tail: .7 }); break; // one huge crack, short tail
    case 'double': { const d = rand(.09, .2); bang(t, pan, v * .7, f * 1.1, { tail: .5 }); bang(t + d, pan, v, f, { tail: 1.6 }); break; }
    case 'distant': bang(t + rand(.05, .15), pan, v * .55, f * 1.3, { crack: .5, tail: 2.2 }); break; // far away: soft crack, mostly rumble
    default: bang(t, pan, v, f);
  }
}
