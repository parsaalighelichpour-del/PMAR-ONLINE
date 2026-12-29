import { NextResponse } from "next/server";
import { authPlayer } from "@/server/players";
import { lobby } from "@/server/lobby";
import type { LobbyMemberInput } from "@/lib/net/protocol";
import type { GameMode, MapId } from "@/lib/game/types";

export const dynamic = "force-dynamic";

function bearer(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  if (header.toLowerCase().startsWith("bearer ")) return header.slice(7).trim();
  return "";
}

function toInput(profile: NonNullable<Awaited<ReturnType<typeof authPlayer>>>): LobbyMemberInput {
  return {
    id: profile.id,
    name: profile.name,
    level: profile.level,
    character: profile.character,
    appearance: profile.appearance,
  };
}

export async function POST(request: Request) {
  try {
    const token = bearer(request);
    const profile = await authPlayer(token);
    if (!profile) return NextResponse.json({ ok: false, error: "Not authenticated" }, { status: 401 });
    const body = await request.json();
    const action = String(body?.action ?? "");
    const input = toInput(profile);

    switch (action) {
      case "create": {
        const room = lobby.createRoom(input, {
          mode: (body.mode ?? "tdm") as GameMode,
          mapId: (body.mapId ?? "neon_foundry") as MapId,
          isPrivate: Boolean(body.isPrivate),
          maxPlayers: Number(body.maxPlayers ?? 8),
          name: body.name,
        });
        return NextResponse.json({ ok: true, room: lobby.toNetState(room, 0) });
      }
      case "quick": {
        const room = lobby.quickMatch(input, (body.mode ?? "tdm") as GameMode, (body.mapId ?? "neon_foundry") as MapId);
        return NextResponse.json({ ok: true, room: lobby.toNetState(room, 0) });
      }
      case "join": {
        const key = String(body.roomId ?? body.code ?? "");
        const room = lobby.joinRoom(input, key);
        return NextResponse.json({ ok: true, room: lobby.toNetState(room, 0) });
      }
      case "leave": {
        lobby.leaveRoom(profile.id);
        return NextResponse.json({ ok: true });
      }
      case "ready": {
        const room = lobby.setReady(profile.id, String(body.roomId), Boolean(body.ready));
        return NextResponse.json({ ok: true, room: lobby.toNetState(room, 0) });
      }
      case "team": {
        const room = lobby.setTeam(profile.id, String(body.roomId), Number(body.team ?? 0));
        return NextResponse.json({ ok: true, room: lobby.toNetState(room, 0) });
      }
      case "start": {
        const room = lobby.startMatch(profile.id, String(body.roomId));
        return NextResponse.json({ ok: true, room: lobby.toNetState(room, 0) });
      }
      case "reset": {
        const room = lobby.resetToLobby(profile.id, String(body.roomId));
        return NextResponse.json({ ok: true, room: lobby.toNetState(room, 0) });
      }
      case "refresh": {
        const room = lobby.getRoom(String(body.roomId));
        if (!room) throw new Error("Room not found");
        lobby.touch(profile.id, room.id);
        return NextResponse.json({ ok: true, room: lobby.toNetState(room, Number(body.since ?? 0)) });
      }
      default:
        throw new Error("Unknown lobby action");
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Lobby request failed";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
