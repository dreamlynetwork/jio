import { MALAYALAM_CHANNELS } from "./malayalamChannels.ts";
import { TAMIL_CHANNELS } from "./tamilChannels.ts";

export interface ServerChannel {
  id: string;
  name: string;
  channelNumber: number;
  group: string;
  language: string;
  logoUrl: string;
  emblemCode: string;
  emblemColor: string;
  isHd: boolean;
  hasCatchup: boolean;
  isDrm: boolean;
  streamUrl: string;
}

export interface EpgProgram {
  id: string;
  title: string;
  description: string;
  startMs: number;
  stopMs: number;
  srno?: string;
  showId?: string;
  showtime?: string;
}

export interface AccessCode {
  code: string;
  name: string;
  createdAt: number;
}

export interface ProblemReport {
  id: string;
  kind: "crash" | "anr" | "native";
  at: number;
  receivedAt: number;
  appVersion: string;
  device: string;
  android: string;
  text: string;
}

const STREAM_MUX_BBB = "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8";
const STREAM_APPLE_BIPBOP =
  "https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8";
const STREAM_TEARS_OF_STEEL =
  "https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8";
const STREAM_SINTEL =
  "https://bitdash-a.akamaihd.net/content/sintel/hls/playlist.m3u8";

export const CHANNELS: ServerChannel[] = [
  // Sports (multi-language family + standalone)
  {
    id: "144",
    name: "Star Sports 1 HD",
    channelNumber: 201,
    group: "Sports",
    language: "English",
    logoUrl: "https://img.media.jio.com/tvpimages/76/32/301981_1749665662917_p.jpg",
    emblemCode: "SS1",
    emblemColor: "#2563eb",
    isHd: true,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_MUX_BBB,
  },
  {
    id: "145",
    name: "Star Sports 1 Hindi HD",
    channelNumber: 202,
    group: "Sports",
    language: "Hindi",
    logoUrl: "https://img.media.jio.com/tvpimages/5/6/301982_1760005838319_l_medium.jpg",
    emblemCode: "SS1H",
    emblemColor: "#1d4ed8",
    isHd: true,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_APPLE_BIPBOP,
  },
  {
    id: "146",
    name: "Star Sports 1 Tamil",
    channelNumber: 203,
    group: "Sports",
    language: "Tamil",
    logoUrl: "https://jiotvimages.cdn.jio.com/dare_images/images/Star_Sports_1_Tamil.png",
    emblemCode: "SS1T",
    emblemColor: "#3b82f6",
    isHd: false,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_TEARS_OF_STEEL,
  },
  {
    id: "147",
    name: "Star Sports 1 Telugu",
    channelNumber: 204,
    group: "Sports",
    language: "Telugu",
    logoUrl: "https://jiotvimages.cdn.jio.com/dare_images/images/Star_Sports_1_Telugu.png",
    emblemCode: "SS1L",
    emblemColor: "#0284c7",
    isHd: false,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_SINTEL,
  },
  {
    id: "148",
    name: "Star Sports 2 HD",
    channelNumber: 205,
    group: "Sports",
    language: "English",
    logoUrl: "https://img.media.jio.com/tvpimages/41/51/301983_1753189521352_l_medium.jpg",
    emblemCode: "SS2",
    emblemColor: "#0369a1",
    isHd: true,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_TEARS_OF_STEEL,
  },
  {
    id: "162",
    name: "Sony Sports Ten 1 HD",
    channelNumber: 210,
    group: "Sports",
    language: "English",
    logoUrl: "https://jiotv.catchup.cdn.jio.com/dare_images/images/Ten_HD.png",
    emblemCode: "TEN1",
    emblemColor: "#0f766e",
    isHd: true,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_MUX_BBB,
  },
  {
    id: "163",
    name: "Sony Sports Ten 3 Hindi HD",
    channelNumber: 212,
    group: "Sports",
    language: "Hindi",
    logoUrl: "https://jiotv.catchup.cdn.jio.com/dare_images/images/Ten3_HD.png",
    emblemCode: "TEN3",
    emblemColor: "#115e59",
    isHd: true,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_APPLE_BIPBOP,
  },

  // Infotainment (multi-language families)
  {
    id: "291",
    name: "Discovery Channel HD",
    channelNumber: 301,
    group: "Infotainment",
    language: "English",
    logoUrl: "https://jiotvimages.cdn.jio.com/dare_images/images/Discovery_HD_World.png",
    emblemCode: "DISC",
    emblemColor: "#0284c7",
    isHd: true,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_SINTEL,
  },
  {
    id: "292",
    name: "Discovery Channel Hindi HD",
    channelNumber: 302,
    group: "Infotainment",
    language: "Hindi",
    logoUrl: "https://jiotvimages.cdn.jio.com/dare_images/images/Discovery_Hindi.png",
    emblemCode: "DSCH",
    emblemColor: "#0369a1",
    isHd: true,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_TEARS_OF_STEEL,
  },
  {
    id: "293",
    name: "Discovery Channel Tamil",
    channelNumber: 303,
    group: "Infotainment",
    language: "Tamil",
    logoUrl: "https://jiotvimages.cdn.jio.com/dare_images/images/Discovery_Channel_Tamil.png",
    emblemCode: "DSCT",
    emblemColor: "#0e7490",
    isHd: false,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_MUX_BBB,
  },
  {
    id: "294",
    name: "History TV18 HD",
    channelNumber: 308,
    group: "Infotainment",
    language: "English",
    logoUrl: "https://jiotvimages.cdn.jio.com/dare_images/images/History_HD.png",
    emblemCode: "HIST",
    emblemColor: "#b45309",
    isHd: true,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_APPLE_BIPBOP,
  },
  {
    id: "295",
    name: "History TV18 Hindi HD",
    channelNumber: 309,
    group: "Infotainment",
    language: "Hindi",
    logoUrl: "https://jiotvimages.cdn.jio.com/dare_images/images/History_HD.png",
    emblemCode: "HSTH",
    emblemColor: "#d97706",
    isHd: true,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_SINTEL,
  },
  {
    id: "298",
    name: "National Geographic HD",
    channelNumber: 312,
    group: "Infotainment",
    language: "English",
    logoUrl: "https://jiotvimages.cdn.jio.com/dare_images/images/National_Geographic_HD.png",
    emblemCode: "NGC",
    emblemColor: "#ca8a04",
    isHd: true,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_TEARS_OF_STEEL,
  },

  // Entertainment
  {
    id: "101",
    name: "Star Plus HD",
    channelNumber: 101,
    group: "Entertainment",
    language: "Hindi",
    logoUrl: "https://jiotvimages.cdn.jio.com/dare_images/images/Star_Plus_HD.png",
    emblemCode: "STAR",
    emblemColor: "#e11d48",
    isHd: true,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_MUX_BBB,
  },
  {
    id: "102",
    name: "Colors HD",
    channelNumber: 103,
    group: "Entertainment",
    language: "Hindi",
    logoUrl: "https://jiotvimages.cdn.jio.com/dare_images/images/Colors_HD.png",
    emblemCode: "COL",
    emblemColor: "#db2777",
    isHd: true,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_SINTEL,
  },
  {
    id: "103",
    name: "Sony Entertainment HD",
    channelNumber: 105,
    group: "Entertainment",
    language: "Hindi",
    logoUrl: "https://jiotvimages.cdn.jio.com/dare_images/images/Sony_HD.png",
    emblemCode: "SET",
    emblemColor: "#7c3aed",
    isHd: true,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_APPLE_BIPBOP,
  },
  {
    id: "104",
    name: "Zee TV HD",
    channelNumber: 107,
    group: "Entertainment",
    language: "Hindi",
    logoUrl: "https://jiotvimages.cdn.jio.com/dare_images/images/Zee_TV_HD.png",
    emblemCode: "ZEE",
    emblemColor: "#9333ea",
    isHd: true,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_TEARS_OF_STEEL,
  },
  {
    id: "105",
    name: "Sun TV HD",
    channelNumber: 118,
    group: "Entertainment",
    language: "Tamil",
    logoUrl: "https://jiotvimages.cdn.jio.com/dare_images/images/Sun_TV_HD.png",
    emblemCode: "SUN",
    emblemColor: "#ea580c",
    isHd: true,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_MUX_BBB,
  },
  {
    id: "107",
    name: "Star Maa HD",
    channelNumber: 124,
    group: "Entertainment",
    language: "Telugu",
    logoUrl: "https://jiotvimages.cdn.jio.com/dare_images/images/Maa_HD.png",
    emblemCode: "MAA",
    emblemColor: "#c026d3",
    isHd: true,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_APPLE_BIPBOP,
  },

  // Movies
  {
    id: "401",
    name: "Sony Max HD",
    channelNumber: 401,
    group: "Movies",
    language: "Hindi",
    logoUrl: "https://jiotvimages.cdn.jio.com/dare_images/images/Sony_Max_HD.png",
    emblemCode: "MAX",
    emblemColor: "#dc2626",
    isHd: true,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_TEARS_OF_STEEL,
  },
  {
    id: "402",
    name: "Star Gold HD",
    channelNumber: 403,
    group: "Movies",
    language: "Hindi",
    logoUrl: "https://jiotvimages.cdn.jio.com/dare_images/images/Star_Gold_HD.png",
    emblemCode: "GOLD",
    emblemColor: "#d97706",
    isHd: true,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_SINTEL,
  },
  {
    id: "403",
    name: "Movies Now HD",
    channelNumber: 408,
    group: "Movies",
    language: "English",
    logoUrl: "https://jiotvimages.cdn.jio.com/dare_images/images/Movies_Now_HD.png",
    emblemCode: "MNOW",
    emblemColor: "#4f46e5",
    isHd: true,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_MUX_BBB,
  },
  {
    id: "404",
    name: "Sony PIX HD",
    channelNumber: 410,
    group: "Movies",
    language: "English",
    logoUrl: "https://jiotv.catchup.cdn.jio.com/dare_images/images/SonyPIX.png",
    emblemCode: "PIX",
    emblemColor: "#0891b2",
    isHd: true,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_APPLE_BIPBOP,
  },

  // News
  {
    id: "501",
    name: "DD News",
    channelNumber: 501,
    group: "News",
    language: "Hindi",
    logoUrl: "https://jiotvimages.cdn.jio.com/dare_images/images/DD_News.png",
    emblemCode: "DDN",
    emblemColor: "#dc2626",
    isHd: false,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_APPLE_BIPBOP,
  },
  {
    id: "502",
    name: "NDTV 24x7",
    channelNumber: 504,
    group: "News",
    language: "English",
    logoUrl: "https://jiotvimages.cdn.jio.com/dare_images/images/NDTV_24x7.png",
    emblemCode: "NDTV",
    emblemColor: "#b91c1c",
    isHd: false,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_MUX_BBB,
  },
  {
    id: "503",
    name: "CNBC Awaaz",
    channelNumber: 508,
    group: "News",
    language: "Hindi",
    logoUrl: "https://jiotvimages.cdn.jio.com/dare_images/images/CNBC_Awaaz.png",
    emblemCode: "CNBC",
    emblemColor: "#1d4ed8",
    isHd: false,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_TEARS_OF_STEEL,
  },
  {
    id: "504",
    name: "Aaj Tak",
    channelNumber: 510,
    group: "News",
    language: "Hindi",
    logoUrl: "https://jiotvimages.cdn.jio.com/dare_images/images/Aaj_Tak.png",
    emblemCode: "AT",
    emblemColor: "#e11d48",
    isHd: false,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_SINTEL,
  },

  // Kids (multi-language family + standalone)
  {
    id: "601",
    name: "Cartoon Network",
    channelNumber: 601,
    group: "Kids",
    language: "English",
    logoUrl: "https://jiotvimages.cdn.jio.com/dare_images/images/Cartoon_Network.png",
    emblemCode: "CN",
    emblemColor: "#0f172a",
    isHd: false,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_MUX_BBB,
  },
  {
    id: "602",
    name: "Cartoon Network Hindi",
    channelNumber: 602,
    group: "Kids",
    language: "Hindi",
    logoUrl: "https://jiotvimages.cdn.jio.com/dare_images/images/Cartoon_Network_Hindi.png",
    emblemCode: "CNH",
    emblemColor: "#334155",
    isHd: false,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_SINTEL,
  },
  {
    id: "603",
    name: "Cartoon Network Tamil",
    channelNumber: 603,
    group: "Kids",
    language: "Tamil",
    logoUrl: "https://jiotvimages.cdn.jio.com/dare_images/images/Cartoon_Network_Tamil.png",
    emblemCode: "CNT",
    emblemColor: "#1e293b",
    isHd: false,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_APPLE_BIPBOP,
  },
  {
    id: "604",
    name: "Pogo",
    channelNumber: 606,
    group: "Kids",
    language: "Hindi",
    logoUrl: "https://jiotvimages.cdn.jio.com/dare_images/images/Pogo.png",
    emblemCode: "POGO",
    emblemColor: "#ea580c",
    isHd: false,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_TEARS_OF_STEEL,
  },

  // Lifestyle (multi-language family)
  {
    id: "701",
    name: "TLC HD",
    channelNumber: 701,
    group: "Lifestyle",
    language: "English",
    logoUrl: "https://jiotvimages.cdn.jio.com/dare_images/images/TLC.png",
    emblemCode: "TLC",
    emblemColor: "#be185d",
    isHd: true,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_SINTEL,
  },
  {
    id: "702",
    name: "TLC Hindi HD",
    channelNumber: 702,
    group: "Lifestyle",
    language: "Hindi",
    logoUrl: "https://jiotvimages.cdn.jio.com/dare_images/images/TLC_Hindi.png",
    emblemCode: "TLCH",
    emblemColor: "#9d174d",
    isHd: true,
    hasCatchup: true,
    isDrm: false,
    streamUrl: STREAM_APPLE_BIPBOP,
  },

  // Music
  {
    id: "801",
    name: "MTV Beats HD",
    channelNumber: 801,
    group: "Music",
    language: "Hindi",
    logoUrl: "https://jiotvimages.cdn.jio.com/dare_images/images/MTV_Beats_HD.png",
    emblemCode: "MTV",
    emblemColor: "#f59e0b",
    isHd: true,
    hasCatchup: false,
    isDrm: false,
    streamUrl: STREAM_MUX_BBB,
  },
  {
    id: "802",
    name: "9XM",
    channelNumber: 804,
    group: "Music",
    language: "Hindi",
    logoUrl: "https://jiotvimages.cdn.jio.com/dare_images/images/9XM.png",
    emblemCode: "9XM",
    emblemColor: "#10b981",
    isHd: false,
    hasCatchup: false,
    isDrm: false,
    streamUrl: STREAM_TEARS_OF_STEEL,
  },

  // Malayalam Channels
  ...MALAYALAM_CHANNELS,

  // Tamil Channels
  ...TAMIL_CHANNELS,
];

