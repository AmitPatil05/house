import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, BookOpen, Disc3, Keyboard, Sliders } from 'lucide-react';

type ManualTab = 'keys' | 'anatomy' | 'playbook';

const TABS: Array<{ id: ManualTab; label: string; icon: typeof Keyboard }> = [
  { id: 'keys', label: 'Complete Keyboard Map', icon: Keyboard },
  { id: 'anatomy', label: 'Controller Anatomy', icon: Sliders },
  { id: 'playbook', label: 'House Mixing Playbook', icon: Disc3 },
];

const KEY_GROUPS = [
  {
    title: 'Deck A — Cyan Channel',
    border: 'border-cyan-400/25',
    badge: 'text-cyan-300 bg-cyan-400/10 border-cyan-400/30',
    accent: 'text-cyan-400',
    items: [
      { keys: ['Q'], label: 'Play / Pause Deck A' },
      { keys: ['A', 'D'], label: 'Momentary Pitch Bend - / + (hold to phase-align)' },
      { keys: ['1', '2', '3', '4'], label: 'Hot Cues 1–4 (Shift+Click to clear)' },
      { keys: ['Z', 'X', 'C'], label: 'Kill Low / Mid / High EQ' },
      { keys: ['E'], label: 'Toggle 3/4-Beat Echo FX' },
      { keys: ['F'], label: 'Toggle 4-Beat Auto-Loop' },
    ],
  },
  {
    title: 'Deck B — Amber Channel',
    border: 'border-amber-400/25',
    badge: 'text-amber-300 bg-amber-400/10 border-amber-400/30',
    accent: 'text-amber-400',
    items: [
      { keys: ['P'], label: 'Play / Pause Deck B' },
      { keys: ['J', 'L'], label: 'Momentary Pitch Bend - / + (hold to phase-align)' },
      { keys: ['7', '8', '9', '0'], label: 'Hot Cues 1–4 (Shift+Click to clear)' },
      { keys: ['B', 'N', 'M'], label: 'Kill Low / Mid / High EQ' },
      { keys: ['I'], label: 'Toggle 3/4-Beat Echo FX' },
      { keys: ['K'], label: 'Toggle 4-Beat Auto-Loop' },
    ],
  },
  {
    title: 'Mixer & Crossfader',
    border: 'border-violet-400/25',
    badge: 'text-violet-300 bg-violet-400/10 border-violet-400/30',
    accent: 'text-violet-400',
    items: [
      { keys: ['←', '→'], label: 'Nudge Crossfader Left / Right' },
      { keys: ['Space'], label: 'Snap Crossfader to Center (50 / 50)' },
      { keys: ['Dbl-Click'], label: 'Reset any EQ, Filter, Tempo, or Fader control' },
      { keys: ['?'], label: 'Toggle Quick Shortcut Overlay inside The Booth' },
    ],
  },
  {
    title: '4-Pad House Sampler',
    border: 'border-emerald-400/25',
    badge: 'text-emerald-300 bg-emerald-400/10 border-emerald-400/30',
    accent: 'text-emerald-400',
    items: [
      { keys: ['R', 'F1'], label: 'Pad 1 — 909 Kick (sub punch)' },
      { keys: ['T', 'F2'], label: 'Pad 2 — Crisp Clap (layered flam)' },
      { keys: ['Y', 'F3'], label: 'Pad 3 — Chord Chop (Cm7 stutter)' },
      { keys: ['U', 'F4'], label: 'Pad 4 — White-Noise Riser (1.4s sweep)' },
    ],
  },
];

