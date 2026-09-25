// Kentucky SBDC impact reel. 15s, 1920x1080, 60fps.
// Every frame is a pure function of time, so renderFrame(f) is deterministic for offline rendering.
// Open index.html#play for a live preview.

const W = 1920, H = 1080, FPS = 60, DUR = 15;
const C = {
  navy: '#1B2D5B', navyHi: '#253C75', deep: '#0E1834', red: '#C8102E', white: '#FFFFFF',
  lgray: '#F2F4F7', mgray: '#E0E4EA', text: '#333333', muted: '#777777', lnavy: '#A0B0D0',
};
const FONT = 'Carlito, "Liberation Sans", Arial, sans-serif';

const cv = document.getElementById('c');
const X = cv.getContext('2d');
function mk() { const c = document.createElement('canvas'); c.width = W; c.height = H; return [c, c.getContext('2d')]; }
const [offC, O] = mk();   // scene buffer
const [tmpC, T] = mk();   // smear scratch
const [bufA, A] = mk();   // transition buffers
const [bufB, B] = mk();

// ---------- math ----------
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const P = (t, a, b) => clamp((t - a) / (b - a));
const E = {
  outExpo: t => t >= 1 ? 1 : 1 - Math.pow(2, -10 * t),
  inExpo: t => t <= 0 ? 0 : Math.pow(2, 10 * t - 10),
  inOutExpo: t => t <= 0 ? 0 : t >= 1 ? 1 : t < .5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2,
  outCubic: t => 1 - Math.pow(1 - t, 3),
  inCubic: t => t * t * t,
  inOutCubic: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
  outQuart: t => 1 - Math.pow(1 - t, 4),
  outBack: t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  outBounce: t => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + .75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + .9375; return n * (t -= 2.625 / d) * t + .984375; },
};
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------- type ----------
const font = (size, w = 700) => `${w} ${size}px ${FONT}`;
function setFont(ctx, size, w = 700, ls = 0) { ctx.font = font(size, w); ctx.letterSpacing = ls + 'px'; }
function tw(ctx, str, size, w = 700, ls = 0) { ctx.save(); setFont(ctx, size, w, ls); const m = ctx.measureText(str).width; ctx.restore(); return m; }
function text(ctx, str, x, y, size, color, o = {}) {
  ctx.save(); setFont(ctx, size, o.w ?? 700, o.ls ?? 0); ctx.fillStyle = color; ctx.globalAlpha *= (o.alpha ?? 1);
  ctx.textAlign = o.align ?? 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillText(str, x, y); ctx.restore();
}
// Text that rises into view from behind an invisible mask line, then exits upward.
function mask(ctx, str, x, y, size, color, pin, pout = 0, o = {}) {
  if (pin <= 0 || pout >= 1) return;
  const w = tw(ctx, str, size, o.w ?? 700, o.ls ?? 0);
  const left = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x;
  const off = (1 - E.outExpo(pin)) * size * 1.15 - E.inExpo(pout) * size * 1.15;
  ctx.save(); ctx.beginPath(); ctx.rect(left - 30, y - size * 0.95, w + 60, size * 1.22); ctx.clip();
  text(ctx, str, left, y + off, size, color, { ...o, align: 'left' });
  ctx.restore();
}
// Scramble-decode effect.
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#/+';
function scramble(str, p, seed) {
  const r = rng(seed); let out = '';
  for (let i = 0; i < str.length; i++) {
    const th = i / str.length * 0.7;
    const rc = GLYPHS[Math.floor(r() * GLYPHS.length)];
    if (str[i] === ' ') out += ' ';
    else if (p > th + 0.3) out += str[i];
    else if (p > th) out += rc;
    else out += ' ';
  }
  return out;
}
// Rolling odometer. tpl: '#' = digit slot, anything else is literal. v = numeric value (float).
function odo(ctx, v, tpl, x, y, size, color, ghost) {
  ctx.save(); setFont(ctx, size, 700, -2); ctx.textBaseline = 'alphabetic';
  const dw = ctx.measureText('0').width;
  const nd = [...tpl].filter(c => c === '#').length;
  let di = nd - 1, cx = x, leadingDone = false;
  const h = size * 0.92;
  for (const ch of tpl) {
    if (ch === '#') {
      const p = Math.pow(10, di);
      const dv = v / p, base = Math.floor(dv);
      let f = dv - base;
      if (di > 0) f = clamp((v % p) - (p - 1)); // carry only while every lower digit rolls 9 -> 0
      const lead = di > 0 && v < p * 0.95;
      const a = lead ? 0.14 : 1;
      if (!lead) leadingDone = true;
      ctx.save(); ctx.beginPath(); ctx.rect(cx - 4, y - size * 0.78, dw + 8, size * 0.98); ctx.clip();
      ctx.fillStyle = lead ? ghost : color; ctx.globalAlpha = a;
      ctx.fillText(String(base % 10), cx, y - f * h);
      ctx.fillText(String((base + 1) % 10), cx, y + h - f * h);
      ctx.restore();
      cx += dw; di--;
    } else {
      ctx.fillStyle = (leadingDone || !/[,.]/.test(ch)) ? color : ghost;
      ctx.globalAlpha = (leadingDone || !/[,.]/.test(ch)) ? 1 : 0.14;
      ctx.fillText(ch, cx, y); ctx.globalAlpha = 1;
      cx += ctx.measureText(ch).width;
    }
  }
  ctx.restore();
  return cx - x;
}

