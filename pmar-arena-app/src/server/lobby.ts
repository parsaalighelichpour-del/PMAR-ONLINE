import type {
  LobbyMemberInput,
  NetEvent,
  NetPlayerState,
  NetRoomState,
  NetStatus,
  RoomSummary,
} from "@/lib/net/protocol";
import { getCharacter, getMode, type Appearance, type GameMode, type MapId } from "@/lib/game/types";

interface Member {
  id: number;
  name: string;
  level: number;
  character: string;
  appearance: Appearance;
  team: number;
  ready: boolean;
  lastSeen: number;
}

interface Room {
  id: string;
  code: string;
  name: string;
  mode: GameMode;
  mapId: MapId;
  isPrivate: boolean;
  maxPlayers: number;
  hostId: number;
  status: NetStatus;
  createdAt: number;
  updatedAt: number;
  members: Map<number, Member>;
  states: Map<number, NetPlayerState>;
  seq: number;
  events: { seq: number; data: NetEvent }[];
  teamScores: [number, number];
  startedAt: number;
  countdownEndsAt: number;
  endedAt: number;
  winnerTeam?: number;
  winnerId?: number;
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ROOM_TTL = 1000 * 60 * 60 * 3;
const IDLE_TTL = 1000 * 60 * 25;

function makeCode(len = 5) {
  let out = "";
  for (let i = 0; i < len; i += 1) {
    out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return out;
}

class Lobby {
  rooms = new Map<string, Room>();
  playerRoom = new Map<number, string>();

  private prune() {
    const now = Date.now();
    for (const [id, room] of this.rooms) {
      if (now - room.updatedAt > IDLE_TTL || now - room.createdAt > ROOM_TTL) {
        for (const m of room.members.values()) {
          if (this.playerRoom.get(m.id) === id) this.playerRoom.delete(m.id);
        }
        this.rooms.delete(id);
      }
    }
  }

  private findRoomByIdOrCode(key: string) {
    if (this.rooms.has(key)) return this.rooms.get(key)!;
    const upper = key.toUpperCase();
    for (const room of this.rooms.values()) {
      if (room.code === upper) return room;
    }
    return undefined;
  }

  createRoom(
    host: LobbyMemberInput,
    opts: { mode: GameMode; mapId: MapId; isPrivate: boolean; maxPlayers: number; name?: string },
  ): Room {
    this.prune();
    // Remove the host from any previous room
    this.leaveRoom(host.id);
    const id = `r_${makeCode(10)}`;
    let code = makeCode();
    while (this.findRoomByIdOrCode(code)) code = makeCode();
    const room: Room = {
      id,
      code,
      name: opts.name?.trim() || `${host.name}'s Arena`,
      mode: opts.mode,
      mapId: opts.mapId,
      isPrivate: opts.isPrivate,
      maxPlayers: Math.max(2, Math.min(12, opts.maxPlayers)),
      hostId: host.id,
      status: "lobby",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      members: new Map(),
      states: new Map(),
      seq: 0,
      events: [],
      teamScores: [0, 0],
      startedAt: 0,
      countdownEndsAt: 0,
      endedAt: 0,
    };
    this.rooms.set(id, room);
    this.addMember(room, host);
    return room;
  }

  private addMember(room: Room, input: LobbyMemberInput) {
    const existing = room.members.get(input.id);
    const teamCount = [0, 0];
    for (const m of room.members.values()) teamCount[m.team] += 1;
    const team = existing ? existing.team : teamCount[0] <= teamCount[1] ? 0 : 1;
    room.members.set(input.id, {
      id: input.id,
      name: input.name,
      level: input.level,
      character: input.character,
      appearance: input.appearance,
      team,
      ready: existing?.ready ?? false,
      lastSeen: Date.now(),
    });
    room.updatedAt = Date.now();
    this.playerRoom.set(input.id, room.id);
  }

  joinRoom(player: LobbyMemberInput, key: string): Room {
    this.prune();
    const room = this.findRoomByIdOrCode(key);
    if (!room) throw new Error("Room not found. Check the room code.");
    if (room.status === "playing" || room.status === "countdown") {
      if (!room.members.has(player.id)) throw new Error("Match already in progress.");
    }
    if (!room.members.has(player.id) && room.members.size >= room.maxPlayers) {
      throw new Error("Room is full.");
    }
    if (this.playerRoom.get(player.id) && this.playerRoom.get(player.id) !== room.id) {
      this.leaveRoom(player.id);
    }
    this.addMember(room, player);
    return room;
  }

  leaveRoom(playerId: number) {
    const roomId = this.playerRoom.get(playerId);
    if (!roomId) return;
    const room = this.rooms.get(roomId);
    this.playerRoom.delete(playerId);
    if (!room) return;
    room.members.delete(playerId);
    room.states.delete(playerId);
    this.pushEvent(room, { t: "spawn", id: playerId, x: 0, y: -999, z: 0 });
    if (room.hostId === playerId) {
      const next = room.members.values().next().value as Member | undefined;
      if (next) room.hostId = next.id;
    }
    if (room.members.size === 0) {
      this.rooms.delete(room.id);
    }
    room.updatedAt = Date.now();
  }

  touch(playerId: number, roomId: string) {
    const room = this.rooms.get(roomId);
    if (!room) return;
    const m = room.members.get(playerId);
    if (m) m.lastSeen = Date.now();
    room.updatedAt = Date.now();
  }

  setReady(playerId: number, roomId: string, ready: boolean) {
    const room = this.rooms.get(roomId);
    if (!room) throw new Error("Room not found");
    const m = room.members.get(playerId);
    if (m) m.ready = ready;
    room.updatedAt = Date.now();
    return room;
  }

  setTeam(playerId: number, roomId: string, team: number) {
    const room = this.rooms.get(roomId);
    if (!room) throw new Error("Room not found");
    const m = room.members.get(playerId);
    if (m) m.team = team === 1 ? 1 : 0;
    room.updatedAt = Date.now();
    return room;
  }

  startMatch(playerId: number, roomId: string) {
    const room = this.rooms.get(roomId);
    if (!room) throw new Error("Room not found");
    if (room.hostId !== playerId) throw new Error("Only the host can start the match");
    room.status = "countdown";
    room.countdownEndsAt = Date.now() + 4000;
    room.startedAt = Date.now();
    room.teamScores = [0, 0];
    room.winnerTeam = undefined;
    room.winnerId = undefined;
    room.endedAt = 0;
    room.events = [];
    room.seq = 0;
    for (const m of room.members.values()) {
      room.states.set(m.id, {
        id: m.id,
        name: m.name,
        character: m.character,
        appearance: m.appearance,
        team: m.team,
        x: 0,
        y: 3,
        z: 0,
        yaw: 0,
        pitch: 0,
        anim: "idle",
        hp: getCharacter(m.character).health,
        maxHp: getCharacter(m.character).health,
        alive: true,
        kills: 0,
        deaths: 0,
        score: 0,
        ts: Date.now(),
      });
    }
    room.updatedAt = Date.now();
    return room;
  }

  resetToLobby(playerId: number, roomId: string) {
    const room = this.rooms.get(roomId);
    if (!room) throw new Error("Room not found");
    if (room.hostId !== playerId) throw new Error("Only the host can reset the room");
    room.status = "lobby";
    room.states.clear();
    room.teamScores = [0, 0];
    room.events = [];
    room.seq = 0;
    room.winnerTeam = undefined;
    room.winnerId = undefined;
    room.updatedAt = Date.now();
    return room;
  }

  private pushEvent(room: Room, data: NetEvent) {
    room.seq += 1;
    room.events.push({ seq: room.seq, data });
    if (room.events.length > 300) room.events.splice(0, room.events.length - 300);
  }

  /** Push a member's own positional state up to the server. */
  pushState(playerId: number, roomId: string, state: Partial<NetPlayerState>) {
    const room = this.rooms.get(roomId);
    if (!room) throw new Error("Room not found");
    const member = room.members.get(playerId);
    if (!member) throw new Error("Not a member of this room");
    member.lastSeen = Date.now();
    const prev = room.states.get(playerId);
    const charDef = getCharacter(member.character);
    const next: NetPlayerState = {
      id: playerId,
      name: member.name,
      character: member.character,
      appearance: member.appearance,
      team: member.team,
      x: state.x ?? prev?.x ?? 0,
      y: state.y ?? prev?.y ?? 0,
      z: state.z ?? prev?.z ?? 0,
      yaw: state.yaw ?? prev?.yaw ?? 0,
      pitch: state.pitch ?? prev?.pitch ?? 0,
      anim: state.anim ?? prev?.anim ?? "idle",
      hp: prev?.hp ?? charDef.health,
      maxHp: charDef.health,
      alive: prev?.alive ?? true,
      kills: prev?.kills ?? 0,
      deaths: prev?.deaths ?? 0,
      score: prev?.score ?? 0,
      firing: state.firing ?? false,
      ts: Date.now(),
    };
    room.states.set(playerId, next);
    room.updatedAt = Date.now();
    return next;
  }

  /** Server-authoritative gameplay events: damage, kills, spawn requests. */
  pushEventFromPlayer(playerId: number, roomId: string, event: NetEvent) {
    const room = this.rooms.get(roomId);
    if (!room) throw new Error("Room not found");
    const member = room.members.get(playerId);
    if (!member) throw new Error("Not a member of this room");
    member.lastSeen = Date.now();
    room.updatedAt = Date.now();

    if (room.status !== "playing") {
      if (event.t === "spawn") {
        const st = room.states.get(playerId);
        if (st) {
          st.x = event.x;
          st.y = event.y;
          st.z = event.z;
          st.alive = true;
          st.hp = st.maxHp;
        }
        this.pushEvent(room, event);
      }
      return;
    }

    if (event.t === "shot") {
      this.pushEvent(room, { ...event, from: playerId });
      return;
    }

    if (event.t === "chat") {
      this.pushEvent(room, { ...event, from: playerId, name: member.name });
      return;
    }

    if (event.t === "spawn") {
      const st = room.states.get(playerId);
      if (st) {
        st.alive = true;
        st.hp = st.maxHp;
        st.x = event.x;
        st.y = event.y;
        st.z = event.z;
      }
      this.pushEvent(room, event);
      return;
    }

    if (event.t === "damage") {
      const victim = room.states.get(event.to);
      if (!victim || !victim.alive) return;
      const dmg = Math.max(0, Math.min(200, Math.round(event.dmg)));
      victim.hp = Math.max(0, victim.hp - dmg);
      this.pushEvent(room, { t: "damage", from: playerId, to: event.to, dmg });
      if (victim.hp <= 0) {
        victim.alive = false;
        victim.deaths += 1;
        const killer = room.states.get(playerId);
        if (killer) {
          killer.kills += 1;
          killer.score += 100;
        }
        if (room.mode === "tdm") {
          const t = killer?.team ?? 0;
          room.teamScores[t] += 1;
          const limit = getMode(room.mode).scoreLimit;
          if (room.teamScores[t] >= limit) this.finish(room, t);
        }
        this.pushEvent(room, { t: "kill", killer: playerId, victim: event.to, weapon: "unknown" });
      }
      return;
    }
  }

  private finish(room: Room, winnerTeam?: number, winnerId?: number) {
    if (room.status === "ended") return;
    room.status = "ended";
    room.endedAt = Date.now();
    room.winnerTeam = winnerTeam;
    room.winnerId = winnerId;
    this.pushEvent(room, { t: "end", winnerTeam, winnerId });
  }

  /** Periodic housekeeping, called on reads. */
  tick(room: Room) {
    const now = Date.now();
    if (room.status === "countdown" && now >= room.countdownEndsAt) {
      room.status = "playing";
      room.startedAt = now;
      room.updatedAt = now;
    }
    if (room.status === "playing") {
      const modeDef = getMode(room.mode);
      if (room.mode === "ffa") {
        let best: NetPlayerState | undefined;
        for (const st of room.states.values()) {
          if (!best || st.kills > best.kills) best = st;
        }
        if (best && best.kills >= modeDef.scoreLimit) this.finish(room, undefined, best.id);
      }
      if (modeDef.timeLimit > 0) {
        const left = Math.max(0, modeDef.timeLimit - (now - room.startedAt) / 1000);
        if (left <= 0) {
          if (room.mode === "tdm") {
            const wt = room.teamScores[0] >= room.teamScores[1] ? 0 : 1;
            this.finish(room, wt);
          } else {
            let best: NetPlayerState | undefined;
            for (const st of room.states.values()) {
              if (!best || st.kills > best.kills) best = st;
            }
            this.finish(room, undefined, best?.id);
          }
        }
      }
    }
  }

  toNetState(room: Room, sinceSeq: number): NetRoomState {
    this.tick(room);
    const modeDef = getMode(room.mode);
    const now = Date.now();
    let timeLeft = modeDef.timeLimit;
    let countdown = 0;
    if (room.status === "countdown") {
      countdown = Math.max(0, Math.ceil((room.countdownEndsAt - now) / 1000));
    } else if (room.status === "playing") {
      timeLeft = modeDef.timeLimit > 0 ? Math.max(0, modeDef.timeLimit - (now - room.startedAt) / 1000) : 0;
    } else if (room.status === "ended") {
      timeLeft = 0;
    }
    return {
      id: room.id,
      code: room.code,
      name: room.name,
      mode: room.mode,
      mapId: room.mapId,
      isPrivate: room.isPrivate,
      maxPlayers: room.maxPlayers,
      hostId: room.hostId,
      status: room.status,
      seq: room.seq,
      timeLeft,
      scoreLimit: modeDef.scoreLimit,
      teamScores: [room.teamScores[0], room.teamScores[1]],
      countdown,
      players: [...room.states.values()],
      members: [...room.members.values()].map((m) => ({
        id: m.id,
        name: m.name,
        level: m.level,
        character: m.character,
        appearance: m.appearance,
        team: m.team,
        ready: m.ready,
        isHost: room.hostId === m.id,
        online: now - m.lastSeen < 12000,
      })),
      events: room.events.filter((e) => e.seq > sinceSeq),
      winnerTeam: room.winnerTeam,
      winnerId: room.winnerId,
    };
  }

  listRooms(): RoomSummary[] {
    this.prune();
    const out: RoomSummary[] = [];
    for (const room of this.rooms.values()) {
      if (room.isPrivate) continue;
      if (room.status === "ended") continue;
      const host = room.members.get(room.hostId);
      out.push({
        id: room.id,
        code: room.code,
        name: room.name,
        mode: room.mode,
        mapId: room.mapId,
        isPrivate: room.isPrivate,
        maxPlayers: room.maxPlayers,
        playerCount: room.members.size,
        status: room.status,
        hostName: host?.name ?? "Unknown",
      });
    }
    return out.sort((a, b) => b.playerCount - a.playerCount);
  }

  quickMatch(player: LobbyMemberInput, mode: GameMode, mapId: MapId): Room {
    this.prune();
    // Prefer an existing open public room with the same mode
    let best: Room | undefined;
    for (const room of this.rooms.values()) {
      if (room.isPrivate) continue;
      if (room.mode !== mode) continue;
      if (room.status !== "lobby") continue;
      if (room.members.size >= room.maxPlayers) continue;
      if (!best || room.members.size > best.members.size) best = room;
    }
    if (best) return this.joinRoom(player, best.id);
    return this.createRoom(player, { mode, mapId, isPrivate: false, maxPlayers: 8 });
  }

  getRoom(roomId: string) {
    return this.rooms.get(roomId);
  }
}

const globalForLobby = globalThis as typeof globalThis & { __pmarLobby?: Lobby };
export const lobby: Lobby = globalForLobby.__pmarLobby ?? new Lobby();
globalForLobby.__pmarLobby = lobby;
