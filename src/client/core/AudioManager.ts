import * as THREE from 'three';
import type { GameSettings } from './Settings';

export type SoundName =
  | 'pulse'
  | 'reaper'
  | 'shotgun'
  | 'railgun'
  | 'railCharge'
  | 'reload'
  | 'empty'
  | 'hit'
  | 'headshot'
  | 'kill'
  | 'hurt'
  | 'backlash'
  | 'elim'
  | 'respawn'
  | 'paradox'
  | 'beacon'
  | 'scan'
  | 'grenadeThrow'
  | 'explosion'
  | 'explosionFar'
  | 'step'
  | 'switch'
  | 'uiClick'
  | 'uiHover'
  | 'commit'
  | 'materialize'
  | 'victory'
  | 'defeat'
  | 'jumpPad'
  | 'hitWall';

interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

interface PlayOpts {
  pos?: Vec3Like;
  volume?: number;
  rate?: number;
}

type AmbientKind = 'foundry' | 'orbital' | 'cryo' | 'bazaar' | 'hades' | 'xeno' | 'iron' | 'menu';

export class AudioManager {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private uiBus!: GainNode;
  private ambientBus!: GainNode;
  private musicBus!: GainNode;
  private noiseBuffer: AudioBuffer | null = null;
  private listenerReady = false;
  private lastPlayed = new Map<string, number>();
  private stepParity = 0;
  private ambientNodes: AudioNode[] = [];
  private ambientTimer: number | null = null;
  private musicTimer: number | null = null;
  private musicStarted = false;
  private desiredAmbient: AmbientKind | null = null;
  unlocked = false;

