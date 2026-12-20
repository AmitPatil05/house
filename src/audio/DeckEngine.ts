import { parseId3Metadata } from './id3Parser';

export type DeckId = 'A' | 'B';
export type StarterLoopType = 'deep-analog' | 'french-filter';
export type EqBand = 'low' | 'mid' | 'high';
export type LoopBeatLength = 0.5 | 1 | 2 | 4 | 8 | 16;

export const LOOP_BEAT_OPTIONS: LoopBeatLength[] = [0.5, 1, 2, 4, 8, 16];

export interface DeckSnapshot {
  id: DeckId;
  hasTrack: boolean;
  isLoading: boolean;
  isPlaying: boolean;
  isLooping: boolean;
  activeLoopBeats: LoopBeatLength | null;
  loopStart: number;
  loopEnd: number;
  title: string;
  artist: string;
  artworkUrl: string | null;
  baseBpm: number;
  bpm: number; // alias of baseBpm for backwards compatibility
  currentBpm: number;
  duration: number;
  playbackRate: number;
  nudgeDelta: number;
  channelVolume: number; // 0..1
  eq: { low: number; mid: number; high: number };
  kills: { low: boolean; mid: boolean; high: boolean };
  filter: number; // -1 (LPF) .. 0 (bypass) .. +1 (HPF)
  echoEnabled: boolean;
  echoWet: number; // 0..1
  cuePoint: number;
  hotCues: Array<number | null>;
  peaks: number[];
}

const PEAK_COUNT = 200;
const KILL_DB = -48;
const MIN_RATE = 0.84;
const MAX_RATE = 1.16;

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function computeWaveformPeaks(buffer: AudioBuffer, bucketCount = PEAK_COUNT): number[] {
  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
  const totalSamples = ch0.length;
  const blockSize = Math.max(1, Math.floor(totalSamples / bucketCount));
  const rawPeaks: number[] = new Array(bucketCount);
  let maxPeak = 0.001;

  for (let i = 0; i < bucketCount; i++) {
    const start = i * blockSize;
    const end = Math.min(totalSamples, start + blockSize);
    const step = Math.max(1, Math.floor((end - start) / 128));
    let peak = 0;

    for (let s = start; s < end; s += step) {
      const sample = ch1 ? (Math.abs(ch0[s]) + Math.abs(ch1[s])) * 0.5 : Math.abs(ch0[s]);
      if (sample > peak) peak = sample;
    }

    rawPeaks[i] = peak;
    if (peak > maxPeak) maxPeak = peak;
  }

  return rawPeaks.map((p) => clamp(p / maxPeak, 0.04, 1));
}

/**
 * Lightweight energy-onset autocorrelation BPM estimator (96–144 BPM window).
 */
function estimateBpm(buffer: AudioBuffer): number {
  try {
    const sampleRate = buffer.sampleRate;
    const data = buffer.getChannelData(0);
    const maxSamples = Math.min(data.length, sampleRate * 30);
    const hop = Math.floor(sampleRate * 0.02);
    const envLen = Math.floor(maxSamples / hop);

    if (envLen < 120) return 124;

    const env = new Float32Array(envLen);
    for (let i = 0; i < envLen; i++) {
      let sum = 0;
      const base = i * hop;
      for (let j = 0; j < hop; j += 8) {
        const s = data[base + j];
        sum += s * s;
      }
      env[i] = Math.sqrt(sum);
    }

    const onset = new Float32Array(envLen);
    for (let i = 1; i < envLen; i++) {
      const diff = env[i] - env[i - 1];
      onset[i] = diff > 0 ? diff : 0;
    }

    const envRate = sampleRate / hop;
    const minLag = Math.floor((60 / 144) * envRate);
    const maxLag = Math.ceil((60 / 96) * envRate);

    let bestLag = Math.round((60 / 124) * envRate);
    let bestScore = -1;

    for (let lag = minLag; lag <= maxLag; lag++) {
      let score = 0;
      for (let i = 0; i < envLen - lag; i++) {
        score += onset[i] * onset[i + lag];
      }
      const candidateBpm = (60 * envRate) / lag;
      const housePrior = 1 - Math.abs(candidateBpm - 124) * 0.0025;
      const weighted = score * Math.max(0.85, housePrior);
      if (weighted > bestScore) {
        bestScore = weighted;
        bestLag = lag;
      }
    }

    const estimated = Math.round((60 * envRate) / bestLag);
    return clamp(estimated, 96, 144);
  } catch {
    return 124;
  }
}

