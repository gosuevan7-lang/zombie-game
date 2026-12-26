(() => {
  'use strict';
  const DS = window.DS;

  let audioCtx = null;
  let musicGain = null;
  let sfxGain = null;
  let noiseBuf = null;
  let musicNextNoteTime = 0;
  let musicStep = 0;
  let currentTrackName = 'Dead Sector Ambient';

  const customBuffers = {};
  const CUSTOM_FILES = {
    gun1: 'Gun',
    gun2: 'Gun 2',
    gun3: 'Gun 3',
    gun4: 'Gun 4',
    bang: 'Bang 2',
    exp1: 'Explosion1',
    exp2: 'Explosion2',
    laser: 'Laser Blast 5'
  };

  async function loadCustomAudio() {
    if (!audioCtx) return;
    for (const [key, baseName] of Object.entries(CUSTOM_FILES)) {
      if (customBuffers[key]) continue;
      for (const ext of ['.wav', '.mp3', '.ogg']) {
        try {
          const url = encodeURI(`audio/${baseName}${ext}`);
          const res = await fetch(url);
          if (!res.ok) continue;
          const arr = await res.arrayBuffer();
          customBuffers[key] = await audioCtx.decodeAudioData(arr);
          break;
        } catch (e) {}
      }
    }
  }

  function playCustomBuffer(key, volScale = 1.0, pitchJitter = 0.05) {
    const buf = customBuffers[key];
    if (!buf || !audioCtx || audioCtx.state !== 'running') return false;
    const src = audioCtx.createBufferSource();
    const gain = audioCtx.createGain();
    src.buffer = buf;
    if (pitchJitter > 0) {
      src.playbackRate.value = 1 + (Math.random() * 2 - 1) * pitchJitter;
    }
    gain.gain.setValueAtTime(volScale, audioCtx.currentTime);
    src.connect(gain);
    gain.connect(sfxGain);
    src.start(0);
    return true;
  }

  const TRACKS = {
    menu: {
      title: 'Dead Sector Ambient',
      stepDur: 0.24, wave: 'sine', leadWave: 'triangle', filt: 290, q: 2,
      bass:   [73.42,0,0,0, 110,0,0,0, 87.31,0,0,0, 65.41,0,0,0],
      lead:   [0,0,293.66,0, 0,0,0,0, 0,0,261.63,0, 0,0,440,0],
      kicks:,
      hats:,
      snares: [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0]
    },
    early: {
      title: 'Breach Protocol (W1-9)',
      stepDur: 0.120, wave: 'sawtooth', leadWave: 'square', filt: 540, q: 3,
      bass:   [73.42,73.42,146.83,73.42, 87.31,73.42,98,82.41, 73.42,73.42,146.83,73.42, 110,98,87.31,65.41],
      lead:   [293.66,0,349.23,0, 329.63,0,261.63,0, 293.66,0,440,0, 392,0,329.63,0],
      kicks:,
      hats:,
      snares: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,1]
    },
    late: {
      title: 'Skybridge Siege (W11-19)',
      stepDur: 0.106, wave: 'sawtooth', leadWave: 'sawtooth', filt: 720, q: 4,
      bass:   [73.42,146.83,73.42,146.83, 87.31,174.61,87.31,174.61, 65.41,130.81,65.41,130.81, 82.41,164.81,98,110],
      lead:   [440,0,523.25,440, 349.23,0,392,0, 329.63,0,392,329.63, 293.66,0,440,523.25],
      kicks:,
      hats:,
      snares: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0]
    },
    boss_brute: {
      title: 'Boss 1: Iron Ram (Brute)',
      stepDur: 0.128, wave: 'sawtooth', leadWave: 'sawtooth', filt: 460, q: 5,
      bass:   [55,0,55,55, 65.41,0,55,0, 55,0,55,61.74, 49,0,51.91,0],
      lead:   [110,0,0,110, 130.81,0,116.54,0, 110,0,0,146.83, 123.47,0,110,0],
      kicks:,
      hats:,
      snares: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0]
    },
    boss_queen: {
      title: 'Boss 2: Venom Hive (Queen)',
      stepDur: 0.108, wave: 'square', leadWave: 'triangle', filt: 920, q: 9,
      bass:   [82.41,87.31,82.41,164.81, 82.41,98,87.31,82.41, 82.41,87.31,103.83,87.31, 130.81,116.54,98,87.31],
      lead:   [329.63,349.23,415.30,0, 493.88,415.30,349.23,0, 659.25,0,523.25,493.88, 415.30,349.23,329.63,0],
      kicks:,
      hats:,
      snares: [0,0,0,0, 1,0,0,1, 0,0,0,0, 1,0,1,0]
    },
    boss_stalker: {
      title: 'Boss 3: Apex Pursuit (Stalker)',
      stepDur: 0.092, wave: 'sawtooth', leadWave: 'square', filt: 840, q: 4,
      bass:   [73.42,0,146.83,73.42, 0,146.83,87.31,0, 65.41,0,130.81,65.41, 0,130.81,98,82.41],
      lead:   [587.33,440,349.23,587.33, 523.25,440,349.23,0, 659.25,523.25,392,659.25, 587.33,523.25,440,0],
      kicks:,
      hats:,
      snares: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,1]
    },
    boss_overlord: {
      title: 'Final Boss: Omega Extinction',
      stepDur: 0.098, wave: 'sawtooth', leadWave: 'sawtooth', filt: 980, q: 5,
      bass:   [73.42,73.42,146.83,146.83, 87.31,87.31,174.61,87.31, 65.41,65.41,130.81,130.81, 110,98,87.31,82.41],
      lead:   [587.33,0,659.25,698.46, 880,0,698.46,659.25, 523.25,0,587.33,659.25, 783.99,0,880,1046.5],
      kicks:,
      hats:,
      snares:,
      klaxon: true
    }
  };

  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audioCtx = new AC();
      musicGain = audioCtx.createGain();
      sfxGain = audioCtx.createGain();
      musicGain.connect(audioCtx.destination);
      sfxGain.connect(audioCtx.destination);
      const len = Math.floor(audioCtx.sampleRate * 0.3);
      noiseBuf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      applyVolumes();
      musicNextNoteTime = audioCtx.currentTime + 0.05;
      loadCustomAudio();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
  }

  function applyVolumes() {
    if (!audioCtx) return;
    const t = audioCtx.currentTime;
    if (musicGain) musicGain.gain.setTargetAtTime((DS.settings.musicVol / 100) * 0.24, t, 0.04);
    if (sfxGain) sfxGain.gain.setTargetAtTime((DS.settings.sfxVol / 100) * 0.90, t, 0.03);
  }

  function resolveActiveTrack() {
    if (DS.settings.musicTheme === 'ambient') return TRACKS.menu;
    if (!DS.renderState.running) return TRACKS.menu;
    const boss = DS.gameState.zombies.find(z => z.type.startsWith('boss_') && z.hp > 0);
    if (boss && TRACKS[boss.type]) return TRACKS[boss.type];
    if (DS.settings.musicTheme === 'industrial') return TRACKS.late;
    return DS.gameState.wave >= 11 ? TRACKS.late : TRACKS.early;
  }

  function tickMusic() {
    if (!audioCtx || audioCtx.state !== 'running' || DS.settings.musicVol <= 0) return;
    const tr = resolveActiveTrack();
    if (currentTrackName !== tr.title) {
      currentTrackName = tr.title;
      const np = document.getElementById('lbl-now-playing');
      if (np) np.textContent = 'Now Playing: ' + currentTrackName;
    }
    const isRetro = DS.settings.musicTheme === 'retro';
    const sd = tr.stepDur;
    if (musicNextNoteTime < audioCtx.currentTime - 0.25) {
      musicNextNoteTime = audioCtx.currentTime + 0.02;
    }
    while (musicNextNoteTime < audioCtx.currentTime + 0.14) {
      const t = musicNextNoteTime;
      const i = musicStep % 16;
      const bf = tr.bass[i];
      const lf = tr.lead[i];
      if (bf > 0) {
        const o = audioCtx.createOscillator();
        const f = audioCtx.createBiquadFilter();
        const g = audioCtx.createGain();
        o.type = isRetro ? 'square' : tr.wave;
        o.frequency.setValueAtTime(bf, t);
        f.type = 'lowpass';
        f.Q.setValueAtTime(tr.q, t);
        f.frequency.setValueAtTime(isRetro ? 950 : tr.filt, t);
        f.frequency.exponentialRampToValueAtTime(140, t + sd * 0.9);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(tr === TRACKS.menu ? 0.28 : 0.36, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.001, t + sd * 0.92);
        o.connect(f); f.connect(g); g.connect(musicGain);
        o.start(t); o.stop(t + sd * 0.95);
      }
      if (lf > 0) {
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.type = isRetro ? 'square' : tr.leadWave;
        o.frequency.setValueAtTime(lf, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(tr === TRACKS.menu ? 0.11 : 0.14, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, t + sd * 0.85);
        o.connect(g); g.connect(musicGain);
        o.start(t); o.stop(t + sd * 0.90);
      }
      if (tr.klaxon && (i === 0 || i === 8)) {
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(440, t);
        o.frequency.setValueAtTime(311, t + sd);
        g.gain.setValueAtTime(0.08, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + sd * 1.8);
        o.connect(g); g.connect(musicGain);
        o.start(t); o.stop(t + sd * 1.9);
      }
      if (tr.kicks[i]) {
        const k = audioCtx.createOscillator();
        const kg = audioCtx.createGain();
        k.type = 'sine';
        k.frequency.setValueAtTime(125, t);
        k.frequency.exponentialRampToValueAtTime(36, t + 0.09);
        kg.gain.setValueAtTime(0.48, t);
        kg.gain.exponentialRampToValueAtTime(0.001, t + 0.10);
        k.connect(kg); kg.connect(musicGain);
        k.start(t); k.stop(t + 0.105);
      }
      if (tr.snares[i] && noiseBuf) {
        const s = audioCtx.createBufferSource();
        const sf = audioCtx.createBiquadFilter();
        const sg = audioCtx.createGain();
        s.buffer = noiseBuf;
        sf.type = 'bandpass';
        sf.frequency.setValueAtTime(1600, t);
        sg.gain.setValueAtTime(0.22, t);
        sg.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
        s.connect(sf); sf.connect(sg); sg.connect(musicGain);
        s.start(t); s.stop(t + 0.09);
      }
      if (tr.hats[i] && noiseBuf) {
const h = audioCtx.createBufferSource();
const hf = audioCtx.createBiquadFilter();
const hg = audioCtx.createGain();
h.buffer = noiseBuf;
hf.type = 'highpass';
hf.frequency.setValueAtTime(5400, t);
hg.gain.setValueAtTime(0.09, t);
hg.gain.exponentialRampToValueAtTime(0.001, t + 0.028);
h.connect(hf); hf.connect(hg); hg.connect(musicGain);
h.start(t); h.stop(t + 0.032);
}
musicNextNoteTime += sd;
musicStep++;
}
}
function playStinger(kind) {
if (!audioCtx || audioCtx.state !== 'running' || DS.settings.musicVol <= 0) return;
const t = audioCtx.currentTime;
const victoryNotes = [293.66, 369.99, 440, 587.33];
const defeatNotes = [220, 196, 146.83];
const notes = kind === 'victory' ? victoryNotes : defeatNotes;
notes.forEach((f, i) => {
const o = audioCtx.createOscillator();
const g = audioCtx.createGain();
o.type = 'triangle';
o.frequency.setValueAtTime(f, t + i * 0.16);
g.gain.setValueAtTime(0.26, t + i * 0.16);
g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.16 + 0.35);
o.connect(g); g.connect(musicGain);
o.start(t + i * 0.16); o.stop(t + i * 0.16 + 0.38);
});
}
function playSfx(type, broadcast = false) {
if (broadcast && DS.net.mode === 'host') DS.net.pendingEvents.push({ k: 'sfx', t: type });
if (DS.settings.sfxVol <= 0 || !audioCtx || audioCtx.state !== 'running') return;
if (type === 'shoot_m4' || type === 'shoot_turret') {
if (playCustomBuffer('gun1', type === 'shoot_turret' ? 0.32 : 0.55, 0.06)) return;
} else if (type === 'shoot_smg' || type === 'shoot_minigun') {
if (playCustomBuffer('gun2', type === 'shoot_minigun' ? 0.35 : 0.50, 0.08)) return;
} else if (type === 'shoot_lmg') {
if (playCustomBuffer('gun3', 0.60, 0.05)) return;
} else if (type === 'shoot_shotgun') {
if (playCustomBuffer('gun4', 0.72, 0.04)) return;
} else if (type === 'shoot_rpg' || type === 'shoot_grenade') {
if (playCustomBuffer('bang', 0.70, 0.04)) return;
} else if (type === 'shoot_rail' || type === 'shoot_plasma') {
if (playCustomBuffer('laser', 0.65, 0.04)) return;
} else if (type === 'explosion') {
const pick = Math.random() < 0.5 ? 'exp1' : 'exp2';
const alt = pick === 'exp1' ? 'exp2' : 'exp1';
if (playCustomBuffer(pick, 0.85, 0.05) || playCustomBuffer(alt, 0.85, 0.05)) return;
}
const t = audioCtx.currentTime;
const g = audioCtx.createGain();
g.connect(sfxGain);
if (type === 'shoot_m4' || type === 'shoot_lmg' || type === 'shoot_smg' || type === 'shoot_turret' || type === 'shoot_minigun') {
const o = audioCtx.createOscillator();
const s = audioCtx.createBufferSource();
s.buffer = noiseBuf;
const f = type === 'shoot_lmg' ? 115 : type === 'shoot_smg' ? 210 : type === 'shoot_minigun' ? 250 : type === 'shoot_turret' ? 280 : 165;
o.type = 'sawtooth';
o.frequency.setValueAtTime(f, t);
o.frequency.exponentialRampToValueAtTime(42, t + 0.045);
g.gain.setValueAtTime(type === 'shoot_turret' || type === 'shoot_minigun' ? 0.08 : 0.13, t);
g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
o.connect(g); s.connect(g);
o.start(t); o.stop(t + 0.05);
s.start(t); s.stop(t + 0.045);
} else if (type === 'shoot_shotgun' || type === 'explosion') {
const dur = type === 'explosion' ? 0.28 : 0.13;
const s = audioCtx.createBufferSource();
const flt = audioCtx.createBiquadFilter();
s.buffer = noiseBuf;
flt.type = 'lowpass';
flt.frequency.setValueAtTime(type === 'explosion' ? 620 : 950, t);
flt.frequency.exponentialRampToValueAtTime(85, t + dur);
g.gain.setValueAtTime(type === 'explosion' ? 0.32 : 0.24, t);
g.gain.exponentialRampToValueAtTime(0.001, t + dur);
s.connect(flt); flt.connect(g);
s.start(t); s.stop(t + dur);
} else if (type === 'shoot_rail' || type === 'shoot_plasma' || type === 'coin' || type === 'overclock' || type === 'ping') {
const o = audioCtx.createOscillator();
o.type = (type === 'coin' || type === 'ping') ? 'sine' : 'triangle';
const f1 = type === 'coin' ? 1046 : type === 'ping' ? 880 : type === 'overclock' ? 520 : type === 'shoot_plasma' ? 660 : 1040;
const f2 = type === 'coin' ? 1318 : type === 'ping' ? 1174 : type === 'overclock' ? 980 : 140;
o.frequency.setValueAtTime(f1, t);
o.frequency.exponentialRampToValueAtTime(f2, t + 0.13);
g.gain.setValueAtTime(0.16, t);
g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
o.connect(g); o.start(t); o.stop(t + 0.14);
} else if (type === 'shoot_flame' || type === 'shoot_cryo') {
const s = audioCtx.createBufferSource();
const flt = audioCtx.createBiquadFilter();
s.buffer = noiseBuf;
flt.type = type === 'shoot_cryo' ? 'highpass' : 'bandpass';
flt.frequency.setValueAtTime(type === 'shoot_cryo' ? 2400 : 480, t);
g.gain.setValueAtTime(0.08, t);
g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
s.connect(flt); flt.connect(g);
s.start(t); s.stop(t + 0.055);
} else if (type === 'shoot_rpg' || type === 'shoot_grenade' || type === 'hurt' || type === 'boss') {
const o = audioCtx.createOscillator();
o.type = 'sawtooth';
const f0 = type === 'boss' ? 95 : type === 'hurt' ? 140 : type === 'shoot_grenade' ? 180 : 220;
o.frequency.setValueAtTime(f0, t);
o.frequency.exponentialRampToValueAtTime(42, t + 0.20);
g.gain.setValueAtTime(0.18, t);
g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
o.connect(g); o.start(t); o.stop(t + 0.22);
} else if (type === 'hit') {
const o = audioCtx.createOscillator();
o.type = 'triangle';
o.frequency.setValueAtTime(145, t);
o.frequency.exponentialRampToValueAtTime(55, t + 0.036);
g.gain.setValueAtTime(0.08, t);
g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
o.connect(g); o.start(t); o.stop(t + 0.04);
} else if (type === 'reload' || type === 'swap') {
const o = audioCtx.createOscillator();
o.type = 'square';
o.frequency.setValueAtTime(type === 'swap' ? 620 : 500, t);
o.frequency.setValueAtTime(type === 'swap' ? 440 : 760, t + 0.035);
g.gain.setValueAtTime(0.07, t);
g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
o.connect(g); o.start(t); o.stop(t + 0.08);
} else {
const o = audioCtx.createOscillator();
o.type = type === 'skill' ? 'sawtooth' : 'triangle';
o.frequency.setValueAtTime(type === 'skill' ? 260 : 480, t);
o.frequency.exponentialRampToValueAtTime(type === 'skill' ? 640 : 820, t + 0.16);
g.gain.setValueAtTime(0.14, t);
g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
o.connect(g); o.start(t); o.stop(t + 0.18);
}
}
Object.assign(DS, { ensureAudio, applyVolumes, resolveActiveTrack, tickMusic, playStinger, playSfx });
javascript
(() => {
  'use strict';
  const DS = window.DS;

  let audioCtx = null;
  let musicGain = null;
  let sfxGain = null;
  let noiseBuf = null;
  let musicNextNoteTime = 0;
  let musicStep = 0;
  let currentTrackName = 'Dead Sector Ambient';

  const customBuffers = {};
  const CUSTOM_FILES = {
    gun1: 'Gun',
    gun2: 'Gun 2',
    gun3: 'Gun 3',
    gun4: 'Gun 4',
    bang: 'Bang 2',
    exp1: 'Explosion1',
    exp2: 'Explosion2',
    laser: 'Laser Blast 5'
  };

  async function loadCustomAudio() {
    if (!audioCtx) return;
    for (const [key, baseName] of Object.entries(CUSTOM_FILES)) {
      if (customBuffers[key]) continue;
      for (const ext of ['.wav', '.mp3', '.ogg']) {
        try {
          const url = encodeURI(`audio/${baseName}${ext}`);
          const res = await fetch(url);
          if (!res.ok) continue;
          const arr = await res.arrayBuffer();
          customBuffers[key] = await audioCtx.decodeAudioData(arr);
          break;
        } catch (e) {}
      }
    }
  }

  function playCustomBuffer(key, volScale = 1.0, pitchJitter = 0.05) {
    const buf = customBuffers[key];
    if (!buf || !audioCtx || audioCtx.state !== 'running') return false;
    const src = audioCtx.createBufferSource();
    const gain = audioCtx.createGain();
    src.buffer = buf;
    if (pitchJitter > 0) {
      src.playbackRate.value = 1 + (Math.random() * 2 - 1) * pitchJitter;
    }
    gain.gain.setValueAtTime(volScale, audioCtx.currentTime);
    src.connect(gain);
    gain.connect(sfxGain);
    src.start(0);
    return true;
  }

  const TRACKS = {
    menu: {
      title: 'Dead Sector Ambient',
      stepDur: 0.24, wave: 'sine', leadWave: 'triangle', filt: 290, q: 2,
      bass:   new Array(73.42,0,0,0,110,0,0,0,87.31,0,0,0,65.41,0,0,0),
      lead:   new Array(0,0,293.66,0,0,0,0,0,0,0,261.63,0,0,0,440,0),
      kicks:  new Array(1,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0),
      hats:   new Array(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0),
      snares: new Array(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0)
    },
    early: {
      title: 'Breach Protocol (W1-9)',
      stepDur: 0.120, wave: 'sawtooth', leadWave: 'square', filt: 540, q: 3,
      bass:   new Array(73.42,73.42,146.83,73.42,87.31,73.42,98,82.41,73.42,73.42,146.83,73.42,110,98,87.31,65.41),
      lead:   new Array(293.66,0,349.23,0,329.63,0,261.63,0,293.66,0,440,0,392,0,329.63,0),
      kicks:  new Array(1,0,0,0,1,0,0,0,1,0,0,0,1,0,1,0),
      hats:   new Array(0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1),
      snares: new Array(0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,1)
    },
    late: {
      title: 'Skybridge Siege (W11-19)',
      stepDur: 0.106, wave: 'sawtooth', leadWave: 'sawtooth', filt: 720, q: 4,
      bass:   new Array(73.42,146.83,73.42,146.83,87.31,174.61,87.31,174.61,65.41,130.81,65.41,130.81,82.41,164.81,98,110),
      lead:   new Array(440,0,523.25,440,349.23,0,392,0,329.63,0,392,329.63,293.66,0,440,523.25),
      kicks:  new Array(1,0,0,1,1,0,0,0,1,0,0,1,1,0,1,0),
      hats:   new Array(1,1,0,1,1,1,0,1,1,1,0,1,1,1,1,1),
      snares: new Array(0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0)
    },
    boss_brute: {
      title: 'Boss 1: Iron Ram (Brute)',
      stepDur: 0.128, wave: 'sawtooth', leadWave: 'sawtooth', filt: 460, q: 5,
      bass:   new Array(55,0,55,55,65.41,0,55,0,55,0,55,61.74,49,0,51.91,0),
      lead:   new Array(110,0,0,110,130.81,0,116.54,0,110,0,0,146.83,123.47,0,110,0),
      kicks:  new Array(1,0,1,0,1,0,0,0,1,0,1,0,1,0,1,1),
      hats:   new Array(0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0),
      snares: new Array(0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0)
    },
    boss_queen: {
      title: 'Boss 2: Venom Hive (Queen)',
      stepDur: 0.108, wave: 'square', leadWave: 'triangle', filt: 920, q: 9,
      bass:   new Array(82.41,87.31,82.41,164.81,82.41,98,87.31,82.41,82.41,87.31,103.83,87.31,130.81,116.54,98,87.31),
      lead:   new Array(329.63,349.23,415.30,0,493.88,415.30,349.23,0,659.25,0,523.25,493.88,415.30,349.23,329.63,0),
      kicks:  new Array(1,0,0,1,0,0,1,0,1,0,0,1,0,1,0,0),
      hats:   new Array(0,1,1,0,1,1,0,1,0,1,1,0,1,1,1,1),
      snares: new Array(0,0,0,0,1,0,0,1,0,0,0,0,1,0,1,0)
    },
    boss_stalker: {
      title: 'Boss 3: Apex Pursuit (Stalker)',
      stepDur: 0.092, wave: 'sawtooth', leadWave: 'square', filt: 840, q: 4,
      bass:   new Array(73.42,0,146.83,73.42,0,146.83,87.31,0,65.41,0,130.81,65.41,0,130.81,98,82.41),
      lead:   new Array(587.33,440,349.23,587.33,523.25,440,349.23,0,659.25,523.25,392,659.25,587.33,523.25,440,0),
      kicks:  new Array(1,0,0,0,1,0,1,0,1,0,0,0,1,0,1,1),
      hats:   new Array(1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1),
      snares: new Array(0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,1)
    },
    boss_overlord: {
      title: 'Final Boss: Omega Extinction',
      stepDur: 0.098, wave: 'sawtooth', leadWave: 'sawtooth', filt: 980, q: 5,
      bass:   new Array(73.42,73.42,146.83,146.83,87.31,87.31,174.61,87.31,65.41,65.41,130.81,130.81,110,98,87.31,82.41),
      lead:   new Array(587.33,0,659.25,698.46,880,0,698.46,659.25,523.25,0,587.33,659.25,783.99,0,880,1046.5),
      kicks:  new Array(1,0,1,0,1,0,1,0,1,0,1,0,1,1,1,1),
      hats:   new Array(1,1,0,1,1,1,0,1,1,1,0,1,1,1,1,1),
      snares: new Array(0,0,0,0,1,0,0,1,0,0,0,0,1,0,1,0),
      klaxon: true
    }
  };

  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audioCtx = new AC();
      musicGain = audioCtx.createGain();
      sfxGain = audioCtx.createGain();
      musicGain.connect(audioCtx.destination);
      sfxGain.connect(audioCtx.destination);
      const len = Math.floor(audioCtx.sampleRate * 0.3);
      noiseBuf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      applyVolumes();
      musicNextNoteTime = audioCtx.currentTime + 0.05;
      loadCustomAudio();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
  }

  function applyVolumes() {
    if (!audioCtx) return;
    const t = audioCtx.currentTime;
    if (musicGain) musicGain.gain.setTargetAtTime((DS.settings.musicVol / 100) * 0.24, t, 0.04);
    if (sfxGain) sfxGain.gain.setTargetAtTime((DS.settings.sfxVol / 100) * 0.90, t, 0.03);
  }

  function resolveActiveTrack() {
    if (DS.settings.musicTheme === 'ambient') return TRACKS.menu;
    if (!DS.renderState.running) return TRACKS.menu;
    const boss = DS.gameState.zombies.find(z => z.type.startsWith('boss_') && z.hp > 0);
    if (boss && TRACKS[boss.type]) return TRACKS[boss.type];
    if (DS.settings.musicTheme === 'industrial') return TRACKS.late;
    return DS.gameState.wave >= 11 ? TRACKS.late : TRACKS.early;
  }

  function tickMusic() {
    if (!audioCtx || audioCtx.state !== 'running' || DS.settings.musicVol <= 0) return;
    const tr = resolveActiveTrack();
    if (currentTrackName !== tr.title) {
      currentTrackName = tr.title;
      const np = document.getElementById('lbl-now-playing');
      if (np) np.textContent = 'Now Playing: ' + currentTrackName;
    }
    const isRetro = DS.settings.musicTheme === 'retro';
    const sd = tr.stepDur;
    if (musicNextNoteTime < audioCtx.currentTime - 0.25) {
      musicNextNoteTime = audioCtx.currentTime + 0.02;
    }
    while (musicNextNoteTime < audioCtx.currentTime + 0.14) {
      const t = musicNextNoteTime;
      const i = musicStep % 16;
      const bf = tr.bass[i];
      const lf = tr.lead[i];
      if (bf > 0) {
        const o = audioCtx.createOscillator();
        const f = audioCtx.createBiquadFilter();
        const g = audioCtx.createGain();
        o.type = isRetro ? 'square' : tr.wave;
        o.frequency.setValueAtTime(bf, t);
        f.type = 'lowpass';
        f.Q.setValueAtTime(tr.q, t);
        f.frequency.setValueAtTime(isRetro ? 950 : tr.filt, t);
        f.frequency.exponentialRampToValueAtTime(140, t + sd * 0.9);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(tr === TRACKS.menu ? 0.28 : 0.36, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.001, t + sd * 0.92);
        o.connect(f); f.connect(g); g.connect(musicGain);
        o.start(t); o.stop(t + sd * 0.95);
      }
      if (lf > 0) {
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.type = isRetro ? 'square' : tr.leadWave;
        o.frequency.setValueAtTime(lf, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(tr === TRACKS.menu ? 0.11 : 0.14, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, t + sd * 0.85);
        o.connect(g); g.connect(musicGain);
        o.start(t); o.stop(t + sd * 0.90);
      }
      if (tr.klaxon && (i === 0 || i === 8)) {
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(440, t);
        o.frequency.setValueAtTime(311, t + sd);
        g.gain.setValueAtTime(0.08, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + sd * 1.8);
        o.connect(g); g.connect(musicGain);
        o.start(t); o.stop(t + sd * 1.9);
      }
      if (tr.kicks[i]) {
        const k = audioCtx.createOscillator();
        const kg = audioCtx.createGain();
        k.type = 'sine';
        k.frequency.setValueAtTime(125, t);
        k.frequency.exponentialRampToValueAtTime(36, t + 0.09);
        kg.gain.setValueAtTime(0.48, t);
        kg.gain.exponentialRampToValueAtTime(0.001, t + 0.10);
        k.connect(kg); kg.connect(musicGain);
        k.start(t); k.stop(t + 0.105);
      }
      if (tr.snares[i] && noiseBuf) {
        const s = audioCtx.createBufferSource();
        const sf = audioCtx.createBiquadFilter();
        const sg = audioCtx.createGain();
        s.buffer = noiseBuf;
        sf.type = 'bandpass';
        sf.frequency.setValueAtTime(1600, t);
        sg.gain.setValueAtTime(0.22, t);
Use code with caution.
sg.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
s.connect(sf); sf.connect(sg); sg.connect(musicGain);
s.start(t); s.stop(t + 0.09);
}
if (tr.hats[i] && noiseBuf) {
const h = audioCtx.createBufferSource();
const hf = audioCtx.createBiquadFilter();
const hg = audioCtx.createGain();
h.buffer = noiseBuf;
hf.type = 'highpass';
hf.frequency.setValueAtTime(5400, t);
hg.gain.setValueAtTime(0.09, t);
hg.gain.exponentialRampToValueAtTime(0.001, t + 0.028);
h.connect(hf); hf.connect(hg); hg.connect(musicGain);
h.start(t); h.stop(t + 0.032);
}
musicNextNoteTime += sd;
musicStep++;
}
}
function playStinger(kind) {
if (!audioCtx || audioCtx.state !== 'running' || DS.settings.musicVol <= 0) return;
const t = audioCtx.currentTime;
const notes = kind === 'victory' ? new Array(293.66, 369.99, 440, 587.33) : new Array(220, 196, 146.83);
notes.forEach((f, i) => {
const o = audioCtx.createOscillator();
const g = audioCtx.createGain();
o.type = 'triangle';
o.frequency.setValueAtTime(f, t + i * 0.16);
g.gain.setValueAtTime(0.26, t + i * 0.16);
g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.16 + 0.35);
o.connect(g); g.connect(musicGain);
o.start(t + i * 0.16); o.stop(t + i * 0.16 + 0.38);
});
}
function playSfx(type, broadcast = false) {
if (broadcast && DS.net.mode === 'host') DS.net.pendingEvents.push({ k: 'sfx', t: type });
if (DS.settings.sfxVol <= 0 || !audioCtx || audioCtx.state !== 'running') return;
if (type === 'shoot_m4' || type === 'shoot_turret') {
if (playCustomBuffer('gun1', type === 'shoot_turret' ? 0.32 : 0.55, 0.06)) return;
} else if (type === 'shoot_smg' || type === 'shoot_minigun') {
if (playCustomBuffer('gun2', type === 'shoot_minigun' ? 0.35 : 0.50, 0.08)) return;
} else if (type === 'shoot_lmg') {
if (playCustomBuffer('gun3', 0.60, 0.05)) return;
} else if (type === 'shoot_shotgun') {
if (playCustomBuffer('gun4', 0.72, 0.04)) return;
} else if (type === 'shoot_rpg' || type === 'shoot_grenade') {
if (playCustomBuffer('bang', 0.70, 0.04)) return;
} else if (type === 'shoot_rail' || type === 'shoot_plasma') {
if (playCustomBuffer('laser', 0.65, 0.04)) return;
} else if (type === 'explosion') {
const pick = Math.random() < 0.5 ? 'exp1' : 'exp2';
const alt = pick === 'exp1' ? 'exp2' : 'exp1';
if (playCustomBuffer(pick, 0.85, 0.05) || playCustomBuffer(alt, 0.85, 0.05)) return;
}
const t = audioCtx.currentTime;
const g = audioCtx.createGain();
g.connect(sfxGain);
if (type === 'shoot_m4' || type === 'shoot_lmg' || type === 'shoot_smg' || type === 'shoot_turret' || type === 'shoot_minigun') {
const o = audioCtx.createOscillator();
const s = audioCtx.createBufferSource();
s.buffer = noiseBuf;
const f = type === 'shoot_lmg' ? 115 : type === 'shoot_smg' ? 210 : type === 'shoot_minigun' ? 250 : type === 'shoot_turret' ? 280 : 165;
o.type = 'sawtooth';
o.frequency.setValueAtTime(f, t);
o.frequency.exponentialRampToValueAtTime(42, t + 0.045);
g.gain.setValueAtTime(type === 'shoot_turret' || type === 'shoot_minigun' ? 0.08 : 0.13, t);
g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
o.connect(g); s.connect(g);
o.start(t); o.stop(t + 0.05);
s.start(t); s.stop(t + 0.045);
} else if (type === 'shoot_shotgun' || type === 'explosion') {
const dur = type === 'explosion' ? 0.28 : 0.13;
const s = audioCtx.createBufferSource();
const flt = audioCtx.createBiquadFilter();
s.buffer = noiseBuf;
flt.type = 'lowpass';
flt.frequency.setValueAtTime(type === 'explosion' ? 620 : 950, t);
flt.frequency.exponentialRampToValueAtTime(85, t + dur);
g.gain.setValueAtTime(type === 'explosion' ? 0.32 : 0.24, t);
g.gain.exponentialRampToValueAtTime(0.001, t + dur);
s.connect(flt); flt.connect(g);
s.start(t); s.stop(t + dur);
} else if (type === 'shoot_rail' || type === 'shoot_plasma' || type === 'coin' || type === 'overclock' || type === 'ping') {
const o = audioCtx.createOscillator();
o.type = (type === 'coin' || type === 'ping') ? 'sine' : 'triangle';
const f1 = type === 'coin' ? 1046 : type === 'ping' ? 880 : type === 'overclock' ? 520 : type === 'shoot_plasma' ? 660 : 1040;
const f2 = type === 'coin' ? 1318 : type === 'ping' ? 1174 : type === 'overclock' ? 980 : 140;
o.frequency.setValueAtTime(f1, t);
o.frequency.exponentialRampToValueAtTime(f2, t + 0.13);
g.gain.setValueAtTime(0.16, t);
g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
o.connect(g); o.start(t); o.stop(t + 0.14);
} else if (type === 'shoot_flame' || type === 'shoot_cryo') {
const s = audioCtx.createBufferSource();
const flt = audioCtx.createBiquadFilter();
s.buffer = noiseBuf;
flt.type = type === 'shoot_cryo' ? 'highpass' : 'bandpass';
flt.frequency.setValueAtTime(type === 'shoot_cryo' ? 2400 : 480, t);
g.gain.setValueAtTime(0.08, t);
g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
s.connect(flt); flt.connect(g);
s.start(t); s.stop(t + 0.055);
} else if (type === 'shoot_rpg' || type === 'shoot_grenade' || type === 'hurt' || type === 'boss') {
const o = audioCtx.createOscillator();
o.type = 'sawtooth';
const f0 = type === 'boss' ? 95 : type === 'hurt' ? 140 : type === 'shoot_grenade' ? 180 : 220;
o.frequency.setValueAtTime(f0, t);
o.frequency.exponentialRampToValueAtTime(42, t + 0.20);
g.gain.setValueAtTime(0.18, t);
g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
o.connect(g); o.start(t); o.stop(t + 0.22);
} else if (type === 'hit') {
const o = audioCtx.createOscillator();
o.type = 'triangle';
o.frequency.setValueAtTime(145, t);
o.frequency.exponentialRampToValueAtTime(55, t + 0.036);
g.gain.setValueAtTime(0.08, t);
g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
o.connect(g); o.start(t); o.stop(t + 0.04);
} else if (type === 'reload' || type === 'swap') {
const o = audioCtx.createOscillator();
o.type = 'square';
o.frequency.setValueAtTime(type === 'swap' ? 620 : 500, t);
o.frequency.setValueAtTime(type === 'swap' ? 440 : 760, t + 0.035);
g.gain.setValueAtTime(0.07, t);
g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
o.connect(g); o.start(t); o.stop(t + 0.08);
} else {
const o = audioCtx.createOscillator();
o.type = type === 'skill' ? 'sawtooth' : 'triangle';
o.frequency.setValueAtTime(type === 'skill' ? 260 : 480, t);
o.frequency.exponentialRampToValueAtTime(type === 'skill' ? 640 : 820, t + 0.16);
g.gain.setValueAtTime(0.14, t);
g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
o.connect(g); o.start(t); o.stop(t + 0.18);
}
}
Object.assign(DS, { ensureAudio, applyVolumes, resolveActiveTrack, tickMusic, playStinger, playSfx });
})();


<FollowUp>
Once you save **`audio.js`** (`Ctrl + S`), let me know which part of **DEAD SECTOR** we should upgrade next:
* **Paste `js/simulation.js`** so we can fix the coin drop rates (25% chance, 25s lifetime, 30-coin cap), zombie wall/stair pathfinding, and barrel explosion guard
* **Paste `js/network.js`** so we can fix ghost disconnected players and optimize network sync for phones
* **Paste `js/ui.js` & `index.html`** so we can upgrade the Main Menu, Play/Lobby flow, and Armory screen
</FollowUp>
