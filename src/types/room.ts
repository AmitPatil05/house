export type RoomId = 'pantheon' | 'booth' | 'groovelab' | 'boiler' | 'manual';

export interface RoomDefinition {
  id: RoomId;
  index: string;
  label: string;
  title: string;
  subtitle: string;
  description: string;
  accentText: string;
  accentDot: string;
  accentBorder: string;
  accentPillBg: string;
  glowColor: string;
}

export const ROOMS: RoomDefinition[] = [
  {
    id: 'pantheon',
    index: '01',
    label: 'Pantheon',
    title: 'The Pantheon',
    subtitle: 'GOATs & Sonic Lineage',
    description:
      'Architects of four-on-the-floor. Trace the lineage from Chicago warehouses and Paradise Garage booths to modern deep minimalism.',
    accentText: 'text-amber-400',
    accentDot: 'bg-amber-400',
    accentBorder: 'border-amber-400/30',
    accentPillBg: 'bg-amber-400/15',
    glowColor: 'rgba(251, 191, 36, 0.16)',
  },
  {
    id: 'booth',
    index: '02',
    label: 'Booth',
    title: 'The Booth',
    subtitle: '2-Deck DJ Console',
    description:
      'Precision blend space locked to 124 BPM. Dual decks, rotary-style EQ shaping, and tactile crossfade staging.',
    accentText: 'text-cyan-400',
    accentDot: 'bg-cyan-400',
    accentBorder: 'border-cyan-400/30',
    accentPillBg: 'bg-cyan-400/15',
    glowColor: 'rgba(34, 211, 238, 0.15)',
  },
  {
    id: 'groovelab',
    index: '03',
    label: 'Groove Lab',
    title: 'Groove Lab',
    subtitle: '124 BPM Sequencer',
    description:
      'Sixteen-step drum and bassline grid built for pocket, swing, and late-night groove sketching. Engine wiring arrives next.',
    accentText: 'text-emerald-400',
    accentDot: 'bg-emerald-400',
    accentBorder: 'border-emerald-400/30',
    accentPillBg: 'bg-emerald-400/15',
    glowColor: 'rgba(52, 211, 153, 0.15)',
  },
  {
    id: 'boiler',
    index: '04',
    label: 'Boiler Room',
    title: 'Boiler Room',
    subtitle: 'Audiovisual Lounge',
    description:
      'Low-lit reactive room combining atmospheric backdrops, live telemetry visuals, and uninterrupted archival playback.',
    accentText: 'text-rose-400',
    accentDot: 'bg-rose-400',
    accentBorder: 'border-rose-400/30',
    accentPillBg: 'bg-rose-400/15',
    glowColor: 'rgba(251, 113, 133, 0.15)',
  },
  {
    id: 'manual',
    index: '05',
    label: 'DJ Guide',
    title: 'DJ Manual',
    subtitle: 'How to Mix & Key Map',
    description:
      'Complete keyboard map, plain-English controller anatomy, and step-by-step house mixing recipes.',
    accentText: 'text-violet-400',
    accentDot: 'bg-violet-400',
    accentBorder: 'border-violet-400/30',
    accentPillBg: 'bg-violet-400/15',
    glowColor: 'rgba(167, 139, 250, 0.15)',
  },
];
