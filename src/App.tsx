import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Activity, BookOpen, Volume2, VolumeX } from 'lucide-react';
import { LevelMeter } from './components/LevelMeter';
import { NavigationDock } from './components/NavigationDock';
import { useStudio } from './context/StudioContext';
import { BoothRoom } from './rooms/BoothRoom';
import { ManualRoom } from './rooms/ManualRoom';
import { PantheonRoom } from './rooms/PantheonRoom';
import { ROOMS, type RoomId } from './types/room';

export function App() {
  const [activeRoomId, setActiveRoomId] = useState<RoomId>('pantheon');
  const {
    audioReady,
    initAudio,
    masterVolume,
    setMasterVolume,
    playTestPulse,
    activeTrackInfo,
  } = useStudio();

  const activeRoom = ROOMS.find((room) => room.id === activeRoomId) ?? ROOMS[0];

  const handleEngineClick = () => {
    void initAudio();
  };

  const handleTestPulse = () => {
    void playTestPulse();
  };

  const handleMuteToggle = () => {
    setMasterVolume(masterVolume > 0 ? 0 : 0.8);
  };

  return (
    <div className="relative min-h-screen overflow-x-clip bg-obsidian text-[#f4f4f5]">
      {/* Fixed analog film-grain texture */}
      <div className="club-grain" aria-hidden="true" />

      {/* Dynamic ambient top gradient glow */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-0 h-[520px]"
        animate={{
          background: `radial-gradient(60% 55% at 50% 0%, ${activeRoom.glowColor} 0%, rgba(8, 8, 10, 0) 75%)`,
        }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      />

      {/* Sticky minimal header */}
      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-obsidian/70 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex shrink-0 items-center gap-2.5">
            <span className="relative flex h-2 w-2" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amberClub opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-amberClub" />
            </span>
            <span className="font-mono text-xs font-medium tracking-[0.2em] text-zinc-100 sm:text-sm">
              124 // ARCHIVE
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Interactive audio engine status pill */}
            <button
              type="button"
              onClick={handleEngineClick}
              className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 font-mono text-[10px] tracking-[0.14em] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 sm:px-3 ${
                audioReady
                  ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300'
                  : 'border-white/10 bg-surface/80 text-zinc-400 hover:border-amberClub/40 hover:text-zinc-200'
              }`}
              title={audioReady ? 'Audio engine running' : 'Click to initialize Web Audio engine'}
            >
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                  audioReady ? 'animate-pulse bg-emerald-400' : 'bg-zinc-500'
                }`}
                aria-hidden="true"
              />
              <span className="hidden md:inline">
                {audioReady ? 'AUDIO ENGINE: LIVE' : 'AUDIO ENGINE: STANDBY'}
              </span>
              <span className="md:hidden">{audioReady ? 'LIVE' : 'STANDBY'}</span>
              {audioReady && <LevelMeter />}
            </button>

            {/* Temporary test pulse trigger */}
            <button
              type="button"
              onClick={handleTestPulse}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-surface/80 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-300 transition-colors duration-200 hover:border-amberClub/40 hover:bg-amberClub/10 hover:text-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
              title="Play a warm 124 BPM test synth through the master limiter"
            >
              <Activity className="h-3 w-3 shrink-0" strokeWidth={1.8} />
              <span className="hidden sm:inline">Test Pulse</span>
            </button>

            {/* Master volume control */}
            <div className="hidden items-center gap-2 rounded-full border border-white/10 bg-surface/80 px-3 py-1 sm:flex">
              <button
                type="button"
                onClick={handleMuteToggle}
                aria-label={masterVolume === 0 ? 'Unmute master volume' : 'Mute master volume'}
                className="text-zinc-400 transition-colors hover:text-zinc-100 focus-visible:outline-none"
              >
                {masterVolume === 0 ? (
                  <VolumeX className="h-3.5 w-3.5" strokeWidth={1.8} />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={masterVolume}
                onChange={(e) => setMasterVolume(Number(e.target.value))}
                aria-label="Master volume"
                className="studio-slider w-16 lg:w-20"
              />
              <span className="w-7 text-right font-mono text-[10px] tabular-nums text-zinc-400">
                {Math.round(masterVolume * 100)}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setActiveRoomId(activeRoomId === 'manual' ? 'booth' : 'manual')}
              className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 lg:inline-flex ${
                activeRoomId === 'manual'
                  ? 'border-violet-400/40 bg-violet-400/15 text-violet-200'
                  : 'border-white/10 bg-surface/80 text-zinc-300 hover:border-violet-400/40 hover:text-violet-200'
              }`}
              title="Open DJ Guide & Keyboard Map without interrupting audio"
            >
              <BookOpen className="h-3 w-3 shrink-0" strokeWidth={1.8} />
              <span>DJ Guide</span>
            </button>

            <span className="shrink-0 font-mono text-[11px] tracking-[0.16em] text-zinc-300">
              <span className="hidden sm:inline">ROOM </span>
              <span className={activeRoom.accentText}>{activeRoom.index}</span> / 05
            </span>
          </div>
        </div>
      </header>

      {/* Main room viewport */}
      <main
        className={`relative z-10 mx-auto flex min-h-[calc(100vh-3.5rem)] flex-col px-4 pb-28 pt-8 sm:px-6 ${
          activeRoom.id === 'booth' ? 'max-w-[1320px]' : 'max-w-6xl'
        } ${
          activeRoom.id === 'pantheon' || activeRoom.id === 'booth' || activeRoom.id === 'manual'
            ? 'justify-start'
            : 'justify-center'
        }`}
      >
        <AnimatePresence mode="wait">
          {activeRoom.id === 'pantheon' ? (
            <motion.div
              key="pantheon"
              initial={{ opacity: 0, y: 12, filter: 'blur(8px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              exit={{ opacity: 0, y: -10, filter: 'blur(8px)' }}
              transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
              className="w-full"
            >
              <PantheonRoom />
            </motion.div>
          ) : activeRoom.id === 'booth' ? (
            <motion.div
              key="booth"
              initial={{ opacity: 0, y: 12, filter: 'blur(8px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              exit={{ opacity: 0, y: -10, filter: 'blur(8px)' }}
              transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
              className="w-full"
            >
              <BoothRoom />
            </motion.div>
          ) : activeRoom.id === 'manual' ? (
            <motion.div
              key="manual"
              initial={{ opacity: 0, y: 12, filter: 'blur(8px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              exit={{ opacity: 0, y: -10, filter: 'blur(8px)' }}
              transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
              className="w-full"
            >
              <ManualRoom onOpenBooth={() => setActiveRoomId('booth')} />
            </motion.div>
          ) : (
            <motion.section
              key={activeRoom.id}
              initial={{ opacity: 0, y: 12, filter: 'blur(8px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              exit={{ opacity: 0, y: -10, filter: 'blur(8px)' }}
              transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
              className="mx-auto w-full max-w-3xl"
            >
              <div className="mb-6 flex flex-wrap items-center gap-3">
                <span
                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 font-mono text-[11px] uppercase tracking-[0.18em] ${activeRoom.accentBorder} ${activeRoom.accentPillBg} ${activeRoom.accentText}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${activeRoom.accentDot}`} />
                  {activeRoom.index} // {activeRoom.subtitle}
                </span>

                {activeTrackInfo.isPlaying && (
                  <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-1 font-mono text-[10px] tracking-[0.14em] text-emerald-300">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                    {activeTrackInfo.title} — {activeTrackInfo.artist}
                  </span>
                )}
              </div>

              <h1 className="text-4xl font-semibold tracking-tight text-white sm:text-6xl">
                {activeRoom.title}
              </h1>

              <p className="mt-4 max-w-xl text-base font-light leading-relaxed text-zinc-400 sm:text-lg">
                {activeRoom.description}
              </p>

              {/* Structural placeholder frame */}
              <div className="mt-10 rounded-2xl border border-white/[0.08] bg-surface/55 p-6 backdrop-blur-md sm:p-8">
                <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-zinc-500">
                      Shell Status
                    </p>
                    <p className="mt-2 text-sm text-zinc-300">
                      {audioReady
                        ? 'Persistent audio bus live. Switching rooms keeps playback uninterrupted.'
                        : 'Design system mounted. Initialize the audio engine from the top bar or press Test Pulse.'}
                    </p>
                  </div>

                  <div className="flex items-center gap-6 border-t border-white/[0.06] pt-4 font-mono text-xs text-zinc-400 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
                    <div>
                      <span className="block text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                        Tempo
                      </span>
                      <span className="mt-1 block text-zinc-200">124 BPM</span>
                    </div>
                    <div>
                      <span className="block text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                        Phase
                      </span>
                      <span className={`mt-1 block ${activeRoom.accentText}`}>04 / Booth</span>
                    </div>
                  </div>
                </div>
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </main>

      {/* Bottom floating navigation dock */}
      <NavigationDock activeRoom={activeRoomId} onSelectRoom={setActiveRoomId} />
    </div>
  );
}

export default App;
