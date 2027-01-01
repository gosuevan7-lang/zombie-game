window.DS = window.DS || {};

(() => {
  'use strict';

  const DS = window.DS;
  const C = DS.CONST;

  const input = {
    keys: Object.create(null),
    mouseScreenX: 160, mouseScreenY: 90, mouseDown: false, touchFireHeld: false,
    joyL: { active:false, id:null, ox:0, oy:0, dx:0, dy:0, mag:0 },
    joyR: { active:false, id:null, ox:0, oy:0, dx:0, dy:0, mag:0 }
  };

  let selectedClass = 'assault';
  let selectedMap = 'city';
  let selectedDiff = 'normal';
  let selectedGadget = (DS.storage && DS.storage.getGadget) ? DS.storage.getGadget() : 'cluster_frag';
  let playMode = 'solo';
  let armoryTab = 'class';
  let wepFilter = 'all';
  let manualTab = 'evolutions';
  let allowPortrait = false;
  let versionTaps = 0, versionTapTimer = null;
  let lastHudWepKey = '';
  let streakEl = null, streakHideTimer = null;
  let lastWheelTs = 0;
  let selectedDraftElemIdx = -1;
  let currentDraftChoices = [];
  let currentDraftWave = 1;

  const ALL_SCREENS = [
    'scr-menu','scr-play','scr-armory','scr-manual','scr-match-shop',
    'scr-draft','scr-settings','scr-overclock','scr-disconnect','scr-end'
  ];

  const PERK_META = {
    ricochet:        { icon:'⤮', tag:'WALL BOUNCE',    unit:v => '+' + v + ' BOUNCE' },
    chain:           { icon:'⚡', tag:'ARC LIGHTNING',  unit:v => v + ' TARGETS' },
    incendiary:      { icon:'🔥', tag:'BURN DOT',       unit:v => '+' + v + ' DPS' },
    leech:           { icon:'🛡', tag:'ARMOR ON KILL',  unit:v => '+' + v + ' AR' },
    cryo_nova:       { icon:'❄', tag:'RELOAD FREEZE',  unit:v => v + 'px NOVA' },
    choke:           { icon:'◎', tag:'TIGHT SPREAD',   unit:v => '+' + v + '% DMG' },
    cluster:         { icon:'💥', tag:'BOMBLETS',       unit:v => '+' + v + ' BOMBS' },
    pierce:          { icon:'➤', tag:'ARMOR PIERCE',   unit:v => '+' + v + ' PIERCE' },
    vitality:        { icon:'❤', tag:'MAX HP' },
    armor_cap:       { icon:'🛡', tag:'MAX ARMOR' },
    damage:          { icon:'⚔', tag:'WEAPON DMG' },
    ap_core:         { icon:'◆', tag:'ARMOR PIERCE' },
    mag_size:        { icon:'▤', tag:'MAGAZINE' },
    reload_spd:      { icon:'↻', tag:'RELOAD SPD' },
    mobility:        { icon:'➤', tag:'MOBILITY' },
    wall_ricochet:   { icon:'⤮', tag:'WALL BOUNCE' },
    chain_bounce:    { icon:'⤴', tag:'ZOMBIE BOUNCE' },
    multishot:       { icon:'⋮', tag:'EXTRA SHOT' },
    shrapnel:        { icon:'✺', tag:'KILL BURST' },
    explosive_rounds:{ icon:'💥', tag:'BLAST SHOT' },
    leech_plating:   { icon:'🛡', tag:'KILL ARMOR' },
    elem_physical:   { icon:'◈', tag:'PHYSICAL' },
    elem_fire:       { icon:'🔥', tag:'FIRE' },
    elem_ice:        { icon:'❄', tag:'ICE' },
    elem_energy:     { icon:'⚡', tag:'ENERGY' },
    elem_chemical:   { icon:'☣', tag:'CHEMICAL' }
  };

  const BESTIARY_LIST = [
    { t:'walker',          n:'SHAMBLER',        r:'SWARM 1.0X',   badges:[['HEADSHOT',''],['ANY GUN','']] },
    { t:'walker_kevlar',   n:'KEVLAR WALKER',   r:'ARMORED 1.0X', badges:[['PIERCE',''],['BLAST','blast']] },
    { t:'runner',          n:'SPRINTER',        r:'FLANK 1.0X',   badges:[['BLAST','blast'],['CRYO','ice']] },
    { t:'runner_kevlar',   n:'RIOT SPRINTER',   r:'ARMORED 1.0X', badges:[['PIERCE',''],['FIRE','fire']] },
    { t:'spitter',         n:'ACID SPITTER',    r:'RANGED 1.0X',  badges:[['SNIPER',''],['HIGH GROUND','gold']] },
    { t:'tank',            n:'BRUTE TANK',      r:'HEAVY 1.4X',   badges:[['PIERCE',''],['FIRE','fire']] },
    { t:'phalanx',         n:'PHALANX SHIELD',  r:'HEAVY 1.4X',   badges:[['PIERCE',''],['FLANK','gold']] },
    { t:'breacher',        n:'BREACHER',        r:'EXPLOSIVE',    badges:[['HIGH GROUND','gold'],['KEEP RANGE','blast']] },
    { t:'commander',       n:'COMMANDER',       r:'HEAVY 1.4X',   badges:[['FOCUS FIRE','blast'],['SNIPER','']] },
    { t:'leaper',          n:'HUNTER LEAPER',   r:'DASH ATTACK',  badges:[['DASH DODGE',''],['CRYO','ice']] },
    { t:'spawner',         n:'BROOD SPAWNER',   r:'HEAVY 1.5X',   badges:[['FIRE','fire'],['BLAST','blast']] },
    { t:'mini_juggernaut', n:'IRON JUGGERNAUT', r:'MINI 1.75X',   cls:'mini', badges:[['EOD COLLAR','gold'],['PIERCE','']] },
    { t:'mini_weaver',     n:'BLIGHT WEAVER',   r:'MINI 1.75X',   cls:'mini', badges:[['CHEM -65%','ice'],['FIRE +35%','fire']] },
    { t:'boss_brute',      n:'THE BRUTE',       r:'BOSS 2.8X',    cls:'boss', badges:[['BONE CLUB','blast'],['DASH DODGE','']] },
    { t:'boss_queen',      n:'SPITTER QUEEN',   r:'BOSS 2.8X',    cls:'boss', badges:[['CHEM -65%','ice'],['FIRE +35%','fire']] },
    { t:'boss_stalker',    n:'THE STALKER',     r:'BOSS 2.8X',    cls:'boss', badges:[['TWIN BLADES','blast'],['CRYO','ice']] },
    { t:'boss_overlord',   n:'THE OVERLORD',    r:'BOSS 2.8X',    cls:'boss', badges:[['DREAD AURA','mythic'],['HIGH GROUND','gold']] },
    { t:'boss_goliath',    n:'CYBER-GOLIATH',   r:'W50 2.8X',     cls:'boss', badges:[['90° SHIELD',''],['WASP/FLANK','gold']] },
    { t:'boss_archon',     n:'NECRO-ARCHON',    r:'W100 2.8X',    cls:'boss', badges:[['LEVITATES','mythic'],['3 ORBS','blast']] }
  ];

  function blitWeaponToCanvas(cv, weaponKey) {
    if (!cv || !DS.getWeaponSprite) return;
    const spr = DS.getWeaponSprite(weaponKey);
    const c2 = cv.getContext('2d');
    c2.imageSmoothingEnabled = false;
    c2.clearRect(0, 0, cv.width, cv.height);
    const scale = Math.min(cv.width / 32, cv.height / 16);
    const dw = Math.round(32 * scale), dh = Math.round(16 * scale);
    c2.drawImage(spr, Math.round((cv.width - dw) * 0.5), Math.round((cv.height - dh) * 0.5), dw, dh);
  }

  function showKillStreak(name, bonusCr, color = '#38d2ff') {
    if (!streakEl) {
      streakEl = document.createElement('div');
      streakEl.id = 'kill-streak-toast';
      streakEl.style.cssText = 'position:fixed;top:16%;left:50%;transform:translateX(-50%);z-index:19;pointer-events:none;padding:4px 14px;font:900 12px/1.2 monospace;letter-spacing:1.6px;background:rgba(10,14,20,0.92);border-top:2px solid #38d2ff;border-bottom:2px solid #38d2ff;color:#fff;white-space:nowrap;box-shadow:0 0 18px rgba(0,0,0,0.75);';
      document.body.appendChild(streakEl);
    }
    streakEl.style.borderColor = color;
    streakEl.style.color = color;
    streakEl.innerHTML = name + ' <span style="color:#ffd447;margin-left:6px;">+' + bonusCr + ' CR</span>';
    streakEl.style.display = 'block';
    clearTimeout(streakHideTimer);
    streakHideTimer = setTimeout(() => { if (streakEl) streakEl.style.display = 'none'; }, 1650);
  }

  function isAnyModalOpen() {
    for (const sid of ALL_SCREENS) {
      if (sid === 'scr-menu') continue;
      const el = document.getElementById(sid);
      if (el && !el.classList.contains('hidden')) return true;
    }
    return false;
  }

  function showScreen(id) {
    for (const sid of ALL_SCREENS) {
      if (sid === 'scr-draft') continue;
      const el = document.getElementById(sid);
      if (el) el.classList.toggle('hidden', sid !== id);
    }
    if (id === 'scr-menu' || id === 'scr-play' || id === 'scr-armory' || id === 'scr-manual') {
      document.getElementById('hud').classList.add('hidden');
      document.getElementById('controls-layer').classList.add('hidden');
      resetJoysticks();
      if (DS.Audio && !DS.fx.running) DS.Audio.setMusicState('menu');
    }
    if (id === 'scr-armory' && armoryTab === 'class') setTimeout(drawSkillConnectors, 30);
    if (DS.audio) DS.audio.play('ui', false);
  }

  function hideAllModals() {
    for (const sid of ALL_SCREENS) {
      if (sid === 'scr-menu' || sid === 'scr-draft') continue;
      const el = document.getElementById(sid);
      if (el) el.classList.add('hidden');
    }
  }

  function showToast(msg) {
    DS.fx.bannerTimer = 2.6;
    const el = document.getElementById('wave-toast');
    if (el) { el.textContent = msg; el.classList.remove('hidden'); }
  }

  function showReconnectBanner(msg) {
    const el = document.getElementById('reconnect-banner');
    const txt = document.getElementById('reconnect-banner-txt');
    if (txt) txt.textContent = msg || 'CONNECTION LOST — RECONNECTING...';
    if (el) el.classList.remove('hidden');
  }
  function hideReconnectBanner() { const el = document.getElementById('reconnect-banner'); if (el) el.classList.add('hidden'); }
  function syncDevHudButton() { const btn = document.getElementById('btn-hud-dev'); if (btn) btn.classList.toggle('hidden', !DS.DEV_MODE); }

  function updatePingUI() {
    const lobbyBadge = document.getElementById('lobby-ping-badge');
    const hudPing = document.getElementById('hud-ping');
    const ms = DS.net.pingMs || 0, mode = DS.net.mode;
    if (lobbyBadge) {
      if (mode === 'solo') { lobbyBadge.textContent = 'PING: LOCAL'; lobbyBadge.className = 'ping-pill'; }
      else if (mode === 'host') { lobbyBadge.textContent = 'HOST • ' + DS.net.conns.size + ' PEER' + (DS.net.conns.size === 1 ? '' : 'S'); lobbyBadge.className = 'ping-pill'; }
      else { lobbyBadge.textContent = ms > 0 ? ('PING: ' + ms + 'ms') : 'PING: ...'; lobbyBadge.className = 'ping-pill' + (ms > 180 ? ' bad' : ms > 95 ? ' warn' : ''); }
    }
    if (hudPing) {
      if (mode === 'client' && ms > 0) { hudPing.classList.remove('hidden'); hudPing.textContent = ms + 'ms'; hudPing.style.color = ms > 180 ? '#ff7a7a' : ms > 95 ? '#ffe07d' : '#82f3aa'; }
      else hudPing.classList.add('hidden');
    }
  }

  function refreshMenuMeta() {
    const cs = DS.storage.getCallsign(), meta = DS.storage.getMeta();
    const spent = DS.getAssaultSpent(meta.skills), availSp = Math.max(0, meta.assaultLevel - spent), isPromoted = (meta.skills.siege_eng || 0) >= 1;
    const badge = document.getElementById('menu-callsign-badge'); if (badge) badge.textContent = cs + ' // ASSAULT LV. ' + meta.assaultLevel;
    const emblem = document.getElementById('menu-lvl-emblem'); if (emblem) emblem.textContent = 'L' + meta.assaultLevel;
    const xpBar = document.getElementById('menu-xp-bar'); if (xpBar) xpBar.style.width = (meta.assaultLevel >= C.MAX_ASSAULT_LEVEL ? 100 : Math.min(100, (meta.assaultXp / DS.xpForLevel(meta.assaultLevel)) * 100)) + '%';
    const bw = document.getElementById('menu-best-wave'); if (bw) bw.textContent = 'BEST: ' + DS.storage.getBestWave() + 'W';
    const promo = document.getElementById('menu-promo-status'); if (promo) { promo.textContent = isPromoted ? '[SIEGE ENGINEER]' : 'ASSAULT'; promo.style.color = isPromoted ? 'var(--gold)' : 'var(--cyan)'; }
    const spLbl = document.getElementById('menu-sp-lbl'); if (spLbl) spLbl.textContent = 'SP: ' + availSp;
    const crPill = document.getElementById('menu-cr-pill'); if (crPill) crPill.textContent = meta.credits.toLocaleString() + ' CR';
    const pMeta = document.getElementById('play-meta-badge'); if (pMeta) pMeta.textContent = meta.credits.toLocaleString() + ' CR';
    const aMeta = document.getElementById('armory-credits-lbl'); if (aMeta) aMeta.textContent = meta.credits.toLocaleString() + ' CR';
  }

  function renderGadgetPills(containerId, onAfterSelect = null) {
    const el = document.getElementById(containerId); if (!el || !DS.GADGET_LIST) return;
    el.innerHTML = DS.GADGET_LIST.map(g =>
      '<button class="gadget-btn ' + (selectedGadget === g.id ? 'selected' : '') + '" data-gid="' + g.id + '" title="' + g.desc + '">' +
        '<span class="g-ico">' + g.icon + '</span><span>' + g.short + '</span><small>' + g.cd + 's</small>' +
      '</button>'
    ).join('');
    el.querySelectorAll('.gadget-btn').forEach(btn => {
      btn.onclick = () => {
        selectedGadget = DS.storage.saveGadget(btn.dataset.gid); DS.audio.play('ui', false);
        const cdLbl = document.getElementById('play-gadget-cd-lbl');
        if (cdLbl && DS.GADGETS[selectedGadget]) cdLbl.textContent = DS.GADGETS[selectedGadget].cd + 's • ' + DS.GADGETS[selectedGadget].name;
        renderGadgetPills('play-gadget-pills', onAfterSelect);
        renderGadgetPills('armory-gadget-pills', onAfterSelect);
        if (onAfterSelect) onAfterSelect(selectedGadget);
      };
    });
  }

  function isFullscreen() { return !!(document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement); }
  function updateFsBtns() {
    const b1 = document.getElementById('btn-menu-fs'), b2 = document.getElementById('btn-settings-fs');
    if (b1) b1.textContent = isFullscreen() ? '✕' : '⛶';
    if (b2) b2.textContent = isFullscreen() ? '✕ EXIT FULL' : '⛶ FULLSCREEN';
  }
  function requestLandscapeFS() {
    const el = document.documentElement, req = el.requestFullscreen || el.webkitRequestFullscreen || el.mozRequestFullScreen;
    if (req) Promise.resolve(req.call(el)).then(() => { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); }).catch(() => {});
  }
  function enterFullscreenIfMobile() { if ((('ontouchstart' in window) || navigator.maxTouchPoints > 0 || window.innerWidth <= 900) && !isFullscreen()) requestLandscapeFS(); }
  function toggleFullscreen() {
    DS.audio.ensure();
    if (isFullscreen()) { const ex = document.exitFullscreen || document.webkitExitFullscreen || document.mozCancelFullScreen; if (ex) Promise.resolve(ex.call(document)).catch(() => {}); if (screen.orientation && screen.orientation.unlock) { try { screen.orientation.unlock(); } catch {} } }
    else requestLandscapeFS();
  }

  function checkOrientation() {
    const isPort = window.innerHeight > window.innerWidth && (DS.fx.isTouch || window.innerWidth <= 820);
    document.getElementById('rotate-overlay').classList.toggle('hidden', !isPort || allowPortrait);
    if (!document.getElementById('scr-armory').classList.contains('hidden') && armoryTab === 'class') drawSkillConnectors();
  }

  function enableTouchUI() {
    if (DS.fx.isTouch) return;
    DS.fx.isTouch = true;
    document.getElementById('joy-left').classList.remove('hidden');
    document.getElementById('joy-right').classList.remove('hidden');
    document.getElementById('controls-layer').classList.remove('is-desktop');
    syncTouchShootBtn(); checkOrientation();
  }
  function syncTouchShootBtn() { const sb = document.getElementById('btn-shoot-hud'); if (sb) sb.classList.toggle('hidden', !(DS.fx.isTouch && !DS.settings.autoFire)); }

  function resetStick(js, zoneId, stickId) {
    js.active = false; js.id = null; js.dx = 0; js.dy = 0; js.mag = 0;
    const zEl = document.getElementById(zoneId), sEl = document.getElementById(stickId);
    if (zEl) { zEl.classList.remove('active'); zEl.style.left = ''; zEl.style.right = ''; zEl.style.top = ''; zEl.style.bottom = ''; }
    if (sEl) sEl.style.transform = 'translate(-50%, -50%)';
  }
  function resetJoysticks() { resetStick(input.joyL, 'joy-left', 'stick-left'); resetStick(input.joyR, 'joy-right', 'stick-right'); input.touchFireHeld = false; }
  function updateFloatingStick(js, zoneId, stickId, cx, cy) {
    const maxR = 32; let dx = cx - js.ox, dy = cy - js.oy; const d = Math.hypot(dx, dy);
    if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
    js.dx = dx / maxR; js.dy = dy / maxR; js.mag = Math.min(1, d / maxR);
    const sEl = document.getElementById(stickId); if (sEl) sEl.style.transform = 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px))';
  }
  function activateFloatingStick(js, zoneId, stickId, pid, cx, cy) {
    js.active = true; js.id = pid; js.ox = cx; js.oy = cy; js.dx = 0; js.dy = 0; js.mag = 0;
    const zEl = document.getElementById(zoneId);
    if (zEl) { zEl.classList.remove('hidden'); zEl.classList.add('active'); zEl.style.left = (cx - 48) + 'px'; zEl.style.top = (cy - 48) + 'px'; zEl.style.right = 'auto'; zEl.style.bottom = 'auto'; }
    updateFloatingStick(js, zoneId, stickId, cx, cy);
  }

  function renderPlayLobby() {
    const net = DS.net, isClient = net.mode === 'client', isHost = net.mode === 'host';
    if (isClient) playMode = 'join'; else if (isHost) playMode = 'host';
    document.querySelectorAll('#play-mode-tabs .btn').forEach(b => b.classList.toggle('active', b.dataset.pmode === playMode));

    const coopBar = document.getElementById('play-coop-bar'), hostBox = document.getElementById('coop-host-box'), joinBox = document.getElementById('coop-join-box');
    if (playMode === 'solo') coopBar.classList.add('hidden');
    else if (playMode === 'host') { coopBar.classList.remove('hidden'); hostBox.classList.remove('hidden'); joinBox.classList.add('hidden'); document.getElementById('lobby-room-code').textContent = net.roomCode || '------'; document.getElementById('lobby-msg').textContent = net.lobbyRoster.length + ' / 4 Ready'; }
    else { coopBar.classList.remove('hidden'); hostBox.classList.toggle('hidden', !isClient); joinBox.classList.toggle('hidden', isClient); if (isClient) { document.getElementById('lobby-room-code').textContent = net.roomCode || '------'; document.getElementById('lobby-msg').textContent = 'Connected — waiting for Host'; } }

    const activeMapId = (isHost || isClient) ? (net.lobbyMap || selectedMap) : selectedMap;
    const activeDiff = (isHost || isClient) ? (net.lobbyDiff || selectedDiff) : selectedDiff;
    const canEditMapDiff = !isClient, mapObj = DS.MAPS.find(m => m.id === activeMapId) || DS.MAPS[0];
    document.getElementById('lobby-map-lock').textContent = isClient ? 'LOCKED TO HOST' : (isHost ? 'HOST CONTROL' : 'SELECT SECTOR');
    document.getElementById('lobby-diff-lock').textContent = isClient ? 'LOCKED TO HOST' : 'SELECT TIER';
    document.getElementById('play-map-title').textContent = mapObj.name;
    document.getElementById('play-map-meta').textContent = mapObj.id === 'city' ? '2000×1500 • 4-LANE LOOP • 150PX RAMPS' : (mapObj.id === 'bunker' ? 'BLACKOUT & CANDLES' : 'WATCHTOWER & APC');
    const prevCv = document.getElementById('play-map-preview'); if (prevCv && DS.art && DS.art.drawMapPreview) DS.art.drawMapPreview(prevCv, activeMapId);

    document.getElementById('play-map-list').innerHTML = DS.MAPS.map(m =>
      '<button class="map-card ' + (activeMapId === m.id ? 'selected' : '') + '" data-mid="' + m.id + '" ' + (canEditMapDiff ? '' : 'disabled') + '><h4>' + m.name.replace('OVERGROWN PERIMETER ','').replace('RUINED ','') + '</h4><span>' + m.floors + 'F' + (m.id === 'city' ? ' • 2000×1500' : '') + '</span></button>'
    ).join('');
    if (canEditMapDiff) document.querySelectorAll('#play-map-list .map-card').forEach(btn => { btn.onclick = () => { selectedMap = btn.dataset.mid; if (isHost) DS.net.setMap(selectedMap); DS.audio.play('ui'); renderPlayLobby(); }; });

    document.getElementById('play-diff-pills').innerHTML = Object.values(DS.DIFFICULTIES).map(d =>
      '<button class="btn ' + (activeDiff === d.id ? 'selected' : '') + '" data-diff="' + d.id + '" ' + (canEditMapDiff ? '' : 'disabled') + '>' + d.label + '</button>'
    ).join('');
    if (canEditMapDiff) document.querySelectorAll('#play-diff-pills .btn').forEach(btn => { btn.onclick = () => { selectedDiff = btn.dataset.diff; if (isHost) DS.net.setDifficulty(selectedDiff); DS.audio.play('ui'); renderPlayLobby(); }; });

    const meta = DS.storage.getMeta(), isSiege = (meta.skills.siege_eng || 0) >= 1;
    document.getElementById('play-class-role-tag').textContent = (selectedClass === 'assault' && isSiege) ? '[SIEGE ENGINEER]' : (DS.CLASSES[selectedClass].role || '').toUpperCase();
    document.getElementById('play-class-grid').innerHTML = Object.values(DS.CLASSES).map(c => {
      const lv = c.id === 'assault' ? meta.assaultLevel : 1;
      const promoHtml = (c.id === 'assault' && isSiege) ? '<span class="cls-promo-pill">[SIEGE ENGINEER]</span>' : '';
      return '<button class="cls-card ' + (selectedClass === c.id ? 'selected' : '') + '" data-cid="' + c.id + '"><canvas class="cls-port-cv px-canvas" width="48" height="48" data-port-class="' + c.id + '"></canvas><div class="cls-card-info"><b>' + c.name + '</b><span class="cls-lv-pill">LV. ' + lv + '</span>' + promoHtml + '<small>' + DS.WEAPONS[c.primaryKey].short + ' • ' + c.skillLabel + '</small></div></button>';
    }).join('');
    document.querySelectorAll('#play-class-grid .cls-card').forEach(btn => { btn.onclick = () => { selectedClass = btn.dataset.cid; if (isHost || isClient) DS.net.changeClass(selectedClass); DS.audio.play('ui'); renderPlayLobby(); }; });
    if (DS.art && DS.art.drawPortrait) document.querySelectorAll('#play-class-grid canvas[data-port-class]').forEach(cv => DS.art.drawPortrait(cv, cv.dataset.portClass));

    const cdLbl = document.getElementById('play-gadget-cd-lbl'); if (cdLbl && DS.GADGETS[selectedGadget]) cdLbl.textContent = DS.GADGETS[selectedGadget].cd + 's • ' + DS.GADGETS[selectedGadget].name;
    renderGadgetPills('play-gadget-pills');

    const roster = (isHost || isClient) ? net.lobbyRoster : [{ id:1, name:DS.storage.getCallsign(), classId:selectedClass, isHost:true, ready:true }];
    document.getElementById('roster-count-lbl').textContent = roster.length + ' / 4';
    let rHtml = '';
    for (let i = 0; i < 4; i++) {
      const m = roster[i];
      if (m) {
        const cls = DS.CLASSES[m.classId] || DS.CLASSES.assault;
        const badge = m.disconnected ? '<span class="badge-recon">RECON</span>' : '<span class="badge-ready">' + (m.isHost ? 'HOST' : 'RDY') + '</span>';
        rHtml += '<div class="slot-card ' + (m.id === net.localPlayerId || (!isHost && !isClient && i === 0) ? 'you' : '') + '"><div class="slot-head"><span>' + m.name + '</span>' + badge + '</div><div class="slot-cls">' + cls.name.split(' ')[0] + '</div></div>';
      } else {
        rHtml += '<div class="slot-card empty"><div class="slot-head"><span>SLOT ' + (i + 1) + '</span></div><div class="mini-lbl">OPEN</div></div>';
      }
    }
    document.getElementById('lobby-squad-grid').innerHTML = rHtml;

    const deployBtn = document.getElementById('btn-play-deploy');
    if (playMode === 'join') { deployBtn.disabled = true; deployBtn.textContent = isClient ? 'WAITING FOR HOST...' : 'CONNECT TO A ROOM'; }
    else { deployBtn.disabled = false; deployBtn.textContent = 'DEPLOY / START MATCH'; }
    refreshMenuMeta(); updatePingUI();
  }

  function renderLobby() { renderPlayLobby(); }

  function renderArmory() {
    refreshMenuMeta();
    document.querySelectorAll('#armory-tabs-bar .btn').forEach(b => b.classList.toggle('active', b.dataset.atab === armoryTab));
    document.getElementById('armory-tab-class').classList.toggle('hidden', armoryTab !== 'class');
    document.getElementById('armory-tab-weapons').classList.toggle('hidden', armoryTab !== 'weapons');
    document.getElementById('armory-tab-lab').classList.toggle('hidden', armoryTab !== 'lab');
    document.getElementById('btn-skill-respec').classList.toggle('hidden', armoryTab !== 'class');
    if (armoryTab === 'class') renderArmoryClassTab(); else if (armoryTab === 'weapons') renderArsenalTab(); else renderLabTab();
  }

  function renderArmoryClassTab() {
    const meta = DS.storage.getMeta(), spent = DS.getAssaultSpent(meta.skills), avail = Math.max(0, meta.assaultLevel - spent), needXp = DS.xpForLevel(meta.assaultLevel), isMax = meta.assaultLevel >= C.MAX_ASSAULT_LEVEL;
    document.getElementById('armory-class-pills').innerHTML = Object.values(DS.CLASSES).map(c =>
      '<button class="btn ' + (selectedClass === c.id ? 'active' : '') + '" data-cid="' + c.id + '">' + c.name.split(' ')[0] + '</button>'
    ).join('');
    document.querySelectorAll('#armory-class-pills .btn').forEach(b => { b.onclick = () => { selectedClass = b.dataset.cid; DS.audio.play('ui'); renderArmoryClassTab(); }; });
    const c = DS.CLASSES[selectedClass], pri = DS.WEAPONS[c.primaryKey];
    const bar = (l, v) => '<div class="stat-row"><span>' + l + '</span><div class="stat-bar"><div class="stat-fill" style="width:' + v + '%"></div></div><span>' + v + '</span></div>';
    document.getElementById('armory-class-stats').innerHTML = bar('HEALTH', c.stats.health) + bar('SPEED', c.stats.speed) + bar('ARMOR', c.stats.armor) + bar('RELOAD', c.stats.reload) +
      '<div style="margin-top:4px;font-size:8px;color:var(--muted);line-height:1.3;"><b style="color:var(--cyan);">' + pri.short + '</b> • <b style="color:var(--amber);">' + c.skillLabel + '</b>: ' + c.skillDesc + '</div>';
    renderGadgetPills('armory-gadget-pills');
    document.getElementById('skill-lv-lbl').textContent = 'LV. ' + meta.assaultLevel + ' / ' + C.MAX_ASSAULT_LEVEL + ' • ' + (isMax ? 'MAX' : (meta.assaultXp + '/' + needXp + ' XP'));
    document.getElementById('skill-sp-lbl').textContent = avail + ' SP';
    document.getElementById('skill-xp-fill').style.width = isMax ? '100%' : (Math.min(100, (meta.assaultXp / needXp) * 100) + '%');
    const promoTag = document.getElementById('skill-promo-tag'); if (promoTag) promoTag.textContent = (meta.skills.siege_eng >= 1) ? '★ SIEGE ENGINEER ACTIVE' : '→ SIEGE ENGINEER';
    const mkNode = id => {
      const node = DS.ASSAULT_SKILL_TREE.find(n => n.id === id); if (!node) return '';
      const cur = meta.skills[id] || 0, maxed = cur >= node.maxRank; let reqOk = true;
      if (node.req) for (const [rk, rv] of Object.entries(node.req)) if ((meta.skills[rk] || 0) < rv) { reqOk = false; break; }
      const cost = (maxed || DS.DEV_MODE || isMax) ? 0 : node.costs[cur], canBuy = !maxed && reqOk && (DS.DEV_MODE || isMax || avail >= cost);
      const stCls = maxed ? 'unlocked' : (canBuy ? 'available' : (!reqOk ? 'locked' : (node.tier === 'promo' ? 'promo' : '')));
      return '<button class="rpg-node ' + stCls + '" data-skill-node="' + node.id + '">' +
        '<div class="rpg-node-head"><span class="rpg-node-title">' + node.name.replace('SKY-ARCING ','').replace('REINFORCED ','').replace('SHOULDER ','') + '</span><span class="rpg-rank-pill">' + cur + '/' + node.maxRank + '</span></div>' +
        '<div class="rpg-node-effect">' + (maxed ? node.rankLabels[cur - 1] : node.rankLabels[cur]) + '</div>' +
        '<div class="rpg-node-foot"><span style="color:' + (maxed ? 'var(--hp)' : (reqOk ? 'var(--gold)' : 'var(--muted)')) + ';">' + (maxed ? 'MAXED' : (reqOk ? (cost + ' SP') : 'LOCKED')) + '</span><span style="color:' + (canBuy ? 'var(--cyan)' : 'var(--muted)') + ';">' + (maxed ? '✓' : (canBuy ? '+ RANK UP' : '')) + '</span></div>' +
        '</button>';
    };
    document.getElementById('rpg-row-1').innerHTML = mkNode('momentum') + mkNode('sentry');
    document.getElementById('rpg-row-2').innerHTML = mkNode('siege_eng');
    document.getElementById('rpg-row-3').innerHTML = mkNode('titan_mech');
    document.getElementById('rpg-row-4').innerHTML = mkNode('mech_missiles') + mkNode('mech_plating') + mkNode('mech_pods');
    document.getElementById('rpg-row-5').innerHTML = mkNode('mech_drones');
    document.querySelectorAll('#rpg-tree-stage .rpg-node').forEach(btn => { btn.onclick = () => { const res = DS.storage.upgradeSkill(btn.dataset.skillNode); if (res.ok) { DS.audio.play('perk_buy', false); refreshMenuMeta(); renderArmoryClassTab(); } else DS.audio.play('hurt', false); }; });
    requestAnimationFrame(drawSkillConnectors);
  }

  function drawSkillConnectors() {
    const stage = document.getElementById('rpg-tree-stage'), svg = document.getElementById('rpg-tree-svg'); if (!stage || !svg) return;
    const sr = stage.getBoundingClientRect(); if (sr.width === 0 || sr.height === 0) return;
    const meta = DS.storage.getMeta(); svg.setAttribute('viewBox', '0 0 ' + Math.round(sr.width) + ' ' + Math.round(sr.height));
    let lines = '';
    for (const [aId, bId] of [['momentum','siege_eng'],['sentry','siege_eng'],['siege_eng','titan_mech'],['titan_mech','mech_missiles'],['titan_mech','mech_plating'],['titan_mech','mech_pods'],['titan_mech','mech_drones']]) {
      const aEl = stage.querySelector('[data-skill-node="' + aId + '"]'), bEl = stage.querySelector('[data-skill-node="' + bId + '"]'); if (!aEl || !bEl) continue;
      const ar = aEl.getBoundingClientRect(), br = bEl.getBoundingClientRect();
      const x1 = ar.left - sr.left + ar.width * 0.5, y1 = ar.bottom - sr.top, x2 = br.left - sr.left + br.width * 0.5, y2 = br.top - sr.top, my = (y1 + y2) * 0.5, lit = (meta.skills[aId] || 0) > 0;
      lines += '<path d="M' + x1 + ',' + y1 + ' C' + x1 + ',' + my + ' ' + x2 + ',' + my + ' ' + x2 + ',' + y2 + '" fill="none" stroke="' + (lit ? '#f29b29' : 'rgba(112,132,156,0.42)') + '" stroke-width="' + (lit ? '2.5' : '1.5') + '" ' + (lit ? 'style="filter:drop-shadow(0 0 4px rgba(242,155,41,0.8));"' : '') + '/>';
    }
    svg.innerHTML = lines;
  }

  function renderArsenalTab() {
    document.querySelectorAll('#wep-filter-pills .btn').forEach(b => b.classList.toggle('active', b.dataset.wflt === wepFilter));
    const list = Object.values(DS.WEAPONS).filter(w => !w.starter && (wepFilter === 'all' || wepFilter === ('tier' + w.tier)));
    const el = document.getElementById('arsenal-grid');
    el.innerHTML = list.map(w => {
      const isCrate = DS.CRATE_WEAPONS.includes(w.key), rpm = Math.round(60 / w.fireRate), totalDmg = w.damage * w.pellets;
      const pierceVal = w.kind === 'rail' ? 10 : (w.kind === 'sniper' || w.kind === 'cryo_bolt' || w.kind === 'flame_bolt') ? 6 : w.kind === 'gauss' ? 5 : (w.kind === 'flame' || w.kind === 'cryo' || w.kind === 'thermal' || w.kind === 'acid_spray') ? 6 : 1;
      const fClass = isCrate ? 'amber' : '';
      return '<div class="wep-card ' + (isCrate ? 'crate' : '') + '">' +
        '<div class="wep-card-head"><b>' + w.name + '</b><span class="wep-tier-tag">TIER ' + w.tier + ' • ' + w.price + ' PTS</span></div>' +
        '<div class="wep-sprite-box"><canvas class="px-canvas" width="64" height="32" data-wep-cv="' + w.key + '"></canvas></div>' +
        '<div class="stat-row"><span>DMG</span><div class="stat-bar"><div class="stat-fill ' + fClass + '" style="width:' + Math.min(100, Math.round((totalDmg / 220) * 100)) + '%"></div></div><span>' + totalDmg + '</span></div>' +
        '<div class="stat-row"><span>ROF</span><div class="stat-bar"><div class="stat-fill ' + fClass + '" style="width:' + Math.min(100, Math.round((rpm / 1400) * 100)) + '%"></div></div><span>' + rpm + '</span></div>' +
        '<div class="stat-row"><span>MAG</span><div class="stat-bar"><div class="stat-fill ' + fClass + '" style="width:' + Math.min(100, Math.round((w.magSize / 160) * 100)) + '%"></div></div><span>' + w.magSize + '</span></div>' +
        '<div class="stat-row"><span>PIERCE</span><div class="stat-bar"><div class="stat-fill ' + fClass + '" style="width:' + Math.min(100, Math.round((pierceVal / 10) * 100)) + '%"></div></div><span>' + pierceVal + '</span></div>' +
        '<div class="wep-oc-max">' + w.dmgType.toUpperCase() + ' • AP ' + Math.round(w.ap * 100) + '% • ' + w.trait + '</div>' +
      '</div>';
    }).join('');
    el.querySelectorAll('canvas[data-wep-cv]').forEach(cv => blitWeaponToCanvas(cv, cv.dataset.wepCv));
  }

  function renderLabTab() {
    const meta = DS.storage.getMeta(), cr = meta.credits, el = document.getElementById('lab-grid');
    el.innerHTML = DS.GLOBAL_LAB.map(u => {
      const cur = meta.lab[u.id] || 0, maxed = cur >= 5, cost = maxed ? 0 : DS.LAB_COSTS[cur], canBuy = !maxed && cr >= cost;
      const pips = [0,1,2,3,4].map(i => '<span class="lab-pip ' + (cur > i ? 'on' : '') + '"></span>').join('');
      return '<div class="lab-card"><div class="lab-head"><span class="lab-title">' + u.name + '</span><span class="mini-lbl gold-txt">LV. ' + cur + '/5</span></div><div class="lab-prog-wrap"><div class="lab-pips">' + pips + '</div></div><div class="lab-desc">' + u.desc + '</div><div class="lab-foot"><span class="lab-bonus">' + (cur > 0 ? u.fmt(cur) : 'BASE') + ' → ' + (maxed ? 'MAX' : u.fmt(cur + 1)) + '</span><button class="btn sm-btn ' + (canBuy ? 'primary' : '') + '" data-lab="' + u.id + '" ' + (canBuy ? '' : 'disabled') + '>' + (maxed ? 'MAXED' : (cost.toLocaleString() + ' CR')) + '</button></div></div>';
    }).join('');
    el.querySelectorAll('button[data-lab]').forEach(btn => { btn.onclick = () => { if (DS.storage.upgradeLab(btn.dataset.lab).ok) { DS.audio.play('perk_buy', false); refreshMenuMeta(); renderLabTab(); } }; });
  }

  function renderManual() {
    document.querySelectorAll('#manual-tabs-bar .btn').forEach(b => b.classList.toggle('active', b.dataset.mtab === manualTab));
    document.getElementById('manual-tab-evolutions').classList.toggle('hidden', manualTab !== 'evolutions');
    document.getElementById('manual-tab-perks').classList.toggle('hidden', manualTab !== 'perks');
    document.getElementById('manual-tab-bestiary').classList.toggle('hidden', manualTab !== 'bestiary');
    document.getElementById('manual-tab-mechanics').classList.toggle('hidden', manualTab !== 'mechanics');

    if (manualTab === 'evolutions') {
      const box = document.getElementById('manual-tab-evolutions');
      const damageTypes = Array.isArray(DS.DAMAGE_TYPES) ? DS.DAMAGE_TYPES : [];
      const weapons = Object.values(DS.WEAPONS || {});
      const typeCards = damageTypes.map(type => '<div class="evo-card"><div class="evo-title-row"><span>' + type.toUpperCase() + '</span></div><div class="evo-desc">Dedicated resistance, armor piercing, and target matchup rules.</div></div>').join('');
      const weaponCards = weapons.map(w =>
        '<article class="wep-card manual-weapon-card"><div class="wep-card-head"><b>' + w.name + '</b><span class="wep-tier-tag">' + (w.starter ? 'CLASS SIDEARM' : ('TIER ' + w.tier + ' • ' + w.price + ' PTS')) + '</span></div><div class="wep-sprite-box"><canvas class="px-canvas" width="64" height="32" data-wep-cv="' + w.key + '"></canvas></div><div class="wep-oc-max">' + String(w.dmgType || 'physical').toUpperCase() + ' • AP ' + Math.round((w.ap || 0) * 100) + '% • ' + w.magSize + ' RD • ' + (w.trait || 'TACTICAL WEAPON') + '</div></article>'
      ).join('');
      box.innerHTML = '<div class="manual-damage-grid">' + typeCards + '</div><h3 class="manual-section-title">FIELD ARSENAL</h3><div class="manual-weapons-grid">' + weaponCards + '</div>';
      box.querySelectorAll('canvas[data-wep-cv]').forEach(cv => blitWeaponToCanvas(cv, cv.dataset.wepCv));
    } else if (manualTab === 'perks') {
      document.getElementById('manual-tab-perks').innerHTML = DS.DRAFT_PERKS.map(p => {
        const m = PERK_META[p.id] || { icon:'◆', tag:'AUGMENT', unit:v => '+' + v };
        return '<div class="perk-gal-card"><div class="perk-gal-head"><div class="perk-gal-icon">' + m.icon + '</div><div><div>' + p.name + '</div><div class="mini-lbl cyan-txt">' + m.tag + '</div></div></div><div class="perk-gal-tiers"><div class="pg-tier">COMMON<br/>' + m.unit(p.vals.common) + '</div><div class="pg-tier rare">RARE<br/>' + m.unit(p.vals.rare) + '</div><div class="pg-tier mythic">MYTHIC<br/>' + m.unit(p.vals.mythic) + '</div></div></div>';
      }).join('');
    } else if (manualTab === 'bestiary') {
      document.getElementById('manual-tab-bestiary').innerHTML = BESTIARY_LIST.map(z => {
        const bHtml = z.badges.map(b => '<span class="trait-pill ' + b[1] + '">' + b[0] + '</span>').join('');
        return '<div class="beast-card ' + (z.cls || '') + '"><canvas class="px-canvas" width="64" height="64" data-beast-type="' + z.t + '"></canvas><b>' + z.n + '</b><span class="beast-role">' + z.r + '</span><div class="pill-row" style="justify-content:center;">' + bHtml + '</div></div>';
      }).join('');
    } else if (manualTab === 'mechanics') {
      document.getElementById('manual-tab-mechanics').innerHTML =
        '<div class="mech-card"><div class="mech-ico"><svg viewBox="0 0 40 40" width="38" height="38"><path d="M22 4 L9 22 H20 L18 36 L31 18 H20 Z" fill="#ffd447" stroke="#38d2ff" stroke-width="1.5"/></svg></div><div><h4>OVERCLOCK TIERS</h4><p>Upgrade an equipped weapon at the cyan station. Each tier increases damage, fire rate, magazine capacity and armor penetration.</p></div></div>' +
        '<div class="mech-card"><div class="mech-ico"><svg viewBox="0 0 40 40" width="38" height="38"><rect x="6" y="24" width="28" height="8" fill="#4f5b6b"/><rect x="12" y="12" width="16" height="8" fill="#38d2ff"/><path d="M20 4 L25 10 H15 Z" fill="#ffd447"/></svg></div><div><h4>HIGH GROUND &amp; 150PX RAMPS</h4><p>Wide 150px ramps connect 1F, Skybridge 2F &amp; Helipad 3F. Elevated shots deal <b>+20% Crit/Range</b> and bypass shields!</p></div></div>' +
        '<div class="mech-card"><div class="mech-ico"><svg viewBox="0 0 40 40" width="38" height="38"><circle cx="20" cy="20" r="14" fill="none" stroke="#34c768" stroke-width="3"/><path d="M20 12 V28 M12 20 H28" stroke="#34c768" stroke-width="4"/></svg></div><div><h4>MYSTERY CHESTS &amp; DBNO</h4><p>Gold chests spawn rarely between waves and roll Jackpot, Overdrive Surge, Aegis Restore, or Orbital Air-Strikes! Downed allies get a 30s bleed-out paused while reviving.</p></div></div>' +
        '<div class="mech-card"><div class="mech-ico"><svg viewBox="0 0 40 40" width="38" height="38"><rect x="11" y="10" width="18" height="22" rx="2" fill="#c62c2c"/><rect x="11" y="17" width="18" height="6" fill="#ffd447"/><circle cx="30" cy="11" r="4" fill="#ff9838"/></svg></div><div><h4>AMMO CRATES &amp; EMPs</h4><p>Zombie kills rarely drop Universal Full-Arsenal Ammo Crates (100% reserve refill). Seal doors for 75 PTS (600 HP shutter) or shoot blue EMPs for a 2.5s stun arc.</p></div></div>';
    }
  }

  function renderDraftBody(player) {
    const p = player || DS.state.players.find(pl => pl.id === DS.net.localPlayerId) || DS.state.players[0];
    const grid = document.getElementById('draft-cards-grid'); if (!grid) return;
    const maxElems = C.MAX_GUN_ELEMENTS || 2;

    grid.innerHTML = (currentDraftChoices || []).map((c, idx) => {
      const tier = c.tier || 'core';
      const tierLabel = tier === 'element' ? 'ELEMENT' : tier === 'special' ? 'SPECIAL' : 'CORE';
      const rarityCls = tier === 'element' ? 'mythic' : tier === 'special' ? 'rare' : 'common';
      const isSelectedElem = (tier === 'element' && selectedDraftElemIdx === idx);
      const curR = tier === 'element' ? Math.max(0, (c.nextRank || 1) - 1) : ((p && p.cards && Number(p.cards[c.id])) || 0);
      const nextR = c.nextRank || Math.min(c.maxRank || 5, curR + 1);
      const rankBadge = curR > 0 ? ('LV. ' + curR + ' → LV. ' + nextR) : ('LV. 0 → LV. ' + nextR);
      const icon = (PERK_META[c.id] || { icon:'◆' }).icon;

      let slotBtnsHtml = '';
      if (isSelectedElem) {
        const btns = [0, 1, 2].map(si => {
          const sl = p && p.slots && p.slots[si];
          if (!sl || !sl.key) return '<button class="btn sm-btn" disabled>[SLOT ' + (si + 1) + ': EMPTY]</button>';
          const wDef = DS.WEAPONS[sl.key] || { short: sl.key.toUpperCase() };
          const elems = sl.elements || {};
          const existingRk = Number(elems[c.id] || 0);
          let elemCount = 0; for (const ek of Object.keys(elems)) if ((Number(elems[ek]) || 0) > 0) elemCount++;
          const canInfuse = existingRk > 0 ? existingRk < (c.maxRank || 5) : elemCount < maxElems;
          const label = existingRk > 0
            ? ('[SLOT ' + (si + 1) + ': ' + wDef.short + ' (' + c.short + ' LV.' + existingRk + '→' + (existingRk + 1) + ')]')
            : ('[SLOT ' + (si + 1) + ': ' + wDef.short + ' (' + elemCount + '/' + maxElems + ')]');
          return '<button class="btn sm-btn ' + (canInfuse ? 'primary' : '') + '" data-draft-slot="' + si + '" data-draft-card="' + idx + '" ' + (canInfuse ? '' : 'disabled') + '>' + label + '</button>';
        }).join('');
        slotBtnsHtml = '<div class="draft-slot-picker" style="display:flex;flex-wrap:wrap;gap:4px;margin-top:6px;justify-content:center;">' + btns + '</div>';
      }

      return '<div class="draft-card-wrap" style="display:flex;flex-direction:column;align-items:stretch;">' +
        '<button class="draft-card ' + rarityCls + (isSelectedElem ? ' selected' : '') + '" data-draft="' + idx + '" style="' + (isSelectedElem ? 'outline:2px solid #38d2ff;box-shadow:0 0 14px rgba(56,210,255,0.55);' : '') + '">' +
          '<div><span class="draft-rarity">' + tierLabel + ' • ' + rankBadge + '</span>' +
          '<div class="draft-name">' + icon + ' ' + c.name + '</div>' +
          '<div class="draft-desc">' + c.desc + '</div></div>' +
          '<div class="draft-pick-cta">' + (tier === 'element' ? (isSelectedElem ? 'CHOOSE GUN SLOT BELOW' : 'TAP TO INFUSE GUN') : 'TAP TO SELECT') + '</div>' +
        '</button>' + slotBtnsHtml +
      '</div>';
    }).join('');

    grid.querySelectorAll('.draft-card').forEach(btn => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.draft);
        const ch = currentDraftChoices[idx];
        if (!ch) return;
        if (ch.tier === 'element') {
          selectedDraftElemIdx = (selectedDraftElemIdx === idx) ? -1 : idx;
          DS.audio.play('ui', false);
          renderDraftBody(p);
        } else {
          selectedDraftElemIdx = -1;
          DS.net.queueAction('swap', 100 + idx);
        }
      };
    });

    grid.querySelectorAll('[data-draft-slot]').forEach(btn => {
      btn.onclick = e => {
        e.stopPropagation();
        const cardIdx = Number(btn.dataset.draftCard);
        const slotIdx = Number(btn.dataset.draftSlot);
        selectedDraftElemIdx = -1;
        DS.net.queueAction('swap', 200 + cardIdx * 10 + slotIdx);
      };
    });

    let actionsBar = document.getElementById('draft-actions-bar');
    if (!actionsBar) {
      actionsBar = document.createElement('div');
      actionsBar.id = 'draft-actions-bar';
      actionsBar.style.cssText = 'display:flex;gap:8px;justify-content:center;align-items:center;margin-top:10px;flex-wrap:wrap;';
      grid.parentElement.appendChild(actionsBar);
    }
    const rerollCost = C.DRAFT_REROLL_COST || 50;
    const pts = (p && p.coins) || 0;
    actionsBar.innerHTML =
      '<button class="btn sm-btn" id="btn-draft-reroll" ' + (pts < rerollCost ? 'disabled' : '') + '>↻ REROLL (' + rerollCost + ' PTS)</button>' +
      '<button class="btn sm-btn primary" id="btn-draft-salvage">♻ SALVAGE (+100 PTS &amp; +25% HP)</button>';
    const rBtn = document.getElementById('btn-draft-reroll');
    if (rBtn) rBtn.onclick = () => { selectedDraftElemIdx = -1; DS.net.queueAction('swap', 120); };
    const sBtn = document.getElementById('btn-draft-salvage');
    if (sBtn) sBtn.onclick = () => { selectedDraftElemIdx = -1; DS.net.queueAction('swap', 121); };
  }

  function showDraft(choices, wave, player = null) {
    const modal = document.getElementById('scr-draft'); if (!modal) return;
    currentDraftChoices = Array.isArray(choices) ? choices : [];
    currentDraftWave = wave || DS.state.wave || 1;
    selectedDraftElemIdx = -1;
    document.getElementById('draft-wave-lbl').textContent = 'SURVIVOR DRAFT • WAVE ' + currentDraftWave;
    renderDraftBody(player);
    updateDraftTimer((player && player.draftTimer) || 12);
    modal.classList.remove('hidden');
    DS.audio.play('overclock', false);
  }
  function hideDraft() { selectedDraftElemIdx = -1; const el = document.getElementById('scr-draft'); if (el) el.classList.add('hidden'); }
  function updateDraftTimer(secLeft) { document.getElementById('draft-timer-lbl').textContent = Math.ceil(secLeft) + 's'; document.getElementById('draft-timer-fill').style.width = Math.max(0, Math.min(100, (secLeft / 12) * 100)) + '%'; }

  function syncSettingsUI() {
    const s = DS.settings;
    const aa = document.getElementById('tog-autoaim'); aa.textContent = s.autoAim ? 'ON' : 'OFF'; aa.classList.toggle('on', s.autoAim);
    const af = document.getElementById('tog-autofire'); af.textContent = s.autoFire ? 'ON' : 'OFF'; af.classList.toggle('on', s.autoFire);
    const gx = document.getElementById('tog-gfx'); gx.textContent = s.gfxMode === 'phone' ? 'PHONE 60FPS' : 'HIGH'; gx.classList.toggle('on', s.gfxMode === 'high');
    document.getElementById('sel-music-theme').value = s.musicTheme || 'auto';
    document.getElementById('lbl-now-playing').textContent = 'Now Playing: ' + DS.audio.getCurrentTrackTitle();
    document.getElementById('rng-music').value = s.musicVol; document.getElementById('lbl-music').textContent = s.musicVol + '%';
    document.getElementById('rng-sfx').value = s.sfxVol; document.getElementById('lbl-sfx').textContent = s.sfxVol + '%';
    document.getElementById('btn-menu-audio').textContent = (s.sfxVol > 0 || s.musicVol > 0) ? '🔊' : '🔇';
    document.getElementById('btn-leave-match').classList.toggle('hidden', !DS.fx.running);
    syncTouchShootBtn(); updateFsBtns(); syncDevHudButton();
  }

  function toggleSettings(force = null) {
    DS.audio.ensure();
    const el = document.getElementById('scr-settings'), open = force !== null ? force : el.classList.contains('hidden');
    el.classList.toggle('hidden', !open); DS.fx.paused = (DS.fx.running && DS.net.mode === 'solo') ? open : false;
    input.mouseDown = false; resetJoysticks(); if (open) syncSettingsUI();
  }

  function renderOverclock() {
    const p = DS.state.players.find(pl => pl.id === DS.net.localPlayerId) || DS.state.players[0]; if (!p) return;
    const sl = DS.sim.getActiveSlot(p), eff = DS.sim.getSlotEff ? DS.sim.getSlotEff(p, sl) : DS.getEffectiveWeapon(sl, p.classId, p.reloadMult || null); if (!sl || !eff) return;
    const curT = eff.tier;
    document.getElementById('oc-gun-lbl').textContent = eff.base.name + ' • ' + (eff.base.mythic ? 'MYTHIC EVOLVED' : ('TIER ' + curT + (curT === 3 ? ' (MAX)' : '')));
    document.getElementById('oc-wallet-lbl').textContent = (p.coins || 0) + ' PTS';
    document.getElementById('oc-tiers-grid').innerHTML = [1,2,3].map(t => {
      const td = DS.OVERCLOCK_TIERS[t];
      return '<div class="oc-tier ' + (curT >= t ? 'done' : (curT + 1 === t ? 'next' : '')) + '"><b>TIER ' + t + '</b><br/>' + td.cost + ' PTS<br/><span style="color:var(--muted);font-size:8px">' + td.label + '</span><br/><b style="color:var(--cyan)">MAG: ' + Math.round(eff.base.magSize * td.magMult) + '</b></div>';
    }).join('');
    const buyBtn = document.getElementById('btn-oc-buy'), prev = document.getElementById('oc-mag-preview');
    if (curT >= 3) { prev.textContent = 'CURRENT MAG: ' + eff.magSize + ' ROUNDS (MAX OVERCLOCK)'; buyBtn.textContent = 'MAX TIER REACHED'; buyBtn.disabled = true; }
    else { const nx = DS.OVERCLOCK_TIERS[curT + 1]; prev.textContent = 'MAGAZINE: ' + eff.magSize + ' → ' + Math.round(eff.base.magSize * nx.magMult) + ' (+INSTANT REFILL)'; buyBtn.textContent = 'UPGRADE TIER ' + (curT + 1) + ' (' + nx.cost + ' PTS)'; buyBtn.disabled = (p.coins || 0) < nx.cost; }
  }
  function refreshOverclockIfOpen() { if (!document.getElementById('scr-overclock').classList.contains('hidden')) renderOverclock(); }
  function toggleOverclock(force = null) {
    const el = document.getElementById('scr-overclock'), open = force !== null ? force : el.classList.contains('hidden');
    el.classList.toggle('hidden', !open); DS.fx.paused = (DS.fx.running && DS.net.mode === 'solo') ? open : false;
    input.mouseDown = false; resetJoysticks(); if (open) renderOverclock();
  }

  function showDisconnect(msg) {
    hideReconnectBanner(); DS.state.mode = 'menu'; DS.fx.running = false; DS.fx.paused = true; input.mouseDown = false; resetJoysticks();
    document.getElementById('dc-msg').textContent = msg || 'Lost connection to Host.';
    document.getElementById('btn-dc-reconnect').classList.toggle('hidden', !DS.net.lastRoomCode);
    document.getElementById('scr-disconnect').classList.remove('hidden');
  }

  function showEndScreen(victory, players, creditsEarned = 0, xpEarned = 0) {
    hideReconnectBanner(); hideDraft(); document.getElementById('low-hp-vignette').classList.add('hidden');
    DS.state.mode = 'menu'; DS.fx.running = false; DS.fx.paused = false; input.mouseDown = false; resetJoysticks();
    document.getElementById('scr-overclock').classList.add('hidden'); document.getElementById('scr-settings').classList.add('hidden');
    const tEl = document.getElementById('end-title'), sEl = document.getElementById('end-sub');
    tEl.textContent = victory ? 'SECTOR SECURED — VICTORY!' : 'MIA — OVERRUN'; tEl.style.color = victory ? '#34c768' : '#e44b4b';
    sEl.textContent = victory ? ('ALL ' + DS.state.maxWaves + ' WAVES CLEARED (' + DS.state.difficulty.toUpperCase() + ')') : 'SQUAD SIGNAL LOST IN DEAD SECTOR';
    document.getElementById('go-wave').textContent = DS.state.wave + ' / ' + DS.state.maxWaves; document.getElementById('go-kills').textContent = DS.state.stats.kills;
    const sec = Math.floor(DS.state.time); document.getElementById('go-time').textContent = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
    document.getElementById('end-credits-earned').textContent = '+' + (creditsEarned || 0) + ' CR • +' + (xpEarned || 0) + ' XP EARNED  (TOTAL: ' + DS.storage.getCredits().toLocaleString() + ' CR)';
    document.getElementById('end-scoreboard').innerHTML = (players || []).map(pl => '<tr><td><b>' + pl.name + '</b></td><td>' + (DS.CLASSES[pl.classId] || DS.CLASSES.assault).name + '</td><td>' + pl.kills + '</td><td>' + pl.damageDealt + '</td></tr>').join('');
    document.getElementById('scr-end').classList.remove('hidden');
  }

  function launchMatch(st) {
    DS.audio.ensure(); hideReconnectBanner(); hideDraft(); DS.map.load(st.mapId || 'city'); DS.state = st; DS.sim.resetFX();
    const b = DS.map.getSpawnBase(st.mapId); DS.fx.cam = { x:b.x, y:b.y, z:0 };
    DS.fx.mainRoofAlpha = 1; DS.fx.outpostRoofAlpha = 1; DS.fx.floorAlphas = [1, 0, 0];
    DS.fx.paused = false; DS.fx.running = true; st.mode = 'playing'; lastHudWepKey = '';
    hideAllModals(); document.getElementById('hud').classList.remove('hidden'); document.getElementById('controls-layer').classList.remove('hidden');
    document.getElementById('controls-layer').classList.toggle('is-desktop', !DS.fx.isTouch);
    resetJoysticks(); syncSettingsUI(); updatePingUI(); updateHUD();
    if (DS.sim.syncMusicForWave) DS.sim.syncMusicForWave();
  }

  function resumeAfterReconnect(st) {
    DS.audio.ensure(); hideReconnectBanner(); hideDraft();
    if (!DS.state || DS.state.mapId !== st.mapId) DS.map.load(st.mapId || 'city');
    DS.state = st; const lp = st.players.find(pl => pl.id === DS.net.localPlayerId) || st.players[0];
    if (lp) DS.fx.cam = { x:lp.x, y:lp.y, z:lp.z };
    DS.fx.paused = false; DS.fx.running = true; st.mode = 'playing'; lastHudWepKey = '';
    hideAllModals(); document.getElementById('hud').classList.remove('hidden'); document.getElementById('controls-layer').classList.remove('hidden');
    document.getElementById('controls-layer').classList.toggle('is-desktop', !DS.fx.isTouch);
    resetJoysticks(); syncSettingsUI(); updatePingUI(); updateHUD();
    if (DS.sim.syncMusicForWave) DS.sim.syncMusicForWave();
  }

  function backToMenu() {
    DS.fx.running = false; DS.fx.paused = false; input.mouseDown = false; resetJoysticks();
    hideReconnectBanner(); hideDraft(); document.getElementById('low-hp-vignette').classList.add('hidden');
    DS.net.cleanup(true); DS.state.mode = 'menu'; playMode = 'solo'; DS.map.load(selectedMap);
    if (DS.Audio) DS.Audio.setMusicState('menu');
    refreshMenuMeta(); showScreen('scr-menu');
  }

  function getLocalInput(p) {
    let mx = 0, my = 0;
    if (input.keys['w'] || input.keys['arrowup']) my -= 1; if (input.keys['s'] || input.keys['arrowdown']) my += 1;
    if (input.keys['a'] || input.keys['arrowleft']) mx -= 1; if (input.keys['d'] || input.keys['arrowright']) mx += 1;
    if (input.joyL.active) { mx += input.joyL.dx; my += input.joyL.dy; }
    const mag = Math.hypot(mx, my); if (mag > 1) { mx /= mag; my /= mag; }
    let firing = input.touchFireHeld, targeted = false;
    const ac = { tx:p.x + Math.cos(p.aimAngle) * 100, ty:p.y + Math.sin(p.aimAngle) * 100, targetZ:p.z + 8, aimAngle:p.aimAngle };
    if (input.joyR.active) {
      if (input.joyR.mag > 0.10) { ac.aimAngle = Math.atan2(input.joyR.dy, input.joyR.dx); ac.tx = p.x + Math.cos(ac.aimAngle) * 120; ac.ty = p.y + Math.sin(ac.aimAngle) * 120; firing = true; }
      else if (DS.settings.autoAim) { const found = DS.sim.findAimTarget(p, 230); if (found) { ac.aimAngle = Math.atan2(found.target.y - p.y, found.target.x - p.x); ac.tx = found.target.x; ac.ty = found.target.y; ac.targetZ = found.targetZ; firing = true; } }
      if (DS.settings.autoFire && DS.sim.hasTargetInCone(p, ac.aimAngle, 225)) targeted = true;
    } else if (DS.settings.autoAim) {
      const found = DS.sim.findAimTarget(p, 230);
      if (found) { ac.aimAngle = Math.atan2(found.target.y - p.y, found.target.x - p.x); ac.tx = found.target.x; ac.ty = found.target.y; ac.targetZ = found.targetZ; targeted = true; }
      else if (mag > 0.2) ac.aimAngle = Math.atan2(my, mx);
      if (input.mouseDown) firing = true;
    } else {
      if (DS.fx.mouseActive) {
        const wxF = DS.fx.cam.x + (input.mouseScreenX - C.VIEW_W * 0.5);
        const wyF = DS.fx.cam.y + (input.mouseScreenY - C.VIEW_H * 0.5 + (p.z - DS.fx.cam.z * 0.55) * C.Z_SCALE) / C.Y_SQUASH;
        let street = false;
        if (DS.state.mapId === 'city' && p.floor > 0 && !DS.state.zombies.some(z => z.floor === p.floor && Math.hypot(z.x - wxF, z.y - wyF) < 16)) {
          const wy0 = DS.fx.cam.y + (input.mouseScreenY - C.VIEW_H * 0.5 - (-DS.fx.cam.z * 0.55) * C.Z_SCALE) / C.Y_SQUASH;
          if (DS.state.zombies.some(z => z.floor === 0 && Math.hypot(z.x - wxF, z.y - wy0) < 18) || !DS.map.isOnSlab(wxF, wyF, p.floor, 'city')) { street = true; ac.tx = wxF; ac.ty = wy0; ac.targetZ = 6; }
        }
        if (!street) { ac.tx = wxF; ac.ty = wyF; ac.targetZ = p.z + 8; }
        ac.aimAngle = Math.atan2(ac.ty - p.y, ac.tx - p.x);
        if (input.mouseDown) firing = true;
      } else if (mag > 0.2 && DS.fx.isTouch) ac.aimAngle = Math.atan2(my, mx);
      if (DS.settings.autoFire && DS.sim.hasTargetInCone(p, ac.aimAngle, 225)) targeted = true;
    }
    if (DS.settings.autoFire && targeted) firing = true;
    return { mx, my, aimAngle:ac.aimAngle, tx:ac.tx, ty:ac.ty, targetZ:ac.targetZ, firing };
  }

  function getPlayerInput(p) {
    if (p.id === DS.net.localPlayerId) return getLocalInput(p);
    for (const c of DS.net.conns.values()) if (c.playerId === p.id) return c.input;
    return { mx:0, my:0, aimAngle:p.aimAngle, tx:p.x, ty:p.y, targetZ:p.z + 8, firing:false };
  }

  function cycleSlot(dir) {
    const p = DS.state.players.find(pl => pl.id === DS.net.localPlayerId); if (!p) return;
    const valid = []; for (let i = 0; i < p.slots.length; i++) if (p.slots[i]) valid.push(i);
    if (valid.length > 1) {
      const next = valid[(Math.max(0, valid.indexOf(p.activeSlot)) + dir + valid.length) % valid.length];
      DS.net.queueAction('swap', next);
    }
  }

  function updateHUD() {
    const S = DS.state, p = S.players.find(pl => pl.id === DS.net.localPlayerId) || S.players[0]; if (!p) return;
    const cls = DS.CLASSES[p.classId] || DS.CLASSES.assault, sl = DS.sim.getActiveSlot(p);
    const eff = DS.sim.getSlotEff ? DS.sim.getSlotEff(p, sl) : DS.getEffectiveWeapon(sl, p.classId, p.reloadMult || null);
    if (!sl || !eff) return;

    const vig = document.getElementById('low-hp-vignette'); if (vig) vig.classList.toggle('hidden', !(DS.fx.running && !p.dead && !p.downed && (p.hp / Math.max(1, p.maxHp)) < 0.25));
    document.getElementById('hud-class').textContent = p.name + ' // ' + cls.name.split(' ')[0];
    document.getElementById('hud-floor').textContent = S.mapId === 'bunker' ? 'B1' : ('FLOOR ' + (p.floor + 1) + ' / ' + DS.map.getMaxFloors(S.mapId));
    document.getElementById('hud-hp-bar').style.width = Math.max(0, (p.hp / p.maxHp) * 100) + '%';
    document.getElementById('hud-ar-bar').style.width = Math.max(0, (p.armor / p.maxArmor) * 100) + '%';
    document.getElementById('hud-hp-txt').textContent = p.dead ? 'SPECTATING' : p.downed ? (p.isBeingRevived ? 'REVIVING — PAUSED' : ('DOWN ' + Math.ceil(p.bleedTimer) + 's')) : ('HP ' + Math.ceil(p.hp));
    document.getElementById('hud-ar-txt').textContent = 'AR ' + Math.ceil(p.armor);
    document.getElementById('hud-coins').textContent = (p.coins || 0) + ' PTS';
    const turrLbl = document.getElementById('hud-turrets-lbl'); if (turrLbl) turrLbl.textContent = p.classId === 'assault' ? ('TURRETS: ' + DS.sim.getTurretSlotsUsed(p.id) + '/' + ((p.skillBonus && p.skillBonus.turretMaxSlots) || 2)) : '';
    const momLbl = document.getElementById('hud-momentum-lbl'); if (momLbl) { if (p.momentumStacks > 0) { momLbl.classList.remove('hidden'); momLbl.textContent = '+' + Math.round(p.momentumStacks * (p.skillBonus ? p.skillBonus.momPerKill : 0.03) * 100) + '% MOM'; } else momLbl.classList.add('hidden'); }
    const odLbl = document.getElementById('hud-overdrive-lbl'); if (odLbl) { if (p.overdriveTimer > 0) { odLbl.classList.remove('hidden'); odLbl.textContent = '⚡ OD ' + p.overdriveTimer.toFixed(1) + 's'; } else odLbl.classList.add('hidden'); }

    if (S.players.length > 1) document.getElementById('squad-mini').innerHTML = S.players.filter(m => m.id !== p.id).map(m =>
      '<div class="mate-row ' + (m.reconnecting ? 'reconnecting' : m.downed ? (m.isBeingRevived ? 'reviving' : 'downed') : '') + '"><span>' + m.name + ' (' + (S.mapId === 'bunker' ? 'B1' : ((m.floor + 1) + 'F')) + ')</span><span>' + (m.reconnecting ? ('RECON ' + Math.ceil(m.reconnectTimer || 0) + 's') : m.dead ? 'DEAD' : m.downed ? (m.isBeingRevived ? 'REVIVING' : ('REV ' + Math.ceil(m.bleedTimer) + 's')) : (Math.ceil(m.hp) + 'HP')) + '</span></div>'
    ).join('');
    else document.getElementById('squad-mini').innerHTML = '';

    document.getElementById('hud-wave').textContent = 'WAVE ' + S.wave + '/' + S.maxWaves; document.getElementById('hud-zrem').textContent = 'Z:' + (S.zombies.length + S.zombiesToSpawn);
    const cEl = document.getElementById('hud-combo'); cEl.classList.toggle('hidden', (p.combo || 0) < 2); cEl.textContent = 'x' + (p.combo || 0);
    const ps = document.getElementById('hud-perks-strip');
    if (ps) {
      const arr = ['<span class="hud-perk-tag" style="border-color:var(--cyan);color:var(--cyan);">DRAFT: ' + (S.draftKills || 0) + '/' + (S.draftKillsNeeded || 25) + '</span>'];
      const cardMap = DS.SURVIVOR_CARD_MAP || {};
      for (const [k, v] of Object.entries(p.cards || {})) if (v > 0) {
        const d = cardMap[k];
        if (d) arr.push('<span class="hud-perk-tag">' + d.short + ' LV.' + v + '</span>');
      }
      if (sl && sl.elements) {
        for (const [ek, ev] of Object.entries(sl.elements)) if (ev > 0) {
          const ed = cardMap[ek];
          if (ed) arr.push('<span class="hud-perk-tag" style="border-color:' + ((DS.RESIST_COLORS && DS.RESIST_COLORS[ed.elemType]) || '#ffd447') + ';">' + ed.short + ' LV.' + ev + '</span>');
        }
      }
      for (const [k, v] of Object.entries(p.draftPerks || {})) if (v > 0) {
        const d = (DS.DRAFT_PERKS || []).find(x => x.id === k);
        if (d) arr.push('<span class="hud-perk-tag">' + d.short + ' +' + v + '</span>');
      }
      ps.innerHTML = arr.join('');
    }

    const boss = S.zombies.find(z => (z.type.startsWith('boss_') || z.type.startsWith('mini_')) && z.hp > 0), bHud = document.getElementById('boss-hud');
    if (boss) { bHud.classList.remove('hidden'); const def = DS.BOSS_INFO[boss.type]; document.getElementById('boss-name').textContent = (boss.type.startsWith('mini_') ? 'MINI: ' : '') + (def ? def.name : 'MUTANT'); document.getElementById('boss-apex-badge').classList.toggle('hidden', !boss.apex); document.getElementById('boss-phase').textContent = boss.enraged ? 'ENRAGED' : 'P1'; document.getElementById('boss-hp-txt').textContent = Math.ceil(boss.hp) + '/' + boss.maxHp; document.getElementById('boss-hp-fill').style.width = Math.max(0, (boss.hp / boss.maxHp) * 100) + '%'; } else bHud.classList.add('hidden');
    const pt = document.getElementById('ping-toast'); if (S.pings.length > 0) { const pg = S.pings[S.pings.length - 1]; pt.classList.remove('hidden'); pt.textContent = '📍 ' + pg.name + ': REGROUP @ ' + pg.loc; } else pt.classList.add('hidden');

    for (let i = 0; i < 3; i++) {
      const el = document.getElementById('hud-slot-' + (i + 1)), owned = p.slots[i], w = owned && DS.WEAPONS[owned.key];
      if (el) {
        el.classList.toggle('active', p.activeSlot === i);
        el.classList.toggle('occupied', !!w);
        el.classList.toggle('empty', !w);
        el.disabled = !w;
        el.setAttribute('aria-label', w ? ('Slot ' + (i + 1) + ': ' + w.name + (p.activeSlot === i ? ', active' : '')) : ('Empty weapon slot ' + (i + 1)));
      }
    }

    if (eff.base.key !== lastHudWepKey) {
      lastHudWepKey = eff.base.key;
      const box = document.getElementById('hud-wep-svg');
      if (box) {
        box.innerHTML = '<canvas class="px-canvas" width="32" height="16"></canvas>';
        const cv = box.querySelector('canvas');
        if (cv) blitWeaponToCanvas(cv, eff.base.key);
      }
    }
    document.getElementById('hud-wep-name').textContent = eff.base.name + (eff.base.mythic ? ' [M]' : eff.tier > 0 ? (' [T' + eff.tier + ']') : '');
    document.getElementById('hud-fire-mode').textContent = p.overdriveTimer > 0 ? 'INF' : eff.base.mode;
    const dmgBadge = document.getElementById('hud-dmg-type'); if (dmgBadge) { const dmgType = eff.base.dmgType || 'physical'; dmgBadge.textContent = dmgType.toUpperCase(); dmgBadge.className = 'dmg-badge ' + dmgType; }
    document.getElementById('hud-ammo').textContent = p.overdriveTimer > 0 ? '∞' : sl.ammo;
    const ammoRes = document.getElementById('hud-ammo-reserve');
    if (ammoRes) ammoRes.textContent = '/∞';

    const cardBtn = document.getElementById('btn-wep-reload'); if (cardBtn) cardBtn.classList.toggle('reloading', !!p.reloading);
    document.getElementById('hud-reload-bar').style.width = (p.reloading ? Math.max(0, Math.min(100, (1 - p.reloadTimer / eff.reloadTime) * 100)) : 0) + '%';
    const rHint = document.getElementById('hud-reload-hint');
    if (rHint) rHint.textContent = p.overdriveTimer > 0 ? 'OD' : p.reloading ? 'RELOAD' : (sl.ammo >= eff.magSize ? 'FULL' : '[R]');

    const fuseBtn = document.getElementById('btn-fuse-hud');
    if (fuseBtn) {
      if (!(p.classId === 'assault' && p.skillBonus && p.skillBonus.canFuse) || p.dead || p.downed || p.reconnecting) fuseBtn.classList.add('hidden');
      else { fuseBtn.classList.remove('hidden'); const cand = DS.sim.getFuseCandidate ? DS.sim.getFuseCandidate(p) : null; fuseBtn.classList.toggle('ready', !!(cand && cand.affordable)); const txt = document.getElementById('fuse-btn-txt'); if (txt) txt.textContent = cand ? (cand.type === 'mech' ? (cand.affordable ? 'MECH' : '400 PTS') : 'MK II') : (DS.fx.isTouch ? 'ASSEMBLE' : '[F]'); }
    }
    const dBtn = document.getElementById('btn-dash-hud'), dCd = p.dashCd || 0;
    if (dBtn) { if (dCd <= 0) { dBtn.classList.add('ready'); document.getElementById('dash-cd-overlay').style.height = '0%'; document.getElementById('dash-cd-txt').textContent = DS.fx.isTouch ? 'RDY' : '[SPC]'; } else { dBtn.classList.remove('ready'); document.getElementById('dash-cd-overlay').style.height = Math.min(100, (dCd / (C.DASH_COOLDOWN || 3.0)) * 100) + '%'; document.getElementById('dash-cd-txt').textContent = dCd.toFixed(1) + 's'; } }

    const gDef = DS.GADGETS[p.gadgetId] || DS.GADGETS.cluster_frag, gCd = p.gadgetCd || 0, gMax = p.gadgetMaxCd || gDef.cd, gBtn = document.getElementById('btn-nade-hud');
    document.getElementById('gadget-btn-name').textContent = gDef.short;
    if (gBtn) { gBtn.style.borderColor = gCd <= 0 ? gDef.color : 'var(--border)'; gBtn.classList.toggle('ready', gCd <= 0); document.getElementById('nade-cd-overlay').style.height = gCd > 0 ? (Math.min(100, (gCd / gMax) * 100) + '%') : '0%'; document.getElementById('gadget-cd-txt').textContent = gCd > 0 ? (Math.ceil(gCd) + 's') : (DS.fx.isTouch ? 'RDY' : '[G]'); }

    document.getElementById('btn-overclock-hud').classList.toggle('hidden', !DS.sim.isNearOverclock(p));
    const door = DS.sim.getNearestBlastDoor ? DS.sim.getNearestBlastDoor(p) : null, doorBtn = document.getElementById('btn-door-hud');
    if (doorBtn) { doorBtn.classList.toggle('hidden', !door); if (door) doorBtn.textContent = '🔒 ' + (door.hp > 0 ? 'REPAIR' : 'SEAL') + ' ' + door.label.split(' ')[0] + ' (' + (C.BLAST_DOOR_COST || 75) + ' PTS) [E]'; }
    const cb = document.getElementById('btn-candle-hud'); if (S.mapId === 'bunker' && (p.candles || 0) > 0) { cb.classList.remove('hidden'); cb.textContent = '🕯️ CANDLE [C] (' + p.candles + ')'; } else cb.classList.add('hidden');
    const shopBtn = document.getElementById('btn-shop-hud'); if (shopBtn) { const near = DS.sim.isNearArmory && DS.sim.isNearArmory(p); shopBtn.classList.toggle('hidden', !near); }
    document.getElementById('skill-btn-name').textContent = cls.skillLabel;
    const skBtn = document.getElementById('btn-skill-hud');
    if (p.skillCd <= 0) { skBtn.classList.add('ready'); document.getElementById('skill-cd-overlay').style.height = '0%'; document.getElementById('skill-cd-txt').textContent = '[E]'; }
    else { skBtn.classList.remove('ready'); document.getElementById('skill-cd-overlay').style.height = ((p.skillCd / cls.skillCooldown) * 100) + '%'; document.getElementById('skill-cd-txt').textContent = Math.ceil(p.skillCd) + 's'; }
  }

  function renderMatchShop() {
    const p = DS.state.players.find(pl => pl.id === DS.net.localPlayerId); if (!p) return;
    document.getElementById('match-shop-coins').textContent = (p.coins || 0) + ' PTS';
    const root = document.getElementById('match-shop-list');
    const groups = [['TIER 1 • TACTICAL PRIMARIES',1],['TIER 2 • ELEMENTAL & SPECIALIST',2],['TIER 3 • HEAVY SIEGE',3]];
    root.innerHTML = groups.map(([title, tier]) =>
      '<section class="shop-tier"><h3>' + title + '</h3><div class="shop-weapons">' +
      Object.values(DS.WEAPONS).filter(w => w.tier === tier).map(w =>
        '<article class="shop-weapon-card"><div><b>' + w.name + '</b><small><i class="dmg-badge ' + w.dmgType + '">' + w.dmgType.toUpperCase() + '</i> · AP ' + Math.round(w.ap * 100) + '% · ' + w.price + ' PTS</small><small>' + w.trait + '</small></div><div class="shop-buy-actions"><button class="btn sm-btn" data-shop-key="' + w.key + '" data-shop-slot="0" ' + (p.coins < w.price ? 'disabled' : '') + '>SLOT 1</button><button class="btn sm-btn" data-shop-key="' + w.key + '" data-shop-slot="1" ' + (p.coins < w.price ? 'disabled' : '') + '>SLOT 2</button></div></article>'
      ).join('') +
      '</div></section>'
    ).join('');
    root.querySelectorAll('[data-shop-key]').forEach(btn => btn.onclick = () => { DS.net.queueAction('shop_buy', { key:btn.dataset.shopKey, slot:Number(btn.dataset.shopSlot) }); setTimeout(renderMatchShop, 40); });
  }
  function openArmoryShop() { const p = DS.state.players.find(pl => pl.id === DS.net.localPlayerId); if (!p || !DS.sim.isNearArmory(p)) { showToast('MOVE CLOSER TO THE FIELD ARMORY'); return; } renderMatchShop(); document.getElementById('scr-match-shop').classList.remove('hidden'); DS.fx.paused = DS.net.mode === 'solo'; input.mouseDown = false; resetJoysticks(); }
  function closeArmoryShop() { document.getElementById('scr-match-shop').classList.add('hidden'); DS.fx.paused = false; }

  function devWeaponCategory(weapon) {
    if (weapon.starter) return 'CLASS STARTER PISTOLS';
    if (weapon.svg === 'shotgun' || weapon.key === 'shotgun') return 'SHOTGUNS';
    if (weapon.svg === 'smg' || weapon.key === 'smg') return 'SMGS';
    if (weapon.svg === 'pistol' || weapon.key === 'pistol') return 'SIDEARMS';
    if (weapon.svg === 'rifle' || weapon.svg === 'sniper' || ['m4','ebr','barrett'].includes(weapon.key)) return 'RIFLES & MARKSMAN';
    return 'HEAVY / SPECIAL';
  }
  function appendDevWeaponButton(parent, weapon, detail, mythic = false) {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'btn dev-arsenal-btn' + (mythic ? ' mythic' : ''); button.dataset.devWeapon = weapon.key;
    button.title = [weapon.trait, detail].filter(Boolean).join(' • ');
    const name = document.createElement('strong'); name.textContent = weapon.name;
    const meta = document.createElement('small'); meta.textContent = mythic ? 'EVOLUTION / MYTHIC' : (weapon.mode + ' • ' + weapon.magSize + ' MAG');
    button.append(name, meta); parent.appendChild(button);
  }
  function renderDevArsenalGrid() {
    const root = document.getElementById('dev-arsenal-grid'); if (!root) return; root.textContent = '';
    const groups = new Map([['CLASS STARTER PISTOLS',[]],['RIFLES & MARKSMAN',[]],['SHOTGUNS',[]],['SMGS',[]],['HEAVY / SPECIAL',[]]]);
    const weapons = Object.values(DS.WEAPONS || {}).sort((a, b) => a.name.localeCompare(b.name));
    for (const weapon of weapons) groups.get(devWeaponCategory(weapon)).push(weapon);
    const addGroup = (title, items, detailFor = () => '', mythic = false) => {
      if (!items.length) return; const section = document.createElement('section'); section.className = 'dev-arsenal-group';
      const head = document.createElement('h4'); head.textContent = title; section.appendChild(head);
      const buttons = document.createElement('div'); buttons.className = 'dev-arsenal-items';
      for (const weapon of items) appendDevWeaponButton(buttons, weapon, detailFor(weapon), mythic);
      section.appendChild(buttons); root.appendChild(section);
    };
    for (const [title, items] of groups) addGroup(title, items);
  }
  function equipDevWeapon(key) {
    const weapon = DS.WEAPONS[key], p = DS.state.players.find(pl => pl.id === DS.net.localPlayerId) || DS.state.players[0];
    if (!weapon) return;
    if (!DS.fx.running || !p || DS.net.mode === 'client') { showToast('START A SOLO/HOST MATCH TO EQUIP TEST WEAPONS'); return; }
    const slotIndex = weapon.starter ? 2 : (p.activeSlot < 2 && p.slots[p.activeSlot] ? p.activeSlot : 0), tier = DS.fx.devMaxOverclock ? 3 : 0, slot = { key:weapon.key, ammo:weapon.magSize, tier, elements:{} };
    const eff = DS.sim.getSlotEff ? DS.sim.getSlotEff(p, slot) : (DS.getEffectiveWeapon ? DS.getEffectiveWeapon(slot, p.classId, p.reloadMult || null) : weapon); slot.ammo = eff.magSize;
    p.slots[slotIndex] = slot; p.activeSlot = slotIndex; p.reloading = false; p.reloadTimer = 0; p.recoilKick = 0;
    DS.audio.ensure(); DS.audio.play('swap', false); updateHUD();
    showToast('DEV EQUIPPED: ' + weapon.name + (tier > 0 && !weapon.mythic ? ' • T3' : ''));
  }
  function syncDevMaxOverclockButton() {
    const button = document.getElementById('btn-dev-max-overclock'); if (!button) return;
    const on = !!DS.fx.devMaxOverclock; button.textContent = 'MAX OVERCLOCK: ' + (on ? 'ON' : 'OFF'); button.classList.toggle('primary', on); button.title = 'Sets the tier of weapons equipped from this test grid.';
  }
  function wireDevDrawer() {
    const drawer = document.getElementById('dev-drawer');
    renderDevArsenalGrid(); syncDevMaxOverclockButton();
    if (DS.DEV_MODE) { drawer.classList.remove('hidden'); syncDevHudButton(); }
    document.getElementById('btn-version-tag').onclick = () => {
      versionTaps++; clearTimeout(versionTapTimer); versionTapTimer = setTimeout(() => { versionTaps = 0; }, 2200);
      if (versionTaps >= 5) { versionTaps = 0; DS.DEV_MODE = !DS.DEV_MODE; syncDevHudButton(); drawer.classList.toggle('hidden', !DS.DEV_MODE); DS.audio.play('overclock', false); showToast('DEV MODE ' + (DS.DEV_MODE ? 'ON' : 'OFF')); }
    };
    document.getElementById('btn-hud-dev').onclick = () => { DS.audio.ensure(); drawer.classList.toggle('hidden'); };
    document.getElementById('btn-dev-close').onclick = () => drawer.classList.add('hidden');
    document.getElementById('btn-dev-skip').onclick = () => { if (DS.fx.running && DS.net.mode !== 'client') { DS.state.zombies = []; DS.state.zombiesToSpawn = 0; DS.state.waveState = 'active'; DS.audio.play('overclock', false); showToast('WAVE SKIPPED (DEV)'); } else showToast('START SOLO/HOST MATCH TO SKIP'); };
    document.getElementById('btn-dev-coins').onclick = () => { const lp = DS.state.players.find(pl => pl.id === DS.net.localPlayerId) || DS.state.players[0]; if (lp) { lp.coins += 2000; DS.audio.play('coin', false); updateHUD(); refreshOverclockIfOpen(); showToast('+2,000 PTS TEST'); } };
    document.getElementById('btn-dev-mech').onclick = () => { if (DS.fx.running && DS.net.mode !== 'client' && DS.sim.summonTestMech) DS.sim.summonTestMech(DS.state.players.find(pl => pl.id === DS.net.localPlayerId) || DS.state.players[0]); else showToast('START SOLO/HOST MATCH TO SUMMON'); };
    document.getElementById('btn-dev-draft').onclick = () => {
      const lp = DS.state.players.find(pl => pl.id === DS.net.localPlayerId) || DS.state.players[0];
      if (lp && DS.sim.openPlayerDraft) { lp.isDrafting = false; DS.sim.openPlayerDraft(lp); }
      else { const choices = DS.rollSurvivorCards ? DS.rollSurvivorCards((lp && lp.cards) || {}, (lp && lp.slots) || []) : []; showDraft(choices, DS.state.wave, lp); }
    };
    document.getElementById('btn-dev-god').onclick = () => { DS.fx.godMode = !DS.fx.godMode; const b = document.getElementById('btn-dev-god'); b.textContent = 'GOD MODE: ' + (DS.fx.godMode ? 'ON' : 'OFF'); b.classList.toggle('primary', DS.fx.godMode); DS.audio.play('ui', false); showToast('GOD MODE ' + (DS.fx.godMode ? 'ENABLED' : 'DISABLED')); };
    document.getElementById('btn-dev-cr').onclick = () => { DS.storage.addCredits(50000); DS.audio.play('coin', false); refreshMenuMeta(); if (!document.getElementById('scr-armory').classList.contains('hidden')) renderArmory(); showToast('+50,000 CR ADDED (DEV)'); };
    document.getElementById('btn-dev-lv60').onclick = () => { const m = DS.storage.getMeta(); m.assaultLevel = C.MAX_ASSAULT_LEVEL; m.assaultXp = 0; DS.storage.saveMeta(m); DS.audio.play('perk_buy', false); refreshMenuMeta(); if (!document.getElementById('scr-armory').classList.contains('hidden')) renderArmory(); if (!document.getElementById('scr-play').classList.contains('hidden')) renderPlayLobby(); showToast('ASSAULT SET TO LV. 60 (DEV)'); };
    const arsenal = document.getElementById('dev-arsenal-grid'); if (arsenal) arsenal.addEventListener('click', ev => { const button = ev.target.closest('[data-dev-weapon]'); if (button) equipDevWeapon(button.dataset.devWeapon); });
    const maxOverclock = document.getElementById('btn-dev-max-overclock'); if (maxOverclock) maxOverclock.onclick = () => { DS.fx.devMaxOverclock = !DS.fx.devMaxOverclock; syncDevMaxOverclockButton(); DS.audio.play('ui', false); };
  }

  function init() {
    const csEl = document.getElementById('callsign-input'); csEl.value = DS.storage.getCallsign(); refreshMenuMeta();
    csEl.addEventListener('input', () => { DS.storage.saveCallsign(csEl.value); refreshMenuMeta(); });
    const savedSess = DS.storage.loadSession ? DS.storage.loadSession() : null;
    if (savedSess && !savedSess.isHost && savedSess.roomCode) { const inp = document.getElementById('inp-join-code'), ns = document.getElementById('net-status'); if (inp) inp.value = savedSess.roomCode; if (ns) ns.textContent = 'Saved: ' + savedSess.roomCode; }

    wireDevDrawer();
    document.getElementById('btn-play-portrait').onclick = () => { allowPortrait = true; document.getElementById('rotate-overlay').classList.add('hidden'); DS.audio.ensure(); };
    document.getElementById('btn-recon-now').onclick = () => { DS.audio.ensure(); DS.net.manualReconnectNow(); };
    document.getElementById('btn-recon-leave').onclick = backToMenu;

    document.getElementById('btn-menu-play').onclick = () => { DS.audio.ensure(); enterFullscreenIfMobile(); renderPlayLobby(); showScreen('scr-play'); };
    document.getElementById('btn-menu-armory').onclick = () => { DS.audio.ensure(); renderArmory(); showScreen('scr-armory'); };
    document.getElementById('btn-menu-manual').onclick = () => { DS.audio.ensure(); renderManual(); showScreen('scr-manual'); };
    document.getElementById('btn-menu-settings').onclick = () => toggleSettings(true);
    document.getElementById('btn-menu-fs').onclick = toggleFullscreen;
    document.getElementById('btn-menu-audio').onclick = () => { DS.audio.ensure(); const mute = (DS.settings.sfxVol > 0 || DS.settings.musicVol > 0); DS.settings.sfxVol = mute ? 0 : 75; DS.settings.musicVol = mute ? 0 : 55; DS.storage.saveSettings(DS.settings); DS.audio.applyVolumes(); syncSettingsUI(); };

    document.querySelectorAll('#play-mode-tabs .btn').forEach(btn => {
      btn.onclick = () => { const nm = btn.dataset.pmode; DS.audio.ensure(); if (nm === 'host' && DS.net.mode !== 'host') { playMode = 'host'; DS.net.hostLobby(selectedClass, selectedMap, selectedDiff); } else if (nm === 'solo') { if (DS.net.mode !== 'solo') DS.net.cleanup(true); playMode = 'solo'; } else if (nm === 'join') { if (DS.net.mode === 'host') DS.net.cleanup(true); playMode = 'join'; } renderPlayLobby(); };
    });
    document.getElementById('btn-mode-join').onclick = () => DS.net.joinRoom(document.getElementById('inp-join-code').value);
    document.getElementById('btn-copy-code').onclick = () => { if (navigator.clipboard && DS.net.roomCode) navigator.clipboard.writeText(DS.net.roomCode).catch(() => {}); const b = document.getElementById('btn-copy-code'); b.textContent = 'COPIED!'; setTimeout(() => { b.textContent = 'COPY'; }, 1000); };
    document.getElementById('btn-play-back').onclick = backToMenu;
    document.getElementById('btn-play-deploy').onclick = () => {
      if (DS.net.mode === 'host') DS.net.deploySquad();
      else if (playMode === 'solo') { DS.net.cleanup(true); DS.map.load(selectedMap); const roster = [{ id:1, name:DS.storage.saveCallsign(csEl.value), classId:selectedClass, perks:DS.storage.getLab(), skills:DS.storage.getSkills(), gadgetId:selectedGadget }]; const st = DS.sim.createInitialState(roster, selectedMap, selectedDiff); DS.state = st; DS.sim.setupMapObjects(selectedMap); launchMatch(st); }
    };

    document.querySelectorAll('#armory-tabs-bar .btn').forEach(b => { b.onclick = () => { armoryTab = b.dataset.atab; DS.audio.play('ui'); renderArmory(); }; });
    document.querySelectorAll('#wep-filter-pills .btn').forEach(b => { b.onclick = () => { wepFilter = b.dataset.wflt; DS.audio.play('ui'); renderArsenalTab(); }; });
    document.getElementById('btn-skill-respec').onclick = () => { DS.storage.respecSkills(); DS.audio.play('ui'); refreshMenuMeta(); renderArmoryClassTab(); };
    document.getElementById('btn-armory-back').onclick = () => { refreshMenuMeta(); showScreen('scr-menu'); };
    document.querySelectorAll('#manual-tabs-bar .btn').forEach(b => { b.onclick = () => { manualTab = b.dataset.mtab; DS.audio.play('ui'); renderManual(); }; });
    document.getElementById('btn-manual-back').onclick = () => showScreen('scr-menu');

    document.getElementById('btn-hud-gear').onclick = () => toggleSettings(true);
    document.getElementById('btn-settings-close').onclick = () => toggleSettings(false);
    document.getElementById('btn-settings-fs').onclick = toggleFullscreen;
    document.getElementById('btn-leave-match').onclick = () => { toggleSettings(false); backToMenu(); };
    document.getElementById('tog-autoaim').onclick = () => { DS.settings.autoAim = !DS.settings.autoAim; DS.storage.saveSettings(DS.settings); syncSettingsUI(); };
    document.getElementById('tog-autofire').onclick = () => { DS.settings.autoFire = !DS.settings.autoFire; DS.storage.saveSettings(DS.settings); syncSettingsUI(); };
    document.getElementById('tog-gfx').onclick = () => { DS.settings.gfxMode = DS.settings.gfxMode === 'high' ? 'phone' : 'high'; DS.storage.saveSettings(DS.settings); syncSettingsUI(); };
    document.getElementById('sel-music-theme').onchange = e => { DS.settings.musicTheme = e.target.value; DS.storage.saveSettings(DS.settings); syncSettingsUI(); };
    document.getElementById('rng-music').oninput = e => { DS.settings.musicVol = Number(e.target.value); document.getElementById('lbl-music').textContent = DS.settings.musicVol + '%'; DS.audio.applyVolumes(); DS.storage.saveSettings(DS.settings); };
    document.getElementById('rng-sfx').oninput = e => { DS.settings.sfxVol = Number(e.target.value); document.getElementById('lbl-sfx').textContent = DS.settings.sfxVol + '%'; DS.audio.applyVolumes(); DS.storage.saveSettings(DS.settings); };

    document.getElementById('btn-oc-close').onclick = () => toggleOverclock(false);
    document.getElementById('btn-oc-buy').onclick = () => DS.net.queueAction('overclock');
    document.getElementById('btn-dc-reconnect').onclick = () => { document.getElementById('scr-disconnect').classList.add('hidden'); DS.net.manualReconnectNow(); };
    document.getElementById('btn-dc-menu').onclick = () => { document.getElementById('scr-disconnect').classList.add('hidden'); backToMenu(); };
    document.getElementById('btn-redeploy').onclick = backToMenu;

    document.getElementById('btn-ping-hud').onclick = () => { if (DS.fx.running) DS.net.queueAction('ping'); };
    document.getElementById('btn-candle-hud').onclick = () => { if (DS.fx.running) DS.net.queueAction('candle'); };
    document.getElementById('btn-door-hud').onclick = () => { if (DS.fx.running) DS.net.queueAction('swap', 97); };
    document.getElementById('btn-overclock-hud').onclick = () => { if (DS.fx.running) toggleOverclock(true); };
    document.getElementById('btn-shop-hud').onclick = () => { if (DS.fx.running) openArmoryShop(); };
    document.getElementById('btn-shop-close').onclick = closeArmoryShop;
    document.getElementById('btn-wep-prev').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); DS.audio.ensure(); if (DS.fx.running && !DS.fx.paused) cycleSlot(-1); });
    document.getElementById('btn-wep-next').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); DS.audio.ensure(); if (DS.fx.running && !DS.fx.paused) cycleSlot(1); });
    document.querySelectorAll('.wep-slot-pip').forEach(btn => btn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); const idx = Number(btn.dataset.slot), p = DS.state.players.find(pl => pl.id === DS.net.localPlayerId); if (DS.fx.running && !DS.fx.paused && p && p.slots[idx] && p.activeSlot !== idx) { DS.audio.ensure(); DS.net.queueAction('swap', idx); } }));
    document.getElementById('btn-wep-reload').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); DS.audio.ensure(); if (DS.fx.running && !DS.fx.paused) DS.net.queueAction('reload'); });
    document.getElementById('btn-dash-hud').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); DS.audio.ensure(); if (DS.fx.running && !DS.fx.paused) DS.net.queueAction('dash'); });
    document.getElementById('btn-fuse-hud').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); DS.audio.ensure(); if (DS.fx.running && !DS.fx.paused) DS.net.queueAction('swap', 98); });
    document.getElementById('btn-skill-hud').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); DS.audio.ensure(); if (DS.fx.running && !DS.fx.paused) DS.net.queueAction('skill'); });
    document.getElementById('btn-nade-hud').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); DS.audio.ensure(); if (DS.fx.running && !DS.fx.paused) DS.net.queueAction('nade'); });
    const sh = document.getElementById('btn-shoot-hud');
    sh.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); DS.audio.ensure(); input.touchFireHeld = true; });
    sh.addEventListener('pointerup', () => { input.touchFireHeld = false; });
    sh.addEventListener('pointercancel', () => { input.touchFireHeld = false; });

    const wrap = document.getElementById('game-wrap');
    wrap.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'touch') return; DS.audio.ensure(); enableTouchUI();
      if (!DS.fx.running || DS.fx.paused || isAnyModalOpen() || e.target.closest('button, input, select')) return;
      e.preventDefault();
      if (e.clientX < window.innerWidth * 0.45) { if (!input.joyL.active) activateFloatingStick(input.joyL, 'joy-left', 'stick-left', e.pointerId, e.clientX, e.clientY); }
      else { if (!input.joyR.active) activateFloatingStick(input.joyR, 'joy-right', 'stick-right', e.pointerId, e.clientX, e.clientY); }
    });
    window.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') {
        if (input.joyL.active && e.pointerId === input.joyL.id) updateFloatingStick(input.joyL, 'joy-left', 'stick-left', e.clientX, e.clientY);
        else if (input.joyR.active && e.pointerId === input.joyR.id) updateFloatingStick(input.joyR, 'joy-right', 'stick-right', e.clientX, e.clientY);
        return;
      }
      const cv = document.getElementById('game'), r = cv.getBoundingClientRect();
      input.mouseScreenX = ((e.clientX - r.left) / r.width) * C.VIEW_W;
      input.mouseScreenY = ((e.clientY - r.top) / r.height) * C.VIEW_H;
      DS.fx.mouseActive = true;
    });
    const endTouchPtr = e => {
      if (input.joyL.active && e.pointerId === input.joyL.id) resetStick(input.joyL, 'joy-left', 'stick-left');
      if (input.joyR.active && e.pointerId === input.joyR.id) resetStick(input.joyR, 'joy-right', 'stick-right');
      if (e.pointerType !== 'touch' && e.button === 0) input.mouseDown = false;
    };
    window.addEventListener('pointerup', endTouchPtr); window.addEventListener('pointercancel', endTouchPtr);

    const cv = document.getElementById('game');
    cv.addEventListener('pointerdown', e => {
      DS.audio.ensure(); if (e.pointerType === 'touch') return;
      const r = cv.getBoundingClientRect(); input.mouseScreenX = ((e.clientX - r.left) / r.width) * C.VIEW_W; input.mouseScreenY = ((e.clientY - r.top) / r.height) * C.VIEW_H;
      DS.fx.mouseActive = true; if (e.button === 0 && !DS.fx.paused && !isAnyModalOpen()) input.mouseDown = true;
    });

    window.addEventListener('keydown', e => {
      if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
      const k = e.key.toLowerCase(); input.keys[k] = true;
      const lp = DS.state.players.find(pl => pl.id === DS.net.localPlayerId);
      if (k === 'escape' && !document.getElementById('scr-match-shop').classList.contains('hidden')) { closeArmoryShop(); return; }
      if (k === 'escape') { if (!document.getElementById('scr-overclock').classList.contains('hidden')) { toggleOverclock(false); return; } if (DS.fx.running && !DS.state.draftActive && !(lp && lp.isDrafting)) { toggleSettings(); return; } }
      if (!DS.fx.running || DS.fx.paused || (lp && lp.isDrafting)) return;
      if (k === 'r') DS.net.queueAction('reload');
      if (k === 'e') { if (DS.sim.isNearArmory && DS.sim.isNearArmory(lp)) openArmoryShop(); else if (DS.sim.isNearOverclock(lp)) toggleOverclock(true); else if (DS.sim.getNearestBlastDoor && DS.sim.getNearestBlastDoor(lp)) DS.net.queueAction('swap', 97); else DS.net.queueAction('skill'); }
      if (k === 'f') DS.net.queueAction('swap', 98);
      if (k === ' ' || k === 'shift') { e.preventDefault(); DS.net.queueAction('dash'); }
      if (k === 'q' || k === '1' || k === '2' || k === '3') DS.net.queueAction('swap', k === '1' ? 0 : k === '2' ? 1 : k === '3' ? 2 : -1);
      if (k === 'g') DS.net.queueAction('nade');
      if (k === 'c') DS.net.queueAction('candle');
      if (k === 'p') DS.net.queueAction('ping');
    });
    window.addEventListener('keyup', e => { input.keys[e.key.toLowerCase()] = false; });
    window.addEventListener('wheel', e => {
      const lp = DS.state.players.find(pl => pl.id === DS.net.localPlayerId);
      if (!DS.fx.running || DS.fx.paused || DS.state.draftActive || (lp && lp.isDrafting) || isAnyModalOpen()) return;
      if (Math.abs(e.deltaY) < 1) return;
      e.preventDefault();
      const now = performance.now();
      if (now - lastWheelTs < 75) return;
      lastWheelTs = now;
      cycleSlot(e.deltaY > 0 ? 1 : -1);
    }, { passive:false });

    document.addEventListener('fullscreenchange', updateFsBtns); document.addEventListener('webkitfullscreenchange', updateFsBtns);
    window.addEventListener('resize', checkOrientation); window.addEventListener('orientationchange', checkOrientation);

    const hasTouch = ('ontouchstart' in window || navigator.maxTouchPoints > 0);
    document.getElementById('controls-layer').classList.toggle('is-desktop', !hasTouch);
    if (hasTouch) enableTouchUI();
    syncSettingsUI(); checkOrientation(); showScreen('scr-menu');
    if (DS.Audio) DS.Audio.setMusicState('menu');
  }

  DS.ui = {
    input, get selectedClass() { return selectedClass; }, get selectedGadget() { return selectedGadget; },
    init, showScreen, showToast, showKillStreak, showReconnectBanner, hideReconnectBanner,
    updatePingUI, refreshMenuMeta, syncDevHudButton,
    showDraft, hideDraft, updateDraftTimer,
    showDisconnect, showEndScreen, renderLobby, renderPlayLobby, refreshOverclockIfOpen,
    launchMatch, resumeAfterReconnect, backToMenu,
    updateHUD, getLocalInput, getPlayerInput, isAnyModalOpen, openArmoryShop, closeArmoryShop
  };
})();