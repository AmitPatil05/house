import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Calendar, Disc3, MapPin, Play, Square, X } from 'lucide-react';
import { ArtistPortrait, VinylCard } from '../components/VinylCard';
import { useStudio } from '../context/StudioContext';
import { ERA_FILTERS, HOUSE_GOATS, type HouseEra, type HouseGoat } from '../data/goats';

type FilterId = 'all' | HouseEra;

export function PantheonRoom() {
  const [selectedEra, setSelectedEra] = useState<FilterId>('all');
  const [selectedGoat, setSelectedGoat] = useState<HouseGoat | null>(null);

  const { activeTrackInfo, previewArtist } = useStudio();

  const filteredGoats = useMemo(() => {
    if (selectedEra === 'all') return HOUSE_GOATS;
    return HOUSE_GOATS.filter((goat) => goat.era === selectedEra);
  }, [selectedEra]);

  const isGoatPlaying = (goat: HouseGoat) =>
    activeTrackInfo.source === 'pantheon' &&
    activeTrackInfo.isPlaying &&
    activeTrackInfo.artistId === goat.id;

  const handleTogglePreview = (goat: HouseGoat) => {
    void previewArtist({
      id: goat.id,
      name: goat.name,
      signatureTrack: goat.signatureTrack,
      era: goat.era,
      bpm: goat.bpm,
      audioUrl: goat.audioUrl,
    });
  };

  useEffect(() => {
    if (!selectedGoat) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedGoat(null);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedGoat]);

  return (
    <div className="mx-auto w-full max-w-6xl pb-10">
      {/* Editorial Header */}
      <div className="flex flex-col gap-6 border-b border-white/[0.07] pb-8 md:flex-row md:items-end md:justify-between">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-amber-300">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            01 // GOATs &amp; Sonic Lineage
          </span>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight text-white sm:text-5xl">
            The Pantheon
          </h1>
          <p className="mt-3 max-w-xl text-sm font-light leading-relaxed text-zinc-400 sm:text-base">
            Eight architects who shaped four-on-the-floor culture—from Chicago tape rooms
            to Parisian filter sweeps and modern stutter-house euphoria.
          </p>
        </div>

        <div className="flex items-center gap-6 font-mono text-xs text-zinc-400">
          <div>
            <span className="block text-[10px] uppercase tracking-[0.16em] text-zinc-600">
              Showing
            </span>
            <span className="mt-1 block tabular-nums text-zinc-200">
              {String(filteredGoats.length).padStart(2, '0')} / {String(HOUSE_GOATS.length).padStart(2, '0')}
            </span>
          </div>
          <div className="h-8 w-[1px] bg-white/[0.08]" aria-hidden="true" />
          <div>
            <span className="block text-[10px] uppercase tracking-[0.16em] text-zinc-600">
              Hover / Click
            </span>
            <span className="mt-1 block text-amber-400/90">Spin &amp; Inspect</span>
          </div>
        </div>
      </div>

      {/* Interactive Era Filter Bar */}
      <div
        role="tablist"
        aria-label="Filter artists by era"
        className="mt-7 flex flex-wrap items-center gap-2"
      >
        {ERA_FILTERS.map((filter) => {
          const active = filter.id === selectedEra;

          return (
            <button
              key={filter.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedEra(filter.id)}
              className={`relative inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 font-mono text-[11px] uppercase tracking-[0.14em] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/40 ${
                active
                  ? 'border-transparent text-white'
                  : 'border-white/[0.08] bg-surface/50 text-zinc-400 hover:border-white/20 hover:text-zinc-200'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="pantheon-era-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 34, mass: 0.8 }}
                  className="absolute inset-0 rounded-full border border-amber-400/40 bg-amber-400/15"
                />
              )}
              <span className="relative z-10 text-[9px] text-zinc-500">{filter.index}</span>
              <span className="relative z-10">{filter.label}</span>
            </button>
          );
        })}
      </div>

      {/* Responsive Vinyl Grid */}
      <motion.div
        layout
        className="mt-10 grid grid-cols-1 gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 xl:gap-x-9"
      >
        <AnimatePresence mode="popLayout">
          {filteredGoats.map((goat) => (
            <VinylCard
              key={goat.id}
              goat={goat}
              isPlaying={isGoatPlaying(goat)}
              onSelect={setSelectedGoat}
              onTogglePreview={handleTogglePreview}
            />
          ))}
        </AnimatePresence>
      </motion.div>

      {/* Track DNA Slide-Over Drawer */}
      <AnimatePresence>
        {selectedGoat && (
          <>
            {/* Backdrop */}
            <motion.div
              key="drawer-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              onClick={() => setSelectedGoat(null)}
              className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm"
            />

            {/* Drawer Panel */}
            <motion.aside
              key="drawer-panel"
              role="dialog"
              aria-modal="true"
              aria-label={`${selectedGoat.name} Track DNA`}
              initial={{ x: '100%', opacity: 0.9 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: '100%', opacity: 0.9 }}
              transition={{ type: 'spring', stiffness: 320, damping: 34, mass: 0.9 }}
              className="fixed inset-y-0 right-0 z-50 flex w-full max-w-lg flex-col border-l border-white/10 bg-[#0c0c10]/95 shadow-[-24px_0_80px_rgba(0,0,0,0.85)] backdrop-blur-2xl"
            >
              {/* Subtle accent glow in drawer top corner */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-56 opacity-40"
                style={{
                  background: `radial-gradient(70% 80% at 80% 0%, ${selectedGoat.accentColor}44 0%, transparent 75%)`,
                }}
              />

              {/* Drawer Sticky Header */}
              <div className="relative z-10 flex items-center justify-between border-b border-white/[0.07] px-6 py-4">
                <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-400">
                  <Disc3
                    className="h-3.5 w-3.5"
                    style={{ color: selectedGoat.accentColor }}
                  />
                  <span>Track DNA // {selectedGoat.eraNumber}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedGoat(null)}
                  aria-label="Close Track DNA drawer"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/[0.03] text-zinc-400 transition-colors hover:border-white/25 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Scrollable Content */}
              <div className="relative z-10 flex-1 overflow-y-auto px-6 py-6">
                {/* Portrait + Core Metadata */}
                <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                  <div className="h-36 w-36 shrink-0 overflow-hidden rounded-xl border border-white/15 bg-surface shadow-xl">
                    <ArtistPortrait goat={selectedGoat} activeColor />
                  </div>

                  <div className="min-w-0">
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.16em]"
                      style={{ color: selectedGoat.accentColor }}
                    >
                      {selectedGoat.eraLabel}
                    </span>
                    <h2 className="mt-2.5 text-3xl font-semibold tracking-tight text-white">
                      {selectedGoat.name}
                    </h2>
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 font-mono text-[11px] text-zinc-400">
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-zinc-500" />
                        {selectedGoat.origin}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-zinc-500" />
                        {selectedGoat.yearsActive}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Signature Cut + Preview Action */}
                <div className="mt-6 flex items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-surface/70 p-4">
                  <div className="min-w-0">
                    <span className="block font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500">
                      Signature Cut · {selectedGoat.bpm} BPM
                    </span>
                    <p className="mt-1 truncate text-base font-medium text-white">
                      {selectedGoat.signatureTrack}
                    </p>
                    {isGoatPlaying(selectedGoat) && (
                      <span className="mt-1 inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-emerald-400">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                        {activeTrackInfo.previewMode === 'file'
                          ? 'Local Master Loop'
                          : 'Synthesized Era Loop'}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleTogglePreview(selectedGoat)}
                    className="inline-flex shrink-0 items-center gap-2 rounded-full border border-white/15 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-white transition-all duration-200 hover:border-white/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                    style={{
                      backgroundColor: isGoatPlaying(selectedGoat)
                        ? `${selectedGoat.accentColor}26`
                        : 'rgba(255,255,255,0.06)',
                      borderColor: isGoatPlaying(selectedGoat)
                        ? `${selectedGoat.accentColor}88`
                        : undefined,
                    }}
                  >
                    {isGoatPlaying(selectedGoat) ? (
                      <>
                        <Square
                          className="h-3 w-3 fill-current"
                          style={{ color: selectedGoat.accentColor }}
                        />
                        Stop
                      </>
                    ) : (
                      <>
                        <Play className="h-3 w-3 translate-x-[0.5px] fill-current" />
                        Preview
                      </>
                    )}
                  </button>
                </div>

                {/* Editorial Bio */}
                <section className="mt-7">
                  <h3 className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">
                    Archival Note
                  </h3>
                  <p className="mt-2.5 text-sm font-light leading-relaxed text-zinc-300">
                    {selectedGoat.bio}
                  </p>
                </section>

                {/* Iconic Hardware */}
                <section className="mt-7">
                  <h3 className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">
                    Iconic Hardware
                  </h3>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {selectedGoat.iconicGear.map((gear) => (
                      <span
                        key={gear}
                        className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-mono text-[11px] text-zinc-200"
                      >
                        {gear}
                      </span>
                    ))}
                  </div>
                </section>

                {/* Visual Sonic Lineage */}
                <section className="mt-7 pb-6">
                  <h3 className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">
                    Sonic Lineage
                  </h3>

                  <div className="mt-3 flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-surface/50 p-4">
                    {/* Influenced By */}
                    <div>
                      <span className="block font-mono text-[9px] uppercase tracking-[0.16em] text-zinc-500">
                        Influenced By
                      </span>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {selectedGoat.influencedBy.map((name) => (
                          <span
                            key={name}
                            className="rounded-md border border-white/[0.08] bg-obsidian/70 px-2.5 py-1 text-xs text-zinc-300"
                          >
                            {name}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 py-0.5">
                      <span className="h-[1px] flex-1 bg-white/[0.08]" />
                      <ArrowRight
                        className="h-3.5 w-3.5 rotate-90"
                        style={{ color: selectedGoat.accentColor }}
                      />
                      <span
                        className="rounded-full border px-3 py-1 text-xs font-medium text-white"
                        style={{
                          borderColor: `${selectedGoat.accentColor}66`,
                          backgroundColor: `${selectedGoat.accentColor}1c`,
                        }}
                      >
                        {selectedGoat.name}
                      </span>
                      <ArrowRight
                        className="h-3.5 w-3.5 rotate-90"
                        style={{ color: selectedGoat.accentColor }}
                      />
                      <span className="h-[1px] flex-1 bg-white/[0.08]" />
                    </div>

                    {/* Influenced */}
                    <div>
                      <span className="block font-mono text-[9px] uppercase tracking-[0.16em] text-zinc-500">
                        Influenced
                      </span>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {selectedGoat.influenced.map((name) => (
                          <span
                            key={name}
                            className="rounded-md border border-white/[0.08] bg-obsidian/70 px-2.5 py-1 text-xs text-zinc-300"
                          >
                            {name}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </section>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
