window.DS = window.DS || {};

(() => {
  'use strict';

  const DS = window.DS;

  DS.DEV_MODE = false;

  DS.CONST = {
    VIEW_W: 640,
    VIEW_H: 360,
    MENU_VIEW_W: 540,
    MENU_VIEW_H: 304,
    PLAY_VIEW_W: 512,
    PLAY_VIEW_H: 288,
    WORLD_W: 2000,
    WORLD_H: 1500,
    FLOOR_HEIGHT: 26,
    Y_SQUASH: 0.78,
    Z_SCALE: 0.85,
    ANGLE_STEPS: 36,
    MAX_WAVES: 20,
    MAX_ACTIVE_ZOMBIES: 54,
    MAX_ACTIVE_PHONE: 32,
    GRID_SIZE: 24,
    DT: 1 / 60,
    DASH_COOLDOWN: 3.0,
    DASH_DURATION: 0.16,
    DASH_IFRAMES: 0.25,
    DASH_SPEED: 310,
    MAX_ASSAULT_LEVEL: 60,
    MECH_FUSE_COST: 400,
    MECH_SCALE: 2.4,
    BLAST_DOOR_COST: 75,
    BLAST_DOOR_HP: 600,
    DRAFT_AUTO_SECONDS: 15,
    MAX_SURVIVOR_CARDS: 6,
    MAX_GUN_ELEMENTS: 2,
    DRAFT_REROLL_COST: 50
  };
  DS.CONST.GRID_COLS = Math.ceil(DS.CONST.WORLD_W / DS.CONST.GRID_SIZE);
  DS.CONST.GRID_ROWS = Math.ceil(DS.CONST.WORLD_H / DS.CONST.GRID_SIZE);

  // Linear Per-Wave Scaling (Counted From Wave 1: waveIdx = wave - 1)
  DS.WAVE_SCALING = {
    zombieHpPerWave: 0.03,
    zombieDmgPerWave: 0.04,
    zombieSpdPerWave: 0.015,
    zombieSpdCap: 0.25,
    bossHpPerWave: 0.06,
    bossDmgPerWave: 0.06,
    bossCdSpeedPerWave: 0.025
  };

  // Rapid Kill-Streak Callouts (bonus CR credits!)
  DS.KILL_STREAKS = [
    { count: 10, name: 'UNSTOPPABLE', bonusCr: 75, color: '#ff4d4d', tier: 3 },
    { count: 6,  name: 'RAMPAGE',     bonusCr: 35, color: '#f29b29', tier: 2 },
    { count: 3,  name: 'MULTI-KILL',  bonusCr: 15, color: '#38d2ff', tier: 1 }
  ];

  // 4 Swappable Tactical Gadgets (Persisted in localStorage, auto-recharging on cooldown)
  DS.GADGETS = {
    cluster_frag: {
      id:'cluster_frag', name:'CLUSTER FRAG', short:'FRAG', icon:'💣', cd:18, color:'#82c458',
      desc:'+65% blast radius, stuns elites & spawns 3 mini-bomblets.'
    },
    cryo_stasis: {
      id:'cryo_stasis', name:'CRYO-STASIS', short:'CRYO', icon:'❄', cd:22, color:'#7af7ff',
      desc:'6s freezing dome: 70% slow & +25% damage taken.'
    },
    holo_decoy: {
      id:'holo_decoy', name:'HOLO-DECOY', short:'DECOY', icon:'👤', cd:24, color:'#38d2ff',
      desc:'8s 600 HP taunt hologram → EMP stun shockwave.'
    },
    med_stim: {
      id:'med_stim', name:'MED-STIM', short:'STIM', icon:'✚', cd:20, color:'#34c768',
      desc:'5s healing mist: HP + AR regen & 2x revive speed.'
    }
  };
  DS.GADGET_LIST = Object.values(DS.GADGETS);

  // 3 Difficulty Modes
  DS.DIFFICULTIES = {
    normal: { id:'normal', name:'NORMAL', label:'NORMAL (20W)', waves:20,  hpMult:1.00, spdMult:1.00, dmgMult:1.00, armorChance:0.00 },
    hard:   { id:'hard',   name:'HARD',   label:'HARD (50W)',   waves:50,  hpMult:1.35, spdMult:1.10, dmgMult:1.25, armorChance:0.35 },
    insane: { id:'insane', name:'INSANE', label:'INSANE (100W)',waves:100, hpMult:1.75, spdMult:1.20, dmgMult:1.50, armorChance:0.55 }
  };

  // Instant Kill Points (PTS) — awarded immediately on kill to all active players (no ground coin drops)
  DS.POINT_RULES = {
    normalValue: 10,
    heavyValue: 40,
    bossValue: 200
  };

  // Map/Wave RNG Spawn Rules:
  // - All weapons have infinite reserve ammo (no ammo crate drops)
  // - Mystery Weapon Crates: ~1.44 avg per 3 waves (62% 0, 28% 1, 10% 2)
  // - Golden Chests: ~3.0 avg per 10 waves (30% chance per wave)
  DS.DROP_RULES = {
    weaponCrateZeroCutoff: 0.62,
    weaponCrateOneCutoff: 0.90,
    maxActiveWeaponCrates: 2,
    weaponCrateTtl: 60,
    goldChestWaveChance: 0.30,
    maxActiveGoldChests: 2,
    goldChestTtl: 65
  };

  DS.GOLD_CHEST_SPOTS = {
    city: [
      { x:190,  y:180,  floor:0 }, { x:1820, y:180,  floor:0 },
      { x:190,  y:1330, floor:0 }, { x:1820, y:1330, floor:0 },
      { x:830,  y:990,  floor:0 }, { x:620,  y:760,  floor:1 },
      { x:1585, y:610,  floor:1 }, { x:830,  y:760,  floor:2 }
    ],
    bunker: [
      { x:400, y:215, floor:0 }, { x:205, y:270, floor:0 },
      { x:595, y:270, floor:0 }, { x:400, y:108, floor:0 }, { x:400, y:432, floor:0 }
    ],
    outpost: [
      { x:222, y:270, floor:0 }, { x:578, y:270, floor:0 },
      { x:400, y:132, floor:0 }, { x:400, y:412, floor:0 }, { x:345, y:228, floor:1 }
    ]
  };

  DS.LAB_COSTS = [500, 1200, 2500, 5000, 10000];
  DS.GLOBAL_LAB = [
    { id:'vitality', name:'JUGGERNAUT VITALITY',   desc:'+40 Max HP per level',               perLv:40,  fmt:lv => '+' + (lv * 40) + ' MAX HP' },
    { id:'armor',    name:'COMPOSITE ARMOR RIG',   desc:'+30 Max Armor per level',            perLv:30,  fmt:lv => '+' + (lv * 30) + ' MAX ARMOR' },
    { id:'reload',   name:'SPEED-LOADER TRAINING', desc:'+8% Reload Speed per level',         perLv:8,   fmt:lv => '+' + (lv * 8) + '% RELOAD SPD' },
    { id:'speed',    name:'EXOSKELETON SERVOS',    desc:'+6% Move Speed per level',           perLv:6,   fmt:lv => '+' + (lv * 6) + '% MOVE SPD' },
    { id:'warchest', name:'WAR-CHEST DROP',        desc:'+150 Starting Match PTS per level',  perLv:150, fmt:lv => '+' + (lv * 150) + ' PTS START' },
    { id:'bounty',   name:'INTEL & BOUNTY MAGNET', desc:'+12% Bonus Credits & Match PTS / lv',perLv:12,  fmt:lv => '+' + (lv * 12) + '% CR & PTS' }
  ];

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
      desc:'Promotion: +1 Turret Slot (3 total) & unlocks Skill 2 [F / FUSE]. Fuse 2 Normal Turrets (<=90px) into 1 Mk. II Twin-Rail Turret (1 slot).',
      rankLabels:['3 Slots + Skill 2: Fuse -> Mk. II Twin-Rail']
    },
    {
      id:'titan_mech', tier:'promo', name:'TITAN MECH ASSEMBLY', maxRank:1, costs:[12], req:{ siege_eng:1 },
      desc:'Ultimate: Fuse 2 Mk. II Turrets (<=100px) + 400 PTS into a massive 2.4x Titan Siege Mech (1,400 HP / 700 AR, 2 slots, 3-Zone AI & dual HMGs).',
      rankLabels:['Fuse 2 Mk. II + 400 PTS -> 2.4x Titan Siege Mech']
    },
    {
      id:'mech_missiles', tier:'mech', name:'SKY-ARCING WASP MISSILES', maxRank:1, costs:[7], req:{ titan_mech:1 },
      desc:'Mech dorsal silo launches 2-3 sky-arcing guided Wasp missiles every 5.5s with smoke trails & target-lock rings.',
      rankLabels:['2-3 sky-arcing Wasp missiles (5.5s CD)']
    },
    {
      id:'mech_plating', tier:'mech', name:'REINFORCED TITAN PLATING', maxRank:1, costs:[8], req:{ titan_mech:1 },
      desc:'Increases Mech Max HP by +50%, Max Armor by +60%, and adds out-of-combat armor regeneration.',
      rankLabels:['+50% HP, +60% AR & OOC Armor Regen']
    },
    {
      id:'mech_pods', tier:'mech', name:'SHOULDER MICRO-PODS', maxRank:1, costs:[8], req:{ titan_mech:1 },
      desc:'Fires close-defense shoulder micro-rockets (6.0s CD, 3-rocket blast spread) whenever zombies push inside 120px.',
      rankLabels:['3-rocket close defense (<120px, 6.0s CD)']
    },
    {
      id:'mech_drones', tier:'mech', name:'TWIN DRONE CANNONS', maxRank:1, costs:[8], req:{ titan_mech:1 },
      desc:'Deploys 2 hovering rotary drone cannons above the Titan Mech that independently engage the 2nd and 3rd highest-threat zombies.',
      rankLabels:['Two hovering cannons engage threats #2 and #3']
    }
  ];

  // 19-Card Lv. 1 -> Lv. 5 Survivor Deck
  // - 8 Core Stat Cards (tier: 'core', max 6 total with 'special')
  // - 6 Special Gun-Mod Cards (tier: 'special', max 6 total with 'core')
  // - 5 Per-Gun Elemental Infusion Cards (tier: 'element', max 2 per weapon slot)
  DS.SURVIVOR_CARDS = [
    // --- 8 Core Stat Cards ---
    { id:'vitality',   name:'TITAN VITALITY',      short:'HP+',   tier:'core', elemType:null, maxRank:5, vals:[15,30,45,60,75],
      rankDesc:r => '+' + (r * 15) + '% Max HP (+20% HP healed on pick).' },
    { id:'armor_cap',  name:'COMPOSITE ARMOR',     short:'AR+',   tier:'core', elemType:null, maxRank:5, vals:[15,30,45,60,75],
      rankDesc:r => '+' + (r * 15) + '% Max Armor (+25% AR restored on pick).' },
    { id:'damage',     name:'HIGH-CALIBER ROUNDS', short:'DMG+',  tier:'core', elemType:null, maxRank:5, vals:[12,24,36,48,60],
      rankDesc:r => '+' + (r * 12) + '% Weapon Damage.' },
    { id:'ap_core',    name:'TUNGSTEN CORE',       short:'AP+',   tier:'core', elemType:null, maxRank:5, vals:[10,20,30,40,50],
      rankDesc:r => '+' + (r * 10) + '% Armor Pierce.' },
    { id:'pierce',     name:'OVER-PENETRATION',    short:'PRC+',  tier:'core', elemType:null, maxRank:5, vals:[1,2,3,4,5],
      rankDesc:r => '+' + r + ' Enemy Pierce.' },
    { id:'mag_size',   name:'EXTENDED DRUM MAG',   short:'MAG+',  tier:'core', elemType:null, maxRank:5, vals:[18,36,54,72,90],
      rankDesc:r => '+' + (r * 18) + '% Magazine Size.' },
    { id:'reload_spd', name:'QUICK-HANDS LOADER',  short:'RLD+',  tier:'core', elemType:null, maxRank:5, vals:[12,24,36,48,60],
      rankDesc:r => '+' + (r * 12) + '% Reload Speed.' },
    { id:'mobility',   name:'KINETIC SERVOS',      short:'SPD+',  tier:'core', elemType:null, maxRank:5, vals:[8,16,24,32,40],
      rankDesc:r => '+' + (r * 8) + '% Move Speed & -' + (r * 8) + '% Dash Cooldown.' },

    // --- 6 Special Gun-Mod Cards ---
    { id:'wall_ricochet',    name:'WALL RICOCHET',       short:'WALL',  tier:'special', elemType:null, maxRank:5, vals:[1,2,2,3,4],
      rankDesc:r => 'Bullets bounce off walls (' + [1,2,2,3,4][r-1] + ' bounces).' },
    { id:'chain_bounce',     name:'CHAIN RICOCHET',      short:'BNCE',  tier:'special', elemType:null, maxRank:5, vals:[1,1,2,3,4],
      rankDesc:r => 'Bullets bounce to nearest zombie within 95px (' + [1,1,2,3,4][r-1] + ' bounces).' },
    { id:'multishot',        name:'SPLIT-BARREL VOLLEY', short:'MULTI', tier:'special', elemType:null, maxRank:5, vals:[1,1,2,2,3],
      rankDesc:r => 'Fires +' + [1,1,2,2,3][r-1] + ' extra spread projectile' + ([1,1,2,2,3][r-1] > 1 ? 's' : '') + '.' },
    { id:'shrapnel',         name:'SHRAPNEL BURST',      short:'SHRP',  tier:'special', elemType:null, maxRank:5, vals:[4,5,6,7,8],
      rankDesc:r => 'Kills burst ' + [4,5,6,7,8][r-1] + ' razor shrapnel needles outward.' },
    { id:'explosive_rounds', name:'VOLATILE PAYLOAD',    short:'BOOM',  tier:'special', elemType:null, maxRank:5, vals:[5,4,3,3,2],
      rankDesc:r => { const n = [5,4,3,3,2][r-1]; return 'Every ' + n + (n === 2 ? 'nd' : n === 3 ? 'rd' : 'th') + ' shot triggers a 45px mini-explosion.'; } },
    { id:'leech_plating',    name:'SIPHON PLATING',      short:'LEECH', tier:'special', elemType:null, maxRank:5, vals:[3,5,7,10,14],
      rankDesc:r => 'Every kill restores +' + [3,5,7,10,14][r-1] + ' Armor.' },

    // --- 5 Per-Gun Elemental Infusion Cards ---
    { id:'elem_physical', name:'KINETIC TRAUMA',    short:'PHYS', tier:'element', elemType:'physical', maxRank:5, vals:[20,28,35,42,50],
      rankDesc:r => '+' + [20,28,35,42,50][r-1] + '% bonus Physical damage + heavy stagger.' },
    { id:'elem_fire',     name:'THERMITE IGNITION', short:'FIRE', tier:'element', elemType:'fire',     maxRank:5, vals:[15,21,28,34,40],
      rankDesc:r => '+' + [15,21,28,34,40][r-1] + '% Fire damage + burn DOT (boosts Fire guns).' },
    { id:'elem_ice',      name:'CRYO SHATTER',      short:'ICE',  tier:'element', elemType:'ice',      maxRank:5, vals:[15,21,28,34,40],
      rankDesc:r => '+' + [15,21,28,34,40][r-1] + '% Ice damage + chill & shatter nova.' },
    { id:'elem_energy',   name:'ARC ENERGY',        short:'ARC',  tier:'element', elemType:'energy',   maxRank:5, vals:[15,21,28,34,40], apVals:[10,15,20,25,30], chainVals:[1,1,2,2,3],
      rankDesc:r => '+' + [15,21,28,34,40][r-1] + '% Energy dmg, +' + [10,15,20,25,30][r-1] + '% AP & ' + [1,1,2,2,3][r-1] + ' chain arc' + ([1,1,2,2,3][r-1] > 1 ? 's' : '') + '.' },
    { id:'elem_chemical', name:'CORROSIVE ACID',    short:'ACID', tier:'element', elemType:'chemical', maxRank:5, vals:[15,21,28,34,40],
      rankDesc:r => '+' + [15,21,28,34,40][r-1] + '% Chemical damage + acid pools on kill.' }
  ];
  DS.SURVIVOR_CARD_MAP = Object.create(null);
  for (const c of DS.SURVIVOR_CARDS) DS.SURVIVOR_CARD_MAP[c.id] = c;

  DS.rollSurvivorCards = (ownedCards = {}, slots = []) => {
    const owned = ownedCards || {};
    const slotList = Array.isArray(slots) ? slots : [];
    const maxOwned = DS.CONST.MAX_SURVIVOR_CARDS || 6;
    const maxElems = DS.CONST.MAX_GUN_ELEMENTS || 2;

    let ownedCount = 0;
    for (const [cid, rk] of Object.entries(owned)) {
      const def = DS.SURVIVOR_CARD_MAP[cid];
      if (def && def.tier !== 'element' && (Number(rk) || 0) > 0) ownedCount++;
    }

    const occupiedSlots = slotList.filter(s => s && s.key);
    const eligible = [];

    for (const card of DS.SURVIVOR_CARDS) {
      if (card.tier === 'element') {
        let canOffer = false;
        let minUpgradeRank = Infinity;
        for (const sl of occupiedSlots) {
          const elems = sl.elements || {};
          const rk = Number(elems[card.id] || 0);
          if (rk > 0) {
            if (rk < card.maxRank) {
              canOffer = true;
              if (rk < minUpgradeRank) minUpgradeRank = rk;
            }
          } else {
            let elemCount = 0;
            for (const ek of Object.keys(elems)) if ((Number(elems[ek]) || 0) > 0) elemCount++;
            if (elemCount < maxElems) canOffer = true;
          }
        }
        if (!canOffer) continue;
        const nextRank = minUpgradeRank < Infinity ? minUpgradeRank + 1 : 1;
        eligible.push({
          id: card.id,
          name: card.name,
          short: card.short,
          tier: card.tier,
          elemType: card.elemType || null,
          nextRank,
          maxRank: card.maxRank,
          desc: card.rankDesc(nextRank)
        });
      } else {
        const curRank = Number(owned[card.id] || 0);
        if (curRank >= card.maxRank) continue;
        if (curRank === 0 && ownedCount >= maxOwned) continue;
        const nextRank = curRank + 1;
        eligible.push({
          id: card.id,
          name: card.name,
          short: card.short,
          tier: card.tier,
          elemType: null,
          nextRank,
          maxRank: card.maxRank,
          desc: card.rankDesc(nextRank)
        });
      }
    }

    const pool = eligible.slice();
    const out = [];
    for (let i = 0; i < 3 && pool.length > 0; i++) {
      const idx = Math.floor(Math.random() * pool.length);
      out.push(pool.splice(idx, 1)[0]);
    }
    return out;
  };

  DS.DRAFT_PERKS = [
    { id:'ricochet',   name:'RICOCHET ROUNDS',     short:'RICO',    desc:'Bullets bounce off walls & enemies (+1/+2/+3 bounces).',             vals:{ common:1, rare:2, mythic:3 } },
    { id:'chain',      name:'CHAIN LIGHTNING',     short:'CHAIN',   desc:'Hits arc lightning to nearby zombies (1/2/3 targets).',              vals:{ common:1, rare:2, mythic:3 } },
    { id:'incendiary', name:'INCENDIARY AMMO',     short:'FIRE',    desc:'Rounds ignite zombies for heavy burn DOT.',                          vals:{ common:8, rare:15, mythic:26 } },
    { id:'leech',      name:'VAMPIRE ARMOR LEECH', short:'LEECH',   desc:'Every kill restores Armor (+3/+6/+11 AR).',                          vals:{ common:3, rare:6, mythic:11 } },
    { id:'cryo_nova',  name:'CRYO RELOAD NOVA',    short:'CRYO',    desc:'Reloading blasts a freezing shockwave around you.',                  vals:{ common:52, rare:72, mythic:96 } },
    { id:'choke',      name:'SLUG CHOKE',          short:'CHOKE',   desc:'Tighter spread & bonus weapon damage (+15%/+28%/+45%).',             vals:{ common:15, rare:28, mythic:45 } },
    { id:'cluster',    name:'CLUSTER MUNITIONS',   short:'CLUST',   desc:'Gadgets & explosions spawn extra micro-bomblets (2/3/5).',           vals:{ common:2, rare:3, mythic:5 } },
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
      out.push({ id:perk.id, name:perk.name, short:perk.short, desc:perk.desc, rarity, power:perk.vals[rarity] });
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
    const metaLevel = DS.storage && DS.storage.getMeta ? Number(DS.storage.getMeta().assaultLevel) || 1 : 1;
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
      mechPods: r('mech_pods') >= 1,
      mechDrones: r('mech_drones') >= 1 || DS.DEV_MODE || metaLevel >= DS.CONST.MAX_ASSAULT_LEVEL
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

  DS.OVERCLOCK_TIERS = [
    null,
    { tier: 1, cost: 150, dmgMult: 1.25, rofMult: 1.15, magMult: 1.20, tracer: '#ffd84d', label: '+25% DMG • +15% ROF • +20% MAG' },
    { tier: 2, cost: 350, dmgMult: 1.55, rofMult: 1.30, magMult: 1.40, tracer: '#48e5ff', label: '+55% DMG • +30% ROF • +40% MAG' },
    { tier: 3, cost: 750, dmgMult: 2.00, rofMult: 1.50, magMult: 1.60, tracer: '#ff4d38', label: '+100% DMG • +50% ROF • +60% MAG' }
  ];

  DS.WEAPONS = {
    pistol_assault:{key:'pistol_assault',short:'M19-A',name:'M19-A TACTICAL',classId:'assault',starter:true,slotType:'pistol',mode:'SEMI',magSize:15,fireRate:0.15,reloadTime:0.82,damage:15,speed:360,spread:0.018,pellets:1,knockback:18,color:'#ffdf91',kind:'bullet',dmgType:'physical',ap:0,moveMult:1.15,sfx:'Gun 2',svg:'pistol',casing:'#d9b45b',trait:'Every fourth round staggers for 1.5x damage'},
    pistol_medic:{key:'pistol_medic',short:'VX-9',name:'VX-9 BIO-SIDEARM',classId:'medic',starter:true,slotType:'pistol',mode:'SEMI',magSize:15,fireRate:0.11,reloadTime:0.75,damage:13,speed:370,spread:0.022,pellets:1,knockback:14,color:'#9bf0b2',kind:'bullet',dmgType:'physical',ap:0,moveMult:1.20,medicKillArmor:4,sfx:'Gun 2',svg:'pistol',casing:'#d9b45b',trait:'Fast cycle; kills restore 4 armor'},
    pistol_heavy:{key:'pistol_heavy',short:'RHINO',name:'RHINO .44 HAND-CANNON',classId:'heavy',starter:true,slotType:'pistol',mode:'SEMI',magSize:6,fireRate:0.32,reloadTime:1.05,damage:38,speed:390,spread:0.012,pellets:1,knockback:48,color:'#ffd447',kind:'bullet',dmgType:'physical',ap:0.20,moveMult:1.15,sfx:'Bang 2',svg:'pistol',casing:'#e5b548',trait:'Heavy revolver impulse'},
    pistol_recon:{key:'pistol_recon',short:'SPECTRE',name:'SPECTRE WHISPER-9',classId:'recon',starter:true,slotType:'pistol',mode:'SEMI',magSize:12,fireRate:0.17,reloadTime:0.88,damage:18,speed:420,spread:0.005,pellets:1,knockback:12,color:'#bdeeff',kind:'bullet',dmgType:'physical',ap:0,moveMult:1.15,critMult:2,pierce:2,sfx:'Gun 2',svg:'pistol',casing:'#d9b45b',trait:'Silenced precision, double critical damage, +1 pierce'},
    smg:{key:'smg',short:'KR-9',name:'KR-9 VECTOR SMG',tier:1,price:275,mode:'AUTO',magSize:36,fireRate:0.072,reloadTime:0.85,damage:17,speed:355,spread:0.055,pellets:1,knockback:14,color:'#ffe89a',kind:'bullet',dmgType:'physical',ap:0,moveMult:1.12,pointBlank:110,pointBlankCrit:1.5,sfx:'Gun 2',svg:'smg',casing:'#d9b45b',trait:'No firing slowdown; close-range critical damage'},
    shotgun:{key:'shotgun',short:'12G',name:'COMBAT SHOTGUN',tier:1,price:300,mode:'SEMI',magSize:8,fireRate:0.48,reloadTime:1.25,damage:14,speed:340,spread:0.24,pellets:8,knockback:60,stagger:0.16,color:'#ff9f43',kind:'bullet',dmgType:'physical',ap:0.05,sfx:'Bang 2',svg:'shotgun',casing:'#d93d43',trait:'Eight-pellet heavy stagger'},
    m4:{key:'m4',short:'RIA',name:'RIA 20MM CARBINE',tier:1,price:350,mode:'AUTO',magSize:30,fireRate:0.105,reloadTime:1.25,damage:24,speed:375,spread:0.015,pellets:1,knockback:22,color:'#ffe07d',kind:'bullet',dmgType:'physical',ap:0.12,longCritRange:140,longCritMult:1.75,targetRamp:0.12,sfx:'Gun',svg:'rifle',casing:'#e2b84f',trait:'Target lock stacks to +60%; long-range criticals'},
    ebr:{key:'ebr',short:'MK-14',name:'MK-14 EBR MARKSMAN',tier:1,price:400,mode:'SEMI',magSize:18,fireRate:0.22,reloadTime:1.25,damage:54,speed:480,spread:0.015,pellets:1,knockback:38,color:'#c9f1ff',kind:'bullet',dmgType:'physical',ap:0.25,critMult:2,killChain:true,sfx:'Gun 4',svg:'sniper',casing:'#f0cc6c',trait:'Critical hits and stacking kill-chain tempo'},
    flamethrower:{key:'flamethrower',short:'FLAME',name:'XM-202 FLAMETHROWER',tier:2,price:550,mode:'AUTO',magSize:60,fireRate:0.12,reloadTime:1.1,damage:11,speed:180,spread:0.48,pellets:3,knockback:6,color:'#ff7b29',kind:'flame',dmgType:'fire',ap:0.05,coneAngle:0.96,cone:true,sfx:'shoot_flame',svg:'flame',casing:'#ff7b29',trait:'Wide ignition cone with progressive burn'},
    cryo:{key:'cryo',short:'CRYO',name:'CRYO FREEZE GUN',tier:2,price:550,mode:'AUTO',magSize:60,fireRate:0.10,reloadTime:1.1,damage:13,speed:215,spread:0.36,pellets:3,knockback:8,color:'#9ef5ff',kind:'cryo',dmgType:'ice',ap:0.05,coneAngle:0.73,cone:true,sfx:'shoot_cryo',svg:'plasma',casing:'#9ef5ff',trait:'Frost cone chills targets and shatters frozen enemies'},
    acid_sprayer:{key:'acid_sprayer',short:'ACID',name:'BIO-ACID SPRAYER',tier:2,price:600,mode:'AUTO',magSize:52,fireRate:0.13,reloadTime:1.18,damage:15,speed:175,spread:0.42,pellets:3,knockback:5,color:'#9cff57',kind:'acid_spray',dmgType:'chemical',ap:0.30,coneAngle:0.84,cone:true,sfx:'shoot_flame',svg:'flame',casing:'#9cff57',trait:'Corrosive mist melts armor and leaves acid pools'},
    crossbow:{key:'crossbow',short:'XBOW',name:'EXPLOSIVE CROSSBOW',tier:2,price:625,mode:'SEMI',magSize:10,fireRate:0.46,reloadTime:1.25,damage:70,speed:420,spread:0.005,pellets:1,knockback:32,color:'#ffbe55',kind:'xbolt',dmgType:'physical',ap:0.50,moveMult:1,sfx:'xbow',svg:'sniper',casing:'#ffbe55',trait:'Silent repeater pins timed stacking charges'},
    plasma:{key:'plasma',short:'PLASMA',name:'PLASMA REPEATER',tier:2,price:675,mode:'AUTO',magSize:45,fireRate:0.135,reloadTime:1.15,damage:30,speed:320,spread:0.03,pellets:1,knockback:24,color:'#42b6ff',kind:'plasma',dmgType:'energy',ap:0.45,splash:22,sfx:'Laser Blast 5',svg:'plasma',casing:'#42b6ff',trait:'Splash energy bolts overload armored targets'},
    m202:{key:'m202',short:'M202',name:'M202 FLASH QUAD-LAUNCHER',tier:3,price:850,mode:'SEMI',magSize:4,fireRate:0.70,reloadTime:1.55,damage:68,speed:290,spread:0.018,pellets:1,knockback:54,color:'#ff9c52',kind:'rocket',dmgType:'physical',ap:0.45,volley:4,volleyGap:0.1167,blastRadius:66,sfx:'Explosion1',svg:'rpg',casing:'#ff9838',trait:'Four micro-rockets launch in a staggered volley'},
    minigun:{key:'minigun',short:'VULCAN',name:'VULCAN ROTARY MINIGUN',tier:3,price:900,mode:'AUTO',magSize:150,fireRate:0.060,reloadTime:1.85,damage:16,speed:390,spread:0.11,pellets:1,knockback:16,color:'#ffe57f',kind:'bullet',dmgType:'physical',ap:0.05,spinUp:1.8,spinAp:0.65,spinDamage:1.45,spinPierce:2,moveMult:0.65,sfx:'Gun 3',svg:'minigun',casing:'#e5b548',trait:'Spin-up increases rate, damage, penetration and AP'},
    barrett:{key:'barrett',short:'BARRETT',name:'BARRETT .50 AMR',tier:3,price:950,mode:'SEMI',magSize:8,fireRate:1.15,minFireRate:0.65,reloadTime:1.55,damage:195,speed:590,spread:0.005,pellets:1,knockback:92,color:'#ffffff',kind:'sniper',dmgType:'physical',ap:0.90,moveMult:0.8,domino:true,poise:1.2,sfx:'sniper_50',svg:'sniper',casing:'#ffd447',trait:'Domino knockback through packed enemies'},
    railgun:{key:'railgun',short:'RAIL',name:'ARC RAILGUN',tier:3,price:1000,mode:'SEMI',magSize:6,fireRate:0.60,reloadTime:1.30,damage:120,speed:900,spread:0,pellets:1,knockback:48,color:'#5ce1ff',kind:'rail',dmgType:'energy',ap:1,sfx:'Laser Blast 5',svg:'rail',casing:'#5ce1ff',trait:'Instant magnetic beam bypasses shields'},
    rpg:{key:'rpg',short:'RPG-7',name:'RPG-7 SIEGE LAUNCHER',tier:3,price:1100,mode:'SEMI',magSize:1,fireRate:0.9,reloadTime:2.2,damage:230,speed:255,spread:0.01,pellets:1,knockback:78,color:'#ff5733',kind:'rocket',dmgType:'physical',ap:0.80,moveMult:0.75,blastRadius:155,sfx:'Explosion1',svg:'rpg',casing:'#ff9838',trait:'Thermobaric blast clears hordes and bypasses shields'}
  };
  DS.CRATE_WEAPONS = Object.values(DS.WEAPONS).filter(w => !w.starter).map(w => w.key);
  DS.DAMAGE_TYPES = ['physical','fire','ice','energy','chemical'];
  DS.CLASSES = {
    assault: {
      id:'assault', name:'ASSAULT', role:'Siege Engineer Tree', scarf:'#f29b29',
      skillLabel:'TURRET', skillDesc:'Deploys permanent Auto-Sentry Turrets. Promotes to Siege Engineer & 2.4x Titan Mech!',
      maxHp:125, maxArmor:80, speed:86, reloadMult:1.0, starterKey:'pistol_assault', primaryKey:'m4', secondaryKey:'pistol_assault', skillCooldown:11,
      stats:{ health:76, speed:80, armor:68, reload:80 }
    },
    medic: {
      id:'medic', name:'MEDIC', role:'Field Corpsman', scarf:'#34c768',
      skillLabel:'MED-DROP', skillDesc:'Drops an 8.5s healing beacon (+HP/s & 2x reload speed).',
      maxHp:115, maxArmor:70, speed:98, reloadMult:0.86, starterKey:'pistol_medic', primaryKey:'smg', secondaryKey:'pistol_medic', skillCooldown:13,
      stats:{ health:70, speed:92, armor:58, reload:96 }
    },
    heavy: {
      id:'heavy', name:'HEAVY GUNNER', role:'Armored Suppression', scarf:'#ffd447',
      skillLabel:'OVERDRIVE', skillDesc:'Shockwave pushback + 6s armor-piercing rounds.',
      maxHp:170, maxArmor:130, speed:70, reloadMult:1.12, starterKey:'pistol_heavy', primaryKey:'minigun', secondaryKey:'pistol_heavy', skillCooldown:14,
      stats:{ health:98, speed:60, armor:98, reload:58 }
    },
    recon: {
      id:'recon', name:'RECON', role:'Marksman & Overwatch', scarf:'#38d2ff',
      skillLabel:'OVERWATCH', skillDesc:'6s critical precision, piercing rounds & +25% sprint.',
      maxHp:105, maxArmor:65, speed:102, reloadMult:0.9, starterKey:'pistol_recon', primaryKey:'ebr', secondaryKey:'pistol_recon', skillCooldown:13,
      stats:{ health:64, speed:96, armor:54, reload:88 }
    }
  };

  DS.MAPS = [
    { id:'city',    name:'RUINED CITY 3F',             floors:3, desc:'2000×1500 • 4-Lane Loop, Blast Doors, EMPs, Skybridge & Helipad' },
    { id:'bunker',  name:'BLACKOUT BUNKER',            floors:1, desc:'Pitch-Black Flashlight, Emergency Lamps, Braziers & Candles' },
    { id:'outpost', name:'OVERGROWN PERIMETER OUTPOST',floors:2, desc:'Wild Grass, Wrecked APC/Truck, Floodlamps & 2F Watchtower' }
  ];

  // Single Source of Truth for Zombie Scales:
  // Regular zombies = 1.0x (matches adult soldier height 23-24px),
  // Heavies (Tank, Phalanx, Commander) = 1.4x, Spawner = 1.5x, Mini-bosses = 1.75x, Giant Bosses = 2.8x.
  DS.ZOMBIE_SCALE = {
    walker:1.0, walker_kevlar:1.0, runner:1.0, runner_kevlar:1.0, spitter:1.0,
    breacher:1.0, leaper:1.0, fire_elite:1.0, cryo_elite:1.0,
    tank:1.4, phalanx:1.4, commander:1.4, spawner:1.5,
    mini_juggernaut:1.75, mini_weaver:1.75,
    boss_brute:2.80, boss_queen:2.80, boss_stalker:2.80, boss_overlord:2.80,
    boss_goliath:2.80, boss_archon:2.80
  };

  // Clean single-HP-bar zombie stats (Tank: 420 / Phalanx: 320 / Spawner: 450)
  DS.ZOMBIE_BASE_STATS = {
    walker:        { hp:62,  spd:40, dmg:12, rad:6.0, ar:11 },
    walker_kevlar: { hp:120, spd:38, dmg:14, rad:6.2, ar:11 },
    runner:        { hp:44,  spd:58, dmg:10, rad:5.5, ar:10 },
    runner_kevlar: { hp:85,  spd:58, dmg:12, rad:5.8, ar:10 },
    spitter:       { hp:54,  spd:36, dmg:11, rad:5.8, ar:11 },
    breacher:      { hp:48,  spd:62, dmg:16, rad:6.0, ar:11 },
    leaper:        { hp:56,  spd:52, dmg:14, rad:5.8, ar:12 },
    fire_elite:    { hp:135, spd:44, dmg:16, rad:6.5, ar:12 },
    cryo_elite:    { hp:135, spd:41, dmg:15, rad:6.5, ar:12 },
    tank:          { hp:420, spd:28, dmg:22, rad:8.0, ar:14 },
    phalanx:       { hp:320, spd:31, dmg:18, rad:7.5, ar:13 },
    commander:     { hp:240, spd:34, dmg:14, rad:7.2, ar:13 },
    spawner:       { hp:450, spd:24, dmg:16, rad:8.2, ar:14 }
  };

  DS.BOSS_INFO = {
    boss_brute:      { type:'boss_brute',      name:'THE BRUTE',       hp:6000,  speed:42, dmg:34, rad:16, ar:26, isTrueBoss:true,  scale:2.8, trait:'Asymmetrical Bone-Club Slam' },
    boss_queen:      { type:'boss_queen',      name:'SPITTER QUEEN',   hp:10500, speed:38, dmg:28, rad:16, ar:24, isTrueBoss:true,  scale:2.8, trait:'6-Legged Acid Abdomen' },
    boss_stalker:    { type:'boss_stalker',    name:'THE STALKER',     hp:16000, speed:60, dmg:36, rad:15, ar:24, isTrueBoss:true,  scale:2.8, trait:'Twin Crimson Arm-Blades' },
    boss_overlord:   { type:'boss_overlord',   name:'THE OVERLORD',    hp:24000, speed:39, dmg:42, rad:18, ar:27, isTrueBoss:true,  scale:2.8, trait:'Horned Dread-Armor Aura' },
    boss_goliath:    { type:'boss_goliath',    name:'CYBER-GOLIATH',   hp:26000, speed:37, dmg:44, rad:19, ar:28, isTrueBoss:true,  scale:2.8, trait:'90° Riot Shield (45% DR) + Plasma', hasRiotShield:true },
    boss_archon:     { type:'boss_archon',     name:'NECRO-ARCHON',    hp:32000, speed:45, dmg:48, rad:18, ar:27, isTrueBoss:true,  scale:2.8, trait:'Levitating Robes + 3 Soul Orbs' },
    mini_juggernaut: { type:'mini_juggernaut', name:'IRON JUGGERNAUT', hp:3200,  speed:40, dmg:28, rad:12, ar:18, isTrueBoss:false, scale:1.75, trait:'EOD Bomb-Suit Collar' },
    mini_weaver:     { type:'mini_weaver',     name:'BLIGHT WEAVER',   hp:2800,  speed:38, dmg:22, rad:12, ar:17, isTrueBoss:false, scale:1.75, trait:'Twin Bubbling Toxin Tanks' }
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
    if (!slot || !slot.key) return null;
    const base = DS.WEAPONS[slot.key] || DS.WEAPONS.m4;
    const tier = slot.tier || 0;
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
      ap: Math.min(1, (base.ap || 0) + tier * 0.10),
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
    skills: { momentum:0, sentry:0, siege_eng:0, titan_mech:0, mech_missiles:0, mech_plating:0, mech_pods:0, mech_drones:0 },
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
    getGadget() { try { const g = localStorage.getItem('ds25d_gadget'); return DS.GADGETS[g] ? g : 'cluster_frag'; } catch { return 'cluster_frag'; } },
    saveGadget(g) { const id = DS.GADGETS[g] ? g : 'cluster_frag'; try { localStorage.setItem('ds25d_gadget', id); } catch {} return id; },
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
            skills: { ...def.skills, ...(p.skills || {}), mech_drones:Math.max(Number((p.skills||{}).mech_drones)||0, Number((p.skills||{}).mech_split_ai)||0) },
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
      const cost = (DS.DEV_MODE || m.assaultLevel >= DS.CONST.MAX_ASSAULT_LEVEL) ? 0 : node.costs[cur];
      if (!DS.DEV_MODE && m.assaultLevel < DS.CONST.MAX_ASSAULT_LEVEL && avail < cost) return { ok:false };
      m.skills[skillId] = cur + 1;
      this.saveMeta(m);
      return { ok:true, rank:cur + 1, available:Math.max(0, m.assaultLevel - (spent + cost)) };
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

  // ===== HIGH-DETAIL 32x16 PIXEL-ART WEAPON SPRITE MATRIX CACHE =====
  const weaponSpriteCache = Object.create(null);

  function paintWeapon32x16(weaponKey) {
    const w = DS.WEAPONS[weaponKey] || DS.WEAPONS.m4;
    const cv = document.createElement('canvas');
    cv.width = 32; cv.height = 16;
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;

    const OUT = '#11161d';
    const METAL_D = w.mythic ? '#2d213d' : '#2a3340';
    const METAL_M = w.mythic ? '#4a3668' : '#4f5d70';
    const METAL_L = w.mythic ? '#8b6bb8' : '#8d9cb0';
    const STEEL   = '#a7b8cc';
    const WOOD    = w.mythic ? '#5a2d6b' : '#7a5233';
    const GLOW    = w.mythic ? (w.color || '#d96bff') : (w.color || '#38d2ff');
    const AMBER   = '#f29b29';
    const px = (x, y, rw, rh, col) => { g.fillStyle = col; g.fillRect(x, y, rw, rh); };

    if (w.slotType === 'pistol') {
      px(10, 4, 14, 5, OUT);
      px(11, 5, 12, 2, STEEL); px(11, 7, 12, 1, METAL_M);
      px(11, 9, 5, 5, OUT); px(12, 9, 3, 4, METAL_D);
      px(16, 9, 2, 2, METAL_M);
      px(22, 6, 3, 2, GLOW);
    } else if (w.key === 'smg') {
      px(3, 5, 5, 5, OUT); px(4, 6, 3, 3, METAL_D);
      px(7, 4, 16, 6, OUT); px(8, 5, 14, 3, METAL_M); px(8, 5, 14, 1, METAL_L);
      px(22, 6, 7, 3, OUT); px(23, 7, 5, 1, STEEL);
      px(10, 2, 7, 2, OUT); px(11, 3, 5, 1, GLOW);
      px(16, 9, 4, 6, OUT); px(17, 10, 2, 4, METAL_D);
      px(10, 9, 3, 5, OUT); px(11, 10, 1, 3, METAL_M);
    } else if (w.key === 'shotgun') {
      px(1, 7, 8, 5, OUT); px(2, 8, 6, 3, WOOD);
      px(8, 5, 16, 5, OUT); px(9, 6, 14, 2, METAL_M); px(9, 6, 14, 1, METAL_L);
      px(23, 6, 8, 3, OUT); px(24, 7, 6, 1, STEEL);
      px(13, 9, 8, 3, OUT); px(14, 10, 6, 1, WOOD);
      px(28, 7, 2, 1, GLOW);
    } else if (w.key === 'minigun') {
      px(0, 6, 6, 5, OUT); px(1, 7, 4, 3, METAL_D);
      px(5, 3, 19, 7, OUT); px(6, 4, 17, 4, METAL_M); px(6, 4, 17, 1, METAL_L);
      px(23, 4, 9, 5, OUT); px(24, 5, 7, 1, STEEL); px(24, 7, 7, 1, w.mythic ? GLOW : METAL_L);
      px(13, 9, 8, 6, OUT); px(14, 10, 6, 4, w.mythic ? '#244b66' : '#4a573e');
      px(15, 11, 4, 2, GLOW);
      px(9, 2, 8, 2, OUT); px(10, 2, 6, 1, STEEL);
      if (w.mythic) { px(21, 5, 3, 3, GLOW); px(29, 5, 2, 3, '#e8ffff'); }
    } else if (w.key === 'barrett' || w.key === 'ebr' || w.key === 'crossbow') {
      const isBow = w.key === 'crossbow';
      px(0, 6, 7, 5, OUT); px(1, 7, 5, 3, METAL_D);
      px(6, 5, 14, 5, OUT); px(7, 6, 12, 2, METAL_M); px(7, 6, 12, 1, METAL_L);
      px(19, 6, 12, 3, OUT); px(20, 7, 10, 1, isBow ? GLOW : STEEL);
      px(10, 1, 11, 4, OUT); px(11, 2, 9, 2, METAL_D); px(19, 2, 2, 2, GLOW);
      px(14, 9, 4, 5, OUT); px(15, 10, 2, 3, METAL_D);
      if (isBow) {
        px(24, 2, 2, 12, OUT); px(25, 3, 1, 10, METAL_L);
        px(28, 7, 4, 1, GLOW);
      } else {
        px(29, 5, 3, 5, OUT); px(30, 6, 1, 3, AMBER);
      }
    } else if (w.key === 'railgun') {
      px(1, 5, 7, 6, OUT); px(2, 6, 5, 4, METAL_D);
      px(7, 3, 24, 4, OUT); px(8, 4, 22, 2, STEEL);
      px(7, 8, 24, 4, OUT); px(8, 9, 22, 2, METAL_M);
      px(10, 7, 19, 1, GLOW);
      px(29, 6, 3, 3, '#e8ffff');
      px(12, 11, 5, 4, OUT); px(13, 12, 3, 2, GLOW);
    } else if (w.key === 'rpg' || w.key === 'm202') {
      px(1, 5, 23, 6, OUT); px(2, 6, 21, 4, w.mythic ? '#5e2c6b' : '#4d5c41');
      px(3, 6, 19, 1, METAL_L);
      px(23, 3, 9, 10, OUT); px(24, 4, 5, 8, GLOW); px(28, 6, 4, 4, '#fff2b2');
      px(11, 10, 4, 5, OUT); px(12, 11, 2, 3, METAL_D);
      if (w.mythic) { px(7, 2, 10, 3, OUT); px(8, 3, 8, 1, '#ffd447'); }
    } else if (w.key === 'flamethrower' || w.key === 'cryo' || w.key === 'plasma' || w.key === 'acid_sprayer') {
      px(2, 4, 20, 6, OUT); px(3, 5, 18, 4, METAL_M); px(3, 5, 18, 1, METAL_L);
      px(21, 5, 9, 4, OUT); px(22, 6, 7, 2, STEEL);
      px(9, 9, 12, 6, OUT); px(10, 10, 10, 4, GLOW); px(12, 11, 6, 1, '#ffffff');
      px(28, 6, 3, 2, GLOW);
    } else {
      px(0, 6, 7, 5, OUT); px(1, 7, 5, 3, METAL_D);
      px(6, 4, 15, 6, OUT); px(7, 5, 13, 3, METAL_M); px(7, 5, 13, 1, METAL_L);
      px(20, 6, 10, 3, OUT); px(21, 7, 8, 1, STEEL);
      px(10, 2, 7, 2, OUT); px(11, 2, 5, 1, GLOW);
      px(15, 9, 4, 6, OUT); px(16, 10, 2, 4, w.mythic ? GLOW : METAL_D);
      px(9, 9, 3, 5, OUT); px(10, 10, 1, 3, METAL_M);
      px(28, 6, 2, 3, w.mythic ? '#ffd447' : AMBER);
    }

    return cv;
  }

  DS.getWeaponSprite = (weaponId) => {
    const key = DS.WEAPONS[weaponId] ? weaponId : 'm4';
    if (!weaponSpriteCache[key]) weaponSpriteCache[key] = paintWeapon32x16(key);
    return weaponSpriteCache[key];
  };

  DS.weaponSVG = (type, col = '#b2c5da') => {
    const p = {
      rifle:   '<rect x="4" y="8" width="28" height="4" rx="1"/><rect x="32" y="9" width="12" height="2"/><rect x="13" y="12" width="4" height="7"/><rect x="22" y="12" width="5" height="6" transform="rotate(10 22 12)"/><rect x="14" y="5" width="9" height="3"/>',
      smg:     '<rect x="9" y="8" width="21" height="5" rx="1"/><rect x="30" y="9" width="8" height="2"/><rect x="19" y="13" width="4" height="7"/><rect x="11" y="13" width="3" height="5"/>',
      minigun: '<rect x="3" y="7" width="30" height="6" rx="1"/><rect x="33" y="9" width="12" height="2"/><rect x="18" y="13" width="8" height="7"/><rect x="9" y="13" width="4" height="6"/>',
      shotgun: '<rect x="5" y="9" width="34" height="3.5"/><rect x="14" y="12" width="12" height="3"/><rect x="6" y="12" width="6" height="5" transform="rotate(18 6 12)"/>',
      sniper:  '<rect x="2" y="9" width="31" height="3.5"/><rect x="33" y="9.5" width="14" height="2"/><rect x="14" y="5" width="13" height="2.5"/><rect x="17" y="12.5" width="4" height="6"/>',
      pistol:  '<rect x="15" y="7" width="16" height="4"/><rect x="16" y="11" width="4" height="8" transform="rotate(-10 16 11)"/>',
      plasma:  '<rect x="7" y="7" width="25" height="6" rx="2"/><circle cx="35" cy="10" r="3"/><rect x="14" y="13" width="5" height="6"/>',
      flame:   '<rect x="6" y="8" width="27" height="5"/><rect x="33" y="9" width="10" height="3"/><rect x="13" y="13" width="11" height="6" rx="2"/>',
      rail:    '<rect x="4" y="7" width="39" height="3"/><rect x="4" y="12" width="32" height="3"/><rect x="13" y="15" width="5" height="5"/>',
      rpg:     '<rect x="4" y="8" width="34" height="5"/><polygon points="38,6 47,10.5 38,15"/><rect x="15" y="13" width="4" height="6"/>',
      turret:  '<rect x="15" y="7" width="19" height="5"/><rect x="34" y="8" width="9" height="2.5"/><path d="M24 12 L17 21 M24 12 L31 21 M24 12 L24 21" stroke="currentColor" stroke-width="2"/>'
    };
    return '<svg viewBox="0 0 50 22" width="38" height="17" style="color:' + col + ';fill:' + col + ';">' + (p[type] || p.rifle) + '</svg>';
  };
})();
/* Stackable resistances from wave 5. Seeded by enemy id and wave, so co-op guests agree with no extra sync data */
(() => {
  const DS = window.DS, TYPES = ['physical', 'fire', 'ice', 'energy', 'chemical'], PCT = [0.50, 0.65], NONE = {};
  DS.RESIST_COLORS = { physical: '#d5dbe4', fire: '#ff7b29', ice: '#7dd3fc', energy: '#c084fc', chemical: '#7dff3a' };
  DS.resistOf = (z, w) => {
    if (z._rw === w) return z._res;
    z._rw = w;
    if (w < 5 || z.type === 'brood_guardian' || z.type === 'acid_spiderling' || z.type.startsWith('mini_')) return z._res = NONE;
    let h = (z.id * 2654435761 + w * 40503) >>> 0;
    const next = n => { h = (Math.imul(h ^ (h >>> 15), 2246822519) + 374761393) >>> 0; return (h >>> 7) % n; };
    const isBoss = z._isBoss || (z.type && z.type.startsWith('boss_'));
    const maxCount = (isBoss || w >= 12) ? 3 : w >= 8 ? 2 : 1;
    const pool = TYPES.slice(), res = {}, count = 1 + next(maxCount);
    for (let i = 0; i < count; i++) res[pool.splice(next(pool.length), 1)[0]] = PCT[next(PCT.length)];
    return z._res = res;
  };
})();