const ANATOMY_ITEMS = [
  {
    title: 'BPM Readout & Tempo Fader (±16%)',
    tag: 'TEMPO',
    body: 'Every track has a Base BPM (detected automatically on import) and a Current BPM (Base × Tempo Fader). Slide the Tempo Fader, click − / + for 0.5 BPM steps, or click the digital readout directly to type an exact target BPM. Double-click or hit Reset to return to 0.0%.',
  },
  {
    title: 'Tap BPM',
    tag: 'TIMING',
    body: 'If an older disco cut or vinyl rip confuses automatic BPM detection, tap the TAP button 4 times in rhythm with the kick drum. The deck recalculates its Base BPM immediately so beat grids, auto-loops, and Echo FX snap cleanly to the groove.',
  },
  {
    title: 'Pitch Bend vs. Sync',
    tag: 'BEATMATCH',
    body: 'SYNC matches the opposite deck’s BPM instantly, but two tracks can still be out of phase (kicks hitting slightly apart). Hold BEND − / + (or keys A/D and J/L)—or drag horizontally on the vinyl jog wheel—to momentarily speed up or slow down a deck until the waveforms lock under the center line.',
  },
  {
    title: 'Channel Volume Faders vs. Crossfader',
    tag: 'MIXER',
    body: 'Vertical Channel Faders control each deck’s individual loudness alongside live LED VU meters (keep peaks below the top rose clip segments). The bottom Crossfader blends between Deck A (left) and Deck B (right) using an equal-power curve so volume never dips in the middle.',
  },
  {
    title: '3-Band EQ & Instant Kill Switches',
    tag: 'TONE',
    body: 'Low (250 Hz) shapes the kick & sub-bass, Mid (1 kHz) carries chords and vocals, and High (3.5 kHz) controls hats and shimmer. Use the sliders to sculpt gradual blends, or tap KILL (Z/X/C or B/N/M) to instantly drop a frequency band to silence on the downbeat.',
  },
  {
    title: 'Bi-Directional Filter Sweep (LPF / HPF)',
    tag: 'COLOR FX',
    body: 'Center is completely bypassed. Slide left for a resonant Low-Pass Filter (darkens the track underwater—great for muffling an outgoing track). Slide right for a High-Pass Filter (removes bass weight to build pre-drop tension).',
  },
  {
    title: 'Beat-Accurate Auto-Loops',
    tag: 'LOOP',
    body: 'Tap 1/2, 1, 2, 4, 8, or 16 to trap playback inside an exact bar/beat slice calculated from Base BPM. Click the same pad again or press EXIT LOOP to release smoothly back into the track.',
  },
  {
    title: '3/4-Beat Stereo Echo FX',
    tag: 'DELAY',
    body: 'A tempo-synced ping-pong delay tuned to 3/4 beat (dotted-eighth house bounce). Turn ECHO ON before pausing or dropping a channel fader—because the echo sits post-fader, the rhythmic tail rings out gracefully over the incoming track.',
  },
  {
    title: 'Live Mix Recorder',
    tag: 'EXPORT',
    body: 'Hit REC in the center mixer to capture everything passing through the brickwall Master Limiter (both decks, Echo tails, and Sampler pads). Click REC again to stop and automatically download a timestamped .webm / .ogg mix file.',
  },
];

