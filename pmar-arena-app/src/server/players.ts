import { randomBytes } from "node:crypto";
import { eq, desc, sql } from "drizzle-orm";
import { db } from "@/db";
import { players } from "@/db/schema";
import {
  DEFAULT_SETTINGS,
  getCharacter,
  levelFromXp,
  type Appearance,
  type GameSettings,
  type PlayerProfile,
} from "@/lib/game/types";

export function rowToProfile(row: typeof players.$inferSelect): PlayerProfile {
  const char = getCharacter(row.character);
  return {
    id: row.id,
    name: row.name,
    level: row.level,
    xp: row.xp,
    coins: row.coins,
    kills: row.kills,
    deaths: row.deaths,
    wins: row.wins,
    losses: row.losses,
    matches: row.matches,
    bestStreak: row.bestStreak,
    character: row.character,
    appearance: row.appearance ?? char.defaultAppearance,
    unlocked: row.unlocked ?? ["vanguard"],
    loadout: row.loadout,
    settings: { ...DEFAULT_SETTINGS, ...(row.settings ?? {}) },
    createdAt: row.createdAt?.toISOString(),
  };
}

export function sanitizeName(raw: unknown): string {
  const s = typeof raw === "string" ? raw : "";
  const cleaned = s.replace(/[^A-Za-z0-9_ .\-]/g, "").trim().slice(0, 16);
  return cleaned.length >= 3 ? cleaned : "";
}

export async function createOrLogin(rawName: unknown) {
  const name = sanitizeName(rawName);
  if (!name) throw new Error("Callsign must be 3-16 characters (letters, numbers, _ . -)");
  const existing = await db.select().from(players).where(eq(players.name, name)).limit(1);
  if (existing.length > 0) {
    const row = existing[0];
    await db
      .update(players)
      .set({ lastSeenAt: new Date() })
      .where(eq(players.id, row.id));
    return { profile: rowToProfile(row), token: row.token, created: false };
  }
  const token = randomBytes(24).toString("hex");
  const inserted = await db
    .insert(players)
    .values({
      name,
      token,
      character: "vanguard",
      unlocked: ["vanguard"],
      appearance: getCharacter("vanguard").defaultAppearance,
      settings: DEFAULT_SETTINGS,
    })
    .returning();
  return { profile: rowToProfile(inserted[0]), token, created: true };
}

export async function authPlayer(token: unknown): Promise<PlayerProfile | null> {
  if (typeof token !== "string" || token.length < 12) return null;
  const rows = await db.select().from(players).where(eq(players.token, token)).limit(1);
  if (rows.length === 0) return null;
  return rowToProfile(rows[0]);
}

export async function updatePlayer(
  token: unknown,
  patch: {
    character?: string;
    appearance?: Appearance;
    settings?: Partial<GameSettings>;
  },
) {
  const profile = await authPlayer(token);
  if (!profile) throw new Error("Not authenticated");
  const update: Record<string, unknown> = { lastSeenAt: new Date() };
  if (patch.character) {
    const def = getCharacter(patch.character);
    if (!profile.unlocked.includes(def.id)) throw new Error("Character is locked");
    update.character = def.id;
    update.loadout = def.weaponId;
    if (!patch.appearance) update.appearance = def.defaultAppearance;
  }
  if (patch.appearance) {
    const clean: Appearance = {
      primary: normalizeColor(patch.appearance.primary, "#2f6bff"),
      secondary: normalizeColor(patch.appearance.secondary, "#101a2e"),
      accent: normalizeColor(patch.appearance.accent, "#5ff3ff"),
    };
    update.appearance = clean;
  }
  if (patch.settings) {
    update.settings = { ...profile.settings, ...patch.settings };
  }
  const updated = await db
    .update(players)
    .set(update)
    .where(eq(players.id, profile.id))
    .returning();
  return rowToProfile(updated[0]);
}

export function normalizeColor(raw: unknown, fallback: string) {
  return typeof raw === "string" && /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : fallback;
}

export async function applyMatchProgress(
  token: unknown,
  payload: {
    kills: number;
    deaths: number;
    score: number;
    won: boolean;
    mode: string;
    duration: number;
    bestStreak?: number;
  },
) {
  const profile = await authPlayer(token);
  if (!profile) throw new Error("Not authenticated");
  const kills = clampInt(payload.kills, 0, 500);
  const deaths = clampInt(payload.deaths, 0, 500);
  const score = clampInt(payload.score, 0, 100000);
  const duration = clampInt(payload.duration, 0, 7200);
  const won = Boolean(payload.won);

  const xpGained =
    60 + kills * 28 + (won ? 180 : 0) + Math.round(score / 18) + (payload.mode === "survival" ? 40 : 0);
  const coinsGained = 25 + kills * 6 + (won ? 60 : 0);

  const newXp = profile.xp + xpGained;
  const lvl = levelFromXp(newXp);

  const updated = await db
    .update(players)
    .set({
      xp: newXp,
      level: lvl.level,
      coins: profile.coins + coinsGained,
      kills: profile.kills + kills,
      deaths: profile.deaths + deaths,
      wins: profile.wins + (won ? 1 : 0),
      losses: profile.losses + (won ? 0 : 1),
      matches: profile.matches + 1,
      bestStreak: Math.max(profile.bestStreak, clampInt(payload.bestStreak ?? 0, 0, 999)),
      lastSeenAt: new Date(),
    })
    .where(eq(players.id, profile.id))
    .returning();

  return {
    profile: rowToProfile(updated[0]),
    rewards: {
      xp: xpGained,
      coins: coinsGained,
      levelUp: lvl.level > profile.level,
      previousLevel: profile.level,
      duration,
    },
  };
}

export async function unlockCharacter(token: unknown, characterId: string) {
  const profile = await authPlayer(token);
  if (!profile) throw new Error("Not authenticated");
  const def = getCharacter(characterId);
  if (profile.unlocked.includes(def.id)) return { profile, unlocked: false };
  if (profile.coins < def.price) throw new Error(`Not enough coins. ${def.price - profile.coins} more needed.`);
  const unlocked = [...profile.unlocked, def.id];
  const updated = await db
    .update(players)
    .set({ coins: profile.coins - def.price, unlocked })
    .where(eq(players.id, profile.id))
    .returning();
  return { profile: rowToProfile(updated[0]), unlocked: true };
}

export async function claimDaily(token: unknown) {
  const profile = await authPlayer(token);
  if (!profile) throw new Error("Not authenticated");
  const bonus = 250;
  const updated = await db
    .update(players)
    .set({ coins: profile.coins + bonus, lastSeenAt: new Date() })
    .where(eq(players.id, profile.id))
    .returning();
  return { profile: rowToProfile(updated[0]), bonus };
}

export async function leaderboard(limit = 25) {
  const rows = await db
    .select()
    .from(players)
    .orderBy(desc(players.xp), desc(players.kills))
    .limit(limit);
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    level: r.level,
    xp: r.xp,
    kills: r.kills,
    deaths: r.deaths,
    wins: r.wins,
    matches: r.matches,
    character: r.character,
  }));
}

export async function globalStats() {
  const rows = await db
    .select({
      totalPlayers: sql<number>`count(*)::int`,
      totalMatches: sql<number>`coalesce(sum(${players.matches}),0)::int`,
      totalKills: sql<number>`coalesce(sum(${players.kills}),0)::int`,
    })
    .from(players);
  return rows[0] ?? { totalPlayers: 0, totalMatches: 0, totalKills: 0 };
}

function clampInt(v: unknown, min: number, max: number) {
  const n = typeof v === "number" ? v : Number.parseInt(String(v ?? 0), 10);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}