// ---------- backgrounds ----------
function bgDark(ctx, t, drift = 14) {
  const g = ctx.createRadialGradient(W * 0.55, H * 0.42, 50, W * 0.5, H * 0.5, W * 0.75);
  g.addColorStop(0, C.navyHi); g.addColorStop(0.55, C.navy); g.addColorStop(1, C.deep);
  ctx.fillStyle = g; ctx.fillRect(-120, -120, W + 240, H + 240);
  ctx.fillStyle = 'rgba(160,176,208,0.10)';
  const sp = 48, ox = (t * drift) % sp, oy = (t * drift * 0.5) % sp;
  for (let y = -sp; y < H + sp; y += sp) for (let x = -sp; x < W + sp; x += sp) ctx.fillRect(x + ox, y + oy, 2, 2);
}
function bgLight(ctx, t, drift = 14) {
  ctx.fillStyle = C.lgray; ctx.fillRect(-120, -120, W + 240, H + 240);
  const g = ctx.createRadialGradient(W * 0.5, H * 0.45, 100, W * 0.5, H * 0.5, W * 0.7);
  g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(-120, -120, W + 240, H + 240);
  ctx.fillStyle = 'rgba(27,45,91,0.08)';
  const sp = 48, ox = (t * drift) % sp, oy = (t * drift * 0.5) % sp;
  for (let y = -sp; y < H + sp; y += sp) for (let x = -sp; x < W + sp; x += sp) ctx.fillRect(x + ox, y + oy, 2, 2);
}

// ---------- Kentucky geometry ----------
const KY = [[-89.42, 36.50], [-88.05, 36.50], [-88.07, 36.68], [-87.85, 36.64], [-86.5, 36.64], [-85.2, 36.62], [-83.68, 36.60], [-83.1, 36.75], [-82.6, 37.1], [-82.3, 37.3], [-81.97, 37.54], [-82.4, 37.9], [-82.6, 38.17], [-82.6, 38.42], [-82.8, 38.6], [-83.2, 38.62], [-83.65, 38.63], [-84.0, 38.78], [-84.23, 38.88], [-84.5, 39.1], [-84.82, 39.1], [-84.9, 38.8], [-85.4, 38.73], [-85.7, 38.29], [-85.9, 38.0], [-86.3, 38.15], [-86.5, 37.93], [-86.8, 37.99], [-87.1, 37.8], [-87.6, 37.97], [-88.0, 37.8], [-88.1, 37.5], [-88.5, 37.4], [-88.9, 37.2], [-89.1, 37.0], [-89.18, 36.97], [-89.3, 36.8], [-89.15, 36.7], [-89.42, 36.50]];
// 17 pins across the state (illustrative placement by region).
const CITIES = [[38.04, -84.50], [38.25, -85.76], [36.99, -86.44], [37.77, -87.11], [37.08, -88.60], [36.61, -88.31], [37.69, -85.86], [38.18, -83.43], [38.48, -82.64], [37.48, -82.52], [37.25, -83.19], [37.13, -84.08], [37.09, -84.60], [37.75, -84.29], [39.03, -84.46], [38.20, -84.87], [36.87, -87.49]];
const MAP = { k: 175, mx: 760, my: 328 };
const proj = (lon, lat, m = MAP) => [m.mx + (lon + 89.6) * 0.79 * m.k, m.my + (39.15 - lat) * m.k];
function kyPts(m) { return KY.map(([lo, la]) => proj(lo, la, m)); }
function kyPath(ctx, m) { const p = kyPts(m); ctx.beginPath(); p.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); }
function kyPartial(ctx, m, prog) {
  const p = kyPts(m); let L = 0; const seg = [];
  for (let i = 1; i < p.length; i++) { const d = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); seg.push(d); L += d; }
  let rem = prog * L; ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]); let head = p[0];
  for (let i = 1; i < p.length; i++) {
    if (rem >= seg[i - 1]) { ctx.lineTo(p[i][0], p[i][1]); rem -= seg[i - 1]; head = p[i]; }
    else { const f = rem / seg[i - 1]; head = [lerp(p[i - 1][0], p[i][0], f), lerp(p[i - 1][1], p[i][1], f)]; ctx.lineTo(head[0], head[1]); break; }
  }
  return head;
}
const PINS = CITIES.map(([la, lo]) => proj(lo, la)).sort((a, b) => a[0] - b[0]);
const EDGES = (() => {
  const set = new Set(), out = [];
  PINS.forEach((a, i) => {
    PINS.map((b, j) => [j, Math.hypot(a[0] - b[0], a[1] - b[1])]).filter(([j]) => j !== i)
      .sort((x, y) => x[1] - y[1]).slice(0, 2).forEach(([j]) => {
        const k = i < j ? `${i}-${j}` : `${j}-${i}`;
        if (!set.has(k)) { set.add(k); out.push([i, j]); }
      });
  });
  return out;
})();

// ---------- impacts: shake + flash ----------
const IMPACTS = [[0.5, 9], [1.0, 6], [1.5, 6], [2.25, 5], [5.0, 5], [6.5, 7], [8.0, 5], [9.5, 5], [11.0, 9], [11.5, 6], [12.0, 6], [12.35, 5], [12.8, 10]];
function shake(t) {
  let x = 0, y = 0;
  for (const [ti, a] of IMPACTS) if (t >= ti) { const k = a * Math.exp(-(t - ti) * 16); x += k * Math.sin(t * 93 + ti * 7); y += k * Math.cos(t * 71 + ti * 3); }
  return [x, y];
}