async function renderStarterLoopBuffer(
  sampleRate: number,
  type: StarterLoopType
): Promise<AudioBuffer> {
  const bpm = 124;
  const beatSec = 60 / bpm;
  const totalBeats = 16; // 4 bars seamless house loop
  const totalSec = totalBeats * beatSec;
  const frameCount = Math.ceil(totalSec * sampleRate);

  const offline = new OfflineAudioContext(2, frameCount, sampleRate);
  const master = offline.createGain();
  master.gain.setValueAtTime(0.86, 0);
  master.connect(offline.destination);

  const noiseLen = Math.floor(sampleRate * 0.25);
  const noiseBuf = offline.createBuffer(1, noiseLen, sampleRate);
  const noiseData = noiseBuf.getChannelData(0);
  for (let i = 0; i < noiseLen; i++) {
    noiseData[i] = Math.random() * 2 - 1;
  }

  const kick = (t: number, startF: number, endF: number, level: number) => {
    const osc = offline.createOscillator();
    const g = offline.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startF, t);
    osc.frequency.exponentialRampToValueAtTime(endF, t + 0.13);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
    osc.connect(g);
    g.connect(master);
    osc.start(t);
    osc.stop(t + 0.38);
  };

  const hat = (t: number, level: number, dur: number, cutoff = 7600) => {
    const src = offline.createBufferSource();
    src.buffer = noiseBuf;
    const hp = offline.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(cutoff, t);
    const g = offline.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(hp);
    hp.connect(g);
    g.connect(master);
    src.start(t);
    src.stop(t + dur + 0.02);
  };

  const clap = (t: number, level: number) => {
    const src = offline.createBufferSource();
    src.buffer = noiseBuf;
    const bp = offline.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1750, t);
    bp.Q.setValueAtTime(1.1, t);
    const g = offline.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    src.connect(bp);
    bp.connect(g);
    g.connect(master);
    src.start(t);
    src.stop(t + 0.17);
  };

  if (type === 'deep-analog') {
    const chords = [
      [174.61, 207.65, 261.63, 311.13, 392.0], // Fm9
      [155.56, 196.0, 233.08, 293.66],          // Ebmaj7
      [138.59, 174.61, 207.65, 261.63, 311.13], // Dbmaj9
      [130.81, 155.56, 196.0, 233.08],          // Cm7
    ];

    for (let beat = 0; beat < totalBeats; beat++) {
      const t = beat * beatSec;
      kick(t, 122, 44, 0.65);
      hat(t + beatSec * 0.5, 0.09, 0.085, 7200);
      hat(t + beatSec * 0.25, 0.025, 0.03, 9800);
      if (beat % 2 === 1) clap(t, 0.11);

      const bassRoot = chords[Math.floor(beat / 4)][0] * 0.25;
      const bassFreq = bassRoot < 40 ? bassRoot * 2 : bassRoot;
      const subTimes = [0.5, 0.75].filter((o) => o === 0.5 || beat % 4 === 3);
      for (const off of subTimes) {
        const bt = t + off * beatSec;
        const osc = offline.createOscillator();
        const lp = offline.createBiquadFilter();
        const g = offline.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(off === 0.75 ? bassFreq * 1.189 : bassFreq, bt);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(220, bt);
        g.gain.setValueAtTime(0.0001, bt);
        g.gain.linearRampToValueAtTime(0.32, bt + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, bt + 0.28);
        osc.connect(lp);
        lp.connect(g);
        g.connect(master);
        osc.start(bt);
        osc.stop(bt + 0.32);
      }
    }

    for (let bar = 0; bar < 4; bar++) {
      const stabs = [0, 1.5, 2.75];
      for (const sb of stabs) {
        const t0 = (bar * 4 + sb) * beatSec;
        const dur = sb === 0 ? 1.1 : 0.45;
        const lp = offline.createBiquadFilter();
        const g = offline.createGain();
        lp.type = 'lowpass';
        lp.Q.setValueAtTime(2.0, t0);
        lp.frequency.setValueAtTime(1100, t0);
        lp.frequency.exponentialRampToValueAtTime(340, t0 + dur);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.14, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        lp.connect(g);
        g.connect(master);

        for (const freq of chords[bar]) {
          const osc = offline.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(freq, t0);
          osc.connect(lp);
          osc.start(t0);
          osc.stop(t0 + dur + 0.04);
        }
      }
    }
  } else {
    const chords = [
      [196.0, 246.94, 293.66, 369.99],  // Gmaj7
      [164.81, 196.0, 246.94, 293.66],  // Em7
      [146.83, 185.0, 220.0, 277.18],   // Dmaj7
      [174.61, 220.0, 261.63, 329.63],  // Fmaj7 lift
    ];

    for (let beat = 0; beat < totalBeats; beat++) {
      const t = beat * beatSec;
      kick(t, 140, 47, 0.68);
      hat(t + beatSec * 0.5, 0.11, 0.075, 8400);
      if (beat % 2 === 1) clap(t, 0.16);

      const root = chords[Math.floor(beat / 4)][0] * 0.5;
      const bOsc = offline.createOscillator();
      const bLp = offline.createBiquadFilter();
      const bG = offline.createGain();
      bOsc.type = 'sawtooth';
      bOsc.frequency.setValueAtTime(beat % 2 === 0 ? root : root * 2, t + beatSec * 0.5);
      bLp.type = 'lowpass';
      bLp.frequency.setValueAtTime(520, t + beatSec * 0.5);
      bG.gain.setValueAtTime(0.0001, t + beatSec * 0.5);
      bG.gain.linearRampToValueAtTime(0.24, t + beatSec * 0.5 + 0.012);
      bG.gain.exponentialRampToValueAtTime(0.0001, t + beatSec * 0.96);
      bOsc.connect(bLp);
      bLp.connect(bG);
      bG.connect(master);
      bOsc.start(t + beatSec * 0.5);
      bOsc.stop(t + beatSec);
    }

    for (let bar = 0; bar < 4; bar++) {
      const t0 = bar * 4 * beatSec;
      const lp = offline.createBiquadFilter();
      const g = offline.createGain();
      lp.type = 'lowpass';
      lp.Q.setValueAtTime(3.6, t0);
      lp.frequency.setValueAtTime(bar % 2 === 0 ? 380 : 2100, t0);
      lp.frequency.exponentialRampToValueAtTime(bar % 2 === 0 ? 2300 : 480, t0 + 3.9 * beatSec);

      g.gain.setValueAtTime(0.01, t0);
      for (let b = 0; b < 4; b++) {
        const bt = t0 + b * beatSec;
        g.gain.setValueAtTime(0.02, bt);
        g.gain.linearRampToValueAtTime(0.18, bt + beatSec * 0.34);
        g.gain.linearRampToValueAtTime(0.12, bt + beatSec * 0.96);
      }

      lp.connect(g);
      g.connect(master);

      for (const freq of chords[bar]) {
        const osc = offline.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, t0);
        osc.connect(lp);
        osc.start(t0);
        osc.stop(t0 + 4 * beatSec);
      }
    }
  }

  return offline.startRendering();
}

