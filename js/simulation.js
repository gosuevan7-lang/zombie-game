(() => {
  'use strict';

  const DS = window.DS;
  const C = DS.CONST;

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
    beams:[], explosions:[], explosionLights:[], rainDrops:[], dashTrails:[],
    bannerTimer:0, mouseActive:false, spectatingName:''
  };

  function makePlayer(id, name, classId, idx = 0, mapId = 'city', labObj = null, skillsObj = null) {
    const cls = DS.CLASSES[classId] || DS.CLASSES.assault;
    const pri = DS.WEAPONS[cls.primaryKey];
    const sec = DS.WEAPONS[cls.secondaryKey];
    const base = DS.map.getSpawnBase(mapId);
    const off = [[-16,0],[16,0],[-16,20],[16,20]][idx % 4];
    const lb = DS.computeLabBonuses ? DS.computeLabBonuses(labObj || {}) : { hpBonus:0, armorBonus:0, speedMult:1, reloadMult:1, startCoins:0, bountyMult:1 };
    const sb = (cls.id === 'assault' && DS.getAssaultSkillBonuses) ? DS.getAssaultSkillBonuses(skillsObj || {}) : null;
    const maxHp = cls.maxHp + lb.hpBonus;
    const maxArmor = cls.maxArmor + lb.armorBonus;
    return {
      id, name:(name || `SOLDIER-${id}`).slice(0, 12), classId:cls.id,
      x:base.x + off[0], y:base.y + off[1], z:0, floor:0, vx:0, vy:0,
      targetX:base.x + off[0], targetY:base.y + off[1], targetZ:0, targetAngle:-Math.PI / 2,
      legsAngle:-Math.PI / 2, aimAngle:-Math.PI / 2, upperAngle:-Math.PI / 2,
      leanX:0, leanY:0, stridePhase:0,
      hp:maxHp, maxHp, armor:maxArmor, maxArmor,
      speed:Math.round(cls.speed * lb.speedMult),
      reloadMult:cls.reloadMult * lb.reloadMult * (sb ? sb.momReloadMult : 1),
      bountyMult:lb.bountyMult || 1.0,
      skillBonus:sb,
      momentumStacks:0, momentumTimer:0,
      draftPerks:{ ricochet:0, chain:0, incendiary:0, leech:0, cryo_nova:0, choke:0, cluster:0, pierce:0 },
      slots:[
        { key:pri.key, ammo:pri.magSize, tier:0 },
        { key:sec.key, ammo:sec.magSize, tier:0 }
      ],
      activeSlot:0, coins:lb.startCoins, candles:0,
      nades:3, maxNades:3, nadeRegen:0,
      combo:0, comboTimer:0,
      reloading:false, reloadTimer:0, fireTimer:0, clientFireCd:0, skillCd:0, buffTimer:0,
      dashCd:0, dashTimer:0, dashDirX:0, dashDirY:0,
      hitFlash:0, invuln:0,
      downed:false, bleedTimer:0, reviveProgress:0, isBeingRevived:false, dead:false,
      reconnecting:false, reconnectTimer:0,
      justRespawned:false, kills:0, damageDealt:0
    };
  }

  function createInitialState(roster, mapId = 'city', difficulty = 'normal') {
    const diff = DS.DIFFICULTIES[difficulty] || DS.DIFFICULTIES.normal;
    const localLab = (DS.storage && DS.storage.getLab) ? DS.storage.getLab() : {};
    const localSkills = (DS.storage && DS.storage.getSkills) ? DS.storage.getSkills() : {};
    return {
      mapId, difficulty:diff.id, maxWaves:diff.waves,
      tick:0, time:0, wave:1, waveState:'intermission', waveTimer:1.5,
      zombiesToSpawn:0, spawnTimer:0, formationCounter:0,
      crateSpawnTimer:14, goldChestTimer:45 + Math.random() * 25, candleSpawnTimer:12, nextId:10,
      creditsAwarded:false, matchEnded:false,
      creditsEarnedRun:0, xpEarnedRun:0,
      draftActive:false, draftTimer:0, draftChoices:[], draftWave:0,
      players: roster.map((r, i) => makePlayer(
        r.id, r.name, r.classId, i, mapId,
        r.perks || (r.id === 1 ? localLab : {}),
        r.skills || (r.id === 1 ? localSkills : {})
      )),
      turrets:[], medStations:[], zombies:[], bullets:[], grenades:[],
      enemyProjectiles:[], acidPools:[], mortars:[], barrels:[], destructibleCrates:[], pickups:[],
      coins:[], braziers:[], candles:[], pings:[],
      stats:{ kills:0, damageDealt:0, shotsFired:0, bossesKilled:0 }
    };
  }

  DS.state = createInitialState([{ id:1, name:DS.storage.getCallsign(), classId:'assault' }], 'city', 'normal');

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
    if (DS.settings.gfxMode === 'phone' && color === '#ffffff') return;
    for (let i = 0; i < MAX_DMGNUMS; i++) {
      const d = dmgNumPool[i];
      if (d.active) continue;
      d.active = true; d.x = x + (Math.random() - 0.5) * 6; d.y = y; d.z = z + 14;
      d.vy = 20; d.life = 0.65; d.text = text; d.color = color;
      return;
    }
  }

  function spawnCasing(x, y, z, floor, aimAng) {
    if (DS.settings.gfxMode === 'phone' || DS.fx.casings.length >= 40) return;
    const ea = aimAng + Math.PI * 0.55 + (Math.random() - 0.5) * 0.5, s = 28 + Math.random() * 20;
    DS.fx.casings.push({ x, y, z:z + 9, floorZ:floor * C.FLOOR_HEIGHT, vx:Math.cos(ea) * s, vy:Math.sin(ea) * s, vz:28 + Math.random() * 18, life:1.3 });
  }

  function spawnDashTrail(p) {
    if (DS.fx.dashTrails.length >= 24) DS.fx.dashTrails.shift();
    DS.fx.dashTrails.push({ x:p.x, y:p.y, z:p.z, floor:p.floor, angle:p.upperAngle, classId:p.classId, life:0.22, maxLife:0.22 });
  }

  function emitFx(ev) {
    handleFx(ev);
    if (DS.net && DS.net.mode === 'host') {
      if (ev.k !== 'burst' && ev.k !== 'dmg' && ev.k !== 'flash') DS.net.pendingEvents.push(ev);
    }
  }

  function awardLiveMeta(cr, xp) {
    const S = DS.state;
    const lp = S.players.find(pl => pl.id === DS.net.localPlayerId) || S.players[0];
    const bMult = (lp && lp.bountyMult) || 1.0;
    const finalCr = Math.round((cr || 0) * bMult);
    if (finalCr > 0 && DS.storage.addCredits) {
      DS.storage.addCredits(finalCr);
      S.creditsEarnedRun = (S.creditsEarnedRun || 0) + finalCr;
    }
    if (xp > 0 && DS.storage.addAssaultXp && lp && lp.classId === 'assault') {
      const res = DS.storage.addAssaultXp(xp);
      S.xpEarnedRun = (S.xpEarnedRun || 0) + xp;
      if (res.leveled) {
        emitFx({ k:'banner', t:`★ ASSAULT LEVEL UP → LV. ${res.level}! (+1 SP)` });
        DS.audio.play('perk_buy', false);
      }
    }
  }

  function endMatch(victory) {
    const S = DS.state;
    if (S.matchEnded) return;
    S.matchEnded = true;
    S.draftActive = false;
    const payload = {
      type:'MATCH_END', victory:!!victory,
      wave:S.wave, maxWaves:S.maxWaves, difficulty:S.difficulty, time:S.time,
      stats:{ ...S.stats },
      players:S.players.map(pl => ({ id:pl.id, name:pl.name, classId:pl.classId, kills:pl.kills, damageDealt:pl.damageDealt }))
    };
    if (DS.net && DS.net.mode === 'host' && DS.net.broadcastMatchEnd) DS.net.broadcastMatchEnd(payload);
    handleMatchEnd(payload);
    DS.fx.running = false;
  }

  function handleMatchEnd(payload) {
    const S = DS.state;
    S.matchEnded = true;
    S.draftActive = false;
    S.wave = payload.wave || S.wave;
    S.maxWaves = payload.maxWaves || S.maxWaves;
    S.difficulty = payload.difficulty || S.difficulty;
    S.time = payload.time !== undefined ? payload.time : S.time;
    if (payload.stats) S.stats = payload.stats;

    if (!S.creditsAwarded) {
      S.creditsAwarded = true;
      const wc = payload.victory ? S.wave : Math.max(0, S.wave - 1);
      if (DS.net && DS.net.mode === 'client') {
        const lp = S.players.find(pl => pl.id === DS.net.localPlayerId) || S.players[0];
        const bMult = (lp && lp.bountyMult) || 1.0;
        const cr = DS.calcMatchCredits(wc, S.stats.kills || 0, S.stats.bossesKilled || 0, !!payload.victory, S.difficulty, bMult);
        const xp = (S.stats.kills || 0) * 6 + wc * 95 + (S.stats.bossesKilled || 0) * 200 + (payload.victory ? 250 : 0);
        awardLiveMeta(cr, xp);
      } else {
        const diffMult = S.difficulty === 'insane' ? 1.5 : S.difficulty === 'hard' ? 1.25 : 1.0;
        const clearBonus = payload.victory ? Math.round((S.difficulty === 'insane' ? 900 : S.difficulty === 'hard' ? 450 : 200) * diffMult) : 0;
        const killBonus = Math.floor((S.stats.kills || 0) / 3) * 2;
        awardLiveMeta(clearBonus + killBonus, payload.victory ? 250 : 0);
      }
    }
    DS.storage.saveBestWave(S.wave, S.mapId, S.difficulty);
    if (DS.storage.clearSession) DS.storage.clearSession();
    if (DS.ui.hideDraft) DS.ui.hideDraft();
    DS.ui.showEndScreen(!!payload.victory, payload.players || S.players, S.creditsEarnedRun || 0, S.xpEarnedRun || 0);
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
      DS.fx.beams.push({ x1:ev.x1, y1:ev.y1, z1:ev.z1, x2:ev.x2, y2:ev.y2, z2:ev.z2, life:0.16, maxLife:0.16, color:ev.c });
      DS.fx.shake = Math.max(DS.fx.shake, 2.0);
    } else if (ev.k === 'flash') {
      DS.fx.muzzleFlashes.push({ x:ev.x, y:ev.y, z:ev.z, floor:ev.f, life:0.055, color:ev.c });
    } else if (ev.k === 'end') {
      handleMatchEnd({ victory:ev.victory, players:ev.players, wave:DS.state.wave, maxWaves:DS.state.maxWaves, difficulty:DS.state.difficulty, time:DS.state.time, stats:DS.state.stats });
    }
  }

  function isNearOverclock(p) {
    const oc = DS.map.getOverclockPos(DS.state.mapId);
    return p && !p.dead && !p.downed && !p.reconnecting && p.floor === oc.floor && Math.hypot(p.x - oc.x, p.y - oc.y) <= 29;
  }

  function fuseWeapons(p) {
    if (!isNearOverclock(p) || !p.slots[0] || !p.slots[1]) return;
    if ((p.slots[0].tier || 0) < 3 || (p.slots[1].tier || 0) < 3) return;
    const recipe = DS.findFusionRecipe(p.slots[0].key, p.slots[1].key);
    if (!recipe) return;
    const mythicWep = DS.WEAPONS[recipe.out];
    p.slots[0] = { key:mythicWep.key, ammo:mythicWep.magSize, tier:3 };
    p.slots[1] = null;
    p.activeSlot = 0; p.reloading = false; p.reloadTimer = 0;
    DS.audio.play('mythic', true);
    emitFx({ k:'shock', x:p.x, y:p.y, z:p.z, f:p.floor, maxR:75, c:'#d96bff' });
    emitFx({ k:'burst', x:p.x, y:p.y, z:p.z + 6, c:'#ffd447', n:18, s:65 });
    emitFx({ k:'banner', t:`✦ EVOLVED: ${mythicWep.name}!` });
    if (p.id === DS.net.localPlayerId) DS.ui.refreshOverclockIfOpen();
  }

  // ===== ASSAULT -> SIEGE ENGINEER TURRET & MECH FUSION =====
  function getTurretSlotsUsed(ownerId) {
    let used = 0;
    for (const t of DS.state.turrets) if (t.ownerId === ownerId) used += (t.slotsUsed || 1);
    return used;
  }

  function getTurretElementFromPlayer(p) {
    const sb = p.skillBonus;
    if (!sb || !sb.turretInheritElem) return null;
    const sl = getActiveSlot(p), wk = sl && sl.key;
    const wep = DS.WEAPONS[wk];
    const dp = p.draftPerks || {};
    if ((wep && (wep.kind === 'flame' || wep.kind === 'flame_bolt' || wep.kind === 'thermal')) || dp.incendiary > 0) return 'incendiary';
    if ((wep && (wep.kind === 'cryo' || wep.kind === 'cryo_bolt')) || dp.cryo_nova > 0) return 'cryo';
    if ((wep && wep.kind === 'tesla') || dp.chain > 0) return 'chain';
    if ((wep && (wep.kind === 'gauss' || wep.kind === 'smart')) || dp.ricochet > 0) return 'ricochet';
    return null;
  }

  function getFuseCandidate(p) {
    if (!p || p.classId !== 'assault' || !p.skillBonus || !p.skillBonus.canFuse) return null;
    const my = DS.state.turrets.filter(t => t.ownerId === p.id);

    // Priority 1: 2 Mk. II Twin-Rail Turrets <= 100px + $400 -> Titan Siege Mech
    if (p.skillBonus.canMech) {
      const mk2 = my.filter(t => t.kind === 'mk2');
      for (let i = 0; i < mk2.length; i++) {
        for (let j = i + 1; j < mk2.length; j++) {
          if (mk2[i].floor === mk2[j].floor && Math.hypot(mk2[i].x - mk2[j].x, mk2[i].y - mk2[j].y) <= 100) {
            return { type:'mech', a:mk2[i], b:mk2[j], affordable:p.coins >= C.MECH_FUSE_COST };
          }
        }
      }
    }

    // Priority 2: 2 Normal Turrets <= 90px -> Mk. II Twin-Rail Turret
    const norms = my.filter(t => (t.kind || 'normal') === 'normal');
    for (let i = 0; i < norms.length; i++) {
      for (let j = i + 1; j < norms.length; j++) {
        if (norms[i].floor === norms[j].floor && Math.hypot(norms[i].x - norms[j].x, norms[i].y - norms[j].y) <= 90) {
          return { type:'mk2', a:norms[i], b:norms[j], affordable:true };
        }
      }
    }
    return null;
  }

  function fuseTurrets(p) {
    const cand = getFuseCandidate(p);
    if (!cand) {
      if (p.id === DS.net.localPlayerId) DS.ui.showToast('PLACE 2 TURRETS CLOSE TO FUSE!');
      return;
    }
    if (!cand.affordable) {
      if (p.id === DS.net.localPlayerId) DS.ui.showToast(`NEED $${C.MECH_FUSE_COST} TO ASSEMBLE MECH!`);
      return;
    }
    const S = DS.state, sb = p.skillBonus;
    const fx = (cand.a.x + cand.b.x) * 0.5, fy = (cand.a.y + cand.b.y) * 0.5, fz = cand.a.z, fl = cand.a.floor;
    S.turrets = S.turrets.filter(t => t.id !== cand.a.id && t.id !== cand.b.id);

    if (cand.type === 'mk2') {
      const hp = Math.round(320 * (sb.turretHpDmgMult || 1));
      const mk2 = {
        id:S.nextId++, ownerId:p.id, kind:'mk2', slotsUsed:1, elem:getTurretElementFromPlayer(p),
        x:fx, y:fy, z:fz, floor:fl, angle:p.upperAngle,
        hp, maxHp:hp, armor:0, maxArmor:0, dmg:Math.round(30 * (sb.turretHpDmgMult || 1)),
        fireTimer:0.2, hitFlash:0, lastHitTime:S.time
      };
      S.turrets.push(mk2);
      DS.audio.play('overclock', true);
      emitFx({ k:'shock', x:fx, y:fy, z:fz, f:fl, maxR:48, c:'#38d2ff' });
      emitFx({ k:'burst', x:fx, y:fy, z:fz + 6, c:'#5ce1ff', n:14, s:55 });
      emitFx({ k:'banner', t:'★ MK. II TWIN-RAIL TURRET DEPLOYED!' });
    } else if (cand.type === 'mech') {
      p.coins -= C.MECH_FUSE_COST;
      const waveScale = 1 + (S.wave - 1) * 0.10;
      const maxHp = Math.round(1200 * waveScale * (sb.mechPlating ? 1.50 : 1.0));
      const maxAr = Math.round(600 * waveScale * (sb.mechPlating ? 1.60 : 1.0));
      const mech = {
        id:S.nextId++, ownerId:p.id, kind:'mech', slotsUsed:2, elem:getTurretElementFromPlayer(p),
        x:fx, y:fy, z:fz, floor:fl, vx:0, vy:0, stridePhase:0, angle:p.upperAngle,
        hp:maxHp, maxHp, armor:maxAr, maxArmor:maxAr, dmg:Math.round(28 * (sb.turretHpDmgMult || 1)),
        fireTimer:0.12, missileCd:1.5, microCd:2.0, hitFlash:0, lastHitTime:S.time,
        hasMissiles:!!sb.mechMissiles, hasPlating:!!sb.mechPlating, hasPods:!!sb.mechPods
      };
      S.turrets.push(mech);
      DS.audio.play('mythic', true);
      emitFx({ k:'shock', x:fx, y:fy, z:fz, f:fl, maxR:82, c:'#ffd447' });
      emitFx({ k:'burst', x:fx, y:fy, z:fz + 10, c:'#ffd447', n:22, s:70 });
      emitFx({ k:'banner', t:'⚙ TITAN SIEGE MECH ASSEMBLED!' });
    }
  }

  function swapSlot(p, targetSlot = -1) {
    if (targetSlot === 99) { fuseWeapons(p); return; }
    if (targetSlot === 98) { fuseTurrets(p); return; }
    if (targetSlot >= 100 && targetSlot < 110) { pickDraftPerk(targetSlot - 100); return; }
    if (!p || p.dead || p.downed || p.reconnecting) return;
    const next = targetSlot >= 0 ? targetSlot : (p.activeSlot === 0 ? 1 : 0);
    if (!p.slots[next] || next === p.activeSlot) return;
    p.activeSlot = next; p.reloading = false; p.reloadTimer = 0;
    if (p.id === DS.net.localPlayerId) {
      DS.audio.play('swap', false);
      DS.ui.refreshOverclockIfOpen();
    }
  }

  function triggerReload(p) {
    if (!p || p.dead || p.downed || p.reconnecting || p.reloading) return;
    const sl = getActiveSlot(p), eff = DS.getEffectiveWeapon(sl, p.classId, p.reloadMult || null);
    if (sl.ammo >= eff.magSize) return;
    p.reloading = true; p.reloadTimer = eff.reloadTime;
    DS.audio.play('reload', true);

    const cRad = p.draftPerks && p.draftPerks.cryo_nova;
    if (cRad > 0) {
      emitFx({ k:'shock', x:p.x, y:p.y, z:p.z, f:p.floor, maxR:cRad, c:'#9ef5ff' });
      for (const z of DS.state.zombies) {
        if (z.floor === p.floor && z.hp > 0 && Math.hypot(z.x - p.x, z.y - p.y) <= cRad) {
          z.slowTimer = Math.max(z.slowTimer, 4.0);
          damageZombie(z, 22, 0, 0, false, false, p);
        }
      }
    }
  }

  function triggerDash(p) {
    if (!p || p.dead || p.downed || p.reconnecting || p.dashCd > 0) return;
    const pin = DS.ui.getPlayerInput(p);
    let dx = pin.mx, dy = pin.my;
    const mag = Math.hypot(dx, dy);
    if (mag > 0.15) { dx /= mag; dy /= mag; }
    else { dx = Math.cos(p.upperAngle); dy = Math.sin(p.upperAngle); }
    p.dashCd = C.DASH_COOLDOWN || 3.0;
    p.dashTimer = C.DASH_DURATION || 0.16;
    p.invuln = Math.max(p.invuln || 0, C.DASH_IFRAMES || 0.25);
    p.dashDirX = dx; p.dashDirY = dy;
    spawnDashTrail(p);
    DS.audio.play('dash', true);
    emitFx({ k:'burst', x:p.x, y:p.y, z:p.z + 4, c:'#38d2ff', n:7, s:46 });
  }

  function upgradeWeapon(p) {
    if (!isNearOverclock(p)) return;
    const sl = getActiveSlot(p), base = DS.WEAPONS[sl.key];
    if (base && base.mythic) return;
    const curT = sl.tier || 0;
    if (curT >= 3) return;
    const next = DS.OVERCLOCK_TIERS[curT + 1];
    if (p.coins < next.cost) return;
    p.coins -= next.cost;
    sl.tier = curT + 1;
    const eff = DS.getEffectiveWeapon(sl, p.classId, p.reloadMult || null);
    sl.ammo = eff.magSize;
    p.reloading = false; p.reloadTimer = 0;
    DS.audio.play('overclock', true);
    emitFx({ k:'burst', x:p.x, y:p.y, z:p.z + 6, c:next.tracer, n:14, s:50 });
    emitFx({ k:'dmg', x:p.x, y:p.y, z:p.z + 6, t:`T${sl.tier} MAG ${eff.magSize}!`, c:next.tracer });
    if (p.id === DS.net.localPlayerId) DS.ui.refreshOverclockIfOpen();
  }

  function placeCandle(p) {
    if (!p || p.dead || p.downed || p.reconnecting || p.candles <= 0 || DS.state.mapId !== 'bunker') return;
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
    if (!p || p.dead || p.reconnecting) return;
    const loc = getLocTag(p);
    DS.state.pings = DS.state.pings.filter(pg => pg.ownerId !== p.id);
    DS.state.pings.push({ id:DS.state.nextId++, ownerId:p.id, name:p.name, x:p.x, y:p.y, z:p.z, floor:p.floor, loc, ttl:4.5 });
    DS.audio.play('ping', true);
  }

  function throwGrenade(p) {
    if (!p || p.dead || p.downed || p.reconnecting || p.nades <= 0) return;
    p.nades--;
    const spd = 195;
    DS.state.grenades.push({
      id:DS.state.nextId++, ownerId:p.id,
      x:p.x + Math.cos(p.upperAngle) * 8, y:p.y + Math.sin(p.upperAngle) * 8,
      z:p.z + 10, floor:p.floor,
      vx:Math.cos(p.upperAngle) * spd, vy:Math.sin(p.upperAngle) * spd, vz:110, fuse:1.05,
      clusterCount:(p.draftPerks && p.draftPerks.cluster) || 0
    });
    DS.audio.play('swap', true);
  }

  function triggerSkill(p) {
    if (!p || p.dead || p.downed || p.reconnecting || p.skillCd > 0) return;
    const cls = DS.CLASSES[p.classId];
    p.skillCd = cls.skillCooldown;
    DS.audio.play('skill', true);

    if (p.classId === 'assault') {
      const sb = p.skillBonus || { sentryRank:0, turretMaxSlots:2, turretHpDmgMult:1.0 };
      const maxSlots = sb.turretMaxSlots || 2;
      const used = getTurretSlotsUsed(p.id);
      if (used + 1 > maxSlots) {
        const idx = DS.state.turrets.findIndex(t => t.ownerId === p.id && (t.kind || 'normal') === 'normal');
        if (idx >= 0) DS.state.turrets.splice(idx, 1);
        else {
          const idxAny = DS.state.turrets.findIndex(t => t.ownerId === p.id && t.kind === 'mk2');
          if (idxAny >= 0) DS.state.turrets.splice(idxAny, 1);
          else { if (p.id === DS.net.localPlayerId) DS.ui.showToast('MAX TURRET SLOTS USED!'); return; }
        }
      }
      const mult = sb.turretHpDmgMult || 1.0;
      const hp = Math.round(135 * mult);
      const t = {
        id:DS.state.nextId++, ownerId:p.id, kind:'normal', slotsUsed:1,
        elem:getTurretElementFromPlayer(p),
        x:p.x + Math.cos(p.upperAngle) * 14, y:p.y + Math.sin(p.upperAngle) * 14,
        z:p.z, floor:p.floor, angle:p.upperAngle,
        hp, maxHp:hp, armor:0, maxArmor:0, dmg:Math.round(16 * mult),
        fireTimer:0.22, hitFlash:0, lastHitTime:DS.state.time
      };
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

  // ===== EVERY-3-WAVES (every 5th after W30) TACTICAL PERK DRAFT =====
  function shouldTriggerDraft(clearedWave) {
    if (clearedWave <= 0) return false;
    return clearedWave <= 30 ? (clearedWave % 3 === 0) : (clearedWave % 5 === 0);
  }

  function openDraft(clearedWave) {
    const S = DS.state;
    S.draftActive = true;
    S.draftWave = clearedWave;
    S.draftTimer = C.DRAFT_AUTO_SECONDS || 15;
    S.draftChoices = DS.rollDraftChoices ? DS.rollDraftChoices() : [];
    DS.audio.play('overclock', false);
    if (DS.ui.showDraft) DS.ui.showDraft(S.draftChoices, clearedWave);
  }

  function pickDraftPerk(idx) {
    const S = DS.state;
    if (!S.draftActive || !S.draftChoices || !S.draftChoices.length) return;
    const choice = S.draftChoices[Math.max(0, Math.min(S.draftChoices.length - 1, idx))];
    for (const pl of S.players) {
      if (!pl.draftPerks) pl.draftPerks = { ricochet:0, chain:0, incendiary:0, leech:0, cryo_nova:0, choke:0, cluster:0, pierce:0 };
      pl.draftPerks[choice.id] = (pl.draftPerks[choice.id] || 0) + choice.power;
    }
    S.draftActive = false;
    S.draftChoices = [];
    S.waveTimer = 1.8;
    DS.audio.play('perk_buy', false);
    if (DS.ui.hideDraft) DS.ui.hideDraft();
    emitFx({ k:'banner', t:`◆ AUGMENT: ${choice.name} (${choice.rarity.toUpperCase()})!` });
  }

  function tickDraft(dt) {
    const S = DS.state;
    if (!S.draftActive) return;
    S.draftTimer -= dt;
    if (DS.ui.updateDraftTimer) DS.ui.updateDraftTimer(Math.max(0, S.draftTimer));
    if (S.draftTimer <= 0) {
      const rank = { mythic:3, rare:2, common:1 };
      let bestIdx = 0;
      for (let i = 1; i < S.draftChoices.length; i++) {
        if ((rank[S.draftChoices[i].rarity] || 0) > (rank[S.draftChoices[bestIdx].rarity] || 0)) bestIdx = i;
      }
      pickDraftPerk(bestIdx);
    }
  }

  function setupMapObjects(mapId) {
    DS.state.braziers = []; DS.state.candles = []; DS.state.barrels = [];
    DS.state.destructibleCrates = [];
    DS.state.coins = []; DS.state.pings = []; DS.state.grenades = [];
    if (mapId === 'bunker') {
      for (const b of [{x:285,y:270},{x:515,y:270},{x:400,y:160},{x:400,y:380},{x:160,y:270}]) {
        DS.state.braziers.push({ id:DS.state.nextId++, x:b.x, y:b.y, floor:0, litTimer:0 });
      }
      DS.state.pickups.push({ id:DS.state.nextId++, type:'weapon_crate', weaponKey:'flamethrower', x:345, y:270, z:0, floor:0, bob:0, ttl:120, maxTtl:120 });
    } else if (mapId === 'outpost') {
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

  function detonateExplosion(x, y, z, floor, rad, maxDmg, isBarrel = false, attacker = null, elemKind = null, clusterCount = 0) {
    emitFx({ k:'explosion', x, y, z, f:floor, maxR:rad, shk:isBarrel ? 3.8 : 3.2 });
    igniteNearby(x, y, floor, rad * 0.85);
    for (const zo of DS.state.zombies) {
      if (zo.floor !== floor || zo.hp <= 0) continue;
      const dx = zo.x - x, dy = zo.y - y, d = Math.hypot(dx, dy);
      if (d <= rad) {
        const falloff = 1 - (d / rad) * 0.55, a = Math.atan2(dy, dx);
        damageZombie(zo, maxDmg * falloff, Math.cos(a) * 75, Math.sin(a) * 75, true, true, attacker);
        if (isBarrel || elemKind === 'flame_bolt') zo.burnTimer = Math.max(zo.burnTimer, 3.5);
        if (elemKind === 'cryo_bolt') zo.slowTimer = Math.max(zo.slowTimer, 4.0);
      }
    }
    for (const br of DS.state.barrels) {
      if (br.exploded || br.dead || br.floor !== floor) continue;
      if (Math.hypot(br.x - x, br.y - y) <= rad * 0.85) {
        br.exploded = true; br.dead = true;
        detonateExplosion(br.x, br.y, br.z, br.floor, 58, 140, true, attacker);
      }
    }
    if (clusterCount > 0) {
      for (let k = 0; k < clusterCount; k++) {
        const a = Math.random() * Math.PI * 2, s = 70 + Math.random() * 45;
        DS.state.grenades.push({
          id:DS.state.nextId++, ownerId:attacker ? attacker.id : 1,
          x, y, z:z + 4, floor, vx:Math.cos(a) * s, vy:Math.sin(a) * s, vz:68,
          fuse:0.42, blastDmg:65, rad:36, elemKind:'flame_bolt', clusterCount:0
        });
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

  // Rare stand-to-capture GOLD CHEST on open floor areas (NEVER inside stairwells!)
  function spawnGoldSupplyChest() {
    if (DS.state.pickups.some(pk => pk.type === 'supply_chest')) return;
    const spots = (DS.GOLD_CHEST_SPOTS && DS.GOLD_CHEST_SPOTS[DS.state.mapId]) || DS.map.getCrateSpots(DS.state.mapId);
    const sp = spots[Math.floor(Math.random() * spots.length)];
    DS.state.pickups.push({
      id:DS.state.nextId++, type:'supply_chest',
      x:sp.x, y:sp.y, z:sp.floor * C.FLOOR_HEIGHT, floor:sp.floor,
      bob:0, ttl:55, maxTtl:55, captureProg:0, captureTime:2.5
    });
    DS.audio.play('coin', true);
    emitFx({ k:'banner', t:`★ RARE GOLD CHEST (${sp.floor + 1}F — STAND TO CAPTURE)!` });
  }

  function spawnCandlePickup() {
    if (DS.state.mapId !== 'bunker') return;
    if (DS.state.pickups.filter(pk => pk.type === 'candle').length >= 2) return;
    const corners = [{x:95,y:95},{x:705,y:95},{x:95,y:445},{x:705,y:445},{x:210,y:160},{x:590,y:380}];
    const sp = corners[Math.floor(Math.random() * corners.length)];
    DS.state.pickups.push({ id:DS.state.nextId++, type:'candle', x:sp.x, y:sp.y, z:0, floor:0, bob:0, ttl:90, maxTtl:90 });
  }

  function startNextWave() {
    const S = DS.state, w = S.wave, pc = S.players.length;
    S.waveState = 'active';
    S.zombiesToSpawn = 7 + Math.floor(w * 3.4) + (pc - 1) * 4;
    S.spawnTimer = 0.4;
    spawnBarrels();
    DS.storage.saveBestWave(w, S.mapId, S.difficulty);

    let respawnedAny = false;
    const b = DS.map.getSpawnBase(S.mapId);
    S.players.forEach((pl, idx) => {
      if (pl.reconnecting) return;
      if (pl.dead || pl.downed) {
        respawnedAny = true;
        const off = [[-16,0],[16,0],[-16,20],[16,20]][idx % 4];
        pl.dead = false; pl.downed = false; pl.isBeingRevived = false; pl.bleedTimer = 0; pl.reviveProgress = 0;
        pl.hp = pl.maxHp; pl.armor = pl.maxArmor;
        pl.x = b.x + off[0]; pl.y = b.y + off[1]; pl.floor = 0; pl.z = 0;
        pl.invuln = 2.0; pl.justRespawned = true;
      }
    });
    if (respawnedAny) emitFx({ k:'burst', x:b.x, y:b.y, z:4, c:'#34c768', n:14, s:45 });

    const bossDef = DS.getBossForWave(w, S.difficulty);
    if (bossDef) {
      spawnZombie(bossDef.type, null, null, 0, bossDef.apex);
      DS.audio.play('boss', true);
      const tag = (bossDef.apex ? '[APEX] ' : '') + bossDef.name;
      emitFx({ k:'banner', t:`WAVE ${w} — ${tag}!` });
    } else if (S.mapId === 'city' && w === 11) {
      emitFx({ k:'banner', t:'WAVE 11 — NIGHT RAINSTORM!' });
    } else {
      emitFx({ k:'banner', t:respawnedAny ? `WAVE ${w} // SQUAD REINFORCED!` : `WAVE ${w} / ${S.maxWaves} INCOMING` });
    }
  }

  function spawnZombie(forcedType = null, ax = null, ay = null, af = 0, isApex = false) {
    const S = DS.state, w = S.wave, pc = S.players.length;
    const diff = DS.DIFFICULTIES[S.difficulty] || DS.DIFFICULTIES.normal;
    const coopScale = 1 + (pc - 1) * 0.5;
    const spPts = DS.map.getZombieSpawns(S.mapId);
    const sp = ax !== null ? { x:ax, y:ay } : spPts[Math.floor(Math.random() * spPts.length)];

    let type = forcedType;
    if (!type) {
      const r = Math.random();
      const spawnerP = w >= 6 ? Math.min(0.08, 0.02 + (w - 6) * 0.004) : 0;
      const cmdP     = w >= 4 ? Math.min(0.10, 0.03 + (w - 4) * 0.004) : 0;
      const phalP    = w >= 3 ? Math.min(0.16, 0.05 + (w - 3) * 0.008) : 0;
      const breachP  = w >= 4 ? Math.min(0.12, 0.04 + (w - 4) * 0.006) : 0;
      const leapP    = w >= 3 ? Math.min(0.14, 0.05 + (w - 3) * 0.006) : 0;
      const tankP    = w >= 3 ? Math.min(0.12, 0.04 + (w - 3) * 0.005) : 0;
      const spitP    = w >= 3 ? Math.min(0.14, 0.06 + (w - 3) * 0.005) : 0;
      const runP     = w >= 2 ? Math.min(0.24, 0.12 + (w - 2) * 0.008) : 0;

      let acc = spawnerP;
      if (r < acc) type = 'spawner';
      else if (r < (acc += cmdP)) type = 'commander';
      else if (r < (acc += phalP)) type = 'phalanx';
      else if (r < (acc += breachP)) type = 'breacher';
      else if (r < (acc += leapP)) type = 'leaper';
      else if (r < (acc += tankP)) type = 'tank';
      else if (r < (acc += spitP)) type = 'spitter';
      else if (r < (acc += runP)) type = 'runner';
      else type = 'walker';

      if ((type === 'walker' || type === 'runner') && w >= 15) {
        const kevChance = Math.min(0.65, 0.20 + diff.armorChance + (w - 15) * 0.01);
        if (Math.random() < kevChance) type = type + '_kevlar';
      }
    }

    const scale = (1 + (w - 1) * 0.085) * coopScale * diff.hpMult;
    const spdScale = diff.spdMult, dmgScale = diff.dmgMult;

    let hp, spd, dmg, rad, ar;
    const bossDef = DS.BOSS_INFO[type];
    const isBoss = !!bossDef;
    if (bossDef) {
      const waveBoost = 1 + Math.max(0, w - 10) * 0.015;
      hp = Math.round(bossDef.hp * coopScale * diff.hpMult * waveBoost * (isApex ? 1.45 : 1.0));
      spd = bossDef.speed * spdScale * (isApex ? 1.15 : 1.0);
      dmg = Math.round(bossDef.dmg * dmgScale * (isApex ? 1.2 : 1.0));
      rad = bossDef.rad; ar = bossDef.ar;
    } else if (type === 'spawner') { hp = Math.round(280 * scale); spd = 24 * spdScale; dmg = Math.round(16 * dmgScale); rad = 8; ar = 14; }
    else if (type === 'commander') { hp = Math.round(180 * scale); spd = 34 * spdScale; dmg = Math.round(14 * dmgScale); rad = 7; ar = 13; }
    else if (type === 'phalanx') { hp = Math.round(190 * scale); spd = 31 * spdScale; dmg = Math.round(18 * dmgScale); rad = 7; ar = 13; }
    else if (type === 'breacher') { hp = Math.round(42 * scale); spd = 62 * spdScale; dmg = Math.round(16 * dmgScale); rad = 6; ar = 11; }
    else if (type === 'leaper') { hp = Math.round(48 * scale); spd = 52 * spdScale; dmg = Math.round(14 * dmgScale); rad = 5.5; ar = 12; }
    else if (type === 'tank') { hp = Math.round(240 * scale); spd = (27 + Math.min(8, w * 0.4)) * spdScale; dmg = Math.round(22 * dmgScale); rad = 7.5; ar = 14; }
    else if (type === 'runner_kevlar') { hp = Math.round(68 * scale); spd = (58 + Math.min(14, w * 0.6)) * spdScale; dmg = Math.round(12 * dmgScale); rad = 5.2; ar = 10; }
    else if (type === 'walker_kevlar') { hp = Math.round(105 * scale); spd = (38 + Math.min(10, w * 0.5)) * spdScale; dmg = Math.round(14 * dmgScale); rad = 5.8; ar = 11; }
    else if (type === 'runner') { hp = Math.round(38 * scale); spd = (56 + Math.min(14, w * 0.7)) * spdScale; dmg = Math.round(10 * dmgScale); rad = 5; ar = 10; }
    else if (type === 'spitter') { hp = Math.round(48 * scale); spd = (36 + Math.min(9, w * 0.4)) * spdScale; dmg = Math.round(11 * dmgScale); rad = 5.5; ar = 11; }
    else { hp = Math.round(56 * scale); spd = (37 + Math.random() * 8 + Math.min(10, w * 0.5)) * spdScale; dmg = Math.round(12 * dmgScale); rad = 5.5; ar = 11; }

    S.zombies.push({
      id:S.nextId++, type, apex:!!isApex, _isBoss:isBoss,
      x:sp.x + (Math.random() - 0.5) * 14, y:sp.y + (Math.random() - 0.5) * 14,
      z:af * C.FLOOR_HEIGHT, floor:af, vx:0, vy:0, radius:rad, angle:0, upperAngle:0, stridePhase:Math.random() * 6,
      targetX:sp.x, targetY:sp.y, targetZ:af * C.FLOOR_HEIGHT, targetAngle:0,
      hp, maxHp:hp, speed:spd, damage:dmg, attackRange:ar,
      state:'chase', stateTimer:0, abilityCd:2.2 + Math.random() * 1.4, abilityPhase:0,
      enraged:false, buffed:false, burnTimer:0, burnTick:0, slowTimer:0, hitFlash:0,
      stuckCount:0, bossStuckTimer:0, bossLastX:sp.x, bossLastY:sp.y,
      slideSign:(Math.random() < 0.5 ? 1 : -1), lungeDirX:0, lungeDirY:0
    });
  }

  function spawnSquadFormation() {
    const S = DS.state, spPts = DS.map.getZombieSpawns(S.mapId);
    const spA = spPts[Math.floor(Math.random() * spPts.length)];
    const spB = spPts[(spPts.indexOf(spA) + 3) % spPts.length];
    const roll = Math.random();

    if (roll < 0.36 && S.zombiesToSpawn >= 4) {
      spawnZombie('phalanx', spA.x - 8, spA.y, 0);
      spawnZombie('phalanx', spA.x + 8, spA.y, 0);
      spawnZombie('spitter', spA.x - 10, spA.y + 14, 0);
      spawnZombie('spitter', spA.x + 10, spA.y + 14, 0);
      S.zombiesToSpawn -= 4;
    } else if (roll < 0.70 && S.zombiesToSpawn >= 4) {
      spawnZombie('leaper', spA.x, spA.y, 0);
      spawnZombie('runner', spA.x + 10, spA.y, 0);
      spawnZombie('leaper', spB.x, spB.y, 0);
      spawnZombie('runner', spB.x - 10, spB.y, 0);
      S.zombiesToSpawn -= 4;
    } else if (S.zombiesToSpawn >= 4) {
      spawnZombie('commander', spA.x, spA.y, 0);
      spawnZombie(S.wave >= 15 ? 'walker_kevlar' : 'walker', spA.x - 12, spA.y + 8, 0);
      spawnZombie(S.wave >= 15 ? 'runner_kevlar' : 'runner', spA.x + 12, spA.y + 8, 0);
      spawnZombie('breacher', spA.x, spA.y - 12, 0);
      S.zombiesToSpawn -= 4;
    } else {
      spawnZombie(); S.zombiesToSpawn--;
    }
  }

  function damageZombie(z, dmg, kx, ky, isAP = false, isExplosive = false, attacker = null, hitFromAngle = null, bypassShield = false) {
    const isBoss = z.type.startsWith('boss_') || z.type.startsWith('mini_');
    let mult = 1.0;

    if ((z.type === 'walker_kevlar' || z.type === 'runner_kevlar') && !isAP && !isExplosive) mult *= 0.65;
    if (z.buffed && z.type !== 'commander') mult *= 0.75;

    let blockedByShield = false;
    if (!bypassShield && !isExplosive && !isAP && hitFromAngle !== null && (z.type === 'phalanx' || z.type === 'boss_goliath')) {
      const incomingFromX = Math.cos(hitFromAngle), incomingFromY = Math.sin(hitFromAngle);
      const faceX = Math.cos(z.upperAngle), faceY = Math.sin(z.upperAngle);
      const dot = -(incomingFromX * faceX + incomingFromY * faceY);
      if (dot > 0.35) { mult *= (z.type === 'boss_goliath' ? 0.25 : 0.20); blockedByShield = true; }
    }

    if ((z.type === 'tank' || isBoss) && isAP) mult *= 1.55;
    if (isBoss && isExplosive) mult *= 0.50;

    const finalDmg = Math.max(1, dmg * mult);
    z.hp -= finalDmg; z.hitFlash = 0.085;
    DS.state.stats.damageDealt += Math.round(finalDmg);
    if (attacker) attacker.damageDealt += Math.round(finalDmg);

    if (isBoss && !z.enraged && z.hp > 0 && z.hp <= z.maxHp * 0.5) {
      z.enraged = true; z.speed = Math.round(z.speed * 1.35); z.abilityCd = 0.6;
      const bDef = DS.BOSS_INFO[z.type];
      DS.audio.play('enrage', true);
      emitFx({ k:'shock', x:z.x, y:z.y, z:z.z, f:z.floor, maxR:78, c:'#ff3838' });
      emitFx({ k:'banner', t:`⚠ ${z.apex ? '[APEX] ' : ''}${bDef ? bDef.name : 'BOSS'} ENRAGED!` });
      if (DS.state.zombies.length < C.MAX_ACTIVE_ZOMBIES - 2) {
        spawnZombie('runner', z.x - 14, z.y + 8, z.floor);
        spawnZombie('runner', z.x + 14, z.y + 8, z.floor);
      }
    }

    const kbResist = isBoss ? 0.08 : z.type === 'tank' || z.type === 'phalanx' ? 0.30 : 1.0;
    z.vx += kx * kbResist; z.vy += ky * kbResist;
    emitFx({ k:'burst', x:z.x, y:z.y, z:z.z, c:blockedByShield ? '#9ee8ff' : (z.type === 'spitter' || z.type === 'spawner' ? '#70e866' : '#b83238'), n:3, s:36 });
    emitFx({ k:'dmg', x:z.x, y:z.y, z:z.z, t:blockedByShield ? `SHIELD ${Math.round(finalDmg)}` : String(Math.round(finalDmg)), c:blockedByShield ? '#88c8ff' : (isAP ? '#48e5ff' : '#ffffff') });
    DS.audio.play('hit', true);

    if (z.hp <= 0) {
      DS.state.stats.kills++;
      if (isBoss) {
        DS.state.stats.bossesKilled = (DS.state.stats.bossesKilled || 0) + 1;
        const isTrue = z.type.startsWith('boss_');
        awardLiveMeta(isTrue ? 90 : 45, isTrue ? 320 : 140);
      } else {
        awardLiveMeta(0, 6);
      }
      if (attacker) {
        attacker.kills++;
        attacker.combo = Math.min(10, (attacker.combo || 0) + 1);
        attacker.comboTimer = 3.5;
        if (attacker.skillBonus && attacker.skillBonus.momMaxStacks > 0) {
          attacker.momentumStacks = Math.min(attacker.skillBonus.momMaxStacks, (attacker.momentumStacks || 0) + 1);
          attacker.momentumTimer = 6.0;
        }
        if (attacker.draftPerks && attacker.draftPerks.leech > 0) {
          attacker.armor = Math.min(attacker.maxArmor, attacker.armor + attacker.draftPerks.leech);
        }
      }
      emitFx({ k:'burst', x:z.x, y:z.y, z:z.z, c:'#8e2428', n:isBoss ? 22 : 8, s:58 });

      if (z.type === 'breacher') {
        emitFx({ k:'explosion', x:z.x, y:z.y, z:z.z, f:z.floor, maxR:48, shk:3.0 });
        for (const zo of DS.state.zombies) if (zo.id !== z.id && zo.floor === z.floor && zo.hp > 0 && Math.hypot(zo.x - z.x, zo.y - z.y) <= 48) { zo.hp -= 75; zo.hitFlash = 0.1; }
        for (const pl of DS.state.players) if (!pl.dead && !pl.downed && !pl.reconnecting && pl.floor === z.floor && Math.hypot(pl.x - z.x, pl.y - z.y) <= 46) damagePlayer(pl, 24, z.x, z.y);
      }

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

  function damageTurret(t, dmg) {
    if (!t || t.hp <= 0) return;
    t.hitFlash = 0.12;
    t.lastHitTime = DS.state.time;
    if (t.armor > 0) {
      const absorb = Math.min(t.armor, dmg * 0.7);
      t.armor = Math.max(0, t.armor - absorb);
      t.hp -= (dmg - absorb);
    } else {
      t.hp -= dmg;
    }
  }

  function damagePlayer(p, dmg, sx, sy) {
    if (p.dead || p.downed || p.reconnecting || p.invuln > 0) return;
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
        p.downed = true; p.bleedTimer = 30.0; p.reviveProgress = 0; p.isBeingRevived = false;
        emitFx({ k:'banner', t:`${p.name} IS DOWN! REVIVE (30s)` });
      } else {
        p.dead = true;
        endMatch(false);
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
    const sl = getActiveSlot(p), eff = DS.getEffectiveWeapon(sl, p.classId, p.reloadMult || null), wep = eff.base;
    const dp = p.draftPerks || {};
    const sb = p.skillBonus;
    const momRof = (sb && p.momentumStacks > 0) ? (1 + p.momentumStacks * sb.momPerKill) : 1.0;

    const isHeavyBuff = (p.classId === 'heavy' && p.buffTimer > 0);
    const isReconBuff = (p.classId === 'recon' && p.buffTimer > 0);
    const chokeMult = 1 + (dp.choke || 0) / 100;
    const dmg = eff.damage * (isReconBuff ? 1.45 : 1.0) * chokeMult;
    const isAP = isHeavyBuff || isReconBuff || (dp.pierce > 0) || wep.kind === 'sniper' || wep.kind === 'gauss' || wep.kind === 'rail';
    const tCol = (eff.tier > 0 && !wep.mythic) ? eff.tracer : (isAP && !wep.mythic ? '#48c9ff' : wep.color);

    sl.ammo--; p.fireTimer = eff.fireRate / momRof; DS.state.stats.shotsFired++;
    const mx = p.x + Math.cos(p.upperAngle) * 10, my = p.y + Math.sin(p.upperAngle) * 10, mz = p.z + 9;
    let vz = 0;
    if (DS.state.mapId === 'city' && p.floor > 0 && aimCtx.targetZ < p.z) {
      vz = (aimCtx.targetZ - mz) / (Math.max(24, Math.hypot(aimCtx.tx - mx, aimCtx.ty - my)) / wep.speed);
    }

    if (wep.kind === 'rail') {
      const len = 290, dx = Math.cos(p.upperAngle), dy = Math.sin(p.upperAngle);
      let ex = mx + dx * len, ey = my + dy * len, ez = Math.max(5, mz + (vz < 0 ? (vz / wep.speed) * len : 0));
      const hits = []; let cf = p.floor;
      for (let d = 6; d <= len; d += 6) {
        const sx = mx + dx * d, sy = my + dy * d, sz = Math.max(5, mz + (vz < 0 ? (vz / wep.speed) * d : 0));
        if (DS.state.mapId === 'city' && cf > 0 && !DS.map.isOnSlab(sx, sy, cf, 'city') && (vz < 0 || sz <= 14)) cf = 0;
        let stop = false;
        for (const w of DS.map.walls[cf] || []) { if (DS.map.isPassThroughWall(w.kind)) continue; if (sx >= w.x && sx <= w.x + w.w && sy >= w.y && sy <= w.y + w.h) { stop = true; break; } }
        if (stop) { ex = sx; ey = sy; ez = sz; emitFx({ k:'burst', x:sx, y:sy, z:sz, c:tCol, n:5, s:40 }); break; }
        for (const br of DS.state.barrels) if (!br.exploded && !br.dead && br.floor === cf && Math.hypot(sx - br.x, sy - br.y) < 7) { br.exploded = true; br.dead = true; detonateExplosion(br.x, br.y, br.z, br.floor, 58, 140, true, p, null, dp.cluster || 0); }
        for (const z of DS.state.zombies) if (z.floor === cf && z.hp > 0 && !hits.includes(z.id) && Math.hypot(sx - z.x, sy - z.y) <= z.radius + 4) {
          hits.push(z.id); damageZombie(z, dmg, dx * wep.knockback, dy * wep.knockback, true, false, p, p.upperAngle, true);
          if (dp.incendiary > 0) z.burnTimer = Math.max(z.burnTimer, 3.5);
        }
      }
      emitFx({ k:'beam', x1:mx, y1:my, z1:mz, x2:ex, y2:ey, z2:ez, c:tCol });
      DS.audio.play(wep.sfx, true);
    } else {
      const basePierce = wep.kind === 'sniper' || wep.kind === 'cryo_bolt' || wep.kind === 'flame_bolt' ? 6
        : wep.kind === 'gauss' ? 5 : (wep.kind === 'flame' || wep.kind === 'cryo' || wep.kind === 'thermal') ? 6 : (isAP ? 4 : 1);
      const pierceCnt = basePierce + (dp.pierce || 0);
      const bounceCnt = (wep.kind === 'grenade' ? 1 : (wep.kind === 'gauss' || wep.kind === 'smart') ? 2 : 0) + (dp.ricochet || 0);
      const spread = (isReconBuff ? wep.spread * 0.35 : wep.spread) * (dp.choke > 0 ? 0.65 : 1.0);

      for (let i = 0; i < wep.pellets; i++) {
        const ang = p.upperAngle + (Math.random() - 0.5) * spread;
        DS.state.bullets.push({
          id:DS.state.nextId++, ownerId:p.id, kind:wep.kind, tier:eff.tier,
          x:mx, y:my, z:mz, prevX:mx, prevY:my, prevZ:mz,
          startFloor:p.floor, floor:p.floor, onStreet:p.floor === 0,
          vx:Math.cos(ang) * wep.speed, vy:Math.sin(ang) * wep.speed, vz,
          dmg, color:tCol, pierce:pierceCnt, kb:wep.knockback, bounces:bounceCnt,
          chainExtra:dp.chain || 0, burnExtra:dp.incendiary || 0, clusterExtra:dp.cluster || 0,
          life:(wep.kind === 'flame' || wep.kind === 'cryo' || wep.kind === 'thermal') ? 0.55 : wep.kind === 'grenade' ? 0.65 : 1.15,
          maxLife:(wep.kind === 'flame' || wep.kind === 'cryo' || wep.kind === 'thermal') ? 0.55 : wep.kind === 'grenade' ? 0.65 : 1.15,
          hitIds:[]
        });
      }
      if ((wep.kind === 'bullet' || wep.kind === 'sniper' || wep.kind === 'smart' || wep.kind === 'tesla') && p.id === DS.net.localPlayerId) {
        spawnCasing(p.x, p.y, p.z, p.floor, p.upperAngle);
      }
      DS.audio.play(wep.sfx, true);
    }
    emitFx({ k:'flash', x:mx, y:my, z:mz, f:p.floor, c:tCol });
    if (sl.ammo === 0) triggerReload(p);
  }

  function stepGuestClient() {
    const S = DS.state, DT = C.DT;
    S.time += DT;
    const p = S.players.find(pl => pl.id === DS.net.localPlayerId);
    if (p && !p.dead && !p.downed && !p.reconnecting) {
      const cls = DS.CLASSES[p.classId] || DS.CLASSES.assault;
      const lb = DS.computeLabBonuses ? DS.computeLabBonuses(DS.storage.getLab()) : { speedMult:1 };
      const pin = DS.ui.getLocalInput(p);
      const spd = cls.speed * lb.speedMult * (p.classId === 'recon' && p.buffTimer > 0 ? 1.25 : 1.0);

      if (p.dashTimer > 0) {
        p.dashTimer = Math.max(0, p.dashTimer - DT);
        const ds = (C.DASH_SPEED || 310) * DT;
        for (let sub = 0; sub < 3; sub++) { p.x += (p.dashDirX * ds) / 3; p.y += (p.dashDirY * ds) / 3; DS.map.resolveCollisions(p, 5.5, S); }
        if (Math.random() < 0.65) spawnDashTrail(p);
      } else {
        p.vx = p.vx * 0.72 + pin.mx * spd * 0.28; p.vy = p.vy * 0.72 + pin.my * spd * 0.28;
        p.x += p.vx * DT; p.y += p.vy * DT;
        DS.map.resolveCollisions(p, 5.5, S);
      }
      if (p.dashCd > 0) p.dashCd = Math.max(0, p.dashCd - DT);
      const sp = Math.hypot(p.vx, p.vy);
      if (sp > 8) { p.legsAngle = lerpAngle(p.legsAngle, Math.atan2(p.vy, p.vx), 0.36); p.stridePhase += (sp / 55) * 0.24; }
      else { p.legsAngle = lerpAngle(p.legsAngle, p.upperAngle, 0.14); p.stridePhase = 0; }
      p.leanX = p.leanX * 0.8 + (p.vx / spd) * 1.1 * 0.2;
      p.leanY = p.leanY * 0.8 + (p.vy / spd) * 0.7 * 0.2;
      p.aimAngle = pin.aimAngle; p.upperAngle = lerpAngle(p.upperAngle, p.aimAngle, 0.35);
      if (p.clientFireCd > 0) p.clientFireCd = Math.max(0, p.clientFireCd - DT);
      const sl = getActiveSlot(p), eff = DS.getEffectiveWeapon(sl, p.classId, p.reloadMult || null);
      if (pin.firing && !p.reloading && sl.ammo > 0 && p.clientFireCd <= 0) {
        p.clientFireCd = eff.fireRate;
        const mx = p.x + Math.cos(p.upperAngle) * 10, my = p.y + Math.sin(p.upperAngle) * 10;
        handleFx({ k:'flash', x:mx, y:my, z:p.z + 9, f:p.floor, c:eff.tracer });
        if (eff.base.kind === 'bullet') spawnCasing(p.x, p.y, p.z, p.floor, p.upperAngle);
        DS.audio.play(eff.base.sfx, false);
      }
    }
    for (const m of S.players) {
      if (m.id === DS.net.localPlayerId || m.dead) continue;
      if (m.dashing && Math.random() < 0.5) spawnDashTrail(m);
      if (m.targetX !== undefined) {
        const d = Math.hypot(m.targetX - m.x, m.targetY - m.y);
        m.x += (m.targetX - m.x) * 0.30; m.y += (m.targetY - m.y) * 0.30; m.z += (m.targetZ - m.z) * 0.30;
        m.upperAngle = lerpAngle(m.upperAngle, m.targetAngle, 0.30);
        if (d > 0.5) { m.vx = (m.targetX - m.x) * 15; m.vy = (m.targetY - m.y) * 15; m.stridePhase += 0.22; } else { m.vx = 0; m.vy = 0; m.stridePhase = 0; }
      }
    }
    for (const z of S.zombies) {
      if (z.targetX !== undefined) {
        const d = Math.hypot(z.targetX - z.x, z.targetY - z.y);
        z.x += (z.targetX - z.x) * 0.30; z.y += (z.targetY - z.y) * 0.30; z.z += (z.targetZ - z.z) * 0.30;
        z.upperAngle = lerpAngle(z.upperAngle, z.targetAngle, 0.30);
        if (d > 0.4) { z.vx = (z.targetX - z.x) * 15; z.vy = (z.targetY - z.y) * 15; z.stridePhase += 0.22; } else { z.vx = 0; z.vy = 0; }
      }
    }
    for (const b of S.bullets) { b.prevX = b.x; b.prevY = b.y; b.prevZ = b.z; b.x += b.vx * DT; b.y += b.vy * DT; }
  }

  function step() {
    const S = DS.state, DT = C.DT;
    if (S.matchEnded) return;
    if (S.draftActive) { tickDraft(DT); return; }

    S.tick++; S.time += DT;
    if (S.tick % 10 === 1) DS.map.rebuildFlowField(S.players);

    if (S.waveState === 'intermission') {
      S.waveTimer -= DT;
      if (S.waveTimer <= 0) startNextWave();
    } else {
      if (S.zombiesToSpawn > 0) {
        S.spawnTimer -= DT;
        if (S.spawnTimer <= 0 && S.zombies.length < C.MAX_ACTIVE_ZOMBIES) {
          S.formationCounter++;
          if (S.wave >= 3 && S.formationCounter % 5 === 0 && S.zombies.length <= C.MAX_ACTIVE_ZOMBIES - 4) spawnSquadFormation();
          else { spawnZombie(); S.zombiesToSpawn--; }
          S.spawnTimer = Math.max(0.24, 1.04 - Math.min(0.75, S.wave * 0.025));
        }
      } else if (S.zombies.length === 0) {
        const clearedW = S.wave;
        awardLiveMeta(25 + clearedW * 5, 80 + clearedW * 12);
        DS.storage.saveBestWave(clearedW, S.mapId, S.difficulty);
        if (clearedW >= S.maxWaves) { endMatch(true); return; }
        S.wave++; S.waveState = 'intermission'; S.waveTimer = 3.2;
        if (shouldTriggerDraft(clearedW)) {
          openDraft(clearedW);
          return;
        }
        emitFx({ k:'banner', t:`WAVE ${clearedW} CLEARED!` });
      }
    }

    S.crateSpawnTimer -= DT;
    if (S.crateSpawnTimer <= 0) {
      if (S.pickups.filter(pk => pk.type === 'weapon_crate').length < 3) spawnCrate();
      S.crateSpawnTimer = 28 + Math.random() * 12;
    }
    S.goldChestTimer -= DT;
    if (S.goldChestTimer <= 0) {
      spawnGoldSupplyChest();
      S.goldChestTimer = 70 + Math.random() * 35;
    }
    if (S.mapId === 'bunker') {
      S.candleSpawnTimer -= DT;
      if (S.candleSpawnTimer <= 0) { spawnCandlePickup(); S.candleSpawnTimer = 28 + Math.random() * 12; }
    }

    if (DS.net.mode === 'host') DS.net.pruneTimedOutClients();

    for (const bz of S.braziers) if (bz.litTimer > 0 && bz.litTimer < 500) bz.litTimer = Math.max(0, bz.litTimer - DT);
    for (let i = S.candles.length - 1; i >= 0; i--) { if (S.candles[i].lit) { S.candles[i].litTimer -= DT; if (S.candles[i].litTimer <= 0) S.candles.splice(i, 1); } }
    for (let i = S.pings.length - 1; i >= 0; i--) { S.pings[i].ttl -= DT; if (S.pings[i].ttl <= 0) S.pings.splice(i, 1); }

    for (let i = S.players.length - 1; i >= 0; i--) {
      const pl = S.players[i];
      if (pl.reconnecting) {
        pl.reconnectTimer -= DT; pl.invuln = 999;
        if (pl.reconnectTimer <= 0) {
          emitFx({ k:'banner', t:`${pl.name} TIMED OUT (REMOVED)` });
          if (DS.net && DS.net.lobbyRoster) DS.net.lobbyRoster = DS.net.lobbyRoster.filter(r => r.id !== pl.id);
          S.players.splice(i, 1);
        }
      }
    }

    let anyAlive = false;
    for (const p of S.players) {
      if (p.dead || p.reconnecting) continue;
      if (p.downed) {
        let hasReviver = false, hasMedic = false;
        for (const m of S.players) {
          if (m.id !== p.id && !m.dead && !m.downed && !m.reconnecting && m.floor === p.floor && Math.hypot(m.x - p.x, m.y - p.y) <= 28) {
            hasReviver = true; if (m.classId === 'medic') hasMedic = true;
          }
        }
        p.isBeingRevived = hasReviver;
        if (hasReviver) {
          p.reviveProgress += DT / (hasMedic ? 1.2 : 2.4);
          if (p.reviveProgress >= 1) {
            p.downed = false; p.isBeingRevived = false; p.bleedTimer = 0; p.reviveProgress = 0;
            p.hp = Math.round(p.maxHp * 0.6); p.armor = Math.round(p.maxArmor * 0.4); p.invuln = 1.5;
            DS.audio.play('revive', true);
            emitFx({ k:'burst', x:p.x, y:p.y, z:p.z, c:'#34c768', n:12, s:40 });
            emitFx({ k:'banner', t:`${p.name} REVIVED!` });
          }
        } else {
          p.bleedTimer -= DT;
          p.reviveProgress = Math.max(0, p.reviveProgress - DT * 0.35);
          if (p.bleedTimer <= 0) { p.dead = true; p.downed = false; p.isBeingRevived = false; emitFx({ k:'banner', t:`${p.name} BLED OUT! RESPAWN NEXT WAVE` }); }
        }
        continue;
      }

      anyAlive = true;
      if (p.momentumTimer > 0) { p.momentumTimer -= DT; if (p.momentumTimer <= 0) p.momentumStacks = 0; }
      const momSpd = (p.skillBonus && p.momentumStacks > 0) ? (1 + p.momentumStacks * p.skillBonus.momPerKill) : 1.0;

      const cls = DS.CLASSES[p.classId], pin = DS.ui.getPlayerInput(p);
      const spd = (p.speed || cls.speed) * momSpd * (p.classId === 'recon' && p.buffTimer > 0 ? 1.25 : 1.0);

      if (p.dashCd > 0) p.dashCd = Math.max(0, p.dashCd - DT);
      if (p.dashTimer > 0) {
        p.dashTimer = Math.max(0, p.dashTimer - DT);
        const ds = (C.DASH_SPEED || 310) * DT;
        for (let sub = 0; sub < 3; sub++) { p.x += (p.dashDirX * ds) / 3; p.y += (p.dashDirY * ds) / 3; DS.map.resolveCollisions(p, 5.5, S); }
        if (S.tick % 2 === 0) spawnDashTrail(p);
      } else {
        let remotePos = null;
        if (p.id !== DS.net.localPlayerId && DS.net.mode === 'host') {
          for (const cd of DS.net.conns.values()) if (cd.playerId === p.id) { remotePos = cd.pos; break; }
        }
        if (remotePos && Math.hypot(remotePos.x - p.x, remotePos.y - p.y) < 120) {
          const oldX = p.x, oldY = p.y;
          p.x += (remotePos.x - p.x) * 0.65; p.y += (remotePos.y - p.y) * 0.65;
          p.vx = (p.x - oldX) / DT; p.vy = (p.y - oldY) / DT;
        } else {
          p.vx = p.vx * 0.72 + pin.mx * spd * 0.28; p.vy = p.vy * 0.72 + pin.my * spd * 0.28;
          p.x += p.vx * DT; p.y += p.vy * DT;
        }
        DS.map.resolveCollisions(p, 5.5, S);
      }

      const sp = Math.hypot(p.vx, p.vy);
      if (sp > 8) { p.legsAngle = lerpAngle(p.legsAngle, Math.atan2(p.vy, p.vx), 0.36); p.stridePhase += (sp / 55) * 0.24; }
      else { p.legsAngle = lerpAngle(p.legsAngle, p.upperAngle, 0.14); p.stridePhase = 0; }
      p.leanX = p.leanX * 0.8 + (p.vx / spd) * 1.1 * 0.2;
      p.leanY = p.leanY * 0.8 + (p.vy / spd) * 0.7 * 0.2;
      p.aimAngle = pin.aimAngle; p.upperAngle = lerpAngle(p.upperAngle, p.aimAngle, 0.32);

      if (p.nades < p.maxNades) { p.nadeRegen += DT / 18; if (p.nadeRegen >= 1) { p.nadeRegen = 0; p.nades++; } } else p.nadeRegen = 0;
      if (p.comboTimer > 0) { p.comboTimer -= DT; if (p.comboTimer <= 0) p.combo = 0; }

      let inMed = false;
      for (const ms of S.medStations) if (ms.floor === p.floor && Math.hypot(p.x - ms.x, p.y - ms.y) <= ms.radius) { inMed = true; p.hp = Math.min(p.maxHp, p.hp + 16 * DT); p.armor = Math.min(p.maxArmor, p.armor + 6 * DT); }
      if (p.skillCd > 0) p.skillCd = Math.max(0, p.skillCd - DT);
      if (p.buffTimer > 0) p.buffTimer = Math.max(0, p.buffTimer - DT);
      if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - DT);
      if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - DT);
      if (p.fireTimer > 0) p.fireTimer = Math.max(0, p.fireTimer - DT);

      const sl = getActiveSlot(p), eff = DS.getEffectiveWeapon(sl, p.classId, p.reloadMult || null);
      if (p.reloading) { p.reloadTimer -= DT * (inMed ? 2 : 1); if (p.reloadTimer <= 0) { p.reloading = false; sl.ammo = eff.magSize; } }
      if (pin.firing && !p.reloading && p.fireTimer <= 0) { if (sl.ammo > 0) fireActiveWeapon(p, pin); else triggerReload(p); }
    }
    if (!anyAlive && S.players.some(p => !p.reconnecting)) { endMatch(false); return; }

    for (let i = S.coins.length - 1; i >= 0; i--) {
      const cn = S.coins[i]; cn.bob += DT * 6; cn.ttl -= DT;
      if (cn.ttl <= 0) { S.coins.splice(i, 1); continue; }
      let nearPl = null, nd = DS.COIN_RULES.magnetRadius;
      for (const pl of S.players) { if (pl.dead || pl.downed || pl.reconnecting || pl.floor !== cn.floor) continue; const d = Math.hypot(pl.x - cn.x, pl.y - cn.y); if (d < nd) { nd = d; nearPl = pl; } }
      if (nearPl) {
        const a = Math.atan2(nearPl.y - cn.y, nearPl.x - cn.x);
        cn.x += Math.cos(a) * 120 * DT; cn.y += Math.sin(a) * 120 * DT;
        if (nd < 11) {
          const val = Math.round(cn.val * (nearPl.bountyMult || 1.0));
          for (const allP of S.players) allP.coins += val;
          DS.audio.play('coin', true);
          emitFx({ k:'dmg', x:cn.x, y:cn.y, z:cn.z, t:`+$${val}`, c:'#ffd447' });
          S.coins.splice(i, 1);
        }
      }
    }

    for (let i = S.grenades.length - 1; i >= 0; i--) {
      const g = S.grenades[i];
      if (g.targetId) {
        const hostZ = S.zombies.find(zz => zz.id === g.targetId && zz.hp > 0);
        if (hostZ) { g.x = hostZ.x + g.offX; g.y = hostZ.y + g.offY; g.z = hostZ.z + 10; g.floor = hostZ.floor; } else g.targetId = 0;
      } else if (!g.stuck) {
        g.x += g.vx * DT; g.y += g.vy * DT; g.vx *= 0.96; g.vy *= 0.96;
        g.vz -= 290 * DT; g.z += g.vz * DT;
        const baseZ = g.floor * C.FLOOR_HEIGHT + 2;
        if (g.z <= baseZ) { g.z = baseZ; g.vz = Math.abs(g.vz) * 0.35; g.vx *= 0.72; g.vy *= 0.72; }
      }
      g.fuse -= DT;
      if (g.fuse <= 0) {
        const ow = S.players.find(pl => pl.id === g.ownerId) || null;
        detonateExplosion(g.x, g.y, g.z, g.floor, g.rad || 64, g.blastDmg || 175, false, ow, g.elemKind || null, g.clusterCount || 0);
        S.grenades.splice(i, 1);
      }
    }

    // ===== TURRETS, MK. II TWIN-RAIL TURRETS & AUTONOMOUS TITAN SIEGE MECH =====
    for (let i = S.turrets.length - 1; i >= 0; i--) {
      const t = S.turrets[i];
      const ow = S.players.find(pl => pl.id === t.ownerId) || null;
      if (t.hitFlash > 0) t.hitFlash = Math.max(0, t.hitFlash - DT);
      if (t.fireTimer > 0) t.fireTimer = Math.max(0, t.fireTimer - DT);

      if (t.kind === 'mech') {
        if (t.missileCd > 0) t.missileCd = Math.max(0, t.missileCd - DT);
        if (t.microCd > 0) t.microCd = Math.max(0, t.microCd - DT);
        if (t.hasPlating && S.time - (t.lastHitTime || 0) >= 4.0 && t.armor < t.maxArmor) {
          t.armor = Math.min(t.maxArmor, t.armor + 35 * DT);
        }

        let nearZ = null, nearD = 99999, farZ = null, farD = 0;
        for (const z of S.zombies) {
          if (z.hp <= 0) continue;
          const d = Math.hypot(z.x - t.x, z.y - t.y);
          if (z.floor === t.floor && d < nearD) { nearD = d; nearZ = z; }
          if (d > farD) { farD = d; farZ = z; }
        }
        if (nearZ) {
          const want = Math.atan2(nearZ.y - t.y, nearZ.x - t.x);
          t.angle = lerpAngle(t.angle, want, 0.16);
          const moveSpd = nearD < 95 ? -28 : (nearD > 130 ? 30 : 0);
          t.vx = Math.cos(want) * moveSpd; t.vy = Math.sin(want) * moveSpd;
          t.x += t.vx * DT; t.y += t.vy * DT;
          if (Math.abs(moveSpd) > 2) t.stridePhase = (t.stridePhase || 0) + 0.16;
          DS.map.resolveCollisions(t, 9, S);

          if (t.fireTimer <= 0 && nearD < 210) {
            t.fireTimer = 0.095;
            const perp = t.angle + Math.PI * 0.5;
            for (const sgn of [-1, 1]) {
              const mx = t.x + Math.cos(t.angle) * 12 + Math.cos(perp) * 5 * sgn;
              const my = t.y + Math.sin(t.angle) * 12 + Math.sin(perp) * 5 * sgn;
              S.bullets.push({
                id:S.nextId++, ownerId:t.ownerId, kind:'bullet', tier:2,
                x:mx, y:my, z:t.z + 12, prevX:mx, prevY:my, prevZ:t.z + 12,
                startFloor:t.floor, floor:t.floor, onStreet:t.floor === 0,
                vx:Math.cos(t.angle) * 390, vy:Math.sin(t.angle) * 390, vz:0,
                dmg:t.dmg, color:'#ffd447', pierce:2, kb:24, bounces:t.elem === 'ricochet' ? 2 : 0,
                chainExtra:t.elem === 'chain' ? 2 : 0, burnExtra:t.elem === 'incendiary' ? 12 : 0,
                isCryo:t.elem === 'cryo', life:1.1, maxLife:1.1, hitIds:[]
              });
              emitFx({ k:'flash', x:mx, y:my, z:t.z + 12, f:t.floor, c:'#ffe07d' });
            }
            DS.audio.play('Gun 3', true);
          }

          if (t.hasPods && t.microCd <= 0 && nearD <= 130) {
            t.microCd = 4.5;
            for (let k = -1; k <= 1; k++) {
              const a = want + k * 0.32;
              S.bullets.push({
                id:S.nextId++, ownerId:t.ownerId, kind:'micro_missile', tier:3, targetId:nearZ.id,
                x:t.x, y:t.y, z:t.z + 16, prevX:t.x, prevY:t.y, prevZ:t.z + 16,
                startFloor:t.floor, floor:t.floor, onStreet:t.floor === 0,
                vx:Math.cos(a) * 190, vy:Math.sin(a) * 190, vz:0,
                dmg:95, color:'#ff9d3b', pierce:1, kb:55, bounces:0, life:1.6, maxLife:1.6, hitIds:[]
              });
            }
            DS.audio.play('Bang 2', true);
          }
        }
        if (t.hasMissiles && t.missileCd <= 0 && (farZ || nearZ)) {
          const mt = farZ || nearZ;
          t.missileCd = 3.5;
          const a = Math.atan2(mt.y - t.y, mt.x - t.x);
          S.bullets.push({
            id:S.nextId++, ownerId:t.ownerId, kind:'homing_missile', tier:3, targetId:mt.id,
            x:t.x, y:t.y, z:t.z + 18, prevX:t.x, prevY:t.y, prevZ:t.z + 18,
            startFloor:mt.floor, floor:mt.floor, onStreet:mt.floor === 0,
            vx:Math.cos(a) * 185, vy:Math.sin(a) * 185, vz:0,
            dmg:175, color:'#38d2ff', pierce:1, kb:70, bounces:0, life:3.2, maxLife:3.2, hitIds:[]
          });
          DS.audio.play('Explosion1', true);
        }
      } else {
        const isMk2 = t.kind === 'mk2';
        let tgt = null, bd = isMk2 ? 235 : 185;
        for (const z of S.zombies) { if (z.floor !== t.floor || z.hp <= 0) continue; const d = Math.hypot(z.x - t.x, z.y - t.y); if (d < bd && DS.map.hasLOS(t.x, t.y, z.x, z.y, t.floor)) { bd = d; tgt = z; } }
        if (tgt) {
          const want = Math.atan2(tgt.y - t.y, tgt.x - t.x); t.angle = lerpAngle(t.angle, want, 0.20);
          if (Math.abs(((want - t.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.3 && t.fireTimer <= 0) {
            t.fireTimer = isMk2 ? 0.13 : 0.15;
            const perp = t.angle + Math.PI * 0.5;
            const offsets = isMk2 ? [-3.5, 3.5] : [0];
            for (const off of offsets) {
              const m2x = t.x + Math.cos(t.angle) * 10 + Math.cos(perp) * off;
              const m2y = t.y + Math.sin(t.angle) * 10 + Math.sin(perp) * off;
              S.bullets.push({
                id:S.nextId++, ownerId:t.ownerId, kind:'bullet', tier:isMk2 ? 2 : 0,
                x:m2x, y:m2y, z:t.z + 8, prevX:m2x, prevY:m2y, prevZ:t.z + 8,
                startFloor:t.floor, floor:t.floor, onStreet:t.floor === 0,
                vx:Math.cos(t.angle) * (isMk2 ? 430 : 345), vy:Math.sin(t.angle) * (isMk2 ? 430 : 345), vz:0,
                dmg:t.dmg || (isMk2 ? 30 : 16), color:isMk2 ? '#5ce1ff' : '#a6ff78',
                pierce:isMk2 ? 3 : 1, kb:isMk2 ? 24 : 14, bounces:t.elem === 'ricochet' ? 2 : 0,
                chainExtra:t.elem === 'chain' ? 2 : 0, burnExtra:t.elem === 'incendiary' ? 10 : 0,
                isCryo:t.elem === 'cryo', life:1.1, maxLife:1.1, hitIds:[]
              });
              emitFx({ k:'flash', x:m2x, y:m2y, z:t.z + 8, f:t.floor, c:isMk2 ? '#9ef5ff' : '#c4ff9e' });
            }
            DS.audio.play(isMk2 ? 'gauss' : 'turret', true);
          }
        }
      }
      if (t.hp <= 0) {
        emitFx({ k:'explosion', x:t.x, y:t.y, z:t.z, f:t.floor, maxR:t.kind === 'mech' ? 72 : 34, shk:2.8 });
        if (t.kind === 'mech' && ow && ow.id === DS.net.localPlayerId) DS.ui.showToast('TITAN SIEGE MECH DESTROYED!');
        S.turrets.splice(i, 1);
      }
    }

    for (let i = S.medStations.length - 1; i >= 0; i--) { const ms = S.medStations[i]; ms.timer -= DT; ms.pulse = (ms.pulse + DT * 1.4) % 1; if (ms.timer <= 0) S.medStations.splice(i, 1); }
    for (let i = S.acidPools.length - 1; i >= 0; i--) {
      const ap = S.acidPools[i]; ap.timer -= DT; ap.tick += DT;
      if (ap.tick >= 0.35) { ap.tick = 0; for (const pl of S.players) if (!pl.dead && !pl.downed && !pl.reconnecting && pl.floor === ap.floor && Math.hypot(pl.x - ap.x, pl.y - ap.y) <= ap.radius) damagePlayer(pl, 8, ap.x, ap.y); }
      if (ap.timer <= 0) S.acidPools.splice(i, 1);
    }
    for (let i = S.mortars.length - 1; i >= 0; i--) {
      const m = S.mortars[i]; m.timer -= DT;
      if (m.timer <= 0) {
        emitFx({ k:'explosion', x:m.x, y:m.y, z:m.floor * C.FLOOR_HEIGHT, f:m.floor, maxR:m.radius, shk:3.0 });
        for (const pl of S.players) if (!pl.dead && !pl.downed && !pl.reconnecting && pl.floor === m.floor && Math.hypot(pl.x - m.x, pl.y - m.y) <= m.radius) damagePlayer(pl, 28, m.x, m.y);
        for (const t of S.turrets) if (t.floor === m.floor && Math.hypot(t.x - m.x, t.y - m.y) <= m.radius) damageTurret(t, 45);
        S.mortars.splice(i, 1);
      }
    }

    for (let i = S.bullets.length - 1; i >= 0; i--) {
      const b = S.bullets[i]; b.prevX = b.x; b.prevY = b.y; b.prevZ = b.z;
      if ((b.kind === 'homing_missile' || b.kind === 'micro_missile') && S.zombies.length > 0) {
        let tgt = S.zombies.find(z => z.id === b.targetId && z.hp > 0);
        if (!tgt) tgt = S.zombies.find(z => z.hp > 0 && (b.kind === 'homing_missile' || z.floor === b.floor));
        if (tgt) {
          b.floor = tgt.floor; b.z = tgt.z + 10;
          const curA = Math.atan2(b.vy, b.vx), wantA = Math.atan2(tgt.y - b.y, tgt.x - b.x);
          const nextA = lerpAngle(curA, wantA, b.kind === 'homing_missile' ? 0.14 : 0.22);
          const spd = Math.hypot(b.vx, b.vy) || 190;
          b.vx = Math.cos(nextA) * spd; b.vy = Math.sin(nextA) * spd;
        }
      }
      b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT; b.life -= DT;
      if (b.kind === 'grenade') { b.vx *= 0.985; b.vy *= 0.985; }
      if (b.kind === 'flame' || b.kind === 'thermal' || b.kind === 'flame_bolt' || b.burnExtra > 0) igniteNearby(b.x, b.y, b.floor, 14);
      if (S.mapId === 'city' && !b.onStreet && b.startFloor > 0 && b.kind !== 'homing_missile' && !DS.map.isOnSlab(b.x, b.y, b.startFloor, 'city')) {
        if (b.vz >= -20) b.vz = -135;
        if (b.z <= 16) { b.onStreet = true; b.floor = 0; if (b.z < 5) { b.z = 5; b.vz = 0; } }
      } else if (b.onStreet && b.z < 5) { b.z = 5; b.vz = 0; }

      let hw = false;
      if (b.kind !== 'homing_missile') {
        for (const w of DS.map.walls[b.floor] || []) {
          if (DS.map.isPassThroughWall(w.kind)) continue;
          if (b.x >= w.x && b.x <= w.x + w.w && b.y >= w.y && b.y <= w.y + w.h) {
            if (b.bounces > 0) {
              b.bounces--;
              if (Math.abs(b.prevX - Math.max(w.x, Math.min(b.prevX, w.x + w.w))) > 0.5) b.vx = -b.vx * 0.85; else b.vy = -b.vy * 0.85;
              b.x = b.prevX; b.y = b.prevY;
              if (b.kind === 'smart') {
                const nearZ = S.zombies.find(zz => zz.floor === b.floor && zz.hp > 0 && Math.hypot(zz.x - b.x, zz.y - b.y) < 140);
                if (nearZ) { const spd = Math.hypot(b.vx, b.vy), a = Math.atan2(nearZ.y - b.y, nearZ.x - b.x); b.vx = Math.cos(a) * spd; b.vy = Math.sin(a) * spd; }
              }
            } else hw = true;
            break;
          }
        }
      }
      const ow = S.players.find(pl => pl.id === b.ownerId) || null;
      let hb = false;
      for (const br of S.barrels) if (!br.exploded && !br.dead && br.floor === b.floor && Math.hypot(b.x - br.x, b.y - br.y) <= 7) {
        hb = true; br.hp -= b.dmg;
        if (br.hp <= 0 || b.kind === 'rocket' || b.kind === 'cluster_rocket' || b.kind === 'grenade' || b.kind === 'flame') {
          br.exploded = true; br.dead = true; detonateExplosion(br.x, br.y, br.z, br.floor, 58, 140, true, ow, null, b.clusterExtra || 0);
        }
        break;
      }
      if (hw || hb || b.life <= 0 || b.x < 0 || b.x > C.WORLD_W || b.y < 0 || b.y > C.WORLD_H) {
        if ((b.kind === 'rocket' || b.kind === 'grenade' || b.kind === 'cluster_rocket' || b.kind === 'homing_missile' || b.kind === 'micro_missile') && !hb) {
          const r = b.kind === 'grenade' || b.kind === 'micro_missile' ? 44 : 58;
          detonateExplosion(b.x, b.y, b.z, b.floor, r, b.dmg, false, ow, null, (b.kind === 'cluster_rocket' ? 3 : 0) + (b.clusterExtra || 0));
        } else if ((b.kind === 'xbolt' || b.kind === 'cryo_bolt' || b.kind === 'flame_bolt') && hw) {
          S.grenades.push({ id:S.nextId++, ownerId:b.ownerId, x:b.x, y:b.y, z:b.z, floor:b.floor, vx:0, vy:0, vz:0, stuck:true, fuse:0.9, blastDmg:120, rad:46, elemKind:b.kind, clusterCount:b.clusterExtra || 0 });
        } else if (hw) emitFx({ k:'burst', x:b.x, y:b.y, z:b.z, c:'#d8c9a8', n:3, s:28 });
        S.bullets.splice(i, 1); continue;
      }

      const pad = (b.kind === 'flame' || b.kind === 'cryo' || b.kind === 'thermal') ? 6 : 3;
      let rem = false;
      for (let zi = S.zombies.length - 1; zi >= 0; zi--) {
        const z = S.zombies[zi];
        if (z.floor !== b.floor || z.hp <= 0 || b.hitIds.includes(z.id)) continue;
        if (Math.hypot(b.x - z.x, b.y - z.y) <= z.radius + pad) {
          if (b.kind === 'rocket' || b.kind === 'grenade' || b.kind === 'cluster_rocket' || b.kind === 'homing_missile' || b.kind === 'micro_missile') {
            const r = b.kind === 'grenade' || b.kind === 'micro_missile' ? 44 : 58;
            detonateExplosion(b.x, b.y, b.z, b.floor, r, b.dmg, false, ow, null, (b.kind === 'cluster_rocket' ? 3 : 0) + (b.clusterExtra || 0));
            S.bullets.splice(i, 1); rem = true; break;
          }
          b.hitIds.push(z.id);
          const bs = Math.hypot(b.vx, b.vy) || 1, bAng = Math.atan2(b.vy, b.vx);
          const bypassShield = (b.startFloor > b.floor) || b.kind === 'sniper' || b.kind === 'gauss' || b.kind === 'rail';
          const isAP = (b.pierce > 1 && b.kind !== 'flame' && b.kind !== 'cryo') || b.kind === 'sniper' || b.kind === 'gauss' || b.kind === 'smart';
          const hitDmg = b.kind === 'smart' ? b.dmg * 1.4 : b.dmg;

          damageZombie(z, hitDmg, (b.vx / bs) * b.kb, (b.vy / bs) * b.kb, isAP, false, ow, bAng, bypassShield);
          if ((b.tier || 0) >= 3) emitFx({ k:'burst', x:b.x, y:b.y, z:b.z, c:'#ff6b3d', n:4, s:48 });
          if (b.kind === 'flame' || b.burnExtra > 0) z.burnTimer = Math.max(z.burnTimer, 3.5);
          if (b.kind === 'cryo' || b.isCryo) z.slowTimer = Math.max(z.slowTimer, 3.5);
          if (b.kind === 'thermal') { z.burnTimer = 3.5; z.slowTimer = 3.5; if (z.hp <= 0) detonateExplosion(z.x, z.y, z.z, z.floor, 38, 65, false, ow, 'cryo_bolt'); }

          const chainMax = (b.kind === 'tesla' ? 3 : 0) + (b.chainExtra || 0);
          if (chainMax > 0) {
            let chained = 0;
            for (const oz of S.zombies) {
              if (oz.id !== z.id && oz.floor === b.floor && oz.hp > 0 && Math.hypot(oz.x - z.x, oz.y - z.y) <= 58) {
                emitFx({ k:'beam', x1:z.x, y1:z.y, z1:z.z + 10, x2:oz.x, y2:oz.y, z2:oz.z + 10, c:'#66f0ff' });
                damageZombie(oz, b.dmg * 0.55, 0, 0, true, false, ow, null, true);
                if (++chained >= chainMax) break;
              }
            }
          }
          if (b.kind === 'plasma') {
            emitFx({ k:'burst', x:b.x, y:b.y, z:b.z, c:'#5ce1ff', n:7, s:44 });
            for (const oz of S.zombies) if (oz.id !== z.id && oz.floor === b.floor && oz.hp > 0 && Math.hypot(oz.x - b.x, oz.y - b.y) <= 22) damageZombie(oz, b.dmg * 0.5, 0, 0, false, false, ow);
          }
          if ((b.kind === 'xbolt' || b.kind === 'cryo_bolt' || b.kind === 'flame_bolt') && !b.pinned) {
            b.pinned = true;
            S.grenades.push({ id:S.nextId++, ownerId:b.ownerId, x:b.x, y:b.y, z:z.z + 10, floor:b.floor, vx:0, vy:0, vz:0, targetId:z.id, offX:b.x - z.x, offY:b.y - z.y, fuse:b.kind === 'xbolt' ? 1.0 : 0.75, blastDmg:b.kind === 'xbolt' ? 120 : 145, rad:46, elemKind:b.kind, clusterCount:b.clusterExtra || 0 });
          }

          if (b.bounces > 0) {
            b.bounces--;
            const nz = S.zombies.find(oz => !b.hitIds.includes(oz.id) && oz.floor === b.floor && oz.hp > 0 && Math.hypot(oz.x - b.x, oz.y - b.y) < 110);
            if (nz) { const spd = Math.hypot(b.vx, b.vy), a = Math.atan2(nz.y - b.y, nz.x - b.x); b.vx = Math.cos(a) * spd; b.vy = Math.sin(a) * spd; continue; }
          }
          b.pierce--; if (b.pierce <= 0) { S.bullets.splice(i, 1); rem = true; break; }
        }
      }
      if (rem) continue;
    }

    for (let i = S.enemyProjectiles.length - 1; i >= 0; i--) {
      const ep = S.enemyProjectiles[i]; ep.x += ep.vx * DT; ep.y += ep.vy * DT; ep.life -= DT;
      let hit = false;
      for (const w of DS.map.walls[ep.floor] || []) { if (DS.map.isPassThroughWall(w.kind)) continue; if (ep.x >= w.x && ep.x <= w.x + w.w && ep.y >= w.y && ep.y <= w.y + w.h) { hit = true; break; } }
      if (!hit) for (const pl of S.players) if (!pl.dead && !pl.downed && !pl.reconnecting && ep.floor === pl.floor && Math.hypot(ep.x - pl.x, ep.y - pl.y) <= 7) { damagePlayer(pl, ep.dmg, ep.x - ep.vx, ep.y - ep.vy); hit = true; break; }
      if (!hit) for (const t of S.turrets) if (t.floor === ep.floor && Math.hypot(ep.x - t.x, ep.y - t.y) <= (t.kind === 'mech' ? 12 : 8)) { damageTurret(t, ep.dmg); hit = true; break; }
      if (hit || ep.life <= 0) {
        emitFx({ k:'burst', x:ep.x, y:ep.y, z:ep.z, c:ep.color || '#70e866', n:6, s:36 });
        if (ep.leavesPool && S.acidPools.length < 18) S.acidPools.push({ x:ep.x, y:ep.y, floor:ep.floor, radius:18, timer:4.8, tick:0 });
        S.enemyProjectiles.splice(i, 1);
      }
    }

    for (let i = S.zombies.length - 1; i >= 0; i--) if (S.zombies[i].hp <= 0) S.zombies.splice(i, 1);
    for (let i = S.barrels.length - 1; i >= 0; i--) if (S.barrels[i].dead) S.barrels.splice(i, 1);

    const commanders = S.zombies.filter(z => z.type === 'commander' && z.hp > 0);
    for (const z of S.zombies) {
      z.buffed = false;
      for (const cmd of commanders) if (cmd.id !== z.id && cmd.floor === z.floor && Math.hypot(z.x - cmd.x, z.y - cmd.y) <= 88) { z.buffed = true; break; }
    }

    for (let i = 0; i < S.zombies.length; i++) {
      const z = S.zombies[i];
      if (z.hitFlash > 0) z.hitFlash = Math.max(0, z.hitFlash - DT);
      if (z.slowTimer > 0) z.slowTimer = Math.max(0, z.slowTimer - DT);
      const sm = (z.slowTimer > 0 ? 0.5 : 1.0) * (z.buffed ? 1.3 : 1.0);
      const cdMult = (z.enraged ? 1.45 : 1.0) * (z.apex ? 1.25 : 1.0);
      if (z.abilityCd > 0) z.abilityCd = Math.max(0, z.abilityCd - DT * sm * cdMult);
      if (z.burnTimer > 0) { z.burnTimer -= DT; z.burnTick += DT; if (z.burnTick >= 0.35) { z.burnTick = 0; damageZombie(z, 10, 0, 0, false, false, null); if (z.hp <= 0) continue; } }

      let tgt = null, bd = 99999;
      for (const pl of S.players) { if (pl.dead || pl.downed || pl.reconnecting) continue; const d = (z.floor === pl.floor ? 0 : 350) + Math.hypot(pl.x - z.x, pl.y - z.y); if (d < bd) { bd = d; tgt = pl; } }
      for (const t of S.turrets) { if (t.floor !== z.floor) continue; const d = Math.hypot(t.x - z.x, t.y - z.y) * (t.kind === 'mech' ? 0.85 : 1.0); if (d < bd) { bd = d; tgt = t; } }
      if (!tgt) tgt = S.players.find(pl => !pl.reconnecting) || S.players[0];
      if (!tgt) continue;
      const dtt = Math.hypot(tgt.x - z.x, tgt.y - z.y), sf = z.floor === tgt.floor;

      const wp = !sf && DS.map.getStairEntranceWaypoint ? DS.map.getStairEntranceWaypoint(z.x, z.y, z.floor, tgt.floor) : null;
      const inStrictStair = !!(wp && wp.onStair);

      let isDashing = false;
      if (z.state === 'brute_charge_windup' || z.state === 'stalker_dash_windup' || z.state === 'leap_windup') {
        z.stateTimer -= DT * sm; z.vx *= 0.7; z.vy *= 0.7;
        if (z.stateTimer <= 0) {
          const isL = z.state === 'leap_windup', isS = z.state === 'stalker_dash_windup';
          z.state = isL ? 'leap' : isS ? 'stalker_dash' : 'brute_charge';
          z.stateTimer = isL ? 0.28 : isS ? 0.32 : 0.62;
          const s = (isL ? 210 : isS ? 235 : 190) * (z.enraged ? 1.2 : 1.0);
          z.vx = z.lungeDirX * s; z.vy = z.lungeDirY * s;
        }
      } else if (z.state === 'brute_charge' || z.state === 'stalker_dash' || z.state === 'leap') {
        isDashing = true; z.stateTimer -= DT;
        const s = (z.state === 'leap' ? 210 : z.state === 'stalker_dash' ? 235 : 190) * (z.enraged ? 1.2 : 1.0);
        z.vx = z.lungeDirX * s * sm; z.vy = z.lungeDirY * s * sm;
        if (sf && dtt <= z.attackRange + 5) {
          if (tgt.slots) damagePlayer(tgt, z.damage * 1.25, z.x, z.y); else damageTurret(tgt, z.damage * 1.25);
          if (z.state === 'brute_charge') emitFx({ k:'shock', x:z.x, y:z.y, z:z.z, f:z.floor, maxR:64, c:'#ff5252' });
          z.state = 'recover'; z.stateTimer = 0.36;
        } else if (z.stateTimer <= 0) {
          if (z.state === 'brute_charge') { emitFx({ k:'shock', x:z.x, y:z.y, z:z.z, f:z.floor, maxR:64, c:'#ff5252' }); for (const pl of S.players) if (!pl.dead && !pl.downed && !pl.reconnecting && pl.floor === z.floor && Math.hypot(pl.x - z.x, pl.y - z.y) <= 64) damagePlayer(pl, 24, z.x, z.y); }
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
          emitFx({ k:'shock', x:z.x, y:z.y, z:z.z, f:z.floor, maxR:80, c:'#ffaa33' }); DS.audio.play('boss', true);
          for (const pl of S.players) if (!pl.dead && !pl.downed && !pl.reconnecting && pl.floor === z.floor && Math.hypot(pl.x - z.x, pl.y - z.y) <= 80) damagePlayer(pl, 30, z.x, z.y);
          for (const t of S.turrets) if (t.floor === z.floor && Math.hypot(t.x - z.x, t.y - z.y) <= 80) damageTurret(t, 45);
          z.state = 'recover'; z.stateTimer = 0.38;
        }
      } else if (z.state === 'goliath_barrage_windup') {
        z.stateTimer -= DT * sm; z.vx *= 0.7; z.vy *= 0.7;
        if (z.stateTimer <= 0) {
          const ba = Math.atan2(tgt.y - z.y, tgt.x - z.x);
          for (let k = -2; k <= 2; k++) { const a = ba + k * 0.14; S.enemyProjectiles.push({ x:z.x + Math.cos(a) * 14, y:z.y + Math.sin(a) * 14, z:z.z + 14, floor:z.floor, vx:Math.cos(a) * 195, vy:Math.sin(a) * 195, dmg:18, life:1.2, leavesPool:false, color:'#ff5544' }); }
          DS.audio.play('Gun 3', true);
          z.state = 'recover'; z.stateTimer = 0.4;
        }
      } else if (z.state === 'archon_laser_windup') {
        z.stateTimer -= DT * sm; z.vx *= 0.7; z.vy *= 0.7;
        if (z.stateTimer <= 0) {
          const a = z.angle, ex = z.x + Math.cos(a) * 240, ey = z.y + Math.sin(a) * 240;
          emitFx({ k:'beam', x1:z.x, y1:z.y, z1:z.z + 16, x2:ex, y2:ey, z2:z.z + 12, c:'#ff3864' });
          DS.audio.play('Laser Blast 5', true);
          for (const pl of S.players) {
            if (!pl.dead && !pl.downed && !pl.reconnecting && pl.floor === z.floor) {
              const dx = ex - z.x, dy = ey - z.y, len2 = dx * dx + dy * dy;
              const t = Math.max(0, Math.min(1, ((pl.x - z.x) * dx + (pl.y - z.y) * dy) / len2));
              if (Math.hypot(pl.x - (z.x + t * dx), pl.y - (z.y + t * dy)) <= 14) damagePlayer(pl, 32, z.x, z.y);
            }
          }
          z.state = 'recover'; z.stateTimer = 0.45;
        }
      } else if (z.state === 'spit_windup') {
        z.stateTimer -= DT * sm; z.vx *= 0.75; z.vy *= 0.75;
        if (z.stateTimer <= 0) { const a = Math.atan2(tgt.y - z.y, tgt.x - z.x); S.enemyProjectiles.push({ x:z.x + Math.cos(a) * 6, y:z.y + Math.sin(a) * 6, z:z.z + 9, floor:z.floor, vx:Math.cos(a) * 140, vy:Math.sin(a) * 140, dmg:z.damage, life:1.4, leavesPool:false }); z.abilityCd = 2.6; z.state = 'recover'; z.stateTimer = 0.35; }
      } else if (z.state === 'windup') {
        z.stateTimer -= DT * sm; z.vx *= 0.72; z.vy *= 0.72;
        if (z.stateTimer <= 0) { z.state = 'lunge'; z.stateTimer = 0.14; z.vx = z.lungeDirX * 148 * sm; z.vy = z.lungeDirY * 148 * sm; }
      } else if (z.state === 'lunge') {
        z.stateTimer -= DT;
        if (sf && dtt <= z.attackRange + 5) { if (tgt.slots) damagePlayer(tgt, z.damage, z.x, z.y); else damageTurret(tgt, z.damage); z.state = 'recover'; z.stateTimer = 0.36 / sm; }
        else if (z.stateTimer <= 0) { z.state = 'recover'; z.stateTimer = 0.24 / sm; }
      } else if (z.state === 'recover') {
        z.stateTimer -= DT; z.vx *= 0.8; z.vy *= 0.8; if (z.stateTimer <= 0) z.state = 'chase';
      } else {
        if ((z.type === 'boss_brute' || z.type === 'mini_juggernaut') && sf && z.abilityCd <= 0 && dtt < 160 && DS.map.hasLOS(z.x, z.y, tgt.x, tgt.y, z.floor)) {
          const a = Math.atan2(tgt.y - z.y, tgt.x - z.x); z.lungeDirX = Math.cos(a); z.lungeDirY = Math.sin(a); z.angle = a; z.state = 'brute_charge_windup'; z.stateTimer = 0.55; z.abilityCd = 4.2;
        } else if ((z.type === 'boss_queen' || z.type === 'mini_weaver') && sf && z.abilityCd <= 0) {
          if (z.abilityPhase % 2 === 0 && dtt < 175) { z.angle = Math.atan2(tgt.y - z.y, tgt.x - z.x); z.state = 'queen_spit_windup'; z.stateTimer = 0.42; z.abilityCd = 3.5; }
          else { emitFx({ k:'shock', x:z.x, y:z.y, z:z.z, f:z.floor, maxR:42, c:'#70e866' }); if (S.zombies.length < C.MAX_ACTIVE_ZOMBIES - 2) { spawnZombie('runner', z.x - 12, z.y + 8, z.floor); spawnZombie('runner', z.x + 12, z.y + 8, z.floor); } z.abilityCd = 5.0; }
          z.abilityPhase++;
        } else if (z.type === 'boss_stalker' && sf && z.abilityCd <= 0 && dtt < 140 && DS.map.hasLOS(z.x, z.y, tgt.x, tgt.y, z.floor)) {
          const a = Math.atan2(tgt.y - z.y, tgt.x - z.x); z.lungeDirX = Math.cos(a); z.lungeDirY = Math.sin(a); z.angle = a; z.state = 'stalker_dash_windup'; z.stateTimer = 0.25; z.abilityCd = 2.6;
        } else if (z.type === 'boss_overlord' && z.abilityCd <= 0) {
          if (z.abilityPhase % 2 === 0) { for (const o of [[-24,-12],[0,0],[24,12]]) S.mortars.push({ x:tgt.x + o[0], y:tgt.y + o[1], floor:tgt.floor, radius:36, timer:0.95, maxTimer:0.95 }); DS.audio.play('boss', true); z.abilityCd = 3.8; }
          else if (sf && dtt < 95) { z.state = 'overlord_slam_windup'; z.stateTimer = 0.45; z.abilityCd = 3.6; }
          z.abilityPhase++;
        } else if (z.type === 'boss_goliath' && z.abilityCd <= 0) {
          if (z.abilityPhase % 2 === 0 && sf && dtt < 190) { z.angle = Math.atan2(tgt.y - z.y, tgt.x - z.x); z.state = 'goliath_barrage_windup'; z.stateTimer = 0.45; z.abilityCd = 3.2; }
          else { for (const o of [[-28,-14],[28,-14],[-28,14],[28,14]]) S.mortars.push({ x:tgt.x + o[0], y:tgt.y + o[1], floor:tgt.floor, radius:32, timer:0.9, maxTimer:0.9 }); DS.audio.play('boss', true); z.abilityCd = 4.2; }
          z.abilityPhase++;
        } else if (z.type === 'boss_archon' && z.abilityCd <= 0) {
          if (z.abilityPhase % 3 === 0 && (!sf || dtt > 130)) {
            emitFx({ k:'shock', x:z.x, y:z.y, z:z.z, f:z.floor, maxR:45, c:'#d96bff' });
            const spot = DS.map.findSafeTeleportSpot ? DS.map.findSafeTeleportSpot(tgt.x, tgt.y, tgt.floor, z.radius, S) : { x:tgt.x + 56, y:tgt.y };
            z.floor = tgt.floor; z.z = tgt.floor * C.FLOOR_HEIGHT; z.x = spot.x; z.y = spot.y;
            DS.map.resolveCollisions(z, z.radius, S);
            DS.audio.play('teleport', true);
            emitFx({ k:'shock', x:z.x, y:z.y, z:z.z, f:z.floor, maxR:52, c:'#d96bff' });
            z.abilityCd = 3.2;
          } else if (z.abilityPhase % 3 === 1 && sf) {
            const a = Math.atan2(tgt.y - z.y, tgt.x - z.x); z.lungeDirX = Math.cos(a); z.lungeDirY = Math.sin(a); z.angle = a;
            z.state = 'archon_laser_windup'; z.stateTimer = 0.50; z.abilityCd = 3.4;
          } else {
            if (S.zombies.length < C.MAX_ACTIVE_ZOMBIES - 2) { spawnZombie('phalanx', z.x - 12, z.y, z.floor); spawnZombie('leaper', z.x + 12, z.y, z.floor); }
            z.abilityCd = 4.8;
          }
          z.abilityPhase++;
        } else if (z.type === 'spawner' && z.abilityCd <= 0) {
          if (S.zombies.length < C.MAX_ACTIVE_ZOMBIES - 2) { spawnZombie('runner', z.x - 10, z.y + 6, z.floor); spawnZombie('runner', z.x + 10, z.y + 6, z.floor); emitFx({ k:'burst', x:z.x, y:z.y, z:z.z, c:'#70e866', n:8, s:36 }); }
          z.abilityCd = 6.5;
        } else if (z.type === 'leaper' && sf && z.abilityCd <= 0 && dtt > 32 && dtt < 88 && DS.map.hasLOS(z.x, z.y, tgt.x, tgt.y, z.floor)) {
          const a = Math.atan2(tgt.y - z.y, tgt.x - z.x); z.lungeDirX = Math.cos(a); z.lungeDirY = Math.sin(a); z.angle = a;
          z.state = 'leap_windup'; z.stateTimer = 0.22; z.abilityCd = 3.4;
        } else if (z.type === 'spitter' && sf && z.abilityCd <= 0 && dtt > 48 && dtt < 140 && DS.map.hasLOS(z.x, z.y, tgt.x, tgt.y, z.floor)) {
          z.angle = Math.atan2(tgt.y - z.y, tgt.x - z.x); z.state = 'spit_windup'; z.stateTimer = 0.32;
        } else if (sf && dtt <= z.attackRange + 3) {
          z.state = 'windup'; z.stateTimer = 0.14; const a = Math.atan2(tgt.y - z.y, tgt.x - z.x); z.lungeDirX = Math.cos(a); z.lungeDirY = Math.sin(a); z.angle = a;
        } else {
          let dx = 0, dy = 0;
          const spd = z.speed * sm;
          if (wp) {
            if (wp.onStair) {
              const cdx = wp.x - z.x;
              z.x += Math.max(-2.2, Math.min(2.2, cdx * 0.28));
              const dySign = wp.exitY < z.y ? -1 : 1;
              dx = 0; dy = dySign;
              z.vx = 0; z.vy = dy * spd;
            } else if (DS.map.hasLOS(z.x, z.y, wp.x, wp.y, z.floor)) {
              const d = Math.hypot(wp.x - z.x, wp.y - z.y) || 1;
              dx = (wp.x - z.x) / d; dy = (wp.y - z.y) / d;
              z.vx = z.vx * 0.78 + dx * spd * 0.22; z.vy = z.vy * 0.78 + dy * spd * 0.22;
            } else {
              const fl = DS.map.getFlowDir(z.x, z.y, z.floor, tgt.floor);
              if (fl) { dx = fl.dx; dy = fl.dy; } else { const d = Math.hypot(wp.x - z.x, wp.y - z.y) || 1; dx = (wp.x - z.x) / d; dy = (wp.y - z.y) / d; }
              z.vx = z.vx * 0.80 + dx * spd * 0.20; z.vy = z.vy * 0.80 + dy * spd * 0.20;
            }
          } else if (dtt < 78 && DS.map.hasLOS(z.x, z.y, tgt.x, tgt.y, z.floor)) {
            const d = dtt || 1; dx = (tgt.x - z.x) / d; dy = (tgt.y - z.y) / d;
            z.vx = z.vx * 0.80 + dx * spd * 0.20; z.vy = z.vy * 0.80 + dy * spd * 0.20;
          } else {
            const fl = DS.map.getFlowDir(z.x, z.y, z.floor, tgt.floor);
            if (fl) { dx = fl.dx; dy = fl.dy; } else { const d = dtt || 1; dx = (tgt.x - z.x) / d; dy = (tgt.y - z.y) / d; }
            z.vx = z.vx * 0.80 + dx * spd * 0.20; z.vy = z.vy * 0.80 + dy * spd * 0.20;
          }

          if (!inStrictStair) {
            for (let j = i + 1; j < S.zombies.length; j++) {
              const o = S.zombies[j]; if (o.floor !== z.floor) continue;
              const sx = z.x - o.x, sy = z.y - o.y, md = z.radius + o.radius + 1.5, sd2 = sx * sx + sy * sy;
              if (sd2 > 0.01 && sd2 < md * md) { const sd = Math.sqrt(sd2), p = (md - sd) * 2.2; z.vx += (sx / sd) * p; z.vy += (sy / sd) * p; o.vx -= (sx / sd) * p; o.vy -= (sy / sd) * p; }
            }
          }
          if (Math.hypot(z.vx, z.vy) > 4) { z.angle = lerpAngle(z.angle, Math.atan2(z.vy, z.vx), 0.25); z.stridePhase += (spd / 45) * 0.22; }
        }
      }

      z.upperAngle = lerpAngle(z.upperAngle, z.angle, 0.2);
      const oldX = z.x, oldY = z.y;

      if (z._isBoss && inStrictStair && wp) {
        z.x += (wp.x - z.x) * 0.35;
        z.y += z.vy * DT;
        const st = wp.stair;
        const t = Math.max(0, Math.min(1, (st.entryLowY - z.y) / (st.entryLowY - st.entryHighY)));
        z.z = (st.floorLow + t) * C.FLOOR_HEIGHT;
        if (z.floor === st.floorLow && t > 0.58) z.floor = st.floorHigh;
        else if (z.floor === st.floorHigh && t < 0.42) z.floor = st.floorLow;
      } else if (isDashing) {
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

      if (z._isBoss && z.state === 'chase') {
        z.bossStuckTimer = (z.bossStuckTimer || 0) + DT;
        if (z.bossStuckTimer >= 0.40) {
          const moved = Math.hypot(z.x - (z.bossLastX || z.x), z.y - (z.bossLastY || z.y));
          if (moved < 2.2) {
            if (wp) {
              z.x += (wp.x - z.x) * 0.45;
              z.y += (wp.exitY < z.y ? -5 : 5);
            } else {
              const a = Math.atan2(tgt.y - z.y, tgt.x - z.x);
              z.x += Math.cos(a + 0.6 * z.slideSign) * 5;
              z.y += Math.sin(a + 0.6 * z.slideSign) * 5;
              z.slideSign = -z.slideSign;
            }
            DS.map.resolveCollisions(z, Math.min(z.radius, 6), S);
          }
          z.bossStuckTimer = 0; z.bossLastX = z.x; z.bossLastY = z.y;
        }
      }
    }
    for (let i = S.zombies.length - 1; i >= 0; i--) if (S.zombies[i].hp <= 0) S.zombies.splice(i, 1);

    // Pickups (ONLY rare stand-to-capture GOLD CHEST, Weapon Crates, Medkits, Bunker Candles)
    for (let i = S.pickups.length - 1; i >= 0; i--) {
      const pk = S.pickups[i]; pk.bob += DT * 4; pk.ttl -= DT;
      if (pk.ttl <= 0) { S.pickups.splice(i, 1); continue; }

      if (pk.type === 'supply_chest') {
        let capturer = null;
        for (const pl of S.players) {
          if (!pl.dead && !pl.downed && !pl.reconnecting && pl.floor === pk.floor && Math.hypot(pk.x - pl.x, pk.y - pl.y) <= 26) {
            capturer = pl; break;
          }
        }
        if (capturer) {
          pk.captureProg = (pk.captureProg || 0) + DT / (pk.captureTime || 2.5);
          if (pk.captureProg >= 1) {
            const val = Math.round((55 + S.wave * 15) * 3.5 * (capturer.bountyMult || 1.0));
            for (const allP of S.players) allP.coins += val;
            DS.audio.play('coin', true);
            DS.audio.play('overclock', true);
            emitFx({ k:'burst', x:pk.x, y:pk.y, z:pk.z + 6, c:'#ffd447', n:20, s:68 });
            emitFx({ k:'dmg', x:pk.x, y:pk.y, z:pk.z + 10, t:`+$${val}`, c:'#ffd447' });
            emitFx({ k:'banner', t:`★ GOLD CHEST CAPTURED: +$${val} EACH!` });
            S.pickups.splice(i, 1);
          }
        } else {
          pk.captureProg = Math.max(0, (pk.captureProg || 0) - DT * 0.25);
        }
        continue;
      }

      for (const pl of S.players) {
        if (pl.dead || pl.downed || pl.reconnecting || pk.floor !== pl.floor) continue;
        if (Math.hypot(pk.x - pl.x, pk.y - pl.y) < 15) {
          if (pk.type === 'weapon_crate') {
            DS.audio.play('pickup', true);
            const wd = DS.WEAPONS[pk.weaponKey];
            if (!pl.slots[1]) { pl.slots[1] = { key:pk.weaponKey, ammo:wd.magSize, tier:0 }; pl.activeSlot = 1; }
            else pl.slots[pl.activeSlot] = { key:pk.weaponKey, ammo:wd.magSize, tier:0 };
            pl.reloading = false; pl.reloadTimer = 0;
            emitFx({ k:'burst', x:pk.x, y:pk.y, z:pk.z, c:wd.color, n:12, s:45 });
            if (pl.id === DS.net.localPlayerId) DS.ui.showToast(`EQUIPPED ${wd.name}!`);
          } else if (pk.type === 'medkit') {
            DS.audio.play('pickup', true);
            pl.hp = Math.min(pl.maxHp, pl.hp + 45);
            pl.armor = Math.min(pl.maxArmor, pl.armor + 25);
            emitFx({ k:'burst', x:pk.x, y:pk.y, z:pk.z, c:'#34c768', n:10, s:36 });
          } else if (pk.type === 'candle') {
            DS.audio.play('pickup', true);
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
    const localP = S.players.find(pl => pl.id === DS.net.localPlayerId) || S.players[0];
    if (!localP) return;

    let p = localP;
    if (localP.dead) {
      const aliveMate = S.players.find(m => !m.dead && !m.downed && !m.reconnecting) || S.players.find(m => !m.dead && !m.reconnecting);
      if (aliveMate) { p = aliveMate; fx.spectatingName = aliveMate.name; }
    } else fx.spectatingName = '';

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
    for (let i = fx.dashTrails.length - 1; i >= 0; i--) { fx.dashTrails[i].life -= DT; if (fx.dashTrails[i].life <= 0) fx.dashTrails.splice(i, 1); }
    if (fx.bannerTimer > 0) { fx.bannerTimer -= DT; if (fx.bannerTimer <= 0) document.getElementById('wave-toast').classList.add('hidden'); }
  }

  function resetFX() {
    for (let i = 0; i < MAX_PARTICLES; i++) particlePool[i].active = false;
    for (let i = 0; i < MAX_DMGNUMS; i++) dmgNumPool[i].active = false;
    DS.fx.casings = []; DS.fx.decals = []; DS.fx.shockwaves = []; DS.fx.muzzleFlashes = [];
    DS.fx.beams = []; DS.fx.explosions = []; DS.fx.explosionLights = []; DS.fx.rainDrops = [];
    DS.fx.dashTrails = []; DS.fx.spectatingName = '';
  }

  DS.sim = {
    createInitialState, setupMapObjects, step, stepGuestClient, updateFX, resetFX, handleFx,
    endMatch, handleMatchEnd, getTurretSlotsUsed, getFuseCandidate, fuseTurrets,
    pickDraftPerk, tickDraft,
    getActiveSlot, isNearOverclock, fuseWeapons, swapSlot, triggerReload, triggerDash, upgradeWeapon,
    placeCandle, triggerPing, throwGrenade, triggerSkill,
    findAimTarget, hasTargetInCone, spawnBurst
  };
})();