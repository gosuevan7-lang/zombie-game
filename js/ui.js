window.DS = window.DS || {};

(() => {
  'use strict';

  const DS = window.DS;
  const C = DS.CONST;

  const input = {
    keys: Object.create(null),
    mouseScreenX: 160, mouseScreenY: 90, mouseDown: false, touchFireHeld: false,
    joyL: { active:false, id:null, ox:0, oy:0, dx:0, dy:0, mag:0 },
    joyR: { active:false, id:null, ox:0, oy:0, dx:0, dy:0, mag:0 }
  };

  let selectedClass = 'assault';
  let selectedMap = 'city';
  let armoryTab = 'assault';
  let allowPortrait = false;

  const ALL_SCREENS = ['scr-menu','scr-play','scr-solo','scr-lobby','scr-armory','scr-settings','scr-help','scr-overclock','scr-disconnect','scr-end'];

  function isAnyModalOpen() {
    for (const sid of ALL_SCREENS) {
      const el = document.getElementById(sid);
      if (el && !el.classList.contains('hidden')) return true;
    }
    return false;
  }

  function showScreen(id) {
    for (const sid of ALL_SCREENS) {
      const el = document.getElementById(sid);
      if (el) el.classList.toggle('hidden', sid !== id);
    }
    if (id === 'scr-menu' || id === 'scr-play' || id === 'scr-solo' || id === 'scr-lobby' || id === 'scr-armory') {
      document.getElementById('hud').classList.add('hidden');
      document.getElementById('controls-layer').classList.add('hidden');
      resetJoysticks();
    }
    if (DS.audio) DS.audio.play('ui', false);
  }

  function hideAllModals() {
    for (const sid of ALL_SCREENS) {
      const el = document.getElementById(sid);
      if (el) el.classList.add('hidden');
    }
  }

  function showToast(msg) {
    DS.fx.bannerTimer = 2.6;
    const el = document.getElementById('wave-toast');
    if (el) { el.textContent = msg; el.classList.remove('hidden'); }
  }

  function isFullscreen() {
    return !!(document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement);
  }
  function updateFsBtns() {
    const icon = isFullscreen() ? '✕' : '⛶';
    const b1 = document.getElementById('btn-menu-fs');
    const b2 = document.getElementById('btn-settings-fs');
    if (b1) b1.textContent = icon;
    if (b2) b2.textContent = isFullscreen() ? '✕ EXIT FULL' : '⛶ FULLSCREEN';
  }
  function requestLandscapeFS() {
    const el = document.documentElement;
    const req = el.requestFullscreen || el.webkitRequestFullscreen || el.mozRequestFullScreen;
    if (req) {
      Promise.resolve(req.call(el)).then(() => {
        if (screen.orientation && screen.orientation.lock) {
          screen.orientation.lock('landscape').catch(() => {});
        }
      }).catch(() => {});
    }
  }
  function enterFullscreenIfMobile() {
    const isMob = ('ontouchstart' in window) || navigator.maxTouchPoints > 0 || window.innerWidth <= 900;
    if (isMob && !isFullscreen()) requestLandscapeFS();
  }
  function toggleFullscreen() {
    DS.audio.ensure();
    if (isFullscreen()) {
      const ex = document.exitFullscreen || document.webkitExitFullscreen || document.mozCancelFullScreen;
      if (ex) Promise.resolve(ex.call(document)).catch(() => {});
      if (screen.orientation && screen.orientation.unlock) { try { screen.orientation.unlock(); } catch {} }
    } else {
      requestLandscapeFS();
    }
  }

  function checkOrientation() {
    const isPort = window.innerHeight > window.innerWidth && (DS.fx.isTouch || window.innerWidth <= 820);
    document.getElementById('rotate-overlay').classList.toggle('hidden', !isPort || allowPortrait);
  }

  function enableTouchUI() {
    if (DS.fx.isTouch) return;
    DS.fx.isTouch = true;
    document.getElementById('joy-left').classList.remove('hidden');
    document.getElementById('joy-right').classList.remove('hidden');
    document.getElementById('controls-layer').classList.remove('is-desktop');
    syncTouchShootBtn();
    checkOrientation();
  }
  function syncTouchShootBtn() {
    const sb = document.getElementById('btn-shoot-hud');
    if (sb) sb.classList.toggle('hidden', !(DS.fx.isTouch && !DS.settings.autoFire));
  }

  // Floating dual-thumbstick reset
  function resetStick(js, zoneId, stickId) {
    js.active = false; js.id = null; js.dx = 0; js.dy = 0; js.mag = 0;
    const zEl = document.getElementById(zoneId);
    const sEl = document.getElementById(stickId);
    if (zEl) {
      zEl.classList.remove('active');
      zEl.style.left = ''; zEl.style.right = ''; zEl.style.top = ''; zEl.style.bottom = '';
    }
    if (sEl) sEl.style.transform = 'translate(-50%, -50%)';
  }
  function resetJoysticks() {
    resetStick(input.joyL, 'joy-left', 'stick-left');
    resetStick(input.joyR, 'joy-right', 'stick-right');
    input.touchFireHeld = false;
  }

  function updateFloatingStick(js, zoneId, stickId, cx, cy) {
    const maxR = 32;
    let dx = cx - js.ox, dy = cy - js.oy;
    const d = Math.hypot(dx, dy);
    if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
    js.dx = dx / maxR; js.dy = dy / maxR; js.mag = Math.min(1, d / maxR);
    const sEl = document.getElementById(stickId);
    if (sEl) sEl.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  }

  function activateFloatingStick(js, zoneId, stickId, pid, cx, cy) {
    js.active = true; js.id = pid; js.ox = cx; js.oy = cy; js.dx = 0; js.dy = 0; js.mag = 0;
    const zEl = document.getElementById(zoneId);
    if (zEl) {
      zEl.classList.remove('hidden');
      zEl.classList.add('active');
      zEl.style.left = `${cx - 48}px`;
      zEl.style.top = `${cy - 48}px`;
      zEl.style.right = 'auto';
      zEl.style.bottom = 'auto';
    }
    updateFloatingStick(js, zoneId, stickId, cx, cy);
  }

  function renderSoloSetup() {
    document.getElementById('solo-map-list').innerHTML = DS.MAPS.map(m =>
      `<div class="sel-item ${selectedMap === m.id ? 'selected' : ''}" data-mid="${m.id}">
        <h4>${m.name}</h4><span>${m.desc}</span>
      </div>`
    ).join('');
    document.querySelectorAll('#solo-map-list .sel-item').forEach(el => {
      el.onclick = () => { selectedMap = el.dataset.mid; DS.audio.play('ui'); renderSoloSetup(); };
    });

    document.getElementById('solo-class-list').innerHTML = Object.values(DS.CLASSES).map(c =>
      `<div class="sel-item ${selectedClass === c.id ? 'selected' : ''}" data-cid="${c.id}">
        <h4>${c.name} <span style="color:var(--cyan)">(${c.role})</span></h4>
        <span>${DS.WEAPONS[c.primaryKey].name} • ${c.skillDesc}</span>
      </div>`
    ).join('');
    document.querySelectorAll('#solo-class-list .sel-item').forEach(el => {
      el.onclick = () => { selectedClass = el.dataset.cid; DS.audio.play('ui'); renderSoloSetup(); };
    });
  }

  function renderLobby() {
    const net = DS.net;
    document.getElementById('lobby-room-code').textContent = net.roomCode;
    document.getElementById('lobby-role-tag').textContent = net.mode === 'host' ? 'HOSTING' : 'JOINED';
    const mp = DS.MAPS.find(m => m.id === net.lobbyMap) || DS.MAPS[0];
    document.getElementById('lobby-map-name').textContent = mp.name;
    document.getElementById('lobby-map-desc').textContent = mp.desc;
    document.getElementById('lobby-map-lock').textContent = net.mode === 'host' ? 'HOST MAP CONTROL' : 'LOCKED TO HOST';
    document.getElementById('btn-map-prev').style.visibility = net.mode === 'host' ? 'visible' : 'hidden';
    document.getElementById('btn-map-next').style.visibility = net.mode === 'host' ? 'visible' : 'hidden';

    let html = '';
    for (let i = 0; i < 4; i++) {
      const m = net.lobbyRoster[i];
      if (m) {
        const cls = DS.CLASSES[m.classId] || DS.CLASSES.assault;
        html += `<div class="slot-card ${m.id === net.localPlayerId ? 'you' : ''}">
          <div class="slot-head"><span>${m.name}</span><span class="badge-ready">${m.isHost ? 'HOST' : 'READY'}</span></div>
          <div class="slot-avatar">${DS.weaponSVG(DS.WEAPONS[cls.primaryKey].svg, m.id === net.localPlayerId ? '#38d2ff' : '#9fb2c7')}</div>
          <div style="font-size:10px;font-weight:800;color:#fff;">${cls.name}</div>
        </div>`;
      } else {
        html += `<div class="slot-card empty"><div class="slot-head"><span>SLOT ${i + 1}</span></div><div class="slot-avatar"><span class="mini-lbl">OPEN</span></div></div>`;
      }
    }
    document.getElementById('lobby-squad-grid').innerHTML = html;

    document.getElementById('lobby-class-pills').innerHTML = Object.values(DS.CLASSES).map(c =>
      `<button class="btn ${selectedClass === c.id ? 'selected' : ''}" data-cid="${c.id}">${c.name}</button>`
    ).join('');
    document.querySelectorAll('#lobby-class-pills .btn').forEach(b => {
      b.onclick = () => { selectedClass = b.dataset.cid; DS.net.changeClass(selectedClass); renderLobby(); };
    });

    const deployBtn = document.getElementById('btn-lobby-deploy');
    const msgEl = document.getElementById('lobby-msg');
    deployBtn.classList.toggle('hidden', net.mode !== 'host');
    msgEl.textContent = net.mode === 'host' ? `${net.lobbyRoster.length} / 4 Ready` : 'Waiting for Host...';
  }

  function renderArmory() {
    document.getElementById('armory-tabs').innerHTML = Object.values(DS.CLASSES).map(c =>
      `<button class="btn ${armoryTab === c.id ? 'active' : ''}" data-tab="${c.id}">${c.name.split(' ')[0]}</button>`
    ).join('');
    document.querySelectorAll('#armory-tabs .btn').forEach(b => {
      b.onclick = () => { armoryTab = b.dataset.tab; DS.audio.play('ui'); renderArmory(); };
    });

    const c = DS.CLASSES[armoryTab], pri = DS.WEAPONS[c.primaryKey];
    const bar = (lbl, v) => `<div class="stat-row"><span>${lbl}</span><div class="stat-bar"><div class="stat-fill" style="width:${v}%"></div></div><span>${v}</span></div>`;
    document.getElementById('armory-class-body').innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <div><div style="font-size:14px;font-weight:900;color:#fff;">${c.name}</div><div class="mini-lbl" style="color:var(--amber);">${c.role}</div></div>
        <div>${DS.weaponSVG(pri.svg, '#38d2ff')}</div>
      </div>
      ${bar('HEALTH', c.stats.health)}${bar('SPEED', c.stats.speed)}${bar('ARMOR', c.stats.armor)}${bar('RELOAD', c.stats.reload)}
      <div style="margin-top:6px;padding:7px;border:1px solid var(--border);background:#0c1117;font-size:9.5px;line-height:1.4;">
        <div><b style="color:var(--cyan);">PRIMARY:</b> ${pri.name} (${pri.magSize} Mag • ∞)</div>
        <div><b style="color:var(--amber);">SKILL:</b> ${c.skillDesc}</div>
      </div>`;

    document.getElementById('armory-blueprints').innerHTML = DS.BLUEPRINTS.map(bp => `
      <div class="bp-card">
        <div class="bp-stamp">COMING SOON // FUTURE UPDATE</div>
        <div style="opacity:0.45;margin:2px 0;">${DS.weaponSVG(bp.svg, '#728397')}</div>
        <h4>${bp.name}</h4>
        <p>${bp.spec}</p>
      </div>`).join('');
  }

  function syncSettingsUI() {
    const s = DS.settings;
    const aa = document.getElementById('tog-autoaim'); aa.textContent = s.autoAim ? 'ON' : 'OFF'; aa.classList.toggle('on', s.autoAim);
    const af = document.getElementById('tog-autofire'); af.textContent = s.autoFire ? 'ON' : 'OFF'; af.classList.toggle('on', s.autoFire);
    const gx = document.getElementById('tog-gfx'); gx.textContent = s.gfxMode === 'phone' ? 'PHONE 60FPS' : 'HIGH'; gx.classList.toggle('on', s.gfxMode === 'high');
    document.getElementById('sel-music-theme').value = s.musicTheme || 'auto';
    document.getElementById('lbl-now-playing').textContent = 'Now Playing: ' + DS.audio.getCurrentTrackTitle();
    document.getElementById('rng-music').value = s.musicVol; document.getElementById('lbl-music').textContent = `${s.musicVol}%`;
    document.getElementById('rng-sfx').value = s.sfxVol; document.getElementById('lbl-sfx').textContent = `${s.sfxVol}%`;
    document.getElementById('btn-menu-audio').textContent = (s.sfxVol > 0 || s.musicVol > 0) ? '🔊' : '🔇';
    document.getElementById('btn-leave-match').classList.toggle('hidden', !DS.fx.running);
    syncTouchShootBtn();
    updateFsBtns();
  }

  function toggleSettings(force = null) {
    DS.audio.ensure();
    const el = document.getElementById('scr-settings');
    const open = force !== null ? force : el.classList.contains('hidden');
    el.classList.toggle('hidden', !open);
    DS.fx.paused = (DS.fx.running && DS.net.mode === 'solo') ? open : false;
    input.mouseDown = false;
    resetJoysticks();
    if (open) syncSettingsUI();
  }

  function renderOverclock() {
    const p = DS.state.players.find(pl => pl.id === DS.net.localPlayerId) || DS.state.players[0];
    if (!p) return;
    const sl = DS.sim.getActiveSlot(p), eff = DS.getEffectiveWeapon(sl, p.classId), curT = sl.tier || 0;
    document.getElementById('oc-gun-lbl').textContent = `${eff.base.name} • TIER ${curT}${curT === 3 ? ' (MAX)' : ''}`;
    document.getElementById('oc-wallet-lbl').textContent = `$${p.coins || 0}`;
    document.getElementById('oc-tiers-grid').innerHTML = [1,2,3].map(t => {
      const td = DS.OVERCLOCK_TIERS[t];
      const cls = curT >= t ? 'done' : (curT + 1 === t ? 'next' : '');
      const mag = Math.round(eff.base.magSize * td.magMult);
      return `<div class="oc-tier ${cls}"><b>TIER ${t}</b><br/>$${td.cost}<br/><span style="color:var(--muted);font-size:8px">${td.label}</span><br/><b style="color:var(--cyan)">MAG: ${mag}</b></div>`;
    }).join('');
    const buyBtn = document.getElementById('btn-oc-buy'), prev = document.getElementById('oc-mag-preview');
    if (curT >= 3) {
      prev.textContent = `CURRENT MAG: ${eff.magSize} ROUNDS (MAX OVERCLOCK)`;
      buyBtn.textContent = 'MAX TIER REACHED'; buyBtn.disabled = true;
    } else {
      const nx = DS.OVERCLOCK_TIERS[curT + 1], nextMag = Math.round(eff.base.magSize * nx.magMult);
      prev.textContent = `MAGAZINE: ${eff.magSize} → ${nextMag} (+INSTANT REFILL)`;
      buyBtn.textContent = `UPGRADE TIER ${curT + 1} ($${nx.cost})`;
      buyBtn.disabled = (p.coins || 0) < nx.cost;
    }
  }
  function refreshOverclockIfOpen() {
    if (!document.getElementById('scr-overclock').classList.contains('hidden')) renderOverclock();
  }
  function toggleOverclock(force = null) {
    const el = document.getElementById('scr-overclock');
    const open = force !== null ? force : el.classList.contains('hidden');
    el.classList.toggle('hidden', !open);
    DS.fx.paused = (DS.fx.running && DS.net.mode === 'solo') ? open : false;
    input.mouseDown = false;
    resetJoysticks();
    if (open) renderOverclock();
  }

  function showDisconnect(msg) {
    DS.fx.running = false; DS.fx.paused = true; input.mouseDown = false; resetJoysticks();
    document.getElementById('dc-msg').textContent = msg || 'Lost connection to Host.';
    document.getElementById('btn-dc-reconnect').classList.toggle('hidden', !DS.net.lastRoomCode);
    document.getElementById('scr-disconnect').classList.remove('hidden');
  }

  function showEndScreen(victory, players) {
    DS.fx.running = false; DS.fx.paused = false; input.mouseDown = false; resetJoysticks();
    document.getElementById('scr-overclock').classList.add('hidden');
    document.getElementById('scr-settings').classList.add('hidden');
    DS.audio.playStinger(victory ? 'victory' : 'gameover');
    DS.storage.saveBestWave(DS.state.wave);

    const tEl = document.getElementById('end-title'), sEl = document.getElementById('end-sub');
    tEl.textContent = victory ? 'SECTOR SECURED — VICTORY!' : 'MIA — OVERRUN';
    tEl.style.color = victory ? '#34c768' : '#e44b4b';
    sEl.textContent = victory ? 'ALL 20 WAVES & 4 BOSSES ELIMINATED' : 'SQUAD SIGNAL LOST IN DEAD SECTOR';
    document.getElementById('go-wave').textContent = `${DS.state.wave} / ${C.MAX_WAVES}`;
    document.getElementById('go-kills').textContent = DS.state.stats.kills;
    const sec = Math.floor(DS.state.time);
    document.getElementById('go-time').textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    document.getElementById('end-scoreboard').innerHTML = (players || []).map(pl =>
      `<tr><td><b>${pl.name}</b></td><td>${(DS.CLASSES[pl.classId] || DS.CLASSES.assault).name}</td><td>${pl.kills}</td><td>${pl.damageDealt}</td></tr>`
    ).join('');
    document.getElementById('scr-end').classList.remove('hidden');
  }

  function launchMatch(st) {
    DS.audio.ensure();
    DS.map.load(st.mapId || 'city');
    DS.state = st;
    DS.sim.resetFX();
    const b = DS.map.getSpawnBase(st.mapId);
    DS.fx.cam = { x:b.x, y:b.y, z:0 };
    DS.fx.mainRoofAlpha = 1; DS.fx.outpostRoofAlpha = 1; DS.fx.floorAlphas = [1, 0, 0];
    DS.fx.paused = false; DS.fx.running = true;
    hideAllModals();
    document.getElementById('hud').classList.remove('hidden');
    document.getElementById('controls-layer').classList.remove('hidden');
    document.getElementById('controls-layer').classList.toggle('is-desktop', !DS.fx.isTouch);
    resetJoysticks();
    syncSettingsUI();
    updateHUD();
  }

  function backToMenu() {
    DS.fx.running = false; DS.fx.paused = false;
    input.mouseDown = false; resetJoysticks();
    DS.net.cleanup();
    DS.map.load(selectedMap);
    document.getElementById('menu-callsign-badge').textContent = `${DS.storage.getCallsign()} // VANGUARD`;
    document.getElementById('menu-best-wave').textContent = `BEST WAVE: ${DS.storage.getBestWave()} / 20`;
    showScreen('scr-menu');
  }

  function getLocalInput(p) {
    let mx = 0, my = 0;
    if (input.keys['w'] || input.keys['arrowup']) my -= 1;
    if (input.keys['s'] || input.keys['arrowdown']) my += 1;
    if (input.keys['a'] || input.keys['arrowleft']) mx -= 1;
    if (input.keys['d'] || input.keys['arrowright']) mx += 1;
    if (input.joyL.active) { mx += input.joyL.dx; my += input.joyL.dy; }
    const mag = Math.hypot(mx, my);
    if (mag > 1) { mx /= mag; my /= mag; }

    let firing = input.touchFireHeld, targeted = false;
    const ac = { tx:p.x + Math.cos(p.aimAngle) * 100, ty:p.y + Math.sin(p.aimAngle) * 100, targetZ:p.z + 8, aimAngle:p.aimAngle };

    // Right floating thumbstick: aim & auto-fire immediately!
    if (input.joyR.active) {
      if (input.joyR.mag > 0.10) {
        ac.aimAngle = Math.atan2(input.joyR.dy, input.joyR.dx);
        ac.tx = p.x + Math.cos(ac.aimAngle) * 120; ac.ty = p.y + Math.sin(ac.aimAngle) * 120;
        firing = true;
      } else if (DS.settings.autoAim) {
        const found = DS.sim.findAimTarget(p, 210);
        if (found) { ac.aimAngle = Math.atan2(found.target.y - p.y, found.target.x - p.x); ac.tx = found.target.x; ac.ty = found.target.y; ac.targetZ = found.targetZ; firing = true; }
      }
      if (DS.settings.autoFire && DS.sim.hasTargetInCone(p, ac.aimAngle, 205)) targeted = true;
    } else if (DS.settings.autoAim) {
      const found = DS.sim.findAimTarget(p, 210);
      if (found) { ac.aimAngle = Math.atan2(found.target.y - p.y, found.target.x - p.x); ac.tx = found.target.x; ac.ty = found.target.y; ac.targetZ = found.targetZ; targeted = true; }
      else if (mag > 0.2) ac.aimAngle = Math.atan2(my, mx);
      if (input.mouseDown) firing = true;
    } else {
      if (DS.fx.mouseActive) {
        const wxF = DS.fx.cam.x + (input.mouseScreenX - C.VIEW_W * 0.5);
        const wyF = DS.fx.cam.y + (input.mouseScreenY - C.VIEW_H * 0.5 + (p.z - DS.fx.cam.z * 0.55) * C.Z_SCALE) / C.Y_SQUASH;
        let street = false;
        if (DS.state.mapId === 'city' && p.floor > 0 && !DS.state.zombies.some(z => z.floor === p.floor && Math.hypot(z.x - wxF, z.y - wyF) < 16)) {
          const wy0 = DS.fx.cam.y + (input.mouseScreenY - C.VIEW_H * 0.5 - (-DS.fx.cam.z * 0.55) * C.Z_SCALE) / C.Y_SQUASH;
          if (DS.state.zombies.some(z => z.floor === 0 && Math.hypot(z.x - wxF, z.y - wy0) < 18) || !DS.map.isOnSlab(wxF, wyF, p.floor, 'city')) { street = true; ac.tx = wxF; ac.ty = wy0; ac.targetZ = 6; }
        }
        if (!street) { ac.tx = wxF; ac.ty = wyF; ac.targetZ = p.z + 8; }
        ac.aimAngle = Math.atan2(ac.ty - p.y, ac.tx - p.x);
        if (input.mouseDown) firing = true;
      } else if (mag > 0.2 && DS.fx.isTouch) ac.aimAngle = Math.atan2(my, mx);
      if (DS.settings.autoFire && DS.sim.hasTargetInCone(p, ac.aimAngle, 205)) targeted = true;
    }
    if (DS.settings.autoFire && targeted) firing = true;
    return { mx, my, aimAngle:ac.aimAngle, tx:ac.tx, ty:ac.ty, targetZ:ac.targetZ, firing };
  }

  function getPlayerInput(p) {
    if (p.id === DS.net.localPlayerId) return getLocalInput(p);
    for (const c of DS.net.conns.values()) if (c.playerId === p.id) return c.input;
    return { mx:0, my:0, aimAngle:p.aimAngle, tx:p.x, ty:p.y, targetZ:p.z + 8, firing:false };
  }

  function updateHUD() {
    const S = DS.state, p = S.players.find(pl => pl.id === DS.net.localPlayerId) || S.players[0];
    if (!p) return;
    const cls = DS.CLASSES[p.classId] || DS.CLASSES.assault;
    const sl = DS.sim.getActiveSlot(p), eff = DS.getEffectiveWeapon(sl, p.classId);
    const maxF = DS.map.getMaxFloors(S.mapId);

    document.getElementById('hud-class').textContent = `${p.name} // ${cls.name.split(' ')[0]}`;
    document.getElementById('hud-floor').textContent = S.mapId === 'bunker' ? 'B1' : `FLOOR ${p.floor + 1} / ${maxF}`;
    document.getElementById('hud-hp-bar').style.width = `${Math.max(0, (p.hp / p.maxHp) * 100)}%`;
    document.getElementById('hud-ar-bar').style.width = `${Math.max(0, (p.armor / p.maxArmor) * 100)}%`;
    document.getElementById('hud-hp-txt').textContent = p.downed ? `DOWN ${Math.ceil(p.bleedTimer)}s` : `HP ${Math.ceil(p.hp)}`;
    document.getElementById('hud-ar-txt').textContent = `AR ${Math.ceil(p.armor)}`;
    document.getElementById('hud-coins').textContent = `$${p.coins || 0}`;

    if (S.players.length > 1) {
      document.getElementById('squad-mini').innerHTML = S.players.filter(m => m.id !== p.id).map(m =>
        `<div class="mate-row ${m.downed ? 'downed' : ''}"><span>${m.name} (${S.mapId === 'bunker' ? 'B1' : (m.floor + 1) + 'F'})</span><span>${m.dead ? 'DEAD' : m.downed ? `REV ${Math.ceil(m.bleedTimer)}s` : `${Math.ceil(m.hp)}HP`}</span></div>`
      ).join('');
    } else document.getElementById('squad-mini').innerHTML = '';

    document.getElementById('hud-wave').textContent = `WAVE ${S.wave}/${C.MAX_WAVES}`;
    document.getElementById('hud-zrem').textContent = `Z:${S.zombies.length + S.zombiesToSpawn}`;
    const cEl = document.getElementById('hud-combo');
    cEl.classList.toggle('hidden', (p.combo || 0) < 2);
    cEl.textContent = `x${p.combo || 0}`;

    const boss = S.zombies.find(z => z.type.startsWith('boss_') && z.hp > 0);
    const bHud = document.getElementById('boss-hud');
    if (boss) {
      bHud.classList.remove('hidden');
      const def = DS.BOSS_INFO[S.wave];
      document.getElementById('boss-name').textContent = (def ? def.name : 'BOSS') + (boss.enraged ? ' [ENRAGED]' : '');
      document.getElementById('boss-hp-txt').textContent = `${Math.ceil(boss.hp)}/${boss.maxHp}`;
      document.getElementById('boss-hp-fill').style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
    } else bHud.classList.add('hidden');

    const pt = document.getElementById('ping-toast');
    if (S.pings.length > 0) { const pg = S.pings[S.pings.length - 1]; pt.classList.remove('hidden'); pt.textContent = `📍 ${pg.name}: REGROUP @ ${pg.loc}`; }
    else pt.classList.add('hidden');

    const tTag = t => t > 0 ? ` T${t}` : '';
    const s0 = document.getElementById('hud-slot-1'), s1 = document.getElementById('hud-slot-2');
    s0.textContent = `1:${DS.WEAPONS[p.slots[0].key].short}${tTag(p.slots[0].tier)}`; s0.classList.toggle('active', p.activeSlot === 0);
    s1.textContent = p.slots[1] ? `2:${DS.WEAPONS[p.slots[1].key].short}${tTag(p.slots[1].tier)}` : '2:EMPTY'; s1.classList.toggle('active', p.activeSlot === 1);
    document.getElementById('hud-wep-svg').innerHTML = DS.weaponSVG(eff.base.svg, '#f29b29');
    document.getElementById('hud-wep-name').textContent = eff.base.name + (eff.tier > 0 ? ` [T${eff.tier}]` : '');
    document.getElementById('hud-fire-mode').textContent = eff.base.mode;
    document.getElementById('hud-ammo').textContent = sl.ammo;
    document.getElementById('hud-reload-bar').style.width = p.reloading ? `${Math.max(0, Math.min(100, (1 - p.reloadTimer / eff.reloadTime) * 100))}%` : '0%';

    document.getElementById('hud-nades').textContent = p.nades;
    document.getElementById('nade-cd-overlay').style.height = p.nades < p.maxNades ? `${(1 - p.nadeRegen) * 100}%` : '0%';
    document.getElementById('btn-overclock-hud').classList.toggle('hidden', !DS.sim.isNearOverclock(p));
    const cb = document.getElementById('btn-candle-hud');
    if (S.mapId === 'bunker' && (p.candles || 0) > 0) { cb.classList.remove('hidden'); cb.textContent = `🕯️ CANDLE [C] (${p.candles})`; }
    else cb.classList.add('hidden');

    document.getElementById('skill-btn-name').textContent = cls.skillLabel;
    const skBtn = document.getElementById('btn-skill-hud');
    if (p.skillCd <= 0) { skBtn.classList.add('ready'); document.getElementById('skill-cd-overlay').style.height = '0%'; document.getElementById('skill-cd-txt').textContent = '[E]'; }
    else { skBtn.classList.remove('ready'); document.getElementById('skill-cd-overlay').style.height = `${(p.skillCd / cls.skillCooldown) * 100}%`; document.getElementById('skill-cd-txt').textContent = `${Math.ceil(p.skillCd)}s`; }
  }

  function init() {
    const csEl = document.getElementById('callsign-input');
    csEl.value = DS.storage.getCallsign();
    document.getElementById('menu-callsign-badge').textContent = `${csEl.value} // VANGUARD`;
    document.getElementById('menu-best-wave').textContent = `BEST WAVE: ${DS.storage.getBestWave()} / 20`;
    csEl.addEventListener('input', () => {
      const c = DS.storage.saveCallsign(csEl.value);
      document.getElementById('menu-callsign-badge').textContent = `${c} // VANGUARD`;
    });

    // Fix Rotate-Lock Trap
    document.getElementById('btn-play-portrait').onclick = () => {
      allowPortrait = true;
      document.getElementById('rotate-overlay').classList.add('hidden');
      DS.audio.ensure();
    };

    // Main Menu & Navigation (PLAY auto-requests fullscreen on mobile!)
    document.getElementById('btn-menu-play').onclick = () => { DS.audio.ensure(); enterFullscreenIfMobile(); showScreen('scr-play'); };
    document.getElementById('btn-menu-armory').onclick = () => { DS.audio.ensure(); renderArmory(); showScreen('scr-armory'); };
    document.getElementById('btn-menu-settings').onclick = () => toggleSettings(true);
    document.getElementById('btn-menu-help').onclick = () => showScreen('scr-help');
    document.getElementById('btn-menu-fs').onclick = toggleFullscreen;
    document.getElementById('btn-menu-audio').onclick = () => {
      DS.audio.ensure();
      const mute = (DS.settings.sfxVol > 0 || DS.settings.musicVol > 0);
      DS.settings.sfxVol = mute ? 0 : 75; DS.settings.musicVol = mute ? 0 : 55;
      DS.storage.saveSettings(DS.settings); DS.audio.applyVolumes(); syncSettingsUI();
    };

    document.getElementById('btn-play-back').onclick = () => showScreen('scr-menu');
    document.getElementById('btn-solo-back').onclick = () => showScreen('scr-play');
    document.getElementById('btn-armory-back').onclick = () => showScreen('scr-menu');
    document.getElementById('btn-help-back').onclick = () => showScreen('scr-menu');
    document.getElementById('btn-mode-solo').onclick = () => { renderSoloSetup(); showScreen('scr-solo'); };
    document.getElementById('btn-mode-host').onclick = () => DS.net.hostLobby(selectedClass, selectedMap);
    document.getElementById('btn-mode-join').onclick = () => DS.net.joinRoom(document.getElementById('inp-join-code').value, selectedClass);
    document.getElementById('btn-solo-deploy').onclick = () => {
      DS.net.cleanup(); DS.map.load(selectedMap);
      const st = DS.sim.createInitialState([{ id:1, name:DS.storage.saveCallsign(csEl.value), classId:selectedClass }], selectedMap);
      DS.state = st; DS.sim.setupMapObjects(selectedMap); launchMatch(st);
    };

    document.getElementById('btn-lobby-leave').onclick = backToMenu;
    document.getElementById('btn-lobby-deploy').onclick = () => DS.net.deploySquad();
    document.getElementById('btn-map-prev').onclick = () => DS.net.cycleMap(-1);
    document.getElementById('btn-map-next').onclick = () => DS.net.cycleMap(1);
    document.getElementById('btn-copy-code').onclick = () => {
      if (navigator.clipboard) navigator.clipboard.writeText(DS.net.roomCode).catch(() => {});
      const b = document.getElementById('btn-copy-code'); b.textContent = 'COPIED!';
      setTimeout(() => { b.textContent = 'COPY'; }, 1000);
    };

    document.getElementById('btn-hud-gear').onclick = () => toggleSettings(true);
    document.getElementById('btn-settings-close').onclick = () => toggleSettings(false);
    document.getElementById('btn-settings-fs').onclick = toggleFullscreen;
    document.getElementById('btn-leave-match').onclick = () => { toggleSettings(false); backToMenu(); };
    document.getElementById('tog-autoaim').onclick = () => { DS.settings.autoAim = !DS.settings.autoAim; DS.storage.saveSettings(DS.settings); syncSettingsUI(); };
    document.getElementById('tog-autofire').onclick = () => { DS.settings.autoFire = !DS.settings.autoFire; DS.storage.saveSettings(DS.settings); syncSettingsUI(); };
    document.getElementById('tog-gfx').onclick = () => { DS.settings.gfxMode = DS.settings.gfxMode === 'high' ? 'phone' : 'high'; DS.storage.saveSettings(DS.settings); syncSettingsUI(); };
    document.getElementById('sel-music-theme').onchange = e => { DS.settings.musicTheme = e.target.value; DS.storage.saveSettings(DS.settings); syncSettingsUI(); };
    document.getElementById('rng-music').oninput = e => { DS.settings.musicVol = Number(e.target.value); document.getElementById('lbl-music').textContent = `${DS.settings.musicVol}%`; DS.audio.applyVolumes(); DS.storage.saveSettings(DS.settings); };
    document.getElementById('rng-sfx').oninput = e => { DS.settings.sfxVol = Number(e.target.value); document.getElementById('lbl-sfx').textContent = `${DS.settings.sfxVol}%`; DS.audio.applyVolumes(); DS.storage.saveSettings(DS.settings); };

    document.getElementById('btn-oc-close').onclick = () => toggleOverclock(false);
    document.getElementById('btn-oc-buy').onclick = () => DS.net.queueAction('overclock');
    document.getElementById('btn-dc-reconnect').onclick = () => { document.getElementById('scr-disconnect').classList.add('hidden'); DS.net.reconnect(); };
    document.getElementById('btn-dc-menu').onclick = () => { document.getElementById('scr-disconnect').classList.add('hidden'); backToMenu(); };
    document.getElementById('btn-redeploy').onclick = backToMenu;

    // HUD & Combat Buttons
    document.getElementById('btn-ping-hud').onclick = () => { if (DS.fx.running) DS.net.queueAction('ping'); };
    document.getElementById('btn-candle-hud').onclick = () => { if (DS.fx.running) DS.net.queueAction('candle'); };
    document.getElementById('btn-overclock-hud').onclick = () => { if (DS.fx.running) toggleOverclock(true); };
    document.getElementById('btn-reload-hud').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); DS.audio.ensure(); if (DS.fx.running && !DS.fx.paused) DS.net.queueAction('reload'); });
    document.getElementById('btn-skill-hud').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); DS.audio.ensure(); if (DS.fx.running && !DS.fx.paused) DS.net.queueAction('skill'); });
    document.getElementById('btn-swap-hud').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); DS.audio.ensure(); if (DS.fx.running && !DS.fx.paused) DS.net.queueAction('swap', -1); });
    document.getElementById('btn-nade-hud').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); DS.audio.ensure(); if (DS.fx.running && !DS.fx.paused) DS.net.queueAction('nade'); });
    const sh = document.getElementById('btn-shoot-hud');
    sh.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); DS.audio.ensure(); input.touchFireHeld = true; });
    sh.addEventListener('pointerup', () => { input.touchFireHeld = false; });
    sh.addEventListener('pointercancel', () => { input.touchFireHeld = false; });

    // Floating Dual-Thumbstick Touch Zones (Left 45% Move / Right 55% Aim & Auto-Fire)
    const wrap = document.getElementById('game-wrap');
    wrap.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'touch') return;
      DS.audio.ensure();
      enableTouchUI();
      if (!DS.fx.running || DS.fx.paused || isAnyModalOpen()) return;
      if (e.target.closest('button, input, select')) return;

      e.preventDefault();
      if (e.clientX < window.innerWidth * 0.45) {
        if (!input.joyL.active) activateFloatingStick(input.joyL, 'joy-left', 'stick-left', e.pointerId, e.clientX, e.clientY);
      } else {
        if (!input.joyR.active) activateFloatingStick(input.joyR, 'joy-right', 'stick-right', e.pointerId, e.clientX, e.clientY);
      }
    });
    window.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') {
        if (input.joyL.active && e.pointerId === input.joyL.id) {
          updateFloatingStick(input.joyL, 'joy-left', 'stick-left', e.clientX, e.clientY);
        } else if (input.joyR.active && e.pointerId === input.joyR.id) {
          updateFloatingStick(input.joyR, 'joy-right', 'stick-right', e.clientX, e.clientY);
        }
        return;
      }
      const cv = document.getElementById('game');
      const r = cv.getBoundingClientRect();
      input.mouseScreenX = ((e.clientX - r.left) / r.width) * C.VIEW_W;
      input.mouseScreenY = ((e.clientY - r.top) / r.height) * C.VIEW_H;
      DS.fx.mouseActive = true;
    });
    const endTouchPtr = e => {
      if (input.joyL.active && e.pointerId === input.joyL.id) resetStick(input.joyL, 'joy-left', 'stick-left');
      if (input.joyR.active && e.pointerId === input.joyR.id) resetStick(input.joyR, 'joy-right', 'stick-right');
      if (e.pointerType !== 'touch' && e.button === 0) input.mouseDown = false;
    };
    window.addEventListener('pointerup', endTouchPtr);
    window.addEventListener('pointercancel', endTouchPtr);

    // Desktop Canvas Mouse
    const cv = document.getElementById('game');
    cv.addEventListener('pointerdown', e => {
      DS.audio.ensure();
      if (e.pointerType === 'touch') return;
      const r = cv.getBoundingClientRect();
      input.mouseScreenX = ((e.clientX - r.left) / r.width) * C.VIEW_W;
      input.mouseScreenY = ((e.clientY - r.top) / r.height) * C.VIEW_H;
      DS.fx.mouseActive = true;
      if (e.button === 0 && !DS.fx.paused && !isAnyModalOpen()) input.mouseDown = true;
    });

    // Keyboard & Scroll
    window.addEventListener('keydown', e => {
      if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      input.keys[k] = true;
      if (k === 'escape') {
        if (!document.getElementById('scr-overclock').classList.contains('hidden')) { toggleOverclock(false); return; }
        if (DS.fx.running) { toggleSettings(); return; }
      }
      if (!DS.fx.running || DS.fx.paused) return;
      const lp = DS.state.players.find(pl => pl.id === DS.net.localPlayerId);
      if (k === 'r') DS.net.queueAction('reload');
      if (k === 'e') { if (DS.sim.isNearOverclock(lp)) toggleOverclock(true); else DS.net.queueAction('skill'); }
      if (k === ' ') { e.preventDefault(); DS.net.queueAction('skill'); }
      if (k === 'q' || k === '1' || k === '2') DS.net.queueAction('swap', k === '1' ? 0 : k === '2' ? 1 : -1);
      if (k === 'g') DS.net.queueAction('nade');
      if (k === 'c') DS.net.queueAction('candle');
      if (k === 'p') DS.net.queueAction('ping');
    });
    window.addEventListener('keyup', e => { input.keys[e.key.toLowerCase()] = false; });
    window.addEventListener('wheel', e => { if (DS.fx.running && !DS.fx.paused && Math.abs(e.deltaY) > 2) DS.net.queueAction('swap', -1); }, { passive:true });

    document.addEventListener('fullscreenchange', updateFsBtns);
    document.addEventListener('webkitfullscreenchange', updateFsBtns);
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);

    const hasTouch = ('ontouchstart' in window || navigator.maxTouchPoints > 0);
    document.getElementById('controls-layer').classList.toggle('is-desktop', !hasTouch);
    if (hasTouch) enableTouchUI();
    syncSettingsUI();
    checkOrientation();
    showScreen('scr-menu');
  }

  DS.ui = {
    input, get selectedClass() { return selectedClass; },
    init, showScreen, showToast, showDisconnect, showEndScreen,
    renderLobby, refreshOverclockIfOpen, launchMatch, backToMenu,
    updateHUD, getLocalInput, getPlayerInput, isAnyModalOpen
  };
})();