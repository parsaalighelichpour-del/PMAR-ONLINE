export type GraphicsLevel = "low" | "medium" | "high";

export type GameMode = "tdm" | "ffa" | "survival" | "practice";

export type MapId = "neon_foundry" | "desert_outpost" | "sky_citadel";

export interface GameSettings {
  graphics: GraphicsLevel;
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  mouseSensitivity: number;
  invertY: boolean;
  fieldOfView: number;
  showFps: boolean;
  thirdPerson: boolean;
  showBlood: boolean;
  shadows: boolean;
  botCount: number;
  botDifficulty: "easy" | "normal" | "hard";
}

export const DEFAULT_SETTINGS: GameSettings = {
  graphics: "medium",
  masterVolume: 0.8,
  sfxVolume: 0.85,
  musicVolume: 0.35,
  mouseSensitivity: 1,
  invertY: false,
  fieldOfView: 82,
  showFps: true,
  thirdPerson: true,
  showBlood: true,
  shadows: true,
  botCount: 5,
  botDifficulty: "normal",
};

export interface Appearance {
  primary: string;
  secondary: string;
  accent: string;
}

export interface WeaponDef {
  id: string;
  name: string;
  kind: "auto" | "semi" | "burst" | "beam";
  damage: number;
  pellets: number;
  spread: number;
  fireRate: number; // shots per second
  magSize: number;
  reloadTime: number;
  range: number;
  color: string;
  recoil: number;
  sound: "rifle" | "smg" | "shotgun" | "sniper" | "cannon";
}

export const WEAPONS: Record<string, WeaponDef> = {
  pulse_rifle: {
    id: "pulse_rifle",
    name: "Pulse Rifle",
    kind: "auto",
    damage: 14,
    pellets: 1,
    spread: 0.012,
    fireRate: 9.5,
    magSize: 30,
    reloadTime: 1.7,
    range: 120,
    color: "#5ff3ff",
    recoil: 0.016,
    sound: "rifle",
  },
  spectre_smg: {
    id: "spectre_smg",
    name: "Spectre SMG",
    kind: "auto",
    damage: 9,
    pellets: 1,
    spread: 0.026,
    fireRate: 14,
    magSize: 40,
    reloadTime: 1.4,
    range: 80,
    color: "#ff9d4d",
    recoil: 0.013,
    sound: "smg",
  },
  slugger_shotgun: {
    id: "slugger_shotgun",
    name: "Slugger Shotgun",
    kind: "semi",
    damage: 9,
    pellets: 8,
    spread: 0.075,
    fireRate: 1.35,
    magSize: 6,
    reloadTime: 2.2,
    range: 34,
    color: "#ffd35f",
    recoil: 0.05,
    sound: "shotgun",
  },
  rail_marksman: {
    id: "rail_marksman",
    name: "Rail Marksman",
    kind: "semi",
    damage: 48,
    pellets: 1,
    spread: 0.001,
    fireRate: 1.55,
    magSize: 5,
    reloadTime: 2.4,
    range: 200,
    color: "#b98cff",
    recoil: 0.055,
    sound: "sniper",
  },
  havoc_cannon: {
    id: "havoc_cannon",
    name: "Havoc Cannon",
    kind: "auto",
    damage: 26,
    pellets: 1,
    spread: 0.03,
    fireRate: 2.2,
    magSize: 8,
    reloadTime: 2.6,
    range: 90,
    color: "#ff5d6c",
    recoil: 0.07,
    sound: "cannon",
  },
};

export interface CharacterDef {
  id: string;
  name: string;
  role: string;
  tagline: string;
  weaponId: string;
  unlockLevel: number;
  health: number;
  speed: number;
  damageMul: number;
  scale: number;
  build: "light" | "medium" | "heavy" | "mech";
  defaultAppearance: Appearance;
  palette: Appearance[];
  price: number;
}