const SHOW_CATALOG: Record<string, Array<{ title: string; desc: string; mins: number }>> = {
  Sports: [
    { title: "Test Match Replay: Day 3 Session 2", desc: "Extended highlights and tactical breakdown from the middle session.", mins: 90 },
    { title: "Premier League Live Build-Up", desc: "Pre-match team news, pitch report, and studio analysis.", mins: 60 },
    { title: "Championship Matchday Live", desc: "Full 90-minute broadcast with dual-camera tactical feed.", mins: 120 },
    { title: "Motorsport Grand Prix Qualifying", desc: "Live timing and qualifying laps from the main circuit.", mins: 90 },
    { title: "Cricket Inside Edge", desc: "Deep dive into bowling variations and fielding placements.", mins: 60 },
    { title: "Evening Sports Desk", desc: "Scores, standings, and post-match press briefings.", mins: 60 },
  ],
  Infotainment: [
    { title: "Engineering Extreme Bridges", desc: "How structural engineers span deep valleys under severe wind loads.", mins: 60 },
    { title: "Wild Monsoon: Western Ghats", desc: "Tracking nocturnal amphibians and canopy wildlife through peak rainfall.", mins: 60 },
    { title: "Ancient Trade Routes", desc: "Archaeological evidence of maritime spice corridors across the Indian Ocean.", mins: 90 },
    { title: "Modern Mega Factories", desc: "Inside precision turbine and semiconductor fabrication lines.", mins: 60 },
    { title: "Cosmos: Deep Field", desc: "Infrared observations of early galaxy clusters and star nurseries.", mins: 60 },
  ],
  Entertainment: [
    { title: "Morning Melodies & Classics", desc: "Curated acoustic performances and classic television moments.", mins: 60 },
    { title: "Family Kitchen Championship", desc: "Regional home cooks compete across three heritage courses.", mins: 60 },
    { title: "Prime Time Drama: Episode 412", desc: "Tensions rise at the ancestral estate as old letters surface.", mins: 60 },
    { title: "Weekend Comedy Hour", desc: "Stand-up sets and ensemble sketches recorded live in Mumbai.", mins: 90 },
    { title: "Late Night Studio Sessions", desc: "Unplugged conversations with filmmakers and composers.", mins: 60 },
  ],
  Movies: [
    { title: "The Monsoon Express", desc: "A suspense thriller set aboard an overnight coastal rail journey.", mins: 150 },
    { title: "City of Brass", desc: "Restored 4K edition of the acclaimed neo-noir crime drama.", mins: 120 },
    { title: "Horizon Line", desc: "An expedition drama following high-altitude surveyors.", mins: 120 },
    { title: "Midnight Matinee Classics", desc: "Double-feature showcase with director commentary.", mins: 150 },
  ],
  News: [
    { title: "Morning Briefing", desc: "Top national headlines, weather desk, and overnight market cues.", mins: 60 },
    { title: "Markets Opening Bell", desc: "Equity futures, rupee movement, and sector analyst roundtables.", mins: 60 },
    { title: "Midday National Bulletin", desc: "Live reports from state capitals and parliamentary committees.", mins: 60 },
    { title: "The 9 PM Newsroom", desc: "In-depth reporting and prime-time policy debate.", mins: 60 },
    { title: "Tech & Economy Tonight", desc: "Infrastructure policy, semiconductor manufacturing, and startup news.", mins: 60 },
  ],
  Kids: [
    { title: "Space Rangers Academy", desc: "Cadets solve orbital puzzles to restore the outpost beacon.", mins: 30 },
    { title: "Robo Workshop", desc: "Young inventors build clever contraptions for the science fair.", mins: 30 },
    { title: "Jungle Trails", desc: "Animated adventures across river valleys and treehouse villages.", mins: 60 },
    { title: "Classic Toon Marathon", desc: "Back-to-back episodes from the Saturday morning vault.", mins: 60 },
  ],
  Lifestyle: [
    { title: "Coastal Spice Trails", desc: "Exploring family-run bakeries and markets along the Malabar coast.", mins: 60 },
    { title: "Small Space Architecture", desc: "Clever timber joinery and daylighting in compact urban apartments.", mins: 60 },
    { title: "Artisan Pottery & Looms", desc: "Meet third-generation craftspeople preserving natural dye techniques.", mins: 60 },
  ],
  Music: [
    { title: "Morning Acoustic Mix", desc: "Indie folk, chill electronica, and unplugged film tracks.", mins: 90 },
    { title: "Top 20 Chart Countdown", desc: "This week's most-requested tracks with lyric overlays.", mins: 60 },
    { title: "Midnight Lo-Fi & Synth", desc: "Non-stop late-night instrumental and ambient sets.", mins: 90 },
  ],
  Education: [
    { title: "Science & Mathematics Hour", desc: "Interactive high-school physics, chemistry, and calculus lessons.", mins: 60 },
    { title: "Kerala Heritage & Literature", desc: "Exploring Malayalam poetry, classical prose, and regional history.", mins: 60 },
    { title: "Digital Skills Workshop", desc: "Hands-on coding, electronics, and robotics demonstrations for students.", mins: 60 },
  ],
  Religious: [
    { title: "Morning Devotional Hymns", desc: "Peaceful choral prayers, scripture readings, and reflections.", mins: 60 },
    { title: "Community Faith & Choir", desc: "Live sanctuary broadcast and inspirational talks for families.", mins: 60 },
    { title: "Evening Vespers & Meditation", desc: "Quiet evening contemplation, music, and blessings.", mins: 60 },
  ],
};

export function generateEpgForChannel(channelId: string): EpgProgram[] {
  const ch = CHANNELS.find((c) => c.id === channelId);
  const group = ch?.group ?? "Entertainment";
  const catalog = SHOW_CATALOG[group] ?? SHOW_CATALOG.Entertainment;

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const yesterdayStart = startOfToday.getTime() - 86_400_000;
  const endWindow = startOfToday.getTime() + 86_400_000 + 6 * 3_600_000; // Yesterday 00:00 -> Tomorrow 06:00

  // Deterministic offset per channel so rows have varied start/end boundaries
  const seed = Number(channelId) || 7;
  let cursor = yesterdayStart;
  let idx = seed % catalog.length;
  const programs: EpgProgram[] = [];

  while (cursor < endWindow) {
    const item = catalog[idx % catalog.length];
    const durationMs = item.mins * 60_000;
    const stopMs = cursor + durationMs;
    programs.push({
      id: `${channelId}-${cursor}`,
      title: item.title,
      description: item.desc,
      startMs: cursor,
      stopMs,
      srno: String(1000 + programs.length),
      showId: `${channelId}_${programs.length}`,
      showtime: new Date(cursor).toISOString(),
    });
    cursor = stopMs;
    idx++;
  }

  return programs;
}
