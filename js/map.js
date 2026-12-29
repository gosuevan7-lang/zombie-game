(() => {
'use strict';
const DS = window.DS, C = DS.CONST;

const CITY_HOTEL_BLDG  = { x:90,  y:70,  w:330, h:220 }; // NW 2F Ruined Metro Hotel
const CITY_ARMORY_BLDG = { x:800, y:570, w:330, h:220 }; // SE 2F Police Armory
const CITY_NE_PLAZA    = { x:790, y:60,  w:360, h:230 }; // NE Open Transit Plaza
const CITY_SW_SQUARE   = { x:70,  y:570, w:360, h:230 }; // SW Open Ruined City Square
// Safe legacy aliases
const CITY_MAIN_BLDG = CITY_HOTEL_BLDG, CITY_OUTPOST_BLDG = CITY_ARMORY_BLDG;
const CITY_SKYBRIDGE = { x:0, y:0, w:0, h:0 }, CITY_ATRIUM_HOLE = { x:220, y:190, w:170, h:90 };
const WATCHTOWER = { x:320, y:190, w:160, h:120 };

// "This War of Mine"-style Diagonal Staircases (1F <-> 2F)
const CITY_STAIRS = [
  { id:'hotel_stair',  label:'HOTEL STAIR',  style:'wood', diagonal:true, floorLow:0, floorHigh:1, x:125, y:120, w:165, h:88, x0:135, y0:196, x1:280, y1:132, entryLowX:135, entryLowY:196, entryHighX:280, entryHighY:132 },
  { id:'armory_stair', label:'ARMORY STAIR', style:'iron', diagonal:true, floorLow:0, floorHigh:1, x:930, y:630, w:165, h:88, x0:1085, y0:706, x1:940, y1:642, entryLowX:1085, entryLowY:706, entryHighX:940, entryHighY:642 }
];
const TOWER_STAIRS = [
  { id:'stairW', label:'TOWER STAIR', style:'wood', diagonal:false, floorLow:0, floorHigh:1, x:380, y:232, w:40, h:70, x0:400, y0:302, x1:400, y1:232, entryLowX:400, entryLowY:302, entryHighX:400, entryHighY:232 }
];

let MAIN_BLDG = CITY_HOTEL_BLDG, OUTPOST_BLDG = CITY_ARMORY_BLDG, SKYBRIDGE = CITY_SKYBRIDGE;
let currentMapId = 'city', worldW = 1220, worldH = 860, gridSize = 20, gridCols = Math.ceil(1220/20), gridRows = Math.ceil(860/20);
let stairs = CITY_STAIRS;
const walls = [[], [], []], groundCaches = [null, null, null];
let navWalk = [new Uint8Array(1), new Uint8Array(1), new Uint8Array(1)], navDist = [new Int16Array(1), new Int16Array(1), new Int16Array(1)], stairLinks = [];

function makeWall(x, y, w, h, floor, heightZ = 22, kind = 'concrete') {
  const segs = [];
  if (h > 28 && kind === 'concrete') {
    const steps = Math.ceil(h / 28), sh = h / steps;
    for (let i = 0; i < steps; i++) segs.push({ x, y: y + i * sh, w, h: sh, floor, heightZ, kind });
  } else segs.push({ x, y, w, h, floor, heightZ, kind });
  return segs;
}

function getMapSize(mapId = currentMapId) { return mapId === 'city' ? { w:1220, h:860 } : { w:800, h:540 }; }
function getFloorCount(mapId = currentMapId) { return mapId === 'bunker' ? 1 : 2; }
const getMaxFloors = getFloorCount;

function getOverclockPos(mapId = currentMapId) {
  if (mapId === 'bunker') return { x:400, y:270, floor:0 };
  if (mapId === 'outpost') return { x:400, y:212, floor:0 };
  return { x:885, y:705, floor:0 }; // Inside SE Police Armory 1F
}
function getSpawnBase(mapId = currentMapId) {
  if (mapId === 'bunker') return { x:400, y:302 };
  if (mapId === 'outpost') return { x:400, y:340 };
  return { x:610, y:430 }; // Clean 4-Way Crossroad Intersection
}
function getBlastDoorDefs(mapId = currentMapId) {
  if (mapId !== 'city') return [];
  return [
    { id:'door_nw_e', label:'HOTEL E-DOOR',  x:406, y:145, w:14, h:70, floor:0, horizontal:false },
    { id:'door_se_n', label:'ARMORY N-DOOR', x:928, y:570, w:74, h:14, floor:0, horizontal:true }
  ];
}
function getEmpDefs(mapId = currentMapId) {
  if (mapId !== 'city') return [];
  return [
    { id:'emp_ne', x:815, y:265, floor:0 },
    { id:'emp_sw', x:410, y:765, floor:0 }
  ];
}
function getChopperDropSpots(mapId = currentMapId) {
  if (mapId === 'city') return [
    { x:610, y:430, floor:0, label:'CENTRAL INTERSECTION' },
    { x:965, y:185, floor:0, label:'NE TRANSIT PLAZA' },
    { x:245, y:695, floor:0, label:'SW CITY SQUARE' }
  ];
  if (mapId === 'outpost') return [{ x:400, y:230, floor:1, label:'WATCHTOWER 2F' }];
  return [{ x:400, y:215, floor:0, label:'CENTRAL HUB' }];
}
function getGoldChestSpots(mapId = currentMapId) {
  if (mapId === 'city') return [
    { x:985, y:635, floor:1 }, { x:260, y:118, floor:1 },
    { x:1055, y:165, floor:0 }, { x:185, y:735, floor:0 }
  ];
  return (DS.GOLD_CHEST_SPOTS && DS.GOLD_CHEST_SPOTS[mapId]) || getCrateSpots(mapId);
}
function isOnSlab(x, y, f, mapId = currentMapId) {
  if (mapId === 'bunker') return f === 0 && x >= 52 && x <= 748 && y >= 52 && y <= 488;
  if (mapId === 'outpost') return f === 0 || (f === 1 && x >= WATCHTOWER.x && x <= WATCHTOWER.x + WATCHTOWER.w && y >= WATCHTOWER.y && y <= WATCHTOWER.y + WATCHTOWER.h);
  if (f === 0) return true;
  if (f !== 1) return false;
  // 2F NW Hotel Gallery (open SE overlook onto 1F)
  const inH = x >= CITY_HOTEL_BLDG.x && x <= CITY_HOTEL_BLDG.x + CITY_HOTEL_BLDG.w && y >= CITY_HOTEL_BLDG.y && y <= CITY_HOTEL_BLDG.y + CITY_HOTEL_BLDG.h;
  const inHCut = x > 235 && x < 406 && y > 188 && y < 278;
  // 2F SE Police Armory Balcony (open SW overlook onto 1F Overclock)
  const inA = x >= CITY_ARMORY_BLDG.x && x <= CITY_ARMORY_BLDG.x + CITY_ARMORY_BLDG.w && y >= CITY_ARMORY_BLDG.y && y <= CITY_ARMORY_BLDG.y + CITY_ARMORY_BLDG.h;
  const inACut = x > 814 && x < 975 && y > 672 && y < 776;
  return (inH && !inHCut) || (inA && !inACut);
}
function getZombieSpawns(mapId = currentMapId) {
  if (mapId === 'bunker') return [{x:84,y:92},{x:716,y:92},{x:84,y:448},{x:716,y:448},{x:400,y:78},{x:400,y:462}];
  if (mapId === 'outpost') return [{x:44,y:270},{x:756,y:270},{x:400,y:36},{x:400,y:504},{x:120,y:48},{x:680,y:492}];
  return [
    {x:610,y:26},{x:610,y:834},{x:26,y:430},{x:1194,y:430},
    {x:95,y:32},{x:1125,y:32},{x:95,y:828},{x:1125,y:828}
  ];
}
function getBarrelSpots(mapId = currentMapId) {
  if (mapId === 'bunker') return [{x:255,y:215,floor:0},{x:545,y:215,floor:0},{x:255,y:325,floor:0},{x:545,y:325,floor:0},{x:400,y:105,floor:0},{x:400,y:435,floor:0}];
  if (mapId === 'outpost') return [{x:152,y:255,floor:0},{x:648,y:285,floor:0},{x:372,y:105,floor:0},{x:428,y:435,floor:0},{x:275,y:390,floor:0},{x:525,y:150,floor:0}];
  return [
    {x:452,y:308,floor:0},{x:768,y:552,floor:0},{x:818,y:125,floor:0},{x:1085,y:245,floor:0},
    {x:165,y:625,floor:0},{x:365,y:730,floor:0},{x:335,y:230,floor:0},{x:1065,y:615,floor:0}
  ];
}
function getCrateSpots(mapId = currentMapId) {
  if (mapId === 'bunker') return [{x:400,y:215,floor:0},{x:210,y:270,floor:0},{x:590,y:270,floor:0},{x:400,y:95,floor:0},{x:400,y:445,floor:0},{x:115,y:105,floor:0},{x:685,y:105,floor:0}];
  if (mapId === 'outpost') return [{x:400,y:215,floor:1},{x:345,y:255,floor:1},{x:230,y:270,floor:0},{x:570,y:270,floor:0},{x:400,y:140,floor:0},{x:400,y:400,floor:0}];
  return [
    {x:610,y:430,floor:0},{x:940,y:185,floor:0},{x:240,y:710,floor:0},
    {x:320,y:245,floor:0},{x:900,y:735,floor:0},{x:255,y:115,floor:1},{x:985,y:625,floor:1}
  ];
}
function getDestructibleCrateSpots() { return []; }
function getMapLamps(mapId = currentMapId) {
  if (mapId === 'bunker') return [
    {x:304,y:179,floor:0,color:'rgba(255,105,55,0.22)',rad:36,phase:0.4,speed:7.5},
    {x:496,y:179,floor:0,color:'rgba(255,165,65,0.20)',rad:34,phase:1.9,speed:9.2},
    {x:304,y:361,floor:0,color:'rgba(255,165,65,0.20)',rad:34,phase:3.1,speed:6.8},
    {x:496,y:361,floor:0,color:'rgba(255,105,55,0.22)',rad:36,phase:4.5,speed:8.4},
    {x:146,y:212,floor:0,color:'rgba(255,85,65,0.20)',rad:32,phase:2.3,speed:11},
    {x:654,y:328,floor:0,color:'rgba(255,85,65,0.20)',rad:32,phase:5.2,speed:10.5}
  ];
  if (mapId === 'outpost') return [
    {x:324,y:194,floor:1,color:'rgba(255,215,120,0.22)',rad:54,phase:0.8,speed:5.5},
    {x:476,y:306,floor:1,color:'rgba(255,215,120,0.22)',rad:54,phase:2.7,speed:6.2},
    {x:116,y:232,floor:0,color:'rgba(255,180,95,0.18)',rad:44,phase:1.4,speed:8},
    {x:684,y:308,floor:0,color:'rgba(255,180,95,0.18)',rad:44,phase:4.1,speed:7.2}
  ];
  return [
    {x:445,y:305,floor:0,color:'rgba(255,190,85,0.24)',rad:58,phase:0.5,speed:5.5},
    {x:775,y:305,floor:0,color:'rgba(255,190,85,0.24)',rad:58,phase:1.8,speed:6.2},
    {x:445,y:555,floor:0,color:'rgba(255,190,85,0.24)',rad:58,phase:2.9,speed:5.8},
    {x:775,y:555,floor:0,color:'rgba(255,190,85,0.24)',rad:58,phase:4.1,speed:6.5},
    {x:885,y:705,floor:0,color:'rgba(56,210,255,0.22)',rad:64,phase:1.0,speed:4.2},
    {x:985,y:635,floor:1,color:'rgba(255,212,71,0.20)',rad:56,phase:2.4,speed:5.0},
    {x:815,y:265,floor:0,color:'rgba(56,210,255,0.20)',rad:48,phase:3.3,speed:7.0},
    {x:410,y:765,floor:0,color:'rgba(56,210,255,0.20)',rad:48,phase:0.7,speed:7.2}
  ];
}

function getStairT(st, x, y) {
  if (st.diagonal) {
    const dx = st.x1 - st.x0, dy = st.y1 - st.y0, len2 = dx * dx + dy * dy || 1;
    return Math.max(0, Math.min(1, ((x - st.x0) * dx + (y - st.y0) * dy) / len2));
  }
  return Math.max(0, Math.min(1, (st.entryLowY - y) / ((st.entryLowY - st.entryHighY) || 1)));
}
function isOnDiagonalStair(st, x, y) {
  if (!st.diagonal) return x >= st.x && x <= st.x + st.w && y >= st.y - 6 && y <= st.y + st.h + 6;
  const dx = st.x1 - st.x0, dy = st.y1 - st.y0, len2 = dx * dx + dy * dy || 1;
  const raw = ((x - st.x0) * dx + (y - st.y0) * dy) / len2;
  if (raw < -0.05 || raw > 1.05) return false;
  const t = Math.max(0, Math.min(1, raw));
  const px = st.x0 + dx * t, py = st.y0 + dy * t;
  return Math.hypot(x - px, y - py) <= 22;
}
function isNearStair(x, y, floor) {
  for (const st of stairs) {
    if (floor !== st.floorLow && floor !== st.floorHigh) continue;
    if (x >= st.x - 18 && x <= st.x + st.w + 18 && y >= st.y - 18 && y <= st.y + st.h + 18) return st;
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
    const ex = goingUp ? (st.x0 !== undefined ? st.x0 : st.x + st.w * 0.5) : (st.x1 !== undefined ? st.x1 : st.x + st.w * 0.5);
    const ey = goingUp ? (st.y0 !== undefined ? st.y0 : st.entryLowY + 14) : (st.y1 !== undefined ? st.y1 : st.entryHighY - 14);
    const d = Math.hypot(ex - zx, ey - zy);
    if (d < bestD) { bestD = d; best = { st, ex, ey }; }
  }
  if (!best) return null;
  const { st, ex, ey } = best;
  const onStair = isOnDiagonalStair(st, zx, zy);
  const exitX = goingUp ? (st.x1 !== undefined ? st.x1 : st.x + st.w * 0.5) : (st.x0 !== undefined ? st.x0 : st.x + st.w * 0.5);
  const exitY = goingUp ? (st.y1 !== undefined ? st.y1 : st.entryHighY - 18) : (st.y0 !== undefined ? st.y0 : st.entryLowY + 18);
  return { stair: st, x: ex, y: ey, exitX, exitY, onStair, dist: bestD };
}

function bakeGroundLayers(mapId) {
  const bw = worldW, bh = Math.ceil(worldH * C.Y_SQUASH), maxF = getFloorCount(mapId);
  for (let f = 0; f < 3; f++) {
    if (f >= maxF) { groundCaches[f] = null; continue; }
    const cv = document.createElement('canvas'); cv.width = bw; cv.height = bh;
    const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
    const ys = y => Math.round(y * C.Y_SQUASH);

    if (f === 0) {
      if (mapId === 'bunker') {
        g.fillStyle = '#13161c'; g.fillRect(0, 0, bw, bh);
        g.fillStyle = '#2a2f39'; g.fillRect(40, ys(40), 720, ys(460));
        g.fillStyle = '#363d4a'; g.fillRect(300, ys(175), 200, ys(190));
        g.fillStyle = '#20242d';
        for (let x = 80; x < 740; x += 36) g.fillRect(x, ys(40), 1, ys(460));
        for (let y = 76; y < 488; y += 36) g.fillRect(40, ys(y), 720, 1);
        g.fillStyle = 'rgba(56,210,255,0.24)'; g.fillRect(156, ys(269), 488, 2); g.fillRect(399, ys(92), 2, ys(356));
      } else if (mapId === 'outpost') {
        g.fillStyle = '#2b3d24'; g.fillRect(0, 0, bw, bh);
        for (let i = 0; i < 720; i++) { g.fillStyle = i%3===0?'#354b2c':i%3===1?'#22321c':'#3f5732'; g.fillRect((i*197+13)%bw,(i*113+29)%bh,i%4===0?6:3,2); }
        g.fillStyle = '#574b38'; g.fillRect(50, ys(250), 700, ys(40)); g.fillRect(380, ys(44), 40, ys(452));
        g.fillStyle = '#393f4a'; g.fillRect(WATCHTOWER.x, ys(WATCHTOWER.y), WATCHTOWER.w, ys(WATCHTOWER.h));
      } else {
        // ===== COMPACT SAS 4-SCALE RUINED CITY (1220 x 860px) =====
        // Base dark concrete/curb ground for quadrants
        g.fillStyle = '#262b33'; g.fillRect(0, 0, bw, bh);
        // Sidewalk borders surrounding all 4 quadrants
        g.fillStyle = '#505660';
        g.fillRect(0, 0, 470, ys(330)); g.fillRect(750, 0, 470, ys(330));
        g.fillRect(0, ys(530), 470, ys(330)); g.fillRect(750, ys(530), 470, ys(330));
        // Inner paved aprons
        g.fillStyle = '#3d424b';
        g.fillRect(16, ys(16), 426, ys(292)); g.fillRect(778, ys(16), 426, ys(292));
        g.fillRect(16, ys(552), 426, ys(292)); g.fillRect(778, ys(552), 426, ys(292));
        // Sidewalk tile seams
        g.fillStyle = '#2f343c';
        for (let x = 20; x < 1220; x += 28) { g.fillRect(x, 0, 1, ys(330)); g.fillRect(x, ys(530), 1, ys(330)); }
        for (let y = 20; y < 860; y += 28) { g.fillRect(0, ys(y), 470, 1); g.fillRect(750, ys(y), 470, 1); }

        // Clean Edge-to-Edge 4-Way Crossroad (NS: 470..750, EW: 330..530)
        g.fillStyle = '#1b1f26';
        g.fillRect(470, 0, 280, bh);
        g.fillRect(0, ys(330), bw, ys(200));
        // Asphalt curb lips
        g.fillStyle = '#0f131a';
        g.fillRect(468, 0, 2, ys(330)); g.fillRect(750, 0, 2, ys(330));
        g.fillRect(468, ys(530), 2, ys(330)); g.fillRect(750, ys(530), 2, ys(330));
        g.fillRect(0, ys(328), 470, 2); g.fillRect(750, ys(328), 470, 2);
        g.fillRect(0, ys(530), 470, 2); g.fillRect(750, ys(530), 470, 2);

        // Dashed white lane dividers
        g.fillStyle = '#cfd8e4';
        for (let y = 16; y < 270; y += 34) g.fillRect(608, ys(y), 4, ys(18));
        for (let y = 595; y < 845; y += 34) g.fillRect(608, ys(y), 4, ys(18));
        for (let x = 16; x < 410; x += 38) g.fillRect(x, ys(428), 22, 3);
        for (let x = 815; x < 1200; x += 38) g.fillRect(x, ys(428), 22, 3);

        // Zebra Crosswalks on all 4 intersection approaches
        g.fillStyle = '#b9c4d4';
        for (let x = 490; x <= 715; x += 26) { g.fillRect(x, ys(292), 14, ys(30)); g.fillRect(x, ys(538), 14, ys(30)); }
        for (let y = 346; y <= 506; y += 22) { g.fillRect(426, ys(y), 34, ys(12)); g.fillRect(760, ys(y), 34, ys(12)); }

        // NW Ruined Metro Hotel 1F Interior (warm hardwood floor + crimson lobby carpet)
        g.fillStyle = '#4e3528'; g.fillRect(CITY_HOTEL_BLDG.x, ys(CITY_HOTEL_BLDG.y), CITY_HOTEL_BLDG.w, ys(CITY_HOTEL_BLDG.h));
        g.fillStyle = '#3f291e';
        for (let y = CITY_HOTEL_BLDG.y; y < CITY_HOTEL_BLDG.y + CITY_HOTEL_BLDG.h; y += 12) g.fillRect(CITY_HOTEL_BLDG.x, ys(y), CITY_HOTEL_BLDG.w, 1);
        g.fillStyle = '#78262e'; g.fillRect(218, ys(140), 120, ys(90));
        g.strokeStyle = '#c48f3e'; g.lineWidth = 2; g.strokeRect(222, ys(144), 112, ys(82));

        // SE Police Armory 1F Interior (cool slate precinct tile + blue police emblem mat + cyan overclock glow)
        g.fillStyle = '#2d3542'; g.fillRect(CITY_ARMORY_BLDG.x, ys(CITY_ARMORY_BLDG.y), CITY_ARMORY_BLDG.w, ys(CITY_ARMORY_BLDG.h));
        g.fillStyle = '#222833';
        for (let x = CITY_ARMORY_BLDG.x; x < CITY_ARMORY_BLDG.x + CITY_ARMORY_BLDG.w; x += 24) g.fillRect(x, ys(CITY_ARMORY_BLDG.y), 1, ys(CITY_ARMORY_BLDG.h));
        for (let y = CITY_ARMORY_BLDG.y; y < CITY_ARMORY_BLDG.y + CITY_ARMORY_BLDG.h; y += 24) g.fillRect(CITY_ARMORY_BLDG.x, ys(y), CITY_ARMORY_BLDG.w, 1);
        g.fillStyle = '#274469'; g.fillRect(940, ys(705), 110, ys(56));
        g.strokeStyle = '#e2aa3e'; g.lineWidth = 2; g.strokeRect(944, ys(709), 102, ys(48));
        g.fillStyle = '#e2aa3e'; g.fillRect(991, ys(725), 8, ys(14)); g.fillRect(986, ys(730), 18, ys(6));
        g.fillStyle = 'rgba(56,210,255,0.22)'; g.fillRect(850, ys(672), 70, ys(64));

        // NE Open Transit Plaza & SW Open City Square subtle grit & debris
        g.fillStyle = '#474c54'; g.fillRect(CITY_NE_PLAZA.x, ys(CITY_NE_PLAZA.y), CITY_NE_PLAZA.w, ys(CITY_NE_PLAZA.h));
        g.fillStyle = '#3b4048'; g.fillRect(CITY_SW_SQUARE.x, ys(CITY_SW_SQUARE.y), CITY_SW_SQUARE.w, ys(CITY_SW_SQUARE.h));
        g.fillStyle = '#262b33';
        for (let i = 0; i < 120; i++) {
          const dx = (i * 173 + 29) % bw, dy = ys((i * 127 + 41) % worldH);
          g.fillStyle = i % 3 === 0 ? '#696256' : '#14171c';
          g.fillRect(dx, dy, 3 + (i % 5), 2);
        }
      }
    } else if (mapId === 'outpost' && f === 1) {
      g.fillStyle = '#4c463c'; g.fillRect(WATCHTOWER.x, ys(WATCHTOWER.y), WATCHTOWER.w, ys(WATCHTOWER.h));
      const st = TOWER_STAIRS[0]; g.clearRect(st.x, ys(st.y), st.w, ys(st.h));
    } else if (mapId === 'city' && f === 1) {
      // 2F NW Ruined Metro Hotel Gallery (wood balcony overlooking SE 1F)
      g.fillStyle = '#604230'; g.fillRect(CITY_HOTEL_BLDG.x, ys(CITY_HOTEL_BLDG.y), CITY_HOTEL_BLDG.w, ys(CITY_HOTEL_BLDG.h));
      g.fillStyle = '#4a3224';
      for (let y = CITY_HOTEL_BLDG.y; y < CITY_HOTEL_BLDG.y + CITY_HOTEL_BLDG.h; y += 10) g.fillRect(CITY_HOTEL_BLDG.x, ys(y), CITY_HOTEL_BLDG.w, 1);
      g.fillStyle = '#7e2a32'; g.fillRect(218, ys(94), 108, ys(46));
      g.clearRect(235, ys(188), 171, ys(90)); // Cutaway opening to 1F!
      g.clearRect(128, ys(125), 110, ys(72)); // Diagonal stair well opening

      // 2F SE Police Armory Balcony (iron slate floor overlooking SW 1F Overclock)
      g.fillStyle = '#4a5568'; g.fillRect(CITY_ARMORY_BLDG.x, ys(CITY_ARMORY_BLDG.y), CITY_ARMORY_BLDG.w, ys(CITY_ARMORY_BLDG.h));
      g.fillStyle = '#384152';
      for (let x = CITY_ARMORY_BLDG.x; x < CITY_ARMORY_BLDG.x + CITY_ARMORY_BLDG.w; x += 20) g.fillRect(x, ys(CITY_ARMORY_BLDG.y), 1, ys(CITY_ARMORY_BLDG.h));
      g.fillStyle = '#7e2a32'; g.fillRect(940, ys(600), 90, ys(44));
      g.clearRect(814, ys(672), 161, ys(104)); // Cutaway opening overlooking 1F Overclock!
      g.clearRect(980, ys(638), 110, ys(72)); // Diagonal stair well opening
    }
    groundCaches[f] = cv;
  }
}

function load(mapId) {
  currentMapId = mapId || 'city';
  walls[0] = []; walls[1] = []; walls[2] = []; stairLinks = [];
  if (currentMapId === 'city') {
    worldW = 1220; worldH = 860; gridSize = 20;
    MAIN_BLDG = CITY_HOTEL_BLDG; OUTPOST_BLDG = CITY_ARMORY_BLDG; SKYBRIDGE = CITY_SKYBRIDGE;
    stairs = CITY_STAIRS;
  } else {
    worldW = 800; worldH = 540; gridSize = 12;
    MAIN_BLDG = { x:180, y:55, w:380, h:170 }; OUTPOST_BLDG = { x:240, y:345, w:260, h:130 }; SKYBRIDGE = { x:350, y:222, w:38, h:126 };
    stairs = currentMapId === 'outpost' ? TOWER_STAIRS : [];
  }
  gridCols = Math.ceil(worldW / gridSize); gridRows = Math.ceil(worldH / gridSize);
  C.WORLD_W = worldW; C.WORLD_H = worldH; C.GRID_SIZE = gridSize; C.GRID_COLS = gridCols; C.GRID_ROWS = gridRows;
  navWalk = [new Uint8Array(gridCols*gridRows), new Uint8Array(gridCols*gridRows), new Uint8Array(gridCols*gridRows)];
  navDist = [new Int16Array(gridCols*gridRows), new Int16Array(gridCols*gridRows), new Int16Array(gridCols*gridRows)];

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
      ...makeWall(210,375,44,18,0,13,'car_burned'), ...makeWall(215,318,44,10,0,9,'sandbag'), ...makeWall(540,210,44,10,0,9,'sandbag'),
      ...makeWall(66,130,22,16,0,8,'bush'), ...makeWall(70,400,24,18,0,8,'bush'), ...makeWall(710,120,24,18,0,8,'bush'), ...makeWall(708,392,22,16,0,8,'bush'),
      ...makeWall(320,190,14,14,0,24,'pillar'), ...makeWall(466,190,14,14,0,24,'pillar'),
      ...makeWall(320,296,14,14,0,24,'pillar'), ...makeWall(466,296,14,14,0,24,'pillar'),
      ...makeWall(372,226,8,76,0,24,'concrete'), ...makeWall(420,226,8,76,0,24,'concrete')
    );
    walls[1].push(
      ...makeWall(320,190,160,6,1,6,'ledge_low'), ...makeWall(320,304,58,6,1,6,'ledge_low'), ...makeWall(422,304,58,6,1,6,'ledge_low'),
      ...makeWall(320,196,6,108,1,6,'ledge_low'), ...makeWall(474,196,6,108,1,6,'ledge_low'),
      ...makeWall(374,232,6,72,1,9,'ledge'), ...makeWall(420,232,6,72,1,9,'ledge'), ...makeWall(374,300,52,6,1,9,'ledge')
    );
  } else {
    // ===== 1F RUINED CITY (1220 x 860px) =====
    walls[0].push(
      // 1. NW 2F Ruined Metro Hotel (x:90..420, y:70..290) — 3 escape exits!
      ...makeWall(90,70,330,12,0,26,'concrete'),   // North solid wall
      ...makeWall(90,82,12,68,0,26,'concrete'),    // West upper (gap y:150..215 = West alley exit)
      ...makeWall(90,215,12,75,0,26,'concrete'),   // West lower
      ...makeWall(90,278,135,12,0,26,'concrete'),  // South left (gap x:225..295 = South avenue exit)
      ...makeWall(295,278,125,12,0,26,'concrete'), // South right
      ...makeWall(406,82,14,63,0,26,'concrete'),   // East upper (gap y:145..215 = SEALABLE BLAST DOOR)
      ...makeWall(406,215,14,63,0,26,'concrete'),  // East lower
      ...makeWall(360,92,36,16,0,10,'sandbag'),    // Interior corner cover
      ...makeWall(426,90,24,20,0,12,'bush'),

      // 2. SE 2F Police Armory (x:800..1130, y:570..790) — 3 escape exits!
      ...makeWall(800,570,128,14,0,26,'concrete'), // North left (gap x:928..1002 = SEALABLE BLAST DOOR)
      ...makeWall(1002,570,128,14,0,26,'concrete'),// North right
      ...makeWall(800,584,12,66,0,26,'concrete'),  // West upper (gap y:650..715 = West boulevard exit)
      ...makeWall(800,715,12,75,0,26,'concrete'),  // West lower
      ...makeWall(1118,584,12,66,0,26,'concrete'), // East upper (gap y:650..715 = East alley exit)
      ...makeWall(1118,715,12,75,0,26,'concrete'), // East lower
      ...makeWall(800,776,330,14,0,26,'concrete'), // South solid wall
      ...makeWall(1055,738,44,12,0,10,'barrier'),

      // 3. NE Open Transit Plaza (x:790..1150, y:60..290)
      ...makeWall(840,80,120,36,0,18,'bus_burned'), // Yellow city bus!
      ...makeWall(985,210,68,14,0,10,'sandbag'),
      ...makeWall(1105,88,28,22,0,14,'bush'),

      // 4. SW Open Ruined City Square (x:70..430, y:570..800)
      ...makeWall(205,650,62,28,0,16,'car_police'),
      ...makeWall(300,595,64,14,0,10,'sandbag'),
      ...makeWall(110,740,72,12,0,10,'barrier'),
      ...makeWall(92,596,26,22,0,14,'bush'),

      // 5. Burned Police Cruiser near NW intersection curb
      ...makeWall(494,242,60,28,0,16,'car_police')
    );

    // ===== 2F UPPER GALLERY / BALCONY RAILINGS =====
    walls[1].push(
      // NW Hotel 2F outer walls & cutaway overlook railings
      ...makeWall(90,70,330,10,1,12,'ledge'), ...makeWall(90,280,330,10,1,12,'ledge'),
      ...makeWall(90,80,10,200,1,12,'ledge'), ...makeWall(410,80,10,200,1,12,'ledge'),
      ...makeWall(235,188,171,6,1,6,'ledge_low'), ...makeWall(235,194,6,84,1,6,'ledge_low'),
      // SE Police Armory 2F outer walls & cutaway overlook railings
      ...makeWall(800,570,330,10,1,12,'ledge'), ...makeWall(800,780,330,10,1,12,'ledge'),
      ...makeWall(800,580,10,200,1,12,'ledge'), ...makeWall(1120,580,10,200,1,12,'ledge'),
      ...makeWall(814,672,161,6,1,6,'ledge_low'), ...makeWall(975,672,6,104,1,6,'ledge_low')
    );
  }

  // Nav grid
  const maxF = getFloorCount(currentMapId);
  for (let f = 0; f < 3; f++) {
    navWalk[f].fill(0); if (f >= maxF) continue;
    for (let r = 0; r < gridRows; r++) {
      const cy = r * gridSize + gridSize * 0.5;
      for (let c = 0; c < gridCols; c++) {
        const cx = c * gridSize + gridSize * 0.5;
        let ok = cx > 10 && cx < worldW - 10 && cy > 10 && cy < worldH - 10 && isOnSlab(cx, cy, f, currentMapId);
        if (ok) for (const w of walls[f]) { if (w.kind === 'bush') continue; if (cx + 4 > w.x && cx - 4 < w.x + w.w && cy + 4 > w.y && cy - 4 < w.y + w.h) { ok = false; break; } }
        navWalk[f][r * gridCols + c] = ok ? 1 : 0;
      }
    }
  }
  for (const st of stairs) {
    if (st.diagonal) {
      for (let s = 0; s <= 12; s++) {
        const t = s / 12, px = st.x0 + (st.x1 - st.x0) * t, py = st.y0 + (st.y1 - st.y0) * t;
        const c = Math.max(0, Math.min(gridCols - 1, Math.floor(px / gridSize))), r = Math.max(0, Math.min(gridRows - 1, Math.floor(py / gridSize)));
        navWalk[st.floorLow][r * gridCols + c] = 1; navWalk[st.floorHigh][r * gridCols + c] = 1;
        if (s === 0 || s === 6 || s === 12) {
          const cH = Math.max(0, Math.min(gridCols - 1, Math.floor(st.x1 / gridSize))), rH = Math.max(0, Math.min(gridRows - 1, Math.floor(st.y1 / gridSize)));
          stairLinks.push({ fA:st.floorLow, idxA:r*gridCols+c, fB:st.floorHigh, idxB:rH*gridCols+cH, xA:st.x0, yA:st.y0, xB:st.x1, yB:st.y1 });
        }
      }
    } else {
      const cMin = Math.max(0, Math.floor((st.x+8)/gridSize)), cMax = Math.min(gridCols-1, Math.floor((st.x+st.w-8)/gridSize));
      const rLow = Math.min(gridRows-1, Math.floor((st.entryLowY-8)/gridSize)), rMid = Math.floor(((st.entryLowY+st.entryHighY)*0.5)/gridSize), rHigh = Math.max(0, Math.floor((st.entryHighY+8)/gridSize));
      for (let c = cMin; c <= cMax; c++) { for (let r = rHigh; r <= rLow; r++) { navWalk[st.floorLow][r*gridCols+c]=1; navWalk[st.floorHigh][r*gridCols+c]=1; } stairLinks.push({ fA:st.floorLow, idxA:rMid*gridCols+c, fB:st.floorHigh, idxB:rHigh*gridCols+c }); }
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
    const c = Math.max(0, Math.min(gridCols-1, Math.floor(p.x/gridSize))), r = Math.max(0, Math.min(gridRows-1, Math.floor(p.y/gridSize))), idx = r*gridCols+c;
    if (navDist[p.floor][idx] === -1) { navDist[p.floor][idx] = 0; qFloor[tail] = p.floor; qIdx[tail] = idx; tail++; }
  }
  while (head < tail && tail < 11980) {
    const f = qFloor[head], idx = qIdx[head]; head++;
    const d = navDist[f][idx], c = idx % gridCols, r = (idx / gridCols) | 0;
    for (let di = 0; di < 4; di++) {
      const nc = c+(di===0?-1:di===1?1:0), nr = r+(di===2?-1:di===3?1:0);
      if (nc<0||nc>=gridCols||nr<0||nr>=gridRows) continue;
      const ni = nr*gridCols+nc;
      if (navWalk[f][ni] && navDist[f][ni] === -1) { navDist[f][ni] = d+1; qFloor[tail]=f; qIdx[tail]=ni; tail++; }
    }
    for (const lk of stairLinks) {
      if (lk.fA===f && lk.idxA===idx && navDist[lk.fB][lk.idxB]===-1) { navDist[lk.fB][lk.idxB]=d+1; qFloor[tail]=lk.fB; qIdx[tail]=lk.idxB; tail++; }
      else if (lk.fB===f && lk.idxB===idx && navDist[lk.fA][lk.idxA]===-1) { navDist[lk.fA][lk.idxA]=d+1; qFloor[tail]=lk.fA; qIdx[tail]=lk.idxA; tail++; }
    }
  }
}

function getFlowDir(x, y, floor, targetFloor) {
  if (targetFloor !== floor) {
    const wp = getStairEntranceWaypoint(x, y, floor, targetFloor);
    if (wp && wp.onStair) { const dx = wp.exitX - x, dy = wp.exitY - y, m = Math.hypot(dx, dy) || 1; return { dx: dx/m, dy: dy/m }; }
  }
  const c = Math.max(0, Math.min(gridCols-1, Math.floor(x/gridSize))), r = Math.max(0, Math.min(gridRows-1, Math.floor(y/gridSize))), idx = r*gridCols+c;
  let bestD = navDist[floor][idx]; if (bestD < 0) bestD = 9999;
  let bdx = 0, bdy = 0;
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    if (!dr && !dc) continue; const nc = c+dc, nr = r+dr;
    if (nc<0||nc>=gridCols||nr<0||nr>=gridRows) continue;
    if (dc && dr && (!navWalk[floor][r*gridCols+nc] || !navWalk[floor][nr*gridCols+c])) continue;
    const nd = navDist[floor][nr*gridCols+nc];
    if (nd >= 0 && nd < bestD) { bestD = nd; bdx = (nc*gridSize+gridSize*0.5)-x; bdy = (nr*gridSize+gridSize*0.5)-y; }
  }
  const m = Math.hypot(bdx, bdy);
  return m > 0.01 ? { dx: bdx/m, dy: bdy/m } : null;
}

