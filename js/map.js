(() => {
  'use strict';

  const DS = window.DS;
  const C = DS.CONST;

  // Dynamic map presets: Ruined City 3F is 2000 x 1500px; Bunker & Outpost stay 800 x 540px
  const CITY_MAIN_BLDG    = { x:340,  y:310, w:980, h:880 };
  const CITY_OUTPOST_BLDG = { x:1470, y:480, w:230, h:520 };
  const CITY_SKYBRIDGE    = { x:1316, y:690, w:158, h:110 };
  const CITY_ATRIUM_HOLE  = { x:690,  y:680, w:280, h:190 };

  const WATCHTOWER = { x:320, y:190, w:160, h:120 };

  // Twin extra-wide 150px boss- & mech-friendly ramps / escalators in Ruined City 3F
  const CITY_STAIRS = [
    { id:'west_esc',   label:'WEST ESCALATOR', floorLow:0, floorHigh:1, x:390,  y:410, w:150, h:240, entryLowY:650,  entryHighY:410 },
    { id:'east_ramp',  label:'EAST RAMP',      floorLow:0, floorHigh:1, x:1110, y:840, w:150, h:240, entryLowY:1080, entryHighY:840 },
    { id:'top_west',   label:'ROOF W-RAMP',    floorLow:1, floorHigh:2, x:560,  y:380, w:150, h:230, entryLowY:610,  entryHighY:380 },
    { id:'top_east',   label:'ROOF E-RAMP',    floorLow:1, floorHigh:2, x:940,  y:380, w:150, h:230, entryLowY:610,  entryHighY:380 },
    { id:'annex_ramp', label:'ANNEX RAMP',     floorLow:0, floorHigh:1, x:1510, y:810, w:150, h:165, entryLowY:975,  entryHighY:810 }
  ];
  const TOWER_STAIRS = [
    { id:'stairW', label:'TOWER STAIR', floorLow:0, floorHigh:1, x:380, y:232, w:40, h:70, entryLowY:302, entryHighY:232 }
  ];

  // Legacy references updated on load()
  let MAIN_BLDG = CITY_MAIN_BLDG;
  let OUTPOST_BLDG = CITY_OUTPOST_BLDG;
  let SKYBRIDGE = CITY_SKYBRIDGE;

  let currentMapId = 'city';
  let worldW = 2000, worldH = 1500;
  let gridSize = 24, gridCols = Math.ceil(2000 / 24), gridRows = Math.ceil(1500 / 24);
  let stairs = CITY_STAIRS;
  const walls = [[], [], []];
  const groundCaches = [null, null, null];

  let navWalk = [new Uint8Array(1), new Uint8Array(1), new Uint8Array(1)];
  let navDist = [new Int16Array(1), new Int16Array(1), new Int16Array(1)];
  let stairLinks = [];

  function makeWall(x, y, w, h, floor, heightZ = 22, kind = 'concrete') {
    const segs = [];
    if (h > 28 && kind === 'concrete') {
      const steps = Math.ceil(h / 28);
      const sh = h / steps;
      for (let i = 0; i < steps; i++) segs.push({ x, y: y + i * sh, w, h: sh, floor, heightZ, kind });
    } else {
      segs.push({ x, y, w, h, floor, heightZ, kind });
    }
    return segs;
  }

  function getOverclockPos(mapId = currentMapId) {
    if (mapId === 'bunker') return { x:400, y:270, floor:0 };
    if (mapId === 'outpost') return { x:400, y:212, floor:0 };
    return { x:830, y:760, floor:0 }; // Central Mall Atrium
  }

  function getSpawnBase(mapId = currentMapId) {
    if (mapId === 'bunker') return { x:400, y:302 };
    if (mapId === 'outpost') return { x:400, y:340 };
    return { x:830, y:830 };
  }

  function getMaxFloors(mapId = currentMapId) {
    return mapId === 'bunker' ? 1 : (mapId === 'outpost' ? 2 : 3);
  }

  function getBlastDoorDefs(mapId = currentMapId) {
    if (mapId !== 'city') return [];
    return [
      { id:'door_n', label:'NORTH DOOR', x:755,  y:310,  w:150, h:14,  floor:0, horizontal:true },
      { id:'door_s', label:'SOUTH DOOR', x:755,  y:1176, w:150, h:14,  floor:0, horizontal:true },
      { id:'door_w', label:'WEST DOOR',  x:340,  y:690,  w:14,  h:140, floor:0, horizontal:false },
      { id:'door_e', label:'EAST DOOR',  x:1306, y:690,  w:14,  h:140, floor:0, horizontal:false }
    ];
  }

  function getEmpDefs(mapId = currentMapId) {
    if (mapId !== 'city') return [];
    return [
      { id:'emp_nw', x:240,  y:260,  floor:0 },
      { id:'emp_ne', x:1420, y:260,  floor:0 },
      { id:'emp_sw', x:240,  y:1250, floor:0 },
      { id:'emp_se', x:1420, y:1250, floor:0 }
    ];
  }

  function getChopperDropSpots(mapId = currentMapId) {
    if (mapId === 'city') return [
      { x:830,  y:760, floor:2, label:'HELIPAD ROOFTOP' },
      { x:1585, y:610, floor:1, label:'EAST GUARDHOUSE ANNEX' }
    ];
    if (mapId === 'outpost') return [{ x:400, y:230, floor:1, label:'WATCHTOWER 2F' }];
    return [{ x:400, y:215, floor:0, label:'CENTRAL HUB' }];
  }

  function isOnSlab(x, y, f, mapId = currentMapId) {
    if (mapId === 'bunker') return f === 0 && x >= 52 && x <= 748 && y >= 52 && y <= 488;
    if (mapId === 'outpost') {
      if (f === 0) return true;
      return f === 1 && x >= WATCHTOWER.x && x <= WATCHTOWER.x + WATCHTOWER.w && y >= WATCHTOWER.y && y <= WATCHTOWER.y + WATCHTOWER.h;
    }
    if (f === 0) return true;
    const inM = x >= CITY_MAIN_BLDG.x && x <= CITY_MAIN_BLDG.x + CITY_MAIN_BLDG.w && y >= CITY_MAIN_BLDG.y && y <= CITY_MAIN_BLDG.y + CITY_MAIN_BLDG.h;
    if (f === 2) return inM;
    // Floor 1: Mall Mezzanine (excluding central atrium hole), Skybridge, and East Guardhouse Annex
    const inAtrium = x > CITY_ATRIUM_HOLE.x + 6 && x < CITY_ATRIUM_HOLE.x + CITY_ATRIUM_HOLE.w - 6 && y > CITY_ATRIUM_HOLE.y + 6 && y < CITY_ATRIUM_HOLE.y + CITY_ATRIUM_HOLE.h - 6;
    const inAnnex = x >= CITY_OUTPOST_BLDG.x && x <= CITY_OUTPOST_BLDG.x + CITY_OUTPOST_BLDG.w && y >= CITY_OUTPOST_BLDG.y && y <= CITY_OUTPOST_BLDG.y + CITY_OUTPOST_BLDG.h;
    const inBridge = x >= CITY_SKYBRIDGE.x && x <= CITY_SKYBRIDGE.x + CITY_SKYBRIDGE.w && y >= CITY_SKYBRIDGE.y && y <= CITY_SKYBRIDGE.y + CITY_SKYBRIDGE.h;
    return (inM && !inAtrium) || inAnnex || inBridge;
  }

  function getZombieSpawns(mapId = currentMapId) {
    if (mapId === 'bunker') return [{x:84,y:92},{x:716,y:92},{x:84,y:448},{x:716,y:448},{x:400,y:78},{x:400,y:462}];
    if (mapId === 'outpost') return [{x:44,y:270},{x:756,y:270},{x:400,y:36},{x:400,y:504},{x:120,y:48},{x:680,y:492}];
    return [
      {x:80,y:150},{x:1000,y:60},{x:1920,y:150},{x:1920,y:750},
      {x:1920,y:1360},{x:1000,y:1440},{x:80,y:1360},{x:80,y:750}
    ];
  }

  function getBarrelSpots(mapId = currentMapId) {
    if (mapId === 'bunker') return [{x:255,y:215,floor:0},{x:545,y:215,floor:0},{x:255,y:325,floor:0},{x:545,y:325,floor:0},{x:400,y:105,floor:0},{x:400,y:435,floor:0}];
    if (mapId === 'outpost') return [{x:152,y:255,floor:0},{x:648,y:285,floor:0},{x:372,y:105,floor:0},{x:428,y:435,floor:0},{x:275,y:390,floor:0},{x:525,y:150,floor:0}];
    return [
      {x:540,y:190,floor:0},{x:1160,y:190,floor:0},{x:540,y:1310,floor:0},{x:1160,y:1310,floor:0},
      {x:220,y:760,floor:0},{x:1410,y:580,floor:0},{x:1810,y:760,floor:0},{x:830,y:540,floor:0},
      {x:600,y:960,floor:0},{x:1050,y:650,floor:1},{x:720,y:960,floor:2},{x:1080,y:900,floor:2}
    ];
  }

  function getCrateSpots(mapId = currentMapId) {
    if (mapId === 'bunker') return [{x:400,y:215,floor:0},{x:210,y:270,floor:0},{x:590,y:270,floor:0},{x:400,y:95,floor:0},{x:400,y:445,floor:0},{x:115,y:105,floor:0},{x:685,y:105,floor:0}];
    if (mapId === 'outpost') return [{x:400,y:215,floor:1},{x:345,y:255,floor:1},{x:230,y:270,floor:0},{x:570,y:270,floor:0},{x:400,y:140,floor:0},{x:400,y:400,floor:0}];
    return [
      {x:830,y:990,floor:0},{x:580,y:760,floor:0},{x:1080,y:760,floor:0},
      {x:200,y:500,floor:0},{x:1820,y:500,floor:0},{x:830,y:160,floor:0},{x:830,y:1350,floor:0},
      {x:600,y:960,floor:1},{x:1585,y:610,floor:1},{x:830,y:760,floor:2}
    ];
  }

  function getDestructibleCrateSpots() { return []; }

  function getMapLamps(mapId = currentMapId) {
    if (mapId === 'bunker') {
      return [
        { x:304, y:179, floor:0, color:'rgba(255,105,55,0.22)', rad:36, phase:0.4, speed:7.5 },
        { x:496, y:179, floor:0, color:'rgba(255,165,65,0.20)', rad:34, phase:1.9, speed:9.2 },
        { x:304, y:361, floor:0, color:'rgba(255,165,65,0.20)', rad:34, phase:3.1, speed:6.8 },
        { x:496, y:361, floor:0, color:'rgba(255,105,55,0.22)', rad:36, phase:4.5, speed:8.4 },
        { x:146, y:212, floor:0, color:'rgba(255,85,65,0.20)',  rad:32, phase:2.3, speed:11.0 },
        { x:654, y:328, floor:0, color:'rgba(255,85,65,0.20)',  rad:32, phase:5.2, speed:10.5 }
      ];
    }
    if (mapId === 'outpost') {
      return [
        { x:324, y:194, floor:1, color:'rgba(255,215,120,0.22)', rad:54, phase:0.8, speed:5.5 },
        { x:476, y:306, floor:1, color:'rgba(255,215,120,0.22)', rad:54, phase:2.7, speed:6.2 },
        { x:116, y:232, floor:0, color:'rgba(255,180,95,0.18)',  rad:44, phase:1.4, speed:8.0 },
        { x:684, y:308, floor:0, color:'rgba(255,180,95,0.18)',  rad:44, phase:4.1, speed:7.2 }
      ];
    }
    return [
      { x:320,  y:290,  floor:0, color:'rgba(255,195,105,0.20)', rad:64, phase:0.5, speed:5.5 },
      { x:1340, y:290,  floor:0, color:'rgba(255,195,105,0.20)', rad:64, phase:1.8, speed:6.5 },
      { x:320,  y:1210, floor:0, color:'rgba(255,195,105,0.20)', rad:64, phase:2.9, speed:6.0 },
      { x:1340, y:1210, floor:0, color:'rgba(255,195,105,0.20)', rad:64, phase:4.1, speed:7.0 },
      { x:830,  y:760,  floor:0, color:'rgba(56,210,255,0.18)',  rad:68, phase:1.0, speed:4.2 },
      { x:1395, y:745,  floor:1, color:'rgba(145,205,255,0.18)', rad:54, phase:3.3, speed:7.8 },
      { x:830,  y:760,  floor:2, color:'rgba(255,212,71,0.18)',  rad:72, phase:2.2, speed:4.8 }
    ];
  }

  function isNearStair(x, y, floor) {
    for (const st of stairs) {
      if (floor !== st.floorLow && floor !== st.floorHigh) continue;
      if (x >= st.x - 16 && x <= st.x + st.w + 16 && y >= st.y - 20 && y <= st.y + st.h + 20) return st;
    }
    return null;
  }

  function getStairEntranceWaypoint(zx, zy, zFloor, tFloor) {
    if (zFloor === tFloor || stairs.length === 0) return null;
    const goingUp = zFloor < tFloor;
    let best = null, bestD = 99999;

    for (const st of stairs) {
      if (goingUp && st.floorLow !== zFloor) continue;
      if (!goingUp && st.floorHigh !== zFloor) continue;
      const cx = st.x + st.w * 0.5;
      const entryY = goingUp ? st.entryLowY + 14 : st.entryHighY - 14;
      const d = Math.hypot(cx - zx, entryY - zy);
      if (d < bestD) { bestD = d; best = { st, cx, entryY }; }
    }
    if (!best) return null;
    const { st, cx, entryY } = best;
    const onStair = zx >= st.x - 6 && zx <= st.x + st.w + 6 && zy >= st.y - 12 && zy <= st.y + st.h + 12;
    const exitY = goingUp ? st.entryHighY - 18 : st.entryLowY + 18;
    return { stair: st, x: cx, y: entryY, exitY, onStair, dist: bestD };
  }

  function bakeGroundLayers(mapId) {
    const bw = worldW;
    const bh = Math.ceil(worldH * C.Y_SQUASH);
    const maxF = getMaxFloors(mapId);

    for (let f = 0; f < 3; f++) {
      if (f >= maxF) { groundCaches[f] = null; continue; }
      const cv = document.createElement('canvas');
      cv.width = bw; cv.height = bh;
      const g = cv.getContext('2d');
      g.imageSmoothingEnabled = false;

      if (f === 0) {
        if (mapId === 'bunker') {
          g.fillStyle = '#13161c'; g.fillRect(0, 0, bw, bh);
          g.fillStyle = '#2a2f39'; g.fillRect(40, Math.round(40 * C.Y_SQUASH), 720, Math.round(460 * C.Y_SQUASH));
          g.fillStyle = '#363d4a'; g.fillRect(300, Math.round(175 * C.Y_SQUASH), 200, Math.round(190 * C.Y_SQUASH));
          g.fillStyle = '#20242d';
          for (let x = 80; x < 740; x += 36) g.fillRect(x, Math.round(40 * C.Y_SQUASH), 1, Math.round(460 * C.Y_SQUASH));
          for (let y = 76; y < 488; y += 36) g.fillRect(40, Math.round(y * C.Y_SQUASH), 720, 1);
          g.fillStyle = 'rgba(56,210,255,0.24)';
          g.fillRect(156, Math.round(269 * C.Y_SQUASH), 488, 2);
          g.fillRect(399, Math.round(92 * C.Y_SQUASH), 2, Math.round(356 * C.Y_SQUASH));
        } else if (mapId === 'outpost') {
          g.fillStyle = '#2b3d24'; g.fillRect(0, 0, bw, bh);
          for (let i = 0; i < 720; i++) {
            g.fillStyle = i % 3 === 0 ? '#354b2c' : i % 3 === 1 ? '#22321c' : '#3f5732';
            g.fillRect((i * 197 + 13) % bw, (i * 113 + 29) % bh, i % 4 === 0 ? 6 : 3, 2);
          }
          g.fillStyle = '#574b38';
          g.fillRect(50, Math.round(250 * C.Y_SQUASH), 700, Math.round(40 * C.Y_SQUASH));
          g.fillRect(380, Math.round(44 * C.Y_SQUASH), 40, Math.round(452 * C.Y_SQUASH));
          g.fillStyle = '#393f4a';
          g.fillRect(WATCHTOWER.x, Math.round(WATCHTOWER.y * C.Y_SQUASH), WATCHTOWER.w, Math.round(WATCHTOWER.h * C.Y_SQUASH));
        } else {
          // Ruined City 3F (2000 x 1500px) — 4-Lane Outer Street Loop + Precinct/Mall Atrium + Annex
          g.fillStyle = '#181c23'; g.fillRect(0, 0, bw, bh); // Asphalt base

          // 4-Lane Street dashed yellow dividers & crosswalks
          g.fillStyle = '#b58d38';
          for (let x = 40; x < 1960; x += 56) {
            g.fillRect(x, Math.round(138 * C.Y_SQUASH), 26, 2);
            g.fillRect(x, Math.round(1360 * C.Y_SQUASH), 26, 2);
          }
          for (let y = 140; y < 1360; y += 56) {
            g.fillRect(140, Math.round(y * C.Y_SQUASH), 2, Math.round(26 * C.Y_SQUASH));
            g.fillRect(1855, Math.round(y * C.Y_SQUASH), 2, Math.round(26 * C.Y_SQUASH));
          }
          // Subtle white outer lane lines
          g.fillStyle = 'rgba(220,230,240,0.22)';
          g.fillRect(280, Math.round(70 * C.Y_SQUASH), 1440, 1);
          g.fillRect(280, Math.round(210 * C.Y_SQUASH), 1440, 1);
          g.fillRect(280, Math.round(1290 * C.Y_SQUASH), 1440, 1);
          g.fillRect(280, Math.round(1430 * C.Y_SQUASH), 1440, 1);

          // Sidewalks around Central Mall & East Guardhouse
          g.fillStyle = '#3c424d';
          g.fillRect(290, Math.round(260 * C.Y_SQUASH), 1080, Math.round(980 * C.Y_SQUASH));
          g.fillRect(1430, Math.round(440 * C.Y_SQUASH), 310, Math.round(600 * C.Y_SQUASH));

          //Mall Ground Atrium Tile Floor
          g.fillStyle = '#2d333d';
          g.fillRect(CITY_MAIN_BLDG.x, Math.round(CITY_MAIN_BLDG.y * C.Y_SQUASH), CITY_MAIN_BLDG.w, Math.round(CITY_MAIN_BLDG.h * C.Y_SQUASH));
          g.fillStyle = '#242933';
          for (let gx = CITY_MAIN_BLDG.x; gx < CITY_MAIN_BLDG.x + CITY_MAIN_BLDG.w; gx += 40) g.fillRect(gx, Math.round(CITY_MAIN_BLDG.y * C.Y_SQUASH), 1, Math.round(CITY_MAIN_BLDG.h * C.Y_SQUASH));
          for (let gy = CITY_MAIN_BLDG.y; gy < CITY_MAIN_BLDG.y + CITY_MAIN_BLDG.h; gy += 40) g.fillRect(CITY_MAIN_BLDG.x, Math.round(gy * C.Y_SQUASH), CITY_MAIN_BLDG.w, 1);

          // Central Atrium Caution Ring around Overclock Station
          g.fillStyle = 'rgba(56,210,255,0.16)';
          g.fillRect(745, Math.round(685 * C.Y_SQUASH), 170, Math.round(150 * C.Y_SQUASH));
          g.strokeStyle = 'rgba(56,210,255,0.45)'; g.lineWidth = 2;
          g.strokeRect(745, Math.round(685 * C.Y_SQUASH), 170, Math.round(150 * C.Y_SQUASH));

          // Crosswalk hazard stripes at the 4 Blast Door entrances
          g.fillStyle = 'rgba(242,155,41,0.34)';
          g.fillRect(755, Math.round(280 * C.Y_SQUASH), 150, Math.round(30 * C.Y_SQUASH));
          g.fillRect(755, Math.round(1190 * C.Y_SQUASH), 150, Math.round(30 * C.Y_SQUASH));
          g.fillRect(306, Math.round(690 * C.Y_SQUASH), 34, Math.round(140 * C.Y_SQUASH));
          g.fillRect(1320, Math.round(690 * C.Y_SQUASH), 34, Math.round(140 * C.Y_SQUASH));

          // East Guardhouse Annex Floor
          g.fillStyle = '#323b4a';
          g.fillRect(CITY_OUTPOST_BLDG.x, Math.round(CITY_OUTPOST_BLDG.y * C.Y_SQUASH), CITY_OUTPOST_BLDG.w, Math.round(CITY_OUTPOST_BLDG.h * C.Y_SQUASH));
          // Skybridge shadow on street below
          g.fillStyle = 'rgba(0,0,0,0.45)';
          g.fillRect(CITY_SKYBRIDGE.x, Math.round((CITY_SKYBRIDGE.y + 8) * C.Y_SQUASH), CITY_SKYBRIDGE.w, Math.round(CITY_SKYBRIDGE.h * C.Y_SQUASH));

          // Cracks & debris speckles
          g.fillStyle = '#111419';
          for (let i = 0; i < 160; i++) {
            g.fillRect((i * 223 + 37) % bw, Math.round(((i * 157 + 19) % worldH) * C.Y_SQUASH), 6 + (i % 7), 2);
          }
        }
      } else if (mapId === 'outpost' && f === 1) {
        g.fillStyle = '#4c463c';
        g.fillRect(WATCHTOWER.x, Math.round(WATCHTOWER.y * C.Y_SQUASH), WATCHTOWER.w, Math.round(WATCHTOWER.h * C.Y_SQUASH));
        const st = TOWER_STAIRS[0];
        g.clearRect(st.x, Math.round(st.y * C.Y_SQUASH), st.w, Math.round(st.h * C.Y_SQUASH));
      } else if (mapId === 'city' && f === 1) {
        // Floor 1: U-Shaped Mezzanine Catwalk + Skybridge + East Guardhouse Annex F1
        g.fillStyle = '#454e5e';
        g.fillRect(CITY_MAIN_BLDG.x, Math.round(CITY_MAIN_BLDG.y * C.Y_SQUASH), CITY_MAIN_BLDG.w, Math.round(CITY_MAIN_BLDG.h * C.Y_SQUASH));
        g.fillStyle = '#38404f';
        for (let gx = CITY_MAIN_BLDG.x; gx < CITY_MAIN_BLDG.x + CITY_MAIN_BLDG.w; gx += 48) g.fillRect(gx, Math.round(CITY_MAIN_BLDG.y * C.Y_SQUASH), 1, Math.round(CITY_MAIN_BLDG.h * C.Y_SQUASH));
        // Punch open Central Atrium overlook hole!
        g.clearRect(CITY_ATRIUM_HOLE.x, Math.round(CITY_ATRIUM_HOLE.y * C.Y_SQUASH), CITY_ATRIUM_HOLE.w, Math.round(CITY_ATRIUM_HOLE.h * C.Y_SQUASH));
        // Punch stair shafts
        for (const st of CITY_STAIRS) if (st.floorHigh === 1) g.clearRect(st.x, Math.round(st.y * C.Y_SQUASH), st.w, Math.round(st.h * C.Y_SQUASH));
        // Elevated Steel Skybridge
        g.fillStyle = '#586478';
        g.fillRect(CITY_SKYBRIDGE.x, Math.round(CITY_SKYBRIDGE.y * C.Y_SQUASH), CITY_SKYBRIDGE.w, Math.round(CITY_SKYBRIDGE.h * C.Y_SQUASH));
        g.fillStyle = '#3d4654';
        for (let xx = CITY_SKYBRIDGE.x + 12; xx < CITY_SKYBRIDGE.x + CITY_SKYBRIDGE.w; xx += 16) g.fillRect(xx, Math.round(CITY_SKYBRIDGE.y * C.Y_SQUASH), 2, Math.round(CITY_SKYBRIDGE.h * C.Y_SQUASH));
        // Guardhouse F1
        g.fillStyle = '#404b5e';
        g.fillRect(CITY_OUTPOST_BLDG.x, Math.round(CITY_OUTPOST_BLDG.y * C.Y_SQUASH), CITY_OUTPOST_BLDG.w, Math.round(CITY_OUTPOST_BLDG.h * C.Y_SQUASH));
        g.clearRect(CITY_STAIRS[4].x, Math.round(CITY_STAIRS[4].y * C.Y_SQUASH), CITY_STAIRS[4].w, Math.round(CITY_STAIRS[4].h * C.Y_SQUASH));
      } else if (mapId === 'city' && f === 2) {
        // Floor 2: Helipad Rooftop Overlook
        g.fillStyle = '#4b5362';
        g.fillRect(CITY_MAIN_BLDG.x, Math.round(CITY_MAIN_BLDG.y * C.Y_SQUASH), CITY_MAIN_BLDG.w, Math.round(CITY_MAIN_BLDG.h * C.Y_SQUASH));
        g.fillStyle = '#3e4654';
        for (let gy = CITY_MAIN_BLDG.y; gy < CITY_MAIN_BLDG.y + CITY_MAIN_BLDG.h; gy += 36) g.fillRect(CITY_MAIN_BLDG.x, Math.round(gy * C.Y_SQUASH), CITY_MAIN_BLDG.w, 1);
        // Punch roof ramp openings
        for (const st of CITY_STAIRS) if (st.floorHigh === 2) g.clearRect(st.x, Math.round(st.y * C.Y_SQUASH), st.w, Math.round(st.h * C.Y_SQUASH));
        // Huge Painted Helipad Circle + Yellow 'H'
        const hx = 830, hy = Math.round(760 * C.Y_SQUASH);
        g.fillStyle = '#343a45'; g.beginPath(); g.ellipse(hx, hy, 130, Math.round(130 * C.Y_SQUASH), 0, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#ffd447'; g.lineWidth = 6;
        g.beginPath(); g.ellipse(hx, hy, 118, Math.round(118 * C.Y_SQUASH), 0, 0, Math.PI * 2); g.stroke();
        g.fillStyle = '#ffd447';
        g.fillRect(hx - 40, hy - 42, 16, 84);
        g.fillRect(hx + 24, hy - 42, 16, 84);
        g.fillRect(hx - 24, hy - 8, 48, 16);
      }

      groundCaches[f] = cv;
    }
  }

  function load(mapId) {
    currentMapId = mapId || 'city';
    walls[0] = []; walls[1] = []; walls[2] = []; stairLinks = [];

    if (currentMapId === 'city') {
      worldW = 2000; worldH = 1500; gridSize = 24;
      MAIN_BLDG = CITY_MAIN_BLDG; OUTPOST_BLDG = CITY_OUTPOST_BLDG; SKYBRIDGE = CITY_SKYBRIDGE;
      stairs = CITY_STAIRS;
    } else {
      worldW = 800; worldH = 540; gridSize = 12;
      MAIN_BLDG = { x:180, y:55, w:380, h:170 };
      OUTPOST_BLDG = { x:240, y:345, w:260, h:130 };
      SKYBRIDGE = { x:350, y:222, w:38, h:126 };
      stairs = currentMapId === 'outpost' ? TOWER_STAIRS : [];
    }

    gridCols = Math.ceil(worldW / gridSize);
    gridRows = Math.ceil(worldH / gridSize);
    C.WORLD_W = worldW; C.WORLD_H = worldH; C.GRID_SIZE = gridSize; C.GRID_COLS = gridCols; C.GRID_ROWS = gridRows;
    navWalk = [new Uint8Array(gridCols * gridRows), new Uint8Array(gridCols * gridRows), new Uint8Array(gridCols * gridRows)];
    navDist = [new Int16Array(gridCols * gridRows), new Int16Array(gridCols * gridRows), new Int16Array(gridCols * gridRows)];

    if (currentMapId === 'bunker') {
      walls[0].push(
        ...makeWall(40,40,720,12,0,26,'concrete'), ...makeWall(40,488,720,12,0,26,'concrete'),
        ...makeWall(40,52,12,436,0,26,'concrete'), ...makeWall(748,52,12,436,0,26,'concrete'),
        ...makeWall(300,175,68,12,0,26,'concrete'), ...makeWall(432,175,68,12,0,26,'concrete'),
        ...makeWall(300,353,68,12,0,26,'concrete'), ...makeWall(432,353,68,12,0,26,'concrete'),
        ...makeWall(300,187,12,51,0,26,'concrete'), ...makeWall(300,302,12,51,0,26,'concrete'),
        ...makeWall(488,187,12,51,0,26,'concrete'), ...makeWall(488,302,12,51,0,26,'concrete'),
        ...makeWall(170,115,18,18,0,26,'pillar'), ...makeWall(612,115,18,18,0,26,'pillar'),
        ...makeWall(170,405,18,18,0,26,'pillar'), ...makeWall(612,405,18,18,0,26,'pillar'),
        ...makeWall(140,210,12,120,0,26,'concrete'), ...makeWall(648,210,12,120,0,26,'concrete'),
        ...makeWall(235,248,10,44,0,9,'barrier'), ...makeWall(555,248,10,44,0,9,'barrier'),
        ...makeWall(378,125,44,10,0,9,'barrier'), ...makeWall(378,405,44,10,0,9,'barrier')
      );
    } else if (currentMapId === 'outpost') {
      walls[0].push(
        ...makeWall(110,80,255,6,0,14,'fence'), ...makeWall(435,80,255,6,0,14,'fence'),
        ...makeWall(110,454,255,6,0,14,'fence'), ...makeWall(435,454,255,6,0,14,'fence'),
        ...makeWall(110,86,6,144,0,14,'fence'), ...makeWall(110,310,6,144,0,14,'fence'),
        ...makeWall(684,86,6,144,0,14,'fence'), ...makeWall(684,310,6,144,0,14,'fence'),
        ...makeWall(178,150,56,24,0,16,'apc_wreck'), ...makeWall(545,355,58,22,0,16,'mil_truck'),
        ...makeWall(210,375,44,18,0,13,'car_burned'),
        ...makeWall(215,318,44,10,0,9,'sandbag'), ...makeWall(540,210,44,10,0,9,'sandbag'),
        ...makeWall(66,130,22,16,0,8,'bush'), ...makeWall(70,400,24,18,0,8,'bush'),
        ...makeWall(710,120,24,18,0,8,'bush'), ...makeWall(708,392,22,16,0,8,'bush'),
        ...makeWall(320,190,14,14,0,24,'pillar'), ...makeWall(466,190,14,14,0,24,'pillar'),
        ...makeWall(320,296,14,14,0,24,'pillar'), ...makeWall(466,296,14,14,0,24,'pillar'),
        ...makeWall(372,226,8,76,0,24,'concrete'), ...makeWall(420,226,8,76,0,24,'concrete')
      );
      walls[1].push(
        ...makeWall(320,190,160,6,1,6,'ledge_low'),
        ...makeWall(320,304,58,6,1,6,'ledge_low'), ...makeWall(422,304,58,6,1,6,'ledge_low'),
        ...makeWall(320,196,6,108,1,6,'ledge_low'), ...makeWall(474,196,6,108,1,6,'ledge_low'),
        ...makeWall(374,232,6,72,1,9,'ledge'), ...makeWall(420,232,6,72,1,9,'ledge'),
        ...makeWall(374,300,52,6,1,9,'ledge')
      );
    } else {
      // ===== RUINED CITY 3F (2000 x 1500px) =====
      // Outer 4-Lane Street Loop Cover (Burnt Buses, Police APCs, Jersey Barriers)
      walls[0].push(
        ...makeWall(540,96,118,32,0,18,'bus_burned'),   ...makeWall(1120,1360,118,32,0,18,'bus_burned'),
        ...makeWall(82,470,32,96,0,18,'car_police'),    ...makeWall(1820,920,32,96,0,18,'car_police'),
        ...makeWall(1280,104,72,30,0,18,'apc_wreck'),   ...makeWall(410,1340,72,30,0,18,'apc_wreck'),
        ...makeWall(1775,320,76,30,0,18,'mil_truck'),   ...makeWall(170,990,56,22,0,13,'car_burned'),
        ...makeWall(360,210,72,12,0,10,'barrier'),      ...makeWall(1060,210,72,12,0,10,'barrier'),
        ...makeWall(360,1275,72,12,0,10,'barrier'),     ...makeWall(1060,1275,72,12,0,10,'barrier'),
        ...makeWall(230,540,12,68,0,10,'barrier'),      ...makeWall(230,900,12,68,0,10,'barrier'),
        ...makeWall(1760,540,12,68,0,10,'barrier'),     ...makeWall(1760,900,12,68,0,10,'barrier'),
        // Precinct/Mall Outer Walls with 4 wide 150px Blast Door Entrances
        ...makeWall(340,310,415,14,0,26,'concrete'),    ...makeWall(905,310,415,14,0,26,'concrete'),
        ...makeWall(340,1176,415,14,0,26,'concrete'),   ...makeWall(905,1176,415,14,0,26,'concrete'),
        ...makeWall(340,324,14,366,0,26,'concrete'),    ...makeWall(340,830,14,346,0,26,'concrete'),
        ...makeWall(1306,324,14,366,0,26,'concrete'),   ...makeWall(1306,830,14,346,0,26,'concrete'),
        // Mall Ground Atrium Pillars & Tactical Cover
        ...makeWall(640,560,24,24,0,26,'pillar'),       ...makeWall(1000,560,24,24,0,26,'pillar'),
        ...makeWall(640,940,24,24,0,26,'pillar'),       ...makeWall(1000,940,24,24,0,26,'pillar'),
        ...makeWall(770,540,120,12,0,10,'sandbag'),     ...makeWall(770,960,120,12,0,10,'sandbag'),
        // East Guardhouse Annex F0 Walls (with West & North open doorways)
        ...makeWall(1470,480,230,14,0,26,'concrete'),   ...makeWall(1470,986,230,14,0,26,'concrete'),
        ...makeWall(1686,494,14,492,0,26,'concrete'),   ...makeWall(1470,494,14,176,0,26,'concrete'),
        ...makeWall(1470,830,14,156,0,26,'concrete'),
        // Side rails framing West Escalator & East Ramp ground mouths
        ...makeWall(376,410,14,225,0,24,'concrete'),    ...makeWall(540,410,14,225,0,24,'concrete'),
        ...makeWall(1096,840,14,225,0,24,'concrete'),   ...makeWall(1260,840,14,225,0,24,'concrete')
      );

      // Floor 1: Mezzanine Catwalk railings, Atrium Cutout Railings, Skybridge & Guardhouse F1
      walls[1].push(
        ...makeWall(340,310,980,12,1,12,'ledge'),       ...makeWall(340,1178,980,12,1,12,'ledge'),
        ...makeWall(340,322,12,856,1,12,'ledge'),       ...makeWall(1308,322,12,368,1,12,'ledge'),
        ...makeWall(1308,800,12,378,1,12,'ledge'),
        // Atrium overlook low ledges (can shoot down into F0!)
        ...makeWall(690,680,280,8,1,6,'ledge_low'),     ...makeWall(690,862,280,8,1,6,'ledge_low'),
        ...makeWall(690,688,8,174,1,6,'ledge_low'),     ...makeWall(962,688,8,174,1,6,'ledge_low'),
        // Skybridge low steel rails
        ...makeWall(1316,690,158,6,1,5,'ledge_low'),    ...makeWall(1316,794,158,6,1,5,'ledge_low'),
        // East Guardhouse F1
        ...makeWall(1470,480,230,10,1,12,'ledge'),      ...makeWall(1470,990,230,10,1,12,'ledge'),
        ...makeWall(1690,490,10,500,1,12,'ledge'),      ...makeWall(1470,490,10,200,1,12,'ledge'),
        ...makeWall(1470,800,10,190,1,12,'ledge'),      ...makeWall(1520,580,80,12,1,9,'sandbag')
      );

      // Floor 2: Helipad Rooftop Overlook (+20% High Ground bonus!)
      walls[2].push(
        ...makeWall(340,310,980,12,2,10,'ledge'),       ...makeWall(340,1178,980,12,2,10,'ledge'),
        ...makeWall(340,322,12,856,2,10,'ledge'),       ...makeWall(1308,322,12,856,2,10,'ledge'),
        // Crashed Medevac Helicopter Wreck (NE rooftop) + AC units & Sandbags
        ...makeWall(1060,640,124,42,2,18,'heli_wreck'),
        ...makeWall(430,740,48,34,2,16,'ac_unit'),      ...makeWall(430,960,48,34,2,16,'ac_unit'),
        ...makeWall(700,980,110,12,2,9,'sandbag'),      ...makeWall(850,980,110,12,2,9,'sandbag'),
        ...makeWall(560,720,12,100,2,9,'sandbag'),      ...makeWall(1140,940,72,12,2,9,'sandbag')
      );
    }

    // Build Nav Walkability Grid
    const maxF = getMaxFloors(currentMapId);
    for (let f = 0; f < 3; f++) {
      navWalk[f].fill(0);
      if (f >= maxF) continue;
      for (let r = 0; r < gridRows; r++) {
        const cy = r * gridSize + gridSize * 0.5;
        for (let c = 0; c < gridCols; c++) {
          const cx = c * gridSize + gridSize * 0.5;
          let ok = cx > 12 && cx < worldW - 12 && cy > 12 && cy < worldH - 12 && isOnSlab(cx, cy, f, currentMapId);
          if (ok) {
            for (const w of walls[f]) {
              if (w.kind === 'bush') continue;
              if (cx + 4 > w.x && cx - 4 < w.x + w.w && cy + 4 > w.y && cy - 4 < w.y + w.h) { ok = false; break; }
            }
          }
          navWalk[f][r * gridCols + c] = ok ? 1 : 0;
        }
      }
    }
    for (const st of stairs) {
      const cMin = Math.max(0, Math.floor((st.x + 8) / gridSize));
      const cMax = Math.min(gridCols - 1, Math.floor((st.x + st.w - 8) / gridSize));
      const rLow = Math.min(gridRows - 1, Math.floor((st.entryLowY - 8) / gridSize));
      const rMid = Math.floor(((st.entryLowY + st.entryHighY) * 0.5) / gridSize);
      const rHigh = Math.max(0, Math.floor((st.entryHighY + 8) / gridSize));
      for (let c = cMin; c <= cMax; c++) {
        for (let r = rHigh; r <= rLow; r++) {
          navWalk[st.floorLow][r * gridCols + c] = 1;
          navWalk[st.floorHigh][r * gridCols + c] = 1;
        }
        stairLinks.push({ fA: st.floorLow, idxA: rMid * gridCols + c, fB: st.floorHigh, idxB: rHigh * gridCols + c });
      }
    }

    bakeGroundLayers(currentMapId);
  }

  const qFloor = new Uint8Array(20000), qIdx = new Int16Array(20000);
  function rebuildFlowField(players) {
    for (let f = 0; f < 3; f++) navDist[f].fill(-1);
    let head = 0, tail = 0;
    for (const p of players) {
      if (p.dead || p.reconnecting) continue;
      const c = Math.max(0, Math.min(gridCols - 1, Math.floor(p.x / gridSize)));
      const r = Math.max(0, Math.min(gridRows - 1, Math.floor(p.y / gridSize)));
      const idx = r * gridCols + c;
      if (navDist[p.floor][idx] === -1) {
        navDist[p.floor][idx] = 0;
        qFloor[tail] = p.floor; qIdx[tail] = idx; tail++;
      }
    }
    while (head < tail && tail < 19980) {
      const f = qFloor[head], idx = qIdx[head]; head++;
      const d = navDist[f][idx], c = idx % gridCols, r = (idx / gridCols) | 0;
      for (let di = 0; di < 4; di++) {
        const nc = c + (di === 0 ? -1 : di === 1 ? 1 : 0), nr = r + (di === 2 ? -1 : di === 3 ? 1 : 0);
        if (nc < 0 || nc >= gridCols || nr < 0 || nr >= gridRows) continue;
        const ni = nr * gridCols + nc;
        if (navWalk[f][ni] && navDist[f][ni] === -1) { navDist[f][ni] = d + 1; qFloor[tail] = f; qIdx[tail] = ni; tail++; }
      }
      for (const lk of stairLinks) {
        if (lk.fA === f && lk.idxA === idx && navDist[lk.fB][lk.idxB] === -1) { navDist[lk.fB][lk.idxB] = d + 1; qFloor[tail] = lk.fB; qIdx[tail] = lk.idxB; tail++; }
        else if (lk.fB === f && lk.idxB === idx && navDist[lk.fA][lk.idxA] === -1) { navDist[lk.fA][lk.idxA] = d + 1; qFloor[tail] = lk.fA; qIdx[tail] = lk.idxA; tail++; }
      }
    }
  }

  function getFlowDir(x, y, floor, targetFloor) {
    if (targetFloor !== floor) {
      const wp = getStairEntranceWaypoint(x, y, floor, targetFloor);
      if (wp && wp.onStair) {
        const dx = wp.x - x, dy = wp.exitY - y, m = Math.hypot(dx, dy) || 1;
        return { dx: dx / m, dy: dy / m };
      }
    }
    const c = Math.max(0, Math.min(gridCols - 1, Math.floor(x / gridSize)));
    const r = Math.max(0, Math.min(gridRows - 1, Math.floor(y / gridSize)));
    const idx = r * gridCols + c;
    for (const lk of stairLinks) {
      if (lk.fA === floor && lk.idxA === idx && navDist[lk.fB][lk.idxB] >= 0 && (navDist[floor][idx] < 0 || navDist[lk.fB][lk.idxB] < navDist[floor][idx])) return { dx:0, dy:-1 };
      if (lk.fB === floor && lk.idxB === idx && navDist[lk.fA][lk.idxA] >= 0 && (navDist[floor][idx] < 0 || navDist[lk.fA][lk.idxA] < navDist[floor][idx])) return { dx:0, dy:1 };
    }
    let bestD = navDist[floor][idx]; if (bestD < 0) bestD = 9999;
    let bdx = 0, bdy = 0;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const nc = c + dc, nr = r + dr;
      if (nc < 0 || nc >= gridCols || nr < 0 || nr >= gridRows) continue;
      if (dc && dr && (!navWalk[floor][r * gridCols + nc] || !navWalk[floor][nr * gridCols + c])) continue;
      const nd = navDist[floor][nr * gridCols + nc];
      if (nd >= 0 && nd < bestD) { bestD = nd; bdx = (nc * gridSize + gridSize * 0.5) - x; bdy = (nr * gridSize + gridSize * 0.5) - y; }
    }
    const m = Math.hypot(bdx, bdy);
    return m > 0.01 ? { dx: bdx / m, dy: bdy / m } : null;
  }

  function circleRectPush(e, rx, ry, rw, rh, rad) {
    const cx = Math.max(rx, Math.min(e.x, rx + rw)), cy = Math.max(ry, Math.min(e.y, ry + rh));
    const dx = e.x - cx, dy = e.y - cy, d2 = dx * dx + dy * dy;
    if (d2 < rad * rad) {
      const d = Math.sqrt(d2) || 0.001;
      e.x += (dx / d) * (rad - d);
      e.y += (dy / d) * (rad - d);
      return true;
    }
    return false;
  }

  function resolveCollisions(e, rad, state) {
    let hit = false;
    const nearSt = isNearStair(e.x, e.y, e.floor);
    const isBig = !!(e._isBoss || e._isMech || rad >= 11);
    const wallRad = (isBig && nearSt) ? Math.min(rad, 8) : rad;

    e.x = Math.max(wallRad + 4, Math.min(worldW - wallRad - 4, e.x));
    e.y = Math.max(wallRad + 4, Math.min(worldH - wallRad - 4, e.y));
    if (currentMapId === 'bunker') {
      e.x = Math.max(52 + wallRad, Math.min(748 - wallRad, e.x));
      e.y = Math.max(52 + wallRad, Math.min(488 - wallRad, e.y));
    }
    for (const w of walls[e.floor] || []) {
      if (w.kind === 'bush') continue;
      if (circleRectPush(e, w.x, w.y, w.w, w.h, wallRad)) hit = true;
    }
    // Closed Steel Blast Doors block entities until destroyed
    if (state && state.blastDoors) {
      for (const d of state.blastDoors) {
        if (d.floor !== e.floor || d.hp <= 0) continue;
        // Allow players to pass slightly closer or block them too? Keep solid tactical shutter!
        if (!e.slots && circleRectPush(e, d.x, d.y, d.w, d.h, wallRad)) hit = true;
      }
    }
    if (state && state.barrels) {
      for (const br of state.barrels) {
        if (br.floor !== e.floor || br.dead || br.exploded) continue;
        const dx = e.x - br.x, dy = e.y - br.y, md = wallRad + 4.5, d2 = dx * dx + dy * dy;
        if (d2 > 0.001 && d2 < md * md) {
          const d = Math.sqrt(d2);
          e.x += (dx / d) * (md - d); e.y += (dy / d) * (md - d); hit = true;
        }
      }
    }
    const oc = getOverclockPos(currentMapId);
    if (e.floor === oc.floor) {
      const dx = e.x - oc.x, dy = e.y - oc.y, md = wallRad + 7, d2 = dx * dx + dy * dy;
      if (d2 > 0.001 && d2 < md * md) {
        const d = Math.sqrt(d2);
        e.x += (dx / d) * (md - d); e.y += (dy / d) * (md - d); hit = true;
      }
    }
    if (currentMapId === 'city' && e.floor > 0 && !isOnSlab(e.x, e.y, e.floor, 'city')) {
      if (e.floor === 1) {
        if (e.x >= CITY_SKYBRIDGE.x - 10 && e.x <= CITY_SKYBRIDGE.x + CITY_SKYBRIDGE.w + 10 && e.y >= CITY_SKYBRIDGE.y - 6 && e.y <= CITY_SKYBRIDGE.y + CITY_SKYBRIDGE.h + 6) {
          e.y = Math.max(CITY_SKYBRIDGE.y + 8, Math.min(CITY_SKYBRIDGE.y + CITY_SKYBRIDGE.h - 8, e.y));
        } else if (e.x >= CITY_OUTPOST_BLDG.x - 8) {
          e.x = Math.max(CITY_OUTPOST_BLDG.x + 12, Math.min(CITY_OUTPOST_BLDG.x + CITY_OUTPOST_BLDG.w - 12, e.x));
          e.y = Math.max(CITY_OUTPOST_BLDG.y + 12, Math.min(CITY_OUTPOST_BLDG.y + CITY_OUTPOST_BLDG.h - 12, e.y));
        } else {
          e.x = Math.max(CITY_MAIN_BLDG.x + 12, Math.min(CITY_MAIN_BLDG.x + CITY_MAIN_BLDG.w - 12, e.x));
          e.y = Math.max(CITY_MAIN_BLDG.y + 12, Math.min(CITY_MAIN_BLDG.y + CITY_MAIN_BLDG.h - 12, e.y));
        }
      } else {
        e.x = Math.max(CITY_MAIN_BLDG.x + 12, Math.min(CITY_MAIN_BLDG.x + CITY_MAIN_BLDG.w - 12, e.x));
        e.y = Math.max(CITY_MAIN_BLDG.y + 12, Math.min(CITY_MAIN_BLDG.y + CITY_MAIN_BLDG.h - 12, e.y));
      }
    } else if (currentMapId === 'outpost' && e.floor === 1) {
      e.x = Math.max(WATCHTOWER.x + 8, Math.min(WATCHTOWER.x + WATCHTOWER.w - 8, e.x));
      e.y = Math.max(WATCHTOWER.y + 8, Math.min(WATCHTOWER.y + WATCHTOWER.h - 8, e.y));
    }

    let onSt = false;
    for (const st of stairs) {
      if (e.floor !== st.floorLow && e.floor !== st.floorHigh) continue;
      if (e.x >= st.x && e.x <= st.x + st.w && e.y >= st.y - 6 && e.y <= st.y + st.h + 6) {
        onSt = true;
        const t = Math.max(0, Math.min(1, (st.entryLowY - e.y) / (st.entryLowY - st.entryHighY)));
        e.z = (st.floorLow + t) * C.FLOOR_HEIGHT;
        if (e.floor === st.floorLow && t > 0.56) e.floor = st.floorHigh;
        else if (e.floor === st.floorHigh && t < 0.44) e.floor = st.floorLow;
        break;
      }
    }
    if (!onSt) e.z = e.floor * C.FLOOR_HEIGHT;
    return hit;
  }

  function findSafeTeleportSpot(tx, ty, floor, rad, state) {
    const radii = [70, 52, 90, 36];
    const oc = getOverclockPos(currentMapId);
    for (const dist of radii) {
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2 + Math.random() * 0.25;
        const nx = tx + Math.cos(ang) * dist, ny = ty + Math.sin(ang) * dist;
        if (!isOnSlab(nx, ny, floor, currentMapId)) continue;
        if (nx < rad + 12 || nx > worldW - rad - 12 || ny < rad + 12 || ny > worldH - rad - 12) continue;
        let blocked = false;
        for (const w of walls[floor] || []) {
          if (w.kind === 'bush') continue;
          if (nx + rad > w.x && nx - rad < w.x + w.w && ny + rad > w.y && ny - rad < w.y + w.h) { blocked = true; break; }
        }
        if (blocked) continue;
        if (floor === oc.floor && Math.hypot(nx - oc.x, ny - oc.y) < rad + 14) continue;
        if (state && state.barrels && state.barrels.some(b => !b.dead && b.floor === floor && Math.hypot(nx - b.x, ny - b.y) < rad + 10)) continue;
        return { x: nx, y: ny };
      }
    }
    return { x: tx, y: ty };
  }

  function segRect(x1, y1, x2, y2, rx, ry, rw, rh) {
    let t0 = 0, t1 = 1;
    const dx = x2 - x1, dy = y2 - y1;
    const p = [-dx, dx, -dy, dy], q = [x1 - rx, rx + rw - x1, y1 - ry, ry + rh - y1];
    for (let i = 0; i < 4; i++) {
      if (p[i] === 0) { if (q[i] < 0) return false; }
      else {
        const r = q[i] / p[i];
        if (p[i] < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
        else { if (r < t0) return false; if (r < t1) t1 = r; }
      }
    }
    return t0 <= t1;
  }

  function isPassThroughWall(kind) {
    return kind === 'ledge' || kind === 'ledge_low' || kind === 'barrier' || kind === 'sandbag' || kind === 'fence' || kind === 'bush';
  }

  function hasLOS(x1, y1, x2, y2, f) {
    for (const w of walls[f] || []) {
      if (isPassThroughWall(w.kind)) continue;
      if (segRect(x1, y1, x2, y2, w.x, w.y, w.w, w.h)) return false;
    }
    return true;
  }

  load('city');

  DS.map = {
    get MAIN_BLDG() { return MAIN_BLDG; },
    get OUTPOST_BLDG() { return OUTPOST_BLDG; },
    get SKYBRIDGE() { return SKYBRIDGE; },
    CITY_MAIN_BLDG, CITY_OUTPOST_BLDG, CITY_SKYBRIDGE, CITY_ATRIUM_HOLE, WATCHTOWER,
    get width() { return worldW; },
    get height() { return worldH; },
    get walls() { return walls; },
    get stairs() { return stairs; },
    get groundCaches() { return groundCaches; },
    load, getOverclockPos, getSpawnBase, getMaxFloors,
    getBlastDoorDefs, getEmpDefs, getChopperDropSpots,
    isOnSlab, isPassThroughWall, isNearStair, getStairEntranceWaypoint,
    getZombieSpawns, getBarrelSpots,
    getCrateSpots, getDestructibleCrateSpots, getMapLamps,
    rebuildFlowField, getFlowDir, resolveCollisions, findSafeTeleportSpot, hasLOS
  };
})();