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
    if (mapId === 'bunker') return { x:400, y:295 };
    if (mapId === 'outpost') return { x:400, y:340 };
    return { x:370, y:285 };
  }

  function getMaxFloors(mapId = currentMapId) {
    return mapId === 'bunker' ? 1 : (mapId === 'outpost' ? 2 : 3);
  }

  function isOnSlab(x, y, f, mapId = currentMapId) {
    if (mapId === 'bunker') return f === 0 && x >= 40 && x <= 760 && y >= 40 && y <= 500;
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
    if (mapId === 'bunker') return [{x:78,y:85},{x:722,y:85},{x:78,y:455},{x:722,y:455},{x:400,y:72},{x:400,y:468}];
    if (mapId === 'outpost') return [{x:42,y:270},{x:758,y:270},{x:400,y:34},{x:400,y:506},{x:120,y:52},{x:680,y:488}];
    return [{x:36,y:275},{x:36,y:380},{x:760,y:265},{x:760,y:395},{x:145,y:505},{x:615,y:505},{x:55,y:95},{x:740,y:95}];
  }

  function getBarrelSpots(mapId = currentMapId) {
    if (mapId === 'bunker') return [{x:255,y:215,floor:0},{x:545,y:215,floor:0},{x:255,y:325,floor:0},{x:545,y:325,floor:0},{x:400,y:105,floor:0},{x:400,y:435,floor:0}];
    if (mapId === 'outpost') return [{x:148,y:255,floor:0},{x:652,y:285,floor:0},{x:372,y:105,floor:0},{x:428,y:435,floor:0},{x:275,y:385,floor:0},{x:525,y:155,floor:0}];
    return [{x:168,y:245,floor:0},{x:318,y:288,floor:0},{x:458,y:262,floor:0},{x:560,y:250,floor:0},{x:120,y:315,floor:0},{x:635,y:235,floor:0},{x:356,y:330,floor:0},{x:405,y:175,floor:0}];
  }

  function getCrateSpots(mapId = currentMapId) {
    if (mapId === 'bunker') return [{x:400,y:215,floor:0},{x:210,y:270,floor:0},{x:590,y:270,floor:0},{x:400,y:95,floor:0},{x:400,y:445,floor:0},{x:115,y:105,floor:0},{x:685,y:105,floor:0}];
    if (mapId === 'outpost') return [{x:400,y:215,floor:1},{x:345,y:255,floor:1},{x:230,y:270,floor:0},{x:570,y:270,floor:0},{x:400,y:140,floor:0},{x:400,y:400,floor:0}];
    return [{x:370,y:285,floor:1},{x:356,y:115,floor:2},{x:345,y:410,floor:1},{x:365,y:292,floor:0},{x:105,y:225,floor:0},{x:655,y:245,floor:0},{x:290,y:165,floor:1},{x:370,y:390,floor:0}];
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
          // Caution stripes around central hub entrances
          g.fillStyle = 'rgba(229,169,60,0.45)';
          g.fillRect(374, Math.round(175 * C.Y_SQUASH), 52, 3);
          g.fillRect(374, Math.round(362 * C.Y_SQUASH), 52, 3);
        } else if (mapId === 'outpost') {
          // Wild overgrown pixel grass field + dirt patrol tracks
          g.fillStyle = '#2b3d24'; g.fillRect(0, 0, bw, bh);
          // Procedural mottled grass patches
          for (let i = 0; i < 650; i++) {
            const gx = (i * 197 + 13) % bw;
            const gy = (i * 113 + 29) % bh;
            g.fillStyle = i % 3 === 0 ? '#354b2c' : i % 3 === 1 ? '#22321c' : '#3f5732';
            g.fillRect(gx, gy, i % 4 === 0 ? 6 : 3, 2);
          }
          // Dirt cross-paths toward the central watchtower
          g.fillStyle = '#574b38';
          g.fillRect(60, Math.round(252 * C.Y_SQUASH), 680, Math.round(36 * C.Y_SQUASH));
          g.fillRect(382, Math.round(52 * C.Y_SQUASH), 36, Math.round(436 * C.Y_SQUASH));
          g.fillStyle = '#473c2c';
          for (let i = 0; i < 90; i++) {
            g.fillRect((i * 89) % 660 + 70, Math.round((256 + (i * 17) % 28) * C.Y_SQUASH), 3, 2);
          }
          // Watchtower concrete foundation pad
          g.fillStyle = '#393f4a';
          g.fillRect(WATCHTOWER.x, Math.round(WATCHTOWER.y * C.Y_SQUASH), WATCHTOWER.w, Math.round(WATCHTOWER.h * C.Y_SQUASH));
          g.fillStyle = '#2b303a';
          for (let gx = WATCHTOWER.x + 20; gx < WATCHTOWER.x + WATCHTOWER.w; gx += 20) {
            g.fillRect(gx, Math.round(WATCHTOWER.y * C.Y_SQUASH), 1, Math.round(WATCHTOWER.h * C.Y_SQUASH));
          }
        } else {
          // Ruined City 3F ground canvas
          g.fillStyle = '#232830'; g.fillRect(0, 0, bw, bh);
          // Sidewalks
          g.fillStyle = '#3d424d';
          g.fillRect(150, Math.round(40 * C.Y_SQUASH), 440, Math.round(202 * C.Y_SQUASH));
          g.fillRect(220, Math.round(330 * C.Y_SQUASH), 300, Math.round(165 * C.Y_SQUASH));
          // Cracked asphalt road
          g.fillStyle = '#1b1e25';
          g.fillRect(0, Math.round(240 * C.Y_SQUASH), bw, Math.round(92 * C.Y_SQUASH));
          g.fillStyle = '#525967';
          g.fillRect(150, Math.round(238 * C.Y_SQUASH), 440, 2);
          g.fillRect(220, Math.round(330 * C.Y_SQUASH), 300, 2);
          // Skybridge shadow on road
          g.fillStyle = 'rgba(8,10,14,0.38)';
          g.fillRect(SKYBRIDGE.x, Math.round((SKYBRIDGE.y + 4) * C.Y_SQUASH), SKYBRIDGE.w, Math.round((SKYBRIDGE.h - 8) * C.Y_SQUASH));
          // Yellow lane markings
          g.fillStyle = '#b58d38';
          for (let x = 20; x < bw; x += 48) g.fillRect(x, Math.round(286 * C.Y_SQUASH), 22, 2);
          // Subtle cracks
          g.fillStyle = '#12151a';
          for (const [cx, cy] of [[110,275],[290,310],[470,260],[630,295],[80,190],[690,150]]) {
            g.fillRect(cx, Math.round(cy * C.Y_SQUASH), 12, 1);
            g.fillRect(cx + 8, Math.round(cy * C.Y_SQUASH) + 1, 7, 1);
          }
          // Main Building 0F concrete & tiles
          g.fillStyle = '#323742';
          g.fillRect(MAIN_BLDG.x, Math.round(MAIN_BLDG.y * C.Y_SQUASH), MAIN_BLDG.w, Math.round(MAIN_BLDG.h * C.Y_SQUASH));
          g.fillStyle = '#292e38';
          for (let gx = MAIN_BLDG.x + 24; gx < MAIN_BLDG.x + MAIN_BLDG.w; gx += 24) {
            g.fillRect(gx, Math.round(MAIN_BLDG.y * C.Y_SQUASH), 1, Math.round(MAIN_BLDG.h * C.Y_SQUASH));
          }
          // Police Outpost 0F concrete
          g.fillStyle = '#2d3542';
          g.fillRect(OUTPOST_BLDG.x, Math.round(OUTPOST_BLDG.y * C.Y_SQUASH), OUTPOST_BLDG.w, Math.round(OUTPOST_BLDG.h * C.Y_SQUASH));
        }
      } else if (mapId === 'outpost' && f === 1) {
        // Watchtower 2F wooden/steel platform deck with stair cutout
        g.fillStyle = '#4c463c';
        g.fillRect(WATCHTOWER.x, Math.round(WATCHTOWER.y * C.Y_SQUASH), WATCHTOWER.w, Math.round(WATCHTOWER.h * C.Y_SQUASH));
        g.fillStyle = '#3a352d';
        for (let y = WATCHTOWER.y + 8; y < WATCHTOWER.y + WATCHTOWER.h; y += 8) {
          g.fillRect(WATCHTOWER.x, Math.round(y * C.Y_SQUASH), WATCHTOWER.w, 1);
        }
        const st = TOWER_STAIRS[0];
        g.clearRect(st.x, Math.round(st.y * C.Y_SQUASH), st.w, Math.round(st.h * C.Y_SQUASH));
      } else if (mapId === 'city') {
        // City upper floor slabs (transparent outside building!)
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
        ...makeWall(300,175,72,12,0,26,'concrete'), ...makeWall(428,175,72,12,0,26,'concrete'),
        ...makeWall(300,353,72,12,0,26,'concrete'), ...makeWall(428,353,72,12,0,26,'concrete'),
        ...makeWall(300,187,12,56,0,26,'concrete'), ...makeWall(300,297,12,56,0,26,'concrete'),
        ...makeWall(488,187,12,56,0,26,'concrete'), ...makeWall(488,297,12,56,0,26,'concrete'),
        ...makeWall(170,115,18,18,0,26,'pillar'), ...makeWall(612,115,18,18,0,26,'pillar'),
        ...makeWall(170,405,18,18,0,26,'pillar'), ...makeWall(612,405,18,18,0,26,'pillar'),
        ...makeWall(140,210,12,120,0,26,'concrete'), ...makeWall(648,210,12,120,0,26,'concrete'),
        ...makeWall(235,250,10,44,0,9,'barrier'), ...makeWall(555,250,10,44,0,9,'barrier'),
        ...makeWall(378,125,44,10,0,9,'barrier'), ...makeWall(378,405,44,10,0,9,'barrier'),
        ...makeWall(215,140,42,10,0,9,'barrier'), ...makeWall(543,140,42,10,0,9,'barrier'),
        ...makeWall(215,390,42,10,0,9,'barrier'), ...makeWall(543,390,42,10,0,9,'barrier'),
        ...makeWall(88,150,24,14,0,12,'crate'), ...makeWall(688,370,24,14,0,12,'crate')
      );
    } else if (currentMapId === 'outpost') {
      stairs = TOWER_STAIRS;
      walls[0].push(
        // Breached chain-link fence perimeter (bullets pass over/through, zombies enter breaches!)
        ...makeWall(110,80,255,6,0,14,'fence'), ...makeWall(435,80,255,6,0,14,'fence'),   // North gap 365..435
        ...makeWall(110,454,255,6,0,14,'fence'), ...makeWall(435,454,255,6,0,14,'fence'), // South gap 365..435
        ...makeWall(110,86,6,144,0,14,'fence'), ...makeWall(110,310,6,144,0,14,'fence'),  // West gap 230..310
        ...makeWall(684,86,6,144,0,14,'fence'), ...makeWall(684,310,6,144,0,14,'fence'),  // East gap 230..310
        // Wrecked car, sandbag bunkers & crates
        ...makeWall(210,165,48,20,0,14,'car_burned'),
        ...makeWall(545,350,48,20,0,14,'car_police'),
        ...makeWall(215,320,44,10,0,9,'sandbag'), ...makeWall(540,210,44,10,0,9,'sandbag'),
        ...makeWall(285,115,24,18,0,12,'crate'), ...makeWall(490,410,24,18,0,12,'crate'),
        // Watchtower 0F support pillars (open around ground base)
        ...makeWall(320,190,14,14,0,24,'pillar'), ...makeWall(466,190,14,14,0,24,'pillar'),
        ...makeWall(320,296,14,14,0,24,'pillar'), ...makeWall(466,296,14,14,0,24,'pillar'),
        ...makeWall(372,226,8,76,0,24,'concrete'), ...makeWall(420,226,8,76,0,24,'concrete')
      );
      walls[1].push(
        // Watchtower 2F perimeter firing ledges overlooking grass field
        ...makeWall(320,190,160,6,1,6,'ledge_low'),
        ...makeWall(320,304,58,6,1,6,'ledge_low'), ...makeWall(422,304,58,6,1,6,'ledge_low'),
        ...makeWall(320,196,6,108,1,6,'ledge_low'), ...makeWall(474,196,6,108,1,6,'ledge_low'),
        // Stair well guardrails on 2F (open at North y=232)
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

    // Build 3-floor flow-field walkable grid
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
      if (p.dead) continue;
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
      for (const st of stairs) {
        if (x >= st.x - 4 && x <= st.x + st.w + 4 && y >= st.y - 8 && y <= st.y + st.h + 8) {
          const cx = st.x + st.w * 0.5;
          if (floor === st.floorLow && targetFloor > floor) {
            const dx = cx - x, dy = (st.entryHighY - 12) - y, m = Math.hypot(dx, dy) || 1;
            return { dx: dx / m, dy: dy / m };
          }
          if (floor === st.floorHigh && targetFloor < floor) {
            const dx = cx - x, dy = (st.entryLowY + 12) - y, m = Math.hypot(dx, dy) || 1;
            return { dx: dx / m, dy: dy / m };
          }
        }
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
    e.x = Math.max(rad + 4, Math.min(C.WORLD_W - rad - 4, e.x));
    e.y = Math.max(rad + 4, Math.min(C.WORLD_H - rad - 4, e.y));
    if (currentMapId === 'bunker') {
      e.x = Math.max(52 + rad, Math.min(748 - rad, e.x));
      e.y = Math.max(52 + rad, Math.min(488 - rad, e.y));
    }
    for (const w of walls[e.floor] || []) {
      if (circleRectPush(e, w.x, w.y, w.w, w.h, rad)) hit = true;
    }
    if (state && state.barrels) {
      for (const br of state.barrels) {
        if (br.floor !== e.floor || br.dead || br.exploded) continue;
        const dx = e.x - br.x, dy = e.y - br.y, md = rad + 4.5, d2 = dx * dx + dy * dy;
        if (d2 > 0.001 && d2 < md * md) {
          const d = Math.sqrt(d2);
          e.x += (dx / d) * (md - d); e.y += (dy / d) * (md - d); hit = true;
        }
      }
    }
    const oc = getOverclockPos(currentMapId);
    if (e.floor === oc.floor) {
      const dx = e.x - oc.x, dy = e.y - oc.y, md = rad + 7, d2 = dx * dx + dy * dy;
      if (d2 > 0.001 && d2 < md * md) {
        const d = Math.sqrt(d2);
        e.x += (dx / d) * (md - d); e.y += (dy / d) * (md - d); hit = true;
      }
    }
    if (currentMapId === 'city' && e.floor > 0 && !isOnSlab(e.x, e.y, e.floor, 'city')) {
      if (e.floor === 1 && e.y > 224 && e.y < 346) e.x = Math.max(SKYBRIDGE.x + 5, Math.min(SKYBRIDGE.x + SKYBRIDGE.w - 5, e.x));
      else if (e.y < MAIN_BLDG.y + MAIN_BLDG.h + 6) {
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
    return kind === 'ledge' || kind === 'ledge_low' || kind === 'barrier' || kind === 'sandbag' || kind === 'fence';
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
    isOnSlab, isPassThroughWall, getZombieSpawns, getBarrelSpots, getCrateSpots,
    rebuildFlowField, getFlowDir, resolveCollisions, hasLOS
  };
})();