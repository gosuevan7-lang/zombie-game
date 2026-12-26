(() => {
  'use strict';
  const DS = window.DS;
  const { CLASSES, MAX_WAVES, DT, escHtml } = DS;

  function launchMatchFromState(st) {
    DS.ensureAudio();
    DS.loadMapGeometry(st.mapId || 'city');
    DS.gameState = st;
    const rs = DS.renderState;
    rs.particles = []; rs.casings = []; rs.decals = []; rs.shockwaves = [];
    rs.muzzleFlashes = []; rs.beams = []; rs.explosions = []; rs.explosionLights = []; rs.rainDrops = [];
    rs.cam = st.mapId === 'bunker' ? { x: 400, y: 270, z: 0 } : { x: 370, y: 280, z: 0 };
    rs.mainRoofAlpha = 1; rs.outpostRoofAlpha = 1; rs.floorAlphas = [1, 0, 0];
    rs.paused = false; rs.running = true;

    document.getElementById('title-screen').style.display = 'none';
    document.getElementById('lobby-screen').style.display = 'none';
    document.getElementById('end-screen').style.display = 'none';
    document.getElementById('disconnect-modal').style.display = 'none';
    document.getElementById('hud').style.display = 'flex';
    document.getElementById('controls-layer').style.display = 'block';
    DS.syncSettingsUI();
    DS.updateHUD();
  }

  function deploySolo() {
    DS.cleanupNet();
    DS.loadMapGeometry(DS.selectedMap);
    const callsignEl = document.getElementById('callsign-input');
    const st = DS.createInitialGameState(
      [{ id: 1, name: DS.saveCallsign(callsignEl.value), classId: DS.selectedClass }],
      DS.selectedMap
    );
    DS.gameState = st;
    DS.setupMapObjects(DS.selectedMap);
    launchMatchFromState(st);
  }

  function deployHostSquad() {
    if (DS.net.mode !== 'host') return;
    DS.loadMapGeometry(DS.net.lobbyMap);
    const st = DS.createInitialGameState(DS.net.lobbyRoster, DS.net.lobbyMap);
    DS.gameState = st;
    DS.setupMapObjects(DS.net.lobbyMap);
    for (const cd of DS.net.conns.values()) {
      if (cd.conn.open) cd.conn.send({ type: 'start', state: st });
    }
    launchMatchFromState(st);
  }

  function endGame(victory, fp = DS.gameState.players) {
    DS.renderState.running = false;
    DS.renderState.paused = false;
    DS.input.mouseDown = false;
    DS.input.touchFireHeld = false;
    document.getElementById('overclock-modal').style.display = 'none';
    DS.playStinger(victory ? 'victory' : 'gameover');

    const te = document.getElementById('end-title');
    const se = document.getElementById('end-sub');
    if (victory) {
      te.textContent = 'SECTOR SECURED — VICTORY!';
      te.style.color = '#35c46b';
      se.textContent = 'ALL 20 WAVES & 4 BOSSES ELIMINATED';
    } else {
      te.textContent = 'MIA — OVERRUN';
      te.style.color = '#eb5656';
      se.textContent = 'SQUAD SIGNAL LOST IN DEAD SECTOR';
    }
    document.getElementById('go-wave').textContent = `${DS.gameState.wave}/${MAX_WAVES}`;
    document.getElementById('go-kills').textContent = DS.gameState.stats.kills;
    const sec = Math.floor(DS.gameState.time);
    document.getElementById('go-time').textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    document.getElementById('end-scoreboard').innerHTML = (fp || []).map(
      pl => `<tr><td><b>${escHtml(pl.name)}</b></td><td>${CLASSES[pl.classId].name}</td><td>${pl.kills}</td><td>${pl.damageDealt}</td></tr>`
    ).join('');
    document.getElementById('end-screen').style.display = 'flex';
  }

  function backToMainMenu() {
    DS.renderState.running = false;
    DS.renderState.paused = false;
    document.getElementById('overclock-modal').style.display = 'none';
    document.getElementById('disconnect-modal').style.display = 'none';
    DS.cleanupNet();
    DS.loadMapGeometry(DS.selectedMap);
    document.getElementById('end-screen').style.display = 'none';
    document.getElementById('lobby-screen').style.display = 'none';
    document.getElementById('hud').style.display = 'none';
    document.getElementById('controls-layer').style.display = 'none';
    document.getElementById('title-screen').style.display = 'flex';
  }

  Object.assign(DS, { launchMatchFromState, deploySolo, deployHostSquad, endGame, backToMainMenu });

  // Bind menus & controls
  const callsignEl = document.getElementById('callsign-input');
  callsignEl.value = DS.getSavedCallsign();
  callsignEl.addEventListener('input', () => DS.saveCallsign(callsignEl.value));

  document.querySelectorAll('.class-card').forEach(c => {
    c.addEventListener('click', () => {
      document.querySelectorAll('.class-card').forEach(x => x.classList.remove('selected'));
      c.classList.add('selected');
      DS.selectedClass = c.dataset.class;
    });
  });

  document.querySelectorAll('.map-card').forEach(m => {
    m.addEventListener('click', () => {
      document.querySelectorAll('.map-card').forEach(x => x.classList.remove('selected'));
      m.classList.add('selected');
      DS.selectedMap = m.dataset.map;
    });
  });

  document.getElementById('lobby-class-select').addEventListener('change', e => {
    DS.selectedClass = e.target.value;
    if (DS.net.mode === 'host') {
      const m = DS.net.lobbyRoster.find(r => r.id === 1);
      if (m) { m.classId = DS.selectedClass; DS.broadcastRoster(); }
    } else if (DS.net.mode === 'client' && DS.net.hostConn && DS.net.hostConn.open) {
      DS.net.hostConn.send({ type: 'class', classId: DS.selectedClass });
    }
  });

  document.getElementById('lobby-map-select').addEventListener('change', e => {
    if (DS.net.mode === 'host') {
      DS.net.lobbyMap = e.target.value;
      DS.broadcastRoster();
    }
  });

  document.getElementById('btn-solo').addEventListener('click', deploySolo);
  document.getElementById('btn-host').addEventListener('click', DS.startHostLobby);
  document.getElementById('btn-join-toggle').addEventListener('click', () => {
    const jr = document.getElementById('join-row');
    jr.style.display = jr.style.display === 'flex' ? 'none' : 'flex';
  });
  document.getElementById('btn-join-go').addEventListener('click', () => {
    DS.joinCoopRoom(document.getElementById('join-code-input').value);
  });
  document.getElementById('btn-lobby-leave').addEventListener('click', backToMainMenu);
  document.getElementById('btn-lobby-deploy').addEventListener('click', deployHostSquad);
  document.getElementById('btn-copy-code').addEventListener('click', () => {
    if (navigator.clipboard) navigator.clipboard.writeText(DS.net.roomCode).catch(() => {});
    const b = document.getElementById('btn-copy-code');
    b.textContent = 'COPIED!';
    setTimeout(() => { b.textContent = 'COPY CODE'; }, 1200);
  });
  document.getElementById('btn-guide').addEventListener('click', () => {
    document.getElementById('guide-screen').style.display = 'flex';
  });
  document.getElementById('btn-guide-close').addEventListener('click', () => {
    document.getElementById('guide-screen').style.display = 'none';
  });
  document.getElementById('btn-redeploy').addEventListener('click', backToMainMenu);

  DS.bindInputEvents();
  DS.bindNetworkEvents();
  DS.bindUIEvents();

  // Init sprites, UI & start main loop
  DS.buildSpriteCaches();
  DS.syncSettingsUI();
  if ('ontouchstart' in window || navigator.maxTouchPoints > 0) DS.enableTouchUI();
  DS.checkOrientationOverlay();

  let lastTs = performance.now();
  let acc = 0;

  function loop(ts) {
    const dt = Math.min(0.1, (ts - lastTs) / 1000);
    lastTs = ts;
    DS.tickMusic();
    if (DS.renderState.running) {
      if (!DS.renderState.paused) {
        acc += dt;
        let steps = 0;
        while (acc >= DT && steps < 4) {
          if (DS.net.mode !== 'client') {
            DS.stepSimulation();
            if (DS.net.mode === 'host') {
              DS.net.syncAccum += DT;
              if (DS.net.syncAccum >= 1 / 24) {
                DS.net.syncAccum = 0;
                DS.sendHostSnapshot();
              }
            }
          } else {
            DS.net.syncAccum += DT;
            if (DS.net.syncAccum >= 1 / 30) {
              DS.net.syncAccum = 0;
              DS.sendClientInput();
            }
          }
          DS.updateVisualFX();
          acc -= DT;
          steps++;
        }
        if (steps > 0) DS.updateHUD();
      }
    } else {
      DS.renderState.cam.x = 390 + Math.sin(ts * 0.0003) * 40;
      DS.renderState.cam.y = 265 + Math.cos(ts * 0.00025) * 22;
      DS.renderState.cam.z = 0;
      DS.renderState.mainRoofAlpha = 1;
      DS.renderState.outpostRoofAlpha = 1;
      DS.renderState.floorAlphas = [1, 1, 1];
    }
    DS.renderFrame();
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})();
