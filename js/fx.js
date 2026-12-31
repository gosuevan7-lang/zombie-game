/* DEAD SECTOR 2.5D: "Sodium & Signal" visual layer. Load after main.js. Visual only: no sim changes. */
(() => {
'use strict';
const DS = window.DS;
if (!DS || !DS.gfx) return;
const C = DS.CONST, SPARKS = 90;
let W = C.VIEW_W, H = C.VIEW_H;
const game = document.getElementById('game');

/* Layers: a glow canvas (screen blend) and a colour-grade veil */
const glow = document.createElement('canvas');
glow.id = 'fx-glow'; glow.width = W; glow.height = H;
const grade = document.createElement('div');
grade.id = 'fx-grade';
const css = document.createElement('style');
css.textContent =
  '#fx-glow,#fx-grade,#fx-dark{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);pointer-events:none;' +
  'width:min(100vw,calc(100dvh * 16 / 9));height:min(100dvh,calc(100vw * 9 / 16))}' +
  '#fx-glow{mix-blend-mode:screen}' +
  '#fx-grade{background:' +
  'radial-gradient(ellipse at 50% 48%,transparent 46%,rgba(4,8,22,.38) 76%,rgba(2,3,10,.78) 100%),' +
  'linear-gradient(180deg,rgba(30,60,110,.14),transparent 45%,rgba(90,40,10,.10))}' +
  '#game{filter:contrast(1.08) saturate(1.12)}';
document.head.appendChild(css);
game.after(glow, grade);

const dark = document.createElement('canvas');
dark.id = 'fx-dark'; dark.width = W >> 1; dark.height = H >> 1;
game.after(dark);
const dg = dark.getContext('2d');
let pressure = 0, tick = 0;

/* Torch cone and boss vignette are baked once, never rebuilt per frame */
function bake(w, h, paint) { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d')); return c; }
function beam(rgb, a) { return bake(232, 200, x => { const gr = x.createRadialGradient(0, 100, 10, 0, 100, 230); gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(0.6, `rgba(${rgb},${a * 0.85})`); gr.addColorStop(1, `rgba(${rgb},0)`); x.fillStyle = gr; x.beginPath(); x.moveTo(0, 100); x.arc(0, 100, 230, -0.42, 0.42); x.fill(); }); }
const cone = beam('0,0,0', 1), warm = beam('255,214,150', 0.5);

/* Title screen: same torch, aimed where the attract-scene soldier looks (320x180 layout) */
function menuDark(t) {
  const kx = W / 320, ky = H / 180, sweep = Math.PI + Math.sin(t * 0.9) * 0.24;
  dg.globalCompositeOperation = 'source-over'; dg.fillStyle = 'rgba(2,3,9,0.42)'; dg.fillRect(0, 0, W, H);
  dg.globalCompositeOperation = 'destination-out';
  hole(266 * kx, 142 * ky, 62); hole(130 * kx, 116 * ky, 56, 0.9); hole(255 * kx, 34 * ky, 52, 0.7); hole(60 * kx, 50 * ky, 110, 0.45);
  dg.save(); dg.translate(262 * kx, 140 * ky); dg.rotate(sweep); dg.drawImage(cone, 0, -100); dg.restore();
  g.save(); g.globalAlpha = 0.22; g.translate(262 * kx, 140 * ky); g.rotate(sweep); g.drawImage(warm, 0, -100); g.restore();
}
const bossEdge = bake(128, 72, x => { const gr = x.createRadialGradient(64, 36, 40, 64, 36, 80); gr.addColorStop(0, 'rgba(150,0,25,0)'); gr.addColorStop(1, 'rgba(150,0,25,1)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 72); });

/* Darkness with holes cut for every light source on a fast half-res canvas */
const stamps = {};
function stamp(rgb) {
  if (!stamps[rgb]) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(' + rgb + ',1)');
    gr.addColorStop(0.35, 'rgba(' + rgb + ',.55)');
    gr.addColorStop(1, 'rgba(' + rgb + ',0)');
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128); stamps[rgb] = c;
  }
  return stamps[rgb];
}
function hole(x, y, r, a = 1) {
  if (x < -r || y < -r || x > W + r || y > H + r) return;
  dg.globalAlpha = a; dg.drawImage(stamp('0,0,0'), x - r * 1.15, y - r * 1.15, r * 2.3, r * 2.3); dg.globalAlpha = 1;
}
function darkness(me) {
  const S = DS.state, f = me.floor;
  dg.globalCompositeOperation = 'source-over';
  dg.fillStyle = 'rgba(2,3,9,' + ((S.mapId === 'bunker' ? 0.9 : 0.72) + 0.08 * pressure) + ')';
  dg.fillRect(0, 0, W, H);
  dg.globalCompositeOperation = 'destination-out';
  for (const p of S.players) {
    if (p.dead || p.reconnecting || p.floor !== f) continue;
    const [x, y] = at(p.x, p.y, p.z + 8);
    hole(x, y, (p.downed ? 60 : 118) - 22 * pressure);
    if (!p.downed) {
      const ang = p.upperAngle || 0;
      dg.save(); dg.translate(x, y); dg.scale(1, C.Y_SQUASH);
      dg.rotate(ang); dg.drawImage(cone, 0, -100); dg.restore();
      g.save(); g.globalAlpha = 0.16; g.translate(x, y); g.scale(1, C.Y_SQUASH); g.rotate(ang); g.drawImage(warm, 0, -100); g.restore();
    }
  }
  const spot = (o, z, r, a) => { if (o.floor === f) { const [x, y] = at(o.x, o.y, z); hole(x, y, r, a); } };
  for (const l of DS.map.getMapLamps ? DS.map.getMapLamps(S.mapId) : []) spot(l, f * C.FLOOR_HEIGHT, l.rad * 1.1, 0.75);
  for (const b of S.braziers || []) if (b.litTimer > 0) { const [x, y] = at(b.x, b.y, 10); hole(x, y, 90); }
  for (const c of S.candles || []) if (c.lit) spot(c, 4, 54, 0.9);
  for (const pk of S.pickups || []) if (pk.type === 'supply_chest') spot(pk, pk.z + 4, 44, 0.85);
  for (const n of S.broodNests || []) spot(n, f * C.FLOOR_HEIGHT + 8, 86, 0.75);
  for (const m of DS.fx.muzzleFlashes) spot(m, m.wz ?? m.z, 95, 0.9);
  for (const e of DS.fx.explosions) spot(e, e.z, e.maxR * 2.4, 1);
  for (const a of S.acidPools) spot(a, f * C.FLOOR_HEIGHT, a.radius * 1.6, 0.6);
  for (const z of S.zombies) if (z.type === 'fire_elite') spot(z, z.z + 8, 34, 0.7);
}

/* Eyes outside the light, and the encirclement measure */
const EYE = { spitter: '#8dff4a', runner: '#ff5a3c', runner_kevlar: '#ff5a3c', leaper: '#ff5ad0', commander: '#ffd24a', fire_elite: '#ff7b29', cryo_elite: '#7dd3fc' };
function dread(me, t, dt) {
  let n = 0; const sectors = new Set();
  for (const z of DS.state.zombies) {
    if (z.floor !== me.floor) continue;
    const d = Math.hypot(z.x - me.x, z.y - me.y);
    if (d < 120) { n++; sectors.add(Math.floor((Math.atan2(z.y - me.y, z.x - me.x) + Math.PI) / 1.5708) % 4); }
    if (d < 105 || Math.sin(z.angle) < -0.45 || (t * 0.7 + z.id * 0.37) % 3 < 0.14) continue;
    const isSpawner = z.type === 'spawner';
    const big = z.type === 'tank' || z.type === 'phalanx' || z.type === 'commander' || isSpawner;
    const [x, y] = at(z.x, z.y, z.z), ex = x + Math.cos(z.angle) * 2, ey = y - (isSpawner ? 30 : big ? 28 : 19);
    g.fillStyle = EYE[z.type] || '#ffb03a';
    g.fillRect(ex - 2, ey, 1, 1); g.fillRect(ex + 1, ey, 1, 1);
  }
  const target = n < 3 ? 0 : Math.min(1, n / 10) * (0.25 + 0.1875 * sectors.size);
  pressure += (target - pressure) * Math.min(1, dt * 1.8);
}

const g = glow.getContext('2d');
const small = document.createElement('canvas'); small.width = 80; small.height = 45;
const s = small.getContext('2d');

const embers = [], rings = [], seenBlasts = new WeakSet(), alive = new Map();
const ash = Array.from({ length: 36 }, () => ({ x: Math.random() * W, y: Math.random() * H, v: 4 + Math.random() * 9, p: Math.random() * 7 }));
let last = performance.now(), wasRunning = false;

const at = (x, y, z) => DS.gfx.worldToScreen(x, y, z);

function light(x, y, r, rgb, a) {
  if (x < -r || y < -r || x > W + r || y > H + r || a <= 0) return;
  g.globalAlpha = Math.min(1, a); g.drawImage(stamp(rgb), x - r, y - r, r * 2, r * 2); g.globalAlpha = 1;
}

function bloom() {
  s.globalCompositeOperation = 'source-over';
  s.drawImage(game, 0, 0, 80, 45);
  s.globalCompositeOperation = 'multiply';
  s.drawImage(small, 0, 0);
  s.drawImage(small, 0, 0);
  g.globalAlpha = 0.75;
  g.drawImage(small, 0, 0, W, H);
  g.globalAlpha = 1;
}

/* Boss/mini-boss/guardian/spiderling gore decals (regular/heavy corpses handled by main.js) */
function trackDeaths() {
  const now = new Set();
  for (const z of DS.state.zombies) {
    const id = z.id ?? z;
    now.add(id);
    alive.set(id, { x: z.x, y: z.y, z: z.z, floor: z.floor, type: String(z.type) });
  }
  for (const [id, z] of alive) {
    if (now.has(id)) continue;
    alive.delete(id);
    if (!/boss|mini|guardian|spider/.test(z.type)) continue;
    const toxic = /spider|spit|acid|brood|queen|weaver/.test(z.type), big = /boss|mini|guardian/.test(z.type);
    const n = DS.settings.gfxMode === 'phone' ? 2 : big ? 8 : 3;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, d = i ? Math.random() * (big ? 24 : 10) : 0;
      if (DS.fx.decals.length >= 110) DS.fx.decals.shift();
      DS.fx.decals.push({
        x: z.x + Math.cos(a) * d, y: z.y + Math.sin(a) * d, z: z.z, floor: z.floor,
        r: i ? 3 + Math.random() * 3 : (big ? 16 : 7),
        mode: toxic ? 'acid' : 'blood',
        seed: (Math.floor((z.x + i * 13) * 17 + (z.y + i * 7) * 31) >>> 0),
        life: 6.0, maxLife: 6.0
      });
    }
  }
}

function blasts(dt, floor) {
  for (const e of DS.fx.explosions) {
    if (seenBlasts.has(e)) continue;
    seenBlasts.add(e);
    if (e.floor !== floor) continue;
    rings.push({ x: e.x, y: e.y, z: e.z, max: e.maxR * 1.7, t: 0 });
    for (let i = 0; i < 18 && embers.length < 160; i++) {
      const a = Math.random() * 6.28, v = 20 + Math.random() * 70;
      embers.push({ x: e.x, y: e.y, z: e.z + 4, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 20 + Math.random() * 60, t: 0.5 + Math.random() });
    }
  }
  for (let i = rings.length - 1; i >= 0; i--) {
    const r = rings[i]; r.t += dt;
    const k = r.t / 0.35;
    if (k >= 1) { rings.splice(i, 1); continue; }
    const [x, y] = at(r.x, r.y, r.z);
    g.strokeStyle = 'rgba(255,205,140,' + ((1 - k) * 0.8) + ')';
    g.lineWidth = 1 + 3 * (1 - k);
    g.beginPath(); g.ellipse(x, y, r.max * k, r.max * k * C.Y_SQUASH, 0, 0, 6.29); g.stroke();
  }
  for (let i = embers.length - 1; i >= 0; i--) {
    const p = embers[i]; p.t -= dt;
    if (p.t <= 0) { embers.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vz -= 70 * dt; p.vx *= 0.97; p.vy *= 0.97;
    const [x, y] = at(p.x, p.y, p.z);
    g.fillStyle = p.t > 0.6 ? '#ffd27a' : '#ff5a1f';
    g.fillRect(x, y, 1.5, 1.5);
  }
}

function worldLights(t, floor) {
  const S = DS.state, F = C.FLOOR_HEIGHT;
  for (const p of S.players) {
    if (p.dead || p.reconnecting || p.floor !== floor) continue;
    const [x, y] = at(p.x, p.y, p.z + 8);
    light(x, y, p.downed ? 30 : 24, p.downed ? '255,40,50' : '60,190,255', p.downed ? 0.35 + 0.25 * Math.sin(t * 7) : 0.16);
  }
  for (const m of DS.fx.muzzleFlashes) {
    if (m.floor !== floor) continue;
    const [x, y] = at(m.x, m.y, m.wz ?? m.z);
    light(x, y, 46, '255,170,70', 0.65);
  }
  for (const e of DS.fx.explosions) {
    if (e.floor !== floor) continue;
    const [x, y] = at(e.x, e.y, e.z + 6), k = e.life / e.maxLife;
    light(x, y, e.maxR * 2.2, '255,120,35', 0.85 * k);
    light(x, y, e.maxR * 0.8, '255,240,200', k);
  }
  for (const b of DS.fx.beams) {
    const [x, y] = at(b.x2, b.y2, b.z2);
    light(x, y, 34, '150,210,255', 0.7 * b.life / b.maxLife);
  }
  for (const a of S.acidPools) {
    if (a.floor !== floor) continue;
    const [x, y] = at(a.x, a.y, a.floor * F);
    light(x, y, a.radius * 1.7, '80,255,40', 0.22 + 0.06 * Math.sin(t * 4 + a.x));
  }
  for (const b of S.braziers || []) {
    if (!(b.litTimer > 0)) continue;
    const [x, y] = at(b.x, b.y, 10);
    light(x, y, 58, '255,130,40', 0.42 + 0.08 * Math.sin(t * 17 + b.x));
  }
  const lamps = DS.map.getMapLamps ? DS.map.getMapLamps(S.mapId) : [];
  for (const l of lamps) {
    if (l.floor !== floor) continue;
    const [x, y] = at(l.x, l.y, l.floor * F + 16);
    const dying = Math.sin(t * l.speed + l.phase) < -0.65;
    light(x, y, l.rad * 0.85, '255,158,52', dying ? 0.04 : 0.2);
  }
  const oc = DS.map.getOverclockPos(S.mapId);
  if (oc.floor === floor) {
    const [x, y] = at(oc.x, oc.y, oc.floor * F + 10);
    light(x, y, 36, '40,230,255', 0.3 + 0.12 * Math.sin(t * 3));
  }
  let boss = false;
  for (const z of S.zombies) {
    if (z.floor === floor && (z.type === 'fire_elite' || z.type === 'cryo_elite')) {
      const [x, y] = at(z.x, z.y, z.z + 10);
      light(x, y, 26, z.type === 'fire_elite' ? '255,120,40' : '110,220,255', 0.26);
    }
    if (!String(z.type).startsWith('boss_')) continue;
    boss = true;
    if (z.floor !== floor) continue;
    const [x, y] = at(z.x, z.y, z.z + 14);
    light(x, y, 62, '255,20,45', 0.26 + 0.14 * Math.sin(t * 5));
  }
  if (boss) {
    g.globalAlpha = 0.3 + 0.18 * Math.pow(Math.max(0, Math.sin(t * 4)), 6); g.drawImage(bossEdge, 0, 0, W, H); g.globalAlpha = 1;
  }
}

const hurt = new Set(), sparks = [];
function hits(dt, floor) {
  for (const z of DS.state.zombies) {
    const id = z.id ?? z;
    if (!(z.hitFlash > 0)) { hurt.delete(id); continue; }
    if (z.floor !== floor) continue;
    const [x, y] = at(z.x, z.y, z.z + 12);
    light(x, y, 17, '255,190,150', 0.55);
    if (hurt.has(id)) continue;
    hurt.add(id);
    for (let i = 0; i < 4 && sparks.length < SPARKS; i++) sparks.push({ x: z.x, y: z.y, z: z.z + 12, a: Math.random() * 6.28, t: 0.14 });
  }
  g.strokeStyle = '#fff1c8'; g.lineWidth = 1;
  for (let i = sparks.length - 1; i >= 0; i--) {
    const p = sparks[i]; p.t -= dt;
    if (p.t <= 0) { sparks.splice(i, 1); continue; }
    const [x, y] = at(p.x, p.y, p.z), d = (0.14 - p.t) * 120 + 4;
    g.beginPath(); g.moveTo(x + Math.cos(p.a) * d, y + Math.sin(p.a) * d); g.lineTo(x + Math.cos(p.a) * (d + 4), y + Math.sin(p.a) * (d + 4)); g.stroke();
  }
}

const REACH = { brute_charge_windup: 135, stalker_dash_windup: 135, leap_windup: 76, guardian_charge_windup: 165, archon_laser_windup: 260 };
const RADIUS = { brute_slam_windup: 80, guardian_slam_windup: 62, overlord_slam_windup: 88 };
function circle(wx, wy, wz, r, k, rgb, pulse) {
  const [x, y] = at(wx, wy, wz);
  g.fillStyle = 'rgba(' + rgb + ',0.3)';
  g.strokeStyle = 'rgba(' + rgb + ',' + pulse + ')';
  g.lineWidth = 3;
  g.beginPath(); g.ellipse(x, y, r, r * C.Y_SQUASH, 0, 0, 6.29); g.stroke();
  g.beginPath(); g.ellipse(x, y, r * k, r * k * C.Y_SQUASH, 0, 0, 6.29); g.fill();
}
function warnings(t, floor) {
  const pulse = 0.65 + 0.35 * Math.sin(t * 18);
  for (const z of DS.state.zombies) {
    const st = String(z.state);
    if (z.floor !== floor || !st.endsWith('_windup')) continue;
    const k = Math.max(0, Math.min(1, 1 - (z.stateTimer || 0) / Math.max(0.1, z.maxStateTimer || 0.9)));
    if (st === 'queen_acid_windup') {
      for (const q of z.acidTargets || []) circle(q.x, q.y, z.floor * C.FLOOR_HEIGHT, q.r || 44, k, '120,255,60', pulse);
    } else if (RADIUS[st]) {
      circle(z.x, z.y, z.z, RADIUS[st], k, '255,50,40', pulse);
    } else if (REACH[st]) {
      const len = REACH[st], p0 = at(z.x, z.y, z.z + 2);
      const line = (d, w, al) => {
        const p1 = at(z.x + z.lungeDirX * d, z.y + z.lungeDirY * d, z.z + 2);
        g.strokeStyle = 'rgba(255,60,50,' + al + ')'; g.lineWidth = w;
        g.beginPath(); g.moveTo(p0[0], p0[1]); g.lineTo(p1[0], p1[1]); g.stroke();
      };
      line(len, 14, 0.25); line(len * k, 14, 0.4); line(len, 2, pulse);
    }
    const [x, y] = at(z.x, z.y, z.z + 46);
    g.fillStyle = 'rgba(255,225,60,' + pulse + ')';
    g.fillRect(x - 2, y - 11, 4, 8); g.fillRect(x - 2, y - 1, 4, 3);
  }
}

function drift(dt, t) {
  g.fillStyle = 'rgba(190,205,230,.28)';
  for (const a of ash) {
    a.y += a.v * dt; a.x += Math.sin(t * 0.8 + a.p) * 6 * dt - 3 * dt;
    if (a.y > H) { a.y = 0; a.x = Math.random() * W; }
    if (a.x < 0) a.x += W;
    g.fillRect(a.x, a.y, 1, 1);
  }
}

function frame(ts) {
  requestAnimationFrame(frame);
  const began = performance.now();
  const dt = Math.min(0.05, Math.max(0, (ts - last) / 1000)); last = ts;
  if (W !== C.VIEW_W || H !== C.VIEW_H) {
    W = glow.width = C.VIEW_W; H = glow.height = C.VIEW_H;
    for (const q of ash) { q.x = Math.random() * W; q.y = Math.random() * H; }
  }
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, W, H);
  const dw = DS.settings.gfxMode === 'phone' ? 160 : 256, dh = dw * 9 / 16;
  if (dark.width !== dw) { dark.width = dw; dark.height = dh; }
  dg.setTransform(dw / W, 0, 0, dh / H, 0, 0);
  tick++;
  g.globalCompositeOperation = 'lighter';
  const phone = DS.settings.gfxMode === 'phone', running = DS.fx.running;
  if (running && !wasRunning) { alive.clear(); DS.fx.char = {}; pressure = 0; embers.length = rings.length = 0; }
  wasRunning = running;
  if (!phone && running) bloom();
  game.style.filter = (phone || !running) ? 'none' : '';
  glow.style.mixBlendMode = phone ? 'normal' : '';
  grade.style.display = running ? '' : 'none';
  if (!running) menuDark(ts / 1000);
  if (running) {
    const S = DS.state;
    const me = S.players.find(p => p.id === DS.net.localPlayerId) || S.players[0];
    if (me) {
      const step = DS.fx.paused ? 0 : dt;
      if (!phone || tick % 2) darkness(me);
      dread(me, S.time, step);
      worldLights(S.time, me.floor);
      blasts(step, me.floor);
      hits(step, me.floor);
      warnings(S.time, me.floor);
    }
    if (!phone) drift(dt, ts / 1000);
  }

  /* Encirclement camera zoom-in (7% max) + recoil punch */
  const k = running && !DS.fx.paused ? Math.min(6, DS.fx.shake || 0) : 0;
  if (!running) pressure = 0;
  const zoom = 1 + 0.07 * pressure + (k > 2.5 ? (k - 2.5) * 0.006 : 0);
  game.style.transform = zoom > 1.001 ? 'scale(' + zoom + ')' : '';
  glow.style.transform = dark.style.transform = 'translate(-50%,-50%) scale(' + zoom + ')';
  if (DS.audio && DS.audio.setDread) DS.audio.setDread(running && !DS.fx.paused ? pressure : 0);
  DS.fx.fxMs = performance.now() - began;
}
requestAnimationFrame(frame);

/* F3 profiler: CPU milliseconds, smoothed */
const P = { sim: 0, draw: 0, fx: 0, net: 0 }, acc = { sim: 0, fx: 0, net: 0 };
const timed = (obj, name, bucket) => { const fn = obj && obj[name]; if (fn) obj[name] = function (...args) { const t0 = performance.now(), r = fn.apply(this, args); acc[bucket] += performance.now() - t0; return r; }; };
timed(DS.sim, 'step', 'sim'); timed(DS.sim, 'stepGuestClient', 'sim'); timed(DS.sim, 'updateFX', 'sim'); timed(DS.net, 'sendSnapshot', 'net');
const hud = document.createElement('pre');
hud.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:99;margin:0;padding:4px 6px;font:11px monospace;color:#9fffb0;background:#0f131acc;pointer-events:none;display:none';
document.body.appendChild(hud);
addEventListener('keydown', e => { if (e.code === 'F3') { e.preventDefault(); hud.style.display = hud.style.display === 'none' ? 'block' : 'none'; } });
if (location.hash === '#dev') hud.style.display = 'block';
let shown = 0;
(function prof(ts) {
  requestAnimationFrame(prof);
  acc.net += DS.fx.netMs || 0; DS.fx.netMs = 0;
  const now = { sim: acc.sim, draw: DS.fx.drawMs || 0, fx: DS.fx.fxMs || 0, net: acc.net };
  for (const k in P) P[k] += (now[k] - P[k]) * 0.08;
  acc.sim = acc.net = 0;
  if (ts - shown > 250 && hud.style.display !== 'none') {
    shown = ts;
    const total = P.sim + P.draw + P.fx + P.net;
    hud.textContent = `sim ${P.sim.toFixed(1)} ms\ndraw ${P.draw.toFixed(1)} ms\nfx ${P.fx.toFixed(1)} ms\nnet ${P.net.toFixed(1)} ms\ntotal ${total.toFixed(1)} ms  z ${DS.state.zombies.length}`;
  }
})(0);
})();