export class DeckEngine {
  public readonly id: DeckId;

  private ctx: AudioContext | null = null;
  private lowEQ: BiquadFilterNode | null = null;
  private midEQ: BiquadFilterNode | null = null;
  private highEQ: BiquadFilterNode | null = null;
  private sweepFilter: BiquadFilterNode | null = null;
  private channelGainNode: GainNode | null = null;
  private deckSumGain: GainNode | null = null;
  private echoSendGain: GainNode | null = null;
  private echoDelayL: DelayNode | null = null;
  private echoDelayR: DelayNode | null = null;
  private echoFeedbackGain: GainNode | null = null;
  private echoWetGain: GainNode | null = null;
  private deckAnalyser: AnalyserNode | null = null;
  private sourceNode: AudioBufferSourceNode | null = null;
  private meterBuffer = new Uint8Array(new ArrayBuffer(128));

  private buffer: AudioBuffer | null = null;
  private isPlaying = false;
  private isLoading = false;
  private isLooping = false;
  private activeLoopBeats: LoopBeatLength | null = null;
  private loopStart = 0;
  private loopEnd = 0;
  private title = '';
  private artist = '';
  private artworkUrl: string | null = null;
  private baseBpm = 124;
  private playbackRate = 1;
  private nudgeDelta = 0;
  private channelVolume = 0.9;
  private eq = { low: 0, mid: 0, high: 0 };
  private kills = { low: false, mid: false, high: false };
  private filterValue = 0;
  private echoEnabled = false;
  private echoWet = 0.45;
  private cuePoint = 0;
  private hotCues: Array<number | null> = [null, null, null, null];
  private peaks: number[] = [];

