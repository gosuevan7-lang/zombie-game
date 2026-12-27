window.DS = window.DS || {};

(() => {
  'use strict';

  const DS = window.DS;
  const DT = DS.CONST.DT;
  const r2 = n => Math.round(n * 100) / 100;

  // STUN + TURN Relay Configuration for Cross-Network 4G/5G/Wi-Fi Mobile Co-op
  const PEER_CFG = {
    config: {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        {
          urls: 'turn:openrelay.metered.ca:80',
          username: 'openrelayproject',
          credential: 'openrelayproject'
        },
        {
          urls: 'turn:openrelay.metered.ca:443',
          username: 'openrelayproject',
          credential: 'openrelayproject'
        },
        {
          urls: 'turn:openrelay.metered.ca:443?transport=tcp',
          username: 'openrelayproject',
          credential: 'openrelayproject'
        }
      ]
    }
  };

  const MAX_RECON_ATTEMPTS = 5;
  const PING_INTERVAL_MS = 2000;

  const net = {
    mode: 'solo', // 'solo' | 'host' | 'client'
    peer: null,
    roomCode: '',
    lastRoomCode: '',
    localPlayerId: 1,
    conns: new Map(), // peerId -> { fastConn, relConn, playerId, lastSeen, input, pos, pingMs }
    hostFastConn: null,
    hostRelConn: null,
    lobbyRoster: [],
    lobbyMap: 'city',
    lobbyDiff: 'normal',
    pendingEvents: [],      // Fast visual/sfx events (sent unreliable)
    pendingRelEvents: [],   // Critical events: banners, revives, wave clears, perk picks (sent reliable)
    pendingActions: { reload:false, skill:false, dash:false, swap:false, targetSlot:-1, overclock:false, candle:false, ping:false, nade:false },
    syncAccum: 0,
    lastHostSnapTime: 0,
    lastAppliedTick: -1,
    _lastDraftSent: false,
    pingMs: 0,
    pingTimerId: null,
    isReconnecting: false,
    reconAttempts: 0,
    reconTimerId: null,
    intentionalLeave: false
  };

  function getBufferedAmount(conn) {
    if (!conn) return 0;
    if (conn.dataChannel && typeof conn.dataChannel.bufferedAmount === 'number') return conn.dataChannel.bufferedAmount;
    if (conn._dc && typeof conn._dc.bufferedAmount === 'number') return conn._dc.bufferedAmount;
    if (typeof conn.bufferedAmount === 'number') return conn.bufferedAmount;
    return 0;
  }

  function safeSendFast(conn, data) {
    if (!conn || !conn.open) return false;
    if (getBufferedAmount(conn) >= 65536) return false;
    try { conn.send(data); return true; } catch { return false; }
  }

  function safeSendReliable(relConn, fallbackFastConn, data) {
    const tgt = (relConn && relConn.open) ? relConn : ((fallbackFastConn && fallbackFastConn.open) ? fallbackFastConn : null);
    if (!tgt) return false;
    try { tgt.send(data); return true; } catch { return false; }
  }

  function sendToHostReliable(data) {
    return safeSendReliable(net.hostRelConn, net.hostFastConn, data);
  }

  function sendToPeerReliable(cd, data) {
    if (!cd) return false;
    return safeSendReliable(cd.relConn, cd.fastConn, data);
  }

  function makeRoomCode() {
    const ch = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 6; i++) s += ch[Math.floor(Math.random() * ch.length)];
    return s;
  }

  function getLocalPerks() {
    return (DS.storage && DS.storage.getLab) ? DS.storage.getLab() : {};
  }
  function getLocalSkills() {
    return (DS.storage && DS.storage.getSkills) ? DS.storage.getSkills() : {};
  }

  function saveActiveSession() {
    if (!DS.storage || !DS.storage.saveSession || !net.roomCode || net.mode === 'solo') return;
    const myName = DS.storage.getCallsign();
    DS.storage.saveSession({
      roomCode: net.roomCode,
      playerId: net.localPlayerId,
      playerName: myName,
      classId: DS.ui ? DS.ui.selectedClass : 'assault',
      isHost: net.mode === 'host'
    });
  }

  function startPingLoop() {
    stopPingLoop();
    net.pingTimerId = setInterval(() => {
      if (net.mode !== 'client') return;
      if ((net.hostRelConn && net.hostRelConn.open) || (net.hostFastConn && net.hostFastConn.open)) {
        sendToHostReliable({ type: 'ping_req', ts: performance.now() });
      }
    }, PING_INTERVAL_MS);
  }

  function stopPingLoop() {
    if (net.pingTimerId) { clearInterval(net.pingTimerId); net.pingTimerId = null; }
  }

  function stopReconTimer() {
    if (net.reconTimerId) { clearTimeout(net.reconTimerId); net.reconTimerId = null; }
  }

  function teardownPeerOnly() {
    stopPingLoop();
    for (const cd of net.conns.values()) {
      try { if (cd.fastConn) cd.fastConn.close(); } catch {}
      try { if (cd.relConn) cd.relConn.close(); } catch {}
    }
    net.conns.clear();
    if (net.hostFastConn) { try { net.hostFastConn.close(); } catch {} net.hostFastConn = null; }
    if (net.hostRelConn) { try { net.hostRelConn.close(); } catch {} net.hostRelConn = null; }
    if (net.peer) { try { net.peer.destroy(); } catch {} net.peer = null; }
  }

  function cleanup(clearSavedSession = true) {
    stopReconTimer();
    net.isReconnecting = false;
    net.reconAttempts = 0;
    net.pingMs = 0;
    net._lastDraftSent = false;
    net.intentionalLeave = clearSavedSession;
    teardownPeerOnly();
    net.mode = 'solo';
    net.roomCode = '';
    net.lobbyRoster = [];
    net.lobbyDiff = 'normal';
    net.localPlayerId = 1;
    net.pendingEvents = [];
    net.pendingRelEvents = [];
    net.lastAppliedTick = -1;
    if (clearSavedSession && DS.storage && DS.storage.clearSession) DS.storage.clearSession();
    if (DS.ui && DS.ui.hideReconnectBanner) DS.ui.hideReconnectBanner();
    if (DS.ui && DS.ui.updatePingUI) DS.ui.updatePingUI();
  }

  function broadcastReliable(payload) {
    for (const cd of net.conns.values()) {
      sendToPeerReliable(cd, payload);
    }
  }

  function broadcastRoster() {
    broadcastReliable({ type:'roster', roster:net.lobbyRoster, mapId:net.lobbyMap, diffId:net.lobbyDiff });
    if (DS.ui && DS.ui.renderLobby) DS.ui.renderLobby();
  }

  function broadcastMatchEnd(payload) {
    broadcastReliable(payload);
    setTimeout(() => broadcastReliable(payload), 150);
  }

  function pushReliableEvent(ev) {
    if (net.mode !== 'host') return;
    net.pendingRelEvents.push(ev);
    broadcastReliable({ type:'rel_ev', ev: [ev] });
  }

  function removePeer(peerId) {
    const cd = net.conns.get(peerId);
    if (!cd) return;
    net.conns.delete(peerId);

    const entry = net.lobbyRoster.find(r => r.id === cd.playerId || r.peerId === peerId);
    const leftName = entry ? entry.name : `PLAYER-${cd.playerId}`;

    if (DS.fx.running && !DS.state.matchEnded) {
      const pl = DS.state.players.find(p => p.id === cd.playerId);
      if (pl && !pl.reconnecting) {
        pl.reconnecting = true;
        pl.reconnectTimer = 90.0;
        pl.invuln = 999;
      }
      if (entry) entry.disconnected = true;
      DS.ui.showToast(`${leftName} DISCONNECTED — SLOT HELD (90s)`);
      pushReliableEvent({ k:'banner', t:`${leftName} DISCONNECTED — SLOT HELD (90s)` });
    } else {
      net.lobbyRoster = net.lobbyRoster.filter(r => r.peerId !== peerId && r.id !== cd.playerId);
      broadcastRoster();
    }
  }

  function pruneTimedOutClients() {
    if (net.mode !== 'host') return;
    const now = performance.now();
    for (const [peerId, cd] of net.conns.entries()) {
      if (now - cd.lastSeen > 8500) {
        try { if (cd.fastConn) cd.fastConn.close(); } catch {}
        try { if (cd.relConn) cd.relConn.close(); } catch {}
        removePeer(peerId);
      }
    }
  }

  function ensurePeerEntry(conn) {
    let cd = net.conns.get(conn.peer);
    if (!cd) {
      cd = {
        fastConn: null,
        relConn: null,
        playerId: 0,
        lastSeen: performance.now(),
        input: { mx:0, my:0, aimAngle:0, tx:0, ty:0, targetZ:0, firing:false },
        pos: null,
        pingMs: 0
      };
      net.conns.set(conn.peer, cd);
    }
    const ch = conn.metadata && conn.metadata.ch;
    if (ch === 'rel' || (ch !== 'fast' && conn.reliable)) cd.relConn = conn;
    else cd.fastConn = conn;
    cd.lastSeen = performance.now();
    return cd;
  }

  function handleHostData(conn, msg) {
    if (!msg || typeof msg !== 'object') return;
    const cd = ensurePeerEntry(conn);
    cd.lastSeen = performance.now();

    if (msg.type === 'ping_req') {
      sendToPeerReliable(cd, { type:'ping_res', ts:msg.ts });
      return;
    }

    if (msg.type === 'hello' || msg.type === 'rejoin') {
      if (cd.playerId && net.lobbyRoster.some(r => r.id === cd.playerId && !r.disconnected)) {
        // Secondary dual-channel connected for an already admitted peer
        return;
      }
      const cleanName = (msg.name || '').trim().toUpperCase().slice(0, 12);

      // Mid-match reconnect check against preserved 90s player slots
      if (DS.fx.running && !DS.state.matchEnded) {
        const preserved = DS.state.players.find(p =>
          p.reconnecting && (
            (msg.playerId && p.id === msg.playerId) ||
            (cleanName && p.name === cleanName)
          )
        );
        if (preserved) {
          preserved.reconnecting = false;
          preserved.reconnectTimer = 0;
          preserved.invuln = 2.0;
          preserved.justRespawned = true;
          const entry = net.lobbyRoster.find(r => r.id === preserved.id);
          if (entry) { entry.peerId = conn.peer; entry.disconnected = false; }
          cd.playerId = preserved.id;
          cd.input = { mx:0, my:0, aimAngle:preserved.upperAngle, tx:preserved.x, ty:preserved.y, targetZ:preserved.z, firing:false };
          cd.pos = null;
          sendToPeerReliable(cd, {
            type:'rejoin_ok',
            playerId:preserved.id,
            state:DS.state,
            roster:net.lobbyRoster,
            mapId:net.lobbyMap,
            diffId:net.lobbyDiff
          });
          DS.ui.showToast(`${preserved.name} RECONNECTED!`);
          pushReliableEvent({ k:'banner', t:`${preserved.name} RECONNECTED!` });
          return;
        }
        sendToPeerReliable(cd, { type:'full' });
        setTimeout(() => { try { conn.close(); } catch {} }, 80);
        return;
      }

      if (net.lobbyRoster.length >= 4) {
        sendToPeerReliable(cd, { type:'full' });
        setTimeout(() => { try { conn.close(); } catch {} }, 80);
        return;
      }

      const newId = net.lobbyRoster.reduce((mx, r) => Math.max(mx, r.id), 1) + 1;
      const cid = DS.CLASSES[msg.classId] ? msg.classId : 'assault';
      const perks = (msg.perks && typeof msg.perks === 'object') ? msg.perks : {};
      const skills = (msg.skills && typeof msg.skills === 'object') ? msg.skills : {};
      const finalName = cleanName || `SOLDIER-${newId}`;
      cd.playerId = newId;
      net.lobbyRoster.push({ id:newId, peerId:conn.peer, name:finalName, classId:cid, perks, skills, isHost:false, ready:true, disconnected:false });
      sendToPeerReliable(cd, { type:'welcome', playerId:newId, roster:net.lobbyRoster, mapId:net.lobbyMap, diffId:net.lobbyDiff });
      broadcastRoster();
    } else if (msg.type === 'class') {
      const entry = net.lobbyRoster.find(r => r.peerId === conn.peer);
      if (entry && DS.CLASSES[msg.classId]) { entry.classId = msg.classId; broadcastRoster(); }
    } else if (msg.type === 'perk_pick') {
      if (DS.fx.running && DS.state && DS.state.draftActive && DS.sim.pickDraftPerk) {
        DS.sim.pickDraftPerk(Number(msg.idx) || 0);
        broadcastReliable({ type:'draft_close' });
        net._lastDraftSent = false;
      }
    } else if (msg.type === 'rel_act') {
      if (DS.fx.running && cd.playerId) {
        const pl = DS.state.players.find(p => p.id === cd.playerId);
        if (pl && !pl.reconnecting) {
          if (msg.a === 'swap') DS.sim.swapSlot(pl, msg.arg !== undefined ? msg.arg : -1);
          else if (msg.a === 'overclock') DS.sim.upgradeWeapon(pl);
          else if (msg.a === 'skill') DS.sim.triggerSkill(pl);
          else if (msg.a === 'nade') DS.sim.throwGrenade(pl);
          else if (msg.a === 'ping') DS.sim.triggerPing(pl);
          else if (msg.a === 'candle') DS.sim.placeCandle(pl);
        }
      }
    } else if (msg.type === 'in' && cd.playerId) {
      cd.input = {
        mx: msg.mx || 0, my: msg.my || 0, aimAngle: msg.a || 0,
        tx: Math.round(msg.tx || 0), ty: Math.round(msg.ty || 0), targetZ: Math.round(msg.tz || 0), firing: !!msg.f
      };
      if (msg.px !== undefined) cd.pos = { x:Math.round(msg.px), y:Math.round(msg.py), z:Math.round(msg.pz), floor:msg.fl, la:msg.la, ua:msg.ua };
      if (DS.fx.running && msg.act) {
        const pl = DS.state.players.find(p => p.id === cd.playerId);
        if (pl && !pl.reconnecting) {
          if (msg.act.reload) DS.sim.triggerReload(pl);
          if (msg.act.skill) DS.sim.triggerSkill(pl);
          if (msg.act.dash) DS.sim.triggerDash(pl);
          if (msg.act.swap) DS.sim.swapSlot(pl, msg.act.targetSlot);
          if (msg.act.overclock) DS.sim.upgradeWeapon(pl);
          if (msg.act.candle) DS.sim.placeCandle(pl);
          if (msg.act.ping) DS.sim.triggerPing(pl);
          if (msg.act.nade) DS.sim.throwGrenade(pl);
        }
      }
    }
  }

  function hostLobby(classId, mapId, diffId) {
    DS.audio.ensure();
    if (typeof Peer === 'undefined') {
      const m = document.getElementById('lobby-msg');
      if (m) m.textContent = 'PeerJS unavailable!';
      return false;
    }
    cleanup(true);
    net.intentionalLeave = false;
    const myName = DS.storage.saveCallsign(document.getElementById('callsign-input').value);
    net.mode = 'host';
    net.roomCode = makeRoomCode();
    net.lastRoomCode = net.roomCode;
    net.localPlayerId = 1;
    net.lobbyMap = mapId || 'city';
    net.lobbyDiff = (DS.DIFFICULTIES && DS.DIFFICULTIES[diffId]) ? diffId : 'normal';
    net.lobbyRoster = [{
      id:1, peerId:'host', name:myName, classId:classId || 'assault',
      perks:getLocalPerks(), skills:getLocalSkills(), isHost:true, ready:true, disconnected:false
    }];

    net.peer = new Peer('ds25d-' + net.roomCode, PEER_CFG);
    net.peer.on('error', err => {
      const m = document.getElementById('lobby-msg');
      if (m) m.textContent = 'Net error: ' + err.type;
    });
    net.peer.on('connection', conn => {
      ensurePeerEntry(conn);
      conn.on('data', msg => handleHostData(conn, msg));
      conn.on('close', () => {
        const cd = net.conns.get(conn.peer);
        if (!cd) return;
        if (cd.fastConn === conn) cd.fastConn = null;
        if (cd.relConn === conn) cd.relConn = null;
        if (!cd.fastConn && !cd.relConn) removePeer(conn.peer);
      });
      conn.on('error', () => {
        const cd = net.conns.get(conn.peer);
        if (!cd) return;
        if (cd.fastConn === conn) cd.fastConn = null;
        if (cd.relConn === conn) cd.relConn = null;
        if (!cd.fastConn && !cd.relConn) removePeer(conn.peer);
      });
    });

    if (DS.ui && DS.ui.renderLobby) DS.ui.renderLobby();
    return true;
  }

  function handleClientMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    const ns = document.getElementById('net-status');

    if (msg.type === 'ping_res') {
      net.pingMs = Math.max(1, Math.round(performance.now() - Number(msg.ts || performance.now())));
      if (DS.ui && DS.ui.updatePingUI) DS.ui.updatePingUI();
      return;
    }

    if (msg.type === 'rel_ev' && Array.isArray(msg.ev)) {
      for (const ev of msg.ev) DS.sim.handleFx(ev);
      return;
    }

    if (msg.type === 'draft_open' && DS.ui && DS.ui.showDraft) {
      DS.state.draftActive = true;
      DS.state.draftChoices = msg.choices || [];
      DS.state.draftWave = msg.wave || DS.state.wave;
      DS.ui.showDraft(DS.state.draftChoices, DS.state.draftWave);
      return;
    }
    if (msg.type === 'draft_close' && DS.ui && DS.ui.hideDraft) {
      DS.state.draftActive = false;
      DS.ui.hideDraft();
      return;
    }

    if (msg.type === 'MATCH_END') {
      stopReconTimer();
      stopPingLoop();
      net.isReconnecting = false;
      net.reconAttempts = 0;
      if (DS.ui.hideReconnectBanner) DS.ui.hideReconnectBanner();
      DS.sim.handleMatchEnd(msg);
      DS.fx.running = false;
      return;
    }
    if (msg.type === 'full') {
      stopReconTimer();
      net.isReconnecting = false;
      if (ns) ns.textContent = 'Room full or match unavailable!';
      if (DS.fx.running) {
        if (DS.ui.hideReconnectBanner) DS.ui.hideReconnectBanner();
        DS.ui.showDisconnect('Could not rejoin: slot expired or room full.');
      } else {
        cleanup(true);
      }
      return;
    }
    if (msg.type === 'welcome') {
      net.localPlayerId = msg.playerId;
      net.lobbyRoster = msg.roster;
      net.lobbyMap = msg.mapId || 'city';
      net.lobbyDiff = (DS.DIFFICULTIES && DS.DIFFICULTIES[msg.diffId]) ? msg.diffId : 'normal';
      net.lastHostSnapTime = performance.now();
      if (ns) ns.textContent = 'Connected!';
      startPingLoop();
      sendToHostReliable({ type: 'ping_req', ts: performance.now() });
      if (DS.ui && DS.ui.renderLobby) DS.ui.renderLobby();
      return;
    }
    if (msg.type === 'rejoin_ok') {
      stopReconTimer();
      net.isReconnecting = false;
      net.reconAttempts = 0;
      net.localPlayerId = msg.playerId;
      net.lobbyRoster = msg.roster || net.lobbyRoster;
      net.lobbyMap = msg.mapId || net.lobbyMap;
      net.lobbyDiff = msg.diffId || net.lobbyDiff;
      net.lastAppliedTick = -1;
      net.lastHostSnapTime = performance.now();
      if (ns) ns.textContent = '';
      saveActiveSession();
      startPingLoop();
      if (DS.ui.hideReconnectBanner) DS.ui.hideReconnectBanner();
      DS.ui.resumeAfterReconnect(msg.state);
      DS.ui.showToast('RECONNECTED TO SQUAD!');
      return;
    }
    if (msg.type === 'roster') {
      net.lobbyRoster = msg.roster;
      if (msg.mapId) net.lobbyMap = msg.mapId;
      if (msg.diffId && DS.DIFFICULTIES && DS.DIFFICULTIES[msg.diffId]) net.lobbyDiff = msg.diffId;
      if (DS.ui && DS.ui.renderLobby) DS.ui.renderLobby();
      return;
    }
    if (msg.type === 'start') {
      stopReconTimer();
      net.isReconnecting = false;
      net.reconAttempts = 0;
      net.lastAppliedTick = -1;
      net.lastHostSnapTime = performance.now();
      saveActiveSession();
      if (DS.ui.hideReconnectBanner) DS.ui.hideReconnectBanner();
      DS.ui.launchMatch(msg.state);
      return;
    }
    if (msg.type === 's') {
      if (msg.t <= net.lastAppliedTick) return;
      net.lastAppliedTick = msg.t;
      net.lastHostSnapTime = performance.now();
      if (net.isReconnecting) {
        net.isReconnecting = false; net.reconAttempts = 0; stopReconTimer();
        if (DS.ui.hideReconnectBanner) DS.ui.hideReconnectBanner();
      }
      applySnapshot(msg);
      if (msg.ev) for (const ev of msg.ev) DS.sim.handleFx(ev);
      DS.ui.refreshOverclockIfOpen();
    }
  }

  function openClientDualChannels(code, isRejoinAttempt) {
    const myName = DS.storage.saveCallsign(document.getElementById('callsign-input').value);
    const saved = DS.storage && DS.storage.loadSession ? DS.storage.loadSession() : null;
    const savedPid = (saved && saved.roomCode === code) ? saved.playerId : net.localPlayerId;
    let helloSent = false;

    const sendHelloOnce = () => {
      if (helloSent) return;
      helloSent = true;
      sendToHostReliable({
        type: isRejoinAttempt ? 'rejoin' : 'hello',
        playerId: savedPid || 0,
        name: myName,
        classId: DS.ui ? DS.ui.selectedClass : 'assault',
        perks: getLocalPerks(),
        skills: getLocalSkills()
      });
    };

    const fastConn = net.peer.connect('ds25d-' + code, { reliable:false, metadata:{ ch:'fast' } });
    const relConn  = net.peer.connect('ds25d-' + code, { reliable:true,  metadata:{ ch:'rel' } });
    net.hostFastConn = fastConn;
    net.hostRelConn = relConn;

    relConn.on('open', () => { sendHelloOnce(); startPingLoop(); });
    fastConn.on('open', () => { if (!relConn.open) setTimeout(sendHelloOnce, 250); });

    relConn.on('data', msg => handleClientMessage(msg));
    fastConn.on('data', msg => handleClientMessage(msg));

    const onDisconnect = (reason) => {
      if (net.intentionalLeave || (DS.state && DS.state.matchEnded)) return;
      const anyOpen = (net.hostRelConn && net.hostRelConn.open) || (net.hostFastConn && net.hostFastConn.open);
      if (anyOpen) return;
      if (DS.fx.running || isRejoinAttempt) beginAutoReconnect(reason);
      else DS.ui.backToMenu();
    };
    relConn.on('close', () => onDisconnect('Connection lost.'));
    fastConn.on('close', () => onDisconnect('Connection lost.'));
    relConn.on('error', () => {
      if (!net.intentionalLeave && DS.fx.running && !DS.state.matchEnded) beginAutoReconnect('Connection error.');
    });
    fastConn.on('error', () => {
      if (!net.intentionalLeave && DS.fx.running && !DS.state.matchEnded) beginAutoReconnect('Connection error.');
    });
  }

  function attemptRejoinNow() {
    if (net.intentionalLeave || (DS.state && DS.state.matchEnded)) return;
    const code = net.lastRoomCode || net.roomCode;
    if (!code || typeof Peer === 'undefined') {
      DS.ui.showDisconnect('No active room code to reconnect.');
      return;
    }
    stopReconTimer();
    net.reconAttempts++;
    if (net.reconAttempts > MAX_RECON_ATTEMPTS) {
      net.isReconnecting = false;
      if (DS.ui.hideReconnectBanner) DS.ui.hideReconnectBanner();
      DS.ui.showDisconnect('Lost connection to Host after 5 reconnect attempts.');
      return;
    }
    if (DS.ui.showReconnectBanner) {
      DS.ui.showReconnectBanner(`CONNECTION LOST — RECONNECTING... (${net.reconAttempts}/${MAX_RECON_ATTEMPTS})`);
    }
    teardownPeerOnly();
    net.mode = 'client';
    net.roomCode = code;
    net.lastHostSnapTime = performance.now();

    net.peer = new Peer(PEER_CFG);
    net.peer.on('error', () => {
      if (!net.intentionalLeave && net.isReconnecting) {
        stopReconTimer();
        net.reconTimerId = setTimeout(attemptRejoinNow, 2000);
      }
    });
    net.peer.on('open', () => openClientDualChannels(code, true));

    net.reconTimerId = setTimeout(() => {
      const anyOpen = (net.hostRelConn && net.hostRelConn.open) || (net.hostFastConn && net.hostFastConn.open);
      if (net.isReconnecting && !anyOpen) attemptRejoinNow();
    }, 2400);
  }

  function beginAutoReconnect(reason) {
    if (net.mode !== 'client' || net.intentionalLeave || (DS.state && DS.state.matchEnded)) return;
    if (net.isReconnecting) return;
    net.isReconnecting = true;
    net.reconAttempts = 0;
    if (DS.ui.showReconnectBanner) {
      DS.ui.showReconnectBanner(`${reason || 'CONNECTION LOST'} — RECONNECTING... (1/${MAX_RECON_ATTEMPTS})`);
    }
    stopReconTimer();
    net.reconTimerId = setTimeout(attemptRejoinNow, 600);
  }

  function manualReconnectNow() {
    if (net.reconAttempts >= MAX_RECON_ATTEMPTS) net.reconAttempts = 0;
    net.isReconnecting = true;
    attemptRejoinNow();
  }

  function joinRoom(rawCode) {
    DS.audio.ensure();
    if (typeof Peer === 'undefined') {
      const ns = document.getElementById('net-status');
      if (ns) ns.textContent = 'PeerJS failed to load!';
      return;
    }
    const code = (rawCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length < 4) {
      const ns = document.getElementById('net-status');
      if (ns) ns.textContent = 'Enter 6-char room code!';
      return;
    }
    const saved = DS.storage && DS.storage.loadSession ? DS.storage.loadSession() : null;
    const reuseSession = saved && saved.roomCode === code && !saved.isHost;
    cleanup(false);
    net.intentionalLeave = false;
    net.mode = 'client';
    net.roomCode = code;
    net.lastRoomCode = code;
    net.localPlayerId = reuseSession ? (saved.playerId || 0) : 0;
    net.lastAppliedTick = -1;
    const ns = document.getElementById('net-status');
    if (ns) ns.textContent = reuseSession ? 'Rejoining match...' : 'Connecting...';

    net.peer = new Peer(PEER_CFG);
    net.peer.on('error', err => {
      if (ns) ns.textContent = 'Failed: ' + err.type;
      if (DS.fx.running) beginAutoReconnect('Error: ' + err.type);
    });
    net.peer.on('open', () => openClientDualChannels(code, !!reuseSession));
  }

  function changeClass(classId) {
    if (net.mode === 'host') {
      const me = net.lobbyRoster.find(r => r.id === 1);
      if (me) { me.classId = classId; broadcastRoster(); }
    } else if (net.mode === 'client') {
      sendToHostReliable({ type:'class', classId });
    }
  }

  function setMap(mapId) {
    if (net.mode !== 'host') return;
    if (DS.MAPS.some(m => m.id === mapId)) {
      net.lobbyMap = mapId;
      broadcastRoster();
    }
  }

  function cycleMap(dir) {
    if (net.mode !== 'host') return;
    const idx = DS.MAPS.findIndex(m => m.id === net.lobbyMap);
    const nextIdx = (idx + dir + DS.MAPS.length) % DS.MAPS.length;
    net.lobbyMap = DS.MAPS[nextIdx].id;
    broadcastRoster();
  }

  function setDifficulty(diffId) {
    if (net.mode !== 'host') return;
    if (DS.DIFFICULTIES && DS.DIFFICULTIES[diffId]) {
      net.lobbyDiff = diffId;
      broadcastRoster();
    }
  }

  function deploySquad() {
    if (net.mode !== 'host') return;
    DS.map.load(net.lobbyMap);
    const st = DS.sim.createInitialState(net.lobbyRoster, net.lobbyMap, net.lobbyDiff);
    DS.state = st;
    DS.sim.setupMapObjects(net.lobbyMap);
    net._lastDraftSent = false;
    saveActiveSession();
    broadcastReliable({ type:'start', state:st });
    DS.ui.launchMatch(st);
  }

  function queueAction(type, slotIdx = -1) {
    const p = DS.state.players.find(pl => pl.id === net.localPlayerId);
    if (!p) return;
    if (net.mode === 'client') {
      if (type === 'swap' && slotIdx >= 100 && slotIdx < 110) {
        sendToHostReliable({ type:'perk_pick', idx: slotIdx - 100 });
        return;
      }
      if (type === 'swap' && (slotIdx === 98 || slotIdx === 99)) {
        sendToHostReliable({ type:'rel_act', a:'swap', arg:slotIdx });
        return;
      }
      if (type === 'overclock' || type === 'skill' || type === 'ping' || type === 'candle') {
        sendToHostReliable({ type:'rel_act', a:type });
        return;
      }
      if (type === 'reload') net.pendingActions.reload = true;
      else if (type === 'dash') {
        DS.sim.triggerDash(p);
        net.pendingActions.dash = true;
      }
      else if (type === 'swap') { net.pendingActions.swap = true; net.pendingActions.targetSlot = slotIdx; }
      else if (type === 'nade') net.pendingActions.nade = true;
    } else {
      if (type === 'reload') DS.sim.triggerReload(p);
      else if (type === 'skill') DS.sim.triggerSkill(p);
      else if (type === 'dash') DS.sim.triggerDash(p);
      else if (type === 'swap') DS.sim.swapSlot(p, slotIdx);
      else if (type === 'overclock') DS.sim.upgradeWeapon(p);
      else if (type === 'candle') DS.sim.placeCandle(p);
      else if (type === 'ping') DS.sim.triggerPing(p);
      else if (type === 'nade') DS.sim.throwGrenade(p);
    }
  }

  // Send 20 Hz integer-rounded position snapshots over unreliable fast channel; critical events over reliable channel
  function sendSnapshot() {
    const S = DS.state;

    // Reliably sync perk draft open/close state in co-op
    if (S.draftActive && !net._lastDraftSent) {
      net._lastDraftSent = true;
      broadcastReliable({ type:'draft_open', choices:S.draftChoices, wave:S.draftWave });
    } else if (!S.draftActive && net._lastDraftSent) {
      net._lastDraftSent = false;
      broadcastReliable({ type:'draft_close' });
    }

    const snap = {
      type:'s',
      m:S.mapId, d:S.difficulty, mw:S.maxWaves, t:S.tick, tm:Math.round(S.time), w:S.wave, ws:S.waveState === 'active' ? 1 : 0,
      zr:S.zombiesToSpawn, st:S.stats,
      p:S.players.map(p => ({
        i:p.id, n:p.name, c:p.classId, rm:r2(p.reloadMult || 1),
        x:Math.round(p.x), y:Math.round(p.y), z:Math.round(p.z), f:p.floor,
        la:r2(p.legsAngle), ua:r2(p.upperAngle),
        hp:Math.ceil(p.hp), mh:p.maxHp, ar:Math.ceil(p.armor), ma:p.maxArmor,
        sl:p.slots, as:p.activeSlot, co:p.coins, cn:p.candles,
        nd:p.nades, mn:p.maxNades, ng:r2(p.nadeRegen), cb:p.combo,
        rl:p.reloading ? 1 : 0, rt:r2(p.reloadTimer), sc:r2(p.skillCd), bf:r2(p.buffTimer),
        dcd:r2(p.dashCd || 0), dsh:p.dashTimer > 0 ? 1 : 0,
        hf:p.hitFlash > 0 ? 1 : 0,
        dn:p.downed ? 1 : 0, rv:p.isBeingRevived ? 1 : 0, bt:Math.ceil(p.bleedTimer), rp:r2(p.reviveProgress),
        rc:p.reconnecting ? 1 : 0, rtm:Math.ceil(p.reconnectTimer || 0),
        dd:p.dead ? 1 : 0, kl:p.kills, dm:p.damageDealt, rs:p.justRespawned ? 1 : 0,
        dp:p.draftPerks
      })),
      tu:S.turrets.map(t => ({ i:t.id, o:t.ownerId, k:t.kind || 'normal', x:Math.round(t.x), y:Math.round(t.y), z:Math.round(t.z), f:t.floor, a:r2(t.angle), hp:Math.ceil(t.hp), mh:t.maxHp, ar:Math.ceil(t.armor || 0), ma:t.maxArmor || 0, vx:Math.round(t.vx || 0), vy:Math.round(t.vy || 0), hf:t.hitFlash > 0 ? 1 : 0 })),
      ms:S.medStations.map(m => ({ i:m.id, x:Math.round(m.x), y:Math.round(m.y), z:Math.round(m.z), f:m.floor, r:Math.round(m.radius) })),
      z:S.zombies.map(z => ({ i:z.id, t:z.type, x:Math.round(z.x), y:Math.round(z.y), z:Math.round(z.z), f:z.floor, r:z.radius, a:r2(z.angle), ua:r2(z.upperAngle), hp:Math.ceil(z.hp), mh:z.maxHp, s:z.state, en:z.enraged ? 1 : 0, apx:z.apex ? 1 : 0, bf:z.buffed ? 1 : 0, sw:z.slowTimer > 0 ? 1 : 0, hf:z.hitFlash > 0 ? 1 : 0, lx:r2(z.lungeDirX), ly:r2(z.lungeDirY) })),
      b:S.bullets.map(b => ({ i:b.id, k:b.kind, tr:b.tier, x:Math.round(b.x), y:Math.round(b.y), z:Math.round(b.z), vx:Math.round(b.vx), vy:Math.round(b.vy), f:b.floor, c:b.color, pr:b.pierce, l:r2(b.life), ml:b.maxLife })),
      g:S.grenades.map(g => ({ i:g.id, x:Math.round(g.x), y:Math.round(g.y), z:Math.round(g.z), f:g.floor, fs:r2(g.fuse) })),
      ep:S.enemyProjectiles.map(e => ({ x:Math.round(e.x), y:Math.round(e.y), z:Math.round(e.z), f:e.floor, c:e.color || '' })),
      ap:S.acidPools.map(a => ({ x:Math.round(a.x), y:Math.round(a.y), f:a.floor, r:Math.round(a.radius) })),
      mo:S.mortars.map(m => ({ x:Math.round(m.x), y:Math.round(m.y), f:m.floor, r:Math.round(m.radius), tm:r2(m.timer), mt:m.maxTimer })),
      br:S.barrels.filter(b => !b.dead && !b.exploded).map(b => ({ i:b.id, x:Math.round(b.x), y:Math.round(b.y), z:Math.round(b.z), f:b.floor })),
      dc:(S.destructibleCrates || []).filter(c => c.hp > 0).map(c => ({ i:c.id, x:Math.round(c.x), y:Math.round(c.y), z:Math.round(c.z), f:c.floor, hp:Math.ceil(c.hp), mh:c.maxHp, hf:c.hitFlash > 0 ? 1 : 0 })),
      pk:S.pickups.map(p => ({ i:p.id, t:p.type, w:p.weaponKey, x:Math.round(p.x), y:Math.round(p.y), z:Math.round(p.z), f:p.floor, tl:Math.ceil(p.ttl), mt:p.maxTtl, cp:r2(p.captureProg || 0) })),
      cn:S.coins.map(c => ({ i:c.id, x:Math.round(c.x), y:Math.round(c.y), z:Math.round(c.z), f:c.floor, v:c.val })),
      bz:S.braziers.map(b => ({ i:b.id, x:Math.round(b.x), y:Math.round(b.y), f:b.floor, lt:Math.ceil(b.litTimer) })),
      cd:S.candles.map(c => ({ i:c.id, x:Math.round(c.x), y:Math.round(c.y), f:c.floor, l:c.lit ? 1 : 0, lt:Math.ceil(c.litTimer) })),
      pg:S.pings.map(p => ({ i:p.id, o:p.ownerId, n:p.name, x:Math.round(p.x), y:Math.round(p.y), z:Math.round(p.z), f:p.floor, l:p.loc, tl:r2(p.ttl) }))
    };
    for (const p of S.players) p.justRespawned = false;

    const ev = net.pendingEvents.splice(0);
    const relEvs = [];
    const fastEvs = [];
    for (const e of ev) {
      if (e.k === 'banner' || e.k === 'end') relEvs.push(e);
      else fastEvs.push(e);
    }
    if (fastEvs.length) snap.ev = fastEvs;
    if (relEvs.length) broadcastReliable({ type:'rel_ev', ev: relEvs });

    for (const cd of net.conns.values()) {
      safeSendFast(cd.fastConn || cd.relConn, snap);
    }
  }

  function applySnapshot(s) {
    const S = DS.state;
    S.mapId = s.m;
    if (s.d) S.difficulty = s.d;
    if (s.mw) S.maxWaves = s.mw;
    S.tick = s.t; S.time = s.tm; S.wave = s.w;
    S.waveState = s.ws ? 'active' : 'intermission';
    S.zombiesToSpawn = s.zr; S.stats = s.st;

    const nextPlayers = [];
    for (const sp of s.p) {
      let existing = S.players.find(pl => pl.id === sp.i);
      const isLocal = sp.i === net.localPlayerId;
      if (!existing) {
        existing = {
          id:sp.i, name:sp.n, classId:sp.c,
          x:sp.x, y:sp.y, z:sp.z, floor:sp.f,
          targetX:sp.x, targetY:sp.y, targetZ:sp.z, targetAngle:sp.ua,
          vx:0, vy:0, legsAngle:sp.la, aimAngle:sp.ua, upperAngle:sp.ua,
          leanX:0, leanY:0, stridePhase:0, maxNades:sp.mn || 3,
          dashCd:0, dashTimer:0, dashDirX:0, dashDirY:0
        };
      }
      if (isLocal) {
        if (sp.rs || (!existing.dead && sp.dd) || (existing.dead && !sp.dd)) {
          existing.x = sp.x; existing.y = sp.y; existing.z = sp.z; existing.floor = sp.f;
        } else {
          const dist = Math.hypot(sp.x - existing.x, sp.y - existing.y);
          if (dist > 55 || existing.floor !== sp.f) {
            if (existing.floor !== sp.f) { existing.x = sp.x; existing.y = sp.y; existing.z = sp.z; existing.floor = sp.f; }
            else { existing.x += (sp.x - existing.x) * 0.15; existing.y += (sp.y - existing.y) * 0.15; }
          }
        }
        if (!existing.dashTimer || existing.dashTimer <= 0) existing.dashCd = sp.dcd || 0;
      } else {
        if (existing.floor !== sp.f) { existing.x = sp.x; existing.y = sp.y; existing.z = sp.z; existing.floor = sp.f; }
        existing.targetX = sp.x; existing.targetY = sp.y; existing.targetZ = sp.z;
        existing.targetAngle = sp.ua; existing.legsAngle = sp.la;
        existing.dashCd = sp.dcd || 0;
        existing.dashing = !!sp.dsh;
      }
      existing.reloadMult = sp.rm || 1;
      existing.hp = sp.hp; existing.maxHp = sp.mh; existing.armor = sp.ar; existing.maxArmor = sp.ma;
      existing.slots = sp.sl; existing.activeSlot = sp.as; existing.coins = sp.co; existing.candles = sp.cn;
      existing.nades = sp.nd; existing.maxNades = sp.mn || 3; existing.nadeRegen = sp.ng; existing.combo = sp.cb;
      existing.reloading = !!sp.rl; existing.reloadTimer = sp.rt; existing.skillCd = sp.sc; existing.buffTimer = sp.bf;
      existing.hitFlash = sp.hf ? 0.08 : 0;
      existing.downed = !!sp.dn; existing.isBeingRevived = !!sp.rv; existing.bleedTimer = sp.bt; existing.reviveProgress = sp.rp;
      existing.reconnecting = !!sp.rc; existing.reconnectTimer = sp.rtm || 0;
      existing.dead = !!sp.dd; existing.kills = sp.kl; existing.damageDealt = sp.dm;
      if (sp.dp) existing.draftPerks = sp.dp;
      nextPlayers.push(existing);
    }
    S.players = nextPlayers;

    const zMap = new Map();
    for (const oz of S.zombies) zMap.set(oz.id, oz);
    const nextZ = [];
    for (const sz of s.z) {
      let ez = zMap.get(sz.i);
      if (!ez) {
        ez = { id:sz.i, type:sz.t, x:sz.x, y:sz.y, z:sz.z, floor:sz.f, vx:0, vy:0, radius:sz.r, angle:sz.a, upperAngle:sz.ua, stridePhase:Math.random() * 6 };
      } else if (ez.floor !== sz.f) {
        ez.x = sz.x; ez.y = sz.y; ez.z = sz.z; ez.floor = sz.f;
      }
      ez.targetX = sz.x; ez.targetY = sz.y; ez.targetZ = sz.z; ez.targetAngle = sz.ua;
      ez.angle = sz.a; ez.hp = sz.hp; ez.maxHp = sz.mh; ez.state = sz.s; ez.enraged = !!sz.en;
      ez.apex = !!sz.apx; ez.buffed = !!sz.bf;
      ez.slowTimer = sz.sw ? 0.5 : 0; ez.hitFlash = sz.hf ? 0.08 : 0;
      ez.lungeDirX = sz.lx; ez.lungeDirY = sz.ly;
      nextZ.push(ez);
    }
    S.zombies = nextZ;

    S.turrets = s.tu.map(t => ({ id:t.i, ownerId:t.o, kind:t.k || 'normal', x:t.x, y:t.y, z:t.z, floor:t.f, angle:t.a, hp:t.hp, maxHp:t.mh, armor:t.ar || 0, maxArmor:t.ma || 0, vx:t.vx || 0, vy:t.vy || 0, hitFlash:t.hf ? 0.08 : 0 }));
    S.medStations = s.ms.map(m => ({ id:m.i, x:m.x, y:m.y, z:m.z, floor:m.f, radius:m.r, pulse:(S.time * 1.4) % 1 }));
    S.bullets = s.b.map(b => ({ id:b.i, kind:b.k, tier:b.tr, x:b.x, y:b.y, z:b.z, prevX:b.x - b.vx * DT, prevY:b.y - b.vy * DT, prevZ:b.z, vx:b.vx, vy:b.vy, floor:b.f, color:b.c, pierce:b.pr, life:b.l, maxLife:b.ml }));
    S.grenades = s.g.map(g => ({ id:g.i, x:g.x, y:g.y, z:g.z, floor:g.f, fuse:g.fs }));
    S.enemyProjectiles = s.ep.map(e => ({ x:e.x, y:e.y, z:e.z, floor:e.f, color:e.c || undefined }));
    S.acidPools = s.ap.map(a => ({ x:a.x, y:a.y, floor:a.f, radius:a.r }));
    S.mortars = s.mo.map(m => ({ x:m.x, y:m.y, floor:m.f, radius:m.r, timer:m.tm, maxTimer:m.mt }));
    S.barrels = s.br.map(b => ({ id:b.i, x:b.x, y:b.y, z:b.z, floor:b.f, dead:false, exploded:false }));
    S.destructibleCrates = (s.dc || []).map(c => ({ id:c.i, x:c.x, y:c.y, z:c.z, floor:c.f, hp:c.hp, maxHp:c.mh, hitFlash:c.hf ? 0.08 : 0 }));
    S.pickups = s.pk.map(p => ({ id:p.i, type:p.t, weaponKey:p.w, x:p.x, y:p.y, z:p.z, floor:p.f, bob:S.time * 4, ttl:p.tl, maxTtl:p.mt, captureProg:p.cp || 0 }));
    S.coins = s.cn.map(c => ({ id:c.i, x:c.x, y:c.y, z:c.z, floor:c.f, val:c.v, bob:S.time * 6 }));
    S.braziers = s.bz.map(b => ({ id:b.i, x:b.x, y:b.y, floor:b.f, litTimer:b.lt }));
    S.candles = s.cd.map(c => ({ id:c.i, x:c.x, y:c.y, floor:c.f, lit:!!c.l, litTimer:c.lt }));
    S.pings = s.pg.map(p => ({ id:p.i, ownerId:p.o, name:p.n, x:p.x, y:p.y, z:p.z, floor:p.f, loc:p.l, ttl:p.tl }));
  }

  function sendInput() {
    if (DS.fx.running && !DS.state.matchEnded && performance.now() - net.lastHostSnapTime > 7500) {
      beginAutoReconnect('Host timed out.');
      return;
    }
    const targetConn = (net.hostFastConn && net.hostFastConn.open) ? net.hostFastConn : net.hostRelConn;
    if (!targetConn || !targetConn.open) return;
    const p = DS.state.players.find(pl => pl.id === net.localPlayerId);
    if (!p) return;
    const inp = DS.ui.getLocalInput(p);
    const act = { ...net.pendingActions };
    net.pendingActions.reload = false; net.pendingActions.skill = false; net.pendingActions.dash = false; net.pendingActions.swap = false;
    net.pendingActions.overclock = false; net.pendingActions.candle = false; net.pendingActions.ping = false; net.pendingActions.nade = false;

    safeSendFast(targetConn, {
      type:'in',
      mx:r2(inp.mx), my:r2(inp.my), a:r2(inp.aimAngle),
      tx:Math.round(inp.tx), ty:Math.round(inp.ty), tz:Math.round(inp.targetZ),
      f:inp.firing ? 1 : 0,
      px:Math.round(p.x), py:Math.round(p.y), pz:Math.round(p.z), fl:p.floor,
      la:r2(p.legsAngle), ua:r2(p.upperAngle),
      act
    });
  }

  function reconnect() {
    manualReconnectNow();
  }

  DS.net = Object.assign(net, {
    cleanup, pruneTimedOutClients, hostLobby, joinRoom, changeClass,
    setMap, cycleMap, setDifficulty, deploySquad, queueAction, sendSnapshot, sendInput,
    broadcastReliable, broadcastMatchEnd, pushReliableEvent,
    reconnect, manualReconnectNow, beginAutoReconnect
  });
})();