  init(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.85;
      this.master.connect(this.ctx.destination);
      this.sfxBus = this.ctx.createGain();
      this.uiBus = this.ctx.createGain();
      this.ambientBus = this.ctx.createGain();
      this.musicBus = this.ctx.createGain();
      this.sfxBus.connect(this.master);
      this.uiBus.connect(this.master);
      this.ambientBus.connect(this.master);
      this.musicBus.connect(this.master);
      this.makeNoise();
      this.unlocked = true;
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  applySettings(s: GameSettings): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(s.volMaster, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(s.volWeapons, t, 0.05);
    this.uiBus.gain.setTargetAtTime(s.volUi, t, 0.05);
    this.ambientBus.gain.setTargetAtTime(s.volAmbient, t, 0.05);
    this.musicBus.gain.setTargetAtTime(s.volMusic, t, 0.05);
  }

  private makeNoise(): void {
    if (!this.ctx) return;
    const len = Math.floor(this.ctx.sampleRate * 2);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buffer;
  }

  private now(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  private shouldPlay(name: string, minGap: number): boolean {
    const t = performance.now();
    const last = this.lastPlayed.get(name) ?? -1e9;
    if (t - last < minGap) return false;
    this.lastPlayed.set(name, t);
    return true;
  }

  private tone(
    dest: AudioNode,
    opts: {
      type?: OscillatorType;
      f0: number;
      f1?: number;
      dur: number;
      gain: number;
      when?: number;
      attack?: number;
      detune?: number;
    },
  ): void {
    if (!this.ctx) return;
    const t = this.now() + (opts.when ?? 0);
    const osc = this.ctx.createOscillator();
    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(Math.max(20, opts.f0), t);
    if (opts.f1) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.f1), t + opts.dur);
    }
    if (opts.detune) osc.detune.value = opts.detune;
    const g = this.ctx.createGain();
    const attack = opts.attack ?? 0.004;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(opts.gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + opts.dur);
    osc.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + opts.dur + 0.05);
  }

  private noise(
    dest: AudioNode,
    opts: {
      dur: number;
      gain: number;
      type?: BiquadFilterType;
      freq: number;
      freqEnd?: number;
      q?: number;
      when?: number;
      playbackRate?: number;
    },
  ): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const t = this.now() + (opts.when ?? 0);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    if (opts.playbackRate) src.playbackRate.value = opts.playbackRate;
    const filter = this.ctx.createBiquadFilter();
    filter.type = opts.type ?? 'lowpass';
    filter.frequency.setValueAtTime(opts.freq, t);
    if (opts.freqEnd) filter.frequency.exponentialRampToValueAtTime(Math.max(30, opts.freqEnd), t + opts.dur);
    filter.Q.value = opts.q ?? 0.7;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(opts.gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + opts.dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    src.start(t);
    src.stop(t + opts.dur + 0.05);
  }

  private makePanner(pos: Vec3Like, bus: AudioNode): PannerNode | AudioNode {
    if (!this.ctx) return bus;
    const panner = this.ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 3;
    panner.maxDistance = 100;
    panner.rolloffFactor = 1.15;
    const t = this.ctx.currentTime;
    if (panner.positionX) {
      panner.positionX.setValueAtTime(pos.x, t);
      panner.positionY.setValueAtTime(pos.y, t);
      panner.positionZ.setValueAtTime(pos.z, t);
    } else {
      (panner as PannerNode & { setPosition: (x: number, y: number, z: number) => void }).setPosition(pos.x, pos.y, pos.z);
    }
    panner.connect(bus);
    return panner;
  }

  play(name: SoundName, opts: PlayOpts = {}): void {
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') return;
    const vol = opts.volume ?? 1;
    const bus = this.sfxBus;
    const dest = opts.pos ? this.makePanner(opts.pos, bus) : bus;
    const gap =
      name === 'step' ? 140 : name === 'reaper' || name === 'pulse' ? 18 : name === 'hit' ? 25 : 0;
    if (gap && !this.shouldPlay(name, gap)) return;

    switch (name) {
      case 'pulse':
        this.noise(dest, { dur: 0.07, gain: 0.16 * vol, type: 'highpass', freq: 1400 });
        this.tone(dest, { type: 'sawtooth', f0: 560, f1: 160, dur: 0.085, gain: 0.16 * vol });
        this.tone(dest, { type: 'sine', f0: 110, f1: 55, dur: 0.09, gain: 0.12 * vol });
        break;
      case 'reaper':
        this.noise(dest, { dur: 0.05, gain: 0.12 * vol, type: 'bandpass', freq: 2400, q: 1.2 });
        this.tone(dest, { type: 'square', f0: 980, f1: 480, dur: 0.05, gain: 0.085 * vol });
        break;
      case 'shotgun':
        this.noise(dest, { dur: 0.28, gain: 0.5 * vol, type: 'lowpass', freq: 1400, freqEnd: 300 });
        this.tone(dest, { type: 'sine', f0: 150, f1: 40, dur: 0.24, gain: 0.38 * vol });
        this.noise(dest, { dur: 0.05, gain: 0.18 * vol, type: 'highpass', freq: 2600 });
        break;
      case 'railgun':
        this.tone(dest, { type: 'sawtooth', f0: 1800, f1: 120, dur: 0.4, gain: 0.3 * vol });
        this.noise(dest, { dur: 0.35, gain: 0.32 * vol, type: 'lowpass', freq: 4000, freqEnd: 600 });
        this.tone(dest, { type: 'sine', f0: 70, f1: 35, dur: 0.5, gain: 0.3 * vol });
        break;
      case 'railCharge':
        this.tone(dest, { type: 'triangle', f0: 220, f1: 1500, dur: 0.8, gain: 0.05 * vol, attack: 0.2 });
        this.noise(dest, { dur: 0.8, gain: 0.035 * vol, type: 'highpass', freq: 900 });
        break;
      case 'reload':
        this.noise(dest, { dur: 0.04, gain: 0.16 * vol, type: 'bandpass', freq: 1800, q: 2 });
        this.noise(dest, { dur: 0.04, gain: 0.15 * vol, type: 'bandpass', freq: 1300, q: 2, when: 0.28 });
        this.noise(dest, { dur: 0.05, gain: 0.2 * vol, type: 'bandpass', freq: 900, q: 2, when: 0.55 });
        this.tone(dest, { type: 'square', f0: 300, f1: 200, dur: 0.04, gain: 0.04 * vol, when: 0.8 });
        break;
      case 'empty':
        this.noise(dest, { dur: 0.03, gain: 0.12 * vol, type: 'bandpass', freq: 2200, q: 3 });
        break;
      case 'hit':
        this.tone(dest, { type: 'sine', f0: 1300, f1: 900, dur: 0.055, gain: 0.12 * vol });
        break;
      case 'headshot':
        this.tone(dest, { type: 'sine', f0: 1900, f1: 1400, dur: 0.07, gain: 0.14 * vol });
        this.tone(dest, { type: 'sine', f0: 2500, dur: 0.045, gain: 0.05 * vol, when: 0.01 });
        break;
      case 'kill':
        this.tone(dest, { type: 'sine', f0: 900, f1: 520, dur: 0.1, gain: 0.16 * vol });
        this.tone(dest, { type: 'sine', f0: 600, f1: 300, dur: 0.16, gain: 0.12 * vol, when: 0.08 });
        break;
      case 'backlash':
        this.tone(dest, { type: 'sawtooth', f0: 240, f1: 90, dur: 0.22, gain: 0.22 * vol });
        this.noise(dest, { dur: 0.24, gain: 0.2 * vol, type: 'highpass', freq: 1800, freqEnd: 500 });
        this.tone(dest, { type: 'sine', f0: 70, f1: 40, dur: 0.28, gain: 0.2 * vol });
        break;
      case 'hurt':
        this.tone(dest, { type: 'sine', f0: 90, f1: 50, dur: 0.16, gain: 0.3 * vol });
        this.noise(dest, { dur: 0.18, gain: 0.18 * vol, type: 'lowpass', freq: 600 });
        break;
      case 'elim':
        this.tone(dest, { type: 'sawtooth', f0: 600, f1: 60, dur: 0.55, gain: 0.3 * vol });
        this.noise(dest, { dur: 0.5, gain: 0.25 * vol, type: 'bandpass', freq: 1200, freqEnd: 200, q: 0.8 });
        this.tone(dest, { type: 'sine', f0: 55, dur: 0.5, gain: 0.3 * vol });
        break;
      case 'respawn':
        this.tone(dest, { type: 'sine', f0: 300, f1: 700, dur: 0.35, gain: 0.12 * vol, attack: 0.05 });
        this.tone(dest, { type: 'sine', f0: 450, f1: 1050, dur: 0.4, gain: 0.1 * vol, when: 0.1 });
        this.tone(dest, { type: 'triangle', f0: 1200, dur: 0.4, gain: 0.05 * vol, when: 0.2 });
        break;
      case 'paradox':
        this.tone(dest, { type: 'sawtooth', f0: 220, dur: 0.6, gain: 0.16 * vol, detune: -12 });
        this.tone(dest, { type: 'sawtooth', f0: 233, dur: 0.6, gain: 0.16 * vol, detune: 12 });
        this.noise(dest, { dur: 0.7, gain: 0.2 * vol, type: 'highpass', freq: 2500 });
        this.tone(dest, { type: 'sine', f0: 52, f1: 34, dur: 0.7, gain: 0.35 * vol });
        break;
      case 'beacon':
        [660, 880, 1320].forEach((f, i) =>
          this.tone(dest, { type: 'sine', f0: f, dur: 0.5, gain: 0.1 * vol, when: i * 0.07 }),
        );
        break;
      case 'scan':
        this.noise(dest, { dur: 0.65, gain: 0.16 * vol, type: 'bandpass', freq: 400, freqEnd: 3500, q: 2 });
        this.tone(dest, { type: 'sine', f0: 1600, f1: 600, dur: 0.45, gain: 0.08 * vol, when: 0.25 });
        break;
      case 'grenadeThrow':
        this.noise(dest, { dur: 0.22, gain: 0.1 * vol, type: 'bandpass', freq: 700, freqEnd: 2000, q: 1 });
        break;
      case 'explosion':
        this.noise(dest, { dur: 0.7, gain: 0.65 * vol, type: 'lowpass', freq: 900, freqEnd: 120 });
        this.tone(dest, { type: 'sine', f0: 65, f1: 28, dur: 0.65, gain: 0.5 * vol });
        this.noise(dest, { dur: 0.12, gain: 0.2 * vol, type: 'highpass', freq: 2200 });
        break;
      case 'explosionFar':
        this.noise(dest, { dur: 0.5, gain: 0.3 * vol, type: 'lowpass', freq: 400 });
        this.tone(dest, { type: 'sine', f0: 55, f1: 30, dur: 0.5, gain: 0.25 * vol });
        break;
      case 'step':
        this.stepParity = 1 - this.stepParity;
        this.noise(dest, {
          dur: 0.055,
          gain: 0.055 * vol,
          type: 'lowpass',
          freq: this.stepParity ? 420 : 520,
        });
        break;
      case 'switch':
        this.noise(dest, { dur: 0.035, gain: 0.12 * vol, type: 'bandpass', freq: 1500, q: 2 });
        this.noise(dest, { dur: 0.04, gain: 0.09 * vol, type: 'bandpass', freq: 900, q: 2, when: 0.06 });
        break;
      case 'uiHover':
        this.tone(dest, { type: 'sine', f0: 720, dur: 0.035, gain: 0.025 * vol });
        break;
      case 'uiClick':
        this.tone(dest, { type: 'sine', f0: 980, f1: 700, dur: 0.06, gain: 0.05 * vol });
        break;
      case 'commit':
        this.noise(dest, { dur: 0.4, gain: 0.12 * vol, type: 'bandpass', freq: 900, freqEnd: 4000 });
        this.tone(dest, { type: 'sine', f0: 500, f1: 1300, dur: 0.3, gain: 0.08 * vol });
        this.tone(dest, { type: 'sine', f0: 1500, dur: 0.25, gain: 0.04 * vol, when: 0.18 });
        break;
      case 'materialize':
        this.noise(dest, { dur: 0.5, gain: 0.07 * vol, type: 'highpass', freq: 1200, freqEnd: 3000 });
        this.tone(dest, { type: 'sine', f0: 160, f1: 720, dur: 0.5, gain: 0.05 * vol, attack: 0.15 });
        break;
      case 'victory':
        [523, 659, 784, 1046].forEach((f, i) =>
          this.tone(dest, { type: 'triangle', f0: f, dur: 0.8, gain: 0.1 * vol, when: i * 0.12 }),
        );
        break;
      case 'defeat':
        [392, 330, 262, 196].forEach((f, i) =>
          this.tone(dest, { type: 'triangle', f0: f, dur: 0.7, gain: 0.08 * vol, when: i * 0.14 }),
        );
        break;
      case 'jumpPad':
        this.tone(dest, { type: 'sine', f0: 200, f1: 900, dur: 0.35, gain: 0.12 * vol });
        this.noise(dest, { dur: 0.35, gain: 0.06 * vol, type: 'highpass', freq: 1500 });
        break;
      case 'hitWall':
        this.noise(dest, { dur: 0.03, gain: 0.05 * vol, type: 'bandpass', freq: 2200, q: 2 });
        break;
      default:
        break;
    }
  }

  playUi(name: 'uiClick' | 'uiHover'): void {
    if (!this.ctx) return;
    const dest = this.uiBus;
    if (name === 'uiClick') {
      this.tone(dest, { type: 'sine', f0: 980, f1: 700, dur: 0.06, gain: 0.05 });
    } else {
      this.tone(dest, { type: 'sine', f0: 720, dur: 0.035, gain: 0.025 });
    }
  }

  updateListener(camera: THREE.Camera): void {
    if (!this.ctx) return;
    const listener = this.ctx.listener;
    const pos = new THREE.Vector3();
    const dir = new THREE.Vector3();
    camera.getWorldPosition(pos);
    camera.getWorldDirection(dir);
    const t = this.ctx.currentTime;
    if (listener.positionX) {
      listener.positionX.setTargetAtTime(pos.x, t, 0.02);
      listener.positionY.setTargetAtTime(pos.y, t, 0.02);
      listener.positionZ.setTargetAtTime(pos.z, t, 0.02);
      listener.forwardX.setTargetAtTime(dir.x, t, 0.02);
      listener.forwardY.setTargetAtTime(dir.y, t, 0.02);
      listener.forwardZ.setTargetAtTime(dir.z, t, 0.02);
      listener.upX.setTargetAtTime(0, t, 0.02);
      listener.upY.setTargetAtTime(1, t, 0.02);
      listener.upZ.setTargetAtTime(0, t, 0.02);
    } else {
      const l = listener as AudioListener & {
        setPosition: (x: number, y: number, z: number) => void;
        setOrientation: (x: number, y: number, z: number, ux: number, uy: number, uz: number) => void;
      };
      l.setPosition(pos.x, pos.y, pos.z);
      l.setOrientation(dir.x, dir.y, dir.z, 0, 1, 0);
    }
    this.listenerReady = true;
  }

  get listenerActive(): boolean {
    return this.listenerReady;
  }

  // ---------------------------------------------------------------- ambient

  startAmbient(kind: AmbientKind): void {
    this.desiredAmbient = kind;
    if (!this.ctx) return;
    this.stopAmbientNodes();
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.5, t + 2);
    gain.connect(this.ambientBus);
    this.ambientNodes.push(gain);

    const baseFreq =
      kind === 'cryo'
        ? 68
        : kind === 'orbital'
          ? 52
          : kind === 'foundry'
            ? 44
            : kind === 'bazaar'
              ? 74
              : kind === 'hades'
                ? 36
                : kind === 'xeno'
                  ? 58
                  : kind === 'iron'
                    ? 48
                    : 60;
    const detune = kind === 'orbital' || kind === 'xeno' ? 7 : 3;

    for (let i = 0; i < 2; i++) {
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.value = baseFreq * (i === 0 ? 1 : 1.5);
      osc.detune.value = i === 0 ? -detune : detune;
      const og = ctx.createGain();
      og.gain.value = i === 0 ? 0.14 : 0.06;
      osc.connect(og);
      og.connect(gain);
      osc.start();
      this.ambientNodes.push(osc, og);
    }

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value =
        kind === 'cryo'
          ? 380
          : kind === 'orbital'
            ? 260
            : kind === 'bazaar'
              ? 520
              : kind === 'hades'
                ? 180
                : kind === 'xeno'
                  ? 440
                  : kind === 'iron'
                    ? 240
                    : 320;
      filter.Q.value = 0.5;
      const ng = ctx.createGain();
      ng.gain.value = kind === 'orbital' ? 0.1 : kind === 'bazaar' ? 0.12 : 0.075;
      src.connect(filter);
      filter.connect(ng);
      ng.connect(gain);
      src.start();
      this.ambientNodes.push(src, filter, ng);
    }

    // Occasional distant mechanical knocks in the industrial halls.
    if (kind === 'foundry' || kind === 'cryo' || kind === 'hades' || kind === 'iron') {
      const tick = () => {
        if (!this.ctx) return;
        const when = this.now() + Math.random() * 1.5;
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value =
          kind === 'foundry'
            ? 140 + Math.random() * 120
            : kind === 'hades'
              ? 90 + Math.random() * 70
              : kind === 'iron'
                ? 180 + Math.random() * 140
                : 520 + Math.random() * 300;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, when);
        g.gain.linearRampToValueAtTime(0.012 + Math.random() * 0.02, when + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, when + 0.5);
        osc.connect(g);
        g.connect(gain);
        osc.start(when);
        osc.stop(when + 0.6);
      };
      this.ambientTimer = window.setInterval(tick, 3800);
    }
  }

  private stopAmbientNodes(): void {
    if (this.ambientTimer !== null) {
      clearInterval(this.ambientTimer);
      this.ambientTimer = null;
    }
    for (const node of this.ambientNodes) {
      try {
        if ('stop' in node && typeof (node as AudioScheduledSourceNode).stop === 'function') {
          (node as AudioScheduledSourceNode).stop();
        }
        node.disconnect();
      } catch {
        /* already stopped */
      }
    }
    this.ambientNodes = [];
  }

  stopAmbient(): void {
    this.desiredAmbient = null;
    this.stopAmbientNodes();
  }

  // ------------------------------------------------------------------ music

  startMusic(): void {
    if (!this.ctx || this.musicStarted) return;
    this.musicStarted = true;
    const ctx = this.ctx;
    const padGain = ctx.createGain();
    padGain.gain.value = 0.12;
    padGain.connect(this.musicBus);
    const chords = [
      [110, 164.8, 220, 261.6],
      [87.3, 130.8, 174.6, 220],
      [98, 146.8, 196, 246.9],
      [82.4, 123.5, 164.8, 207.7],
    ];
    let chordIndex = 0;
    const playChord = () => {
      if (!this.ctx || !padGain) return;
      const t = this.now();
      const chord = chords[chordIndex % chords.length];
      chordIndex++;
      chord.forEach((f, i) => {
        const osc = ctx.createOscillator();
        osc.type = i % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.value = f * (i === 3 ? 2 : 1);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.035, t + 2.2);
        g.gain.linearRampToValueAtTime(0.0001, t + 7.5);
        osc.connect(g);
        g.connect(padGain);
        osc.start(t);
        osc.stop(t + 7.8);
      });
    };
    playChord();
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx) return;
      if (this.ctx.state !== 'running') return;
      playChord();
      // sparse distant arpeggio
      const seq = [523.25, 659.25, 783.99, 587.33];
      for (let i = 0; i < 4; i++) {
        if (Math.random() > 0.55) continue;
        this.tone(this.musicBus, {
          type: 'sine',
          f0: seq[(i + chordIndex) % seq.length],
          dur: 1.4,
          gain: 0.018,
          when: 1.6 + i * 1.4,
          attack: 0.08,
        });
      }
    }, 8000);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    this.musicStarted = false;
  }

  resume(): void {
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
    if (this.desiredAmbient && this.ambientNodes.length === 0) this.startAmbient(this.desiredAmbient);
  }

  get ready(): boolean {
    return !!this.ctx && this.ctx.state === 'running';
  }
}