  private anchorContextTime = 0;
  private anchorTrackOffset = 0;

  private listeners = new Set<(snapshot: DeckSnapshot) => void>();

  constructor(id: DeckId) {
    this.id = id;
  }

  public connect(ctx: AudioContext, destination: AudioNode): void {
    if (this.ctx === ctx && this.channelGainNode) return;

    this.ctx = ctx;

    const lowEQ = ctx.createBiquadFilter();
    lowEQ.type = 'lowshelf';
    lowEQ.frequency.setValueAtTime(250, ctx.currentTime);

    const midEQ = ctx.createBiquadFilter();
    midEQ.type = 'peaking';
    midEQ.frequency.setValueAtTime(1000, ctx.currentTime);
    midEQ.Q.setValueAtTime(1.0, ctx.currentTime);

    const highEQ = ctx.createBiquadFilter();
    highEQ.type = 'highshelf';
    highEQ.frequency.setValueAtTime(3500, ctx.currentTime);

    const sweepFilter = ctx.createBiquadFilter();
    sweepFilter.type = 'lowpass';
    sweepFilter.frequency.setValueAtTime(22000, ctx.currentTime);
    sweepFilter.Q.setValueAtTime(0.0001, ctx.currentTime);

    const channelGainNode = ctx.createGain();
    channelGainNode.gain.setValueAtTime(this.channelVolume, ctx.currentTime);

    const deckSumGain = ctx.createGain();
    deckSumGain.gain.setValueAtTime(1, ctx.currentTime);

    // Tempo-synced 3/4-beat Stereo Ping-Pong Echo FX (post-fader so Echo Out rings cleanly!)
    const echoSendGain = ctx.createGain();
    echoSendGain.gain.setValueAtTime(0, ctx.currentTime);

    const echoDelayL = ctx.createDelay(2.0);
    const echoDelayR = ctx.createDelay(2.0);
    const echoTone = ctx.createBiquadFilter();
    echoTone.type = 'lowpass';
    echoTone.frequency.setValueAtTime(3600, ctx.currentTime);

    const echoFeedbackGain = ctx.createGain();
    echoFeedbackGain.gain.setValueAtTime(0.48, ctx.currentTime);

    const panL = ctx.createStereoPanner();
    panL.pan.setValueAtTime(-0.55, ctx.currentTime);
    const panR = ctx.createStereoPanner();
    panR.pan.setValueAtTime(0.55, ctx.currentTime);

    const echoWetGain = ctx.createGain();
    echoWetGain.gain.setValueAtTime(this.echoWet, ctx.currentTime);

    const deckAnalyser = ctx.createAnalyser();
    deckAnalyser.fftSize = 256;
    deckAnalyser.smoothingTimeConstant = 0.72;
    this.meterBuffer = new Uint8Array(new ArrayBuffer(deckAnalyser.frequencyBinCount));

    // Dry chain
    lowEQ.connect(midEQ);
    midEQ.connect(highEQ);
    highEQ.connect(sweepFilter);
    sweepFilter.connect(channelGainNode);
    channelGainNode.connect(deckSumGain);

    // Post-fader ping-pong echo branch
    channelGainNode.connect(echoSendGain);
    echoSendGain.connect(echoDelayL);
    echoDelayL.connect(echoTone);
    echoTone.connect(echoDelayR);
    echoDelayR.connect(echoFeedbackGain);
    echoFeedbackGain.connect(echoDelayL);

    echoTone.connect(panL);
    echoDelayR.connect(panR);
    panL.connect(echoWetGain);
    panR.connect(echoWetGain);
    echoWetGain.connect(deckSumGain);

    // Sum -> Per-deck Analyser -> Master crossfader input
    deckSumGain.connect(deckAnalyser);
    deckAnalyser.connect(destination);

    this.lowEQ = lowEQ;
    this.midEQ = midEQ;
    this.highEQ = highEQ;
    this.sweepFilter = sweepFilter;
    this.channelGainNode = channelGainNode;
    this.deckSumGain = deckSumGain;
    this.echoSendGain = echoSendGain;
    this.echoDelayL = echoDelayL;
    this.echoDelayR = echoDelayR;
    this.echoFeedbackGain = echoFeedbackGain;
    this.echoWetGain = echoWetGain;
    this.deckAnalyser = deckAnalyser;

    this.applyEQ('low');
    this.applyEQ('mid');
    this.applyEQ('high');
    this.applyFilter(this.filterValue);
    this.applyEchoParams();
  }

