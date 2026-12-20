import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronDown,
  ChevronUp,
  Disc3,
  FolderPlus,
  Keyboard,
  Loader2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import type { SamplerPadId } from '../audio/AudioEngine';
import {
  LOOP_BEAT_OPTIONS,
  type DeckEngine,
  type DeckSnapshot,
  type EqBand,
  type LoopBeatLength,
  type StarterLoopType,
} from '../audio/DeckEngine';
import { ShortcutModal } from '../components/ShortcutModal';
import { useStudio, type CrateTrack } from '../context/StudioContext';

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00.0';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds % 1) * 10);
  return `${mins}:${String(secs).padStart(2, '0')}.${tenths}`;
}

function formatTimer(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatBeatLabel(beats: LoopBeatLength): string {
  return beats === 0.5 ? '1/2' : String(beats);
}

interface DeckTheme {
  hex: string;
  dimHex: string;
  border: string;
  activeBorder: string;
  text: string;
  bgSoft: string;
  glow: string;
  faderClass: string;
  hotkeyPlay: string;
  bendKeys: [string, string];
  echoKey: string;
  loopKey: string;
  hotCueKeys: string[];
  killKeys: Record<EqBand, string>;
}

const DECK_THEMES: Record<'A' | 'B', DeckTheme> = {
  A: {
    hex: '#22D3EE',
    dimHex: 'rgba(34, 211, 238, 0.28)',
    border: 'border-cyan-400/25',
    activeBorder: 'border-cyan-400/65',
    text: 'text-cyan-400',
    bgSoft: 'bg-cyan-400/15',
    glow: '0 0 24px rgba(34, 211, 238, 0.28)',
    faderClass: 'vertical-fader-cyan',
    hotkeyPlay: 'Q',
    bendKeys: ['A', 'D'],
    echoKey: 'E',
    loopKey: 'F',
    hotCueKeys: ['1', '2', '3', '4'],
    killKeys: { low: 'Z', mid: 'X', high: 'C' },
  },
  B: {
    hex: '#F59E0B',
    dimHex: 'rgba(245, 158, 11, 0.28)',
    border: 'border-amber-400/25',
    activeBorder: 'border-amber-400/65',
    text: 'text-amber-400',
    bgSoft: 'bg-amber-400/15',
    glow: '0 0 24px rgba(245, 158, 11, 0.28)',
    faderClass: 'vertical-fader-amber',
    hotkeyPlay: 'P',
    bendKeys: ['J', 'L'],
    echoKey: 'I',
    loopKey: 'K',
    hotCueKeys: ['7', '8', '9', '0'],
    killKeys: { low: 'B', mid: 'N', high: 'M' },
  },
};

const SAMPLER_PADS: Array<{
  id: SamplerPadId;
  label: string;
  sub: string;
  keyBadge: string;
  accent: string;
}> = [
  { id: 'kick', label: '909 Kick', sub: 'Sub Punch', keyBadge: 'R / F1', accent: '#22D3EE' },
  { id: 'clap', label: 'Crisp Clap', sub: 'Layered Flam', keyBadge: 'T / F2', accent: '#F59E0B' },
  { id: 'chop', label: 'Chord Chop', sub: 'Cm7 Stutter', keyBadge: 'Y / F3', accent: '#34D399' },
  { id: 'riser', label: 'Noise Riser', sub: '1.4s Sweep', keyBadge: 'U / F4', accent: '#FB7185' },
];

function KeyHint({ label, show }: { label: string; show: boolean }) {
  if (!show) return null;
  return (
    <kbd className="rounded border border-white/15 bg-black/50 px-1 py-[1px] font-mono text-[8px] font-normal leading-none tracking-wider text-zinc-300">
      {label}
    </kbd>
  );
}

/* ---------- Stacked Rekordbox/Serato-Style Beatmatch Display ---------- */
interface BeatmatchDisplayProps {
  deckA: DeckEngine;
  deckB: DeckEngine;
  stateA: DeckSnapshot;
  stateB: DeckSnapshot;
}

function BeatmatchDisplay({ deckA, deckB, stateA, stateB }: BeatmatchDisplayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    let rafId = 0;

    const drawLane = (
      deck: DeckEngine,
      state: DeckSnapshot,
      top: number,
      laneHeight: number,
      color: string,
      colorDim: string
    ) => {
      const width = canvas.clientWidth;
      const centerX = width / 2;
      const midY = top + laneHeight / 2;
      const visibleWindowSec = 8; // 4s behind, 4s ahead
      const pxPerSec = width / visibleWindowSec;

      // Subtle baseline
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(0, midY - 0.5, width, 1);

      if (!state.hasTrack || state.duration <= 0 || state.peaks.length === 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.2)';
        ctx.font = '9px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`DECK ${state.id} // EMPTY`, 12, top + 14);
        return;
      }

      const currentTime = deck.getCurrentTime();
      const duration = state.duration;
      const beatSec = 60 / Math.max(60, state.baseBpm);
      const wrapMode = state.isLooping || state.activeLoopBeats !== null;

      // Beat-grid ticks spaced around the current playhead
      const startSec = currentTime - visibleWindowSec / 2;
      const endSec = currentTime + visibleWindowSec / 2;
      const firstBeatIdx = Math.floor(startSec / beatSec);
      const lastBeatIdx = Math.ceil(endSec / beatSec);

      for (let b = firstBeatIdx; b <= lastBeatIdx; b++) {
        const beatTime = b * beatSec;
        const x = centerX + (beatTime - currentTime) * pxPerSec;
        if (x < 0 || x > width) continue;
        const isDownbeat = ((b % 4) + 4) % 4 === 0;
        ctx.fillStyle = isDownbeat ? 'rgba(255,255,255,0.38)' : 'rgba(255,255,255,0.13)';
        ctx.fillRect(x - 0.5, top + (isDownbeat ? 2 : 7), 1, laneHeight - (isDownbeat ? 4 : 14));
      }

      // Scrolling waveform bars
      const stepPx = 3;
      const peaks = state.peaks;
      const peakLen = peaks.length;

      for (let x = 0; x < width; x += stepPx) {
        const sampleTime = currentTime + (x - centerX) / pxPerSec;
        let t = sampleTime;
        if (wrapMode) {
          t = ((t % duration) + duration) % duration;
        } else if (t < 0 || t > duration) {
          continue;
        }

        const pIdx = Math.min(peakLen - 1, Math.max(0, Math.floor((t / duration) * peakLen)));
        const amp = peaks[pIdx];
        const barH = Math.max(2, amp * (laneHeight * 0.78));
        ctx.fillStyle = x < centerX ? colorDim : color;
        ctx.fillRect(x, midY - barH / 2, stepPx - 1, barH);
      }

      // Lane label badge
      ctx.fillStyle = color;
      ctx.font = '600 9px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`DECK ${state.id} · ${state.currentBpm.toFixed(1)} BPM`, 10, top + 12);
    };

    const tick = () => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      ctx.clearRect(0, 0, width, height);

      const half = height / 2;
      drawLane(deckA, stateA, 0, half - 1, '#22D3EE', 'rgba(34,211,238,0.35)');

      // Divider
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(0, half - 0.5, width, 1);

      drawLane(deckB, stateB, half + 1, half - 1, '#F59E0B', 'rgba(245,158,11,0.35)');

      // Fixed centered playhead across both lanes
      const centerX = width / 2;
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 8;
      ctx.fillRect(centerX - 1, 0, 2, height);
      ctx.restore();

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [deckA, deckB, stateA, stateB]);

  const bpmDelta =
    stateA.hasTrack && stateB.hasTrack
      ? Math.abs(stateA.currentBpm - stateB.currentBpm)
      : null;

  return (
    <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-obsidian/90 backdrop-blur-xl">
      <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-1.5 font-mono text-[10px]">
        <span className="uppercase tracking-[0.18em] text-zinc-400">
          Dual Beatmatch Grid
        </span>
        {bpmDelta !== null ? (
          <span
            className={`rounded-full px-2 py-0.5 text-[9px] uppercase tracking-[0.14em] ${
              bpmDelta < 0.25
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'bg-white/[0.05] text-zinc-400'
            }`}
          >
            {bpmDelta < 0.25 ? 'BPM LOCKED' : `Δ ${bpmDelta.toFixed(1)} BPM`}
          </span>
        ) : (
          <span className="text-[9px] uppercase tracking-[0.14em] text-zinc-600">
            Load both decks to align kicks
          </span>
        )}
      </div>
      <canvas ref={canvasRef} className="block h-[96px] w-full sm:h-[108px]" />
    </div>
  );
}

