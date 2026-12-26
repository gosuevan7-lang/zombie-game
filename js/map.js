(() => {
  'use strict';
  const DS = window.DS;
  const { WORLD_W, WORLD_H, FLOOR_HEIGHT, GRID_SIZE, GRID_COLS, GRID_ROWS } = DS;

  const MAIN_BLDG = { x: 180, y: 55, w: 380, h: 170 };
  const OUTPOST = { x: 240, y: 345, w: 260, h: 130 };
  const SKYBRIDGE = { x: 350, y: 222, w: 38, h: 126 };

  const CITY_STAIRS = [
    { id: 'stairA', floorLow: 0, floorHigh: 1, x: 196, y: 80,  w: 40, h: 70, entryLowY: 150, entryHighY: 80 },
    { id: 'stairB', floorLow: 1, floorHigh: 2, x: 504, y: 80,  w: 40, h: 70, entryLowY: 150, entryHighY: 80 },
    { id: 'stairC', floorLow: 0, floorHigh: 1, x: 446, y: 370, w: 40, h: 70, entryLowY: 440, entryHighY: 370 }
  ];

  const FLOOR_WALLS = [[], [], []];
  const NAV_WALKABLE = [
    new Uint8Array(GRID_COLS * GRID_ROWS),
    new Uint8Array(GRID_COLS * GRID_ROWS),
    new Uint8Array(GRID_COLS * GRID_ROWS)
  ];
  const NAV_DIST = [
    new Int16Array(GRID_COLS * GRID_ROWS),
    new Int16Array(GRID_COLS * GRID_ROWS),
    new Int16Array(GRID_COLS * GRID_ROWS)
  ];
  let STAIR_LINKS = [];
  const bfsQFloor = new Uint8Array(12000);
  const bfsQIdx = new Int16Array(12000);

  DS.STAIRWELLS = CITY_STAIRS;

  function getOverclockPos(mapId) {
    return mapId === 'bunker' ? { x: 400, y: 270, floor: 0 } : { x: 405, y: 112, floor: 0 };
  }

  function isOnFloorSlab(x, y, f) {
    if (DS.gameState.mapId === 'bunker') {
      return f === 0 && x >= 40 && x <= 760 && y >= 40 && y <= 500;
    }
    if (f === 0) return true;
    const inM = x >= MAIN_BLDG.x && x <= MAIN_BLDG.x + MAIN_BLDG.w && y >= MAIN_BLDG.y && y <= MAIN_BLDG.y + MAIN_BLDG.h;
    if (f === 2) return inM;
    return inM ||
      (x >= OUTPOST.x && x <= OUTPOST.x + OUTPOST.w && y >= OUTPOST.y && y <= OUTPOST.y + OUTPOST.h) ||
      (x >= SKYBRIDGE.x && x <= SKYBRIDGE.x + SKYBRIDGE.w && y >= SKYBRIDGE.y && y <= SKYBRIDGE.y + SKYBRIDGE.h);
  }

  function makeWall(x, y, w, h, floor, hz = 22, kind = 'concrete') {
    const s = [];
    if (h > 18) {
      const st = Math.ceil(h / 16);
      const sh = h / st;
      for (let i = 0; i < st; i++) s.push({ x, y: y + i * sh, w, h: sh, floor, heightZ: hz, kind });
    } else {
      s.push({ x, y, w, h, floor, heightZ: hz, kind });
    }
    return s;
  }

  function loadMapGeometry(mapId) {
    FLOOR_WALLS[0] = [];
    FLOOR_WALLS[1] = [];
    FLOOR_WALLS[2] = [];
    STAIR_LINKS = [];

    if (mapId === 'bunker') {
      DS.STAIRWELLS = [];
      FLOOR_WALLS[0].push(
        ...makeWall(40, 40, 720, 12, 0, 26, 'concrete'), ...makeWall(40, 488, 720, 12, 0, 26, 'concrete'),
        ...makeWall(40, 52, 12, 436, 0, 26, 'concrete'), ...makeWall(748, 52, 12, 436, 0, 26, 'concrete'),
        ...makeWall(300, 175, 72, 12, 0, 26, 'concrete'), ...makeWall(428, 175, 72, 12, 0, 26, 'concrete'),
        ...makeWall(300, 353, 72, 12, 0, 26, 'concrete'), ...makeWall(428, 353, 72, 12, 0, 26, 'concrete'),
        ...makeWall(300, 187, 12, 56, 0, 26, 'concrete'), ...makeWall(300, 297, 12, 56, 0, 26, 'concrete'),
        ...makeWall(488, 187, 12, 56, 0, 26, 'concrete'), ...makeWall(488, 297, 12, 56, 0, 26, 'concrete'),
        ...makeWall(170, 115, 18, 18, 0, 26, 'pillar'), ...makeWall(612, 115, 18, 18, 0, 26, 'pillar'),
        ...makeWall(170, 405, 18, 18, 0, 26, 'pillar'), ...makeWall(612, 405, 18, 18, 0, 26, 'pillar'),
        ...makeWall(140, 210, 12, 120, 0, 26, 'concrete'), ...makeWall(648, 210, 12, 120, 0, 26, 'concrete'),
        ...makeWall(235, 250, 10, 44, 0, 9, 'barrier'), ...makeWall(555, 250, 10, 44, 0, 9, 'barrier'),
        ...makeWall(378, 125, 44, 10, 0, 9, 'barrier'), ...makeWall(378, 405, 44, 10, 0, 9, 'barrier'),
        ...makeWall(215, 140, 42, 10, 0, 9, 'barrier'), ...makeWall(543, 140, 42, 10, 0, 9, 'barrier'),
        ...makeWall(215, 390, 42, 10, 0, 9, 'barrier'), ...makeWall(543, 390, 42, 10, 0, 9, 'barrier'),
        ...makeWall(88, 150, 24, 14, 0, 12, 'crate'), ...makeWall(688, 370, 24, 14, 0, 12, 'crate')
      );
    } else {
      DS.STAIRWELLS = CITY_STAIRS;
      FLOOR_WALLS[0].push(
        ...makeWall(128, 268, 46, 20, 0, 14, 'car_police'), ...makeWall(575, 290, 46, 20, 0, 14, 'car_burned'),
        ...makeWall(262, 264, 42, 10, 0, 9, 'sandbag'), ...makeWall(432, 304, 42, 10, 0, 9, 'sandbag'),
        ...makeWall(78, 175, 44, 10, 0, 9, 'barrier'), ...makeWall(78, 355, 12, 42, 0, 9, 'sandbag'),
        ...makeWall(675, 170, 44, 10, 0, 9, 'barrier'), ...makeWall(690, 355, 12, 42, 0, 9, 'sandbag'),
        ...makeWall(102, 95, 22, 18, 0, 10, 'rubble'), ...makeWall(650, 95, 24, 18, 0, 10, 'rubble'),
        ...makeWall(180, 55, 380, 10, 0, 24, 'concrete'), ...makeWall(180, 65, 10, 160, 0, 24, 'concrete'),
        ...makeWall(550, 65, 10, 78, 0, 24, 'concrete'), ...makeWall(550, 192, 10, 33, 0, 24, 'concrete'),
        ...makeWall(190, 215, 16, 10, 0, 24, 'concrete'), ...makeWall(246, 215, 79, 10, 0, 24, 'concrete'),
        ...makeWall(405, 215, 145, 10, 0, 24, 'concrete'), ...makeWall(360, 65, 12, 58, 0, 24, 'concrete'),
        ...makeWall(295, 128, 16, 14, 0, 24, 'pillar'), ...makeWall(435, 128, 16, 14, 0, 24, 'pillar'),
        ...makeWall(236, 74, 10, 78, 0, 24, 'concrete'), ...makeWall(190, 70, 46, 10, 0, 24, 'concrete'),
        ...makeWall(240, 345, 85, 10, 0, 24, 'concrete'), ...makeWall(395, 345, 105, 10, 0, 24, 'concrete'),
        ...makeWall(240, 355, 10, 35, 0, 24, 'concrete'), ...makeWall(240, 430, 10, 45, 0, 24, 'concrete'),
        ...makeWall(490, 355, 10, 35, 0, 24, 'concrete'), ...makeWall(490, 430, 10, 45, 0, 24, 'concrete'),
        ...makeWall(250, 465, 240, 10, 0, 24, 'concrete'), ...makeWall(310, 405, 42, 12, 0, 11, 'crate'),
        ...makeWall(436, 362, 10, 80, 0, 24, 'concrete'), ...makeWall(446, 360, 44, 10, 0, 24, 'concrete')
      );
      FLOOR_WALLS[1].push(
        ...makeWall(180, 55, 380, 10, 1, 24, 'concrete'), ...makeWall(180, 65, 10, 160, 1, 24, 'concrete'),
        ...makeWall(550, 65, 10, 160, 1, 24, 'concrete'), ...makeWall(190, 217, 75, 8, 1, 8, 'ledge'),
        ...makeWall(265, 219, 85, 6, 1, 5, 'ledge_low'), ...makeWall(388, 219, 85, 6, 1, 5, 'ledge_low'),
        ...makeWall(473, 217, 77, 8, 1, 8, 'ledge'), ...makeWall(358, 65, 12, 48, 1, 24, 'concrete'),
        ...makeWall(358, 155, 12, 45, 1, 24, 'concrete'), ...makeWall(290, 160, 28, 12, 1, 9, 'sandbag'),
        ...makeWall(420, 100, 22, 14, 1, 11, 'crate'), ...makeWall(236, 80, 10, 72, 1, 10, 'ledge'),
        ...makeWall(190, 150, 56, 8, 1, 10, 'ledge'), ...makeWall(494, 70, 10, 82, 1, 24, 'concrete'),
        ...makeWall(504, 70, 46, 10, 1, 24, 'concrete'), ...makeWall(346, 225, 4, 120, 1, 5, 'ledge_low'),
        ...makeWall(388, 225, 4, 120, 1, 5, 'ledge_low'), ...makeWall(240, 345, 55, 8, 1, 8, 'ledge'),
        ...makeWall(295, 345, 55, 6, 1, 5, 'ledge_low'), ...makeWall(388, 345, 56, 6, 1, 5, 'ledge_low'),
        ...makeWall(444, 345, 56, 8, 1, 8, 'ledge'), ...makeWall(240, 353, 8, 122, 1, 10, 'ledge'),
        ...makeWall(492, 353, 8, 122, 1, 10, 'ledge'), ...makeWall(248, 467, 244, 8, 1, 9, 'ledge'),
        ...makeWall(300, 405, 40, 10, 1, 9, 'sandbag'), ...makeWall(436, 370, 10, 72, 1, 10, 'ledge'),
        ...makeWall(436, 440, 56, 8, 1, 10, 'ledge')
      );
      FLOOR_WALLS[2].push(
        ...makeWall(180, 55, 200, 10, 2, 14, 'concrete'), ...makeWall(380, 55, 180, 8, 2, 8, 'ledge'),
        ...makeWall(180, 65, 10, 160, 2, 12, 'ledge'), ...makeWall(550, 65, 10, 160, 2, 9, 'ledge'),
        ...makeWall(190, 217, 130, 8, 2, 7, 'ledge'), ...makeWall(320, 219, 110, 6, 2, 5, 'ledge_low'),
        ...makeWall(430, 217, 120, 8, 2, 7, 'ledge'), ...makeWall(250, 78, 26, 20, 2, 14, 'ac_unit'),
        ...makeWall(290, 162, 46, 10, 2, 9, 'sandbag'), ...makeWall(405, 118, 44, 10, 2, 9, 'sandbag'),
        ...makeWall(360, 135, 12, 52, 2, 15, 'concrete'), ...makeWall(494, 80, 10, 72, 2, 10, 'ledge'),
        ...makeWall(494, 150, 56, 8, 2, 10, 'ledge')
      );
    }

    const maxF = mapId === 'bunker' ? 1 : 3;
    for (let f = 0; f < 3; f++) {
      NAV_WALKABLE[f].fill(0);
      if (f >= maxF) continue;
      const walls = FLOOR_WALLS[f];
      for (let r = 0; r < GRID_ROWS; r++) {
        const cy = r * GRID_SIZE + GRID_SIZE * 0.5;
        for (let c = 0; c < GRID_COLS; c++) {
          const cx = c * GRID_SIZE + GRID_SIZE * 0.5;
          let ok = cx > 8 && cx < WORLD_W - 8 && cy > 8 && cy < WORLD_H - 8 && isOnFloorSlab(cx, cy, f);
          if (ok) {
            for (const w of walls) {
              if (cx + 3 > w.x && cx - 3 < w.x + w.w && cy + 3 > w.y && cy - 3 < w.y + w.h) {
                ok = false;
                break;
              }
            }
          }
          NAV_WALKABLE[f][r * GRID_COLS + c] = ok ? 1 : 0;
        }
      }
    }

    // Link full stair lanes across all columns so hordes transition smoothly without piling up
    for (const st of DS.STAIRWELLS) {
      const cMin = Math.floor((st.x + 6) / GRID_SIZE);
      const cMax = Math.floor((st.x + st.w - 6) / GRID_SIZE);
      const rLow = Math.floor((st.entryLowY - 12) / GRID_SIZE);
      const rMid = Math.floor(((st.entryLowY + st.entryHighY) * 0.5) / GRID_SIZE);
      const rHigh = Math.floor((st.entryHighY + 10) / GRID_SIZE);
      for (let c = cMin; c <= cMax; c++) {
        for (let r = rHigh; r <= rLow; r++) {
          NAV_WALKABLE[st.floorLow][r * GRID_COLS + c] = 1;
          NAV_WALKABLE[st.floorHigh][r * GRID_COLS + c] = 1;
        }
        STAIR_LINKS.push({
          fA: st.floorLow,
          idxA: rMid * GRID_COLS + c,
          fB: st.floorHigh,
          idxB: rHigh * GRID_COLS + c
        });
      }
    }
  }

  function rebuildFlowField() {
    for (let f = 0; f < 3; f++) NAV_DIST[f].fill(-1);
    let head = 0;
    let tail = 0;
    for (const p of DS.gameState.players) {
      if (p.dead) continue;
      const c = Math.max(0, Math.min(GRID_COLS - 1, Math.floor(p.x / GRID_SIZE)));
      const r = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(p.y / GRID_SIZE)));
      const idx = r * GRID_COLS + c;
      if (NAV_DIST[p.floor][idx] === -1) {
        NAV_DIST[p.floor][idx] = 0;
        bfsQFloor[tail] = p.floor;
        bfsQIdx[tail] = idx;
        tail++;
      }
    }
    while (head < tail) {
      const f = bfsQFloor[head];
      const idx = bfsQIdx[head];
      head++;
      const d = NAV_DIST[f][idx];
      const c = idx % GRID_COLS;
      const r = (idx / GRID_COLS) | 0;
      for (let di = 0; di < 4; di++) {
        const nc = c + (di === 0 ? -1 : di === 1 ? 1 : 0);
        const nr = r + (di === 2 ? -1 : di === 3 ? 1 : 0);
        if (nc < 0 || nc >= GRID_COLS || nr < 0 || nr >= GRID_ROWS) continue;
        const nIdx = nr * GRID_COLS + nc;
        if (NAV_WALKABLE[f][nIdx] && NAV_DIST[f][nIdx] === -1) {
          NAV_DIST[f][nIdx] = d + 1;
          bfsQFloor[tail] = f;
          bfsQIdx[tail] = nIdx;
          tail++;
        }
      }
      for (const lk of STAIR_LINKS) {
        if (lk.fA === f && lk.idxA === idx && NAV_DIST[lk.fB][lk.idxB] === -1) {
          NAV_DIST[lk.fB][lk.idxB] = d + 1;
          bfsQFloor[tail] = lk.fB;
          bfsQIdx[tail] = lk.idxB;
          tail++;
        } else if (lk.fB === f && lk.idxB === idx && NAV_DIST[lk.fA][lk.idxA] === -1) {
          NAV_DIST[lk.fA][lk.idxA] = d + 1;
          bfsQFloor[tail] = lk.fA;
          bfsQIdx[tail] = lk.idxA;
          tail++;
        }
      }
    }
  }

  function getFlowDirection(x, y, floor, targetFloor) {
    if (targetFloor !== floor) {
      for (const st of DS.STAIRWELLS) {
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
    const c = Math.max(0, Math.min(GRID_COLS - 1, Math.floor(x / GRID_SIZE)));
    const r = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(y / GRID_SIZE)));
    const idx = r * GRID_COLS + c;
    for (const lk of STAIR_LINKS) {
      if (lk.fA === floor && lk.idxA === idx && NAV_DIST[lk.fB][lk.idxB] >= 0 &&
          (NAV_DIST[floor][idx] < 0 || NAV_DIST[lk.fB][lk.idxB] < NAV_DIST[floor][idx])) {
        return { dx: 0, dy: -1 };
      }
      if (lk.fB === floor && lk.idxB === idx && NAV_DIST[lk.fA][lk.idxA] >= 0 &&
          (NAV_DIST[floor][idx] < 0 || NAV_DIST[lk.fA][lk.idxA] < NAV_DIST[floor][idx])) {
        return { dx: 0, dy: 1 };
      }
    }
    let bestD = NAV_DIST[floor][idx];
    if (bestD < 0) bestD = 9999;
    let bdx = 0, bdy = 0;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const nc = c + dc, nr = r + dr;
        if (nc < 0 || nc >= GRID_COLS || nr < 0 || nr >= GRID_ROWS) continue;
        if (dc && dr && (!NAV_WALKABLE[floor][r * GRID_COLS + nc] || !NAV_WALKABLE[floor][nr * GRID_COLS + c])) continue;
        const nd = NAV_DIST[floor][nr * GRID_COLS + nc];
        if (nd >= 0 && nd < bestD) {
          bestD = nd;
          bdx = (nc * GRID_SIZE + GRID_SIZE * 0.5) - x;
          bdy = (nr * GRID_SIZE + GRID_SIZE * 0.5) - y;
        }
      }
    }
    const m = Math.hypot(bdx, bdy);
    return m > 0.01 ? { dx: bdx / m, dy: bdy / m } : null;
  }

  // Collisions & Line of Sight
  function circleRectPush(e, rx, ry, rw, rh, rad) {
    const cx = Math.max(rx, Math.min(e.x, rx + rw));
    const cy = Math.max(ry, Math.min(e.y, ry + rh));
    const dx = e.x - cx;
    const dy = e.y - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 < rad * rad) {
      const d = Math.sqrt(d2) || 0.001;
      e.x += (dx / d) * (rad - d);
      e.y += (dy / d) * (rad - d);
      return true;
    }
    return false;
  }

  function resolveEntityCollisions(e, rad) {
    let hit = false;
    const gs = DS.gameState;
    e.x = Math.max(rad + 4, Math.min(WORLD_W - rad - 4, e.x));
    e.y = Math.max(rad + 4, Math.min(WORLD_H - rad - 4, e.y));
    if (gs.mapId === 'bunker') {
      e.x = Math.max(52 + rad, Math.min(748 - rad, e.x));
      e.y = Math.max(52 + rad, Math.min(488 - rad, e.y));
    }
    for (const w of FLOOR_WALLS[e.floor] || []) {
      if (circleRectPush(e, w.x, w.y, w.w, w.h, rad)) hit = true;
    }
    for (const br of gs.barrels) {
      if (br.floor !== e.floor || br.dead || br.exploded) continue;
      const dx = e.x - br.x, dy = e.y - br.y, md = rad + 4.5, d2 = dx * dx + dy * dy;
      if (d2 > 0.001 && d2 < md * md) {
        const d = Math.sqrt(d2);
        e.x += (dx / d) * (md - d);
        e.y += (dy / d) * (md - d);
        hit = true;
      }
    }
    const oc = getOverclockPos(gs.mapId);
    if (e.floor === oc.floor) {
      const dx = e.x - oc.x, dy = e.y - oc.y, md = rad + 7, d2 = dx * dx + dy * dy;
      if (d2 > 0.001 && d2 < md * md) {
        const d = Math.sqrt(d2);
        e.x += (dx / d) * (md - d);
        e.y += (dy / d) * (md - d);
        hit = true;
      }
    }
    if (gs.mapId === 'city' && e.floor > 0 && !isOnFloorSlab(e.x, e.y, e.floor)) {
      if (e.floor === 1 && e.y > 224 && e.y < 346) {
        e.x = Math.max(SKYBRIDGE.x + 5, Math.min(SKYBRIDGE.x + SKYBRIDGE.w - 5, e.x));
      } else if (e.y < MAIN_BLDG.y + MAIN_BLDG.h + 6) {
        e.x = Math.max(MAIN_BLDG.x + 10, Math.min(MAIN_BLDG.x + MAIN_BLDG.w - 10, e.x));
        e.y = Math.max(MAIN_BLDG.y + 10, Math.min(MAIN_BLDG.y + MAIN_BLDG.h - 10, e.y));
      }
    }
    let onSt = false;
    for (const st of DS.STAIRWELLS) {
      if (e.floor !== st.floorLow && e.floor !== st.floorHigh) continue;
      if (e.x >= st.x && e.x <= st.x + st.w && e.y >= st.y - 4 && e.y <= st.y + st.h + 4) {
        onSt = true;
        const t = Math.max(0, Math.min(1, (st.entryLowY - e.y) / (st.entryLowY - st.entryHighY)));
        e.z = (st.floorLow + t) * FLOOR_HEIGHT;
        if (e.floor === st.floorLow && t > 0.56) e.floor = st.floorHigh;
        else if (e.floor === st.floorHigh && t < 0.44) e.floor = st.floorLow;
        break;
      }
    }
    if (!onSt) e.z = e.floor * FLOOR_HEIGHT;
    return hit;
  }

  function segRect(x1, y1, x2, y2, rx, ry, rw, rh) {
    let t0 = 0, t1 = 1;
    const dx = x2 - x1, dy = y2 - y1;
    const p = [-dx, dx, -dy, dy];
    const q = [x1 - rx, rx + rw - x1, y1 - ry, ry + rh - y1];
    for (let i = 0; i < 4; i++) {
      if (p[i] === 0) {
        if (q[i] < 0) return false;
      } else {
        const r = q[i] / p[i];
        if (p[i] < 0) {
          if (r > t1) return false;
          if (r > t0) t0 = r;
        } else {
          if (r < t0) return false;
          if (r < t1) t1 = r;
        }
      }
    }
    return t0 <= t1;
  }

  function hasLineOfSight(x1, y1, x2, y2, f) {
    for (const w of FLOOR_WALLS[f] || []) {
      if (w.kind === 'ledge_low' || w.kind === 'ledge' || w.kind === 'barrier' || w.kind === 'sandbag') continue;
      if (segRect(x1, y1, x2, y2, w.x, w.y, w.w, w.h)) return false;
    }
    return true;
  }

  loadMapGeometry('city');

  Object.assign(DS, {
    MAIN_BLDG, OUTPOST, SKYBRIDGE, CITY_STAIRS, FLOOR_WALLS,
    getOverclockPos, isOnFloorSlab, loadMapGeometry,
    rebuildFlowField, getFlowDirection,
    circleRectPush, resolveEntityCollisions, segRect, hasLineOfSight
  });
})();
