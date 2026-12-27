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
  let armoryTab = 'assault';
  let armoryMode = 'classes';
  let selectedWeaponKey = 'barrett';
  let allowPortrait = false;

  const ALL_SCREENS = [
    'scr-menu','scr-play','scr-solo','scr-lobby',
    'scr-skills','scr-lab','scr-armory','scr-draft',
    'scr-settings','scr-help','scr-overclock','scr-disconnect','scr-end'
  ];

  function isAnyModalOpen() {
    for (const sid of ALL_SCREENS) {
      if (sid === 'scr-menu' || sid === 'scr-draft') continue;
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
    if (id === 'scr-menu' || id === 'scr-play' || id === 'scr-solo' || id === 'scr-lobby' || id === 'scr-skills' || id === 'scr-lab' || id === 'scr-armory') {
      document.getElementById('hud').classList.add('hidden');
      document.getElementById('controls-layer').classList.add('hidden');
      resetJoysticks();
    }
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
  function hideReconnectBanner() {
    const el = document.getElementById('reconnect-banner');
    if (el) el.classList.add('hidden');
  }

  function refreshMenuMeta() {
    const cs = DS.storage.getCallsign();
    const meta = DS.storage.getMeta();
    const spent = DS.getAssaultSpent(meta.skills);
    const availSp = Math.max(0, meta.assaultLevel - spent);

    const badge = document.getElementById('menu-callsign-badge');
    if (badge) badge.textContent = `${cs} // ASSAULT LV. ${meta.assaultLevel}`;

    const emblem = document.getElementById('menu-lvl-emblem');
    if (emblem) emblem.textContent = `L${meta.assaultLevel}`;

    const xpBar = document.getElementById('menu-xp-bar');
    if (xpBar) {
      const need = DS.xpForLevel(meta.assaultLevel);
      const pct = meta.assaultLevel >= C.MAX_ASSAULT_LEVEL ? 100 : Math.min(100, (meta.assaultXp / need) * 100);
      xpBar.style.width = `${pct}%`;
    }

    const bw = document.getElementById('menu-best-wave');
    if (bw) bw.textContent = `BEST: ${DS.storage.getBestWave()}W`;

    const mc = document.getElementById('menu-credits');
    if (mc) mc.textContent = `${meta.credits} CR`;

    const spLbl = document.getElementById('menu-sp-lbl');
    if (spLbl) spLbl.textContent = `SP: ${availSp}`;

    const sumBadge = `ASSAULT LV. ${meta.assaultLevel} • ${meta.credits} CR • SP: ${availSp}`;
    ['play-meta-badge', 'solo-meta-badge', 'lobby-meta-badge'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = sumBadge;
    });
  }

  function isFullscreen() {
    return !!(document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement);
  }
  function updateFsBtns() {
    const icon = isFullscreen() ? '✕' : '⛶';
    const b1 = document.getElementById('btn-menu-fs');
    const b2 = document.getElementById('btn-settings-fs');
    if (b1) b1.textContent = icon;
    if (b2) b2.textContent = isFullscreen() ? '✕ EXIT FULL' : '⛶ FULLSCREEN';
  }
  function requestLandscapeFS() {
    const el = document.documentElement;
    const req = el.requestFullscreen || el.webkitRequestFullscreen || el.mozRequestFullScreen;
    if (req) {
      Promise.resolve(req.call(el)).then(() => {
        if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
      }).catch(() => {});
    }
  }
  function enterFullscreenIfMobile() {
    const isMob = ('ontouchstart' in window) || navigator.maxTouchPoints > 0 || window.innerWidth <= 900;
    if (isMob && !isFullscreen()) requestLandscapeFS();
  }
  function toggleFullscreen() {
    DS.audio.ensure();
    if (isFullscreen()) {
      const ex = document.exitFullscreen || document.webkitExitFullscreen || document.mozCancelFullScreen;
      if (ex) Promise.resolve(ex.call(document)).catch(() => {});
      if (screen.orientation && screen.orientation.unlock) { try { screen.orientation.unlock(); } catch {} }
    } else {
      requestLandscapeFS();
    }
  }

  function checkOrientation() {
    const isPort = window.innerHeight > window.innerWidth && (DS.fx.isTouch || window.innerWidth <= 820);
    document.getElementById('rotate-overlay').classList.toggle('hidden', !isPort || allowPortrait);
  }

  function enableTouchUI() {
    if (DS.fx.isTouch) return;
    DS.fx.isTouch = true;
    document.getElementById('joy-left').classList.remove('hidden');
    document.getElementById('joy-right').classList.remove('hidden');
    document.getElementById('controls-layer').classList.remove('is-desktop');
    syncTouchShootBtn();
    checkOrientation();
  }
  function syncTouchShootBtn() {
    const sb = document.getElementById('btn-shoot-hud');
    if (sb) sb.classList.toggle('hidden', !(DS.fx.isTouch && !DS.settings.autoFire));
  }

  function resetStick(js, zoneId, stickId) {
    js.active = false; js.id = null; js.dx = 0; js.dy = 0; js.mag = 0;
    const zEl = document.getElementById(zoneId), sEl = document.getElementById(stickId);
    if (zEl) { zEl.classList.remove('active'); zEl.style.left = ''; zEl.style.right = ''; zEl.style.top = ''; zEl.style.bottom = ''; }
    if (sEl) sEl.style.transform = 'translate(-50%, -50%)';
  }
  function resetJoysticks() {
    resetStick(input.joyL, 'joy-left', 'stick-left');
    resetStick(input.joyR, 'joy-right', 'stick-right');
    input.touchFireHeld = false;
  }
  function updateFloatingStick(js, zoneId, stickId, cx, cy) {
    const maxR = 32;
    let dx = cx - js.ox, dy = cy - js.oy;
    const d = Math.hypot(dx, dy);
    if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
    js.dx = dx / maxR; js.dy = dy / maxR; js.mag = Math.min(1, d / maxR);
    const sEl = document.getElementById(stickId);
    if (sEl) sEl.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  }
  function activateFloatingStick(js, zoneId, stickId, pid, cx, cy) {
    js.active = true; js.id = pid; js.ox = cx; js.oy = cy; js.dx = 0; js.dy = 0; js.mag = 0;
    const zEl = document.getElementById(zoneId);
    if (zEl) {
      zEl.classList.remove('hidden'); zEl.classList.add('active');
      zEl.style.left = `${cx - 48}px`; zEl.style.top = `${cy - 48}px`;
      zEl.style.right = 'auto'; zEl.style.bottom = 'auto';
    }
    updateFloatingStick(js, zoneId, stickId, cx, cy);
  }

  function renderDifficultyPills(containerId, activeDiff, canEdit, onSelect) {
    const el = document.getElementById(containerId);
    if (!el) return;
    el.innerHTML = Object.values(DS.DIFFICULTIES).map(d =>
      `<button class="btn ${activeDiff === d.id ? 'selected' : ''}" data-diff="${d.id}" ${canEdit ? '' : 'disabled'}>${d.label}</button>`
    ).join('');
    if (canEdit) {
      el.querySelectorAll('.btn').forEach(b => {
        b.onclick = () => { DS.audio.play('ui'); onSelect(b.dataset.diff); };
      });
    }
  }

  function renderSoloSetup() {
    renderDifficultyPills('solo-diff-pills', selectedDiff, true, diffId => {
      selectedDiff = diffId;
      renderSoloSetup();
    });
    document.getElementById('solo-map-list').innerHTML = DS.MAPS.map(m =>
      `<div class="sel-item ${selectedMap === m.id ? 'selected' : ''}" data-mid="${m.id}">
        <h4>${m.name}</h4><span>${m.desc}</span>
      </div>`
    ).join('');
    document.querySelectorAll('#solo-map-list .sel-item').forEach(el => {
      el.onclick = () => { selectedMap = el.dataset.mid; DS.audio.play('ui'); renderSoloSetup(); };
    });
    document.getElementById('solo-class-list').innerHTML = Object.values(DS.CLASSES).map(c =>
      `<div class="sel-item ${selectedClass === c.id ? 'selected' : ''}" data-cid="${c.id}">
        <h4>${c.name} <span style="color:var(--cyan)">(${c.role})</span></h4>
        <span>${DS.WEAPONS[c.primaryKey].name} • ${c.skillDesc}</span>
      </div>`
    ).join('');
    document.querySelectorAll('#solo-class-list .sel-item').forEach(el => {
      el.onclick = () => { selectedClass = el.dataset.cid; DS.audio.play('ui'); renderSoloSetup(); };
    });
    refreshMenuMeta();
  }

  function renderLobby() {
    const net = DS.net;
    document.getElementById('lobby-room-code').textContent = net.roomCode;
    document.getElementById('lobby-role-tag').textContent = net.mode === 'host' ? 'HOSTING' : 'JOINED';
    const mp = DS.MAPS.find(m => m.id === net.lobbyMap) || DS.MAPS[0];
    document.getElementById('lobby-map-name').textContent = mp.name;
    document.getElementById('lobby-map-desc').textContent = mp.desc;
    document.getElementById('lobby-map-lock').textContent = net.mode === 'host' ? 'HOST MAP CONTROL' : 'LOCKED TO HOST';
    document.getElementById('btn-map-prev').style.visibility = net.mode === 'host' ? 'visible' : 'hidden';
    document.getElementById('btn-map-next').style.visibility = net.mode === 'host' ? 'visible' : 'hidden';

    const activeDiff = (net.mode === 'host' || net.mode === 'client') ? (net.lobbyDiff || 'normal') : selectedDiff;
    const diffLock = document.getElementById('lobby-diff-lock');
    if (diffLock) diffLock.textContent = net.mode === 'host' ? 'HOST DIFFICULTY CONTROL' : `LOCKED TO HOST • ${(DS.DIFFICULTIES[activeDiff] || DS.DIFFICULTIES.normal).label}`;
    renderDifficultyPills('lobby-diff-pills', activeDiff, net.mode === 'host', diffId => {
      selectedDiff = diffId;
      DS.net.setDifficulty(diffId);
    });

    let html = '';
    for (let i = 0; i < 4; i++) {
      const m = net.lobbyRoster[i];
      if (m) {
        const cls = DS.CLASSES[m.classId] || DS.CLASSES.assault;
        const badge = m.disconnected ? '<span class="badge-recon">RECON</span>' : `<span class="badge-ready">${m.isHost ? 'HOST' : 'READY'}</span>`;
        html += `<div class="slot-card ${m.id === net.localPlayerId ? 'you' : ''}">
          <div class="slot-head"><span>${m.name}</span>${badge}</div>
          <div class="slot-avatar">${DS.weaponSVG(DS.WEAPONS[cls.primaryKey].svg, m.id === net.localPlayerId ? '#38d2ff' : '#9fb2c7')}</div>
          <div style="font-size:10px;font-weight:800;color:#fff;">${cls.name}</div>
        </div>`;
      } else {
        html += `<div class="slot-card empty"><div class="slot-head"><span>SLOT ${i + 1}</span></div><div class="slot-avatar"><span class="mini-lbl">OPEN</span></div></div>`;
      }
    }
    document.getElementById('lobby-squad-grid').innerHTML = html;

    document.getElementById('lobby-class-pills').innerHTML = Object.values(DS.CLASSES).map(c =>
      `<button class="btn ${selectedClass === c.id ? 'selected' : ''}" data-cid="${c.id}">${c.name}</button>`
    ).join('');
    document.querySelectorAll('#lobby-class-pills .btn').forEach(b => {
      b.onclick = () => { selectedClass = b.dataset.cid; DS.net.changeClass(selectedClass); renderLobby(); };
    });

    const deployBtn = document.getElementById('btn-lobby-deploy');
    const msgEl = document.getElementById('lobby-msg');
    deployBtn.classList.toggle('hidden', net.mode !== 'host');
    msgEl.textContent = net.mode === 'host' ? `${net.lobbyRoster.length} / 4 Ready` : 'Waiting for Host...';
    refreshMenuMeta();
  }

  // ===== C1. LV. 60 ASSAULT -> SIEGE ENGINEER SKILL TREE =====
  function renderSkillTree() {
    const meta = DS.storage.getMeta();
    const spent = DS.getAssaultSpent(meta.skills);
    const avail = Math.max(0, meta.assaultLevel - spent);
    const needXp = DS.xpForLevel(meta.assaultLevel);
    const isMax = meta.assaultLevel >= C.MAX_ASSAULT_LEVEL;

    const lvLbl = document.getElementById('skill-lv-lbl');
    if (lvLbl) lvLbl.textContent = `LV. ${meta.assaultLevel} / ${C.MAX_ASSAULT_LEVEL} • ${isMax ? 'MAX LEVEL' : `${meta.assaultXp} / ${needXp} XP`}`;
    const spLbl = document.getElementById('skill-sp-lbl');
    if (spLbl) spLbl.textContent = `${avail} SP`;
    const xpFill = document.getElementById('skill-xp-fill');
    if (xpFill) xpFill.style.width = isMax ? '100%' : `${Math.min(100, (meta.assaultXp / needXp) * 100)}%`;

    const promoTag = document.getElementById('skill-promo-tag');
    if (promoTag) {
      promoTag.textContent = (meta.skills.siege_eng >= 1) ? 'SIEGE ENGINEER PROMOTED' : 'ASSAULT (PROMOTION AT 10 SP)';
      promoTag.style.color = (meta.skills.siege_eng >= 1) ? 'var(--gold)' : 'var(--cyan)';
    }

    const renderGrid = (nodes, containerId) => {
      const el = document.getElementById(containerId);
      if (!el) return;
      el.innerHTML = nodes.map(node => {
        const cur = meta.skills[node.id] || 0;
        const maxed = cur >= node.maxRank;
        let reqOk = true;
        if (node.req) {
          for (const [rk, rv] of Object.entries(node.req)) {
            if ((meta.skills[rk] || 0) < rv) { reqOk = false; break; }
          }
        }
        const cost = maxed ? 0 : node.costs[cur];
        const canBuy = !maxed && reqOk && avail >= cost;
        const cls = maxed ? 'unlocked' : (!reqOk ? 'locked' : (node.tier === 'promo' ? 'promo' : ''));
        const curDesc = cur > 0 ? node.rankLabels[cur - 1] : 'LOCKED';
        const nextDesc = maxed ? 'MAXED' : node.rankLabels[cur];

        return `<div class="skill-node ${cls}">
          <div class="skill-node-head">
            <span class="skill-node-title">${node.name}</span>
            <span class="skill-rank-pill">${cur}/${node.maxRank}</span>
          </div>
          <div class="skill-node-desc">
            ${node.desc}<br/>
            <b style="color:var(--cyan);">NOW:</b> ${curDesc}<br/>
            ${maxed ? '' : `<b style="color:var(--gold);">NEXT:</b> ${nextDesc}`}
          </div>
          <div class="skill-node-foot">
            <span class="skill-cost-txt">${maxed ? 'MAXED' : (reqOk ? `${cost} SP` : 'PREREQ NEEDED')}</span>
            <button class="btn sm-btn ${canBuy ? 'primary' : ''}" data-skill="${node.id}" ${canBuy ? '' : 'disabled'}>
              ${maxed ? 'DONE' : `+ LEARN`}
            </button>
          </div>
        </div>`;
      }).join('');
    };

    renderGrid(DS.ASSAULT_SKILL_TREE.filter(n => n.tier === 'base'), 'skill-grid-base');
    renderGrid(DS.ASSAULT_SKILL_TREE.filter(n => n.tier === 'promo'), 'skill-grid-promo');
    renderGrid(DS.ASSAULT_SKILL_TREE.filter(n => n.tier === 'mech'), 'skill-grid-mech');

    document.querySelectorAll('#scr-skills button[data-skill]').forEach(btn => {
      btn.onclick = () => {
        const res = DS.storage.upgradeSkill(btn.dataset.skill);
        if (res.ok) {
          DS.audio.play('perk_buy', false);
          refreshMenuMeta();
          renderSkillTree();
        }
      };
    });
  }

  // ===== C2. GLOBAL UPGRADE LAB =====
  function renderLab() {
    const meta = DS.storage.getMeta();
    const cr = meta.credits;
    const crLbl = document.getElementById('lab-credits-lbl');
    if (crLbl) crLbl.textContent = `${cr} CR`;

    const el = document.getElementById('lab-grid');
    if (!el) return;
    el.innerHTML = DS.GLOBAL_LAB.map(u => {
      const cur = meta.lab[u.id] || 0;
      const maxed = cur >= 5;
      const cost = maxed ? 0 : DS.LAB_COSTS[cur];
      const canBuy = !maxed && cr >= cost;
      const pips = [0,1,2,3,4].map(i => `<span class="lab-pip ${cur > i ? 'on' : ''}"></span>`).join('');
      const curTxt = cur > 0 ? u.fmt(cur) : 'NONE';
      const nextTxt = maxed ? 'MAXED' : u.fmt(cur + 1);

      return `<div class="lab-card">
        <div class="lab-head">
          <span class="lab-title">${u.name}</span>
          <span class="lab-pips">${pips}</span>
        </div>
        <div class="lab-desc">${u.desc}</div>
        <div class="lab-foot">
          <span class="lab-bonus">${curTxt} → ${nextTxt}</span>
          <button class="btn sm-btn ${canBuy ? 'primary' : ''}" data-lab="${u.id}" ${canBuy ? '' : 'disabled'}>
            ${maxed ? 'MAX' : `${cost} CR`}
          </button>
        </div>
      </div>`;
    }).join('');

    document.querySelectorAll('#scr-lab button[data-lab]').forEach(btn => {
      btn.onclick = () => {
        const res = DS.storage.upgradeLab(btn.dataset.lab);
        if (res.ok) {
          DS.audio.play('perk_buy', false);
          refreshMenuMeta();
          renderLab();
        }
      };
    });
  }

  function renderWeaponPreview() {
    const w = DS.WEAPONS[selectedWeaponKey] || DS.WEAPONS.barrett;
    const rpm = Math.round(60 / w.fireRate);
    const det = document.getElementById('armory-wep-detail');
    if (!det) return;
    det.classList.toggle('mythic', !!w.mythic);
    det.innerHTML = `
      <div class="wep-prev-top">
        <div>
          <div style="font-size:11.5px;font-weight:900;color:${w.mythic ? 'var(--mythic)' : '#fff'};">${w.name}</div>
          <div class="mini-lbl" style="color:${w.mythic ? 'var(--gold)' : 'var(--cyan)'};">${w.mythic ? 'MYTHIC EVOLUTION • ' : ''}${w.trait || w.mode}</div>
        </div>
        <div>${DS.weaponSVG(w.svg, w.mythic ? '#d96bff' : w.color)}</div>
      </div>
      <div class="wep-stat-grid">
        <div class="wep-stat-cell"><b>${w.pellets > 1 ? `${w.damage}x${w.pellets}` : w.damage}</b>DMG</div>
        <div class="wep-stat-cell"><b>${rpm}</b>RPM</div>
        <div class="wep-stat-cell"><b>${w.magSize}</b>MAG</div>
        <div class="wep-stat-cell"><b>${w.reloadTime.toFixed(1)}s</b>RELOAD</div>
      </div>`;

    document.getElementById('armory-wep-list').innerHTML = Object.values(DS.WEAPONS).map(wp =>
      `<button class="wep-chip ${wp.mythic ? 'mythic' : ''} ${selectedWeaponKey === wp.key ? 'active' : ''}" data-wk="${wp.key}">${wp.mythic ? '✦ ' : ''}${wp.short}</button>`
    ).join('');
    document.querySelectorAll('#armory-wep-list .wep-chip').forEach(ch => {
      ch.onclick = () => { selectedWeaponKey = ch.dataset.wk; DS.audio.play('ui'); renderWeaponPreview(); };
    });
  }

  function renderArmory() {
    const meta = DS.storage.getMeta();
    const crLbl = document.getElementById('armory-credits-lbl');
    if (crLbl) crLbl.textContent = `${meta.credits} CR`;

    document.getElementById('armory-mode-classes').classList.toggle('active', armoryMode === 'classes');
    document.getElementById('armory-mode-weapons').classList.toggle('active', armoryMode === 'weapons');
    document.getElementById('armory-view-classes').classList.toggle('hidden', armoryMode !== 'classes');
    document.getElementById('armory-view-weapons').classList.toggle('hidden', armoryMode !== 'weapons');

    document.getElementById('armory-tabs').innerHTML = Object.values(DS.CLASSES).map(c =>
      `<button class="btn ${armoryTab === c.id ? 'active' : ''}" data-tab="${c.id}">${c.name.split(' ')[0]}</button>`
    ).join('');
    document.querySelectorAll('#armory-tabs .btn').forEach(b => {
      b.onclick = () => { armoryTab = b.dataset.tab; DS.audio.play('ui'); renderArmory(); };
    });

    const c = DS.CLASSES[armoryTab], pri = DS.WEAPONS[c.primaryKey];
    const bar = (lbl, v) => `<div class="stat-row"><span>${lbl}</span><div class="stat-bar"><div class="stat-fill" style="width:${v}%"></div></div><span>${v}</span></div>`;
    document.getElementById('armory-class-body').innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <div><div style="font-size:14px;font-weight:900;color:#fff;">${c.name}</div><div class="mini-lbl" style="color:var(--amber);">${c.role}</div></div>
        <div>${DS.weaponSVG(pri.svg, '#38d2ff')}</div>
      </div>
      ${bar('HEALTH', c.stats.health)}${bar('SPEED', c.stats.speed)}${bar('ARMOR', c.stats.armor)}${bar('RELOAD', c.stats.reload)}
      <div style="margin-top:6px;padding:7px;border:1px solid var(--border);background:#0c1117;font-size:9.5px;line-height:1.4;">
        <div><b style="color:var(--cyan);">PRIMARY:</b> ${pri.name} (${pri.magSize} Mag • ∞)</div>
        <div><b style="color:var(--amber);">SKILL:</b> ${c.skillDesc}</div>
      </div>`;

    const note = document.getElementById('armory-best-matrix');
    if (note) {
      note.innerHTML = `<b>RECORD MATRIX:</b><br/>
      City: N ${meta.bestWaves.city.normal}W / H ${meta.bestWaves.city.hard}W / I ${meta.bestWaves.city.insane}W<br/>
      Bunker: N ${meta.bestWaves.bunker.normal}W / H ${meta.bestWaves.bunker.hard}W / I ${meta.bestWaves.bunker.insane}W<br/>
      Outpost: N ${meta.bestWaves.outpost.normal}W / H ${meta.bestWaves.outpost.hard}W / I ${meta.bestWaves.outpost.insane}W`;
    }

    renderWeaponPreview();
    document.getElementById('armory-blueprints').innerHTML = (DS.FUSION_RECIPES || []).map(rec => {
      const outW = DS.WEAPONS[rec.out];
      return `<div class="bp-card" data-wk="${rec.out}" style="cursor:pointer;">
        <div class="bp-stamp">LV.3 DUAL FUSION</div>
        <div style="margin:2px 0;">${DS.weaponSVG(outW.svg, '#d96bff')}</div>
        <h4>${outW.name}</h4>
        <p><b style="color:var(--gold);">${rec.pairTxt}</b><br/>${rec.label}</p>
      </div>`;
    }).join('');
    document.querySelectorAll('#armory-blueprints .bp-card').forEach(card => {
      card.onclick = () => { selectedWeaponKey = card.dataset.wk; DS.audio.play('ui'); renderWeaponPreview(); };
    });
  }

  // ===== EVERY-3-WAVES TACTICAL PERK DRAFT OVERLAY =====
  function showDraft(choices, wave) {
    const modal = document.getElementById('scr-draft');
    if (!modal) return;
    const wLbl = document.getElementById('draft-wave-lbl');
    if (wLbl) wLbl.textContent = `WAVE ${wave} CLEAR`;

    const grid = document.getElementById('draft-cards-grid');
    if (grid) {
      grid.innerHTML = (choices || []).map((c, idx) => `
        <button class="draft-card ${c.rarity}" data-draft="${idx}">
          <div>
            <span class="draft-rarity">${c.rarity.toUpperCase()}</span>
            <div class="draft-name">${c.name}</div>
            <div class="draft-desc">${c.desc}</div>
          </div>
          <div class="draft-pick-cta">TAP TO SELECT</div>
        </button>
      `).join('');
      grid.querySelectorAll('.draft-card').forEach(btn => {
        btn.onclick = () => {
          const idx = Number(btn.dataset.draft);
          DS.net.queueAction('swap', 100 + idx);
        };
      });
    }
    updateDraftTimer(C.DRAFT_AUTO_SECONDS || 15);
    modal.classList.remove('hidden');
    DS.audio.play('overclock', false);
  }

  function hideDraft() {
    const modal = document.getElementById('scr-draft');
    if (modal) modal.classList.add('hidden');
  }

  function updateDraftTimer(secLeft) {
    const lbl = document.getElementById('draft-timer-lbl');
    const fill = document.getElementById('draft-timer-fill');
    const maxSec = C.DRAFT_AUTO_SECONDS || 15;
    if (lbl) lbl.textContent = `${Math.ceil(secLeft)}s`;
    if (fill) fill.style.width = `${Math.max(0, Math.min(100, (secLeft / maxSec) * 100))}%`;
  }

  function syncSettingsUI() {
    const s = DS.settings;
    const aa = document.getElementById('tog-autoaim'); aa.textContent = s.autoAim ? 'ON' : 'OFF'; aa.classList.toggle('on', s.autoAim);
    const af = document.getElementById('tog-autofire'); af.textContent = s.autoFire ? 'ON' : 'OFF'; af.classList.toggle('on', s.autoFire);
    const gx = document.getElementById('tog-gfx'); gx.textContent = s.gfxMode === 'phone' ? 'PHONE 60FPS' : 'HIGH'; gx.classList.toggle('on', s.gfxMode === 'high');
    document.getElementById('sel-music-theme').value = s.musicTheme || 'auto';
    document.getElementById('lbl-now-playing').textContent = 'Now Playing: ' + DS.audio.getCurrentTrackTitle();
    document.getElementById('rng-music').value = s.musicVol; document.getElementById('lbl-music').textContent = `${s.musicVol}%`;
    document.getElementById('rng-sfx').value = s.sfxVol; document.getElementById('lbl-sfx').textContent = `${s.sfxVol}%`;
    document.getElementById('btn-menu-audio').textContent = (s.sfxVol > 0 || s.musicVol > 0) ? '🔊' : '🔇';
    document.getElementById('btn-leave-match').classList.toggle('hidden', !DS.fx.running);
    syncTouchShootBtn();
    updateFsBtns();
  }

  function toggleSettings(force = null) {
    DS.audio.ensure();
    const el = document.getElementById('scr-settings');
    const open = force !== null ? force : el.classList.contains('hidden');
    el.classList.toggle('hidden', !open);
    DS.fx.paused = (DS.fx.running && DS.net.mode === 'solo') ? open : false;
    input.mouseDown = false; resetJoysticks();
    if (open) syncSettingsUI();
  }

  function renderOverclock() {
    const p = DS.state.players.find(pl => pl.id === DS.net.localPlayerId) || DS.state.players[0];
    if (!p) return;
    const sl = DS.sim.getActiveSlot(p), eff = DS.getEffectiveWeapon(sl, p.classId, p.reloadMult || null), curT = eff.tier;
    document.getElementById('oc-gun-lbl').textContent = `${eff.base.name} • ${eff.base.mythic ? 'MYTHIC EVOLVED' : `TIER ${curT}${curT === 3 ? ' (MAX)' : ''}`}`;
    document.getElementById('oc-wallet-lbl').textContent = `$${p.coins || 0}`;
    document.getElementById('oc-tiers-grid').innerHTML = [1,2,3].map(t => {
      const td = DS.OVERCLOCK_TIERS[t];
      const cls = curT >= t ? 'done' : (curT + 1 === t ? 'next' : '');
      const mag = Math.round(eff.base.magSize * td.magMult);
      return `<div class="oc-tier ${cls}"><b>TIER ${t}</b><br/>$${td.cost}<br/><span style="color:var(--muted);font-size:8px">${td.label}</span><br/><b style="color:var(--cyan)">MAG: ${mag}</b></div>`;
    }).join('');

    const buyBtn = document.getElementById('btn-oc-buy'), prev = document.getElementById('oc-mag-preview');
    if (eff.base.mythic) {
      prev.textContent = `MYTHIC WEAPON ACTIVE (MAG: ${eff.magSize})`;
      buyBtn.textContent = 'MYTHIC MAXED'; buyBtn.disabled = true;
    } else if (curT >= 3) {
      prev.textContent = `CURRENT MAG: ${eff.magSize} ROUNDS (MAX OVERCLOCK)`;
      buyBtn.textContent = 'MAX TIER REACHED'; buyBtn.disabled = true;
    } else {
      const nx = DS.OVERCLOCK_TIERS[curT + 1], nextMag = Math.round(eff.base.magSize * nx.magMult);
      prev.textContent = `MAGAZINE: ${eff.magSize} → ${nextMag} (+INSTANT REFILL)`;
      buyBtn.textContent = `UPGRADE TIER ${curT + 1} ($${nx.cost})`;
      buyBtn.disabled = (p.coins || 0) < nx.cost;
    }

    const fuseBtn = document.getElementById('btn-oc-fuse');
    let canFuse = false, recipe = null;
    if (p.slots[0] && p.slots[1] && (p.slots[0].tier || 0) >= 3 && (p.slots[1].tier || 0) >= 3) {
      recipe = DS.findFusionRecipe(p.slots[0].key, p.slots[1].key);
      if (recipe) canFuse = true;
    }
    fuseBtn.classList.toggle('hidden', !canFuse);
    if (canFuse && recipe) {
      const outWep = DS.WEAPONS[recipe.out];
      fuseBtn.textContent = `✦ FUSE EVOLVED: ${outWep.name} (${recipe.label})`;
    }
  }
  function refreshOverclockIfOpen() {
    if (!document.getElementById('scr-overclock').classList.contains('hidden')) renderOverclock();
  }
  function toggleOverclock(force = null) {
    const el = document.getElementById('scr-overclock');
    const open = force !== null ? force : el.classList.contains('hidden');
    el.classList.toggle('hidden', !open);
    DS.fx.paused = (DS.fx.running && DS.net.mode === 'solo') ? open : false;
    input.mouseDown = false; resetJoysticks();
    if (open) renderOverclock();
  }

  function showDisconnect(msg) {
    hideReconnectBanner();
    DS.fx.running = false; DS.fx.paused = true; input.mouseDown = false; resetJoysticks();
    document.getElementById('dc-msg').textContent = msg || 'Lost connection to Host.';
    document.getElementById('btn-dc-reconnect').classList.toggle('hidden', !DS.net.lastRoomCode);
    document.getElementById('scr-disconnect').classList.remove('hidden');
  }

  function showEndScreen(victory, players, creditsEarned = 0, xpEarned = 0) {
    hideReconnectBanner();
    hideDraft();
    DS.fx.running = false; DS.fx.paused = false; input.mouseDown = false; resetJoysticks();
    document.getElementById('scr-overclock').classList.add('hidden');
    document.getElementById('scr-settings').classList.add('hidden');
    DS.audio.playStinger(victory ? 'victory' : 'gameover');

    const tEl = document.getElementById('end-title'), sEl = document.getElementById('end-sub');
    tEl.textContent = victory ? 'SECTOR SECURED — VICTORY!' : 'MIA — OVERRUN';
    tEl.style.color = victory ? '#34c768' : '#e44b4b';
    sEl.textContent = victory ? `ALL ${DS.state.maxWaves} WAVES CLEARED (${DS.state.difficulty.toUpperCase()})` : 'SQUAD SIGNAL LOST IN DEAD SECTOR';
    document.getElementById('go-wave').textContent = `${DS.state.wave} / ${DS.state.maxWaves}`;
    document.getElementById('go-kills').textContent = DS.state.stats.kills;
    const sec = Math.floor(DS.state.time);
    document.getElementById('go-time').textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    const crEl = document.getElementById('end-credits-earned');
    if (crEl) crEl.textContent = `+${creditsEarned || 0} CR • +${xpEarned || 0} XP EARNED  (TOTAL: ${DS.storage.getCredits()} CR)`;
    document.getElementById('end-scoreboard').innerHTML = (players || []).map(pl =>
      `<tr><td><b>${pl.name}</b></td><td>${(DS.CLASSES[pl.classId] || DS.CLASSES.assault).name}</td><td>${pl.kills}</td><td>${pl.damageDealt}</td></tr>`
    ).join('');
    document.getElementById('scr-end').classList.remove('hidden');
  }

  function launchMatch(st) {
    DS.audio.ensure();
    hideReconnectBanner();
    hideDraft();
    DS.map.load(st.mapId || 'city');
    DS.state = st;
    DS.sim.resetFX();
    const b = DS.map.getSpawnBase(st.mapId);
    DS.fx.cam = { x:b.x, y:b.y, z:0 };
    DS.fx.mainRoofAlpha = 1; DS.fx.outpostRoofAlpha = 1; DS.fx.floorAlphas = [1, 0, 0];
    DS.fx.paused = false; DS.fx.running = true;
    hideAllModals();
    document.getElementById('hud').classList.remove('hidden');
    document.getElementById('controls-layer').classList.remove('hidden');
    document.getElementById('controls-layer').classList.toggle('is-desktop', !DS.fx.isTouch);
    resetJoysticks();
    syncSettingsUI();
    updateHUD();
  }

  function resumeAfterReconnect(st) {
    DS.audio.ensure();
    hideReconnectBanner();
    hideDraft();
    if (!DS.state || DS.state.mapId !== st.mapId) DS.map.load(st.mapId || 'city');
    DS.state = st;
    const lp = st.players.find(pl => pl.id === DS.net.localPlayerId) || st.players[0];
    if (lp) DS.fx.cam = { x:lp.x, y:lp.y, z:lp.z };
    DS.fx.paused = false; DS.fx.running = true;
    hideAllModals();
    document.getElementById('hud').classList.remove('hidden');
    document.getElementById('controls-layer').classList.remove('hidden');
    document.getElementById('controls-layer').classList.toggle('is-desktop', !DS.fx.isTouch);
    resetJoysticks();
    syncSettingsUI();
    updateHUD();
  }

  function backToMenu() {
    DS.fx.running = false; DS.fx.paused = false;
    input.mouseDown = false; resetJoysticks();
    hideReconnectBanner();
    hideDraft();
    DS.net.cleanup(true);
    DS.map.load(selectedMap);
    refreshMenuMeta();
    showScreen('scr-menu');
  }

  function getLocalInput(p) {
    let mx = 0, my = 0;
    if (input.keys['w'] || input.keys['arrowup']) my -= 1;
    if (input.keys['s'] || input.keys['arrowdown']) my += 1;
    if (input.keys['a'] || input.keys['arrowleft']) mx -= 1;
    if (input.keys['d'] || input.keys['arrowright']) mx += 1;
    if (input.joyL.active) { mx += input.joyL.dx; my += input.joyL.dy; }
    const mag = Math.hypot(mx, my);
    if (mag > 1) { mx /= mag; my /= mag; }

    let firing = input.touchFireHeld, targeted = false;
    const ac = { tx:p.x + Math.cos(p.aimAngle) * 100, ty:p.y + Math.sin(p.aimAngle) * 100, targetZ:p.z + 8, aimAngle:p.aimAngle };

    if (input.joyR.active) {
      if (input.joyR.mag > 0.10) {
        ac.aimAngle = Math.atan2(input.joyR.dy, input.joyR.dx);
        ac.tx = p.x + Math.cos(ac.aimAngle) * 120; ac.ty = p.y + Math.sin(ac.aimAngle) * 120;
        firing = true;
      } else if (DS.settings.autoAim) {
        const found = DS.sim.findAimTarget(p, 210);
        if (found) { ac.aimAngle = Math.atan2(found.target.y - p.y, found.target.x - p.x); ac.tx = found.target.x; ac.ty = found.target.y; ac.targetZ = found.targetZ; firing = true; }
      }
      if (DS.settings.autoFire && DS.sim.hasTargetInCone(p, ac.aimAngle, 205)) targeted = true;
    } else if (DS.settings.autoAim) {
      const found = DS.sim.findAimTarget(p, 210);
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
      if (DS.settings.autoFire && DS.sim.hasTargetInCone(p, ac.aimAngle, 205)) targeted = true;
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
    const p = DS.state.players.find(pl => pl.id === DS.net.localPlayerId);
    if (!p) return;
    const valid = [];
    for (let i = 0; i < p.slots.length; i++) if (p.slots[i]) valid.push(i);
    if (valid.length <= 1) return;
    const curPos = Math.max(0, valid.indexOf(p.activeSlot));
    const nextPos = (curPos + dir + valid.length) % valid.length;
    DS.net.queueAction('swap', valid[nextPos]);
  }

  function updateHUD() {
    const S = DS.state, p = S.players.find(pl => pl.id === DS.net.localPlayerId) || S.players[0];
    if (!p) return;
    const cls = DS.CLASSES[p.classId] || DS.CLASSES.assault;
    const sl = DS.sim.getActiveSlot(p), eff = DS.getEffectiveWeapon(sl, p.classId, p.reloadMult || null);
    const maxF = DS.map.getMaxFloors(S.mapId);

    document.getElementById('hud-class').textContent = `${p.name} // ${cls.name.split(' ')[0]}`;
    document.getElementById('hud-floor').textContent = S.mapId === 'bunker' ? 'B1' : `FLOOR ${p.floor + 1} / ${maxF}`;
    document.getElementById('hud-hp-bar').style.width = `${Math.max(0, (p.hp / p.maxHp) * 100)}%`;
    document.getElementById('hud-ar-bar').style.width = `${Math.max(0, (p.armor / p.maxArmor) * 100)}%`;
    document.getElementById('hud-hp-txt').textContent = p.dead ? 'SPECTATING'
      : p.downed ? (p.isBeingRevived ? 'REVIVING — PAUSED' : `DOWN ${Math.ceil(p.bleedTimer)}s`)
      : `HP ${Math.ceil(p.hp)}`;
    document.getElementById('hud-ar-txt').textContent = `AR ${Math.ceil(p.armor)}`;
    document.getElementById('hud-coins').textContent = `$${p.coins || 0}`;

    // Assault Turret Slots & Momentum HUD Readouts
    const turrLbl = document.getElementById('hud-turrets-lbl');
    if (turrLbl) {
      if (p.classId === 'assault') {
        const used = DS.sim.getTurretSlotsUsed ? DS.sim.getTurretSlotsUsed(p.id) : 0;
        const maxSlots = (p.skillBonus && p.skillBonus.turretMaxSlots) || 2;
        turrLbl.textContent = `TURRETS: ${used}/${maxSlots}`;
      } else turrLbl.textContent = '';
    }
    const momLbl = document.getElementById('hud-momentum-lbl');
    if (momLbl) {
      if (p.momentumStacks > 0) {
        momLbl.classList.remove('hidden');
        momLbl.textContent = `+${Math.round(p.momentumStacks * (p.skillBonus ? p.skillBonus.momPerKill : 0.03) * 100)}% MOM`;
      } else momLbl.classList.add('hidden');
    }

    if (S.players.length > 1) {
      document.getElementById('squad-mini').innerHTML = S.players.filter(m => m.id !== p.id).map(m => {
        const clsName = m.reconnecting ? 'reconnecting' : m.downed ? (m.isBeingRevived ? 'reviving' : 'downed') : '';
        const statusTxt = m.reconnecting ? `RECON ${Math.ceil(m.reconnectTimer || 0)}s`
          : m.dead ? 'DEAD'
          : m.downed ? (m.isBeingRevived ? 'REVIVING' : `REV ${Math.ceil(m.bleedTimer)}s`)
          : `${Math.ceil(m.hp)}HP`;
        return `<div class="mate-row ${clsName}"><span>${m.name} (${S.mapId === 'bunker' ? 'B1' : (m.floor + 1) + 'F'})</span><span>${statusTxt}</span></div>`;
      }).join('');
    } else document.getElementById('squad-mini').innerHTML = '';

    document.getElementById('hud-wave').textContent = `WAVE ${S.wave}/${S.maxWaves}`;
    document.getElementById('hud-zrem').textContent = `Z:${S.zombies.length + S.zombiesToSpawn}`;
    const cEl = document.getElementById('hud-combo');
    cEl.classList.toggle('hidden', (p.combo || 0) < 2);
    cEl.textContent = `x${p.combo || 0}`;

    // Mini Tactical Perks Strip
    const perkStrip = document.getElementById('hud-perks-strip');
    if (perkStrip) {
      const activeP = [];
      const dp = p.draftPerks || {};
      for (const [k, v] of Object.entries(dp)) {
        if (v > 0) {
          const def = (DS.DRAFT_PERKS || []).find(d => d.id === k);
          if (def) activeP.push(`<span class="hud-perk-tag">${def.short} +${v}</span>`);
        }
      }
      perkStrip.innerHTML = activeP.join('');
    }

    // Compact Non-Intrusive Boss HP Bar
    const boss = S.zombies.find(z => (z.type.startsWith('boss_') || z.type.startsWith('mini_')) && z.hp > 0);
    const bHud = document.getElementById('boss-hud');
    if (boss) {
      bHud.classList.remove('hidden');
      const def = DS.BOSS_INFO[boss.type];
      const prefix = boss.type.startsWith('mini_') ? 'MINI: ' : '';
      document.getElementById('boss-name').textContent = `${prefix}${def ? def.name : 'MUTANT'}`;
      document.getElementById('boss-apex-badge').classList.toggle('hidden', !boss.apex);
      document.getElementById('boss-phase').textContent = boss.enraged ? 'ENRAGED' : 'P1';
      document.getElementById('boss-hp-txt').textContent = `${Math.ceil(boss.hp)}/${boss.maxHp}`;
      document.getElementById('boss-hp-fill').style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
    } else bHud.classList.add('hidden');

    const pt = document.getElementById('ping-toast');
    if (S.pings.length > 0) { const pg = S.pings[S.pings.length - 1]; pt.classList.remove('hidden'); pt.textContent = `📍 ${pg.name}: REGROUP @ ${pg.loc}`; }
    else pt.classList.add('hidden');

    // Integrated Weapon Control Widget (< [GUN + TAP TO RELOAD] >)
    const tTag = (wKey, t) => DS.WEAPONS[wKey].mythic ? ' ✦' : (t > 0 ? ` T${t}` : '');
    const s0 = document.getElementById('hud-slot-1'), s1 = document.getElementById('hud-slot-2');
    s0.textContent = `1:${DS.WEAPONS[p.slots[0].key].short}${tTag(p.slots[0].key, p.slots[0].tier)}`; s0.classList.toggle('active', p.activeSlot === 0);
    s1.textContent = p.slots[1] ? `2:${DS.WEAPONS[p.slots[1].key].short}${tTag(p.slots[1].key, p.slots[1].tier)}` : '2:EMPTY'; s1.classList.toggle('active', p.activeSlot === 1);
    document.getElementById('hud-wep-svg').innerHTML = DS.weaponSVG(eff.base.svg, eff.base.mythic ? '#d96bff' : '#f29b29');
    document.getElementById('hud-wep-name').textContent = eff.base.name + (eff.base.mythic ? ' [M]' : eff.tier > 0 ? ` [T${eff.tier}]` : '');
    document.getElementById('hud-fire-mode').textContent = eff.base.mode;
    document.getElementById('hud-ammo').textContent = sl.ammo;

    const cardBtn = document.getElementById('btn-wep-reload');
    if (cardBtn) cardBtn.classList.toggle('reloading', !!p.reloading);
    const pct = p.reloading ? Math.max(0, Math.min(100, (1 - p.reloadTimer / eff.reloadTime) * 100)) : 0;
    document.getElementById('hud-reload-bar').style.width = `${pct}%`;
    const rHint = document.getElementById('hud-reload-hint');
    if (rHint) rHint.textContent = p.reloading ? 'RELOADING...' : (sl.ammo >= eff.magSize ? 'MAG FULL' : 'TAP TO RELOAD [R]');

    // Skill 2: FUSE button near right combat controls (lights up when ready!)
    const fuseBtn = document.getElementById('btn-fuse-hud');
    if (fuseBtn) {
      const canFuseSkill = p.classId === 'assault' && p.skillBonus && p.skillBonus.canFuse;
      if (!canFuseSkill || p.dead || p.downed || p.reconnecting) {
        fuseBtn.classList.add('hidden');
      } else {
        fuseBtn.classList.remove('hidden');
        const cand = DS.sim.getFuseCandidate ? DS.sim.getFuseCandidate(p) : null;
        const isReady = !!(cand && cand.affordable);
        fuseBtn.classList.toggle('ready', isReady);
        const txt = document.getElementById('fuse-btn-txt');
        if (txt) {
          if (cand) {
            txt.textContent = cand.type === 'mech' ? (cand.affordable ? 'MECH' : '$400') : 'MK II';
          } else {
            txt.textContent = DS.fx.isTouch ? 'FUSE' : '[F]';
          }
        }
      }
    }

    // Dash button
    const dashMax = C.DASH_COOLDOWN || 3.0;
    const dBtn = document.getElementById('btn-dash-hud');
    const dCd = p.dashCd || 0;
    if (dBtn) {
      if (dCd <= 0) {
        dBtn.classList.add('ready');
        document.getElementById('dash-cd-overlay').style.height = '0%';
        document.getElementById('dash-cd-txt').textContent = DS.fx.isTouch ? 'RDY' : '[SPC]';
      } else {
        dBtn.classList.remove('ready');
        document.getElementById('dash-cd-overlay').style.height = `${Math.min(100, (dCd / dashMax) * 100)}%`;
        document.getElementById('dash-cd-txt').textContent = `${dCd.toFixed(1)}s`;
      }
    }

    document.getElementById('hud-nades').textContent = p.nades;
    document.getElementById('nade-cd-overlay').style.height = p.nades < p.maxNades ? `${(1 - p.nadeRegen) * 100}%` : '0%';
    document.getElementById('btn-overclock-hud').classList.toggle('hidden', !DS.sim.isNearOverclock(p));
    const cb = document.getElementById('btn-candle-hud');
    if (S.mapId === 'bunker' && (p.candles || 0) > 0) { cb.classList.remove('hidden'); cb.textContent = `🕯️ CANDLE [C] (${p.candles})`; }
    else cb.classList.add('hidden');

    document.getElementById('skill-btn-name').textContent = cls.skillLabel;
    const skBtn = document.getElementById('btn-skill-hud');
    if (p.skillCd <= 0) { skBtn.classList.add('ready'); document.getElementById('skill-cd-overlay').style.height = '0%'; document.getElementById('skill-cd-txt').textContent = '[E]'; }
    else { skBtn.classList.remove('ready'); document.getElementById('skill-cd-overlay').style.height = `${(p.skillCd / cls.skillCooldown) * 100}%`; document.getElementById('skill-cd-txt').textContent = `${Math.ceil(p.skillCd)}s`; }
  }

  function init() {
    const csEl = document.getElementById('callsign-input');
    csEl.value = DS.storage.getCallsign();
    refreshMenuMeta();
    csEl.addEventListener('input', () => {
      DS.storage.saveCallsign(csEl.value);
      refreshMenuMeta();
    });

    const savedSess = DS.storage.loadSession ? DS.storage.loadSession() : null;
    if (savedSess && !savedSess.isHost && savedSess.roomCode) {
      const inp = document.getElementById('inp-join-code');
      const ns = document.getElementById('net-status');
      if (inp) inp.value = savedSess.roomCode;
      if (ns) ns.textContent = `Saved match ${savedSess.roomCode} — tap CONNECT to rejoin!`;
    }

    document.getElementById('btn-play-portrait').onclick = () => {
      allowPortrait = true;
      document.getElementById('rotate-overlay').classList.add('hidden');
      DS.audio.ensure();
    };

    document.getElementById('btn-recon-now').onclick = () => { DS.audio.ensure(); DS.net.manualReconnectNow(); };
    document.getElementById('btn-recon-leave').onclick = backToMenu;

    document.getElementById('btn-menu-play').onclick = () => { DS.audio.ensure(); enterFullscreenIfMobile(); showScreen('scr-play'); };
    document.getElementById('btn-menu-skills').onclick = () => { DS.audio.ensure(); renderSkillTree(); showScreen('scr-skills'); };
    document.getElementById('btn-menu-lab').onclick = () => { DS.audio.ensure(); renderLab(); showScreen('scr-lab'); };
    document.getElementById('btn-menu-armory').onclick = () => { DS.audio.ensure(); renderArmory(); showScreen('scr-armory'); };

    document.getElementById('btn-skills-close').onclick = () => showScreen('scr-menu');
    document.getElementById('btn-skill-respec').onclick = () => {
      DS.storage.respecSkills();
      DS.audio.play('ui');
      refreshMenuMeta();
      renderSkillTree();
    };

    document.getElementById('btn-lab-close').onclick = () => showScreen('scr-menu');

    document.getElementById('btn-armory-open-skills').onclick = () => { renderSkillTree(); showScreen('scr-skills'); };
    document.getElementById('btn-armory-open-lab').onclick = () => { renderLab(); showScreen('scr-lab'); };

    document.getElementById('armory-mode-classes').onclick = () => { armoryMode = 'classes'; DS.audio.play('ui'); renderArmory(); };
    document.getElementById('armory-mode-weapons').onclick = () => { armoryMode = 'weapons'; DS.audio.play('ui'); renderArmory(); };
    document.getElementById('btn-menu-settings').onclick = () => toggleSettings(true);
    document.getElementById('btn-menu-help').onclick = () => showScreen('scr-help');
    document.getElementById('btn-menu-fs').onclick = toggleFullscreen;
    document.getElementById('btn-menu-audio').onclick = () => {
      DS.audio.ensure();
      const mute = (DS.settings.sfxVol > 0 || DS.settings.musicVol > 0);
      DS.settings.sfxVol = mute ? 0 : 75; DS.settings.musicVol = mute ? 0 : 55;
      DS.storage.saveSettings(DS.settings); DS.audio.applyVolumes(); syncSettingsUI();
    };

    document.getElementById('btn-play-back').onclick = () => showScreen('scr-menu');
    document.getElementById('btn-solo-back').onclick = () => showScreen('scr-play');
    document.getElementById('btn-armory-back').onclick = () => { refreshMenuMeta(); showScreen('scr-menu'); };
    document.getElementById('btn-help-back').onclick = () => showScreen('scr-menu');
    document.getElementById('btn-mode-solo').onclick = () => { renderSoloSetup(); showScreen('scr-solo'); };
    document.getElementById('btn-mode-host').onclick = () => DS.net.hostLobby(selectedClass, selectedMap, selectedDiff);
    document.getElementById('btn-mode-join').onclick = () => DS.net.joinRoom(document.getElementById('inp-join-code').value, selectedClass);
    document.getElementById('btn-solo-deploy').onclick = () => {
      DS.net.cleanup(true); DS.map.load(selectedMap);
      const roster = [{ id:1, name:DS.storage.saveCallsign(csEl.value), classId:selectedClass, perks:DS.storage.getLab(), skills:DS.storage.getSkills() }];
      const st = DS.sim.createInitialState(roster, selectedMap, selectedDiff);
      DS.state = st; DS.sim.setupMapObjects(selectedMap); launchMatch(st);
    };

    document.getElementById('btn-lobby-leave').onclick = backToMenu;
    document.getElementById('btn-lobby-deploy').onclick = () => DS.net.deploySquad();
    document.getElementById('btn-map-prev').onclick = () => DS.net.cycleMap(-1);
    document.getElementById('btn-map-next').onclick = () => DS.net.cycleMap(1);
    document.getElementById('btn-copy-code').onclick = () => {
      if (navigator.clipboard) navigator.clipboard.writeText(DS.net.roomCode).catch(() => {});
      const b = document.getElementById('btn-copy-code'); b.textContent = 'COPIED!';
      setTimeout(() => { b.textContent = 'COPY'; }, 1000);
    };

    document.getElementById('btn-hud-gear').onclick = () => toggleSettings(true);
    document.getElementById('btn-settings-close').onclick = () => toggleSettings(false);
    document.getElementById('btn-settings-fs').onclick = toggleFullscreen;
    document.getElementById('btn-leave-match').onclick = () => { toggleSettings(false); backToMenu(); };
    document.getElementById('tog-autoaim').onclick = () => { DS.settings.autoAim = !DS.settings.autoAim; DS.storage.saveSettings(DS.settings); syncSettingsUI(); };
    document.getElementById('tog-autofire').onclick = () => { DS.settings.autoFire = !DS.settings.autoFire; DS.storage.saveSettings(DS.settings); syncSettingsUI(); };
    document.getElementById('tog-gfx').onclick = () => { DS.settings.gfxMode = DS.settings.gfxMode === 'high' ? 'phone' : 'high'; DS.storage.saveSettings(DS.settings); syncSettingsUI(); };
    document.getElementById('sel-music-theme').onchange = e => { DS.settings.musicTheme = e.target.value; DS.storage.saveSettings(DS.settings); syncSettingsUI(); };
    document.getElementById('rng-music').oninput = e => { DS.settings.musicVol = Number(e.target.value); document.getElementById('lbl-music').textContent = `${DS.settings.musicVol}%`; DS.audio.applyVolumes(); DS.storage.saveSettings(DS.settings); };
    document.getElementById('rng-sfx').oninput = e => { DS.settings.sfxVol = Number(e.target.value); document.getElementById('lbl-sfx').textContent = `${DS.settings.sfxVol}%`; DS.audio.applyVolumes(); DS.storage.saveSettings(DS.settings); };

    document.getElementById('btn-oc-close').onclick = () => toggleOverclock(false);
    document.getElementById('btn-oc-buy').onclick = () => DS.net.queueAction('overclock');
    document.getElementById('btn-oc-fuse').onclick = () => DS.net.queueAction('swap', 99);
    document.getElementById('btn-dc-reconnect').onclick = () => { document.getElementById('scr-disconnect').classList.add('hidden'); DS.net.manualReconnectNow(); };
    document.getElementById('btn-dc-menu').onclick = () => { document.getElementById('scr-disconnect').classList.add('hidden'); backToMenu(); };
    document.getElementById('btn-redeploy').onclick = backToMenu;

    document.getElementById('btn-ping-hud').onclick = () => { if (DS.fx.running) DS.net.queueAction('ping'); };
    document.getElementById('btn-candle-hud').onclick = () => { if (DS.fx.running) DS.net.queueAction('candle'); };
    document.getElementById('btn-overclock-hud').onclick = () => { if (DS.fx.running) toggleOverclock(true); };

    // Integrated Weapon Widget
    document.getElementById('btn-wep-prev').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); DS.audio.ensure(); if (DS.fx.running && !DS.fx.paused) cycleSlot(-1); });
    document.getElementById('btn-wep-next').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); DS.audio.ensure(); if (DS.fx.running && !DS.fx.paused) cycleSlot(1); });
    document.getElementById('btn-wep-reload').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); DS.audio.ensure(); if (DS.fx.running && !DS.fx.paused) DS.net.queueAction('reload'); });

    // Right-Hand Combat Controls (Dash, Fuse, Frag, Skill)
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
      if (e.pointerType !== 'touch') return;
      DS.audio.ensure(); enableTouchUI();
      if (!DS.fx.running || DS.fx.paused || isAnyModalOpen()) return;
      if (e.target.closest('button, input, select')) return;
      e.preventDefault();
      if (e.clientX < window.innerWidth * 0.45) {
        if (!input.joyL.active) activateFloatingStick(input.joyL, 'joy-left', 'stick-left', e.pointerId, e.clientX, e.clientY);
      } else {
        if (!input.joyR.active) activateFloatingStick(input.joyR, 'joy-right', 'stick-right', e.pointerId, e.clientX, e.clientY);
      }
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
    window.addEventListener('pointerup', endTouchPtr);
    window.addEventListener('pointercancel', endTouchPtr);

    const cv = document.getElementById('game');
    cv.addEventListener('pointerdown', e => {
      DS.audio.ensure();
      if (e.pointerType === 'touch') return;
      const r = cv.getBoundingClientRect();
      input.mouseScreenX = ((e.clientX - r.left) / r.width) * C.VIEW_W;
      input.mouseScreenY = ((e.clientY - r.top) / r.height) * C.VIEW_H;
      DS.fx.mouseActive = true;
      if (e.button === 0 && !DS.fx.paused && !isAnyModalOpen()) input.mouseDown = true;
    });

    window.addEventListener('keydown', e => {
      if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      input.keys[k] = true;
      if (k === 'escape') {
        if (!document.getElementById('scr-overclock').classList.contains('hidden')) { toggleOverclock(false); return; }
        if (DS.fx.running && !DS.state.draftActive) { toggleSettings(); return; }
      }
      if (!DS.fx.running || DS.fx.paused) return;
      const lp = DS.state.players.find(pl => pl.id === DS.net.localPlayerId);
      if (k === 'r') DS.net.queueAction('reload');
      if (k === 'e') { if (DS.sim.isNearOverclock(lp)) toggleOverclock(true); else DS.net.queueAction('skill'); }
      if (k === 'f') DS.net.queueAction('swap', 98); // Skill 2: Fuse Turrets
      if (k === ' ' || k === 'shift') { e.preventDefault(); DS.net.queueAction('dash'); }
      if (k === 'q' || k === '1' || k === '2') DS.net.queueAction('swap', k === '1' ? 0 : k === '2' ? 1 : -1);
      if (k === 'g') DS.net.queueAction('nade');
      if (k === 'c') DS.net.queueAction('candle');
      if (k === 'p') DS.net.queueAction('ping');
    });
    window.addEventListener('keyup', e => { input.keys[e.key.toLowerCase()] = false; });
    window.addEventListener('wheel', e => { if (DS.fx.running && !DS.fx.paused && Math.abs(e.deltaY) > 2) DS.net.queueAction('swap', -1); }, { passive:true });

    document.addEventListener('fullscreenchange', updateFsBtns);
    document.addEventListener('webkitfullscreenchange', updateFsBtns);
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);

    const hasTouch = ('ontouchstart' in window || navigator.maxTouchPoints > 0);
    document.getElementById('controls-layer').classList.toggle('is-desktop', !hasTouch);
    if (hasTouch) enableTouchUI();
    syncSettingsUI();
    checkOrientation();
    showScreen('scr-menu');
  }

  DS.ui = {
    input, get selectedClass() { return selectedClass; },
    init, showScreen, showToast, showReconnectBanner, hideReconnectBanner,
    showDraft, hideDraft, updateDraftTimer,
    showDisconnect, showEndScreen, renderLobby, refreshOverclockIfOpen,
    launchMatch, resumeAfterReconnect, backToMenu,
    updateHUD, getLocalInput, getPlayerInput, isAnyModalOpen
  };
})();