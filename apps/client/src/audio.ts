/**
 * Procedural audio: every note and sound is synthesized with WebAudio at
 * runtime — no asset files. Music modes follow the match arc per docs/08
 * (cozy exploration → Final Five tension → the Angel's choir).
 */

type MusicMode = 'off' | 'explore' | 'final' | 'grace';

const PENTA = [440, 523.25, 587.33, 659.26, 783.99, 880, 1046.5]; // A min pentatonic, high
const CHORDS: Record<string, number[][]> = {
  // [root drone, pad voices...]
  explore: [
    [110, 220, 261.63, 329.63, 493.88], // Am(add9)
    [87.31, 174.61, 261.63, 329.63, 440], // Fmaj7
    [130.81, 261.63, 329.63, 392, 493.88], // Cmaj7
    [82.41, 164.81, 246.94, 329.63, 392], // Em7
  ],
  final: [
    [110, 220, 261.63, 311.13, 329.63], // Am + b9 shade
    [103.83, 207.65, 246.94, 311.13, 415.3], // Ab dim color
    [110, 220, 261.63, 329.63, 466.16], // Am + bb7
    [98, 196, 233.08, 293.66, 392], // Gm
  ],
};
const GRACE_CHORD = [110, 220, 277.18, 329.63, 440, 554.37, 659.26]; // A major, wide

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private sfxBus!: GainNode;
  private ambBus!: GainNode;
  private noiseBuf!: AudioBuffer;
  private muted = false;

  private mode: MusicMode = 'off';
  private beat = 0;
  private nextBeatAt = 0;
  private chordIdx = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private droneOsc: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;

  private riverGain: GainNode | null = null;
  private hum: { osc: OscillatorNode; gain: GainNode } | null = null;

  /** Must be called from a user gesture (the join click). */
  unlock(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext ?? (window as any).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;

    this.master = ctx.createGain();
    this.master.gain.value = 0.8;
    this.master.connect(ctx.destination);
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0.5;
    this.musicBus.connect(this.master);
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.9;
    this.sfxBus.connect(this.master);
    this.ambBus = ctx.createGain();
    this.ambBus.gain.value = 0.7;
    this.ambBus.connect(this.master);

    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    this.startAmbience();
    this.nextBeatAt = ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.pump(), 60);
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.8, this.ctx.currentTime, 0.05);
    return this.muted;
  }

  // ------------------------------------------------------------ music

  setMusic(mode: MusicMode): void {
    if (this.mode === mode) return;
    this.mode = mode;
    this.beat = 0;
    this.chordIdx = 0;
    if (this.ctx && mode === 'grace') this.choir(GRACE_CHORD, 0.05, 3.5);
  }

  private bpm(): number {
    return this.mode === 'final' ? 104 : 58;
  }

  private pump(): void {
    const ctx = this.ctx;
    if (!ctx || this.mode === 'off' || this.mode === 'grace') return;
    const spb = 60 / this.bpm();
    while (this.nextBeatAt < ctx.currentTime + 0.25) {
      if (this.nextBeatAt >= ctx.currentTime - 0.05) this.scheduleBeat(this.nextBeatAt);
      this.beat++;
      this.nextBeatAt += spb;
    }
  }

  private scheduleBeat(t: number): void {
    const chords = CHORDS[this.mode === 'final' ? 'final' : 'explore'];
    if (this.beat % 8 === 0) {
      const chord = chords[this.chordIdx % chords.length];
      this.chordIdx++;
      this.pad(chord.slice(1), t);
      this.drone(chord[0], t);
    }
    if (this.mode === 'explore') {
      // sparse plucked melody — the cozy layer
      if (Math.random() < 0.32) {
        this.pluck(PENTA[Math.floor(Math.random() * PENTA.length)], t + Math.random() * 0.2, 0.05);
      }
    } else {
      // final five: war drums + urgent arpeggio
      this.kick(t);
      if (this.beat % 2 === 1) this.kick(t + 0.5 * (60 / this.bpm()), 0.5);
      const chord = chords[(this.chordIdx + chords.length - 1) % chords.length];
      const note = chord[1 + (this.beat % (chord.length - 1))];
      this.pluck(note * 2, t, 0.04, 'sawtooth');
    }
  }

  private pad(freqs: number[], t: number): void {
    const ctx = this.ctx!;
    const spb = 60 / this.bpm();
    for (const f of freqs) {
      for (const det of [-4, 4]) {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = f;
        o.detune.value = det;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 900;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.028, t + spb * 1.5);
        g.gain.setValueAtTime(0.028, t + spb * 6);
        g.gain.linearRampToValueAtTime(0, t + spb * 8.5);
        o.connect(lp).connect(g).connect(this.musicBus);
        o.start(t);
        o.stop(t + spb * 9);
      }
    }
  }

  private drone(freq: number, t: number): void {
    const ctx = this.ctx!;
    if (!this.droneOsc) {
      this.droneOsc = ctx.createOscillator();
      this.droneOsc.type = 'sine';
      this.droneGain = ctx.createGain();
      this.droneGain.gain.value = 0;
      this.droneOsc.connect(this.droneGain).connect(this.musicBus);
      this.droneOsc.start();
    }
    this.droneOsc.frequency.setTargetAtTime(freq, t, 0.4);
    this.droneGain!.gain.setTargetAtTime(this.mode === 'final' ? 0.06 : 0.045, t, 0.5);
  }

  private pluck(freq: number, t: number, vol: number, type: OscillatorType = 'triangle'): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2400;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    o.connect(lp).connect(g).connect(this.musicBus);
    o.start(t);
    o.stop(t + 1);
  }

  private kick(t: number, vol = 1): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(130, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.22 * vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    o.connect(g).connect(this.musicBus);
    o.start(t);
    o.stop(t + 0.3);
  }

  private choir(freqs: number[], vol: number, secs: number): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    for (const f of freqs) {
      for (const det of [-7, 0, 7]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f;
        o.detune.value = det + (Math.random() - 0.5) * 6;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 650;
        bp.Q.value = 1.2;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(vol, t + 0.5);
        g.gain.setValueAtTime(vol, t + secs - 1.2);
        g.gain.linearRampToValueAtTime(0, t + secs);
        const vib = ctx.createOscillator();
        vib.frequency.value = 5.2;
        const vibGain = ctx.createGain();
        vibGain.gain.value = 4;
        vib.connect(vibGain).connect(o.detune);
        o.connect(bp).connect(g).connect(this.musicBus);
        o.start(t);
        o.stop(t + secs + 0.1);
        vib.start(t);
        vib.stop(t + secs + 0.1);
      }
    }
  }

  // ------------------------------------------------------------ ambience

  private startAmbience(): void {
    const ctx = this.ctx!;
    const mkLoop = (freq: number, gain: number): GainNode => {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = gain;
      src.connect(lp).connect(g).connect(this.ambBus);
      src.start();
      return g;
    };
    const wind = mkLoop(280, 0.018);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.01;
    lfo.connect(lfoGain).connect(wind.gain);
    lfo.start();
    this.riverGain = mkLoop(950, 0);
  }

  /** 0 = far from any water, 1 = standing on the bank. */
  setRiverProximity(v: number): void {
    if (this.ctx && this.riverGain) {
      this.riverGain.gain.setTargetAtTime(0.14 * Math.min(1, Math.max(0, v)), this.ctx.currentTime, 0.3);
    }
  }

  // ------------------------------------------------------------ SFX

  private noiseHit(secs: number, filterType: BiquadFilterType, f0: number, f1: number, vol: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const flt = ctx.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.setValueAtTime(f0, t);
    flt.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + secs);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + secs);
    src.connect(flt).connect(g).connect(this.sfxBus);
    src.start(t);
    src.stop(t + secs + 0.02);
  }

  private tone(freq: number, secs: number, vol: number, type: OscillatorType = 'sine', delay = 0, glideTo?: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + secs);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + secs);
    o.connect(g).connect(this.sfxBus);
    o.start(t);
    o.stop(t + secs + 0.02);
  }

  footstep(vol = 1): void {
    this.noiseHit(0.055, 'lowpass', 480 + Math.random() * 320, 220, 0.05 * vol);
  }

  swing(vol = 1): void {
    this.noiseHit(0.13, 'bandpass', 1900, 320, 0.1 * vol);
  }

  /** Greatsword sweep / hammer windup — slower, deeper air. */
  swingHeavy(vol = 1, hammer = false): void {
    this.noiseHit(hammer ? 0.4 : 0.24, 'bandpass', hammer ? 700 : 1100, 140, 0.14 * vol);
    if (hammer) this.tone(60, 0.3, 0.14 * vol, 'sine', 0.25, 38); // ground thud on the slam
  }

  /** The warrior's charge warcry — loud, hoarse, unmistakable. */
  warcry(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    for (const det of [-12, 0, 14]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(196, t);
      o.frequency.linearRampToValueAtTime(247, t + 0.12);
      o.frequency.exponentialRampToValueAtTime(110, t + 0.65);
      o.detune.value = det;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(900, t);
      bp.frequency.exponentialRampToValueAtTime(420, t + 0.6);
      bp.Q.value = 1.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
      o.connect(bp).connect(g).connect(this.sfxBus);
      o.start(t);
      o.stop(t + 0.75);
    }
    this.noiseHit(0.5, 'bandpass', 1100, 300, 0.08); // breath/growl
  }

  /** War Cry: the AOE shout — warcry plus a thunderclap and sub boom. */
  shout(): void {
    this.warcry();
    this.noiseHit(0.6, 'lowpass', 300, 70, 0.35);
    this.tone(55, 0.5, 0.25, 'sine', 0.02, 36);
    this.tone(110, 0.35, 0.12, 'square', 0.04, 70);
  }

  chargeImpact(): void {
    this.tone(120, 0.25, 0.3, 'sine', 0, 50);
    this.noiseHit(0.2, 'lowpass', 900, 150, 0.25);
    this.noiseHit(0.08, 'highpass', 2400, 3200, 0.12);
  }

  chargeMiss(): void {
    this.noiseHit(0.3, 'lowpass', 500, 90, 0.28); // slam into terrain
    [880, 1108.7, 1318.5].forEach((f, i) => this.tone(f, 0.5, 0.04, 'sine', 0.15 + i * 0.12)); // dizzy stars
  }

  harpoonThrow(): void {
    this.noiseHit(0.22, 'bandpass', 2400, 500, 0.12); // whoosh
    for (let i = 0; i < 4; i++) this.tone(2200 - i * 300, 0.04, 0.04, 'square', 0.05 + i * 0.06); // chain rattle
  }

  hookHit(): void {
    this.tone(140, 0.12, 0.2, 'sine', 0, 80); // thunk
    this.noiseHit(0.06, 'highpass', 1800, 2600, 0.1);
    this.tone(330, 0.4, 0.06, 'sawtooth', 0.1, 290); // line going taut
  }

  respawnFx(): void {
    [261.63, 392, 523.25].forEach((f, i) => this.tone(f, 0.6, 0.08, 'triangle', i * 0.1));
    this.noiseHit(0.5, 'highpass', 3800, 5200, 0.04);
  }

  stoneSlide(): void {
    this.noiseHit(0.55, 'lowpass', 240, 90, 0.16); // grinding stone
    this.tone(70, 0.5, 0.08, 'sawtooth', 0, 55);
  }

  wallCrumble(): void {
    this.noiseHit(0.7, 'lowpass', 600, 120, 0.32);
    for (let i = 0; i < 5; i++) this.noiseHit(0.12, 'lowpass', 900, 300, 0.1); // tumbling rocks
    this.tone(60, 0.4, 0.2, 'sine', 0, 40);
  }

  deny(): void {
    this.tone(160, 0.08, 0.08, 'square');
    this.tone(120, 0.1, 0.08, 'square', 0.07);
  }

  cloakOn(): void {
    this.noiseHit(0.35, 'bandpass', 2200, 400, 0.06); // a soft fold of shadow
    this.tone(520, 0.3, 0.05, 'sine', 0, 260);
  }

  smokePop(): void {
    this.tone(90, 0.1, 0.18, 'sine', 0, 60); // pop
    this.noiseHit(0.8, 'lowpass', 1400, 300, 0.12); // hisss
  }

  vanishFx(): void {
    this.cloakOn();
    this.tone(440, 0.7, 0.06, 'sine', 0.1, 110); // a ghostly fall
    this.tone(554, 0.7, 0.04, 'sine', 0.15, 139);
  }

  pouchLighter(): void {
    this.tone(620, 0.2, 0.1, 'triangle', 0, 520);
    this.tone(420, 0.35, 0.1, 'triangle', 0.18, 300); // sinking realization
  }

  drink(): void {
    this.tone(420, 0.07, 0.08, 'sine', 0, 280);
    this.tone(320, 0.07, 0.08, 'sine', 0.09, 200);
    this.tone(240, 0.12, 0.09, 'sine', 0.18, 130); // glug glug
  }

  learned(): void {
    [523.25, 659.26, 783.99, 1046.5, 1318.5, 1568].forEach((f, i) => this.tone(f, 1.0, 0.08, 'triangle', i * 0.09));
    this.choir([261.63, 329.63, 392, 523.25], 0.04, 2.2);
  }

  gbCast(): void {
    this.warcry();
    this.noiseHit(1.2, 'lowpass', 160, 50, 0.4); // the ground splits
    this.tone(48, 0.9, 0.25, 'sine', 0.1, 30);
    for (let i = 0; i < 5; i++) this.noiseHit(0.1, 'highpass', 1400, 2200, 0.06); // cracking stone
  }

  gbEmerge(): void {
    this.noiseHit(0.5, 'lowpass', 500, 110, 0.3);
    this.tone(90, 0.25, 0.2, 'sine', 0, 55);
  }

  equip(): void {
    this.noiseHit(0.06, 'highpass', 2600, 3600, 0.09);
    this.tone(220, 0.16, 0.12, 'triangle', 0.02, 140); // metallic clank
    this.tone(440, 0.1, 0.06, 'triangle', 0.05);
  }

  hit(vol = 1): void {
    this.tone(170, 0.11, 0.16 * vol, 'sine', 0, 95);
    this.noiseHit(0.05, 'highpass', 1800, 2400, 0.07 * vol);
  }

  myHit(): void {
    this.hit(1.2);
    this.tone(72, 0.3, 0.2, 'sine', 0, 48);
  }

  chime(band: string): void {
    const notes: Record<string, number[]> = {
      trinket: [880],
      relic: [659.26, 987.77],
      artifact: [587.33, 880, 1174.66],
      crown: [523.25, 659.26, 783.99, 1046.5, 1318.5],
    };
    (notes[band] ?? notes.trinket).forEach((f, i) => this.tone(f, 0.8, 0.1, 'triangle', i * 0.08));
    if (band === 'crown' || band === 'artifact') this.noiseHit(0.7, 'highpass', 5200, 7000, 0.04);
  }

  chestOpen(): void {
    this.tone(85, 0.3, 0.07, 'sawtooth', 0, 58);
    this.tone(120, 0.1, 0.1, 'sine', 0.22);
  }

  humStart(): void {
    const ctx = this.ctx;
    if (!ctx || this.hum) return;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 68;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(0.07, ctx.currentTime, 0.3);
    osc.connect(lp).connect(gain).connect(this.sfxBus);
    osc.start();
    this.hum = { osc, gain };
  }

  humProgress(pct: number): void {
    if (this.ctx && this.hum) {
      this.hum.osc.frequency.setTargetAtTime(68 + pct * 90, this.ctx.currentTime, 0.1);
    }
  }

  humStop(): void {
    const ctx = this.ctx;
    if (!ctx || !this.hum) return;
    this.hum.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
    this.hum.osc.stop(ctx.currentTime + 0.5);
    this.hum = null;
  }

  extracted(me: boolean): void {
    const v = me ? 0.12 : 0.05;
    [392, 523.25, 659.26, 783.99, 1046.5].forEach((f, i) => this.tone(f, 0.9, v, 'triangle', i * 0.07));
    if (me) this.noiseHit(1.0, 'highpass', 4800, 6800, 0.05);
  }

  bell(vol = 1, delay = 0): void {
    this.tone(330, 1.8, 0.16 * vol, 'sine', delay);
    this.tone(660, 1.2, 0.08 * vol, 'sine', delay);
    this.tone(964, 0.7, 0.04 * vol, 'sine', delay);
  }

  twoMinBell(): void {
    this.bell(1, 0);
    this.bell(0.8, 0.9);
  }

  gatesOpen(): void {
    this.noiseHit(0.9, 'bandpass', 300, 2400, 0.1);
    this.bell(1.1, 0.15);
    this.bell(0.9, 1.05);
  }

  thunder(): void {
    this.noiseHit(1.5, 'lowpass', 180, 60, 0.5);
    this.noiseHit(0.25, 'lowpass', 800, 200, 0.3);
  }

  angel(granted: boolean): void {
    this.thunder();
    if (granted) {
      this.choir(GRACE_CHORD, 0.055, 3.2);
    } else {
      this.tone(110, 2.2, 0.12, 'sine', 0.3, 82);
      this.tone(116.5, 2.2, 0.1, 'sine', 0.3, 87); // grinding minor second
    }
  }

  death(me: boolean): void {
    const v = me ? 0.18 : 0.08;
    this.tone(220, 1.0, v, 'sawtooth', 0, 138);
    this.tone(233.08, 1.0, v * 0.8, 'sawtooth', 0, 146);
    if (me) this.noiseHit(0.8, 'lowpass', 400, 80, 0.2);
  }

  reveal(mult: number): void {
    this.noiseHit(1.1, 'bandpass', 200, 3000, 0.09);
    const big = mult >= 50;
    [261.63, 329.63, 392, big ? 523.25 : 392].forEach((f, i) => this.tone(f, 1.1, 0.1, 'triangle', 1.1 + i * 0.09));
    if (big) this.choir([261.63, 329.63, 392, 523.25, 659.26], 0.05, 2.6);
  }

  uiClick(): void {
    this.tone(660, 0.05, 0.06, 'triangle');
  }
}

export const audio = new AudioEngine();
