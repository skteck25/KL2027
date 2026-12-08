// Draws night sky, stars and the pill-pixel KL skyline (with KLCC twin towers) on a 2D canvas.
// Returns the y of the skyline top, so taps below it are ignored.
const C = { cream: '#f5f0db', red: '#e83830', orange: '#f27329', yellow: '#ffc72b', pink: '#f56ba8', ice: '#8cd1f2',
  block: '#131a36', white: '#fafafa', teal: '#61c7c2', violet: '#8f80e0' };
const WINDOWS = ['cream', 'cream', 'cream', 'ice', 'ice', 'yellow', 'pink', 'teal', 'violet', 'orange', 'white'];

function seeded(seed) { // mulberry32, so the skyline looks the same on every resize
  let a = seed;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function drawBackdrop(cv, W, H, dpr) {
  cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const rnd = seeded(2027);
  const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#05050f'); sky.addColorStop(1, '#1a124d');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  g.fillStyle = C.white;
  for (let i = 0; i < W * H / 9000; i++) { g.globalAlpha = .2 + rnd() * .5; g.beginPath(); g.arc(rnd() * W, rnd() * H * .7, .5 + rnd() * .7, 0, 7); g.fill(); }
  g.globalAlpha = 1;

  const small = W < 600, cell = small ? 3.25 : 5.5, bandH = small ? 31 : 37, tc = small ? 7.5 : 10, cx = W / 2;
  const bw = 3 * tc, gap = tc * 1.3, xs = [cx - (bw + gap) / 2, cx + (bw + gap) / 2]; // tower width, gap, centres
  const fill = k => { g.fillStyle = C[k]; };
  const pill = (x, y, w, h, k) => { fill(k); g.beginPath(); g.roundRect(x, y, w, h, Math.min(w, h) / 2); g.fill(); };
  const dot = (x, y, d, k) => { fill(k); g.beginPath(); g.arc(x, y, d / 2, 0, 7); g.fill(); };

  // buildings, leaving a clear gap where the towers stand
  const cols = Math.ceil(W / cell), top = new Array(cols).fill(H), half = bw + gap / 2 + tc * 1.2, zl = cx - half, zr = cx + half;
  for (let x = 0; x < W;) {
    if (x >= zl && x < zr) { x = zr; continue; }
    let w = Math.round(cell * (2 + rnd() * 3));
    if (x < zl && x + w > zl) w = Math.max(cell, Math.floor(zl - x));
    const h = bandH * (.5 + rnd() * .45);
    pill(x, H - h, w + 1, h + 30, 'block');
    for (let c = Math.floor(x / cell); c < Math.min(cols, Math.floor((x + w) / cell)); c++) top[c] = Math.min(top[c], H - h);
    x += w;
  }
  // windows: little pills and dots
  for (let c = 0; c < cols; c++) {
    if (top[c] < H && rnd() < .6) dot(c * cell + cell / 2, top[c] - cell * .35, cell * .38, WINDOWS[Math.floor(rnd() * WINDOWS.length)]);
    for (let y = top[c] + cell * .5; y < H - cell * .3; y += cell) {
      if (rnd() < .3) continue;
      const k = WINDOWS[Math.floor(rnd() * WINDOWS.length)], t = rnd(), px = c * cell + cell / 2, py = y + cell / 2;
      if (t < .4) pill(px - cell * .31, py - cell * .19, cell * .62, cell * .38, k);
      else if (t < .8) pill(px - cell * .19, py - cell * .31, cell * .38, cell * .62, k);
      else dot(px, py, cell * .42, k);
    }
  }

  // KLCC: 46 thin floors of tiny pills in six stepped tiers, podium, two-level skybridge on V legs, ringed spires
  const N = 46, step = 14 * tc / N, ph = Math.max(1, step * .6), floorY = k => H + step - ph - (k + 1) * step; // k = 0 is the ground floor
  const tierW = []; [[3, 12], [2.7, 9], [2.4, 8], [2, 7], [1.6, 6], [1.2, 4]].forEach(([w, n]) => { for (let i = 0; i < n; i++) tierW.push(w * tc); });
  const glow = g.createRadialGradient(0, 0, 0, 0, 0, bw * 1.8);
  glow.addColorStop(0, 'rgba(232,56,48,.4)'); glow.addColorStop(1, 'rgba(232,56,48,0)');
  g.save(); g.translate(cx, H - tc * 5.5); g.scale(1, 2.4); g.fillStyle = glow; g.fillRect(-bw * 2, -bw * 2, bw * 4, bw * 4); g.restore();
  // podium (the mall at the foot of the towers) with tiny windows
  const pw = 2 * bw + gap + tc * 2, pH = tc * 1.3;
  fill('block'); g.beginPath(); g.roundRect(cx - pw / 2, H - pH, pw, pH + 4, 3); g.fill();
  for (let y = H - pH + 2; y < H - 1; y += 2.2) for (let x = cx - pw / 2 + 2; x < cx + pw / 2 - 2; x += 2.4) if (rnd() < .5) dot(x, y, .9, ['cream', 'yellow', 'orange'][Math.floor(rnd() * 3)]);
  for (let k = 0; k < N; k++) { // the towers, floor by floor; every 6th floor is a lighter band
    const tw = tierW[k], seg = Math.max(3, Math.round(tw / (tc * .42))), sw = tw / seg, y = floorY(k), band = k % 6 === 0;
    for (const tx of xs) for (let i = 0; i < seg; i++) {
      const q = rnd(), col = band ? (q < .5 ? 'cream' : 'orange') : i === 0 || i === seg - 1 ? 'orange' : q < .62 ? 'red' : q < .85 ? 'orange' : 'cream';
      pill(tx - tw / 2 + i * sw + sw * .1, y, sw * .8, ph, col);
    }
  }
  // skybridge (floors 26-27) and its inverted-V legs
  const bTw = tierW[26], bx0 = xs[0] + bTw / 2, bx1 = xs[1] - bTw / 2, bn = Math.max(3, Math.round((bx1 - bx0) / (tc * .42)));
  for (const k of [26, 27]) for (let i = 0; i < bn; i++) pill(bx0 + (bx1 - bx0) / bn * i + .3, floorY(k), (bx1 - bx0) / bn - .6, ph * 1.1, i % 3 ? 'cream' : 'orange');
  g.strokeStyle = C.orange; g.lineWidth = .9; g.lineCap = 'round'; g.beginPath();
  g.moveTo(cx, floorY(26) + ph); g.lineTo(xs[0] + tierW[17] / 2, floorY(17)); g.moveTo(cx, floorY(26) + ph); g.lineTo(xs[1] - tierW[17] / 2, floorY(17)); g.stroke();
  // spires: segments with little rings, a thin needle and a red tip light
  const sp = Math.max(.9, tc * .12);
  for (const tx of xs) {
    let y = floorY(N - 1);
    for (let i = 0; i < 3; i++) { const len = tc * 1.1; pill(tx - sp / 2, y - len, sp, len * .85, i % 2 ? 'cream' : 'red'); y -= len; dot(tx, y, sp * 2, 'cream'); }
    pill(tx - sp * .3, y - tc * .9, sp * .6, tc * .9, 'cream'); dot(tx, y - tc * .9, tc * .3, 'red');
  }
  return H - bandH;
}