// ============ SCENE 1: intro + START. GROW. SUCCEED. ============
const S1 = { size: 300, sSize: 230 };
let DOT = { x: W / 2, y: H / 2, r: 20 };
function layoutDot() {
  const w = tw(X, 'SUCCEED', S1.sSize, 700, 6);
  const r = S1.sSize * 0.085;
  const total = w + 14 + 2 * r;
  const left = W / 2 - total / 2;
  DOT = { x: left + w + 14 + r, y: H / 2 + S1.sSize * 0.35 - r, r, left };
}
function wordP(ctx, word, cx, y, size, color, pcol) {
  // centered word + colored period
  const w = tw(ctx, word, size), pw = tw(ctx, '.', size);
  const left = cx - (w + pw) / 2;
  text(ctx, word, left, y, size, color); text(ctx, '.', left + w, y, size, pcol);
  return [left, w + pw];
}
function scene1(ctx, t) {
  bgDark(ctx, t, 30);
  const cy = H / 2;

  // opening streaks
  const hd = E.inOutExpo(P(t, 0.0, 0.42)), tl = E.inOutExpo(P(t, 0.18, 0.52));
  if (tl < 1) { ctx.fillStyle = C.red; ctx.fillRect(W * tl, cy - 3, W * (hd - tl), 6); }
  const hd2 = E.inOutExpo(P(t, 0.06, 0.46)), tl2 = E.inOutExpo(P(t, 0.25, 0.56));
  if (tl2 < 1) { ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(W * (1 - hd2), cy + 22, W * (hd2 - tl2), 2); ctx.fillRect(W * tl2 * 0.9, cy - 26, W * (hd2 - tl2) * 0.6, 1.5); }
  if (t < 0.55) {
    const a = 1 - P(t, 0.42, 0.52);
    text(ctx, scramble('KENTUCKY SMALL BUSINESS DEVELOPMENT CENTER', P(t, 0.04, 0.4), Math.floor(t * 30)), W / 2, cy - 60, 26, C.lnavy, { align: 'center', ls: 10, alpha: a });
  }

  const base = cy + S1.size * 0.35;
  // START.
  if (t >= 0.47 && t < 1.0) {
    const pin = P(t, 0.48, 0.74), pout = P(t, 0.9, 1.0);
    const s = lerp(1.22, 1, E.outExpo(P(t, 0.48, 0.85)));
    ctx.save(); ctx.translate(W / 2, cy); ctx.scale(s, s); ctx.translate(-W / 2, -cy);
    const w = tw(ctx, 'START.', S1.size);
    const left = W / 2 - w / 2;
    const off = (1 - E.outExpo(pin)) * S1.size * 1.15 - E.inExpo(pout) * S1.size * 1.15;
    ctx.save(); ctx.beginPath(); ctx.rect(left - 40, base - S1.size * 0.95, w + 80, S1.size * 1.2); ctx.clip();
    wordP(ctx, 'START', W / 2, base + off, S1.size, C.white, C.red);
    ctx.restore();
    const ul = E.outExpo(P(t, 0.56, 0.8)), ur = E.inExpo(P(t, 0.86, 0.97));
    ctx.fillStyle = C.red; ctx.fillRect(left + w * ur, base + 38, w * (ul - ur), 12);
    ctx.restore();
  }
  // GROW. (white card wipe, navy letters spring up)
  if (t >= 1.0 && t < 1.5) {
    const w = tw(ctx, 'GROW.', S1.size), left = W / 2 - w / 2;
    const bx0 = left - 50, bw = w + 100, by = base - S1.size * 0.83, bh = S1.size * 1.02;
    const r = E.outExpo(P(t, 1.0, 1.16)), l = E.inExpo(P(t, 1.38, 1.5));
    const x0 = bx0 + bw * l, x1 = bx0 + bw * r;
    if (x1 > x0) {
      ctx.fillStyle = C.white; ctx.fillRect(x0, by, x1 - x0, bh);
      ctx.save(); ctx.beginPath(); ctx.rect(x0, by, x1 - x0, bh); ctx.clip();
      let cx = left;
      [...'GROW.'].forEach((ch, i) => {
        const e = E.outBack(P(t, 1.03 + i * 0.03, 1.3 + i * 0.03));
        text(ctx, ch, cx, base + (1 - e) * S1.size * 0.9, S1.size, ch === '.' ? C.red : C.navy);
        cx += tw(ctx, ch, S1.size);
      });
      ctx.restore();
      ctx.fillStyle = C.red; ctx.fillRect(x1 - 8, by, 8, bh);
    }
  }
  // SUCCEED. (tracking collapse, red period that becomes the iris)
  if (t >= 1.5) {
    const ls = lerp(90, 6, E.outExpo(P(t, 1.5, 1.85)));
    const w = tw(ctx, 'SUCCEED', S1.sSize, 700, ls);
    const r = DOT.r, total = w + 14 + 2 * r, left = W / 2 - total / 2;
    const sb = H / 2 + S1.sSize * 0.35;
    let cx = left;
    ctx.save(); setFont(ctx, S1.sSize, 700, ls);
    [...'SUCCEED'].forEach((ch, i) => {
      const e = E.outExpo(P(t, 1.5 + i * 0.025, 1.75 + i * 0.025));
      ctx.globalAlpha = e; ctx.fillStyle = C.white;
      ctx.fillText(ch, cx, sb + (1 - e) * 140);
      cx += ctx.measureText(ch).width;
    });
    ctx.restore();
    const ds = E.outBack(P(t, 1.66, 1.86));
    ctx.fillStyle = C.red; ctx.beginPath(); ctx.arc(left + w + 14 + r, sb - r, r * ds, 0, Math.PI * 2); ctx.fill();
  }
}

