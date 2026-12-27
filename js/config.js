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
    MAX_ACTIVE_ZOMBIES: 40,
    GRID_SIZE: 12,
    DT: 1 / 60,
    DASH_COOLDOWN: 3.0,
    DASH_DURATION: 0.16,
    DASH_IFRAMES: 0.25,
    DASH_SPEED: 310
  };
  DS.CONST.GRID_COLS = Math.ceil(DS.CONST.WORLD_W / DS.CONST.GRID_SIZE);
  DS.CONST.GRID_ROWS = Math.ceil(DS.CONST.WORLD_H / DS.CONST.GRID_SIZE);

  // 3 Difficulty Modes
  DS.DIFFICULTIES = {
    normal: { id:'normal', name:'NORMAL', label:'NORMAL (20W)', waves:20,  hpMult:1.00, spdMult:1.00, dmgMult:1.00, armorChance:0.00 },
    hard:   { id:'hard',   name:'HARD',   label:'HARD (50W)',   waves:50,  hpMult:1.35, spdMult:1.10, dmgMult:1.25, armorChance:0.35 },
    insane: { id:'insane', name:'INSANE', label:'INSANE (100W)',waves:100, hpMult:1.75, spdMult:1.20, dmgMult:1.50, armorChance:0.55 }
  };

  DS.COIN_RULES = {
    normalChance: 0.25,
    normalValue: 10,
    tankValue: 40,
    bossValue: 200,
    lifetime: 25,
    maxActive: 30,
    magnetRadius: 44
  };

  // Career Armory Perks (persistent across matches via Career Credits)
  DS.PERKS = [
    { id:'vitality',  name:'FIELD VITALITY',  desc:'Permanent Max HP bonus',               costs:[40, 100, 220], vals:[15, 30, 50],   fmt:v => `+${v} MAX HP` },
    { id:'plating',   name:'KEVLAR WEAVE',    desc:'Permanent Max Armor bonus',            costs:[40, 100, 220], vals:[15, 30, 50],   fmt:v => `+${v} MAX ARMOR` },
    { id:'agility',   name:'COMBAT BOOTS',    desc:'Permanent Movement Speed boost',       costs:[50, 120, 240], vals:[4, 8, 12],     fmt:v => `+${v}% SPEED` },
    { id:'sleight',   name:'SLEIGHT OF HAND', desc:'Faster weapon reload speed',           costs:[50, 120, 240], vals:[7, 14, 20],    fmt:v => `-${v}% RELOAD` },
    { id:'munitions', name:'SUPPLY CACHE',    desc:'Starting match cash (+1 Frag at T3)',  costs:[60, 140, 280], vals:[50, 100, 175], fmt:v => `+$${v}${v >= 175 ? ' & +1 FRAG' : ''}` }
  ];

  // Overclock tiers: Damage, Fire Rate AND +20% Magazine Capacity per tier
  DS.OVERCLOCK_TIERS = [
    null,
    { tier: 1, cost: 150, dmgMult: 1.25, rofMult: 1.15, magMult: 1.20, tracer: '#ffd84d', label: '+25% DMG • +15% ROF • +20% MAG' },
    { tier: 2, cost: 350, dmgMult: 1.55, rofMult: 1.30, magMult: 1.40, tracer: '#48e5ff', label: '+55% DMG • +30% ROF • +40% MAG' },
    { tier: 3, cost: 750, dmgMult: 2.00, rofMult: 1.50, magMult: 1.60, tracer: '#ff4d38', label: '+100% DMG • +50% ROF • +60% MAG' }
  ];

  // Standard, Crate & Mythic Evolved Weapons
  DS.WEAPONS = {
    m4:          { key:'m4',          short:'M4A1',    name:'RIA 20MM CARBINE',     mode:'AUTO',  magSize:30,  fireRate:0.105, reloadTime:1.25, damage:24,  speed:375, spread:0.04,  pellets:1, knockback:22, color:'#ffe07d', kind:'bullet',  sfx:'Gun',          svg:'rifle',   trait:'Balanced Assault Primary' },
    smg:         { key:'smg',         short:'KR-9',    name:'KR-9 VECTOR SMG',      mode:'AUTO',  magSize:36,  fireRate:0.072, reloadTime:0.95, damage:17,  speed:355, spread:0.055, pellets:1, knockback:14, color:'#ffe89a', kind:'bullet',  sfx:'Gun 2',        svg:'smg',     trait:'High ROF • Fast Reload' },
    lmg:         { key:'lmg',         short:'M-240',   name:'M-240 VULCAN LMG',     mode:'AUTO',  magSize:80,  fireRate:0.082, reloadTime:1.85, damage:21,  speed:365, spread:0.075, pellets:1, knockback:26, color:'#ffd066', kind:'bullet',  sfx:'Gun 3',        svg:'lmg',     trait:'80-Round Suppression Belt' },
    ebr:         { key:'ebr',         short:'MK-14',   name:'MK-14 EBR MARKSMAN',   mode:'SEMI',  magSize:18,  fireRate:0.20,  reloadTime:1.25, damage:54,  speed:480, spread:0.015, pellets:1, knockback:38, color:'#c9f1ff', kind:'bullet',  sfx:'Gun 4',        svg:'sniper',  trait:'High-Velocity Precision' },
    pistol:      { key:'pistol',      short:'HVM-9',   name:'HVM-9 TACTICAL',       mode:'SEMI',  magSize:15,  fireRate:0.16,  reloadTime:0.85, damage:20,  speed:340, spread:0.025, pellets:1, knockback:16, color:'#ffdf91', kind:'bullet',  sfx:'Gun 2',        svg:'pistol',  trait:'Quick-Draw Sidearm' },

    flamethrower:{ key:'flamethrower',short:'FLAME',   name:'XM-202 FLAMETHROWER',  mode:'AUTO',  magSize:60,  fireRate:0.052, reloadTime:1.10, damage:11,  speed:180, spread:0.20,  pellets:1, knockback:6,  color:'#ff7b29', kind:'flame',   sfx:'shoot_flame',  svg:'flame',   trait:'Ignites Crowds & Braziers' },
    shotgun:     { key:'shotgun',     short:'12G',     name:'COMBAT SHOTGUN',       mode:'SEMI',  magSize:8,   fireRate:0.48,  reloadTime:1.25, damage:22,  speed:340, spread:0.24,  pellets:6, knockback:60, color:'#ff9f43', kind:'bullet',  sfx:'Bang 2',       svg:'shotgun', trait:'6-Pellet Heavy Knockback' },
    railgun:     { key:'railgun',     short:'RAIL',    name:'ARC RAILGUN',          mode:'SEMI',  magSize:6,   fireRate:0.60,  reloadTime:1.30, damage:120, speed:900, spread:0.0,   pellets:1, knockback:48, color:'#5ce1ff', kind:'rail',    sfx:'Laser Blast 5',svg:'rail',    trait:'Instant Piercing Beam • AP' },
    rpg:         { key:'rpg',         short:'RPG-7',   name:'RPG ROCKET LAUNCHER',  mode:'SEMI',  magSize:3,   fireRate:0.82,  reloadTime:1.55, damage:150, speed:255, spread:0.02,  pellets:1, knockback:78, color:'#ff5733', kind:'rocket',  sfx:'Explosion1',   svg:'rpg',     trait:'High-Explosive Warhead' },
    minigun:     { key:'minigun',     short:'VULCAN',  name:'VULCAN MINIGUN',       mode:'AUTO',  magSize:150, fireRate:0.038, reloadTime:1.85, damage:16,  speed:390, spread:0.11,  pellets:1, knockback:16, color:'#ffe57f', kind:'bullet',  sfx:'Gun 3',        svg:'lmg',     trait:'1,500 RPM Lead Storm' },
    plasma:      { key:'plasma',      short:'PLASMA',  name:'PLASMA REPEATER',      mode:'AUTO',  magSize:45,  fireRate:0.135, reloadTime:1.15, damage:30,  speed:320, spread:0.03,  pellets:1, knockback:24, color:'#42b6ff', kind:'plasma',  sfx:'Laser Blast 5',svg:'plasma',  trait:'Splash Energy Bolts' },
    cryo:        { key:'cryo',        short:'CRYO',    name:'CRYO FREEZE GUN',      mode:'AUTO',  magSize:60,  fireRate:0.072, reloadTime:1.10, damage:13,  speed:215, spread:0.14,  pellets:1, knockback:8,  color:'#9ef5ff', kind:'cryo',    sfx:'shoot_cryo',   svg:'plasma',  trait:'Slows Mutants by 50%' },
    grenade:     { key:'grenade',     short:'MGL-6',   name:'GRENADE LAUNCHER',     mode:'SEMI',  magSize:6,   fireRate:0.55,  reloadTime:1.45, damage:115, speed:220, spread:0.04,  pellets:1, knockback:65, color:'#a2ff6b', kind:'grenade', sfx:'Bang 2',       svg:'shotgun', trait:'Bouncing Blast Shells' },
    barrett:     { key:'barrett',     short:'BARRETT', name:'BARRETT .50 SNIPER',   mode:'SEMI',  magSize:8,   fireRate:0.76,  reloadTime:1.55, damage:195, speed:590, spread:0.005, pellets:1, knockback:65, color:'#ffffff', kind:'sniper',  sfx:'sniper_50',    svg:'sniper',  trait:'6x Pierce • Shield Bypass' },
    aa12:        { key:'aa12',        short:'AA-12',   name:'AA-12 AUTO-SHOTGUN',   mode:'AUTO',  magSize:16,  fireRate:0.22,  reloadTime:1.45, damage:19,  speed:350, spread:0.24,  pellets:6, knockback:48, color:'#ffaa44', kind:'bullet',  sfx:'Bang 2',       svg:'shotgun', trait:'Full-Auto 12-Gauge Drum' },
    crossbow:    { key:'crossbow',    short:'XBOW',    name:'EXPLOSIVE CROSSBOW',   mode:'SEMI',  magSize:10,  fireRate:0.46,  reloadTime:1.25, damage:70,  speed:420, spread:0.015, pellets:1, knockback:32, color:'#ffbe55', kind:'xbolt',   sfx:'xbow',         svg:'sniper',  trait:'Pins Sticky Blast Bolts' },

    thermal_cannon:   { key:'thermal_cannon',   short:'THERMAL', name:'THERMAL SHOCK CANNON',     mode:'AUTO', magSize:110, fireRate:0.052, reloadTime:1.05, damage:36,  speed:225, spread:0.16,  pellets:1, knockback:16, color:'#ff88ee', kind:'thermal',       sfx:'shoot_flame',   svg:'plasma', mythic:true, trait:'Freeze + Burn Shatter Nova' },
    tesla_minigun:    { key:'tesla_minigun',    short:'TESLA',   name:'TESLA STORM MINIGUN',      mode:'AUTO', magSize:190, fireRate:0.042, reloadTime:1.45, damage:38,  speed:410, spread:0.08,  pellets:1, knockback:22, color:'#66f0ff', kind:'tesla',         sfx:'tesla',         svg:'lmg',    mythic:true, trait:'3-Target Chain Lightning' },
    gauss_flak:       { key:'gauss_flak',       short:'GAUSS',   name:'ORBITAL GAUSS FLAK',       mode:'AUTO', magSize:16,  fireRate:0.28,  reloadTime:1.25, damage:74,  speed:460, spread:0.16,  pellets:5, knockback:55, color:'#7af7ff', kind:'gauss',         sfx:'gauss',         svg:'rail',   mythic:true, trait:'AP Ricochet • Shield Bypass' },
    hellfire_barrage: { key:'hellfire_barrage', short:'HELLFIRE',name:'HELLFIRE CLUSTER BARRAGE', mode:'AUTO', magSize:10,  fireRate:0.36,  reloadTime:1.35, damage:145, speed:275, spread:0.05,  pellets:2, knockback:72, color:'#ff4b2b', kind:'cluster_rocket',sfx:'Explosion1',    svg:'rpg',    mythic:true, trait:'Twin Rockets + 3 Napalm Bombs' },
    valkyrie_carbine: { key:'valkyrie_carbine', short:'VALKYRIE',name:'VALKYRIE SMART-CARBINE',   mode:'AUTO', magSize:75,  fireRate:0.066, reloadTime:0.90, damage:48,  speed:420, spread:0.025, pellets:1, knockback:24, color:'#ffd447', kind:'smart',         sfx:'Gun',           svg:'rifle',  mythic:true, trait:'Smart Ricochet • 1.4x Crit' },
    cryo_impaler:     { key:'cryo_impaler',     short:'GLACIAL', name:'GLACIAL IMPALER',          mode:'SEMI', magSize:14,  fireRate:0.36,  reloadTime:1.10, damage:125, speed:460, spread:0.01,  pellets:1, knockback:36, color:'#a8f8ff', kind:'cryo_bolt',     sfx:'xbow',          svg:'sniper', mythic:true, trait:'6x Pierce • Cryo Blast Bolts' },
    hellfire_impaler: { key:'hellfire_impaler', short:'IMPALER', name:'HELLFIRE IMPALER',         mode:'SEMI', magSize:14,  fireRate:0.36,  reloadTime:1.10, damage:130, speed:460, spread:0.01,  pellets:1, knockback:36, color:'#ff7b33', kind:'flame_bolt',    sfx:'xbow',          svg:'sniper', mythic:true, trait:'6x Pierce • Napalm Blast Bolts' }
  };

  DS.CRATE_WEAPONS = ['flamethrower','shotgun','railgun','rpg','minigun','plasma','cryo','grenade','barrett','aa12','crossbow'];

  DS.FUSION_RECIPES = [
    { a:['flamethrower'],                 b:['cryo'],                     out:'thermal_cannon',   label:'Freezes & shatters crowds',      pairTxt:'Flamethrower + Cryo' },
    { a:['lmg','minigun'],                b:['plasma'],                   out:'tesla_minigun',    label:'Chain-lightning rotary storm',   pairTxt:'LMG/Minigun + Plasma' },
    { a:['shotgun','aa12'],               b:['railgun','barrett'],        out:'gauss_flak',       label:'Armor-piercing ricochet flak',   pairTxt:'Shotgun/AA-12 + Rail/Barrett' },
    { a:['rpg'],                          b:['grenade'],                  out:'hellfire_barrage', label:'Napalm cluster micro-missiles',  pairTxt:'RPG + Grenade Launcher' },
    { a:['m4','ebr','pistol'],            b:['smg'],                      out:'valkyrie_carbine', label:'Rapid ricochet crit carbine',    pairTxt:'M4/EBR/Pistol + SMG' },
    { a:['crossbow'],                     b:['cryo'],                     out:'cryo_impaler',     label:'Freezing piercing shatter bolts',pairTxt:'Crossbow + Cryo' },
    { a:['crossbow'],                     b:['flamethrower'],             out:'hellfire_impaler', label:'Napalm piercing explosive bolts',pairTxt:'Crossbow + Flamethrower' }
  ];

  DS.findFusionRecipe = (key1, key2) => {
    for (const r of DS.FUSION_RECIPES) {
      if ((r.a.includes(key1) && r.b.includes(key2)) || (r.b.includes(key1) && r.a.includes(key2))) return r;
    }
    return null;
  };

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
    { name:'THERMAL SHOCK CANNON',     spec:'Flamethrower + Cryo • Freezes & shatters crowds',   svg:'plasma', key:'thermal_cannon' },
    { name:'TESLA STORM MINIGUN',      spec:'LMG/Minigun + Plasma • Rotary lightning arcs',     svg:'lmg',    key:'tesla_minigun' },
    { name:'ORBITAL GAUSS FLAK',       spec:'Shotgun/AA-12 + Rail/Barrett • AP ricochet flak', svg:'rail',   key:'gauss_flak' },
    { name:'HELLFIRE CLUSTER BARRAGE', spec:'RPG + Grenade • Napalm cluster micro-missiles',   svg:'rpg',    key:'hellfire_barrage' },
    { name:'VALKYRIE SMART-CARBINE',   spec:'M4/EBR + SMG • Rapid ricochet crit carbine',      svg:'rifle',  key:'valkyrie_carbine' },
    { name:'GLACIAL/HELLFIRE IMPALER', spec:'Crossbow + Cryo/Flame • Elemental impale bolts',  svg:'sniper', key:'cryo_impaler' }
  ];

  DS.MAPS = [
    { id:'city',    name:'RUINED CITY 3F',             floors:3, desc:'3-Story Building, Skybridge, Outpost & W11+ Rainstorm' },
    { id:'bunker',  name:'BLACKOUT BUNKER',            floors:1, desc:'Pitch-Black Flashlight, Emergency Lamps, Braziers & Candles' },
    { id:'outpost', name:'OVERGROWN PERIMETER OUTPOST',floors:2, desc:'Wild Grass, Wrecked APC/Truck, Floodlamps & 2F Watchtower' }
  ];

  DS.ZOMBIE_SCALE = {
    walker:1.0, walker_kevlar:1.05, runner:1.0, runner_kevlar:1.05, spitter:1.0, tank:1.35,
    phalanx:1.35, breacher:1.15, commander:1.35, leaper:1.05, spawner:1.50,
    mini_juggernaut:1.75, mini_weaver:1.75,
    boss_brute:2.40, boss_queen:2.45, boss_stalker:2.30, boss_overlord:2.70,
    boss_goliath:2.80, boss_archon:2.80
  };

  DS.BOSS_INFO = {
    boss_brute:      { type:'boss_brute',      name:'THE BRUTE',       hp:6000,  speed:38, dmg:34, rad:15, ar:24, isTrueBoss:true },
    boss_queen:      { type:'boss_queen',      name:'SPITTER QUEEN',   hp:10500, speed:35, dmg:28, rad:15, ar:22, isTrueBoss:true },
    boss_stalker:    { type:'boss_stalker',    name:'THE STALKER',     hp:16000, speed:56, dmg:36, rad:14, ar:22, isTrueBoss:true },
    boss_overlord:   { type:'boss_overlord',   name:'THE OVERLORD',    hp:24000, speed:36, dmg:42, rad:17, ar:25, isTrueBoss:true },
    boss_goliath:    { type:'boss_goliath',    name:'CYBER-GOLIATH',   hp:26000, speed:34, dmg:44, rad:18, ar:26, isTrueBoss:true },
    boss_archon:     { type:'boss_archon',     name:'NECRO-ARCHON',    hp:32000, speed:42, dmg:48, rad:18, ar:26, isTrueBoss:true },
    mini_juggernaut: { type:'mini_juggernaut', name:'IRON JUGGERNAUT', hp:3200,  speed:36, dmg:28, rad:12, ar:18, isTrueBoss:false },
    mini_weaver:     { type:'mini_weaver',     name:'BLIGHT WEAVER',   hp:2800,  speed:34, dmg:22, rad:12, ar:17, isTrueBoss:false }
  };

  DS.getBossForWave = (wave, diffId = 'normal') => {
    if (diffId === 'normal') {
      if (wave === 5)  return { ...DS.BOSS_INFO.boss_brute, apex:false };
      if (wave === 10) return { ...DS.BOSS_INFO.boss_queen, apex:false };
      if (wave === 15) return { ...DS.BOSS_INFO.boss_stalker, apex:false };
      if (wave === 20) return { ...DS.BOSS_INFO.boss_overlord, apex:false };
      return null;
    }
    if (wave === 50 && diffId === 'hard') return { ...DS.BOSS_INFO.boss_goliath, apex:false };
    if (wave === 100 && diffId === 'insane') return { ...DS.BOSS_INFO.boss_archon, apex:false };
    if (wave % 10 === 0) {
      if (wave === 50) return { ...DS.BOSS_INFO.boss_goliath, apex:true };
      const cycle = ['boss_brute','boss_queen','boss_stalker','boss_overlord'];
      const key = cycle[((wave / 10) - 1) % cycle.length];
      return { ...DS.BOSS_INFO[key], apex: wave >= 30 };
    }
    if (wave % 5 === 0) {
      const miniKey = (wave % 10 === 5 && ((wave - 5) / 10) % 2 === 1) ? 'mini_weaver' : 'mini_juggernaut';
      return { ...DS.BOSS_INFO[miniKey], apex: wave >= 45 };
    }
    return null;
  };

  DS.getEffectiveWeapon = (slot, classId, reloadMultOverride = null) => {
    const base = DS.WEAPONS[slot.key] || DS.WEAPONS.m4;
    const tier = base.mythic ? 3 : (slot.tier || 0);
    const oc = base.mythic ? null : DS.OVERCLOCK_TIERS[tier];
    const cls = DS.CLASSES[classId];
    const rm = reloadMultOverride !== null ? reloadMultOverride : (cls ? cls.reloadMult : 1);
    return {
      base,
      tier,
      magSize: Math.round(base.magSize * (oc ? oc.magMult : 1)),
      damage: base.damage * (oc ? oc.dmgMult : 1),
      fireRate: base.fireRate / (oc ? oc.rofMult : 1),
      reloadTime: base.reloadTime * rm,
      tracer: oc ? oc.tracer : base.color
    };
  };

  DS.computePerkBonuses = (perks = {}) => {
    const lv = id => Math.max(0, Math.min(3, Number(perks[id] || 0)));
    const pVit = DS.PERKS[0].vals, pPlt = DS.PERKS[1].vals, pAgi = DS.PERKS[2].vals, pSlg = DS.PERKS[3].vals, pMun = DS.PERKS[4].vals;
    return {
      hpBonus:    lv('vitality')  > 0 ? pVit[lv('vitality') - 1] : 0,
      armorBonus: lv('plating')   > 0 ? pPlt[lv('plating') - 1] : 0,
      speedMult:  1 + (lv('agility') > 0 ? pAgi[lv('agility') - 1] / 100 : 0),
      reloadMult: 1 - (lv('sleight') > 0 ? pSlg[lv('sleight') - 1] / 100 : 0),
      startCoins: lv('munitions') > 0 ? pMun[lv('munitions') - 1] : 0,
      extraNades: lv('munitions') >= 3 ? 1 : 0
    };
  };

  DS.calcMatchCredits = (waveCleared, kills, bossesKilled, victory, diffId) => {
    const diffMult = diffId === 'insane' ? 1.5 : diffId === 'hard' ? 1.25 : 1.0;
    const base = waveCleared * 12 + Math.floor((kills || 0) / 4) + (bossesKilled || 0) * 35;
    const clearBonus = victory ? (diffId === 'insane' ? 500 : diffId === 'hard' ? 250 : 120) : 0;
    return Math.max(5, Math.round(base * diffMult) + clearBonus);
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
    saveBestWave(w) { try { if (w > this.getBestWave()) localStorage.setItem('ds25d_bestwave', String(w)); } catch {} },
    getMeta() {
      const def = { credits:0, perks:{ vitality:0, plating:0, agility:0, sleight:0, munitions:0 } };
      try {
        const raw = localStorage.getItem('ds25d_meta');
        if (raw) {
          const parsed = JSON.parse(raw);
          return { credits: Math.max(0, Number(parsed.credits) || 0), perks: { ...def.perks, ...(parsed.perks || {}) } };
        }
      } catch {}
      return def;
    },
    saveMeta(m) { try { localStorage.setItem('ds25d_meta', JSON.stringify(m)); } catch {} },
    getCredits() { return this.getMeta().credits; },
    getPerks() { return this.getMeta().perks; },
    addCredits(amount) {
      const m = this.getMeta();
      m.credits = Math.max(0, m.credits + Math.round(amount || 0));
      this.saveMeta(m);
      return m.credits;
    },
    upgradePerk(perkId) {
      const def = DS.PERKS.find(pk => pk.id === perkId);
      if (!def) return { ok:false };
      const m = this.getMeta();
      const cur = m.perks[perkId] || 0;
      if (cur >= 3) return { ok:false };
      const cost = def.costs[cur];
      if (m.credits < cost) return { ok:false };
      m.credits -= cost;
      m.perks[perkId] = cur + 1;
      this.saveMeta(m);
      return { ok:true, credits:m.credits, tier:cur + 1 };
    },
    saveSession(data) {
      try { sessionStorage.setItem('ds25d_session', JSON.stringify(data)); } catch {}
    },
    loadSession() {
      try { const raw = sessionStorage.getItem('ds25d_session'); return raw ? JSON.parse(raw) : null; } catch { return null; }
    },
    clearSession() {
      try { sessionStorage.removeItem('ds25d_session'); } catch {}
    }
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