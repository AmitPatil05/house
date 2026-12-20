export type HouseEra =
  | 'chicago'
  | 'french-touch'
  | 'melodic-stutter'
  | 'modern-club';

export interface HouseGoat {
  id: string;
  name: string;
  initials: string;
  era: HouseEra;
  eraLabel: string;
  eraNumber: string;
  origin: string;
  yearsActive: string;
  bpm: number;
  signatureTrack: string;
  iconicGear: string[];
  bio: string;
  influencedBy: string[];
  influenced: string[];
  accentColor: string;
  photoUrl: string;
  audioUrl: string;
}

export interface EraFilterOption {
  id: 'all' | HouseEra;
  label: string;
  index: string;
}

export const ERA_FILTERS: EraFilterOption[] = [
  { id: 'all', label: 'All Eras', index: '00' },
  { id: 'chicago', label: 'Chicago Origins', index: '01' },
  { id: 'french-touch', label: 'French Touch', index: '02' },
  { id: 'melodic-stutter', label: 'Melodic & Stutter', index: '03' },
  { id: 'modern-club', label: 'Modern Club', index: '04' },
];

export const HOUSE_GOATS: HouseGoat[] = [
  {
    id: 'frankie-knuckles',
    name: 'Frankie Knuckles',
    initials: 'FK',
    era: 'chicago',
    eraLabel: 'Chicago Origins',
    eraNumber: '01',
    origin: 'Bronx, NY / Chicago, IL',
    yearsActive: '1977–2014',
    bpm: 122,
    signatureTrack: 'Your Love',
    iconicGear: ['Roland TR-909', 'Reel-to-Reel Tape', 'Bozak CMA-10-2DL', 'Roland TB-303'],
    bio: 'Revered as the Godfather of House, Frankie Knuckles reshaped disco edits, gospel warmth, and drum-machine pulse inside Chicago’s Warehouse. By splicing tape loops and layering raw percussion over lush soul vocals, he defined the emotional architecture of the four-on-the-floor dancefloor.',
    influencedBy: ['Larry Levan', 'Philly Soul', 'Salsoul Disco'],
    influenced: ['Daft Punk', 'Disclosure', 'Honey Dijon'],
    accentColor: '#F59E0B',
    photoUrl: `${import.meta.env.BASE_URL}assets/artists/frankie-knuckles.jpg`,
    audioUrl: `${import.meta.env.BASE_URL}assets/audio/frankie-knuckles.mp3`,
  },
  {
    id: 'larry-heard',
    name: 'Larry Heard',
    initials: 'LH',
    era: 'chicago',
    eraLabel: 'Chicago Origins',
    eraNumber: '01',
    origin: 'Chicago, IL',
    yearsActive: '1984–Present',
    bpm: 120,
    signatureTrack: 'Can You Feel It',
    iconicGear: ['Roland Juno-60', 'Roland TR-707', 'Korg Poly-800', 'Fostex 4-Track'],
    bio: 'Recording as Mr. Fingers, Larry Heard stripped house music down to nocturnal basslines, gossamer analog pads, and jazz-informed harmony. His deep, meditative arrangements proved club tracks could carry the intimacy of late-night bedroom records while still moving packed rooms.',
    influencedBy: ['Herbie Hancock', 'Stevie Wonder', 'Ron Hardy'],
    influenced: ['Kerri Chandler', 'Floating Points', 'Peggy Gou'],
    accentColor: '#D97706',
    photoUrl: `${import.meta.env.BASE_URL}assets/artists/larry-heard.jpg`,
    audioUrl: `${import.meta.env.BASE_URL}assets/audio/larry-heard.mp3`,
  },
  {
    id: 'daft-punk',
    name: 'Daft Punk',
    initials: 'DP',
    era: 'french-touch',
    eraLabel: 'French Touch',
    eraNumber: '02',
    origin: 'Paris, France',
    yearsActive: '1993–2021',
    bpm: 124,
    signatureTrack: 'One More Time',
    iconicGear: ['Alesis 3630', 'Roland TR-909', 'Akai S950', 'Roland Juno-106'],
    bio: 'Thomas Bangalter and Guy-Manuel de Homem-Christo fused Chicago grit with heavily compressed disco loops, talkbox vocals, and sweeping filter drama. Their meticulous sound design propelled French Touch from Parisian basements to global stadium stages without losing its crate-digging soul.',
    influencedBy: ['Frankie Knuckles', 'Romanthony', 'Chic'],
    influenced: ['Justice', 'Disclosure', 'Fred Again..'],
    accentColor: '#38BDF8',
    photoUrl: `${import.meta.env.BASE_URL}assets/artists/daft-punk.jpg`,
    audioUrl: `${import.meta.env.BASE_URL}assets/audio/daft-punk.mp3`,
  },
  {
    id: 'justice',
    name: 'Justice',
    initials: 'JS',
    era: 'french-touch',
    eraLabel: 'French Touch',
    eraNumber: '02',
    origin: 'Paris, France',
    yearsActive: '2003–Present',
    bpm: 118,
    signatureTrack: 'D.A.N.C.E.',
    iconicGear: ['MicroKORG', 'GarageBand (Early)', 'Akai MPC', 'Moog Voyager'],
    bio: 'Gaspard Augé and Xavier de Rosnay weaponized disco-house with slammed compression, snarling slap-bass synth riffs, and arena-rock theatre. Where classic French Touch glided, Justice hit with brutalist groove—bridging blog-era club culture and monumental live rigs.',
    influencedBy: ['Daft Punk', 'Mr. Oizo', 'Goblin'],
    influenced: ['Gesaffelstein', 'SebastiAn', 'Kaytranada'],
    accentColor: '#22D3EE',
    photoUrl: `${import.meta.env.BASE_URL}assets/artists/justice.jpg`,
    audioUrl: `${import.meta.env.BASE_URL}assets/audio/justice.mp3`,
  },
  {
    id: 'fred-again',
    name: 'Fred Again..',
    initials: 'FA',
    era: 'melodic-stutter',
    eraLabel: 'Melodic & Stutter',
    eraNumber: '03',
    origin: 'London, UK',
    yearsActive: '2014–Present',
    bpm: 132,
    signatureTrack: 'Delilah (pull me out of this)',
    iconicGear: ['Native Instruments Maschine', 'Ableton Live', 'Prophet-6', 'Field Recorder'],
    bio: 'Fred Gibson turned voice memos, friend texts, and intimate diary fragments into cathartic club anthems. Blending UK garage swing, stuttering vocal chops, and shimmering euphoric chords, his Actual Life approach reimagined house music as a communal emotional journal.',
    influencedBy: ['Brian Eno', 'Burial', 'Jamie xx'],
    influenced: ['BUNT.', 'Barry Can’t Swim', 'Sammy Virji'],
    accentColor: '#34D399',
    photoUrl: `${import.meta.env.BASE_URL}assets/artists/fred-again.jpg`,
    audioUrl: `${import.meta.env.BASE_URL}assets/audio/fred-again.mp3`,
  },
  {
    id: 'bunt',
    name: 'BUNT.',
    initials: 'BT',
    era: 'melodic-stutter',
    eraLabel: 'Melodic & Stutter',
    eraNumber: '03',
    origin: 'Stuttgart, Germany',
    yearsActive: '2014–Present',
    bpm: 130,
    signatureTrack: 'Clouds',
    iconicGear: ['Ableton Live', 'Vocal Chop Engine', 'Acoustic Piano', 'Sidechain Bus'],
    bio: 'Levi Wijk championed the explosive stutter-house wave by chopping soulful toplines into fluttering rhythmic clouds over bouncy, sun-drenched drums. Known for stripped-back in-the-crowd DJ sets, BUNT. brings raw immediacy and infectious optimism back to melodic dancefloors.',
    influencedBy: ['Avicii', 'Fred Again..', 'Disclosure'],
    influenced: ['New-Wave Stutter House', 'Melodic Pop-Club'],
    accentColor: '#10B981',
    photoUrl: `${import.meta.env.BASE_URL}assets/artists/bunt.jpg`,
    audioUrl: `${import.meta.env.BASE_URL}assets/audio/bunt.mp3`,
  },
  {
    id: 'disclosure',
    name: 'Disclosure',
    initials: 'DC',
    era: 'modern-club',
    eraLabel: 'Modern Club',
    eraNumber: '04',
    origin: 'Reigate, Surrey, UK',
    yearsActive: '2010–Present',
    bpm: 124,
    signatureTrack: 'Latch',
    iconicGear: ['Roland TR-808', 'Nord Lead', 'Moog Little Phatty', 'MPC1000'],
    bio: 'Guy and Howard Lawrence distilled 2-step UK garage, classic deep house chord voicings, and crisp pop songwriting into razor-sharp modern club weapons. Their swung drum programming and elastic basslines helped return tactile, analog-leaning house to the mainstream.',
    influencedBy: ['Daft Punk', 'MJ Cole', 'Todd Edwards'],
    influenced: ['Fred Again..', 'Kaytranada', 'SG Lewis'],
    accentColor: '#FB7185',
    photoUrl: `${import.meta.env.BASE_URL}assets/artists/disclosure.jpg`,
    audioUrl: `${import.meta.env.BASE_URL}assets/audio/disclosure.mp3`,
  },
  {
    id: 'peggy-gou',
    name: 'Peggy Gou',
    initials: 'PG',
    era: 'modern-club',
    eraLabel: 'Modern Club',
    eraNumber: '04',
    origin: 'Incheon, South Korea / Berlin',
    yearsActive: '2014–Present',
    bpm: 128,
    signatureTrack: 'It Makes You Forget (Itgehane)',
    iconicGear: ['Roland TR-8S', 'Roland Juno-106', 'SH-101', 'Pioneer DJM-V10'],
    bio: 'Bridging Berlin techno discipline with playful acid grooves and bilingual Korean vocals, Peggy Gou revitalized golden-era piano and house nostalgia for a new generation. Her sets glide effortlessly between dusty electro, classic Chicago cuts, and sunlit festival peak-timers.',
    influencedBy: ['Larry Heard', 'Moodymann', 'KDJ'],
    influenced: ['Gudu Records Roster', 'Modern Acid-House Revival'],
    accentColor: '#F43F5E',
    photoUrl: `${import.meta.env.BASE_URL}assets/artists/peggy-gou.jpg`,
    audioUrl: `${import.meta.env.BASE_URL}assets/audio/peggy-gou.mp3`,
  },
];
