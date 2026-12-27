window.DS = window.DS || {};

(() => {
  'use strict';

  const DS = window.DS;
  const DT = DS.CONST.DT;
  const r2 = n => Math.round(n * 100) / 100;

  const PEER_CFG = {
    config: {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
      ]
    }
  };

  const net = {
    mode: 'solo', // 'solo' | 'host' | 'client'
    peer: null,
    roomCode: '',
    lastRoomCode: '',
    localPlayerId: 1,
    conns: new Map(), // peerId -> { conn, playerId, lastSeen, input, pos }
    hostConn: null,
    lobbyRoster: [],
    lobbyMap: 'city',
    lobbyDiff: 'normal',
    pendingEvents: [],
    pendingActions: { reload:false, skill:false, swap:false, targetSlot:-1, overclock:false, candle:false, ping:false, nade:false },
    syncAccum: 0,
    lastHostSnapTime: 0,
    lastAppliedTick: -1
  };

  function getBufferedAmount(conn) {
    if (!conn) return 0;
    if (conn.dataChannel && typeof conn.dataChannel.bufferedAmount === 'number') return conn.dataChannel.bufferedAmount;
    if (conn._dc && typeof conn._dc.bufferedAmount === 'number') return conn._dc.bufferedAmount;
    if (typeof conn.bufferedAmount === 'number') return conn.bufferedAmount;
    return 0;
  }

  function safeSend(conn, data) {
    if (!conn || !conn.open) return false;
    if (getBufferedAmount(conn) >= 65536) return false; // Prevent WebRTC stale packet queue bloat
    try { conn.send(data); return true; } catch { return false; }
  }

  function makeRoomCode() {
    const ch = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 6; i++) s += ch[Math.floor(Math.random() * ch.length)];
    return s;
  }

  function getLocalPerks() {
    return (DS.storage && DS.storage.getPerks) ? DS.storage.getPerks() : {};
  }

  function cleanup() {
    for (const c of net.conns.values()) { try { c.conn.close(); } catch {} }
    net.conns.clear();
    if (net.hostConn) { try { net.hostConn.close(); } catch {} net.hostConn = null; }
    if (net.peer) { try { net.peer.destroy(); } catch {} net.peer = null; }
    net.mode = 'solo';
    net.roomCode = '';
    net.lobbyRoster = [];
    net.lobbyDiff = 'normal';
    net.localPlayerId = 1;
    net.pendingEvents = [];
    net.lastAppliedTick = -1;
  }

  function broadcastRoster() {
    for (const c of net.conns.values()) {
      safeSend(c.conn, { type:'roster', roster:net.lobbyRoster, mapId:net.lobbyMap, diffId:net.lobbyDiff });
    }
    if (DS.ui) DS.ui.renderLobby();
  }

  function removePeer(peerId) {
    const cd = net.conns.get(peerId);
    if (!cd) return;
    const entry = net.lobbyRoster.find(r => r.peerId === peerId);
    const leftName = entry ? entry.name : `PLAYER-${cd.playerId}`;
    net.lobbyRoster = net.lobbyRoster.filter(r => r.peerId !== peerId);
    net.conns.delete(peerId);

    if (DS.fx.running) {
      DS.state.players = DS.state.players.filter(pl => pl.id !== cd.playerId);
      DS.state.pings = DS.state.pings.filter(pg => pg.ownerId !== cd.playerId);
      DS.ui.showToast(`${leftName} DISCONNECTED`);
      net.pendingEvents.push({ k:'banner', t:`${leftName} DISCONNECTED` });
    } else {
      broadcastRoster();
    }
  }

  function pruneTimedOutClients() {
    if (net.mode !== 'host') return;
    const now = performance.now();
    for (const [peerId, cd] of net.conns.entries()) {
      if (now - cd.lastSeen > 8000) {
        try { cd.conn.close(); } catch {}
        removePeer(peerId);
      }
    }
  }

  function hostLobby(classId, mapId, diffId) {
    DS.audio.ensure();
    if (typeof Peer === 'undefined') {
      alert('PeerJS failed to load. Check internet connection or play Solo!');
      return;
    }
    cleanup();
    const myName = DS.storage.saveCallsign(document.getElementById('callsign-input').value);
    net.mode = 'host';
    net.roomCode = makeRoomCode();
    net.lastRoomCode = net.roomCode;
    net.localPlayerId = 1;
    net.lobbyMap = mapId || 'city';
    net.lobbyDiff = (DS.DIFFICULTIES && DS.DIFFICULTIES[diffId]) ? diffId : 'normal';
    net.lobbyRoster = [{
      id:1, peerId:'host', name:myName, classId:classId || 'assault',
      perks:getLocalPerks(), isHost:true, ready:true
    }];

    DS.ui.renderLobby();
    DS.ui.showScreen('scr-lobby');

    net.peer = new Peer('ds25d-' + net.roomCode, PEER_CFG);
    net.peer.on('error', err => {
      const m = document.getElementById('lobby-msg');
      if (m) m.textContent = 'Net error: ' + err.type;
    });

    net.peer.on('connection', conn => {
      if (net.lobbyRoster.length >= 4 || DS.fx.running) {
        conn.on('open', () => { safeSend(conn, { type:'full' }); conn.close(); });
        return;
      }
      const newId = net.lobbyRoster.reduce((mx, r) => Math.max(mx, r.id), 1) + 1;
      net.conns.set(conn.peer, {
        conn, playerId:newId, lastSeen:performance.now(),
        input:{ mx:0, my:0, aimAngle:0, tx:0, ty:0, targetZ:0, firing:false },
        pos:null
      });

      conn.on('data', msg => {
        if (!msg || typeof msg !== 'object') return;
        const cd = net.conns.get(conn.peer);
        if (cd) cd.lastSeen = performance.now();

        if (msg.type === 'hello') {
          const cleanName = (msg.name || `SOLDIER-${newId}`).toUpperCase().slice(0, 12);
          const cid = DS.CLASSES[msg.classId] ? msg.classId : 'assault';
          const perks = (msg.perks && typeof msg.perks === 'object') ? msg.perks : {};
          net.lobbyRoster.push({ id:newId, peerId:conn.peer, name:cleanName, classId:cid, perks, isHost:false, ready:true });
          conn.send({ type:'welcome', playerId:newId, roster:net.lobbyRoster, mapId:net.lobbyMap, diffId:net.lobbyDiff });
          broadcastRoster();
        } else if (msg.type === 'class') {
          const entry = net.lobbyRoster.find(r => r.peerId === conn.peer);
          if (entry && DS.CLASSES[msg.classId]) { entry.classId = msg.classId; broadcastRoster(); }
        } else if (msg.type === 'in' && cd) {
          cd.input = {
            mx: msg.mx || 0, my: msg.my || 0, aimAngle: msg.a || 0,
            tx: msg.tx || 0, ty: msg.ty || 0, targetZ: msg.tz || 0, firing: !!msg.f
          };
          if (msg.px !== undefined) cd.pos = { x:msg.px, y:msg.py, z:msg.pz, floor:msg.fl, la:msg.la, ua:msg.ua };
          if (DS.fx.running && msg.act) {
            const pl = DS.state.players.find(p => p.id === cd.playerId);
            if (pl) {
              if (msg.act.reload) DS.sim.triggerReload(pl);
              if (msg.act.skill) DS.sim.triggerSkill(pl);
              if (msg.act.swap) DS.sim.swapSlot(pl, msg.act.targetSlot);
              if (msg.act.overclock) DS.sim.upgradeWeapon(pl);
              if (msg.act.candle) DS.sim.placeCandle(pl);
              if (msg.act.ping) DS.sim.triggerPing(pl);
              if (msg.act.nade) DS.sim.throwGrenade(pl);
            }
          }
        }
      });

      conn.on('close', () => removePeer(conn.peer));
      conn.on('error', () => removePeer(conn.peer));
    });
  }

  function joinRoom(rawCode, classId) {
    DS.audio.ensure();
    if (typeof Peer === 'undefined') {
      alert('PeerJS failed to load. Check internet connection.');
      return;
    }
    const code = (rawCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length < 4) {
      const ns = document.getElementById('net-status');
      if (ns) ns.textContent = 'Enter valid 6-char code!';
      return;
    }
    cleanup();
    const myName = DS.storage.saveCallsign(document.getElementById('callsign-input').value);
    net.mode = 'client';
    net.roomCode = code;
    net.lastRoomCode = code;
    net.lastAppliedTick = -1;
    const ns = document.getElementById('net-status');
    if (ns) ns.textContent = 'Connecting...';

    net.peer = new Peer(PEER_CFG);
    net.peer.on('error', err => {
      if (ns) ns.textContent = 'Failed: ' + err.type;
      if (DS.fx.running) DS.ui.showDisconnect('Connection error: ' + err.type);
    });
    net.peer.on('open', () => {
      const conn = net.peer.connect('ds25d-' + code, { reliable:false });
      net.hostConn = conn;
      conn.on('open', () => {
        conn.send({ type:'hello', name:myName, classId:classId || 'assault', perks:getLocalPerks() });
      });
      conn.on('data', msg => {
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'full') {
          if (ns) ns.textContent = 'Room full or match started!';
          cleanup();
        } else if (msg.type === 'welcome') {
          net.localPlayerId = msg.playerId;
          net.lobbyRoster = msg.roster;
          net.lobbyMap = msg.mapId || 'city';
          net.lobbyDiff = (DS.DIFFICULTIES && DS.DIFFICULTIES[msg.diffId]) ? msg.diffId : 'normal';
          net.lastHostSnapTime = performance.now();
          if (ns) ns.textContent = '';
          DS.ui.renderLobby();
          DS.ui.showScreen('scr-lobby');
        } else if (msg.type === 'roster') {
          net.lobbyRoster = msg.roster;
          if (msg.mapId) net.lobbyMap = msg.mapId;
          if (msg.diffId && DS.DIFFICULTIES && DS.DIFFICULTIES[msg.diffId]) net.lobbyDiff = msg.diffId;
          DS.ui.renderLobby();
        } else if (msg.type === 'start') {
          net.lastAppliedTick = -1;
          net.lastHostSnapTime = performance.now();
          DS.ui.launchMatch(msg.state);
        } else if (msg.type === 's') {
          if (msg.t <= net.lastAppliedTick) return;
          net.lastAppliedTick = msg.t;
          net.lastHostSnapTime = performance.now();
          applySnapshot(msg);
          if (msg.ev) for (const ev of msg.ev) DS.sim.handleFx(ev);
          DS.ui.refreshOverclockIfOpen();
        }
      });
      conn.on('close', () => {
        if (DS.fx.running) DS.ui.showDisconnect('Host disconnected from the match.');
        else DS.ui.backToMenu();
      });
      conn.on('error', () => {
        if (DS.fx.running) DS.ui.showDisconnect('Lost connection to Host.');
      });
    });
  }

  function changeClass(classId) {
    if (net.mode === 'host') {
      const me = net.lobbyRoster.find(r => r.id === 1);
      if (me) { me.classId = classId; broadcastRoster(); }
    } else if (net.mode === 'client' && net.hostConn && net.hostConn.open) {
      net.hostConn.send({ type:'class', classId });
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
    for (const cd of net.conns.values()) {
      if (cd.conn.open) cd.conn.send({ type:'start', state:st });
    }
    DS.ui.launchMatch(st);
  }

  function queueAction(type, slotIdx = -1) {
    const p = DS.state.players.find(pl => pl.id === net.localPlayerId);
    if (!p) return;
    if (net.mode === 'client') {
      if (type === 'reload') net.pendingActions.reload = true;
      else if (type === 'skill') net.pendingActions.skill = true;
      else if (type === 'swap') { net.pendingActions.swap = true; net.pendingActions.targetSlot = slotIdx; }
      else if (type === 'overclock') net.pendingActions.overclock = true;
      else if (type === 'candle') net.pendingActions.candle = true;
      else if (type === 'ping') net.pendingActions.ping = true;
      else if (type === 'nade') net.pendingActions.nade = true;
    } else {
      if (type === 'reload') DS.sim.triggerReload(p);
      else if (type === 'skill') DS.sim.triggerSkill(p);
      else if (type === 'swap') DS.sim.swapSlot(p, slotIdx);
      else if (type === 'overclock') DS.sim.upgradeWeapon(p);
      else if (type === 'candle') DS.sim.placeCandle(p);
      else if (type === 'ping') DS.sim.triggerPing(p);
      else if (type === 'nade') DS.sim.throwGrenade(p);
    }
  }

  // Ultra-compact 20Hz snapshot
  function sendSnapshot() {
    const S = DS.state;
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
        hf:p.hitFlash > 0 ? 1 : 0, dn:p.downed ? 1 : 0, bt:Math.ceil(p.bleedTimer),
        rp:r2(p.reviveProgress), dd:p.dead ? 1 : 0, kl:p.kills, dm:p.damageDealt,
        rs:p.justRespawned ? 1 : 0
      })),
      tu:S.turrets.map(t => ({ i:t.id, o:t.ownerId, x:Math.round(t.x), y:Math.round(t.y), z:Math.round(t.z), f:t.floor, a:r2(t.angle), hp:Math.ceil(t.hp), mh:t.maxHp, hf:t.hitFlash > 0 ? 1 : 0 })),
      ms:S.medStations.map(m => ({ i:m.id, x:Math.round(m.x), y:Math.round(m.y), z:Math.round(m.z), f:m.floor, r:m.radius })),
      z:S.zombies.map(z => ({ i:z.id, t:z.type, x:Math.round(z.x), y:Math.round(z.y), z:Math.round(z.z), f:z.floor, r:z.radius, a:r2(z.angle), ua:r2(z.upperAngle), hp:Math.ceil(z.hp), mh:z.maxHp, s:z.state, en:z.enraged ? 1 : 0, apx:z.apex ? 1 : 0, bf:z.buffed ? 1 : 0, sw:z.slowTimer > 0 ? 1 : 0, hf:z.hitFlash > 0 ? 1 : 0, lx:r2(z.lungeDirX), ly:r2(z.lungeDirY) })),
      b:S.bullets.map(b => ({ i:b.id, k:b.kind, tr:b.tier, x:Math.round(b.x), y:Math.round(b.y), z:Math.round(b.z), vx:Math.round(b.vx), vy:Math.round(b.vy), f:b.floor, c:b.color, pr:b.pierce, l:r2(b.life), ml:b.maxLife })),
      g:S.grenades.map(g => ({ i:g.id, x:Math.round(g.x), y:Math.round(g.y), z:Math.round(g.z), f:g.floor, fs:r2(g.fuse) })),
      ep:S.enemyProjectiles.map(e => ({ x:Math.round(e.x), y:Math.round(e.y), z:Math.round(e.z), f:e.floor, c:e.color || '' })),
      ap:S.acidPools.map(a => ({ x:Math.round(a.x), y:Math.round(a.y), f:a.floor, r:a.radius })),
      mo:S.mortars.map(m => ({ x:Math.round(m.x), y:Math.round(m.y), f:m.floor, r:m.radius, tm:r2(m.timer), mt:m.maxTimer })),
      br:S.barrels.filter(b => !b.dead && !b.exploded).map(b => ({ i:b.id, x:Math.round(b.x), y:Math.round(b.y), z:Math.round(b.z), f:b.floor })),
      dc:(S.destructibleCrates || []).filter(c => c.hp > 0).map(c => ({ i:c.id, x:Math.round(c.x), y:Math.round(c.y), z:Math.round(c.z), f:c.floor, hp:Math.ceil(c.hp), mh:c.maxHp, hf:c.hitFlash > 0 ? 1 : 0 })),
      pk:S.pickups.map(p => ({ i:p.id, t:p.type, w:p.weaponKey, x:Math.round(p.x), y:Math.round(p.y), z:Math.round(p.z), f:p.floor, tl:Math.ceil(p.ttl), mt:p.maxTtl })),
      cn:S.coins.map(c => ({ i:c.id, x:Math.round(c.x), y:Math.round(c.y), z:Math.round(c.z), f:c.floor, v:c.val })),
      bz:S.braziers.map(b => ({ i:b.id, x:b.x, y:b.y, f:b.floor, lt:Math.ceil(b.litTimer) })),
      cd:S.candles.map(c => ({ i:c.id, x:Math.round(c.x), y:Math.round(c.y), f:c.floor, l:c.lit ? 1 : 0, lt:Math.ceil(c.litTimer) })),
      pg:S.pings.map(p => ({ i:p.id, o:p.ownerId, n:p.name, x:Math.round(p.x), y:Math.round(p.y), z:Math.round(p.z), f:p.floor, l:p.loc, tl:r2(p.ttl) }))
    };
    for (const p of S.players) p.justRespawned = false;

    const ev = net.pendingEvents.splice(0);
    if (ev.length) snap.ev = ev;

    for (const cd of net.conns.values()) {
      safeSend(cd.conn, snap);
    }
  }

  // Reconcile local player smoothly (>50px desync only) & store interpolation targets for entities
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
          leanX:0, leanY:0, stridePhase:0, maxNades:sp.mn || 3
        };
      }
      if (isLocal) {
        if (sp.rs || (!existing.dead && sp.dd) || (existing.dead && !sp.dd)) {
          existing.x = sp.x; existing.y = sp.y; existing.z = sp.z; existing.floor = sp.f;
        } else {
          const dist = Math.hypot(sp.x - existing.x, sp.y - existing.y);
          if (dist > 50 || existing.floor !== sp.f) {
            if (existing.floor !== sp.f) { existing.x = sp.x; existing.y = sp.y; existing.z = sp.z; existing.floor = sp.f; }
            else { existing.x += (sp.x - existing.x) * 0.15; existing.y += (sp.y - existing.y) * 0.15; }
          }
        }
      } else {
        if (existing.floor !== sp.f) { existing.x = sp.x; existing.y = sp.y; existing.z = sp.z; existing.floor = sp.f; }
        existing.targetX = sp.x; existing.targetY = sp.y; existing.targetZ = sp.z;
        existing.targetAngle = sp.ua; existing.legsAngle = sp.la;
      }
      existing.reloadMult = sp.rm || 1;
      existing.hp = sp.hp; existing.maxHp = sp.mh; existing.armor = sp.ar; existing.maxArmor = sp.ma;
      existing.slots = sp.sl; existing.activeSlot = sp.as; existing.coins = sp.co; existing.candles = sp.cn;
      existing.nades = sp.nd; existing.maxNades = sp.mn || 3; existing.nadeRegen = sp.ng; existing.combo = sp.cb;
      existing.reloading = !!sp.rl; existing.reloadTimer = sp.rt; existing.skillCd = sp.sc; existing.buffTimer = sp.bf;
      existing.hitFlash = sp.hf ? 0.08 : 0; existing.downed = !!sp.dn; existing.bleedTimer = sp.bt;
      existing.reviveProgress = sp.rp; existing.dead = !!sp.dd; existing.kills = sp.kl; existing.damageDealt = sp.dm;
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

    S.turrets = s.tu.map(t => ({ id:t.i, ownerId:t.o, x:t.x, y:t.y, z:t.z, floor:t.f, angle:t.a, hp:t.hp, maxHp:t.mh, hitFlash:t.hf ? 0.08 : 0 }));
    S.medStations = s.ms.map(m => ({ id:m.i, x:m.x, y:m.y, z:m.z, floor:m.f, radius:m.r, pulse:(S.time * 1.4) % 1 }));
    S.bullets = s.b.map(b => ({ id:b.i, kind:b.k, tier:b.tr, x:b.x, y:b.y, z:b.z, prevX:b.x - b.vx * DT, prevY:b.y - b.vy * DT, prevZ:b.z, vx:b.vx, vy:b.vy, floor:b.f, color:b.c, pierce:b.pr, life:b.l, maxLife:b.ml }));
    S.grenades = s.g.map(g => ({ id:g.i, x:g.x, y:g.y, z:g.z, floor:g.f, fuse:g.fs }));
    S.enemyProjectiles = s.ep.map(e => ({ x:e.x, y:e.y, z:e.z, floor:e.f, color:e.c || undefined }));
    S.acidPools = s.ap.map(a => ({ x:a.x, y:a.y, floor:a.f, radius:a.r }));
    S.mortars = s.mo.map(m => ({ x:m.x, y:m.y, floor:m.f, radius:m.r, timer:m.tm, maxTimer:m.mt }));
    S.barrels = s.br.map(b => ({ id:b.i, x:b.x, y:b.y, z:b.z, floor:b.f, dead:false, exploded:false }));
    S.destructibleCrates = (s.dc || []).map(c => ({ id:c.i, x:c.x, y:c.y, z:c.z, floor:c.f, hp:c.hp, maxHp:c.mh, hitFlash:c.hf ? 0.08 : 0 }));
    S.pickups = s.pk.map(p => ({ id:p.i, type:p.t, weaponKey:p.w, x:p.x, y:p.y, z:p.z, floor:p.f, bob:S.time * 4, ttl:p.tl, maxTtl:p.mt }));
    S.coins = s.cn.map(c => ({ id:c.i, x:c.x, y:c.y, z:c.z, floor:c.f, val:c.v, bob:S.time * 6 }));
    S.braziers = s.bz.map(b => ({ id:b.i, x:b.x, y:b.y, floor:b.f, litTimer:b.lt }));
    S.candles = s.cd.map(c => ({ id:c.i, x:c.x, y:c.y, floor:c.f, lit:!!c.l, litTimer:c.lt }));
    S.pings = s.pg.map(p => ({ id:p.i, ownerId:p.o, name:p.n, x:p.x, y:p.y, z:p.z, floor:p.f, loc:p.l, ttl:p.tl }));
  }

  function sendInput() {
    if (!net.hostConn || !net.hostConn.open) return;
    if (DS.fx.running && performance.now() - net.lastHostSnapTime > 7000) {
      DS.ui.showDisconnect('Host timed out.');
      return;
    }
    const p = DS.state.players.find(pl => pl.id === net.localPlayerId);
    if (!p) return;
    const inp = DS.ui.getLocalInput(p);
    const act = { ...net.pendingActions };
    net.pendingActions.reload = false; net.pendingActions.skill = false; net.pendingActions.swap = false;
    net.pendingActions.overclock = false; net.pendingActions.candle = false; net.pendingActions.ping = false; net.pendingActions.nade = false;

    safeSend(net.hostConn, {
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
    if (net.lastRoomCode) joinRoom(net.lastRoomCode, DS.ui.selectedClass);
  }

  DS.net = Object.assign(net, {
    cleanup, pruneTimedOutClients, hostLobby, joinRoom, changeClass,
    cycleMap, setDifficulty, deploySquad, queueAction, sendSnapshot, sendInput, reconnect
  });
})();