const RECIPES = [
  {
    number: '01',
    title: 'The Classic 16-Bar Bass Swap',
    subtitle: 'The gold-standard house music transition',
    accent: 'text-cyan-400',
    border: 'border-cyan-400/25',
    steps: [
      'Start Deck A with the crossfader centered (Space) and CH A volume fader up at ~90%. Keep CH B fader down.',
      'Load your incoming track on Deck B, click SYNC so both decks lock to the exact same BPM, and hit [B] (Kill Low) or drag CH B’s LO EQ all the way down.',
      'On a downbeat (beat 1 of a phrase), press [P] to launch Deck B. Watch the top Dual Beatmatch Grid—hold [J] / [L] (or drag the jog wheel) until the kick peaks stack cleanly under the white center line.',
      'Slowly slide CH B’s vertical fader up over 8 bars so Deck B’s hi-hats and chords glide in without muddying the bass.',
      'On beat 1 of bar 9 (the swap), press [Z] on Deck A and [B] on Deck B at the same time—Deck B’s bass instantly takes over the room! Fade CH A down over the next 8 bars and unkill Deck A’s low once silent.',
    ],
  },
  {
    number: '02',
    title: 'The Filter Sweep + Echo Out',
    subtitle: 'Silky breakdown transition between different vibes',
    accent: 'text-amber-400',
    border: 'border-amber-400/25',
    steps: [
      'While Deck A plays, cue up a melodic intro or chord progression on Deck B with SYNC matched (or near the same BPM).',
      'As Deck A approaches a breakdown or vocal phrase, toggle Deck A’s Echo ON with [E] (set wet knob around 50%).',
      'Over 2–4 beats, slowly sweep Deck A’s Filter knob right into High-Pass (HPF) to lift the energy upward and strip away the kick weight.',
      'On the exact downbeat, press [Q] to pause Deck A while launching Deck B with [P]. Deck A’s 3/4-beat echo tail will ripple out cleanly over Deck B’s entrance!',
      'Press [E] to switch Deck A’s Echo send back off and center the Filter knob for your next blend.',
    ],
  },
  {
    number: '03',
    title: 'Extending a Track with 4-Bar Loops',
    subtitle: 'Never run out of outro time mid-mix',
    accent: 'text-emerald-400',
    border: 'border-emerald-400/25',
    steps: [
      'Notice the outgoing track on Deck A only has 16 seconds left? Find a clean drum-heavy section near the outro.',
      'Tap the 16 (or 4) beat Loop pad—or press [F] for an instant 4-beat loop. The cyan loop bracket locks onto the waveform.',
      'Take your time beatmatching Deck B with SYNC, [J]/[L] Pitch Bend, and your EQ swap—Deck A will repeat cleanly forever without ending abruptly.',
      'Once Deck B is fully in charge, either fade CH A down gently or tap EXIT LOOP while pulling Deck A’s Low Filter down to let the track resolve naturally.',
    ],
  },
  {
    number: '04',
    title: 'Beatmatching by Ear & Visual Waveform',
    subtitle: 'Build real CDJ intuition without relying solely on Sync',
    accent: 'text-violet-400',
    border: 'border-violet-400/25',
    steps: [
      'Load two tracks into Deck A and Deck B (try the built-in Starter Loops first, then shift one track’s tempo to +3.0% so they drift).',
      'Start both decks and watch the top Dual Beatmatch Grid. Notice the beat-grid ticks drifting apart across the center line.',
      'First match tempo speed: nudge the Tempo Fader (or click − / + 0.5 BPM) until the two kick patterns stop sliding faster or slower than each other.',
      'Next align phase: hold [J] (BEND −) if Deck B’s ticks are ahead of Deck A, or [L] (BEND +) if Deck B lags behind. Release the instant the white ticks stack vertically.',
      'Close your eyes and listen for the punchy single “THUMP” instead of a flamming “da-dum” double kick—that’s locked house perfection.',
    ],
  },
];

interface ManualRoomProps {
  onOpenBooth: () => void;
}

