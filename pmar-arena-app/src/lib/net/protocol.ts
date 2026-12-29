import type { Appearance, GameMode, MapId } from "@/lib/game/types";

export type NetStatus = "lobby" | "countdown" | "playing" | "ended";

export interface NetPlayerState {
  id: number;
  name: string;
  character: string;
  appearance: Appearance;
  team: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  anim: string;
  hp: number;
  maxHp: number;
  alive: boolean;
  kills: number;
  deaths: number;
  score: number;
  firing?: boolean;
  ts: number;
}

export type NetEvent =
  | {
      t: "shot";
      from: number;
      origin: [number, number, number];
      dir: [number, number, number];
      weapon: string;
      hit?: [number, number, number] | null;
    }
  | { t: "damage"; from: number; to: number; dmg: number }
  | { t: "kill"; killer: number; victim: number; weapon: string }
  | { t: "spawn"; id: number; x: number; y: number; z: number }
  | { t: "chat"; from: number; name: string; text: string }
  | { t: "end"; winnerTeam?: number; winnerId?: number };

export interface NetRoomState {
  id: string;
  code: string;
  name: string;
  mode: GameMode;
  mapId: MapId;
  isPrivate: boolean;
  maxPlayers: number;
  hostId: number;
  status: NetStatus;
  seq: number;
  timeLeft: number;
  scoreLimit: number;
  teamScores: [number, number];
  countdown: number;
  players: NetPlayerState[];
  members: {
    id: number;
    name: string;
    level: number;
    character: string;
    appearance: Appearance;
    team: number;
    ready: boolean;
    isHost: boolean;
    online: boolean;
  }[];
  events: { seq: number; data: NetEvent }[];
  winnerTeam?: number;
  winnerId?: number;
}

export interface RoomSummary {
  id: string;
  code: string;
  name: string;
  mode: GameMode;
  mapId: MapId;
  isPrivate: boolean;
  maxPlayers: number;
  playerCount: number;
  status: NetStatus;
  hostName: string;
}

export interface LobbyMemberInput {
  id: number;
  name: string;
  level: number;
  character: string;
  appearance: Appearance;
}