  public getEffectivePlaybackRate(): number {
    return clamp(this.playbackRate + this.nudgeDelta, 0.78, 1.24);
  }

  public getDeckLevel(): number {
    if (!this.deckAnalyser || !this.deckSumGain) return 0;
    this.deckAnalyser.getByteTimeDomainData(this.meterBuffer);
    let peak = 0;
    for (let i = 0; i < this.meterBuffer.length; i++) {
      const sample = Math.abs((this.meterBuffer[i] - 128) / 128);
      if (sample > peak) peak = sample;
    }
    return clamp(peak * 1.45, 0, 1);
  }

  public subscribe(listener: (snapshot: DeckSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
  }

  public getSnapshot(): DeckSnapshot {
    const effectiveRate = this.getEffectivePlaybackRate();
    return {
      id: this.id,
      hasTrack: this.buffer !== null,
      isLoading: this.isLoading,
      isPlaying: this.isPlaying,
      isLooping: this.isLooping,
      activeLoopBeats: this.activeLoopBeats,
      loopStart: this.loopStart,
      loopEnd: this.loopEnd,
      title: this.title,
      artist: this.artist,
      artworkUrl: this.artworkUrl,
      baseBpm: this.baseBpm,
      bpm: this.baseBpm,
      currentBpm: this.baseBpm * effectiveRate,
      duration: this.buffer?.duration ?? 0,
      playbackRate: this.playbackRate,
      nudgeDelta: this.nudgeDelta,
      channelVolume: this.channelVolume,
      eq: { ...this.eq },
      kills: { ...this.kills },
      filter: this.filterValue,
      echoEnabled: this.echoEnabled,
      echoWet: this.echoWet,
      cuePoint: this.cuePoint,
      hotCues: [...this.hotCues],
      peaks: this.peaks,
    };
  }

  public getCurrentTime(): number {
    if (!this.buffer) return 0;
    const duration = this.buffer.duration;
    if (duration <= 0) return 0;

    if (!this.isPlaying || !this.ctx) {
      return clamp(this.anchorTrackOffset, 0, duration);
    }

    const elapsed =
      (this.ctx.currentTime - this.anchorContextTime) * this.getEffectivePlaybackRate();
    const raw = this.anchorTrackOffset + elapsed;

    if (this.activeLoopBeats !== null && this.loopEnd > this.loopStart + 0.02) {
      const span = this.loopEnd - this.loopStart;
      if (raw >= this.loopStart) {
        return this.loopStart + (((raw - this.loopStart) % span) + span) % span;
      }
    }

    if (this.isLooping) {
      return ((raw % duration) + duration) % duration;
    }
    return clamp(raw, 0, duration);
  }

  private stopSourceNode(): void {
    if (this.sourceNode) {
      this.sourceNode.onended = null;
      try {
        this.sourceNode.stop();
      } catch {
        // Already stopped
      }
      try {
        this.sourceNode.disconnect();
      } catch {
        // Already disconnected
      }
      this.sourceNode = null;
    }
  }

  private startSourceAt(offset: number): void {
    if (!this.ctx || !this.buffer || !this.lowEQ) return;

    this.stopSourceNode();

    const duration = this.buffer.duration;
    const safeOffset = clamp(offset, 0, Math.max(0, duration - 0.01));

    const source = this.ctx.createBufferSource();
    source.buffer = this.buffer;
    source.playbackRate.setValueAtTime(this.getEffectivePlaybackRate(), this.ctx.currentTime);

    if (this.activeLoopBeats !== null && this.loopEnd > this.loopStart + 0.02) {
      source.loop = true;
      source.loopStart = this.loopStart;
      source.loopEnd = this.loopEnd;
    } else {
      source.loop = this.isLooping;
      source.loopStart = 0;
      source.loopEnd = duration;
    }

    source.connect(this.lowEQ);

    this.anchorTrackOffset = safeOffset;
    this.anchorContextTime = this.ctx.currentTime;
    this.sourceNode = source;
    this.isPlaying = true;

    source.onended = () => {
      if (this.sourceNode === source && !this.isLooping && this.activeLoopBeats === null) {
        this.isPlaying = false;
        this.anchorTrackOffset = 0;
        this.sourceNode = null;
        this.emit();
      }
    };

    source.start(0, safeOffset);
    this.emit();
  }

  private revokePreviousArtwork(): void {
    if (this.artworkUrl && this.artworkUrl.startsWith('blob:')) {
      URL.revokeObjectURL(this.artworkUrl);
    }
  }

  public async loadFile(file: File): Promise<void> {
    if (!this.ctx) {
      throw new Error('AudioContext not connected to DeckEngine.');
    }

    this.isLoading = true;
    this.emit();

    try {
      const arrayBuffer = await file.arrayBuffer();
      const metadata = parseId3Metadata(arrayBuffer, file.name);
      const decoded = await this.ctx.decodeAudioData(arrayBuffer.slice(0));

      this.stopSourceNode();
      this.revokePreviousArtwork();

      this.buffer = decoded;
      this.isPlaying = false;
      this.isLooping = false;
      this.activeLoopBeats = null;
      this.loopStart = 0;
      this.loopEnd = decoded.duration;
      this.title = metadata.title;
      this.artist = metadata.artist;
      this.artworkUrl = metadata.artworkUrl;
      this.baseBpm = estimateBpm(decoded);
      this.playbackRate = 1;
      this.nudgeDelta = 0;
      this.cuePoint = 0;
      this.anchorTrackOffset = 0;
      this.hotCues = [null, null, null, null];
      this.peaks = computeWaveformPeaks(decoded);
      this.applyEchoParams();
    } finally {
      this.isLoading = false;
      this.emit();
    }
  }

  public async loadStarterLoop(type: StarterLoopType): Promise<void> {
    if (!this.ctx) {
      throw new Error('AudioContext not connected to DeckEngine.');
    }

    this.isLoading = true;
    this.emit();

    try {
      const buffer = await renderStarterLoopBuffer(this.ctx.sampleRate, type);
      this.stopSourceNode();
      this.revokePreviousArtwork();

      this.buffer = buffer;
      this.isPlaying = false;
      this.isLooping = true;
      this.activeLoopBeats = null;
      this.loopStart = 0;
      this.loopEnd = buffer.duration;
      this.title = type === 'deep-analog' ? 'Deep Analog Groove' : 'French Filter Loop';
      this.artist = type === 'deep-analog' ? '124 Archive // Deck A' : '124 Archive // Deck B';
      this.artworkUrl = null;
      this.baseBpm = 124;
      this.playbackRate = 1;
      this.nudgeDelta = 0;
      this.cuePoint = 0;
      this.anchorTrackOffset = 0;
      this.hotCues = [0, buffer.duration * 0.25, buffer.duration * 0.5, buffer.duration * 0.75];
      this.peaks = computeWaveformPeaks(buffer);
      this.applyEchoParams();
    } finally {
      this.isLoading = false;
      this.emit();
    }
  }

  public play(): void {
    if (!this.buffer || !this.ctx || this.isPlaying) return;
    const offset =
      !this.isLooping &&
      this.activeLoopBeats === null &&
      this.anchorTrackOffset >= this.buffer.duration - 0.05
        ? 0
        : this.anchorTrackOffset;
    this.startSourceAt(offset);
  }

  public pause(): void {
    if (!this.isPlaying) return;
    this.anchorTrackOffset = this.getCurrentTime();
    this.isPlaying = false;
    this.stopSourceNode();
    this.emit();
  }

  public togglePlay(): void {
    if (this.isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  }

  public seek(offsetSec: number): void {
    if (!this.buffer) return;
    const target = clamp(offsetSec, 0, Math.max(0, this.buffer.duration - 0.01));
    if (this.isPlaying) {
      this.startSourceAt(target);
    } else {
      this.anchorTrackOffset = target;
      this.emit();
    }
  }

  public scrubBy(deltaSec: number): void {
    if (!this.buffer) return;
    const current = this.getCurrentTime();
    const duration = this.buffer.duration;
    if (this.isLooping || this.activeLoopBeats !== null) {
      const wrapped = (((current + deltaSec) % duration) + duration) % duration;
      this.seek(wrapped);
    } else {
      this.seek(current + deltaSec);
    }
  }

  public cue(): void {
    if (!this.buffer) return;
    if (this.isPlaying) {
      this.anchorTrackOffset = clamp(this.cuePoint, 0, Math.max(0, this.buffer.duration - 0.01));
      this.isPlaying = false;
      this.stopSourceNode();
      this.emit();
    } else {
      this.cuePoint = this.getCurrentTime();
      this.emit();
    }
  }

  public triggerHotCue(slot: number, clear = false): void {
    if (!this.buffer || slot < 0 || slot > 3) return;
    if (clear) {
      this.hotCues[slot] = null;
      this.emit();
      return;
    }

    const saved = this.hotCues[slot];
    if (saved === null) {
      this.hotCues[slot] = this.getCurrentTime();
      this.emit();
    } else {
      this.seek(saved);
    }
  }

  private applyEffectiveRate(): void {
    const rate = this.getEffectivePlaybackRate();
    if (this.isPlaying && this.ctx && this.sourceNode) {
      this.anchorTrackOffset = this.getCurrentTime();
      this.anchorContextTime = this.ctx.currentTime;
      this.sourceNode.playbackRate.setTargetAtTime(rate, this.ctx.currentTime, 0.008);
    }
    this.applyEchoParams();
  }

  public setPlaybackRate(rate: number): void {
    this.playbackRate = clamp(rate, MIN_RATE, MAX_RATE);
    this.applyEffectiveRate();
    this.emit();
  }

  public setTargetBpm(targetBpm: number): void {
    if (this.baseBpm <= 0 || !Number.isFinite(targetBpm)) return;
    this.setPlaybackRate(targetBpm / this.baseBpm);
  }

  public resetTempo(): void {
    this.nudgeDelta = 0;
    this.setPlaybackRate(1);
  }

  public setBaseBpm(bpm: number): void {
    if (!Number.isFinite(bpm)) return;
    this.baseBpm = clamp(Math.round(bpm * 10) / 10, 60, 200);
    // Keep any active beat loop synced cleanly to the new base BPM
    if (this.activeLoopBeats !== null && this.buffer) {
      const beatSec = 60 / this.baseBpm;
      this.loopEnd = Math.min(this.buffer.duration, this.loopStart + this.activeLoopBeats * beatSec);
      if (this.sourceNode) {
        this.sourceNode.loopEnd = this.loopEnd;
      }
    }
    this.applyEchoParams();
    this.emit();
  }

  /**
   * Momentary pitch bend (pass delta in fraction, e.g., -0.04 or +0.04; pass 0 on release).
   */
  public nudgeTempo(deltaPercent: number): void {
    const clamped = clamp(deltaPercent, -0.08, 0.08);
    if (Math.abs(clamped - this.nudgeDelta) < 0.0001) return;
    this.nudgeDelta = clamped;
    this.applyEffectiveRate();
    this.emit();
  }

  public syncTo(targetEffectiveBpm: number): void {
    if (!this.buffer || this.baseBpm <= 0 || targetEffectiveBpm <= 0) return;
    this.setTargetBpm(targetEffectiveBpm);
  }

  // Auto-Loop Engine
  public toggleLoop(beats: LoopBeatLength): void {
    if (!this.buffer) return;

    if (this.activeLoopBeats === beats) {
      this.clearLoop();
      return;
    }

    const duration = this.buffer.duration;
    const beatSec = 60 / Math.max(60, this.baseBpm);
    const loopLen = Math.min(duration, Math.max(0.05, beats * beatSec));
    const current = this.getCurrentTime();
    const start = current + loopLen > duration ? Math.max(0, duration - loopLen) : current;
    const end = Math.min(duration, start + loopLen);

    this.activeLoopBeats = beats;
    this.loopStart = start;
    this.loopEnd = end;

    if (this.sourceNode) {
      this.sourceNode.loop = true;
      this.sourceNode.loopStart = start;
      this.sourceNode.loopEnd = end;
    }

    this.emit();
  }

  public clearLoop(): void {
    if (!this.buffer) return;
    this.activeLoopBeats = null;
    this.loopStart = 0;
    this.loopEnd = this.buffer.duration;

    if (this.sourceNode) {
      this.sourceNode.loop = this.isLooping;
      this.sourceNode.loopStart = 0;
      this.sourceNode.loopEnd = this.buffer.duration;
    }

    this.emit();
  }

  public toggleTrackLoop(): void {
    this.isLooping = !this.isLooping;
    if (this.sourceNode && this.activeLoopBeats === null) {
      this.sourceNode.loop = this.isLooping;
    }
    this.emit();
  }

  // Channel Volume Fader
  public setChannelVolume(value: number): void {
    this.channelVolume = clamp(value, 0, 1);
    if (this.channelGainNode && this.ctx) {
      this.channelGainNode.gain.setTargetAtTime(this.channelVolume, this.ctx.currentTime, 0.012);
    }
    this.emit();
  }

  // 3-Band EQ & Kills
  private applyEQ(band: EqBand): void {
    const node = band === 'low' ? this.lowEQ : band === 'mid' ? this.midEQ : this.highEQ;
    if (!node || !this.ctx) return;
    const targetDb = this.kills[band] ? KILL_DB : this.eq[band];
    node.gain.setTargetAtTime(targetDb, this.ctx.currentTime, 0.012);
  }

  public setEQ(band: EqBand, dbValue: number): void {
    this.eq[band] = clamp(dbValue, -12, 12);
    this.applyEQ(band);
    this.emit();
  }

  public toggleKill(band: EqBand): void {
    this.kills[band] = !this.kills[band];
    this.applyEQ(band);
    this.emit();
  }

  // Bi-directional Sweep Filter
  private applyFilter(value: number): void {
    if (!this.sweepFilter || !this.ctx) return;
    const now = this.ctx.currentTime;
    const v = clamp(value, -1, 1);

    if (Math.abs(v) < 0.04) {
      this.sweepFilter.type = 'lowpass';
      this.sweepFilter.frequency.setTargetAtTime(22000, now, 0.02);
      this.sweepFilter.Q.setTargetAtTime(0.0001, now, 0.02);
    } else if (v < 0) {
      const norm = (-v - 0.04) / 0.96;
      const freq = 16000 * Math.pow(140 / 16000, norm);
      const q = 1.1 + norm * 3.8;
      this.sweepFilter.type = 'lowpass';
      this.sweepFilter.frequency.setTargetAtTime(freq, now, 0.02);
      this.sweepFilter.Q.setTargetAtTime(q, now, 0.02);
    } else {
      const norm = (v - 0.04) / 0.96;
      const freq = 35 * Math.pow(6200 / 35, norm);
      const q = 1.1 + norm * 3.2;
      this.sweepFilter.type = 'highpass';
      this.sweepFilter.frequency.setTargetAtTime(freq, now, 0.02);
      this.sweepFilter.Q.setTargetAtTime(q, now, 0.02);
    }
  }

  public setFilter(value: number): void {
    this.filterValue = clamp(value, -1, 1);
    this.applyFilter(this.filterValue);
    this.emit();
  }

  // Tempo-Synced 3/4-Beat Echo FX
  private applyEchoParams(): void {
    if (!this.ctx || !this.echoDelayL || !this.echoDelayR || !this.echoSendGain || !this.echoWetGain || !this.echoFeedbackGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const effectiveBpm = clamp(this.baseBpm * this.getEffectivePlaybackRate(), 60, 200);
    const delaySec = clamp((60 / effectiveBpm) * 0.75, 0.08, 1.5); // Dotted-eighth / 3/4 beat house echo
    const subTapSec = clamp(delaySec * 0.5, 0.04, 0.75);

    this.echoDelayL.delayTime.setTargetAtTime(delaySec, now, 0.025);
    this.echoDelayR.delayTime.setTargetAtTime(subTapSec, now, 0.025);
    this.echoSendGain.gain.setTargetAtTime(this.echoEnabled ? 0.75 : 0, now, 0.02);
    this.echoWetGain.gain.setTargetAtTime(this.echoWet, now, 0.02);
    this.echoFeedbackGain.gain.setTargetAtTime(0.46 + this.echoWet * 0.16, now, 0.02);
  }

  public setEchoEnabled(enabled: boolean): void {
    this.echoEnabled = enabled;
    this.applyEchoParams();
    this.emit();
  }

  public toggleEcho(): void {
    this.setEchoEnabled(!this.echoEnabled);
  }

  public setEchoWet(wet: number): void {
    this.echoWet = clamp(wet, 0, 1);
    this.applyEchoParams();
    this.emit();
  }
}
