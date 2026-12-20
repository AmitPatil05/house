import { useState } from 'react';
import { motion } from 'framer-motion';
import { Play, Square } from 'lucide-react';
import type { HouseGoat } from '../data/goats';

interface ArtistPortraitProps {
  goat: HouseGoat;
  activeColor?: boolean;
  className?: string;
}

export function ArtistPortrait({ goat, activeColor = false, className = '' }: ArtistPortraitProps) {
  const [imageError, setImageError] = useState(false);

  if (imageError) {
    return (
      <div
        className={`relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#0c0c10] p-4 select-none ${className}`}
        style={{
          backgroundImage: `radial-gradient(circle at 82% 18%, ${goat.accentColor}26 0%, rgba(12,12,16,0) 56%), linear-gradient(155deg, #131318 0%, #09090c 100%)`,
        }}
      >
        {/* Subtle architectural drafting grid */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.6) 1px, transparent 1px)',
            backgroundSize: '28px 28px',
          }}
        />

        {/* Hairline corner ring accent */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full border border-white/[0.08]"
        />

        <div className="relative z-10 flex items-center justify-between font-mono text-[10px] tracking-[0.2em] text-zinc-400">
          <span>ERA {goat.eraNumber}</span>
          <span
            className="h-1.5 w-1.5 rounded-full transition-opacity duration-300"
            style={{
              backgroundColor: goat.accentColor,
              opacity: activeColor ? 1 : 0.65,
            }}
          />
        </div>

        <div className="relative z-10 my-auto flex flex-col items-center justify-center text-center">
          <span
            className={`text-5xl font-bold tracking-[-0.06em] transition-all duration-500 sm:text-6xl ${
              activeColor ? 'text-white' : 'text-zinc-200 group-hover:text-white'
            }`}
            style={{
              textShadow: activeColor ? `0 0 36px ${goat.accentColor}55` : undefined,
            }}
          >
            {goat.initials}
          </span>
          <span
            className="mt-2 h-[1px] w-8 transition-all duration-500 group-hover:w-12"
            style={{ backgroundColor: goat.accentColor }}
          />
        </div>

        <div className="relative z-10 flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.18em] text-zinc-500">
          <span className="truncate pr-2">{goat.origin.split('/')[0].trim()}</span>
          <span className="shrink-0 tabular-nums">{goat.bpm} BPM</span>
        </div>
      </div>
    );
  }

  return (
    <img
      src={goat.photoUrl}
      alt={goat.name}
      loading="lazy"
      onError={() => setImageError(true)}
      className={`h-full w-full object-cover transition-all duration-500 ease-out ${
        activeColor
          ? 'grayscale-0 scale-[1.03]'
          : 'grayscale group-hover:grayscale-0 group-hover:scale-[1.03]'
      } ${className}`}
    />
  );
}

interface VinylCardProps {
  goat: HouseGoat;
  isPlaying: boolean;
  onSelect: (goat: HouseGoat) => void;
  onTogglePreview: (goat: HouseGoat) => void;
}