/* ---------- Per-Deck Live LED VU Meter ---------- */
function VerticalVuMeter({ deck, color }: { deck: DeckEngine; color: string }) {
  const segRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const SEGMENTS = 10;

  useEffect(() => {
    let rafId = 0;

    const tick = () => {
      const level = deck.getDeckLevel();
      const litCount = Math.round(level * SEGMENTS);

      for (let i = 0; i < SEGMENTS; i++) {
        const el = segRefs.current[i];
        if (!el) continue;
        // i=0 is bottom, i=9 is top
        const active = i < litCount;
        el.style.opacity = active ? '1' : '0.16';
        el.style.backgroundColor = i >= 8 ? '#fb7185' : color;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [deck, color]);

  return (
    <div
      className="flex h-[100px] flex-col-reverse justify-between gap-[2px] py-0.5"
      aria-hidden="true"
    >
      {Array.from({ length: SEGMENTS }).map((_, idx) => (
        <span
          key={idx}
          ref={(el) => {
            segRefs.current[idx] = el;
          }}
          className="h-[7px] w-[6px] rounded-[1px] transition-opacity duration-75"
          style={{ backgroundColor: idx >= 8 ? '#fb7185' : color, opacity: 0.16 }}
        />
      ))}
    </div>
  );
}

/* ---------- Individual Deck Overview Waveform ---------- */
function DeckWaveform({
  deck,
  state,
  theme,
}: {
  deck: DeckEngine;
  state: DeckSnapshot;
  theme: DeckTheme;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timeReadoutRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    let rafId = 0;

    const draw = () => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      ctx.clearRect(0, 0, width, height);

      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(0, height / 2 - 0.5, width, 1);

      const peaks = state.peaks;
      const duration = state.duration;
      const currentTime = deck.getCurrentTime();
      const progress = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;

      if (timeReadoutRef.current) {
        timeReadoutRef.current.textContent = `${formatTime(currentTime)} / ${formatTime(duration)}`;
      }

      if (peaks.length > 0 && duration > 0) {
        // Active beat-loop highlight region
        if (state.activeLoopBeats !== null && state.loopEnd > state.loopStart) {
          const lx = (state.loopStart / duration) * width;
          const lw = ((state.loopEnd - state.loopStart) / duration) * width;
          ctx.fillStyle = `${theme.hex}24`;
          ctx.fillRect(lx, 0, Math.max(2, lw), height);
          ctx.fillStyle = theme.hex;
          ctx.fillRect(lx, 0, 1.5, height);
          ctx.fillRect(lx + lw - 1.5, 0, 1.5, height);
        }

        const barStep = width / peaks.length;
        const barW = Math.max(1, barStep - 1);
        const playheadX = progress * width;

        for (let i = 0; i < peaks.length; i++) {
          const x = i * barStep;
          const barH = Math.max(3, peaks[i] * (height * 0.8));
          const y = (height - barH) / 2;
          ctx.fillStyle = x <= playheadX ? theme.hex : 'rgba(255,255,255,0.18)';
          ctx.fillRect(x, y, barW, barH);
        }

        // Cue marker
        const cueX = (state.cuePoint / duration) * width;
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.fillRect(cueX - 0.5, 0, 1, height);

        // Hot cue markers
        state.hotCues.forEach((hc, idx) => {
          if (hc === null) return;
          const hx = (hc / duration) * width;
          ctx.fillStyle = theme.hex;
          ctx.fillRect(hx - 1, 0, 2, height);
          ctx.fillStyle = '#08080A';
          ctx.fillRect(hx + 1, 2, 11, 11);
          ctx.fillStyle = theme.hex;
          ctx.font = '600 8px "JetBrains Mono", monospace';
          ctx.fillText(String(idx + 1), hx + 4, 10.5);
        });

        // Glowing playhead
        ctx.save();
        ctx.shadowColor = theme.hex;
        ctx.shadowBlur = 10;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(playheadX - 1, 0, 2, height);
        ctx.restore();
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('DROP MP3 / WAV OR LOAD FROM SET CRATE', width / 2, height / 2);
        ctx.textAlign = 'start';
        ctx.textBaseline = 'alphabetic';
      }

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [
    deck,
    state.peaks,
    state.duration,
    state.cuePoint,
    state.hotCues,
    state.activeLoopBeats,
    state.loopStart,
    state.loopEnd,
    theme.hex,
  ]);

  const handleSeek = (event: React.MouseEvent<HTMLCanvasElement>) => {
    if (!state.hasTrack || state.duration <= 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    deck.seek(ratio * state.duration);
  };

  return (
    <div className="space-y-1">
      <div className="relative overflow-hidden rounded-lg border border-white/[0.08] bg-obsidian/90">
        <canvas
          ref={canvasRef}
          onClick={handleSeek}
          className={`block h-[60px] w-full ${state.hasTrack ? 'cursor-pointer' : 'cursor-default'}`}
        />
      </div>
      <div className="flex items-center justify-between font-mono text-[10px] text-zinc-500">
        <span ref={timeReadoutRef} className="tabular-nums">
          0:00.0 / 0:00.0
        </span>
        <span className="uppercase tracking-[0.14em]">
          {state.activeLoopBeats !== null
            ? `LOOP ${formatBeatLabel(state.activeLoopBeats)} BT`
            : state.isLooping
            ? 'TRACK LOOP'
            : 'ONE-SHOT'}
        </span>
      </div>
    </div>
  );
}

/* ---------- Interactive Draggable Vinyl Jog Wheel ---------- */
function JogWheel({
  deck,
  state,
  theme,
}: {
  deck: DeckEngine;
  state: DeckSnapshot;
  theme: DeckTheme;
}) {
  const platterRef = useRef<HTMLDivElement | null>(null);
  const angleRef = useRef(0);
  const dragStateRef = useRef<{ active: boolean; lastX: number }>({ active: false, lastX: 0 });
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const spin = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      if (state.isPlaying && !dragStateRef.current.active) {
        angleRef.current =
          (angleRef.current + dt * 115 * (state.playbackRate + state.nudgeDelta)) % 360;
        if (platterRef.current) {
          platterRef.current.style.transform = `rotate(${angleRef.current.toFixed(2)}deg)`;
        }
      }

      rafId = window.requestAnimationFrame(spin);
    };

    rafId = window.requestAnimationFrame(spin);
    return () => window.cancelAnimationFrame(rafId);
  }, [state.isPlaying, state.playbackRate, state.nudgeDelta]);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!state.hasTrack) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = { active: true, lastX: e.clientX };
    setDragging(true);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active || !state.hasTrack) return;
    const dx = e.clientX - dragStateRef.current.lastX;
    dragStateRef.current.lastX = e.clientX;
    angleRef.current = (angleRef.current + dx * 1.4) % 360;
    if (platterRef.current) {
      platterRef.current.style.transform = `rotate(${angleRef.current.toFixed(2)}deg)`;
    }
    // Smooth horizontal scrub: 1px ≈ 0.015s
    deck.scrubBy(dx * 0.015);
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active) return;
    dragStateRef.current.active = false;
    setDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if already released
    }
  };

  return (
    <div
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      title={state.hasTrack ? 'Drag horizontally to scrub / nudge track' : 'Load a track to jog'}
      className={`relative flex h-28 w-28 shrink-0 touch-none select-none items-center justify-center rounded-full border bg-[#0b0b0f] shadow-[inset_0_0_24px_rgba(0,0,0,0.9),0_10px_28px_rgba(0,0,0,0.65)] transition-colors sm:h-32 sm:w-32 ${
        dragging
          ? theme.activeBorder
          : state.hasTrack
          ? 'cursor-grab border-white/10 active:cursor-grabbing'
          : 'border-white/[0.07]'
      }`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-1 rounded-full border border-dashed"
        style={{
          borderColor: state.isPlaying || dragging ? theme.hex : 'rgba(255,255,255,0.12)',
          opacity: state.isPlaying || dragging ? 0.6 : 0.35,
        }}
      />

      <div
        ref={platterRef}
        className="pointer-events-none relative flex h-[86%] w-[86%] items-center justify-center overflow-hidden rounded-full border border-white/10"
        style={{
          background:
            'repeating-radial-gradient(circle at center, #0e0e12 0px, #0e0e12 2px, #191920 3px, #0c0c10 4px)',
        }}
      >
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              'conic-gradient(from 0deg, transparent 0deg, rgba(255,255,255,0.09) 40deg, transparent 82deg, transparent 180deg, rgba(255,255,255,0.06) 220deg, transparent 260deg)',
          }}
        />
        <div
          className="relative flex h-[54%] w-[54%] items-center justify-center overflow-hidden rounded-full border border-white/20 shadow-lg"
          style={{
            background: `radial-gradient(circle at 35% 30%, ${theme.hex}33 0%, #111115 75%)`,
          }}
        >
          {state.artworkUrl ? (
            <img
              src={state.artworkUrl}
              alt={state.title || `Deck ${state.id} art`}
              className="h-full w-full object-cover"
              draggable={false}
            />
          ) : (
            <div className="flex flex-col items-center justify-center text-center">
              <span className="font-mono text-base font-semibold" style={{ color: theme.hex }}>
                {state.id}
              </span>
              <span className="font-mono text-[7px] uppercase tracking-[0.14em] text-zinc-400">
                {state.hasTrack ? 'DRAG' : 'EMPTY'}
              </span>
            </div>
          )}
          <span className="absolute h-2 w-2 rounded-full bg-obsidian ring-1 ring-white/30" />
        </div>
      </div>

      {state.isPlaying && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full"
          style={{ boxShadow: `0 0 24px ${theme.dimHex}` }}
        />
      )}
    </div>
  );
}

