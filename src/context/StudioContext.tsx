import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AudioEngine, audioEngine, type SamplerPadId } from '../audio/AudioEngine';
import type { DeckEngine, DeckSnapshot, StarterLoopType } from '../audio/DeckEngine';
import { cleanFilenameToMetadata } from '../audio/id3Parser';

export interface CrateTrack {
  id: string;
  title: string;
  artist: string;
  durationLabel: string;
  kind: 'starter' | 'file';
  starterType?: StarterLoopType;
  file?: File;
}

const DEFAULT_CRATE_TRACKS: CrateTrack[] = [
  {
    id: 'starter-deep-analog',
    title: 'Deep Analog Groove',
    artist: '124 Archive // Starter Loop',
    durationLabel: '0:07.7 · 124 BPM',
    kind: 'starter',
    starterType: 'deep-analog',
  },
  {
    id: 'starter-french-filter',
    title: 'French Filter Loop',
    artist: '124 Archive // Starter Loop',
    durationLabel: '0:07.7 · 124 BPM',
    kind: 'starter',
    starterType: 'french-filter',
  },
];

export type TrackSource = 'booth' | 'pantheon' | 'groovelab' | null;

export interface ActiveTrackInfo {
  title: string;
  artist: string;
  source: TrackSource;
  isPlaying: boolean;
  artistId?: string;
  previewMode?: 'file' | 'synth';
}

const IDLE_TRACK_INFO: ActiveTrackInfo = {
  title: '',
  artist: '',
  source: null,
  isPlaying: false,
};

function buildRecordingFilename(extension: string): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate()),
    '-',
    pad(now.getHours()),
    pad(now.getMinutes()),
    pad(now.getSeconds()),
  ].join('');
  return `124-archive-mix-${stamp}.${extension}`;
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface StudioContextValue {
  audioReady: boolean;
  initAudio: () => Promise<void>;
  masterVolume: number;
  setMasterVolume: (value: number) => void;
  crossfader: number;
  setCrossfader: (value: number) => void;
  isRecording: boolean;
  recordingStartedAt: number | null;
  toggleRecording: () => Promise<void>;
  activeTrackInfo: ActiveTrackInfo;
  setActiveTrackInfo: (info: ActiveTrackInfo) => void;
  engine: AudioEngine;
  deckA: DeckEngine;
  deckB: DeckEngine;
  deckAState: DeckSnapshot;
  deckBState: DeckSnapshot;
  crateTracks: CrateTrack[];
  addCrateFiles: (files: FileList | File[]) => void;
  removeCrateTrack: (id: string) => void;
  triggerSamplerPad: (pad: SamplerPadId) => Promise<void>;
  playTestPulse: () => Promise<void>;
  previewArtist: (artist: {
    id: string;
    name: string;
    signatureTrack: string;
    era: string;
    bpm: number;
    audioUrl: string;
  }) => Promise<void>;
  stopPreview: () => void;
}

const StudioContext = createContext<StudioContextValue | null>(null);

interface StudioProviderProps {
  children: ReactNode;
}