export function VinylCard({ goat, isPlaying, onSelect, onTogglePreview }: VinylCardProps) {
  const [hovered, setHovered] = useState(false);
  const recordOut = hovered || isPlaying;

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={() => onSelect(goat)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(goat);
        }
      }}
      className="group relative flex cursor-pointer flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 rounded-xl"
    >
      {/* Sleeve + Sliding Vinyl Assembly */}
      <div className="relative pr-6 sm:pr-7">
        {/* Matte-black vinyl disc peeking from behind the sleeve */}
        <motion.div
          aria-hidden="true"
          animate={{
            x: recordOut ? '26%' : '0%',
            opacity: recordOut ? 1 : 0.6,
          }}
          transition={{ type: 'spring', stiffness: 260, damping: 28, mass: 0.85 }}
          className="pointer-events-none absolute right-6 top-[4%] z-0 aspect-square h-[92%] rounded-full shadow-[0_14px_32px_rgba(0,0,0,0.85)] sm:right-7"
          style={{
            background:
              'repeating-radial-gradient(circle at center, #0d0d10 0px, #0d0d10 2px, #19191f 3px, #0b0b0e 4px)',
          }}
        >
          {/* Specular groove highlight rotating smoothly */}
          <motion.div
            animate={recordOut ? { rotate: 360 } : { rotate: 0 }}
            transition={
              recordOut
                ? { repeat: Infinity, duration: isPlaying ? 2.4 : 4.2, ease: 'linear' }
                : { duration: 0.4, ease: 'easeOut' }
            }
            className="relative flex h-full w-full items-center justify-center rounded-full"
            style={{
              background:
                'conic-gradient(from 0deg, transparent 0deg, rgba(255,255,255,0.08) 38deg, transparent 76deg, transparent 180deg, rgba(255,255,255,0.07) 218deg, transparent 256deg)',
            }}
          >
            {/* Outer groove border */}
            <div className="absolute inset-[10%] rounded-full border border-white/[0.04]" />
            <div className="absolute inset-[22%] rounded-full border border-white/[0.04]" />

            {/* Colored center label */}
            <div
              className="relative flex h-[34%] w-[34%] items-center justify-center rounded-full border border-black/40 shadow-inner"
              style={{
                background: `radial-gradient(circle at 35% 30%, ${goat.accentColor} 0%, ${goat.accentColor}bb 100%)`,
              }}
            >
              <span className="font-mono text-[8px] font-semibold tracking-wider text-obsidian/90">
                {goat.bpm}
              </span>
              {/* Spindle hole */}
              <span className="absolute h-[16%] w-[16%] rounded-full bg-obsidian ring-1 ring-white/20" />
            </div>
          </motion.div>
        </motion.div>

        {/* Sleeve Cover */}
        <div
          className={`relative z-10 aspect-square w-full overflow-hidden rounded-lg border bg-surface shadow-[0_18px_36px_rgba(0,0,0,0.6)] transition-colors duration-300 ${
            isPlaying
              ? 'border-white/30'
              : 'border-white/[0.09] group-hover:border-white/20'
          }`}
        >
          <ArtistPortrait goat={goat} activeColor={isPlaying} />

          {/* Active audio indicator badge */}
          {isPlaying && (
            <div className="absolute left-3 top-3 z-20 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-obsidian/80 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.16em] text-white backdrop-blur-md">
              <span
                className="h-1.5 w-1.5 animate-pulse rounded-full"
                style={{ backgroundColor: goat.accentColor }}
              />
              Playing
            </div>
          )}

          {/* Subtle bottom scrim */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-obsidian/85 via-obsidian/20 to-transparent"
          />

          {/* Quick Preview Play/Stop Button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTogglePreview(goat);
            }}
            aria-label={isPlaying ? `Stop ${goat.name} preview` : `Play ${goat.name} preview`}
            className={`absolute bottom-3 right-3 z-20 flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-md transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${
              isPlaying
                ? 'border-white/30 bg-obsidian/90 text-white scale-105'
                : 'border-white/15 bg-obsidian/70 text-zinc-200 hover:border-white/35 hover:bg-obsidian/90 hover:text-white'
            }`}
            style={{
              boxShadow: isPlaying ? `0 0 20px ${goat.accentColor}55` : undefined,
            }}
          >
            {isPlaying ? (
              <Square className="h-3.5 w-3.5 fill-current" style={{ color: goat.accentColor }} />
            ) : (
              <Play className="h-3.5 w-3.5 translate-x-[1px] fill-current" />
            )}
          </button>
        </div>
      </div>

      {/* Editorial Sleeve Metadata */}
      <div className="mt-4 flex items-start justify-between gap-3 pr-6 sm:pr-7">
        <div className="min-w-0">
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: goat.accentColor }}
            />
            <span className="truncate">{goat.eraLabel}</span>
          </div>
          <h3 className="mt-1 truncate text-lg font-medium tracking-tight text-zinc-100 transition-colors group-hover:text-white">
            {goat.name}
          </h3>
          <p className="mt-0.5 truncate text-xs text-zinc-400">
            “{goat.signatureTrack}”
          </p>
        </div>

        <div className="shrink-0 text-right font-mono">
          <span className="block text-[11px] tabular-nums text-zinc-300">
            {goat.bpm}
          </span>
          <span className="block text-[9px] uppercase tracking-[0.14em] text-zinc-600">
            BPM
          </span>
        </div>
      </div>
    </motion.article>
  );
}
