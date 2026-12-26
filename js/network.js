(() => {
  'use strict';
  const DS = window.DS;
  const { CLASSES, DT, escHtml } = DS;

  const r1 = n => Math.round(n * 10) / 10;

  function makeRoomCode() {
    const ch = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 4; i++) s += ch[Math.floor(Math.random() * ch.length)];
    return s;
  }

  function renderLobbyUI() {
    const net = DS.net;
    document.getElementById('lobby-room-code').textContent = net.roomCode;
    document.getElementById('lobby-role-tag').textContent = net.mode === 'host' ? 'HOSTING CO-OP' : 'CONNECTED TO HOST';
    const ms = document.getElementById('lobby-map-select');
    ms.value = net.lobbyMap;
    ms.disabled = (net.mode !== 'host');
    let h = '';
    for (let i = 0; i < 4; i++) {
      const m = net.lobbyRoster[i];
      h += m
        ? `<div class="lobby-slot filled"><div><div class="pname">${escHtml(m.name)}</div><div class="pclass">${CLASSES[m.classId].name}</div></div><span class="pbadge">${m.isHost ? 'HOST' : 'READY'}</span></div>`
        : `<div class="lobby-slot"><div><div class="pname" style="color:var(--muted)">SLOT ${i + 1}</div><div class="pclass">Open...</div></div></div>`;
    }
    document.getElementById('lobby-slots').innerHTML = h;
    const db = document.getElementById('btn-lobby-deploy');
    const mg = document.getElementById('lobby-msg');
    if (net.mode === 'host') {
      db.style.display = 'block';
      mg.textContent = `${net.lobbyRoster.length}/4 Ready`;
    } else {
      db.style.display = 'none';
      mg.textContent = 'Waiting for Host...';
    }
  }

  function cleanupNet() {
    const net = DS.net;
    for (const c of net.conns.values()) { try { c.conn.close(); } catch {} }
    net.conns.clear();
    if (net.hostConn) { try { net.hostConn.close(); } catch {} net.hostConn = null; }
    if (net.peer) { try { net.peer.destroy(); } catch {} net.peer = null; }
    net.mode = 'solo';
    net.roomCode = '';
    net.lobbyRoster = [];
    net.localPlayerId = 1;
    net.nextPlayerId = 2;
  }

  function broadcastRoster() {
    const net = DS.net;
    for (const c of net.conns.values()) {
      if (c.conn.open) c.conn.send({ type: 'roster', roster: net.lobbyRoster, mapId: net.lobbyMap });
    }
    renderLobbyUI();
  }

  function removeDisconnectedPeer(peerId) {
    const net = DS.net;
    const cd = net.conns.get(peerId);
    if (!cd) return;
    const leftEntry = net.lobbyRoster.find(r => r.peerId === peerId);
    const leftName = leftEntry ? leftEntry.name : `PLAYER-${cd.playerId}`;
    net.lobbyRoster = net.lobbyRoster.filter(r => r.peerId !== peerId);
    net.conns.delete(peerId);
    if (DS.renderState.running) {
      DS.gameState.players = DS.gameState.players.filter(pl => pl.id !== cd.playerId);
      DS.gameState.pings = DS.gameState.pings.filter(pg => pg.ownerId !== cd.playerId);
      DS.emitFxEvent({ k: 'banner', t: `${leftName} DISCONNECTED` });
    } else {
      broadcastRoster();
    }
  }

  function showDisconnectModal(msg) {
    DS.renderState.running = false;
    DS.renderState.paused = true;
    DS.input.mouseDown = false;
    DS.input.touchFireHeld = false;
    document.getElementById('dc-msg').textContent = msg || 'Lost connection to Host.';
    document.getElementById('btn-dc-reconnect').style.display = DS.net.lastRoomCode ? 'block' : 'none';
    document.getElementById('disconnect-modal').style.display = 'flex';
  }

  function startHostLobby() {
    DS.ensureAudio();
    if (typeof Peer === 'undefined') { alert('PeerJS failed to load. Play Solo or check internet!'); return; }
    cleanupNet();
    const net = DS.net;
    const callsignEl = document.getElementById('callsign-input');
    const mn = DS.saveCallsign(callsignEl.value);
    net.mode = 'host';
    net.roomCode = makeRoomCode();
    net.localPlayerId = 1;
    net.nextPlayerId = 2;
    net.lobbyMap = DS.selectedMap;
    net.lobbyRoster = [{ id: 1, peerId: 'host', name: mn, classId: DS.selectedClass, isHost: true }];
    document.getElementById('lobby-class-select').value = DS.selectedClass;
    document.getElementById('title-screen').style.display = 'none';
    document.getElementById('lobby-screen').style.display = 'flex';
    renderLobbyUI();

    net.peer = new Peer('ds25d-' + net.roomCode);
    net.peer.on('error', err => { document.getElementById('lobby-msg').textContent = 'Net error: ' + err.type; });
    net.peer.on('connection', conn => {
      if (net.lobbyRoster.length + net.conns.size >= 4 + 1 || DS.renderState.running || net.lobbyRoster.length >= 4) {
        conn.on('open', () => { conn.send({ type: 'full' }); conn.close(); });
        return;
      }
      const nid = net.nextPlayerId++;
      net.conns.set(conn.peer, {
        conn,
        playerId: nid,
        lastSeen: performance.now(),
        input: { mx: 0, my: 0, aimAngle: 0, tx: 0, ty: 0, targetZ: 0, firing: false }
      });
      conn.on('data', msg => {
        if (!msg || typeof msg !== 'object') return;
        const cd = net.conns.get(conn.peer);
        if (cd) cd.lastSeen = performance.now();
        if (msg.type === 'hello') {
          if (net.lobbyRoster.length >= 4) {
            conn.send({ type: 'full' }); conn.close(); return;
          }
          net.lobbyRoster.push({
            id: nid,
            peerId: conn.peer,
            name: (msg.name || `SOLDIER-${nid}`).toUpperCase().slice(0, 12),
            classId: CLASSES[msg.classId] ? msg.classId : 'infantry',
            isHost: false
          });
          conn.send({ type: 'welcome', playerId: nid, roster: net.lobbyRoster, mapId: net.lobbyMap });
          broadcastRoster();
        } else if (msg.type === 'class') {
          const e = net.lobbyRoster.find(r => r.peerId === conn.peer);
          if (e && CLASSES[msg.classId]) { e.classId = msg.classId; broadcastRoster(); }
        } else if (msg.type === 'input' && cd) {
          cd.input = msg.inp;
          if (DS.renderState.running) {
            const pl = DS.gameState.players.find(p => p.id === cd.playerId);
            if (pl && msg.act) {
              if (msg.act.reload) DS.triggerReload(pl);
              if (msg.act.skill) DS.triggerSkill(pl);
              if (msg.act.swap) DS.swapWeaponSlot(pl, msg.act.targetSlot);
              if (msg.act.overclock) DS.upgradeActiveWeapon(pl);
              if (msg.act.candle) DS.placeCandle(pl);
              if (msg.act.ping) DS.triggerPing(pl);
            }
          }
        }
      });
      conn.on('close', () => removeDisconnectedPeer(conn.peer));
      conn.on('error', () => removeDisconnectedPeer(conn.peer));
    });
  }

  function joinCoopRoom(codeRaw) {
    DS.ensureAudio();
    if (typeof Peer === 'undefined') { alert('PeerJS failed to load.'); return; }
    const code = (codeRaw || '').trim().toUpperCase();
    if (code.length !== 4) { document.getElementById('net-status').textContent = 'Enter 4-letter code!'; return; }
    cleanupNet();
    const net = DS.net;
    const callsignEl = document.getElementById('callsign-input');
    const mn = DS.saveCallsign(callsignEl.value);
    net.mode = 'client';
    net.roomCode = code;
    net.lastRoomCode = code;
    document.getElementById('net-status').textContent = 'Connecting...';
    net.peer = new Peer();
    net.peer.on('error', err => {
      document.getElementById('net-status').textContent = 'Failed: ' + err.type;
      if (DS.renderState.running) showDisconnectModal('Connection error: ' + err.type);
    });
    net.peer.on('open', () => {
      const conn = net.peer.connect('ds25d-' + code, { reliable: true });
      net.hostConn = conn;
      conn.on('open', () => { conn.send({ type: 'hello', name: mn, classId: DS.selectedClass }); });
      conn.on('data', msg => {
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'full') { document.getElementById('net-status').textContent = 'Room full/started!'; cleanupNet(); }
        else if (msg.type === 'welcome') {
          net.localPlayerId = msg.playerId;
          net.lobbyRoster = msg.roster;
          net.lobbyMap = msg.mapId || 'city';
          document.getElementById('lobby-class-select').value = DS.selectedClass;
          document.getElementById('title-screen').style.display = 'none';
          document.getElementById('lobby-screen').style.display = 'flex';
          document.getElementById('net-status').textContent = '';
          renderLobbyUI();
        } else if (msg.type === 'roster') {
          net.lobbyRoster = msg.roster;
          if (msg.mapId) net.lobbyMap = msg.mapId;
          renderLobbyUI();
        } else if (msg.type === 'start') {
          DS.launchMatchFromState(msg.state);
        } else if (msg.type === 'snap') {
          applyClientSnapshot(msg.s);
          if (msg.ev) for (const ev of msg.ev) DS.handleFxEvent(ev);
          if (document.getElementById('overclock-modal').style.display === 'flex') DS.renderOverclockUI();
        }
      });
      conn.on('close', () => {
        if (DS.renderState.running) showDisconnectModal('Host disconnected from match.');
        else {
          document.getElementById('lobby-screen').style.display = 'none';
          document.getElementById('title-screen').style.display = 'flex';
          cleanupNet();
        }
      });
      conn.on('error', () => { if (DS.renderState.running) showDisconnectModal('Connection error with Host.'); });
    });
  }

  function sendHostSnapshot() {
    const gs = DS.gameState;
    const s = {
      mapId: gs.mapId, tick: gs.tick, time: r1(gs.time), wave: gs.wave,
      waveState: gs.waveState, zombiesToSpawn: gs.zombiesToSpawn, stats: gs.stats,
      players: gs.players.map(p => ({
        id: p.id, name: p.name, classId: p.classId, x: r1(p.x), y: r1(p.y), z: r1(p.z),
        floor: p.floor, vx: r1(p.vx), vy: r1(p.vy), legsAngle: r1(p.legsAngle),
        aimAngle: r1(p.aimAngle), upperAngle: r1(p.upperAngle), leanX: r1(p.leanX), leanY: r1(p.leanY),
        stridePhase: r1(p.stridePhase), hp: Math.ceil(p.hp), maxHp: p.maxHp,
        slots: p.slots, activeSlot: p.activeSlot, coins: p.coins, candles: p.candles,
        reloading: p.reloading, reloadTimer: r1(p.reloadTimer), skillCd: r1(p.skillCd),
        overdriveTimer: r1(p.overdriveTimer), hitFlash: r1(p.hitFlash), downed: p.downed,
        bleedTimer: r1(p.bleedTimer), reviveProgress: r1(p.reviveProgress),
        dead: p.dead, kills: p.kills, damageDealt: p.damageDealt
      })),
      turrets: gs.turrets.map(t => ({ id: t.id, ownerId: t.ownerId, x: r1(t.x), y: r1(t.y), z: r1(t.z), floor: t.floor, angle: r1(t.angle), hp: Math.ceil(t.hp), maxHp: t.maxHp, hitFlash: r1(t.hitFlash) })),
      medStations: gs.medStations.map(m => ({ id: m.id, x: r1(m.x), y: r1(m.y), z: r1(m.z), floor: m.floor, radius: m.radius, pulse: r1(m.pulse) })),
      zombies: gs.zombies.map(z => ({ id: z.id, type: z.type, x: r1(z.x), y: r1(z.y), z: r1(z.z), floor: z.floor, vx: r1(z.vx), vy: r1(z.vy), radius: z.radius, angle: r1(z.angle), upperAngle: r1(z.upperAngle), stridePhase: r1(z.stridePhase), hp: Math.ceil(z.hp), maxHp: z.maxHp, state: z.state, slowTimer: r1(z.slowTimer), hitFlash: r1(z.hitFlash), lungeDirX: r1(z.lungeDirX), lungeDirY: r1(z.lungeDirY) })),
      bullets: gs.bullets.map(b => ({ id: b.id, kind: b.kind, tier: b.tier, x: r1(b.x), y: r1(b.y), z: r1(b.z), vx: r1(b.vx), vy: r1(b.vy), floor: b.floor, color: b.color, pierce: b.pierce, life: r1(b.life), maxLife: b.maxLife })),
      enemyProjectiles: gs.enemyProjectiles.map(e => ({ x: r1(e.x), y: r1(e.y), z: r1(e.z), floor: e.floor })),
      acidPools: gs.acidPools.map(a => ({ x: r1(a.x), y: r1(a.y), floor: a.floor, radius: a.radius })),
      mortars: gs.mortars.map(m => ({ x: r1(m.x), y: r1(m.y), floor: m.floor, radius: m.radius, timer: r1(m.timer), maxTimer: m.maxTimer })),
      barrels: gs.barrels.filter(b => !b.dead && !b.exploded).map(b => ({ id: b.id, x: r1(b.x), y: r1(b.y), z: r1(b.z), floor: b.floor, dead: false, exploded: false })),
      pickups: gs.pickups.map(p => ({ id: p.id, type: p.type, weaponKey: p.weaponKey, x: r1(p.x), y: r1(p.y), z: r1(p.z), floor: p.floor, bob: r1(p.bob), ttl: r1(p.ttl), maxTtl: p.maxTtl })),
      coins: gs.coins.map(c => ({ id: c.id, x: r1(c.x), y: r1(c.y), z: r1(c.z), floor: c.floor, val: c.val, bob: r1(c.bob) })),
      braziers: gs.braziers.map(b => ({ id: b.id, x: b.x, y: b.y, floor: b.floor, litTimer: r1(b.litTimer) })),
      candles: gs.candles.map(c => ({ id: c.id, x: c.x, y: c.y, floor: c.floor, lit: c.lit, litTimer: r1(c.litTimer) })),
      pings: gs.pings.map(p => ({ id: p.id, ownerId: p.ownerId, name: p.name, x: r1(p.x), y: r1(p.y), z: r1(p.z), floor: p.floor, loc: p.loc, ttl: r1(p.ttl) }))
    };
    const ev = DS.net.pendingEvents.splice(0);
    for (const cd of DS.net.conns.values()) {
      if (cd.conn.open) cd.conn.send({ type: 'snap', s, ev });
    }
  }

  function applyClientSnapshot(s) {
    for (const b of s.bullets) { b.prevX = b.x - b.vx * DT; b.prevY = b.y - b.vy * DT; b.prevZ = b.z; }
    Object.assign(DS.gameState, s);
  }

  function sendClientInput() {
    const net = DS.net;
    if (!net.hostConn || !net.hostConn.open) return;
    const p = DS.gameState.players.find(pl => pl.id === net.localPlayerId);
    if (!p) return;
    const inp = DS.getLocalAimAndMoveInput(p);
    const act = { ...net.pendingActions };
    net.pendingActions.reload = false;
    net.pendingActions.skill = false;
    net.pendingActions.swap = false;
    net.pendingActions.overclock = false;
    net.pendingActions.candle = false;
    net.pendingActions.ping = false;
    net.hostConn.send({ type: 'input', inp, act });
  }

  function bindNetworkEvents() {
    const dcMod = document.getElementById('disconnect-modal');
    document.getElementById('btn-dc-reconnect').addEventListener('click', () => {
      dcMod.style.display = 'none';
      if (DS.net.lastRoomCode) joinCoopRoom(DS.net.lastRoomCode);
    });
    document.getElementById('btn-dc-menu').addEventListener('click', () => {
      dcMod.style.display = 'none';
      DS.backToMainMenu();
    });
  }

  Object.assign(DS, {
    renderLobbyUI, cleanupNet, broadcastRoster, removeDisconnectedPeer,
    showDisconnectModal, startHostLobby, joinCoopRoom,
    sendHostSnapshot, applyClientSnapshot, sendClientInput, bindNetworkEvents
  });
})();