function circleRectPush(e, rx, ry, rw, rh, rad) {
  const cx = Math.max(rx, Math.min(e.x, rx+rw)), cy = Math.max(ry, Math.min(e.y, ry+rh)), dx = e.x-cx, dy = e.y-cy, d2 = dx*dx+dy*dy;
  if (d2 < rad*rad) { const d = Math.sqrt(d2) || 0.001; e.x += (dx/d)*(rad-d); e.y += (dy/d)*(rad-d); return true; }
  return false;
}

function resolveCollisions(e, rad, state) {
  let hit = false;
  const nearSt = isNearStair(e.x, e.y, e.floor), isBig = !!(e._isBoss || e._isMech || rad >= 11), wR = (isBig && nearSt) ? Math.min(rad, 8) : rad;
  e.x = Math.max(wR+4, Math.min(worldW-wR-4, e.x)); e.y = Math.max(wR+4, Math.min(worldH-wR-4, e.y));
  if (currentMapId === 'bunker') { e.x = Math.max(52+wR, Math.min(748-wR, e.x)); e.y = Math.max(52+wR, Math.min(488-wR, e.y)); }
  for (const w of walls[e.floor] || []) { if (w.kind === 'bush') continue; if (circleRectPush(e, w.x, w.y, w.w, w.h, wR)) hit = true; }
  if (state && state.blastDoors) for (const d of state.blastDoors) { if (d.floor !== e.floor || d.hp <= 0) continue; if (!e.slots && circleRectPush(e, d.x, d.y, d.w, d.h, wR)) hit = true; }
  if (state && state.barrels) for (const br of state.barrels) { if (br.floor!==e.floor||br.dead||br.exploded) continue; const dx=e.x-br.x, dy=e.y-br.y, md=wR+4.5, d2=dx*dx+dy*dy; if(d2>0.001&&d2<md*md){const d=Math.sqrt(d2);e.x+=(dx/d)*(md-d);e.y+=(dy/d)*(md-d);hit=true;} }
  const oc = getOverclockPos(currentMapId);
  if (e.floor === oc.floor) { const dx=e.x-oc.x, dy=e.y-oc.y, md=wR+7, d2=dx*dx+dy*dy; if(d2>0.001&&d2<md*md){const d=Math.sqrt(d2);e.x+=(dx/d)*(md-d);e.y+=(dy/d)*(md-d);hit=true;} }

  let onSt = false;
  for (const st of stairs) {
    if (e.floor !== st.floorLow && e.floor !== st.floorHigh) continue;
    if (isOnDiagonalStair(st, e.x, e.y)) {
      onSt = true;
      const t = getStairT(st, e.x, e.y);
      e.z = (st.floorLow + t) * C.FLOOR_HEIGHT;
      if (e.floor === st.floorLow && t > 0.56) e.floor = st.floorHigh;
      else if (e.floor === st.floorHigh && t < 0.44) e.floor = st.floorLow;
      break;
    }
  }
  if (!onSt) {
    if (currentMapId === 'city' && e.floor === 1 && !isOnSlab(e.x, e.y, 1, 'city')) {
      if (e.x < 610) { e.x = Math.max(CITY_HOTEL_BLDG.x+10, Math.min(CITY_HOTEL_BLDG.x+CITY_HOTEL_BLDG.w-10, e.x)); e.y = Math.max(CITY_HOTEL_BLDG.y+10, Math.min(CITY_HOTEL_BLDG.y+CITY_HOTEL_BLDG.h-10, e.y)); }
      else { e.x = Math.max(CITY_ARMORY_BLDG.x+10, Math.min(CITY_ARMORY_BLDG.x+CITY_ARMORY_BLDG.w-10, e.x)); e.y = Math.max(CITY_ARMORY_BLDG.y+10, Math.min(CITY_ARMORY_BLDG.y+CITY_ARMORY_BLDG.h-10, e.y)); }
    } else if (currentMapId === 'outpost' && e.floor === 1) {
      e.x = Math.max(WATCHTOWER.x+8, Math.min(WATCHTOWER.x+WATCHTOWER.w-8, e.x)); e.y = Math.max(WATCHTOWER.y+8, Math.min(WATCHTOWER.y+WATCHTOWER.h-8, e.y));
    }
    e.z = e.floor * C.FLOOR_HEIGHT;
  }
  return hit;
}

