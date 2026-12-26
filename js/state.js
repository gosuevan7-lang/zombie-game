(() => {
  'use strict';
  const DS = window.DS;

  function makePlayerObj(id, name, classId, idx = 0, mapId = 'city') {
    const cls = DS.CLASSES[classId] || DS.CLASSES.infantry;
    const pri = DS.WEAPONS[cls.weaponKey];
    const base = mapId === 'bunker' ? { x: 400, y: 295 } : { x: 370, y: 285 };
    const off = [[-16, 0], [16, 0], [-16, 20], [16, 20]][idx % 4];
    return {
      id,
      name: (name || `SOLDIER-${id}`).slice(0, 12),
      classId: cls.id,
      x: base.x + off[0],
      y: base.y + off[1],
      z: 0,
      floor: 0,
      vx: 0,
      vy: 0,
      legsAngle: -Math.PI / 2,
      aimAngle: -Math.PI / 2,
      upperAngle: -Math.PI / 2,
      leanX: 0,
      leanY: 0,
      stridePhase: 0,
      hp: cls.maxHp,
      maxHp: cls.maxHp,
      slots: [{ key: pri.key, ammo: pri.magSize, tier: 0 }, null],
      activeSlot: 0,
      coins: 0,
      candles: 0,
      reloading: false,
      reloadTimer: 0,
      fireTimer: 0,
      skillCd: 0,
      overdriveTimer: 0,
      hitFlash: 0,
      invuln: 0,
      downed: false,
      bleedTimer: 0,
      reviveProgress: 0,
      dead: false,
      kills: 0,
      damageDealt: 0
    };
  }

  function createInitialGameState(roster, mapId = 'city') {
    return {
      mapId,
      tick: 0,
      time: 0,
      wave: 1,
      waveState: 'intermission',
      waveTimer: 1.5,
      zombiesToSpawn: 0,
      spawnTimer: 0,
      crateSpawnTimer: 8,
      candleSpawnTimer: 12,
      nextId: 10,
      players: roster.map((r, i) => makePlayerObj(r.id, r.name, r.classId, i, mapId)),
      turrets: [],
      medStations: [],
      zombies: [],
      bullets: [],
      enemyProjectiles: [],
      acidPools: [],
      mortars: [],
      barrels: [],
      pickups: [],
      coins: [],
      braziers: [],
      candles: [],
      pings: [],
      stats: { kills: 0, damageDealt: 0, shotsFired: 0 }
    };
  }

  DS.makePlayerObj = makePlayerObj;
  DS.createInitialGameState = createInitialGameState;

  DS.gameState = createInitialGameState(
    [{ id: 1, name: DS.getSavedCallsign(), classId: 'infantry' }],
    'city'
  );

  DS.renderState = {
    running: false,
    paused: false,
    isTouch: false,
    cam: { x: 370, y: 280, z: 0 },
    shake: 0,
    mainRoofAlpha: 1,
    outpostRoofAlpha: 1,
    floorAlphas: [1, 0, 0],
    particles: [],
    casings: [],
    decals: [],
    shockwaves: [],
    muzzleFlashes: [],
    beams: [],
    explosions: [],
    explosionLights: [],
    rainDrops: [],
    bannerTimer: 0,
    mouseActive: false
  };

  DS.net = {
    mode: 'solo',
    peer: null,
    roomCode: '',
    lastRoomCode: '',
    localPlayerId: 1,
    nextPlayerId: 2,
    conns: new Map(),
    hostConn: null,
    lobbyRoster: [],
    lobbyMap: 'city',
    pendingEvents: [],
    pendingActions: {
      reload: false,
      skill: false,
      swap: false,
      targetSlot: -1,
      overclock: false,
      candle: false,
      ping: false
    },
    syncAccum: 0
  };

  DS.input = {
    keys: Object.create(null),
    mouseScreenX: 160,
    mouseScreenY: 90,
    mouseDown: false,
    touchFireHeld: false,
    joyL: { active: false, id: null, dx: 0, dy: 0 },
    joyR: { active: false, id: null, dx: 0, dy: 0, mag: 0 }
  };

  DS.selectedClass = 'infantry';
  DS.selectedMap = 'city';
})();