/* ---------- Deck Column ---------- */
interface DeckColumnProps {
  deck: DeckEngine;
  state: DeckSnapshot;
  otherState: DeckSnapshot;
  starterLoop: StarterLoopType;
  theme: DeckTheme;
  showKeyHints: boolean;
  onBeforeAudio: () => Promise<void>;
}

function DeckColumn({
  deck,
  state,
  otherState,
  starterLoop,
  theme,
  showKeyHints,
  onBeforeAudio,
}: DeckColumnProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const tapTimesRef = useRef<number[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const [editingBpm, setEditingBpm] = useState(false);
  const [bpmDraft, setBpmDraft] = useState('');
  const [tapCount, setTapCount] = useState(0);

  const pitchPct = (state.playbackRate - 1) * 100;

  const handleLoadFile = async (file: File) => {
    await onBeforeAudio();
    await deck.loadFile(file);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragOver(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void handleLoadFile(file);
  };

  const handleStarterLoad = async () => {
    await onBeforeAudio();
    await deck.loadStarterLoop(starterLoop);
  };

  const handlePlayToggle = async () => {
    if (!state.hasTrack) {
      await handleStarterLoad();
      deck.play();
      return;
    }
    await onBeforeAudio();
    deck.togglePlay();
  };

  const handleTapBpm = () => {
    const now = performance.now();
    const prev = tapTimesRef.current;
    // Reset sequence if > 2.2s idle
    const next = prev.length > 0 && now - prev[prev.length - 1] > 2200 ? [now] : [...prev, now];
    const trimmed = next.slice(-4);
    tapTimesRef.current = trimmed;
    setTapCount(trimmed.length);

    if (trimmed.length >= 2) {
      let sum = 0;
      for (let i = 1; i < trimmed.length; i++) {
        sum += trimmed[i] - trimmed[i - 1];
      }
      const avgMs = sum / (trimmed.length - 1);
      if (avgMs > 0) {
        deck.setBaseBpm(60000 / avgMs);
      }
    }
    if (trimmed.length === 4) {
      window.setTimeout(() => setTapCount(0), 600);
    }
  };

  const commitBpmInput = () => {
    const parsed = Number.parseFloat(bpmDraft);
    if (Number.isFinite(parsed) && parsed >= 60 && parsed <= 200) {
      deck.setTargetBpm(parsed);
    }
    setEditingBpm(false);
  };

  return (
    <section
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
      className={`relative flex flex-col gap-3.5 rounded-2xl border bg-surface/65 p-4 backdrop-blur-xl transition-colors duration-200 ${
        isDragOver ? theme.activeBorder : 'border-white/[0.08]'
      }`}
    >
      {isDragOver && (
        <div
          className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center rounded-2xl bg-obsidian/80 backdrop-blur-sm"
          style={{ border: `1px dashed ${theme.hex}` }}
        >
          <span className={`font-mono text-xs uppercase tracking-[0.2em] ${theme.text}`}>
            Drop Audio onto Deck {state.id}
          </span>
        </div>
      )}

      {/* Track Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em]">
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: theme.hex }} />
            <span className={theme.text}>Deck {state.id}</span>
            {state.nudgeDelta !== 0 && (
              <span className="rounded bg-white/10 px-1 py-[1px] text-[8px] text-white">
                BEND {state.nudgeDelta > 0 ? '+' : '-'}
              </span>
            )}
          </div>
          <h2 className="mt-0.5 truncate text-sm font-medium text-white sm:text-base">
            {state.hasTrack ? state.title : 'No Track Loaded'}
          </h2>
          <p className="truncate text-[11px] text-zinc-500">
            {state.hasTrack ? state.artist : 'Drop MP3/WAV or pick from Set Crate'}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/mpeg,audio/wav,audio/mp3,.mp3,.wav"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleLoadFile(file);
              e.target.value = '';
            }}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={state.isLoading}
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-obsidian/70 px-2 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-zinc-300 transition-colors hover:border-white/25 hover:text-white disabled:opacity-50"
          >
            <Upload className="h-3 w-3" />
            <span className="hidden sm:inline">Load</span>
          </button>
          <button
            type="button"
            onClick={() => void handleStarterLoad()}
            disabled={state.isLoading}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors disabled:opacity-50 ${theme.border} ${theme.bgSoft} ${theme.text}`}
          >
            {state.isLoading ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Disc3 className="h-3 w-3" />
            )}
            <span className="hidden sm:inline">Loop</span>
          </button>
        </div>
      </div>

      {/* Jog Wheel + Dedicated BPM & Tempo Readout */}
      <div className="flex items-center gap-3.5">
        <JogWheel deck={deck} state={state} theme={theme} />

        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {/* Digital BPM Display + Step Controls */}
          <div className="rounded-xl border border-white/[0.08] bg-obsidian/80 p-2.5">
            <div className="flex items-center justify-between gap-1">
              <button
                type="button"
                onClick={() => deck.setTargetBpm(state.currentBpm - 0.5)}
                disabled={!state.hasTrack}
                className="flex h-6 w-6 items-center justify-center rounded border border-white/10 bg-white/[0.04] font-mono text-xs text-zinc-300 hover:border-white/25 hover:text-white disabled:opacity-35"
                title="Decrease tempo by 0.5 BPM"
              >
                -
              </button>

              {editingBpm ? (
                <input
                  type="number"
                  step="0.1"
                  min={60}
                  max={200}
                  autoFocus
                  value={bpmDraft}
                  onChange={(e) => setBpmDraft(e.target.value)}
                  onBlur={commitBpmInput}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitBpmInput();
                    if (e.key === 'Escape') setEditingBpm(false);
                  }}
                  className="w-20 rounded border border-white/25 bg-surface px-1.5 py-0.5 text-center font-mono text-sm font-semibold tabular-nums text-white focus:outline-none"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setBpmDraft(state.currentBpm.toFixed(1));
                    setEditingBpm(true);
                  }}
                  title="Click to type a custom target BPM"
                  className="text-center font-mono transition-colors hover:brightness-125"
                >
                  <span
                    className="block text-xl font-semibold leading-none tabular-nums"
                    style={{ color: state.hasTrack ? theme.hex : '#52525b' }}
                  >
                    {state.currentBpm.toFixed(1)}
                  </span>
                  <span className="mt-0.5 block text-[8px] uppercase tracking-[0.18em] text-zinc-500">
                    BPM · Base {state.baseBpm.toFixed(0)}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => deck.setTargetBpm(state.currentBpm + 0.5)}
                disabled={!state.hasTrack}
                className="flex h-6 w-6 items-center justify-center rounded border border-white/10 bg-white/[0.04] font-mono text-xs text-zinc-300 hover:border-white/25 hover:text-white disabled:opacity-35"
                title="Increase tempo by 0.5 BPM"
              >
                +
              </button>
            </div>

            <div className="mt-2 flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleTapBpm}
                className="flex-1 rounded border border-white/10 bg-white/[0.04] py-1 font-mono text-[9px] uppercase tracking-[0.14em] text-zinc-300 transition-colors hover:border-white/25 hover:text-white"
                title="Tap 4 times in rhythm to set Base BPM"
              >
                {tapCount > 0 ? `TAP ${tapCount}/4` : 'TAP'}
              </button>
              <button
                type="button"
                onClick={() => deck.syncTo(otherState.currentBpm)}
                disabled={!state.hasTrack || !otherState.hasTrack}
                className={`flex-1 rounded border py-1 font-mono text-[9px] uppercase tracking-[0.14em] transition-colors disabled:opacity-35 ${theme.border} ${theme.bgSoft} ${theme.text}`}
                title={`Match Deck ${otherState.id} BPM (${otherState.currentBpm.toFixed(1)})`}
              >
                SYNC
              </button>
            </div>
          </div>

          {/* Momentary Pitch Bend (- / +) */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onPointerDown={() => deck.nudgeTempo(-0.045)}
              onPointerUp={() => deck.nudgeTempo(0)}
              onPointerLeave={() => deck.nudgeTempo(0)}
              onPointerCancel={() => deck.nudgeTempo(0)}
              disabled={!state.hasTrack}
              className={`flex items-center justify-center gap-1 rounded-lg border py-1.5 font-mono text-[9px] uppercase tracking-[0.12em] transition-colors disabled:opacity-35 ${
                state.nudgeDelta < 0
                  ? `${theme.activeBorder} ${theme.bgSoft} text-white`
                  : 'border-white/10 bg-obsidian/70 text-zinc-400 hover:border-white/25 hover:text-zinc-200'
              }`}
              title="Hold to momentarily slow track down and align beats"
            >
              <span>BEND -</span>
              <KeyHint label={theme.bendKeys[0]} show={showKeyHints} />
            </button>
            <button
              type="button"
              onPointerDown={() => deck.nudgeTempo(0.045)}
              onPointerUp={() => deck.nudgeTempo(0)}
              onPointerLeave={() => deck.nudgeTempo(0)}
              onPointerCancel={() => deck.nudgeTempo(0)}
              disabled={!state.hasTrack}
              className={`flex items-center justify-center gap-1 rounded-lg border py-1.5 font-mono text-[9px] uppercase tracking-[0.12em] transition-colors disabled:opacity-35 ${
                state.nudgeDelta > 0
                  ? `${theme.activeBorder} ${theme.bgSoft} text-white`
                  : 'border-white/10 bg-obsidian/70 text-zinc-400 hover:border-white/25 hover:text-zinc-200'
              }`}
              title="Hold to momentarily speed track up and align beats"
            >
              <span>BEND +</span>
              <KeyHint label={theme.bendKeys[1]} show={showKeyHints} />
            </button>
          </div>
        </div>
      </div>

      {/* Overview Waveform */}
      <DeckWaveform deck={deck} state={state} theme={theme} />

      {/* Tempo Fader (±16%) */}
      <div className="flex items-center gap-2.5 rounded-lg border border-white/[0.06] bg-obsidian/65 px-3 py-1.5">
        <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-zinc-500">
          Tempo ±16%
        </span>
        <input
          type="range"
          min={0.84}
          max={1.16}
          step={0.001}
          value={state.playbackRate}
          onChange={(e) => deck.setPlaybackRate(Number(e.target.value))}
          onDoubleClick={() => deck.resetTempo()}
          aria-label={`Deck ${state.id} tempo`}
          className="studio-slider flex-1"
        />
        <button
          type="button"
          onClick={() => deck.resetTempo()}
          className="inline-flex items-center gap-1 font-mono text-[10px] tabular-nums text-zinc-300 hover:text-white"
          title="Reset tempo to 0.0%"
        >
          {pitchPct >= 0 ? `+${pitchPct.toFixed(1)}%` : `${pitchPct.toFixed(1)}%`}
          <RotateCcw className="h-2.5 w-2.5 text-zinc-500" />
        </button>
      </div>

      {/* Auto-Loop Pad Strip */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.16em] text-zinc-500">
          <span className="inline-flex items-center gap-1.5">
            Beat Loop <KeyHint label={`${theme.loopKey}=4`} show={showKeyHints} />
          </span>
          {state.activeLoopBeats !== null && (
            <button
              type="button"
              onClick={() => deck.clearLoop()}
              className="rounded border border-rose-400/50 bg-rose-500/20 px-1.5 py-0.5 text-[8px] font-semibold text-rose-200 hover:bg-rose-500/30"
            >
              EXIT LOOP
            </button>
          )}
        </div>
        <div className="grid grid-cols-6 gap-1.5">
          {LOOP_BEAT_OPTIONS.map((beats) => {
            const active = state.activeLoopBeats === beats;
            return (
              <button
                key={beats}
                type="button"
                disabled={!state.hasTrack}
                onClick={() => deck.toggleLoop(beats)}
                className={`rounded-md border py-1.5 font-mono text-[10px] transition-all disabled:opacity-35 ${
                  active
                    ? `${theme.activeBorder} ${theme.bgSoft} text-white`
                    : 'border-white/[0.08] bg-obsidian/70 text-zinc-400 hover:border-white/25 hover:text-zinc-200'
                }`}
              >
                {formatBeatLabel(beats)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Transport Buttons */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => void handlePlayToggle()}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border px-3 py-2 font-mono text-xs uppercase tracking-[0.14em] transition-all"
          style={{
            borderColor: state.isPlaying ? theme.hex : 'rgba(255,255,255,0.12)',
            backgroundColor: state.isPlaying ? `${theme.hex}22` : 'rgba(8,8,10,0.75)',
            color: state.isPlaying ? '#ffffff' : '#e4e4e7',
            boxShadow: state.isPlaying ? theme.glow : undefined,
          }}
        >
          {state.isPlaying ? (
            <>
              <Pause className="h-3.5 w-3.5" style={{ color: theme.hex }} />
              Pause
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5 fill-current" />
              Play
            </>
          )}
          <KeyHint label={theme.hotkeyPlay} show={showKeyHints} />
        </button>

        <button
          type="button"
          onClick={() => deck.cue()}
          disabled={!state.hasTrack}
          className="rounded-xl border border-white/10 bg-obsidian/75 px-3 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-zinc-300 transition-colors hover:border-white/25 hover:text-white disabled:opacity-35"
        >
          Cue
        </button>

        <button
          type="button"
          onClick={() => deck.toggleTrackLoop()}
          disabled={!state.hasTrack}
          className={`rounded-xl border p-2 transition-colors disabled:opacity-35 ${
            state.isLooping
              ? `${theme.activeBorder} ${theme.bgSoft} ${theme.text}`
              : 'border-white/10 bg-obsidian/75 text-zinc-400 hover:border-white/25 hover:text-white'
          }`}
          title="Toggle full-track loop"
        >
          <Repeat className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* 4 Hot Cue Pads */}
      <div className="grid grid-cols-4 gap-1.5">
        {state.hotCues.map((cueTime, idx) => {
          const isSet = cueTime !== null;
          return (
            <button
              key={idx}
              type="button"
              disabled={!state.hasTrack}
              onClick={(e) => deck.triggerHotCue(idx, e.shiftKey)}
              title={
                isSet
                  ? `Jump to ${formatTime(cueTime)} (Shift+Click to clear)`
                  : `Set Hot Cue ${idx + 1}`
              }
              className={`flex flex-col items-center justify-center rounded-lg border py-1.5 font-mono transition-all disabled:opacity-35 ${
                isSet
                  ? `${theme.activeBorder} ${theme.bgSoft} text-white`
                  : 'border-white/[0.08] bg-obsidian/70 text-zinc-500 hover:border-white/20 hover:text-zinc-300'
              }`}
            >
              <span className="inline-flex items-center gap-1 text-[9px] font-semibold">
                C{idx + 1}
                <KeyHint label={theme.hotCueKeys[idx]} show={showKeyHints} />
              </span>
              <span className="mt-0.5 text-[8px] tabular-nums opacity-75">
                {isSet ? formatTime(cueTime) : 'EMPTY'}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/* ---------- Center Mixer Strip ---------- */
function MixerChannelStrip({
  label,
  deck,
  state,
  theme,
  showKeyHints,
}: {
  label: string;
  deck: DeckEngine;
  state: DeckSnapshot;
  theme: DeckTheme;
  showKeyHints: boolean;
}) {
  const bands: Array<{ id: EqBand; name: string }> = [
    { id: 'high', name: 'HI' },
    { id: 'mid', name: 'MID' },
    { id: 'low', name: 'LO' },
  ];

  const filterLabel =
    Math.abs(state.filter) < 0.04
      ? 'OFF'
      : state.filter < 0
      ? `LPF`
      : `HPF`;

  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-white/[0.07] bg-obsidian/65 p-2.5">
      <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em]">
        <span className={theme.text}>{label}</span>
        <span className="text-[9px] tabular-nums text-zinc-500">
          {Math.round(state.channelVolume * 100)}%
        </span>
      </div>

      {/* 3-Band EQ + Kills */}
      {bands.map((band) => {
        const isKilled = state.kills[band.id];
        return (
          <div key={band.id} className="space-y-1">
            <div className="flex items-center justify-between font-mono text-[8px]">
              <span className="text-zinc-500">{band.name}</span>
              <button
                type="button"
                onClick={() => deck.toggleKill(band.id)}
                className={`inline-flex items-center gap-1 rounded border px-1 py-0.5 uppercase tracking-wider transition-colors ${
                  isKilled
                    ? 'border-rose-400/60 bg-rose-500/25 text-rose-200'
                    : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:border-white/25 hover:text-zinc-200'
                }`}
              >
                KILL
                <KeyHint label={theme.killKeys[band.id]} show={showKeyHints} />
              </button>
            </div>
            <input
              type="range"
              min={-12}
              max={12}
              step={0.5}
              value={state.eq[band.id]}
              onChange={(e) => deck.setEQ(band.id, Number(e.target.value))}
              onDoubleClick={() => deck.setEQ(band.id, 0)}
              aria-label={`Deck ${state.id} ${band.name} EQ`}
              className="studio-slider w-full"
            />
          </div>
        );
      })}

      {/* Bi-directional Filter */}
      <div className="space-y-1 border-t border-white/[0.06] pt-2">
        <div className="flex items-center justify-between font-mono text-[8px]">
          <span className="text-zinc-500">FILTER</span>
          <span className={Math.abs(state.filter) >= 0.04 ? theme.text : 'text-zinc-600'}>
            {filterLabel}
          </span>
        </div>
        <input
          type="range"
          min={-1}
          max={1}
          step={0.01}
          value={state.filter}
          onChange={(e) => deck.setFilter(Number(e.target.value))}
          onDoubleClick={() => deck.setFilter(0)}
          aria-label={`Deck ${state.id} filter`}
          className="studio-slider w-full"
        />
      </div>

      {/* 3/4-Beat Echo FX */}
      <div className="space-y-1 border-t border-white/[0.06] pt-2">
        <div className="flex items-center justify-between gap-1">
          <button
            type="button"
            onClick={() => deck.toggleEcho()}
            className={`inline-flex flex-1 items-center justify-center gap-1 rounded border py-0.5 font-mono text-[8px] uppercase tracking-wider transition-colors ${
              state.echoEnabled
                ? `${theme.activeBorder} ${theme.bgSoft} text-white`
                : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:border-white/25 hover:text-zinc-200'
            }`}
            title="Tempo-synced 3/4-beat Echo FX (leave on while pausing for Echo Out)"
          >
            ECHO
            <KeyHint label={theme.echoKey} show={showKeyHints} />
          </button>
        </div>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={state.echoWet}
          onChange={(e) => deck.setEchoWet(Number(e.target.value))}
          aria-label={`Deck ${state.id} echo mix`}
          className="studio-slider w-full"
          title={`Echo Wet/Dry: ${Math.round(state.echoWet * 100)}%`}
        />
      </div>

      {/* Vertical Channel Volume Fader + Live LED VU Meter */}
      <div className="flex items-center justify-center gap-3 border-t border-white/[0.06] pt-3">
        <div className="relative flex h-[106px] w-7 items-center justify-center">
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={state.channelVolume}
            onChange={(e) => deck.setChannelVolume(Number(e.target.value))}
            onDoubleClick={() => deck.setChannelVolume(0.9)}
            aria-label={`Deck ${state.id} volume fader`}
            className={`vertical-fader ${theme.faderClass}`}
          />
        </div>
        <VerticalVuMeter deck={deck} color={theme.hex} />
      </div>
    </div>
  );
}

/* ---------- Collapsible Set Crate Drawer ---------- */
function SetCrate({
  tracks,
  onAddFiles,
  onRemove,
  onLoadToDeck,
}: {
  tracks: CrateTrack[];
  onAddFiles: (files: FileList | File[]) => void;
  onRemove: (id: string) => void;
  onLoadToDeck: (track: CrateTrack, deckId: 'A' | 'B') => void;
}) {
  const [open, setOpen] = useState(true);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files?.length) {
      onAddFiles(e.dataTransfer.files);
      setOpen(true);
    }
  };

  return (
    <section
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      className={`rounded-2xl border bg-surface/65 backdrop-blur-xl transition-colors ${
        dragOver ? 'border-cyan-400/60' : 'border-white/[0.08]'
      }`}
    >
      <div className="flex items-center justify-between px-4 py-3">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-300 hover:text-white"
        >
          {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          <span>Set Crate</span>
          <span className="rounded-full bg-white/[0.07] px-2 py-0.5 text-[9px] text-zinc-400">
            {tracks.length}
          </span>
        </button>

        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            multiple
            accept="audio/mpeg,audio/wav,audio/mp3,.mp3,.wav"
            onChange={(e) => {
              if (e.target.files?.length) {
                onAddFiles(e.target.files);
                setOpen(true);
              }
              e.target.value = '';
            }}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-obsidian/70 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-300 transition-colors hover:border-white/25 hover:text-white"
          >
            <FolderPlus className="h-3 w-3 text-cyan-400" />
            Add Audio Files
          </button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="overflow-hidden border-t border-white/[0.06]"
          >
            <div className="max-h-52 divide-y divide-white/[0.05] overflow-y-auto px-2 py-1">
              {tracks.map((track) => (
                <div
                  key={track.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-2 transition-colors hover:bg-white/[0.03]"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-zinc-100">{track.title}</p>
                    <p className="truncate font-mono text-[10px] text-zinc-500">
                      {track.artist} · {track.durationLabel}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onLoadToDeck(track, 'A')}
                      className="rounded border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-cyan-300 hover:bg-cyan-400/20"
                    >
                      Load A
                    </button>
                    <button
                      type="button"
                      onClick={() => onLoadToDeck(track, 'B')}
                      className="rounded border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-amber-300 hover:bg-amber-400/20"
                    >
                      Load B
                    </button>
                    {track.kind === 'file' && (
                      <button
                        type="button"
                        onClick={() => onRemove(track.id)}
                        aria-label={`Remove ${track.title}`}
                        className="rounded p-1 text-zinc-600 transition-colors hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <div className="border-t border-white/[0.05] px-4 py-1.5 font-mono text-[9px] tracking-[0.12em] text-zinc-600">
              Drag &amp; drop multiple MP3/WAV files anywhere onto this crate to build a live set.
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

/* ---------- Main Booth Room ---------- */
export function BoothRoom() {
  const {
    initAudio,
    stopPreview,
    crossfader,
    setCrossfader,
    isRecording,
    recordingStartedAt,
    toggleRecording,
    deckA,
    deckB,
    deckAState,
    deckBState,
    crateTracks,
    addCrateFiles,
    removeCrateTrack,
    triggerSamplerPad,
  } = useStudio();

  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [showKeyHints, setShowKeyHints] = useState(true);
  const [flashPad, setFlashPad] = useState<SamplerPadId | null>(null);
  const [recElapsedMs, setRecElapsedMs] = useState(0);
  const flashTimerRef = useRef<number | null>(null);

  const ensureReadyForDeck = useCallback(async () => {
    stopPreview();
    await initAudio();
  }, [initAudio, stopPreview]);

  const firePad = useCallback(
    (pad: SamplerPadId) => {
      void triggerSamplerPad(pad);
      setFlashPad(pad);
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
      flashTimerRef.current = window.setTimeout(() => {
        setFlashPad(null);
        flashTimerRef.current = null;
      }, 170);
    },
    [triggerSamplerPad]
  );

  useEffect(() => {
    if (!isRecording || recordingStartedAt === null) {
      setRecElapsedMs(0);
      return;
    }
    const update = () => setRecElapsedMs(Date.now() - recordingStartedAt);
    update();
    const interval = window.setInterval(update, 250);
    return () => window.clearInterval(interval);
  }, [isRecording, recordingStartedAt]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  const handleLoadBothLoops = async () => {
    await ensureReadyForDeck();
    await Promise.all([
      deckA.loadStarterLoop('deep-analog'),
      deckB.loadStarterLoop('french-filter'),
    ]);
  };

  const handleLoadCrateToDeck = async (track: CrateTrack, deckId: 'A' | 'B') => {
    await ensureReadyForDeck();
    const targetDeck = deckId === 'A' ? deckA : deckB;
    if (track.kind === 'starter' && track.starterType) {
      await targetDeck.loadStarterLoop(track.starterType);
    } else if (track.file) {
      await targetDeck.loadFile(track.file);
    }
  };

  // Full DJ Keyboard Mapping (active in The Booth, ignoring inputs)
  useEffect(() => {
    const isTypingTarget = (target: EventTarget | null) => {
      const el = target as HTMLElement | null;
      return Boolean(
        el &&
          (el.tagName === 'INPUT' ||
            el.tagName === 'TEXTAREA' ||
            el.tagName === 'SELECT' ||
            el.isContentEditable)
      );
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      const key = event.key;
      const lower = key.toLowerCase();

      if (key === '?') {
        event.preventDefault();
        setShortcutsOpen((prev) => !prev);
        return;
      }

      // Sampler pads
      if (key === 'F1' || lower === 'r') {
        event.preventDefault();
        firePad('kick');
        return;
      }
      if (key === 'F2' || lower === 't') {
        event.preventDefault();
        firePad('clap');
        return;
      }
      if (key === 'F3' || lower === 'y') {
        event.preventDefault();
        firePad('chop');
        return;
      }
      if (key === 'F4' || lower === 'u') {
        event.preventDefault();
        firePad('riser');
        return;
      }

      // Transport Play/Pause
      if (lower === 'q') {
        event.preventDefault();
        void (async () => {
          await ensureReadyForDeck();
          if (!deckA.getSnapshot().hasTrack) {
            await deckA.loadStarterLoop('deep-analog');
          }
          deckA.togglePlay();
        })();
        return;
      }
      if (lower === 'p') {
        event.preventDefault();
        void (async () => {
          await ensureReadyForDeck();
          if (!deckB.getSnapshot().hasTrack) {
            await deckB.loadStarterLoop('french-filter');
          }
          deckB.togglePlay();
        })();
        return;
      }

      // Momentary Pitch Bend (A/D for Deck A, J/L for Deck B)
      if (!event.repeat) {
        if (lower === 'a') {
          event.preventDefault();
          deckA.nudgeTempo(-0.045);
          return;
        }
        if (lower === 'd') {
          event.preventDefault();
          deckA.nudgeTempo(0.045);
          return;
        }
        if (lower === 'j') {
          event.preventDefault();
          deckB.nudgeTempo(-0.045);
          return;
        }
        if (lower === 'l') {
          event.preventDefault();
          deckB.nudgeTempo(0.045);
          return;
        }
      }

      // Echo FX toggles (E / I)
      if (lower === 'e') {
        event.preventDefault();
        deckA.toggleEcho();
        return;
      }
      if (lower === 'i') {
        event.preventDefault();
        deckB.toggleEcho();
        return;
      }

      // Quick 4-beat loop toggles (F / K)
      if (lower === 'f') {
        event.preventDefault();
        deckA.toggleLoop(4);
        return;
      }
      if (lower === 'k') {
        event.preventDefault();
        deckB.toggleLoop(4);
        return;
      }

      // Hot Cues Deck A (1-4) & Deck B (7-0)
      if (key >= '1' && key <= '4') {
        event.preventDefault();
        deckA.triggerHotCue(Number(key) - 1, event.shiftKey);
        return;
      }
      const deckBHotMap: Record<string, number> = { '7': 0, '8': 1, '9': 2, '0': 3 };
      if (key in deckBHotMap) {
        event.preventDefault();
        deckB.triggerHotCue(deckBHotMap[key], event.shiftKey);
        return;
      }

      // EQ Kills
      const killMapA: Record<string, EqBand> = { z: 'low', x: 'mid', c: 'high' };
      if (lower in killMapA) {
        event.preventDefault();
        deckA.toggleKill(killMapA[lower]);
        return;
      }
      const killMapB: Record<string, EqBand> = { b: 'low', n: 'mid', m: 'high' };
      if (lower in killMapB) {
        event.preventDefault();
        deckB.toggleKill(killMapB[lower]);
        return;
      }

      // Crossfader nudge & center
      if (key === 'ArrowLeft') {
        event.preventDefault();
        setCrossfader(crossfader - 0.12);
        return;
      }
      if (key === 'ArrowRight') {
        event.preventDefault();
        setCrossfader(crossfader + 0.12);
        return;
      }
      if (key === ' ') {
        event.preventDefault();
        setCrossfader(0);
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      const lower = event.key.toLowerCase();
      if (lower === 'a' || lower === 'd') {
        deckA.nudgeTempo(0);
      } else if (lower === 'j' || lower === 'l') {
        deckB.nudgeTempo(0);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [crossfader, deckA, deckB, ensureReadyForDeck, firePad, setCrossfader]);

  const fadeLabel =
    Math.abs(crossfader) < 0.05
      ? 'CENTER'
      : crossfader < 0
      ? `A ${Math.round(Math.abs(crossfader) * 100)}%`
      : `B ${Math.round(crossfader * 100)}%`;

  return (
    <div className="mx-auto w-full max-w-[1280px] space-y-4 pb-10">
      {/* Booth Header */}
      <div className="flex flex-col gap-3 border-b border-white/[0.07] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3 py-0.5 font-mono text-[10px] uppercase tracking-[0.2em] text-cyan-300">
            <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
            02 // Pro 2-Deck DJ Console
          </span>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            The Booth
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowKeyHints((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[10px] uppercase tracking-[0.12em] transition-colors ${
              showKeyHints
                ? 'border-cyan-400/40 bg-cyan-400/10 text-cyan-200'
                : 'border-white/10 bg-surface/75 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Key Hints: {showKeyHints ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            onClick={() => void handleLoadBothLoops()}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-surface/75 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-200 transition-colors hover:border-cyan-400/40 hover:text-white"
          >
            <Disc3 className="h-3 w-3 text-cyan-400" />
            Load Both Loops
          </button>

          <button
            type="button"
            onClick={() => setShortcutsOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-surface/75 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-300 transition-colors hover:border-white/25 hover:text-white"
            title="Show keyboard shortcuts (?)"
          >
            <Keyboard className="h-3 w-3" />
            <span className="hidden sm:inline">Shortcuts</span>
            <kbd className="rounded bg-white/10 px-1 py-0.5 text-[9px]">?</kbd>
          </button>
        </div>
      </div>

      {/* Top Stacked Beatmatch Display */}
      <BeatmatchDisplay
        deckA={deckA}
        deckB={deckB}
        stateA={deckAState}
        stateB={deckBState}
      />

      {/* Main 3-Column Pro Console */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_272px_minmax(0,1fr)]">
        <DeckColumn
          deck={deckA}
          state={deckAState}
          otherState={deckBState}
          starterLoop="deep-analog"
          theme={DECK_THEMES.A}
          showKeyHints={showKeyHints}
          onBeforeAudio={ensureReadyForDeck}
        />

        {/* Center Pro Mixer */}
        <section className="flex flex-col justify-between gap-3 rounded-2xl border border-white/[0.08] bg-surface/70 p-3.5 backdrop-blur-xl">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-400">
              Mixer
            </span>
            <button
              type="button"
              onClick={() => void toggleRecording()}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] transition-all ${
                isRecording
                  ? 'border-rose-400/70 bg-rose-500/20 text-rose-200 shadow-[0_0_18px_rgba(244,63,94,0.35)]'
                  : 'border-white/10 bg-obsidian/80 text-zinc-300 hover:border-rose-400/40 hover:text-rose-200'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  isRecording ? 'animate-pulse bg-rose-500' : 'bg-rose-500/60'
                }`}
              />
              {isRecording ? `REC ${formatTimer(recElapsedMs)}` : 'REC'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <MixerChannelStrip
              label="CH A"
              deck={deckA}
              state={deckAState}
              theme={DECK_THEMES.A}
              showKeyHints={showKeyHints}
            />
            <MixerChannelStrip
              label="CH B"
              deck={deckB}
              state={deckBState}
              theme={DECK_THEMES.B}
              showKeyHints={showKeyHints}
            />
          </div>

          {/* Equal-Power Crossfader */}
          <div className="space-y-1.5 rounded-xl border border-white/[0.07] bg-obsidian/75 p-3">
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em]">
              <span className="text-cyan-400">A</span>
              <button
                type="button"
                onClick={() => setCrossfader(0)}
                className="text-zinc-300 hover:text-white"
              >
                {fadeLabel}
              </button>
              <span className="text-amber-400">B</span>
            </div>
            <input
              type="range"
              min={-1}
              max={1}
              step={0.01}
              value={crossfader}
              onChange={(e) => setCrossfader(Number(e.target.value))}
              onDoubleClick={() => setCrossfader(0)}
              aria-label="Master crossfader"
              className="studio-slider w-full"
            />
            <div className="flex items-center justify-between font-mono text-[8px] text-zinc-500">
              <span>{showKeyHints ? '[←]' : 'Left'}</span>
              <span>{showKeyHints ? '[Space] Center' : 'Center'}</span>
              <span>{showKeyHints ? '[→]' : 'Right'}</span>
            </div>
          </div>
        </section>

        <DeckColumn
          deck={deckB}
          state={deckBState}
          otherState={deckAState}
          starterLoop="french-filter"
          theme={DECK_THEMES.B}
          showKeyHints={showKeyHints}
          onBeforeAudio={ensureReadyForDeck}
        />
      </div>

      {/* Collapsible Set Crate */}
      <SetCrate
        tracks={crateTracks}
        onAddFiles={addCrateFiles}
        onRemove={removeCrateTrack}
        onLoadToDeck={(track, deckId) => void handleLoadCrateToDeck(track, deckId)}
      />

      {/* Bottom 4-Pad House Sampler */}
      <section className="rounded-2xl border border-white/[0.08] bg-surface/65 p-3.5 backdrop-blur-xl">
        <div className="mb-2.5 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">
          <span>4-Pad House Sampler // Direct to Limiter</span>
          <span className="hidden sm:inline">R · T · Y · U or F1–F4</span>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {SAMPLER_PADS.map((pad) => {
            const flashing = flashPad === pad.id;
            return (
              <button
                key={pad.id}
                type="button"
                onClick={() => firePad(pad.id)}
                className="flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-all duration-100"
                style={{
                  borderColor: flashing ? pad.accent : 'rgba(255,255,255,0.09)',
                  backgroundColor: flashing ? `${pad.accent}28` : 'rgba(8,8,10,0.75)',
                  boxShadow: flashing ? `0 0 22px ${pad.accent}44` : undefined,
                  transform: flashing ? 'scale(0.98)' : 'scale(1)',
                }}
              >
                <div>
                  <span className="block text-xs font-medium text-zinc-100">{pad.label}</span>
                  <span className="block font-mono text-[9px] text-zinc-500">{pad.sub}</span>
                </div>
                <KeyHint label={pad.keyBadge} show={showKeyHints} />
              </button>
            );
          })}
        </div>
      </section>

      <ShortcutModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
}