export function StudioProvider({ children }: StudioProviderProps) {
  const [audioReady, setAudioReady] = useState(false);
  const [masterVolume, setMasterVolumeState] = useState(0.8);
  const [crossfader, setCrossfaderState] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingStartedAt, setRecordingStartedAt] = useState<number | null>(null);
  const [activeTrackInfo, setActiveTrackInfo] = useState<ActiveTrackInfo>(IDLE_TRACK_INFO);
  const [crateTracks, setCrateTracks] = useState<CrateTrack[]>(DEFAULT_CRATE_TRACKS);

  const engineRef = useRef<AudioEngine>(audioEngine);
  const pulseTimerRef = useRef<number | null>(null);
  const previewReqIdRef = useRef(0);

  const [deckAState, setDeckAState] = useState<DeckSnapshot>(() =>
    engineRef.current.deckA.getSnapshot()
  );
  const [deckBState, setDeckBState] = useState<DeckSnapshot>(() =>
    engineRef.current.deckB.getSnapshot()
  );

  useEffect(() => {
    const unsubA = engineRef.current.deckA.subscribe(setDeckAState);
    const unsubB = engineRef.current.deckB.subscribe(setDeckBState);
    return () => {
      unsubA();
      unsubB();
    };
  }, []);

  const initAudio = useCallback(async () => {
    const ctx = await engineRef.current.init();
    engineRef.current.setMasterVolume(masterVolume);
    engineRef.current.setCrossfader(crossfader);
    setAudioReady(ctx.state === 'running');
  }, [masterVolume, crossfader]);

  const setMasterVolume = useCallback((value: number) => {
    const clamped = Math.min(1, Math.max(0, value));
    setMasterVolumeState(clamped);
    engineRef.current.setMasterVolume(clamped);
  }, []);

  const setCrossfader = useCallback((value: number) => {
    const clamped = Math.min(1, Math.max(-1, value));
    setCrossfaderState(clamped);
    engineRef.current.setCrossfader(clamped);
  }, []);

  const toggleRecording = useCallback(async () => {
    const engine = engineRef.current;

    if (!engine.isRecordingActive()) {
      await engine.init();
      setAudioReady(true);
      engine.startRecording();
      setIsRecording(true);
      setRecordingStartedAt(Date.now());
      return;
    }

    try {
      const blob = await engine.stopRecording();
      setIsRecording(false);
      setRecordingStartedAt(null);
      if (blob.size > 0) {
        const ext = engine.getRecordingExtension();
        downloadBlob(blob, buildRecordingFilename(ext));
      }
    } catch {
      setIsRecording(false);
      setRecordingStartedAt(null);
    }
  }, []);

  const stopPreview = useCallback(() => {
    previewReqIdRef.current++;
    engineRef.current.stopArtistPreview();
    setActiveTrackInfo((prev) =>
      prev.source === 'pantheon' ? { ...IDLE_TRACK_INFO } : prev
    );
  }, []);

  const previewArtist = useCallback(
    async (artist: {
      id: string;
      name: string;
      signatureTrack: string;
      era: string;
      bpm: number;
      audioUrl: string;
    }) => {
      const engine = engineRef.current;

      // Toggle off if already previewing this artist
      if (
        activeTrackInfo.source === 'pantheon' &&
        activeTrackInfo.isPlaying &&
        activeTrackInfo.artistId === artist.id
      ) {
        stopPreview();
        return;
      }

      const reqId = ++previewReqIdRef.current;

      if (pulseTimerRef.current !== null) {
        window.clearTimeout(pulseTimerRef.current);
        pulseTimerRef.current = null;
      }

      const mode = await engine.playArtistPreview(
        artist.audioUrl,
        artist.era,
        artist.bpm
      );
      if (reqId !== previewReqIdRef.current) {
        return;
      }

      setAudioReady(true);
      setActiveTrackInfo({
        title: artist.signatureTrack,
        artist: artist.name,
        source: 'pantheon',
        isPlaying: true,
        artistId: artist.id,
        previewMode: mode,
      });
    },
    [activeTrackInfo, stopPreview]
  );

  const playTestPulse = useCallback(async () => {
    const engine = engineRef.current;
    previewReqIdRef.current++;
    engine.stopArtistPreview();

    const durationSec = await engine.playTestPulse();
    setAudioReady(true);

    setActiveTrackInfo({
      title: '124 BPM Test Pulse',
      artist: 'System Synth',
      source: 'booth',
      isPlaying: true,
    });

    if (pulseTimerRef.current !== null) {
      window.clearTimeout(pulseTimerRef.current);
    }

    pulseTimerRef.current = window.setTimeout(() => {
      setActiveTrackInfo((prev) =>
        prev.title === '124 BPM Test Pulse' ? { ...IDLE_TRACK_INFO } : prev
      );
      pulseTimerRef.current = null;
    }, Math.ceil((durationSec + 0.15) * 1000));
  }, []);

  const triggerSamplerPad = useCallback(async (pad: SamplerPadId) => {
    await engineRef.current.triggerSamplerPad(pad);
    setAudioReady(true);
  }, []);

  const addCrateFiles = useCallback((files: FileList | File[]) => {
    const incoming = Array.from(files).filter(
      (f) => f.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac)$/i.test(f.name)
    );
    if (incoming.length === 0) return;

    const added: CrateTrack[] = incoming.map((file) => {
      const meta = cleanFilenameToMetadata(file.name);
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
      return {
        id: `file-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        title: meta.title,
        artist: meta.artist,
        durationLabel: `${sizeMb} MB · Local`,
        kind: 'file',
        file,
      };
    });

    setCrateTracks((prev) => [...prev, ...added]);
  }, []);

  const removeCrateTrack = useCallback((id: string) => {
    setCrateTracks((prev) => prev.filter((item) => item.id !== id));
  }, []);

  useEffect(() => {
    return () => {
      if (pulseTimerRef.current !== null) {
        window.clearTimeout(pulseTimerRef.current);
      }
    };
  }, []);

  const value = useMemo<StudioContextValue>(
    () => ({
      audioReady,
      initAudio,
      masterVolume,
      setMasterVolume,
      crossfader,
      setCrossfader,
      isRecording,
      recordingStartedAt,
      toggleRecording,
      activeTrackInfo,
      setActiveTrackInfo,
      engine: engineRef.current,
      deckA: engineRef.current.deckA,
      deckB: engineRef.current.deckB,
      deckAState,
      deckBState,
      crateTracks,
      addCrateFiles,
      removeCrateTrack,
      triggerSamplerPad,
      playTestPulse,
      previewArtist,
      stopPreview,
    }),
    [
      audioReady,
      initAudio,
      masterVolume,
      setMasterVolume,
      crossfader,
      setCrossfader,
      isRecording,
      recordingStartedAt,
      toggleRecording,
      activeTrackInfo,
      deckAState,
      deckBState,
      crateTracks,
      addCrateFiles,
      removeCrateTrack,
      triggerSamplerPad,
      playTestPulse,
      previewArtist,
      stopPreview,
    ]
  );

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
}

export function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) {
    throw new Error('useStudio must be used within a StudioProvider.');
  }
  return ctx;
}