// ============ SCENE 2: statewide network map ============
function scene2(ctx, t) {
  bgDark(ctx, t);
  const push = 1 + 0.05 * E.inOutCubic(P(t, 1.9, 5.0));
  ctx.save(); ctx.translate(W * 0.62, H / 2); ctx.scale(push, push); ctx.translate(-W * 0.62, -H / 2);

  const fa = P(t, 2.9, 3.5);
  if (fa > 0) { kyPath(ctx, MAP); ctx.fillStyle = `rgba(160,176,208,${0.13 * fa})`; ctx.fill(); }
  const dp = E.inOutCubic(P(t, 2.05, 3.15));
  if (dp > 0) {
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    kyPartial(ctx, MAP, dp); ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = 18; ctx.stroke();
    const head = kyPartial(ctx, MAP, dp); ctx.strokeStyle = C.white; ctx.lineWidth = 4; ctx.stroke();
    if (dp < 1) {
      ctx.fillStyle = 'rgba(200,16,46,0.3)'; ctx.beginPath(); ctx.arc(head[0], head[1], 22, 0, 7); ctx.fill();
      ctx.fillStyle = C.red; ctx.beginPath(); ctx.arc(head[0], head[1], 9, 0, 7); ctx.fill();
    }
  }
  EDGES.forEach(([a, b], i) => {
    const p = E.outCubic(P(t, 3.3 + i * 0.018, 3.75 + i * 0.018)); if (p <= 0) return;
    const [ax, ay] = PINS[a], [bx, by] = PINS[b];
    ctx.strokeStyle = 'rgba(255,255,255,0.32)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(lerp(ax, bx, p), lerp(ay, by, p)); ctx.stroke();
    if (t > 3.7) {
      const ph = ((t - 3.7) * 1.1 + i * 0.29) % 1;
      ctx.fillStyle = `rgba(255,255,255,${Math.sin(ph * Math.PI) * 0.9})`;
      ctx.beginPath(); ctx.arc(lerp(ax, bx, ph), lerp(ay, by, ph), 3, 0, 7); ctx.fill();
    }
  });
  PINS.forEach(([x, y], i) => {
    const t0 = 2.9 + i * 0.035, s = E.outBack(P(t, t0, t0 + 0.35));
    if (s <= 0) return;
    for (let k = 0; k < 2; k++) {
      if (t - t0 < k * 0.6) continue;
      const ph = ((t - t0) * 0.85 + k * 0.5) % 1;
      ctx.strokeStyle = `rgba(200,16,46,${0.6 * (1 - ph)})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, 10 + 56 * ph, 0, 7); ctx.stroke();
    }
    ctx.fillStyle = C.red; ctx.beginPath(); ctx.arc(x, y, 11 * s, 0, 7); ctx.fill();
    ctx.fillStyle = C.white; ctx.beginPath(); ctx.arc(x, y, 4 * s, 0, 7); ctx.fill();
  });
  ctx.restore();

  // left column copy
  const pp = E.outExpo(P(t, 2.35, 2.7));
  if (pp > 0) {
    ctx.fillStyle = C.red; ctx.fillRect(140, 296, 250 * pp, 54);
    ctx.save(); ctx.beginPath(); ctx.rect(140, 296, 250 * pp, 54); ctx.clip();
    text(ctx, 'SINCE 1981', 162, 334, 30, C.white, { ls: 7 }); ctx.restore();
  }
  if (t > 2.55) odo(ctx, 17 * E.outQuart(P(t, 2.6, 3.6)), '##', 128, 650, 330, C.white, C.lnavy);
  mask(ctx, 'OFFICES', 140, 745, 92, C.white, P(t, 2.8, 3.2), 0, { ls: 4 });
  mask(ctx, 'ONE NETWORK.', 142, 812, 38, C.lnavy, P(t, 2.95, 3.35), 0, { ls: 5 });
  mask(ctx, 'SERVING ALL OF KENTUCKY.', 142, 862, 38, C.lnavy, P(t, 3.05, 3.45), 0, { ls: 5 });
}

// ============ SCENE 3: stats ============
function statCopy(ctx, t, t0, idx, val, tpl, label, light) {
  const fg = light ? C.navy : C.white, sub = light ? C.muted : C.lnavy;
  const u = t - t0;
  const ip = E.outExpo(P(u, 0.0, 0.4));
  ctx.fillStyle = C.red; ctx.fillRect(140, 318, 70 * ip, 6);
  mask(ctx, `IMPACT / 0${idx}`, 232, 332, 28, sub, P(u, 0.02, 0.4), 0, { ls: 7 });
  odo(ctx, val * E.outQuart(P(u, 0.05, 0.85)), tpl, 128, 590, 240, fg, sub);
  mask(ctx, label, 140, 690, 66, fg, P(u, 0.15, 0.6), 0, { ls: 2 });
  mask(ctx, 'SINCE INCEPTION', 142, 750, 28, sub, P(u, 0.28, 0.7), 0, { ls: 7 });
}
// clients: dot matrix
const GRID = (() => {
  const r = rng(11), cols = 22, rows = 13, sp = 34, x0 = 1060, y0 = 300, dots = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = x0 + i * sp, y = y0 + j * sp;
    dots.push({ x, y, d: Math.hypot(x - x0, y - (y0 + rows * sp / 2)), j: r(), red: r() < 0.13 });
  }
  return { dots, x0, y0, rows, sp };
})();
function sClients(ctx, t) {
  bgLight(ctx, t);
  const u = t - 5.0;
  statCopy(ctx, t, 5.0, 1, 85972, '##,###', 'CLIENTS ASSISTED', true);
  for (const d of GRID.dots) {
    const st = 0.05 + d.d * 0.0009 + d.j * 0.08;
    const s = E.outBack(P(u, st, st + 0.35)); if (s <= 0) continue;
    const wave = u > 0.75 ? 1 + 0.45 * Math.exp(-Math.pow((d.d - (u - 0.75) * 1300) / 70, 2)) : 1;
    ctx.fillStyle = d.red ? C.red : C.navy;
    ctx.beginPath(); ctx.arc(d.x, d.y, 9 * s * wave, 0, 7); ctx.fill();
  }
  const la = E.outCubic(P(u, 0.6, 0.95));
  if (la > 0) {
    const ly = GRID.y0 + GRID.rows * GRID.sp + 36;
    ctx.globalAlpha = la; ctx.fillStyle = C.navy; ctx.beginPath(); ctx.arc(GRID.x0, ly - 9, 9, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
    text(ctx, '1 DOT ≈ 300 CLIENTS', GRID.x0 + 24, ly, 24, C.muted, { ls: 5, alpha: la });
  }
}
// jobs: rising bars
const BARS = (() => { const r = rng(5); return Array.from({ length: 16 }, (_, i) => i === 15 ? 470 : 70 + i * 22 + r() * 60); })();
function sJobs(ctx, t) {
  bgDark(ctx, t);
  const u = t - 6.5;
  statCopy(ctx, t, 6.5, 2, 48426, '##,###', 'JOBS CREATED', false);
  const bx = 1030, by = 800, bw = 36, gap = 12;
  for (let k = 1; k <= 5; k++) {
    const p = E.outCubic(P(u, k * 0.04, 0.45 + k * 0.04));
    ctx.fillStyle = 'rgba(160,176,208,0.16)'; ctx.fillRect(bx, by - k * 100, 16 * (bw + gap) * p, 1.5);
  }
  BARS.forEach((h, i) => {
    const s = E.outBack(P(u, 0.12 + i * 0.035, 0.55 + i * 0.035)); if (s <= 0) return;
    const x = bx + i * (bw + gap), hh = h * s;
    ctx.fillStyle = i === 15 ? C.red : `rgba(255,255,255,${0.35 + 0.6 * i / 15})`;
    ctx.fillRect(x, by - hh, bw, hh);
  });
  ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(bx - 10, by, 16 * (bw + gap) * E.outExpo(P(u, 0, 0.5)) + 10, 3);
  const pk = E.outBack(P(u, 0.85, 1.15));
  if (pk > 0) {
    const x = bx + 15 * (bw + gap) + bw / 2, y = by - 470 - 30;
    ctx.save(); ctx.translate(x, y); ctx.scale(pk, pk);
    ctx.fillStyle = C.red; ctx.beginPath(); ctx.moveTo(0, -26); ctx.lineTo(18, 0); ctx.lineTo(-18, 0); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}
// businesses: storefronts dropping in
function store(ctx, x, y, w, h, v) {
  const aw = h * 0.3;
  ctx.fillStyle = C.navy; ctx.fillRect(x + w * 0.05, y + aw * 0.6, w * 0.9, h - aw * 0.6);
  ctx.fillRect(x - 2, y, w + 4, aw * 0.26);
  const n = 6, sw = w / n;
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = i % 2 ? C.white : C.red;
    ctx.beginPath(); ctx.moveTo(x + i * sw, y + aw * 0.26); ctx.lineTo(x + (i + 1) * sw, y + aw * 0.26);
    ctx.lineTo(x + (i + 1) * sw, y + aw); ctx.arc(x + i * sw + sw / 2, y + aw, sw / 2, 0, Math.PI); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = v ? C.lnavy : '#C9D3E6'; ctx.fillRect(x + w * 0.14, y + aw + h * 0.12, w * 0.42, h * 0.3);
  ctx.fillStyle = C.white; ctx.fillRect(x + w * 0.64, y + aw + h * 0.12, w * 0.22, h - aw - h * 0.12);
  ctx.fillStyle = C.navy; ctx.beginPath(); ctx.arc(x + w * 0.82, y + aw + h * 0.42, 2.5, 0, 7); ctx.fill();
  if (v) {
    ctx.fillStyle = C.red; ctx.fillRect(x + w * 0.2, y + aw + h * 0.17, w * 0.3, h * 0.12);
    text(ctx, 'OPEN', x + w * 0.35, y + aw + h * 0.265, Math.round(h * 0.1), C.white, { align: 'center' });
  }
}
const STORES = (() => {
  const r = rng(21), out = [];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 5; i++) out.push({ i, j, d: (j * 5 + i) * 0.03 + r() * 0.08, v: r() < 0.5 });
  return out;
})();
function sBiz(ctx, t) {
  bgLight(ctx, t);
  const u = t - 8.0;
  statCopy(ctx, t, 8.0, 3, 3754, '#,###', 'NEW BUSINESSES STARTED', true);
  const cw = 140, ch = 125, gx = 22, gy = 30, x0 = 1030, y0 = 318;
  for (const s of STORES) {
    const p = P(u, 0.06 + s.d, 0.66 + s.d); if (p <= 0) continue;
    const e = E.outBounce(p);
    const x = x0 + s.i * (cw + gx), y = y0 + s.j * (ch + gy) - (1 - e) * 720;
    ctx.fillStyle = `rgba(27,45,91,${0.12 * e})`; ctx.fillRect(x - 6, y0 + s.j * (ch + gy) + ch, cw + 12, 5);
    store(ctx, x, y, cw, ch, s.v);
  }
}
// capital: growth curve
const CURVE = x => (Math.exp(3.2 * x) - 1) / (Math.exp(3.2) - 1) + 0.025 * Math.sin(x * 26) * x;
function sCapital(ctx, t) {
  bgDark(ctx, t);
  const u = t - 9.5;
  statCopy(ctx, t, 9.5, 4, 12, '$#.#B+', 'IN CAPITAL ACCESSED', false);
  const x0 = 1010, x1 = 1790, y0 = 300, y1 = 790;
  for (let k = 0; k <= 6; k++) {
    const p = E.outCubic(P(u, k * 0.03, 0.4 + k * 0.03));
    ctx.fillStyle = 'rgba(160,176,208,0.12)'; ctx.fillRect(x0 + k * (x1 - x0) / 6, y1 - (y1 - y0) * p, 1.5, (y1 - y0) * p);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(x0, y1, (x1 - x0) * E.outExpo(P(u, 0, 0.5)), 3);
  const p = E.inOutCubic(P(u, 0.1, 1.1));
  if (p > 0) {
    const n = Math.max(2, Math.floor(160 * p)), pts = [];
    for (let i = 0; i <= n; i++) { const x = i / n * p; pts.push([lerp(x0, x1, x), y1 - CURVE(x) * (y1 - y0)]); }
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, 'rgba(160,176,208,0.45)'); g.addColorStop(1, 'rgba(160,176,208,0)');
    ctx.beginPath(); ctx.moveTo(x0, y1); pts.forEach(([x, y]) => ctx.lineTo(x, y)); ctx.lineTo(pts[pts.length - 1][0], y1); ctx.closePath();
    ctx.fillStyle = g; ctx.fill();
    ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.strokeStyle = C.white; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.stroke();
    const [hx, hy] = pts[pts.length - 1];
    const pulse = (u * 1.6) % 1;
    ctx.strokeStyle = `rgba(200,16,46,${0.7 * (1 - pulse)})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(hx, hy, 14 + 40 * pulse, 0, 7); ctx.stroke();
    ctx.fillStyle = C.red; ctx.beginPath(); ctx.arc(hx, hy, 13, 0, 7); ctx.fill();
    ctx.fillStyle = C.white; ctx.beginPath(); ctx.arc(hx, hy, 5, 0, 7); ctx.fill();
  }
  const la = P(u, 0.5, 0.9);
  text(ctx, '1981', x0, y1 + 44, 24, C.lnavy, { ls: 5, alpha: la });
  text(ctx, 'TODAY', x1, y1 + 44, 24, C.lnavy, { ls: 5, alpha: la, align: 'right' });
}

// ============ SCENE 4: kinetic service line ============
const WORDS = [
  { s: 'NO-COST', t: 11.0 }, { s: 'CONFIDENTIAL', t: 11.5 }, { s: 'COACHING', t: 12.0 },
];
function sWords(ctx, t) {
  bgDark(ctx, t, 40);
  // diagonal speed stripes
  ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(-0.35);
  const r = rng(3);
  for (let i = 0; i < 26; i++) {
    const y = (r() - 0.5) * 1800, len = 200 + r() * 600, sp = 1800 + r() * 2200, ph = r() * 3000;
    const x = ((t * sp + ph) % 3600) - 1800;
    ctx.fillStyle = `rgba(160,176,208,${0.05 + r() * 0.08})`; ctx.fillRect(x, y, len, 2);
  }
  ctx.restore();

  const hero = 190, small = 96, stack = 116, heroY = H / 2 + hero * 0.35;
  const F = E.inOutExpo(P(t, 12.3, 12.6)); // final reflow into a centered stack
  WORDS.forEach((w, i) => {
    if (t < w.t - 0.02) return;
    // how far this word has been pushed up by later words
    let push = 0;
    for (let j = i + 1; j < WORDS.length; j++) push += E.inOutExpo(P(t, WORDS[j].t - 0.1, WORDS[j].t + 0.2));
    const pushY = push <= 1 ? push * 190 : 190 + (push - 1) * 125;
    const size0 = lerp(hero, small, Math.min(1, push));
    const size = lerp(size0, stack, F);
    const y = lerp(heroY - pushY, H / 2 - 110 + i * 150, F);
    const full = w.s + '.';
    const ww = tw(ctx, full, size), x = W / 2 - ww / 2;
    const pin = P(t, w.t, w.t + 0.28);
    const sc = lerp(1.18, 1, E.outExpo(pin));
    ctx.save(); ctx.translate(W / 2, y); ctx.scale(sc, sc); ctx.translate(-W / 2, -y);
    if (i === 2) {
      const hl = E.outExpo(P(t, 12.42, 12.62));
      if (hl > 0) { ctx.fillStyle = C.red; ctx.fillRect(x - 18, y - size * 0.74, (ww + 36) * hl, size * 0.92); }
    }
    const off = (1 - E.outExpo(pin)) * size * 1.15;
    ctx.save(); ctx.beginPath(); ctx.rect(x - 40, y - size * 0.95, ww + 80, size * 1.22); ctx.clip();
    text(ctx, w.s, x, y + off, size, C.white);
    text(ctx, '.', x + tw(ctx, w.s, size), y + off, size, i === 2 && t > 12.45 ? C.white : C.red);
    ctx.restore(); ctx.restore();
  });
}

// ============ SCENE 5: end card ============
function sEnd(ctx, t) {
  ctx.fillStyle = C.white; ctx.fillRect(-120, -120, W + 240, H + 240);
  const z = 1 + 0.035 * E.outCubic(P(t, 12.6, 15));
  ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-W / 2, -H / 2);
  // watermark state outline
  const WM = { k: 250, mx: W / 2 - 3.8 * 0.79 * 250, my: H / 2 - 1.33 * 250 };
  const wp = E.inOutCubic(P(t, 12.8, 13.9));
  if (wp > 0) {
    ctx.lineJoin = 'round'; kyPartial(ctx, WM, wp); ctx.strokeStyle = C.mgray; ctx.lineWidth = 3; ctx.stroke();
  }
  const cy = H / 2;
  mask(ctx, 'KENTUCKY', W / 2 + 14, cy - 150, 64, C.navy, P(t, 12.9, 13.25), 0, { align: 'center', ls: 28 });
  const big = 300, word = 'SBDC', bw = tw(ctx, word, big, 700, 4);
  let cx = W / 2 - bw / 2;
  ctx.save(); ctx.beginPath(); ctx.rect(0, cy - 150, W, 330); ctx.clip();
  setFont(ctx, big, 700, 4);
  [...word].forEach((ch, i) => {
    const e = E.outBack(P(t, 12.95 + i * 0.05, 13.35 + i * 0.05));
    ctx.fillStyle = C.navy; ctx.fillText(ch, cx, cy + 105 + (1 - e) * 320);
    cx += ctx.measureText(ch).width;
  });
  ctx.restore();
  const rl = E.inOutExpo(P(t, 13.25, 13.65));
  ctx.fillStyle = C.red; ctx.fillRect(W / 2 - 330 * rl, cy + 150, 660 * rl, 8);
  mask(ctx, 'Small Business Development Center', W / 2, cy + 225, 48, C.text, P(t, 13.4, 13.8), 0, { align: 'center', w: 400, ls: 1 });
  mask(ctx, 'KentuckySBDC.com   |   1-888-414-7232', W / 2, cy + 330, 40, C.red, P(t, 13.6, 14.0), 0, { align: 'center', ls: 2 });
  ctx.restore();
}

// ============ transitions ============
function renderTo(buf, ctx, fn, t) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H); fn(ctx, t); ctx.setTransform(1, 0, 0, 1, 0, 0); return buf; }
function iris(ctx, t) {
  const z = E.inExpo(P(t, 1.85, 2.28)), S = 1 + z * 130;
  const m = E.inOutCubic(P(t, 1.85, 2.2));
  const cx = lerp(DOT.x, W / 2, m), cy = lerp(DOT.y, H / 2, m);
  ctx.save(); ctx.translate(cx, cy); ctx.scale(S, S); ctx.translate(-DOT.x, -DOT.y); scene1(ctx, t); ctx.restore();
  const R = DOT.r * S, ring = Math.min(R * 0.3, 26);
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, Math.max(0, R - ring), 0, 7); ctx.clip(); scene2(ctx, t); ctx.restore();
}
function slats(ctx, t, a, b, fa, fb) {
  fa(ctx, t);
  const n = 8, bh = H / n, d = (b - a) * 0.35;
  ctx.save(); ctx.beginPath();
  const edges = [];
  for (let i = 0; i < n; i++) {
    const p = E.inOutExpo(P(t, a + i * d / n, b - d + i * d / n));
    const x = W * (1 - p) - 60;
    ctx.rect(x, i * bh - 60 * (i === 0), W - x + 120, bh + 1 + 60 * (i === 0 || i === n - 1)); edges.push(x);
  }
  ctx.clip(); fb(ctx, t); ctx.restore();
  ctx.fillStyle = C.red; edges.forEach((x, i) => { if (x > -60 && x < W) ctx.fillRect(x - 8, i * bh, 8, bh + 1); });
}
function smearX(ctx, amt) {
  if (amt < 2) return;
  const taps = 10;
  T.setTransform(1, 0, 0, 1, 0, 0); T.clearRect(0, 0, W, H); T.drawImage(offC, 0, 0);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (let k = 0; k < taps; k++) { ctx.globalAlpha = 1 / (k + 1); ctx.drawImage(tmpC, (k / (taps - 1) - 0.5) * amt, 0); }
  ctx.restore();
}
function whip(ctx, t, a, b, fa, fb) {
  const p = P(t, a, b), e = E.inOutExpo(p);
  ctx.save(); ctx.translate(-W * e, 0); fa(ctx, t); ctx.restore();
  ctx.save(); ctx.translate(W * (1 - e), 0); fb(ctx, t); ctx.restore();
  const v = (E.inOutExpo(clamp(p + 0.01)) - E.inOutExpo(clamp(p - 0.01))) / 0.02;
  if (ctx === O) smearX(ctx, Math.min(520, v * W / (b - a) / FPS * 0.5));
}
function barn(ctx, t, a, b, fa, fb) {
  fa(ctx, t);
  const e = E.inOutExpo(P(t, a, b)), w = W * e;
  ctx.save(); ctx.beginPath(); ctx.rect(W / 2 - w / 2, -100, w, H + 200); ctx.clip(); fb(ctx, t); ctx.restore();
  if (e < 1) { ctx.fillStyle = C.red; ctx.fillRect(W / 2 - w / 2 - 8, -100, 8, H + 200); ctx.fillRect(W / 2 + w / 2, -100, 8, H + 200); }
}
function diag(ctx, t, a, b, fa, fb) {
  fa(ctx, t);
  const e = E.inOutExpo(P(t, a, b)), sk = 500, x = lerp(-sk - 40, W + 40, e);
  ctx.save(); ctx.beginPath(); ctx.moveTo(-200, -100); ctx.lineTo(x + sk, -100); ctx.lineTo(x, H + 100); ctx.lineTo(-200, H + 100); ctx.closePath(); ctx.clip(); fb(ctx, t); ctx.restore();
  if (e > 0 && e < 1) { ctx.strokeStyle = C.red; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(x + sk, -100); ctx.lineTo(x, H + 100); ctx.stroke(); }
}
function zoomThrough(ctx, t, a, b, fa, fb) {
  const p = P(t, a, b);
  renderTo(bufA, A, fa, t); renderTo(bufB, B, fb, t);
  const sa = 1 + 3 * E.inExpo(p), sb = lerp(0.6, 1, E.outExpo(P(t, a + (b - a) * 0.35, b)));
  ctx.fillStyle = C.deep; ctx.fillRect(-120, -120, W + 240, H + 240);
  ctx.save(); ctx.globalAlpha = 1 - E.inCubic(p);
  ctx.translate(W / 2, H / 2); ctx.scale(sa, sa); ctx.translate(-W / 2, -H / 2); ctx.drawImage(bufA, 0, 0); ctx.restore();
  ctx.save(); ctx.globalAlpha = E.outCubic(P(p, 0.35, 1));
  ctx.translate(W / 2, H / 2); ctx.scale(sb, sb); ctx.translate(-W / 2, -H / 2); ctx.drawImage(bufB, 0, 0); ctx.restore();
}
function panelUp(ctx, t, a, b, fa, fb) {
  const e = E.inOutExpo(P(t, a, b)), y = H * (1 - e);
  ctx.save(); ctx.translate(0, -260 * e); fa(ctx, t); ctx.restore();
  ctx.save(); ctx.beginPath(); ctx.rect(-100, y, W + 200, H + 200); ctx.clip(); ctx.translate(0, 260 * (1 - e)); fb(ctx, t); ctx.restore();
  if (e > 0 && e < 1) { ctx.fillStyle = C.red; ctx.fillRect(-100, y - 16, W + 200, 16); }
}

