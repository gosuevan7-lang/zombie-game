window.DS = window.DS || {};

(() => {
  'use strict';

  const DS = window.DS;

  DS.CONST = {
    VIEW_W: 320,
    VIEW_H: 180,
    WORLD_W: 800,
    WORLD_H: 540,
    FLOOR_HEIGHT: 24,
    Y_SQUASH: 0.78,
    Z_SCALE: 0.85,
    ANGLE_STEPS: 36,
    MAX_WAVES: 20,
    GRID_SIZE: 12,
    DT: 1 / 60
  };
  DS.CONST.GRID_COLS = Math.ceil(DS.CONST.WORLD_W / DS.CONST.GRID_SIZE);
  DS.CONST.GRID_ROWS = Math.ceil(DS.CONST.WORLD_H / DS.CONST.GRID_SIZE);

  // Coin rules (25%/$10 normals, 100%/$40 Tanks, 100%/$200 Bosses, 25s lifetime, max 30 active)
  DS.COIN_RULES = {
    normalChance: 0.25,
    normalValue: 10,
    tankValue: 40,
    bossValue: 200,
    lifetime: 25,
    maxActive: 30,
    magnetRadius: 44
  };

  // Overclock tiers: Damage, Fire Rate AND +20% Magazine Capacity per tier!
  DS.OVERCLOCK_TIERS = [
    null,
    { tier: 1, cost: 150, dmgMult: 1.25, rofMult: 1.15, magMult: 1.20, tracer: '#ffd84d', label: '+25% DMG • +15% ROF • +20% MAG' },
    { tier: 2, cost: 350, dmgMult: 1.55, rofMult: 1.30, magMult: 1.40, tracer: '#48e5ff', label: '+55% DMG • +30% ROF • +40% MAG' },
    { tier: 3, cost: 750, dmgMult: 2.00, rofMult: 1.50, magMult: 1.60, tracer: '#ff4d38', label: '+100% DMG • +50% ROF • +60% MAG' }
  ];

  // Weapon definitions (sound key maps directly to ./audio/ custom files + fallback synth)
  DS.WEAPONS = {
    m4:          { key:'m4',          short:'M4A1',    name:'RIA 20MM CARBINE',     mode:'AUTO',  magSize:30,  fireRate:0.105, reloadTime:1.25, damage:24, speed:375, spread:0.04,  pellets:1, knockback:22, color:'#ffe07d', kind:'bullet',  sfx:'Gun',          svg:'rifle' },
    smg:         { key:'smg',         short:'KR-9',    name:'KR-9 VECTOR SMG',      mode:'AUTO',  magSize:36,  fireRate:0.072, reloadTime:0.95, damage:17, speed:355, spread:0.055, pellets:1, knockback:14, color:'#ffe89a', kind:'bullet',  sfx:'Gun 2',        svg:'smg' },
    lmg:         { key:'lmg',         short:'M-240',   name:'M-240 VULCAN LMG',     mode:'AUTO',  magSize:80,  fireRate:0.082, reloadTime:1.85, damage:21, speed:365, spread:0.075, pellets:1, knockback:26, color:'#ffd066', kind:'bullet',  sfx:'Gun 3',        svg:'lmg' },
    ebr:         { key:'ebr',         short:'MK-14',   name:'MK-14 EBR MARKSMAN',   mode:'SEMI',  magSize:18,  fireRate:0.20,  reloadTime:1.25, damage:52, speed:480, spread:0.015, pellets:1, knockback:38, color:'#c9f1ff', kind:'bullet',  sfx:'Gun 4',        svg:'sniper' },
    pistol:      { key:'pistol',      short:'HVM-9',   name:'HVM-9 TACTICAL',       mode:'SEMI',  magSize:15,  fireRate:0.16,  reloadTime:0.85, damage:20, speed:340, spread:0.025, pellets:1, knockback:16, color:'#ffdf91', kind:'bullet',  sfx:'Gun 2',        svg:'pistol' },
    flamethrower:{ key:'flamethrower',short:'FLAME',   name:'XM-202 FLAMETHROWER',  mode:'AUTO',  magSize:60,  fireRate:0.052, reloadTime:1.10, damage:11, speed:180, spread:0.20,  pellets:1, knockback:6,  color:'#ff7b29', kind:'flame',   sfx:'shoot_flame',  svg:'flame' },
    shotgun:     { key:'shotgun',     short:'12G',     name:'COMBAT SHOTGUN',       mode:'SEMI',  magSize:8,   fireRate:0.48,  reloadTime:1.25, damage:22, speed:340, spread:0.24,  pellets:6, knockback:60, color:'#ff9f43', kind:'bullet',  sfx:'Bang 2',       svg:'shotgun' },
    railgun:     { key:'railgun',     short:'RAIL',    name:'ARC RAILGUN',          mode:'SEMI',  magSize:6,   fireRate:0.60,  reloadTime:1.30, damage:115,speed:900, spread:0.0,   pellets:1, knockback:48, color:'#5ce1ff', kind:'rail',    sfx:'Laser Blast 5',svg:'rail' },
    rpg:         { key:'rpg',         short:'RPG-7',   name:'RPG ROCKET LAUNCHER',  mode:'SEMI',  magSize:3,   fireRate:0.82,  reloadTime:1.55, damage:145,speed:255, spread:0.02,  pellets:1, knockback:78, color:'#ff5733', kind:'rocket',  sfx:'Explosion1',   svg:'rpg' },
    minigun:     { key:'minigun',     short:'VULCAN',  name:'VULCAN MINIGUN',       mode:'AUTO',  magSize:150, fireRate:0.038, reloadTime:1.85, damage:16, speed:390, spread:0.11,  pellets:1, knockback:16, color:'#ffe57f', kind:'bullet',  sfx:'Gun 3',        svg:'lmg' },
    plasma:      { key:'plasma',      short:'PLASMA',  name:'PLASMA REPEATER',      mode:'AUTO',  magSize:45,  fireRate:0.135, reloadTime:1.15, damage:30, speed:320, spread:0.03,  pellets:1, knockback:24, color:'#42b6ff', kind:'plasma',  sfx:'Laser Blast 5',svg:'plasma' },
    cryo:        { key:'cryo',        short:'CRYO',    name:'CRYO FREEZE GUN',      mode:'AUTO',  magSize:60,  fireRate:0.072, reloadTime:1.10, damage:13, speed:215, spread:0.14,  pellets:1, knockback:8,  color:'#9ef5ff', kind:'cryo',    sfx:'shoot_cryo',   svg:'plasma' },
    grenade:     { key:'grenade',     short:'MGL-6',   name:'GRENADE LAUNCHER',     mode:'SEMI',  magSize:6,   fireRate:0.55,  reloadTime:1.45, damage:110,speed:220, spread:0.04,  pellets:1, knockback:65, color:'#a2ff6b', kind:'grenade', sfx:'Bang 2',       svg:'shotgun' }
  };

  DS.CRATE_WEAPONS = ['flamethrower', 'shotgun', 'railgun', 'rpg', 'minigun', 'plasma', 'cryo', 'grenade'];

  // 4 Military Classes (Assault, Medic, Heavy Gunner, Recon)
  DS.CLASSES = {
    assault: {
      id:'assault', name:'ASSAULT', role:'Frontline Breacher',
      skillLabel:'TURRET', skillDesc:'Deploys a 2.5D tripod Auto-Turret on your floor (max 2).',
      maxHp:125, maxArmor:80, speed:80, reloadMult:1.0, primaryKey:'m4', secondaryKey:'pistol', skillCooldown:13,
      stats:{ health:76, speed:78, armor:68, reload:80 }
    },
    medic: {
      id:'medic', name:'MEDIC', role:'Field Corpsman',
      skillLabel:'MED-DROP', skillDesc:'Drops an 8.5s healing beacon (+HP/s & 2x reload speed).',
      maxHp:115, maxArmor:70, speed:92, reloadMult:0.86, primaryKey:'smg', secondaryKey:'pistol', skillCooldown:13,
      stats:{ health:70, speed:92, armor:58, reload:96 }
    },
    heavy: {
      id:'heavy', name:'HEAVY GUNNER', role:'Armored Suppression',
      skillLabel:'OVERDRIVE', skillDesc:'Shockwave pushback + 6s armor-piercing rounds.',
      maxHp:170, maxArmor:130, speed:64, reloadMult:1.12, primaryKey:'lmg', secondaryKey:'shotgun', skillCooldown:14,
      stats:{ health:98, speed:56, armor:98, reload:58 }
    },
    recon: {
      id:'recon', name:'RECON', role:'Marksman & Overwatch',
      skillLabel:'OVERWATCH', skillDesc:'6s critical precision, piercing rounds & +25% sprint.',
      maxHp:105, maxArmor:65, speed:96, reloadMult:0.9, primaryKey:'ebr', secondaryKey:'smg', skillCooldown:13,
      stats:{ health:64, speed:96, armor:54, reload:88 }
    }
  };

  DS.BLUEPRINTS = [
    { name:'TESLA ARC CANNON', spec:'Chain-lightning beam • Jumps across 5 targets', svg:'rail' },
    { name:'ORBITAL STRIKE BEACON', spec:'Laser-guided bunker buster • 45s cooldown', svg:'turret' },
    { name:'MK-IV EXOSUIT RIG', spec:'+60% armor absorption • Stomp knockback', svg:'lmg' },
    { name:'CRYO-MINE DISPENSER', spec:'Proximity frost mines • 70% swarm freeze', svg:'plasma' }
  ];

  DS.MAPS = [
    { id:'city',    name:'RUINED CITY 3F',             floors:3, desc:'3-Story Building, Skybridge, Outpost & W11+ Rainstorm' },
    { id:'bunker',  name:'BLACKOUT BUNKER',            floors:1, desc:'Pitch-Black Flashlight, Braziers & 60s Placeable Candles' },
    { id:'outpost', name:'OVERGROWN PERIMETER OUTPOST',floors:2, desc:'Wild Grass, Breached Fence, Fire Barrels & 2F Watchtower' }
  ];

  // Tanky Multi-Phase Bosses (6,000 to 25,000+ HP, 50% explosive resistance, Enraged at 50% HP)
  DS.BOSS_INFO = {
    5:  { type:'boss_brute',    name:'THE BRUTE',      hp:6000,  speed:38, dmg:34, rad:10.5, ar:18 },
    10: { type:'boss_queen',    name:'SPITTER QUEEN',  hp:10500, speed:35, dmg:28, rad:10.5, ar:17 },
    15: { type:'boss_stalker',  name:'THE STALKER',    hp:16000, speed:56, dmg:36, rad:9.5,  ar:17 },
    20: { type:'boss_overlord', name:'THE OVERLORD',   hp:25000, speed:36, dmg:42, rad:11.5, ar:19 }
  };

  DS.getEffectiveWeapon = (slot, classId) => {
    const base = DS.WEAPONS[slot.key] || DS.WEAPONS.m4;
    const tier = slot.tier || 0;
    const oc = DS.OVERCLOCK_TIERS[tier];
    const cls = DS.CLASSES[classId];
    return {
      base,
      tier,
      magSize: Math.round(base.magSize * (oc ? oc.magMult : 1)),
      damage: base.damage * (oc ? oc.dmgMult : 1),
      fireRate: base.fireRate / (oc ? oc.rofMult : 1),
      reloadTime: base.reloadTime * (cls ? cls.reloadMult : 1),
      tracer: oc ? oc.tracer : base.color
    };
  };

  DS.storage = {
    loadSettings() {
      const def = { autoAim:false, autoFire:false, gfxMode:'high', musicVol:55, sfxVol:75, musicTheme:'auto' };
      try { const raw = localStorage.getItem('ds25d_settings'); if (raw) return { ...def, ...JSON.parse(raw) }; } catch {}
      return def;
    },
    saveSettings(s) { try { localStorage.setItem('ds25d_settings', JSON.stringify(s)); } catch {} },
    getCallsign() { try { return ((localStorage.getItem('ds25d_callsign') || '').trim().toUpperCase().slice(0, 12)) || 'SOLDIER-1'; } catch { return 'SOLDIER-1'; } },
    saveCallsign(v) { const c = (v || '').trim().toUpperCase().slice(0, 12) || 'SOLDIER-1'; try { localStorage.setItem('ds25d_callsign', c); } catch {} return c; },
    getBestWave() { try { return Number(localStorage.getItem('ds25d_bestwave') || 0); } catch { return 0; } },
    saveBestWave(w) { try { if (w > this.getBestWave()) localStorage.setItem('ds25d_bestwave', String(w)); } catch {} }
  };
  DS.settings = DS.storage.loadSettings();

  DS.weaponSVG = (type, col = '#b2c5da') => {
    const p = {
      rifle:   '<rect x="4" y="8" width="28" height="4" rx="1"/><rect x="32" y="9" width="12" height="2"/><rect x="13" y="12" width="4" height="7"/><rect x="22" y="12" width="5" height="6" transform="rotate(10 22 12)"/><rect x="14" y="5" width="9" height="3"/>',
      smg:     '<rect x="9" y="8" width="21" height="5" rx="1"/><rect x="30" y="9" width="8" height="2"/><rect x="19" y="13" width="4" height="7"/><rect x="11" y="13" width="3" height="5"/>',
      lmg:     '<rect x="3" y="7" width="30" height="6" rx="1"/><rect x="33" y="9" width="12" height="2"/><rect x="18" y="13" width="8" height="7"/><rect x="9" y="13" width="4" height="6"/>',
      shotgun: '<rect x="5" y="9" width="34" height="3.5"/><rect x="14" y="12" width="12" height="3"/><rect x="6" y="12" width="6" height="5" transform="rotate(18 6 12)"/>',
      sniper:  '<rect x="2" y="9" width="31" height="3.5"/><rect x="33" y="9.5" width="14" height="2"/><rect x="14" y="5" width="13" height="2.5"/><rect x="17" y="12.5" width="4" height="6"/>',
      pistol:  '<rect x="15" y="7" width="16" height="4"/><rect x="16" y="11" width="4" height="8" transform="rotate(-10 16 11)"/>',
      plasma:  '<rect x="7" y="7" width="25" height="6" rx="2"/><circle cx="35" cy="10" r="3"/><rect x="14" y="13" width="5" height="6"/>',
      flame:   '<rect x="6" y="8" width="27" height="5"/><rect x="33" y="9" width="10" height="3"/><rect x="13" y="13" width="11" height="6" rx="2"/>',
      rail:    '<rect x="4" y="7" width="39" height="3"/><rect x="4" y="12" width="32" height="3"/><rect x="13" y="15" width="5" height="5"/>',
      rpg:     '<rect x="4" y="8" width="34" height="5"/><polygon points="38,6 47,10.5 38,15"/><rect x="15" y="13" width="4" height="6"/>',
      turret:  '<rect x="15" y="7" width="19" height="5"/><rect x="34" y="8" width="9" height="2.5"/><path d="M24 12 L17 21 M24 12 L31 21 M24 12 L24 21" stroke="currentColor" stroke-width="2"/>'
    };
    return `<svg viewBox="0 0 50 22" width="38" height="17" style="color:${col};fill:${col};">${p[type] || p.rifle}</svg>`;
  };
})();