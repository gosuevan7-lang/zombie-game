(() => {
  'use strict';

  const DS = window.DS;
  const C = DS.CONST;

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d', { alpha:false });
  ctx.imageSmoothingEnabled = false;

  const lightCanvas = document.createElement('canvas');
  lightCanvas.width = C.VIEW_W; lightCanvas.height = C.VIEW_H;
  const lightCtx = lightCanvas.getContext('2d');

  const radarCanvas = document.getElementById('radarCanvas');
  const radarCtx = radarCanvas.getContext('2d');

  // Guard touch scroll & callouts ONLY during active gameplay
  const wrap = document.getElementById('game-wrap');
  const blockCombatTouch = e => {
    if (!DS.fx.running || DS.fx.paused || DS.ui.isAnyModalOpen()) return;
    if (e.target.closest('button, input, select, .modal-scroll')) return;
    if (e.cancelable) e.preventDefault();
  };
  wrap.addEventListener('touchstart', blockCombatTouch, { passive:false });
  wrap.addEventListener('touchmove', blockCombatTouch, { passive:false });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  document.getElementById('controls-layer').addEventListener('contextmenu', e => e.preventDefault());

  const FONT_3X5 = {
    'A':[2,5,7,5,5],'B':[6,5,6,5,6],'C':[3,4,4,4,3],'D':[6,5,5,5,6],'E':[7,4,6,4,7],'F':[7,4,6,4,4],
    'G':[3,4,5,5,3],'H':[5,5,7,5,5],'I':[7,2,2,2,7],'J':[1,1,1,5,2],'K':[5,5,6,5,5],'L':[4,4,4,4,7],
    'M':[5,7,5,5,5],'N':[6,5,5,5,5],'O':[2,5,5,5,2],'P':[6,5,6,4,4],'Q':[2,5,5,7,3],'R':[6,5,6,5,5],
    'S':[3,4,2,1,6],'T':[7,2,2,2,2],'U':[5,5,5,5,7],'V':[5,5,5,5,2],'W':[5,5,5,7,5],'X':[5,5,2,5,5],
    'Y':[5,5,2,2,2],'Z':[7,1,2,4,7],'0':[7,5,5,5,7],'1':[2,6,2,2,7],'2':[6,1,2,4,7],'3':[6,1,2,1,6],
    '4':[5,5,7,1,1],'5':[7,4,6,1,6],'6':[3,4,7,5,7],'7':[7,1,2,2,2],'8':[7,5,7,5,7],'9':[7,5,7,1,6],
    '-':[0,0,7,0,0],'_':[0,0,0,0,7],'.':[0,0,0,0,2],':':[0,2,0,2,0],'$':[3,6,2,3,6],'@':[2,7,5,4,3],
    '!':[2,2,2,0,2],'+':[0,2,7,2,0],'[':[6,4,4,4,6],']':[3,1,1,1,3],' ':[0,0,0,0,0]
  };
  function drawPixelText(c2, text, cx, y, col = '#fff', bg = 'rgba(8,10,15,0.78)') {
    const str = String(text || '').toUpperCase();
    if (!str.length) return;
    const tw = str.length * 4 - 1, sx = Math.round(cx - tw * 0.5), sy = Math.round(y);
    if (bg) { c2.fillStyle = bg; c2.fillRect(sx - 1, sy - 1, tw + 2, 7); }
    c2.fillStyle = col;
    for (let i = 0; i < str.length; i++) {
      const g = FONT_3X5[str[i]] || FONT_3X5[' '], gx = sx + i * 4;
      for (let r = 0; r < 5; r++) {
        const b = g[r];
        if (b & 4) c2.fillRect(gx, sy + r, 1, 1);
        if (b & 2) c2.fillRect(gx + 1, sy + r, 1, 1);
        if (b & 1) c2.fillRect(gx + 2, sy + r, 1, 1);
      }
    }
  }

  // Hitmarker & Fanfare state
  let hitmarkerTimer = 0, hitmarkerKill = false;
  let lastTrackedKills = 0, lastTrackedDmg = 0, lastTrackedWave = 1, lastWasRunning = false;
  let fanfareHideTimer = null;

  function triggerHitmarker(isKill = false) {
    hitmarkerTimer = isKill ? 0.24 : 0.12;
    hitmarkerKill = hitmarkerKill && hitmarkerTimer > 0.08 ? true : !!isKill;
  }

  function triggerWaveFanfare(clearedWave) {
    const el = document.getElementById('wave-fanfare');
    const title = document.getElementById('fanfare-title');
    if (title) title.textContent = `WAVE ${String(clearedWave).padStart(2, '0')} CLEARED!`;
    if (el) {
      el.classList.remove('hidden');
      el.style.animation = 'none';
      void el.offsetWidth;
      el.style.animation = '';
      clearTimeout(fanfareHideTimer);
      fanfareHideTimer = setTimeout(() => el.classList.add('hidden'), 2050);
    }
    if (DS.audio) {
      DS.audio.play('perk_buy', false);
      setTimeout(() => DS.audio.play('overclock', false), 140);
    }
  }

  // 2.5D Solid Sprite Stacker (36 cached angles, 0.6px dense slices, 1px outline)
  const SPR = {
    lower:{ soldier:[], zombie:[], tank:[], boss:[], mech:[] },
    upper:{
      assault:{ default:[], alt:[] }, medic:{ default:[], alt:[] }, heavy:{ default:[], alt:[] }, recon:{ default:[], alt:[] },
      walker:{ normal:[], flash:[] }, walker_kevlar:{ normal:[], flash:[] },
      runner:{ normal:[], flash:[] }, runner_kevlar:{ normal:[], flash:[] },
      spitter:{ normal:[], flash:[] }, tank:{ normal:[], flash:[] },
      phalanx:{ normal:[], flash:[] }, breacher:{ normal:[], flash:[] },
      commander:{ normal:[], flash:[] }, leaper:{ normal:[], flash:[] }, spawner:{ normal:[], flash:[] },
      mini_juggernaut:{ normal:[], flash:[] }, mini_weaver:{ normal:[], flash:[] },
      boss_brute:{ normal:[], flash:[] }, boss_queen:{ normal:[], flash:[] },
      boss_stalker:{ normal:[], flash:[] }, boss_overlord:{ normal:[], flash:[] },
      boss_goliath:{ normal:[], flash:[] }, boss_archon:{ normal:[], flash:[] }
    },
    turretBase:null, turretHead:[], turretMk2Head:[],
    mechUpper:[],
    medStation:null, barrel:null, crate:null, goldChest:null, overclock:null, brazier:null, candle:null, coin:null
  };

  const PAL = {
    K:[24,27,34], G:[66,74,86], L:[115,126,142], S:[220,175,140], W:[232,238,246], M:[195,150,75],
    O1:[58,76,52], O2:[78,102,68], O3:[98,124,84],
    H1:[48,56,70], H2:[68,80,98], H3:[94,110,134], Y:[226,170,62],
    C1:[112,122,136], C2:[164,174,188], R:[206,52,58], V:[84,198,245],
    N1:[46,64,78], N2:[66,94,114], N3:[92,132,158],
    Z1:[88,112,86], Z2:[114,142,108], Z3:[138,168,130], ZC:[66,78,96], ZD:[92,68,58], ZB:[152,42,46],
    RN:[138,86,82], SP:[76,196,88], SG:[134,245,110],
    T1:[76,54,62], T2:[108,74,82], T3:[136,98,104], TB:[186,174,154], TE:[242,68,68],
    B1:[56,26,36], B2:[98,38,52], B3:[148,54,68], BG:[255,160,52],
    Q1:[42,92,54], Q2:[78,168,76], Q3:[148,248,102],
    S1:[34,28,48], S2:[64,48,88], S3:[116,74,138],
    P1:[92,42,132], P2:[148,74,210], P3:[204,130,255],
    E:[54,218,118], BR:[198,44,44], BY:[228,176,48], GL:[255,216,75],
    MK1:[38,54,72], MK2:[64,92,122], MKG:[88,230,255]
  };
  const bv = (defs, cm) => defs.map(d => ({ w:d[0].length, h:d.length, grid:d.map(r => [...r].map(c => c === '.' ? null : (cm[c] || c))) }));

  function stackSprite(layers, ang, opts = {}) {
    const sz = opts.canvasSize || 28, zs = opts.zStart || 0, sh = 0.6, sub = 2, wf = !!opts.whiteFlash;
    const c = document.createElement('canvas'); c.width = sz; c.height = sz;
    const c2 = c.getContext('2d'), img = c2.createImageData(sz, sz), data = img.data;
    const cos = Math.cos(ang), sin = Math.sin(ang), cx = sz * 0.5, by = opts.baseY !== undefined ? opts.baseY : sz * 0.72;
    const cb = new Uint8ClampedArray(sz * sz * 4), norm = opts.totalNormSteps || layers.length * sub;
    for (let li = 0; li < layers.length; li++) {
      const L = layers[li], hw = L.w * 0.5, hh = L.h * 0.5;
      for (let s = 0; s < sub; s++) {
        const si = li * sub + s, zOff = (zs + si) * sh, shade = 0.78 + ((zs + si) / Math.max(1, norm)) * 0.30;
        for (let py = 0; py < sz; py++) {
          const dy = (py - (by - zOff)) / 0.72;
          for (let px = 0; px < sz; px++) {
            const dx = px - cx, ix = Math.floor(dx * cos + dy * sin + hw), iy = Math.floor(-dx * sin + dy * cos + hh);
            if (ix < 0 || ix >= L.w || iy < 0 || iy >= L.h) continue;
            const pk = L.grid[iy][ix]; if (!pk) continue; const rgb = PAL[pk]; if (!rgb) continue;
            const idx = (py * sz + px) * 4;
            if (wf) { cb[idx]=255; cb[idx+1]=250; cb[idx+2]=240; cb[idx+3]=255; }
            else { const b = (dx < 0 ? 1.04 : 0.96) * shade; cb[idx]=Math.min(255,Math.round(rgb[0]*b)); cb[idx+1]=Math.min(255,Math.round(rgb[1]*b)); cb[idx+2]=Math.min(255,Math.round(rgb[2]*b)); cb[idx+3]=255; }
          }
        }
      }
    }
    for (let py = 0; py < sz; py++) for (let px = 0; px < sz; px++) {
      const idx = (py * sz + px) * 4;
      if (cb[idx+3] > 0) { data[idx]=cb[idx]; data[idx+1]=cb[idx+1]; data[idx+2]=cb[idx+2]; data[idx+3]=255; }
      else if (!wf) {
        const n = (px>0&&cb[(py*sz+px-1)*4+3]>0)||(px<sz-1&&cb[(py*sz+px+1)*4+3]>0)||(py>0&&cb[((py-1)*sz+px)*4+3]>0)||(py<sz-1&&cb[((py+1)*sz+px)*4+3]>0);
        if (n) { data[idx]=16; data[idx+1]=19; data[idx+2]=26; data[idx+3]=225; }
      }
    }
    c2.putImageData(img, 0, 0);
    return c;
  }

  function buildCaches() {
    const lM = { K:'K', P:'O1', B:'M' };
    const lIdle = bv([['........','..KK....','..KK....','........','........','..KK....','..KK....','........'],['........','..PP....','..PP....','........','........','..PP....','..PP....','........'],['........','..PPP...','..PPP...','..PPP...','..PPP...','..PPP...','..PPP...','........'],['........','..BBB...','..BBB...','..BBB...','..BBB...','..BBB...','..BBB...','........']], lM);
    const lA = bv([['........','....KK..','....KK..','........','........','.KK.....','.KK.....','........'],['........','...PP...','...PP...','........','........','..PP....','..PP....','........'],['........','..PPP...','..PPP...','..PPP...','..PPP...','..PPP...','..PPP...','........'],['........','..BBB...','..BBB...','..BBB...','..BBB...','..BBB...','..BBB...','........']], lM);
    const lB = bv([['........','.KK.....','.KK.....','........','........','....KK..','....KK..','........'],['........','..PP....','..PP....','........','........','...PP...','...PP...','........'],['........','..PPP...','..PPP...','..PPP...','..PPP...','..PPP...','..PPP...','........'],['........','..BBB...','..BBB...','..BBB...','..BBB...','..BBB...','..BBB...','........']], lM);

    const mkSol = (ck, alt) => {
      const m = ck === 'assault' ? { A:'O1',B:'O2',C:'O3',P:'M',G:'G',L:'L',S:'S',V:'V',K:'K',X:'O2' }
        : ck === 'heavy' ? { A:'H1',B:'H2',C:'H3',P:'Y',G:'G',L:'L',S:'S',V:'V',K:'K',X:'Y' }
        : ck === 'recon' ? { A:'N1',B:'N2',C:'N3',P:'V',G:'G',L:'L',S:'S',V:'V',K:'K',X:'V' }
        : { A:'C1',B:'C2',C:'W',P:'R',G:'G',L:'L',S:'S',V:'V',K:'K',X:'R' };
      const gr = alt ? '..PPGGGGGGLL..' : ck === 'heavy' ? '..PPGGGGGGGGLL' : ck === 'recon' ? '..BBGGGGGGGGGL' : ck === 'medic' ? '..BBBBGGGGGG..' : '..BBBBGGGGGGG.';
      return bv([['..............','..............','....PAAAP.....','....PBBBP.....','....PBBBP.....','....PBBBP.....','....PBBBP.....','....PAAAP.....','..............','..............'],['..............','...XAAAA......','...XBBBB......','...XBBBB......','...XCCCC......','...XCCCC......','...XBBBB......','...XAAAA......','..............','..............'],['..............','..XABBB.......','..XBBBB.......','..XCCCC.......','..XCCCC.......','..XBBBB.......','..XABBB.......',gr,'..............','..............'],['..............','..AABBB.......','..ABBBBSS.....','..ACCCC.......','..ACCCC.......','..ABBBBSS.....',gr,'..............','..............','..............'],['..............','....AAA.......','....BBB.......','....SSS.......','....SSS.......','....BBB.......','....AAA.......','..............','..............','..............'],['..............','..............','....AAAA......','....SSSVV.....','....SSSVV.....','....AAAA......','..............','..............','..............','..............'],['..............','..............','....AAAAA.....','....BBBBBV....','....BBBBBV....','....AAAAA.....','..............','..............','..............','..............'],['..............','..............','.....BBB......','.....CXC......','.....CCC......','.....BBB......','..............','..............','..............','..............']], m);
    };

    const zlIdle = bv([['........','..KK....','..KK....','........','........','..KK....','..KK....','........'],['........','..PP....','..PP....','........','........','..PB....','..PP....','........'],['........','..PPP...','..PBP...','..PPP...','..PPP...','..PPP...','..PPP...','........'],['........','..PPP...','..PPP...','..PBP...','..PPP...','..PPP...','..PPP...','........']], { K:'ZD',P:'ZD',B:'ZB' });
    const zlA = lA.map(l => ({ ...l, grid:l.grid.map(r => r.map(c => c ? 'ZD' : null)) }));
    const zlB = lB.map(l => ({ ...l, grid:l.grid.map(r => r.map(c => c ? 'ZD' : null)) }));

    const mkZ = (s1,s2,s3,sh,e,hasShield=false) => {
      const shRow = hasShield ? '.........LL.' : '............';
      const shArm = hasShield ? '....CCCCZZGL' : '....CCCCZZZ.';
      const shFrt = hasShield ? '....CCCCZZVL' : '....CCCCZZZZ';
      return bv([
        ['............','............','....CCCC....','....CCCC....','....CCBC....','....CCBC....','....CCCC....','....CCCC....','............','............'],
        ['............','............','....CCCC....','....CBCC....','....CCCC....','....CCCC....','....CCBC....','....CCCC....','............','............'],
        ['............',shRow,         shArm,         '....CCBC.GL.', '....CCCC.VL.', '....CCBC.VL.', shArm,         shRow,         '............','............'],
        ['............',shRow,         shFrt,         '....CCBC.GL.', '....CCCC.GL.', '....CCCC.GL.', shFrt,         shRow,         '............','............'],
        ['............','............','.....ZZZ....','....ZZZZ....','....ZZZZ....','.....ZZZ....','............','............','............','............'],
        ['............','............','.....Z11....','....Z222E...','....Z222E...','.....Z11....','............','............','............','............'],
        ['............','............','.....Z22....','....Z233....','....Z233....','.....Z22....','............','............','............','............'],
        ['............','............','............','.....Z3.....','.....Z3.....','............','............','............','............','............']
      ], { C:sh,B:'ZB',Z:s2,'1':s1,'2':s2,'3':s3,E:e,G:'G',L:'L',V:'V' });
    };

    const zVariants = {
      walker:        mkZ('Z1','Z2','Z3','ZC','TE',false),
      walker_kevlar: mkZ('Z1','Z2','H3','H1','TE',false),
      runner:        mkZ('ZB','RN','RN','ZB','BG',false),
      runner_kevlar: mkZ('ZB','RN','H3','H2','BG',false),
      spitter:       mkZ('Z1','SP','SG','ZC','SG',false),
      phalanx:       mkZ('H1','H2','H3','H1','TE',true),
      breacher:      mkZ('BR','BY','BG','BR','BY',false),
      commander:     mkZ('P1','P2','P3','P1','P3',false),
      leaper:        mkZ('S1','RN','ZB','S2','TE',false),
      spawner:       mkZ('Q1','Q2','Q3','Q1','SG',false)
    };

    const tL = bv([['..........','..KKK.....','..KKK.....','..........','..........','..........','..KKK.....','..KKK.....','..........','..........'],['..........','..TTT.....','..TTT.....','..........','..........','..........','..TTT.....','..TTT.....','..........','..........'],['..........','..TTTT....','..TTTT....','..TTTT....','..TTTT....','..TTTT....','..TTTT....','..TTTT....','..........','..........'],['..........','..TTTTT...','..TTTTT...','..TTTTT...','..TTTTT...','..TTTTT...','..TTTTT...','..TTTTT...','..........','..........']], { K:'T1',T:'T2' });
    const tU = bv([['..............','..............','...TTTTTTTT...','...TBBTTTTT...','...TTTTTTTT...','...TTTBBTTT...','...TTTTTTTT...','...TTTTTTTT...','..............','..............'],['..............','..TTTTTTTTTT..','..T22222222T..','..T22BB2222T..','..T22222222T..','..T2222BB22T..','..T22222222T..','..TTTTTTTTTT..','..............','..............'],['..............','..T2222222222.','..T22222222222','..T2222BB222..','..T222222222..','..T222222222..','..T22222222222','..T2222222222.','..............','..............'],['..............','..T2222222222.','..T223322222BB','..T2233BB222..','..T222222222..','..T222222222..','..T223322222BB','..T2222222222.','..............','..............'],['..............','...T2222222...','...T2333222...','...T2333222...','...T2333222...','...T2333222...','...T2222222...','..............','..............','..............'],['..............','....TTTTTT....','....T22222....','....T2332EE...','....T2332EE...','....T22222....','....TTTTTT....','..............','..............','..............'],['..............','.....T2222....','....T23332....','....T23BB2....','....T23BB2....','....T23332....','.....T2222....','..............','..............','..............'],['..............','..............','.....T333.....','.....T3B3.....','.....T3B3.....','.....T333.....','..............','..............','..............','..............']], { T:'T1','2':'T2','3':'T3',B:'TB',E:'TE' });

    const bL = bv([['............','..KKKK......','..KKKK......','............','............','............','............','..KKKK......','..KKKK......','............','............','............'],['............','..BBBB......','..BBBB......','............','............','............','............','..BBBB......','..BBBB......','............','............','............'],['............','..BBBBB.....','..BBBBB.....','..BBBBB.....','..BBBBB.....','..BBBBB.....','..BBBBB.....','..BBBBB.....','..BBBBB.....','............','............','............'],['............','..BBBBBB....','..BBBBBB....','..BBBBBB....','..BBBBBB....','..BBBBBB....','..BBBBBB....','..BBBBBB....','..BBBBBB....','............','............','............']], { K:'B1',B:'B2' });
    const mkB = (c1,c2,c3,g,e,hasFrontPlate=false) => {
      const fp = hasFrontPlate ? '..............GG' : '................';
      return bv([
        ['................','................','...BBBBBBBBBB...','...BGGGBBBBBB...','...BBBBBBBBBB...','...BBBBBBGGGB...','...BBBBBBBBBB...','...BBBBBBBBBB...','...BBBBBBBBBB...','...BBBBBBBBBB...','................','................'],
        ['................','..BBBBBBBBBBBB..','..B2222222222B..','..B22GG222222B..','..B2222222222B..','..B222222GG22B..','..B2222222222B..','..B2222222222B..','..B2222222222B..','..BBBBBBBBBBBB..','................','................'],
        ['................','.B2222222222222.','.B22222222222222','.B22222GG222222.','.B222222222222GG',fp,               fp,               '.B222222222222GG','.B22222GG222222.','.B22222222222222','.B2222222222222.','................'],
        ['................','.B22332222222GG.','.B223322222222GG','.B222222222222..','.B222222222222GG',fp,               fp,               '.B222222222222GG','.B222222222222..','.B223322222222GG','.B22332222222GG.','................'],
        ['................','..BB22222222BB..','..BB23332222BB..','..BB23332222BB..','..BB23332222BB..','..BB23332222BB..','..BB23332222BB..','..BB23332222BB..','..BB22222222BB..','................','................','................'],
        ['................','....BBBBBBBB....','....B2222222....','....B2333EEE....','....B2333222....','....B2333222....','....B2333EEE....','....B2222222....','....BBBBBBBB....','................','................','................'],
        ['................','.....B22222.....','....B233332.....','....B23GG32.....','....B233332.....','....B233332.....','....B23GG32.....','....B233332.....','.....B22222.....','................','................','................'],
        ['................','......B333......','.....B3GG3B.....','.....B3333B.....','.....B3333B.....','.....B3333B.....','.....B3GG3B.....','......B333......','................','................','................','................']
      ], { B:c1,'2':c2,'3':c3,G:g,E:e });
    };

    const bossVariants = {
      mini_juggernaut: mkB('T1','T2','T3','TB','TE',false),
      mini_weaver:     mkB('Q1','Q2','Q3','SG','SG',false),
      boss_brute:      mkB('B1','B2','B3','BG','TE',false),
      boss_queen:      mkB('Q1','Q2','Q3','SG','SG',false),
      boss_stalker:    mkB('S1','S2','S3','TE','TE',false),
      boss_overlord:   mkB('K','B2','Y','Y','TE',false),
      boss_goliath:    mkB('H1','H2','H3','V','TE',true),
      boss_archon:     mkB('P1','P2','P3','Y','TE',false)
    };

    const tb = bv([['K........K','.K......K.','..K....K..','...KKKK...','...KKKK...','..K....K..','.K......K.','K........K'],['..........','..G....G..','..G....G..','...GGGG...','...GGGG...','..G....G..','..G....G..','..........'],['..........','..........','...KKKK...','...KLLK...','...KLLK...','...KKKK...','..........','..........']], { K:'K',G:'G',L:'L' });
    const th = bv([['............','............','...GGGGGG...','...GLLLLGGGG','...GLLLLGGGG','...GGGGGG...','............','............'],['............','............','...KKKKKK...','...KGGGGK...','...KGGEEK...','...KKKKKK...','............','............'],['............','............','....GGGG....','....GLLG....','....GEEG....','....GGGG....','............','............']], { K:'K',G:'G',L:'L',E:'E' });
    const thMk2 = bv([
      ['............','..MMMMMMMM..','..MAAMMAAMGG','..MKKMMAAMGG','..MKKMMAAMGG','..MAAMMAAMGG','..MMMMMMMM..','............'],
      ['............','..KKKKKKKK..','..KLLKKLLKGG','..KLGKKGLKGG','..KLGKKGLKGG','..KLLKKLLKGG','..KKKKKKKK..','............'],
      ['............','...KKKKKK...','...KGGGGK...','...KGVVGK...','...KGVVGK...','...KGGGGK...','...KKKKKK...','............']
    ], { K:'K', M:'MK1', A:'MK2', G:'MKG', L:'L', V:'V' });
    const mechL = bv([
      ['..............','.KKKK....KKKK.','.KKKK....KKKK.','..............','..............','..............','.KKKK....KKKK.','.KKKK....KKKK.','..............'],
      ['..............','.MMMM....MMMM.','.MAAM....MAAM.','..............','..............','..............','.MMMM....MMMM.','.MAAM....MAAM.','..............'],
      ['..............','..MMA....AMM..','..MMA....AMM..','..KKKK..KKKK..','..KKKK..KKKK..','..MMA....AMM..','..MMA....AMM..','..............','..............'],
      ['..............','...KKK..KKK...','...MMA..AMM...','...MMA..AMM...','...MMA..AMM...','...MMA..AMM...','...KKK..KKK...','..............','..............']
    ], { K:'K', M:'MK1', A:'MK2' });
    const mechU = bv([
      ['................','................','...MMMMMMMMMM...','...MMAAAAAAMM...','..GMMAAAAAAMMG..','..GMKLLLLKKMMG..','..GMKLLLLKKMMG..','..GMMAAAAAAMMG..','...MMAAAAAAMM...','...MMMMMMMMMM...','................','................'],
      ['................','..GGMMMMMMMMGG..','..GGMKLLLLKMGG..','..GGMKVVVVKMGG..','..GGMKVVVVKMGG..','..GGMKLLLLKMGG..','..GGMMMMMMMMGG..','................','................','................','................','................'],
      ['................','...KKMMMMMMKK...','...KKMAAAAMKK...','...KKMAAAAMKK...','...KKMMMMMMKK...','................','................','................','................','................','................','................']
    ], { K:'K', M:'MK1', A:'MK2', G:'GL', L:'L', V:'V' });

    const medL = bv([['..KKKKKK..','.KGGGGGGK.','KGGWWWWGGK','KGWWRRWWGK','KGWWRRWWGK','KGGWWWWGGK','.KGGGGGGK.','..KKKKKK..'],['..........','..GGGGGG..','.GWWWWWWG.','.GWWRRWWG.','.GWWRRWWG.','.GWWWWWWG.','..GGGGGG..','..........'],['..........','..........','...EEEE...','...EWWE...','...EWWE...','...EEEE...','..........','..........']], { K:'K',G:'G',W:'W',R:'R',E:'E' });
    const barL = bv([['..KKKK..','.KRRRRK.','KRRRRRRK','KRRRRRRK','KRRRRRRK','KRRRRRRK','.KRRRRK.','..KKKK..'],['..RRRR..','.RYYYYR.','RYYYYYYR','RYYYYYYR','RYYYYYYR','RYYYYYYR','.RYYYYR.','..RRRR..'],['..KKKK..','.KRRRRK.','KRRRRRRK','KRRRRRRK','KRRRRRRK','KRRRRRRK','.KRRRRK.','..KKKK..'],['..KKKK..','.KRRRRK.','KRRRRRRK','KRRRRRRK','KRRRRRRK','KRRRRRRK','.KRRRRK.','..KKKK..'],['..GGGG..','.GRRRRG.','GRRRRRRG','GRRRRRRG','GRRRRRRG','GRRRRRRG','.GRRRRG.','..GGGG..']], { K:'K',R:'BR',Y:'BY',G:'G' });
    const crtL = bv([['KKKKKKKKKK','KGGGGGGGGK','KGYYYYYYGK','KGYYYYYYGK','KGYYYYYYGK','KGGGGGGGGK','KKKKKKKKKK'],['KKKKKKKKKK','KGGGGGGGGK','KGYVVVVYGK','KGYVVVVYGK','KGYVVVVYGK','KGGGGGGGGK','KKKKKKKKKK'],['.KKKKKKKK.','.KLLLLLLK.','.KLWWWWLK.','.KLWWWWLK.','.KLWWWWLK.','.KLLLLLLK.','.KKKKKKKK.']], { K:'K',G:'G',Y:'BY',V:'V',L:'L',W:'W' });
    const gcL  = bv([['KKKKKKKKKKKK','KGGGGGGGGGGK','KGYGGGGGGYGK','KGGGGLLGGGGK','KGGGGGGGGGGK','KKKKKKKKKKKK'],['KKKKKKKKKKKK','KYYGGGGGGYYK','KGGLLLLLLGGK','KGGWWGGWWGGK','KYYGGGGGGYYK','KKKKKKKKKKKK'],['KGGGGGGGGGGK','KWWYYYYYYWWK','KYYGGWWGGYYK','KYYGGWWGGYYK','KWWYYYYYYWWK','KGGGGGGGGGGK'],['KKKKKKKKKKKK','KWWYYWWYYWWK','KWWWWWWWWWWK','KWWWWWWWWWWK','KWWYYWWYYWWK','KKKKKKKKKKKK']], { K:'K', G:'GL', Y:'BY', L:'M', W:'W' });
    const ocL = bv([['KKKKKKKKKKKKKK','KGGGGGGGGGGGGK','KGLLLLLLLLLLGK','KGGGGGGGGGGGGK','KKKKKKKKKKKKKK'],['KKKKKKKKKKKKKK','KGGGGGGGGGGGGK','KGLVVVVVVVVLGK','KGLVVWWWWVVLGK','KKKKKKKKKKKKKK'],['.KKKKKKKKKKKK.','.KGGGGGGGGGGK.','.KGVVVVVVVVGK.','.KLLLLLLLLLLK.','.KKKKKKKKKKKK.'],['..KKKKKKKKKK..','..KGGGGGGGGK..','..KGVVVVVVGK..','..KKKKKKKKKK..','..............']], { K:'K',G:'G',L:'L',V:'V',W:'W' });
    const brzL = bv([['..KKKKKK..','.KGGGGGGK.','KGGGGGGGGK','KGGGGGGGGK','.KGGGGGGK.','..KKKKKK..'],['..KKKKKK..','.KGGGGGGK.','KGGKKKKGGK','KGGKKKKGGK','.KGGGGGGK.','..KKKKKK..'],['...KKKK...','..KLLLLK..','.KLKKKKLK.','.KLKKKKLK.','..KLLLLK..','...KKKK...']], { K:'K',G:'G',L:'L' });
    const cndL = bv([['..KKKK..','.KGGGGK.','KGWWWWGK','.KGGGGK.','..KKKK..'],['........','..WWWW..','.WWWWWW.','..WWWW..','........'],['........','...WW...','..WWWW..','...WW...','........']], { K:'K',G:'G',W:'W' });
    const coinL = bv([['.GGGG.','GGGGGG','GGYYGG','GGGGGG','.GGGG.'],['.YYYY.','YYGGYY','YYWWYY','YYGGYY','.YYYY.']], { G:'GL',Y:'BY',W:'W' });

    for (let i = 0; i < C.ANGLE_STEPS; i++) {
      const a = (i / C.ANGLE_STEPS) * Math.PI * 2;
      SPR.lower.soldier.push([stackSprite(lIdle,a,{canvasSize:28,zStart:0,totalNormSteps:24}), stackSprite(lA,a,{canvasSize:28,zStart:0,totalNormSteps:24}), stackSprite(lB,a,{canvasSize:28,zStart:0,totalNormSteps:24})]);
      SPR.lower.zombie.push([stackSprite(zlIdle,a,{canvasSize:28,zStart:0,totalNormSteps:24}), stackSprite(zlA,a,{canvasSize:28,zStart:0,totalNormSteps:24}), stackSprite(zlB,a,{canvasSize:28,zStart:0,totalNormSteps:24})]);
      SPR.lower.tank.push([stackSprite(tL,a,{canvasSize:32,zStart:0,totalNormSteps:24,baseY:23}), stackSprite(tL,a+0.14,{canvasSize:32,zStart:0,totalNormSteps:24,baseY:23}), stackSprite(tL,a-0.14,{canvasSize:32,zStart:0,totalNormSteps:24,baseY:23})]);
      SPR.lower.boss.push([stackSprite(bL,a,{canvasSize:36,zStart:0,totalNormSteps:28,baseY:27}), stackSprite(bL,a+0.14,{canvasSize:36,zStart:0,totalNormSteps:28,baseY:27}), stackSprite(bL,a-0.14,{canvasSize:36,zStart:0,totalNormSteps:28,baseY:27})]);
      SPR.lower.mech.push([stackSprite(mechL,a,{canvasSize:36,zStart:0,totalNormSteps:24,baseY:25}), stackSprite(mechL,a+0.18,{canvasSize:36,zStart:0,totalNormSteps:24,baseY:25}), stackSprite(mechL,a-0.18,{canvasSize:36,zStart:0,totalNormSteps:24,baseY:25})]);

      for (const cid of ['assault','medic','heavy','recon']) {
        SPR.upper[cid].default.push(stackSprite(mkSol(cid,false),a,{canvasSize:28,zStart:8,totalNormSteps:24}));
        SPR.upper[cid].alt.push(stackSprite(mkSol(cid,true),a,{canvasSize:28,zStart:8,totalNormSteps:24}));
      }
      for (const [zk, ul] of Object.entries(zVariants)) {
        SPR.upper[zk].normal.push(stackSprite(ul,a,{canvasSize:28,zStart:8,totalNormSteps:24}));
        SPR.upper[zk].flash.push(stackSprite(ul,a,{canvasSize:28,zStart:8,totalNormSteps:24,whiteFlash:true}));
      }
      SPR.upper.tank.normal.push(stackSprite(tU,a,{canvasSize:32,zStart:8,totalNormSteps:26,baseY:23}));
      SPR.upper.tank.flash.push(stackSprite(tU,a,{canvasSize:32,zStart:8,totalNormSteps:26,baseY:23,whiteFlash:true}));
      for (const [bk, bl] of Object.entries(bossVariants)) {
        SPR.upper[bk].normal.push(stackSprite(bl,a,{canvasSize:36,zStart:8,totalNormSteps:28,baseY:27}));
        SPR.upper[bk].flash.push(stackSprite(bl,a,{canvasSize:36,zStart:8,totalNormSteps:28,baseY:27,whiteFlash:true}));
      }
      SPR.turretHead.push(stackSprite(th,a,{canvasSize:24,zStart:6,totalNormSteps:14,baseY:17}));
      SPR.turretMk2Head.push(stackSprite(thMk2,a,{canvasSize:26,zStart:6,totalNormSteps:16,baseY:18}));
      SPR.mechUpper.push(stackSprite(mechU,a,{canvasSize:36,zStart:10,totalNormSteps:26,baseY:25}));
    }
    SPR.turretBase = stackSprite(tb,0,{canvasSize:24,zStart:0,totalNormSteps:14,baseY:17});
    SPR.medStation = stackSprite(medL,0,{canvasSize:24,zStart:0,totalNormSteps:10,baseY:16});
    SPR.barrel = stackSprite(barL,0,{canvasSize:22,zStart:0,totalNormSteps:10,baseY:16});
    SPR.crate = stackSprite(crtL,0,{canvasSize:20,zStart:0,totalNormSteps:8,baseY:14});
    SPR.goldChest = stackSprite(gcL,0,{canvasSize:22,zStart:0,totalNormSteps:10,baseY:16});
    SPR.overclock = stackSprite(ocL,0,{canvasSize:28,zStart:0,totalNormSteps:12,baseY:20});
    SPR.brazier = stackSprite(brzL,0,{canvasSize:20,zStart:0,totalNormSteps:8,baseY:14});
    SPR.candle = stackSprite(cndL,0,{canvasSize:14,zStart:0,totalNormSteps:6,baseY:10});
    SPR.coin = stackSprite(coinL,0,{canvasSize:12,zStart:0,totalNormSteps:4,baseY:8});
  }

  const angleToIdx = a => { let r = a % (Math.PI * 2); if (r < 0) r += Math.PI * 2; return Math.round((r / (Math.PI * 2)) * C.ANGLE_STEPS) % C.ANGLE_STEPS; };
  const worldToScreen = (wx, wy, wz) => [C.VIEW_W * 0.5 + (wx - DS.fx.cam.x), C.VIEW_H * 0.5 + (wy - DS.fx.cam.y) * C.Y_SQUASH - (wz - DS.fx.cam.z * 0.55) * C.Z_SCALE];

  // ===== DS.art: VISUAL PIXEL-ART SHOWCASE HELPERS =====
  function drawPortrait(cv, classId) {
    if (!cv) return;
    const c2 = cv.getContext('2d');
    c2.imageSmoothingEnabled = false;
    c2.clearRect(0, 0, cv.width, cv.height);
    const col = classId === 'heavy' ? 'rgba(226,170,62,0.22)'
      : classId === 'recon' ? 'rgba(56,210,255,0.24)'
      : classId === 'medic' ? 'rgba(52,199,104,0.22)'
      : 'rgba(242,155,41,0.22)';
    const g = c2.createRadialGradient(24, 24, 4, 24, 24, 24);
    g.addColorStop(0, col); g.addColorStop(1, 'rgba(10,14,20,0.95)');
    c2.fillStyle = g; c2.fillRect(0, 0, 48, 48);
    const idx = angleToIdx(Math.PI * 0.35);
    c2.save(); c2.translate(24, 34); c2.scale(1.65, 1.65);
    c2.fillStyle = 'rgba(0,0,0,0.45)'; c2.beginPath(); c2.ellipse(0, 1, 6, 3, 0, 0, Math.PI * 2); c2.fill();
    c2.drawImage(SPR.lower.soldier[idx][0], -14, -20);
    c2.drawImage((SPR.upper[classId] || SPR.upper.assault).default[idx], -14, -20);
    c2.restore();
  }

  function drawTurntable(cv, classId, time) {
    if (!cv) return;
    const c2 = cv.getContext('2d'), w = cv.width, h = cv.height;
    c2.imageSmoothingEnabled = false;
    c2.clearRect(0, 0, w, h);

    // Subtle tactical grid floor
    c2.fillStyle = '#090e15'; c2.fillRect(0, 0, w, h);
    c2.strokeStyle = 'rgba(56,210,255,0.09)'; c2.lineWidth = 1;
    for (let x = 0; x < w; x += 16) { c2.beginPath(); c2.moveTo(x, 0); c2.lineTo(x, h); c2.stroke(); }
    for (let y = 0; y < h; y += 16) { c2.beginPath(); c2.moveTo(0, y); c2.lineTo(w, y); c2.stroke(); }

    const ang = time * 1.15;
    const idx = angleToIdx(ang);
    const pulse = 0.6 + Math.sin(time * 3.5) * 0.2;

    const drawPad = (px, py, rx, color) => {
      c2.strokeStyle = color; c2.lineWidth = 1.5;
      c2.beginPath(); c2.ellipse(px, py, rx, rx * 0.42, 0, 0, Math.PI * 2); c2.stroke();
      c2.fillStyle = 'rgba(0,0,0,0.5)';
      c2.beginPath(); c2.ellipse(px, py, rx * 0.78, rx * 0.30, 0, 0, Math.PI * 2); c2.fill();
    };

    // 1. Selected Soldier (left)
    drawPad(48, 122, 28, `rgba(56,210,255,${pulse})`);
    c2.save(); c2.translate(48, 118); c2.scale(2.4, 2.4);
    const solBob = Math.sin(time * 4) * 0.5;
    c2.drawImage(SPR.lower.soldier[idx][0], -14, -20);
    c2.drawImage((SPR.upper[classId] || SPR.upper.assault).default[idx], -14, -20 + solBob);
    c2.restore();

    // 2. Auto-Sentry Turret / Mk.II alternating glow (center)
    drawPad(130, 122, 26, `rgba(242,155,41,${pulse})`);
    c2.save(); c2.translate(130, 118); c2.scale(2.4, 2.4);
    c2.drawImage(SPR.turretBase, -12, -17);
    const showMk2 = Math.floor(time * 0.4) % 2 === 1;
    c2.drawImage((showMk2 ? SPR.turretMk2Head : SPR.turretHead)[idx], -12, showMk2 ? -18 : -17);
    c2.restore();

    // 3. Autonomous Titan Siege Mech (right)
    drawPad(212, 122, 34, `rgba(255,212,71,${pulse})`);
    c2.save(); c2.translate(212, 118); c2.scale(2.1, 2.1);
    const mechPose = Math.sin(time * 3.2) >= 0 ? 1 : 2;
    c2.drawImage(SPR.lower.mech[idx][mechPose], -18, -25);
    c2.drawImage(SPR.mechUpper[idx], -18, -25 + Math.sin(time * 3.2) * 0.4);
    c2.restore();
  }

  function drawMapPreview(cv, mapId) {
    if (!cv) return;
    const c2 = cv.getContext('2d'), w = cv.width, h = cv.height;
    c2.imageSmoothingEnabled = false;
    const sx = w / C.WORLD_W, sy = h / C.WORLD_H;

    // Ground theme
    c2.fillStyle = mapId === 'bunker' ? '#151922' : mapId === 'outpost' ? '#273922' : '#1e242d';
    c2.fillRect(0, 0, w, h);

    if (mapId === 'city') {
      c2.fillStyle = '#333a47';
      c2.fillRect(150 * sx, 40 * sy, 440 * sx, 202 * sy);
      c2.fillRect(220 * sx, 330 * sy, 300 * sx, 165 * sy);
      c2.fillStyle = '#171b22';
      c2.fillRect(0, 240 * sy, w, 92 * sy);
      c2.fillStyle = '#b58d38';
      for (let x = 20; x < C.WORLD_W; x += 64) c2.fillRect(x * sx, 284 * sy, 28 * sx, 2);
      // Main building & Outpost slabs + Skybridge
      c2.fillStyle = '#475062'; c2.fillRect(DS.map.MAIN_BLDG.x * sx, DS.map.MAIN_BLDG.y * sy, DS.map.MAIN_BLDG.w * sx, DS.map.MAIN_BLDG.h * sy);
      c2.fillStyle = '#434d61'; c2.fillRect(DS.map.OUTPOST_BLDG.x * sx, DS.map.OUTPOST_BLDG.y * sy, DS.map.OUTPOST_BLDG.w * sx, DS.map.OUTPOST_BLDG.h * sy);
      c2.fillStyle = '#5c667a'; c2.fillRect(DS.map.SKYBRIDGE.x * sx, DS.map.SKYBRIDGE.y * sy, DS.map.SKYBRIDGE.w * sx, DS.map.SKYBRIDGE.h * sy);
      // Stairs
      c2.fillStyle = '#f29b29';
      for (const st of [{x:196,y:80,w:40,h:70},{x:504,y:80,w:40,h:70},{x:446,y:370,w:40,h:70}]) c2.fillRect(st.x * sx, st.y * sy, st.w * sx, st.h * sy);
      // Cars
      c2.fillStyle = '#386ca8'; c2.fillRect(128 * sx, 268 * sy, 46 * sx, 20 * sy);
      c2.fillStyle = '#634135'; c2.fillRect(575 * sx, 290 * sy, 46 * sx, 20 * sy);
    } else if (mapId === 'bunker') {
      c2.fillStyle = '#2c3340'; c2.fillRect(40 * sx, 40 * sy, 720 * sx, 460 * sy);
      c2.fillStyle = '#384152'; c2.fillRect(300 * sx, 175 * sy, 200 * sx, 190 * sy);
      c2.strokeStyle = 'rgba(56,210,255,0.45)'; c2.lineWidth = 1;
      c2.strokeRect(42 * sx, 42 * sy, 716 * sx, 456 * sy);
      c2.fillStyle = 'rgba(255,140,40,0.65)';
      for (const b of [[285,270],[515,270],[400,160],[400,380],[160,270]]) c2.fillRect(b[0] * sx - 2, b[1] * sy - 2, 4, 4);
      c2.fillStyle = '#181c24';
      for (const [wx, wy, ww, wh] of [[140,210,12,120],[648,210,12,120],[300,175,68,12],[432,175,68,12],[300,353,68,12],[432,353,68,12]]) c2.fillRect(wx * sx, wy * sy, ww * sx, wh * sy);
    } else {
      c2.fillStyle = '#5a4e39';
      c2.fillRect(50 * sx, 250 * sy, 700 * sx, 40 * sy);
      c2.fillRect(380 * sx, 44 * sy, 40 * sx, 452 * sy);
      c2.strokeStyle = 'rgba(180,195,210,0.5)'; c2.strokeRect(110 * sx, 80 * sy, 580 * sx, 374 * sy);
      // Watchtower 2F
      c2.fillStyle = '#575044'; c2.fillRect(DS.map.WATCHTOWER.x * sx, DS.map.WATCHTOWER.y * sy, DS.map.WATCHTOWER.w * sx, DS.map.WATCHTOWER.h * sy);
      c2.fillStyle = '#f29b29'; c2.fillRect(380 * sx, 232 * sy, 40 * sx, 70 * sy);
      // Wrecked APC & truck
      c2.fillStyle = '#4c5e44'; c2.fillRect(178 * sx, 150 * sy, 56 * sx, 24 * sy);
      c2.fillStyle = '#6b6248'; c2.fillRect(545 * sx, 355 * sy, 58 * sx, 22 * sy);
      // Bushes
      c2.fillStyle = '#385c29';
      for (const [bx, by] of [[66,130],[70,400],[710,120],[708,392],[150,468],[620,58]]) {
        c2.beginPath(); c2.arc(bx * sx + 3, by * sy + 3, 5, 0, Math.PI * 2); c2.fill();
      }
    }

    // Overclock beacon
    const oc = DS.map.getOverclockPos(mapId);
    c2.fillStyle = 'rgba(56,210,255,0.45)';
    c2.beginPath(); c2.arc(oc.x * sx, oc.y * sy, 6, 0, Math.PI * 2); c2.fill();
    c2.fillStyle = '#38d2ff';
    c2.fillRect(oc.x * sx - 2, oc.y * sy - 2, 4, 4);
  }

  function drawWeaponSprite(cv, weaponKey) {
    if (!cv) return;
    const w = DS.WEAPONS[weaponKey];
    if (!w) return;
    const c2 = cv.getContext('2d'), cw = cv.width, ch = cv.height;
    c2.imageSmoothingEnabled = false;
    c2.clearRect(0, 0, cw, ch);

    const accent = w.mythic ? '#d96bff' : w.color || '#38d2ff';
    const body = w.mythic ? '#3f2a57' : '#3a4350';
    const dark = '#181d25';
    const metal = '#8b99ab';
    const cy = Math.floor(ch * 0.5), cx = Math.floor(cw * 0.5);

    if (w.mythic) {
      const g = c2.createRadialGradient(cx, cy, 2, cx, cy, cw * 0.48);
      g.addColorStop(0, 'rgba(217,107,255,0.34)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c2.fillStyle = g; c2.fillRect(0, 0, cw, ch);
    }

    c2.save(); c2.translate(cx - 24, cy - 8);
    if (cw < 62) { c2.translate(4, 1); c2.scale(0.84, 0.84); }
    const rect = (x, y, rw, rh, col) => { c2.fillStyle = col; c2.fillRect(Math.round(x), Math.round(y), Math.round(rw), Math.round(rh)); };

    // Outline helper silhouettes by gun class
    if (w.svg === 'pistol') {
      rect(14, 4, 20, 6, dark); rect(15, 5, 18, 4, metal); rect(15, 9, 6, 7, body); rect(32, 6, 4, 2, accent);
    } else if (w.svg === 'smg') {
      rect(8, 5, 25, 7, dark); rect(9, 6, 23, 5, body); rect(32, 7, 10, 3, metal);
      rect(20, 11, 4, 6, dark); rect(12, 11, 3, 5, accent); rect(14, 3, 8, 2, accent);
    } else if (w.svg === 'shotgun') {
      rect(4, 6, 38, 5, dark); rect(5, 7, 36, 3, metal); rect(16, 10, 11, 4, w.mythic ? '#5b397f' : '#704b32');
      rect(5, 10, 7, 5, body); rect(39, 7, 4, 2, accent);
    } else if (w.svg === 'sniper') {
      rect(2, 6, 30, 5, dark); rect(3, 7, 28, 3, body); rect(31, 7, 16, 2, metal);
      rect(13, 2, 14, 3, dark); rect(14, 3, 12, 1, accent); rect(18, 10, 4, 6, dark); rect(4, 10, 7, 4, body);
    } else if (w.svg === 'lmg') {
      rect(2, 4, 32, 8, dark); rect(3, 5, 30, 6, body); rect(33, 6, 13, 4, metal);
      rect(17, 11, 10, 6, accent); rect(7, 11, 5, 5, dark); rect(43, 6, 3, 3, accent);
    } else if (w.svg === 'rail') {
      rect(3, 4, 41, 4, dark); rect(4, 5, 39, 2, metal); rect(3, 9, 36, 4, dark); rect(4, 10, 34, 2, accent);
      rect(12, 12, 6, 5, body); rect(37, 6, 6, 3, accent);
    } else if (w.svg === 'rpg') {
      rect(3, 5, 34, 6, dark); rect(4, 6, 32, 4, w.mythic ? '#5e2c6b' : '#4d5c41');
      rect(37, 3, 9, 10, accent); rect(44, 5, 3, 6, '#fff'); rect(15, 10, 5, 6, dark);
    } else if (w.svg === 'flame' || w.svg === 'plasma') {
      rect(4, 5, 30, 7, dark); rect(5, 6, 28, 5, body); rect(33, 6, 11, 5, metal);
      rect(12, 11, 13, 6, accent); rect(41, 6, 4, 4, accent);
    } else {
      // rifle
      rect(3, 5, 29, 6, dark); rect(4, 6, 27, 4, body); rect(32, 7, 13, 2, metal);
      rect(13, 10, 4, 6, dark); rect(22, 10, 4, 6, accent); rect(13, 3, 10, 2, accent);
    }
    c2.restore();
  }

  function drawZombieShowcase(cv, zType, time) {
    if (!cv) return;
    const c2 = cv.getContext('2d'), w = cv.width, h = cv.height;
    c2.imageSmoothingEnabled = false;
    c2.clearRect(0, 0, w, h);

    const ang = time * 1.1;
    const idx = angleToIdx(ang);
    const isBoss = zType.startsWith('boss_') || zType.startsWith('mini_');
    const isT = zType === 'tank';
    const rawSz = isBoss ? 36 : isT ? 32 : 28;
    const baseOff = isBoss ? 27 : isT ? 23 : 20;
    const sc = isBoss ? 1.55 : isT ? 1.75 : 1.95;

    const la = isBoss ? SPR.lower.boss : isT ? SPR.lower.tank : SPR.lower.zombie;
    const uo = SPR.upper[zType] || SPR.upper.walker;
    const pose = Math.sin(time * 4.5) >= 0 ? 1 : 2;

    c2.fillStyle = 'rgba(0,0,0,0.48)';
    c2.beginPath(); c2.ellipse(w * 0.5, h * 0.80, 14, 6, 0, 0, Math.PI * 2); c2.fill();

    const dw = Math.round(rawSz * sc), dh = Math.round(rawSz * sc);
    const dx = Math.round(w * 0.5 - (rawSz * 0.5) * sc), dy = Math.round(h * 0.80 - baseOff * sc + Math.sin(time * 4.5) * 0.6);
    c2.drawImage(la[idx][pose], dx, dy, dw, dh);
    c2.drawImage(uo.normal[idx], dx, dy, dw, dh);
  }

  DS.art = { drawPortrait, drawTurntable, drawMapPreview, drawWeaponSprite, drawZombieShowcase, triggerHitmarker, triggerWaveFanfare };

  function draw25DBox(rx, ry, rw, rh, bz, hz, tc, fc, sc) {
    const [sx, syt] = worldToScreen(rx, ry, bz + hz), [, syb] = worldToScreen(rx, ry + rh, bz), [, syft] = worldToScreen(rx, ry + rh, bz + hz);
    const px = Math.round(sx), pyt = Math.round(syt), pw = Math.round(rw), pht = Math.max(1, Math.round(syft - syt)), phf = Math.max(1, Math.round(syb - syft));
    ctx.fillStyle = fc; ctx.fillRect(px, pyt + pht, pw, phf);
    ctx.fillStyle = tc; ctx.fillRect(px, pyt, pw, pht);
    ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(px, pyt + pht - 1, pw, 1);
    if (sc) { ctx.fillStyle = sc; ctx.fillRect(px + pw - 2, pyt, 2, pht + phf); }
  }

  function drawWallBlock(w, dim = 1) {
    const bz = w.floor * C.FLOOR_HEIGHT;
    if (w.kind === 'fence') {
      const [sx, syTop] = worldToScreen(w.x, w.y, bz + w.heightZ), [, syBot] = worldToScreen(w.x, w.y + w.h, bz);
      ctx.fillStyle = 'rgba(130, 145, 160, 0.55)';
      ctx.fillRect(Math.round(sx), Math.round(syTop), Math.round(w.w), 1);
      ctx.fillRect(Math.round(sx), Math.round(syBot) - 1, Math.round(w.w), 1);
      for (let xx = 0; xx < w.w; xx += 6) ctx.fillRect(Math.round(sx + xx), Math.round(syTop), 1, Math.max(2, Math.round(syBot - syTop)));
      return;
    }
    if (w.kind === 'bush') {
      const [sx, sy] = worldToScreen(w.x + w.w * 0.5, w.y + w.h * 0.5, bz);
      const ix = Math.round(sx), iy = Math.round(sy);
      ctx.fillStyle = 'rgba(10,14,10,0.35)';
      ctx.beginPath(); ctx.ellipse(ix, iy + 2, w.w * 0.52, w.h * 0.42, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#22351b'; ctx.fillRect(ix - Math.round(w.w * 0.45), iy - 7, Math.round(w.w * 0.9), 8);
      ctx.fillStyle = '#314d26'; ctx.fillRect(ix - Math.round(w.w * 0.38), iy - 9, Math.round(w.w * 0.76), 7);
      ctx.fillStyle = '#466933'; ctx.fillRect(ix - 5, iy - 10, 8, 3); ctx.fillRect(ix + 2, iy - 8, 4, 3);
      return;
    }
    if (w.kind === 'apc_wreck') {
      draw25DBox(w.x, w.y, w.w, w.h, bz, w.heightZ - 3, '#4c5844', '#2e362a', '#1f241c');
      draw25DBox(w.x + 12, w.y + 4, 24, 14, bz + w.heightZ - 3, 5, '#5b6851', '#384132', '#262b22');
      const [tx, ty] = worldToScreen(w.x + 24, w.y + 11, bz + w.heightZ + 2);
      ctx.fillStyle = '#1d2024'; ctx.fillRect(Math.round(tx) - 4, Math.round(ty) - 3, 8, 6);
      ctx.fillStyle = '#6d7564'; ctx.fillRect(Math.round(tx) + 4, Math.round(ty) - 1, 14, 2);
      const [wx, wy] = worldToScreen(w.x + 4, w.y + w.h, bz + 2);
      ctx.fillStyle = '#181a1f';
      for (let i = 0; i < 4; i++) ctx.fillRect(Math.round(wx) + i * 13, Math.round(wy) - 2, 7, 3);
      return;
    }
    if (w.kind === 'mil_truck') {
      draw25DBox(w.x, w.y + 2, 18, w.h - 4, bz, w.heightZ - 2, '#4a5743', '#2e3528', '#1e241b');
      draw25DBox(w.x + 19, w.y, 38, w.h, bz, w.heightZ + 1, '#635c47', '#403b2d', '#2b281e');
      const [cx, cy] = worldToScreen(w.x + 4, w.y + 6, bz + w.heightZ - 2);
      ctx.fillStyle = '#202b36'; ctx.fillRect(Math.round(cx), Math.round(cy), 8, 6);
      const [bx, by] = worldToScreen(w.x + 20, w.y + 2, bz + w.heightZ + 1);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      for (let rx = 6; rx < 36; rx += 8) ctx.fillRect(Math.round(bx) + rx, Math.round(by), 2, Math.round((w.h - 4) * C.Y_SQUASH));
      return;
    }
    if (w.kind === 'car_police') {
      draw25DBox(w.x, w.y, w.w, w.h, bz, w.heightZ, '#2f3b4d', '#1c232e', '#141922');
      const [sx, sy] = worldToScreen(w.x + 12, w.y + 4, bz + w.heightZ);
      ctx.fillStyle = '#d4dde8'; ctx.fillRect(Math.round(sx), Math.round(sy), 18, 8);
      ctx.fillStyle = '#4888d4'; ctx.fillRect(Math.round(sx) + 6, Math.round(sy) + 2, 3, 4);
      ctx.fillStyle = '#d64545'; ctx.fillRect(Math.round(sx) + 9, Math.round(sy) + 2, 3, 4);
    } else if (w.kind === 'car_burned') draw25DBox(w.x, w.y, w.w, w.h, bz, w.heightZ, '#4a352c', '#2c1f1a', '#1b1412');
    else if (w.kind === 'barrier') draw25DBox(w.x, w.y, w.w, w.h, bz, w.heightZ, '#7e8691', '#535a64', '#40464f');
    else if (w.kind === 'sandbag') draw25DBox(w.x, w.y, w.w, w.h, bz, w.heightZ, '#9b8662', '#6e5e44', '#554834');
    else if (w.kind === 'crate') draw25DBox(w.x, w.y, w.w, w.h, bz, w.heightZ, '#55634a', '#394231', '#282f22');
    else if (w.kind === 'ac_unit') draw25DBox(w.x, w.y, w.w, w.h, bz, w.heightZ, '#788492', '#4f5966', '#3c444f');
    else if (w.kind === 'rubble') draw25DBox(w.x, w.y, w.w, w.h, bz, w.heightZ, '#646870', '#44474e', '#32353b');
    else if (w.kind === 'ledge' || w.kind === 'ledge_low') draw25DBox(w.x, w.y, w.w, w.h, bz, w.heightZ, '#747c88', '#4d545e', '#3a3f48');
    else draw25DBox(w.x, w.y, w.w, w.h, bz, w.heightZ, dim < 1 ? '#575e69' : (DS.state.mapId === 'bunker' ? '#525864' : '#6c7482'), dim < 1 ? '#3b4049' : (DS.state.mapId === 'bunker' ? '#343944' : '#4a515d'), '#2c313b');
  }

  function drawShadow(x, y, z, rx, ry) {
    if (DS.settings.gfxMode === 'phone') {
      const [sx, sy] = worldToScreen(x, y, z);
      ctx.fillStyle = 'rgba(8,10,14,0.38)';
      ctx.fillRect(Math.round(sx - rx), Math.round(sy - 1), Math.round(rx * 2), Math.max(2, Math.round(ry)));
      return;
    }
    const [sx, sy] = worldToScreen(x, y, z);
    ctx.fillStyle = 'rgba(8,10,14,0.48)';
    ctx.beginPath(); ctx.ellipse(Math.round(sx), Math.round(sy) + 1, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  }

  function drawStairs(st) {
    const steps = 7, sh = st.h / steps;
    for (let i = 0; i < steps; i++) {
      draw25DBox(st.x + 2, st.y + i * sh, st.w - 4, sh + 1, st.floorLow * C.FLOOR_HEIGHT + (1 - i / steps) * C.FLOOR_HEIGHT - 3, 3, '#8892a2', '#525a68', null);
    }
    const [mx, my] = worldToScreen(st.x + st.w * 0.5, st.y + st.h * 0.5, (st.floorLow + 0.55) * C.FLOOR_HEIGHT);
    ctx.fillStyle = 'rgba(242,155,41,0.92)';
    ctx.fillRect(Math.round(mx) - 4, Math.round(my) - 1, 8, 2);
    ctx.fillRect(Math.round(mx) - 2, Math.round(my) - 3, 4, 2);
  }

  function renderFloor(f) {
    const al = DS.fx.floorAlphas[f];
    if (al <= 0.02) return;
    const lp = DS.state.players.find(pl => pl.id === DS.net.localPlayerId) || DS.state.players[0];
    const ea = (f === 1 && lp && lp.floor === 0 && al > 0.9 && DS.state.mapId !== 'outpost') ? 0.92 : al;
    ctx.save(); if (ea < 0.99) ctx.globalAlpha = ea;

    const gCache = DS.map.groundCaches[f];
    if (gCache) {
      if (f === 0) { ctx.fillStyle = DS.state.mapId === 'bunker' ? '#13161c' : DS.state.mapId === 'outpost' ? '#2b3d24' : '#232830'; ctx.fillRect(0, 0, C.VIEW_W, C.VIEW_H); }
      const [gx, gy] = worldToScreen(0, 0, f * C.FLOOR_HEIGHT);
      ctx.drawImage(gCache, Math.round(gx), Math.round(gy));
    }

    const S = DS.state;
    for (const d of DS.fx.decals) { if (d.floor !== f) continue; const [dx, dy] = worldToScreen(d.x, d.y, d.z); ctx.fillStyle = d.color; ctx.fillRect(Math.round(dx - d.r * 0.5), Math.round(dy - d.r * 0.3), d.r, Math.max(2, Math.round(d.r * 0.6))); }
    for (const ap of S.acidPools) { if (ap.floor !== f) continue; const [ax, ay] = worldToScreen(ap.x, ap.y, ap.floor * C.FLOOR_HEIGHT); ctx.fillStyle = 'rgba(108,235,84,0.34)'; ctx.beginPath(); ctx.ellipse(Math.round(ax), Math.round(ay), ap.radius, ap.radius * C.Y_SQUASH, 0, 0, Math.PI * 2); ctx.fill(); }
    for (const m of S.mortars) {
      if (m.floor !== f) continue;
      const [mx, my] = worldToScreen(m.x, m.y, m.floor * C.FLOOR_HEIGHT), fr = 1 - m.timer / m.maxTimer;
      ctx.strokeStyle = 'rgba(255,68,68,0.9)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(Math.round(mx), Math.round(my), m.radius, m.radius * C.Y_SQUASH, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(255,68,68,0.28)'; ctx.beginPath(); ctx.ellipse(Math.round(mx), Math.round(my), m.radius * fr, m.radius * fr * C.Y_SQUASH, 0, 0, Math.PI * 2); ctx.fill();
    }
    for (const ms of S.medStations) {
      if (ms.floor !== f) continue;
      const [mx, my] = worldToScreen(ms.x, ms.y, ms.z);
      ctx.strokeStyle = `rgba(52,199,104,${(1 - ms.pulse) * 0.7})`; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(Math.round(mx), Math.round(my), ms.radius * ms.pulse, ms.radius * ms.pulse * C.Y_SQUASH, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(52,199,104,0.36)'; ctx.beginPath(); ctx.ellipse(Math.round(mx), Math.round(my), ms.radius, ms.radius * C.Y_SQUASH, 0, 0, Math.PI * 2); ctx.stroke();
    }
    for (const sw of DS.fx.shockwaves) {
      if (sw.floor !== f) continue;
      const [wx, wy] = worldToScreen(sw.x, sw.y, sw.z + 4);
      ctx.strokeStyle = sw.color; ctx.globalAlpha = ea * sw.alpha; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(Math.round(wx), Math.round(wy), sw.r, sw.r * C.Y_SQUASH, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = ea;
    }
    for (const st of DS.map.stairs) if (st.floorLow === f) drawStairs(st);
    ctx.fillStyle = '#d9b45b';
    for (const c of DS.fx.casings) { if (Math.abs(c.floorZ - f * C.FLOOR_HEIGHT) > 2) continue; const [cx, cy] = worldToScreen(c.x, c.y, c.z); ctx.fillRect(Math.round(cx), Math.round(cy), 1, 1); }

    for (const dt of DS.fx.dashTrails || []) {
      if (dt.floor !== f) continue;
      const [tx, ty] = worldToScreen(dt.x, dt.y, dt.z), fal = Math.max(0, dt.life / dt.maxLife);
      ctx.save(); ctx.globalAlpha = ea * fal * 0.50;
      ctx.drawImage((SPR.upper[dt.classId] || SPR.upper.assault).default[angleToIdx(dt.angle)], Math.round(tx) - 14, Math.round(ty) - 20);
      ctx.fillStyle = '#38d2ff'; ctx.fillRect(Math.round(tx) - 5, Math.round(ty) - 10, 10, 2);
      ctx.restore();
    }

    const dl = [];
    for (const w of DS.map.walls[f] || []) dl.push({ sortY:w.y + w.h, fn:() => drawWallBlock(w, f < (lp ? lp.floor : 0) ? 0.8 : 1) });
    const oc = DS.map.getOverclockPos(S.mapId);
    if (f === oc.floor) dl.push({ sortY:oc.y, fn:() => { drawShadow(oc.x, oc.y, 0, 7.5, 4); const [ox, oy] = worldToScreen(oc.x, oc.y, 0); ctx.drawImage(SPR.overclock, Math.round(ox) - 14, Math.round(oy) - 20); drawPixelText(ctx, 'OVERCLOCK', Math.round(ox), Math.round(oy) - 25, '#5ce1ff'); } });
    for (const bz of S.braziers) if (bz.floor === f) dl.push({ sortY:bz.y, fn:() => { drawShadow(bz.x, bz.y, 0, 5, 2.8); const [bx, by] = worldToScreen(bz.x, bz.y, 0), ix = Math.round(bx), iy = Math.round(by); ctx.drawImage(SPR.brazier, ix - 10, iy - 14); if (bz.litTimer > 0) { const fl = Math.sin(S.time * 18 + bz.id) * 1.5; ctx.fillStyle = '#ff8c28'; ctx.fillRect(ix - 3, iy - 16, 6, 5); ctx.fillStyle = '#ffe675'; ctx.fillRect(ix - 2, Math.round(iy - 17 + fl * 0.5), 4, 3); if (bz.litTimer < 500) drawPixelText(ctx, `${Math.ceil(bz.litTimer)}S`, ix, iy - 23, '#ffd480'); } } });
    for (const cd of S.candles) if (cd.floor === f) dl.push({ sortY:cd.y, fn:() => { const [cx, cy] = worldToScreen(cd.x, cd.y, 0), ix = Math.round(cx), iy = Math.round(cy); ctx.drawImage(SPR.candle, ix - 7, iy - 10); if (cd.lit) { ctx.fillStyle = '#ffaa33'; ctx.fillRect(ix - 1, iy - 11, 2, 3); ctx.fillStyle = '#fff3a8'; ctx.fillRect(ix, iy - 12, 1, 2); drawPixelText(ctx, `${Math.ceil(cd.litTimer)}S`, ix, iy - 18, '#ffe088'); } else drawPixelText(ctx, 'UNLIT', ix, iy - 17, '#9aa8ba'); } });
    for (const cn of S.coins) if (cn.floor === f) dl.push({ sortY:cn.y, fn:() => { const bz = cn.z + 1 + Math.abs(Math.sin(cn.bob)) * 2; const [cx, cy] = worldToScreen(cn.x, cn.y, bz); ctx.drawImage(SPR.coin, Math.round(cx) - 6, Math.round(cy) - 8); } });
    for (const br of S.barrels) if (!br.dead && !br.exploded && br.floor === f) dl.push({ sortY:br.y, fn:() => { drawShadow(br.x, br.y, br.z, 4.5, 2.6); const [bx, by] = worldToScreen(br.x, br.y, br.z); ctx.drawImage(SPR.barrel, Math.round(bx) - 11, Math.round(by) - 16); } });

    for (const pk of S.pickups) if (pk.floor === f) dl.push({ sortY:pk.y, fn:() => {
      const bz = pk.z + 2 + Math.sin(pk.bob) * 1.6;
      drawShadow(pk.x, pk.y, pk.z, 5.5, 3);
      const [sx, sy] = worldToScreen(pk.x, pk.y, bz), ix = Math.round(sx), iy = Math.round(sy);
      if (pk.type === 'supply_chest') {
        const glow = 0.28 + Math.sin(S.time * 8) * 0.12;
        ctx.fillStyle = `rgba(255,212,71,${glow})`;
        ctx.beginPath(); ctx.ellipse(ix, iy - 4, 14, 10, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255,212,71,0.55)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(ix, iy, 26, 26 * C.Y_SQUASH, 0, 0, Math.PI * 2); ctx.stroke();
        if (pk.captureProg > 0) {
          ctx.strokeStyle = '#34c768'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(ix, iy, 26, -Math.PI * 0.5, -Math.PI * 0.5 + pk.captureProg * Math.PI * 2); ctx.stroke();
        }
        ctx.drawImage(SPR.goldChest, ix - 11, iy - 15);
        const fr = Math.max(0, pk.ttl / pk.maxTtl);
        ctx.fillStyle = '#111'; ctx.fillRect(ix - 8, iy - 17, 16, 2);
        ctx.fillStyle = pk.ttl < 10 ? '#ff5e57' : '#ffd447'; ctx.fillRect(ix - 8, iy - 17, Math.max(1, Math.round(fr * 16)), 2);
        drawPixelText(ctx, pk.captureProg > 0 ? `CAPTURING ${Math.round(pk.captureProg * 100)}%` : 'GOLD CHEST', ix, iy - 24, '#ffd447');
      } else if (pk.type === 'weapon_crate') {
        if (pk.ttl < 10 && Math.floor(pk.ttl * 6) % 2 === 0) return;
        ctx.fillStyle = 'rgba(72,201,255,0.24)'; ctx.fillRect(ix - 7, iy - 11, 14, 12);
        ctx.drawImage(SPR.crate, ix - 10, iy - 14);
        const fr = Math.max(0, pk.ttl / pk.maxTtl);
        ctx.fillStyle = '#111'; ctx.fillRect(ix - 7, iy - 16, 14, 2);
        ctx.fillStyle = pk.ttl < 12 ? '#ff5e57' : '#48c9ff'; ctx.fillRect(ix - 7, iy - 16, Math.max(1, Math.round(fr * 14)), 2);
        drawPixelText(ctx, DS.WEAPONS[pk.weaponKey].short, ix, iy - 23, '#9ef5ff');
      } else if (pk.type === 'medkit') {
        ctx.fillStyle = '#e8eef5'; ctx.fillRect(ix - 4, iy - 5, 8, 5);
        ctx.fillStyle = '#d93d43'; ctx.fillRect(ix - 1, iy - 4, 2, 3); ctx.fillRect(ix - 2, iy - 3, 4, 1);
      } else if (pk.type === 'candle') {
        ctx.fillStyle = 'rgba(255,180,70,0.25)'; ctx.fillRect(ix - 5, iy - 9, 10, 10);
        ctx.drawImage(SPR.candle, ix - 7, iy - 10);
        drawPixelText(ctx, 'CANDLE', ix, iy - 17, '#ffd480');
      }
    } });

    for (const ms of S.medStations) if (ms.floor === f) dl.push({ sortY:ms.y, fn:() => { const [mx, my] = worldToScreen(ms.x, ms.y, ms.z); ctx.drawImage(SPR.medStation, Math.round(mx) - 12, Math.round(my) - 16); } });

    for (const t of S.turrets) if (t.floor === f) dl.push({ sortY:t.y, fn:() => {
      const [sx, sy] = worldToScreen(t.x, t.y, t.z), ix = Math.round(sx), iy = Math.round(sy);
      if (t.kind === 'mech') {
        drawShadow(t.x, t.y, t.z, 9, 4.5);
        const angIdx = angleToIdx(t.angle), mv = Math.hypot(t.vx || 0, t.vy || 0) > 2;
        const pose = !mv ? 0 : (Math.sin(t.stridePhase || 0) >= 0 ? 1 : 2);
        ctx.drawImage(SPR.lower.mech[angIdx][pose], ix - 18, iy - 25);
        ctx.drawImage(SPR.mechUpper[angIdx], ix - 18, iy - 25);
        if (t.hitFlash > 0) { ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.fillRect(ix - 8, iy - 20, 16, 16); }
        const bw = 24;
        ctx.fillStyle = '#111'; ctx.fillRect(ix - bw * 0.5, iy - 30, bw, 4);
        ctx.fillStyle = '#3ca4ff'; ctx.fillRect(ix - bw * 0.5, iy - 30, Math.max(0, Math.round(((t.armor || 0) / Math.max(1, t.maxArmor || 1)) * bw)), 2);
        ctx.fillStyle = '#34c768'; ctx.fillRect(ix - bw * 0.5, iy - 28, Math.max(1, Math.round((t.hp / Math.max(1, t.maxHp)) * bw)), 2);
        drawPixelText(ctx, 'TITAN MECH', ix, iy - 37, '#ffd447');
      } else if (t.kind === 'mk2') {
        drawShadow(t.x, t.y, t.z, 6, 3.2);
        ctx.drawImage(SPR.turretBase, ix - 12, iy - 17);
        ctx.drawImage(SPR.turretMk2Head[angleToIdx(t.angle)], ix - 13, iy - 18);
        if (t.hitFlash > 0) { ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(ix - 5, iy - 14, 10, 8); }
        ctx.fillStyle = '#111'; ctx.fillRect(ix - 7, iy - 19, 14, 2);
        ctx.fillStyle = '#5ce1ff'; ctx.fillRect(ix - 7, iy - 19, Math.max(1, Math.round((t.hp / Math.max(1, t.maxHp)) * 14)), 2);
        drawPixelText(ctx, 'MK. II', ix, iy - 25, '#9ef5ff');
      } else {
        drawShadow(t.x, t.y, t.z, 5.5, 3);
        ctx.drawImage(SPR.turretBase, ix - 12, iy - 17);
        ctx.drawImage(SPR.turretHead[angleToIdx(t.angle)], ix - 12, iy - 17);
        if (t.hitFlash > 0) { ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(ix - 4, iy - 13, 8, 8); }
        ctx.fillStyle = '#111'; ctx.fillRect(ix - 6, iy - 18, 12, 2);
        ctx.fillStyle = '#34c768'; ctx.fillRect(ix - 6, iy - 18, Math.max(1, Math.round((t.hp / Math.max(1, t.maxHp)) * 12)), 2);
      }
    } });

    for (const g of S.grenades) if (g.floor === f) dl.push({ sortY:g.y, fn:() => { drawShadow(g.x, g.y, f * C.FLOOR_HEIGHT, 3, 2); const [gx, gy] = worldToScreen(g.x, g.y, g.z), ix = Math.round(gx), iy = Math.round(gy); ctx.fillStyle = '#4e5d43'; ctx.fillRect(ix - 2, iy - 3, 4, 4); ctx.fillStyle = Math.floor(g.fuse * 12) % 2 ? '#ff4444' : '#ffe066'; ctx.fillRect(ix - 1, iy - 4, 2, 1); } });

    for (const z of S.zombies) if (z.floor === f) dl.push({ sortY:z.y, fn:() => {
      const [sx, sy] = worldToScreen(z.x, z.y, z.z), ix = Math.round(sx), iy = Math.round(sy);
      const isTrueBoss = z.type.startsWith('boss_'), isMini = z.type.startsWith('mini_'), isBoss = isTrueBoss || isMini, isT = z.type === 'tank';
      const sc = DS.ZOMBIE_SCALE[z.type] || 1.0;

      if (z.type === 'commander') {
        ctx.strokeStyle = 'rgba(180, 95, 255, 0.42)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(ix, iy + 1, 78, 78 * C.Y_SQUASH, 0, 0, Math.PI * 2); ctx.stroke();
      }
      if (isBoss) {
        const pulse = 1 + Math.sin(S.time * 6) * 0.10;
        ctx.strokeStyle = z.apex ? 'rgba(217, 107, 255, 0.85)' : 'rgba(255, 52, 52, 0.78)';
        ctx.lineWidth = isTrueBoss ? 2 : 1;
        ctx.beginPath(); ctx.ellipse(ix, iy + 1, 14 * sc * pulse * 0.55, 7.5 * sc * pulse * 0.55, 0, 0, Math.PI * 2); ctx.stroke();
      }
      if (z.state === 'brute_charge_windup' || z.state === 'stalker_dash_windup' || z.state === 'leap_windup' || z.state === 'archon_laser_windup') {
        const len = z.state === 'archon_laser_windup' ? 220 : z.state === 'leap_windup' ? 68 : 120;
        const [tx, ty] = worldToScreen(z.x + z.lungeDirX * len, z.y + z.lungeDirY * len, z.z + 4);
        ctx.save(); ctx.strokeStyle = 'rgba(255,55,55,0.9)'; ctx.setLineDash([4, 3]); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(ix, iy - 4); ctx.lineTo(tx, ty); ctx.stroke(); ctx.restore();
      }

      drawShadow(z.x, z.y, z.z, 5.5 * sc, 3 * sc);
      const mv = Math.hypot(z.vx, z.vy) > 4, ss = Math.sin(z.stridePhase), pose = !mv ? 0 : (ss >= 0 ? 1 : 2);
      const bc = mv ? -Math.abs(ss) * Math.min(1.5, sc) : Math.sin(S.time * 3 + z.id) * 0.4;
      let wx = 0, wy = 0;
      if (z.state === 'windup' || z.state === 'brute_charge_windup' || z.state === 'stalker_dash_windup' || z.state === 'leap_windup') { wx = -z.lungeDirX * 2; wy = -z.lungeDirY * 1.2 - 1; }
      else if (z.state === 'overlord_slam_windup') wy = -3;

      const rawSz = isBoss ? 36 : isT ? 32 : 28, baseOff = isBoss ? 27 : isT ? 23 : 20;
      const la = isBoss ? SPR.lower.boss : isT ? SPR.lower.tank : SPR.lower.zombie;
      const uo = SPR.upper[z.type] || SPR.upper.walker;
      const legSpr = la[angleToIdx(z.angle)][pose];
      const upSpr = (z.hitFlash > 0 ? uo.flash : uo.normal)[angleToIdx(z.upperAngle)];

      const dw = Math.round(rawSz * sc), dh = Math.round(rawSz * sc);
      const dx = Math.round(ix - (rawSz * 0.5) * sc), dy = Math.round(iy - baseOff * sc + bc);
      ctx.drawImage(legSpr, dx, dy, dw, dh);
      ctx.drawImage(upSpr, Math.round(dx + wx), Math.round(dy + wy), dw, dh);

      if (z.slowTimer > 0) { ctx.fillStyle = 'rgba(130,235,255,0.32)'; ctx.fillRect(ix - Math.round(5 * sc), iy - Math.round(16 * sc), Math.round(10 * sc), Math.round(12 * sc)); }
      if (z.buffed && z.type !== 'commander') { ctx.fillStyle = '#c875ff'; ctx.fillRect(ix - 1, iy - Math.round(20 * sc), 2, 2); }
      if (z.enraged) { ctx.strokeStyle = 'rgba(255,60,60,0.75)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(ix, iy + 1, 9 * sc * 0.6, 4.5 * sc * 0.6, 0, 0, Math.PI * 2); ctx.stroke(); }

      if (!isTrueBoss && z.hp < z.maxHp && (isT || isMini || z.type === 'phalanx' || z.type === 'commander' || z.type === 'spawner')) {
        const bw = Math.round(14 * Math.min(1.5, sc));
        ctx.fillStyle = '#111'; ctx.fillRect(ix - bw * 0.5, iy - Math.round(23 * sc), bw, 2);
        ctx.fillStyle = '#e04646'; ctx.fillRect(ix - bw * 0.5, iy - Math.round(23 * sc), Math.max(1, Math.round((z.hp / z.maxHp) * bw)), 2);
      }
    } });

    for (const pl of S.players) if (!pl.dead && pl.floor === f) dl.push({ sortY:pl.y, fn:() => {
      const [sx, sy] = worldToScreen(pl.x, pl.y, pl.z), ix = Math.round(sx), iy = Math.round(sy);
      drawShadow(pl.x, pl.y, pl.z, 5.5, 3);
      if (pl.reconnecting) {
        ctx.save(); ctx.globalAlpha = 0.48;
        ctx.strokeStyle = 'rgba(242,155,41,0.9)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(ix, iy + 1, 9, 5, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.drawImage(SPR.lower.soldier[angleToIdx(pl.legsAngle)][0], ix - 14, iy - 20);
        ctx.drawImage((SPR.upper[pl.classId] || SPR.upper.assault).default[angleToIdx(pl.upperAngle)], ix - 14, iy - 20);
        ctx.restore();
        drawPixelText(ctx, `${pl.name} [RECON]`, ix, iy - 26, '#ffe09e');
        return;
      }
      if (pl.downed) {
        ctx.strokeStyle = pl.isBeingRevived ? 'rgba(52,199,104,0.95)' : 'rgba(235,70,70,0.85)';
        ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(ix, iy + 1, 9, 5, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = pl.isBeingRevived ? '#2b8a4e' : '#c43b3b'; ctx.fillRect(ix - 5, iy - 5, 10, 5);
        if (pl.reviveProgress > 0) { ctx.fillStyle = '#111'; ctx.fillRect(ix - 8, iy - 13, 16, 2); ctx.fillStyle = '#34c768'; ctx.fillRect(ix - 8, iy - 13, Math.round(pl.reviveProgress * 16), 2); }
        drawPixelText(ctx, pl.isBeingRevived ? 'BEING REVIVED - TIMER PAUSED' : `REV ${Math.ceil(pl.bleedTimer)}S`, ix, iy - 22, pl.isBeingRevived ? '#6fff9d' : '#ff7878');
        return;
      }
      const mv = Math.hypot(pl.vx, pl.vy) > 10, ss = Math.sin(pl.stridePhase), pose = !mv ? 0 : (ss >= 0 ? 1 : 2), bc = mv ? -Math.abs(ss) * 1.2 : 0, br = !mv ? Math.sin(S.time * 4.2) * 0.55 : 0;
      ctx.drawImage(SPR.lower.soldier[angleToIdx(pl.legsAngle)][pose], ix - 14, Math.round(iy - 20 + bc));
      ctx.drawImage((SPR.upper[pl.classId] || SPR.upper.assault)[pl.activeSlot === 1 ? 'alt' : 'default'][angleToIdx(pl.upperAngle)], Math.round(ix - 14 + pl.leanX), Math.round(iy - 20 + bc + br + pl.leanY));
      if (pl.buffTimer > 0) { ctx.strokeStyle = 'rgba(72,201,255,0.75)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(ix, iy + 1, 7, 4, 0, 0, Math.PI * 2); ctx.stroke(); }
      if (pl.hitFlash > 0) { ctx.fillStyle = 'rgba(255,70,70,0.55)'; ctx.fillRect(ix - 4, iy - 15, 8, 12); }
      drawPixelText(ctx, pl.name, ix, iy - 26, pl.id === DS.net.localPlayerId ? '#ffe07d' : '#9dd4ff');
    } });

    dl.sort((a, b) => a.sortY - b.sortY);
    for (let i = 0; i < dl.length; i++) dl[i].fn();

    for (const b of S.bullets) {
      if (b.floor !== f) continue;
      const [bx1, by1] = worldToScreen(b.prevX, b.prevY, b.prevZ), [bx2, by2] = worldToScreen(b.x, b.y, b.z);
      if (b.kind === 'flame' || b.kind === 'thermal') {
        const t = b.life / b.maxLife;
        ctx.fillStyle = b.kind === 'thermal' ? (t > 0.55 ? '#b9f5ff' : '#ff6ee6') : (t > 0.65 ? '#fff3a8' : t > 0.35 ? '#ff9d2e' : '#e03e1a');
        ctx.fillRect(Math.round(bx2) - 1, Math.round(by2) - 1, t > 0.5 ? 2 : 3, t > 0.5 ? 2 : 3);
      } else if (b.kind === 'cryo') { ctx.fillStyle = '#bff8ff'; ctx.fillRect(Math.round(bx2) - 1, Math.round(by2) - 1, 3, 3); }
      else if (b.kind === 'plasma') { ctx.fillStyle = '#5ce1ff'; ctx.fillRect(Math.round(bx2) - 1, Math.round(by2) - 1, 3, 3); ctx.fillStyle = '#fff'; ctx.fillRect(Math.round(bx2), Math.round(by2), 1, 1); }
      else if (b.kind === 'xbolt' || b.kind === 'cryo_bolt' || b.kind === 'flame_bolt') {
        ctx.strokeStyle = b.kind === 'cryo_bolt' ? '#a8f8ff' : b.kind === 'flame_bolt' ? '#ff7b33' : '#ffbe55';
        ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(bx1, by1); ctx.lineTo(bx2, by2); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.fillRect(Math.round(bx2) - 1, Math.round(by2) - 1, 2, 2);
      } else if (b.kind === 'tesla' || b.kind === 'gauss' || b.kind === 'smart') {
        ctx.strokeStyle = b.kind === 'smart' ? '#ffd447' : b.kind === 'gauss' ? '#7af7ff' : '#66f0ff';
        ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(bx1, by1); ctx.lineTo(bx2, by2); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.fillRect(Math.round(bx2), Math.round(by2), 1, 1);
      } else if (b.kind === 'rocket' || b.kind === 'grenade' || b.kind === 'cluster_rocket' || b.kind === 'homing_missile' || b.kind === 'micro_missile') {
        ctx.strokeStyle = b.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(bx1, by1); ctx.lineTo(bx2, by2); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.fillRect(Math.round(bx2) - 1, Math.round(by2) - 1, 2, 2);
      } else {
        ctx.strokeStyle = b.color; ctx.lineWidth = (b.pierce > 1 || (b.tier || 0) >= 3 || b.kind === 'sniper') ? 2 : 1;
        ctx.beginPath(); ctx.moveTo(bx1, by1); ctx.lineTo(bx2, by2); ctx.stroke();
      }
    }
    for (const ep of S.enemyProjectiles) {
      if (ep.floor !== f) continue;
      const [ex, ey] = worldToScreen(ep.x, ep.y, ep.z);
      ctx.fillStyle = ep.color || '#8aff59'; ctx.fillRect(Math.round(ex) - 2, Math.round(ey) - 2, 4, 4);
      ctx.fillStyle = ep.color ? '#ffd8d0' : '#ebffd9'; ctx.fillRect(Math.round(ex) - 1, Math.round(ey) - 1, 2, 2);
    }
    for (const mf of DS.fx.muzzleFlashes) { if (mf.floor !== f) continue; const [fx, fy] = worldToScreen(mf.x, mf.y, mf.z); ctx.fillStyle = mf.color; ctx.fillRect(Math.round(fx) - 2, Math.round(fy) - 2, 4, 4); ctx.fillStyle = '#fff'; ctx.fillRect(Math.round(fx) - 1, Math.round(fy) - 1, 2, 2); }
    for (const ex of DS.fx.explosions) { if (ex.floor !== f) continue; const [xx, xy] = worldToScreen(ex.x, ex.y, ex.z + 4), fr = ex.life / ex.maxLife; ctx.fillStyle = `rgba(255,130,40,${fr * 0.65})`; ctx.beginPath(); ctx.ellipse(Math.round(xx), Math.round(xy), ex.r, ex.r * C.Y_SQUASH, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = `rgba(255,240,150,${fr})`; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.restore();
  }

  function carveCircle(lx, ly, r, strength = 1) {
    const g = lightCtx.createRadialGradient(lx, ly, 1, lx, ly, r);
    g.addColorStop(0, `rgba(255,255,255,${strength})`);
    g.addColorStop(0.6, `rgba(255,255,255,${strength * 0.55})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    lightCtx.fillStyle = g; lightCtx.beginPath(); lightCtx.arc(lx, ly, r, 0, Math.PI * 2); lightCtx.fill();
  }
  function carveCone(sx, sy, ang, len, spread) {
    const g = lightCtx.createRadialGradient(sx, sy, 4, sx, sy, len);
    g.addColorStop(0, 'rgba(255,255,255,0.98)'); g.addColorStop(0.7, 'rgba(255,255,255,0.75)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    lightCtx.fillStyle = g; lightCtx.beginPath(); lightCtx.moveTo(sx, sy); lightCtx.arc(sx, sy, len, ang - spread, ang + spread); lightCtx.closePath(); lightCtx.fill();
  }

  function renderLighting() {
    const S = DS.state, isBunker = S.mapId === 'bunker', isOutpost = S.mapId === 'outpost';
    const isRain = (S.mapId === 'city' && S.wave >= 11 && DS.fx.running);
    const lamps = DS.map.getMapLamps ? DS.map.getMapLamps(S.mapId) : [];

    if (isBunker || isRain) {
      lightCtx.globalCompositeOperation = 'source-over';
      lightCtx.clearRect(0, 0, C.VIEW_W, C.VIEW_H);
      lightCtx.fillStyle = isBunker ? 'rgba(2,3,6,0.97)' : 'rgba(6,10,18,0.54)';
      lightCtx.fillRect(0, 0, C.VIEW_W, C.VIEW_H);
      lightCtx.globalCompositeOperation = 'destination-out';
      for (const pl of S.players) { if (pl.dead || pl.reconnecting) continue; const [px, py] = worldToScreen(pl.x, pl.y, pl.z + 8); carveCircle(px, py + 4, isBunker ? 14 : 22, 0.85); if (!pl.downed) carveCone(px, py, pl.upperAngle, isBunker ? 118 : 105, 0.46); }
      const oc = DS.map.getOverclockPos(S.mapId), [ocx, ocy] = worldToScreen(oc.x, oc.y, 10); carveCircle(ocx, ocy, 24, 0.65);
      for (const mf of DS.fx.muzzleFlashes) { const [fx, fy] = worldToScreen(mf.x, mf.y, mf.z); carveCircle(fx, fy, 17, 0.85); }
      for (const el of DS.fx.explosionLights) { const [ex, ey] = worldToScreen(el.x, el.y, el.z + 4); carveCircle(ex, ey, el.r, Math.min(1, (el.life / el.maxLife) * 1.4)); }
      for (const b of S.bullets) if (b.kind === 'flame' || b.kind === 'thermal') { const [bx, by] = worldToScreen(b.x, b.y, b.z); carveCircle(bx, by, 42, 0.92); }
      for (const bm of DS.fx.beams) { const [x1, y1] = worldToScreen(bm.x1, bm.y1, bm.z1), [x2, y2] = worldToScreen(bm.x2, bm.y2, bm.z2); carveCircle((x1 + x2) * 0.5, (y1 + y2) * 0.5, 40, 0.8); }
      for (const bz of S.braziers) if (bz.litTimer > 0) { const [bx, by] = worldToScreen(bz.x, bz.y, 8); carveCircle(bx, by, 62 + Math.sin(S.time * 14 + bz.id) * 4, 0.96); }
      for (const cd of S.candles) if (cd.lit) { const [cx, cy] = worldToScreen(cd.x, cd.y, 4); carveCircle(cx, cy, 46 + Math.sin(S.time * 16 + cd.id) * 3, 0.92); }
      for (const pk of S.pickups) if (pk.type === 'supply_chest') { const [px, py] = worldToScreen(pk.x, pk.y, pk.z + 4); carveCircle(px, py, 34, 0.88); }
      for (const lp of lamps) {
        const fl = Math.sin(S.time * lp.speed + lp.phase) > -0.65 ? 0.58 : 0.16;
        const [lx, ly] = worldToScreen(lp.x, lp.y, lp.floor * C.FLOOR_HEIGHT + 16);
        carveCircle(lx, ly, lp.rad, isBunker ? fl * 0.65 : fl);
      }
      if (isRain) for (const [lx, ly] of [[115,235],[255,235],[425,235],[585,235],[235,335],[495,335]]) if (Math.sin(S.time * 23 + lx) > -0.88) { const [sx, sy] = worldToScreen(lx, ly, 18); carveCircle(sx, sy, 42, 0.88); }
      ctx.drawImage(lightCanvas, 0, 0);
    }

    if (DS.settings.gfxMode !== 'phone' && (isBunker || isOutpost || isRain)) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const lp of lamps) {
        const fl = Math.sin(S.time * lp.speed + lp.phase) > -0.65 ? 1 : 0.25;
        const [lx, ly] = worldToScreen(lp.x, lp.y, lp.floor * C.FLOOR_HEIGHT + 16);
        ctx.globalAlpha = fl; ctx.fillStyle = lp.color;
        ctx.beginPath(); ctx.arc(lx, ly, lp.rad * 0.72, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffe6a8'; ctx.fillRect(Math.round(lx) - 1, Math.round(ly) - 1, 2, 2);
      }
      ctx.globalAlpha = 1;
      if (isBunker) {
        for (const bz of S.braziers) if (bz.litTimer > 0) { const [bx, by] = worldToScreen(bz.x, bz.y, 8); ctx.fillStyle = 'rgba(255,120,30,0.12)'; ctx.beginPath(); ctx.arc(bx, by, 48, 0, Math.PI * 2); ctx.fill(); }
        for (const cd of S.candles) if (cd.lit) { const [cx, cy] = worldToScreen(cd.x, cd.y, 4); ctx.fillStyle = 'rgba(255,140,40,0.12)'; ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2); ctx.fill(); }
        for (const b of S.bullets) if (b.kind === 'flame') { const [bx, by] = worldToScreen(b.x, b.y, b.z); ctx.fillStyle = 'rgba(255,130,30,0.14)'; ctx.beginPath(); ctx.arc(bx, by, 28, 0, Math.PI * 2); ctx.fill(); }
      }
      ctx.restore();
    }

    if (isBunker) {
      for (const z of S.zombies) { const sc = DS.ZOMBIE_SCALE[z.type] || 1; const [zx, zy] = worldToScreen(z.x, z.y, z.z + 13 * sc), ix = Math.round(zx + Math.cos(z.upperAngle) * 2 * sc), iy = Math.round(zy + Math.sin(z.upperAngle) * 1.2 * sc); ctx.fillStyle = z.type === 'spitter' || z.type === 'boss_queen' ? '#7eff66' : z.type.startsWith('boss_') ? '#ffaa22' : '#ff3838'; ctx.fillRect(ix - 1, iy, 1, 1); ctx.fillRect(ix + 1, iy, 1, 1); }
    }
    if (isRain) {
      ctx.strokeStyle = 'rgba(155,195,255,0.42)'; ctx.lineWidth = 1; ctx.beginPath();
      for (const rd of DS.fx.rainDrops) { ctx.moveTo(Math.round(rd.x), Math.round(rd.y)); ctx.lineTo(Math.round(rd.x - 2), Math.round(rd.y + 5)); }
      ctx.stroke();
    }
  }

  function renderOffscreenTeammates() {
    const S = DS.state;
    const localP = S.players.find(pl => pl.id === DS.net.localPlayerId) || S.players[0];
    if (!localP || S.players.length <= 1) return;
    for (const m of S.players) {
      if (m.id === localP.id || m.dead) continue;
      const [mx, my] = worldToScreen(m.x, m.y, m.z + 8);
      if (mx >= 8 && mx <= C.VIEW_W - 8 && my >= 10 && my <= C.VIEW_H - 10) continue;
      const ang = Math.atan2(my - C.VIEW_H * 0.5, mx - C.VIEW_W * 0.5);
      const ex = Math.round(Math.max(26, Math.min(C.VIEW_W - 26, C.VIEW_W * 0.5 + Math.cos(ang) * 144)));
      const ey = Math.round(Math.max(36, Math.min(C.VIEW_H - 32, C.VIEW_H * 0.5 + Math.sin(ang) * 66)));
      const pulseDown = m.downed && (Math.floor(S.time * 6) % 2 === 0);
      const arrowCol = m.reconnecting ? '#f29b29' : m.downed ? (pulseDown ? '#ff3838' : '#ff8c8c') : '#38d2ff';
      ctx.save(); ctx.translate(ex, ey); ctx.rotate(ang); ctx.fillStyle = arrowCol;
      ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(3, -3.5); ctx.lineTo(3, 3.5); ctx.closePath(); ctx.fill(); ctx.restore();
      const distM = Math.max(1, Math.round(Math.hypot(m.x - localP.x, m.y - localP.y) / 14));
      const bw = 18, bx = ex - bw * 0.5, by = ey - 2;
      ctx.fillStyle = 'rgba(8,10,15,0.85)'; ctx.fillRect(bx - 1, by - 1, bw + 2, 4);
      ctx.fillStyle = m.reconnecting ? '#f29b29' : m.downed ? '#e44b4b' : '#34c768';
      ctx.fillRect(bx, by, Math.max(m.downed ? bw : 1, Math.round(Math.max(0, Math.min(1, m.hp / Math.max(1, m.maxHp))) * bw)), 2);
      drawPixelText(ctx, m.name.slice(0, 7), ex, ey - 9, m.reconnecting ? '#ffe09e' : '#cfefff');
      drawPixelText(ctx, m.downed ? (m.isBeingRevived ? 'REVIVING' : `+ REVIVE ${distM}M`) : `${(S.mapId !== 'bunker' && m.floor !== localP.floor) ? `${m.floor + 1}F ` : ''}${distM}M`, ex, ey + 4, m.downed ? (pulseDown ? '#ff5555' : '#ffb0b0') : '#ffd447');
    }
  }

  function renderRadar() {
    let p = DS.state.players.find(pl => pl.id === DS.net.localPlayerId) || DS.state.players[0];
    if (p && p.dead) p = DS.state.players.find(pl => !pl.dead && !pl.downed) || DS.state.players.find(pl => !pl.dead) || p;
    if (!p) return;
    const w = 96, c = 48, scale = 0.22;
    radarCtx.clearRect(0, 0, w, w);
    radarCtx.save(); radarCtx.beginPath(); radarCtx.arc(c, c, c - 2, 0, Math.PI * 2); radarCtx.clip();
    radarCtx.strokeStyle = 'rgba(56,210,255,0.16)'; radarCtx.lineWidth = 1;
    radarCtx.beginPath(); radarCtx.arc(c, c, 20, 0, Math.PI * 2); radarCtx.arc(c, c, 36, 0, Math.PI * 2); radarCtx.stroke();
    radarCtx.fillStyle = 'rgba(120,150,180,0.45)';
    for (const wl of DS.map.walls[p.floor] || []) { if (wl.kind === 'bush') continue; radarCtx.fillRect(c + (wl.x - p.x) * scale, c + (wl.y - p.y) * scale, Math.max(1.5, wl.w * scale), Math.max(1.5, wl.h * scale)); }
    radarCtx.fillStyle = '#38d2ff';
    for (const st of DS.map.stairs) if (st.floorLow === p.floor || st.floorHigh === p.floor) radarCtx.fillRect(c + (st.x + st.w * 0.5 - p.x) * scale - 2, c + (st.y + st.h * 0.5 - p.y) * scale - 2, 4, 4);
    for (const pk of DS.state.pickups) if (pk.type === 'supply_chest' && pk.floor === p.floor) { radarCtx.fillStyle = '#ffd447'; radarCtx.fillRect(c + (pk.x - p.x) * scale - 2, c + (pk.y - p.y) * scale - 2, 4, 4); }
    for (const z of DS.state.zombies) {
      if (z.floor !== p.floor) continue;
      const isB = z.type.startsWith('boss_') || z.type.startsWith('mini_');
      radarCtx.fillStyle = isB ? '#ffd447' : z.type === 'commander' ? '#d96bff' : '#ff4444';
      radarCtx.beginPath(); radarCtx.arc(c + (z.x - p.x) * scale, c + (z.y - p.y) * scale, isB ? 3.2 : 1.8, 0, Math.PI * 2); radarCtx.fill();
    }
    for (const m of DS.state.players) {
      if (m.dead || m.id === p.id || m.floor !== p.floor) continue;
      radarCtx.fillStyle = m.downed ? '#ff4444' : m.reconnecting ? '#f29b29' : '#48e5ff';
      radarCtx.fillRect(c + (m.x - p.x) * scale - 1.5, c + (m.y - p.y) * scale - 1.5, 3, 3);
    }
    radarCtx.fillStyle = '#34c768'; radarCtx.beginPath(); radarCtx.arc(c, c, 2.5, 0, Math.PI * 2); radarCtx.fill();
    radarCtx.restore();
  }

  function renderHitmarker(hx, hy) {
    if (hitmarkerTimer <= 0) return;
    const isKill = hitmarkerKill;
    const col = isKill ? '#ff3838' : '#ffffff';
    const rIn = isKill ? 2.5 : 2;
    const rOut = isKill ? 6.5 : 4.8;
    ctx.save();
    ctx.strokeStyle = col;
    ctx.lineWidth = isKill ? 1.6 : 1.2;
    ctx.globalAlpha = Math.min(1, hitmarkerTimer / 0.12);
    ctx.beginPath();
    ctx.moveTo(hx - rOut, hy - rOut); ctx.lineTo(hx - rIn, hy - rIn);
    ctx.moveTo(hx + rOut, hy - rOut); ctx.lineTo(hx + rIn, hy - rIn);
    ctx.moveTo(hx - rOut, hy + rOut); ctx.lineTo(hx - rIn, hy + rIn);
    ctx.moveTo(hx + rOut, hy + rOut); ctx.lineTo(hx + rIn, hy + rIn);
    ctx.stroke();
    ctx.restore();
  }

  function renderGame() {
    ctx.save();
    if (DS.fx.shake > 0.1) ctx.translate(Math.round((Math.random() - 0.5) * DS.fx.shake * 2), Math.round((Math.random() - 0.5) * DS.fx.shake * 2));
    for (let f = 0; f < 3; f++) renderFloor(f);
    for (const bm of DS.fx.beams) { const [x1, y1] = worldToScreen(bm.x1, bm.y1, bm.z1), [x2, y2] = worldToScreen(bm.x2, bm.y2, bm.z2); ctx.save(); ctx.globalAlpha = bm.life / bm.maxLife; ctx.strokeStyle = bm.color; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore(); }
    if (DS.state.mapId === 'city') {
      const drawRoof = (r, z, tc) => { const [rx, ry] = worldToScreen(r.x - 4, r.y - 4, z), rw = r.w + 8, rh = Math.round((r.h + 8) * C.Y_SQUASH); ctx.fillStyle = '#2c313b'; ctx.fillRect(Math.round(rx), Math.round(ry), rw, rh); ctx.fillStyle = '#3d4452'; ctx.fillRect(Math.round(rx) + 8, Math.round(ry) + 8, rw - 16, rh - 16); ctx.fillStyle = tc; ctx.fillRect(Math.round(rx), Math.round(ry) + rh, rw, 5); };
      if (DS.fx.mainRoofAlpha > 0.03) { ctx.save(); ctx.globalAlpha = DS.fx.mainRoofAlpha; drawRoof(DS.map.MAIN_BLDG, 3 * C.FLOOR_HEIGHT, '#1a1e26'); ctx.restore(); }
      if (DS.fx.outpostRoofAlpha > 0.03) { ctx.save(); ctx.globalAlpha = DS.fx.outpostRoofAlpha; drawRoof(DS.map.OUTPOST_BLDG, 2 * C.FLOOR_HEIGHT, '#202736'); ctx.restore(); }
    }
    for (const pt of DS.fx.particles) { if (!pt.active) continue; const [px, py] = worldToScreen(pt.x, pt.y, pt.z); ctx.fillStyle = pt.color; ctx.fillRect(Math.round(px), Math.round(py), pt.size, pt.size); }
    renderLighting();
    for (const dn of DS.fx.dmgNums) { if (!dn.active) continue; const [dx, dy] = worldToScreen(dn.x, dn.y, dn.z); drawPixelText(ctx, dn.text, dx, dy, dn.color, null); }
    for (const pg of DS.state.pings) {
      const [px, py] = worldToScreen(pg.x, pg.y, pg.z + 4), pulse = 1 + Math.sin(DS.state.time * 10) * 0.25;
      if (px >= 6 && px <= C.VIEW_W - 6 && py >= 6 && py <= C.VIEW_H - 6) { ctx.strokeStyle = '#38d2ff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(Math.round(px), Math.round(py), 8 * pulse, 5 * pulse, 0, 0, Math.PI * 2); ctx.stroke(); drawPixelText(ctx, `PING:${pg.loc}`, px, py - 14, '#9ef5ff'); }
      else { const ang = Math.atan2(py - C.VIEW_H * 0.5, px - C.VIEW_W * 0.5), ex = Math.max(12, Math.min(C.VIEW_W - 12, C.VIEW_W * 0.5 + Math.cos(ang) * 142)), ey = Math.max(14, Math.min(C.VIEW_H - 14, C.VIEW_H * 0.5 + Math.sin(ang) * 72)); ctx.fillStyle = '#38d2ff'; ctx.fillRect(Math.round(ex) - 2, Math.round(ey) - 2, 5, 5); drawPixelText(ctx, pg.loc, ex, ey - 10, '#9ef5ff'); }
    }
    renderOffscreenTeammates();
    if (DS.fx.spectatingName) {
      drawPixelText(ctx, `SPECTATING ${DS.fx.spectatingName} - RESPAWN NEXT WAVE`, C.VIEW_W * 0.5, C.VIEW_H - 36, '#ffd447', 'rgba(10,13,18,0.85)');
    }
    const useMouseCross = DS.fx.running && !DS.fx.paused && !DS.fx.isTouch && !DS.settings.autoAim && DS.fx.mouseActive;
    const cx = useMouseCross ? Math.round(DS.ui.input.mouseScreenX) : C.VIEW_W * 0.5;
    const cy = useMouseCross ? Math.round(DS.ui.input.mouseScreenY) : C.VIEW_H * 0.5;
    if (useMouseCross) {
      ctx.fillStyle = 'rgba(242,155,41,0.92)'; ctx.fillRect(cx - 4, cy, 3, 1); ctx.fillRect(cx + 2, cy, 3, 1); ctx.fillRect(cx, cy - 4, 1, 3); ctx.fillRect(cx, cy + 2, 1, 3);
    }
    renderHitmarker(cx, cy);
    ctx.restore();
    renderRadar();
  }

  // ===== ANIMATED PIXEL-ART MAIN MENU DIORAMA =====
  function renderMenuBackdrop(ts) {
    const w = C.VIEW_W, h = C.VIEW_H, t = ts * 0.001;

    // 1. Night Sky & Ruined City Skyline
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#070a10'); sky.addColorStop(0.45, '#141d2b'); sky.addColorStop(0.68, '#1d2530'); sky.addColorStop(1, '#0c0f14');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);

    // Subtle Distant Reddish Moon / Quarantine Glow
    const mg = ctx.createRadialGradient(255, 34, 4, 255, 34, 46);
    mg.addColorStop(0, 'rgba(255,140,85,0.28)'); mg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(255, 34, 46, 0, Math.PI * 2); ctx.fill();

    // Ruined Skyline Buildings
    ctx.fillStyle = '#0c1017';
    for (let i = 0; i < 13; i++) {
      const bx = i * 26 - 4, bh = 36 + ((i * 41) % 44);
      ctx.fillRect(bx, 112 - bh, 24, bh + 8);
      if (i % 2 === 0) ctx.fillRect(bx + 4, 112 - bh - 5, 10, 5);
      if (i % 3 === 0) {
        ctx.fillStyle = 'rgba(242,155,41,0.22)';
        ctx.fillRect(bx + 6, 112 - bh + 9, 3, 3);
        ctx.fillRect(bx + 13, 112 - bh + 18, 3, 3);
        ctx.fillStyle = '#0c1017';
      } else if (i % 4 === 1) {
        ctx.fillStyle = 'rgba(56,210,255,0.16)';
        ctx.fillRect(bx + 11, 112 - bh + 12, 3, 3);
        ctx.fillStyle = '#0c1017';
      }
    }

    // 2. Occasional Giant 2.5x Boss Silhouette Stalking Through Horizon Fog
    const bossCycle = (t * 0.08) % 1;
    if (bossCycle < 0.72) {
      const bx = -40 + (bossCycle / 0.72) * (w + 90);
      const bTypes = ['boss_brute', 'boss_overlord', 'boss_goliath', 'boss_archon'];
      const bType = bTypes[Math.floor(t / 12.5) % bTypes.length];
      const bIdx = angleToIdx(0);
      const bPose = Math.sin(t * 2.4) >= 0 ? 1 : 2;
      ctx.save();
      ctx.globalAlpha = 0.24;
      ctx.filter = 'brightness(0.18)';
      ctx.drawImage(SPR.lower.boss[bIdx][bPose], Math.round(bx) - 36, 56, 72, 72);
      ctx.drawImage(SPR.upper[bType].normal[bIdx], Math.round(bx) - 36, 56, 72, 72);
      ctx.restore();
      // Glowing Distant Eyes
      ctx.fillStyle = 'rgba(255,60,60,0.65)';
      ctx.fillRect(Math.round(bx) + 6, 75, 2, 2);
      ctx.fillRect(Math.round(bx) + 10, 75, 2, 2);
    }

    // Distant Fog Band
    const fog = ctx.createLinearGradient(0, 82, 0, 118);
    fog.addColorStop(0, 'rgba(24,34,48,0)'); fog.addColorStop(0.55, 'rgba(28,38,52,0.52)'); fog.addColorStop(1, 'rgba(20,25,33,0.92)');
    ctx.fillStyle = fog; ctx.fillRect(0, 82, w, 36);

    // 3. Wet Asphalt Street & Sidewalk Curb
    ctx.fillStyle = '#282f3a'; ctx.fillRect(0, 110, w, 4);
    ctx.fillStyle = '#181d25'; ctx.fillRect(0, 114, w, 66);
    ctx.fillStyle = 'rgba(181,141,56,0.38)';
    for (let x = 6; x < w; x += 28) ctx.fillRect(x, 149, 13, 2);

    // 4. Wrecked Armored Police APC with Blinking Red/Blue Hazard Lightbar
    const apcX = 96, apcY = 104;
    const redOn = Math.floor(t * 4.5) % 2 === 0;
    // Glow pools cast on street
    const rg = ctx.createRadialGradient(apcX + 18, apcY + 18, 2, apcX + 18, apcY + 18, 42);
    rg.addColorStop(0, redOn ? 'rgba(255,48,56,0.36)' : 'rgba(56,145,255,0.36)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(apcX + 18, apcY + 18, 42, 0, Math.PI * 2); ctx.fill();
    // APC shadow
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.beginPath(); ctx.ellipse(apcX + 34, apcY + 34, 38, 6, 0, 0, Math.PI * 2); ctx.fill();
    // Armored body
    ctx.fillStyle = '#1c2430'; ctx.fillRect(apcX, apcY + 10, 68, 20);
    ctx.fillStyle = '#2c394c'; ctx.fillRect(apcX + 2, apcY + 8, 56, 10);
    ctx.fillStyle = '#cfd9e6'; ctx.fillRect(apcX + 18, apcY + 13, 26, 7); // Police stripe
    ctx.fillStyle = '#0e141c'; ctx.fillRect(apcX + 54, apcY + 11, 10, 6); // Cracked windshield
    // Turret / Roof Mount
    ctx.fillStyle = '#212b3a'; ctx.fillRect(apcX + 24, apcY + 2, 18, 7);
    ctx.fillStyle = '#4e5d73'; ctx.fillRect(apcX + 42, apcY + 4, 15, 2);
    // Blinking Red/Blue Lightbar
    ctx.fillStyle = redOn ? '#ff3c46' : '#4a181c'; ctx.fillRect(apcX + 26, apcY + 0, 6, 3);
    ctx.fillStyle = !redOn ? '#3ca4ff' : '#182b44'; ctx.fillRect(apcX + 33, apcY + 0, 6, 3);
    // Armored Wheels
    ctx.fillStyle = '#0c0e12';
    for (const wx of [apcX + 6, apcX + 26, apcX + 48]) { ctx.beginPath(); ctx.arc(wx + 5, apcY + 30, 6, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#3b4452'; ctx.fillRect(wx + 3, apcY + 28, 4, 4); ctx.fillStyle = '#0c0e12'; }
    // Rising smoke wisps from APC hood
    for (let i = 0; i < 4; i++) {
      const sy = apcY + 6 - ((t * 14 + i * 10) % 34);
      const sx = apcX + 58 + Math.sin(t * 2 + i) * 4;
      ctx.fillStyle = `rgba(95,105,120,${Math.max(0, 0.28 - (apcY + 6 - sy) * 0.008)})`;
      ctx.fillRect(Math.round(sx), Math.round(sy), 5 + i, 4);
    }

    // 5. Shuffling Sprite-Stacked Pixel-Art Zombies
    const zActors = [
      { type:'walker',  spd:9,  y:134, off:0,   sc:1.15 },
      { type:'runner',  spd:17, y:141, off:120, sc:1.15 },
      { type:'spitter', spd:11, y:136, off:210, sc:1.15 },
      { type:'tank',    spd:7,  y:146, off:65,  sc:1.28 }
    ];
    for (const za of zActors) {
      const zx = ((t * za.spd + za.off) % (w + 48)) - 24;
      const isT = za.type === 'tank';
      const idx = angleToIdx(0);
      const pose = Math.sin(t * (isT ? 4 : 7) + za.off) >= 0 ? 1 : 2;
      const rawSz = isT ? 32 : 28, baseOff = isT ? 23 : 20;
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.ellipse(Math.round(zx), za.y + 1, 7 * za.sc, 3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.drawImage((isT ? SPR.lower.tank : SPR.lower.zombie)[idx][pose], Math.round(zx - rawSz * 0.5 * za.sc), Math.round(za.y - baseOff * za.sc), Math.round(rawSz * za.sc), Math.round(rawSz * za.sc));
      ctx.drawImage(SPR.upper[za.type].normal[idx], Math.round(zx - rawSz * 0.5 * za.sc), Math.round(za.y - baseOff * za.sc), Math.round(rawSz * za.sc), Math.round(rawSz * za.sc));
    }

    // 6. Concrete Jersey Barriers (Midground Cover)
    const drawBarrier = (bx, by) => {
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(bx, by + 10, 32, 3);
      ctx.fillStyle = '#4a525e'; ctx.fillRect(bx, by + 4, 32, 7);
      ctx.fillStyle = '#737d8c'; ctx.fillRect(bx + 2, by, 28, 4);
      ctx.fillStyle = '#f29b29'; ctx.fillRect(bx + 4, by + 2, 5, 2); ctx.fillRect(bx + 14, by + 2, 5, 2); ctx.fillRect(bx + 24, by + 2, 4, 2);
    };
    drawBarrier(180, 148);
    drawBarrier(216, 152);

    // 7. Foreground Hero Soldier Scanning with Volumetric Flashlight Cone
    const sx = 266, sy = 158, bob = Math.round(Math.sin(t * 3.5) * 0.5);
    const sweep = Math.PI + Math.sin(t * 0.9) * 0.24;
    ctx.save(); ctx.translate(sx, sy); ctx.scale(2.2, 2.2);
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.beginPath(); ctx.ellipse(0, 1, 6, 3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.translate(-4, -9); ctx.rotate(sweep - Math.PI);
    const fb = ctx.createLinearGradient(0, 0, -96, 0);
    fb.addColorStop(0, 'rgba(205,242,255,0.34)'); fb.addColorStop(0.65, 'rgba(180,230,255,0.10)'); fb.addColorStop(1, 'rgba(180,230,255,0)');
    ctx.fillStyle = fb; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-98, -28); ctx.lineTo(-98, 22); ctx.closePath(); ctx.fill();
    ctx.restore();
    const sIdx = angleToIdx(sweep);
    ctx.drawImage(SPR.lower.soldier[sIdx][0], -14, -20);
    ctx.drawImage((SPR.upper[DS.ui.selectedClass || 'assault'] || SPR.upper.assault).default[sIdx], -14, -20 + bob);
    ctx.restore();

    // 8. Drifting Ash Embers & Dust Motes
    for (let i = 0; i < 30; i++) {
      const ax = ((i * 53 - t * (10 + (i % 5) * 3)) % w + w) % w;
      const ay = ((i * 29 + t * (5 + (i % 4) * 2)) % h);
      const isEmber = i % 4 === 0;
      ctx.fillStyle = isEmber ? `rgba(255,${120 + (i % 60)},40,0.72)` : 'rgba(200,215,230,0.34)';
      ctx.fillRect(Math.round(ax), Math.round(ay), isEmber ? 2 : 1, 1);
    }
  }

  function animateOpenShowcases(ts) {
    const t = ts * 0.001;
    const armEl = document.getElementById('scr-armory');
    if (armEl && !armEl.classList.contains('hidden')) {
      const ttCv = document.getElementById('turntable-canvas');
      if (ttCv && !document.getElementById('armory-tab-class').classList.contains('hidden')) {
        drawTurntable(ttCv, DS.ui.selectedClass || 'assault', t);
      }
    }
    const manEl = document.getElementById('scr-manual');
    if (manEl && !manEl.classList.contains('hidden')) {
      const bestEl = document.getElementById('manual-tab-bestiary');
      if (bestEl && !bestEl.classList.contains('hidden')) {
        bestEl.querySelectorAll('canvas[data-beast-type]').forEach(cv => {
          drawZombieShowcase(cv, cv.dataset.beastType, t);
        });
      }
    }
  }

  buildCaches();

  // Hook DS.sim.handleFx to flash crisp hitmarker on local hits
  const origHandleFx = DS.sim.handleFx;
  DS.sim.handleFx = function (ev) {
    if (ev && ev.k === 'dmg' && DS.fx.running && typeof ev.t === 'string' && ev.t[0] !== '+') {
      triggerHitmarker(false);
    }
    return origHandleFx(ev);
  };

  DS.ui.init();

  let lastTs = performance.now(), acc = 0, lastRafTime = performance.now();
  function loop(ts) {
    lastRafTime = performance.now();
    const dt = Math.min(0.1, (ts - lastTs) / 1000);
    lastTs = ts;
    DS.audio.tickMusic();

    if (hitmarkerTimer > 0) {
      hitmarkerTimer = Math.max(0, hitmarkerTimer - dt);
      if (hitmarkerTimer <= 0) hitmarkerKill = false;
    }

    if (DS.fx.running) {
      if (!lastWasRunning) {
        lastWasRunning = true;
        lastTrackedKills = (DS.state.stats && DS.state.stats.kills) || 0;
        lastTrackedDmg = (DS.state.stats && DS.state.stats.damageDealt) || 0;
        lastTrackedWave = DS.state.wave || 1;
      }
      if (!DS.fx.paused) {
        acc += dt;
        let steps = 0;
        while (acc >= C.DT && steps < 4) {
          const lp = DS.state.players.find(pl => pl.id === DS.net.localPlayerId) || DS.state.players[0];
          if (DS.fx.godMode && lp && !lp.reconnecting) {
            lp.hp = lp.maxHp; lp.armor = lp.maxArmor; lp.invuln = 1.0; lp.downed = false; lp.dead = false;
          }
          if (DS.net.mode !== 'client') {
            DS.sim.step();
            if (DS.net.mode === 'host') {
              DS.net.syncAccum += C.DT;
              if (DS.net.syncAccum >= 1 / 20) { DS.net.syncAccum = 0; DS.net.sendSnapshot(); }
            }
          } else {
            DS.sim.stepGuestClient();
            DS.net.syncAccum += C.DT;
            if (DS.net.syncAccum >= 1 / 20) { DS.net.syncAccum = 0; DS.net.sendInput(); }
          }
          if (DS.fx.godMode && lp && !lp.reconnecting) {
            lp.hp = lp.maxHp; lp.armor = lp.maxArmor; lp.downed = false; lp.dead = false;
          }
          DS.sim.updateFX();
          acc -= C.DT; steps++;
        }

        // Track lethal kills, hits & wave clears for both Host/Solo and Guest clients
        const st = DS.state.stats || {};
        if ((st.kills || 0) > lastTrackedKills) {
          lastTrackedKills = st.kills;
          triggerHitmarker(true);
        } else if ((st.damageDealt || 0) > lastTrackedDmg) {
          lastTrackedDmg = st.damageDealt;
          triggerHitmarker(false);
        }
        if ((DS.state.wave || 1) > lastTrackedWave && !DS.state.matchEnded) {
          triggerWaveFanfare(lastTrackedWave);
          lastTrackedWave = DS.state.wave;
        }

        if (steps > 0) DS.ui.updateHUD();
      }
      renderGame();
    } else {
      lastWasRunning = false;
      renderMenuBackdrop(ts);
    }

    animateOpenShowcases(ts);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  setInterval(() => {
    if (!document.hidden) return;
    if (!DS.fx.running || DS.fx.paused || DS.net.mode !== 'host') return;
    if (performance.now() - lastRafTime < 80) return;
    for (let i = 0; i < 3; i++) DS.sim.step();
    DS.net.sendSnapshot();
  }, 50);
})();