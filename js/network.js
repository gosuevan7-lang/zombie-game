window.DS = window.DS || {};

(() => {
  'use strict';

  const DS = window.DS;
  const DT = DS.CONST.DT;
  const r1 = n => Math.round(n * 10) / 10;

  const net = {
    mode: 'solo', // 'solo' | 'host' | 'client'
    peer: null,
    roomCode: '',
    lastRoomCode: '',
    localPlayerId: 1,
    conns: new Map(), // peerId -> { conn, playerId, lastSeen, input }
    hostConn: null,
    lobbyRoster: [],  // [{ id, peerId, name, classId, isHost, ready }]
    lobbyMap: 'city',
    pendingEvents: [],
    pendingActions: { reload:false, skill:false, swap:false, targetSlot:-1, overclock:false, candle:false, ping:false, nade:false },
    syncAccum: 0,
    lastHostSnapTime: 0
  };

  function makeRoomCode() {
    const ch = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 6; i++) s += ch[Math.floor(Math.random() * ch.length)];
    return s;
  }

  function cleanup() {
    for (const c of net.conns.values()) { try { c.conn.close(); } catch {} }
    net.conns.clear();
    if (net.hostConn) { try { net.hostConn.close(); } catch {} net.hostConn = null; }
    if (net.peer) { try { net.peer.destroy(); } catch {} net.peer = null; }
    net.mode = 'solo';
    net.roomCode = '';
    net.lobbyRoster = [];
    net.localPlayerId = 1;
    net.pendingEvents = [];
  }

  function broadcastRoster() {
    for (const c of net.conns.values()) {
      if (c.conn.open) c.conn.send({ type:'roster', roster:net.lobbyRoster, mapId:net.lobbyMap });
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

  function hostLobby(classId, mapId) {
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
    net.lobbyRoster = [{ id:1, peerId:'host', name:myName, classId:classId || 'assault', isHost:true, ready:true }];

    DS.ui.renderLobby();
    DS.ui.showScreen('scr-lobby');

    net.peer = new Peer('ds25d-' + net.roomCode);
    net.peer.on('error', err => {
      const m = document.getElementById('lobby-msg');
      if (m) m.textContent = 'Net error: ' + err.type;
    });

    net.peer.on('connection', conn => {
      if (net.lobbyRoster.length >= 4 || DS.fx.running) {
        conn.on('open', () => { conn.send({ type:'full' }); conn.close(); });
        return;
      }
      const newId = net.lobbyRoster.reduce((mx, r) => Math.max(mx, r.id), 1) + 1;
      net.conns.set(conn.peer, {
        conn, playerId:newId, lastSeen:performance.now(),
        input:{ mx:0, my:0, aimAngle:0, tx:0, ty:0, targetZ:0, firing:false }
      });

      conn.on('data', msg => {
        if (!msg || typeof msg !== 'object') return;
        const cd = net.conns.get(conn.peer);
        if (cd) cd.lastSeen = performance.now();

        if (msg.type === 'hello') {
          const cleanName = (msg.name || `SOLDIER-${newId}`).toUpperCase().slice(0, 12);
          const cid = DS.CLASSES[msg.classId] ? msg.classId : 'assault';
          net.lobbyRoster.push({ id:newId, peerId:conn.peer, name:cleanName, classId:cid, isHost:false, ready:true });
          conn.send({ type:'welcome', playerId:newId, roster:net.lobbyRoster, mapId:net.lobbyMap });
          broadcastRoster();
        } else if (msg.type === 'class') {
          const entry = net.lobbyRoster.find(r => r.peerId === conn.peer);
          if (entry && DS.CLASSES[msg.classId]) { entry.classId = msg.classId; broadcastRoster(); }
        } else if (msg.type === 'input' && cd) {
          cd.input = msg.inp;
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
    const ns = document.getElementById('net-status');
    if (ns) ns.textContent = 'Connecting...';

    net.peer = new Peer();
    net.peer.on('error', err => {
      if (ns) ns.textContent = 'Failed: ' + err.type;
      if (DS.fx.running) DS.ui.showDisconnect('Connection error: ' + err.type);
    });
    net.peer.on('open', () => {
      const conn = net.peer.connect('ds25d-' + code, { reliable:true });
      net.hostConn = conn;
      conn.on('open', () => { conn.send({ type:'hello', name:myName, classId:classId || 'assault' }); });
      conn.on('data', msg => {
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'full') {
          if (ns) ns.textContent = 'Room full or match started!';
          cleanup();
        } else if (msg.type === 'welcome') {
          net.localPlayerId = msg.playerId;
          net.lobbyRoster = msg.roster;
          net.lobbyMap = msg.mapId || 'city';
          net.lastHostSnapTime = performance.now();
          if (ns) ns.textContent = '';
          DS.ui.renderLobby();
          DS.ui.showScreen('scr-lobby');
        } else if (msg.type === 'roster') {
          net.lobbyRoster = msg.roster;
          if (msg.mapId) net.lobbyMap = msg.mapId;
          DS.ui.renderLobby();
        } else if (msg.type === 'start') {
          net.lastHostSnapTime = performance.now();
          DS.ui.launchMatch(msg.state);
        } else if (msg.type === 'snap') {
          net.lastHostSnapTime = performance.now();
          applySnapshot(msg.s);
          if (msg.ev) for (const ev of msg.ev) DS.sim.handleFx(ev);
          DS.ui.refreshOverclockIfOpen();
        }
      });
      conn.on('close', () => {
        if (DS.fx.running) DS.ui.showDisconnect('Host disconnected from the match.');
        else { DS.ui.backToMenu(); }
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

  function deploySquad() {
    if (net.mode !== 'host') return;
    DS.map.load(net.lobbyMap);
    const st = DS.sim.createInitialState(net.lobbyRoster, net.lobbyMap);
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

  // Compact rounded snapshots for smooth late-wave mobile FPS
  function sendSnapshot() {
    const S = DS.state;
    const snap = {
      mapId:S.mapId, tick:S.tick, time:r1(S.time), wave:S.wave, waveState:S.waveState, zombiesToSpawn:S.zombiesToSpawn, stats:S.stats,
      players:S.players.map(p => ({
        id:p.id, name:p.name, classId:p.classId, x:r1(p.x), y:r1(p.y), z:r1(p.z), floor:p.floor,
        vx:r1(p.vx), vy:r1(p.vy), legsAngle:r1(p.legsAngle), aimAngle:r1(p.aimAngle), upperAngle:r1(p.upperAngle),
        leanX:r1(p.leanX), leanY:r1(p.leanY), stridePhase:r1(p.stridePhase),
        hp:Math.ceil(p.hp), maxHp:p.maxHp, armor:Math.ceil(p.armor), maxArmor:p.maxArmor,
        slots:p.slots, activeSlot:p.activeSlot, coins:p.coins, candles:p.candles,
        nades:p.nades, maxNades:p.maxNades, nadeRegen:r1(p.nadeRegen), combo:p.combo,
        reloading:p.reloading, reloadTimer:r1(p.reloadTimer), skillCd:r1(p.skillCd), buffTimer:r1(p.buffTimer),
        hitFlash:r1(p.hitFlash), downed:p.downed, bleedTimer:r1(p.bleedTimer), reviveProgress:r1(p.reviveProgress), dead:p.dead,
        kills:p.kills, damageDealt:p.damageDealt
      })),
      turrets:S.turrets.map(t => ({ id:t.id, ownerId:t.ownerId, x:r1(t.x), y:r1(t.y), z:r1(t.z), floor:t.floor, angle:r1(t.angle), hp:Math.ceil(t.hp), maxHp:t.maxHp, hitFlash:r1(t.hitFlash) })),
      medStations:S.medStations.map(m => ({ id:m.id, x:r1(m.x), y:r1(m.y), z:r1(m.z), floor:m.floor, radius:m.radius, pulse:r1(m.pulse) })),
      zombies:S.zombies.map(z => ({ id:z.id, type:z.type, x:r1(z.x), y:r1(z.y), z:r1(z.z), floor:z.floor, vx:r1(z.vx), vy:r1(z.vy), radius:z.radius, angle:r1(z.angle), upperAngle:r1(z.upperAngle), stridePhase:r1(z.stridePhase), hp:Math.ceil(z.hp), maxHp:z.maxHp, state:z.state, enraged:!!z.enraged, slowTimer:r1(z.slowTimer), hitFlash:r1(z.hitFlash), lungeDirX:r1(z.lungeDirX), lungeDirY:r1(z.lungeDirY) })),
      bullets:S.bullets.map(b => ({ id:b.id, kind:b.kind, tier:b.tier, x:r1(b.x), y:r1(b.y), z:r1(b.z), vx:r1(b.vx), vy:r1(b.vy), floor:b.floor, color:b.color, pierce:b.pierce, life:r1(b.life), maxLife:b.maxLife })),
      grenades:S.grenades.map(g => ({ id:g.id, x:r1(g.x), y:r1(g.y), z:r1(g.z), floor:g.floor, fuse:r1(g.fuse) })),
      enemyProjectiles:S.enemyProjectiles.map(e => ({ x:r1(e.x), y:r1(e.y), z:r1(e.z), floor:e.floor })),
      acidPools:S.acidPools.map(a => ({ x:r1(a.x), y:r1(a.y), floor:a.floor, radius:a.radius })),
      mortars:S.mortars.map(m => ({ x:r1(m.x), y:r1(m.y), floor:m.floor, radius:m.radius, timer:r1(m.timer), maxTimer:m.maxTimer })),
      barrels:S.barrels.filter(b => !b.dead && !b.exploded).map(b => ({ id:b.id, x:r1(b.x), y:r1(b.y), z:r1(b.z), floor:b.floor, dead:false, exploded:false })),
      pickups:S.pickups.map(p => ({ id:p.id, type:p.type, weaponKey:p.weaponKey, x:r1(p.x), y:r1(p.y), z:r1(p.z), floor:p.floor, bob:r1(p.bob), ttl:r1(p.ttl), maxTtl:p.maxTtl })),
      coins:S.coins.map(c => ({ id:c.id, x:r1(c.x), y:r1(c.y), z:r1(c.z), floor:c.floor, val:c.val, bob:r1(c.bob) })),
      braziers:S.braziers.map(b => ({ id:b.id, x:b.x, y:b.y, floor:b.floor, litTimer:r1(b.litTimer) })),
      candles:S.candles.map(c => ({ id:c.id, x:c.x, y:c.y, floor:c.floor, lit:c.lit, litTimer:r1(c.litTimer) })),
      pings:S.pings.map(p => ({ id:p.id, ownerId:p.ownerId, name:p.name, x:r1(p.x), y:r1(p.y), z:r1(p.z), floor:p.floor, loc:p.loc, ttl:r1(p.ttl) }))
    };
    const ev = net.pendingEvents.splice(0);
    for (const cd of net.conns.values()) {
      if (cd.conn.open) cd.conn.send({ type:'snap', s:snap, ev });
    }
  }

  function applySnapshot(s) {
    for (const b of s.bullets) { b.prevX = b.x - b.vx * DT; b.prevY = b.y - b.vy * DT; b.prevZ = b.z; }
    Object.assign(DS.state, s);
  }

  function sendInput() {
    if (!net.hostConn || !net.hostConn.open) return;
    if (DS.fx.running && performance.now() - net.lastHostSnapTime > 6500) {
      DS.ui.showDisconnect('Host timed out.');
      return;
    }
    const p = DS.state.players.find(pl => pl.id === net.localPlayerId);
    if (!p) return;
    const inp = DS.ui.getLocalInput(p);
    const act = { ...net.pendingActions };
    net.pendingActions.reload = false; net.pendingActions.skill = false; net.pendingActions.swap = false;
    net.pendingActions.overclock = false; net.pendingActions.candle = false; net.pendingActions.ping = false; net.pendingActions.nade = false;
    net.hostConn.send({ type:'input', inp, act });
  }

  function reconnect() {
    if (net.lastRoomCode) joinRoom(net.lastRoomCode, DS.ui.selectedClass);
  }

  DS.net = Object.assign(net, {
    cleanup, pruneTimedOutClients, hostLobby, joinRoom, changeClass,
    cycleMap, deploySquad, queueAction, sendSnapshot, sendInput, reconnect
  });
})();