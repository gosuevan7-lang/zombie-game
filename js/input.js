(() => {
  'use strict';
  const DS = window.DS;
  const { VIEW_W, VIEW_H, Y_SQUASH, Z_SCALE } = DS;

  function enableTouchUI() {
    if (DS.renderState.isTouch) return;
    DS.renderState.isTouch = true;
    document.getElementById('joy-left').style.display = 'block';
    document.getElementById('joy-right').style.display = 'block';
    document.getElementById('action-btns').classList.remove('desktop-row');
    syncTouchShootBtn();
    checkOrientationOverlay();
  }

  function syncTouchShootBtn() {
    const sb = document.getElementById('btn-shoot-hud');
    if (sb) sb.style.display = (DS.renderState.isTouch && !DS.settings.autoFire) ? 'flex' : 'none';
  }

  function checkOrientationOverlay() {
    const isP = window.innerHeight > window.innerWidth && (DS.renderState.isTouch || window.innerWidth <= 820);
    document.getElementById('rotate-overlay').style.display = isP ? 'flex' : 'none';
  }

  const isFullscreen = () => !!(document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement);

  function updateFullscreenButtons() {
    const txt = isFullscreen() ? '✕ EXIT FULL' : '⛶ FULLSCREEN';
    document.getElementById('btn-fullscreen-menu').textContent = txt;
    document.getElementById('btn-fullscreen-set').textContent = txt;
  }

  function toggleLandscapeFullscreen() {
    DS.ensureAudio();
    if (isFullscreen()) {
      const ex = document.exitFullscreen || document.webkitExitFullscreen || document.mozCancelFullScreen;
      if (ex) Promise.resolve(ex.call(document)).catch(() => {});
      if (screen.orientation && screen.orientation.unlock) { try { screen.orientation.unlock(); } catch {} }
    } else {
      const el = document.documentElement;
      const req = el.requestFullscreen || el.webkitRequestFullscreen || el.mozRequestFullScreen;
      if (req) {
        Promise.resolve(req.call(el)).then(() => {
          if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
        }).catch(() => {});
      }
    }
  }

  function queueLocalAction(type, slotIdx = -1) {
    const p = DS.gameState.players.find(pl => pl.id === DS.net.localPlayerId);
    if (!p) return;
    if (type === 'overclock') {
      if (DS.net.mode === 'client') DS.net.pendingActions.overclock = true;
      else DS.upgradeActiveWeapon(p);
      return;
    }
    if (DS.net.mode === 'client') {
      if (type === 'reload') DS.net.pendingActions.reload = true;
      if (type === 'skill') DS.net.pendingActions.skill = true;
      if (type === 'swap') { DS.net.pendingActions.swap = true; DS.net.pendingActions.targetSlot = slotIdx; }
      if (type === 'candle') DS.net.pendingActions.candle = true;
      if (type === 'ping') DS.net.pendingActions.ping = true;
    } else {
      if (type === 'reload') DS.triggerReload(p);
      if (type === 'skill') DS.triggerSkill(p);
      if (type === 'swap') DS.swapWeaponSlot(p, slotIdx);
      if (type === 'candle') DS.placeCandle(p);
      if (type === 'ping') DS.triggerPing(p);
    }
  }

  function getLocalAimAndMoveInput(p) {
    const inp = DS.input;
    const rs = DS.renderState;
    const gs = DS.gameState;
    let mx = 0, my = 0;
    if (inp.keys['w'] || inp.keys['arrowup']) my -= 1;
    if (inp.keys['s'] || inp.keys['arrowdown']) my += 1;
    if (inp.keys['a'] || inp.keys['arrowleft']) mx -= 1;
    if (inp.keys['d'] || inp.keys['arrowright']) mx += 1;
    if (inp.joyL.active) { mx += inp.joyL.dx; my += inp.joyL.dy; }
    const mag = Math.hypot(mx, my);
    if (mag > 1) { mx /= mag; my /= mag; }

    let firing = inp.touchFireHeld;
    let targeted = false;
    const ac = {
      tx: p.x + Math.cos(p.aimAngle) * 100,
      ty: p.y + Math.sin(p.aimAngle) * 100,
      targetZ: p.z + 8,
      aimAngle: p.aimAngle
    };

    if (inp.joyR.active && inp.joyR.mag > 0.18) {
      ac.aimAngle = Math.atan2(inp.joyR.dy, inp.joyR.dx);
      ac.tx = p.x + Math.cos(ac.aimAngle) * 120;
      ac.ty = p.y + Math.sin(ac.aimAngle) * 120;
      if (inp.joyR.mag > 0.35) firing = true;
      if (DS.settings.autoFire && DS.hasTargetInManualCone(p, ac.aimAngle, 205)) targeted = true;
    } else if (DS.settings.autoAim) {
      const found = DS.findAimTarget(p, 210);
      if (found) {
        ac.aimAngle = Math.atan2(found.target.y - p.y, found.target.x - p.x);
        ac.tx = found.target.x; ac.ty = found.target.y; ac.targetZ = found.targetZ;
        targeted = true;
      } else if (mag > 0.2) ac.aimAngle = Math.atan2(my, mx);
      if (inp.mouseDown) firing = true;
    } else {
      if (rs.mouseActive) {
        const wxF = rs.cam.x + (inp.mouseScreenX - VIEW_W * 0.5);
        const wyF = rs.cam.y + (inp.mouseScreenY - VIEW_H * 0.5 + (p.z - rs.cam.z * 0.55) * Z_SCALE) / Y_SQUASH;
        let street = false;
        if (gs.mapId === 'city' && p.floor > 0 && !gs.zombies.some(z => z.floor === p.floor && Math.hypot(z.x - wxF, z.y - wyF) < 16)) {
          const wy0 = rs.cam.y + (inp.mouseScreenY - VIEW_H * 0.5 - (-rs.cam.z * 0.55) * Z_SCALE) / Y_SQUASH;
          if (gs.zombies.some(z => z.floor === 0 && Math.hypot(z.x - wxF, z.y - wy0) < 18) || !DS.isOnFloorSlab(wxF, wyF, p.floor)) {
            street = true; ac.tx = wxF; ac.ty = wy0; ac.targetZ = 6;
          }
        }
        if (!street) { ac.tx = wxF; ac.ty = wyF; ac.targetZ = p.z + 8; }
        ac.aimAngle = Math.atan2(ac.ty - p.y, ac.tx - p.x);
        if (inp.mouseDown) firing = true;
      } else if (mag > 0.2 && rs.isTouch) ac.aimAngle = Math.atan2(my, mx);
      if (DS.settings.autoFire && DS.hasTargetInManualCone(p, ac.aimAngle, 205)) targeted = true;
    }
    if (DS.settings.autoFire && targeted) firing = true;
    return { mx, my, aimAngle: ac.aimAngle, tx: ac.tx, ty: ac.ty, targetZ: ac.targetZ, firing };
  }

  function getPlayerInputForStep(p) {
    if (p.id === DS.net.localPlayerId) return getLocalAimAndMoveInput(p);
    for (const c of DS.net.conns.values()) if (c.playerId === p.id) return c.input;
    return { mx: 0, my: 0, aimAngle: p.aimAngle, tx: p.x, ty: p.y, targetZ: p.z + 8, firing: false };
  }

  function setupJoystick(zEl, sEl, js) {
    const maxR = 34;
    const upd = (cx, cy) => {
      const r = zEl.getBoundingClientRect();
      const ox = r.left + r.width * 0.5;
      const oy = r.top + r.height * 0.5;
      let dx = cx - ox, dy = cy - oy, d = Math.hypot(dx, dy);
      if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
      js.dx = dx / maxR; js.dy = dy / maxR; js.mag = Math.min(1, d / maxR);
      sEl.style.transform = `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px))`;
    };
    const rst = () => {
      js.active = false; js.id = null; js.dx = 0; js.dy = 0; js.mag = 0;
      sEl.style.transform = 'translate(-50%,-50%)';
    };
    zEl.addEventListener('pointerdown', e => {
      e.preventDefault(); DS.ensureAudio(); enableTouchUI();
      zEl.setPointerCapture(e.pointerId); js.active = true; js.id = e.pointerId;
      upd(e.clientX, e.clientY);
    });
    zEl.addEventListener('pointermove', e => {
      if (js.active && e.pointerId === js.id) { e.preventDefault(); upd(e.clientX, e.clientY); }
    });
    zEl.addEventListener('pointerup', e => { if (e.pointerId === js.id) rst(); });
    zEl.addEventListener('pointercancel', e => { if (e.pointerId === js.id) rst(); });
  }

  function bindInputEvents() {
    window.addEventListener('resize', checkOrientationOverlay);
    window.addEventListener('orientationchange', checkOrientationOverlay);
    document.addEventListener('fullscreenchange', updateFullscreenButtons);
    document.addEventListener('webkitfullscreenchange', updateFullscreenButtons);

    window.addEventListener('keydown', e => {
      if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      DS.input.keys[k] = true;
      if (k === 'escape') {
        if (document.getElementById('overclock-modal').style.display === 'flex') { DS.toggleOverclockModal(false); return; }
        if (DS.renderState.running) { DS.toggleSettingsModal(); return; }
      }
      if (!DS.renderState.running || DS.renderState.paused) return;
      const lp = DS.gameState.players.find(pl => pl.id === DS.net.localPlayerId);
      if (k === 'r') queueLocalAction('reload');
      if (k === 'e') { if (DS.isNearOverclock(lp)) DS.toggleOverclockModal(true); else queueLocalAction('skill'); }
      if (k === ' ') { e.preventDefault(); queueLocalAction('skill'); }
      if (k === 'q' || k === '1' || k === '2') queueLocalAction('swap', k === '1' ? 0 : k === '2' ? 1 : -1);
      if (k === 'c') queueLocalAction('candle');
      if (k === 'p') queueLocalAction('ping');
    });
    window.addEventListener('keyup', e => { DS.input.keys[e.key.toLowerCase()] = false; });
    window.addEventListener('wheel', e => {
      if (DS.renderState.running && !DS.renderState.paused && Math.abs(e.deltaY) > 2) queueLocalAction('swap', -1);
    }, { passive: true });

    DS.canvas.addEventListener('pointerdown', e => {
      DS.ensureAudio();
      if (e.pointerType === 'touch') { enableTouchUI(); return; }
      const r = DS.canvas.getBoundingClientRect();
      DS.input.mouseScreenX = ((e.clientX - r.left) / r.width) * VIEW_W;
      DS.input.mouseScreenY = ((e.clientY - r.top) / r.height) * VIEW_H;
      DS.renderState.mouseActive = true;
      if (e.button === 0 && !DS.renderState.paused) DS.input.mouseDown = true;
    });
    window.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') return;
      const r = DS.canvas.getBoundingClientRect();
      DS.input.mouseScreenX = ((e.clientX - r.left) / r.width) * VIEW_W;
      DS.input.mouseScreenY = ((e.clientY - r.top) / r.height) * VIEW_H;
      DS.renderState.mouseActive = true;
    });
    window.addEventListener('pointerup', e => { if (e.pointerType !== 'touch' && e.button === 0) DS.input.mouseDown = false; });

    setupJoystick(document.getElementById('joy-left'), document.getElementById('stick-left'), DS.input.joyL);
    setupJoystick(document.getElementById('joy-right'), document.getElementById('stick-right'), DS.input.joyR);

    document.getElementById('btn-reload').addEventListener('pointerdown', e => {
      e.preventDefault(); DS.ensureAudio(); if (DS.renderState.running && !DS.renderState.paused) queueLocalAction('reload');
    });
    document.getElementById('btn-skill').addEventListener('pointerdown', e => {
      e.preventDefault(); DS.ensureAudio(); if (DS.renderState.running && !DS.renderState.paused) queueLocalAction('skill');
    });
    document.getElementById('btn-swap-hud').addEventListener('pointerdown', e => {
      e.preventDefault(); DS.ensureAudio(); if (DS.renderState.running && !DS.renderState.paused) queueLocalAction('swap', -1);
    });

    const shootBtn = document.getElementById('btn-shoot-hud');
    shootBtn.addEventListener('pointerdown', e => { e.preventDefault(); DS.ensureAudio(); DS.input.touchFireHeld = true; });
    shootBtn.addEventListener('pointerup', () => { DS.input.touchFireHeld = false; });
    shootBtn.addEventListener('pointercancel', () => { DS.input.touchFireHeld = false; });

    document.getElementById('btn-overclock-hud').addEventListener('click', () => { if (DS.renderState.running) DS.toggleOverclockModal(true); });
    document.getElementById('btn-candle-hud').addEventListener('click', () => { if (DS.renderState.running) queueLocalAction('candle'); });
    document.getElementById('btn-ping-hud').addEventListener('click', () => { if (DS.renderState.running) queueLocalAction('ping'); });
  }

  Object.assign(DS, {
    enableTouchUI, syncTouchShootBtn, checkOrientationOverlay,
    isFullscreen, updateFullscreenButtons, toggleLandscapeFullscreen,
    queueLocalAction, getLocalAimAndMoveInput, getPlayerInputForStep, bindInputEvents
  });
})();