function findSafeTeleportSpot(tx, ty, floor, rad, state) {
  const oc = getOverclockPos(currentMapId);
  for (const dist of [70, 52, 90, 36]) for (let i = 0; i < 12; i++) {
    const a = (i/12)*Math.PI*2 + Math.random()*0.25, nx = tx+Math.cos(a)*dist, ny = ty+Math.sin(a)*dist;
    if (!isOnSlab(nx, ny, floor, currentMapId) || nx<rad+12 || nx>worldW-rad-12 || ny<rad+12 || ny>worldH-rad-12) continue;
    if ((walls[floor]||[]).some(w => w.kind!=='bush' && nx+rad>w.x && nx-rad<w.x+w.w && ny+rad>w.y && ny-rad<w.y+w.h)) continue;
    if (floor===oc.floor && Math.hypot(nx-oc.x, ny-oc.y)<rad+14) continue;
    if (state && state.barrels && state.barrels.some(b => !b.dead && b.floor===floor && Math.hypot(nx-b.x, ny-b.y)<rad+10)) continue;
    return { x:nx, y:ny };
  }
  return { x:tx, y:ty };
}

function segRect(x1,y1,x2,y2,rx,ry,rw,rh) {
  let t0=0, t1=1, dx=x2-x1, dy=y2-y1;
  const p=[-dx,dx,-dy,dy], q=[x1-rx,rx+rw-x1,y1-ry,ry+rh-y1];
  for (let i=0;i<4;i++){ if(p[i]===0){if(q[i]<0)return false;}else{const r=q[i]/p[i]; if(p[i]<0){if(r>t1)return false;if(r>t0)t0=r;}else{if(r<t0)return false;if(r<t1)t1=r;}} }
  return t0 <= t1;
}
const isPassThroughWall = kind => kind==='ledge'||kind==='ledge_low'||kind==='barrier'||kind==='sandbag'||kind==='fence'||kind==='bush';
function hasLOS(x1,y1,x2,y2,f) { for (const w of walls[f]||[]) { if(isPassThroughWall(w.kind))continue; if(segRect(x1,y1,x2,y2,w.x,w.y,w.w,w.h))return false; } return true; }