// ============ timeline ============
function drawScene(ctx, t) {
  ctx.save();
  const [sx, sy] = shake(t); ctx.translate(sx, sy);
  if (t < 1.85) scene1(ctx, t);
  else if (t < 2.3) iris(ctx, t);
  else if (t < 4.7) scene2(ctx, t);
  else if (t < 5.0) slats(ctx, t, 4.7, 5.0, scene2, sClients);
  else if (t < 6.25) sClients(ctx, t);
  else if (t < 6.5) whip(ctx, t, 6.25, 6.5, sClients, sJobs);
  else if (t < 7.75) sJobs(ctx, t);
  else if (t < 8.0) barn(ctx, t, 7.75, 8.0, sJobs, sBiz);
  else if (t < 9.25) sBiz(ctx, t);
  else if (t < 9.5) diag(ctx, t, 9.25, 9.5, sBiz, sCapital);
  else if (t < 10.8) sCapital(ctx, t);
  else if (t < 11.05) zoomThrough(ctx, t, 10.8, 11.05, sCapital, sWords);
  else if (t < 12.5) sWords(ctx, t);
  else if (t < 12.8) panelUp(ctx, t, 12.5, 12.8, sWords, sEnd);
  else sEnd(ctx, t);
  ctx.restore();
}
const isLight = t => (t >= 5.0 && t < 6.37) || (t >= 7.87 && t < 9.37) || t >= 12.65;
const SECTIONS = [[2.25, '01 / NETWORK'], [5.0, '02 / CLIENTS'], [6.5, '03 / JOBS'], [8.0, '04 / STARTUPS'], [9.5, '05 / CAPITAL'], [11.0, '06 / SERVICE']];

