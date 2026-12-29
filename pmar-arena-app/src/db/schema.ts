import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import type { Appearance, GameSettings } from "@/lib/game/types";

export const players = pgTable("players", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  token: text("token").notNull(),
  level: integer("level").notNull().default(1),
  xp: integer("xp").notNull().default(0),
  coins: integer("coins").notNull().default(750),
  kills: integer("kills").notNull().default(0),
  deaths: integer("deaths").notNull().default(0),
  wins: integer("wins").notNull().default(0),
  losses: integer("losses").notNull().default(0),
  matches: integer("matches").notNull().default(0),
  bestStreak: integer("best_streak").notNull().default(0),
  character: text("character").notNull().default("vanguard"),
  loadout: text("loadout").notNull().default("pulse_rifle"),
  appearance: jsonb("appearance").$type<Appearance>(),
  unlocked: jsonb("unlocked").$type<string[]>(),
  settings: jsonb("settings").$type<GameSettings>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
});

export const matches = pgTable("matches", {
  id: serial("id").primaryKey(),
  mode: text("mode").notNull(),
  mapId: text("map_id").notNull(),
  roomCode: text("room_code"),
  winnerTeam: integer("winner_team"),
  duration: integer("duration").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const matchResults = pgTable("match_results", {
  id: serial("id").primaryKey(),
  matchId: integer("match_id").notNull(),
  playerId: integer("player_id"),
  displayName: text("display_name").notNull(),
  team: integer("team").notNull().default(0),
  kills: integer("kills").notNull().default(0),
  deaths: integer("deaths").notNull().default(0),
  score: integer("score").notNull().default(0),
  xpGained: integer("xp_gained").notNull().default(0),
  won: boolean("won").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type PlayerRow = typeof players.$inferSelect;
export type MatchRow = typeof matches.$inferSelect;