export const CHARACTERS: CharacterDef[] = [
  {
    id: "vanguard",
    name: "Vanguard",
    role: "Assault",
    tagline: "Balanced frontline operator with a pulse rifle.",
    weaponId: "pulse_rifle",
    unlockLevel: 1,
    health: 100,
    speed: 6.4,
    damageMul: 1,
    scale: 1,
    build: "medium",
    defaultAppearance: { primary: "#2f6bff", secondary: "#101a2e", accent: "#5ff3ff" },
    palette: [
      { primary: "#2f6bff", secondary: "#101a2e", accent: "#5ff3ff" },
      { primary: "#20c997", secondary: "#0b211c", accent: "#9dffd8" },
      { primary: "#c026d3", secondary: "#1a0b22", accent: "#ffb0ff" },
      { primary: "#e2e8f0", secondary: "#1f2937", accent: "#38bdf8" },
    ],
    price: 0,
  },
  {
    id: "ronin",
    name: "Ronin",
    role: "Skirmisher",
    tagline: "Fast duelist. High mobility, light armour.",
    weaponId: "spectre_smg",
    unlockLevel: 2,
    health: 86,
    speed: 7.6,
    damageMul: 0.98,
    scale: 0.95,
    build: "light",
    defaultAppearance: { primary: "#e0344b", secondary: "#1b0d12", accent: "#ffd35f" },
    palette: [
      { primary: "#e0344b", secondary: "#1b0d12", accent: "#ffd35f" },
      { primary: "#0ea5e9", secondary: "#08131f", accent: "#f0abfc" },
      { primary: "#111827", secondary: "#0b0f17", accent: "#ef4444" },
    ],
    price: 600,
  },
  {
    id: "juggernaut",
    name: "Juggernaut",
    role: "Heavy",
    tagline: "Walking wall. Soaks damage, brings a cannon.",
    weaponId: "havoc_cannon",
    unlockLevel: 4,
    health: 145,
    speed: 5.4,
    damageMul: 1.12,
    scale: 1.12,
    build: "heavy",
    defaultAppearance: { primary: "#c98a2e", secondary: "#211a0d", accent: "#ff8a3d" },
    palette: [
      { primary: "#c98a2e", secondary: "#211a0d", accent: "#ff8a3d" },
      { primary: "#4b5563", secondary: "#111418", accent: "#f97316" },
      { primary: "#7c3aed", secondary: "#170f2b", accent: "#22d3ee" },
    ],
    price: 1200,
  },
  {
    id: "phantom",
    name: "Phantom",
    role: "Marksman",
    tagline: "Long range precision with a rail weapon.",
    weaponId: "rail_marksman",
    unlockLevel: 3,
    health: 90,
    speed: 6.8,
    damageMul: 1.05,
    scale: 0.99,
    build: "light",
    defaultAppearance: { primary: "#6d5cff", secondary: "#100e24", accent: "#b98cff" },
    palette: [
      { primary: "#6d5cff", secondary: "#100e24", accent: "#b98cff" },
      { primary: "#0f766e", secondary: "#04201d", accent: "#5eead4" },
      { primary: "#e5e7eb", secondary: "#1b1f27", accent: "#a78bfa" },
    ],
    price: 900,
  },
  {
    id: "striker",
    name: "Striker",
    role: "Breacher",
    tagline: "Shotgun brawler tuned for close quarters.",
    weaponId: "slugger_shotgun",
    unlockLevel: 2,
    health: 112,
    speed: 6.9,
    damageMul: 1.04,
    scale: 1.03,
    build: "medium",
    defaultAppearance: { primary: "#e2703a", secondary: "#1d1208", accent: "#ffe08a" },
    palette: [
      { primary: "#e2703a", secondary: "#1d1208", accent: "#ffe08a" },
      { primary: "#3b82f6", secondary: "#0a1526", accent: "#a5f3fc" },
      { primary: "#1f2937", secondary: "#0b0e14", accent: "#f59e0b" },
    ],
    price: 800,
  },
  {
    id: "titan",
    name: "Titan",
    role: "Mech",
    tagline: "Heavy assault frame with reinforced plating.",
    weaponId: "pulse_rifle",
    unlockLevel: 6,
    health: 128,
    speed: 6.1,
    damageMul: 1.1,
    scale: 1.16,
    build: "mech",
    defaultAppearance: { primary: "#2b3d4f", secondary: "#0c1116", accent: "#39ff88" },
    palette: [
      { primary: "#2b3d4f", secondary: "#0c1116", accent: "#39ff88" },
      { primary: "#4c1d95", secondary: "#0b0616", accent: "#f472b6" },
      { primary: "#78350f", secondary: "#150c04", accent: "#fbbf24" },
    ],
    price: 1500,
  },
];