// ---------- overlays ----------
const NOISE = [0, 1, 2, 3].map(s => {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const d = g.createImageData(256, 256), r = rng(100 + s);
  for (let i = 0; i < d.data.length; i += 4) { const v = r() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0); return c;
});
function overlays(ctx, t, f) {
  const light = isLight(t);
  // flash on impacts (dark scenes only)
  let fl = 0; for (const [ti, a] of IMPACTS) if (t >= ti) fl += a / 90 * Math.exp(-(t - ti) * 22);
  if (!light && fl > 0.004) { ctx.fillStyle = `rgba(255,255,255,${Math.min(0.2, fl)})`; ctx.fillRect(0, 0, W, H); }
  // vignette
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.72);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, light ? 'rgba(27,45,91,0.10)' : 'rgba(0,0,0,0.42)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // HUD
  const ha = P(t, 2.3, 2.6) * (1 - P(t, 12.45, 12.6));
  if (ha > 0) {
    const col = light ? C.navy : C.lnavy;
    ctx.save(); ctx.globalAlpha = ha * (light ? 0.7 : 0.85);
    ctx.fillStyle = col; const m = 56, L = 34;
    [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]].forEach(([x, y, sx, sy]) => {
      ctx.fillRect(x, y, L * sx, 2 * sy); ctx.fillRect(x, y, 2 * sx, L * sy);
    });
    text(ctx, 'KENTUCKY SBDC', m + 22, m + 42, 22, col, { ls: 6 });
    text(ctx, 'IMPACT REEL', W - m - 22, m + 42, 22, col, { ls: 6, align: 'right' });
    let sec = SECTIONS[0][1]; for (const [st, s] of SECTIONS) if (t >= st) sec = s;
    text(ctx, sec, m + 22, H - m - 22, 22, col, { ls: 6 });
    const fr = f % FPS, sec2 = Math.floor(f / FPS);
    const tc = `00:00:${String(sec2).padStart(2, '0')}:${String(fr).padStart(2, '0')}`;
    text(ctx, tc, W - m - 22, H - m - 22, 22, col, { ls: 4, align: 'right' });
    ctx.fillStyle = C.red; ctx.fillRect(0, H - 5, W * t / DUR, 5);
    ctx.restore();
  }
  // film grain
  ctx.save(); ctx.globalAlpha = light ? 0.035 : 0.06; ctx.globalCompositeOperation = 'overlay';
  ctx.fillStyle = ctx.createPattern(NOISE[f % 4], 'repeat'); ctx.fillRect(0, 0, W, H); ctx.restore();
}

// ---------- frame render with motion blur ----------
const SUB = 4, SHUTTER = 0.5;
function renderFrame(f) {
  const t0 = f / FPS;
  for (let i = 0; i < SUB; i++) {
    const t = Math.min(DUR - 1e-4, t0 + (i / SUB) * SHUTTER / FPS);
    O.setTransform(1, 0, 0, 1, 0, 0); O.globalAlpha = 1; O.clearRect(0, 0, W, H);
    drawScene(O, t);
    X.globalAlpha = 1 / (i + 1); X.drawImage(offC, 0, 0);
  }
  X.globalAlpha = 1;
  overlays(X, t0, f);
}
window.renderFrame = renderFrame;

Promise.all([document.fonts.load('700 100px Carlito'), document.fonts.load('400 100px Carlito')]).then(() => {
  layoutDot();
  window.READY = true;
  if (location.hash === '#play') {
    const start = performance.now();
    const loop = now => { const f = Math.floor(((now - start) / 1000 % DUR) * FPS); renderFrame(f); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  } else renderFrame(Math.floor(parseFloat(new URLSearchParams(location.search).get('t') || '0') * FPS));
});
