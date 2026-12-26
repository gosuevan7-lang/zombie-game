(() => {
  'use strict';
  const DS = window.DS;
  const { WEAPONS, OVERCLOCK_TIERS, CLASSES, BOSS_INFO, MAX_WAVES, escHtml } = DS;

  const H = {
    classTag:     document.getElementById('hud-class'),
    floor:        document.getElementById('hud-floor'),
    hpBar:        document.getElementById('hud-hp-bar'),
    hpTxt:        document.getElementById('hud-hp-txt'),
    coins:        document.getElementById('hud-coins'),
    squadMini:    document.getElementById('squad-mini'),
    wave:         document.getElementById('hud-wave'),
    zombies:      document.getElementById('hud-zombies'),
    kills:        document.getElementById('hud-kills'),
    bossHud:      document.getElementById('boss-hud'),
    bossName:     document.getElementById('boss-name'),
    bossHpTxt:    document.getElementById('boss-hp-txt'),
    bossHpFill:   document.getElementById('boss-hp-fill'),
    pingToast:    document.getElementById('ping-toast'),
    slot0:        document.getElementById('slot-pill-0'),
    slot1:        document.getElementById('slot-pill-1'),
    weapon:       document.getElementById('hud-weapon'),
    ammo:         document.getElementById('hud-ammo'),
    reloadBar:    document.getElementById('hud-reload-bar'),
    reloadFill:   document.getElementById('hud-reload-fill'),
    skillBtn:     document.getElementById('btn-skill'),
    skillName:    document.getElementById('skill-btn-name'),
    skillOverlay: document.getElementById('skill-cd-overlay'),
    skillTxt:     document.getElementById('skill-cd-txt'),
    swapHudBtn:   document.getElementById('btn-swap-hud'),
    ocBtn:        document.getElementById('btn-overclock-hud'),
    candleBtn:    document.getElementById('btn-candle-hud')
  };

  function showBanner(t) {
    DS.renderState.bannerTimer = 2.6;
    const el = document.getElementById('banner');
    el.textContent = t;
    el.style.opacity = '1';
  }

  function updatePauseState() {
    const ocOpen = document.getElementById('overclock-modal').style.display === 'flex';
    const setOpen = document.getElementById('settings-modal').style.display === 'flex';
    DS.renderState.paused = (DS.renderState.running && DS.net.mode === 'solo') ? (ocOpen || setOpen) : false;
  }

  function updateHUD() {
    const gs = DS.gameState;
    const p = gs.players.find(pl => pl.id === DS.net.localPlayerId) || gs.players[0];
    if (!p) return;
    const cls = CLASSES[p.classId];
    const sl = DS.getActiveSlot(p);
    const wep = WEAPONS[sl.key];
    const tier = sl.tier || 0;

    H.classTag.textContent = `${p.name} (${cls.name.split(' ')[0]})`;
    H.floor.textContent = gs.mapId === 'bunker' ? 'B1' : `${p.floor + 1}F`;
    const hp = Math.max(0, (p.hp / p.maxHp) * 100);
    H.hpBar.style.width = `${hp}%`;
    H.hpBar.style.background = (p.downed || hp < 30) ? 'var(--hp-low)' : 'var(--hp)';
    H.hpTxt.textContent = p.downed ? `DOWN (${Math.ceil(p.bleedTimer)}s)` : `HP ${Math.ceil(p.hp)}/${p.maxHp}`;
    H.coins.textContent = `$${p.coins || 0}`;

    if (gs.players.length > 1) {
      let h = '';
      for (const m of gs.players) {
        if (m.id === p.id) continue;
        h += `<div class="mate-row ${m.downed ? 'downed' : ''}"><span>${escHtml(m.name)} (${gs.mapId === 'bunker' ? 'B1' : (m.floor + 1) + 'F'})</span><span>${m.dead ? 'DEAD' : m.downed ? `DOWN ${Math.ceil(m.bleedTimer)}s` : `${Math.ceil(m.hp)}HP`}</span></div>`;
      }
      H.squadMini.innerHTML = h;
    } else H.squadMini.innerHTML = '';

    H.wave.textContent = `WAVE ${gs.wave}/${MAX_WAVES}`;
    H.zombies.textContent = `Z:${gs.zombies.length + gs.zombiesToSpawn}`;
    H.kills.textContent = `K:${gs.stats.kills}`;

    const boss = gs.zombies.find(z => z.type.startsWith('boss_') && z.hp > 0);
    if (boss) {
      H.bossHud.style.display = 'block';
      H.bossName.textContent = BOSS_INFO[gs.wave] ? BOSS_INFO[gs.wave].name : 'BOSS';
      H.bossHpTxt.textContent = `${Math.ceil(boss.hp)}/${boss.maxHp}`;
      H.bossHpFill.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
    } else H.bossHud.style.display = 'none';

    if (gs.pings.length > 0) {
      const pg = gs.pings[gs.pings.length - 1];
      H.pingToast.style.display = 'block';
      H.pingToast.textContent = `📍 ${pg.name}: REGROUP @ ${pg.loc}`;
    } else H.pingToast.style.display = 'none';

    const tTag = t => t > 0 ? ` T${t}` : '';
    H.slot0.textContent = `1:${WEAPONS[p.slots[0].key].short}${tTag(p.slots[0].tier)}`;
    H.slot0.classList.toggle('active', p.activeSlot === 0);
    H.slot1.textContent = p.slots[1] ? `2:${WEAPONS[p.slots[1].key].short}${tTag(p.slots[1].tier)}` : '2:EMPTY';
    H.slot1.classList.toggle('active', p.activeSlot === 1);
    H.swapHudBtn.style.display = p.slots[1] ? 'flex' : 'none';
    H.weapon.textContent = wep.name + (tier > 0 ? ` [T${tier}]` : '');
    H.ammo.textContent = sl.ammo;

    if (p.reloading) {
      H.reloadBar.style.display = 'block';
      H.reloadFill.style.width = `${Math.max(0, Math.min(100, (1 - p.reloadTimer / wep.reloadTime) * 100))}%`;
    } else H.reloadBar.style.display = 'none';

    H.ocBtn.style.display = DS.isNearOverclock(p) ? 'inline-flex' : 'none';
    if (gs.mapId === 'bunker' && (p.candles || 0) > 0) {
      H.candleBtn.style.display = 'inline-flex';
      H.candleBtn.textContent = `🕯️ PLACE CANDLE [C] (${p.candles})`;
    } else H.candleBtn.style.display = 'none';

    H.skillName.textContent = cls.skillLabel;
    if (p.skillCd <= 0) {
      H.skillBtn.classList.add('ready');
      H.skillOverlay.style.height = '0%';
      H.skillTxt.textContent = '[E] READY';
    } else {
      H.skillBtn.classList.remove('ready');
      H.skillOverlay.style.height = `${(p.skillCd / cls.skillCooldown) * 100}%`;
      H.skillTxt.textContent = `${Math.ceil(p.skillCd)}s`;
    }
  }

  function renderOverclockUI() {
    const p = DS.gameState.players.find(pl => pl.id === DS.net.localPlayerId) || DS.gameState.players[0];
    if (!p) return;
    const sl = DS.getActiveSlot(p);
    const wep = WEAPONS[sl.key];
    const curT = sl.tier || 0;
    document.getElementById('oc-gun-lbl').textContent = `${wep.name} • TIER ${curT}${curT === 3 ? ' (MAX)' : ''}`;
    document.getElementById('oc-wallet-lbl').textContent = `$${p.coins || 0}`;
    let h = '';
    for (let t = 1; t <= 3; t++) {
      const td = OVERCLOCK_TIERS[t];
      const cls = curT >= t ? 'done' : curT + 1 === t ? 'next' : '';
      h += `<div class="oc-tier ${cls}"><b>TIER ${t}</b><br/>$${td.cost}<br/><span style="color:var(--muted);font-size:9px">${td.label}</span></div>`;
    }
    document.getElementById('oc-tiers-grid').innerHTML = h;
    const buyBtn = document.getElementById('btn-oc-buy');
    if (curT >= 3) {
      buyBtn.textContent = 'MAX TIER REACHED';
      buyBtn.disabled = true;
    } else {
      const nx = OVERCLOCK_TIERS[curT + 1];
      buyBtn.textContent = `UPGRADE TIER ${curT + 1} ($${nx.cost})`;
      buyBtn.disabled = (p.coins || 0) < nx.cost;
    }
  }

  function toggleOverclockModal(force = null) {
    const ocMod = document.getElementById('overclock-modal');
    const open = force !== null ? force : ocMod.style.display !== 'flex';
    ocMod.style.display = open ? 'flex' : 'none';
    updatePauseState();
    DS.input.mouseDown = false;
    if (open) renderOverclockUI();
  }

  function syncSettingsUI() {
    const togAA = document.getElementById('tog-autoaim');
    const togAF = document.getElementById('tog-autofire');
    const selTheme = document.getElementById('sel-music-theme');
    const rngM = document.getElementById('rng-music');
    const rngS = document.getElementById('rng-sfx');
    const lblM = document.getElementById('lbl-music');
    const lblS = document.getElementById('lbl-sfx');

    togAA.textContent = DS.settings.autoAim ? 'ON' : 'OFF';
    togAA.classList.toggle('on', DS.settings.autoAim);
    togAF.textContent = DS.settings.autoFire ? 'ON' : 'OFF';
    togAF.classList.toggle('on', DS.settings.autoFire);
    selTheme.value = DS.settings.musicTheme || 'auto';
    document.getElementById('lbl-now-playing').textContent = 'Now Playing: ' + DS.resolveActiveTrack().title;
    rngM.value = DS.settings.musicVol; lblM.textContent = `${DS.settings.musicVol}%`;
    rngS.value = DS.settings.sfxVol;   lblS.textContent = `${DS.settings.sfxVol}%`;
    document.getElementById('btn-leave-match').style.display = DS.renderState.running ? 'block' : 'none';
    DS.syncTouchShootBtn();
    DS.updateFullscreenButtons();
  }

  function toggleSettingsModal(force = null) {
    DS.ensureAudio();
    const sMod = document.getElementById('settings-modal');
    const open = force !== null ? force : sMod.style.display !== 'flex';
    sMod.style.display = open ? 'flex' : 'none';
    updatePauseState();
    DS.input.mouseDown = false;
    syncSettingsUI();
  }

  function bindUIEvents() {
    document.getElementById('btn-oc-close').addEventListener('click', () => toggleOverclockModal(false));
    document.getElementById('btn-oc-buy').addEventListener('click', () => DS.queueLocalAction('overclock'));

    document.getElementById('btn-menu-gear').addEventListener('click', () => toggleSettingsModal(true));
    document.getElementById('btn-hud-gear').addEventListener('click', () => toggleSettingsModal(true));
    document.getElementById('btn-settings-close').addEventListener('click', () => toggleSettingsModal(false));
    document.getElementById('btn-leave-match').addEventListener('click', () => { toggleSettingsModal(false); DS.backToMainMenu(); });
    document.getElementById('btn-fullscreen-menu').addEventListener('click', DS.toggleLandscapeFullscreen);
    document.getElementById('btn-fullscreen-set').addEventListener('click', DS.toggleLandscapeFullscreen);

    document.getElementById('tog-autoaim').addEventListener('click', () => {
      DS.settings.autoAim = !DS.settings.autoAim; DS.saveSettings(); syncSettingsUI();
    });
    document.getElementById('tog-autofire').addEventListener('click', () => {
      DS.settings.autoFire = !DS.settings.autoFire; DS.saveSettings(); syncSettingsUI();
    });
    document.getElementById('sel-music-theme').addEventListener('change', e => {
      DS.settings.musicTheme = e.target.value; DS.saveSettings(); syncSettingsUI();
    });
    document.getElementById('rng-music').addEventListener('input', e => {
      DS.settings.musicVol = Number(e.target.value);
      document.getElementById('lbl-music').textContent = `${DS.settings.musicVol}%`;
      DS.applyVolumes(); DS.saveSettings();
    });
    document.getElementById('rng-sfx').addEventListener('input', e => {
      DS.settings.sfxVol = Number(e.target.value);
      document.getElementById('lbl-sfx').textContent = `${DS.settings.sfxVol}%`;
      DS.applyVolumes(); DS.saveSettings();
    });
  }

  Object.assign(DS, {
    showBanner, updateHUD, renderOverclockUI, toggleOverclockModal,
    syncSettingsUI, toggleSettingsModal, bindUIEvents
  });
})();
