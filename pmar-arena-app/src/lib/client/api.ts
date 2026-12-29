import type { RoomSummary, NetRoomState } from "@/lib/net/protocol";
import type { Appearance, GameMode, GameSettings, MapId, PlayerProfile } from "@/lib/game/types";

export const TOKEN_KEY = "pmar.token";

export function getToken(): string {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(TOKEN_KEY) ?? "";
}

export function setToken(token: string) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const token = getToken();
  const res = await fetch(url, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  const json = (await res.json()) as T & { ok?: boolean; error?: string };
  if (!res.ok || json.ok === false) {
    throw new Error(json.error ?? `Request failed (${res.status})`);
  }
  return json;
}

export function login(name: string) {
  return request<{ profile: PlayerProfile; token: string; created: boolean }>("/api/auth/session", {
    method: "POST",
    body: JSON.stringify({ name }),
  });
}

export function fetchProfile() {
  return request<{ profile: PlayerProfile }>("/api/player");
}

export function patchProfile(payload: {
  character?: string;
  appearance?: Partial<Appearance>;
  settings?: Partial<GameSettings>;
  action?: "unlock" | "daily";
  characterId?: string;
}) {
  return request<{ profile: PlayerProfile; unlocked?: boolean; bonus?: number }>("/api/player", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export interface LeaderboardRow {
  id: number;
  name: string;
  level: number;
  xp: number;
  kills: number;
  deaths: number;
  wins: number;
  matches: number;
  character: string;
}

export function fetchLeaderboard() {
  return request<{
    leaderboard: LeaderboardRow[];
    stats: { totalPlayers: number; totalMatches: number; totalKills: number };
  }>("/api/player?view=leaderboard");
}

export function listRooms() {
  return request<{ rooms: RoomSummary[] }>("/api/lobby/rooms");
}

export type LobbyAction =
  | { action: "create"; mode: GameMode; mapId: MapId; isPrivate: boolean; maxPlayers: number; name?: string }
  | { action: "quick"; mode: GameMode; mapId: MapId }
  | { action: "join"; code?: string; roomId?: string }
  | { action: "leave" }
  | { action: "ready"; roomId: string; ready: boolean }
  | { action: "team"; roomId: string; team: number }
  | { action: "start"; roomId: string }
  | { action: "reset"; roomId: string }
  | { action: "refresh"; roomId: string; since?: number };

export function lobbyAction(payload: LobbyAction) {
  return request<{ room?: NetRoomState }>("/api/lobby/actions", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function completeMatch(payload: {
  mode: GameMode;
  mapId: MapId;
  kills: number;
  deaths: number;
  score: number;
  won: boolean;
  duration: number;
  bestStreak: number;
  winnerTeam?: number;
  winnerId?: number;
  roomCode?: string;
  board: {
    playerId?: number;
    name: string;
    team: number;
    kills: number;
    deaths: number;
    score: number;
    won: boolean;
  }[];
}) {
  return request<{
    profile: PlayerProfile;
    rewards: { xp: number; coins: number; levelUp: boolean; previousLevel: number };
  }>("/api/match/complete", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
