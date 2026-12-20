import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Keyboard, X } from 'lucide-react';

interface ShortcutModalProps {
  open: boolean;
  onClose: () => void;
}

interface ShortcutGroup {
  title: string;
  accent: string;
  items: Array<{ keys: string; action: string }>;
}

const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: 'Deck A (Cyan)',
    accent: 'text-cyan-400',
    items: [
      { keys: 'Q', action: 'Play / Pause Deck A' },
      { keys: 'A  D', action: 'Hold to Pitch Bend - / +' },
      { keys: '1  2  3  4', action: 'Hot Cues 1–4 (Shift+Click clear)' },
      { keys: 'Z  X  C', action: 'Low / Mid / High EQ Kill' },
      { keys: 'E  /  F', action: 'Echo FX / 4-Beat Loop' },
    ],
  },
  {
    title: 'Deck B (Amber)',
    accent: 'text-amber-400',
    items: [
      { keys: 'P', action: 'Play / Pause Deck B' },
      { keys: 'J  L', action: 'Hold to Pitch Bend - / +' },
      { keys: '7  8  9  0', action: 'Hot Cues 1–4 (Shift+Click clear)' },
      { keys: 'B  N  M', action: 'Low / Mid / High EQ Kill' },
      { keys: 'I  /  K', action: 'Echo FX / 4-Beat Loop' },
    ],
  },
  {
    title: 'Mixer & Crossfader',
    accent: 'text-zinc-200',
    items: [
      { keys: '←  →', action: 'Nudge crossfader left / right' },
      { keys: 'Space', action: 'Center crossfader (50 / 50)' },
      { keys: 'Double-Click', action: 'Reset EQ, Filter, Tempo, or Fader' },
    ],
  },
  {
    title: 'House Sampler & Help',
    accent: 'text-emerald-400',
    items: [
      { keys: 'R  /  F1', action: 'Pad 1 — 909 Kick' },
      { keys: 'T  /  F2', action: 'Pad 2 — Crisp Clap' },
      { keys: 'Y  /  F3', action: 'Pad 3 — Chord Chop' },
      { keys: 'U  /  F4', action: 'Pad 4 — White-Noise Riser' },
      { keys: '?', action: 'Toggle this shortcut sheet' },
    ],
  },
];

export function ShortcutModal({ open, onClose }: ShortcutModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="shortcut-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm"
          />

          <motion.div
            key="shortcut-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="DJ Keyboard Shortcuts"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-2xl border border-white/15 bg-[#0c0c10]/95 shadow-[0_30px_100px_rgba(0,0,0,0.85)] backdrop-blur-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] px-6 py-4">
              <div className="flex items-center gap-2.5">
                <Keyboard className="h-4 w-4 text-cyan-400" />
                <span className="font-mono text-xs uppercase tracking-[0.2em] text-zinc-200">
                  The Booth // Keyboard Map
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close keyboard shortcuts"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-zinc-400 transition-colors hover:border-white/25 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-5 p-6 sm:grid-cols-2">
              {SHORTCUT_GROUPS.map((group) => (
                <div
                  key={group.title}
                  className="rounded-xl border border-white/[0.07] bg-surface/60 p-4"
                >
                  <h3
                    className={`font-mono text-[10px] uppercase tracking-[0.18em] ${group.accent}`}
                  >
                    {group.title}
                  </h3>
                  <ul className="mt-3 space-y-2.5">
                    {group.items.map((item) => (
                      <li
                        key={item.keys}
                        className="flex items-center justify-between gap-3 text-xs"
                      >
                        <span className="text-zinc-400">{item.action}</span>
                        <kbd className="shrink-0 rounded-md border border-white/15 bg-obsidian/90 px-2 py-0.5 font-mono text-[10px] tracking-wider text-zinc-200">
                          {item.keys}
                        </kbd>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            <div className="border-t border-white/[0.07] bg-obsidian/60 px-6 py-3 text-center font-mono text-[10px] tracking-[0.14em] text-zinc-500">
              Shortcuts are active inside The Booth (ignored while typing in inputs). Press ESC or ? to close.
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
