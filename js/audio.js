window.DS = window.DS || {};

(() => {
  'use strict';

  const DS = window.DS;
  const CUSTOM_NAMES = ['Gun', 'Gun 2', 'Gun 3', 'Gun 4', 'Bang 2', 'Explosion1', 'Explosion2', 'Laser Blast 5'];
  const EXTS = ['.wav', '.mp3', '.ogg'];

  let ctx = null;
  let musicBus = null;
  let musicFade = null;
  let musicFilter = null;
  let sfxGain = null;
  let compressor = null;
  let noiseBuf = null;
  let duck = null;
  let drone = null;
  let droneGain = null;
  let nextBeat = 0;
  const customBuffers = Object.create(null);
  let loadedAttempted = false;

  // Sequencer state
  let activeState = 'menu';      // 'menu' | 'wave_a' | 'wave_b' | 'breather' | 'boss' | 'gameover'
  let pendingState = null;
  let crossfadeTimer = 0;
  let musicNextTime = 0;
  let musicStep = 0;
  let currentTrackTitle = 'Dead Sector Ambient (104 BPM)';
  let sirenActiveUntil = 0;
  let lastAutoState = 'menu';

  // Zero-dependency Procedural Tactical Synthwave Soundtrack
  const TRACKS = {
    menu: {
      title: 'Dead Sector Ambient (104 BPM)',
      bpm: 104,
      filterFreq: 680,
      filterQ: 1.5,
      bassWave: 'sine',
      leadWave: 'triangle',
      bass:   [73.42,0,0,0, 73.42,0,0,0, 87.31,0,0,0, 65.41,0,0,0],
      pad:    [293.66,0,0,0, 0,0,0,0, 349.23,0,0,0, 261.63,0,0,0],
      pad5:   [440.00,0,0,0, 0,0,0,0, 523.25,0,0,0, 392.00,0,0,0],
      lead:   [0,0,0,0, 0,0,587.33,0, 0,0,0,0, 0,0,440.00,0],
      kicks:  [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0],
      snares: [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
      hats:   [0,0,0,1, 0,0,0,0, 0,0,0,1, 0,0,0,0],
      sonar:  [0,0,0,0, 0,0,0,1, 0,0,0,0, 0,0,0,1]
    },
    breather: {
      title: 'Tactical Resupply (96 BPM)',
      bpm: 96,
      filterFreq: 480,
      filterQ: 2.2,
      bassWave: 'triangle',
      leadWave: 'sine',
      bass:   [73.42,0,0,0, 0,0,73.42,0, 87.31,0,0,0, 65.41,0,0,0],
      pad:    [220.00,0,0,0, 0,0,0,0, 261.63,0,0,0, 196.00,0,0,0],
      pad5:   [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
      lead:   [293.66,0,0,0, 349.23,0,0,0, 329.63,0,0,0, 261.63,0,0,0],
      kicks:  [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0],
      snares: [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
      hats:   [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,0],
      sonar:  [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,1]
    },
    wave_a: {
      title: 'Breach Protocol — Track A (132 BPM)',
      bpm: 132,
      filterFreq: 1180,
      filterQ: 3.0,
      bassWave: 'sawtooth',
      leadWave: 'square',
      bass:   [73.42,73.42,146.83,73.42, 73.42,146.83,87.31,82.41, 65.41,65.41,130.81,65.41, 82.41,98.00,110.00,82.41],
      pad:    [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
      pad5:   [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
      lead:   [293.66,0,349.23,0, 329.63,0,261.63,0, 293.66,0,440.00,0, 392.00,0,349.23,329.63],
      kicks:  [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,1,0],
      snares: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,1],
      hats:   [1,1,1,1, 1,1,1,1, 1,1,1,1, 1,1,1,1],
      sonar:  [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0]
    },
    wave_b: {
      title: 'Redline Perimeter — Track B (138 BPM)',
      bpm: 138,
      filterFreq: 1360,
      filterQ: 3.4,
      bassWave: 'sawtooth',
      leadWave: 'sawtooth',
      bass:   [82.41,82.41,164.81,82.41, 98.00,82.41,110.00,98.00, 73.42,73.42,146.83,73.42, 123.47,110.00,98.00,82.41],
      pad:    [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
      pad5:   [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
      lead:   [329.63,0,493.88,392.00, 329.63,0,587.33,0, 293.66,329.63,440.00,0, 493.88,392.00,329.63,293.66],
      kicks:  [1,0,0,1, 1,0,0,0, 1,0,0,1, 1,0,1,0],
      snares: [0,0,0,0, 1,0,0,1, 0,0,0,0, 1,0,0,0],
      hats:   [1,1,1,1, 1,1,0,1, 1,1,1,1, 1,1,1,1],
      sonar:  [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0]
    },
    boss: {
      title: 'WARNING // BOSS ASSAULT (152 BPM)',
      bpm: 152,
      filterFreq: 1650,
      filterQ: 4.5,
      bassWave: 'sawtooth',
      leadWave: 'square',
      bass:   [55.00,55.00,110.00,55.00, 58.27,55.00,110.00,55.00, 65.41,65.41,130.81,65.41, 61.74,58.27,55.00,49.00],
      pad:    [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
      pad5:   [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
      lead:   [440.00,523.25,466.16,440.00, 659.25,440.00,523.25,466.16, 440.00,587.33,523.25,466.16, 440.00,349.23,329.63,415.30],
      kicks:  [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,1,1,1],
      snares: [0,0,0,0, 1,0,0,1, 0,0,0,0, 1,0,1,0],
      hats:   [1,1,1,1, 1,1,1,1, 1,1,1,1, 1,1,1,1],
      sonar:  [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
      accent: [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0]
    }
  };

  async function tryLoadCustomFile(baseName) {
    for (const ext of EXTS) {
      const url = './audio/' + encodeURIComponent(baseName) + ext;
      try {
        const res = await fetch(url);
        if (!res.ok) continue;
        const ab = await res.arrayBuffer();
        const buf = await ctx.decodeAudioData(ab);
        customBuffers[baseName] = buf;
        return;
      } catch {
        // Fallback silently to procedural Web Audio synth
      }
    }
  }

  function preloadCustomAudio() {
    if (loadedAttempted || !ctx) return;
    loadedAttempted = true;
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

      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-10, ctx.currentTime);
      compressor.knee.setValueAtTime(16, ctx.currentTime);
      compressor.ratio.setValueAtTime(6, ctx.currentTime);
      compressor.attack.setValueAtTime(0.004, ctx.currentTime);
      compressor.release.setValueAtTime(0.18, ctx.currentTime);
      compressor.connect(ctx.destination);

      musicFilter = ctx.createBiquadFilter();
      musicFilter.type = 'lowpass';
      musicFilter.frequency.setValueAtTime(900, ctx.currentTime);
      musicFilter.Q.setValueAtTime(2.0, ctx.currentTime);

      musicFade = ctx.createGain();
      musicFade.gain.setValueAtTime(1.0, ctx.currentTime);

      duck = ctx.createGain();
      duck.gain.setValueAtTime(1.0, ctx.currentTime);

      musicBus = ctx.createGain();
      musicFilter.connect(musicFade);
      musicFade.connect(duck);
      duck.connect(musicBus);
      musicBus.connect(compressor);

      sfxGain = ctx.createGain();
      sfxGain.connect(compressor);

      const len = Math.floor(ctx.sampleRate * 0.4);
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
    const mVol = Math.max(0, Math.min(1, (DS.settings.musicVol || 0) / 100));
    const sVol = Math.max(0, Math.min(1, (DS.settings.sfxVol || 0) / 100));
    if (musicBus) musicBus.gain.setTargetAtTime(mVol * 0.30, t, 0.06);
    if (sfxGain) sfxGain.gain.setTargetAtTime(sVol * 0.85, t, 0.04);
  }

  function updateTrackLabel(title) {
    if (currentTrackTitle !== title) {
      currentTrackTitle = title;
      const el = document.getElementById('lbl-now-playing');
      if (el) el.textContent = 'Now Playing: ' + currentTrackTitle;
    }
  }

  function playBossSiren() {
    ensure();
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const mVol = (DS.settings.musicVol || 0) / 100;
    const sVol = (DS.settings.sfxVol || 0) / 100;
    if (mVol <= 0 && sVol <= 0) return;

    sirenActiveUntil = t + 1.22;

    for (let k = 0; k < 2; k++) {
      const start = t + k * 0.56;
      const osc = ctx.createOscillator();
      const flt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(520, start);
      osc.frequency.linearRampToValueAtTime(840, start + 0.25);
      osc.frequency.linearRampToValueAtTime(420, start + 0.52);
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(920, start);
      flt.Q.setValueAtTime(2.6, start);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.28, start + 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.54);
      osc.connect(flt); flt.connect(g); g.connect(sfxGain);
      osc.start(start); osc.stop(start + 0.56);
    }

    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(118, t + 0.80);
    sub.frequency.exponentialRampToValueAtTime(28, t + 1.38);
    sg.gain.setValueAtTime(0.001, t + 0.80);
    sg.gain.linearRampToValueAtTime(0.55, t + 0.84);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 1.42);
    sub.connect(sg); sg.connect(sfxGain);
    sub.start(t + 0.80); sub.stop(t + 1.44);
  }

  function playBossSlainFanfare() {
    ensure();
    if (!ctx || ctx.state !== 'running') return;
    if ((DS.settings.musicVol || 0) <= 0 && (DS.settings.sfxVol || 0) <= 0) return;
    const t = ctx.currentTime;
    const chord = [293.66, 369.99, 440.00, 587.33];
    chord.forEach((freq, i) => {
      const start = t + i * 0.07;
      for (const det of [-6, 6]) {
        const osc = ctx.createOscillator();
        const flt = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, start);
        osc.detune.setValueAtTime(det, start);
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(420, start);
        flt.frequency.exponentialRampToValueAtTime(2400, start + 0.22);
        flt.frequency.exponentialRampToValueAtTime(750, start + 0.95);
        g.gain.setValueAtTime(0.001, start);
        g.gain.linearRampToValueAtTime(0.09, start + 0.06);
        g.gain.exponentialRampToValueAtTime(0.001, start + 1.05);
        osc.connect(flt); flt.connect(g); g.connect(sfxGain);
        osc.start(start); osc.stop(start + 1.08);
      }
    });
  }

  function playStinger(kind) {
    ensure();
    if (!ctx || ctx.state !== 'running' || (DS.settings.musicVol || 0) <= 0) return;
    const t = ctx.currentTime;
    if (kind === 'victory') {
      playBossSlainFanfare();
      return;
    }
    const notes = [293.66, 261.63, 220.00, 146.83];
    notes.forEach((f, i) => {
      const start = t + i * 0.24;
      const o = ctx.createOscillator(), flt = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f, start);
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(720, start);
      flt.frequency.exponentialRampToValueAtTime(160, start + 0.85);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.18, start + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.90);
      o.connect(flt); flt.connect(g); g.connect(musicBus);
      o.start(start); o.stop(start + 0.94);
    });
  }

  function playKillStreak(tier = 1) {
    if (!ctx || ctx.state !== 'running' || (DS.settings.sfxVol || 0) <= 0) return;
    const t = ctx.currentTime;
    const base = tier >= 3 ? [587.33, 739.99, 880, 1174.66] : tier === 2 ? [523.25, 659.25, 783.99] : [440, 587.33];
    base.forEach((freq, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(freq, t + i * 0.055);
      g.gain.setValueAtTime(0.13, t + i * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.055 + 0.20);
      o.connect(g); g.connect(sfxGain);
      o.start(t + i * 0.055); o.stop(t + i * 0.055 + 0.22);
    });
  }

  function setMusicState(nextState) {
    if (!nextState) return;
    if (nextState === 'victory') {
      playBossSlainFanfare();
      activeState = 'menu';
      lastAutoState = 'menu';
      return;
    }
    if (nextState === 'gameover') {
      if (activeState !== 'gameover') {
        activeState = 'gameover';
        lastAutoState = 'gameover';
        playStinger('gameover');
        updateTrackLabel('MIA — Signal Lost');
        if (ctx && musicFade) musicFade.gain.setTargetAtTime(0.05, ctx.currentTime, 0.25);
      }
      return;
    }
    const valid = TRACKS[nextState] ? nextState : 'menu';
    lastAutoState = valid;
    if (valid === activeState && !pendingState) return;

    if (!ctx || ctx.state !== 'running') {
      activeState = valid;
      updateTrackLabel(TRACKS[valid].title);
      return;
    }

    if (valid === 'boss' && activeState !== 'boss') {
      playBossSiren();
      activeState = 'boss';
      pendingState = null;
      musicStep = 0;
      musicNextTime = ctx.currentTime + 1.15;
      if (musicFade) {
        musicFade.gain.cancelScheduledValues(ctx.currentTime);
        musicFade.gain.setTargetAtTime(0.08, ctx.currentTime, 0.12);
        musicFade.gain.setTargetAtTime(1.0, ctx.currentTime + 1.05, 0.15);
      }
      if (musicFilter) musicFilter.frequency.setTargetAtTime(TRACKS.boss.filterFreq, ctx.currentTime + 1.05, 0.18);
      updateTrackLabel(TRACKS.boss.title);
      return;
    }

    pendingState = valid;
    crossfadeTimer = 0.28;
    if (musicFade) {
      musicFade.gain.cancelScheduledValues(ctx.currentTime);
      musicFade.gain.setTargetAtTime(0.01, ctx.currentTime, 0.10);
    }
  }

  function resolveEffectiveTrack() {
    const theme = DS.settings.musicTheme || 'auto';
    if (theme === 'ambient') return TRACKS.menu;
    if (theme === 'industrial' && activeState !== 'boss' && activeState !== 'gameover') {
      return TRACKS.wave_b;
    }
    return TRACKS[activeState] || TRACKS.menu;
  }

  /* Dread: the music thins, a low drone swells and a heartbeat quickens */
  function thump(t, vol) {
    const o = ctx.createOscillator(), gn = ctx.createGain();
    o.frequency.setValueAtTime(78, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.14);
    gn.gain.setValueAtTime(vol, t); gn.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    o.connect(gn); gn.connect(sfxGain); o.start(t); o.stop(t + 0.2);
  }

  function setDread(p) {
    if (!ctx || ctx.state !== 'running' || !duck || !sfxGain) return;
    const t = ctx.currentTime;
    const val = Math.max(0, Math.min(1, p || 0));
    if (!drone) {
      drone = ctx.createOscillator(); drone.type = 'triangle'; drone.frequency.value = 43;
      droneGain = ctx.createGain(); droneGain.gain.value = 0;
      drone.connect(droneGain); droneGain.connect(sfxGain); drone.start();
    }
    duck.gain.setTargetAtTime(1 - 0.65 * val, t, 0.3);
    droneGain.gain.setTargetAtTime(0.16 * val * val, t, 0.3);
    if (val > 0.25 && t >= nextBeat) {
      thump(t, 0.5 * val); thump(t + 0.16, 0.32 * val);
      nextBeat = t + 1.15 - 0.65 * val;
    }
  }

  function tickMusic() {
    if (!ctx || ctx.state !== 'running') return;

    if (pendingState) {
      crossfadeTimer -= 0.016;
      if (crossfadeTimer <= 0) {
        activeState = pendingState;
        pendingState = null;
        musicStep = 0;
        const trNew = resolveEffectiveTrack();
        if (musicFilter) {
          musicFilter.frequency.setTargetAtTime(trNew.filterFreq, ctx.currentTime, 0.18);
          musicFilter.Q.setTargetAtTime(trNew.filterQ, ctx.currentTime, 0.18);
        }
        if (musicFade) musicFade.gain.setTargetAtTime(1.0, ctx.currentTime, 0.18);
        updateTrackLabel(trNew.title);
        musicNextTime = ctx.currentTime + 0.04;
      }
    }

    if ((DS.settings.musicVol || 0) <= 0 || activeState === 'gameover') return;
    if (ctx.currentTime < sirenActiveUntil - 0.12) return;

    const tr = resolveEffectiveTrack();
    updateTrackLabel(tr.title);
    const isRetro = DS.settings.musicTheme === 'retro';
    const stepDur = 60 / tr.bpm / 4;

    if (musicNextTime < ctx.currentTime - 0.25) musicNextTime = ctx.currentTime + 0.02;

    while (musicNextTime < ctx.currentTime + 0.14) {
      const t = musicNextTime;
      const i = musicStep % 16;

      const bf = tr.bass[i];
      if (bf > 0) {
        const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        o.type = isRetro ? 'square' : tr.bassWave;
        o.frequency.setValueAtTime(bf, t);
        f.type = 'lowpass';
        f.Q.setValueAtTime(tr.filterQ, t);
        f.frequency.setValueAtTime(isRetro ? 980 : tr.filterFreq, t);
        f.frequency.exponentialRampToValueAtTime(135, t + stepDur * 0.90);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(activeState === 'menu' || activeState === 'breather' ? 0.24 : 0.34, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.001, t + stepDur * 0.92);
        o.connect(f); f.connect(g); g.connect(musicFade);
        o.start(t); o.stop(t + stepDur * 0.95);
      }

      const pf = tr.pad && tr.pad[i];
      if (pf > 0) {
        const freqs = tr.pad5 && tr.pad5[i] > 0 ? [pf, tr.pad5[i]] : [pf];
        for (const freq of freqs) {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'sine';
          o.frequency.setValueAtTime(freq, t);
          g.gain.setValueAtTime(0.001, t);
          g.gain.linearRampToValueAtTime(0.065, t + stepDur * 1.4);
          g.gain.exponentialRampToValueAtTime(0.001, t + stepDur * 7.6);
          o.connect(g); g.connect(musicFade);
          o.start(t); o.stop(t + stepDur * 7.8);
        }
      }

      const lf = tr.lead[i];
      if (lf > 0) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = isRetro ? 'square' : tr.leadWave;
        o.frequency.setValueAtTime(lf, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(activeState === 'boss' ? 0.14 : activeState === 'menu' ? 0.07 : 0.11, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.001, t + stepDur * 0.85);
        o.connect(g); g.connect(musicFade);
        o.start(t); o.stop(t + stepDur * 0.90);
      }

      if (tr.sonar && tr.sonar[i]) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(i === 15 ? 1180 : 1480, t);
        g.gain.setValueAtTime(0.025, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
        o.connect(g); g.connect(musicFade);
        o.start(t); o.stop(t + 0.065);
      }

      if (tr.accent && tr.accent[i]) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(i === 0 ? 110 : 116.54, t);
        g.gain.setValueAtTime(0.08, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + stepDur * 2.2);
        o.connect(g); g.connect(musicFade);
        o.start(t); o.stop(t + stepDur * 2.3);
      }

      if (tr.kicks[i]) {
        const k = ctx.createOscillator(), kg = ctx.createGain();
        k.type = 'sine';
        k.frequency.setValueAtTime(activeState === 'boss' ? 140 : 122, t);
        k.frequency.exponentialRampToValueAtTime(34, t + 0.095);
        kg.gain.setValueAtTime(activeState === 'menu' ? 0.25 : 0.48, t);
        kg.gain.exponentialRampToValueAtTime(0.001, t + 0.105);
        k.connect(kg); kg.connect(musicFade);
        k.start(t); k.stop(t + 0.11);
      }

      if (tr.snares[i] && noiseBuf) {
        const s = ctx.createBufferSource(), sf = ctx.createBiquadFilter(), sg = ctx.createGain();
        s.buffer = noiseBuf;
        sf.type = 'bandpass'; sf.frequency.setValueAtTime(1650, t);
        sg.gain.setValueAtTime(activeState === 'boss' ? 0.26 : 0.20, t);
        sg.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
        s.connect(sf); sf.connect(sg); sg.connect(musicFade);
        s.start(t); s.stop(t + 0.095);
      }

      if (tr.hats[i] && noiseBuf) {
        const h = ctx.createBufferSource(), hf = ctx.createBiquadFilter(), hg = ctx.createGain();
        h.buffer = noiseBuf;
        hf.type = 'highpass'; hf.frequency.setValueAtTime(5600, t);
        hg.gain.setValueAtTime(activeState === 'menu' ? 0.03 : 0.085, t);
        hg.gain.exponentialRampToValueAtTime(0.001, t + 0.026);
        h.connect(hf); hf.connect(hg); hg.connect(musicFade);
        h.start(t); h.stop(t + 0.03);
      }

      musicNextTime += stepDur;
      musicStep++;
    }
  }

  function play(type, broadcast = false) {
    if (broadcast && DS.net && DS.net.mode === 'host') DS.net.pendingEvents.push({ k:'sfx', t:type });
    if ((DS.settings.sfxVol || 0) <= 0 || !ctx || ctx.state !== 'running') return;

    if (type === 'explosion') {
      if (playCustomBuffer(Math.random() < 0.5 ? 'Explosion1' : 'Explosion2', 0.65)) return;
    } else if (CUSTOM_NAMES.includes(type)) {
      if (playCustomBuffer(type, 0.55)) return;
    }

    const t = ctx.currentTime, g = ctx.createGain();
    g.connect(sfxGain);

    if (type === 'Gun' || type === 'Gun 2' || type === 'Gun 3' || type === 'Gun 4' || type === 'turret') {
      const o = ctx.createOscillator(), s = ctx.createBufferSource();
      s.buffer = noiseBuf;
      const f = type === 'Gun 3' ? 115 : type === 'Gun 2' ? 215 : type === 'Gun 4' ? 140 : type === 'turret' ? 280 : 165;
      o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.048);
      g.gain.setValueAtTime(type === 'turret' ? 0.08 : 0.13, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
      o.connect(g); s.connect(g); o.start(t); o.stop(t + 0.055); s.start(t); s.stop(t + 0.05);
    } else if (type === 'sniper_50') {
      if (playCustomBuffer('Gun 4', 0.65)) return;
      const o = ctx.createOscillator(), s = ctx.createBufferSource(), flt = ctx.createBiquadFilter();
      s.buffer = noiseBuf; flt.type = 'lowpass'; flt.frequency.setValueAtTime(1400, t); flt.frequency.exponentialRampToValueAtTime(120, t + 0.18);
      o.type = 'sawtooth'; o.frequency.setValueAtTime(185, t); o.frequency.exponentialRampToValueAtTime(34, t + 0.16);
      g.gain.setValueAtTime(0.28, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.20);
      o.connect(g); s.connect(flt); flt.connect(g); o.start(t); o.stop(t + 0.19); s.start(t); s.stop(t + 0.19);
    } else if (type === 'xbow') {
      const o = ctx.createOscillator();
      o.type = 'triangle'; o.frequency.setValueAtTime(390, t); o.frequency.exponentialRampToValueAtTime(145, t + 0.09);
      g.gain.setValueAtTime(0.16, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.10);
      o.connect(g); o.start(t); o.stop(t + 0.10);
    } else if (type === 'tesla') {
      const o = ctx.createOscillator(), s = ctx.createBufferSource(), flt = ctx.createBiquadFilter();
      s.buffer = noiseBuf; flt.type = 'bandpass'; flt.frequency.setValueAtTime(2800, t);
      o.type = 'square'; o.frequency.setValueAtTime(680, t); o.frequency.exponentialRampToValueAtTime(240, t + 0.055);
      g.gain.setValueAtTime(0.10, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      o.connect(g); s.connect(flt); flt.connect(g); o.start(t); o.stop(t + 0.06); s.start(t); s.stop(t + 0.055);
    } else if (type === 'gauss') {
      const o = ctx.createOscillator(), s = ctx.createBufferSource();
      s.buffer = noiseBuf;
      o.type = 'sawtooth'; o.frequency.setValueAtTime(840, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.15);
      g.gain.setValueAtTime(0.24, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      o.connect(g); s.connect(g); o.start(t); o.stop(t + 0.16); s.start(t); s.stop(t + 0.14);
    } else if (type === 'teleport') {
      const o = ctx.createOscillator();
      o.type = 'sine'; o.frequency.setValueAtTime(210, t); o.frequency.exponentialRampToValueAtTime(980, t + 0.12); o.frequency.exponentialRampToValueAtTime(160, t + 0.24);
      g.gain.setValueAtTime(0.20, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      o.connect(g); o.start(t); o.stop(t + 0.26);
    } else if (type === 'perk_buy') {
      [523.25, 783.99].forEach((freq, i) => {
        const o = ctx.createOscillator(), og = ctx.createGain();
        o.type = 'triangle'; o.frequency.setValueAtTime(freq, t + i * 0.06);
        og.gain.setValueAtTime(0.14, t + i * 0.06); og.gain.exponentialRampToValueAtTime(0.001, t + i * 0.06 + 0.14);
        o.connect(og); og.connect(sfxGain); o.start(t + i * 0.06); o.stop(t + i * 0.06 + 0.15);
      });
    } else if (type === 'mythic') {
      [440, 554.37, 659.25, 880].forEach((freq, i) => {
        const o = ctx.createOscillator(), og = ctx.createGain();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(freq, t + i * 0.055);
        og.gain.setValueAtTime(0.12, t + i * 0.055); og.gain.exponentialRampToValueAtTime(0.001, t + i * 0.055 + 0.26);
        o.connect(og); og.connect(sfxGain); o.start(t + i * 0.055); o.stop(t + i * 0.055 + 0.28);
      });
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
    } else if (type === 'dash') {
      const s = ctx.createBufferSource(), flt = ctx.createBiquadFilter();
      s.buffer = noiseBuf; flt.type = 'bandpass';
      flt.frequency.setValueAtTime(1400, t); flt.frequency.exponentialRampToValueAtTime(320, t + 0.14);
      g.gain.setValueAtTime(0.16, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      s.connect(flt); flt.connect(g); s.start(t); s.stop(t + 0.16);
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

  const api = {
    setDread,
    ensure,
    applyVolumes,
    setMusicState,
    playBossSiren,
    playBossSlainFanfare,
    playKillStreak,
    tickMusic,
    play,
    playStinger,
    getMusicState: () => lastAutoState,
    getCurrentTrackTitle: () => currentTrackTitle
  };

  DS.audio = api;
  DS.Audio = api;
})();