load('city');

DS.map = {
  get MAIN_BLDG() { return MAIN_BLDG; }, get OUTPOST_BLDG() { return OUTPOST_BLDG; }, get SKYBRIDGE() { return SKYBRIDGE; },
  CITY_HOTEL_BLDG, CITY_ARMORY_BLDG, CITY_NE_PLAZA, CITY_SW_SQUARE,
  CITY_MAIN_BLDG, CITY_OUTPOST_BLDG, CITY_SKYBRIDGE, CITY_ATRIUM_HOLE, WATCHTOWER,
  get width() { return worldW; }, get height() { return worldH; },
  get walls() { return walls; }, get stairs() { return stairs; }, get groundCaches() { return groundCaches; },
  load, getMapSize, getFloorCount, getOverclockPos, getSpawnBase, getMaxFloors,
  getBlastDoorDefs, getEmpDefs, getChopperDropSpots, getGoldChestSpots,
  isOnSlab, isPassThroughWall, isNearStair, isOnDiagonalStair, getStairT, getStairEntranceWaypoint,
  getZombieSpawns, getBarrelSpots, getCrateSpots, getDestructibleCrateSpots, getMapLamps,
  rebuildFlowField, getFlowDir, resolveCollisions, findSafeTeleportSpot, hasLOS
};
})();