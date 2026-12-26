(() => {
  'use strict';

  const DS = window.DS;
  const C = DS.CONST;

  // Pooled particles & floating damage numbers (Zero GC spikes on mobile!)
  const MAX_PARTICLES = 220;
  const MAX_DMGNUMS = 48;
  const particlePool = Array.from({ length: MAX_PARTICLES }, () => ({ active:false, x:0, y:0, z:0, vx:0, vy:0, vz:0, life:0, color:'#fff', size:1 }));
  const dmgNumPool = Array.from({ length: MAX_DMGNUMS }, () => ({ active:false, x:0, y:0, z:0, vy:0, life:0, text:'', color:'#fff' }));

  DS.fx = {
    running:false, paused:false, isTouch:false,
    cam:{ x:370, y:280, z:0 }, shake:0,
    mainRoofAlpha:1, outpostRoofAlpha:1, floorAlphas:[1,0,0],
    particles: particlePool, dmgNums: dmgNumPool,
    casings:[], decals:[], shockwaves:[], muzzleFlashes:[],
    beams:[], explosions:[], explosionLights:[], rainDrops:[],
    bannerTimer:0, mouseActive:false
  };

  function makePlayer(id, name, classId, idx = 0, mapId = 'city') {
    const cls = DS.CLASSES[classId] || DS.CLASSES.assault;
    const pri = DS.WEAPONS[cls.primaryKey];
    const sec = DS.WEAPONS[cls.secondaryKey];
    const base = DS.map.getSpawnBase(mapId);
    const off = [[-16,0],[16,0],[-16,20],[16,20]][idx % 4];
    return {
      id, name:(name || `SOLDIER-${id}`).slice(0, 12), classId:cls.id,
      x:base.x + off[0], y:base.y + off[1], z:0, floor:0, vx:0, vy:0,
      legsAngle:-Math.PI / 2, aimAngle:-Math.PI / 2, upperAngle:-Math.PI / 2,
      leanX:0, leanY:0, stridePhase:0,
      hp:cls.maxHp, maxHp:cls.maxHp, armor:cls.maxArmor, maxArmor:cls.maxArmor,
      slots:[
        { key:pri.key, ammo:pri.magSize, tier:0 },
        { key:sec.key, ammo:sec.magSize, tier:0 }
      ],
      activeSlot:0, coins:0, candles:0,
      nades:3, maxNades:3, nadeRegen:0,
      combo:0, comboTimer:0,
      reloading:false, reloadTimer:0, fireTimer:0, skillCd:0, buffTimer:0,
      hitFlash:0, invuln:0, downed:false, bleedTimer:0, reviveProgress:0, dead:false,
      kills:0, damageDealt:0
    };
  }

  function createInitialState(roster, mapId = 'city') {
    return {
      mapId, tick:0, time:0, wave:1, waveState:'intermission', waveTimer:1.5,
      zombiesToSpawn:0, spawnTimer:0, crateSpawnTimer:8, candleSpawnTimer:12, nextId:10,
      players: roster.map((r, i) => makePlayer(r.id, r.name, r.classId, i, mapId)),
      turrets:[], medStations:[], zombies:[], bullets:[], grenades:[],
      enemyProjectiles:[], acidPools:[], mortars:[], barrels:[], pickups:[],
      coins:[], braziers:[], candles:[], pings:[],
      stats:{ kills:0, damageDealt:0, shotsFired:0 }
    };
  }

  DS.state = createInitialState([{ id:1, name:DS.storage.getCallsign(), classId:'assault' }], 'city');

  function getActiveSlot(p) { return p.slots[p.activeSlot] || p.slots[0]; }
  function lerpAngle(a, b, t) { return a + (((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * t; }

  function spawnBurst(x, y, z, color, count, spd) {
    const cap = DS.settings.gfxMode === 'phone' ? Math.max(2, Math.floor(count * 0.5)) : count;
    let spawned = 0;
    for (let i = 0; i < MAX_PARTICLES && spawned < cap; i++) {
      const pt = particlePool[i];
      if (pt.active) continue;
      const a = Math.random() * Math.PI * 2, sp = (0.3 + Math.random() * 0.7) * spd;
      pt.active = true; pt.x = x; pt.y = y; pt.z = z + 5;
      pt.vx = Math.cos(a) * sp; pt.vy = Math.sin(a) * sp; pt.vz = 18 + Math.random() * 32;
      pt.life = 0.22 + Math.random() * 0.24; pt.color = color; pt.size = Math.random() < 0.4 ? 2 : 1;
      spawned++;
    }
  }

  function spawnDmgNum(x, y, z, text, color = '#ffe07d') {
    if (DS.settings.gfxMode === 'phone') {
      // Keep only critical/coin numbers on Phone 60FPS mode
      if (color === '#ffffff') return;
    }
    for (let i = 0; i < MAX_DMGNUMS; i++) {
      const d = dmgNumPool[i];
      if (d.active) continue;
      d.active = true; d.x = x + (Math.random() - 0.5) * 6; d.y = y; d.z = z + 14;
      d.vy = 20; d.life = 0.55; d.text = text; d.color = color;
      return;
    }
  }

  function spawnCasing(x, y, z, floor, aimAng) {
    if (DS.settings.gfxMode === 'phone' || DS.fx.casings.length >= 40) return;
    const ea = aimAng + Math.PI * 0.55 + (Math.random() - 0.5) * 0.5, s = 28 + Math.random() * 20;
    DS.fx.casings.push({ x, y, z:z + 9, floorZ:floor * C.FLOOR_HEIGHT, vx:Math.cos(ea) * s, vy:Math.sin(ea) * s, vz:28 + Math.random() * 18, life:1.3 });
  }

  function emitFx(ev) {
    handleFx(ev);
    if (DS.net && DS.net.mode === 'host') DS.net.pendingEvents.push(ev);
  }

  function handleFx(ev) {
    if (ev.k === 'sfx') DS.audio.play(ev.t, false);
    else if (ev.k === 'banner') DS.ui.showToast(ev.t);
    else if (ev.k === 'burst') spawnBurst(ev.x, ev.y, ev.z, ev.c, ev.n, ev.s);
    else if (ev.k === 'dmg') spawnDmgNum(ev.x, ev.y, ev.z, ev.t, ev.c);
    else if (ev.k === 'shock') {
      DS.fx.shake = Math.max(DS.fx.shake, 2.8);
      DS.fx.shockwaves.push({ x:ev.x, y:ev.y, z:ev.z, floor:ev.f, r:4, maxR:ev.maxR, alpha:1, color:ev.c });
    } else if (ev.k === 'explosion') {
      DS.audio.play('explosion', false);
      DS.fx.shake = Math.max(DS.fx.shake, ev.shk || 3.4);
      DS.fx.explosions.push({ x:ev.x, y:ev.y, z:ev.z, floor:ev.f, r:4, maxR:ev.maxR, life:0.28, maxLife:0.28 });
      if (DS.fx.explosionLights.length < 10) DS.fx.explosionLights.push({ x:ev.x, y:ev.y, z:ev.z, floor:ev.f, r:ev.maxR * 1.4, life:0.50, maxLife:0.50 });
      spawnBurst(ev.x, ev.y, ev.z, '#ff9838', 12, 85);
      spawnBurst(ev.x, ev.y, ev.z + 4, '#ffe875', 6, 60);
      if (DS.settings.gfxMode !== 'phone' && DS.fx.decals.length < 90) {
        DS.fx.decals.push({ x:ev.x, y:ev.y, z:ev.f * C.FLOOR_HEIGHT, floor:ev.f, r:15, color:'rgba(20,18,18,0.68)' });
      }
    } else if (ev.k === 'beam') {
      DS.fx.beams.push({ x1:ev.x1, y1:ev.y1, z1:ev.z1, x2:ev.x2, y2:ev.y2, z2:ev.z2, life:0.14, maxLife:0.14, color:ev.c });
      DS.fx.shake = Math.max(DS.fx.shake, 2.0);
    } else if (ev.k === 'flash') {
      DS.fx.muzzleFlashes.push({ x:ev.x, y:ev.y, z:ev.z, floor:ev.f, life:0.055, color:ev.c });
    } else if (ev.k === 'end') {
      DS.ui.showEndScreen(ev.victory, ev.players);
    }
  }

  function isNearOverclock(p) {
    const oc = DS.map.getOverclockPos(DS.state.mapId);
    return p && !p.dead && !p.downed && p.floor === oc.floor && Math.hypot(p.x - oc.x, p.y - oc.y) <= 29;
  }

  function swapSlot(p, targetSlot = -1) {
    if (!p || p.dead || p.downed) return;
    const next = targetSlot >= 0 ? targetSlot : (p.activeSlot === 0 ? 1 : 0);
    if (!p.slots[next] || next === p.activeSlot) return;
    p.activeSlot = next; p.reloading = false; p.reloadTimer = 0;
    if (p.id === DS.net.localPlayerId) {
      DS.audio.play('swap', false);
      DS.ui.refreshOverclockIfOpen();
    }
  }

  function triggerReload(p) {
    if (!p || p.dead || p.downed || p.reloading) return;
    const sl = getActiveSlot(p), eff = DS.getEffectiveWeapon(sl, p.classId);
    if (sl.ammo >= eff.magSize) return;
    p.reloading = true; p.reloadTimer = eff.reloadTime;
    DS.audio.play('reload', true);
  }

  // Overclock Upgrade: +DMG, +ROF, +20% Mag Size per tier, AND instant mag refill!
  function upgradeWeapon(p) {
    if (!isNearOverclock(p)) return;
    const sl = getActiveSlot(p), curT = sl.tier || 0;
    if (curT >= 3) return;
    const next = DS.OVERCLOCK_TIERS[curT + 1];
    if (p.coins < next.cost) return;
    p.coins -= next.cost;
    sl.tier = curT + 1;
    const eff = DS.getEffectiveWeapon(sl, p.classId);
    sl.ammo = eff.magSize; // Instant magazine refill!
    p.reloading = false; p.reloadTimer = 0;
    DS.audio.play('overclock', true);
    emitFx({ k:'burst', x:p.x, y:p.y, z:p.z + 6, c:next.tracer, n:14, s:50 });
    emitFx({ k:'dmg', x:p.x, y:p.y, z:p.z + 6, t:`T${sl.tier} MAX MAG ${eff.magSize}!`, c:next.tracer });
    if (p.id === DS.net.localPlayerId) DS.ui.refreshOverclockIfOpen();
  }

  function placeCandle(p) {
    if (!p || p.dead || p.downed || p.candles <= 0 || DS.state.mapId !== 'bunker') return;
    p.candles--;
    DS.state.candles.push({ id:DS.state.nextId++, x:p.x, y:p.y, floor:p.floor, lit:false, litTimer:0 });
    DS.audio.play('swap', true);
  }

  function getLocTag(p) {
    if (isNearOverclock(p)) return 'OVERCLOCK STATION!';
    if (DS.state.mapId === 'bunker') return (p.x >= 300 && p.x <= 500 && p.y >= 175 && p.y <= 365) ? 'CENTRAL HUB' : (p.y < 200 ? 'NORTH CORRIDOR' : p.y > 340 ? 'SOUTH CORRIDOR' : p.x < 300 ? 'WEST WING' : 'EAST WING');
    if (DS.state.mapId === 'outpost') return p.floor === 1 ? 'WATCHTOWER 2F' : 'PERIMETER';
    if (p.floor === 1 && p.x >= DS.map.SKYBRIDGE.x && p.x <= DS.map.SKYBRIDGE.x + DS.map.SKYBRIDGE.w && p.y > 222 && p.y < 348) return 'SKYBRIDGE';
    return p.y > 340 ? `OUTPOST ${p.floor + 1}F` : `${p.floor + 1}F`;
  }

  function triggerPing(p) {
    if (!p || p.dead) return;
    const loc = getLocTag(p);
    DS.state.pings = DS.state.pings.filter(pg => pg.ownerId !== p.id);
    DS.state.pings.push({ id:DS.state.nextId++, ownerId:p.id, name:p.name, x:p.x, y:p.y, z:p.z, floor:p.floor, loc, ttl:4.5 });
    DS.audio.play('ping', true);
  }

  function throwGrenade(p) {
    if (!p || p.dead || p.downed || p.nades <= 0) return;
    p.nades--;
    const spd = 195;
    DS.state.grenades.push({
      id:DS.state.nextId++, ownerId:p.id,
      x:p.x + Math.cos(p.upperAngle) * 8, y:p.y + Math.sin(p.upperAngle) * 8,
      z:p.z + 10, floor:p.floor,
      vx:Math.cos(p.upperAngle) * spd, vy:Math.sin(p.upperAngle) * spd, vz:110, fuse:1.05
    });
    DS.audio.play('swap', true);
  }

  function triggerSkill(p) {
    if (!p || p.dead || p.downed || p.skillCd > 0) return;
    const cls = DS.CLASSES[p.classId];
    p.skillCd = cls.skillCooldown;
    DS.audio.play('skill', true);

    if (p.classId === 'assault') {
      if (DS.state.turrets.filter(t => t.ownerId === p.id).length >= 2) {
        const idx = DS.state.turrets.findIndex(t => t.ownerId === p.id);
        if (idx >= 0) DS.state.turrets.splice(idx, 1);
      }
      const t = { id:DS.state.nextId++, ownerId:p.id, x:p.x + Math.cos(p.upperAngle) * 14, y:p.y + Math.sin(p.upperAngle) * 14, z:p.z, floor:p.floor, angle:p.upperAngle, hp:130, maxHp:130, fireTimer:0.22, hitFlash:0 };
      DS.map.resolveCollisions(t, 7, DS.state);
      DS.state.turrets.push(t);
      emitFx({ k:'burst', x:t.x, y:t.y, z:t.z, c:'#f29b29', n:10, s:45 });
    } else if (p.classId === 'heavy') {
      p.buffTimer = 6.0;
      emitFx({ k:'shock', x:p.x, y:p.y, z:p.z, f:p.floor, maxR:66, c:'#48c9ff' });
      for (const z of DS.state.zombies) {
        if (z.floor !== p.floor) continue;
        const dx = z.x - p.x, dy = z.y - p.y, d = Math.hypot(dx, dy);
        if (d < 66) {
          const push = (1 - d / 66) * 58 + 18, a = Math.atan2(dy, dx);
          z.vx += Math.cos(a) * push * 3.5; z.vy += Math.sin(a) * push * 3.5;
          damageZombie(z, 36, Math.cos(a) * 40, Math.sin(a) * 40, true, false, p);
        }
      }
    } else if (p.classId === 'medic') {
      DS.state.medStations.push({ id:DS.state.nextId++, ownerId:p.id, x:p.x, y:p.y, z:p.z, floor:p.floor, radius:54, timer:8.5, pulse:0 });
      emitFx({ k:'burst', x:p.x, y:p.y, z:p.z, c:'#34c768', n:12, s:36 });
    } else if (p.classId === 'recon') {
      p.buffTimer = 6.0;
      emitFx({ k:'shock', x:p.x, y:p.y, z:p.z, f:p.floor, maxR:52, c:'#38d2ff' });
    }
  }

  function setupMapObjects(mapId) {
    DS.state.braziers = []; DS.state.candles = []; DS.state.barrels = []; DS.state.coins = []; DS.state.pings = []; DS.state.grenades = [];
    if (mapId === 'bunker') {
      for (const b of [{x:285,y:270},{x:515,y:270},{x:400,y:160},{x:400,y:380},{x:160,y:270}]) {
        DS.state.braziers.push({ id:DS.state.nextId++, x:b.x, y:b.y, floor:0, litTimer:0 });
      }
      DS.state.pickups.push({ id:DS.state.nextId++, type:'weapon_crate', weaponKey:'flamethrower', x:345, y:270, z:0, floor:0, bob:0, ttl:120, maxTtl:120 });
    } else if (mapId === 'outpost') {
      // Pre-lit breach fire barrels on Overgrown Outpost for gritty vibe
      for (const b of [{x:132,y:230},{x:668,y:310},{x:365,y:88},{x:435,y:452}]) {
        DS.state.braziers.push({ id:DS.state.nextId++, x:b.x, y:b.y, floor:0, litTimer:999 });
      }
    }
    spawnBarrels();
  }

  function spawnBarrels() {
    if (DS.state.barrels.length >= 6) return;
    for (const s of DS.map.getBarrelSpots(DS.state.mapId)) {
      if (!DS.state.barrels.some(b => !b.dead && !b.exploded && Math.hypot(b.x - s.x, b.y - s.y) < 18)) {
        DS.state.barrels.push({ id:DS.state.nextId++, x:s.x, y:s.y, z:s.floor * C.FLOOR_HEIGHT, floor:s.floor, hp:20, dead:false, exploded:false });
      }
    }
  }

  function igniteNearby(x, y, floor, rad) {
    for (const bz of DS.state.braziers) {
      if (bz.floor === floor && Math.hypot(bz.x - x, bz.y - y) <= rad) {
        if (bz.litTimer <= 0) emitFx({ k:'burst', x:bz.x, y:bz.y, z:6, c:'#ff9838', n:10, s:42 });
        bz.litTimer = Math.max(bz.litTimer, 60.0);
      }
    }
    for (const cd of DS.state.candles) {
      if (!cd.lit && cd.floor === floor && Math.hypot(cd.x - x, cd.y - y) <= rad) {
        cd.lit = true; cd.litTimer = 60.0;
        emitFx({ k:'burst', x:cd.x, y:cd.y, z:4, c:'#ffd466', n:8, s:32 });
      }
    }
  }

  // Safe barrel chain explosion guard: mark exploded BEFORE AoE damage!
  function detonateExplosion(x, y, z, floor, rad, maxDmg, isBarrel = false, attacker = null) {
    emitFx({ k:'explosion', x, y, z, f:floor, maxR:rad, shk:isBarrel ? 3.8 : 3.2 });
    igniteNearby(x, y, floor, rad * 0.85);
    for (const zo of DS.state.zombies) {
      if (zo.floor !== floor || zo.hp <= 0) continue;
      const dx = zo.x - x, dy = zo.y - y, d = Math.hypot(dx, dy);
      if (d <= rad) {
        const falloff = 1 - (d / rad) * 0.55, a = Math.atan2(dy, dx);
        damageZombie(zo, maxDmg * falloff, Math.cos(a) * 75, Math.sin(a) * 75, true, true, attacker);
        if (isBarrel) zo.burnTimer = Math.max(zo.burnTimer, 2.5);
      }
    }
    for (const br of DS.state.barrels) {
      if (br.exploded || br.dead || br.floor !== floor) continue;
      if (Math.hypot(br.x - x, br.y - y) <= rad * 0.85) {
        br.exploded = true; br.dead = true;
        detonateExplosion(br.x, br.y, br.z, br.floor, 58, 140, true, attacker);
      }
    }
  }

  function spawnCrate() {
    const spots = DS.map.getCrateSpots(DS.state.mapId);
    const sp = spots[Math.floor(Math.random() * spots.length)];
    const wk = DS.CRATE_WEAPONS[Math.floor(Math.random() * DS.CRATE_WEAPONS.length)];
    DS.state.pickups.push({ id:DS.state.nextId++, type:'weapon_crate', weaponKey:wk, x:sp.x, y:sp.y, z:sp.floor * C.FLOOR_HEIGHT, floor:sp.floor, bob:0, ttl:60, maxTtl:60 });
    emitFx({ k:'banner', t:`${DS.WEAPONS[wk].short} CRATE (${sp.floor + 1}F — 60s)` });
  }

  function spawnCandlePickup() {
    if (DS.state.mapId !== 'bunker') return;
    if (DS.state.pickups.filter(pk => pk.type === 'candle').length >= 2) return;
    const corners = [{x:95,y:95},{x:705,y:95},{x:95,y:445},{x:705,y:445},{x:210,y:160},{x:590,y:380}];
    const sp = corners[Math.floor(Math.random() * corners.length)];
    DS.state.pickups.push({ id:DS.state.nextId++, type:'candle', x:sp.x, y:sp.y, z:0, floor:0, bob:0, ttl:90, maxTtl:90 });
  }

  function startNextWave() {
    const w = DS.state.wave, pc = DS.state.players.length;
    DS.state.waveState = 'active';
    DS.state.zombiesToSpawn = 7 + Math.floor(w * 3.3) + (pc - 1) * 4;
    DS.state.spawnTimer = 0.4;
    spawnBarrels();
    DS.storage.saveBestWave(w);

    for (const pl of DS.state.players) {
      if (pl.dead) {
        const b = DS.map.getSpawnBase(DS.state.mapId);
        pl.dead = false; pl.downed = false; pl.hp = Math.round(pl.maxHp * 0.6); pl.armor = Math.round(pl.maxArmor * 0.5);
        pl.x = b.x; pl.y = b.y; pl.floor = 0; pl.z = 0;
      }
    }
    if (DS.BOSS_INFO[w]) {
      spawnZombie(DS.BOSS_INFO[w].type);
      DS.audio.play('boss', true);
      emitFx({ k:'banner', t:`WAVE ${w} — ${DS.BOSS_INFO[w].name}!` });
    } else if (DS.state.mapId === 'city' && w === 11) {
      emitFx({ k:'banner', t:'WAVE 11 — NIGHT RAINSTORM!' });
    } else {
      emitFx({ k:'banner', t:`WAVE ${w} / ${C.MAX_WAVES} INCOMING` });
    }
  }

  function spawnZombie(forcedType = null, ax = null, ay = null, af = 0) {
    const w = DS.state.wave, pc = DS.state.players.length;
    const coopScale = 1 + (pc - 1) * 0.5;
    const spPts = DS.map.getZombieSpawns(DS.state.mapId);
    const sp = ax !== null ? { x:ax, y:ay } : spPts[Math.floor(Math.random() * spPts.length)];

    let type = forcedType;
    if (!type) {
      const r = Math.random();
      const tp = w >= 3 ? Math.min(0.20, 0.05 + (w - 3) * 0.014) : 0;
      const spP = w >= 3 ? Math.min(0.20, 0.08 + (w - 3) * 0.012) : 0;
      const rp = w >= 2 ? Math.min(0.32, 0.14 + (w - 2) * 0.014) : 0;
      type = r < tp ? 'tank' : r < tp + spP ? 'spitter' : r < tp + spP + rp ? 'runner' : 'walker';
    }

    const scale = (1 + (w - 1) * 0.12) * coopScale;
    let hp, spd, dmg, rad, ar;
    const bossDef = Object.values(DS.BOSS_INFO).find(b => b.type === type);
    if (bossDef) {
      hp = Math.round(bossDef.hp * coopScale);
      spd = bossDef.speed; dmg = bossDef.dmg; rad = bossDef.rad; ar = bossDef.ar;
    } else if (type === 'tank') {
      hp = Math.round(230 * scale); spd = 27 + Math.min(10, w * 0.6); dmg = 22; rad = 7.5; ar = 14;
    } else if (type === 'runner') {
      hp = Math.round(38 * scale); spd = 56 + Math.min(16, w * 1.0); dmg = 10; rad = 5; ar = 10;
    } else if (type === 'spitter') {
      hp = Math.round(48 * scale); spd = 36 + Math.min(10, w * 0.6); dmg = 11; rad = 5.5; ar = 11;
    } else {
      hp = Math.round(56 * scale); spd = 37 + Math.random() * 9 + Math.min(12, w * 0.7); dmg = 12; rad = 5.5; ar = 11;
    }

    DS.state.zombies.push({
      id:DS.state.nextId++, type, x:sp.x + (Math.random() - 0.5) * 14, y:sp.y + (Math.random() - 0.5) * 14,
      z:af * C.FLOOR_HEIGHT, floor:af, vx:0, vy:0, radius:rad, angle:0, upperAngle:0, stridePhase:Math.random() * 6,
      hp, maxHp:hp, speed:spd, damage:dmg, attackRange:ar,
      state:'chase', stateTimer:0, abilityCd:2.4 + Math.random() * 1.5, abilityPhase:0,
      enraged:false, burnTimer:0, burnTick:0, slowTimer:0, hitFlash:0,
      stuckCount:0, slideSign:(Math.random() < 0.5 ? 1 : -1), lungeDirX:0, lungeDirY:0
    });
  }

  function damageZombie(z, dmg, kx, ky, isAP = false, isExplosive = false, attacker = null) {
    const isBoss = z.type.startsWith('boss_');
    let mult = 1.0;
    if ((z.type === 'tank' || isBoss) && isAP) mult *= 1.65;
    if (isBoss && isExplosive) mult *= 0.50; // 50% explosive resistance on bosses!
    const finalDmg = Math.max(1, dmg * mult);
    z.hp -= finalDmg; z.hitFlash = 0.085;
    DS.state.stats.damageDealt += Math.round(finalDmg);
    if (attacker) attacker.damageDealt += Math.round(finalDmg);

    // Enraged Phase at 50% HP for Bosses!
    if (isBoss && !z.enraged && z.hp > 0 && z.hp <= z.maxHp * 0.5) {
      z.enraged = true;
      z.speed = Math.round(z.speed * 1.35);
      z.abilityCd = 0.6;
      const bDef = Object.values(DS.BOSS_INFO).find(b => b.type === z.type);
      DS.audio.play('enrage', true);
      emitFx({ k:'shock', x:z.x, y:z.y, z:z.z, f:z.floor, maxR:75, c:'#ff3838' });
      emitFx({ k:'banner', t:`⚠ ${bDef ? bDef.name : 'BOSS'} ENRAGED!` });
      if (DS.state.zombies.length < 48) {
        spawnZombie('runner', z.x - 14, z.y + 8, z.floor);
        spawnZombie('runner', z.x + 14, z.y + 8, z.floor);
      }
    }

    const kbResist = isBoss ? 0.08 : z.type === 'tank' ? 0.35 : 1.0;
    z.vx += kx * kbResist; z.vy += ky * kbResist;
    emitFx({ k:'burst', x:z.x, y:z.y, z:z.z, c:z.type === 'spitter' ? '#70e866' : '#b83238', n:3, s:36 });
    emitFx({ k:'dmg', x:z.x, y:z.y, z:z.z, t:String(Math.round(finalDmg)), c:isAP ? '#48e5ff' : '#ffffff' });
    DS.audio.play('hit', true);

    if (z.hp <= 0) {
      DS.state.stats.kills++;
      if (attacker) {
        attacker.kills++;
        attacker.combo = Math.min(10, (attacker.combo || 0) + 1);
        attacker.comboTimer = 3.5;
      }
      emitFx({ k:'burst', x:z.x, y:z.y, z:z.z, c:'#8e2428', n:isBoss ? 22 : 8, s:58 });
      // Coin drop rules: 25%/$10 normals, 100%/$40 Tank, 100%/$200 Boss, 25s lifetime, max 30 active
      const dropChance = (isBoss || z.type === 'tank') ? 1.0 : DS.COIN_RULES.normalChance;
      if (Math.random() < dropChance) {
        const val = isBoss ? DS.COIN_RULES.bossValue : z.type === 'tank' ? DS.COIN_RULES.tankValue : DS.COIN_RULES.normalValue;
        while (DS.state.coins.length >= DS.COIN_RULES.maxActive) DS.state.coins.shift();
        DS.state.coins.push({ id:DS.state.nextId++, x:z.x, y:z.y, z:z.floor * C.FLOOR_HEIGHT, floor:z.floor, val, bob:Math.random() * 6, ttl:DS.COIN_RULES.lifetime });
      }
      if ((z.type === 'tank' || isBoss) && Math.random() < (isBoss ? 1.0 : 0.45)) {
        DS.state.pickups.push({ id:DS.state.nextId++, type:'medkit', x:z.x, y:z.y, z:z.floor * C.FLOOR_HEIGHT, floor:z.floor, bob:0, ttl:45, maxTtl:45 });
      }
    }
  }

  function damagePlayer(p, dmg, sx, sy) {
    if (p.dead || p.downed || p.invuln > 0) return;
    p.hitFlash = 0.14; p.invuln = 0.25;
    if (p.armor > 0) {
      const absorb = Math.min(p.armor, dmg * 0.6);
      p.armor = Math.max(0, p.armor - absorb);
      p.hp = Math.max(0, p.hp - (dmg - absorb));
    } else {
      p.hp = Math.max(0, p.hp - dmg);
    }
    const a = Math.atan2(p.y - sy, p.x - sx);
    p.vx += Math.cos(a) * 55; p.vy += Math.sin(a) * 55;
    DS.audio.play('hurt', true);
    if (p.hp <= 0) {
      if (DS.state.players.length > 1) {
        p.downed = true; p.bleedTimer = 15; p.reviveProgress = 0;
        emitFx({ k:'banner', t:`${p.name} IS DOWN! REVIVE (15s)` });
      } else {
        p.dead = true;
        emitFx({ k:'end', victory:false, players:DS.state.players });
      }
    }
  }

  function findAimTarget(p, maxR = 210) {
    let best = null, bd = maxR;
    for (const z of DS.state.zombies) {
      if (z.floor !== p.floor || z.hp <= 0) continue;
      const d = Math.hypot(z.x - p.x, z.y - p.y);
      if (d < bd && DS.map.hasLOS(p.x, p.y, z.x, z.y, p.floor)) { bd = d; best = z; }
    }
    if (best) return { target:best, targetZ:p.z + 8 };
    if (DS.state.mapId === 'city' && p.floor > 0) {
      bd = maxR;
      for (const z of DS.state.zombies) {
        if (z.floor !== 0 || z.hp <= 0) continue;
        if (DS.map.isOnSlab(z.x, z.y, 1, 'city') && !(z.x >= DS.map.SKYBRIDGE.x && z.x <= DS.map.SKYBRIDGE.x + DS.map.SKYBRIDGE.w)) continue;
        const d = Math.hypot(z.x - p.x, z.y - p.y);
        if (d < bd && DS.map.hasLOS(p.x, p.y, z.x, z.y, p.floor)) { bd = d; best = z; }
      }
      if (best) return { target:best, targetZ:6 };
    }
    bd = maxR;
    for (const z of DS.state.zombies) {
      if (z.floor !== p.floor || z.hp <= 0) continue;
      const d = Math.hypot(z.x - p.x, z.y - p.y);
      if (d < bd) { bd = d; best = z; }
    }
    return best ? { target:best, targetZ:p.z + 8 } : null;
  }

  function hasTargetInCone(p, ang, maxR = 205) {
    for (const z of DS.state.zombies) {
      if (z.hp <= 0) continue;
      if (z.floor !== p.floor && !(DS.state.mapId === 'city' && p.floor > 0 && z.floor === 0)) continue;
      if (Math.hypot(z.x - p.x, z.y - p.y) > maxR) continue;
      const diff = Math.abs(((Math.atan2(z.y - p.y, z.x - p.x) - ang + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (diff < 0.30 && DS.map.hasLOS(p.x, p.y, z.x, z.y, p.floor)) return true;
    }
    return false;
  }

  function fireActiveWeapon(p, aimCtx) {
    const sl = getActiveSlot(p), eff = DS.getEffectiveWeapon(sl, p.classId), wep = eff.base;
    const isHeavyBuff = (p.classId === 'heavy' && p.buffTimer > 0);
    const isReconBuff = (p.classId === 'recon' && p.buffTimer > 0);
    const dmg = eff.damage * (isReconBuff ? 1.45 : 1.0);
    const isAP = isHeavyBuff || isReconBuff;
    const tCol = eff.tier > 0 ? eff.tracer : (isAP ? '#48c9ff' : wep.color);

    sl.ammo--; p.fireTimer = eff.fireRate; DS.state.stats.shotsFired++;
    const mx = p.x + Math.cos(p.upperAngle) * 10, my = p.y + Math.sin(p.upperAngle) * 10, mz = p.z + 9;
    let vz = 0;
    if (DS.state.mapId === 'city' && p.floor > 0 && aimCtx.targetZ < p.z) {
      vz = (aimCtx.targetZ - mz) / (Math.max(24, Math.hypot(aimCtx.tx - mx, aimCtx.ty - my)) / wep.speed);
    }

    if (wep.kind === 'rail') {
      const len = 285, dx = Math.cos(p.upperAngle), dy = Math.sin(p.upperAngle);
      let ex = mx + dx * len, ey = my + dy * len, ez = Math.max(5, mz + (vz < 0 ? (vz / wep.speed) * len : 0));
      const hits = []; let cf = p.floor;
      for (let d = 6; d <= len; d += 6) {
        const sx = mx + dx * d, sy = my + dy * d, sz = Math.max(5, mz + (vz < 0 ? (vz / wep.speed) * d : 0));
        if (DS.state.mapId === 'city' && cf > 0 && !DS.map.isOnSlab(sx, sy, cf, 'city') && (vz < 0 || sz <= 14)) cf = 0;
        let stop = false;
        for (const w of DS.map.walls[cf] || []) {
          if (DS.map.isPassThroughWall(w.kind)) continue;
          if (sx >= w.x && sx <= w.x + w.w && sy >= w.y && sy <= w.y + w.h) { stop = true; break; }
        }
        if (stop) { ex = sx; ey = sy; ez = sz; emitFx({ k:'burst', x:sx, y:sy, z:sz, c:tCol, n:5, s:40 }); break; }
        for (const br of DS.state.barrels) if (!br.exploded && !br.dead && br.floor === cf && Math.hypot(sx - br.x, sy - br.y) < 7) { br.exploded = true; br.dead = true; detonateExplosion(br.x, br.y, br.z, br.floor, 58, 140, true, p); }
        for (const z of DS.state.zombies) if (z.floor === cf && z.hp > 0 && !hits.includes(z.id) && Math.hypot(sx - z.x, sy - z.y) <= z.radius + 4) { hits.push(z.id); damageZombie(z, dmg, dx * wep.knockback, dy * wep.knockback, true, false, p); }
      }
      emitFx({ k:'beam', x1:mx, y1:my, z1:mz, x2:ex, y2:ey, z2:ez, c:tCol });
      DS.audio.play(wep.sfx, true);
    } else {
      for (let i = 0; i < wep.pellets; i++) {
        const ang = p.upperAngle + (Math.random() - 0.5) * (isReconBuff ? wep.spread * 0.35 : wep.spread);
        DS.state.bullets.push({
          id:DS.state.nextId++, ownerId:p.id, kind:wep.kind, tier:eff.tier,
          x:mx, y:my, z:mz, prevX:mx, prevY:my, prevZ:mz,
          startFloor:p.floor, floor:p.floor, onStreet:p.floor === 0,
          vx:Math.cos(ang) * wep.speed, vy:Math.sin(ang) * wep.speed, vz,
          dmg, color:tCol, pierce:(wep.kind === 'flame' || wep.kind === 'cryo') ? 6 : (isAP ? 4 : 1),
          kb:wep.knockback, bounces:wep.kind === 'grenade' ? 1 : 0,
          life:(wep.kind === 'flame' || wep.kind === 'cryo') ? 0.52 : wep.kind === 'grenade' ? 0.65 : 1.15,
          maxLife:(wep.kind === 'flame' || wep.kind === 'cryo') ? 0.52 : wep.kind === 'grenade' ? 0.65 : 1.15,
          hitIds:[]
        });
      }
      if (wep.kind === 'bullet' && p.id === DS.net.localPlayerId) spawnCasing(p.x, p.y, p.z, p.floor, p.upperAngle);
      DS.audio.play(wep.sfx, true);
    }
    emitFx({ k:'flash', x:mx, y:my, z:mz, f:p.floor, c:tCol });
    if (sl.ammo === 0) triggerReload(p);
  }

  function step() {
    const S = DS.state, DT = C.DT;
    S.tick++; S.time += DT;
    if (S.tick % 10 === 1) DS.map.rebuildFlowField(S.players);

    if (S.waveState === 'intermission') {
      S.waveTimer -= DT;
      if (S.waveTimer <= 0) startNextWave();
    } else {
      if (S.zombiesToSpawn > 0) {
        S.spawnTimer -= DT;
        if (S.spawnTimer <= 0) { spawnZombie(); S.zombiesToSpawn--; S.spawnTimer = Math.max(0.26, 1.08 - S.wave * 0.04); }
      } else if (S.zombies.length === 0) {
        if (S.wave >= C.MAX_WAVES) { emitFx({ k:'end', victory:true, players:S.players }); DS.fx.running = false; return; }
        S.wave++; S.waveState = 'intermission'; S.waveTimer = 3.2;
        emitFx({ k:'banner', t:`WAVE ${S.wave - 1} CLEARED!` });
      }
    }

    S.crateSpawnTimer -= DT;
    if (S.crateSpawnTimer <= 0) {
      if (S.pickups.filter(pk => pk.type === 'weapon_crate').length < 3) spawnCrate();
      S.crateSpawnTimer = 25 + Math.random() * 10;
    }
    if (S.mapId === 'bunker') {
      S.candleSpawnTimer -= DT;
      if (S.candleSpawnTimer <= 0) { spawnCandlePickup(); S.candleSpawnTimer = 28 + Math.random() * 12; }
    }

    if (DS.net.mode === 'host') DS.net.pruneTimedOutClients();

    for (const bz of S.braziers) if (bz.litTimer > 0 && bz.litTimer < 500) bz.litTimer = Math.max(0, bz.litTimer - DT);
    for (let i = S.candles.length - 1; i >= 0; i--) { if (S.candles[i].lit) { S.candles[i].litTimer -= DT; if (S.candles[i].litTimer <= 0) S.candles.splice(i, 1); } }
    for (let i = S.pings.length - 1; i >= 0; i--) { S.pings[i].ttl -= DT; if (S.pings[i].ttl <= 0) S.pings.splice(i, 1); }

    let anyAlive = false;
    for (const p of S.players) {
      if (p.dead) continue;
      if (p.downed) {
        p.bleedTimer -= DT;
        const reviver = S.players.some(m => m.id !== p.id && !m.dead && !m.downed && m.floor === p.floor && Math.hypot(m.x - p.x, m.y - p.y) <= 26);
        if (reviver) {
          p.reviveProgress += DT / 2.2;
          if (p.reviveProgress >= 1) {
            p.downed = false; p.bleedTimer = 0; p.reviveProgress = 0; p.hp = Math.round(p.maxHp * 0.5); p.invuln = 1.5;
            DS.audio.play('revive', true);
            emitFx({ k:'burst', x:p.x, y:p.y, z:p.z, c:'#34c768', n:12, s:40 });
            emitFx({ k:'banner', t:`${p.name} REVIVED!` });
          }
        } else {
          p.reviveProgress = Math.max(0, p.reviveProgress - DT * 0.4);
          if (p.bleedTimer <= 0) { p.dead = true; p.downed = false; emitFx({ k:'banner', t:`${p.name} BLED OUT!` }); }
        }
        continue;
      }

      anyAlive = true;
      const cls = DS.CLASSES[p.classId], pin = DS.ui.getPlayerInput(p);
      const spd = cls.speed * (p.classId === 'recon' && p.buffTimer > 0 ? 1.25 : 1.0);
      p.vx = p.vx * 0.72 + pin.mx * spd * 0.28;
      p.vy = p.vy * 0.72 + pin.my * spd * 0.28;
      p.x += p.vx * DT; p.y += p.vy * DT;
      DS.map.resolveCollisions(p, 5.5, S);

      const sp = Math.hypot(p.vx, p.vy);
      if (sp > 8) { p.legsAngle = lerpAngle(p.legsAngle, Math.atan2(p.vy, p.vx), 0.36); p.stridePhase += (sp / 55) * 0.24; }
      else { p.legsAngle = lerpAngle(p.legsAngle, p.upperAngle, 0.14); p.stridePhase = 0; }
      p.leanX = p.leanX * 0.8 + (p.vx / spd) * 1.1 * 0.2;
      p.leanY = p.leanY * 0.8 + (p.vy / spd) * 0.7 * 0.2;
      p.aimAngle = pin.aimAngle; p.upperAngle = lerpAngle(p.upperAngle, p.aimAngle, 0.28);

      // Regenerating Frag Grenades (1 every 18s up to 3)
      if (p.nades < p.maxNades) {
        p.nadeRegen += DT / 18;
        if (p.nadeRegen >= 1) { p.nadeRegen = 0; p.nades++; }
      } else p.nadeRegen = 0;

      if (p.comboTimer > 0) { p.comboTimer -= DT; if (p.comboTimer <= 0) p.combo = 0; }

      let inMed = false;
      for (const ms of S.medStations) if (ms.floor === p.floor && Math.hypot(p.x - ms.x, p.y - ms.y) <= ms.radius) { inMed = true; p.hp = Math.min(p.maxHp, p.hp + 16 * DT); p.armor = Math.min(p.maxArmor, p.armor + 6 * DT); }
      if (p.skillCd > 0) p.skillCd = Math.max(0, p.skillCd - DT);
      if (p.buffTimer > 0) p.buffTimer = Math.max(0, p.buffTimer - DT);
      if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - DT);
      if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - DT);
      if (p.fireTimer > 0) p.fireTimer = Math.max(0, p.fireTimer - DT);

      const sl = getActiveSlot(p), eff = DS.getEffectiveWeapon(sl, p.classId);
      if (p.reloading) { p.reloadTimer -= DT * (inMed ? 2 : 1); if (p.reloadTimer <= 0) { p.reloading = false; sl.ammo = eff.magSize; } }
      if (pin.firing && !p.reloading && p.fireTimer <= 0) { if (sl.ammo > 0) fireActiveWeapon(p, pin); else triggerReload(p); }
    }
    if (!anyAlive && S.players.length > 0) { emitFx({ k:'end', victory:false, players:S.players }); DS.fx.running = false; return; }

    // Coins magnetize + shared payout to ALL players
    for (let i = S.coins.length - 1; i >= 0; i--) {
      const cn = S.coins[i]; cn.bob += DT * 6; cn.ttl -= DT;
      if (cn.ttl <= 0) { S.coins.splice(i, 1); continue; }
      let nearPl = null, nd = DS.COIN_RULES.magnetRadius;
      for (const pl of S.players) { if (pl.dead || pl.downed || pl.floor !== cn.floor) continue; const d = Math.hypot(pl.x - cn.x, pl.y - cn.y); if (d < nd) { nd = d; nearPl = pl; } }
      if (nearPl) {
        const a = Math.atan2(nearPl.y - cn.y, nearPl.x - cn.x);
        cn.x += Math.cos(a) * 120 * DT; cn.y += Math.sin(a) * 120 * DT;
        if (nd < 11) {
          for (const allP of S.players) allP.coins += cn.val;
          DS.audio.play('coin', true);
          emitFx({ k:'dmg', x:cn.x, y:cn.y, z:cn.z, t:`+$${cn.val}`, c:'#ffd447' });
          S.coins.splice(i, 1);
        }
      }
    }

    // Grenades
    for (let i = S.grenades.length - 1; i >= 0; i--) {
      const g = S.grenades[i];
      g.x += g.vx * DT; g.y += g.vy * DT; g.vx *= 0.96; g.vy *= 0.96;
      g.vz -= 290 * DT; g.z += g.vz * DT;
      const baseZ = g.floor * C.FLOOR_HEIGHT + 2;
      if (g.z <= baseZ) { g.z = baseZ; g.vz = Math.abs(g.vz) * 0.35; g.vx *= 0.72; g.vy *= 0.72; }
      g.fuse -= DT;
      if (g.fuse <= 0) {
        const ow = S.players.find(pl => pl.id === g.ownerId) || null;
        detonateExplosion(g.x, g.y, g.z, g.floor, 64, 175, false, ow);
        S.grenades.splice(i, 1);
      }
    }

    // Turrets
    for (let i = S.turrets.length - 1; i >= 0; i--) {
      const t = S.turrets[i];
      if (t.hitFlash > 0) t.hitFlash = Math.max(0, t.hitFlash - DT);
      if (t.fireTimer > 0) t.fireTimer = Math.max(0, t.fireTimer - DT);
      let tgt = null, bd = 185;
      for (const z of S.zombies) { if (z.floor !== t.floor || z.hp <= 0) continue; const d = Math.hypot(z.x - t.x, z.y - t.y); if (d < bd && DS.map.hasLOS(t.x, t.y, z.x, z.y, t.floor)) { bd = d; tgt = z; } }
      if (tgt) {
        const want = Math.atan2(tgt.y - t.y, tgt.x - t.x); t.angle = lerpAngle(t.angle, want, 0.18);
        if (Math.abs(((want - t.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.3 && t.fireTimer <= 0) {
          t.fireTimer = 0.15;
          const m2x = t.x + Math.cos(t.angle) * 9, m2y = t.y + Math.sin(t.angle) * 9;
          S.bullets.push({ id:S.nextId++, ownerId:t.ownerId, kind:'bullet', tier:0, x:m2x, y:m2y, z:t.z + 8, prevX:m2x, prevY:m2y, prevZ:t.z + 8, startFloor:t.floor, floor:t.floor, onStreet:t.floor === 0, vx:Math.cos(t.angle) * 345, vy:Math.sin(t.angle) * 345, vz:0, dmg:16, color:'#a6ff78', pierce:1, kb:14, bounces:0, life:1, maxLife:1, hitIds:[] });
          emitFx({ k:'flash', x:m2x, y:m2y, z:t.z + 8, f:t.floor, c:'#c4ff9e' });
          DS.audio.play('turret', true);
        }
      }
      if (t.hp <= 0) { emitFx({ k:'burst', x:t.x, y:t.y, z:t.z, c:'#f29b29', n:12, s:55 }); S.turrets.splice(i, 1); }
    }

    for (let i = S.medStations.length - 1; i >= 0; i--) { const ms = S.medStations[i]; ms.timer -= DT; ms.pulse = (ms.pulse + DT * 1.4) % 1; if (ms.timer <= 0) S.medStations.splice(i, 1); }
    for (let i = S.acidPools.length - 1; i >= 0; i--) {
      const ap = S.acidPools[i]; ap.timer -= DT; ap.tick += DT;
      if (ap.tick >= 0.35) { ap.tick = 0; for (const pl of S.players) if (!pl.dead && !pl.downed && pl.floor === ap.floor && Math.hypot(pl.x - ap.x, pl.y - ap.y) <= ap.radius) damagePlayer(pl, 8, ap.x, ap.y); }
      if (ap.timer <= 0) S.acidPools.splice(i, 1);
    }
    for (let i = S.mortars.length - 1; i >= 0; i--) {
      const m = S.mortars[i]; m.timer -= DT;
      if (m.timer <= 0) {
        emitFx({ k:'explosion', x:m.x, y:m.y, z:m.floor * C.FLOOR_HEIGHT, f:m.floor, maxR:m.radius, shk:3.0 });
        for (const pl of S.players) if (!pl.dead && !pl.downed && pl.floor === m.floor && Math.hypot(pl.x - m.x, pl.y - m.y) <= m.radius) damagePlayer(pl, 28, m.x, m.y);
        for (const t of S.turrets) if (t.floor === m.floor && Math.hypot(t.x - m.x, t.y - m.y) <= m.radius) { t.hp -= 35; t.hitFlash = 0.15; }
        S.mortars.splice(i, 1);
      }
    }

    // Bullets
    for (let i = S.bullets.length - 1; i >= 0; i--) {
      const b = S.bullets[i]; b.prevX = b.x; b.prevY = b.y; b.prevZ = b.z;
      b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT; b.life -= DT;
      if (b.kind === 'grenade') { b.vx *= 0.985; b.vy *= 0.985; }
      if (b.kind === 'flame') igniteNearby(b.x, b.y, b.floor, 14);
      if (S.mapId === 'city' && !b.onStreet && b.startFloor > 0 && !DS.map.isOnSlab(b.x, b.y, b.startFloor, 'city')) {
        if (b.vz >= -20) b.vz = -135;
        if (b.z <= 16) { b.onStreet = true; b.floor = 0; if (b.z < 5) { b.z = 5; b.vz = 0; } }
      } else if (b.onStreet && b.z < 5) { b.z = 5; b.vz = 0; }

      let hw = false;
      for (const w of DS.map.walls[b.floor] || []) {
        if (DS.map.isPassThroughWall(w.kind)) continue;
        if (b.x >= w.x && b.x <= w.x + w.w && b.y >= w.y && b.y <= w.y + w.h) {
          if (b.kind === 'grenade' && b.bounces > 0) {
            b.bounces--;
            if (Math.abs(b.prevX - Math.max(w.x, Math.min(b.prevX, w.x + w.w))) > 0.5) b.vx = -b.vx * 0.7; else b.vy = -b.vy * 0.7;
            b.x = b.prevX; b.y = b.prevY;
          } else hw = true;
          break;
        }
      }
      const ow = S.players.find(pl => pl.id === b.ownerId) || null;
      let hb = false;
      for (const br of S.barrels) if (!br.exploded && !br.dead && br.floor === b.floor && Math.hypot(b.x - br.x, b.y - br.y) <= 7) {
        hb = true; br.hp -= b.dmg;
        if (br.hp <= 0 || b.kind === 'rocket' || b.kind === 'grenade' || b.kind === 'flame') {
          br.exploded = true; br.dead = true;
          detonateExplosion(br.x, br.y, br.z, br.floor, 58, 140, true, ow);
        }
        break;
      }
      if (hw || hb || b.life <= 0 || b.x < 0 || b.x > C.WORLD_W || b.y < 0 || b.y > C.WORLD_H) {
        if (b.kind === 'rocket' || b.kind === 'grenade') detonateExplosion(b.x, b.y, b.z, b.floor, b.kind === 'rocket' ? 56 : 44, b.dmg, false, ow);
        else if (b.kind === 'plasma' && hw) emitFx({ k:'burst', x:b.x, y:b.y, z:b.z, c:'#42b6ff', n:6, s:38 });
        else if (hw) emitFx({ k:'burst', x:b.x, y:b.y, z:b.z, c:'#d8c9a8', n:3, s:28 });
        S.bullets.splice(i, 1); continue;
      }

      const pad = (b.kind === 'flame' || b.kind === 'cryo') ? 6 : 3;
      let rem = false;
      for (let zi = S.zombies.length - 1; zi >= 0; zi--) {
        const z = S.zombies[zi];
        if (z.floor !== b.floor || z.hp <= 0 || b.hitIds.includes(z.id)) continue;
        if (Math.hypot(b.x - z.x, b.y - z.y) <= z.radius + pad) {
          if (b.kind === 'rocket' || b.kind === 'grenade') { detonateExplosion(b.x, b.y, b.z, b.floor, b.kind === 'rocket' ? 56 : 44, b.dmg, false, ow); S.bullets.splice(i, 1); rem = true; break; }
          b.hitIds.push(z.id); const bs = Math.hypot(b.vx, b.vy) || 1;
          damageZombie(z, b.dmg, (b.vx / bs) * b.kb, (b.vy / bs) * b.kb, b.pierce > 1 && b.kind !== 'flame' && b.kind !== 'cryo', false, ow);
          if ((b.tier || 0) >= 3) emitFx({ k:'burst', x:b.x, y:b.y, z:b.z, c:'#ff6b3d', n:4, s:48 });
          if (b.kind === 'flame') z.burnTimer = 3.5;
          if (b.kind === 'cryo') z.slowTimer = 3.5;
          if (b.kind === 'plasma') {
            emitFx({ k:'burst', x:b.x, y:b.y, z:b.z, c:'#5ce1ff', n:7, s:44 });
            for (const oz of S.zombies) if (oz.id !== z.id && oz.floor === b.floor && oz.hp > 0 && Math.hypot(oz.x - b.x, oz.y - b.y) <= 22) damageZombie(oz, b.dmg * 0.5, 0, 0, false, false, ow);
          }
          b.pierce--; if (b.pierce <= 0) { S.bullets.splice(i, 1); rem = true; break; }
        }
      }
      if (rem) continue;
    }

    // Enemy acid projectiles
    for (let i = S.enemyProjectiles.length - 1; i >= 0; i--) {
      const ep = S.enemyProjectiles[i]; ep.x += ep.vx * DT; ep.y += ep.vy * DT; ep.life -= DT;
      let hit = false;
      for (const w of DS.map.walls[ep.floor] || []) { if (DS.map.isPassThroughWall(w.kind)) continue; if (ep.x >= w.x && ep.x <= w.x + w.w && ep.y >= w.y && ep.y <= w.y + w.h) { hit = true; break; } }
      if (!hit) for (const pl of S.players) if (!pl.dead && !pl.downed && ep.floor === pl.floor && Math.hypot(ep.x - pl.x, ep.y - pl.y) <= 7) { damagePlayer(pl, ep.dmg, ep.x - ep.vx, ep.y - ep.vy); hit = true; break; }
      if (!hit) for (const t of S.turrets) if (t.floor === ep.floor && Math.hypot(ep.x - t.x, ep.y - t.y) <= 8) { t.hp -= ep.dmg; t.hitFlash = 0.1; hit = true; break; }
      if (hit || ep.life <= 0) {
        emitFx({ k:'burst', x:ep.x, y:ep.y, z:ep.z, c:'#70e866', n:6, s:36 });
        if (ep.leavesPool && S.acidPools.length < 18) S.acidPools.push({ x:ep.x, y:ep.y, floor:ep.floor, radius:18, timer:4.8, tick:0 });
        S.enemyProjectiles.splice(i, 1);
      }
    }

    for (let i = S.zombies.length - 1; i >= 0; i--) if (S.zombies[i].hp <= 0) S.zombies.splice(i, 1);
    for (let i = S.barrels.length - 1; i >= 0; i--) if (S.barrels[i].dead) S.barrels.splice(i, 1);

    // Zombies & Multi-Phase Tanky Bosses
    for (let i = 0; i < S.zombies.length; i++) {
      const z = S.zombies[i];
      if (z.hitFlash > 0) z.hitFlash = Math.max(0, z.hitFlash - DT);
      if (z.slowTimer > 0) z.slowTimer = Math.max(0, z.slowTimer - DT);
      const sm = z.slowTimer > 0 ? 0.5 : 1.0;
      const cdMult = z.enraged ? 1.4 : 1.0;
      if (z.abilityCd > 0) z.abilityCd = Math.max(0, z.abilityCd - DT * sm * cdMult);
      if (z.burnTimer > 0) { z.burnTimer -= DT; z.burnTick += DT; if (z.burnTick >= 0.35) { z.burnTick = 0; damageZombie(z, 9, 0, 0, false, false, null); if (z.hp <= 0) continue; } }

      let tgt = null, bd = 99999;
      for (const pl of S.players) { if (pl.dead || pl.downed) continue; const d = (z.floor === pl.floor ? 0 : 350) + Math.hypot(pl.x - z.x, pl.y - z.y); if (d < bd) { bd = d; tgt = pl; } }
      for (const t of S.turrets) { if (t.floor !== z.floor) continue; const d = Math.hypot(t.x - z.x, t.y - z.y); if (d < bd) { bd = d; tgt = t; } }
      if (!tgt) tgt = S.players[0];
      const dtt = Math.hypot(tgt.x - z.x, tgt.y - z.y), sf = z.floor === tgt.floor;

      let isDashing = false;
      if (z.state === 'brute_charge_windup' || z.state === 'stalker_dash_windup') {
        z.stateTimer -= DT * sm; z.vx *= 0.7; z.vy *= 0.7;
        if (z.stateTimer <= 0) { const isS = z.state === 'stalker_dash_windup'; z.state = isS ? 'stalker_dash' : 'brute_charge'; z.stateTimer = isS ? 0.32 : 0.62; const s = (isS ? 235 : 190) * (z.enraged ? 1.2 : 1.0); z.vx = z.lungeDirX * s; z.vy = z.lungeDirY * s; }
      } else if (z.state === 'brute_charge' || z.state === 'stalker_dash') {
        isDashing = true; z.stateTimer -= DT;
        const s = (z.state === 'stalker_dash' ? 235 : 190) * (z.enraged ? 1.2 : 1.0);
        z.vx = z.lungeDirX * s * sm; z.vy = z.lungeDirY * s * sm;
        if (sf && dtt <= z.attackRange + 5) {
          if (tgt.slots) damagePlayer(tgt, z.damage * 1.25, z.x, z.y); else { tgt.hp -= z.damage * 1.25; tgt.hitFlash = 0.12; }
          if (z.state === 'brute_charge') emitFx({ k:'shock', x:z.x, y:z.y, z:z.z, f:z.floor, maxR:62, c:'#ff5252' });
          z.state = 'recover'; z.stateTimer = 0.36;
        } else if (z.stateTimer <= 0) {
          if (z.state === 'brute_charge') { emitFx({ k:'shock', x:z.x, y:z.y, z:z.z, f:z.floor, maxR:62, c:'#ff5252' }); for (const pl of S.players) if (!pl.dead && !pl.downed && pl.floor === z.floor && Math.hypot(pl.x - z.x, pl.y - z.y) <= 62) damagePlayer(pl, 24, z.x, z.y); }
          z.state = 'recover'; z.stateTimer = 0.30;
        }
      } else if (z.state === 'queen_spit_windup') {
        z.stateTimer -= DT * sm; z.vx *= 0.72; z.vy *= 0.72;
        if (z.stateTimer <= 0) {
          const ba = Math.atan2(tgt.y - z.y, tgt.x - z.x), offs = z.enraged ? [-0.36,-0.18,0,0.18,0.36] : [-0.24,0,0.24];
          for (const o of offs) { const a = ba + o; S.enemyProjectiles.push({ x:z.x + Math.cos(a) * 8, y:z.y + Math.sin(a) * 8, z:z.z + 10, floor:z.floor, vx:Math.cos(a) * 145, vy:Math.sin(a) * 145, dmg:16, life:1.3, leavesPool:true }); }
          z.state = 'recover'; z.stateTimer = 0.34;
        }
      } else if (z.state === 'overlord_slam_windup') {
        z.stateTimer -= DT * sm; z.vx *= 0.7; z.vy *= 0.7;
        if (z.stateTimer <= 0) {
          emitFx({ k:'shock', x:z.x, y:z.y, z:z.z, f:z.floor, maxR:78, c:'#ffaa33' }); DS.audio.play('boss', true);
          for (const pl of S.players) if (!pl.dead && !pl.downed && pl.floor === z.floor && Math.hypot(pl.x - z.x, pl.y - z.y) <= 78) damagePlayer(pl, 30, z.x, z.y);
          for (const t of S.turrets) if (t.floor === z.floor && Math.hypot(t.x - z.x, t.y - z.y) <= 78) { t.hp -= 45; t.hitFlash = 0.15; }
          z.state = 'recover'; z.stateTimer = 0.38;
        }
      } else if (z.state === 'spit_windup') {
        z.stateTimer -= DT * sm; z.vx *= 0.75; z.vy *= 0.75;
        if (z.stateTimer <= 0) { const a = Math.atan2(tgt.y - z.y, tgt.x - z.x); S.enemyProjectiles.push({ x:z.x + Math.cos(a) * 6, y:z.y + Math.sin(a) * 6, z:z.z + 9, floor:z.floor, vx:Math.cos(a) * 140, vy:Math.sin(a) * 140, dmg:z.damage, life:1.4, leavesPool:false }); z.abilityCd = 2.6; z.state = 'recover'; z.stateTimer = 0.35; }
      } else if (z.state === 'windup') {
        z.stateTimer -= DT * sm; z.vx *= 0.72; z.vy *= 0.72;
        if (z.stateTimer <= 0) { z.state = 'lunge'; z.stateTimer = 0.14; z.vx = z.lungeDirX * 148 * sm; z.vy = z.lungeDirY * 148 * sm; }
      } else if (z.state === 'lunge') {
        z.stateTimer -= DT;
        if (sf && dtt <= z.attackRange + 5) { if (tgt.slots) damagePlayer(tgt, z.damage, z.x, z.y); else { tgt.hp -= z.damage; tgt.hitFlash = 0.1; } z.state = 'recover'; z.stateTimer = 0.36 / sm; }
        else if (z.stateTimer <= 0) { z.state = 'recover'; z.stateTimer = 0.24 / sm; }
      } else if (z.state === 'recover') {
        z.stateTimer -= DT; z.vx *= 0.8; z.vy *= 0.8; if (z.stateTimer <= 0) z.state = 'chase';
      } else {
        if (z.type === 'boss_brute' && sf && z.abilityCd <= 0 && dtt < 160 && DS.map.hasLOS(z.x, z.y, tgt.x, tgt.y, z.floor)) { const a = Math.atan2(tgt.y - z.y, tgt.x - z.x); z.lungeDirX = Math.cos(a); z.lungeDirY = Math.sin(a); z.angle = a; z.state = 'brute_charge_windup'; z.stateTimer = 0.55; z.abilityCd = 4.2; }
        else if (z.type === 'boss_queen' && sf && z.abilityCd <= 0) {
          if (z.abilityPhase % 2 === 0 && dtt < 175) { z.angle = Math.atan2(tgt.y - z.y, tgt.x - z.x); z.state = 'queen_spit_windup'; z.stateTimer = 0.42; z.abilityCd = 3.5; }
          else { emitFx({ k:'shock', x:z.x, y:z.y, z:z.z, f:z.floor, maxR:42, c:'#70e866' }); if (S.zombies.length < 48) { spawnZombie('runner', z.x - 12, z.y + 8, z.floor); spawnZombie('runner', z.x + 12, z.y + 8, z.floor); } z.abilityCd = 5.0; }
          z.abilityPhase++;
        } else if (z.type === 'boss_stalker' && sf && z.abilityCd <= 0 && dtt < 140 && DS.map.hasLOS(z.x, z.y, tgt.x, tgt.y, z.floor)) { const a = Math.atan2(tgt.y - z.y, tgt.x - z.x); z.lungeDirX = Math.cos(a); z.lungeDirY = Math.sin(a); z.angle = a; z.state = 'stalker_dash_windup'; z.stateTimer = 0.25; z.abilityCd = 2.6; }
        else if (z.type === 'boss_overlord' && z.abilityCd <= 0) {
          if (z.abilityPhase % 2 === 0) { for (const o of [[-24,-12],[0,0],[24,12]]) S.mortars.push({ x:tgt.x + o[0], y:tgt.y + o[1], floor:tgt.floor, radius:36, timer:0.95, maxTimer:0.95 }); DS.audio.play('boss', true); z.abilityCd = 3.8; }
          else if (sf && dtt < 95) { z.state = 'overlord_slam_windup'; z.stateTimer = 0.45; z.abilityCd = 3.6; }
          z.abilityPhase++;
        } else if (z.type === 'spitter' && sf && z.abilityCd <= 0 && dtt > 48 && dtt < 140 && DS.map.hasLOS(z.x, z.y, tgt.x, tgt.y, z.floor)) { z.angle = Math.atan2(tgt.y - z.y, tgt.x - z.x); z.state = 'spit_windup'; z.stateTimer = 0.32; }
        else if (sf && dtt <= z.attackRange + 3) { z.state = 'windup'; z.stateTimer = 0.14; const a = Math.atan2(tgt.y - z.y, tgt.x - z.x); z.lungeDirX = Math.cos(a); z.lungeDirY = Math.sin(a); z.angle = a; }
        else {
          let dx, dy;
          if (sf && dtt < 78 && DS.map.hasLOS(z.x, z.y, tgt.x, tgt.y, z.floor)) { const d = dtt || 1; dx = (tgt.x - z.x) / d; dy = (tgt.y - z.y) / d; }
          else { const fl = DS.map.getFlowDir(z.x, z.y, z.floor, tgt.floor); if (fl) { dx = fl.dx; dy = fl.dy; } else { const d = dtt || 1; dx = (tgt.x - z.x) / d; dy = (tgt.y - z.y) / d; } }
          const spd = z.speed * sm; z.vx = z.vx * 0.80 + dx * spd * 0.20; z.vy = z.vy * 0.80 + dy * spd * 0.20;
          for (let j = i + 1; j < S.zombies.length; j++) {
            const o = S.zombies[j]; if (o.floor !== z.floor) continue;
            const sx = z.x - o.x, sy = z.y - o.y, md = z.radius + o.radius + 1.5, sd2 = sx * sx + sy * sy;
            if (sd2 > 0.01 && sd2 < md * md) { const sd = Math.sqrt(sd2), p = (md - sd) * 2.2; z.vx += (sx / sd) * p; z.vy += (sy / sd) * p; o.vx -= (sx / sd) * p; o.vy -= (sy / sd) * p; }
          }
          if (Math.hypot(z.vx, z.vy) > 4) { z.angle = lerpAngle(z.angle, Math.atan2(z.vy, z.vx), 0.25); z.stridePhase += (spd / 45) * 0.22; }
        }
      }

      z.upperAngle = lerpAngle(z.upperAngle, z.angle, 0.2);
      const oldX = z.x, oldY = z.y;
      if (isDashing) {
        let hitW = false;
        for (let sub = 0; sub < 3; sub++) { z.x += (z.vx * DT) / 3; z.y += (z.vy * DT) / 3; if (DS.map.resolveCollisions(z, z.radius, S)) hitW = true; }
        if (hitW && Math.hypot(z.x - oldX, z.y - oldY) < 0.8) { z.state = 'recover'; z.stateTimer = 0.30; z.vx = 0; z.vy = 0; }
      } else {
        z.x += z.vx * DT; z.y += z.vy * DT; DS.map.resolveCollisions(z, z.radius, S);
        if (z.state === 'chase' && Math.hypot(z.x - oldX, z.y - oldY) < 0.14) {
          z.stuckCount++; if (z.stuckCount > 12) { z.slideSign = -z.slideSign; z.stuckCount = 0; }
          z.x += -Math.sin(z.angle) * z.slideSign * 1.4; z.y += Math.cos(z.angle) * z.slideSign * 1.4;
          DS.map.resolveCollisions(z, z.radius, S);
        } else z.stuckCount = 0;
      }
    }
    for (let i = S.zombies.length - 1; i >= 0; i--) if (S.zombies[i].hp <= 0) S.zombies.splice(i, 1);

    // Pickups
    for (let i = S.pickups.length - 1; i >= 0; i--) {
      const pk = S.pickups[i]; pk.bob += DT * 4; pk.ttl -= DT;
      if (pk.ttl <= 0) { S.pickups.splice(i, 1); continue; }
      for (const pl of S.players) {
        if (pl.dead || pl.downed || pk.floor !== pl.floor) continue;
        if (Math.hypot(pk.x - pl.x, pk.y - pl.y) < 15) {
          DS.audio.play('pickup', true);
          if (pk.type === 'weapon_crate') {
            const wd = DS.WEAPONS[pk.weaponKey];
            if (!pl.slots[1]) { pl.slots[1] = { key:pk.weaponKey, ammo:wd.magSize, tier:0 }; pl.activeSlot = 1; }
            else pl.slots[pl.activeSlot] = { key:pk.weaponKey, ammo:wd.magSize, tier:0 };
            pl.reloading = false; pl.reloadTimer = 0;
            emitFx({ k:'burst', x:pk.x, y:pk.y, z:pk.z, c:wd.color, n:12, s:45 });
            if (pl.id === DS.net.localPlayerId) DS.ui.showToast(`EQUIPPED ${wd.name}!`);
          } else if (pk.type === 'medkit') {
            pl.hp = Math.min(pl.maxHp, pl.hp + 45);
            pl.armor = Math.min(pl.maxArmor, pl.armor + 25);
            emitFx({ k:'burst', x:pk.x, y:pk.y, z:pk.z, c:'#34c768', n:10, s:36 });
          } else if (pk.type === 'candle') {
            pl.candles = Math.min(3, (pl.candles || 0) + 1);
            emitFx({ k:'burst', x:pk.x, y:pk.y, z:pk.z, c:'#ffaa44', n:8, s:30 });
            if (pl.id === DS.net.localPlayerId) DS.ui.showToast('CANDLE ACQUIRED! [C] TO PLACE');
          }
          S.pickups.splice(i, 1); break;
        }
      }
    }
  }

  function updateFX() {
    const DT = C.DT, S = DS.state, fx = DS.fx;
    const p = S.players.find(pl => pl.id === DS.net.localPlayerId) || S.players[0];
    if (!p) return;
    const lx = Math.cos(p.upperAngle) * 16, ly = Math.sin(p.upperAngle) * 12;
    const tx = Math.max(C.VIEW_W * 0.45, Math.min(C.WORLD_W - C.VIEW_W * 0.45, p.x + lx));
    const ty = Math.max(85, Math.min(C.WORLD_H - 65, p.y + ly));
    fx.cam.x += (tx - fx.cam.x) * 0.14; fx.cam.y += (ty - fx.cam.y) * 0.14; fx.cam.z += (p.z - fx.cam.z) * 0.16;
    if (fx.shake > 0) fx.shake = Math.max(0, fx.shake - 0.18);

    if (S.mapId === 'city') {
      const inM = p.x >= DS.map.MAIN_BLDG.x - 6 && p.x <= DS.map.MAIN_BLDG.x + DS.map.MAIN_BLDG.w + 6 && p.y >= DS.map.MAIN_BLDG.y - 6 && p.y <= DS.map.MAIN_BLDG.y + DS.map.MAIN_BLDG.h + 6;
      const inO = p.x >= DS.map.OUTPOST_BLDG.x - 6 && p.x <= DS.map.OUTPOST_BLDG.x + DS.map.OUTPOST_BLDG.w + 6 && p.y >= DS.map.OUTPOST_BLDG.y - 6 && p.y <= DS.map.OUTPOST_BLDG.y + DS.map.OUTPOST_BLDG.h + 6;
      fx.mainRoofAlpha += ((p.floor > 0 || inM ? 0 : 1) - fx.mainRoofAlpha) * 0.12;
      fx.outpostRoofAlpha += ((p.floor > 0 || inO ? 0 : 1) - fx.outpostRoofAlpha) * 0.12;
      const out = (p.floor === 0 && !inM && !inO);
      for (let f = 0; f < 3; f++) fx.floorAlphas[f] += (((f <= p.floor || out) ? 1 : 0) - fx.floorAlphas[f]) * 0.14;
    } else if (S.mapId === 'outpost') {
      fx.mainRoofAlpha = 0; fx.outpostRoofAlpha = 0;
      const inT = p.x >= DS.map.WATCHTOWER.x && p.x <= DS.map.WATCHTOWER.x + DS.map.WATCHTOWER.w && p.y >= DS.map.WATCHTOWER.y && p.y <= DS.map.WATCHTOWER.y + DS.map.WATCHTOWER.h;
      fx.floorAlphas[0] = 1;
      fx.floorAlphas[1] += (((p.floor >= 1 || !inT) ? 1 : 0.25) - fx.floorAlphas[1]) * 0.14;
      fx.floorAlphas[2] = 0;
    } else {
      fx.mainRoofAlpha = 0; fx.outpostRoofAlpha = 0; fx.floorAlphas = [1, 0, 0];
    }

    const oc = DS.map.getOverclockPos(S.mapId);
    if (S.tick % 18 === 0 && p.floor === oc.floor) spawnBurst(oc.x, oc.y, 10, '#38d2ff', 1, 16);

    if (S.mapId === 'city' && S.wave >= 11 && fx.running && DS.settings.gfxMode !== 'phone') {
      while (fx.rainDrops.length < 55) fx.rainDrops.push({ x:Math.random() * C.VIEW_W, y:Math.random() * C.VIEW_H, spd:170 + Math.random() * 60 });
      for (const rd of fx.rainDrops) { rd.x -= 38 * DT; rd.y += rd.spd * DT; if (rd.y > C.VIEW_H) { rd.y = -6; rd.x = Math.random() * (C.VIEW_W + 40); } }
    } else fx.rainDrops.length = 0;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      const pt = particlePool[i]; if (!pt.active) continue;
      pt.x += pt.vx * DT; pt.y += pt.vy * DT; pt.vz -= 120 * DT;
      pt.z = Math.max(0, pt.z + pt.vz * DT); pt.life -= DT;
      if (pt.life <= 0) pt.active = false;
    }
    for (let i = 0; i < MAX_DMGNUMS; i++) {
      const d = dmgNumPool[i]; if (!d.active) continue;
      d.z += d.vy * DT; d.life -= DT;
      if (d.life <= 0) d.active = false;
    }
    for (let i = fx.casings.length - 1; i >= 0; i--) { const c = fx.casings[i]; c.x += c.vx * DT; c.y += c.vy * DT; c.vz -= 180 * DT; c.z += c.vz * DT; if (c.z <= c.floorZ) { c.z = c.floorZ; c.vz = -c.vz * 0.35; c.vx *= 0.55; c.vy *= 0.55; } c.life -= DT; if (c.life <= 0) fx.casings.splice(i, 1); }
    for (let i = fx.muzzleFlashes.length - 1; i >= 0; i--) { fx.muzzleFlashes[i].life -= DT; if (fx.muzzleFlashes[i].life <= 0) fx.muzzleFlashes.splice(i, 1); }
    for (let i = fx.shockwaves.length - 1; i >= 0; i--) { const sw = fx.shockwaves[i]; sw.r += 240 * DT; sw.alpha = Math.max(0, 1 - sw.r / sw.maxR); if (sw.r >= sw.maxR) fx.shockwaves.splice(i, 1); }
    for (let i = fx.beams.length - 1; i >= 0; i--) { fx.beams[i].life -= DT; if (fx.beams[i].life <= 0) fx.beams.splice(i, 1); }
    for (let i = fx.explosions.length - 1; i >= 0; i--) { const ex = fx.explosions[i]; ex.r += (ex.maxR / ex.maxLife) * DT; ex.life -= DT; if (ex.life <= 0) fx.explosions.splice(i, 1); }
    for (let i = fx.explosionLights.length - 1; i >= 0; i--) { fx.explosionLights[i].life -= DT; if (fx.explosionLights[i].life <= 0) fx.explosionLights.splice(i, 1); }
    if (fx.bannerTimer > 0) { fx.bannerTimer -= DT; if (fx.bannerTimer <= 0) document.getElementById('wave-toast').classList.add('hidden'); }
  }

  function resetFX() {
    for (let i = 0; i < MAX_PARTICLES; i++) particlePool[i].active = false;
    for (let i = 0; i < MAX_DMGNUMS; i++) dmgNumPool[i].active = false;
    DS.fx.casings = []; DS.fx.decals = []; DS.fx.shockwaves = []; DS.fx.muzzleFlashes = [];
    DS.fx.beams = []; DS.fx.explosions = []; DS.fx.explosionLights = []; DS.fx.rainDrops = [];
  }

  DS.sim = {
    createInitialState, setupMapObjects, step, updateFX, resetFX, handleFx,
    getActiveSlot, isNearOverclock, swapSlot, triggerReload, upgradeWeapon,
    placeCandle, triggerPing, throwGrenade, triggerSkill,
    findAimTarget, hasTargetInCone, spawnBurst
  };
})();