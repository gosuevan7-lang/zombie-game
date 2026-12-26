(() => {
  'use strict';
  const DS = window.DS;
  const { ANGLE_STEPS } = DS;

  // 2.5D Solid Sprite Stacker (36 cached angles, 0.6px vertical step)
  const SPRITE_CACHE = {
    lower: { soldier: [], zombie: [], tank: [], boss: [] },
    upper: {
      infantry: { default: [], shotgun: [] },
      heavy:    { default: [], shotgun: [] },
      medic:    { default: [], shotgun: [] },
      walker:        { normal: [], flash: [] },
      runner:        { normal: [], flash: [] },
      spitter:       { normal: [], flash: [] },
      tank:          { normal: [], flash: [] },
      boss_brute:    { normal: [], flash: [] },
      boss_queen:    { normal: [], flash: [] },
      boss_stalker:  { normal: [], flash: [] },
      boss_overlord: { normal: [], flash: [] }
    },
    turretBase: null,
    turretHead: [],
    medStation: null,
    barrel: null,
    crate: null,
    overclock: null,
    brazier: null,
    candle: null,
    coin: null
  };

  const PAL = {
    K:[24,27,34], G:[66,74,86], L:[115,126,142], S:[220,175,140], W:[232,238,246], M:[195,150,75],
    O1:[58,76,52], O2:[78,102,68], O3:[98,124,84],
    H1:[48,56,70], H2:[68,80,98], H3:[94,110,134], Y:[226,170,62],
    C1:[112,122,136], C2:[164,174,188], R:[206,52,58], V:[84,198,245],
    Z1:[88,112,86], Z2:[114,142,108], Z3:[138,168,130], ZC:[66,78,96], ZD:[92,68,58], ZB:[152,42,46],
    RN:[138,86,82], SP:[76,196,88], SG:[134,245,110],
    T1:[76,54,62], T2:[108,74,82], T3:[136,98,104], TB:[186,174,154], TE:[242,68,68],
    B1:[56,26,36], B2:[98,38,52], B3:[148,54,68], BG:[255,160,52],
    Q1:[42,92,54], Q2:[78,168,76], Q3:[148,248,102],
    S1:[34,28,48], S2:[64,48,88], S3:[116,74,138],
    E:[54,218,118], BR:[198,44,44], BY:[228,176,48], GL:[255,216,75]
  };

  const bv = (defs, cm) => defs.map(d => ({
    w: d[0].length,
    h: d.length,
    grid: d.map(r => [...r].map(c => c === '.' ? null : (cm[c] || c)))
  }));

  function renderStackedSprite(layers, ang, opts = {}) {
    const sz = opts.canvasSize || 28;
    const zs = opts.zStart || 0;
    const sh = opts.sliceHeight || 0.6;
    const sub = opts.subSamples || 2;
    const wf = !!opts.whiteFlash;

    const c = document.createElement('canvas');
    c.width = sz;
    c.height = sz;
    const c2 = c.getContext('2d');
    const img = c2.createImageData(sz, sz);
    const data = img.data;
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);
    const cx = sz * 0.5;
    const by = opts.baseY !== undefined ? opts.baseY : sz * 0.72;
    const tot = layers.length * sub;
    const cb = new Uint8ClampedArray(sz * sz * 4);

    for (let li = 0; li < layers.length; li++) {
      const L = layers[li];
      const hw = L.w * 0.5;
      const hh = L.h * 0.5;
      for (let s = 0; s < sub; s++) {
        const si = li * sub + s;
        const zOff = (zs + si) * sh;
        const shade = 0.78 + ((zs + si) / Math.max(1, (opts.totalNormSteps || tot))) * 0.30;
        for (let py = 0; py < sz; py++) {
          const dy = (py - (by - zOff)) / 0.72;
          for (let px = 0; px < sz; px++) {
            const dx = px - cx;
            const ix = Math.floor(dx * cos + dy * sin + hw);
            const iy = Math.floor(-dx * sin + dy * cos + hh);
            if (ix < 0 || ix >= L.w || iy < 0 || iy >= L.h) continue;
            const pk = L.grid[iy][ix];
            if (!pk) continue;
            const rgb = PAL[pk];
            if (!rgb) continue;
            const idx = (py * sz + px) * 4;
            if (wf) {
              cb[idx] = 255; cb[idx + 1] = 250; cb[idx + 2] = 240; cb[idx + 3] = 255;
            } else {
              const b = (dx < 0 ? 1.04 : 0.96) * shade;
              cb[idx] = Math.min(255, Math.round(rgb[0] * b));
              cb[idx + 1] = Math.min(255, Math.round(rgb[1] * b));
              cb[idx + 2] = Math.min(255, Math.round(rgb[2] * b));
              cb[idx + 3] = 255;
            }
          }
        }
      }
    }

    for (let py = 0; py < sz; py++) {
      for (let px = 0; px < sz; px++) {
        const idx = (py * sz + px) * 4;
        if (cb[idx + 3] > 0) {
          data[idx] = cb[idx];
          data[idx + 1] = cb[idx + 1];
          data[idx + 2] = cb[idx + 2];
          data[idx + 3] = 255;
        } else if (!wf) {
          const n = (px > 0 && cb[(py * sz + px - 1) * 4 + 3] > 0) ||
                    (px < sz - 1 && cb[(py * sz + px + 1) * 4 + 3] > 0) ||
                    (py > 0 && cb[((py - 1) * sz + px) * 4 + 3] > 0) ||
                    (py < sz - 1 && cb[((py + 1) * sz + px) * 4 + 3] > 0);
          if (n) {
            data[idx] = 16; data[idx + 1] = 19; data[idx + 2] = 26; data[idx + 3] = 225;
          }
        }
      }
    }

    c2.putImageData(img, 0, 0);
    return c;
  }

  function buildSpriteCaches() {
    const lM = { K: 'K', P: 'O1', B: 'M' };
    const lIdle = bv([['........','..KK....','..KK....','........','........','..KK....','..KK....','........'],['........','..PP....','..PP....','........','........','..PP....','..PP....','........'],['........','..PPP...','..PPP...','..PPP...','..PPP...','..PPP...','..PPP...','........'],['........','..BBB...','..BBB...','..BBB...','..BBB...','..BBB...','..BBB...','........']], lM);
    const lA    = bv([['........','....KK..','....KK..','........','........','.KK.....','.KK.....','........'],['........','...PP...','...PP...','........','........','..PP....','..PP....','........'],['........','..PPP...','..PPP...','..PPP...','..PPP...','..PPP...','..PPP...','........'],['........','..BBB...','..BBB...','..BBB...','..BBB...','..BBB...','..BBB...','........']], lM);
    const lB    = bv([['........','.KK.....','.KK.....','........','........','....KK..','....KK..','........'],['........','..PP....','..PP....','........','........','...PP...','...PP...','........'],['........','..PPP...','..PPP...','..PPP...','..PPP...','..PPP...','..PPP...','........'],['........','..BBB...','..BBB...','..BBB...','..BBB...','..BBB...','..BBB...','........']], lM);

    const mkSol = (ck, hg) => {
      const m = ck === 'infantry'
        ? { A:'O1', B:'O2', C:'O3', P:'M', G:'G', L:'L', S:'S', V:'V', K:'K', X:'O2' }
        : ck === 'heavy'
          ? { A:'H1', B:'H2', C:'H3', P:'Y', G:'G', L:'L', S:'S', V:'V', K:'K', X:'Y' }
          : { A:'C1', B:'C2', C:'W',  P:'R', G:'G', L:'L', S:'S', V:'V', K:'K', X:'R' };
      const gr = hg ? '..PPGGGGGGLL..' : ck === 'heavy' ? '..PPGGGGGGGGLL' : ck === 'medic' ? '..BBBBGGGGGG..' : '..BBBBGGGGGGG.';
      return bv([
        ['..............','..............','....PAAAP.....','....PBBBP.....','....PBBBP.....','....PBBBP.....','....PBBBP.....','....PAAAP.....','..............','..............'],
        ['..............','...XAAAA......','...XBBBB......','...XBBBB......','...XCCCC......','...XCCCC......','...XBBBB......','...XAAAA......','..............','..............'],
        ['..............','..XABBB.......','..XBBBB.......','..XCCCC.......','..XCCCC.......','..XBBBB.......','..XABBB.......',gr,'..............','..............'],
        ['..............','..AABBB.......','..ABBBBSS.....','..ACCCC.......','..ACCCC.......','..ABBBBSS.....',gr,'..............','..............','..............'],
        ['..............','....AAA.......','....BBB.......','....SSS.......','....SSS.......','....BBB.......','....AAA.......','..............','..............','..............'],
        ['..............','..............','....AAAA......','....SSSVV.....','....SSSVV.....','....AAAA......','..............','..............','..............','..............'],
        ['..............','..............','....AAAAA.....','....BBBBBV....','....BBBBBV....','....AAAAA.....','..............','..............','..............','..............'],
        ['..............','..............','.....BBB......','.....CXC......','.....CCC......','.....BBB......','..............','..............','..............','..............']
      ], m);
    };

    const zlIdle = bv([['........','..KK....','..KK....','........','........','..KK....','..KK....','........'],['........','..PP....','..PP....','........','........','..PB....','..PP....','........'],['........','..PPP...','..PBP...','..PPP...','..PPP...','..PPP...','..PPP...','........'],['........','..PPP...','..PPP...','..PBP...','..PPP...','..PPP...','..PPP...','........']], { K:'ZD', P:'ZD', B:'ZB' });
    const zlA = lA.map(l => ({ ...l, grid: l.grid.map(r => r.map(c => c ? 'ZD' : null)) }));
    const zlB = lB.map(l => ({ ...l, grid: l.grid.map(r => r.map(c => c ? 'ZD' : null)) }));

    const mkZ = (s1, s2, s3, sh, e) => bv([
      ['............','............','....CCCC....','....CCCC....','....CCBC....','....CCBC....','....CCCC....','....CCCC....','............','............'],
      ['............','............','....CCCC....','....CBCC....','....CCCC....','....CCCC....','....CCBC....','....CCCC....','............','............'],
      ['............','....CCCC....','....CCCCZZZ.','....CCBC....','....CCCC....','....CCBC....','....CCCCZZZ.','....CCCC....','............','............'],
      ['............','....CCCC....','....CCCCZZZZ','....CCBC....','....CCCC....','....CCCC....','....CBCCZZZZ','....CCCC....','............','............'],
      ['............','............','.....ZZZ....','....ZZZZ....','....ZZZZ....','.....ZZZ....','............','............','............','............'],
      ['............','............','.....Z11....','....Z222E...','....Z222E...','.....Z11....','............','............','............','............'],
      ['............','............','.....Z22....','....Z233....','....Z233....','.....Z22....','............','............','............','............'],
      ['............','............','............','.....Z3.....','.....Z3.....','............','............','............','............','............']
    ], { C:sh, B:'ZB', Z:s2, '1':s1, '2':s2, '3':s3, E:e });

    const wUp = mkZ('Z1','Z2','Z3','ZC','TE');
    const rUp = mkZ('ZB','RN','RN','ZB','BG');
    const sUp = mkZ('Z1','SP','SG','ZC','SG');

    const tL = bv([['..........','..KKK.....','..KKK.....','..........','..........','..........','..KKK.....','..KKK.....','..........','..........'],['..........','..TTT.....','..TTT.....','..........','..........','..........','..TTT.....','..TTT.....','..........','..........'],['..........','..TTTT....','..TTTT....','..TTTT....','..TTTT....','..TTTT....','..TTTT....','..TTTT....','..........','..........'],['..........','..TTTTT...','..TTTTT...','..TTTTT...','..TTTTT...','..TTTTT...','..TTTTT...','..TTTTT...','..........','..........']], { K:'T1', T:'T2' });
    const tU = bv([['..............','..............','...TTTTTTTT...','...TBBTTTTT...','...TTTTTTTT...','...TTTBBTTT...','...TTTTTTTT...','...TTTTTTTT...','..............','..............'],['..............','..TTTTTTTTTT..','..T22222222T..','..T22BB2222T..','..T22222222T..','..T2222BB22T..','..T22222222T..','..TTTTTTTTTT..','..............','..............'],['..............','..T2222222222.','..T22222222222','..T2222BB222..','..T222222222..','..T222222222..','..T22222222222','..T2222222222.','..............','..............'],['..............','..T2222222222.','..T223322222BB','..T2233BB222..','..T222222222..','..T222222222..','..T223322222BB','..T2222222222.','..............','..............'],['..............','...T2222222...','...T2333222...','...T2333222...','...T2333222...','...T2333222...','...T2222222...','..............','..............','..............'],['..............','....TTTTTT....','....T22222....','....T2332EE...','....T2332EE...','....T22222....','....TTTTTT....','..............','..............','..............'],['..............','.....T2222....','....T23332....','....T23BB2....','....T23BB2....','....T23332....','.....T2222....','..............','..............','..............'],['..............','..............','.....T333.....','.....T3B3.....','.....T3B3.....','.....T333.....','..............','..............','..............','..............']], { T:'T1', '2':'T2', '3':'T3', B:'TB', E:'TE' });

    const bL = bv([['............','..KKKK......','..KKKK......','............','............','............','............','..KKKK......','..KKKK......','............','............','............'],['............','..BBBB......','..BBBB......','............','............','............','............','..BBBB......','..BBBB......','............','............','............'],['............','..BBBBB.....','..BBBBB.....','..BBBBB.....','..BBBBB.....','..BBBBB.....','..BBBBB.....','..BBBBB.....','..BBBBB.....','............','............','............'],['............','..BBBBBB....','..BBBBBB....','..BBBBBB....','..BBBBBB....','..BBBBBB....','..BBBBBB....','..BBBBBB....','..BBBBBB....','............','............','............']], { K:'B1', B:'B2' });
    const mkB = (c1, c2, c3, g, e) => bv([
      ['................','................','...BBBBBBBBBB...','...BGGGBBBBBB...','...BBBBBBBBBB...','...BBBBBBGGGB...','...BBBBBBBBBB...','...BBBBBBBBBB...','...BBBBBBBBBB...','...BBBBBBBBBB...','................','................'],
      ['................','..BBBBBBBBBBBB..','..B2222222222B..','..B22GG222222B..','..B2222222222B..','..B222222GG22B..','..B2222222222B..','..B2222222222B..','..B2222222222B..','..BBBBBBBBBBBB..','................','................'],
      ['................','.B2222222222222.','.B22222222222222','.B22222GG222222.','.B222222222222..','.B222222222222..','.B222222222222..','.B222222222222..','.B22222GG222222.','.B22222222222222','.B2222222222222.','................'],
      ['................','.B22332222222GG.','.B223322222222GG','.B222222222222..','.B222222222222..','.B222222222222..','.B222222222222..','.B222222222222..','.B222222222222..','.B223322222222GG','.B22332222222GG.','................'],
      ['................','..BB22222222BB..','..BB23332222BB..','..BB23332222BB..','..BB23332222BB..','..BB23332222BB..','..BB23332222BB..','..BB23332222BB..','..BB22222222BB..','................','................','................'],
      ['................','....BBBBBBBB....','....B2222222....','....B2333EEE....','....B2333222....','....B2333222....','....B2333EEE....','....B2222222....','....BBBBBBBB....','................','................','................'],
      ['................','.....B22222.....','....B233332.....','....B23GG32.....','....B233332.....','....B233332.....','....B23GG32.....','....B233332.....','.....B22222.....','................','................','................'],
      ['................','......B333......','.....B3GG3B.....','.....B3333B.....','.....B3333B.....','.....B3333B.....','.....B3GG3B.....','......B333......','................','................','................','................']
    ], { B:c1, '2':c2, '3':c3, G:g, E:e });

    const bBr = mkB('B1','B2','B3','BG','TE');
    const bQu = mkB('Q1','Q2','Q3','SG','SG');
    const bSt = mkB('S1','S2','S3','TE','TE');
    const bOv = mkB('K', 'B2','Y', 'Y', 'TE');

    const tb   = bv([['K........K','.K......K.','..K....K..','...KKKK...','...KKKK...','..K....K..','.K......K.','K........K'],['..........','..G....G..','..G....G..','...GGGG...','...GGGG...','..G....G..','..G....G..','..........'],['..........','..........','...KKKK...','...KLLK...','...KLLK...','...KKKK...','..........','..........']], { K:'K', G:'G', L:'L' });
    const th   = bv([['............','............','...GGGGGG...','...GLLLLGGGG','...GLLLLGGGG','...GGGGGG...','............','............'],['............','............','...KKKKKK...','...KGGGGK...','...KGGEEK...','...KKKKKK...','............','............'],['............','............','....GGGG....','....GLLG....','....GEEG....','....GGGG....','............','............']], { K:'K', G:'G', L:'L', E:'E' });
    const medL = bv([['..KKKKKK..','.KGGGGGGK.','KGGWWWWGGK','KGWWRRWWGK','KGWWRRWWGK','KGGWWWWGGK','.KGGGGGGK.','..KKKKKK..'],['..........','..GGGGGG..','.GWWWWWWG.','.GWWRRWWG.','.GWWRRWWG.','.GWWWWWWG.','..GGGGGG..','..........'],['..........','..........','...EEEE...','...EWWE...','...EWWE...','...EEEE...','..........','..........']], { K:'K', G:'G', W:'W', R:'R', E:'E' });
    const barL = bv([['..KKKK..','.KRRRRK.','KRRRRRRK','KRRRRRRK','KRRRRRRK','KRRRRRRK','.KRRRRK.','..KKKK..'],['..RRRR..','.RYYYYR.','RYYYYYYR','RYYYYYYR','RYYYYYYR','RYYYYYYR','.RYYYYR.','..RRRR..'],['..KKKK..','.KRRRRK.','KRRRRRRK','KRRRRRRK','KRRRRRRK','KRRRRRRK','.KRRRRK.','..KKKK..'],['..KKKK..','.KRRRRK.','KRRRRRRK','KRRRRRRK','KRRRRRRK','KRRRRRRK','.KRRRRK.','..KKKK..'],['..GGGG..','.GRRRRG.','GRRRRRRG','GRRRRRRG','GRRRRRRG','GRRRRRRG','.GRRRRG.','..GGGG..']], { K:'K', R:'BR', Y:'BY', G:'G' });
    const crtL = bv([['KKKKKKKKKK','KGGGGGGGGK','KGYYYYYYGK','KGYYYYYYGK','KGYYYYYYGK','KGGGGGGGGK','KKKKKKKKKK'],['KKKKKKKKKK','KGGGGGGGGK','KGYVVVVYGK','KGYVVVVYGK','KGYVVVVYGK','KGGGGGGGGK','KKKKKKKKKK'],['.KKKKKKKK.','.KLLLLLLK.','.KLWWWWLK.','.KLWWWWLK.','.KLWWWWLK.','.KLLLLLLK.','.KKKKKKKK.']], { K:'K', G:'G', Y:'BY', V:'V', L:'L', W:'W' });
    const ocL  = bv([['KKKKKKKKKKKKKK','KGGGGGGGGGGGGK','KGLLLLLLLLLLGK','KGGGGGGGGGGGGK','KKKKKKKKKKKKKK'],['KKKKKKKKKKKKKK','KGGGGGGGGGGGGK','KGLVVVVVVVVLGK','KGLVVWWWWVVLGK','KKKKKKKKKKKKKK'],['.KKKKKKKKKKKK.','.KGGGGGGGGGGK.','.KGVVVVVVVVGK.','.KLLLLLLLLLLK.','.KKKKKKKKKKKK.'],['..KKKKKKKKKK..','..KGGGGGGGGK..','..KGVVVVVVGK..','..KKKKKKKKKK..','..............']], { K:'K', G:'G', L:'L', V:'V', W:'W' });
    const brzL = bv([['..KKKKKK..','.KGGGGGGK.','KGGGGGGGGK','KGGGGGGGGK','.KGGGGGGK.','..KKKKKK..'],['..KKKKKK..','.KGGGGGGK.','KGGKKKKGGK','KGGKKKKGGK','.KGGGGGGK.','..KKKKKK..'],['...KKKK...','..KLLLLK..','.KLKKKKLK.','.KLKKKKLK.','..KLLLLK..','...KKKK...']], { K:'K', G:'G', L:'L' });
    const cndL = bv([['..KKKK..','.KGGGGK.','KGWWWWGK','.KGGGGK.','..KKKK..'],['........','..WWWW..','.WWWWWW.','..WWWW..','........'],['........','...WW...','..WWWW..','...WW...','........']], { K:'K', G:'G', W:'W' });
    const coinL = bv([['.GGGG.','GGGGGG','GGYYGG','GGGGGG','.GGGG.'],['.YYYY.','YYGGYY','YYWWYY','YYGGYY','.YYYY.']], { G:'GL', Y:'BY', W:'W' });

    for (let i = 0; i < ANGLE_STEPS; i++) {
      const a = (i / ANGLE_STEPS) * Math.PI * 2;
      SPRITE_CACHE.lower.soldier.push([renderStackedSprite(lIdle, a, { canvasSize:28, zStart:0, totalNormSteps:24 }), renderStackedSprite(lA, a, { canvasSize:28, zStart:0, totalNormSteps:24 }), renderStackedSprite(lB, a, { canvasSize:28, zStart:0, totalNormSteps:24 })]);
      SPRITE_CACHE.lower.zombie.push([renderStackedSprite(zlIdle, a, { canvasSize:28, zStart:0, totalNormSteps:24 }), renderStackedSprite(zlA, a, { canvasSize:28, zStart:0, totalNormSteps:24 }), renderStackedSprite(zlB, a, { canvasSize:28, zStart:0, totalNormSteps:24 })]);
      SPRITE_CACHE.lower.tank.push([renderStackedSprite(tL, a, { canvasSize:32, zStart:0, totalNormSteps:24, baseY:23 }), renderStackedSprite(tL, a+0.14, { canvasSize:32, zStart:0, totalNormSteps:24, baseY:23 }), renderStackedSprite(tL, a-0.14, { canvasSize:32, zStart:0, totalNormSteps:24, baseY:23 })]);
      SPRITE_CACHE.lower.boss.push([renderStackedSprite(bL, a, { canvasSize:36, zStart:0, totalNormSteps:28, baseY:27 }), renderStackedSprite(bL, a+0.14, { canvasSize:36, zStart:0, totalNormSteps:28, baseY:27 }), renderStackedSprite(bL, a-0.14, { canvasSize:36, zStart:0, totalNormSteps:28, baseY:27 })]);

      for (const cid of ['infantry', 'heavy', 'medic']) {
        SPRITE_CACHE.upper[cid].default.push(renderStackedSprite(mkSol(cid, false), a, { canvasSize:28, zStart:8, totalNormSteps:24 }));
        SPRITE_CACHE.upper[cid].shotgun.push(renderStackedSprite(mkSol(cid, true),  a, { canvasSize:28, zStart:8, totalNormSteps:24 }));
      }
      for (const [zk, ul] of [['walker', wUp], ['runner', rUp], ['spitter', sUp]]) {
        SPRITE_CACHE.upper[zk].normal.push(renderStackedSprite(ul, a, { canvasSize:28, zStart:8, totalNormSteps:24 }));
        SPRITE_CACHE.upper[zk].flash.push(renderStackedSprite(ul,  a, { canvasSize:28, zStart:8, totalNormSteps:24, whiteFlash:true }));
      }
      SPRITE_CACHE.upper.tank.normal.push(renderStackedSprite(tU, a, { canvasSize:32, zStart:8, totalNormSteps:26, baseY:23 }));
      SPRITE_CACHE.upper.tank.flash.push(renderStackedSprite(tU,  a, { canvasSize:32, zStart:8, totalNormSteps:26, baseY:23, whiteFlash:true }));
      for (const [bk, bl] of [['boss_brute', bBr], ['boss_queen', bQu], ['boss_stalker', bSt], ['boss_overlord', bOv]]) {
        SPRITE_CACHE.upper[bk].normal.push(renderStackedSprite(bl, a, { canvasSize:36, zStart:8, totalNormSteps:28, baseY:27 }));
        SPRITE_CACHE.upper[bk].flash.push(renderStackedSprite(bl,  a, { canvasSize:36, zStart:8, totalNormSteps:28, baseY:27, whiteFlash:true }));
      }
      SPRITE_CACHE.turretHead.push(renderStackedSprite(th, a, { canvasSize:24, zStart:6, totalNormSteps:14, baseY:17 }));
    }

    SPRITE_CACHE.turretBase = renderStackedSprite(tb,    0, { canvasSize:24, zStart:0, totalNormSteps:14, baseY:17 });
    SPRITE_CACHE.medStation = renderStackedSprite(medL,  0, { canvasSize:24, zStart:0, totalNormSteps:10, baseY:16 });
    SPRITE_CACHE.barrel     = renderStackedSprite(barL,  0, { canvasSize:22, zStart:0, totalNormSteps:10, baseY:16 });
    SPRITE_CACHE.crate      = renderStackedSprite(crtL,  0, { canvasSize:20, zStart:0, totalNormSteps:8,  baseY:14 });
    SPRITE_CACHE.overclock  = renderStackedSprite(ocL,   0, { canvasSize:28, zStart:0, totalNormSteps:12, baseY:20 });
    SPRITE_CACHE.brazier    = renderStackedSprite(brzL,  0, { canvasSize:20, zStart:0, totalNormSteps:8,  baseY:14 });
    SPRITE_CACHE.candle     = renderStackedSprite(cndL,  0, { canvasSize:14, zStart:0, totalNormSteps:6,  baseY:10 });
    SPRITE_CACHE.coin       = renderStackedSprite(coinL, 0, { canvasSize:12, zStart:0, totalNormSteps:4,  baseY:8 });
  }

  const angleToIdx = a => {
    let r = a % (Math.PI * 2);
    if (r < 0) r += Math.PI * 2;
    return Math.round((r / (Math.PI * 2)) * ANGLE_STEPS) % ANGLE_STEPS;
  };
  const lerpAngle = (a, b, t) => a + (((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * t;

  Object.assign(DS, { SPRITE_CACHE, buildSpriteCaches, angleToIdx, lerpAngle });
})();