export function ManualRoom({ onOpenBooth }: ManualRoomProps) {
  const [activeTab, setActiveTab] = useState<ManualTab>('keys');

  return (
    <div className="mx-auto w-full max-w-5xl space-y-7 pb-12">
      {/* Header */}
      <div className="flex flex-col gap-5 border-b border-white/[0.07] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-violet-400/30 bg-violet-400/10 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-violet-300">
            <BookOpen className="h-3 w-3" />
            05 // How to Mix &amp; Key Map
          </span>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-white sm:text-5xl">
            DJ Manual
          </h1>
          <p className="mt-2.5 max-w-xl text-sm font-light leading-relaxed text-zinc-400 sm:text-base">
            Everything you need to blend full house sets inside The Booth—music keeps
            playing uninterrupted while you read.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenBooth}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full border border-cyan-400/40 bg-cyan-400/15 px-5 py-2.5 font-mono text-xs uppercase tracking-[0.14em] text-cyan-200 transition-all hover:border-cyan-300/70 hover:bg-cyan-400/25 hover:text-white"
        >
          Open The Booth &amp; Practice
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="DJ manual sections"
        className="flex flex-wrap items-center gap-2"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`relative inline-flex items-center gap-2 rounded-full border px-4 py-2 font-mono text-[11px] uppercase tracking-[0.14em] transition-colors ${
                active
                  ? 'border-transparent text-white'
                  : 'border-white/[0.08] bg-surface/55 text-zinc-400 hover:border-white/20 hover:text-zinc-200'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="manual-tab-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  className="absolute inset-0 rounded-full border border-violet-400/40 bg-violet-400/15"
                />
              )}
              <Icon className="relative z-10 h-3.5 w-3.5" />
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <AnimatePresence mode="wait">
        {activeTab === 'keys' && (
          <motion.div
            key="tab-keys"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.24 }}
            className="grid grid-cols-1 gap-4 md:grid-cols-2"
          >
            {KEY_GROUPS.map((group) => (
              <section
                key={group.title}
                className={`rounded-2xl border bg-surface/65 p-5 backdrop-blur-xl ${group.border}`}
              >
                <h2
                  className={`font-mono text-[11px] uppercase tracking-[0.18em] ${group.accent}`}
                >
                  {group.title}
                </h2>
                <ul className="mt-4 space-y-3">
                  {group.items.map((item) => (
                    <li
                      key={item.label}
                      className="flex items-start justify-between gap-4 border-b border-white/[0.05] pb-2.5 last:border-b-0 last:pb-0"
                    >
                      <span className="text-xs leading-relaxed text-zinc-300">
                        {item.label}
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        {item.keys.map((k) => (
                          <kbd
                            key={k}
                            className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-medium ${group.badge}`}
                          >
                            {k}
                          </kbd>
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </motion.div>
        )}

        {activeTab === 'anatomy' && (
          <motion.div
            key="tab-anatomy"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.24 }}
            className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
          >
            {ANATOMY_ITEMS.map((item) => (
              <article
                key={item.title}
                className="flex flex-col rounded-2xl border border-white/[0.08] bg-surface/65 p-5 backdrop-blur-xl"
              >
                <span className="w-fit rounded-full border border-violet-400/25 bg-violet-400/10 px-2.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.18em] text-violet-300">
                  {item.tag}
                </span>
                <h2 className="mt-3 text-base font-medium text-white">{item.title}</h2>
                <p className="mt-2 text-xs font-light leading-relaxed text-zinc-400">
                  {item.body}
                </p>
              </article>
            ))}
          </motion.div>
        )}

        {activeTab === 'playbook' && (
          <motion.div
            key="tab-playbook"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.24 }}
            className="space-y-4"
          >
            {RECIPES.map((recipe) => (
              <article
                key={recipe.number}
                className={`rounded-2xl border bg-surface/65 p-6 backdrop-blur-xl ${recipe.border}`}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <span className={`font-mono text-[10px] uppercase tracking-[0.2em] ${recipe.accent}`}>
                      Recipe {recipe.number}
                    </span>
                    <h2 className="mt-1 text-xl font-semibold text-white">{recipe.title}</h2>
                  </div>
                  <span className="font-mono text-[11px] text-zinc-500">{recipe.subtitle}</span>
                </div>

                <ol className="mt-4 space-y-2.5">
                  {recipe.steps.map((step, idx) => (
                    <li key={idx} className="flex gap-3 text-sm font-light leading-relaxed text-zinc-300">
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white/10 bg-obsidian font-mono text-[10px] ${recipe.accent}`}
                      >
                        {idx + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </article>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom CTA */}
      <div className="flex flex-col items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-obsidian/70 p-5 sm:flex-row">
        <div>
          <p className="text-sm font-medium text-white">Ready to test a transition?</p>
          <p className="mt-0.5 text-xs text-zinc-400">
            Keep Key Hints turned ON inside The Booth while practicing Recipes 01–04.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenBooth}
          className="inline-flex shrink-0 items-center gap-2 rounded-full border border-cyan-400/40 bg-cyan-400/15 px-5 py-2 font-mono text-xs uppercase tracking-[0.14em] text-cyan-200 transition-colors hover:border-cyan-300/70 hover:bg-cyan-400/25 hover:text-white"
        >
          Open The Booth &amp; Practice
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
