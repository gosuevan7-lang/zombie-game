(() => {
  'use strict';

  const DS = window.DS;
  const C = DS.CONST;

  const MAIN_BLDG = { x:180, y:55, w:380, h:170 };
  const OUTPOST_BLDG = { x:240, y:345, w:260, h:130 };
  const SKYBRIDGE = { x:350, y:222, w:38, h:126 };
  const WATCHTOWER = { x:320, y:190, w:160, h:120 };

  const CITY_STAIRS = [
    { id:'stairA', floorLow:0, floorHigh:1, x:196, y:80,  w:40, h:70, entryLowY:150, entryHighY:80 },
    { id:'stairB', floorLow:1, floorHigh:2, x:504, y:80,  w:40, h:70, entryLowY:150, entryHighY:80 },
    { id:'stairC', floorLow:0, floorHigh:1, x:446, y:370, w:40, h:70, entryLowY:440, entryHighY:370 }
  ];
  const TOWER_STAIRS = [
    { id:'stairW', floorLow:0, floorHigh:1, x:380, y:232, w:40, h:70, entryLowY:302, entryHighY:232 }
  ];

  let currentMapId = 'city';
  let stairs = CITY_STAIRS;
  const walls = [[], [], []];
  const groundCaches = [null, null, null];

  const navWalk = [
    new Uint8Array(C.GRID_COLS * C.GRID_ROWS),
    new Uint8Array(C.GRID_COLS * C.GRID_ROWS),
    new Uint8Array(C.GRID_COLS * C.GRID_ROWS)
  ];
  const navDist = [
    new Int16Array(C.GRID_COLS * C.GRID_ROWS),
    new Int16Array(C.GRID_COLS * C.GRID_ROWS),
    new Int16Array(C.GRID_COLS * C.GRID_ROWS)
  ];
  let stairLinks = [];

  function makeWall(x, y, w, h, floor, heightZ = 22, kind = 'concrete') {
    const segs = [];
    if (h > 18) {
      const steps = Math.ceil(h / 16);
      const sh = h / steps;
      for (let i = 0; i < steps; i++) {
        segs.push({ x, y: y + i * sh, w, h: sh, floor, heightZ, kind });
      }
    } else {
      segs.push({ x, y, w, h, floor, heightZ, kind });
    }
    return segs;
  }

  function getOverclockPos(mapId = currentMapId) {
    if (mapId === 'bunker') return { x:400, y:270, floor:0 };
    if (mapId === 'outpost') return { x:400, y:212, floor:0 };
    return { x:405, y:112, floor:0 };
  }

  function getSpawnBase(mapId = currentMapId) {
    if (mapId === 'bunker') return { x:400, y:302 };
    if (mapId === 'outpost') return { x:400, y:340 };
    return { x:370, y:285 };
  }

  function getMaxFloors(mapId = currentMapId) {
    return mapId === 'bunker' ? 1 : (mapId === 'outpost' ? 2 : 3);
  }

  function isOnSlab(x, y, f, mapId = currentMapId) {
    if (mapId === 'bunker') return f === 0 && x >= 52 && x <= 748 && y >= 52 && y <= 488;
    if (mapId === 'outpost') {
      if (f === 0) return true;
      return f === 1 && x >= WATCHTOWER.x && x <= WATCHTOWER.x + WATCHTOWER.w && y >= WATCHTOWER.y && y <= WATCHTOWER.y + WATCHTOWER.h;
    }
    if (f === 0) return true;
    const inM = x >= MAIN_BLDG.x && x <= MAIN_BLDG.x + MAIN_BLDG.w && y >= MAIN_BLDG.y && y <= MAIN_BLDG.y + MAIN_BLDG.h;
    if (f === 2) return inM;
    return inM
      || (x >= OUTPOST_BLDG.x && x <= OUTPOST_BLDG.x + OUTPOST_BLDG.w && y >= OUTPOST_BLDG.y && y <= OUTPOST_BLDG.y + OUTPOST_BLDG.h)
      || (x >= SKYBRIDGE.x && x <= SKYBRIDGE.x + SKYBRIDGE.w && y >= SKYBRIDGE.y && y <= SKYBRIDGE.y + SKYBRIDGE.h);
  }

  function getZombieSpawns(mapId = currentMapId) {
    if (mapId === 'bunker') return [{x:84,y:92},{x:716,y:92},{x:84,y:448},{x:716,y:448},{x:400,y:78},{x:400,y:462}];
    if (mapId === 'outpost') return [{x:44,y:270},{x:756,y:270},{x:400,y:36},{x:400,y:504},{x:120,y:48},{x:680,y:492}];
    return [{x:36,y:275},{x:36,y:380},{x:760,y:265},{x:760,y:395},{x:145,y:505},{x:615,y:505},{x:55,y:95},{x:740,y:95}];
  }

  function getBarrelSpots(mapId = currentMapId) {
    if (mapId === 'bunker') return [{x:255,y:215,floor:0},{x:545,y:215,floor:0},{x:255,y:325,floor:0},{x:545,y:325,floor:0},{x:400,y:105,floor:0},{x:400,y:435,floor:0}];
    if (mapId === 'outpost') return [{x:152,y:255,floor:0},{x:648,y:285,floor:0},{x:372,y:105,floor:0},{x:428,y:435,floor:0},{x:275,y:390,floor:0},{x:525,y:150,floor:0}];
    return [{x:168,y:245,floor:0},{x:318,y:288,floor:0},{x:458,y:262,floor:0},{x:560,y:250,floor:0},{x:120,y:315,floor:0},{x:635,y:235,floor:0},{x:356,y:330,floor:0},{x:405,y:175,floor:0}];
  }

  function getCrateSpots(mapId = currentMapId) {
    if (mapId === 'bunker') return [{x:400,y:215,floor:0},{x:210,y:270,floor:0},{x:590,y:270,floor:0},{x:400,y:95,floor:0},{x:400,y:445,floor:0},{x:115,y:105,floor:0},{x:685,y:105,floor:0}];
    if (mapId === 'outpost') return [{x:400,y:215,floor:1},{x:345,y:255,floor:1},{x:230,y:270,floor:0},{x:570,y:270,floor:0},{x:400,y:140,floor:0},{x:400,y:400,floor:0}];
    return [{x:370,y:285,floor:1},{x:356,y:115,floor:2},{x:345,y:410,floor:1},{x:365,y:292,floor:0},{x:105,y:225,floor:0},{x:655,y:245,floor:0},{x:290,y:165,floor:1},{x:370,y:390,floor:0}];
  }

  function getDestructibleCrateSpots(mapId = currentMapId) {
    if (mapId === 'bunker') return [{x:104,y:160,floor:0},{x:696,y:160,floor:0},{x:104,y:380,floor:0},{x:696,y:380,floor:0},{x:330,y:126,floor:0},{x:470,y:414,floor:0}];
    if (mapId === 'outpost') return [{x:282,y:210,floor:0},{x:518,y:330,floor:0},{x:265,y:415,floor:0},{x:535,y:125,floor:0},{x:345,y:135,floor:0},{x:455,y:405,floor:0}];
    return [{x:210,y:298,floor:0},{x:515,y:252,floor:0},{x:330,y:185,floor:0},{x:420,y:415,floor:0},{x:265,y:130,floor:1},{x:470,y:135,floor:2}];
  }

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
      { x:185, y:220, floor:0, color:'rgba(255,195,105,0.18)', rad:42, phase:0.5, speed:6.0 },
      { x:545, y:220, floor:0, color:'rgba(255,195,105,0.18)', rad:42, phase:2.1, speed:7.5 },
      { x:245, y:348, floor:0, color:'rgba(145,205,255,0.16)', rad:38, phase:3.8, speed:8.8 }
    ];
  }

  function isNearStair(x, y, floor) {
    for (const st of stairs) {
      if (floor !== st.floorLow && floor !== st.floorHigh) continue;
      if (x >= st.x - 14 && x <= st.x + st.w + 14 && y >= st.y - 18 && y <= st.y + st.h + 18) return st;
    }
    return null;
  }

  // Returns the exact entrance waypoint & centerline exit for the nearest connecting staircase
  function getStairEntranceWaypoint(zx, zy, zFloor, tFloor) {
    if (zFloor === tFloor || stairs.length === 0) return null;
    const goingUp = zFloor < tFloor;
    let best = null, bestD = 99999;

    for (const st of stairs) {
      if (goingUp && st.floorLow !== zFloor) continue;
      if (!goingUp && st.floorHigh !== zFloor) continue;
      const cx = st.x + st.w * 0.5;
      const entryY = goingUp ? st.entryLowY + 8 : st.entryHighY - 8;
      const d = Math.hypot(cx - zx, entryY - zy);
      if (d < bestD) { bestD = d; best = { st, cx, entryY }; }
    }
    if (!best) return null;
    const { st, cx, entryY } = best;
    const onStair = zx >= st.x - 4 && zx <= st.x + st.w + 4 && zy >= st.y - 10 && zy <= st.y + st.h + 10;
    const exitY = goingUp ? st.entryHighY - 14 : st.entryLowY + 14;
    return { stair: st, x: cx, y: entryY, exitY, onStair, dist: bestD };
  }

  function bakeGroundLayers(mapId) {
    const bw = C.WORLD_W;
    const bh = Math.ceil(C.WORLD_H * C.Y_SQUASH);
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
          g.fillStyle = 'rgba(56, 210, 255, 0.24)';
          g.fillRect(156, Math.round(269 * C.Y_SQUASH), 488, 2);
          g.fillRect(399, Math.round(92 * C.Y_SQUASH), 2, Math.round(356 * C.Y_SQUASH));
          g.fillStyle = '#1a1e26';
          for (const [gx, gy] of [[215,254],[545,254],[380,108],[380,418]]) {
            const ry = Math.round(gy * C.Y_SQUASH);
            g.fillRect(gx, ry, 40, 22);
            g.fillStyle = '#2e3643';
            for (let sx = gx + 3; sx < gx + 39; sx += 4) g.fillRect(sx, ry + 2, 2, 18);
            g.fillStyle = '#1a1e26';
          }
          g.fillStyle = 'rgba(229,169,60,0.48)';
          g.fillRect(368, Math.round(175 * C.Y_SQUASH), 64, 3);
          g.fillRect(368, Math.round(362 * C.Y_SQUASH), 64, 3);
          g.fillRect(300, Math.round(238 * C.Y_SQUASH), 3, Math.round(64 * C.Y_SQUASH));
          g.fillRect(497, Math.round(238 * C.Y_SQUASH), 3, Math.round(64 * C.Y_SQUASH));
        } else if (mapId === 'outpost') {
          g.fillStyle = '#2b3d24'; g.fillRect(0, 0, bw, bh);
          for (let i = 0; i < 720; i++) {
            const gx = (i * 197 + 13) % bw;
            const gy = (i * 113 + 29) % bh;
            g.fillStyle = i % 3 === 0 ? '#354b2c' : i % 3 === 1 ? '#22321c' : '#3f5732';
            g.fillRect(gx, gy, i % 4 === 0 ? 6 : 3, 2);
          }
          g.fillStyle = '#574b38';
          g.fillRect(50, Math.round(250 * C.Y_SQUASH), 700, Math.round(40 * C.Y_SQUASH));
          g.fillRect(380, Math.round(44 * C.Y_SQUASH), 40, Math.round(452 * C.Y_SQUASH));
          g.fillStyle = '#3f3526';
          g.fillRect(60, Math.round(258 * C.Y_SQUASH), 680, 2);
          g.fillRect(60, Math.round(280 * C.Y_SQUASH), 680, 2);
          for (let i = 0; i < 110; i++) {
            g.fillRect((i * 89) % 660 + 70, Math.round((254 + (i * 17) % 32) * C.Y_SQUASH), 3, 2);
          }
          g.fillStyle = '#393f4a';
          g.fillRect(WATCHTOWER.x, Math.round(WATCHTOWER.y * C.Y_SQUASH), WATCHTOWER.w, Math.round(WATCHTOWER.h * C.Y_SQUASH));
          g.fillStyle = '#2b303a';
          for (let gx = WATCHTOWER.x + 20; gx < WATCHTOWER.x + WATCHTOWER.w; gx += 20) {
            g.fillRect(gx, Math.round(WATCHTOWER.y * C.Y_SQUASH), 1, Math.round(WATCHTOWER.h * C.Y_SQUASH));
          }
          g.fillStyle = 'rgba(229,169,60,0.40)';
          g.fillRect(WATCHTOWER.x, Math.round(WATCHTOWER.y * C.Y_SQUASH), WATCHTOWER.w, 2);
          g.fillRect(WATCHTOWER.x, Math.round((WATCHTOWER.y + WATCHTOWER.h) * C.Y_SQUASH) - 2, WATCHTOWER.w, 2);
        } else {
          g.fillStyle = '#232830'; g.fillRect(0, 0, bw, bh);
          g.fillStyle = '#3d424d';
          g.fillRect(150, Math.round(40 * C.Y_SQUASH), 440, Math.round(202 * C.Y_SQUASH));
          g.fillRect(220, Math.round(330 * C.Y_SQUASH), 300, Math.round(165 * C.Y_SQUASH));
          g.fillStyle = '#1b1e25';
          g.fillRect(0, Math.round(240 * C.Y_SQUASH), bw, Math.round(92 * C.Y_SQUASH));
          g.fillStyle = '#525967';
          g.fillRect(150, Math.round(238 * C.Y_SQUASH), 440, 2);
          g.fillRect(220, Math.round(330 * C.Y_SQUASH), 300, 2);
          g.fillStyle = 'rgba(8,10,14,0.38)';
          g.fillRect(SKYBRIDGE.x, Math.round((SKYBRIDGE.y + 4) * C.Y_SQUASH), SKYBRIDGE.w, Math.round((SKYBRIDGE.h - 8) * C.Y_SQUASH));
          g.fillStyle = '#b58d38';
          for (let x = 20; x < bw; x += 48) g.fillRect(x, Math.round(286 * C.Y_SQUASH), 22, 2);
          g.fillStyle = '#12151a';
          for (const [cx, cy] of [[110,275],[290,310],[470,260],[630,295],[80,190],[690,150]]) {
            g.fillRect(cx, Math.round(cy * C.Y_SQUASH), 12, 1);
            g.fillRect(cx + 8, Math.round(cy * C.Y_SQUASH) + 1, 7, 1);
          }
          g.fillStyle = '#323742';
          g.fillRect(MAIN_BLDG.x, Math.round(MAIN_BLDG.y * C.Y_SQUASH), MAIN_BLDG.w, Math.round(MAIN_BLDG.h * C.Y_SQUASH));
          g.fillStyle = '#292e38';
          for (let gx = MAIN_BLDG.x + 24; gx < MAIN_BLDG.x + MAIN_BLDG.w; gx += 24) {
            g.fillRect(gx, Math.round(MAIN_BLDG.y * C.Y_SQUASH), 1, Math.round(MAIN_BLDG.h * C.Y_SQUASH));
          }
          g.fillStyle = '#2d3542';
          g.fillRect(OUTPOST_BLDG.x, Math.round(OUTPOST_BLDG.y * C.Y_SQUASH), OUTPOST_BLDG.w, Math.round(OUTPOST_BLDG.h * C.Y_SQUASH));
        }
      } else if (mapId === 'outpost' && f === 1) {
        g.fillStyle = '#4c463c';
        g.fillRect(WATCHTOWER.x, Math.round(WATCHTOWER.y * C.Y_SQUASH), WATCHTOWER.w, Math.round(WATCHTOWER.h * C.Y_SQUASH));
        g.fillStyle = '#3a352d';
        for (let y = WATCHTOWER.y + 8; y < WATCHTOWER.y + WATCHTOWER.h; y += 8) {
          g.fillRect(WATCHTOWER.x, Math.round(y * C.Y_SQUASH), WATCHTOWER.w, 1);
        }
        const st = TOWER_STAIRS[0];
        g.clearRect(st.x, Math.round(st.y * C.Y_SQUASH), st.w, Math.round(st.h * C.Y_SQUASH));
      } else if (mapId === 'city') {
        g.fillStyle = f === 1 ? '#444b59' : '#4e5666';
        g.fillRect(MAIN_BLDG.x, Math.round(MAIN_BLDG.y * C.Y_SQUASH), MAIN_BLDG.w, Math.round(MAIN_BLDG.h * C.Y_SQUASH));
        const stM = f === 1 ? CITY_STAIRS[0] : CITY_STAIRS[1];
        g.clearRect(stM.x, Math.round(stM.y * C.Y_SQUASH), stM.w, Math.round(stM.h * C.Y_SQUASH));
        if (f === 1) {
          g.fillStyle = '#535b6b';
          g.fillRect(SKYBRIDGE.x, Math.round(SKYBRIDGE.y * C.Y_SQUASH), SKYBRIDGE.w, Math.round(SKYBRIDGE.h * C.Y_SQUASH));
          g.fillStyle = '#3c4350';
          for (let yy = SKYBRIDGE.y + 12; yy < SKYBRIDGE.y + SKYBRIDGE.h; yy += 14) {
            g.fillRect(SKYBRIDGE.x, Math.round(yy * C.Y_SQUASH), SKYBRIDGE.w, 1);
          }
          g.fillStyle = '#404a5c';
          g.fillRect(OUTPOST_BLDG.x, Math.round(OUTPOST_BLDG.y * C.Y_SQUASH), OUTPOST_BLDG.w, Math.round(OUTPOST_BLDG.h * C.Y_SQUASH));
          const stO = CITY_STAIRS[2];
          g.clearRect(stO.x, Math.round(stO.y * C.Y_SQUASH), stO.w, Math.round(stO.h * C.Y_SQUASH));
        }
      }
      groundCaches[f] = cv;
    }
  }

  function load(mapId) {
    currentMapId = mapId || 'city';
    walls[0] = []; walls[1] = []; walls[2] = []; stairLinks = [];

    if (currentMapId === 'bunker') {
      stairs = [];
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
        ...makeWall(378,125,44,10,0,9,'barrier'), ...makeWall(378,405,44,10,0,9,'barrier'),
        ...makeWall(215,140,42,10,0,9,'barrier'), ...makeWall(543,140,42,10,0,9,'barrier'),
        ...makeWall(215,390,42,10,0,9,'barrier'), ...makeWall(543,390,42,10,0,9,'barrier')
      );
    } else if (currentMapId === 'outpost') {
      stairs = TOWER_STAIRS;
      walls[0].push(
        ...makeWall(110,80,255,6,0,14,'fence'), ...makeWall(435,80,255,6,0,14,'fence'),
        ...makeWall(110,454,255,6,0,14,'fence'), ...makeWall(435,454,255,6,0,14,'fence'),
        ...makeWall(110,86,6,144,0,14,'fence'), ...makeWall(110,310,6,144,0,14,'fence'),
        ...makeWall(684,86,6,144,0,14,'fence'), ...makeWall(684,310,6,144,0,14,'fence'),
        ...makeWall(178,150,56,24,0,16,'apc_wreck'),
        ...makeWall(545,355,58,22,0,16,'mil_truck'),
        ...makeWall(210,375,44,18,0,13,'car_burned'),
        ...makeWall(215,318,44,10,0,9,'sandbag'), ...makeWall(540,210,44,10,0,9,'sandbag'),
        ...makeWall(66,130,22,16,0,8,'bush'), ...makeWall(70,400,24,18,0,8,'bush'),
        ...makeWall(710,120,24,18,0,8,'bush'), ...makeWall(708,392,22,16,0,8,'bush'),
        ...makeWall(150,468,26,14,0,8,'bush'), ...makeWall(620,58,26,14,0,8,'bush'),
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
      stairs = CITY_STAIRS;
      walls[0].push(
        ...makeWall(128,268,46,20,0,14,'car_police'), ...makeWall(575,290,46,20,0,14,'car_burned'),
        ...makeWall(262,264,42,10,0,9,'sandbag'), ...makeWall(432,304,42,10,0,9,'sandbag'),
        ...makeWall(78,175,44,10,0,9,'barrier'), ...makeWall(78,355,12,42,0,9,'sandbag'),
        ...makeWall(675,170,44,10,0,9,'barrier'), ...makeWall(690,355,12,42,0,9,'sandbag'),
        ...makeWall(102,95,22,18,0,10,'rubble'), ...makeWall(650,95,24,18,0,10,'rubble'),
        ...makeWall(180,55,380,10,0,24,'concrete'), ...makeWall(180,65,10,160,0,24,'concrete'),
        ...makeWall(550,65,10,78,0,24,'concrete'), ...makeWall(550,192,10,33,0,24,'concrete'),
        ...makeWall(190,215,16,10,0,24,'concrete'), ...makeWall(246,215,79,10,0,24,'concrete'), ...makeWall(405,215,145,10,0,24,'concrete'),
        ...makeWall(360,65,12,58,0,24,'concrete'), ...makeWall(295,128,16,14,0,24,'pillar'), ...makeWall(435,128,16,14,0,24,'pillar'),
        ...makeWall(236,74,10,78,0,24,'concrete'), ...makeWall(190,70,46,10,0,24,'concrete'),
        ...makeWall(240,345,85,10,0,24,'concrete'), ...makeWall(395,345,105,10,0,24,'concrete'),
        ...makeWall(240,355,10,35,0,24,'concrete'), ...makeWall(240,430,10,45,0,24,'concrete'),
        ...makeWall(490,355,10,35,0,24,'concrete'), ...makeWall(490,430,10,45,0,24,'concrete'), ...makeWall(250,465,240,10,0,24,'concrete'),
        ...makeWall(310,405,42,12,0,11,'crate'), ...makeWall(436,362,10,80,0,24,'concrete'), ...makeWall(446,360,44,10,0,24,'concrete')
      );
      walls[1].push(
        ...makeWall(180,55,380,10,1,24,'concrete'), ...makeWall(180,65,10,160,1,24,'concrete'), ...makeWall(550,65,10,160,1,24,'concrete'),
        ...makeWall(190,217,75,8,1,8,'ledge'), ...makeWall(265,219,85,6,1,5,'ledge_low'), ...makeWall(388,219,85,6,1,5,'ledge_low'), ...makeWall(473,217,77,8,1,8,'ledge'),
        ...makeWall(358,65,12,48,1,24,'concrete'), ...makeWall(358,155,12,45,1,24,'concrete'), ...makeWall(290,160,28,12,1,9,'sandbag'), ...makeWall(420,100,22,14,1,11,'crate'),
        ...makeWall(236,80,10,72,1,10,'ledge'), ...makeWall(190,150,56,8,1,10,'ledge'),
        ...makeWall(494,70,10,82,1,24,'concrete'), ...makeWall(504,70,46,10,1,24,'concrete'),
        ...makeWall(346,225,4,120,1,5,'ledge_low'), ...makeWall(388,225,4,120,1,5,'ledge_low'),
        ...makeWall(240,345,55,8,1,8,'ledge'), ...makeWall(295,345,55,6,1,5,'ledge_low'), ...makeWall(388,345,56,6,1,5,'ledge_low'), ...makeWall(444,345,56,8,1,8,'ledge'),
        ...makeWall(240,353,8,122,1,10,'ledge'), ...makeWall(492,353,8,122,1,10,'ledge'), ...makeWall(248,467,244,8,1,9,'ledge'),
        ...makeWall(300,405,40,10,1,9,'sandbag'), ...makeWall(436,370,10,72,1,10,'ledge'), ...makeWall(436,440,56,8,1,10,'ledge')
      );
      walls[2].push(
        ...makeWall(180,55,200,10,2,14,'concrete'), ...makeWall(380,55,180,8,2,8,'ledge'), ...makeWall(180,65,10,160,2,12,'ledge'), ...makeWall(550,65,10,160,2,9,'ledge'),
        ...makeWall(190,217,130,8,2,7,'ledge'), ...makeWall(320,219,110,6,2,5,'ledge_low'), ...makeWall(430,217,120,8,2,7,'ledge'),
        ...makeWall(250,78,26,20,2,14,'ac_unit'), ...makeWall(290,162,46,10,2,9,'sandbag'), ...makeWall(405,118,44,10,2,9,'sandbag'), ...makeWall(360,135,12,52,2,15,'concrete'),
        ...makeWall(494,80,10,72,2,10,'ledge'), ...makeWall(494,150,56,8,2,10,'ledge')
      );
    }

    const maxF = getMaxFloors(currentMapId);
    for (let f = 0; f < 3; f++) {
      navWalk[f].fill(0);
      if (f >= maxF) continue;
      for (let r = 0; r < C.GRID_ROWS; r++) {
        const cy = r * C.GRID_SIZE + C.GRID_SIZE * 0.5;
        for (let c = 0; c < C.GRID_COLS; c++) {
          const cx = c * C.GRID_SIZE + C.GRID_SIZE * 0.5;
          let ok = cx > 8 && cx < C.WORLD_W - 8 && cy > 8 && cy < C.WORLD_H - 8 && isOnSlab(cx, cy, f, currentMapId);
          if (ok) {
            for (const w of walls[f]) {
              if (w.kind === 'bush') continue;
              if (cx + 3 > w.x && cx - 3 < w.x + w.w && cy + 3 > w.y && cy - 3 < w.y + w.h) { ok = false; break; }
            }
          }
          navWalk[f][r * C.GRID_COLS + c] = ok ? 1 : 0;
        }
      }
    }
    for (const st of stairs) {
      const cMin = Math.floor((st.x + 6) / C.GRID_SIZE), cMax = Math.floor((st.x + st.w - 6) / C.GRID_SIZE);
      const rLow = Math.floor((st.entryLowY - 12) / C.GRID_SIZE);
      const rMid = Math.floor(((st.entryLowY + st.entryHighY) * 0.5) / C.GRID_SIZE);
      const rHigh = Math.floor((st.entryHighY + 10) / C.GRID_SIZE);
      for (let c = cMin; c <= cMax; c++) {
        for (let r = rHigh; r <= rLow; r++) {
          navWalk[st.floorLow][r * C.GRID_COLS + c] = 1;
          navWalk[st.floorHigh][r * C.GRID_COLS + c] = 1;
        }
        stairLinks.push({ fA: st.floorLow, idxA: rMid * C.GRID_COLS + c, fB: st.floorHigh, idxB: rHigh * C.GRID_COLS + c });
      }
    }

    bakeGroundLayers(currentMapId);
  }

  const qFloor = new Uint8Array(12000), qIdx = new Int16Array(12000);
  function rebuildFlowField(players) {
    for (let f = 0; f < 3; f++) navDist[f].fill(-1);
    let head = 0, tail = 0;
    for (const p of players) {
      if (p.dead || p.reconnecting) continue;
      const c = Math.max(0, Math.min(C.GRID_COLS - 1, Math.floor(p.x / C.GRID_SIZE)));
      const r = Math.max(0, Math.min(C.GRID_ROWS - 1, Math.floor(p.y / C.GRID_SIZE)));
      const idx = r * C.GRID_COLS + c;
      if (navDist[p.floor][idx] === -1) {
        navDist[p.floor][idx] = 0;
        qFloor[tail] = p.floor; qIdx[tail] = idx; tail++;
      }
    }
    while (head < tail) {
      const f = qFloor[head], idx = qIdx[head]; head++;
      const d = navDist[f][idx], c = idx % C.GRID_COLS, r = (idx / C.GRID_COLS) | 0;
      for (let di = 0; di < 4; di++) {
        const nc = c + (di === 0 ? -1 : di === 1 ? 1 : 0), nr = r + (di === 2 ? -1 : di === 3 ? 1 : 0);
        if (nc < 0 || nc >= C.GRID_COLS || nr < 0 || nr >= C.GRID_ROWS) continue;
        const ni = nr * C.GRID_COLS + nc;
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
    const c = Math.max(0, Math.min(C.GRID_COLS - 1, Math.floor(x / C.GRID_SIZE)));
    const r = Math.max(0, Math.min(C.GRID_ROWS - 1, Math.floor(y / C.GRID_SIZE)));
    const idx = r * C.GRID_COLS + c;
    for (const lk of stairLinks) {
      if (lk.fA === floor && lk.idxA === idx && navDist[lk.fB][lk.idxB] >= 0 && (navDist[floor][idx] < 0 || navDist[lk.fB][lk.idxB] < navDist[floor][idx])) return { dx:0, dy:-1 };
      if (lk.fB === floor && lk.idxB === idx && navDist[lk.fA][lk.idxA] >= 0 && (navDist[floor][idx] < 0 || navDist[lk.fA][lk.idxA] < navDist[floor][idx])) return { dx:0, dy:1 };
    }
    let bestD = navDist[floor][idx]; if (bestD < 0) bestD = 9999;
    let bdx = 0, bdy = 0;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const nc = c + dc, nr = r + dr;
      if (nc < 0 || nc >= C.GRID_COLS || nr < 0 || nr >= C.GRID_ROWS) continue;
      if (dc && dr && (!navWalk[floor][r * C.GRID_COLS + nc] || !navWalk[floor][nr * C.GRID_COLS + c])) continue;
      const nd = navDist[floor][nr * C.GRID_COLS + nc];
      if (nd >= 0 && nd < bestD) { bestD = nd; bdx = (nc * C.GRID_SIZE + C.GRID_SIZE * 0.5) - x; bdy = (nr * C.GRID_SIZE + C.GRID_SIZE * 0.5) - y; }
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
    // Boss Stair Clearance: shrink effective wall-collision radius specifically inside/entering stair zones
    const nearSt = isNearStair(e.x, e.y, e.floor);
    const isBossLike = !!(e._isBoss || rad >= 11);
    const wallRad = (isBossLike && nearSt) ? Math.min(rad, 5.5) : rad;

    e.x = Math.max(wallRad + 4, Math.min(C.WORLD_W - wallRad - 4, e.x));
    e.y = Math.max(wallRad + 4, Math.min(C.WORLD_H - wallRad - 4, e.y));
    if (currentMapId === 'bunker') {
      e.x = Math.max(52 + wallRad, Math.min(748 - wallRad, e.x));
      e.y = Math.max(52 + wallRad, Math.min(488 - wallRad, e.y));
    }
    for (const w of walls[e.floor] || []) {
      if (w.kind === 'bush') continue;
      if (circleRectPush(e, w.x, w.y, w.w, w.h, wallRad)) hit = true;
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
    if (state && state.destructibleCrates && !e._crushCrates) {
      for (const dc of state.destructibleCrates) {
        if (dc.floor !== e.floor || dc.hp <= 0) continue;
        if (circleRectPush(e, dc.x - 6, dc.y - 5, 12, 10, wallRad)) hit = true;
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
      if (e.floor === 1 && e.y > 224 && e.y < 346) {
        e.x = Math.max(SKYBRIDGE.x + 5, Math.min(SKYBRIDGE.x + SKYBRIDGE.w - 5, e.x));
      } else if (e.floor === 1 && e.y >= OUTPOST_BLDG.y - 6) {
        e.x = Math.max(OUTPOST_BLDG.x + 10, Math.min(OUTPOST_BLDG.x + OUTPOST_BLDG.w - 10, e.x));
        e.y = Math.max(OUTPOST_BLDG.y + 10, Math.min(OUTPOST_BLDG.y + OUTPOST_BLDG.h - 10, e.y));
      } else if (e.y < MAIN_BLDG.y + MAIN_BLDG.h + 6) {
        e.x = Math.max(MAIN_BLDG.x + 10, Math.min(MAIN_BLDG.x + MAIN_BLDG.w - 10, e.x));
        e.y = Math.max(MAIN_BLDG.y + 10, Math.min(MAIN_BLDG.y + MAIN_BLDG.h - 10, e.y));
      }
    } else if (currentMapId === 'outpost' && e.floor === 1) {
      e.x = Math.max(WATCHTOWER.x + 8, Math.min(WATCHTOWER.x + WATCHTOWER.w - 8, e.x));
      e.y = Math.max(WATCHTOWER.y + 8, Math.min(WATCHTOWER.y + WATCHTOWER.h - 8, e.y));
    }

    let onSt = false;
    for (const st of stairs) {
      if (e.floor !== st.floorLow && e.floor !== st.floorHigh) continue;
      if (e.x >= st.x && e.x <= st.x + st.w && e.y >= st.y - 4 && e.y <= st.y + st.h + 4) {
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
    const radii = [56, 42, 72, 28];
    const oc = getOverclockPos(currentMapId);
    for (const dist of radii) {
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2 + Math.random() * 0.25;
        const nx = tx + Math.cos(ang) * dist;
        const ny = ty + Math.sin(ang) * dist;
        if (!isOnSlab(nx, ny, floor, currentMapId)) continue;
        if (nx < rad + 10 || nx > C.WORLD_W - rad - 10 || ny < rad + 10 || ny > C.WORLD_H - rad - 10) continue;
        let blocked = false;
        for (const w of walls[floor] || []) {
          if (w.kind === 'bush') continue;
          if (nx + rad > w.x && nx - rad < w.x + w.w && ny + rad > w.y && ny - rad < w.y + w.h) { blocked = true; break; }
        }
        if (blocked) continue;
        if (floor === oc.floor && Math.hypot(nx - oc.x, ny - oc.y) < rad + 10) continue;
        if (state && state.barrels && state.barrels.some(b => !b.dead && b.floor === floor && Math.hypot(nx - b.x, ny - b.y) < rad + 8)) continue;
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
    MAIN_BLDG, OUTPOST_BLDG, SKYBRIDGE, WATCHTOWER,
    get walls() { return walls; },
    get stairs() { return stairs; },
    get groundCaches() { return groundCaches; },
    load, getOverclockPos, getSpawnBase, getMaxFloors,
    isOnSlab, isPassThroughWall, isNearStair, getStairEntranceWaypoint,
    getZombieSpawns, getBarrelSpots,
    getCrateSpots, getDestructibleCrateSpots, getMapLamps,
    rebuildFlowField, getFlowDir, resolveCollisions, findSafeTeleportSpot, hasLOS
  };
})();