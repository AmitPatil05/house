import { DeckEngine } from './DeckEngine';

export type RecordingMimeResult = {
  mimeType: string;
  extension: string;
};

export type SamplerPadId = 'kick' | 'clap' | 'chop' | 'riser';

export interface DeckInputs {
  deckA: GainNode;
  deckB: GainNode;
  preview: GainNode;
}

const DEFAULT_MASTER_VOLUME = 0.8;
const DEFAULT_CROSSFADER = 0;
const BPM = 124;
const BEAT_SEC = 60 / BPM;
const TEST_PULSE_BEATS = 8; // 2 bars (~3.87s) so room switching can be auditioned easily

function pickRecordingMime(): RecordingMimeResult {
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: 'audio/webm', extension: 'webm' };
  }

  const candidates: RecordingMimeResult[] = [
    { mimeType: 'audio/webm;codecs=opus', extension: 'webm' },
    { mimeType: 'audio/webm', extension: 'webm' },
    { mimeType: 'audio/ogg;codecs=opus', extension: 'ogg' },
    { mimeType: 'audio/ogg', extension: 'ogg' },
  ];

  for (const candidate of candidates) {
    if (MediaRecorder.isTypeSupported(candidate.mimeType)) {
      return candidate;
    }
  }

  return { mimeType: '', extension: 'webm' };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export class AudioEngine {
  private static instance: AudioEngine | null = null;

  public readonly deckA = new DeckEngine('A');
  public readonly deckB = new DeckEngine('B');

  private ctx: AudioContext | null = null;
  private deckAGain: GainNode | null = null;
  private deckBGain: GainNode | null = null;
  private crossfadeAGain: GainNode | null = null;
  private crossfadeBGain: GainNode | null = null;
  private previewGain: GainNode | null = null;
  private samplerGain: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private mediaStreamDestination: MediaStreamAudioDestinationNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private activeRecordingMime: RecordingMimeResult = { mimeType: 'audio/webm', extension: 'webm' };

  private masterVolumeValue = DEFAULT_MASTER_VOLUME;
  private crossfaderValue = DEFAULT_CROSSFADER;
  private isPreviewDucked = false;

  private previewSource: AudioBufferSourceNode | null = null;
  private previewGeneration = 0;
  private previewStopTimer: number | null = null;
  private synthLoopCache = new Map<string, AudioBuffer>();

  private constructor() {}

  public static getInstance(): AudioEngine {
    if (!AudioEngine.instance) {
      AudioEngine.instance = new AudioEngine();
    }
    return AudioEngine.instance;
  }

  private ensureGraph(): AudioContext {
    if (this.ctx) {
      return this.ctx;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

    if (!AudioCtx) {
      throw new Error('Web Audio API is not supported in this browser.');
    }

    const ctx = new AudioCtx({ latencyHint: 'interactive' });

    const deckAGain = ctx.createGain();
    const deckBGain = ctx.createGain();
    const crossfadeAGain = ctx.createGain();
    const crossfadeBGain = ctx.createGain();
    const previewGain = ctx.createGain();
    const samplerGain = ctx.createGain();
    const masterGain = ctx.createGain();

    // Brickwall-style limiter to keep dual-deck blends from clipping
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.setValueAtTime(-1.0, ctx.currentTime);
    limiter.knee.setValueAtTime(0, ctx.currentTime);
    limiter.ratio.setValueAtTime(20, ctx.currentTime);
    limiter.attack.setValueAtTime(0.003, ctx.currentTime);
    limiter.release.setValueAtTime(0.1, ctx.currentTime);

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.8;

    const mediaStreamDestination = ctx.createMediaStreamDestination();

    // Main DJ routing: Deck A/B -> Equal-Power Crossfader -> Master Gain -> Limiter
    deckAGain.connect(crossfadeAGain);
    deckBGain.connect(crossfadeBGain);
    crossfadeAGain.connect(masterGain);
    crossfadeBGain.connect(masterGain);
    masterGain.connect(limiter);

    // Pantheon preview channel routed straight to the Master Limiter
    previewGain.gain.setValueAtTime(0, ctx.currentTime);
    previewGain.connect(limiter);

    // 4-pad house sampler routed straight to Master Limiter
    samplerGain.gain.setValueAtTime(0.9, ctx.currentTime);
    samplerGain.connect(limiter);

    // Limiter feeds Analyser -> Speakers and parallel MediaStream for recording
    limiter.connect(analyser);
    analyser.connect(ctx.destination);
    limiter.connect(mediaStreamDestination);

    this.ctx = ctx;
    this.deckAGain = deckAGain;
    this.deckBGain = deckBGain;
    this.crossfadeAGain = crossfadeAGain;
    this.crossfadeBGain = crossfadeBGain;
    this.previewGain = previewGain;
    this.samplerGain = samplerGain;
    this.masterGain = masterGain;
    this.analyser = analyser;
    this.mediaStreamDestination = mediaStreamDestination;

    // Connect persistent DJ decks into the master graph
    this.deckA.connect(ctx, deckAGain);
    this.deckB.connect(ctx, deckBGain);

    // Apply initial gain values
    this.applyCrossfader(this.crossfaderValue, 0);
    this.applyMasterGain(this.masterVolumeValue, 0);

    return ctx;
  }

  public async init(): Promise<AudioContext> {
    const ctx = this.ensureGraph();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    return ctx;
  }

  public getContext(): AudioContext | null {
    return this.ctx;
  }

  public getDeckInputs(): DeckInputs {
    this.ensureGraph();
    return {
      deckA: this.deckAGain!,
      deckB: this.deckBGain!,
      preview: this.previewGain!,
    };
  }

  public getPreviewGain(): GainNode {
    this.ensureGraph();
    return this.previewGain!;
  }

  public getMasterAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  private applyCrossfader(value: number, rampSec = 0.015): void {
    if (!this.ctx || !this.crossfadeAGain || !this.crossfadeBGain) return;

    const clamped = clamp(value, -1, 1);
    const normalized = (clamped + 1) * 0.5;
    const gainA = Math.cos(normalized * Math.PI * 0.5);
    const gainB = Math.sin(normalized * Math.PI * 0.5);
    const now = this.ctx.currentTime;

    if (rampSec <= 0) {
      this.crossfadeAGain.gain.setValueAtTime(gainA, now);
      this.crossfadeBGain.gain.setValueAtTime(gainB, now);
    } else {
      this.crossfadeAGain.gain.setTargetAtTime(gainA, now, rampSec);
      this.crossfadeBGain.gain.setTargetAtTime(gainB, now, rampSec);
    }
  }

  public setCrossfader(value: number): void {
    this.crossfaderValue = clamp(value, -1, 1);
    this.applyCrossfader(this.crossfaderValue);
  }

  private applyMasterGain(target: number, rampSec = 0.02): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const duckFactor = this.isPreviewDucked ? 0.22 : 1;
    const finalGain = clamp(target, 0, 1) * duckFactor;

    if (rampSec <= 0) {
      this.masterGain.gain.setValueAtTime(finalGain, now);
    } else {
      this.masterGain.gain.setTargetAtTime(finalGain, now, rampSec);
    }
  }

  public setMasterVolume(value: number): void {
    this.masterVolumeValue = clamp(value, 0, 1);
    this.applyMasterGain(this.masterVolumeValue);
  }

  /**
   * Smoothly crossfade/duck the main decks when a Pantheon preview plays.
   */
  public setPreviewDucking(active: boolean, previewTargetLevel = 0.9, durationSec = 0.35): void {
    const ctx = this.ensureGraph();
    this.isPreviewDucked = active;
    const now = ctx.currentTime;
    const timeConstant = Math.max(0.02, durationSec / 3);

    this.applyMasterGain(this.masterVolumeValue, timeConstant);

    if (this.previewGain) {
      this.previewGain.gain.cancelScheduledValues(now);
      this.previewGain.gain.setTargetAtTime(
        active ? clamp(previewTargetLevel, 0, 1) : 0,
        now,
        timeConstant
      );
    }
  }

  public getFrequencyData(targetArray: Uint8Array<ArrayBuffer>): void {
    if (!this.analyser) {
      targetArray.fill(0);
      return;
    }
    this.analyser.getByteFrequencyData(targetArray);
  }

  public getTimeDomainData(targetArray: Uint8Array<ArrayBuffer>): void {
    if (!this.analyser) {
      targetArray.fill(128);
      return;
    }
    this.analyser.getByteTimeDomainData(targetArray);
  }

  public getRecordingExtension(): string {
    return this.activeRecordingMime.extension;
  }

  public isRecordingActive(): boolean {
    return this.mediaRecorder !== null && this.mediaRecorder.state === 'recording';
  }

  public startRecording(): void {
    this.ensureGraph();

    if (!this.mediaStreamDestination) {
      throw new Error('Recording destination is unavailable.');
    }

    if (typeof MediaRecorder === 'undefined') {
      throw new Error('MediaRecorder is not supported in this browser.');
    }

    if (this.isRecordingActive()) {
      return;
    }

    const mimeChoice = pickRecordingMime();
    this.activeRecordingMime = mimeChoice;
    this.recordedChunks = [];

    const options: MediaRecorderOptions = mimeChoice.mimeType
      ? { mimeType: mimeChoice.mimeType }
      : {};

    const recorder = new MediaRecorder(this.mediaStreamDestination.stream, options);

    recorder.ondataavailable = (event: BlobEvent) => {
      if (event.data && event.data.size > 0) {
        this.recordedChunks.push(event.data);
      }
    };

    recorder.start(250);
    this.mediaRecorder = recorder;
  }

  public stopRecording(): Promise<Blob> {
    return new Promise((resolve, reject) => {
      const recorder = this.mediaRecorder;
      if (!recorder || recorder.state === 'inactive') {
        reject(new Error('No active recording to stop.'));
        return;
      }

      recorder.onerror = () => {
        this.mediaRecorder = null;
        reject(new Error('MediaRecorder encountered an error while stopping.'));
      };

      recorder.onstop = () => {
        const mimeType =
          recorder.mimeType || this.activeRecordingMime.mimeType || 'audio/webm';
        const blob = new Blob(this.recordedChunks, { type: mimeType });
        this.recordedChunks = [];
        this.mediaRecorder = null;
        resolve(blob);
      };

      recorder.stop();
    });
  }

  /**
   * Plays a warm 2-bar (8-beat) 124 BPM deep house sub-bass & chord test pulse
   * through Deck A so the full signal chain, limiter, meter, and recorder can be verified.
   */
  public async playTestPulse(): Promise<number> {
    const ctx = await this.init();
    const { deckA } = this.getDeckInputs();
    const startTime = ctx.currentTime + 0.03;
    const totalDuration = TEST_PULSE_BEATS * BEAT_SEC;

    // Subtle bus for the test pulse
    const pulseBus = ctx.createGain();
    pulseBus.gain.setValueAtTime(0.85, startTime);
    pulseBus.connect(deckA);

    // 1. Warm four-on-the-floor kick / sub-bass thump
    for (let beat = 0; beat < TEST_PULSE_BEATS; beat++) {
      const t = startTime + beat * BEAT_SEC;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(118, t);
      osc.frequency.exponentialRampToValueAtTime(46, t + 0.14);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.62, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);

      osc.connect(gain);
      gain.connect(pulseBus);

      osc.start(t);
      osc.stop(t + 0.42);
    }

    // 2. Warm analog sub-bass line synced to F minor -> Db major
    const bassPattern: Array<{ beat: number; freq: number; dur: number }> = [
      { beat: 0.5, freq: 43.65, dur: 0.32 }, // F1
      { beat: 1.5, freq: 43.65, dur: 0.25 },
      { beat: 2.75, freq: 51.91, dur: 0.28 }, // Ab1
      { beat: 3.5, freq: 48.99, dur: 0.32 }, // G1
      { beat: 4.5, freq: 69.3, dur: 0.36 }, // Db2
      { beat: 5.5, freq: 69.3, dur: 0.26 }, // Db2
      { beat: 6.75, freq: 58.27, dur: 0.28 }, // Bb1
      { beat: 7.5, freq: 65.41, dur: 0.3 }, // C2
    ];

    for (const note of bassPattern) {
      const t = startTime + note.beat * BEAT_SEC;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(note.freq, t);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(240, t);
      filter.Q.setValueAtTime(1.5, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.28, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + note.dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(pulseBus);

      osc.start(t);
      osc.stop(t + note.dur + 0.04);
    }

    // 3. Warm filtered minor-9th chord stabs (offbeat club groove)
    const chordStabs: Array<{ beat: number; freqs: number[]; dur: number }> = [
      { beat: 0, freqs: [174.61, 207.65, 261.63, 311.13, 392.0], dur: 1.4 }, // Fm9
      { beat: 2.5, freqs: [174.61, 207.65, 261.63, 311.13], dur: 0.45 },
      { beat: 4, freqs: [138.59, 174.61, 207.65, 261.63, 311.13], dur: 1.4 }, // Dbmaj9
      { beat: 6.5, freqs: [155.56, 196.0, 233.08, 293.66], dur: 0.55 }, // Eb6/9 feel
    ];

    for (const stab of chordStabs) {
      const t = startTime + stab.beat * BEAT_SEC;
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1150, t);
      filter.frequency.exponentialRampToValueAtTime(340, t + stab.dur);
      filter.Q.setValueAtTime(2.2, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.18, t + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + stab.dur);

      filter.connect(gain);
      gain.connect(pulseBus);

      for (const freq of stab.freqs) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, t);
        osc.detune.setValueAtTime((Math.random() - 0.5) * 8, t);
        osc.connect(filter);
        osc.start(t);
        osc.stop(t + stab.dur + 0.05);
      }
    }

    // 4. Crisp subtle offbeat hat shimmer
    const hatBufferLength = Math.floor(ctx.sampleRate * 0.07);
    const hatBuffer = ctx.createBuffer(1, hatBufferLength, ctx.sampleRate);
    const data = hatBuffer.getChannelData(0);
    for (let i = 0; i < hatBufferLength; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    for (let beat = 0; beat < TEST_PULSE_BEATS; beat++) {
      const t = startTime + (beat + 0.5) * BEAT_SEC;
      const source = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      source.buffer = hatBuffer;
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(7200, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.08, t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);

      source.connect(filter);
      filter.connect(gain);
      gain.connect(pulseBus);
      source.start(t);
    }

    // Cleanly disconnect this pulse bus after its decay tail finishes
    window.setTimeout(() => {
      try {
        pulseBus.disconnect();
      } catch {
        // Already disconnected
      }
    }, Math.ceil((totalDuration + 0.6) * 1000));

    return totalDuration;
  }

  private async renderEraLoopBuffer(era: string, bpm: number): Promise<AudioBuffer> {
    const safeBpm = clamp(bpm || 124, 96, 150);
    const cacheKey = `${era}:${safeBpm}`;
    const cached = this.synthLoopCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    const beatSec = 60 / safeBpm;
    const totalBeats = 16; // 4 bars
    const totalSec = totalBeats * beatSec;
    const sampleRate = this.ctx?.sampleRate ?? 44100;
    const frameCount = Math.ceil(totalSec * sampleRate);

    const offline = new OfflineAudioContext(2, frameCount, sampleRate);
    const master = offline.createGain();
    master.gain.setValueAtTime(0.82, 0);
    master.connect(offline.destination);

    // Pre-generate white noise buffer for hats / claps
    const noiseLen = Math.floor(sampleRate * 0.25);
    const noiseBuf = offline.createBuffer(1, noiseLen, sampleRate);
    const noiseData = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      noiseData[i] = Math.random() * 2 - 1;
    }

    const scheduleKick = (t: number, punch = 1, startFreq = 126, endFreq = 45) => {
      const osc = offline.createOscillator();
      const gain = offline.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(startFreq, t);
      osc.frequency.exponentialRampToValueAtTime(endFreq, t + 0.12);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.62 * punch, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t);
      osc.stop(t + 0.36);
    };

    const scheduleHat = (t: number, level = 0.09, dur = 0.065, cutoff = 7600) => {
      const src = offline.createBufferSource();
      src.buffer = noiseBuf;
      const filter = offline.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(cutoff, t);
      const gain = offline.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(level, t + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start(t);
      src.stop(t + dur + 0.02);
    };

    const scheduleClap = (t: number, level = 0.14) => {
      const src = offline.createBufferSource();
      src.buffer = noiseBuf;
      const bp = offline.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1650, t);
      bp.Q.setValueAtTime(1.1, t);
      const gain = offline.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(level, t + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      src.connect(bp);
      bp.connect(gain);
      gain.connect(master);
      src.start(t);
      src.stop(t + 0.18);
    };

    // 4-bar chord progressions tailored per era
    const chordsByEra: Record<string, number[][]> = {
      chicago: [
        [174.61, 207.65, 261.63, 311.13, 392.0], // Fm9
        [155.56, 196.0, 233.08, 293.66],         // Ebmaj7
        [138.59, 174.61, 207.65, 261.63, 311.13],// Dbmaj9
        [130.81, 155.56, 196.0, 233.08],         // Cm7
      ],
      'french-touch': [
        [196.0, 246.94, 293.66, 369.99],         // Gmaj7
        [164.81, 196.0, 246.94, 293.66],         // Em7
        [146.83, 185.0, 220.0, 277.18],          // Dmaj7
        [164.81, 207.65, 246.94, 329.63],        // Emaj/lift feel -> Am7
      ],
      'melodic-stutter': [
        [220.0, 261.63, 329.63, 392.0],          // Am7
        [174.61, 220.0, 261.63, 329.63],         // Fmaj7
        [130.81, 196.0, 246.94, 329.63],         // Cmaj7
        [196.0, 246.94, 293.66, 392.0],          // G
      ],
      'modern-club': [
        [146.83, 174.61, 220.0, 261.63, 329.63], // Dm9
        [174.61, 220.0, 261.63, 329.63],         // Fmaj7
        [196.0, 233.08, 293.66, 349.23],         // Gm7
        [164.81, 196.0, 246.94, 293.66],         // Em7
      ],
    };

    const chords = chordsByEra[era] ?? chordsByEra.chicago;

    if (era === 'french-touch') {
      // Filtered disco-house pump + octave bass
      for (let beat = 0; beat < totalBeats; beat++) {
        const t = beat * beatSec;
        scheduleKick(t, 1.05, 138, 46);
        scheduleHat(t + beatSec * 0.5, 0.11, 0.08, 8200);
        if (beat % 2 === 1) scheduleClap(t, 0.16);

        // Octave disco bass
        const chordRoot = chords[Math.floor(beat / 4)][0];
        const bassFreq = chordRoot * 0.5;
        const bOsc = offline.createOscillator();
        const bFilter = offline.createBiquadFilter();
        const bGain = offline.createGain();
        bOsc.type = 'sawtooth';
        bOsc.frequency.setValueAtTime(beat % 2 === 0 ? bassFreq : bassFreq * 2, t + beatSec * 0.5);
        bFilter.type = 'lowpass';
        bFilter.frequency.setValueAtTime(480, t + beatSec * 0.5);
        bGain.gain.setValueAtTime(0.0001, t + beatSec * 0.5);
        bGain.gain.linearRampToValueAtTime(0.24, t + beatSec * 0.5 + 0.015);
        bGain.gain.exponentialRampToValueAtTime(0.0001, t + beatSec * 0.96);
        bOsc.connect(bFilter);
        bFilter.connect(bGain);
        bGain.connect(master);
        bOsc.start(t + beatSec * 0.5);
        bOsc.stop(t + beatSec);
      }

      for (let bar = 0; bar < 4; bar++) {
        const t0 = bar * 4 * beatSec;
        const filter = offline.createBiquadFilter();
        const gain = offline.createGain();
        filter.type = 'lowpass';
        filter.Q.setValueAtTime(3.2, t0);
        // Classic French Touch sweeping filter
        filter.frequency.setValueAtTime(bar % 2 === 0 ? 420 : 1900, t0);
        filter.frequency.exponentialRampToValueAtTime(bar % 2 === 0 ? 2200 : 520, t0 + 3.9 * beatSec);

        // Sidechain pump on every quarter note
        gain.gain.setValueAtTime(0.01, t0);
        for (let b = 0; b < 4; b++) {
          const bt = t0 + b * beatSec;
          gain.gain.setValueAtTime(0.02, bt);
          gain.gain.linearRampToValueAtTime(0.2, bt + beatSec * 0.35);
          gain.gain.linearRampToValueAtTime(0.14, bt + beatSec * 0.95);
        }

        filter.connect(gain);
        gain.connect(master);

        for (const freq of chords[bar]) {
          const osc = offline.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(freq, t0);
          osc.connect(filter);
          osc.start(t0);
          osc.stop(t0 + 4 * beatSec);
        }
      }
    } else if (era === 'melodic-stutter') {
      // Rhythmic stutter-gated euphoric pads + soft heartbeat kick
      for (let beat = 0; beat < totalBeats; beat++) {
        const t = beat * beatSec;
        scheduleKick(t, 0.88, 114, 48);
        scheduleHat(t + beatSec * 0.5, 0.08, 0.055, 8800);
        if (beat % 2 === 1) scheduleClap(t, 0.1);
      }

      for (let bar = 0; bar < 4; bar++) {
        const t0 = bar * 4 * beatSec;
        const filter = offline.createBiquadFilter();
        const gateGain = offline.createGain();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1600, t0);
        filter.Q.setValueAtTime(1.1, t0);

        gateGain.gain.setValueAtTime(0.0001, t0);
        // Stutter 16th/8th chop envelope
        const steps = 16;
        const stepDur = (4 * beatSec) / steps;
        const pattern = [1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 1, 0];
        for (let s = 0; s < steps; s++) {
          const st = t0 + s * stepDur;
          const peak = pattern[s] ? 0.18 : 0.015;
          gateGain.gain.setValueAtTime(0.005, st);
          gateGain.gain.linearRampToValueAtTime(peak, st + 0.012);
          gateGain.gain.exponentialRampToValueAtTime(0.008, st + stepDur * 0.85);
        }

        filter.connect(gateGain);
        gateGain.connect(master);

        for (const freq of chords[bar]) {
          for (const detune of [-7, 7]) {
            const osc = offline.createOscillator();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(freq, t0);
            osc.detune.setValueAtTime(detune, t0);
            osc.connect(filter);
            osc.start(t0);
            osc.stop(t0 + 4 * beatSec);
          }
        }
      }
    } else if (era === 'modern-club') {
      // Swung UK-garage leaning modern club groove + FM chord pluck
      const swing = beatSec * 0.04;
      for (let beat = 0; beat < totalBeats; beat++) {
        const t = beat * beatSec;
        scheduleKick(t, 0.96, 128, 44);
        scheduleHat(t + beatSec * 0.5 + swing, 0.1, 0.07, 7800);
        if (beat % 2 === 1) scheduleClap(t, 0.13);

        // Syncopated club bassline
        const chordRoot = chords[Math.floor(beat / 4)][0] * 0.5;
        const offsets = beat % 2 === 0 ? [0.25, 0.75] : [0.5];
        for (const off of offsets) {
          const bt = t + off * beatSec;
          const osc = offline.createOscillator();
          const gain = offline.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(off === 0.75 ? chordRoot * 1.189 : chordRoot, bt);
          gain.gain.setValueAtTime(0.0001, bt);
          gain.gain.linearRampToValueAtTime(0.28, bt + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.0001, bt + 0.22);
          osc.connect(gain);
          gain.connect(master);
          osc.start(bt);
          osc.stop(bt + 0.25);
        }
      }

      for (let bar = 0; bar < 4; bar++) {
        const stabBeats = [0, 1.5, 2.75];
        for (const sb of stabBeats) {
          const st = (bar * 4 + sb) * beatSec;
          const filter = offline.createBiquadFilter();
          const gain = offline.createGain();
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(1450, st);
          filter.frequency.exponentialRampToValueAtTime(320, st + 0.35);
          gain.gain.setValueAtTime(0.0001, st);
          gain.gain.linearRampToValueAtTime(0.16, st + 0.008);
          gain.gain.exponentialRampToValueAtTime(0.0001, st + 0.32);
          filter.connect(gain);
          gain.connect(master);

          for (const freq of chords[bar]) {
            const osc = offline.createOscillator();
            osc.type = 'square';
            osc.frequency.setValueAtTime(freq, st);
            osc.connect(filter);
            osc.start(st);
            osc.stop(st + 0.36);
          }
        }
      }
    } else {
      // Chicago Origins: warm deep house chords + rolling sub
      for (let beat = 0; beat < totalBeats; beat++) {
        const t = beat * beatSec;
        scheduleKick(t, 0.94, 118, 45);
        scheduleHat(t + beatSec * 0.5, 0.095, 0.08, 7200);
        if (beat % 2 === 1) scheduleClap(t, 0.11);

        const chordRoot = chords[Math.floor(beat / 4)][0] * 0.25;
        const bassFreq = chordRoot < 40 ? chordRoot * 2 : chordRoot;
        const bt = t + beatSec * 0.5;
        const osc = offline.createOscillator();
        const filter = offline.createBiquadFilter();
        const gain = offline.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(bassFreq, bt);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(240, bt);
        gain.gain.setValueAtTime(0.0001, bt);
        gain.gain.linearRampToValueAtTime(0.3, bt + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, bt + 0.3);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(master);
        osc.start(bt);
        osc.stop(bt + 0.34);
      }

      for (let bar = 0; bar < 4; bar++) {
        const t0 = bar * 4 * beatSec;
        const filter = offline.createBiquadFilter();
        const gain = offline.createGain();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(980, t0);
        filter.frequency.exponentialRampToValueAtTime(380, t0 + 3.6 * beatSec);
        filter.Q.setValueAtTime(1.6, t0);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(0.15, t0 + 0.06);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 3.85 * beatSec);
        filter.connect(gain);
        gain.connect(master);

        for (const freq of chords[bar]) {
          const osc = offline.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(freq, t0);
          osc.connect(filter);
          osc.start(t0);
          osc.stop(t0 + 4 * beatSec);
        }
      }
    }

    const rendered = await offline.startRendering();
    this.synthLoopCache.set(cacheKey, rendered);
    return rendered;
  }

  /**
   * Attempts to stream and decode the artist's local MP3 preview.
   * Gracefully falls back to a synthesized 4-bar house loop tailored to the era & BPM.
   */
  public async playArtistPreview(
    audioUrl: string,
    era: string,
    bpm: number
  ): Promise<'file' | 'synth'> {
    const generation = ++this.previewGeneration;
    this.stopPreviewNodeImmediate(0.12);

    const ctx = await this.init();
    if (generation !== this.previewGeneration) {
      return 'synth';
    }

    let buffer: AudioBuffer | null = null;
    let sourceType: 'file' | 'synth' = 'synth';

    try {
      const response = await fetch(audioUrl);
      const contentType = response.headers.get('content-type') ?? '';
      // Guard against SPA HTML fallback returning 200 for missing local MP3s
      if (response.ok && !contentType.includes('text/html')) {
        const arrayBuffer = await response.arrayBuffer();
        if (arrayBuffer.byteLength > 0) {
          buffer = await ctx.decodeAudioData(arrayBuffer);
          sourceType = 'file';
        }
      }
    } catch {
      buffer = null;
    }

    if (generation !== this.previewGeneration) {
      return sourceType;
    }

    if (!buffer) {
      buffer = await this.renderEraLoopBuffer(era, bpm);
      sourceType = 'synth';
    }

    if (generation !== this.previewGeneration) {
      return sourceType;
    }

    const previewGain = this.getPreviewGain();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(previewGain);

    this.previewSource = source;
    this.setPreviewDucking(true, 0.9, 0.35);
    source.start(ctx.currentTime + 0.02);

    return sourceType;
  }

  private stopPreviewNodeImmediate(fadeSec = 0.25): void {
    if (this.previewStopTimer !== null) {
      window.clearTimeout(this.previewStopTimer);
      this.previewStopTimer = null;
    }

    const currentSource = this.previewSource;
    this.previewSource = null;

    if (!currentSource) {
      return;
    }

    this.setPreviewDucking(false, 0, fadeSec);

    this.previewStopTimer = window.setTimeout(() => {
      try {
        currentSource.stop();
      } catch {
        // Already stopped
      }
      try {
        currentSource.disconnect();
      } catch {
        // Already disconnected
      }
      this.previewStopTimer = null;
    }, Math.ceil((fadeSec + 0.08) * 1000));
  }

  public stopArtistPreview(): void {
    this.previewGeneration++;
    this.stopPreviewNodeImmediate(0.28);
  }

  private getSharedNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  /**
   * 4-Pad synthesized house sampler routed straight to the Master Limiter.
   */
  public async triggerSamplerPad(pad: SamplerPadId): Promise<void> {
    const ctx = await this.init();
    const out = this.samplerGain;
    if (!out) return;

    const now = ctx.currentTime + 0.005;

    if (pad === 'kick') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(148, now);
      osc.frequency.exponentialRampToValueAtTime(44, now + 0.13);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.95, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.45);
      return;
    }

    if (pad === 'clap') {
      const noise = this.getSharedNoiseBuffer(ctx);
      // 3 micro-flams + tail for a crisp TR-909 clap
      const hits = [0, 0.011, 0.023, 0.036];
      hits.forEach((offset, idx) => {
        const src = ctx.createBufferSource();
        src.buffer = noise;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1850, now + offset);
        bp.Q.setValueAtTime(1.1, now + offset);
        const gain = ctx.createGain();
        const peak = idx === hits.length - 1 ? 0.42 : 0.28;
        const dur = idx === hits.length - 1 ? 0.22 : 0.035;
        gain.gain.setValueAtTime(0.0001, now + offset);
        gain.gain.linearRampToValueAtTime(peak, now + offset + 0.003);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);
        src.connect(bp);
        bp.connect(gain);
        gain.connect(out);
        src.start(now + offset);
        src.stop(now + offset + dur + 0.02);
      });
      return;
    }

    if (pad === 'chop') {
      // Rhythmic stutter chord/vocal-like formant chop (3 tight 16th pulses)
      const freqs = [261.63, 311.13, 392.0, 466.16]; // Cm7
      const stutterOffsets = [0, 0.12, 0.24];
      stutterOffsets.forEach((off, idx) => {
        const t = now + off;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(920 + idx * 180, t);
        filter.Q.setValueAtTime(2.6, t);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.26 * (1 - idx * 0.22), t + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
        filter.connect(gain);
        gain.connect(out);

        for (const f of freqs) {
          const osc = ctx.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(f, t);
          osc.connect(filter);
          osc.start(t);
          osc.stop(t + 0.12);
        }
      });
      return;
    }

    // White-noise riser sweep (~1.4s)
    const noise = this.getSharedNoiseBuffer(ctx);
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(320, now);
    hp.frequency.exponentialRampToValueAtTime(6400, now + 1.35);
    hp.Q.setValueAtTime(1.8, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.32, now + 1.2);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.48);
    src.connect(hp);
    hp.connect(gain);
    gain.connect(out);
    src.start(now);
    src.stop(now + 1.52);
  }
}

export const audioEngine = AudioEngine.getInstance();
