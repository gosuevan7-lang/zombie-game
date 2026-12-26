(() => {
  'use strict';

  const DS = window.DS;
  const CUSTOM_NAMES = ['Gun', 'Gun 2', 'Gun 3', 'Gun 4', 'Bang 2', 'Explosion1', 'Explosion2', 'Laser Blast 5'];
  const EXTS = ['.wav', '.mp3', '.ogg'];

  let ctx = null, musicGain = null, sfxGain = null, noiseBuf = null;
  let customBuffers = Object.create(null);
  let loadedAttempted = false;
  let musicNextTime = 0, musicStep = 0, currentTrackTitle = 'Dead Sector Ambient';

  const TRACKS = {
    menu: {
      title:'Dead Sector Ambient', stepDur:0.24, wave:'sine', leadWave:'triangle', filt:290, q:2,
      bass:[73.42,0,0,0,110,0,0,0,87.31,0,0,0,65.41,0,0,0],
      lead:[0,0,293.66,0,0,0,0,0,0,0,261.63,0,0,0,440,0],
      kicks:[1,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0],
      hats:[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
      snares:[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]
    },
    early: {
      title:'Breach Protocol (W1-9)', stepDur:0.120, wave:'sawtooth', leadWave:'square', filt:540, q:3,
      bass:[73.42,73.42,146.83,73.42,87.31,73.42,98,82.41,73.42,73.42,146.83,73.42,110,98,87.31,65.41],
      lead:[293.66,0,349.23,0,329.63,0,261.63,0,293.66,0,440,0,392,0,329.63,0],
      kicks:[1,0,0,0,1,0,0,0,1,0,0,0,1,0,1,0],
      hats:[0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1],
      snares:[0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,1]
    },
    late: {
      title:'Skybridge Siege (W11-19)', stepDur:0.106, wave:'sawtooth', leadWave:'sawtooth', filt:720, q:4,
      bass:[73.42,146.83,73.42,146.83,87.31,174.61,87.31,174.61,65.41,130.81,65.41,130.81,82.41,164.81,98,110],
      lead:[440,0,523.25,440,349.23,0,392,0,329.63,0,392,329.63,293.66,0,440,523.25],
      kicks:[1,0,0,1,1,0,0,0,1,0,0,1,1,0,1,0],
      hats:[1,1,0,1,1,1,0,1,1,1,0,1,1,1,1,1],
      snares:[0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0]
    },
    boss_brute: {
      title:'Boss 1: Iron Ram (Brute)', stepDur:0.128, wave:'sawtooth', leadWave:'sawtooth', filt:460, q:5,
      bass:[55,0,55,55,65.41,0,55,0,55,0,55,61.74,49,0,51.91,0],
      lead:[110,0,0,110,130.81,0,116.54,0,110,0,0,146.83,123.47,0,110,0],
      kicks:[1,0,1,0,1,0,0,0,1,0,1,0,1,0,1,1],
      hats:[0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0],
      snares:[0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0]
    },
    boss_queen: {
      title:'Boss 2: Venom Hive (Queen)', stepDur:0.108, wave:'square', leadWave:'triangle', filt:920, q:9,
      bass:[82.41,87.31,82.41,164.81,82.41,98,87.31,82.41,82.41,87.31,103.83,87.31,130.81,116.54,98,87.31],
      lead:[329.63,349.23,415.30,0,493.88,415.30,349.23,0,659.25,0,523.25,493.88,415.30,349.23,329.63,0],
      kicks:[1,0,0,1,0,0,1,0,1,0,0,1,0,1,0,0],
      hats:[0,1,1,0,1,1,0,1,0,1,1,0,1,1,1,1],
      snares:[0,0,0,0,1,0,0,1,0,0,0,0,1,0,1,0]
    },
    boss_stalker: {
      title:'Boss 3: Apex Pursuit (Stalker)', stepDur:0.092, wave:'sawtooth', leadWave:'square', filt:840, q:4,
      bass:[73.42,0,146.83,73.42,0,146.83,87.31,0,65.41,0,130.81,65.41,0,130.81,98,82.41],
      lead:[587.33,440,349.23,587.33,523.25,440,349.23,0,659.25,523.25,392,659.25,587.33,523.25,440,0],
      kicks:[1,0,0,0,1,0,1,0,1,0,0,0,1,0,1,1],
      hats:[1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
      snares:[0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,1]
    },
    boss_overlord: {
      title:'Final Boss: Omega Extinction', stepDur:0.098, wave:'sawtooth', leadWave:'sawtooth', filt:980, q:5,
      bass:[73.42,73.42,146.83,146.83,87.31,87.31,174.61,87.31,65.41,65.41,130.81,130.81,110,98,87.31,82.41],
      lead:[587.33,0,659.25,698.46,880,0,698.46,659.25,523.25,0,587.33,659.25,783.99,0,880,1046.5],
      kicks:[1,0,1,0,1,0,1,0,1,0,1,0,1,1,1,1],
      hats:[1,1,0,1,1,1,0,1,1,1,0,1,1,1,1,1],
      snares:[0,0,0,0,1,0,0,1,0,0,0,0,1,0,1,0],
      klaxon:true
    }
  };

  async function tryLoadCustomFile(baseName) {
    for (const ext of EXTS) {
      const url = `./audio/${encodeURIComponent(baseName)}${ext}`;
      try {
        const res = await fetch(url);
        if (!res.ok) continue;
        const ab = await res.arrayBuffer();
        const buf = await ctx.decodeAudioData(ab);
        customBuffers[baseName] = buf;
        return;
      } catch {
        // Silently continue to next extension or synth fallback
      }
    }
  }

  function preloadCustomAudio() {
    if (loadedAttempted || !ctx) return;
    loadedAttempted = true;
    // Skip fetch spam when opened directly from file:// where fetch fails CORS
    if (location.protocol === 'file:') return;
    CUSTOM_NAMES.forEach(name => { tryLoadCustomFile(name); });
  }

  function playCustomBuffer(name, vol = 0.7) {
    const buf = customBuffers[name];
    if (!buf || !ctx || ctx.state !== 'running') return false;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, ctx.currentTime);
    src.connect(g); g.connect(sfxGain);
    src.start(ctx.currentTime);
    return true;
  }

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      musicGain = ctx.createGain();
      sfxGain = ctx.createGain();
      musicGain.connect(ctx.destination);
      sfxGain.connect(ctx.destination);
      const len = Math.floor(ctx.sampleRate * 0.3);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      applyVolumes();
      musicNextTime = ctx.currentTime + 0.05;
      preloadCustomAudio();
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function applyVolumes() {
    if (!ctx) return;
    const t = ctx.currentTime;
    if (musicGain) musicGain.gain.setTargetAtTime((DS.settings.musicVol / 100) * 0.24, t, 0.04);
    if (sfxGain) sfxGain.gain.setTargetAtTime((DS.settings.sfxVol / 100) * 0.90, t, 0.03);
  }

  function resolveTrack() {
    if (DS.settings.musicTheme === 'ambient') return TRACKS.menu;
    if (!DS.fx || !DS.fx.running) return TRACKS.menu;
    const boss = DS.state.zombies.find(z => z.type.startsWith('boss_') && z.hp > 0);
    if (boss && TRACKS[boss.type]) return TRACKS[boss.type];
    if (DS.settings.musicTheme === 'industrial') return TRACKS.late;
    return DS.state.wave >= 11 ? TRACKS.late : TRACKS.early;
  }

  function tickMusic() {
    if (!ctx || ctx.state !== 'running' || DS.settings.musicVol <= 0) return;
    const tr = resolveTrack();
    if (currentTrackTitle !== tr.title) {
      currentTrackTitle = tr.title;
      const el = document.getElementById('lbl-now-playing');
      if (el) el.textContent = 'Now Playing: ' + currentTrackTitle;
    }
    const isRetro = DS.settings.musicTheme === 'retro';
    const sd = tr.stepDur;
    if (musicNextTime < ctx.currentTime - 0.25) musicNextTime = ctx.currentTime + 0.02;

    while (musicNextTime < ctx.currentTime + 0.14) {
      const t = musicNextTime, i = musicStep % 16;
      const bf = tr.bass[i], lf = tr.lead[i];
      if (bf > 0) {
        const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        o.type = isRetro ? 'square' : tr.wave;
        o.frequency.setValueAtTime(bf, t);
        f.type = 'lowpass'; f.Q.setValueAtTime(tr.q, t);
        f.frequency.setValueAtTime(isRetro ? 950 : tr.filt, t);
        f.frequency.exponentialRampToValueAtTime(140, t + sd * 0.9);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(tr === TRACKS.menu ? 0.28 : 0.36, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.001, t + sd * 0.92);
        o.connect(f); f.connect(g); g.connect(musicGain);
        o.start(t); o.stop(t + sd * 0.95);
      }
      if (lf > 0) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = isRetro ? 'square' : tr.leadWave;
        o.frequency.setValueAtTime(lf, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(tr === TRACKS.menu ? 0.11 : 0.14, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, t + sd * 0.85);
        o.connect(g); g.connect(musicGain);
        o.start(t); o.stop(t + sd * 0.90);
      }
      if (tr.klaxon && (i === 0 || i === 8)) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(440, t); o.frequency.setValueAtTime(311, t + sd);
        g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + sd * 1.8);
        o.connect(g); g.connect(musicGain); o.start(t); o.stop(t + sd * 1.9);
      }
      if (tr.kicks[i]) {
        const k = ctx.createOscillator(), kg = ctx.createGain();
        k.type = 'sine'; k.frequency.setValueAtTime(125, t); k.frequency.exponentialRampToValueAtTime(36, t + 0.09);
        kg.gain.setValueAtTime(0.48, t); kg.gain.exponentialRampToValueAtTime(0.001, t + 0.10);
        k.connect(kg); kg.connect(musicGain); k.start(t); k.stop(t + 0.105);
      }
      if (tr.snares[i] && noiseBuf) {
        const s = ctx.createBufferSource(), sf = ctx.createBiquadFilter(), sg = ctx.createGain();
        s.buffer = noiseBuf; sf.type = 'bandpass'; sf.frequency.setValueAtTime(1600, t);
        sg.gain.setValueAtTime(0.22, t); sg.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
        s.connect(sf); sf.connect(sg); sg.connect(musicGain); s.start(t); s.stop(t + 0.09);
      }
      if (tr.hats[i] && noiseBuf) {
        const h = ctx.createBufferSource(), hf = ctx.createBiquadFilter(), hg = ctx.createGain();
        h.buffer = noiseBuf; hf.type = 'highpass'; hf.frequency.setValueAtTime(5400, t);
        hg.gain.setValueAtTime(0.09, t); hg.gain.exponentialRampToValueAtTime(0.001, t + 0.028);
        h.connect(hf); hf.connect(hg); hg.connect(musicGain); h.start(t); h.stop(t + 0.032);
      }
      musicNextTime += sd;
      musicStep++;
    }
  }

  function playStinger(kind) {
    if (!ctx || ctx.state !== 'running' || DS.settings.musicVol <= 0) return;
    const t = ctx.currentTime;
    const notes = kind === 'victory' ? [293.66, 369.99, 440, 587.33] : [220, 196, 146.83];
    notes.forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(f, t + i * 0.16);
      g.gain.setValueAtTime(0.25, t + i * 0.16); g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.16 + 0.35);
      o.connect(g); g.connect(musicGain); o.start(t + i * 0.16); o.stop(t + i * 0.16 + 0.38);
    });
  }

  function play(type, broadcast = false) {
    if (broadcast && DS.net && DS.net.mode === 'host') DS.net.pendingEvents.push({ k:'sfx', t:type });
    if (DS.settings.sfxVol <= 0 || !ctx || ctx.state !== 'running') return;

    // Try custom file buffer first for mapped weapon/explosion cues!
    if (type === 'explosion') {
      if (playCustomBuffer(Math.random() < 0.5 ? 'Explosion1' : 'Explosion2', 0.65)) return;
    } else if (CUSTOM_NAMES.includes(type)) {
      if (playCustomBuffer(type, 0.55)) return;
    }

    // Automatic Web Audio synth fallback
    const t = ctx.currentTime, g = ctx.createGain();
    g.connect(sfxGain);

    if (type === 'Gun' || type === 'Gun 2' || type === 'Gun 3' || type === 'Gun 4' || type === 'turret') {
      const o = ctx.createOscillator(), s = ctx.createBufferSource();
      s.buffer = noiseBuf;
      const f = type === 'Gun 3' ? 115 : type === 'Gun 2' ? 215 : type === 'Gun 4' ? 140 : type === 'turret' ? 280 : 165;
      o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.048);
      g.gain.setValueAtTime(type === 'turret' ? 0.08 : 0.13, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
      o.connect(g); s.connect(g); o.start(t); o.stop(t + 0.055); s.start(t); s.stop(t + 0.05);
    } else if (type === 'Bang 2' || type === 'explosion' || type === 'Explosion1' || type === 'Explosion2') {
      const dur = type === 'Bang 2' ? 0.14 : 0.28, s = ctx.createBufferSource(), flt = ctx.createBiquadFilter();
      s.buffer = noiseBuf; flt.type = 'lowpass';
      flt.frequency.setValueAtTime(type === 'Bang 2' ? 950 : 620, t); flt.frequency.exponentialRampToValueAtTime(80, t + dur);
      g.gain.setValueAtTime(type === 'Bang 2' ? 0.24 : 0.32, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      s.connect(flt); flt.connect(g); s.start(t); s.stop(t + dur);
    } else if (type === 'Laser Blast 5' || type === 'coin' || type === 'overclock' || type === 'ping') {
      const o = ctx.createOscillator();
      o.type = type === 'coin' || type === 'ping' ? 'sine' : 'triangle';
      const f1 = type === 'coin' ? 1046 : type === 'ping' ? 880 : type === 'overclock' ? 520 : 1040;
      const f2 = type === 'coin' ? 1318 : type === 'ping' ? 1174 : type === 'overclock' ? 980 : 140;
      o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + 0.13);
      g.gain.setValueAtTime(0.16, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      o.connect(g); o.start(t); o.stop(t + 0.14);
    } else if (type === 'shoot_flame' || type === 'shoot_cryo') {
      const s = ctx.createBufferSource(), flt = ctx.createBiquadFilter();
      s.buffer = noiseBuf; flt.type = type === 'shoot_cryo' ? 'highpass' : 'bandpass';
      flt.frequency.setValueAtTime(type === 'shoot_cryo' ? 2400 : 480, t);
      g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
      s.connect(flt); flt.connect(g); s.start(t); s.stop(t + 0.055);
    } else if (type === 'hurt' || type === 'boss' || type === 'enrage') {
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(type === 'hurt' ? 140 : 98, t); o.frequency.exponentialRampToValueAtTime(36, t + 0.24);
      g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      o.connect(g); o.start(t); o.stop(t + 0.25);
    } else if (type === 'hit') {
      const o = ctx.createOscillator(); o.type = 'triangle';
      o.frequency.setValueAtTime(145, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.036);
      g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
      o.connect(g); o.start(t); o.stop(t + 0.04);
    } else if (type === 'reload' || type === 'swap' || type === 'ui') {
      const o = ctx.createOscillator(); o.type = 'square';
      o.frequency.setValueAtTime(type === 'ui' ? 660 : type === 'swap' ? 620 : 480, t);
      o.frequency.setValueAtTime(type === 'ui' ? 860 : type === 'swap' ? 440 : 740, t + 0.032);
      g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
      o.connect(g); o.start(t); o.stop(t + 0.075);
    } else {
      const o = ctx.createOscillator(); o.type = type === 'skill' ? 'sawtooth' : 'triangle';
      o.frequency.setValueAtTime(type === 'skill' ? 260 : 480, t);
      o.frequency.exponentialRampToValueAtTime(type === 'skill' ? 640 : 820, t + 0.16);
      g.gain.setValueAtTime(0.13, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      o.connect(g); o.start(t); o.stop(t + 0.18);
    }
  }

  DS.audio = { ensure, applyVolumes, tickMusic, play, playStinger, getCurrentTrackTitle: () => resolveTrack().title };
})();