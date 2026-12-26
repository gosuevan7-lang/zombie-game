(() => {
  'use strict';
  const DS = window.DS;
  const {
    VIEW_W, VIEW_H, WORLD_W, WORLD_H, FLOOR_HEIGHT, MAX_WAVES, DT,
    WEAPONS, CRATE_WEAPON_POOL, OVERCLOCK_TIERS, CLASSES, BOSS_INFO
  } = DS;

  const getActiveSlot = p => p.slots[p.activeSlot] || p.slots[0];

  function isNearOverclock(p) {
    const oc = DS.getOverclockPos(DS.gameState.mapId);
    return p && !p.dead && !p.downed && p.floor === oc.floor && Math.hypot(p.x - oc.x, p.y - oc.y) <= 28;
  }

  function swapWeaponSlot(p, ts = -1) {
    if (!p || p.dead || p.downed) return;
    const n = ts >= 0 ? ts : (p.activeSlot === 0 ? 1 : 0);
    if (!p.slots[n] || n === p.activeSlot) return;
    p.activeSlot = n;
    p.reloading = false;
    p.reloadTimer = 0;
    if (p.id === DS.net.localPlayerId) {
      DS.playSfx('swap', false);
      const ocModal = document.getElementById('overclock-modal');
      if (ocModal && ocModal.style.display === 'flex') DS.renderOverclockUI();
    }
  }

  function triggerReload(p) {
    if (!p || p.dead || p.downed || p.reloading) return;
    const sl = getActiveSlot(p);
    const def = WEAPONS[sl.key];
    if (sl.ammo >= def.magSize) return;
    p.reloading = true;
    p.reloadTimer = def.reloadTime;
    DS.playSfx('reload', true);
  }

  function upgradeActiveWeapon(p) {
    if (!isNearOverclock(p)) return;
    const sl = getActiveSlot(p);
    const curT = sl.tier || 0;
    if (curT >= 3) return;
    const next = OVERCLOCK_TIERS[curT + 1];
    if (p.coins < next.cost) return;
    p.coins -= next.cost;
    sl.tier = curT + 1;
    DS.playSfx('overclock', true);
    emitFxEvent({ k: 'burst', x: p.x, y: p.y, z: p.z + 6, c: next.tracer, n: 12, s: 48 });
    if (p.id === DS.net.localPlayerId) {
      DS.renderOverclockUI();
      DS.updateHUD();
    }
  }

  function placeCandle(p) {
    if (!p || p.dead || p.downed || p.candles <= 0 || DS.gameState.mapId !== 'bunker') return;
    p.candles--;
    DS.gameState.candles.push({
      id: DS.gameState.nextId++,
      x: p.x,
      y: p.y,
      floor: p.floor,
      lit: false,
      litTimer: 0
    });
    DS.playSfx('swap', true);
  }

  function getLocationTag(p) {
    if (isNearOverclock(p)) return 'OVERCLOCK STATION!';
    if (DS.gameState.mapId === 'bunker') {
      if (p.x >= 300 && p.x <= 500 && p.y >= 175 && p.y <= 365) return 'CENTRAL HUB';
      return p.y < 200 ? 'NORTH CORRIDOR' : p.y > 340 ? 'SOUTH CORRIDOR' : p.x < 300 ? 'WEST WING' : 'EAST WING';
    }
    const sb = DS.SKYBRIDGE;
    if (p.floor === 1 && p.x >= sb.x && p.x <= sb.x + sb.w && p.y > 222 && p.y < 348) return 'SKYBRIDGE';
    return p.y > 340 ? `OUTPOST ${p.floor + 1}F` : `${p.floor + 1}F`;
  }

  function triggerPing(p) {
    if (!p || p.dead) return;
    const gs = DS.gameState;
    const loc = getLocationTag(p);
    gs.pings = gs.pings.filter(pg => pg.ownerId !== p.id);
    gs.pings.push({
      id: gs.nextId++,
      ownerId: p.id,
      name: p.name,
      x: p.x,
      y: p.y,
      z: p.z,
      floor: p.floor,
      loc,
      ttl: 4.5
    });
    DS.playSfx('ping', true);
  }

  function triggerSkill(p) {
    if (!p || p.dead || p.downed || p.skillCd > 0) return;
    const gs = DS.gameState;
    const cls = CLASSES[p.classId];
    p.skillCd = cls.skillCooldown;
    DS.playSfx('skill', true);

    if (p.classId === 'infantry') {
      if (gs.turrets.filter(t => t.ownerId === p.id).length >= 2) {
        const idx = gs.turrets.findIndex(t => t.ownerId === p.id);
        if (idx >= 0) gs.turrets.splice(idx, 1);
      }
      const t = {
        id: gs.nextId++,
        ownerId: p.id,
        x: p.x + Math.cos(p.upperAngle) * 14,
        y: p.y + Math.sin(p.upperAngle) * 14,
        z: p.z,
        floor: p.floor,
        angle: p.upperAngle,
        hp: 125,
        maxHp: 125,
        fireTimer: 0.25,
        hitFlash: 0
      };
      DS.resolveEntityCollisions(t, 7);
      gs.turrets.push(t);
      emitFxEvent({ k: 'burst', x: t.x, y: t.y, z: t.z, c: '#e5a93c', n: 10, s: 45 });
    } else if (p.classId === 'heavy') {
      p.overdriveTimer = 6.0;
      emitFxEvent({ k: 'shock', x: p.x, y: p.y, z: p.z, f: p.floor, maxR: 64, c: '#48c9ff' });
      for (const z of gs.zombies) {
        if (z.floor !== p.floor) continue;
        const dx = z.x - p.x, dy = z.y - p.y, d = Math.hypot(dx, dy);
        if (d < 64) {
          const push = (1 - d / 64) * 58 + 18;
          const a = Math.atan2(dy, dx);
          z.vx += Math.cos(a) * push * 3.5;
          z.vy += Math.sin(a) * push * 3.5;
          damageZombie(z, 32, Math.cos(a) * 40, Math.sin(a) * 40, true, p);
        }
      }
    } else if (p.classId === 'medic') {
      gs.medStations.push({
        id: gs.nextId++,
        ownerId: p.id,
        x: p.x,
        y: p.y,
        z: p.z,
        floor: p.floor,
        radius: 52,
        timer: 8.5,
        pulse: 0
      });
      emitFxEvent({ k: 'burst', x: p.x, y: p.y, z: p.z, c: '#35c46b', n: 12, s: 35 });
    }
  }

  function emitFxEvent(ev) {
    handleFxEvent(ev);
    if (DS.net.mode === 'host') DS.net.pendingEvents.push(ev);
  }

  function handleFxEvent(ev) {
    const rs = DS.renderState;
    if (ev.k === 'sfx') DS.playSfx(ev.t, false);
    else if (ev.k === 'banner') DS.showBanner(ev.t);
    else if (ev.k === 'burst') spawnBurst(ev.x, ev.y, ev.z, ev.c, ev.n, ev.s);
    else if (ev.k === 'shock') {
      rs.shake = Math.max(rs.shake, 2.8);
      rs.shockwaves.push({ x: ev.x, y: ev.y, z: ev.z, floor: ev.f, r: 4, maxR: ev.maxR, alpha: 1, color: ev.c });
    } else if (ev.k === 'explosion') {
      DS.playSfx('explosion', false);
      rs.shake = Math.max(rs.shake, ev.shk || 3.2);
      rs.explosions.push({ x: ev.x, y: ev.y, z: ev.z, floor: ev.f, r: 4, maxR: ev.maxR, life: 0.28, maxLife: 0.28 });
      if (rs.explosionLights.length < 12) {
        rs.explosionLights.push({ x: ev.x, y: ev.y, z: ev.z, floor: ev.f, r: ev.maxR * 1.4, life: 0.50, maxLife: 0.50 });
      }
      if (rs.particles.length < 180) {
        spawnBurst(ev.x, ev.y, ev.z, '#ff9838', 12, 85);
        spawnBurst(ev.x, ev.y, ev.z + 4, '#ffe875', 6, 60);
      }
      if (rs.decals.length < 110) {
        rs.decals.push({ x: ev.x, y: ev.y, z: ev.f * FLOOR_HEIGHT, floor: ev.f, r: 15, color: 'rgba(20,18,18,0.7)' });
      }
    } else if (ev.k === 'beam') {
      rs.beams.push({ x1: ev.x1, y1: ev.y1, z1: ev.z1, x2: ev.x2, y2: ev.y2, z2: ev.z2, life: 0.14, maxLife: 0.14, color: ev.c });
      rs.shake = Math.max(rs.shake, 2.0);
    } else if (ev.k === 'flash') {
      rs.muzzleFlashes.push({ x: ev.x, y: ev.y, z: ev.z, floor: ev.f, life: 0.055, color: ev.c });
    } else if (ev.k === 'end') {
      DS.endGame(ev.victory, ev.players);
    }
  }

  function setupMapObjects(mapId) {
    const gs = DS.gameState;
    gs.braziers = [];
    gs.candles = [];
    gs.barrels = [];
    gs.coins = [];
    gs.pings = [];
    if (mapId === 'bunker') {
      for (const b of [{ x: 285, y: 270 }, { x: 515, y: 270 }, { x: 400, y: 160 }, { x: 400, y: 380 }, { x: 160, y: 270 }]) {
        gs.braziers.push({ id: gs.nextId++, x: b.x, y: b.y, floor: 0, litTimer: 0 });
      }
      gs.pickups.push({
        id: gs.nextId++, type: 'weapon_crate', weaponKey: 'flamethrower',
        x: 345, y: 270, z: 0, floor: 0, bob: 0, ttl: 120, maxTtl: 120
      });
    }
    spawnBarrelsForWave();
  }

  function spawnBarrelsForWave() {
    const gs = DS.gameState;
    if (gs.barrels.length >= 6) return;
    const spots = gs.mapId === 'bunker'
      ? [{ x: 255, y: 215, floor: 0 }, { x: 545, y: 215, floor: 0 }, { x: 255, y: 325, floor: 0 }, { x: 545, y: 325, floor: 0 }, { x: 400, y: 105, floor: 0 }, { x: 400, y: 435, floor: 0 }]
      : [{ x: 168, y: 245, floor: 0 }, { x: 318, y: 288, floor: 0 }, { x: 458, y: 262, floor: 0 }, { x: 560, y: 250, floor: 0 }, { x: 120, y: 315, floor: 0 }, { x: 635, y: 235, floor: 0 }, { x: 356, y: 330, floor: 0 }, { x: 405, y: 175, floor: 0 }];
    for (const s of spots) {
      if (!gs.barrels.some(b => !b.dead && !b.exploded && Math.hypot(b.x - s.x, b.y - s.y) < 18)) {
        gs.barrels.push({ id: gs.nextId++, x: s.x, y: s.y, z: s.floor * FLOOR_HEIGHT, floor: s.floor, hp: 20, dead: false, exploded: false });
      }
    }
  }

  function igniteNearbyFireSources(x, y, floor, rad) {
    const gs = DS.gameState;
    for (const bz of gs.braziers) {
      if (bz.floor === floor && Math.hypot(bz.x - x, bz.y - y) <= rad) {
        if (bz.litTimer <= 0) emitFxEvent({ k: 'burst', x: bz.x, y: bz.y, z: 6, c: '#ff9838', n: 10, s: 42 });
        bz.litTimer = 60.0;
      }
    }
    for (const cd of gs.candles) {
      if (!cd.lit && cd.floor === floor && Math.hypot(cd.x - x, cd.y - y) <= rad) {
        cd.lit = true;
        cd.litTimer = 60.0;
        emitFxEvent({ k: 'burst', x: cd.x, y: cd.y, z: 4, c: '#ffd466', n: 8, s: 32 });
      }
    }
  }

  // Safe guarded barrel chain explosion (exploded flag set BEFORE area damage)
  function detonateExplosion(x, y, z, floor, rad, maxDmg, isB = false, att = null) {
    const gs = DS.gameState;
    emitFxEvent({ k: 'explosion', x, y, z, f: floor, maxR: rad, shk: isB ? 3.8 : 3.2 });
    igniteNearbyFireSources(x, y, floor, rad * 0.85);
    for (const zo of gs.zombies) {
      if (zo.floor !== floor || zo.hp <= 0) continue;
      const dx = zo.x - x, dy = zo.y - y, d = Math.hypot(dx, dy);
      if (d <= rad) {
        const fl = 1 - (d / rad) * 0.55;
        const a = Math.atan2(dy, dx);
        damageZombie(zo, maxDmg * fl, Math.cos(a) * 75, Math.sin(a) * 75, true, att);
        if (isB) zo.burnTimer = Math.max(zo.burnTimer, 2.5);
      }
    }
    for (const br of gs.barrels) {
      if (br.exploded || br.dead || br.floor !== floor) continue;
      if (Math.hypot(br.x - x, br.y - y) <= rad * 0.85) {
        br.exploded = true;
        br.dead = true;
        detonateExplosion(br.x, br.y, br.z, br.floor, 58, 140, true, att);
      }
    }
  }

  function spawnTimedWeaponCrate() {
    const gs = DS.gameState;
    const spots = gs.mapId === 'bunker'
      ? [{ x: 400, y: 215, floor: 0 }, { x: 210, y: 270, floor: 0 }, { x: 590, y: 270, floor: 0 }, { x: 400, y: 95, floor: 0 }, { x: 400, y: 445, floor: 0 }, { x: 115, y: 105, floor: 0 }, { x: 685, y: 105, floor: 0 }]
      : [{ x: 370, y: 285, floor: 1 }, { x: 356, y: 115, floor: 2 }, { x: 345, y: 410, floor: 1 }, { x: 365, y: 292, floor: 0 }, { x: 105, y: 225, floor: 0 }, { x: 655, y: 245, floor: 0 }, { x: 290, y: 165, floor: 1 }, { x: 370, y: 390, floor: 0 }];
    const sp = spots[Math.floor(Math.random() * spots.length)];
    const wk = CRATE_WEAPON_POOL[Math.floor(Math.random() * CRATE_WEAPON_POOL.length)];
    gs.pickups.push({
      id: gs.nextId++, type: 'weapon_crate', weaponKey: wk,
      x: sp.x, y: sp.y, z: sp.floor * FLOOR_HEIGHT, floor: sp.floor,
      bob: 0, ttl: 60, maxTtl: 60
    });
    emitFxEvent({ k: 'banner', t: `${WEAPONS[wk].short} CRATE (${sp.floor + 1}F — 60s)` });
  }

  function spawnRareCandlePickup() {
    const gs = DS.gameState;
    if (gs.mapId !== 'bunker') return;
    if (gs.pickups.filter(pk => pk.type === 'candle').length >= 2) return;
    const corners = [{ x: 95, y: 95 }, { x: 705, y: 95 }, { x: 95, y: 445 }, { x: 705, y: 445 }, { x: 210, y: 160 }, { x: 590, y: 380 }];
    const sp = corners[Math.floor(Math.random() * corners.length)];
    gs.pickups.push({ id: gs.nextId++, type: 'candle', x: sp.x, y: sp.y, z: 0, floor: 0, bob: 0, ttl: 90, maxTtl: 90 });
  }

  function startNextWave() {
    const gs = DS.gameState;
    const w = gs.wave;
    const pc = gs.players.length;
    gs.waveState = 'active';
    gs.zombiesToSpawn = 6 + Math.floor(w * 3.1) + (pc - 1) * 4;
    gs.spawnTimer = 0.4;
    spawnBarrelsForWave();
    for (const pl of gs.players) {
      if (pl.dead) {
        pl.dead = false;
        pl.downed = false;
        pl.hp = Math.round(pl.maxHp * 0.6);
        const base = gs.mapId === 'bunker' ? { x: 400, y: 295 } : { x: 370, y: 285 };
        pl.x = base.x; pl.y = base.y; pl.floor = 0; pl.z = 0;
      }
    }
    if (BOSS_INFO[w]) {
      spawnZombie(BOSS_INFO[w].type);
      DS.playSfx('boss', true);
      emitFxEvent({ k: 'banner', t: `WAVE ${w} — ${BOSS_INFO[w].name}!` });
    } else if (gs.mapId === 'city' && w === 11) {
      emitFxEvent({ k: 'banner', t: 'WAVE 11 — NIGHT RAINSTORM!' });
    } else {
      emitFxEvent({ k: 'banner', t: `WAVE ${w} / ${MAX_WAVES} INCOMING` });
    }
  }

  function spawnZombie(ft = null, ax = null, ay = null, af = 0) {
    const gs = DS.gameState;
    const w = gs.wave;
    const cs = 1 + (gs.players.length - 1) * 0.45;
    const spPts = gs.mapId === 'bunker'
      ? [{ x: 78, y: 85 }, { x: 722, y: 85 }, { x: 78, y: 455 }, { x: 722, y: 455 }, { x: 400, y: 72 }, { x: 400, y: 468 }]
      : [{ x: 36, y: 275 }, { x: 36, y: 380 }, { x: 760, y: 265 }, { x: 760, y: 395 }, { x: 145, y: 505 }, { x: 615, y: 505 }, { x: 55, y: 95 }, { x: 740, y: 95 }];
    const sp = ax !== null ? { x: ax, y: ay } : spPts[Math.floor(Math.random() * spPts.length)];
    let type = ft;
    if (!type) {
      const r = Math.random();
      const tp = w >= 3 ? Math.min(0.20, 0.05 + (w - 3) * 0.014) : 0;
      const spP = w >= 3 ? Math.min(0.20, 0.08 + (w - 3) * 0.012) : 0;
      const rp = w >= 2 ? Math.min(0.32, 0.14 + (w - 2) * 0.014) : 0;
      type = r < tp ? 'tank' : r < tp + spP ? 'spitter' : r < tp + spP + rp ? 'runner' : 'walker';
    }
    const sc = (1 + (w - 1) * 0.11) * cs;
    let hp, spd, dmg, rad, ar;
    if (type === 'boss_brute')         { hp = Math.round(1350 * cs); spd = 36; dmg = 32; rad = 10;  ar = 18; }
    else if (type === 'boss_queen')    { hp = Math.round(2100 * cs); spd = 33; dmg = 26; rad = 10;  ar = 17; }
    else if (type === 'boss_stalker')  { hp = Math.round(2650 * cs); spd = 56; dmg = 34; rad = 9.5; ar = 17; }
    else if (type === 'boss_overlord') { hp = Math.round(3900 * cs); spd = 34; dmg = 40; rad = 11;  ar = 19; }
    else if (type === 'tank')          { hp = Math.round(205 * sc);  spd = 27 + Math.min(10, w * 0.6); dmg = 22; rad = 7.5; ar = 14; }
    else if (type === 'runner')        { hp = Math.round(35 * sc);   spd = 56 + Math.min(16, w * 1.0); dmg = 10; rad = 5;   ar = 10; }
    else if (type === 'spitter')       { hp = Math.round(44 * sc);   spd = 36 + Math.min(10, w * 0.6); dmg = 11; rad = 5.5; ar = 11; }
    else                               { hp = Math.round(52 * sc);   spd = 37 + Math.random() * 9 + Math.min(12, w * 0.7); dmg = 12; rad = 5.5; ar = 11; }

    gs.zombies.push({
      id: gs.nextId++,
      type,
      x: sp.x + (Math.random() - 0.5) * 14,
      y: sp.y + (Math.random() - 0.5) * 14,
      z: af * FLOOR_HEIGHT,
      floor: af,
      vx: 0, vy: 0,
      radius: rad,
      angle: 0, upperAngle: 0,
      stridePhase: Math.random() * 6,
      hp, maxHp: hp, speed: spd, damage: dmg, attackRange: ar,
      state: 'chase', stateTimer: 0,
      abilityCd: 2.4 + Math.random() * 1.5, abilityPhase: 0,
      burnTimer: 0, burnTick: 0, slowTimer: 0, hitFlash: 0,
      stuckCount: 0, slideSign: Math.random() < 0.5 ? 1 : -1,
      lungeDirX: 0, lungeDirY: 0
    });
  }

  function spawnBurst(x, y, z, c, n, s) {
    const rs = DS.renderState;
    if (rs.particles.length > 180) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.3 + Math.random() * 0.7) * s;
      rs.particles.push({
        x, y, z: z + 5,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: 18 + Math.random() * 32,
        life: 0.24 + Math.random() * 0.24, color: c, size: Math.random() < 0.4 ? 2 : 1
      });
    }
  }

  function spawnCasing(x, y, z, f, a) {
    const rs = DS.renderState;
    if (rs.casings.length > 60) return;
    const ea = a + Math.PI * 0.55 + (Math.random() - 0.5) * 0.5;
    const s = 28 + Math.random() * 20;
    rs.casings.push({
      x, y, z: z + 9, floorZ: f * FLOOR_HEIGHT,
      vx: Math.cos(ea) * s, vy: Math.sin(ea) * s, vz: 28 + Math.random() * 18,
      life: 1.4
    });
  }

  function damageZombie(z, dmg, kx, ky, isAP = false, att = null) {
    const gs = DS.gameState;
    const isB = z.type.startsWith('boss_');
    const fd = dmg * ((z.type === 'tank' || isB) && isAP ? 1.75 : 1.0);
    z.hp -= fd;
    z.hitFlash = 0.085;
    gs.stats.damageDealt += Math.round(fd);
    if (att) att.damageDealt += Math.round(fd);
    const kbr = isB ? 0.10 : z.type === 'tank' ? 0.35 : 1.0;
    z.vx += kx * kbr;
    z.vy += ky * kbr;
    emitFxEvent({ k: 'burst', x: z.x, y: z.y, z: z.z, c: z.type === 'spitter' ? '#70e866' : '#b83238', n: 3, s: 36 });
    DS.playSfx('hit', true);
    if (z.hp <= 0) {
      gs.stats.kills++;
      if (att) att.kills++;
      emitFxEvent({ k: 'burst', x: z.x, y: z.y, z: z.z, c: '#8e2428', n: isB ? 22 : 8, s: 58 });
      const dropChance = (isB || z.type === 'tank') ? 1.0 : 0.25;
      if (Math.random() < dropChance) {
        const coinVal = isB ? 200 : z.type === 'tank' ? 40 : 10;
        while (gs.coins.length >= 30) gs.coins.shift();
        gs.coins.push({
          id: gs.nextId++, x: z.x, y: z.y, z: z.floor * FLOOR_HEIGHT,
          floor: z.floor, val: coinVal, bob: Math.random() * 6, ttl: 25
        });
      }
      if ((z.type === 'tank' || isB) && Math.random() < (isB ? 1 : 0.45)) {
        gs.pickups.push({
          id: gs.nextId++, type: 'medkit', x: z.x, y: z.y,
          z: z.floor * FLOOR_HEIGHT, floor: z.floor, bob: 0, ttl: 45, maxTtl: 45
        });
      }
    }
  }

  function damagePlayer(p, dmg, sx, sy) {
    if (p.dead || p.downed || p.invuln > 0) return;
    p.hp = Math.max(0, p.hp - dmg);
    p.hitFlash = 0.14;
    p.invuln = 0.25;
    const a = Math.atan2(p.y - sy, p.x - sx);
    p.vx += Math.cos(a) * 55;
    p.vy += Math.sin(a) * 55;
    DS.playSfx('hurt', true);
    if (p.hp <= 0) {
      if (DS.gameState.players.length > 1) {
        p.downed = true;
        p.bleedTimer = 15;
        p.reviveProgress = 0;
        emitFxEvent({ k: 'banner', t: `${p.name} IS DOWN! REVIVE (15s)` });
      } else {
        p.dead = true;
      }
    }
  }

  function findAimTarget(p, maxR = 210) {
    const gs = DS.gameState;
    let best = null, bd = maxR;
    for (const z of gs.zombies) {
      if (z.floor !== p.floor || z.hp <= 0) continue;
      const d = Math.hypot(z.x - p.x, z.y - p.y);
      if (d < bd && DS.hasLineOfSight(p.x, p.y, z.x, z.y, p.floor)) { bd = d; best = z; }
    }
    if (best) return { target: best, targetZ: p.z + 8 };
    if (gs.mapId === 'city' && p.floor > 0) {
      bd = maxR;
      for (const z of gs.zombies) {
        if (z.floor !== 0 || z.hp <= 0) continue;
        if (DS.isOnFloorSlab(z.x, z.y, 1) && !(z.x >= DS.SKYBRIDGE.x && z.x <= DS.SKYBRIDGE.x + DS.SKYBRIDGE.w)) continue;
        const d = Math.hypot(z.x - p.x, z.y - p.y);
        if (d < bd && DS.hasLineOfSight(p.x, p.y, z.x, z.y, p.floor)) { bd = d; best = z; }
      }
      if (best) return { target: best, targetZ: 6 };
    }
    bd = maxR;
    for (const z of gs.zombies) {
      if (z.floor !== p.floor || z.hp <= 0) continue;
      const d = Math.hypot(z.x - p.x, z.y - p.y);
      if (d < bd) { bd = d; best = z; }
    }
    return best ? { target: best, targetZ: p.z + 8 } : null;
  }

  function hasTargetInManualCone(p, ang, maxR = 205) {
    const gs = DS.gameState;
    for (const z of gs.zombies) {
      if (z.hp <= 0) continue;
      if (z.floor !== p.floor && !(gs.mapId === 'city' && p.floor > 0 && z.floor === 0)) continue;
      if (Math.hypot(z.x - p.x, z.y - p.y) > maxR) continue;
      const diff = Math.abs(((Math.atan2(z.y - p.y, z.x - p.x) - ang + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (diff < 0.30 && DS.hasLineOfSight(p.x, p.y, z.x, z.y, p.floor)) return true;
    }
    return false;
  }

  function fireActiveWeapon(p, aimCtx) {
    const gs = DS.gameState;
    const sl = getActiveSlot(p);
    const wep = WEAPONS[sl.key];
    const tier = sl.tier || 0;
    const tm = OVERCLOCK_TIERS[tier];
    const dmg = tm ? wep.damage * tm.dmgMult : wep.damage;
    const rate = tm ? wep.fireRate / tm.rofMult : wep.fireRate;
    const tCol = tm ? tm.tracer : (p.overdriveTimer > 0 ? '#48c9ff' : wep.color);
    sl.ammo--;
    p.fireTimer = rate;
    gs.stats.shotsFired++;
    const isAP = p.overdriveTimer > 0;
    const mx = p.x + Math.cos(p.upperAngle) * 10;
    const my = p.y + Math.sin(p.upperAngle) * 10;
    const mz = p.z + 9;
    let vz = 0;
    if (gs.mapId === 'city' && p.floor > 0 && aimCtx.targetZ < p.z) {
      vz = (aimCtx.targetZ - mz) / (Math.max(24, Math.hypot(aimCtx.tx - mx, aimCtx.ty - my)) / wep.speed);
    }

    if (wep.kind === 'rail') {
      const len = 285;
      const dx = Math.cos(p.upperAngle), dy = Math.sin(p.upperAngle);
      let ex = mx + dx * len, ey = my + dy * len;
      let ez = Math.max(5, mz + (vz < 0 ? (vz / wep.speed) * len : 0));
      const hits = [];
      let cf = p.floor;
      for (let d = 6; d <= len; d += 6) {
        const sx = mx + dx * d, sy = my + dy * d;
        const sz = Math.max(5, mz + (vz < 0 ? (vz / wep.speed) * d : 0));
        if (gs.mapId === 'city' && cf > 0 && !DS.isOnFloorSlab(sx, sy, cf) && (vz < 0 || sz <= 14)) cf = 0;
        let stop = false;
        for (const w of DS.FLOOR_WALLS[cf] || []) {
          if (w.kind === 'ledge' || w.kind === 'ledge_low' || w.kind === 'barrier' || w.kind === 'sandbag') continue;
          if (sx >= w.x && sx <= w.x + w.w && sy >= w.y && sy <= w.y + w.h) { stop = true; break; }
        }
        if (stop) { ex = sx; ey = sy; ez = sz; emitFxEvent({ k: 'burst', x: sx, y: sy, z: sz, c: tCol, n: 5, s: 40 }); break; }
        for (const br of gs.barrels) {
          if (!br.exploded && !br.dead && br.floor === cf && Math.hypot(sx - br.x, sy - br.y) < 7) {
            br.exploded = true; br.dead = true;
            detonateExplosion(br.x, br.y, br.z, br.floor, 58, 140, true, p);
          }
        }
        for (const z of gs.zombies) {
          if (z.floor === cf && z.hp > 0 && !hits.includes(z.id) && Math.hypot(sx - z.x, sy - z.y) <= z.radius + 4) {
            hits.push(z.id);
            damageZombie(z, dmg, dx * wep.knockback, dy * wep.knockback, true, p);
          }
        }
      }
      emitFxEvent({ k: 'beam', x1: mx, y1: my, z1: mz, x2: ex, y2: ey, z2: ez, c: tm ? tCol : (isAP ? '#9ef0ff' : '#5ce1ff') });
      DS.playSfx('shoot_rail', true);
    } else {
      for (let i = 0; i < wep.pellets; i++) {
        const ang = p.upperAngle + (Math.random() - 0.5) * wep.spread;
        const maxLife = (wep.kind === 'flame' || wep.kind === 'cryo') ? 0.52 : wep.kind === 'grenade' ? 0.65 : 1.15;
        gs.bullets.push({
          id: gs.nextId++, ownerId: p.id, kind: wep.kind, tier,
          x: mx, y: my, z: mz, prevX: mx, prevY: my, prevZ: mz,
          startFloor: p.floor, floor: p.floor, onStreet: p.floor === 0,
          vx: Math.cos(ang) * wep.speed, vy: Math.sin(ang) * wep.speed, vz,
          dmg, color: tCol,
          pierce: (wep.kind === 'flame' || wep.kind === 'cryo') ? 6 : (isAP ? 4 : 1),
          kb: wep.knockback, bounces: wep.kind === 'grenade' ? 1 : 0,
          life: maxLife, maxLife, hitIds: []
        });
      }
      if (wep.kind === 'bullet' && p.id === DS.net.localPlayerId) spawnCasing(p.x, p.y, p.z, p.floor, p.upperAngle);
      DS.playSfx(
        wep.key === 'shotgun' ? 'shoot_shotgun'
          : wep.key === 'flamethrower' ? 'shoot_flame'
          : wep.key === 'rpg' ? 'shoot_rpg'
          : wep.key === 'grenade' ? 'shoot_grenade'
          : wep.key === 'cryo' ? 'shoot_cryo'
          : wep.key === 'plasma' ? 'shoot_plasma'
          : wep.key === 'minigun' ? 'shoot_minigun'
          : p.classId === 'heavy' ? 'shoot_lmg'
          : p.classId === 'medic' ? 'shoot_smg'
          : 'shoot_m4',
        true
      );
    }
    emitFxEvent({ k: 'flash', x: mx, y: my, z: mz, f: p.floor, c: tCol });
    if (sl.ammo === 0) triggerReload(p);
  }

  function stepSimulation() {
    const gs = DS.gameState;
    const rs = DS.renderState;
    const net = DS.net;
    gs.tick++;
    gs.time += DT;
    if (gs.tick % 10 === 1) DS.rebuildFlowField();

    if (gs.waveState === 'intermission') {
      gs.waveTimer -= DT;
      if (gs.waveTimer <= 0) startNextWave();
    } else {
      if (gs.zombiesToSpawn > 0) {
        gs.spawnTimer -= DT;
        if (gs.spawnTimer <= 0) {
          spawnZombie();
          gs.zombiesToSpawn--;
          gs.spawnTimer = Math.max(0.26, 1.08 - gs.wave * 0.04);
        }
      } else if (gs.zombies.length === 0) {
        if (gs.wave >= MAX_WAVES) {
          emitFxEvent({ k: 'end', victory: true, players: gs.players });
          rs.running = false;
          return;
        }
        gs.wave++;
        gs.waveState = 'intermission';
        gs.waveTimer = 3.2;
        emitFxEvent({ k: 'banner', t: `WAVE ${gs.wave - 1} CLEARED!` });
      }
    }

    gs.crateSpawnTimer -= DT;
    if (gs.crateSpawnTimer <= 0) {
      if (gs.pickups.filter(pk => pk.type === 'weapon_crate').length < 3) spawnTimedWeaponCrate();
      gs.crateSpawnTimer = 25 + Math.random() * 10;
    }
    if (gs.mapId === 'bunker') {
      gs.candleSpawnTimer -= DT;
      if (gs.candleSpawnTimer <= 0) { spawnRareCandlePickup(); gs.candleSpawnTimer = 28 + Math.random() * 12; }
    }

    if (net.mode === 'host') {
      const now = performance.now();
      for (const [pid, cd] of net.conns.entries()) {
        if (now - cd.lastSeen > 8000) {
          try { cd.conn.close(); } catch {}
          DS.removeDisconnectedPeer(pid);
        }
      }
    }

    for (let i = gs.braziers.length - 1; i >= 0; i--) {
      if (gs.braziers[i].litTimer > 0) gs.braziers[i].litTimer = Math.max(0, gs.braziers[i].litTimer - DT);
    }
    for (let i = gs.candles.length - 1; i >= 0; i--) {
      const cd = gs.candles[i];
      if (cd.lit) { cd.litTimer -= DT; if (cd.litTimer <= 0) gs.candles.splice(i, 1); }
    }
    for (let i = gs.pings.length - 1; i >= 0; i--) {
      gs.pings[i].ttl -= DT;
      if (gs.pings[i].ttl <= 0) gs.pings.splice(i, 1);
    }

    let anyAlive = false;
    for (const p of gs.players) {
      if (p.dead) continue;
      if (p.downed) {
        p.bleedTimer -= DT;
        let near = false;
        for (const m of gs.players) {
          if (m.id !== p.id && !m.dead && !m.downed && m.floor === p.floor && Math.hypot(m.x - p.x, m.y - p.y) <= 26) {
            near = true; break;
          }
        }
        if (near) {
          p.reviveProgress += DT / 2.2;
          if (p.reviveProgress >= 1) {
            p.downed = false; p.bleedTimer = 0; p.reviveProgress = 0;
            p.hp = Math.round(p.maxHp * 0.5); p.invuln = 1.5;
            DS.playSfx('revive', true);
            emitFxEvent({ k: 'burst', x: p.x, y: p.y, z: p.z, c: '#35c46b', n: 12, s: 40 });
            emitFxEvent({ k: 'banner', t: `${p.name} REVIVED!` });
          }
        } else {
          p.reviveProgress = Math.max(0, p.reviveProgress - DT * 0.4);
          if (p.bleedTimer <= 0) {
            p.dead = true; p.downed = false;
            emitFxEvent({ k: 'banner', t: `${p.name} BLED OUT!` });
          }
        }
        continue;
      }
      anyAlive = true;
      const cls = CLASSES[p.classId];
      const pin = DS.getPlayerInputForStep(p);
      const spd = cls.speed;
      p.vx = p.vx * 0.72 + pin.mx * spd * 0.28;
      p.vy = p.vy * 0.72 + pin.my * spd * 0.28;
      p.x += p.vx * DT; p.y += p.vy * DT;
      DS.resolveEntityCollisions(p, 5.5);
      const sp = Math.hypot(p.vx, p.vy);
      if (sp > 8) {
        p.legsAngle = DS.lerpAngle(p.legsAngle, Math.atan2(p.vy, p.vx), 0.36);
        p.stridePhase += (sp / 55) * 0.24;
      } else {
        p.legsAngle = DS.lerpAngle(p.legsAngle, p.upperAngle, 0.14);
        p.stridePhase = 0;
      }
      p.leanX = p.leanX * 0.8 + (p.vx / spd) * 1.1 * 0.2;
      p.leanY = p.leanY * 0.8 + (p.vy / spd) * 0.7 * 0.2;
      p.aimAngle = pin.aimAngle;
      p.upperAngle = DS.lerpAngle(p.upperAngle, p.aimAngle, 0.28);

      let inMed = false;
      for (const ms of gs.medStations) {
        if (ms.floor === p.floor && Math.hypot(p.x - ms.x, p.y - ms.y) <= ms.radius) {
          inMed = true; p.hp = Math.min(p.maxHp, p.hp + 16 * DT);
        }
      }
      if (p.skillCd > 0) p.skillCd = Math.max(0, p.skillCd - DT);
      if (p.overdriveTimer > 0) p.overdriveTimer = Math.max(0, p.overdriveTimer - DT);
      if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - DT);
      if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - DT);
      if (p.fireTimer > 0) p.fireTimer = Math.max(0, p.fireTimer - DT);

      const sl = getActiveSlot(p);
      const def = WEAPONS[sl.key];
      if (p.reloading) {
        p.reloadTimer -= DT * (inMed ? 2 : 1);
        if (p.reloadTimer <= 0) { p.reloading = false; sl.ammo = def.magSize; }
      }
      if (pin.firing && !p.reloading && p.fireTimer <= 0) {
        if (sl.ammo > 0) fireActiveWeapon(p, pin);
        else triggerReload(p);
      }
    }

    // Shared Coins collection
    for (let i = gs.coins.length - 1; i >= 0; i--) {
      const cn = gs.coins[i];
      cn.bob += DT * 6; cn.ttl -= DT;
      if (cn.ttl <= 0) { gs.coins.splice(i, 1); continue; }
      let nearPl = null, nd = 42;
      for (const pl of gs.players) {
        if (pl.dead || pl.downed || pl.floor !== cn.floor) continue;
        const d = Math.hypot(pl.x - cn.x, pl.y - cn.y);
        if (d < nd) { nd = d; nearPl = pl; }
      }
      if (nearPl) {
        const a = Math.atan2(nearPl.y - cn.y, nearPl.x - cn.x);
        cn.x += Math.cos(a) * 115 * DT; cn.y += Math.sin(a) * 115 * DT;
        if (nd < 11) {
          for (const allP of gs.players) allP.coins += cn.val;
          DS.playSfx('coin', true);
          emitFxEvent({ k: 'burst', x: cn.x, y: cn.y, z: cn.z + 4, c: '#ffd447', n: 5, s: 28 });
          gs.coins.splice(i, 1);
        }
      }
    }

    for (let i = gs.turrets.length - 1; i >= 0; i--) {
      const t = gs.turrets[i];
      if (t.hitFlash > 0) t.hitFlash = Math.max(0, t.hitFlash - DT);
      if (t.fireTimer > 0) t.fireTimer = Math.max(0, t.fireTimer - DT);
      let tgt = null, bd = 180;
      for (const z of gs.zombies) {
        if (z.floor !== t.floor || z.hp <= 0) continue;
        const d = Math.hypot(z.x - t.x, z.y - t.y);
        if (d < bd && DS.hasLineOfSight(t.x, t.y, z.x, z.y, t.floor)) { bd = d; tgt = z; }
      }
      if (tgt) {
        const w = Math.atan2(tgt.y - t.y, tgt.x - t.x);
        t.angle = DS.lerpAngle(t.angle, w, 0.18);
        if (Math.abs(((w - t.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.3 && t.fireTimer <= 0) {
          t.fireTimer = 0.16;
          const m2x = t.x + Math.cos(t.angle) * 9;
          const m2y = t.y + Math.sin(t.angle) * 9;
          gs.bullets.push({
            id: gs.nextId++, ownerId: t.ownerId, kind: 'bullet', tier: 0,
            x: m2x, y: m2y, z: t.z + 8, prevX: m2x, prevY: m2y, prevZ: t.z + 8,
            startFloor: t.floor, floor: t.floor, onStreet: t.floor === 0,
            vx: Math.cos(t.angle) * 340, vy: Math.sin(t.angle) * 340, vz: 0,
            dmg: 14, color: '#a6ff78', pierce: 1, kb: 14, bounces: 0,
            life: 1, maxLife: 1, hitIds: []
          });
          emitFxEvent({ k: 'flash', x: m2x, y: m2y, z: t.z + 8, f: t.floor, c: '#c4ff9e' });
          DS.playSfx('shoot_turret', true);
        }
      }
      if (t.hp <= 0) {
        emitFxEvent({ k: 'burst', x: t.x, y: t.y, z: t.z, c: '#e5a93c', n: 12, s: 55 });
        gs.turrets.splice(i, 1);
      }
    }

    for (let i = gs.medStations.length - 1; i >= 0; i--) {
      const ms = gs.medStations[i];
      ms.timer -= DT; ms.pulse = (ms.pulse + DT * 1.4) % 1;
      if (ms.timer <= 0) gs.medStations.splice(i, 1);
    }

    for (let i = gs.acidPools.length - 1; i >= 0; i--) {
      const ap = gs.acidPools[i];
      ap.timer -= DT; ap.tick += DT;
      if (ap.tick >= 0.35) {
        ap.tick = 0;
        for (const pl of gs.players) {
          if (!pl.dead && !pl.downed && pl.floor === ap.floor && Math.hypot(pl.x - ap.x, pl.y - ap.y) <= ap.radius) {
            damagePlayer(pl, 8, ap.x, ap.y);
          }
        }
      }
      if (ap.timer <= 0) gs.acidPools.splice(i, 1);
    }

    for (let i = gs.mortars.length - 1; i >= 0; i--) {
      const m = gs.mortars[i];
      m.timer -= DT;
      if (m.timer <= 0) {
        emitFxEvent({ k: 'explosion', x: m.x, y: m.y, z: m.floor * FLOOR_HEIGHT, f: m.floor, maxR: m.radius, shk: 3.0 });
        for (const pl of gs.players) {
          if (!pl.dead && !pl.downed && pl.floor === m.floor && Math.hypot(pl.x - m.x, pl.y - m.y) <= m.radius) {
            damagePlayer(pl, 26, m.x, m.y);
          }
        }
        for (const t of gs.turrets) {
          if (t.floor === m.floor && Math.hypot(t.x - m.x, t.y - m.y) <= m.radius) { t.hp -= 35; t.hitFlash = 0.15; }
        }
        gs.mortars.splice(i, 1);
      }
    }

    for (let i = gs.bullets.length - 1; i >= 0; i--) {
      const b = gs.bullets[i];
      b.prevX = b.x; b.prevY = b.y; b.prevZ = b.z;
      b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT;
      b.life -= DT;
      if (b.kind === 'grenade') { b.vx *= 0.985; b.vy *= 0.985; }
      if (b.kind === 'flame') igniteNearbyFireSources(b.x, b.y, b.floor, 14);
      if (gs.mapId === 'city' && !b.onStreet && b.startFloor > 0 && !DS.isOnFloorSlab(b.x, b.y, b.startFloor)) {
        if (b.vz >= -20) b.vz = -135;
        if (b.z <= 16) { b.onStreet = true; b.floor = 0; if (b.z < 5) { b.z = 5; b.vz = 0; } }
      } else if (b.onStreet && b.z < 5) { b.z = 5; b.vz = 0; }

      let hw = false;
      for (const w of DS.FLOOR_WALLS[b.floor] || []) {
        if (w.kind === 'ledge' || w.kind === 'ledge_low' || w.kind === 'barrier' || w.kind === 'sandbag') continue;
        if (b.x >= w.x && b.x <= w.x + w.w && b.y >= w.y && b.y <= w.y + w.h) {
          if (b.kind === 'grenade' && b.bounces > 0) {
            b.bounces--;
            if (Math.abs(b.prevX - Math.max(w.x, Math.min(b.prevX, w.x + w.w))) > 0.5) b.vx = -b.vx * 0.7;
            else b.vy = -b.vy * 0.7;
            b.x = b.prevX; b.y = b.prevY;
          } else hw = true;
          break;
        }
      }
      const ow = gs.players.find(pl => pl.id === b.ownerId) || null;
      let hb = false;
      for (const br of gs.barrels) {
        if (!br.exploded && !br.dead && br.floor === b.floor && Math.hypot(b.x - br.x, b.y - br.y) <= 7) {
          hb = true; br.hp -= b.dmg;
          if (br.hp <= 0 || b.kind === 'rocket' || b.kind === 'grenade' || b.kind === 'flame') {
            br.exploded = true; br.dead = true;
            detonateExplosion(br.x, br.y, br.z, br.floor, 58, 140, true, ow);
          }
          break;
        }
      }
      if (hw || hb || b.life <= 0 || b.x < 0 || b.x > WORLD_W || b.y < 0 || b.y > WORLD_H) {
        if (b.kind === 'rocket' || b.kind === 'grenade') detonateExplosion(b.x, b.y, b.z, b.floor, b.kind === 'rocket' ? 56 : 44, b.dmg, false, ow);
        else if (b.kind === 'plasma' && hw) emitFxEvent({ k: 'burst', x: b.x, y: b.y, z: b.z, c: '#42b6ff', n: 6, s: 38 });
        else if (hw) emitFxEvent({ k: 'burst', x: b.x, y: b.y, z: b.z, c: '#d8c9a8', n: 3, s: 28 });
        gs.bullets.splice(i, 1);
        continue;
      }

      const pad = (b.kind === 'flame' || b.kind === 'cryo') ? 6 : 3;
      for (let zi = gs.zombies.length - 1; zi >= 0; zi--) {
        const z = gs.zombies[zi];
        if (z.floor !== b.floor || z.hp <= 0 || b.hitIds.includes(z.id)) continue;
        if (Math.hypot(b.x - z.x, b.y - z.y) <= z.radius + pad) {
          if (b.kind === 'rocket' || b.kind === 'grenade') {
            detonateExplosion(b.x, b.y, b.z, b.floor, b.kind === 'rocket' ? 56 : 44, b.dmg, false, ow);
            gs.bullets.splice(i, 1);
            break;
          }
          b.hitIds.push(z.id);
          const bs = Math.hypot(b.vx, b.vy) || 1;
          damageZombie(z, b.dmg, (b.vx / bs) * b.kb, (b.vy / bs) * b.kb, b.pierce > 1 && b.kind !== 'flame' && b.kind !== 'cryo', ow);
          if ((b.tier || 0) >= 3) emitFxEvent({ k: 'burst', x: b.x, y: b.y, z: b.z, c: '#ff6b3d', n: 4, s: 48 });
          if (b.kind === 'flame') z.burnTimer = 3.5;
          if (b.kind === 'cryo') z.slowTimer = 3.5;
          if (b.kind === 'plasma') {
            emitFxEvent({ k: 'burst', x: b.x, y: b.y, z: b.z, c: '#5ce1ff', n: 7, s: 44 });
            for (const oz of gs.zombies) {
              if (oz.id !== z.id && oz.floor === b.floor && oz.hp > 0 && Math.hypot(oz.x - b.x, oz.y - b.y) <= 22) {
                damageZombie(oz, b.dmg * 0.5, 0, 0, false, ow);
              }
            }
          }
          b.pierce--;
          if (b.pierce <= 0) { gs.bullets.splice(i, 1); break; }
        }
      }
    }

    for (let i = gs.enemyProjectiles.length - 1; i >= 0; i--) {
      const ep = gs.enemyProjectiles[i];
      ep.x += ep.vx * DT; ep.y += ep.vy * DT; ep.life -= DT;
      let hit = false;
      for (const w of DS.FLOOR_WALLS[ep.floor] || []) {
        if (w.kind === 'ledge' || w.kind === 'ledge_low' || w.kind === 'barrier') continue;
        if (ep.x >= w.x && ep.x <= w.x + w.w && ep.y >= w.y && ep.y <= w.y + w.h) { hit = true; break; }
      }
      if (!hit) {
        for (const pl of gs.players) {
          if (!pl.dead && !pl.downed && ep.floor === pl.floor && Math.hypot(ep.x - pl.x, ep.y - pl.y) <= 7) {
            damagePlayer(pl, ep.dmg, ep.x - ep.vx, ep.y - ep.vy); hit = true; break;
          }
        }
      }
      if (!hit) {
        for (const t of gs.turrets) {
          if (t.floor === ep.floor && Math.hypot(ep.x - t.x, ep.y - t.y) <= 8) {
            t.hp -= ep.dmg; t.hitFlash = 0.1; hit = true; break;
          }
        }
      }
      if (hit || ep.life <= 0) {
        emitFxEvent({ k: 'burst', x: ep.x, y: ep.y, z: ep.z, c: '#70e866', n: 6, s: 36 });
        if (ep.leavesPool && gs.acidPools.length < 18) {
          gs.acidPools.push({ x: ep.x, y: ep.y, floor: ep.floor, radius: 18, timer: 4.8, tick: 0 });
        }
        gs.enemyProjectiles.splice(i, 1);
      }
    }

    for (let i = gs.zombies.length - 1; i >= 0; i--) if (gs.zombies[i].hp <= 0) gs.zombies.splice(i, 1);
    for (let i = gs.barrels.length - 1; i >= 0; i--) if (gs.barrels[i].dead) gs.barrels.splice(i, 1);

    for (let i = 0; i < gs.zombies.length; i++) {
      const z = gs.zombies[i];
      if (z.hitFlash > 0) z.hitFlash = Math.max(0, z.hitFlash - DT);
      if (z.slowTimer > 0) z.slowTimer = Math.max(0, z.slowTimer - DT);
      const sm = z.slowTimer > 0 ? 0.5 : 1;
      if (z.abilityCd > 0) z.abilityCd = Math.max(0, z.abilityCd - DT * sm);
      if (z.burnTimer > 0) {
        z.burnTimer -= DT; z.burnTick += DT;
        if (z.burnTick >= 0.35) { z.burnTick = 0; damageZombie(z, 8, 0, 0, false, null); if (z.hp <= 0) continue; }
      }
      let tgt = null, bd = 99999;
      for (const pl of gs.players) {
        if (pl.dead || pl.downed) continue;
        const d = (z.floor === pl.floor ? 0 : 350) + Math.hypot(pl.x - z.x, pl.y - z.y);
        if (d < bd) { bd = d; tgt = pl; }
      }
      for (const t of gs.turrets) {
        if (t.floor !== z.floor) continue;
        const d = Math.hypot(t.x - z.x, t.y - z.y);
        if (d < bd) { bd = d; tgt = t; }
      }
      if (!tgt) tgt = gs.players[0];
      const dtt = Math.hypot(tgt.x - z.x, tgt.y - z.y);
      const sf = z.floor === tgt.floor;

      let isDashing = false;
      if (z.state === 'brute_charge_windup' || z.state === 'stalker_dash_windup') {
        z.stateTimer -= DT * sm; z.vx *= 0.7; z.vy *= 0.7;
        if (z.stateTimer <= 0) {
          const isS = z.state === 'stalker_dash_windup';
          z.state = isS ? 'stalker_dash' : 'brute_charge';
          z.stateTimer = isS ? 0.32 : 0.62;
          const s = isS ? 230 : 185;
          z.vx = z.lungeDirX * s; z.vy = z.lungeDirY * s;
        }
      } else if (z.state === 'brute_charge' || z.state === 'stalker_dash') {
        isDashing = true; z.stateTimer -= DT;
        const s = z.state === 'stalker_dash' ? 230 : 185;
        z.vx = z.lungeDirX * s * sm; z.vy = z.lungeDirY * s * sm;
        if (sf && dtt <= z.attackRange + 5) {
          if (tgt.slots) damagePlayer(tgt, z.damage * 1.25, z.x, z.y);
          else { tgt.hp -= z.damage * 1.25; tgt.hitFlash = 0.12; }
          if (z.state === 'brute_charge') emitFxEvent({ k: 'shock', x: z.x, y: z.y, z: z.z, f: z.floor, maxR: 60, c: '#ff5252' });
          z.state = 'recover'; z.stateTimer = 0.38;
        } else if (z.stateTimer <= 0) {
          if (z.state === 'brute_charge') {
            emitFxEvent({ k: 'shock', x: z.x, y: z.y, z: z.z, f: z.floor, maxR: 60, c: '#ff5252' });
            for (const pl of gs.players) {
              if (!pl.dead && !pl.downed && pl.floor === z.floor && Math.hypot(pl.x - z.x, pl.y - z.y) <= 60) {
                damagePlayer(pl, 22, z.x, z.y);
              }
            }
          }
          z.state = 'recover'; z.stateTimer = 0.32;
        }
      } else if (z.state === 'queen_spit_windup') {
        z.stateTimer -= DT * sm; z.vx *= 0.72; z.vy *= 0.72;
        if (z.stateTimer <= 0) {
          const ba = Math.atan2(tgt.y - z.y, tgt.x - z.x);
          for (const o of [-0.24, 0, 0.24]) {
            const a = ba + o;
            gs.enemyProjectiles.push({
              x: z.x + Math.cos(a) * 8, y: z.y + Math.sin(a) * 8, z: z.z + 10,
              floor: z.floor, vx: Math.cos(a) * 145, vy: Math.sin(a) * 145,
              dmg: 16, life: 1.3, leavesPool: true
            });
          }
          z.state = 'recover'; z.stateTimer = 0.35;
        }
      } else if (z.state === 'overlord_slam_windup') {
        z.stateTimer -= DT * sm; z.vx *= 0.7; z.vy *= 0.7;
        if (z.stateTimer <= 0) {
          emitFxEvent({ k: 'shock', x: z.x, y: z.y, z: z.z, f: z.floor, maxR: 74, c: '#ffaa33' });
          DS.playSfx('boss', true);
          for (const pl of gs.players) {
            if (!pl.dead && !pl.downed && pl.floor === z.floor && Math.hypot(pl.x - z.x, pl.y - z.y) <= 74) {
              damagePlayer(pl, 28, z.x, z.y);
            }
          }
          for (const t of gs.turrets) {
            if (t.floor === z.floor && Math.hypot(t.x - z.x, t.y - z.y) <= 74) { t.hp -= 40; t.hitFlash = 0.15; }
          }
          z.state = 'recover'; z.stateTimer = 0.4;
        }
      } else if (z.state === 'spit_windup') {
        z.stateTimer -= DT * sm; z.vx *= 0.75; z.vy *= 0.75;
        if (z.stateTimer <= 0) {
          const a = Math.atan2(tgt.y - z.y, tgt.x - z.x);
          gs.enemyProjectiles.push({
            x: z.x + Math.cos(a) * 6, y: z.y + Math.sin(a) * 6, z: z.z + 9,
            floor: z.floor, vx: Math.cos(a) * 140, vy: Math.sin(a) * 140,
            dmg: z.damage, life: 1.4, leavesPool: false
          });
          z.abilityCd = 2.6; z.state = 'recover'; z.stateTimer = 0.35;
        }
      } else if (z.state === 'windup') {
        z.stateTimer -= DT * sm; z.vx *= 0.72; z.vy *= 0.72;
        if (z.stateTimer <= 0) {
          z.state = 'lunge'; z.stateTimer = 0.14;
          z.vx = z.lungeDirX * 148 * sm; z.vy = z.lungeDirY * 148 * sm;
        }
      } else if (z.state === 'lunge') {
        z.stateTimer -= DT;
        if (sf && dtt <= z.attackRange + 5) {
          if (tgt.slots) damagePlayer(tgt, z.damage, z.x, z.y);
          else { tgt.hp -= z.damage; tgt.hitFlash = 0.1; }
          z.state = 'recover'; z.stateTimer = 0.36 / sm;
        } else if (z.stateTimer <= 0) {
          z.state = 'recover'; z.stateTimer = 0.24 / sm;
        }
      } else if (z.state === 'recover') {
        z.stateTimer -= DT; z.vx *= 0.8; z.vy *= 0.8;
        if (z.stateTimer <= 0) z.state = 'chase';
      } else {
        if (z.type === 'boss_brute' && sf && z.abilityCd <= 0 && dtt < 155 && DS.hasLineOfSight(z.x, z.y, tgt.x, tgt.y, z.floor)) {
          const a = Math.atan2(tgt.y - z.y, tgt.x - z.x);
          z.lungeDirX = Math.cos(a); z.lungeDirY = Math.sin(a); z.angle = a;
          z.state = 'brute_charge_windup'; z.stateTimer = 0.55; z.abilityCd = 4.2;
        } else if (z.type === 'boss_queen' && sf && z.abilityCd <= 0) {
          if (z.abilityPhase % 2 === 0 && dtt < 175) {
            z.angle = Math.atan2(tgt.y - z.y, tgt.x - z.x);
            z.state = 'queen_spit_windup'; z.stateTimer = 0.42; z.abilityCd = 3.6;
          } else {
            emitFxEvent({ k: 'shock', x: z.x, y: z.y, z: z.z, f: z.floor, maxR: 42, c: '#70e866' });
            if (gs.zombies.length < 48) {
              spawnZombie('runner', z.x - 12, z.y + 8, z.floor);
              spawnZombie('runner', z.x + 12, z.y + 8, z.floor);
            }
            z.abilityCd = 5.2;
          }
          z.abilityPhase++;
        } else if (z.type === 'boss_stalker' && sf && z.abilityCd <= 0 && dtt < 135 && DS.hasLineOfSight(z.x, z.y, tgt.x, tgt.y, z.floor)) {
          const a = Math.atan2(tgt.y - z.y, tgt.x - z.x);
          z.lungeDirX = Math.cos(a); z.lungeDirY = Math.sin(a); z.angle = a;
          z.state = 'stalker_dash_windup'; z.stateTimer = 0.25; z.abilityCd = 2.6;
        } else if (z.type === 'boss_overlord' && z.abilityCd <= 0) {
          if (z.abilityPhase % 2 === 0) {
            for (const o of [[-24, -12], [0, 0], [24, 12]]) {
              gs.mortars.push({ x: tgt.x + o[0], y: tgt.y + o[1], floor: tgt.floor, radius: 34, timer: 0.95, maxTimer: 0.95 });
            }
            DS.playSfx('boss', true); z.abilityCd = 4.0;
          } else if (sf && dtt < 90) {
            z.state = 'overlord_slam_windup'; z.stateTimer = 0.45; z.abilityCd = 3.8;
          }
          z.abilityPhase++;
        } else if (z.type === 'spitter' && sf && z.abilityCd <= 0 && dtt > 48 && dtt < 140 && DS.hasLineOfSight(z.x, z.y, tgt.x, tgt.y, z.floor)) {
          z.angle = Math.atan2(tgt.y - z.y, tgt.x - z.x);
          z.state = 'spit_windup'; z.stateTimer = 0.32;
        } else if (sf && dtt <= z.attackRange + 3) {
          z.state = 'windup'; z.stateTimer = 0.14;
          const a = Math.atan2(tgt.y - z.y, tgt.x - z.x);
          z.lungeDirX = Math.cos(a); z.lungeDirY = Math.sin(a); z.angle = a;
        } else {
          let dx, dy;
          if (sf && dtt < 78 && DS.hasLineOfSight(z.x, z.y, tgt.x, tgt.y, z.floor)) {
            const d = dtt || 1; dx = (tgt.x - z.x) / d; dy = (tgt.y - z.y) / d;
          } else {
            const fl = DS.getFlowDirection(z.x, z.y, z.floor, tgt.floor);
            if (fl) { dx = fl.dx; dy = fl.dy; }
            else { const d = dtt || 1; dx = (tgt.x - z.x) / d; dy = (tgt.y - z.y) / d; }
          }
          const spd = z.speed * sm;
          z.vx = z.vx * 0.80 + dx * spd * 0.20;
          z.vy = z.vy * 0.80 + dy * spd * 0.20;
          for (let j = i + 1; j < gs.zombies.length; j++) {
            const o = gs.zombies[j];
            if (o.floor !== z.floor) continue;
            const sx = z.x - o.x, sy = z.y - o.y, md = z.radius + o.radius + 1.5, sd2 = sx * sx + sy * sy;
            if (sd2 > 0.01 && sd2 < md * md) {
              const sd = Math.sqrt(sd2), pr = (md - sd) * 2.2;
              z.vx += (sx / sd) * pr; z.vy += (sy / sd) * pr;
              o.vx -= (sx / sd) * pr; o.vy -= (sy / sd) * pr;
            }
          }
          if (Math.hypot(z.vx, z.vy) > 4) {
            z.angle = DS.lerpAngle(z.angle, Math.atan2(z.vy, z.vx), 0.25);
            z.stridePhase += (spd / 45) * 0.22;
          }
        }
      }

      z.upperAngle = DS.lerpAngle(z.upperAngle, z.angle, 0.2);
      const oldX = z.x, oldY = z.y;
      if (isDashing) {
        let wallHit = false;
        for (let sub = 0; sub < 3; sub++) {
          z.x += (z.vx * DT) / 3; z.y += (z.vy * DT) / 3;
          if (DS.resolveEntityCollisions(z, z.radius)) wallHit = true;
        }
        if (wallHit && Math.hypot(z.x - oldX, z.y - oldY) < 0.8) {
          z.state = 'recover'; z.stateTimer = 0.32; z.vx = 0; z.vy = 0;
        }
      } else {
        z.x += z.vx * DT; z.y += z.vy * DT;
        DS.resolveEntityCollisions(z, z.radius);
        if (z.state === 'chase' && Math.hypot(z.x - oldX, z.y - oldY) < 0.14) {
          z.stuckCount++;
          if (z.stuckCount > 12) { z.slideSign = -z.slideSign; z.stuckCount = 0; }
          const tx = -Math.sin(z.angle) * z.slideSign;
          const ty = Math.cos(z.angle) * z.slideSign;
          z.x += tx * 1.4; z.y += ty * 1.4;
          DS.resolveEntityCollisions(z, z.radius);
        } else z.stuckCount = 0;
      }
    }

    for (let i = gs.zombies.length - 1; i >= 0; i--) if (gs.zombies[i].hp <= 0) gs.zombies.splice(i, 1);

    for (let i = gs.pickups.length - 1; i >= 0; i--) {
      const pk = gs.pickups[i];
      pk.bob += DT * 4; pk.ttl -= DT;
      if (pk.ttl <= 0) { gs.pickups.splice(i, 1); continue; }
      for (const pl of gs.players) {
        if (pl.dead || pl.downed || pk.floor !== pl.floor) continue;
        if (Math.hypot(pk.x - pl.x, pk.y - pl.y) < 15) {
          DS.playSfx('pickup', true);
          if (pk.type === 'weapon_crate') {
            const wd = WEAPONS[pk.weaponKey];
            if (pl.slots[1] === null) { pl.slots[1] = { key: pk.weaponKey, ammo: wd.magSize, tier: 0 }; pl.activeSlot = 1; }
            else pl.slots[pl.activeSlot] = { key: pk.weaponKey, ammo: wd.magSize, tier: 0 };
            pl.reloading = false; pl.reloadTimer = 0;
            emitFxEvent({ k: 'burst', x: pk.x, y: pk.y, z: pk.z, c: wd.color, n: 12, s: 45 });
            if (pl.id === net.localPlayerId) DS.showBanner(`EQUIPPED ${wd.name}!`);
          } else if (pk.type === 'medkit') {
            pl.hp = Math.min(pl.maxHp, pl.hp + 45);
            emitFxEvent({ k: 'burst', x: pk.x, y: pk.y, z: pk.z, c: '#35c46b', n: 10, s: 36 });
          } else if (pk.type === 'candle') {
            pl.candles = Math.min(3, (pl.candles || 0) + 1);
            emitFxEvent({ k: 'burst', x: pk.x, y: pk.y, z: pk.z, c: '#ffaa44', n: 8, s: 30 });
            if (pl.id === net.localPlayerId) DS.showBanner('CANDLE PICKED UP! [C] TO PLACE');
          }
          gs.pickups.splice(i, 1);
          break;
        }
      }
    }

    // Single authoritative check for squad wipe / solo death (prevents duplicate end-game events)
    if (rs.running && gs.players.length > 0 && gs.players.every(pl => pl.dead)) {
      emitFxEvent({ k: 'end', victory: false, players: gs.players });
      rs.running = false;
    } else if (!anyAlive && rs.running && gs.players.length === 1) {
      emitFxEvent({ k: 'end', victory: false, players: gs.players });
      rs.running = false;
    }
  }

  function updateVisualFX() {
    const gs = DS.gameState;
    const rs = DS.renderState;
    const p = gs.players.find(pl => pl.id === DS.net.localPlayerId) || gs.players[0];
    if (!p) return;
    const lx = Math.cos(p.upperAngle) * 16;
    const ly = Math.sin(p.upperAngle) * 12;
    const tx = Math.max(VIEW_W * 0.45, Math.min(WORLD_W - VIEW_W * 0.45, p.x + lx));
    const ty = Math.max(85, Math.min(WORLD_H - 65, p.y + ly));
    rs.cam.x += (tx - rs.cam.x) * 0.14;
    rs.cam.y += (ty - rs.cam.y) * 0.14;
    rs.cam.z += (p.z - rs.cam.z) * 0.16;
    if (rs.shake > 0) rs.shake = Math.max(0, rs.shake - 0.18);

    if (gs.mapId === 'city') {
      const M = DS.MAIN_BLDG, O = DS.OUTPOST;
      const inM = p.x >= M.x - 6 && p.x <= M.x + M.w + 6 && p.y >= M.y - 6 && p.y <= M.y + M.h + 6;
      const inO = p.x >= O.x - 6 && p.x <= O.x + O.w + 6 && p.y >= O.y - 6 && p.y <= O.y + O.h + 6;
      rs.mainRoofAlpha += ((p.floor > 0 || inM ? 0 : 1) - rs.mainRoofAlpha) * 0.12;
      rs.outpostRoofAlpha += ((p.floor > 0 || inO ? 0 : 1) - rs.outpostRoofAlpha) * 0.12;
      const out = (p.floor === 0 && !inM && !inO);
      for (let f = 0; f < 3; f++) rs.floorAlphas[f] += (((f <= p.floor || out) ? 1 : 0) - rs.floorAlphas[f]) * 0.14;
    } else {
      rs.mainRoofAlpha = 0; rs.outpostRoofAlpha = 0; rs.floorAlphas = [1, 0, 0];
    }

    const oc = DS.getOverclockPos(gs.mapId);
    if (gs.tick % 18 === 0 && p.floor === oc.floor) {
      rs.particles.push({
        x: oc.x + (Math.random() - 0.5) * 8, y: oc.y + (Math.random() - 0.5) * 6, z: 12,
        vx: (Math.random() - 0.5) * 16, vy: (Math.random() - 0.5) * 16, vz: 20,
        life: 0.25, color: '#48c9ff', size: 1
      });
    }

    if (gs.mapId === 'city' && gs.wave >= 11 && rs.running) {
      while (rs.rainDrops.length < 55) rs.rainDrops.push({ x: Math.random() * VIEW_W, y: Math.random() * VIEW_H, spd: 170 + Math.random() * 60 });
      for (const rd of rs.rainDrops) {
        rd.x -= 38 * DT; rd.y += rd.spd * DT;
        if (rd.y > VIEW_H) { rd.y = -6; rd.x = Math.random() * (VIEW_W + 40); }
      }
    } else rs.rainDrops.length = 0;

    for (let i = rs.particles.length - 1; i >= 0; i--) {
      const pt = rs.particles[i];
      pt.x += pt.vx * DT; pt.y += pt.vy * DT; pt.vz -= 120 * DT;
      pt.z = Math.max(0, pt.z + pt.vz * DT); pt.life -= DT;
      if (pt.life <= 0) rs.particles.splice(i, 1);
    }
    for (let i = rs.casings.length - 1; i >= 0; i--) {
      const c = rs.casings[i];
      c.x += c.vx * DT; c.y += c.vy * DT; c.vz -= 180 * DT; c.z += c.vz * DT;
      if (c.z <= c.floorZ) { c.z = c.floorZ; c.vz = -c.vz * 0.35; c.vx *= 0.55; c.vy *= 0.55; }
      c.life -= DT; if (c.life <= 0) rs.casings.splice(i, 1);
    }
    for (let i = rs.muzzleFlashes.length - 1; i >= 0; i--) {
      rs.muzzleFlashes[i].life -= DT; if (rs.muzzleFlashes[i].life <= 0) rs.muzzleFlashes.splice(i, 1);
    }
    for (let i = rs.shockwaves.length - 1; i >= 0; i--) {
      const sw = rs.shockwaves[i];
      sw.r += 240 * DT; sw.alpha = Math.max(0, 1 - sw.r / sw.maxR);
      if (sw.r >= sw.maxR) rs.shockwaves.splice(i, 1);
    }
    for (let i = rs.beams.length - 1; i >= 0; i--) {
      rs.beams[i].life -= DT; if (rs.beams[i].life <= 0) rs.beams.splice(i, 1);
    }
    for (let i = rs.explosions.length - 1; i >= 0; i--) {
      const ex = rs.explosions[i];
      ex.r += (ex.maxR / ex.maxLife) * DT; ex.life -= DT;
      if (ex.life <= 0) rs.explosions.splice(i, 1);
    }
    for (let i = rs.explosionLights.length - 1; i >= 0; i--) {
      rs.explosionLights[i].life -= DT; if (rs.explosionLights[i].life <= 0) rs.explosionLights.splice(i, 1);
    }
    if (rs.bannerTimer > 0) {
      rs.bannerTimer -= DT;
      if (rs.bannerTimer <= 0) document.getElementById('banner').style.opacity = '0';
    }
  }

  Object.assign(DS, {
    getActiveSlot, isNearOverclock, swapWeaponSlot, triggerReload,
    upgradeActiveWeapon, placeCandle, getLocationTag, triggerPing, triggerSkill,
    emitFxEvent, handleFxEvent, setupMapObjects, spawnBarrelsForWave,
    igniteNearbyFireSources, detonateExplosion, spawnTimedWeaponCrate,
    spawnRareCandlePickup, startNextWave, spawnZombie, spawnBurst, spawnCasing,
    damageZombie, damagePlayer, findAimTarget, hasTargetInManualCone,
    fireActiveWeapon, stepSimulation, updateVisualFX
  });
})();