export function getCharacter(id: string): CharacterDef {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
}

export interface MapDef {
  id: MapId;
  name: string;
  subtitle: string;
  mode: "industrial" | "desert" | "sky";
  size: number;
  skyTop: string;
  skyBottom: string;
  fog: string;
  ambient: number;
  sun: string;
  sunIntensity: number;
}

export const MAPS: MapDef[] = [
  {
    id: "neon_foundry",
    name: "Neon Foundry",
    subtitle: "Industrial refinery · close quarters",
    mode: "industrial",
    size: 62,
    skyTop: "#07121f",
    skyBottom: "#123049",
    fog: "#0a1a2a",
    ambient: 0.85,
    sun: "#9fd9ff",
    sunIntensity: 1.5,
  },
  {
    id: "desert_outpost",
    name: "Desert Outpost",
    subtitle: "Open sightlines · long range",
    mode: "desert",
    size: 74,
    skyTop: "#2c5f8a",
    skyBottom: "#f0c48a",
    fog: "#dcc39a",
    ambient: 1.15,
    sun: "#ffe1b0",
    sunIntensity: 2.4,
  },
  {
    id: "sky_citadel",
    name: "Sky Citadel",
    subtitle: "Floating platform · vertical fights",
    mode: "sky",
    size: 58,
    skyTop: "#120a2e",
    skyBottom: "#6d5cff",
    fog: "#241a4d",
    ambient: 0.95,
    sun: "#d7c8ff",
    sunIntensity: 1.9,
  },
];

export function getMap(id: string): MapDef {
  return MAPS.find((m) => m.id === id) ?? MAPS[0];
}

export const GAME_MODES: {
  id: GameMode;
  name: string;
  desc: string;
  teamBased: boolean;
  scoreLimit: number;
  timeLimit: number;
  icon: string;
}[] = [
  {
    id: "tdm",
    name: "Team Deathmatch",
    desc: "Two squads fight for the highest kill count.",
    teamBased: true,
    scoreLimit: 50,
    timeLimit: 420,
    icon: "⚔",
  },
  {
    id: "ffa",
    name: "Free For All",
    desc: "Every operator for themselves.",
    teamBased: false,
    scoreLimit: 25,
    timeLimit: 420,
    icon: "☠",
  },
  {
    id: "survival",
    name: "Survival",
    desc: "Hold the arena against escalating waves.",
    teamBased: true,
    scoreLimit: 10,
    timeLimit: 0,
    icon: "🛡",
  },
  {
    id: "practice",
    name: "Practice Range",
    desc: "Train against passive targets, no pressure.",
    teamBased: false,
    scoreLimit: 0,
    timeLimit: 0,
    icon: "◎",
  },
];

export function getMode(id: string) {
  return GAME_MODES.find((m) => m.id === id) ?? GAME_MODES[0];
}

export interface PlayerProfile {
  id: number;
  name: string;
  level: number;
  xp: number;
  coins: number;
  kills: number;
  deaths: number;
  wins: number;
  losses: number;
  matches: number;
  bestStreak: number;
  character: string;
  appearance: Appearance;
  unlocked: string[];
  loadout: string;
  settings: GameSettings;
  createdAt?: string;
}

export interface XpCurveInfo {
  level: number;
  xpIntoLevel: number;
  xpForNext: number;
  progress: number;
}

export function levelFromXp(xp: number): {
  level: number;
  into: number;
  next: number;
  progress: number;
} {
  let level = 1;
  let remaining = Math.max(0, xp);
  let need = 400;
  while (remaining >= need && level < 200) {
    remaining -= need;
    level += 1;
    need = Math.round(400 + (level - 1) * 220);
  }
  return { level, into: remaining, next: need, progress: Math.min(1, remaining / need) };
}
