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
    DASH_SPEED: 310,
    MAX_ASSAULT_LEVEL: 60,
    MECH_FUSE_COST: 400,
    DRAFT_AUTO_SECONDS: 15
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

  // Open-floor spawn areas for rare stand-to-capture GOLD CHESTS (never inside stairwells!)
  DS.GOLD_CHEST_SPOTS = {
    city: [
      { x:112, y:286, floor:0 },
      { x:635, y:282, floor:0 },
      { x:368, y:286, floor:0 },
      { x:312, y:162, floor:1 },
      { x:398, y:138, floor:2 },
      { x:336, y:408, floor:1 }
    ],
    bunker: [
      { x:400, y:215, floor:0 },
      { x:205, y:270, floor:0 },
      { x:595, y:270, floor:0 },
      { x:400, y:108, floor:0 },
      { x:400, y:432, floor:0 }
    ],
    outpost: [
      { x:222, y:270, floor:0 },
      { x:578, y:270, floor:0 },
      { x:400, y:132, floor:0 },
      { x:400, y:412, floor:0 },
      { x:345, y:228, floor:1 }
    ]
  };

  // Global Upgrade Lab (6 account-wide upgrades, Lv. 1–5 each)
  DS.LAB_COSTS = [500, 1200, 2500, 5000, 10000];
  DS.GLOBAL_LAB = [
    { id:'vitality', name:'JUGGERNAUT VITALITY',   desc:'+40 Max HP per level',                  perLv:40,  fmt:lv => `+${lv * 40} MAX HP` },
    { id:'armor',    name:'COMPOSITE ARMOR RIG',   desc:'+30 Max Armor per level',               perLv:30,  fmt:lv => `+${lv * 30} MAX ARMOR` },
    { id:'reload',   name:'SPEED-LOADER TRAINING', desc:'+8% Reload Speed per level',            perLv:8,   fmt:lv => `+${lv * 8}% RELOAD SPD` },
    { id:'speed',    name:'EXOSKELETON SERVOS',    desc:'+6% Move Speed per level',              perLv:6,   fmt:lv => `+${lv * 6}% MOVE SPD` },
    { id:'warchest', name:'WAR-CHEST DROP',        desc:'+$150 Starting Match Coins per level',  perLv:150, fmt:lv => `+$${lv * 150} START` },
    { id:'bounty',   name:'INTEL & BOUNTY MAGNET', desc:'+12% Bonus Credits & Match Coins / lv', perLv:12,  fmt:lv => `+${lv * 12}% CR & COINS` }
  ];

  // Lv. 60 Assault -> SIEGE ENGINEER Skill Tree (Exact 60 Skill Points total!)
  // 7 (momentum) + 8 (sentry) + 10 (siege_eng) + 12 (titan_mech) + 7 (mech_missiles) + 8 (mech_plating) + 8 (mech_pods) = 60
  DS.ASSAULT_SKILL_TREE = [
    {
      id:'momentum', tier:'base', name:'COMBAT MOMENTUM', maxRank:3, costs:[3, 2, 2], req:null,
      desc:'Passive: R1 (+3% SPD & ROF/kill, max +15%), R2 (+4%, max +28%), R3 (+5%, max +45% + +15% Reload).',
      rankLabels:['+3% SPD/ROF per kill (cap +15%)', '+4% SPD/ROF per kill (cap +28%)', '+5% SPD/ROF (cap +45%) & +15% Reload']
    },
    {
      id:'sentry', tier:'base', name:'AUTO-SENTRY TURRET', maxRank:3, costs:[3, 2, 3], req:null,
      desc:'Skill 1 (permanent until destroyed): R1 (1 turret, 2 slots), R2 (2 turrets, +40% HP/DMG), R3 (inherits elemental/ammo perks).',
      rankLabels:['1 Turret (2 slots default)', '2 Turrets, +40% HP & DMG', 'Turrets inherit Fire/Cryo/Chain/Ricochet']
    },
    {
      id:'siege_eng', tier:'promo', name:'SIEGE ENGINEER', maxRank:1, costs:[10], req:{ momentum:1, sentry:2 },
      desc:'Promotion: +1 Turret Slot (3 total) & unlocks Skill 2 [F / FUSE]. Fuse 2 Normal Turrets (≤90px) into 1 Mk. II Twin-Rail Turret (1 slot).',
      rankLabels:['3 Slots + Skill 2: Fuse → Mk. II Twin-Rail']
    },
    {
      id:'titan_mech', tier:'promo', name:'TITAN MECH ASSEMBLY', maxRank:1, costs:[12], req:{ siege_eng:1 },
      desc:'Ultimate: Fuse 2 Mk. II Turrets (≤100px) + $400 into an autonomous Siege Mech (1,200 HP / 600 AR, 2 slots, dual HMGs & backpedals).',
      rankLabels:['Fuse 2 Mk. II + $400 → Titan Siege Mech']
    },
    {
      id:'mech_missiles', tier:'mech', name:'LONG-RANGE GUIDED MISSILES', maxRank:1, costs:[7], req:{ titan_mech:1 },
      desc:'Mech fires heat-seeking guided missiles curving toward distant zombies across the map (3.5s CD).',
      rankLabels:['Heat-seeking guided missiles (3.5s CD)']
    },
    {
      id:'mech_plating', tier:'mech', name:'REINFORCED TITAN PLATING', maxRank:1, costs:[8], req:{ titan_mech:1 },
      desc:'Increases Mech Max HP by +50%, Max Armor by +60%, and adds out-of-combat armor regeneration.',
      rankLabels:['+50% HP, +60% AR & OOC Armor Regen']
    },
    {
      id:'mech_pods', tier:'mech', name:'SHOULDER MICRO-PODS', maxRank:1, costs:[8], req:{ titan_mech:1 },
      desc:'Fires short-range defensive shoulder micro-missiles (4.5s CD) whenever zombies swarm within 130px.',
      rankLabels:['Close-defense micro-missiles (≤130px, 4.5s CD)']
    }
  ];

  // Every-3-Waves (every 5th after W30) Tactical Perk Draft Pool
  DS.DRAFT_PERKS = [
    { id:'ricochet',   name:'RICOCHET ROUNDS',     short:'RICO',    desc:'Bullets bounce off walls & enemies (+1/+2/+3 bounces).',             vals:{ common:1, rare:2, mythic:3 } },
    { id:'chain',      name:'CHAIN LIGHTNING',     short:'CHAIN',   desc:'Hits arc lightning to nearby zombies (1/2/3 targets).',              vals:{ common:1, rare:2, mythic:3 } },
    { id:'incendiary', name:'INCENDIARY AMMO',     short:'FIRE',    desc:'Rounds ignite zombies for heavy burn DOT.',                          vals:{ common:8, rare:15, mythic:26 } },
    { id:'leech',      name:'VAMPIRE ARMOR LEECH', short:'LEECH',   desc:'Every kill restores Armor (+3/+6/+11 AR).',                          vals:{ common:3, rare:6, mythic:11 } },
    { id:'cryo_nova',  name:'CRYO RELOAD NOVA',    short:'CRYO',    desc:'Reloading blasts a freezing shockwave around you.',                  vals:{ common:52, rare:72, mythic:96 } },
    { id:'choke',      name:'SLUG CHOKE',          short:'CHOKE',   desc:'Tighter spread & bonus weapon damage (+15%/+28%/+45%).',             vals:{ common:15, rare:28, mythic:45 } },
    { id:'cluster',    name:'CLUSTER MUNITIONS',   short:'CLUST',   desc:'Grenades & explosions spawn extra micro-bomblets (2/3/5).',          vals:{ common:2, rare:3, mythic:5 } },
    { id:'pierce',     name:'OVERCHARGED PIERCE',  short:'AP+',     desc:'Rounds pierce extra targets & deal AP bonus (+1/+2/+4 pierce).',     vals:{ common:1, rare:2, mythic:4 } }
  ];

  DS.rollDraftChoices = () => {
    const pool = DS.DRAFT_PERKS.slice();
    const out = [];
    for (let i = 0; i < 3 && pool.length > 0; i++) {
      const idx = Math.floor(Math.random() * pool.length);
      const perk = pool.splice(idx, 1)[0];
      const r = Math.random();
      const rarity = r < 0.14 ? 'mythic' : r < 0.46 ? 'rare' : 'common';
      out.push({
        id: perk.id,
        name: perk.name,
        short: perk.short,
        desc: perk.desc,
        rarity,
        power: perk.vals[rarity]
      });
    }
    return out;
  };

  DS.xpForLevel = lv => 120 + Math.max(0, lv - 1) * 45;

  DS.getAssaultSpent = (skills = {}) => {
    let total = 0;
    for (const node of DS.ASSAULT_SKILL_TREE) {
      const rk = Math.max(0, Math.min(node.maxRank, Number(skills[node.id] || 0)));
      for (let i = 0; i < rk; i++) total += node.costs[i];
    }
    return total;
  };

  DS.getAssaultSkillBonuses = (skills = {}) => {
    const r = id => Math.max(0, Number(skills[id] || 0));
    const mom = r('momentum'), sen = r('sentry');
    const momPerKill = mom === 3 ? 0.05 : mom === 2 ? 0.04 : mom === 1 ? 0.03 : 0;
    const momMaxStacks = mom === 3 ? 9 : mom === 2 ? 7 : mom === 1 ? 5 : 0;
    const momReloadMult = mom >= 3 ? 0.85 : 1.0;
    const siegeEng = r('siege_eng') >= 1;
    const titanMech = r('titan_mech') >= 1;
    return {
      momRank: mom, momPerKill, momMaxStacks, momReloadMult,
      sentryRank: sen,
      turretMaxSlots: siegeEng ? 3 : 2,
      turretHpDmgMult: sen >= 2 ? 1.40 : 1.0,
      turretInheritElem: sen >= 3,
      canFuse: siegeEng,
      canMech: titanMech,
      mechMissiles: r('mech_missiles') >= 1,
      mechPlating: r('mech_plating') >= 1,
      mechPods: r('mech_pods') >= 1
    };
  };

  DS.computeLabBonuses = (lab = {}) => {
    const lv = id => Math.max(0, Math.min(5, Number(lab[id] || 0)));
    return {
      hpBonus: lv('vitality') * 40,
      armorBonus: lv('armor') * 30,
      reloadMult: 1 / (1 + lv('reload') * 0.08),
      speedMult: 1 + lv('speed') * 0.06,
      startCoins: lv('warchest') * 150,
      bountyMult: 1 + lv('bounty') * 0.12
    };
  };
  DS.computePerkBonuses = DS.computeLabBonuses;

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
      id:'assault', name:'ASSAULT', role:'Siege Engineer Tree',
      skillLabel:'TURRET', skillDesc:'Deploys permanent Auto-Sentry Turrets. Promotes to Siege Engineer & Titan Mech!',
      maxHp:125, maxArmor:80, speed:80, reloadMult:1.0, primaryKey:'m4', secondaryKey:'pistol', skillCooldown:11,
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

  DS.calcMatchCredits = (waveCleared, kills, bossesKilled, victory, diffId, bountyMult = 1.0) => {
    const diffMult = diffId === 'insane' ? 1.5 : diffId === 'hard' ? 1.25 : 1.0;
    const base = waveCleared * 25 + Math.floor((kills || 0) / 3) * 2 + (bossesKilled || 0) * 90;
    const clearBonus = victory ? (diffId === 'insane' ? 900 : diffId === 'hard' ? 450 : 200) : 0;
    return Math.max(10, Math.round((base * diffMult + clearBonus) * bountyMult));
  };

  const DEFAULT_META = () => ({
    credits: 0,
    assaultLevel: 1,
    assaultXp: 0,
    skills: { momentum:0, sentry:0, siege_eng:0, titan_mech:0, mech_missiles:0, mech_plating:0, mech_pods:0 },
    lab: { vitality:0, armor:0, reload:0, speed:0, warchest:0, bounty:0 },
    bestWaves: {
      city:    { normal:0, hard:0, insane:0 },
      bunker:  { normal:0, hard:0, insane:0 },
      outpost: { normal:0, hard:0, insane:0 }
    }
  });

  DS.storage = {
    loadSettings() {
      const def = { autoAim:false, autoFire:false, gfxMode:'high', musicVol:55, sfxVol:75, musicTheme:'auto' };
      try { const raw = localStorage.getItem('ds25d_settings'); if (raw) return { ...def, ...JSON.parse(raw) }; } catch {}
      return def;
    },
    saveSettings(s) { try { localStorage.setItem('ds25d_settings', JSON.stringify(s)); } catch {} },
    getCallsign() { try { return ((localStorage.getItem('ds25d_callsign') || '').trim().toUpperCase().slice(0, 12)) || 'SOLDIER-1'; } catch { return 'SOLDIER-1'; } },
    saveCallsign(v) { const c = (v || '').trim().toUpperCase().slice(0, 12) || 'SOLDIER-1'; try { localStorage.setItem('ds25d_callsign', c); } catch {} return c; },
    getMeta() {
      const def = DEFAULT_META();
      try {
        const raw = localStorage.getItem('ds25d_meta');
        if (raw) {
          const p = JSON.parse(raw);
          return {
            credits: Math.max(0, Number(p.credits) || 0),
            assaultLevel: Math.max(1, Math.min(DS.CONST.MAX_ASSAULT_LEVEL, Number(p.assaultLevel) || 1)),
            assaultXp: Math.max(0, Number(p.assaultXp) || 0),
            skills: { ...def.skills, ...(p.skills || {}) },
            lab: { ...def.lab, ...(p.lab || {}) },
            bestWaves: {
              city:    { ...def.bestWaves.city,    ...((p.bestWaves && p.bestWaves.city) || {}) },
              bunker:  { ...def.bestWaves.bunker,  ...((p.bestWaves && p.bestWaves.bunker) || {}) },
              outpost: { ...def.bestWaves.outpost, ...((p.bestWaves && p.bestWaves.outpost) || {}) }
            }
          };
        }
      } catch {}
      return def;
    },
    saveMeta(m) { try { localStorage.setItem('ds25d_meta', JSON.stringify(m)); } catch {} },
    getBestWave(mapId = null, diffId = null) {
      const m = this.getMeta();
      if (mapId && diffId && m.bestWaves[mapId]) return Number(m.bestWaves[mapId][diffId] || 0);
      let best = 0;
      for (const mk of Object.keys(m.bestWaves)) for (const dk of Object.keys(m.bestWaves[mk])) best = Math.max(best, Number(m.bestWaves[mk][dk] || 0));
      try { best = Math.max(best, Number(localStorage.getItem('ds25d_bestwave') || 0)); } catch {}
      return best;
    },
    saveBestWave(w, mapId = null, diffId = null) {
      const m = this.getMeta();
      if (mapId && diffId && m.bestWaves[mapId]) {
        if (w > (m.bestWaves[mapId][diffId] || 0)) {
          m.bestWaves[mapId][diffId] = w;
          this.saveMeta(m);
        }
      }
      try { if (w > Number(localStorage.getItem('ds25d_bestwave') || 0)) localStorage.setItem('ds25d_bestwave', String(w)); } catch {}
    },
    getCredits() { return this.getMeta().credits; },
    getLab() { return this.getMeta().lab; },
    getPerks() { return this.getLab(); },
    getSkills() { return this.getMeta().skills; },
    addCredits(amount) {
      const m = this.getMeta();
      m.credits = Math.max(0, m.credits + Math.round(amount || 0));
      this.saveMeta(m);
      return m.credits;
    },
    addAssaultXp(amount) {
      const m = this.getMeta();
      let leveled = false;
      if (m.assaultLevel < DS.CONST.MAX_ASSAULT_LEVEL) {
        m.assaultXp += Math.max(0, Math.round(amount || 0));
        while (m.assaultLevel < DS.CONST.MAX_ASSAULT_LEVEL && m.assaultXp >= DS.xpForLevel(m.assaultLevel)) {
          m.assaultXp -= DS.xpForLevel(m.assaultLevel);
          m.assaultLevel++;
          leveled = true;
        }
        if (m.assaultLevel >= DS.CONST.MAX_ASSAULT_LEVEL) m.assaultXp = 0;
        this.saveMeta(m);
      }
      return { level: m.assaultLevel, xp: m.assaultXp, leveled };
    },
    upgradeLab(labId) {
      const def = DS.GLOBAL_LAB.find(u => u.id === labId);
      if (!def) return { ok:false };
      const m = this.getMeta();
      const cur = m.lab[labId] || 0;
      if (cur >= 5) return { ok:false };
      const cost = DS.LAB_COSTS[cur];
      if (m.credits < cost) return { ok:false };
      m.credits -= cost;
      m.lab[labId] = cur + 1;
      this.saveMeta(m);
      return { ok:true, credits:m.credits, level:cur + 1 };
    },
    upgradePerk(id) { return this.upgradeLab(id); },
    upgradeSkill(skillId) {
      const node = DS.ASSAULT_SKILL_TREE.find(n => n.id === skillId);
      if (!node) return { ok:false };
      const m = this.getMeta();
      const cur = m.skills[skillId] || 0;
      if (cur >= node.maxRank) return { ok:false };
      if (node.req) {
        for (const [rk, rv] of Object.entries(node.req)) {
          if ((m.skills[rk] || 0) < rv) return { ok:false };
        }
      }
      const spent = DS.getAssaultSpent(m.skills);
      const avail = m.assaultLevel - spent;
      const cost = node.costs[cur];
      if (avail < cost) return { ok:false };
      m.skills[skillId] = cur + 1;
      this.saveMeta(m);
      return { ok:true, rank:cur + 1, available:m.assaultLevel - (spent + cost) };
    },
    respecSkills() {
      const m = this.getMeta();
      m.skills = DEFAULT_META().skills;
      this.saveMeta(m);
      return m;
    },
    saveSession(data) { try { sessionStorage.setItem('ds25d_session', JSON.stringify(data)); } catch {} },
    loadSession() { try { const raw = sessionStorage.getItem('ds25d_session'); return raw ? JSON.parse(raw) : null; } catch { return null; } },
    clearSession() { try { sessionStorage.removeItem('ds25d_session'); } catch {} }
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