/**
 * Fully synthesised sound engine — no audio assets required.
 * All effects are generated with the Web Audio API so the game works offline
 * and loads instantly.
 */
export type SoundName =
  | "rifle"
  | "smg"
  | "shotgun"
  | "sniper"
  | "cannon"
  | "hit"
  | "hitmarker"
  | "kill"
  | "explosion"
  | "reload"
  | "empty"
  | "jump"
  | "land"
  | "step"
  | "hurt"
  | "death"
  | "respawn"
  | "uiClick"
  | "uiHover"
  | "uiConfirm"
  | "levelUp"
  | "countdown"
  | "wave";

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicNodes: AudioNode[] = [];
  enabled = true;
  masterVolume = 0.8;
  sfxVolume = 0.85;
  musicVolume = 0.35;

  init() {
    if (this.ctx) return;
    const Ctor: typeof AudioContext | undefined =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) {
      this.enabled = false;
      return;
    }
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.masterVolume;
    this.master.connect(this.ctx.destination);

    this.sfxBus = this.ctx.createGain();
    this.sfxBus.gain.value = this.sfxVolume;
    this.sfxBus.connect(this.master);

    this.musicBus = this.ctx.createGain();
    this.musicBus.gain.value = 0;
    this.musicBus.connect(this.master);

    const len = Math.floor(this.ctx.sampleRate * 1.2);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    this.noise = buf;
  }

  resume() {
    this.init();
    if (this.ctx && this.ctx.state === "suspended") void this.ctx.resume();
  }

  setVolumes(master: number, sfx: number, music: number) {
    this.masterVolume = master;
    this.sfxVolume = sfx;
    this.musicVolume = music;
    if (this.master) this.master.gain.value = master;
    if (this.sfxBus) this.sfxBus.gain.value = sfx;
  }

  private env(node: AudioNode, t0: number, attack: number, decay: number, peak: number) {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
    node.connect(g);
    return g;
  }

  private noiseBurst(
    t0: number,
    duration: number,
    peak: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    q = 1,
  ) {
    if (!this.ctx || !this.noise || !this.sfxBus) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freqStart, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + duration);
    src.connect(filter);
    const g = this.env(filter, t0, 0.004, duration, peak);
    g.connect(this.sfxBus);
    src.start(t0);
    src.stop(t0 + duration + 0.05);
  }

  private tone(
    t0: number,
    freq: number,
    endFreq: number,
    duration: number,
    peak: number,
    type: OscillatorType = "sine",
  ) {
    if (!this.ctx || !this.sfxBus) return;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
    const g = this.env(osc, t0, 0.003, duration, peak);
    g.connect(this.sfxBus);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  }

  play(name: SoundName, volume = 1) {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx || !this.sfxBus) return;
    if (this.ctx.state === "suspended") void this.ctx.resume();
    const t = this.ctx.currentTime + 0.001;
    const v = volume;

    switch (name) {
      case "rifle":
        this.noiseBurst(t, 0.12, 0.5 * v, "bandpass", 2400, 620, 0.9);
        this.tone(t, 220, 70, 0.1, 0.32 * v, "square");
        break;
      case "smg":
        this.noiseBurst(t, 0.08, 0.42 * v, "bandpass", 3200, 900, 1.1);
        this.tone(t, 340, 110, 0.07, 0.2 * v, "square");
        break;
      case "shotgun":
        this.noiseBurst(t, 0.3, 0.75 * v, "lowpass", 1800, 180, 0.7);
        this.tone(t, 150, 45, 0.22, 0.4 * v, "sawtooth");
        break;
      case "sniper":
        this.noiseBurst(t, 0.34, 0.85 * v, "bandpass", 4200, 260, 1.4);
        this.tone(t, 520, 60, 0.3, 0.3 * v, "sawtooth");
        break;
      case "cannon":
        this.noiseBurst(t, 0.42, 0.8 * v, "lowpass", 900, 90, 0.6);
        this.tone(t, 110, 38, 0.36, 0.42 * v, "square");
        break;
      case "hit":
        this.noiseBurst(t, 0.07, 0.28 * v, "bandpass", 1500, 700, 2);
        break;
      case "hitmarker":
        this.tone(t, 1500, 2400, 0.05, 0.16 * v, "triangle");
        break;
      case "kill":
        this.tone(t, 880, 1760, 0.1, 0.22 * v, "triangle");
        this.tone(t + 0.07, 1320, 2200, 0.16, 0.18 * v, "sine");
        break;
      case "explosion":
        this.noiseBurst(t, 0.8, 0.9 * v, "lowpass", 700, 60, 0.5);
        this.tone(t, 90, 30, 0.7, 0.5 * v, "sawtooth");
        break;
      case "reload":
        this.noiseBurst(t, 0.07, 0.22 * v, "highpass", 1800, 900, 1);
        this.noiseBurst(t + 0.22, 0.1, 0.26 * v, "highpass", 1200, 600, 1);
        break;
      case "empty":
        this.tone(t, 900, 400, 0.05, 0.14 * v, "square");
        break;
      case "jump":
        this.tone(t, 260, 520, 0.14, 0.16 * v, "sine");
        break;
      case "land":
        this.noiseBurst(t, 0.12, 0.28 * v, "lowpass", 420, 120, 0.8);
        break;
      case "step":
        this.noiseBurst(t, 0.06, 0.1 * v, "bandpass", 700 + Math.random() * 500, 250, 1.4);
        break;
      case "hurt":
        this.noiseBurst(t, 0.16, 0.4 * v, "bandpass", 700, 260, 1.2);
        this.tone(t, 180, 90, 0.16, 0.22 * v, "triangle");
        break;
      case "death":
        this.tone(t, 300, 60, 0.7, 0.3 * v, "sawtooth");
        this.noiseBurst(t, 0.5, 0.25 * v, "lowpass", 600, 80, 0.6);
        break;
      case "respawn":
        this.tone(t, 400, 1200, 0.32, 0.22 * v, "sine");
        this.noiseBurst(t + 0.05, 0.35, 0.2 * v, "bandpass", 1200, 3200, 1.2);
        break;
      case "uiClick":
        this.tone(t, 700, 900, 0.05, 0.16 * v, "triangle");
        break;
      case "uiHover":
        this.tone(t, 1200, 1300, 0.03, 0.06 * v, "sine");
        break;
      case "uiConfirm":
        this.tone(t, 520, 1040, 0.12, 0.2 * v, "triangle");
        this.tone(t + 0.08, 780, 1560, 0.16, 0.14 * v, "sine");
        break;
      case "levelUp":
        [523, 659, 784, 1046].forEach((f, i) => this.tone(t + i * 0.09, f, f * 1.5, 0.4, 0.2 * v, "triangle"));
        break;
      case "countdown":
        this.tone(t, 660, 660, 0.18, 0.26 * v, "square");
        break;
      case "wave":
        this.tone(t, 160, 320, 0.5, 0.3 * v, "sawtooth");
        this.noiseBurst(t, 0.5, 0.2 * v, "bandpass", 400, 1800, 1);
        break;
    }
  }

  /** Ambient evolving pad used on menus and in the arena. */
  startMusic(intensity: "menu" | "combat" = "menu") {
    this.init();
    if (!this.ctx || !this.musicBus) return;
    this.stopMusic();
    this.musicBus.gain.cancelScheduledValues(this.ctx.currentTime);
    this.musicBus.gain.setValueAtTime(0.0001, this.ctx.currentTime);
    this.musicBus.gain.linearRampToValueAtTime(this.musicVolume * 0.55, this.ctx.currentTime + 1.4);

    const scale = intensity === "combat" ? [55, 65.4, 82.4, 98, 110] : [49, 58.3, 73.4, 87.3];
    const pad = this.ctx.createOscillator();
    pad.type = "sawtooth";
    pad.frequency.value = scale[0];
    const padFilter = this.ctx.createBiquadFilter();
    padFilter.type = "lowpass";
    padFilter.frequency.value = 520;
    padFilter.Q.value = 3;
    const padGain = this.ctx.createGain();
    padGain.gain.value = 0.22;
    pad.connect(padFilter);
    padFilter.connect(padGain);
    padGain.connect(this.musicBus);
    pad.start();

    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.08;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 240;
    lfo.connect(lfoGain);
    lfoGain.connect(padFilter.frequency);
    lfo.start();
    this.musicNodes = [pad, lfo];

    this.musicStep = 0;
    const stepMs = intensity === "combat" ? 260 : 640;
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicBus) return;
      const t = this.ctx.currentTime;
      const note = scale[this.musicStep % scale.length] * (this.musicStep % 8 === 7 ? 2 : 1);
      const osc = this.ctx.createOscillator();
      osc.type = intensity === "combat" ? "triangle" : "sine";
      osc.frequency.value = note * 2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(intensity === "combat" ? 0.1 : 0.07, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (intensity === "combat" ? 0.28 : 0.9));
      osc.connect(g);
      g.connect(this.musicBus);
      osc.start(t);
      osc.stop(t + 1.1);
      this.musicStep += 1;
    }, stepMs);
  }

  stopMusic() {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    for (const node of this.musicNodes) {
      try {
        (node as OscillatorNode).stop();
      } catch {
        /* already stopped */
      }
    }
    this.musicNodes = [];
    if (this.ctx && this.musicBus) {
      this.musicBus.gain.cancelScheduledValues(this.ctx.currentTime);
      this.musicBus.gain.setValueAtTime(0.0001, this.ctx.currentTime);
    }
  }

  dispose() {
    this.stopMusic();
    if (this.ctx) void this.ctx.close();
    this.ctx = null;
  }
}

let singleton: AudioEngine | null = null;
export function getAudio(): AudioEngine {
  if (typeof window === "undefined") return new AudioEngine();
  if (!singleton) singleton = new AudioEngine();
  return singleton;
}
