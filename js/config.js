(() => {
  'use strict';
  const DS = (window.DS = window.DS || {});

  const VIEW_W = 320;
  const VIEW_H = 180;
  const WORLD_W = 800;
  const WORLD_H = 540;
  const FLOOR_HEIGHT = 24;
  const Y_SQUASH = 0.78;
  const Z_SCALE = 0.85;
  const ANGLE_STEPS = 36;
  const MAX_WAVES = 20;
  const GRID_SIZE = 12;
  const GRID_COLS = Math.ceil(WORLD_W / GRID_SIZE);
  const GRID_ROWS = Math.ceil(WORLD_H / GRID_SIZE);
  const DT = 1 / 60;

  const WEAPONS = {
    m4:           { key: 'm4',           short: 'M4A1',    name: 'M4 ASSAULT RIFLE',    magSize: 30,  fireRate: 0.11,  reloadTime: 1.25, damage: 22, speed: 365, spread: 0.04,  pellets: 1, knockback: 22, color: '#ffe07d', kind: 'bullet' },
    lmg:          { key: 'lmg',          short: 'M249',    name: 'M249 HEAVY LMG',      magSize: 80,  fireRate: 0.082, reloadTime: 1.85, damage: 19, speed: 355, spread: 0.075, pellets: 1, knockback: 26, color: '#ffd066', kind: 'bullet' },
    smg:          { key: 'smg',          short: 'MP5',     name: 'MP5 TACTICAL SMG',    magSize: 35,  fireRate: 0.072, reloadTime: 0.95, damage: 16, speed: 345, spread: 0.055, pellets: 1, knockback: 14, color: '#ffe89a', kind: 'bullet' },
    flamethrower: { key: 'flamethrower', short: 'FLAME',   name: 'M2 FLAMETHROWER',     magSize: 60,  fireRate: 0.052, reloadTime: 1.10, damage: 9,  speed: 175, spread: 0.20,  pellets: 1, knockback: 6,  color: '#ff7b29', kind: 'flame' },
    shotgun:      { key: 'shotgun',      short: 'SHOTGUN', name: 'COMBAT SHOTGUN',      magSize: 8,   fireRate: 0.50,  reloadTime: 1.25, damage: 19, speed: 335, spread: 0.25,  pellets: 6, knockback: 58, color: '#ff9f43', kind: 'bullet' },
    railgun:      { key: 'railgun',      short: 'RAILGUN', name: 'ARC RAILGUN',         magSize: 6,   fireRate: 0.62,  reloadTime: 1.35, damage: 85, speed: 900, spread: 0.0,   pellets: 1, knockback: 46, color: '#5ce1ff', kind: 'rail' },
    rpg:          { key: 'rpg',          short: 'RPG-7',   name: 'RPG ROCKET LAUNCHER', magSize: 3,   fireRate: 0.85,  reloadTime: 1.60, damage: 98, speed: 245, spread: 0.02,  pellets: 1, knockback: 75, color: '#ff5733', kind: 'rocket' },
    minigun:      { key: 'minigun',      short: 'VULCAN',  name: 'VULCAN MINIGUN',      magSize: 150, fireRate: 0.038, reloadTime: 1.90, damage: 14, speed: 380, spread: 0.11,  pellets: 1, knockback: 16, color: '#ffe57f', kind: 'bullet' },
    plasma:       { key: 'plasma',       short: 'PLASMA',  name: 'PLASMA REPEATER',     magSize: 45,  fireRate: 0.14,  reloadTime: 1.20, damage: 26, speed: 310, spread: 0.03,  pellets: 1, knockback: 24, color: '#42b6ff', kind: 'plasma' },
    cryo:         { key: 'cryo',         short: 'CRYO',    name: 'CRYO FREEZE GUN',     magSize: 60,  fireRate: 0.075, reloadTime: 1.15, damage: 11, speed: 210, spread: 0.14,  pellets: 1, knockback: 8,  color: '#9ef5ff', kind: 'cryo' },
    grenade:      { key: 'grenade',      short: 'GRENADE', name: 'GRENADE LAUNCHER',    magSize: 6,   fireRate: 0.56,  reloadTime: 1.50, damage: 76, speed: 215, spread: 0.04,  pellets: 1, knockback: 62, color: '#a2ff6b', kind: 'grenade' }
  };

  const CRATE_WEAPON_POOL = [
    'flamethrower', 'shotgun', 'railgun', 'rpg',
    'minigun', 'plasma', 'cryo', 'grenade'
  ];

  const OVERCLOCK_TIERS = [
    null,
    { tier: 1, cost: 150, dmgMult: 1.25, rofMult: 1.15, tracer: '#ffd84d', label: '+25% DMG / +15% ROF' },
    { tier: 2, cost: 350, dmgMult: 1.55, rofMult: 1.30, tracer: '#48e5ff', label: '+55% DMG / +30% ROF' },
    { tier: 3, cost: 750, dmgMult: 2.00, rofMult: 1.50, tracer: '#ff4d38', label: '+100% DMG / +50% ROF' }
  ];

  const CLASSES = {
    infantry: { id: 'infantry', name: 'INFANTRY',     skillLabel: 'TURRET',    maxHp: 125, speed: 78, weaponKey: 'm4',  skillCooldown: 13 },
    heavy:    { id: 'heavy',    name: 'HEAVY GUNNER', skillLabel: 'OVERDRIVE', maxHp: 170, speed: 63, weaponKey: 'lmg', skillCooldown: 14 },
    medic:    { id: 'medic',    name: 'COMBAT MEDIC', skillLabel: 'MED-DROP',  maxHp: 115, speed: 92, weaponKey: 'smg', skillCooldown: 13 }
  };

  const BOSS_INFO = {
    5:  { type: 'boss_brute',    name: 'THE BRUTE (JUGGERNAUT)' },
    10: { type: 'boss_queen',    name: 'SPITTER QUEEN' },
    15: { type: 'boss_stalker',  name: 'THE STALKER (APEX HUNTER)' },
    20: { type: 'boss_overlord', name: 'THE OVERLORD (FINAL BOSS)' }
  };

  function loadSettings() {
    const defaults = { autoAim: false, autoFire: false, musicVol: 55, sfxVol: 75, musicTheme: 'auto' };
    try {
      const raw = localStorage.getItem('deadsector_settings');
      if (raw) return { ...defaults, ...JSON.parse(raw) };
    } catch {}
    return defaults;
  }

  const settings = loadSettings();

  function saveSettings() {
    try {
      localStorage.setItem('deadsector_settings', JSON.stringify(settings));
    } catch {}
  }

  function getSavedCallsign() {
    try {
      return ((localStorage.getItem('deadsector_callsign') || '').trim().toUpperCase().slice(0, 12)) || 'SOLDIER-1';
    } catch {
      return 'SOLDIER-1';
    }
  }

  function saveCallsign(v) {
    const c = (v || '').trim().toUpperCase().slice(0, 12) || 'SOLDIER-1';
    try {
      localStorage.setItem('deadsector_callsign', c);
    } catch {}
    return c;
  }

  function escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const FONT_3X5 = {
    A:[2,5,7,5,5], B:[6,5,6,5,6], C:[3,4,4,4,3], D:[6,5,5,5,6], E:[7,4,6,4,7],
    F:[7,4,6,4,4], G:[3,4,5,5,3], H:[5,5,7,5,5], I:[7,2,2,2,7], J:[1,1,1,5,2],
    K:[5,5,6,5,5], L:[4,4,4,4,7], M:[5,7,5,5,5], N:[6,5,5,5,5], O:[2,5,5,5,2],
    P:[6,5,6,4,4], Q:[2,5,5,7,3], R:[6,5,6,5,5], S:[3,4,2,1,6], T:[7,2,2,2,2],
    U:[5,5,5,5,7], V:[5,5,5,5,2], W:[5,5,5,7,5], X:[5,5,2,5,5], Y:[5,5,2,2,2],
    Z:[7,1,2,4,7],
    '0':[7,5,5,5,7], '1':[2,6,2,2,7], '2':[6,1,2,4,7], '3':[6,1,2,1,6], '4':[5,5,7,1,1],
    '5':[7,4,6,1,6], '6':[3,4,7,5,7], '7':[7,1,2,2,2], '8':[7,5,7,5,7], '9':[7,5,7,1,6],
    '-':[0,0,7,0,0], '_':[0,0,0,0,7], '.':[0,0,0,0,2], ':':[0,2,0,2,0], '$':[3,6,2,3,6],
    '@':[2,7,5,4,3], '!':[2,2,2,0,2], ' ':[0,0,0,0,0]
  };

  function drawPixelText(c2, text, cx, y, col = '#fff', bg = 'rgba(8,10,15,0.78)') {
    const str = String(text || '').toUpperCase();
    if (!str.length) return;
    const tw = str.length * 4 - 1;
    const sx = Math.round(cx - tw * 0.5);
    const sy = Math.round(y);
    if (bg) {
      c2.fillStyle = bg;
      c2.fillRect(sx - 1, sy - 1, tw + 2, 7);
    }
    c2.fillStyle = col;
    for (let i = 0; i < str.length; i++) {
      const g = FONT_3X5[str[i]] || FONT_3X5[' '];
      const gx = sx + i * 4;
      for (let r = 0; r < 5; r++) {
        const b = g[r];
        if (b & 4) c2.fillRect(gx, sy + r, 1, 1);
        if (b & 2) c2.fillRect(gx + 1, sy + r, 1, 1);
        if (b & 1) c2.fillRect(gx + 2, sy + r, 1, 1);
      }
    }
  }

  Object.assign(DS, {
    VIEW_W, VIEW_H, WORLD_W, WORLD_H, FLOOR_HEIGHT, Y_SQUASH, Z_SCALE,
    ANGLE_STEPS, MAX_WAVES, GRID_SIZE, GRID_COLS, GRID_ROWS, DT,
    WEAPONS, CRATE_WEAPON_POOL, OVERCLOCK_TIERS, CLASSES, BOSS_INFO,
    settings, saveSettings, getSavedCallsign, saveCallsign, escHtml,
    FONT_3X5, drawPixelText
  });
})();
