(() => {
'use strict';
const DS = window.DS, C = DS.CONST, MAX_PARTICLES = 60, MAX_DMGNUMS = 30, MAX_ACTIVE_SPIDERLINGS = 24;
const particlePool = Array.from({ length:MAX_PARTICLES }, () => ({ active:false, x:0, y:0, z:0, vx:0, vy:0, vz:0, life:0, maxLife:0, color:'#fff', size:1, floor:undefined, floorZ:0, kind:'particle', rot:0, spin:0, px:0, py:0, pz:0 }));
const dmgNumPool = Array.from({ length:MAX_DMGNUMS }, () => ({ active:false, x:0, y:0, z:0, vy:0, life:0, text:'', color:'#fff' }));
DS.fx = {
  running:false, paused:false, isTouch:false, godMode:false,
  cam:{ x:610, y:430, z:0 }, shake:0, mainRoofAlpha:1, outpostRoofAlpha:1, floorAlphas:[1,0.85,0],
  particles:particlePool, dmgNums:dmgNumPool, casings:[], magDrops:[], afterimages:[], decals:[], shockwaves:[],
  muzzleFlashes:[], beams:[], explosions:[], explosionLights:[], rainDrops:[], dashTrails:[], smokeTrails:[],
  deaths:[], char:{}, bannerTimer:0, streakBannerTimer:0, mouseActive:false, spectatingName:''
};
const aliveP = p => !p.dead && !p.downed && !p.reconnecting && !p.isDrafting;
const dist2D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const byId = (arr, id) => arr.find(o => o.id === id) || null;
const getActiveSlot = p => (p && p.slots && (p.slots[p.activeSlot] || p.slots.find(Boolean))) || null;
const lerpAngle = (a,b,t) => a + (((b-a+Math.PI*3)%(Math.PI*2))-Math.PI)*t;
const getCardRank = (p, id) => (p && p.cards && Number(p.cards[id])) || 0;
const getCardVal = (p, id) => {
  const r = getCardRank(p, id);
  if (r <= 0) return 0;
  const def = DS.SURVIVOR_CARD_MAP && DS.SURVIVOR_CARD_MAP[id];
  return def ? def.vals[Math.min(def.vals.length - 1, r - 1)] : 0;
};
const getSlotEff = (p, sl) => {
  const eff = DS.getEffectiveWeapon(sl, p.classId, p.reloadMult || null);
  if (!eff) return null;
  const magPct = getCardVal(p, 'mag_size');
  if (magPct > 0) eff.magSize = Math.round(eff.magSize * (1 + magPct / 100));
  return eff;
};
const getDashCd = p => (C.DASH_COOLDOWN || 3) * Math.max(0.45, 1 - getCardVal(p, 'mobility') / 100);
function recalcPlayerStats(p) {
  const cls = DS.CLASSES[p.classId] || DS.CLASSES.assault;
  const baseHp = p.baseMaxHp || cls.maxHp;
  const baseAr = p.baseMaxArmor || cls.maxArmor;
  const baseSpd = p.baseSpeed || cls.speed;
  const baseRm = p.baseReloadMult || cls.reloadMult;
  p.maxHp = Math.round(baseHp * (1 + getCardVal(p, 'vitality') / 100));
  p.maxArmor = Math.round(baseAr * (1 + getCardVal(p, 'armor_cap') / 100));
  p.speed = Math.round(baseSpd * (1 + getCardVal(p, 'mobility') / 100));
  p.reloadMult = baseRm / (1 + getCardVal(p, 'reload_spd') / 100);
  if (p.hp > p.maxHp) p.hp = p.maxHp;
  if (p.armor > p.maxArmor) p.armor = p.maxArmor;
}
const getDropRules = () => DS.DROP_RULES || {
  weaponCrateZeroCutoff:0.62, weaponCrateOneCutoff:0.90, maxActiveWeaponCrates:2, weaponCrateTtl:60,
  goldChestWaveChance:0.30, maxActiveGoldChests:2, goldChestTtl:65
};
const getWaveScaleCfg = () => DS.WAVE_SCALING || {
  zombieHpPerWave:0.03, zombieDmgPerWave:0.04, zombieSpdPerWave:0.015, zombieSpdCap:0.25,
  bossHpPerWave:0.06, bossDmgPerWave:0.06, bossCdSpeedPerWave:0.025
};
const cap = () => {
  const extra = Math.max(0, DS.state.players.filter(p => !p.reconnecting).length - 1);
  return DS.settings.gfxMode === 'phone' ? (C.MAX_ACTIVE_PHONE || 32) + extra * 6 : (C.MAX_ACTIVE_ZOMBIES || 54) + extra * 10;
};
function syncMusicForWave() {
  if (!DS.Audio || !DS.fx.running || DS.state.matchEnded) return;
  const S = DS.state;
  if (S.zombies.some(z => z._isBoss && z.hp > 0)) { DS.Audio.setMusicState('boss'); return; }
  if (S.waveState === 'intermission' || S.draftActive) { DS.Audio.setMusicState('breather'); return; }
  DS.Audio.setMusicState((Math.floor((S.wave - 1) / 3) % 2 === 0) ? 'wave_a' : 'wave_b');
}
function makePlayer(id, name, classId, idx=0, mapId='city', labObj=null, skillsObj=null, gadgetId=null) {
  const cls = DS.CLASSES[classId] || DS.CLASSES.assault, starter = DS.WEAPONS[cls.starterKey];
  const base = DS.map.getSpawnBase(mapId), off = [[-22,-14],[22,-14],[-22,14],[22,14]][idx % 4];
  const lb = DS.computeLabBonuses ? DS.computeLabBonuses(labObj||{}) : { hpBonus:0, armorBonus:0, speedMult:1, reloadMult:1, startCoins:0, bountyMult:1 };
  const sb = (cls.id==='assault' && DS.getAssaultSkillBonuses) ? DS.getAssaultSkillBonuses(skillsObj||{}) : null;
  const maxHp = cls.maxHp + lb.hpBonus, maxArmor = cls.maxArmor + lb.armorBonus;
  const baseSpeed = Math.round(cls.speed * lb.speedMult);
  const baseReloadMult = cls.reloadMult * lb.reloadMult * (sb ? sb.momReloadMult : 1);
  const gId = (gadgetId && DS.GADGETS[gadgetId]) ? gadgetId : (DS.storage.getGadget ? DS.storage.getGadget() : 'cluster_frag');
  return {
    id, name:(name||('SOLDIER-' + id)).slice(0,12), classId:cls.id,
    x:base.x+off[0], y:base.y+off[1], z:0, floor:0, vx:0, vy:0,
    targetX:base.x+off[0], targetY:base.y+off[1], targetZ:0, targetAngle:-Math.PI/2,
    legsAngle:-Math.PI/2, aimAngle:-Math.PI/2, upperAngle:-Math.PI/2,
    leanX:0, leanY:0, stridePhase:0, scarfPhase:0, squashX:1, squashY:1, recoilKick:0, dustTimer:0,
    hp:maxHp, maxHp, baseMaxHp:maxHp, armor:maxArmor, maxArmor, baseMaxArmor:maxArmor,
    speed:baseSpeed, baseSpeed, reloadMult:baseReloadMult, baseReloadMult, bountyMult:lb.bountyMult||1,
    skillBonus:sb, momentumStacks:0, momentumTimer:0, overdriveTimer:0, streakCount:0, streakTimer:0, streakTierAwarded:0,
    cards:{}, isDrafting:false, draftTimer:0, draftChoices:[], draftRerolls:1, explosiveShotCount:0,
    draftPerks:{ ricochet:0, chain:0, incendiary:0, leech:0, cryo_nova:0, choke:0, cluster:0, pierce:0 },
    slots:[null,null,{ key:starter.key, ammo:starter.magSize, tier:0, elements:{} }],
    activeSlot:2, coins:lb.startCoins, candles:0, gadgetId:gId, gadgetCd:0, gadgetMaxCd:DS.GADGETS[gId].cd,
    nades:1, maxNades:1, nadeRegen:0, combo:0, comboTimer:0, reloading:false, reloadTimer:0, fireTimer:0, clientFireCd:0,
    skillCd:0, buffTimer:0, dashCd:0, dashTimer:0, dashDirX:0, dashDirY:0, poisonTimer:0, poisonTick:0, webSlowTimer:0,
    grabT:0, grabN:0, stunT:0, hitFlash:0, invuln:0, downed:false, bleedTimer:0, reviveProgress:0, isBeingRevived:false, dead:false,
    reconnecting:false, reconnectTimer:0, justRespawned:false, kills:0, damageDealt:0
  };
}
function createInitialState(roster, mapId='city', difficulty='normal') {
  const diff = DS.DIFFICULTIES[difficulty] || DS.DIFFICULTIES.normal;
  const localLab = DS.storage.getLab ? DS.storage.getLab() : {}, localSkills = DS.storage.getSkills ? DS.storage.getSkills() : {}, localGadget = DS.storage.getGadget ? DS.storage.getGadget() : 'cluster_frag';
  return {
    mapId, mode:'menu', difficulty:diff.id, maxWaves:diff.waves, tick:0, time:0, wave:1, waveState:'intermission', waveTimer:1.5,
    zombiesToSpawn:0, spawnTimer:0, formationCounter:0, pendingMapSpawns:[], surgeT:0, surge:0, candleSpawnTimer:12, nextId:10,
    creditsAwarded:false, matchEnded:false, creditsEarnedRun:0, xpEarnedRun:0,
    draftActive:false, draftTimer:0, draftChoices:[], draftWave:0, draftKills:0, draftKillsNeeded:25,
    players:roster.map((r,i) => makePlayer(r.id, r.name, r.classId, i, mapId, r.perks||(r.id===1?localLab:{}), r.skills||(r.id===1?localSkills:{}), r.gadgetId||(r.id===1?localGadget:'cluster_frag'))),
    turrets:[], medStations:[], cryoDomes:[], decoys:[], stimClouds:[], artilleryStrikes:[], blastDoors:[], empTransformers:[],
    broodEggs:[], broodNests:[], zombies:[], bullets:[], grenades:[], enemyProjectiles:[], acidPools:[], mortars:[], barrels:[],
    pickups:[], braziers:[], candles:[], pings:[], stats:{ kills:0, damageDealt:0, shotsFired:0, bossesKilled:0 }
  };
}
DS.state = createInitialState([{ id:1, name:DS.storage.getCallsign(), classId:'assault' }], 'city', 'normal');
function claimParticle() { for(let i=0;i<MAX_PARTICLES;i++)if(!particlePool[i].active)return particlePool[i];return null; }
function spawnBurst(x,y,z,color,count,spd,floor=undefined,kind='particle') {
  const maxC=DS.settings.gfxMode==='phone'?Math.max(2,Math.floor(count*0.5)):count;
  for(let i=0;i<maxC;i++){const pt=claimParticle();if(!pt)break;const a=Math.random()*Math.PI*2,s=(0.3+Math.random()*0.7)*spd,life=0.22+Math.random()*0.24;pt.active=true;pt.x=x;pt.y=y;pt.z=z+5;pt.px=x;pt.py=y;pt.pz=z+5;pt.vx=Math.cos(a)*s;pt.vy=Math.sin(a)*s;pt.vz=18+Math.random()*32;pt.life=life;pt.maxLife=life;pt.color=color;pt.size=Math.random()<0.4?2:1;pt.floor=floor;pt.floorZ=(floor||0)*C.FLOOR_HEIGHT;pt.kind=kind;pt.rot=Math.random()*Math.PI*2;pt.spin=(Math.random()-0.5)*28;}
}
function spawnBlastBits(x,y,z,floor,maxR){
  const phone=DS.settings.gfxMode==='phone',sparks=phone?12:24,rubble=phone?5:10,groundZ=(floor||0)*C.FLOOR_HEIGHT;
  for(let i=0;i<sparks+rubble;i++){const pt=claimParticle();if(!pt)break;const rock=i>=sparks,a=rock?(-Math.PI*0.5+(Math.random()-0.5)*1.1):Math.random()*Math.PI*2,s=rock?378+Math.random()*486:288+Math.random()*792,life=rock?2.4+Math.random()*0.8:0.18+Math.random()*0.52;pt.active=true;pt.x=x+(rock?(Math.random()-0.5)*maxR*0.25:0);pt.y=y+(rock?(Math.random()-0.5)*maxR*0.15:0);pt.z=Math.max(groundZ,z+(rock?0:4));pt.px=pt.x;pt.py=pt.y;pt.pz=pt.z;pt.vx=Math.cos(a)*s;pt.vy=Math.sin(a)*s;pt.vz=rock?220+Math.random()*380:30+Math.random()*130;pt.life=life;pt.maxLife=life;pt.color=rock?['#6f6296','#4a3f69','#2f2843'][i%3]:['#fff3a6','#ffe26b','#ff8a2a','#f2561d'][i%4];pt.size=rock?(Math.random()<0.45?2:1):1;pt.floor=floor;pt.floorZ=groundZ;pt.kind=rock?'rubble':'spark';pt.rot=Math.random()*Math.PI*2;pt.spin=(Math.random()-0.5)*(rock?32:8);pt.tx0=pt.tx1=pt.tx2=pt.x;pt.ty0=pt.ty1=pt.ty2=pt.y;}
  for(let i=0;i<(phone?3:7);i++){const pt=claimParticle();if(!pt)break;const a=Math.random()*Math.PI*2,life=1.2+Math.random()*1.5;pt.active=true;pt.x=x;pt.y=y;pt.z=Math.max(groundZ,z+4);pt.px=x;pt.py=y;pt.pz=Math.max(groundZ,z+4);pt.vx=Math.cos(a)*(60+Math.random()*220);pt.vy=Math.sin(a)*(60+Math.random()*220);pt.vz=90+Math.random()*180;pt.life=life;pt.maxLife=life;pt.color=['#ffe26b','#ff8a2a','#f2561d','#c9281f'][i%4];pt.size=1;pt.floor=floor;pt.floorZ=groundZ;pt.kind='ember';}
  const sCap=phone?6:11;
  for(let i=0;i<sCap;i++){if(DS.fx.smokeTrails.length>=90)DS.fx.smokeTrails.shift();const col=i>=Math.ceil(sCap*0.45),life=col?1.8+Math.random()*1.2:0.9+Math.random()*0.6;DS.fx.smokeTrails.push({x:x+(Math.random()-0.5)*maxR*0.35,y:y+(Math.random()-0.5)*maxR*0.18,z:Math.max(groundZ,z+(col?0:1)),floor,col:col?'#6a6278':'#6a5e85',vx:col?(Math.random()-0.5)*20:(Math.random()-0.5)*90,vy:(Math.random()-0.5)*(col?12:48),vz:col?38+Math.random()*34:8+Math.random()*20,size:col?7+Math.random()*4:4+Math.random()*3,delay:0.04+Math.random()*0.30,life,maxLife:life,seed:Math.random()*6.28});}
}
function spawnIceBurst(x,y,z,floor,small=false){const phone=DS.settings.gfxMode==='phone',count=small?(phone?3:5):(phone?7:12),groundZ=(floor||0)*C.FLOOR_HEIGHT;for(let i=0;i<count;i++){const pt=claimParticle();if(!pt)break;const a=-Math.PI*0.5+(Math.random()-0.5)*(small?2.2:2.6),speed=(small?95:120)+Math.random()*(small?190:300),life=0.42+Math.random()*0.52;pt.active=true;pt.x=x+(Math.random()-0.5)*8;pt.y=y+(Math.random()-0.5)*5;pt.z=z+Math.random()*4;pt.px=pt.x;pt.py=pt.y;pt.pz=pt.z;pt.vx=Math.cos(a)*speed;pt.vy=Math.sin(a)*speed;pt.vz=55+Math.random()*125;pt.life=life;pt.maxLife=life;pt.color=['#ffffff','#dcfbff','#a6ecff','#62c8f4','#3a8bd8'][i%5];pt.size=1+Math.floor(Math.random()*2);pt.floor=floor;pt.floorZ=groundZ;pt.kind='ice';pt.rot=a;pt.spin=(Math.random()-0.5)*7;}}
function spawnEffectParticles(x,y,z,floor,palette,count,speed,angle=0,spread=Math.PI*2,kind='impact') {
  const maxC=DS.settings.gfxMode==='phone'?Math.max(2,Math.ceil(count*0.45)):count;
  for(let i=0;i<maxC;i++){const pt=claimParticle();if(!pt)break;const a=angle+(Math.random()-0.5)*spread,sn=speed*(0.42+Math.random()*0.58),life=kind==='spark'?0.11+Math.random()*0.13:0.20+Math.random()*0.20,off=kind==='spark'?1:Math.random()*3;
    pt.active=true;pt.x=x+Math.cos(a)*off;pt.y=y+Math.sin(a)*off;pt.z=z+2+Math.random()*4;pt.px=pt.x;pt.py=pt.y;pt.pz=pt.z;pt.vx=Math.cos(a)*sn;pt.vy=Math.sin(a)*sn;pt.vz=(kind==='spark'?20:30)+Math.random()*(kind==='spark'?42:48);pt.life=life;pt.maxLife=life;pt.color=palette[(i+Math.floor(Math.random()*palette.length))%palette.length];pt.size=kind==='spark'?(Math.random()<0.22?2:1):(Math.random()<0.35?3:2);pt.floor=floor;pt.floorZ=floor*C.FLOOR_HEIGHT;pt.kind=kind;pt.tx0=pt.x;pt.ty0=pt.y;pt.tx1=pt.x;pt.ty1=pt.y;pt.tx2=pt.x;pt.ty2=pt.y;
  }
}
function spawnDmgNum(x,y,z,text,color='#ffe07d') {
  if(DS.settings.gfxMode==='phone'&&color==='#ffffff')return;
  for(let i=0;i<MAX_DMGNUMS;i++){const d=dmgNumPool[i];if(d.active)continue;d.active=true;d.x=x+(Math.random()-0.5)*6;d.y=y;d.z=z+14;d.vy=20;d.life=0.65;d.text=text;d.color=color;return;}
}
function spawnCasing(x,y,z,floor,aimAng,color='#d9b45b',kind='brass') {
  if(DS.settings.gfxMode==='phone'||DS.fx.casings.length>=48)return;
  const ea=aimAng+Math.PI*0.55+(Math.random()-0.5)*0.55,s=30+Math.random()*24;
  DS.fx.casings.push({x,y,z:z+9,floorZ:floor*C.FLOOR_HEIGHT,vx:Math.cos(ea)*s,vy:Math.sin(ea)*s,vz:36+Math.random()*22,rot:Math.random()*6.28,vrot:(Math.random()<0.5?-1:1)*(14+Math.random()*10),color,kind,life:1.4});
}
function spawnMagDrop(x,y,z,floor,color='#2d3748'){if(DS.fx.magDrops.length>=16)DS.fx.magDrops.shift();DS.fx.magDrops.push({x,y,z:z+8,floorZ:floor*C.FLOOR_HEIGHT,vx:(Math.random()-0.5)*20,vy:(Math.random()-0.5)*14,vz:26,rot:0,vrot:(Math.random()<0.5?-1:1)*10,color,life:1.1});}
function spawnDashTrail(p){if(DS.fx.dashTrails.length>=24)DS.fx.dashTrails.shift();DS.fx.dashTrails.push({x:p.x,y:p.y,z:p.z,floor:p.floor,angle:p.upperAngle,classId:p.classId,life:0.22,maxLife:0.22});}
function spawnAfterimage(z){if(DS.fx.afterimages.length>=24)DS.fx.afterimages.shift();DS.fx.afterimages.push({x:z.x,y:z.y,z:z.z,floor:z.floor,type:z.type,angle:z.upperAngle,life:0.28,maxLife:0.28});}
function spawnSmoke(x,y,z,floor,col='rgba(235,242,250,0.72)'){if(DS.fx.smokeTrails.length>=90)DS.fx.smokeTrails.shift();DS.fx.smokeTrails.push({x,y,z,floor,col,life:0.42,maxLife:0.42});}
function emitFx(ev){handleFx(ev);if(DS.net&&DS.net.mode==='host'&&ev.k!=='burst'&&ev.k!=='dmg'&&ev.k!=='flash')DS.net.pendingEvents.push(ev);}
function awardLiveMeta(cr,xp){
  const S=DS.state,lp=byId(S.players,DS.net.localPlayerId)||S.players[0],fCr=Math.round((cr||0)*((lp&&lp.bountyMult)||1));
  if(fCr>0&&DS.storage.addCredits){DS.storage.addCredits(fCr);S.creditsEarnedRun=(S.creditsEarnedRun||0)+fCr;}
  if(xp>0&&DS.storage.addAssaultXp&&lp&&lp.classId==='assault'){const res=DS.storage.addAssaultXp(xp);S.xpEarnedRun=(S.xpEarnedRun||0)+xp;if(res.leveled){emitFx({k:'banner',t:'★ ASSAULT LEVEL UP → LV. ' + res.level + '! (+1 SP)'});DS.audio.play('perk_buy',false);}}
}
function endMatch(victory){
  const S=DS.state;if(S.matchEnded)return;S.matchEnded=true;S.draftActive=false;for(const pl of S.players)pl.isDrafting=false;
  const payload={type:'MATCH_END',victory:!!victory,wave:S.wave,maxWaves:S.maxWaves,difficulty:S.difficulty,time:S.time,stats:{...S.stats},players:S.players.map(pl=>({id:pl.id,name:pl.name,classId:pl.classId,kills:pl.kills,damageDealt:pl.damageDealt}))};
  if(DS.net&&DS.net.mode==='host'&&DS.net.broadcastMatchEnd)DS.net.broadcastMatchEnd(payload);
  handleMatchEnd(payload);DS.state.mode='menu';DS.fx.running=false;
}
function handleMatchEnd(payload){
  const S=DS.state;S.matchEnded=true;S.draftActive=false;S.wave=payload.wave||S.wave;S.maxWaves=payload.maxWaves||S.maxWaves;S.difficulty=payload.difficulty||S.difficulty;S.time=payload.time!==undefined?payload.time:S.time;if(payload.stats)S.stats=payload.stats;
  if(!S.creditsAwarded){S.creditsAwarded=true;const wc=payload.victory?S.wave:Math.max(0,S.wave-1);
    if(DS.net&&DS.net.mode==='client'){const lp=byId(S.players,DS.net.localPlayerId)||S.players[0];awardLiveMeta(DS.calcMatchCredits(wc,S.stats.kills||0,S.stats.bossesKilled||0,!!payload.victory,S.difficulty,(lp&&lp.bountyMult)||1),(S.stats.kills||0)*6+wc*95+(S.stats.bossesKilled||0)*200+(payload.victory?250:0));}
    else{const dm=S.difficulty==='insane'?1.5:S.difficulty==='hard'?1.25:1;awardLiveMeta((payload.victory?Math.round((S.difficulty==='insane'?900:S.difficulty==='hard'?450:200)*dm):0)+Math.floor((S.stats.kills||0)/3)*2,payload.victory?250:0);}
  }
  if(DS.Audio)DS.Audio.setMusicState(payload.victory?'victory':'gameover');
  DS.storage.saveBestWave(S.wave,S.mapId,S.difficulty);if(DS.storage.clearSession)DS.storage.clearSession();if(DS.ui.hideDraft)DS.ui.hideDraft();
  DS.ui.showEndScreen(!!payload.victory,payload.players||S.players,S.creditsEarnedRun||0,S.xpEarnedRun||0);
}
function handleFx(ev){
  if(ev.k==='die'){const q=DS.fx.deaths||(DS.fx.deaths=[]);if(q.length<60)q.push(ev);return;}
  if(ev.k==='char'){(DS.fx.char||(DS.fx.char={}))[ev.id]=ev.p;return;}
  if(ev.k==='roar'){DS.fx.shake=Math.max(DS.fx.shake,6);return;}
  if(ev.k==='stun'){const p=byId(DS.state.players,ev.id);if(p)p.stunT=0.8;return;}
  if(ev.k==='grab'){const p=byId(DS.state.players,ev.id);if(p){p.grabN=p.grabT>0?Math.min(3,(p.grabN||0)+1):1;p.grabT=0.8;}return;}
  if(ev.k==='sfx')DS.audio.play(ev.t,false);
  else if(ev.k==='banner'){if(DS.state.mode!=='menu'||!/(BOSS.*SLAIN|SPITTER QUEEN SLAIN)/i.test(ev.t||''))DS.ui.showToast(ev.t);}
  else if(ev.k==='boss_slain'){if(DS.state.mode!=='menu'&&DS.Audio)DS.Audio.playBossSlainFanfare();}
  else if(ev.k==='streak'){if(DS.Audio&&DS.Audio.playKillStreak)DS.Audio.playKillStreak(ev.tier||1);if(DS.ui&&DS.ui.showKillStreak)DS.ui.showKillStreak(ev.name,ev.bonusCr,ev.color);}
  else if(ev.k==='mag_drop')spawnMagDrop(ev.x,ev.y,ev.z,ev.f,ev.c);
  else if(ev.k==='burst')spawnBurst(ev.x,ev.y,ev.z,ev.c,ev.n,ev.s);
  else if(ev.k==='dmg')spawnDmgNum(ev.x,ev.y,ev.z,ev.t,ev.c);
  else if(ev.k==='shock'){DS.fx.shake=Math.max(DS.fx.shake,2.8);if(ev.heavy){const sc=DS.settings.gfxMode==='phone'?10:24;if(DS.fx.shockwaves.length>=sc)DS.fx.shockwaves.shift();DS.fx.shockwaves.push({x:ev.x,y:ev.y,z:ev.z,floor:ev.f,r:0,startR:0,maxR:ev.maxR,life:0.5,maxLife:0.5,alpha:1,color:ev.c||'#fff3a6'});}}
  else if(ev.k==='impact'){
    const fl=Number.isFinite(ev.f)?ev.f:0,acid=ev.mode==='acid',spark=ev.mode==='spark',ice=ev.mode==='ice',blood=ev.mode==='blood';
    if(ice)spawnIceBurst(ev.x,ev.y,ev.z,fl,!!ev.small);
    else if(spark){for(let i=0;i<(DS.settings.gfxMode==='phone'?3:2);i++){const pt=claimParticle();if(!pt)break;const a=(ev.a||0)+(Math.random()-0.5)*2.1,sp=22+Math.random()*34;pt.active=true;pt.x=ev.x;pt.y=ev.y;pt.z=ev.z+1;pt.px=pt.x;pt.py=pt.y;pt.pz=pt.z;pt.vx=Math.cos(a)*sp;pt.vy=Math.sin(a)*sp;pt.vz=8+Math.random()*18;pt.life=0.15;pt.maxLife=0.15;pt.color=i===0?'#fff3a6':'#ffe26b';pt.size=1+Math.floor(Math.random()*2);pt.floor=fl;pt.floorZ=fl*C.FLOOR_HEIGHT;pt.kind='tiny_spark';}}
    else if(acid||blood){const n=acid?(DS.settings.gfxMode==='phone'?4:7):(ev.kill?(DS.settings.gfxMode==='phone'?3:4):(DS.settings.gfxMode==='phone'?1:2));spawnEffectParticles(ev.x,ev.y,ev.z,fl,acid?['#143b1d','#238d39','#39ff14','#b8ff9e']:['#3d1017','#81222b','#b83238','#e85a60'],n,acid?58:48,ev.a||0,acid?2.6:2.9,'impact');
      if(acid||ev.kill||((ev.hitCount||0)%3===0)){const mD=DS.settings.gfxMode==='phone'?44:112;if(DS.fx.decals.length>=mD)DS.fx.decals.shift();DS.fx.decals.push({x:ev.x,y:ev.y,z:fl*C.FLOOR_HEIGHT,floor:fl,r:acid?8+Math.random()*4:5+Math.random()*3,mode:acid?'acid':'blood',seed:(Math.floor(ev.x*17+ev.y*31)>>>0),life:acid?4.2:3.2,maxLife:acid?4.2:3.2});}}
  }
  else if(ev.k==='explosion'){DS.audio.play('explosion',false);DS.fx.shake=Math.max(DS.fx.shake,ev.shk||3.4);const ec=DS.settings.gfxMode==='phone'?8:18;if(DS.fx.explosions.length>=ec)DS.fx.explosions.shift();DS.fx.explosions.push({x:ev.x,y:ev.y,z:ev.z,floor:ev.f,r:0,maxR:ev.maxR,life:0.7,maxLife:0.7,seed:(Math.floor(ev.x*7+ev.y*13)>>>0)});const swCap=DS.settings.gfxMode==='phone'?10:24;if(ev.heavy){if(DS.fx.shockwaves.length>=swCap)DS.fx.shockwaves.shift();DS.fx.shockwaves.push({x:ev.x,y:ev.y,z:ev.f*C.FLOOR_HEIGHT,floor:ev.f,r:0,startR:0,maxR:Math.max(18,(ev.maxR||36)*1.2),life:0.5,maxLife:0.5,alpha:1,color:'#fff3a6',recipeRamp:true});}if(DS.fx.explosionLights.length<10)DS.fx.explosionLights.push({x:ev.x,y:ev.y,z:ev.z,floor:ev.f,r:ev.maxR*1.4,life:0.42,maxLife:0.42});spawnBlastBits(ev.x,ev.y,ev.z,ev.f,ev.maxR||36);if(DS.settings.gfxMode!=='phone'&&DS.fx.decals.length<110)DS.fx.decals.push({x:ev.x,y:ev.y,z:ev.f*C.FLOOR_HEIGHT,floor:ev.f,r:16,color:'rgba(20,18,18,0.68)',mode:'scorch'});}
  else if(ev.k==='beam'){DS.fx.beams.push({x1:ev.x1,y1:ev.y1,z1:ev.z1,x2:ev.x2,y2:ev.y2,z2:ev.z2,life:0.16,maxLife:0.16,color:ev.c});DS.fx.shake=Math.max(DS.fx.shake,2);}
  else if(ev.k==='flash'){if(DS.fx.muzzleFlashes.length>=24)DS.fx.muzzleFlashes.shift();DS.fx.muzzleFlashes.push({x:ev.x,y:ev.y,z:ev.z,wz:ev.wz??ev.z,floor:ev.f,life:0.12,maxLife:0.12,color:ev.c,angle:ev.a});}
  else if(ev.k==='end')handleMatchEnd({victory:ev.victory,players:ev.players,wave:DS.state.wave,maxWaves:DS.state.maxWaves,difficulty:DS.state.difficulty,time:DS.state.time,stats:DS.state.stats});
}
function isNearOverclock(p){const oc=DS.map.getOverclockPos(DS.state.mapId);return p&&aliveP(p)&&p.floor===oc.floor&&dist2D(p,oc)<=36;}
function isNearArmory(p){const pos=DS.map.getArmoryTerminal&&DS.map.getArmoryTerminal(DS.state.mapId);return !!(p&&pos&&aliveP(p)&&p.floor===pos.floor&&dist2D(p,pos)<=54);}
function buyArmoryWeapon(p,key,slotIndex){const w=DS.WEAPONS[key];if(!w||w.starter||!isNearArmory(p)||slotIndex<0||slotIndex>1||(p.coins||0)<w.price)return false;p.coins-=w.price;p.slots[slotIndex]={key,ammo:w.magSize,tier:0,elements:{}};const ef=getSlotEff(p,p.slots[slotIndex]);if(ef)p.slots[slotIndex].ammo=ef.magSize;p.activeSlot=slotIndex;p.reloading=false;p.reloadTimer=0;DS.audio.play('pickup',true);emitFx({k:'burst',x:p.x,y:p.y,z:p.z+8,c:w.color,n:12,s:42});if(p.id===DS.net.localPlayerId){DS.ui.showToast(w.name + ' EQUIPPED IN SLOT ' + (slotIndex+1));DS.ui.updateHUD();}return true;}
function getNearestBlastDoor(p){if(!p||!aliveP(p)||!DS.state.blastDoors)return null;for(const d of DS.state.blastDoors)if(d.floor===p.floor&&d.hp<d.maxHp&&Math.hypot(p.x-(d.x+d.w*0.5),p.y-(d.y+d.h*0.5))<=95)return d;return null;}
function sealBlastDoor(p){const d=getNearestBlastDoor(p);if(!d)return false;const cost=C.BLAST_DOOR_COST||75;if(p.coins<cost){if(p.id===DS.net.localPlayerId)DS.ui.showToast('NEED ' + cost + ' PTS TO SEAL DOOR!');return false;}p.coins-=cost;d.hp=C.BLAST_DOOR_HP||600;d.maxHp=C.BLAST_DOOR_HP||600;d.hitFlash=0;DS.audio.play('overclock',true);emitFx({k:'shock',x:d.x+d.w*0.5,y:d.y+d.h*0.5,z:0,f:d.floor,maxR:52,c:'#f29b29'});emitFx({k:'banner',t:'🔒 ' + d.label + ' SEALED (' + d.hp + ' HP)!'});return true;}
function triggerEmpTransformer(emp,attacker=null){if(!emp||emp.cooldown>0)return;emp.cooldown=25;emp.hitFlash=0.25;DS.audio.play('tesla',true);emitFx({k:'shock',x:emp.x,y:emp.y,z:8,f:emp.floor,maxR:148,c:'#38d2ff',heavy:true});emitFx({k:'banner',t:'⚡ EMP TRANSFORMER DISCHARGED — 2.5s STUN!'});for(const z of DS.state.zombies)if(z.floor===emp.floor&&z.hp>0&&dist2D(z,emp)<=148){z.stunTimer=Math.max(z.stunTimer||0,2.5);emitFx({k:'beam',x1:emp.x,y1:emp.y,z1:16,x2:z.x,y2:z.y,z2:z.z+10,c:'#66f0ff'});damageZombie(z,95,0,0,true,false,attacker,null,true,false,{dmgType:'energy',ap:1,effectKind:'emp'});}}
const getTurretSlotsUsed = oid => DS.state.turrets.reduce((a,t)=>t.ownerId===oid?a+(t.slotsUsed||1):a,0);
function getTurretElementFromPlayer(p){const sb=p.skillBonus;if(!sb||!sb.turretInheritElem)return null;const w=DS.WEAPONS[(getActiveSlot(p)||{}).key],dp=p.draftPerks||{};if((w&&(w.kind==='flame'||w.kind==='flame_bolt'||w.kind==='thermal'))||dp.incendiary>0)return'incendiary';if((w&&(w.kind==='cryo'||w.kind==='cryo_bolt'))||dp.cryo_nova>0)return'cryo';if((w&&w.kind==='tesla')||dp.chain>0)return'chain';if((w&&(w.kind==='gauss'||w.kind==='smart'))||dp.ricochet>0)return'ricochet';return null;}
function createTitanMech(owner,x,y,z,floor,full=false){
  const S=DS.state,sb=(owner&&owner.skillBonus)||{},ws=1+(S.wave-1)*0.1,hpP=full||!!sb.mechPlating,mHp=Math.round(1400*ws*(hpP?1.5:1)),mAr=Math.round(700*ws*(hpP?1.6:1));
  const sa=owner?owner.upperAngle:0,ds=38.5;
  return{id:S.nextId++,ownerId:owner?owner.id:1,kind:'mech',_isMech:true,armAngleL:sa,armAngleR:sa,hasDrones:full||!!sb.mechDrones,droneX_L:x+Math.sin(sa)*ds,droneY_L:y-Math.cos(sa)*ds,droneX_R:x-Math.sin(sa)*ds,droneY_R:y+Math.cos(sa)*ds,droneFireT_L:0.12,droneFireT_R:0.18,droneFlashL:0,droneFlashR:0,droneAngleL:sa,droneAngleR:sa,droneTargetL:0,droneTargetR:0,slotsUsed:2,elem:owner?getTurretElementFromPlayer(owner):null,x,y,z,floor,vx:0,vy:0,stridePhase:0,dustTimer:0,angle:sa,gunSide:0,recoilL:0,recoilR:0,siloOpenTimer:0,strafeSign:1,strafeTimer:0,hp:mHp,maxHp:mHp,armor:mAr,maxArmor:mAr,dmg:Math.round(30*(sb.turretHpDmgMult||1)),fireTimer:0.1,missileCd:2.5,microCd:3,hitFlash:0,lastHitTime:S.time,hasMissiles:full||!!sb.mechMissiles,hasPlating:hpP,hasPods:full||!!sb.mechPods};
}
function resolveMechDroneTargets(mech,zombies){
  const alive=zombies.filter(z=>z.hp>0),ranked=()=>alive.slice().sort((a,b)=>(b.hp-a.hp)||(a.id-b.id));
  let left=alive.find(z=>z.id===mech.droneTargetL)||null,right=alive.find(z=>z.id===mech.droneTargetR)||null;
  if(!left){const ord=ranked();left=ord.find(z=>z.id!==mech.droneTargetR)||ord[0]||null;mech.droneTargetL=left?left.id:0;}
  if(!right){const ord=ranked();right=ord.find(z=>z.id!==mech.droneTargetL)||ord[0]||null;mech.droneTargetR=right?right.id:0;}
  return{left,right};
}
function summonTestMech(p){const pl=p||DS.state.players[0];if(!pl)return;const m=createTitanMech(pl,pl.x+Math.cos(pl.upperAngle)*44,pl.y+Math.sin(pl.upperAngle)*44,pl.z,pl.floor,true);DS.map.resolveCollisions(m,17,DS.state);DS.state.turrets.push(m);DS.audio.play('mythic',true);emitFx({k:'shock',x:m.x,y:m.y,z:m.z,f:m.floor,maxR:92,c:'#ffd447'});emitFx({k:'banner',t:'⚙ 2.4× TITAN SIEGE MECH SUMMONED (DEV)!'});}
function getFuseCandidate(p){
  if(!p||p.classId!=='assault'||!p.skillBonus||!p.skillBonus.canFuse)return null;const my=DS.state.turrets.filter(t=>t.ownerId===p.id);
  if(p.skillBonus.canMech){const m2=my.filter(t=>t.kind==='mk2');for(let i=0;i<m2.length;i++)for(let j=i+1;j<m2.length;j++)if(m2[i].floor===m2[j].floor&&dist2D(m2[i],m2[j])<=105)return{type:'mech',a:m2[i],b:m2[j],affordable:p.coins>=C.MECH_FUSE_COST};}
  const ns=my.filter(t=>(t.kind||'normal')==='normal');for(let i=0;i<ns.length;i++)for(let j=i+1;j<ns.length;j++)if(ns[i].floor===ns[j].floor&&dist2D(ns[i],ns[j])<=95)return{type:'mk2',a:ns[i],b:ns[j],affordable:true};
  return null;
}
function fuseTurrets(p){
  const c=getFuseCandidate(p);if(!c){if(p.id===DS.net.localPlayerId)DS.ui.showToast('PLACE 2 TURRETS CLOSE TO FUSE!');return;}if(!c.affordable){if(p.id===DS.net.localPlayerId)DS.ui.showToast('NEED ' + C.MECH_FUSE_COST + ' PTS TO ASSEMBLE MECH!');return;}
  const S=DS.state,sb=p.skillBonus,fx=(c.a.x+c.b.x)*0.5,fy=(c.a.y+c.b.y)*0.5,fz=c.a.z,fl=c.a.floor;S.turrets=S.turrets.filter(t=>t.id!==c.a.id&&t.id!==c.b.id);
  if(c.type==='mk2'){const hp=Math.round(320*(sb.turretHpDmgMult||1));S.turrets.push({id:S.nextId++,ownerId:p.id,kind:'mk2',slotsUsed:1,elem:getTurretElementFromPlayer(p),x:fx,y:fy,z:fz,floor:fl,angle:p.upperAngle,hp,maxHp:hp,armor:0,maxArmor:0,dmg:Math.round(30*(sb.turretHpDmgMult||1)),fireTimer:0.2,hitFlash:0,lastHitTime:S.time});DS.audio.play('overclock',true);emitFx({k:'shock',x:fx,y:fy,z:fz,f:fl,maxR:48,c:'#38d2ff'});emitFx({k:'banner',t:'★ MK. II TWIN-RAIL TURRET DEPLOYED!'});}
  else{p.coins-=C.MECH_FUSE_COST;S.turrets.push(createTitanMech(p,fx,fy,fz,fl,false));DS.audio.play('mythic',true);emitFx({k:'shock',x:fx,y:fy,z:fz,f:fl,maxR:92,c:'#ffd447'});emitFx({k:'banner',t:'⚙ 2.4× TITAN SIEGE MECH ASSEMBLED!'});}
}
function swapSlot(p,t=-1){
  if(t===98){fuseTurrets(p);return;}
  if(t===97){sealBlastDoor(p);return;}
  if(t===120){rerollPlayerDraft(p);return;}
  if(t===121){salvagePlayerDraft(p);return;}
  if(t>=100&&t<110){applyDraftChoice(p,t-100,-1);return;}
  if(t>=200&&t<230){const idx=Math.floor((t-200)/10),slotIdx=(t-200)%10;applyDraftChoice(p,idx,slotIdx);return;}
  if(!p||!aliveP(p))return;
  const valid=p.slots.map((s,i)=>s?i:-1).filter(i=>i>=0);if(!valid.length)return;
  const at=Math.max(0,valid.indexOf(p.activeSlot));
  const n=(t===-1)?valid[(at+1)%valid.length]:(t===-2)?valid[(at-1+valid.length)%valid.length]:t;
  if(!p.slots[n]||n===p.activeSlot)return;
  p.activeSlot=n;p.reloading=false;p.reloadTimer=0;p.recoilKick=0;
  if(p.id===DS.net.localPlayerId){DS.audio.play('swap',false);DS.ui.refreshOverclockIfOpen();}
}
function triggerReload(p){if(!p||!aliveP(p)||p.reloading)return;const sl=getActiveSlot(p),eff=getSlotEff(p,sl);if(!sl||sl.ammo>=eff.magSize)return;p.reloading=true;p.reloadTimer=eff.reloadTime;DS.audio.play('reload',true);emitFx({k:'mag_drop',x:p.x,y:p.y,z:p.z,f:p.floor,c:'#313a48'});const cR=p.draftPerks&&p.draftPerks.cryo_nova;if(cR>0){emitFx({k:'shock',x:p.x,y:p.y,z:p.z,f:p.floor,maxR:cR,c:'#9ef5ff'});emitFx({k:'impact',mode:'ice',x:p.x,y:p.y,z:p.z+4,f:p.floor});for(const z of DS.state.zombies)if(z.floor===p.floor&&z.hp>0&&dist2D(z,p)<=cR){z.slowTimer=Math.max(z.slowTimer,4);damageZombie(z,22,0,0,false,false,p,null,false,false,{dmgType:'ice',ap:0.05});}}}
function triggerDash(p){if(!p||!aliveP(p)||p.dashCd>0)return;const pin=DS.ui.getPlayerInput(p);let dx=pin.mx,dy=pin.my,m=Math.hypot(dx,dy);if(m>0.15){dx/=m;dy/=m;}else{dx=Math.cos(p.upperAngle);dy=Math.sin(p.upperAngle);}p.dashCd=getDashCd(p);p.dashTimer=C.DASH_DURATION||0.16;p.invuln=Math.max(p.invuln||0,C.DASH_IFRAMES||0.25);p.grabT=0;p.grabN=0;p.stunT=0;p.dashDirX=dx;p.dashDirY=dy;p.squashX=1.24;p.squashY=0.8;spawnDashTrail(p);DS.audio.play('dash',true);emitFx({k:'burst',x:p.x,y:p.y,z:p.z+2,c:'#8fa0b5',n:8,s:48});}
function upgradeWeapon(p){if(!isNearOverclock(p))return;const sl=getActiveSlot(p),b=DS.WEAPONS[sl.key];if(b&&b.mythic)return;const cT=sl.tier||0;if(cT>=3)return;const nx=DS.OVERCLOCK_TIERS[cT+1];if(p.coins<nx.cost)return;p.coins-=nx.cost;sl.tier=cT+1;const eff=getSlotEff(p,sl);sl.ammo=eff.magSize;p.reloading=false;p.reloadTimer=0;DS.audio.play('overclock',true);emitFx({k:'burst',x:p.x,y:p.y,z:p.z+6,c:nx.tracer,n:14,s:50});emitFx({k:'dmg',x:p.x,y:p.y,z:p.z+6,t:'T' + sl.tier + ' MAG ' + eff.magSize + '!',c:nx.tracer});if(p.id===DS.net.localPlayerId)DS.ui.refreshOverclockIfOpen();}
function placeCandle(p){if(!p||!aliveP(p)||p.candles<=0||DS.state.mapId!=='bunker')return;p.candles--;DS.state.candles.push({id:DS.state.nextId++,x:p.x,y:p.y,floor:p.floor,lit:false,litTimer:0});DS.audio.play('swap',true);}
function getLocTag(p){if(isNearOverclock(p))return'OVERCLOCK STATION!';if(DS.state.mapId==='bunker')return(p.x>=300&&p.x<=500&&p.y>=175&&p.y<=365)?'CENTRAL HUB':'BUNKER WING';if(DS.state.mapId==='outpost')return p.floor===1?'WATCHTOWER 2F':'PERIMETER';if(p.x<430&&p.y<300)return'HOTEL ' + (p.floor+1) + 'F';if(p.x>790&&p.y>560)return'ARMORY ' + (p.floor+1) + 'F';if(p.x>780&&p.y<300)return'NE PLAZA';if(p.x<440&&p.y>560)return'SW SQUARE';return'CROSSROAD';}
function triggerPing(p){if(!p||p.dead||p.reconnecting)return;DS.state.pings=DS.state.pings.filter(pg=>pg.ownerId!==p.id);DS.state.pings.push({id:DS.state.nextId++,ownerId:p.id,name:p.name,x:p.x,y:p.y,z:p.z,floor:p.floor,loc:getLocTag(p),ttl:4.5});DS.audio.play('ping',true);}
function useGadget(p){
  if(!p||!aliveP(p)||(p.gadgetCd||0)>0)return;const gId=DS.GADGETS[p.gadgetId]?p.gadgetId:'cluster_frag',gD=DS.GADGETS[gId],S=DS.state;p.gadgetCd=gD.cd;p.gadgetMaxCd=gD.cd;p.nades=0;
  if(gId==='cluster_frag'){S.grenades.push({id:S.nextId++,ownerId:p.id,x:p.x+Math.cos(p.upperAngle)*10,y:p.y+Math.sin(p.upperAngle)*10,z:p.z+10,floor:p.floor,vx:Math.cos(p.upperAngle)*210,vy:Math.sin(p.upperAngle)*210,vz:115,fuse:1,rad:106,blastDmg:215,stunDur:1.5,clusterCount:3+((p.draftPerks&&p.draftPerks.cluster)||0)});DS.audio.play('swap',true);}
  else if(gId==='cryo_stasis'){const dx=p.x+Math.cos(p.upperAngle)*48,dy=p.y+Math.sin(p.upperAngle)*48;S.cryoDomes.push({id:S.nextId++,x:dx,y:dy,z:p.z,floor:p.floor,radius:72,timer:6,maxTimer:6});DS.audio.play('shoot_cryo',true);emitFx({k:'shock',x:dx,y:dy,z:p.z,f:p.floor,maxR:72,c:'#7af7ff'});emitFx({k:'impact',mode:'ice',x:dx,y:dy,z:p.z+4,f:p.floor});emitFx({k:'banner',t:'❄ CRYO-STASIS DOME DEPLOYED!'});}
  else if(gId==='holo_decoy'){const dc={id:S.nextId++,ownerId:p.id,x:p.x+Math.cos(p.upperAngle)*52,y:p.y+Math.sin(p.upperAngle)*52,z:p.z,floor:p.floor,hp:600,maxHp:600,timer:8,maxTimer:8,hitFlash:0};DS.map.resolveCollisions(dc,8,S);S.decoys.push(dc);DS.audio.play('overclock',true);emitFx({k:'shock',x:dc.x,y:dc.y,z:dc.z,f:dc.floor,maxR:68,c:'#38d2ff'});emitFx({k:'banner',t:'👤 HOLO-DECOY TAUNTING HORDE!'});}
  else{S.stimClouds.push({id:S.nextId++,x:p.x,y:p.y,z:p.z,floor:p.floor,radius:78,timer:5,maxTimer:5});DS.audio.play('perk_buy',true);emitFx({k:'shock',x:p.x,y:p.y,z:p.z,f:p.floor,maxR:78,c:'#34c768'});emitFx({k:'banner',t:'✚ MED-STIM NANOSPRAY ACTIVE!'});}
}
const throwGrenade = useGadget;
function triggerSkill(p){
  if(!p||!aliveP(p)||p.skillCd>0)return;const cls=DS.CLASSES[p.classId];p.skillCd=cls.skillCooldown;DS.audio.play('skill',true);
  if(p.classId==='assault'){const sb=p.skillBonus||{turretMaxSlots:2,turretHpDmgMult:1};if(getTurretSlotsUsed(p.id)+1>(sb.turretMaxSlots||2)){const i=DS.state.turrets.findIndex(t=>t.ownerId===p.id&&(t.kind||'normal')==='normal');if(i>=0)DS.state.turrets.splice(i,1);else{const j=DS.state.turrets.findIndex(t=>t.ownerId===p.id&&t.kind==='mk2');if(j>=0)DS.state.turrets.splice(j,1);else{if(p.id===DS.net.localPlayerId)DS.ui.showToast('MAX TURRET SLOTS USED!');return;}}}const m=sb.turretHpDmgMult||1,hp=Math.round(135*m),t={id:DS.state.nextId++,ownerId:p.id,kind:'normal',slotsUsed:1,elem:getTurretElementFromPlayer(p),x:p.x+Math.cos(p.upperAngle)*16,y:p.y+Math.sin(p.upperAngle)*16,z:p.z,floor:p.floor,angle:p.upperAngle,hp,maxHp:hp,armor:0,maxArmor:0,dmg:Math.round(16*m),fireTimer:0.22,hitFlash:0,lastHitTime:DS.state.time};DS.map.resolveCollisions(t,7,DS.state);DS.state.turrets.push(t);emitFx({k:'burst',x:t.x,y:t.y,z:t.z,c:'#f29b29',n:10,s:45});}
  else if(p.classId==='heavy'){p.buffTimer=6;emitFx({k:'shock',x:p.x,y:p.y,z:p.z,f:p.floor,maxR:72,c:'#48c9ff'});for(const z of DS.state.zombies)if(z.floor===p.floor){const dx=z.x-p.x,dy=z.y-p.y,d=Math.hypot(dx,dy);if(d<72){const pu=(1-d/72)*58+18,a=Math.atan2(dy,dx);z.vx+=Math.cos(a)*pu*3.5;z.vy+=Math.sin(a)*pu*3.5;damageZombie(z,36,Math.cos(a)*40,Math.sin(a)*40,true,false,p,null,false,false,{dmgType:'physical',ap:1});}}}
  else if(p.classId==='medic'){DS.state.medStations.push({id:DS.state.nextId++,ownerId:p.id,x:p.x,y:p.y,z:p.z,floor:p.floor,radius:56,timer:8.5,pulse:0});emitFx({k:'burst',x:p.x,y:p.y,z:p.z,c:'#34c768',n:12,s:36});}
  else{p.buffTimer=6;emitFx({k:'shock',x:p.x,y:p.y,z:p.z,f:p.floor,maxR:52,c:'#38d2ff'});}
}
function openPlayerDraft(pl){
  if(!pl||pl.dead||pl.downed||pl.reconnecting||pl.isDrafting)return;
  const choices=DS.rollSurvivorCards?DS.rollSurvivorCards(pl.cards||{},pl.slots||[]):[];
  if(!choices.length)return;
  pl.isDrafting=true;pl.draftTimer=12;pl.draftChoices=choices;pl.vx=0;pl.vy=0;
  if(pl.id===DS.net.localPlayerId){DS.audio.play('overclock',false);if(DS.ui&&DS.ui.showDraft)DS.ui.showDraft(pl.draftChoices,DS.state.wave,pl);}
}
function triggerSquadDraft(){
  let any=false;
  for(const pl of DS.state.players){if(!pl.dead&&!pl.downed&&!pl.reconnecting&&!pl.isDrafting){openPlayerDraft(pl);if(pl.isDrafting)any=true;}}
  if(any)emitFx({k:'banner',t:'◆ SURVIVOR DRAFT READY! (12s)'});
}
function canSlotAcceptElem(sl,elemId){
  if(!sl||!sl.key)return false;
  const elems=sl.elements||{},rk=Number(elems[elemId]||0),def=DS.SURVIVOR_CARD_MAP&&DS.SURVIVOR_CARD_MAP[elemId];
  const maxR=def?def.maxRank:5,maxE=C.MAX_GUN_ELEMENTS||2;
  if(rk>0)return rk<maxR;
  let cnt=0;for(const k of Object.keys(elems))if((Number(elems[k])||0)>0)cnt++;
  return cnt<maxE;
}
function salvagePlayerDraft(pl){
  if(!pl||!pl.isDrafting)return false;
  pl.coins=(pl.coins||0)+100;
  pl.hp=Math.min(pl.maxHp,pl.hp+Math.round(pl.maxHp*0.25));
  pl.isDrafting=false;pl.draftChoices=[];pl.draftTimer=0;
  if(pl.id===DS.net.localPlayerId){if(DS.ui&&DS.ui.hideDraft)DS.ui.hideDraft();if(DS.ui&&DS.ui.updateHUD)DS.ui.updateHUD();DS.audio.play('coin',false);}
  emitFx({k:'dmg',x:pl.x,y:pl.y,z:pl.z+12,t:'+100 PTS & +25% HP',c:'#ffd447'});
  return true;
}
function rerollPlayerDraft(pl){
  if(!pl||!pl.isDrafting)return false;
  const cost=C.DRAFT_REROLL_COST||50;
  if((pl.coins||0)<cost){if(pl.id===DS.net.localPlayerId&&DS.ui&&DS.ui.showToast)DS.ui.showToast('NEED ' + cost + ' PTS TO REROLL!');return false;}
  const choices=DS.rollSurvivorCards?DS.rollSurvivorCards(pl.cards||{},pl.slots||[]):[];
  if(!choices.length)return false;
  pl.coins-=cost;pl.draftChoices=choices;pl.draftTimer=12;
  if(pl.id===DS.net.localPlayerId){DS.audio.play('swap',false);if(DS.ui&&DS.ui.showDraft)DS.ui.showDraft(pl.draftChoices,DS.state.wave,pl);if(DS.ui&&DS.ui.updateHUD)DS.ui.updateHUD();}
  return true;
}
function applyDraftChoice(pl,choiceIdx,targetSlotIdx=-1){
  if(!pl||!pl.isDrafting||!pl.draftChoices||!pl.draftChoices.length)return false;
  const ch=pl.draftChoices[Math.max(0,Math.min(pl.draftChoices.length-1,choiceIdx))];
  const def=ch&&(DS.SURVIVOR_CARD_MAP&&DS.SURVIVOR_CARD_MAP[ch.id]);
  if(!def){return salvagePlayerDraft(pl);}
  if(def.tier==='element'){
    let sl=null,si=-1;
    if(targetSlotIdx>=0&&pl.slots[targetSlotIdx]&&canSlotAcceptElem(pl.slots[targetSlotIdx],ch.id)){si=targetSlotIdx;sl=pl.slots[si];}
    else if(pl.slots[pl.activeSlot]&&canSlotAcceptElem(pl.slots[pl.activeSlot],ch.id)){si=pl.activeSlot;sl=pl.slots[si];}
    else{for(let i=0;i<pl.slots.length;i++)if(canSlotAcceptElem(pl.slots[i],ch.id)){si=i;sl=pl.slots[i];break;}}
    if(!sl)return salvagePlayerDraft(pl);
    if(!sl.elements)sl.elements={};
    const nr=Math.min(def.maxRank,(Number(sl.elements[ch.id])||0)+1);
    sl.elements[ch.id]=nr;
    emitFx({k:'dmg',x:pl.x,y:pl.y,z:pl.z+12,t:def.short + ' LV.' + nr + ' [S' + (si+1) + ']',c:'#38d2ff'});
  }else{
    if(!pl.cards)pl.cards={};
    const cur=Number(pl.cards[ch.id]||0);
    let owned=0;for(const [k,v] of Object.entries(pl.cards)){const cd=DS.SURVIVOR_CARD_MAP&&DS.SURVIVOR_CARD_MAP[k];if(cd&&cd.tier!=='element'&&(Number(v)||0)>0)owned++;}
    if(cur===0&&owned>=(C.MAX_SURVIVOR_CARDS||6))return salvagePlayerDraft(pl);
    const nr=Math.min(def.maxRank,cur+1);
    pl.cards[ch.id]=nr;recalcPlayerStats(pl);
    if(ch.id==='vitality')pl.hp=Math.min(pl.maxHp,pl.hp+Math.round(pl.maxHp*0.20));
    else if(ch.id==='armor_cap')pl.armor=Math.min(pl.maxArmor,pl.armor+Math.round(pl.maxArmor*0.25));
    else if(ch.id==='mag_size')for(const sl of pl.slots)if(sl){const ef=getSlotEff(pl,sl);if(ef)sl.ammo=Math.min(ef.magSize,sl.ammo+Math.round(ef.magSize*0.18));}
    emitFx({k:'dmg',x:pl.x,y:pl.y,z:pl.z+12,t:def.short + ' LV.' + nr,c:'#ffd447'});
  }
  pl.isDrafting=false;pl.draftChoices=[];pl.draftTimer=0;
  emitFx({k:'burst',x:pl.x,y:pl.y,z:pl.z+8,c:'#38d2ff',n:12,s:45});
  if(pl.id===DS.net.localPlayerId){if(DS.ui&&DS.ui.hideDraft)DS.ui.hideDraft();if(DS.ui&&DS.ui.updateHUD)DS.ui.updateHUD();DS.audio.play('perk_buy',false);}
  return true;
}
function openDraft(w){triggerSquadDraft();}
function pickDraftPerk(idx){const lp=byId(DS.state.players,DS.net.localPlayerId)||DS.state.players[0];return applyDraftChoice(lp,idx,-1);}
function tickDraft(dt){for(const pl of DS.state.players)if(pl.isDrafting){pl.draftTimer-=dt;if(pl.id===DS.net.localPlayerId&&DS.ui&&DS.ui.updateDraftTimer)DS.ui.updateDraftTimer(Math.max(0,pl.draftTimer));if(pl.draftTimer<=0)applyDraftChoice(pl,0,-1);}}
function setupMapObjects(mapId){
  const S=DS.state;S.braziers=[];S.candles=[];S.barrels=[];S.pings=[];S.grenades=[];S.cryoDomes=[];S.decoys=[];S.stimClouds=[];S.artilleryStrikes=[];S.broodEggs=[];S.broodNests=[];S.pendingMapSpawns=[];
  S.blastDoors=(DS.map.getBlastDoorDefs?DS.map.getBlastDoorDefs(mapId):[]).map(d=>({...d,hp:0,maxHp:C.BLAST_DOOR_HP||600,hitFlash:0}));
  S.empTransformers=(DS.map.getEmpDefs?DS.map.getEmpDefs(mapId):[]).map(e=>({...e,cooldown:0,hitFlash:0}));
  if(mapId==='bunker'){for(const b of [{x:285,y:270},{x:515,y:270},{x:400,y:160},{x:400,y:380},{x:160,y:270}])S.braziers.push({id:S.nextId++,x:b.x,y:b.y,floor:0,litTimer:0});S.pickups.push({id:S.nextId++,type:'weapon_crate',weaponKey:'flamethrower',x:345,y:270,z:0,floor:0,bob:0,ttl:120,maxTtl:120});}
  else if(mapId==='outpost')for(const b of [{x:132,y:230},{x:668,y:310},{x:365,y:88},{x:435,y:452}])S.braziers.push({id:S.nextId++,x:b.x,y:b.y,floor:0,litTimer:999});
  spawnBarrels();
}
function spawnBarrels(){if(DS.state.barrels.length>=8)return;for(const s of DS.map.getBarrelSpots(DS.state.mapId))if(!DS.state.barrels.some(b=>!b.dead&&!b.exploded&&dist2D(b,s)<18))DS.state.barrels.push({id:DS.state.nextId++,x:s.x,y:s.y,z:s.floor*C.FLOOR_HEIGHT,floor:s.floor,hp:20,dead:false,exploded:false});}
function igniteNearby(x,y,fl,r){for(const bz of DS.state.braziers)if(bz.floor===fl&&Math.hypot(bz.x-x,bz.y-y)<=r){if(bz.litTimer<=0)emitFx({k:'burst',x:bz.x,y:bz.y,z:6,c:'#ff9838',n:10,s:42});bz.litTimer=Math.max(bz.litTimer,60);}for(const cd of DS.state.candles)if(!cd.lit&&cd.floor===fl&&Math.hypot(cd.x-x,cd.y-y)<=r){cd.lit=true;cd.litTimer=60;emitFx({k:'burst',x:cd.x,y:cd.y,z:4,c:'#ffd466',n:8,s:32});}}
function detonateExplosion(x,y,z,fl,rad,maxDmg,isB=false,att=null,eK=null,cl=0,stD=0,isW=false,dmgType='physical',ap=0){
  emitFx({k:'explosion',x,y,z,f:fl,maxR:rad,shk:isB?3.8:3.2,heavy:true});if(eK==='cryo_bolt')emitFx({k:'impact',mode:'ice',x,y,z:z+4,f:fl});igniteNearby(x,y,fl,rad*0.85);
  for(const zo of DS.state.zombies){if(zo.floor!==fl||zo.hp<=0)continue;const dx=zo.x-x,dy=zo.y-y,d=Math.hypot(dx,dy);if(d<=rad){const a=Math.atan2(dy,dx);if(stD>0)zo.stunTimer=Math.max(zo.stunTimer||0,stD);damageZombie(zo,maxDmg*(1-(d/rad)*0.5),Math.cos(a)*85,Math.sin(a)*85,true,true,att,null,isW,false,{dmgType,ap,effectKind:eK||'rocket'});if(isB||eK==='flame_bolt')zo.burnTimer=Math.max(zo.burnTimer,3.5);if(eK==='cryo_bolt')zo.slowTimer=Math.max(zo.slowTimer,4);}}
  for(const br of DS.state.barrels)if(!br.exploded&&!br.dead&&br.floor===fl&&Math.hypot(br.x-x,br.y-y)<=rad*0.85){br.exploded=true;br.dead=true;detonateExplosion(br.x,br.y,br.z,br.floor,64,150,true,att);}
  for(let k=0;k<cl;k++){const a=Math.random()*Math.PI*2,s=72+Math.random()*48;DS.state.grenades.push({id:DS.state.nextId++,ownerId:att?att.id:1,x,y,z:z+4,floor:fl,vx:Math.cos(a)*s,vy:Math.sin(a)*s,vz:70,fuse:0.42,blastDmg:75,rad:42,elemKind:'flame_bolt',clusterCount:0});}
}
function spawnCrate(){
  const S=DS.state,dr=getDropRules(),act=S.pickups.filter(pk=>pk.type==='weapon_crate');
  if(act.length>=(dr.maxActiveWeaponCrates??2))return;
  const sp=DS.map.getCrateSpots(S.mapId),open=sp.filter(pt=>!act.some(pk=>pk.floor===pt.floor&&dist2D(pk,pt)<28)),pool=open.length?open:sp;
  const pt=pool[Math.floor(Math.random()*pool.length)],wk=DS.CRATE_WEAPONS[Math.floor(Math.random()*DS.CRATE_WEAPONS.length)],ttl=dr.weaponCrateTtl||60;
  S.pickups.push({id:S.nextId++,type:'weapon_crate',weaponKey:wk,x:pt.x,y:pt.y,z:pt.floor*C.FLOOR_HEIGHT,floor:pt.floor,bob:0,ttl,maxTtl:ttl});
  emitFx({k:'banner',t:DS.WEAPONS[wk].short + ' CRATE (' + (pt.floor+1) + 'F — ' + ttl + 's)'});
}
function spawnGoldSupplyChest(forced=null){
  const S=DS.state,dr=getDropRules(),act=S.pickups.filter(pk=>pk.type==='supply_chest');
  if(!forced&&act.length>=(dr.maxActiveGoldChests||2))return;
  const sp=(DS.map.getGoldChestSpots?DS.map.getGoldChestSpots(S.mapId):DS.map.getCrateSpots(S.mapId)),open=sp.filter(pt=>!act.some(pk=>pk.floor===pt.floor&&dist2D(pk,pt)<36)),pool=open.length?open:sp;
  const pt=forced||pool[Math.floor(Math.random()*pool.length)],ttl=dr.goldChestTtl||65;
  S.pickups.push({id:S.nextId++,type:'supply_chest',x:pt.x,y:pt.y,z:pt.floor*C.FLOOR_HEIGHT,floor:pt.floor,bob:0,ttl,maxTtl:ttl,captureProg:0,captureTime:2.5});
  DS.audio.play('coin',true);emitFx({k:'banner',t:'★ MYSTERY SUPPLY CHEST (' + (pt.floor+1) + 'F — CAPTURE)!'});
}
function scheduleWaveMapSpawns(){
  const S=DS.state,dr=getDropRules(),r=Math.random(),cnt=r<dr.weaponCrateZeroCutoff?0:(r<dr.weaponCrateOneCutoff?1:2);
  for(let i=0;i<cnt;i++)S.pendingMapSpawns.push({kind:'weapon_crate',delay:i===0?(Math.random()<0.45?0:2+Math.random()*6):(4+Math.random()*8)});
  if(Math.random()<dr.goldChestWaveChance)S.pendingMapSpawns.push({kind:'supply_chest',delay:2+Math.random()*12});
}
function triggerChopperSupplyDrop(){
  const sp=DS.map.getChopperDropSpots?DS.map.getChopperDropSpots(DS.state.mapId):[];if(!sp.length)return;
  const pt=sp[Math.floor(Math.random()*sp.length)];
  DS.state.pickups.push({id:DS.state.nextId++,type:'medkit',x:pt.x,y:pt.y,z:pt.floor*C.FLOOR_HEIGHT,floor:pt.floor,bob:0,ttl:75,maxTtl:75});
  emitFx({k:'shock',x:pt.x,y:pt.y,z:pt.floor*C.FLOOR_HEIGHT,f:pt.floor,maxR:85,c:'#ffd447'});
  emitFx({k:'banner',t:'🚁 CHOPPER RESUPPLY DROP @ ' + pt.label + '!'});
}
function claimMysteryChest(pk,capP){
  const S=DS.state,roll=Math.random();
  emitFx({k:'burst',x:pk.x,y:pk.y,z:pk.z+8,c:'#ffd447',n:22,s:72});DS.audio.play('overclock',true);
  if(roll<0.4){const val=Math.round((80+S.wave*25)*3.8*(capP.bountyMult||1));for(const p of S.players)if(!p.reconnecting)p.coins+=val;DS.audio.play('coin',true);emitFx({k:'dmg',x:pk.x,y:pk.y,z:pk.z+12,t:'+' + val + ' PTS!',c:'#ffd447'});emitFx({k:'banner',t:'💰 WAR-CHEST JACKPOT: +' + val + ' PTS EACH!'});}
  else if(roll<0.65){for(const p of S.players)if(!p.dead)p.overdriveTimer=15;DS.audio.play('mythic',true);emitFx({k:'shock',x:pk.x,y:pk.y,z:pk.z,f:pk.floor,maxR:95,c:'#d96bff'});emitFx({k:'banner',t:'⚡ OVERDRIVE SURGE: 15s INF MAG +40% ROF!'});}
  else if(roll<0.85){for(const p of S.players){if(p.reconnecting)continue;if(p.downed&&!p.dead){p.downed=false;p.bleedTimer=0;p.reviveProgress=0;}if(!p.dead){p.hp=p.maxHp;p.armor=p.maxArmor;for(const sl of p.slots)if(sl){const ef=getSlotEff(p,sl);sl.ammo=ef.magSize;}}}DS.audio.play('revive',true);emitFx({k:'shock',x:pk.x,y:pk.y,z:pk.z,f:pk.floor,maxR:110,c:'#34c768'});emitFx({k:'banner',t:'🛡 AEGIS RESTORE: 100% HP/AR/MAG + REVIVE!'});}
  else{DS.audio.play('boss',true);const tg=S.zombies.filter(z=>z.hp>0);for(let k=0;k<5;k++){const t=tg[k%Math.max(1,tg.length)];S.artilleryStrikes.push({id:S.nextId++,ownerId:capP.id,x:t?t.x+(Math.random()-0.5)*40:pk.x+(Math.random()-0.5)*180,y:t?t.y+(Math.random()-0.5)*40:pk.y+(Math.random()-0.5)*180,z:(t?t.floor:pk.floor)*C.FLOOR_HEIGHT,floor:t?t.floor:pk.floor,radius:82,timer:0.75+k*0.32,maxTimer:0.75+k*0.32,dmg:340});}emitFx({k:'banner',t:'☄ ORBITAL AIR-STRIKE INBOUND (×5)!'});}
}
function spawnCandlePickup(){if(DS.state.mapId!=='bunker'||DS.state.pickups.filter(pk=>pk.type==='candle').length>=2)return;const sp=[{x:95,y:95},{x:705,y:95},{x:95,y:445},{x:705,y:445},{x:210,y:160},{x:590,y:380}][Math.floor(Math.random()*6)];DS.state.pickups.push({id:DS.state.nextId++,type:'candle',x:sp.x,y:sp.y,z:0,floor:0,bob:0,ttl:90,maxTtl:90});}
const countActiveSpiderlings = () => DS.state.zombies.reduce((n,z)=>n+(z.type==='acid_spiderling'&&z.hp>0?1:0),0);
function spawnAcidPool(x,y,fl,r=44,dur=6,isQ=true,playerOwned=false){const S=DS.state;while(S.acidPools.length>=26)S.acidPools.shift();S.acidPools.push({x:Math.max(24,Math.min(DS.map.width-24,x)),y:Math.max(24,Math.min(DS.map.height-24,y)),floor:fl,radius:r,timer:dur,maxTimer:dur,tick:0,isQueenPool:isQ,playerOwned});}
function inflictPoison(p,dur=3){if(!p||!aliveP(p))return;const w=(p.poisonTimer||0)>0;p.poisonTimer=Math.max(p.poisonTimer||0,dur);if(!w){p.poisonTick=0.35;emitFx({k:'dmg',x:p.x,y:p.y,z:p.z+10,t:'POISONED!',c:'#39ff14'});}}
function clampSafeSpot(x,y,fl,r=10){const sp={x:Math.max(48,Math.min(DS.map.width-48,x)),y:Math.max(48,Math.min(DS.map.height-48,y)),floor:fl,z:fl*C.FLOOR_HEIGHT};DS.map.resolveCollisions(sp,r,DS.state);return sp;}
function pickQueenNestSpot(q){
  const S=DS.state,al=S.players.filter(aliveP),mw=DS.map.width,mh=DS.map.height;
  const cs=S.mapId==='city'?[{x:965,y:185},{x:245,y:695},{x:610,y:135},{x:610,y:735},{x:165,y:430},{x:1055,y:430}]:[{x:110,y:110},{x:mw-110,y:110},{x:110,y:mh-110},{x:mw-110,y:mh-110}];
  let best=cs[0],bs=-1;for(const c of cs){const s=clampSafeSpot(c.x,c.y,0,18);let md=al.length?Math.min(...al.map(p=>dist2D(s,p))):dist2D(s,q);if(md>bs){bs=md;best=s;}}return best;
}
function triggerQueenPhase2(q){if(!q||q.queenPhase===2)return;q.queenPhase=2;q.enraged=true;q.nestClaimed=false;q.acidTargets=[];q.state='queen_flee';q.stateTimer=0;q.fleeStuckTimer=0;q.fleeLastX=q.x;q.fleeLastY=q.y;const s=pickQueenNestSpot(q);q.nestTargetX=s.x;q.nestTargetY=s.y;q.nestFloor=0;q.speed=Math.round(q.speed*1.45);DS.audio.play('boss',true);emitFx({k:'shock',x:q.x,y:q.y,z:q.z,f:q.floor,maxR:92,c:'#39ff14'});emitFx({k:'banner',t:'⚠ SPITTER QUEEN IS BUILDING A NEST!'});}
function establishQueenNest(q){if(q.nestClaimed)return;const S=DS.state;q.nestClaimed=true;q.state='queen_nest';q.vx=0;q.vy=0;q.nestTargetX=q.x;q.nestTargetY=q.y;q.nestFloor=q.floor;q.swarmCd=0.6;q.acidSpitCd=2;q.guardianCd=0;const n={id:S.nextId++,queenId:q.id,x:q.x,y:q.y,floor:q.floor,radius:125,age:0,seed:Math.floor(Math.random()*9999)};S.broodNests.push(n);q.nestId=n.id;DS.audio.play('enrage',true);emitFx({k:'shock',x:q.x,y:q.y,z:q.z,f:q.floor,maxR:125,c:'#39ff14'});emitFx({k:'burst',x:q.x,y:q.y,z:q.z+8,c:'#39ff14',n:22,s:70});emitFx({k:'banner',t:'☠ INFESTED EGG-CRATER TERRITORY ESTABLISHED!'});layGuardianEgg(q);}
function launchQueenFourEggBurst(q){const S=DS.state;for(let k=0;k<4;k++){const a=(k/4)*Math.PI*2+(Math.random()-0.5)*0.55,l=clampSafeSpot(q.x+Math.cos(a)*(70+Math.random()*40),q.y+Math.sin(a)*(70+Math.random()*40),q.floor,8);S.broodEggs.push({id:S.nextId++,kind:'brood',ownerId:q.id,x:q.x,y:q.y,startX:q.x,startY:q.y,tx:l.x,ty:l.y,z:q.z+16,floor:q.floor,phase:'flight',flightT:0,flightDur:0.24,timer:0.45,maxTimer:0.45,spawnCount:k===3?2:1});}DS.audio.play('Bang 2',true);emitFx({k:'shock',x:q.x,y:q.y,z:q.z,f:q.floor,maxR:52,c:'#7dff4f'});}
function layGuardianEgg(q){const S=DS.state,gen=q.guardianGen||0,s=clampSafeSpot(q.x+(Math.random()<0.5?-36:36),q.y+32,q.floor,14),id=S.nextId++;S.broodEggs.push({id,kind:'guardian',ownerId:q.id,x:s.x,y:s.y,startX:s.x,startY:s.y,tx:s.x,ty:s.y,z:s.z,floor:q.floor,phase:'hatch',flightT:0,flightDur:0,timer:3,maxTimer:3,gen});q.guardianAliveId=id;emitFx({k:'shock',x:s.x,y:s.y,z:s.z,f:q.floor,maxR:48,c:'#a8ff3e'});emitFx({k:'banner',t:'🥚 BROOD GUARDIAN EGG' + (gen>0?(' MK.' + (gen+1)):'') + ' HATCHING (3s)!'});}
function startQueenAcidSpit(q,pT,cd){const S=DS.state,bA=Math.atan2(pT.y-q.y,pT.x-q.x);q.angle=bA;const ts=[],al=S.players.filter(p=>aliveP(p)&&p.floor===q.floor),push=(tx,ty)=>{const d=Math.min(q.queenPhase===2?340:250,Math.max(48,Math.hypot(tx-q.x,ty-q.y))),a=Math.atan2(ty-q.y,tx-q.x);ts.push({x:Math.max(24,Math.min(DS.map.width-24,q.x+Math.cos(a)*d)),y:Math.max(24,Math.min(DS.map.height-24,q.y+Math.sin(a)*d)),r:44});};push(pT.x,pT.y);if(al.length>1){const alt=al.find(p=>p.id!==pT.id);if(alt)push(alt.x,alt.y);}while(ts.length<3){const sp=ts.length===1?-0.34:0.34,d=Math.min(250,Math.max(85,dist2D(pT,q)+(Math.random()-0.5)*40));ts.push({x:Math.max(24,Math.min(DS.map.width-24,q.x+Math.cos(bA+sp)*d)),y:Math.max(24,Math.min(DS.map.height-24,q.y+Math.sin(bA+sp)*d)),r:44});}q.acidTargets=ts;q.state='queen_acid_windup';q.stateTimer=0.85;q.maxStateTimer=0.85;q.acidSpitCd=cd;}
function spawnSpiderling(x,y,fl,oId=0,st=0.25){if(countActiveSpiderlings()>=MAX_ACTIVE_SPIDERLINGS||DS.state.zombies.length>=cap())return null;const S=DS.state,ws=getWaveScaleCfg(),wi=Math.max(0,S.wave-1),d=DS.DIFFICULTIES[S.difficulty]||DS.DIFFICULTIES.normal,sc=(1+wi*ws.zombieHpPerWave)*(1+(S.players.length-1)*0.35)*d.hpMult,dsc=(1+wi*ws.zombieDmgPerWave)*d.dmgMult,ssc=Math.min(1+ws.zombieSpdCap,1+wi*ws.zombieSpdPerWave)*d.spdMult,sp=clampSafeSpot(x,y,fl,4.5);const z={id:S.nextId++,type:'acid_spiderling',apex:false,_isBoss:false,ownerQueenId:oId,x:sp.x,y:sp.y,z:fl*C.FLOOR_HEIGHT,floor:fl,vx:0,vy:0,radius:4,angle:Math.random()*6.28,upperAngle:0,stridePhase:Math.random()*6,targetX:sp.x,targetY:sp.y,targetZ:fl*C.FLOOR_HEIGHT,targetAngle:0,hp:Math.max(18,Math.round(28*sc)),maxHp:Math.max(18,Math.round(28*sc)),speed:Math.round(110*ssc),damage:Math.max(6,Math.round(9*dsc)),attackRange:10,state:st>0?'recover':'chase',stateTimer:st,maxStateTimer:0.4,abilityCd:1.5,abilityPhase:0,enraged:false,buffed:false,burnTimer:0,burnTick:0,slowTimer:0,cryoDomeSlow:false,cryoVuln:false,stunTimer:0,hitFlash:0,hitSquash:0,stuckCount:0,slideSign:Math.random()<0.5?1:-1,lungeDirX:0,lungeDirY:0};S.zombies.push(z);return z;}
function spawnBroodGuardian(x,y,fl,qId,gen=0){const S=DS.state,ws=getWaveScaleCfg(),wi=Math.max(0,S.wave-1),d=DS.DIFFICULTIES[S.difficulty]||DS.DIFFICULTIES.normal,sz=1.85*Math.pow(1.15,gen),bHp=(1+wi*ws.bossHpPerWave)*(1+(S.players.length-1)*0.35)*d.hpMult*Math.pow(1.25,gen),bDmg=(1+wi*ws.bossDmgPerWave)*d.dmgMult,bSpd=Math.min(1+ws.zombieSpdCap,1+wi*ws.zombieSpdPerWave)*d.spdMult,hp=Math.round(980*bHp),sp=clampSafeSpot(x,y,fl,Math.round(12*Math.min(1.6,sz/1.85)));const z={id:S.nextId++,type:'brood_guardian',apex:gen>0,_isBoss:false,_isMiniBoss:true,ownerQueenId:qId,guardianGen:gen,customScale:sz,x:sp.x,y:sp.y,z:fl*C.FLOOR_HEIGHT,floor:fl,vx:0,vy:0,radius:Math.round(12*Math.min(1.5,sz/1.85)),angle:0,upperAngle:0,stridePhase:0,targetX:sp.x,targetY:sp.y,targetZ:fl*C.FLOOR_HEIGHT,targetAngle:0,hp,maxHp:hp,speed:Math.round((48+Math.min(12,gen*4))*bSpd),damage:Math.round((26+gen*5)*bDmg),attackRange:19,state:'chase',stateTimer:0,maxStateTimer:0.75,abilityCd:1.5,chargeCd:2.8,chargeHitIds:[],abilityPhase:0,enraged:gen>0,buffed:false,burnTimer:0,burnTick:0,slowTimer:0,cryoDomeSlow:false,cryoVuln:false,stunTimer:0,hitFlash:0,hitSquash:0,stuckCount:0,bossStuckTimer:0,bossLastX:sp.x,bossLastY:sp.y,slideSign:Math.random()<0.5?1:-1,lungeDirX:0,lungeDirY:0};S.zombies.push(z);emitFx({k:'shock',x:sp.x,y:sp.y,z:sp.z,f:fl,maxR:76,c:'#39ff14'});emitFx({k:'banner',t:'☠ GOLIATH BROOD GUARDIAN' + (gen>0?(' (+' + (gen*25) + '% HP)'):'') + ' HATCHED!'});DS.audio.play('enrage',true);return z;}

function ringSpawn(floor){
  const S=DS.state,P=S.players.filter(p=>!p.dead&&!p.reconnecting&&p.floor===floor);if(!P.length)return null;
  const hw=256+30,hh=144/C.Y_SQUASH+30,walls=DS.map.walls[floor]||[];
  for(let n=0;n<14;n++){
    const p=P[Math.floor(Math.random()*P.length)],a=Math.random()*6.283,x=p.x+Math.cos(a)*hw*1.15,y=p.y+Math.sin(a)*hh*1.15;
    if(x<24||y<24||x>DS.map.width-24||y>DS.map.height-24)continue;
    if(S.mapId==='bunker'&&(x<64||x>736||y<64||y>476))continue;
    if(!DS.map.isOnSlab(x,y,floor,S.mapId))continue;
    if(walls.some(w=>w.kind!=='bush'&&x+10>w.x&&x-10<w.x+w.w&&y+10>w.y&&y-10<w.y+w.h))continue;
    if(P.some(q=>Math.abs(x-q.x)<hw&&Math.abs(y-q.y)<hh))continue;
    if(DS.map.hasLOS(p.x,p.y,x,y,floor))return{x,y};
  }
  return null;
}

function startNextWave(){
  const S=DS.state,w=S.wave;S.waveState='active';S.zombiesToSpawn=28+Math.floor(w*5.5)+(S.players.length-1)*8;S.spawnTimer=0.4;S.surgeT=0;S.surge=0;spawnBarrels();DS.storage.saveBestWave(w,S.mapId,S.difficulty);
  let rAny=false;const b=DS.map.getSpawnBase(S.mapId);S.players.forEach((pl,i)=>{if(pl.reconnecting)return;if(pl.dead||pl.downed){rAny=true;const o=[[-22,-14],[22,-14],[-22,14],[22,14]][i%4];pl.dead=false;pl.downed=false;pl.isBeingRevived=false;pl.bleedTimer=0;pl.reviveProgress=0;pl.poisonTimer=0;pl.webSlowTimer=0;pl.grabT=0;pl.grabN=0;pl.stunT=0;pl.hp=pl.maxHp;pl.armor=pl.maxArmor;pl.x=b.x+o[0];pl.y=b.y+o[1];pl.floor=0;pl.z=0;pl.invuln=2;pl.justRespawned=true;}});
  if(rAny)emitFx({k:'burst',x:b.x,y:b.y,z:4,c:'#34c768',n:14,s:45});
  scheduleWaveMapSpawns();if(w%5===0)triggerChopperSupplyDrop();
  const bd=DS.getBossForWave(w,S.difficulty);if(bd){spawnZombie(bd.type,null,null,0,bd.apex);if(DS.Audio)DS.Audio.setMusicState('boss');emitFx({k:'banner',t:'WAVE ' + w + ' — ' + (bd.apex?'[APEX] ':'') + bd.name + '!'});}
  else{syncMusicForWave();emitFx({k:'banner',t:rAny?('WAVE ' + w + ' // SQUAD REINFORCED!'):(S.mapId==='city'&&w===11?'WAVE 11 — NIGHT RAINSTORM!':('WAVE ' + w + ' / ' + S.maxWaves + ' INCOMING'))});}
}
function spawnZombie(forced=null,ax=null,ay=null,af=0,isApex=false){
  if(forced==='fire_elite'||forced==='cryo_elite')forced='walker';
  const S=DS.state,w=S.wave,wi=Math.max(0,w-1),ws=getWaveScaleCfg(),d=DS.DIFFICULTIES[S.difficulty]||DS.DIFFICULTIES.normal;
  const cs=1+(S.players.length-1)*0.35,pts=DS.map.getZombieSpawns(S.mapId),sp=ax!==null?{x:ax,y:ay}:(!(forced&&DS.BOSS_INFO[forced])&&ringSpawn(af))||pts[Math.floor(Math.random()*pts.length)];
  let type=forced;
  if(!type){
    const r=Math.random();let a=w>=3?Math.min(0.18,0.08+(w-3)*0.012):0;
    if(r<a)type='walker';
    else if(r<(a+=w>=6?Math.min(0.08,0.02+(w-6)*0.004):0))type='spawner';
    else if(r<(a+=w>=4?Math.min(0.10,0.03+(w-4)*0.004):0))type='commander';
    else if(r<(a+=w>=3?Math.min(0.14,0.05+(w-3)*0.008):0))type='phalanx';
    else if(r<(a+=w>=4?Math.min(0.10,0.04+(w-4)*0.006):0))type='breacher';
    else if(r<(a+=w>=3?Math.min(0.12,0.05+(w-3)*0.006):0))type='leaper';
    else if(r<(a+=w>=3?Math.min(0.11,0.04+(w-3)*0.005):0))type='tank';
    else if(r<(a+=w>=3?Math.min(0.12,0.06+(w-3)*0.005):0))type='spitter';
    else if(r<(a+=w>=2?Math.min(0.22,0.12+(w-2)*0.008):0))type='runner';
    else type='walker';
    if((type==='walker'||type==='runner')&&w>=15&&Math.random()<Math.min(0.65,0.2+d.armorChance+(w-15)*0.01))type+='_kevlar';
  }
  const bD=DS.BOSS_INFO[type],isB=!!bD,isMini=type.startsWith('mini_');
  const zHpM=(1+wi*ws.zombieHpPerWave)*cs*d.hpMult,zDmgM=(1+wi*ws.zombieDmgPerWave)*d.dmgMult,zSpdM=Math.min(1+ws.zombieSpdCap,1+wi*ws.zombieSpdPerWave)*d.spdMult*(S.mapId==='city'?1.12:1);
  let hp,spd,dmg,rad,ar;
  if(bD){
    const bHpM=(1+wi*ws.bossHpPerWave)*cs*d.hpMult*(isApex?1.45:1),bDmgM=(1+wi*ws.bossDmgPerWave)*d.dmgMult*(isApex?1.2:1);
    hp=Math.round(bD.hp*bHpM);spd=bD.speed*zSpdM*(isApex?1.15:1);dmg=Math.round(bD.dmg*bDmgM);rad=type==='boss_queen'?18:bD.rad;ar=bD.ar;
  } else {
    const base=(DS.ZOMBIE_BASE_STATS&&DS.ZOMBIE_BASE_STATS[type])||{hp:62,spd:40,dmg:12,rad:6.0,ar:11};
    hp=Math.round(base.hp*zHpM);spd=(base.spd+(type==='walker'?Math.random()*6:0))*zSpdM;dmg=Math.round(base.dmg*zDmgM);rad=base.rad;ar=base.ar;
  }
  const z={
    id:S.nextId++,type,apex:!!isApex,_isBoss:isB,_isMiniBoss:isMini,_isSummoned:false,
    x:sp.x+(Math.random()-0.5)*18,y:sp.y+(Math.random()-0.5)*18,z:af*C.FLOOR_HEIGHT,floor:af,
    vx:0,vy:0,radius:rad,angle:0,upperAngle:0,stridePhase:Math.random()*6,targetX:sp.x,targetY:sp.y,targetZ:af*C.FLOOR_HEIGHT,targetAngle:0,
    hp,maxHp:hp,speed:spd,damage:dmg,attackRange:ar,state:'chase',stateTimer:0,maxStateTimer:0.9,abilityCd:2.2+Math.random()*1.4,abilityPhase:0,
    enraged:false,buffed:false,burnTimer:0,burnDmg:10,burnTick:0,slowTimer:0,cryoDomeSlow:false,cryoVuln:false,stunTimer:0,
    hitFlash:0,hitSquash:0,stuckCount:0,bossStuckTimer:0,bossLastX:sp.x,bossLastY:sp.y,slideSign:Math.random()<0.5?1:-1,lungeDirX:0,lungeDirY:0
  };
  if(type==='boss_queen'){z.queenPhase=1;z.nestClaimed=false;z.nestTargetX=z.x;z.nestTargetY=z.y;z.nestFloor=0;z.nestId=0;z.eggBurstCd=5.5;z.acidSpitCd=3.2;z.retreatCd=1.5;z.swarmCd=2.5;z.guardianCd=0;z.guardianGen=0;z.guardianAliveId=0;z.acidTargets=[];}
  S.zombies.push(z);
  return z;
}
function spawnSquadFormation(){
  const S=DS.state,ps=DS.map.getZombieSpawns(S.mapId),a=ps[Math.floor(Math.random()*ps.length)],b=ps[(ps.indexOf(a)+3)%ps.length],r=Math.random();
  if(r<0.28&&S.zombiesToSpawn>=4){spawnZombie('phalanx',a.x-10,a.y,0);spawnZombie('phalanx',a.x+10,a.y,0);spawnZombie('spitter',a.x-12,a.y+16,0);spawnZombie('spitter',a.x+12,a.y+16,0);S.zombiesToSpawn-=4;}
  else if(r<0.56&&S.zombiesToSpawn>=4){spawnZombie('leaper',a.x,a.y,0);spawnZombie('runner',a.x+12,a.y,0);spawnZombie('leaper',b.x,b.y,0);spawnZombie('runner',b.x-12,b.y,0);S.zombiesToSpawn-=4;}
  else if(S.wave>=3&&r<0.78&&S.zombiesToSpawn>=4){spawnZombie(S.wave>=15?'walker_kevlar':'walker',a.x-12,a.y,0);spawnZombie('spitter',a.x+12,a.y,0);spawnZombie('runner',a.x,a.y+14,0);spawnZombie('walker',a.x,a.y-14,0);S.zombiesToSpawn-=4;}
  else if(S.zombiesToSpawn>=4){spawnZombie('commander',a.x,a.y,0);spawnZombie(S.wave>=15?'walker_kevlar':'walker',a.x-14,a.y+10,0);spawnZombie(S.wave>=15?'runner_kevlar':'runner',a.x+14,a.y+10,0);spawnZombie('breacher',a.x,a.y-14,0);S.zombiesToSpawn-=4;}
  else{spawnZombie();S.zombiesToSpawn--;}
}
function checkKillStreak(att){if(!att||!DS.KILL_STREAKS)return;att.streakTimer=4;att.streakCount=(att.streakCount||0)+1;for(const t of DS.KILL_STREAKS)if(att.streakCount>=t.count&&(att.streakTierAwarded||0)<t.tier){att.streakTierAwarded=t.tier;awardLiveMeta(t.bonusCr,0);emitFx({k:'streak',name:t.name,bonusCr:t.bonusCr,color:t.color,tier:t.tier});break;}}
function flank(z,dx,dy,dtt){
  if(z._isBoss||z._isMiniBoss)return[dx,dy];
  const all=DS.state.zombies;
  if(all.length<=6)return[dx*1.25,dy*1.25];
  if(z.type==='tank'||z.type==='phalanx')return[dx,dy];
  if(z.type==='spitter'){
    if(dtt<=48)return[dx,dy];
    const tx=z.x+dx*dtt,ty=z.y+dy*dtt;let ax=0,ay=0,blk=false;
    for(const o of all){if(o===z||o.floor!==z.floor)continue;const ox=o.x-z.x,oy=o.y-z.y,d=Math.hypot(ox,oy)||1;if(o.type==='spitter'){if(d<50){const s=(ox*-dy+oy*dx)>0?-1:1,w=(50-d)/50;ax+=-dy*s*w;ay+=dx*s*w;}}else{const al=ox*dx+oy*dy;if(al>0&&al<Math.min(34,Math.hypot(tx-z.x,ty-z.y))&&Math.abs(ox*-dy+oy*dx)<o.radius)blk=true;}}
    if(dtt>123)return[dx+ax*0.8,dy+ay*0.8];
    z.angle=Math.atan2(dy,dx);
    if(blk){const s=z.id%2?1:-1;ax+=-dy*s*0.7;ay+=dx*s*0.7;}
    return[ax,ay];
  }
  const a=(z.id%2?1:-1)*(35+(z.id*17)%41)*Math.PI/180*Math.max(0,Math.min(1,(dtt-24)/60)),c=Math.cos(a),n=Math.sin(a);
  return[dx*c-dy*n,dx*n+dy*c];
}
let TK=0;
/* 48px spatial hash. Cell arrays are reused so nothing is allocated per tick */
const grid=new Map();
function buildGrid(){
  for(const c of grid.values())c.length=0;
  for(const z of DS.state.zombies){const k=z.floor*1000000+(z.y/48|0)*1000+(z.x/48|0);let c=grid.get(k);if(!c)grid.set(k,c=[]);c.push(z);}
}
function separate(z){
  const cx=z.x/48|0,cy=z.y/48|0;let checked=0;
  for(let gy=cy-1;gy<=cy+1;gy++)for(let gx=cx-1;gx<=cx+1;gx++){const c=grid.get(z.floor*1000000+gy*1000+gx);if(!c)continue;
    for(let j=0;j<c.length;j++){const o=c[j];if(o===z)continue;const sx=z.x-o.x,sy=z.y-o.y,md=z.radius+o.radius+1.5,d2=sx*sx+sy*sy;
      if(d2>0.01&&d2<md*md){const d=Math.sqrt(d2),p=(md-d)*1.1;z.vx+=(sx/d)*p;z.vy+=(sy/d)*p;o.vx-=(sx/d)*p;o.vy-=(sy/d)*p;}
      if(++checked>=6)return;}}
}
/* Off every survivor's screen: full AI every 4th tick, plain drift in between */
function dozing(z){
  if(z._isBoss||z._isMiniBoss||String(z.state)!=='chase'||(z.id+TK)%4===0)return false;
  for(const p of DS.state.players)if(!p.dead&&Math.abs(p.x-z.x)<300&&Math.abs(p.y-z.y)<144/C.Y_SQUASH+44)return false;
  z.x+=z.vx*C.DT;z.y+=z.vy*C.DT;return true;
}
function lanes(z,dx,dy,dtt){if(!z.ln||(z.id+TK)%3===0){const[ox,oy]=flank(z,dx,dy,dtt);z.ln=[ox*dx+oy*dy,oy*dx-ox*dy];}return[z.ln[0]*dx-z.ln[1]*dy,z.ln[0]*dy+z.ln[1]*dx];}
const grip=p=>p.stunT>0?0:p.grabT>0?Math.max(0.46,1-0.18*p.grabN):1;
const bossSkillDmgMult=()=>{const ws=getWaveScaleCfg(),d=DS.DIFFICULTIES[DS.state.difficulty]||DS.DIFFICULTIES.normal;return(1+Math.max(0,DS.state.wave-1)*ws.bossDmgPerWave)*d.dmgMult;};
function deathFx(z,dmg,kx,ky,isExp,att,meta){
  if(z._isBoss||z._isMiniBoss||z.type==='brood_guardian'||z.type==='acid_spiderling')return;
  const ek=(meta&&meta.effectKind)||'',dt=(meta&&meta.dmgType)||'physical',isSg=!!(meta&&meta.isShotgun);
  const isElec=ek==='tesla'||ek==='emp'||ek==='chain',isFire=z.burnTimer>0||dt==='fire'||ek==='flame'||ek==='thermal';
  const heavy=isExp||isSg||/rocket|rpg|grenade|missile/.test(ek)||ek==='sniper'||ek==='rail'||ek==='gauss'||dmg>=70;
  const m=isElec?2:isFire?1:heavy?3:0,ang=(kx||ky)?Math.atan2(ky,kx):att?Math.atan2(z.y-att.y,z.x-att.x):z.angle+Math.PI;
  emitFx({k:'die',x:Math.round(z.x),y:Math.round(z.y),z:Math.round(z.z),f:z.floor,t:z.type,el:z.type,a:z.angle,g:ang,v:isExp?130:heavy?95:45,m,id:z.id});
}
function applyGunElements(z, baseDmg, elemMap, nativeDmgType, att, hAng, hg, activeAp) {
  if (!elemMap || z.hp <= 0) return;
  const S = DS.state, cards = DS.SURVIVOR_CARD_MAP || {};
  for (const [eid, rkRaw] of Object.entries(elemMap)) {
    const r = Number(rkRaw) || 0;
    if (r <= 0 || z.hp <= 0) continue;
    const def = cards[eid];
    if (!def || def.tier !== 'element') continue;
    const pct = (def.vals[Math.min(def.vals.length - 1, r - 1)] || 0) / 100;
    const eType = def.elemType;
    if (eType === 'physical') {
      z.stunTimer = Math.max(z.stunTimer || 0, 0.10 + r * 0.03);
      damageZombie(z, Math.max(1, baseDmg * pct), 0, 0, activeAp >= 0.85, false, att, hAng, false, hg, { dmgType:'physical', ap:activeAp, effectKind:'elem_phys', isElemSplit:true });
    } else if (eType === 'fire') {
      if (nativeDmgType === 'fire') {
        z.burnDmg = Math.max(z.burnDmg || 10, 10 + r * 5);
        z.burnTimer = Math.max(z.burnTimer || 0, 3.5 + r * 0.8);
      } else {
        z.burnDmg = Math.max(z.burnDmg || 10, 8 + r * 3);
        z.burnTimer = Math.max(z.burnTimer || 0, 2.5 + r * 0.4);
        damageZombie(z, Math.max(1, baseDmg * pct), 0, 0, false, false, att, hAng, false, hg, { dmgType:'fire', ap:activeAp, effectKind:'flame', isElemSplit:true });
      }
    } else if (eType === 'ice') {
      z.slowTimer = Math.max(z.slowTimer || 0, 2.2 + r * 0.5);
      z._cryoShatterOnKill = Math.max(z._cryoShatterOnKill || 0, r);
      damageZombie(z, Math.max(1, baseDmg * pct), 0, 0, false, false, att, hAng, false, hg, { dmgType:'ice', ap:activeAp, effectKind:'cryo', isElemSplit:true });
    } else if (eType === 'energy') {
      const apB = (def.apVals ? def.apVals[Math.min(def.apVals.length - 1, r - 1)] : 10) / 100;
      const chains = def.chainVals ? def.chainVals[Math.min(def.chainVals.length - 1, r - 1)] : 1;
      const eAp = Math.min(1, activeAp + apB);
      damageZombie(z, Math.max(1, baseDmg * pct), 0, 0, eAp >= 0.85, false, att, hAng, true, hg, { dmgType:'energy', ap:eAp, effectKind:'chain', isElemSplit:true });
      let ch = 0;
      for (const oz of S.zombies) {
        if (oz.id !== z.id && oz.floor === z.floor && oz.hp > 0 && dist2D(oz, z) <= 72) {
          emitFx({ k:'beam', x1:z.x, y1:z.y, z1:z.z + 10, x2:oz.x, y2:oz.y, z2:oz.z + 10, c:'#66f0ff' });
          damageZombie(oz, Math.max(1, baseDmg * pct * 0.6), 0, 0, true, false, att, null, true, false, { dmgType:'energy', ap:eAp, effectKind:'chain', isElemSplit:true });
          if (++ch >= chains) break;
        }
      }
    } else if (eType === 'chemical') {
      z._acidOnKill = true;
      damageZombie(z, Math.max(1, baseDmg * pct), 0, 0, false, false, att, hAng, false, hg, { dmgType:'chemical', ap:Math.min(1, activeAp + 0.25), effectKind:'acid_spray', isElemSplit:true });
    }
  }
}
function damageZombie(z,dmg,kx,ky,isAP=false,isExp=false,att=null,hAng=null,byp=false,hg=false,hitMeta=null){
  const isB=z.type.startsWith('boss_')||z.type.startsWith('mini_'),isG=z.type==='brood_guardian',meta=hitMeta||{},type=meta.dmgType||'physical',ap=Math.max(0,Math.min(1,Number(meta.ap??(isAP?1:0))));let m=1;
  if(z.cryoVuln)m*=1.25;if(hg)m*=1.2;if(z.buffed&&z.type!=='commander')m*=0.75;
  const armored=z.type==='tank'||z.type==='phalanx'||z.type==='walker_kevlar'||z.type==='runner_kevlar'||z.type==='mini_juggernaut'||z.type==='boss_brute'||z.type==='boss_overlord'||z.type==='boss_goliath';
  const bioAcid=z.type==='boss_queen'||z.type==='acid_spiderling'||z.type==='mini_weaver';
  if(type==='physical'&&armored)m*=1-0.40*(1-ap);
  if(type==='fire'&&bioAcid)m*=1.35;
  if(type==='ice'){if((z.slowTimer||0)>0)m*=1.35;z.slowTimer=Math.max(z.slowTimer||0,2.2);}
  if(type==='energy'&&armored)m*=1.25;
  if(type==='chemical'){if(bioAcid)m*=0.35;else if(armored)m*=1.40;}
  let blk=false;
  if(!byp&&!isExp&&hAng!==null){const dot=-(Math.cos(hAng)*Math.cos(z.upperAngle)+Math.sin(hAng)*Math.sin(z.upperAngle));if(z.type==='boss_goliath'&&dot>0.707&&type!=='energy'&&ap<0.85){m*=0.55;blk=true;}else if(z.type==='phalanx'&&dot>Math.cos(55*Math.PI/180)&&type!=='energy'&&ap<0.85){m*=0.25;blk=true;}}
  if((isB||isG)&&isExp&&!byp)m*=0.5;
  const rs=DS.resistOf(z,DS.state.wave)[type]||0,eff=Math.max(0,rs-ap);m*=1-eff;
  const fD=Math.max(1,dmg*m);z.hp-=fD;z.hitFlash=0.085;z.hitSquash=1;DS.state.stats.damageDealt+=Math.round(fD);if(att)att.damageDealt+=Math.round(fD);
  if(z.type==='boss_queen'&&z.queenPhase!==2&&z.hp>0&&z.hp<=z.maxHp*0.25)triggerQueenPhase2(z);
  else if(isB&&!z.enraged&&z.hp>0&&z.hp<=z.maxHp*0.5){z.enraged=true;if(z.type==='boss_brute')emitFx({k:'roar'});z.speed=Math.round(z.speed*1.35);z.abilityCd=0.6;DS.audio.play('enrage',true);emitFx({k:'shock',x:z.x,y:z.y,z:z.z,f:z.floor,maxR:78,c:'#ff3838'});emitFx({k:'banner',t:'⚠ ' + (z.apex?'[APEX] ':'') + (DS.BOSS_INFO[z.type]?DS.BOSS_INFO[z.type].name:'BOSS') + ' ENRAGED!'});if(z.type!=='boss_queen'&&DS.state.zombies.length<cap()-2){const s1=spawnZombie('runner',z.x-14,z.y+8,z.floor);if(s1)s1._isSummoned=true;const s2=spawnZombie('runner',z.x+14,z.y+8,z.floor);if(s2)s2._isSummoned=true;}}
  const kbR=isB?0.08:isG?0.14:(z.type==='tank'||z.type==='phalanx')?0.3:1;z.vx+=kx*kbR;z.vy+=ky*kbR;
  const isAc=z.type==='spitter'||z.type==='spawner'||z.type==='boss_queen'||z.type==='acid_spiderling'||isG;
  if(blk||isAc)emitFx({k:'burst',x:z.x,y:z.y,z:z.z,c:blk?'#38d2ff':'#39ff14',n:blk?5:3,s:blk?52:36});
  const dmgCol=blk?'#38d2ff':eff>0?'#94a3b8':meta.isElemSplit?(DS.RESIST_COLORS[type]||'#fff'):(hg?'#ffd447':isAP?'#48e5ff':'#fff');
  emitFx({k:'dmg',x:z.x,y:z.y,z:z.z,t:blk?('SHIELD ' + Math.round(fD)):String(Math.round(fD)),c:dmgCol});DS.audio.play('hit',true);
  if(z.hp<=0&&!z._deadProcessed){
    z._deadProcessed=true;
    if(DS.fx.char)delete DS.fx.char[z.id];
    deathFx(z,fD,kx,ky,isExp,att,meta);DS.state.stats.kills++;
    const S=DS.state;
    // On-kill elemental effects (Cryo Shatter Nova, Corrosive Acid Pool)
    if(z._cryoShatterOnKill>0){
      const cr=46;emitFx({k:'shock',x:z.x,y:z.y,z:z.z,f:z.floor,maxR:cr,c:'#9ef5ff'});emitFx({k:'impact',mode:'ice',x:z.x,y:z.y,z:z.z+4,f:z.floor});
      for(const oz of S.zombies)if(oz.id!==z.id&&oz.floor===z.floor&&oz.hp>0&&dist2D(oz,z)<=cr){oz.slowTimer=Math.max(oz.slowTimer||0,2.5);damageZombie(oz,18+z._cryoShatterOnKill*8,0,0,false,false,att,null,false,false,{dmgType:'ice',ap:0.1,isElemSplit:true});}
    }
    if(z._acidOnKill&&S.acidPools.length<26)spawnAcidPool(z.x,z.y,z.floor,24,3.8,false,true);
    // Shrapnel burst on kill card
    if(att&&!meta.isShrapnel&&getCardRank(att,'shrapnel')>0){
      const sc=getCardVal(att,'shrapnel');
      for(let k=0;k<sc;k++){const sa=(k/sc)*Math.PI*2+(Math.random()-0.5)*0.25;S.bullets.push({id:S.nextId++,ownerId:att.id,kind:'bullet',isShrapnel:true,tier:0,x:z.x,y:z.y,z:z.z+8,prevX:z.x,prevY:z.y,prevZ:z.z+8,wz:z.z+8,prevWz:z.z+8,startFloor:z.floor,floor:z.floor,onStreet:z.floor===0,vx:Math.cos(sa)*280,vy:Math.sin(sa)*280,vz:0,dmg:22+getCardRank(att,'shrapnel')*6,color:'#ffd447',pierce:1,ap:0.15,dmgType:'physical',kb:16,wallBounces:0,chainBounces:0,life:0.35,maxLife:0.35,hitIds:[z.id]});}
    }
    if(isG){const oQ=S.zombies.find(oz=>oz.id===z.ownerQueenId&&oz.type==='boss_queen'&&oz.hp>0);if(oQ){oQ.guardianAliveId=0;oQ.guardianGen=(oQ.guardianGen||0)+1;oQ.guardianCd=18;emitFx({k:'banner',t:'☠ BROOD GUARDIAN DOWN — NEXT EGG IN 18s!'});}awardLiveMeta(35,110);}
    else if(isB){S.stats.bossesKilled=(S.stats.bossesKilled||0)+1;const tr=z.type.startsWith('boss_');awardLiveMeta(tr?90:45,tr?320:140);if(z.type==='boss_queen'){S.broodNests=S.broodNests.filter(n=>n.queenId!==z.id);S.broodEggs=S.broodEggs.filter(e=>e.ownerId!==z.id);}if(!S.zombies.some(oz=>oz.id!==z.id&&oz._isBoss&&oz.hp>0)){emitFx({k:'boss_slain'});emitFx({k:'banner',t:z.type==='boss_queen'?'★ SPITTER QUEEN SLAIN — NEST CLEARED!':('★ ' + (DS.BOSS_INFO[z.type]?DS.BOSS_INFO[z.type].name:'BOSS') + ' SLAIN!')});setTimeout(syncMusicForWave,900);}}
    else awardLiveMeta(0,z.type==='acid_spiderling'?4:6);
    if(att){att.kills++;att.combo=Math.min(10,(att.combo||0)+1);att.comboTimer=3.5;checkKillStreak(att);if(att.skillBonus&&att.skillBonus.momMaxStacks>0){att.momentumStacks=Math.min(att.skillBonus.momMaxStacks,(att.momentumStacks||0)+1);att.momentumTimer=6;}const leechAmt=((att.draftPerks&&att.draftPerks.leech)||0)+getCardVal(att,'leech_plating');if(leechAmt>0)att.armor=Math.min(att.maxArmor,att.armor+leechAmt);const held=DS.WEAPONS[(getActiveSlot(att)||{}).key];if(held&&held.medicKillArmor)att.armor=Math.min(att.maxArmor,att.armor+held.medicKillArmor);if(held&&held.killChain){att.killChainStacks=Math.min(3,(att.killChainStacks||0)+1);att.killChainTimer=2.5;}}
    const burstCol=isAc?'#39ff14':'#8e2428';
    emitFx({k:'burst',x:z.x,y:z.y,z:z.z,c:burstCol,n:(isB||isG)?22:z.type==='acid_spiderling'?6:8,s:58});
    if(z.type==='breacher'){emitFx({k:'explosion',x:z.x,y:z.y,z:z.z,f:z.floor,maxR:48,shk:3});for(const zo of S.zombies)if(zo.id!==z.id&&zo.floor===z.floor&&zo.hp>0&&dist2D(zo,z)<=48){zo.hp-=75;zo.hitFlash=0.1;}for(const pl of S.players)if(aliveP(pl)&&pl.floor===z.floor&&dist2D(pl,z)<=46)damagePlayer(pl,24,z.x,z.y);}
    // Instant kill Points (PTS) awarded directly to all active players (no ground coins)
    const pr=DS.POINT_RULES||{normalValue:10,heavyValue:40,bossValue:200};
    const isHeavyPts=isG||z.type==='tank'||z.type==='phalanx'||z.type==='commander'||z.type==='spawner';
    const basePts=isB?pr.bossValue:isHeavyPts?pr.heavyValue:pr.normalValue;
    const lp=byId(S.players,DS.net.localPlayerId)||S.players[0];
    const pts=Math.round(basePts*(((att&&att.bountyMult)||(lp&&lp.bountyMult))||1));
    for(const pl of S.players)if(!pl.reconnecting)pl.coins=(pl.coins||0)+pts;
    if(lp)spawnDmgNum(lp.x,lp.y,lp.z+12,'+' + pts + ' PTS','#ffd447');
    // Exploit-proof shared squad draft progress bar (main wave enemies & bosses only)
    const isMainKill=!z.ownerQueenId&&z.type!=='acid_spiderling'&&z.type!=='brood_guardian'&&!z._isSummoned;
    if(isMainKill){
      S.draftKills=(S.draftKills||0)+1;
      const needed=S.draftKillsNeeded||25;
      if((isB&&!z._isMiniBoss)||S.draftKills>=needed){
        S.draftKills=0;S.draftKillsNeeded=Math.min(90,needed+8);
        triggerSquadDraft();
      }
    }
  }
}
function damageTurret(t,dmg){if(!t||t.hp<=0)return;t.hitFlash=0.12;t.lastHitTime=DS.state.time;if(t.armor>0){const a=Math.min(t.armor,dmg*0.7);t.armor=Math.max(0,t.armor-a);t.hp-=(dmg-a);}else t.hp-=dmg;}
function damagePlayer(p,dmg,sx,sy,silent=false,kb=55){if(!aliveP(p)||(!silent&&p.invuln>0))return;p.hitFlash=silent?0.08:0.14;if(!silent)p.invuln=0.25;if(p.armor>0){const a=Math.min(p.armor,dmg*0.6);p.armor=Math.max(0,p.armor-a);p.hp=Math.max(0,p.hp-(dmg-a));}else p.hp=Math.max(0,p.hp-dmg);if(!silent){const a=Math.atan2(p.y-sy,p.x-sx);p.vx+=Math.cos(a)*kb;p.vy+=Math.sin(a)*kb;DS.audio.play('hurt',true);}if(p.hp<=0){if(DS.state.players.length>1){p.downed=true;p.bleedTimer=30;p.reviveProgress=0;p.isBeingRevived=false;emitFx({k:'banner',t:p.name + ' IS DOWN! REVIVE (30s)'});}else{p.dead=true;endMatch(false);}}}
function findAimTarget(p,mR=230){let b=null,bd=mR;for(const z of DS.state.zombies){if(z.floor!==p.floor||z.hp<=0)continue;const d=dist2D(z,p);if(d<bd&&DS.map.hasLOS(p.x,p.y,z.x,z.y,p.floor)){bd=d;b=z;}}if(b)return{target:b,targetZ:p.z+8};if(DS.state.mapId==='city'&&p.floor>0){bd=mR;for(const z of DS.state.zombies){if(z.floor>=p.floor||z.hp<=0)continue;const d=dist2D(z,p);if(d<bd){bd=d;b=z;}}if(b)return{target:b,targetZ:b.z+6};}bd=mR;for(const z of DS.state.zombies){if(z.floor!==p.floor||z.hp<=0)continue;const d=dist2D(z,p);if(d<bd){bd=d;b=z;}}return b?{target:b,targetZ:p.z+8}:null;}
function hasTargetInCone(p,ang,mR=225){for(const z of DS.state.zombies){if(z.hp<=0)continue;if(z.floor!==p.floor&&!(DS.state.mapId==='city'&&p.floor>z.floor))continue;if(dist2D(z,p)>mR)continue;if(Math.abs(((Math.atan2(z.y-p.y,z.x-p.x)-ang+Math.PI*3)%(Math.PI*2))-Math.PI)<0.3&&DS.map.hasLOS(p.x,p.y,z.x,z.y,p.floor))return true;}return false;}
function fireActiveWeapon(p,aim){
  const sl=getActiveSlot(p),eff=getSlotEff(p,sl);if(!sl||!eff)return;
  const wep=eff.base,dp=p.draftPerks||{},sb=p.skillBonus,od=p.overdriveTimer>0,spin=wep.spinUp?Math.min(1,(p.minigunSpin||0)/wep.spinUp):0;
  let dmg=eff.damage*(p.classId==='recon'&&p.buffTimer>0?1.45:1)*(1+(dp.choke||0)/100)*(1+getCardVal(p,'damage')/100);
  if(wep.spinUp)dmg*=1+(wep.spinDamage-1)*spin;
  const isAP=(p.classId==='heavy'&&p.buffTimer>0)||(p.classId==='recon'&&p.buffTimer>0)||dp.pierce>0||getCardRank(p,'ap_core')>0||wep.kind==='sniper'||wep.kind==='rail';
  const tC=od?'#d96bff':eff.tier>0?eff.tracer:(isAP?'#48c9ff':wep.color);
  const activeAp=Math.min(1,(wep.spinUp?Math.min(1,eff.ap+0.60*spin):eff.ap)+getCardVal(p,'ap_core')/100);
  if(!od)sl.ammo-=wep.volley||1;
  const ramp=wep.targetRamp&&p.targetLockId===p.lastTargetHitId?Math.min(5,p.targetLockStacks||0):0;
  if(wep.targetRamp)dmg*=1+ramp*wep.targetRamp;
  let fireRate=eff.fireRate;
  if(wep.spinUp)fireRate*=1-spin*0.444444;
  if(wep.minFireRate)fireRate=Math.max(wep.minFireRate,fireRate);
  if(wep.killChain&&p.killChainTimer>0)fireRate/=1+0.25*Math.min(3,p.killChainStacks||0);
  p.fireTimer=fireRate/(((sb&&p.momentumStacks>0)?(1+p.momentumStacks*sb.momPerKill):1)*(od?1.4:1));
  p.recoilKick=Math.min(6.5,(wep.kind==='sniper'||wep.kind==='rocket'||wep.svg==='shotgun')?5.8:3.2);DS.state.stats.shotsFired++;p.shotsFired=(p.shotsFired||0)+1;
  const pistolStaggerShot=wep.key==='pistol_assault'&&((p.pistolAssaultShots=(p.pistolAssaultShots||0)+1)%4===0);
  const expEvery=getCardRank(p,'explosive_rounds')>0?getCardVal(p,'explosive_rounds'):0;
  const explosiveShot=expEvery>0&&((p.explosiveShotCount=(p.explosiveShotCount||0)+1)%expEvery===0);
  const mx=p.x+Math.cos(p.upperAngle)*15,my=p.y+Math.sin(p.upperAngle)*15,mz=(p.wz===undefined?p.z:p.wz)+11.5;
  let vz=0;if(DS.state.mapId==='city'&&p.floor>0&&aim&&aim.targetZ<p.z)vz=(aim.targetZ-mz)/(Math.max(24,Math.hypot((aim.tx||mx)-mx,(aim.ty||my)-my))/wep.speed);
  const pierce=(wep.pierce||1)+(wep.spinPierce?Math.floor(spin*wep.spinPierce):0)+(dp.pierce||0)+getCardVal(p,'pierce');
  const elemMap=sl.elements?{...sl.elements}:null;
  if(wep.kind==='rail'){
    const len=310,dx=Math.cos(p.upperAngle),dy=Math.sin(p.upperAngle);let ex=mx+dx*len,ey=my+dy*len,ez=Math.max(5,mz+(vz<0?(vz/wep.speed)*len:0)),cf=p.floor;const hits=[];
    for(let d=6;d<=len;d+=6){const sx=mx+dx*d,sy=my+dy*d,sz=Math.max(5,mz+(vz<0?(vz/wep.speed)*d:0));if(DS.state.mapId==='city'&&cf>0&&!DS.map.isOnSlab(sx,sy,cf,'city')&&(vz<0||sz<=14))cf=Math.max(0,cf-1);if((DS.map.walls[cf]||[]).some(w=>!DS.map.isPassThroughWall(w.kind)&&sx>=w.x&&sx<=w.x+w.w&&sy>=w.y&&sy<=w.y+w.h)){ex=sx;ey=sy;ez=sz;emitFx({k:'burst',x:sx,y:sy,z:sz,c:tC,n:5,s:40});break;}for(const emp of DS.state.empTransformers)if(emp.floor===cf&&emp.cooldown<=0&&Math.hypot(sx-emp.x,sy-emp.y)<12)triggerEmpTransformer(emp,p);for(const br of DS.state.barrels)if(!br.exploded&&!br.dead&&br.floor===cf&&Math.hypot(sx-br.x,sy-br.y)<8){br.exploded=true;br.dead=true;detonateExplosion(br.x,br.y,br.z,br.floor,64,150,true,p,null,dp.cluster||0);}for(const z of DS.state.zombies)if(z.floor===cf&&z.hp>0&&!hits.includes(z.id)&&Math.hypot(sx-z.x,sy-z.y)<=z.radius+4){hits.push(z.id);damageZombie(z,dmg,dx*wep.knockback,dy*wep.knockback,true,false,p,p.upperAngle,true,p.floor>z.floor,{dmgType:wep.dmgType,ap:activeAp,effectKind:'rail'});applyGunElements(z,dmg,elemMap,wep.dmgType,p,p.upperAngle,p.floor>z.floor,activeAp);if(explosiveShot)detonateExplosion(sx,sy,sz,cf,45,dmg*0.65,false,p,null,0,0,false,'physical',activeAp);if(dp.incendiary>0)z.burnTimer=Math.max(z.burnTimer,3.5);}}
    emitFx({k:'beam',x1:mx,y1:my,z1:mz,x2:ex,y2:ey,z2:ez,c:tC});if(wep.key!=='pistol_recon'&&wep.key!=='crossbow')DS.audio.play(wep.sfx,true);
  }else{
    const baseCount=wep.volley||wep.pellets||1;
    const extraMulti=getCardVal(p,'multishot');
    const count=baseCount+extraMulti;
    const spread=(p.classId==='recon'&&p.buffTimer>0?wep.spread*0.35:wep.spread)*(dp.choke>0?0.65:1);
    const wallB=(dp.ricochet||0)+getCardVal(p,'wall_ricochet');
    const chainB=getCardVal(p,'chain_bounce');
    for(let i=0;i<count;i++){
      const fan=wep.cone?((i-(count-1)/2)*wep.coneAngle/Math.max(1,count-1)+(Math.random()-0.5)*0.16):(extraMulti>0&&baseCount===1?((i-(count-1)/2)*0.08+(Math.random()-0.5)*spread):(Math.random()-0.5)*spread);
      const a=p.upperAngle+fan,life=wep.cone?0.62:1.25,delay=wep.volley?i*(wep.volleyGap||0):0;
      DS.state.bullets.push({id:DS.state.nextId++,ownerId:p.id,kind:wep.kind,sg:count>1&&!wep.cone,tier:eff.tier,x:mx,y:my,z:mz,prevX:mx,prevY:my,prevZ:mz,wz:mz,prevWz:mz,startFloor:p.floor,floor:p.floor,onStreet:p.floor===0,vx:Math.cos(a)*wep.speed,vy:Math.sin(a)*wep.speed,vz,dmg,color:tC,pierce,weaponKey:wep.key,pistolStagger:pistolStaggerShot,explosiveShot:explosiveShot&&i===0,ap:activeAp,dmgType:wep.dmgType||'physical',nativeDmgType:wep.dmgType||'physical',elemMap,kb:wep.knockback,wallBounces:wallB,chainBounces:chainB,chainExtra:dp.chain||0,burnExtra:dp.incendiary||0,clusterExtra:dp.cluster||0,life,maxLife:life,delay,blastRadius:wep.blastRadius||0,stickyBonus:wep.kind==='xbolt'?0.35:0,cone:!!wep.cone,coneRadius:wep.cone?6:0,targetRamp:wep.targetRamp||0,hitIds:[]});
    }
    if(p.id===DS.net.localPlayerId&&!wep.cone)spawnCasing(p.x,p.y,p.z,p.floor,p.upperAngle,wep.casing||'#d9b45b',wep.svg==='shotgun'?'shell':wep.kind==='plasma'?'energy':'brass');if(wep.key!=='pistol_recon'&&wep.key!=='crossbow')DS.audio.play(wep.sfx,true);
  }
  emitFx({k:'flash',x:mx,y:my,z:mz,wz:mz,f:p.floor,c:tC,a:p.upperAngle});if(!od&&sl.ammo===0)triggerReload(p);
}
function stepGuestClient(){
  const S=DS.state,DT=C.DT;S.time+=DT;const p=byId(S.players,DS.net.localPlayerId);
  for(const pl of S.players){if(pl.stunT>0)pl.stunT=Math.max(0,pl.stunT-DT);if(pl.grabT>0){pl.grabT=Math.max(0,pl.grabT-DT);if(pl.grabT<=0)pl.grabN=0;}}
  if(p&&p.isDrafting){p.vx=0;p.vy=0;p.draftTimer=Math.max(0,(p.draftTimer||0)-DT);if(DS.ui&&DS.ui.updateDraftTimer)DS.ui.updateDraftTimer(p.draftTimer);}
  else if(p&&aliveP(p)){const cls=DS.CLASSES[p.classId]||DS.CLASSES.assault,lb=DS.computeLabBonuses?DS.computeLabBonuses(DS.storage.getLab()):{speedMult:1},pin=DS.ui.getLocalInput(p),aw=DS.WEAPONS[(getActiveSlot(p)||{}).key],spd=(p.speed||cls.speed*lb.speedMult)*grip(p)*(aw&&aw.spinUp?1-0.35*Math.min(1,(p.minigunSpin||0)/aw.spinUp):aw&&aw.moveMult||1)*(p.overdriveTimer>0?1.25:1)*(p.classId==='recon'&&p.buffTimer>0?1.25:1)*((p.poisonTimer||0)>0?0.85:1)*((p.webSlowTimer||0)>0?0.7:1);if(p.dashTimer>0){p.dashTimer=Math.max(0,p.dashTimer-DT);const ds=(C.DASH_SPEED||310)*DT;for(let s=0;s<3;s++){p.x+=(p.dashDirX*ds)/3;p.y+=(p.dashDirY*ds)/3;DS.map.resolveCollisions(p,5.5,S);}if(Math.random()<0.65)spawnDashTrail(p);}else{p.vx=p.vx*0.72+pin.mx*spd*0.28;p.vy=p.vy*0.72+pin.my*spd*0.28;p.x+=p.vx*DT;p.y+=p.vy*DT;DS.map.resolveCollisions(p,5.5,S);}if(aw&&aw.spinUp&&pin.firing)p.minigunSpin=Math.min(aw.spinUp,(p.minigunSpin||0)+DT);else p.minigunSpin=Math.max(0,(p.minigunSpin||0)-DT*1.8);if(p.killChainTimer>0)p.killChainTimer=Math.max(0,p.killChainTimer-DT);if(p.dashCd>0)p.dashCd=Math.max(0,p.dashCd-DT);if(p.gadgetCd>0)p.gadgetCd=Math.max(0,p.gadgetCd-DT);p.recoilKick=Math.max(0,(p.recoilKick||0)-DT*26);p.squashX=(p.squashX||1)+(1-(p.squashX||1))*0.22;p.squashY=(p.squashY||1)+(1-(p.squashY||1))*0.22;const sp=Math.hypot(p.vx,p.vy);if(sp>8){p.legsAngle=lerpAngle(p.legsAngle,Math.atan2(p.vy,p.vx),0.36);p.stridePhase+=(sp/55)*0.25;}else{p.legsAngle=lerpAngle(p.legsAngle,p.upperAngle,0.14);p.stridePhase=0;}p.aimAngle=pin.aimAngle;p.upperAngle=lerpAngle(p.upperAngle,p.aimAngle,0.35);if(p.clientFireCd>0)p.clientFireCd=Math.max(0,p.clientFireCd-DT);const sl=getActiveSlot(p),eff=getSlotEff(p,sl);if(pin.firing&&!p.reloading&&sl.ammo>0&&p.clientFireCd<=0){p.clientFireCd=eff.fireRate;p.recoilKick=Math.min(6,eff.base.svg==='shotgun'||eff.base.kind==='sniper'?5.5:3.2);handleFx({k:'flash',a:p.upperAngle,x:p.x+Math.cos(p.upperAngle)*15,y:p.y+Math.sin(p.upperAngle)*15,z:(p.wz===undefined?p.z:p.wz)+11.5,wz:(p.wz===undefined?p.z:p.wz)+11.5,f:p.floor,c:eff.tracer});DS.audio.play(eff.base.sfx,false);}}
  for(const m of S.players){if(m.id===DS.net.localPlayerId||m.dead)continue;if(m.targetX!==undefined){m.x+=(m.targetX-m.x)*0.3;m.y+=(m.targetY-m.y)*0.3;m.z+=(m.targetZ-m.z)*0.3;m.upperAngle=lerpAngle(m.upperAngle,m.targetAngle,0.3);}}
  for(const z of S.zombies)if(z.targetX!==undefined){z.x+=(z.targetX-z.x)*0.3;z.y+=(z.targetY-z.y)*0.3;z.z+=(z.targetZ-z.z)*0.3;z.upperAngle=lerpAngle(z.upperAngle,z.targetAngle,0.3);}
  for(const b of S.bullets){b.prevX=b.x;b.prevY=b.y;b.prevZ=b.z;b.prevWz=b.wz??b.z;b.x+=b.vx*DT;b.y+=b.vy*DT;b.wz=b.z;}syncMusicForWave();
}

function step(){
  const S=DS.state,DT=C.DT;if(S.matchEnded)return;if(S.draftActive){tickDraft(DT);return;}
  S.tick++;S.time+=DT;if(S.tick%12===1)DS.map.rebuildFlowField(S.players);if(S.tick%30===1)syncMusicForWave();
  if(S.waveState==='intermission'){S.waveTimer-=DT;if(S.waveTimer<=0)startNextWave();}
  else{
    if(S.zombiesToSpawn>0){
      if(S.wave>=2){S.surgeT=(S.surgeT||0)+DT;if(S.surgeT>18){S.surgeT=0;S.surge=5;emitFx({k:'banner',t:'THE TIDE IS COMING'});}}
      if(S.surge>0){S.surge-=DT;if(S.surge<3)S.spawnTimer=Math.min(S.spawnTimer,0.06);}
      S.spawnTimer-=DT;
      if(S.spawnTimer<=0&&S.zombies.length<cap()){S.formationCounter++;if(S.wave>=3&&S.formationCounter%5===0&&S.zombies.length<=cap()-4)spawnSquadFormation();else{spawnZombie();S.zombiesToSpawn--;}S.spawnTimer=Math.max(0.12,0.38-S.wave*0.015);}
    }else if(S.zombies.length===0){const cW=S.wave;awardLiveMeta(25+cW*5,80+cW*12);DS.storage.saveBestWave(cW,S.mapId,S.difficulty);if(cW>=S.maxWaves){endMatch(true);return;}S.wave++;S.waveState='intermission';S.waveTimer=3.2;syncMusicForWave();emitFx({k:'banner',t:'WAVE ' + cW + ' CLEARED!'});}
  }
  if(S.pendingMapSpawns&&S.pendingMapSpawns.length>0){for(let i=S.pendingMapSpawns.length-1;i>=0;i--){const ps=S.pendingMapSpawns[i];ps.delay-=DT;if(ps.delay<=0){if(ps.kind==='weapon_crate')spawnCrate();else if(ps.kind==='supply_chest')spawnGoldSupplyChest();S.pendingMapSpawns.splice(i,1);}}}
  if(S.mapId==='bunker'){S.candleSpawnTimer-=DT;if(S.candleSpawnTimer<=0){spawnCandlePickup();S.candleSpawnTimer=28+Math.random()*12;}}
  if(DS.net.mode==='host')DS.net.pruneTimedOutClients();
  for(const bz of S.braziers)if(bz.litTimer>0&&bz.litTimer<500)bz.litTimer=Math.max(0,bz.litTimer-DT);
  for(let i=S.candles.length-1;i>=0;i--)if(S.candles[i].lit){S.candles[i].litTimer-=DT;if(S.candles[i].litTimer<=0)S.candles.splice(i,1);}
  for(let i=S.pings.length-1;i>=0;i--){S.pings[i].ttl-=DT;if(S.pings[i].ttl<=0)S.pings.splice(i,1);}
  for(const d of S.blastDoors)if(d.hitFlash>0)d.hitFlash=Math.max(0,d.hitFlash-DT);
  for(const e of S.empTransformers){if(e.cooldown>0)e.cooldown=Math.max(0,e.cooldown-DT);if(e.hitFlash>0)e.hitFlash=Math.max(0,e.hitFlash-DT);}
  for(const n of S.broodNests)n.age+=DT;
  for(let i=S.broodEggs.length-1;i>=0;i--){const eg=S.broodEggs[i];if(eg.phase==='flight'){eg.flightT+=DT;const fr=Math.min(1,eg.flightT/Math.max(0.05,eg.flightDur));eg.x=eg.startX+(eg.tx-eg.startX)*fr;eg.y=eg.startY+(eg.ty-eg.startY)*fr;eg.z=eg.floor*C.FLOOR_HEIGHT+Math.sin(fr*Math.PI)*32;if(fr>=1){eg.phase='hatch';eg.z=eg.floor*C.FLOOR_HEIGHT;emitFx({k:'burst',x:eg.x,y:eg.y,z:eg.z+2,c:'#7dff4f',n:5,s:30});}}else{eg.timer-=DT;if(eg.timer<=0){if(S.zombies.some(zz=>zz.id===eg.ownerId&&zz.hp>0)){if(eg.kind==='guardian'){const g=spawnBroodGuardian(eg.x,eg.y,eg.floor,eg.ownerId,eg.gen||0),q=byId(S.zombies,eg.ownerId);if(q&&g)q.guardianAliveId=g.id;}else{for(let s=0;s<(eg.spawnCount||1);s++)spawnSpiderling(eg.x+(Math.random()-0.5)*14,eg.y+(Math.random()-0.5)*14,eg.floor,eg.ownerId,0.25);emitFx({k:'shock',x:eg.x,y:eg.y,z:eg.z,f:eg.floor,maxR:28,c:'#39ff14'});emitFx({k:'burst',x:eg.x,y:eg.y,z:eg.z+4,c:'#39ff14',n:10,s:52});DS.audio.play('hit',true);}}S.broodEggs.splice(i,1);}}}
  for(let i=S.cryoDomes.length-1;i>=0;i--){S.cryoDomes[i].timer-=DT;if(S.cryoDomes[i].timer<=0)S.cryoDomes.splice(i,1);}
  for(let i=S.decoys.length-1;i>=0;i--){const dc=S.decoys[i];dc.timer-=DT;if(dc.hitFlash>0)dc.hitFlash=Math.max(0,dc.hitFlash-DT);if(dc.timer<=0||dc.hp<=0){emitFx({k:'shock',x:dc.x,y:dc.y,z:dc.z,f:dc.floor,maxR:102,c:'#38d2ff'});DS.audio.play('tesla',true);for(const z of S.zombies)if(z.floor===dc.floor&&z.hp>0&&dist2D(z,dc)<=102){z.stunTimer=Math.max(z.stunTimer||0,2.5);damageZombie(z,90,0,0,true,false,null,null,true,false,{dmgType:'energy',ap:1,effectKind:'emp'});}S.decoys.splice(i,1);}}
  for(let i=S.stimClouds.length-1;i>=0;i--){S.stimClouds[i].timer-=DT;if(S.stimClouds[i].timer<=0)S.stimClouds.splice(i,1);}
  for(let i=S.artilleryStrikes.length-1;i>=0;i--){const a=S.artilleryStrikes[i];a.timer-=DT;if(a.timer<=0){detonateExplosion(a.x,a.y,a.z,a.floor,a.radius,a.dmg,false,byId(S.players,a.ownerId),'flame_bolt',0,1,true);S.artilleryStrikes.splice(i,1);}}
  for(let i=S.players.length-1;i>=0;i--){const pl=S.players[i];if(pl.reconnecting){pl.reconnectTimer-=DT;pl.invuln=999;if(pl.reconnectTimer<=0){emitFx({k:'banner',t:pl.name + ' TIMED OUT'});if(DS.net&&DS.net.lobbyRoster)DS.net.lobbyRoster=DS.net.lobbyRoster.filter(r=>r.id!==pl.id);S.players.splice(i,1);}}}
  let anyA=false;
  for(const p of S.players){
    if(p.dead||p.reconnecting)continue;
    if(p.isDrafting){
      p.vx=0;p.vy=0;p.draftTimer=Math.max(0,(p.draftTimer||0)-DT);
      if(p.id===DS.net.localPlayerId&&DS.ui&&DS.ui.updateDraftTimer)DS.ui.updateDraftTimer(p.draftTimer);
      if(p.draftTimer<=0)applyDraftChoice(p,0,-1);
      continue;
    }
    if(p.stunT>0)p.stunT=Math.max(0,p.stunT-DT);
    if(p.grabT>0){p.grabT=Math.max(0,p.grabT-DT);if(p.grabT<=0)p.grabN=0;}
    if(p.downed){let hR=false,fR=false;for(const m of S.players)if(m.id!==p.id&&aliveP(m)&&m.floor===p.floor&&dist2D(m,p)<=30){hR=true;if(m.classId==='medic')fR=true;}for(const sc of S.stimClouds)if(sc.floor===p.floor&&dist2D(sc,p)<=sc.radius)fR=true;p.isBeingRevived=hR;if(hR){p.reviveProgress+=DT/(fR?1.2:2.4);if(p.reviveProgress>=1){p.downed=false;p.isBeingRevived=false;p.bleedTimer=0;p.reviveProgress=0;p.poisonTimer=0;p.webSlowTimer=0;p.grabT=0;p.grabN=0;p.stunT=0;p.hp=Math.round(p.maxHp*0.6);p.armor=Math.round(p.maxArmor*0.4);p.invuln=1.5;DS.audio.play('revive',true);emitFx({k:'burst',x:p.x,y:p.y,z:p.z,c:'#34c768',n:12,s:40});emitFx({k:'banner',t:p.name + ' REVIVED!'});}}else{p.bleedTimer-=DT;p.reviveProgress=Math.max(0,p.reviveProgress-DT*0.35);if(p.bleedTimer<=0){p.dead=true;p.downed=false;p.isBeingRevived=false;emitFx({k:'banner',t:p.name + ' BLED OUT!'});}}continue;}
    anyA=true;if(p.poisonTimer>0){p.poisonTimer=Math.max(0,p.poisonTimer-DT);p.poisonTick=(p.poisonTick||0)-DT;if(p.poisonTick<=0){p.poisonTick=0.5;damagePlayer(p,7,p.x,p.y,true);spawnBurst(p.x,p.y,p.z+6,'#39ff14',3,22);emitFx({k:'dmg',x:p.x,y:p.y,z:p.z+10,t:'-7',c:'#39ff14'});}}
    if(p.webSlowTimer>0)p.webSlowTimer=Math.max(0,p.webSlowTimer-DT);if(p.momentumTimer>0){p.momentumTimer-=DT;if(p.momentumTimer<=0)p.momentumStacks=0;}if(p.overdriveTimer>0)p.overdriveTimer=Math.max(0,p.overdriveTimer-DT);if(p.streakTimer>0){p.streakTimer-=DT;if(p.streakTimer<=0){p.streakCount=0;p.streakTierAwarded=0;}}
    p.recoilKick=Math.max(0,(p.recoilKick||0)-DT*26);p.squashX=(p.squashX||1)+(1-(p.squashX||1))*0.22;p.squashY=(p.squashY||1)+(1-(p.squashY||1))*0.22;
    const cls=DS.CLASSES[p.classId],pin=DS.ui.getPlayerInput(p),aw=DS.WEAPONS[(getActiveSlot(p)||{}).key],spd=(p.speed||cls.speed)*grip(p)*(aw&&aw.spinUp?1-0.35*Math.min(1,(p.minigunSpin||0)/aw.spinUp):aw&&aw.moveMult||1)*((p.skillBonus&&p.momentumStacks>0)?(1+p.momentumStacks*p.skillBonus.momPerKill):1)*(p.poisonTimer>0?0.85:1)*(p.webSlowTimer>0?0.7:1)*(p.overdriveTimer>0?1.25:1)*(p.classId==='recon'&&p.buffTimer>0?1.25:1);
    if(aw&&aw.spinUp&&pin.firing)p.minigunSpin=Math.min(aw.spinUp,(p.minigunSpin||0)+DT);else p.minigunSpin=Math.max(0,(p.minigunSpin||0)-DT*1.8);if(p.killChainTimer>0)p.killChainTimer=Math.max(0,p.killChainTimer-DT);if(p.dashCd>0)p.dashCd=Math.max(0,p.dashCd-DT);if(p.gadgetCd>0){p.gadgetCd=Math.max(0,p.gadgetCd-DT);p.nades=p.gadgetCd<=0?1:0;}
    if(p.dashTimer>0){p.dashTimer=Math.max(0,p.dashTimer-DT);const ds=(C.DASH_SPEED||310)*DT;for(let s=0;s<3;s++){p.x+=(p.dashDirX*ds)/3;p.y+=(p.dashDirY*ds)/3;DS.map.resolveCollisions(p,5.5,S);}if(S.tick%2===0)spawnDashTrail(p);if(p.dashTimer<=0){p.squashX=1.24;p.squashY=0.78;spawnBurst(p.x,p.y,p.z,'#8fa0b5',5,34);}}
    else{let rp=null;if(p.id!==DS.net.localPlayerId&&DS.net.mode==='host')for(const cd of DS.net.conns.values())if(cd.playerId===p.id){rp=cd.pos;break;}if(rp&&dist2D(rp,p)<120){const ox=p.x,oy=p.y;p.x+=(rp.x-p.x)*0.65;p.y+=(rp.y-p.y)*0.65;p.vx=(p.x-ox)/DT;p.vy=(p.y-oy)/DT;}else{p.vx=p.vx*0.72+pin.mx*spd*0.28;p.vy=p.vy*0.72+pin.my*spd*0.28;p.x+=p.vx*DT;p.y+=p.vy*DT;}DS.map.resolveCollisions(p,5.5,S);}
    const sp=Math.hypot(p.vx,p.vy);if(sp>8){p.legsAngle=lerpAngle(p.legsAngle,Math.atan2(p.vy,p.vx),0.36);p.stridePhase+=(sp/55)*0.25;p.scarfPhase=(p.scarfPhase||0)+sp*0.0024;}else{p.legsAngle=lerpAngle(p.legsAngle,p.upperAngle,0.14);p.stridePhase=0;p.scarfPhase=(p.scarfPhase||0)+0.05;}
    p.leanX=p.leanX*0.8+(p.vx/(spd||1))*1.4*0.2;p.leanY=p.leanY*0.8+(p.vy/(spd||1))*0.9*0.2;p.aimAngle=pin.aimAngle;p.upperAngle=lerpAngle(p.upperAngle,p.aimAngle,0.32);
    if(p.comboTimer>0){p.comboTimer-=DT;if(p.comboTimer<=0)p.combo=0;}let inM=false;for(const ms of S.medStations)if(ms.floor===p.floor&&dist2D(p,ms)<=ms.radius){inM=true;p.hp=Math.min(p.maxHp,p.hp+16*DT);p.armor=Math.min(p.maxArmor,p.armor+6*DT);}for(const sc of S.stimClouds)if(sc.floor===p.floor&&dist2D(p,sc)<=sc.radius){inM=true;p.hp=Math.min(p.maxHp,p.hp+26*DT);p.armor=Math.min(p.maxArmor,p.armor+16*DT);p.poisonTimer=0;}
    if(p.skillCd>0)p.skillCd=Math.max(0,p.skillCd-DT);if(p.buffTimer>0)p.buffTimer=Math.max(0,p.buffTimer-DT);if(p.hitFlash>0)p.hitFlash=Math.max(0,p.hitFlash-DT);if(p.invuln>0)p.invuln=Math.max(0,p.invuln-DT);if(p.fireTimer>0)p.fireTimer=Math.max(0,p.fireTimer-DT);
    const sl=getActiveSlot(p),eff=getSlotEff(p,sl);if(p.reloading){p.reloadTimer-=DT*(inM?2:1);if(p.reloadTimer<=0){p.reloading=false;sl.ammo=eff.magSize;}}if(pin.firing&&!p.reloading&&p.fireTimer<=0){if(sl.ammo>=(aw&&aw.volley||1)||p.overdriveTimer>0)fireActiveWeapon(p,pin);else triggerReload(p);}
  }
  if(!anyA&&S.players.some(p=>!p.reconnecting)&&!S.players.some(p=>!p.reconnecting&&!p.dead&&p.isDrafting)){endMatch(false);return;}
  for(let i=S.grenades.length-1;i>=0;i--){const g=S.grenades[i];if(g.targetId){const hz=S.zombies.find(zz=>zz.id===g.targetId&&zz.hp>0);if(hz){g.x=hz.x+g.offX;g.y=hz.y+g.offY;g.z=hz.z+10;g.floor=hz.floor;}else g.targetId=0;}else if(!g.stuck){g.x+=g.vx*DT;g.y+=g.vy*DT;g.vx*=0.96;g.vy*=0.96;g.vz-=290*DT;g.z+=g.vz*DT;const bz=g.floor*C.FLOOR_HEIGHT+2;if(g.z<=bz){g.z=bz;g.vz=Math.abs(g.vz)*0.35;g.vx*=0.72;g.vy*=0.72;}}g.fuse-=DT;if(g.fuse<=0){detonateExplosion(g.x,g.y,g.z,g.floor,g.rad||68,g.blastDmg||185,false,byId(S.players,g.ownerId),g.elemKind||null,g.clusterCount||0,g.stunDur||0,false,g.dmgType||'physical',g.ap||0);S.grenades.splice(i,1);}}
  for(let i=S.turrets.length-1;i>=0;i--){
    const t=S.turrets[i],ow=byId(S.players,t.ownerId);if(t.hitFlash>0)t.hitFlash=Math.max(0,t.hitFlash-DT);if(t.fireTimer>0)t.fireTimer=Math.max(0,t.fireTimer-DT);
    if(t.kind==='mech'){
      if(t.recoilL>0)t.recoilL=Math.max(0,t.recoilL-DT*18);if(t.recoilR>0)t.recoilR=Math.max(0,t.recoilR-DT*18);if(t.droneFireT_L>0)t.droneFireT_L=Math.max(0,t.droneFireT_L-DT);if(t.droneFireT_R>0)t.droneFireT_R=Math.max(0,t.droneFireT_R-DT);if(t.droneFlashL>0)t.droneFlashL=Math.max(0,t.droneFlashL-DT);if(t.droneFlashR>0)t.droneFlashR=Math.max(0,t.droneFlashR-DT);if(t.siloOpenTimer>0)t.siloOpenTimer=Math.max(0,t.siloOpenTimer-DT);if(t.missileCd>0)t.missileCd=Math.max(0,t.missileCd-DT);if(t.microCd>0)t.microCd=Math.max(0,t.microCd-DT);if(t.hasPlating&&S.time-(t.lastHitTime||0)>=4&&t.armor<t.maxArmor)t.armor=Math.min(t.maxArmor,t.armor+40*DT);
      const ts=z=>{const dm=dist2D(z,t)+(z.floor===t.floor?0:300);let dp=999;for(const pl of S.players)if(aliveP(pl))dp=Math.min(dp,dist2D(z,pl)+(z.floor===pl.floor?0:260));const boss=!!z._isBoss||z.type.startsWith('boss_'),fast=(z.speed||0)>=125||['runner','leaper','stalker','acid_spiderling'].includes(z.type),exp=['breacher','spawner','boss_overlord','boss_goliath'].includes(z.type);return(280/(dm+42)+190/(dp+34))*(boss?2.45:1)*(fast?1.28:1)*(exp?1.38:1);};
      const allT=S.zombies.filter(z=>z.hp>0).sort((a,b)=>ts(b)-ts(a)),tgt=allT.find(z=>z.floor===t.floor&&dist2D(z,t)<=260)||allT[0]||null,dlk=resolveMechDroneTargets(t,S.zombies);
      if(tgt){
        const sf=tgt.floor===t.floor,dtt=dist2D(tgt,t),w=Math.atan2(tgt.y-t.y,tgt.x-t.x);t.angle=lerpAngle(t.angle,w,0.16);
        const aimArm=(tg,sd,cur)=>{if(!tg)return t.angle;const sx=t.x-Math.sin(t.angle)*14.5*sd,sy=t.y+Math.cos(t.angle)*14.5*sd,wt=Math.atan2(tg.y-sy,tg.x-sx),dl=((wt-t.angle+Math.PI*3)%(Math.PI*2))-Math.PI;return lerpAngle(cur===undefined?t.angle:cur,t.angle+Math.max(-0.65,Math.min(0.65,dl)),0.34);};
        t.armAngleL=aimArm(tgt,-1,t.armAngleL);t.armAngleR=aimArm(tgt,1,t.armAngleR);
        const ox=t.x,oy=t.y;let mx=0,my=0;
        if(!sf){const wp=DS.map.getStairEntranceWaypoint(t.x,t.y,t.floor,tgt.floor);if(wp){const a=Math.atan2((wp.onStair?wp.exitY:wp.y)-t.y,(wp.onStair?wp.exitX:wp.x)-t.x);mx=Math.cos(a)*44;my=Math.sin(a)*44;}}
        else if(dtt>195){mx=Math.cos(w)*42;my=Math.sin(w)*42;}
        else if(dtt<120){mx=-Math.cos(w)*38;my=-Math.sin(w)*38;if(t.hasPods&&t.microCd<=0){t.microCd=6;for(let k=-1;k<=1;k++){const a=w+k*0.34;S.bullets.push({id:S.nextId++,ownerId:t.ownerId,kind:'micro_missile',tier:3,targetId:tgt.id,x:t.x+Math.cos(w+Math.PI*0.5)*14*k,y:t.y+Math.sin(w+Math.PI*0.5)*14*k,z:t.z+26,prevX:t.x,prevY:t.y,prevZ:t.z+26,startFloor:t.floor,floor:t.floor,onStreet:t.floor===0,vx:Math.cos(a)*205,vy:Math.sin(a)*205,vz:0,dmg:110,color:'#ff9d3b',pierce:1,kb:60,wallBounces:0,chainBounces:0,life:1.7,maxLife:1.7,hitIds:[]});}DS.audio.play('Bang 2',true);emitFx({k:'dmg',x:t.x,y:t.y,z:t.z+24,t:'MICRO-PODS!',c:'#ff9d3b'});}}
        else{t.strafeTimer-=DT;if(t.strafeTimer<=0){t.strafeTimer=2+Math.random()*1.5;t.strafeSign=-t.strafeSign;}mx=-Math.sin(w)*14*t.strafeSign;my=Math.cos(w)*14*t.strafeSign;}
        t.vx=mx;t.vy=my;t.x+=t.vx*DT;t.y+=t.vy*DT;const hW=DS.map.resolveCollisions(t,17,S);
        if(sf&&dtt<120&&(hW||Math.hypot(t.x-ox,t.y-oy)<0.25)){t.x+=-Math.sin(w)*34*t.strafeSign*DT;t.y+=Math.cos(w)*34*t.strafeSign*DT;DS.map.resolveCollisions(t,17,S);}
        if(Math.hypot(t.x-ox,t.y-oy)>0.15)t.stridePhase=(t.stridePhase||0)+0.15;
        if(sf&&t.fireTimer<=0&&dtt<=245){t.fireTimer=0.082;t.recoilL=4.5;t.recoilR=4.5;const fArm=(sd,tg,aa)=>{if(!tg||tg.floor!==t.floor)return;const sx=t.x-Math.sin(t.angle)*14.5*sd,sy=t.y+Math.cos(t.angle)*14.5*sd,d=Math.hypot(tg.x-sx,tg.y-sy),aim=Math.atan2(tg.y-sy,tg.x-sx),arc=((aim-t.angle+Math.PI*3)%(Math.PI*2))-Math.PI,err=((aim-aa+Math.PI*3)%(Math.PI*2))-Math.PI;if(d>245||Math.abs(arc)>0.65||Math.abs(err)>0.38)return;const wz=t.z+22/C.Z_SCALE,bx=sx+Math.cos(aa)*20,by=sy+Math.sin(aa)*20;S.bullets.push({id:S.nextId++,ownerId:t.ownerId,kind:'bullet',tier:2,x:bx,y:by,z:wz,wz,prevX:bx,prevY:by,prevZ:wz,prevWz:wz,startFloor:t.floor,floor:t.floor,onStreet:t.floor===0,vx:Math.cos(aa)*420,vy:Math.sin(aa)*420,vz:0,dmg:t.dmg,color:'#ffd447',pierce:2,kb:26,wallBounces:t.elem==='ricochet'?2:0,chainBounces:t.elem==='ricochet'?2:0,chainExtra:t.elem==='chain'?2:0,burnExtra:t.elem==='incendiary'?12:0,isCryo:t.elem==='cryo',life:1.15,maxLife:1.15,hitIds:[]});emitFx({k:'flash',x:bx,y:by,z:wz,wz,f:t.floor,c:'#ffe07d',a:aa});};fArm(-1,tgt,t.armAngleL);fArm(1,tgt,t.armAngleR);DS.audio.play('Gun 3',true);}
      } else {t.vx*=0.8;t.vy*=0.8;}
      const flyD=(sd,tg)=>{const xk=sd>0?'droneX_R':'droneX_L',yk=sd>0?'droneY_R':'droneY_L';if(!Number.isFinite(t[xk]))t[xk]=t.x-Math.sin(t.angle)*38.5*sd;if(!Number.isFinite(t[yk]))t[yk]=t.y+Math.cos(t.angle)*38.5*sd;let gx,gy;if(tg){const ob=Math.atan2(t.y-tg.y,t.x-tg.x)+sd*0.72+S.time*0.55;gx=tg.x+Math.cos(ob)*80;gy=tg.y+Math.sin(ob)*80;}else{const es=t.angle+sd*0.85+Math.sin(S.time*1.4)*0.12;gx=t.x+Math.cos(es)*42;gy=t.y+Math.sin(es)*42;}const dx=gx-t[xk],dy=gy-t[yk],d=Math.hypot(dx,dy),st=Math.min(d*Math.min(1,DT*3.8),96*DT);if(d>0.001){t[xk]+=dx/d*st;t[yk]+=dy/d*st;}};
      if(t.hasDrones){
        flyD(-1,dlk.left);flyD(1,dlk.right);
        const dAim=(tg,cur,x,y)=>!tg?lerpAngle(cur===undefined?t.angle:cur,t.angle,0.18):lerpAngle(cur===undefined?t.angle:cur,Math.atan2(tg.y-y,tg.x-x),0.42);
        t.droneAngleL=dAim(dlk.left,t.droneAngleL,t.droneX_L,t.droneY_L);t.droneAngleR=dAim(dlk.right,t.droneAngleR,t.droneX_R,t.droneY_R);
        const fDr=(sd,tg,aa,sl)=>{if(!tg||tg.floor!==t.floor)return;const px=t[sl==='L'?'droneX_L':'droneX_R'],py=t[sl==='L'?'droneY_L':'droneY_R'],d=Math.hypot(tg.x-px,tg.y-py),aim=Math.atan2(tg.y-py,tg.x-px),err=((aim-aa+Math.PI*3)%(Math.PI*2))-Math.PI,tk=sl==='L'?'droneFireT_L':'droneFireT_R';if(d>260||Math.abs(err)>0.38||t[tk]>0)return;const wz=t.z+28+Math.sin(S.time*5+(sd>0?1:0)*Math.PI)*2.5,bx=px+Math.cos(aa)*11,by=py+Math.sin(aa)*11;S.bullets.push({id:S.nextId++,ownerId:t.ownerId,kind:'bullet',tier:2,isDroneCannon:true,x:bx,y:by,z:wz,wz,prevX:bx,prevY:by,prevZ:wz,prevWz:wz,startFloor:t.floor,floor:t.floor,onStreet:t.floor===0,vx:Math.cos(aa)*430,vy:Math.sin(aa)*430,vz:0,dmg:Math.max(8,Math.round(t.dmg*0.55)),color:'#38d2ff',pierce:1,kb:18,wallBounces:0,chainBounces:0,life:1.1,maxLife:1.1,hitIds:[]});t[tk]=0.22;t['droneFlash'+sl]=0.075;emitFx({k:'flash',x:bx,y:by,z:wz,wz,f:t.floor,c:'#ffe066',a:aa});};
        fDr(-1,dlk.left,t.droneAngleL,'L');fDr(1,dlk.right,t.droneAngleR,'R');
      }
      if(t.hasMissiles&&t.missileCd<=0&&S.zombies.some(z=>z.hp>0)){t.missileCd=5.5;t.siloOpenTimer=1.2;const cnt=3,cs=S.zombies.filter(z=>z.hp>0).sort((a,b)=>dist2D(b,t)-dist2D(a,t));for(let k=0;k<cnt;k++){const mt=cs[k%cs.length],sd=k===1?1:-1,lx=t.x-Math.sin(t.angle)*14.5*sd,ly=t.y+Math.cos(t.angle)*14.5*sd,lz=t.z+22/C.Z_SCALE;S.bullets.push({id:S.nextId++,ownerId:t.ownerId,kind:'wasp_missile',tier:3,targetId:mt.id,phase:'launch',flightTime:0,tx:Math.round(mt.x),ty:Math.round(mt.y),targetFloor:mt.floor,x:lx,y:ly,z:lz,prevX:lx,prevY:ly,prevZ:lz,startFloor:t.floor,floor:t.floor,onStreet:false,vx:(k-1)*24,vy:-12,vz:205+k*14,dmg:185,color:'#38d2ff',pierce:1,kb:72,wallBounces:0,chainBounces:0,life:4,maxLife:4,hitIds:[]});}DS.audio.play('Explosion1',true);emitFx({k:'burst',x:t.x,y:t.y,z:t.z+30,c:'#ffaa22',n:10,s:40});emitFx({k:'dmg',x:t.x,y:t.y,z:t.z+30,t:'WASP ×' + cnt + '!',c:'#38d2ff'});}
    }else{const m2=t.kind==='mk2';let tgt=null,bd=m2?255:195;for(const z of S.zombies){if(z.floor!==t.floor||z.hp<=0)continue;const d=dist2D(z,t);if(d<bd&&DS.map.hasLOS(t.x,t.y,z.x,z.y,t.floor)){bd=d;tgt=z;}}if(tgt){const w=Math.atan2(tgt.y-t.y,tgt.x-t.x);t.angle=lerpAngle(t.angle,w,0.2);if(Math.abs(((w-t.angle+Math.PI*3)%(Math.PI*2))-Math.PI)<0.3&&t.fireTimer<=0){t.fireTimer=m2?0.13:0.15;const p=t.angle+Math.PI*0.5;for(const o of (m2?[-3.5,3.5]:[0])){const bx=t.x+Math.cos(t.angle)*10+Math.cos(p)*o,by=t.y+Math.sin(t.angle)*10+Math.sin(p)*o;S.bullets.push({id:S.nextId++,ownerId:t.ownerId,kind:'bullet',tier:m2?2:0,x:bx,y:by,z:t.z+8,prevX:bx,prevY:by,prevZ:t.z+8,startFloor:t.floor,floor:t.floor,onStreet:t.floor===0,vx:Math.cos(t.angle)*(m2?430:345),vy:Math.sin(t.angle)*(m2?430:345),vz:0,dmg:t.dmg||(m2?30:16),color:m2?'#5ce1ff':'#a6ff78',pierce:m2?3:1,kb:m2?24:14,wallBounces:t.elem==='ricochet'?2:0,chainBounces:t.elem==='ricochet'?2:0,chainExtra:t.elem==='chain'?2:0,burnExtra:t.elem==='incendiary'?10:0,isCryo:t.elem==='cryo',life:1.1,maxLife:1.1,hitIds:[]});emitFx({k:'flash',x:bx,y:by,z:t.z+8,f:t.floor,c:m2?'#9ef5ff':'#c4ff9e',a:t.angle});}DS.audio.play(m2?'gauss':'turret',true);}}}
    if(t.hp<=0){emitFx({k:'explosion',x:t.x,y:t.y,z:t.z,f:t.floor,maxR:t.kind==='mech'?92:34,shk:3});if(t.kind==='mech'&&ow&&ow.id===DS.net.localPlayerId)DS.ui.showToast('TITAN SIEGE MECH DESTROYED!');S.turrets.splice(i,1);}
  }
  for(let i=S.medStations.length-1;i>=0;i--){const ms=S.medStations[i];ms.timer-=DT;ms.pulse=(ms.pulse+DT*1.4)%1;if(ms.timer<=0)S.medStations.splice(i,1);}
  for(let i=S.acidPools.length-1;i>=0;i--){const ap=S.acidPools[i];ap.timer-=DT;ap.tick+=DT;if(ap.tick>=0.35){ap.tick=0;if(ap.playerOwned){for(const zo of S.zombies)if(zo.floor===ap.floor&&zo.hp>0&&dist2D(zo,ap)<=ap.radius)damageZombie(zo,16,0,0,false,false,null,null,false,false,{dmgType:'chemical',ap:0.35,isElemSplit:true});}else{for(const pl of S.players)if(aliveP(pl)&&pl.floor===ap.floor&&dist2D(pl,ap)<=ap.radius){if(ap.isQueenPool)inflictPoison(pl,3);damagePlayer(pl,ap.isQueenPool?9:8,ap.x,ap.y);}}}if(ap.timer<=0)S.acidPools.splice(i,1);}
  for(let i=S.mortars.length-1;i>=0;i--){const m=S.mortars[i];m.timer-=DT;if(m.timer<=0){emitFx({k:'explosion',x:m.x,y:m.y,z:m.floor*C.FLOOR_HEIGHT,f:m.floor,maxR:m.radius,shk:3,heavy:true});for(const pl of S.players)if(aliveP(pl)&&pl.floor===m.floor&&dist2D(pl,m)<=m.radius)damagePlayer(pl,Math.round(28*bossSkillDmgMult()),m.x,m.y);for(const t of S.turrets)if(t.floor===m.floor&&dist2D(t,m)<=m.radius)damageTurret(t,45);S.mortars.splice(i,1);}}
  for(let i=S.bullets.length-1;i>=0;i--){
    const b=S.bullets[i];b.prevX=b.x;b.prevY=b.y;b.prevZ=b.z;b.prevWz=b.wz??b.z;const ow=byId(S.players,b.ownerId);if((b.delay||0)>0){b.delay-=DT;continue;}
    if(b.kind==='wasp_missile'){b.flightTime=(b.flightTime||0)+DT;const tgt=S.zombies.find(z=>z.id===b.targetId&&z.hp>0);if(tgt){b.tx=tgt.x;b.ty=tgt.y;b.targetFloor=tgt.floor;}const tz=(b.targetFloor||0)*C.FLOOR_HEIGHT+6;if(b.phase==='launch'){b.x+=b.vx*DT;b.y+=b.vy*DT;b.z+=b.vz*DT;b.wz=b.z;b.vz-=160*DT;if(S.tick%2===0)spawnSmoke(b.x,b.y,b.z,b.targetFloor||0,'rgba(235,245,255,0.75)');if(b.flightTime>=0.58||b.z>=tz+125)b.phase='dive';}else{const dx=b.tx-b.x,dy=b.ty-b.y,dz=tz-b.z,dist=Math.hypot(dx,dy,dz)||1;b.vx=(dx/dist)*295;b.vy=(dy/dist)*295;b.vz=(dz/dist)*295;b.x+=b.vx*DT;b.y+=b.vy*DT;b.z+=b.vz*DT;b.wz=b.z;b.floor=b.targetFloor||0;if(S.tick%2===0)spawnSmoke(b.x,b.y,b.z,b.floor,'rgba(255,195,120,0.72)');if(dist<16||b.z<=tz+4){detonateExplosion(b.tx,b.ty,tz,b.floor,58,b.dmg,false,ow,null,0,0.8,true);S.bullets.splice(i,1);continue;}}b.life-=DT;if(b.life<=0){detonateExplosion(b.x,b.y,tz,b.targetFloor||0,52,b.dmg,false,ow,null,0,0,true);S.bullets.splice(i,1);}continue;}
    if(b.kind==='micro_missile'&&S.zombies.length>0){const tgt=S.zombies.find(z=>z.id===b.targetId&&z.hp>0)||S.zombies.find(z=>z.hp>0&&z.floor===b.floor);if(tgt){const nA=lerpAngle(Math.atan2(b.vy,b.vx),Math.atan2(tgt.y-b.y,tgt.x-b.x),0.22);b.vx=Math.cos(nA)*215;b.vy=Math.sin(nA)*215;}if(S.tick%2===0)spawnSmoke(b.x,b.y,b.z,b.floor,'rgba(240,220,190,0.65)');}
    b.x+=b.vx*DT;b.y+=b.vy*DT;b.z+=b.vz*DT;b.wz=b.z;b.life-=DT;if(b.kind==='grenade'){b.vx*=0.985;b.vy*=0.985;}if(b.kind==='flame'||b.kind==='thermal'||b.kind==='flame_bolt'||b.burnExtra>0)igniteNearby(b.x,b.y,b.floor,14);
    if(S.mapId==='city'&&!b.onStreet&&b.startFloor>0&&!DS.map.isOnSlab(b.x,b.y,b.floor,'city')){if(b.vz>=-20)b.vz=-135;if(b.z<=b.floor*C.FLOOR_HEIGHT-8){b.floor=Math.max(0,b.floor-1);if(b.floor===0){b.onStreet=true;if(b.z<5){b.z=5;b.vz=0;}}}}else if(b.onStreet&&b.z<5){b.z=5;b.vz=0;}
    let hw=false,hb=false;for(const w of DS.map.walls[b.floor]||[]){if(DS.map.isPassThroughWall(w.kind))continue;if(b.x>=w.x&&b.x<=w.x+w.w&&b.y>=w.y&&b.y<=w.y+w.h){if((b.wallBounces||0)>0){b.wallBounces--;if(Math.abs(b.prevX-Math.max(w.x,Math.min(b.prevX,w.x+w.w)))>0.5)b.vx=-b.vx*0.88;else b.vy=-b.vy*0.88;b.x=b.prevX;b.y=b.prevY;}else hw=true;break;}}
    for(const emp of S.empTransformers)if(emp.floor===b.floor&&emp.cooldown<=0&&dist2D(b,emp)<=13){triggerEmpTransformer(emp,ow);hw=true;break;}
    for(const br of S.barrels)if(!br.exploded&&!br.dead&&br.floor===b.floor&&dist2D(b,br)<=8){hb=true;br.hp-=b.dmg;if(br.hp<=0||b.kind==='rocket'||b.kind==='cluster_rocket'||b.kind==='grenade'||b.kind==='flame'){br.exploded=true;br.dead=true;detonateExplosion(br.x,br.y,br.z,br.floor,64,150,true,ow,null,b.clusterExtra||0);}break;}
    if(hw||hb||b.life<=0||b.x<0||b.x>DS.map.width||b.y<0||b.y>DS.map.height){if((b.kind==='rocket'||b.kind==='grenade'||b.kind==='cluster_rocket'||b.kind==='micro_missile')&&!hb)detonateExplosion(b.x,b.y,b.z,b.floor,b.blastRadius||(b.kind==='grenade'||b.kind==='micro_missile'?48:62),b.dmg,false,ow,null,(b.kind==='cluster_rocket'?3:0)+(b.clusterExtra||0),0,false,b.dmgType||'physical',b.ap||0);else if((b.kind==='xbolt'||b.kind==='cryo_bolt'||b.kind==='flame_bolt')&&hw)S.grenades.push({id:S.nextId++,ownerId:b.ownerId,x:b.x,y:b.y,z:b.z,floor:b.floor,vx:0,vy:0,vz:0,stuck:true,fuse:0.9,blastDmg:120,rad:46,elemKind:b.kind,clusterCount:b.clusterExtra||0});else if(hw||hb)emitFx({k:'impact',mode:'spark',x:b.x,y:b.y,z:b.z,f:b.floor,a:Math.atan2(-b.vy,-b.vx),small:b.kind==='cryo'||b.kind==='cryo_bolt'});S.bullets.splice(i,1);continue;}
    const pad=(b.kind==='flame'||b.kind==='cryo'||b.kind==='thermal'||b.kind==='acid_spray')?6:3;
    for(let zi=S.zombies.length-1;zi>=0;zi--){const z=S.zombies[zi];if(z.floor!==b.floor||z.hp<=0||b.hitIds.includes(z.id))continue;if(dist2D(b,z)<=z.radius+pad){if(b.kind==='rocket'||b.kind==='grenade'||b.kind==='cluster_rocket'||b.kind==='micro_missile'){detonateExplosion(b.x,b.y,b.z,b.floor,b.blastRadius||(b.kind==='grenade'||b.kind==='micro_missile'?48:62),b.dmg,false,ow,null,(b.kind==='cluster_rocket'?3:0)+(b.clusterExtra||0),0,false,b.dmgType||'physical',b.ap||0);S.bullets.splice(i,1);break;}b.hitIds.push(z.id);z._bloodHitCount=(z._bloodHitCount||0)+1;const bs=Math.hypot(b.vx,b.vy)||1,hg=b.startFloor>z.floor,hitDist=ow?dist2D(z,ow):0,wep=DS.WEAPONS[b.weaponKey]||{},pStag=!!b.pistolStagger,pCrit=b.kind==='bullet'&&wep.pointBlank&&hitDist<=wep.pointBlank,lCrit=b.kind==='bullet'&&wep.longCritRange&&hitDist>wep.longCritRange,crit=lCrit?(wep.longCritMult||1):(pCrit?(wep.pointBlankCrit||1):(wep.critMult||1));let hitD=b.dmg*(pStag?1.5:crit);if(b.targetRamp&&ow){if(ow.targetLockId===z.id)ow.targetLockStacks=Math.min(5,(ow.targetLockStacks||0)+1);else{ow.targetLockId=z.id;ow.targetLockStacks=1;}ow.lastTargetHitId=z.id;}damageZombie(z,hitD,(b.vx/bs)*b.kb,(b.vy/bs)*b.kb,(b.ap||0)>=0.85||b.pierce>1||b.kind==='sniper'||b.kind==='rail',false,ow,Math.atan2(b.vy,b.vx),b.dmgType==='energy'||(b.ap||0)>=0.85,hg,{dmgType:b.dmgType||'physical',ap:b.ap||0,effectKind:b.kind,isShotgun:!!b.sg,isShrapnel:!!b.isShrapnel});if(b.explosiveShot){b.explosiveShot=false;detonateExplosion(b.x,b.y,b.z,b.floor,45,hitD*0.65,false,ow,null,0,0,false,'physical',b.ap||0);}if(b.elemMap)applyGunElements(z,hitD,b.elemMap,b.nativeDmgType||b.dmgType||'physical',ow,Math.atan2(b.vy,b.vx),hg,b.ap||0);if(pStag)z.stunTimer=Math.max(z.stunTimer||0,0.14);if(b.kind==='ice'||b.kind==='cryo')z.slowTimer=Math.max(z.slowTimer||0,2.2);if(b.kind==='acid_spray'&&S.acidPools.length<26&&Math.random()<0.1)spawnAcidPool(b.x,b.y,b.floor,18,3.4,false,true);if(b.kind==='sniper'&&b.kb>0&&(!z.knockbackPoiseTimer||z.knockbackPoiseTimer<=0)){z.knockbackPoiseTimer=1.2;const fc=(z._isBoss?0.16:z.type==='tank'?0.42:1);for(const nr of S.zombies)if(nr.id!==z.id&&nr.floor===z.floor&&dist2D(nr,z)<42){nr.vx+=(b.vx/bs)*b.kb*0.48*(nr._isBoss?0.16:1);nr.vy+=(b.vy/bs)*b.kb*0.48*(nr._isBoss?0.16:1);}z.vx+=(b.vx/bs)*b.kb*fc;z.vy+=(b.vy/bs)*b.kb*fc;}emitFx({k:'impact',mode:(b.kind==='cryo'||b.kind==='cryo_bolt'||b.isCryo)?'ice':(z.type==='spitter'||z.type==='spawner'||z.type==='boss_queen'||z.type==='acid_spiderling'||z.type==='brood_guardian')?'acid':'blood',x:z.x,y:z.y,z:z.z+2,f:z.floor,a:Math.atan2(b.vy,b.vx),kill:z.hp<=0,hitCount:z._bloodHitCount,small:b.kind==='cryo'||b.kind==='cryo_bolt'});if(b.kind==='flame'||b.burnExtra>0)z.burnTimer=Math.max(z.burnTimer,3.5);if(b.kind==='cryo'||b.isCryo)z.slowTimer=Math.max(z.slowTimer,3.5);if(b.kind==='thermal'){z.burnTimer=3.5;z.slowTimer=3.5;if(z.hp<=0)detonateExplosion(z.x,z.y,z.z,z.floor,38,65,false,ow,'cryo_bolt');}const cM=(b.kind==='tesla'?3:0)+(b.chainExtra||0);if(cM>0){let ch=0;for(const oz of S.zombies)if(oz.id!==z.id&&oz.floor===b.floor&&oz.hp>0&&dist2D(oz,z)<=62){emitFx({k:'beam',x1:z.x,y1:z.y,z1:z.z+10,x2:oz.x,y2:oz.y,z2:oz.z+10,c:'#66f0ff'});damageZombie(oz,b.dmg*0.55,0,0,true,false,ow,null,true,false,{dmgType:'energy',ap:1,effectKind:'chain'});if(++ch>=cM)break;}}if(b.kind==='plasma'){emitFx({k:'burst',x:b.x,y:b.y,z:b.z,c:'#5ce1ff',n:7,s:44});for(const oz of S.zombies)if(oz.id!==z.id&&oz.floor===b.floor&&oz.hp>0&&dist2D(oz,b)<=22)damageZombie(oz,b.dmg*0.5,0,0,false,false,ow,null,false,false,{dmgType:b.dmgType||'energy',ap:b.ap||0,effectKind:'plasma'});}if((b.kind==='xbolt'||b.kind==='cryo_bolt'||b.kind==='flame_bolt')&&!b.pinned){b.pinned=true;const stC=(z.type==='tank'||z._isBoss||z.type.startsWith('mini_'))?(z.stickyCharges=(z.stickyCharges||0)+1):1;S.grenades.push({id:S.nextId++,ownerId:b.ownerId,x:b.x,y:b.y,z:z.z+10,floor:b.floor,vx:0,vy:0,vz:0,targetId:z.id,offX:b.x-z.x,offY:b.y-z.y,fuse:b.kind==='xbolt'?1:0.75,blastDmg:b.kind==='xbolt'?120*(1+0.35*(stC-1)):145,rad:46,elemKind:b.kind,dmgType:b.dmgType||'physical',ap:b.ap||0,clusterCount:b.clusterExtra||0});}if((b.chainBounces||0)>0){b.chainBounces--;let nz=null,nbd=95;for(const oz of S.zombies)if(!b.hitIds.includes(oz.id)&&oz.floor===b.floor&&oz.hp>0){const od=dist2D(oz,z);if(od<nbd){nbd=od;nz=oz;}}if(nz){const spd=Math.hypot(b.vx,b.vy),a=Math.atan2(nz.y-b.y,nz.x-b.x);b.vx=Math.cos(a)*spd;b.vy=Math.sin(a)*spd;continue;}}b.pierce--;if(b.pierce<=0){S.bullets.splice(i,1);break;}}}
  }
  for(let i=S.enemyProjectiles.length-1;i>=0;i--){const ep=S.enemyProjectiles[i];ep.x+=ep.vx*DT;ep.y+=ep.vy*DT;ep.life-=DT;let hit=false;if(ep.isQueenGlob){const fr=Math.min(1,((ep.maxLife||1)-ep.life)/Math.max(0.1,ep.maxLife||1));ep.z=ep.floor*C.FLOOR_HEIGHT+12+Math.sin(fr*Math.PI)*34;}for(const w of DS.map.walls[ep.floor]||[]){if(DS.map.isPassThroughWall(w.kind))continue;if(ep.x>=w.x&&ep.x<=w.x+w.w&&ep.y>=w.y&&ep.y<=w.y+w.h){hit=true;break;}}if(!hit)for(const pl of S.players)if(aliveP(pl)&&ep.floor===pl.floor&&dist2D(ep,pl)<=(ep.isQueenGlob?12:7)){damagePlayer(pl,ep.dmg,ep.x-ep.vx,ep.y-ep.vy);if(ep.inflictsPoison)inflictPoison(pl,3);if(ep.isWebAcid)pl.webSlowTimer=Math.max(pl.webSlowTimer||0,2);hit=true;break;}if(!hit)for(const dc of S.decoys)if(dc.floor===ep.floor&&dist2D(ep,dc)<=10){dc.hp-=ep.dmg;dc.hitFlash=0.1;hit=true;break;}if(!hit)for(const t of S.turrets)if(t.floor===ep.floor&&dist2D(ep,t)<=(t.kind==='mech'?19:8)){damageTurret(t,ep.dmg);hit=true;break;}if(hit||ep.life<=0){if(ep.isQueenGlob)emitFx({k:'impact',mode:'acid',x:ep.x,y:ep.y,z:ep.z,f:ep.floor,a:Math.atan2(ep.vy,ep.vx)});emitFx({k:'burst',x:ep.x,y:ep.y,z:ep.z,c:ep.color||'#39ff14',n:ep.isQueenGlob?10:6,s:42});if(ep.isQueenGlob)spawnAcidPool(ep.x,ep.y,ep.floor,44,6,true);else if(ep.leavesPool&&S.acidPools.length<26)spawnAcidPool(ep.x,ep.y,ep.floor,22,4.8,true);S.enemyProjectiles.splice(i,1);}}
  for(let i=S.zombies.length-1;i>=0;i--)if(S.zombies[i].hp<=0)S.zombies.splice(i,1);
  for(let i=S.barrels.length-1;i>=0;i--)if(S.barrels[i].dead)S.barrels.splice(i,1);
  const wsCfg=getWaveScaleCfg(),waveCdMult=1+Math.max(0,S.wave-1)*wsCfg.bossCdSpeedPerWave;
  const cmds=S.zombies.filter(z=>z.type==='commander'&&z.hp>0);for(const z of S.zombies){z.buffed=cmds.some(c=>c.id!==z.id&&c.floor===z.floor&&dist2D(z,c)<=95);z.cryoDomeSlow=z.cryoVuln=S.cryoDomes.some(cd=>cd.floor===z.floor&&dist2D(z,cd)<=cd.radius);}
  for(let i=0;i<S.zombies.length;i++){
    const z=S.zombies[i];if(z.knockbackPoiseTimer>0)z.knockbackPoiseTimer=Math.max(0,z.knockbackPoiseTimer-DT);if(z.hitFlash>0)z.hitFlash=Math.max(0,z.hitFlash-DT);else if(dozing(z))continue;if(z.hitSquash>0)z.hitSquash=Math.max(0,z.hitSquash-DT*8);if(z.slowTimer>0)z.slowTimer=Math.max(0,z.slowTimer-DT);if(z.burnTimer>0){z.burnTimer-=DT;z.burnTick+=DT;if(z.burnTick>=0.35){z.burnTick=0;emitFx({k:'char',id:z.id,p:Math.min(1,((DS.fx.char&&DS.fx.char[z.id])||0)+Math.max(0.14,14/z.maxHp))});damageZombie(z,z.burnDmg||10,0,0,false,false,null,null,false,false,{dmgType:'fire',ap:0.05,effectKind:'flame'});if(z.hp<=0)continue;}}if(z.stunTimer>0){z.stunTimer=Math.max(0,z.stunTimer-DT);z.vx*=0.65;z.vy*=0.65;continue;}
    const sm=(z.cryoDomeSlow?0.3:(z.slowTimer>0?0.5:1))*(z.buffed?1.3:1),cdM=(z.enraged?1.45:1)*(z.apex?1.25:1)*((z._isBoss||z._isMiniBoss)?waveCdMult:1);
    if(z.abilityCd>0)z.abilityCd=Math.max(0,z.abilityCd-DT*sm*cdM);if(z.chargeCd>0)z.chargeCd=Math.max(0,z.chargeCd-DT*sm*cdM);
    let doorTgt=null;for(const d of S.blastDoors)if(d.hp>0&&d.floor===z.floor&&Math.hypot(Math.max(d.x,Math.min(z.x,d.x+d.w))-z.x,Math.max(d.y,Math.min(z.y,d.y+d.h))-z.y)<=z.radius+9){doorTgt=d;break;}
    if(doorTgt){z.vx*=0.5;z.vy*=0.5;doorTgt.hp=Math.max(0,doorTgt.hp-z.damage*DT*2.2);doorTgt.hitFlash=0.08;continue;}
    let tgt=null,bd=99999;for(const dc of S.decoys){if(dc.floor!==z.floor)continue;const d=dist2D(dc,z);if(d<220&&d*0.4<bd){bd=d*0.4;tgt=dc;}}for(const pl of S.players){if(!aliveP(pl))continue;const d=(z.floor===pl.floor?0:400)+dist2D(pl,z);if(d<bd){bd=d;tgt=pl;}}for(const t of S.turrets){if(t.floor!==z.floor)continue;const d=dist2D(t,z)*(t.kind==='mech'?0.85:1);if(d<bd){bd=d;tgt=t;}}if(!tgt)tgt=S.players.find(pl=>!pl.dead&&!pl.reconnecting&&!pl.isDrafting)||null;if(!tgt){z.vx*=0.7;z.vy*=0.7;continue;}
    const dtt=dist2D(tgt,z),sf=z.floor===tgt.floor,hitT=(tg,am)=>{if(tg.slots){damagePlayer(tg,am,z.x,z.y);if(z.type==='acid_spiderling'&&Math.random()<0.35)inflictPoison(tg,2);}else if(tg.maxHp===600&&tg.ownerId!==undefined&&!tg.kind){tg.hp-=am;tg.hitFlash=0.1;}else damageTurret(tg,am);};
    const wp=!sf&&DS.map.getStairEntranceWaypoint?DS.map.getStairEntranceWaypoint(z.x,z.y,z.floor,tgt.floor):null,inSt=!!(wp&&wp.onStair);
    if(z._losOk===undefined||(z.id+TK)%4===0)z._losOk=wp?DS.map.hasLOS(z.x,z.y,wp.x,wp.y,z.floor):DS.map.hasLOS(z.x,z.y,tgt.x,tgt.y,z.floor);
    const hasLos=z._losOk;
    if(z.type==='boss_queen'){
      if(z.eggBurstCd>0)z.eggBurstCd=Math.max(0,z.eggBurstCd-DT*sm*cdM);if(z.acidSpitCd>0)z.acidSpitCd=Math.max(0,z.acidSpitCd-DT*sm*cdM);if(z.retreatCd>0)z.retreatCd=Math.max(0,z.retreatCd-DT*sm*cdM);
      if(z.state==='queen_acid_windup'){z.stateTimer-=DT*sm;z.vx*=0.72;z.vy*=0.72;if(z.stateTimer<=0){for(const tg of (z.acidTargets&&z.acidTargets.length?z.acidTargets:[{x:tgt.x,y:tgt.y,r:44}])){const fD=Math.max(0.45,Math.min(0.95,Math.hypot(tg.x-z.x,tg.y-z.y)/245));S.enemyProjectiles.push({x:z.x+Math.cos(z.angle)*14,y:z.y+Math.sin(z.angle)*14,z:z.z+16,floor:z.floor,vx:(tg.x-z.x)/fD,vy:(tg.y-z.y)/fD,dmg:Math.round(18*bossSkillDmgMult()),life:fD,maxLife:fD,color:'#39ff14',isQueenGlob:true,inflictsPoison:true,leavesPool:true});}DS.audio.play('shoot_cryo',true);z.acidTargets=[];z.state=(z.queenPhase===2&&z.nestClaimed)?'queen_nest':'recover';z.stateTimer=0.3;}z.upperAngle=lerpAngle(z.upperAngle,z.angle,0.25);continue;}
      if(z.state==='queen_skitter'){z.stateTimer-=DT;z.vx=z.lungeDirX*z.speed*1.95*sm;z.vy=z.lungeDirY*z.speed*1.95*sm;z.x+=z.vx*DT;z.y+=z.vy*DT;DS.map.resolveCollisions(z,z.radius,S);z.stridePhase+=0.42;if(z.stateTimer<=0)z.state='chase';continue;}
      if(z.queenPhase===2){if(!z.nestClaimed){const nd=Math.hypot(z.nestTargetX-z.x,z.nestTargetY-z.y),a=Math.atan2(z.nestTargetY-z.y,z.nestTargetX-z.x);z.angle=lerpAngle(z.angle,a,0.22);z.upperAngle=z.angle;z.vx=Math.cos(a)*z.speed*sm;z.vy=Math.sin(a)*z.speed*sm;z.x+=z.vx*DT;z.y+=z.vy*DT;DS.map.resolveCollisions(z,Math.min(z.radius,12),S);z.stridePhase+=0.38;z.fleeStuckTimer=(z.fleeStuckTimer||0)+DT;if(z.fleeStuckTimer>=0.45){if(Math.hypot(z.x-(z.fleeLastX||z.x),z.y-(z.fleeLastY||z.y))<6){z.x+=Math.cos(a+0.85*z.slideSign)*14;z.y+=Math.sin(a+0.85*z.slideSign)*14;z.slideSign=-z.slideSign;DS.map.resolveCollisions(z,Math.min(z.radius,10),S);z.fleeTotalStuck=(z.fleeTotalStuck||0)+0.45;}z.fleeStuckTimer=0;z.fleeLastX=z.x;z.fleeLastY=z.y;}if(nd<=48||(z.fleeTotalStuck||0)>=4)establishQueenNest(z);continue;}const pA=S.time*0.65,ptx=z.nestTargetX+Math.cos(pA)*24,pty=z.nestTargetY+Math.sin(pA)*16;if(Math.hypot(ptx-z.x,pty-z.y)>4){const pa=Math.atan2(pty-z.y,ptx-z.x);z.vx=Math.cos(pa)*28;z.vy=Math.sin(pa)*28;z.x+=z.vx*DT;z.y+=z.vy*DT;DS.map.resolveCollisions(z,z.radius,S);z.stridePhase+=0.16;}else{z.vx=0;z.vy=0;}z.angle=lerpAngle(z.angle,Math.atan2(tgt.y-z.y,tgt.x-z.x),0.18);z.upperAngle=z.angle;z.swarmCd=(z.swarmCd||0)-DT*cdM;if(z.swarmCd<=0){z.swarmCd=2.5;const want=Math.min(MAX_ACTIVE_SPIDERLINGS-countActiveSpiderlings(),6+Math.floor(Math.random()*3));for(let k=0;k<want;k++){const sa=Math.random()*Math.PI*2,sd=36+Math.random()*69,sx=z.nestTargetX+Math.cos(sa)*sd,sy=z.nestTargetY+Math.sin(sa)*sd;spawnSpiderling(sx,sy,z.floor,z.id,0.25);emitFx({k:'burst',x:sx,y:sy,z:z.z+2,c:'#39ff14',n:3,s:26});}if(want>0)emitFx({k:'shock',x:z.x,y:z.y,z:z.z,f:z.floor,maxR:62,c:'#39ff14'});}if(!(z.guardianAliveId&&(S.zombies.some(zz=>zz.id===z.guardianAliveId&&zz.hp>0)||S.broodEggs.some(ee=>ee.id===z.guardianAliveId)))){z.guardianAliveId=0;z.guardianCd=Math.max(0,(z.guardianCd||0)-DT);if(z.guardianCd<=0)layGuardianEgg(z);}if(sf&&z.acidSpitCd<=0&&dtt<=390)startQueenAcidSpit(z,tgt,4.5);continue;}
      if(z.state==='recover'){z.stateTimer-=DT;z.vx*=0.8;z.vy*=0.8;if(z.stateTimer<=0)z.state='chase';continue;}if(sf&&dtt<95&&z.retreatCd<=0){const aA=Math.atan2(z.y-tgt.y,z.x-tgt.x),cA=Math.atan2(tgt.y-z.y,tgt.x-z.x);for(let k=-2;k<=2;k++){const a=cA+k*0.22;S.enemyProjectiles.push({x:z.x+Math.cos(a)*14,y:z.y+Math.sin(a)*14,z:z.z+10,floor:z.floor,vx:Math.cos(a)*165,vy:Math.sin(a)*165,dmg:Math.round(10*bossSkillDmgMult()),life:0.55,color:'#d6ffbf',isWebAcid:true,leavesPool:false});}z.lungeDirX=Math.cos(aA);z.lungeDirY=Math.sin(aA);z.angle=cA;z.state='queen_skitter';z.stateTimer=0.55;z.retreatCd=9;DS.audio.play('dash',true);emitFx({k:'shock',x:z.x,y:z.y,z:z.z,f:z.floor,maxR:48,c:'#d6ffbf'});continue;}if(z.eggBurstCd<=0&&countActiveSpiderlings()<=MAX_ACTIVE_SPIDERLINGS-3){launchQueenFourEggBurst(z);z.eggBurstCd=13;}if(sf&&z.acidSpitCd<=0&&dtt<280){startQueenAcidSpit(z,tgt,5.5);continue;}
    }
    if(z.type==='brood_guardian'){
      if(z.state==='guardian_slam_windup'){z.stateTimer-=DT*sm;z.vx*=0.68;z.vy*=0.68;if(z.stateTimer<=0){emitFx({k:'shock',x:z.x,y:z.y,z:z.z,f:z.floor,maxR:62,c:'#39ff14'});DS.audio.play('boss',true);for(const pl of S.players)if(aliveP(pl)&&pl.floor===z.floor&&dist2D(pl,z)<=62){damagePlayer(pl,z.damage,z.x,z.y,false,145);inflictPoison(pl,3);}for(const t of S.turrets)if(t.floor===z.floor&&dist2D(t,z)<=62)damageTurret(t,z.damage*1.4);for(let k=0;k<3;k++){const pa=z.angle+k*(Math.PI*2/3);spawnAcidPool(z.x+Math.cos(pa)*34,z.y+Math.sin(pa)*34,z.floor,26,4.5,true);}z.state='recover';z.stateTimer=0.42;}continue;}
      if(z.state==='guardian_charge_windup'){z.stateTimer-=DT*sm;z.vx*=0.7;z.vy*=0.7;if(z.stateTimer<=0){z.state='guardian_charge';z.stateTimer=0.45;z.chargeHitIds=[];z.vx=z.lungeDirX*185;z.vy=z.lungeDirY*185;DS.audio.play('dash',true);}continue;}
      if(z.state==='guardian_charge'){z.stateTimer-=DT;z.vx=z.lungeDirX*185*sm;z.vy=z.lungeDirY*185*sm;z.stridePhase+=0.42;if(S.tick%2===0)emitFx({k:'burst',x:z.x,y:z.y,z:z.z+4,c:'#39ff14',n:3,s:30});const ox=z.x,oy=z.y;let hw=false;for(let s=0;s<3;s++){z.x+=(z.vx*DT)/3;z.y+=(z.vy*DT)/3;if(DS.map.resolveCollisions(z,z.radius,S))hw=true;}for(const pl of S.players)if(aliveP(pl)&&pl.floor===z.floor&&!z.chargeHitIds.includes('p'+pl.id)&&dist2D(pl,z)<=z.radius+13){z.chargeHitIds.push('p'+pl.id);damagePlayer(pl,Math.round(z.damage*1.3),z.x,z.y,false,165);inflictPoison(pl,2.5);}for(const t of S.turrets)if(t.floor===z.floor&&!z.chargeHitIds.includes('t'+t.id)&&dist2D(t,z)<=z.radius+(t.kind==='mech'?18:9)){z.chargeHitIds.push('t'+t.id);damageTurret(t,Math.round(z.damage*1.3));}if((hw&&Math.hypot(z.x-ox,z.y-oy)<0.8)||z.stateTimer<=0){z.state='recover';z.stateTimer=0.32;z.vx=0;z.vy=0;}continue;}
      if(z.state==='chase'&&sf){if(z.abilityCd<=0&&dtt<62){z.angle=Math.atan2(tgt.y-z.y,tgt.x-z.x);z.state='guardian_slam_windup';z.stateTimer=0.65;z.maxStateTimer=0.65;z.abilityCd=3.2;continue;}if((z.chargeCd||0)<=0&&dtt>=75&&dtt<=165&&hasLos){const a=Math.atan2(tgt.y-z.y,tgt.x-z.x);z.lungeDirX=Math.cos(a);z.lungeDirY=Math.sin(a);z.angle=a;z.state='guardian_charge_windup';z.stateTimer=0.75;z.maxStateTimer=0.75;z.chargeCd=5.5;continue;}}
    }
    let isD=false;
    if(z.state==='brute_slam_windup'){z.stateTimer-=DT*sm;z.vx=0;z.vy=0;if(z.stateTimer<=0){emitFx({k:'shock',x:z.x,y:z.y,z:z.z,f:z.floor,maxR:80,c:'#ff5252',heavy:true});emitFx({k:'roar'});DS.audio.play('boss',true);for(const pl of S.players)if(aliveP(pl)&&pl.floor===z.floor&&dist2D(pl,z)<=80){damagePlayer(pl,Math.round(30*bossSkillDmgMult()),z.x,z.y);emitFx({k:'stun',id:pl.id});}for(const t of S.turrets)if(t.floor===z.floor&&dist2D(t,z)<=80)damageTurret(t,45);z.state='recover';z.stateTimer=0.5;z.abilityCd=3.5;}}
    else if(z.state==='brute_charge_windup'||z.state==='stalker_dash_windup'||z.state==='leap_windup'){z.stateTimer-=DT*sm;z.vx*=0.7;z.vy*=0.7;if(z.stateTimer<=0){const l=z.state==='leap_windup',st=z.state==='stalker_dash_windup';z.state=l?'leap':st?'stalker_dash':'brute_charge';z.stateTimer=l?0.28:st?0.34:0.62;const s=(l?210:st?245:195)*(z.enraged?1.2:1);z.vx=z.lungeDirX*s;z.vy=z.lungeDirY*s;}}
    else if(z.state==='brute_charge'||z.state==='stalker_dash'||z.state==='leap'){isD=true;z.stateTimer-=DT;if(z.type==='boss_stalker'&&S.tick%2===0)spawnAfterimage(z);const s=(z.state==='leap'?210:z.state==='stalker_dash'?245:195)*(z.enraged?1.2:1);z.vx=z.lungeDirX*s*sm;z.vy=z.lungeDirY*s*sm;if(sf&&dtt<=z.attackRange+(tgt.kind==='mech'?14:5)){hitT(tgt,z.damage*1.25);if(z.state==='brute_charge')emitFx({k:'shock',x:z.x,y:z.y,z:z.z,f:z.floor,maxR:72,c:'#ff5252'});z.state='recover';z.stateTimer=0.36;}else if(z.stateTimer<=0){if(z.state==='brute_charge'){emitFx({k:'shock',x:z.x,y:z.y,z:z.z,f:z.floor,maxR:72,c:'#ff5252'});for(const pl of S.players)if(aliveP(pl)&&pl.floor===z.floor&&dist2D(pl,z)<=72)damagePlayer(pl,Math.round(24*bossSkillDmgMult()),z.x,z.y);}z.state='recover';z.stateTimer=0.3;}}
    else if(z.state==='queen_spit_windup'){z.stateTimer-=DT*sm;z.vx*=0.72;z.vy*=0.72;if(z.stateTimer<=0){for(const o of (z.enraged?[-0.36,-0.18,0,0.18,0.36]:[-0.24,0,0.24])){const a=z.angle+o;S.enemyProjectiles.push({x:z.x+Math.cos(a)*10,y:z.y+Math.sin(a)*10,z:z.z+10,floor:z.floor,vx:Math.cos(a)*145,vy:Math.sin(a)*145,dmg:Math.round(16*bossSkillDmgMult()),life:1.3,leavesPool:true});}z.state='recover';z.stateTimer=0.34;}}
    else if(z.state==='overlord_slam_windup'){z.stateTimer-=DT*sm;z.vx*=0.7;z.vy*=0.7;if(z.stateTimer<=0){emitFx({k:'shock',x:z.x,y:z.y,z:z.z,f:z.floor,maxR:88,c:'#ffaa33',heavy:true});DS.audio.play('boss',true);for(const pl of S.players)if(aliveP(pl)&&pl.floor===z.floor&&dist2D(pl,z)<=88)damagePlayer(pl,Math.round(30*bossSkillDmgMult()),z.x,z.y);for(const t of S.turrets)if(t.floor===z.floor&&dist2D(t,z)<=88)damageTurret(t,45);z.state='recover';z.stateTimer=0.38;}}
    else if(z.state==='goliath_barrage_windup'){z.stateTimer-=DT*sm;z.vx*=0.7;z.vy*=0.7;if(z.stateTimer<=0){for(let k=-2;k<=2;k++){const a=z.angle+k*0.14;S.enemyProjectiles.push({x:z.x+Math.cos(a)*16,y:z.y+Math.sin(a)*16,z:z.z+16,floor:z.floor,vx:Math.cos(a)*195,vy:Math.sin(a)*195,dmg:Math.round(18*bossSkillDmgMult()),life:1.2,leavesPool:false,color:'#38d2ff'});}DS.audio.play('Laser Blast 5',true);z.state='recover';z.stateTimer=0.4;}}
    else if(z.state==='archon_laser_windup'){z.stateTimer-=DT*sm;z.vx*=0.7;z.vy*=0.7;if(z.stateTimer<=0){const a=z.angle,ex=z.x+Math.cos(a)*260,ey=z.y+Math.sin(a)*260;emitFx({k:'beam',x1:z.x,y1:z.y,z1:z.z+20,x2:ex,y2:ey,z2:z.z+12,c:'#d96bff'});DS.audio.play('Laser Blast 5',true);for(const pl of S.players)if(aliveP(pl)&&pl.floor===z.floor){const dx=ex-z.x,dy=ey-z.y,tt=Math.max(0,Math.min(1,((pl.x-z.x)*dx+(pl.y-z.y)*dy)/(dx*dx+dy*dy)));if(Math.hypot(pl.x-(z.x+tt*dx),pl.y-(z.y+tt*dy))<=16)damagePlayer(pl,Math.round(32*bossSkillDmgMult()),z.x,z.y);}z.state='recover';z.stateTimer=0.45;}}
    else if(z.state==='spit_windup'){z.stateTimer-=DT*sm;z.vx*=0.75;z.vy*=0.75;if(z.stateTimer<=0){const a=Math.atan2(tgt.y-z.y,tgt.x-z.x),spitSpd=231*Math.min(1.2,1+0.02*(S.wave-1));S.enemyProjectiles.push({x:z.x+Math.cos(a)*6,y:z.y+Math.sin(a)*6,z:z.z+9,floor:z.floor,vx:Math.cos(a)*spitSpd,vy:Math.sin(a)*spitSpd,dmg:z.damage,life:0.95,leavesPool:false});z.abilityCd=2.6;z.state='recover';z.stateTimer=0.35;}}
    else if(z.state==='windup'){z.stateTimer-=DT*sm;z.vx*=0.72;z.vy*=0.72;if(z.stateTimer<=0){z.state='lunge';z.stateTimer=0.14;z.vx=z.lungeDirX*148*sm;z.vy=z.lungeDirY*148*sm;}}
    else if(z.state==='lunge'){z.stateTimer-=DT;if(sf&&dtt<=z.attackRange+(tgt.kind==='mech'?14:5)){hitT(tgt,z.damage);if(tgt.slots&&!z._isBoss&&!z._isMiniBoss)emitFx({k:'grab',id:tgt.id});z.state='recover';z.stateTimer=0.36/sm;}else if(z.stateTimer<=0){z.state='recover';z.stateTimer=0.24/sm;}}
    else if(z.state==='recover'){z.stateTimer-=DT;z.vx*=0.8;z.vy*=0.8;if(z.stateTimer<=0)z.state='chase';}
    else{
      if(z.type==='boss_brute'&&sf&&z.abilityCd<=0&&dtt<70){z.state='brute_slam_windup';z.stateTimer=0.9;z.maxStateTimer=0.9;}
      else if(((z.type==='boss_brute'&&z.enraged)||z.type==='mini_juggernaut')&&sf&&z.abilityCd<=0&&dtt<175&&hasLos){const a=Math.atan2(tgt.y-z.y,tgt.x-z.x);z.lungeDirX=Math.cos(a);z.lungeDirY=Math.sin(a);z.angle=a;z.state='brute_charge_windup';z.stateTimer=0.95;z.maxStateTimer=0.95;z.abilityCd=4.6;}
      else if(z.type==='mini_weaver'&&sf&&z.abilityCd<=0){if(z.abilityPhase%2===0&&dtt<185){z.angle=Math.atan2(tgt.y-z.y,tgt.x-z.x);z.state='queen_spit_windup';z.stateTimer=0.9;z.maxStateTimer=0.9;z.abilityCd=3.8;}else{emitFx({k:'shock',x:z.x,y:z.y,z:z.z,f:z.floor,maxR:42,c:'#70e866'});if(S.zombies.length<cap()-2){const s1=spawnZombie('runner',z.x-12,z.y+8,z.floor);if(s1)s1._isSummoned=true;const s2=spawnZombie('runner',z.x+12,z.y+8,z.floor);if(s2)s2._isSummoned=true;}z.abilityCd=5;}z.abilityPhase++;}
      else if(z.type==='boss_stalker'&&sf&&z.abilityCd<=0&&dtt<155&&hasLos){const a=Math.atan2(tgt.y-z.y,tgt.x-z.x);z.lungeDirX=Math.cos(a);z.lungeDirY=Math.sin(a);z.angle=a;z.state='stalker_dash_windup';z.stateTimer=0.85;z.maxStateTimer=0.85;z.abilityCd=3;}
      else if(z.type==='boss_overlord'&&z.abilityCd<=0){if(z.abilityPhase%2===0){for(const o of [[-24,-12],[0,0],[24,12]])S.mortars.push({x:tgt.x+o[0],y:tgt.y+o[1],floor:tgt.floor,radius:36,timer:1.05,maxTimer:1.05});DS.audio.play('boss',true);z.abilityCd=4;}else if(sf&&dtt<105){z.state='overlord_slam_windup';z.stateTimer=1.05;z.maxStateTimer=1.05;z.abilityCd=4;}z.abilityPhase++;}
      else if(z.type==='boss_goliath'&&z.abilityCd<=0){if(z.abilityPhase%2===0&&sf&&dtt<195){z.angle=Math.atan2(tgt.y-z.y,tgt.x-z.x);z.state='goliath_barrage_windup';z.stateTimer=0.95;z.maxStateTimer=0.95;z.abilityCd=3.6;}else{for(const o of [[-28,-14],[28,-14],[-28,14],[28,14]])S.mortars.push({x:tgt.x+o[0],y:tgt.y+o[1],floor:tgt.floor,radius:32,timer:0.95,maxTimer:0.95});DS.audio.play('boss',true);z.abilityCd=4.4;}z.abilityPhase++;}
      else if(z.type==='boss_archon'&&z.abilityCd<=0){if(z.abilityPhase%3===0&&(!sf||dtt>140)){emitFx({k:'shock',x:z.x,y:z.y,z:z.z,f:z.floor,maxR:45,c:'#d96bff'});const sp=DS.map.findSafeTeleportSpot(tgt.x,tgt.y,tgt.floor,z.radius,S);z.floor=tgt.floor;z.z=tgt.floor*C.FLOOR_HEIGHT;z.x=sp.x;z.y=sp.y;DS.map.resolveCollisions(z,z.radius,S);DS.audio.play('teleport',true);emitFx({k:'shock',x:z.x,y:z.y,z:z.z,f:z.floor,maxR:52,c:'#d96bff'});z.abilityCd=3.4;}else if(z.abilityPhase%3===1&&sf){const a=Math.atan2(tgt.y-z.y,tgt.x-z.x);z.lungeDirX=Math.cos(a);z.lungeDirY=Math.sin(a);z.angle=a;z.state='archon_laser_windup';z.stateTimer=1.1;z.maxStateTimer=1.1;z.abilityCd=3.8;}else{if(S.zombies.length<cap()-2){const s1=spawnZombie('phalanx',z.x-12,z.y,z.floor);if(s1)s1._isSummoned=true;const s2=spawnZombie('leaper',z.x+12,z.y,z.floor);if(s2)s2._isSummoned=true;}z.abilityCd=4.8;}z.abilityPhase++;}
      else if(z.type==='spawner'&&z.abilityCd<=0){if(S.zombies.length<cap()-2){const s1=spawnZombie('runner',z.x-10,z.y+6,z.floor);if(s1)s1._isSummoned=true;const s2=spawnZombie('runner',z.x+10,z.y+6,z.floor);if(s2)s2._isSummoned=true;}z.abilityCd=6.5;}
      else if(z.type==='leaper'&&sf&&z.abilityCd<=0&&dtt>32&&dtt<92&&hasLos){const a=Math.atan2(tgt.y-z.y,tgt.x-z.x);z.lungeDirX=Math.cos(a);z.lungeDirY=Math.sin(a);z.angle=a;z.state='leap_windup';z.stateTimer=0.28;z.abilityCd=3.4;}
      else if(z.type==='spitter'&&sf&&z.abilityCd<=0&&dtt>48&&dtt<145&&hasLos){z.angle=Math.atan2(tgt.y-z.y,tgt.x-z.x);z.state='spit_windup';z.stateTimer=0.34;}
      else if(sf&&dtt<=z.attackRange+(tgt.kind==='mech'?14:3)){z.state='windup';z.stateTimer=z.type==='acid_spiderling'?0.08:0.14;const a=Math.atan2(tgt.y-z.y,tgt.x-z.x);z.lungeDirX=Math.cos(a);z.lungeDirY=Math.sin(a);z.angle=a;}
      else{
        let dx=0,dy=0;const spd=z.speed*sm;
        if(wp){
          if(wp.onStair){const tX=wp.exitX-z.x,tY=wp.exitY-z.y,m=Math.hypot(tX,tY)||1;dx=tX/m;dy=tY/m;z.vx=dx*spd;z.vy=dy*spd;}
          else if(hasLos){const d=Math.hypot(wp.x-z.x,wp.y-z.y)||1;[dx,dy]=lanes(z,(wp.x-z.x)/d,(wp.y-z.y)/d,dtt);z.vx=z.vx*0.78+dx*spd*0.22;z.vy=z.vy*0.78+dy*spd*0.22;}
          else{const fl=DS.map.getFlowDir(z.x,z.y,z.floor,tgt.floor);if(fl){dx=fl.dx;dy=fl.dy;}else{const d=Math.hypot(wp.x-z.x,wp.y-z.y)||1;dx=(wp.x-z.x)/d;dy=(wp.y-z.y)/d;}z.vx=z.vx*0.8+dx*spd*0.2;z.vy=z.vy*0.8+dy*spd*0.2;}
        }else if(dtt<200&&hasLos){const d=dtt||1;[dx,dy]=lanes(z,(tgt.x-z.x)/d,(tgt.y-z.y)/d,dtt);z.vx=z.vx*0.8+dx*spd*0.2;z.vy=z.vy*0.8+dy*spd*0.2;}
        else{const fl=DS.map.getFlowDir(z.x,z.y,z.floor,tgt.floor);if(fl){dx=fl.dx;dy=fl.dy;}else{const d=dtt||1;dx=(tgt.x-z.x)/d;dy=(tgt.y-z.y)/d;}z.vx=z.vx*0.8+dx*spd*0.2;z.vy=z.vy*0.8+dy*spd*0.2;}
        if(!inSt&&(i+TK)%4===0)separate(z);
        if(Math.hypot(z.vx,z.vy)>4){z.angle=lerpAngle(z.angle,Math.atan2(z.vy,z.vx),0.25);z.stridePhase+=(spd/45)*(z.type==='acid_spiderling'?0.3:0.22);}
      }
    }
    z.upperAngle=lerpAngle(z.upperAngle,z.angle,0.2);const ox=z.x,oy=z.y;
    if(isD){let hW=false;for(let s=0;s<3;s++){z.x+=(z.vx*DT)/3;z.y+=(z.vy*DT)/3;if(DS.map.resolveCollisions(z,z.radius,S))hW=true;}if(hW&&Math.hypot(z.x-ox,z.y-oy)<0.8){z.state='recover';z.stateTimer=0.3;z.vx=0;z.vy=0;}}
    else{z.x+=z.vx*DT;z.y+=z.vy*DT;DS.map.resolveCollisions(z,z.radius,S);if(z.state==='chase'&&Math.hypot(z.x-ox,z.y-oy)<0.14){z.stuckCount++;if(z.stuckCount>12){z.slideSign=-z.slideSign;z.stuckCount=0;}z.x+=-Math.sin(z.angle)*z.slideSign*1.4;z.y+=Math.cos(z.angle)*z.slideSign*1.4;DS.map.resolveCollisions(z,z.radius,S);}else z.stuckCount=0;}
    if((z._isBoss||z._isMiniBoss)&&z.state==='chase'){z.bossStuckTimer=(z.bossStuckTimer||0)+DT;if(z.bossStuckTimer>=0.4){if(Math.hypot(z.x-(z.bossLastX||z.x),z.y-(z.bossLastY||z.y))<2.2){if(wp){z.x+=((wp.onStair?wp.exitX:wp.x)-z.x)*0.4;z.y+=((wp.onStair?wp.exitY:wp.y)-z.y)*0.4;}else{const a=Math.atan2(tgt.y-z.y,tgt.x-z.x);z.x+=Math.cos(a+0.6*z.slideSign)*6;z.y+=Math.sin(a+0.6*z.slideSign)*6;z.slideSign=-z.slideSign;}DS.map.resolveCollisions(z,Math.min(z.radius,8),S);}z.bossStuckTimer=0;z.bossLastX=z.x;z.bossLastY=z.y;}}
  }
  for(let i=S.zombies.length-1;i>=0;i--)if(S.zombies[i].hp<=0)S.zombies.splice(i,1);
  for(let i=S.pickups.length-1;i>=0;i--){
    const pk=S.pickups[i];pk.bob+=DT*4;pk.ttl-=DT;if(pk.ttl<=0){S.pickups.splice(i,1);continue;}
    if(pk.type==='supply_chest'){let capP=null;for(const pl of S.players)if(aliveP(pl)&&pl.floor===pk.floor&&dist2D(pk,pl)<=28){capP=pl;break;}if(capP){pk.captureProg=(pk.captureProg||0)+DT/(pk.captureTime||2.5);if(pk.captureProg>=1){claimMysteryChest(pk,capP);S.pickups.splice(i,1);}}else pk.captureProg=Math.max(0,(pk.captureProg||0)-DT*0.25);continue;}
    for(const pl of S.players){if(!aliveP(pl)||pk.floor!==pl.floor)continue;if(dist2D(pk,pl)<15){
      if(pk.type==='weapon_crate'){DS.audio.play('pickup',true);const wd=DS.WEAPONS[pk.weaponKey],si=!pl.slots[0]?0:!pl.slots[1]?1:(pl.activeSlot<2?pl.activeSlot:0);pl.slots[si]={key:pk.weaponKey,ammo:wd.magSize,tier:0,elements:{}};const ef=getSlotEff(pl,pl.slots[si]);if(ef)pl.slots[si].ammo=ef.magSize;pl.activeSlot=si;pl.reloading=false;pl.reloadTimer=0;emitFx({k:'burst',x:pk.x,y:pk.y,z:pk.z,c:wd.color,n:12,s:45});if(pl.id===DS.net.localPlayerId)DS.ui.showToast('EQUIPPED ' + wd.name + '!');}
      else if(pk.type==='medkit'){DS.audio.play('pickup',true);pl.hp=Math.min(pl.maxHp,pl.hp+45);pl.armor=Math.min(pl.maxArmor,pl.armor+25);pl.poisonTimer=0;emitFx({k:'burst',x:pk.x,y:pk.y,z:pk.z,c:'#34c768',n:10,s:36});}
      else if(pk.type==='candle'){DS.audio.play('pickup',true);pl.candles=Math.min(3,(pl.candles||0)+1);emitFx({k:'burst',x:pk.x,y:pk.y,z:pk.z,c:'#ffaa44',n:8,s:30});if(pl.id===DS.net.localPlayerId)DS.ui.showToast('CANDLE ACQUIRED! [C] TO PLACE');}
      S.pickups.splice(i,1);break;
    }}
  }
}

function updateFX(){
  TK++;buildGrid();if(DS.state.bullets.length>250)DS.state.bullets.splice(0,DS.state.bullets.length-250);
  const DT=C.DT,S=DS.state,fx=DS.fx,lP=byId(S.players,DS.net.localPlayerId)||S.players[0];if(!lP)return;
  let p=lP;if(lP.dead){const am=S.players.find(aliveP)||S.players.find(m=>!m.dead&&!m.reconnecting);if(am){p=am;fx.spectatingName=am.name;}}else fx.spectatingName='';
  const lx=Math.cos(p.upperAngle)*18,ly=Math.sin(p.upperAngle)*13;
  fx.cam.x+=(Math.max(C.VIEW_W*0.45,Math.min(DS.map.width-C.VIEW_W*0.45,p.x+lx))-fx.cam.x)*0.14;
  fx.cam.y+=(Math.max(85,Math.min(DS.map.height-65,p.y+ly))-fx.cam.y)*0.14;
  fx.cam.z+=(p.z-fx.cam.z)*0.16;if(fx.shake>0)fx.shake=Math.max(0,fx.shake-0.18);
  if(S.mapId==='city'){
    const h=DS.map.CITY_HOTEL_BLDG,a=DS.map.CITY_ARMORY_BLDG;
    const inH=p.x>=h.x&&p.x<=h.x+h.w&&p.y>=h.y&&p.y<=h.y+h.h,inA=p.x>=a.x&&p.x<=a.x+a.w&&p.y>=a.y&&p.y<=a.y+a.h;
    fx.floorAlphas[0]=1;fx.floorAlphas[1]+=(((p.floor>=1)?1.0:((inH||inA)?0.28:0.85))-fx.floorAlphas[1])*0.14;fx.floorAlphas[2]=0;fx.mainRoofAlpha=0;fx.outpostRoofAlpha=0;
  }else if(S.mapId==='outpost'){
    fx.mainRoofAlpha=0;fx.outpostRoofAlpha=0;const inT=p.x>=DS.map.WATCHTOWER.x&&p.x<=DS.map.WATCHTOWER.x+DS.map.WATCHTOWER.w&&p.y>=DS.map.WATCHTOWER.y&&p.y<=DS.map.WATCHTOWER.y+DS.map.WATCHTOWER.h;
    fx.floorAlphas[0]=1;fx.floorAlphas[1]+=(((p.floor>=1||!inT)?1:0.25)-fx.floorAlphas[1])*0.14;fx.floorAlphas[2]=0;
  }else{fx.mainRoofAlpha=0;fx.outpostRoofAlpha=0;fx.floorAlphas=[1,0,0];}
  const oc=DS.map.getOverclockPos(S.mapId);if(S.tick%18===0&&p.floor===oc.floor)spawnBurst(oc.x,oc.y,10,'#38d2ff',1,16);
  if(S.mapId==='city'&&S.wave>=11&&fx.running&&DS.settings.gfxMode!=='phone'){while(fx.rainDrops.length<55)fx.rainDrops.push({x:Math.random()*C.VIEW_W,y:Math.random()*C.VIEW_H,spd:170+Math.random()*60});for(const rd of fx.rainDrops){rd.x-=38*DT;rd.y+=rd.spd*DT;if(rd.y>C.VIEW_H){rd.y=-6;rd.x=Math.random()*(C.VIEW_W+40);}}}else fx.rainDrops.length=0;
  for(let i=0;i<MAX_PARTICLES;i++){const pt=particlePool[i];if(!pt.active)continue;if(pt.kind==='spark'){pt.tx2=pt.tx1;pt.ty2=pt.ty1;pt.tx1=pt.tx0;pt.ty1=pt.ty0;pt.tx0=pt.x;pt.ty0=pt.y;}if(pt.kind==='ember'){pt.vx*=Math.exp(-1.2*DT);pt.vy*=Math.exp(-1.2*DT);pt.vz-=60*DT;pt.x+=pt.vx*DT;pt.y+=pt.vy*DT;pt.z+=pt.vz*DT;if(pt.z<pt.floorZ){pt.z=pt.floorZ;pt.vz=-pt.vz*0.22;}}else if(pt.kind==='spark'||pt.kind==='rubble'||pt.kind==='ice'){const rock=pt.kind==='rubble',ice=pt.kind==='ice',drag=rock?0.42:ice?1.6:2.2;pt.vx*=Math.exp(-drag*DT);pt.vy*=Math.exp(-drag*DT);pt.vz-=1900*(rock?1:ice?0.6:0.45)*DT;pt.x+=pt.vx*DT;pt.y+=pt.vy*DT;pt.z+=pt.vz*DT;pt.rot+=pt.spin*DT;if(pt.z<=pt.floorZ){pt.z=pt.floorZ;if(rock&&Math.abs(pt.vz)>140){pt.vz=-pt.vz*(0.32+Math.random()*0.04);pt.vx*=0.72;pt.vy*=0.72;}else if(!rock&&pt.kind==='spark'&&pt.vz<-45){pt.vz=-pt.vz*0.45;pt.vx*=0.7;pt.vy*=0.7;}else{pt.vz=0;pt.vx*=rock?0.82:0.58;pt.vy*=rock?0.82:0.58;pt.grounded=true;}}}else{pt.x+=pt.vx*DT;pt.y+=pt.vy*DT;pt.vz-=120*DT;pt.z=Math.max(0,pt.z+pt.vz*DT);}pt.life-=DT;if(pt.life<=0)pt.active=false;}
  for(let i=0;i<MAX_DMGNUMS;i++){const d=dmgNumPool[i];if(!d.active)continue;d.z+=d.vy*DT;d.life-=DT;if(d.life<=0)d.active=false;}
  for(let i=fx.casings.length-1;i>=0;i--){const c=fx.casings[i];c.x+=c.vx*DT;c.y+=c.vy*DT;c.vz-=190*DT;c.z+=c.vz*DT;c.rot=(c.rot||0)+(c.vrot||10)*DT;if(c.z<=c.floorZ){c.z=c.floorZ;c.vz=-c.vz*0.35;c.vx*=0.55;c.vy*=0.55;c.vrot*=0.4;}c.life-=DT;if(c.life<=0)fx.casings.splice(i,1);}
  for(let i=fx.magDrops.length-1;i>=0;i--){const m=fx.magDrops[i];m.x+=m.vx*DT;m.y+=m.vy*DT;m.vz-=210*DT;m.z+=m.vz*DT;m.rot+=m.vrot*DT;if(m.z<=m.floorZ){m.z=m.floorZ;m.vz=-m.vz*0.25;m.vx*=0.5;m.vy*=0.5;m.vrot*=0.2;}m.life-=DT;if(m.life<=0)fx.magDrops.splice(i,1);}
  for(let i=fx.afterimages.length-1;i>=0;i--){fx.afterimages[i].life-=DT;if(fx.afterimages[i].life<=0)fx.afterimages.splice(i,1);}
  for(let i=fx.muzzleFlashes.length-1;i>=0;i--){fx.muzzleFlashes[i].life-=DT;if(fx.muzzleFlashes[i].life<=0)fx.muzzleFlashes.splice(i,1);}
  for(let i=fx.shockwaves.length-1;i>=0;i--){const sw=fx.shockwaves[i];sw.life-=DT;const age=1-Math.max(0,sw.life)/(sw.maxLife||0.5),ease=1-Math.pow(1-age,3);sw.r=sw.startR+(sw.maxR-sw.startR)*ease;sw.alpha=Math.max(0,Math.min(1,1-age*0.92));sw.step=Math.min(4,Math.floor(age*5));if(sw.life<=0)fx.shockwaves.splice(i,1);}
  for(let i=fx.beams.length-1;i>=0;i--){fx.beams[i].life-=DT;if(fx.beams[i].life<=0)fx.beams.splice(i,1);}
  for(let i=fx.explosions.length-1;i>=0;i--){const ex=fx.explosions[i];ex.life-=DT;const age=1-Math.max(0,ex.life)/(ex.maxLife||0.7);ex.r=ex.maxR*(1-Math.pow(1-age,3));if(ex.life<=0)fx.explosions.splice(i,1);}
  for(let i=fx.explosionLights.length-1;i>=0;i--){fx.explosionLights[i].life-=DT;if(fx.explosionLights[i].life<=0)fx.explosionLights.splice(i,1);}
  for(let i=fx.dashTrails.length-1;i>=0;i--){fx.dashTrails[i].life-=DT;if(fx.dashTrails[i].life<=0)fx.dashTrails.splice(i,1);}
  for(let i=fx.smokeTrails.length-1;i>=0;i--){const sm=fx.smokeTrails[i];if(sm.delay>0){sm.delay-=DT;continue;}sm.x+=((sm.vx||0)+Math.sin(S.time*1.3+(sm.seed||0))*5)*DT;sm.y+=(sm.vy||0)*DT;sm.z+=(sm.vz||0)*DT;sm.vx=(sm.vx||0)*Math.exp(-1.5*DT);sm.vy=(sm.vy||0)*Math.exp(-1.5*DT);sm.vz=Math.max(0,(sm.vz||0)-18*DT);sm.life-=DT;if(sm.life<=0)fx.smokeTrails.splice(i,1);}
  for(let i=fx.decals.length-1;i>=0;i--){const d=fx.decals[i];if(d.life===undefined)continue;d.life-=DT;if(d.life<=0)fx.decals.splice(i,1);}
  if(fx.bannerTimer>0){fx.bannerTimer-=DT;if(fx.bannerTimer<=0)document.getElementById('wave-toast').classList.add('hidden');}
}
function resetFX(){for(let i=0;i<MAX_PARTICLES;i++)particlePool[i].active=false;for(let i=0;i<MAX_DMGNUMS;i++)dmgNumPool[i].active=false;DS.fx.casings=[];DS.fx.magDrops=[];DS.fx.afterimages=[];DS.fx.decals=[];DS.fx.shockwaves=[];DS.fx.muzzleFlashes=[];DS.fx.beams=[];DS.fx.explosions=[];DS.fx.explosionLights=[];DS.fx.rainDrops=[];DS.fx.dashTrails=[];DS.fx.smokeTrails=[];DS.fx.deaths=[];DS.fx.char={};DS.fx.spectatingName='';}
DS.sim={createInitialState,setupMapObjects,step,stepGuestClient,updateFX,resetFX,handleFx,endMatch,handleMatchEnd,getTurretSlotsUsed,getFuseCandidate,fuseTurrets,summonTestMech,getNearestBlastDoor,sealBlastDoor,triggerEmpTransformer,syncMusicForWave,openDraft,openPlayerDraft,triggerSquadDraft,applyDraftChoice,rerollPlayerDraft,salvagePlayerDraft,canSlotAcceptElem,recalcPlayerStats,getSlotEff,getCardRank,getCardVal,pickDraftPerk,tickDraft,spawnZombie,getActiveSlot,isNearOverclock,isNearArmory,buyArmoryWeapon,swapSlot,triggerReload,triggerDash,upgradeWeapon,placeCandle,triggerPing,useGadget,throwGrenade,triggerSkill,findAimTarget,hasTargetInCone,spawnBurst};
})();