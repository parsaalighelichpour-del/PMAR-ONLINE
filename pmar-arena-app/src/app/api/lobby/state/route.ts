import { NextResponse } from "next/server";
import { authPlayer } from "@/server/players";
import { lobby } from "@/server/lobby";
import type { NetEvent, NetPlayerState } from "@/lib/net/protocol";

export const dynamic = "force-dynamic";

function bearer(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  if (header.toLowerCase().startsWith("bearer ")) return header.slice(7).trim();
  return "";
}

/**
 * Combined in-match sync: push the local player's positional state (and any
 * queued gameplay events) and receive the full room snapshot plus everything
 * that happened since `since`.
 */
export async function POST(request: Request) {
  try {
    const token = bearer(request);
    const profile = await authPlayer(token);
    if (!profile) return NextResponse.json({ ok: false, error: "Not authenticated" }, { status: 401 });
    const body = await request.json();
    const roomId = String(body?.roomId ?? "");
    const since = Number(body?.since ?? 0);
    const room = lobby.getRoom(roomId);
    if (!room) return NextResponse.json({ ok: false, error: "Room not found" }, { status: 404 });

    if (body?.self && typeof body.self === "object") {
      lobby.pushState(profile.id, roomId, body.self as Partial<NetPlayerState>);
    }
    if (Array.isArray(body?.events)) {
      for (const ev of body.events as NetEvent[]) {
        if (ev && typeof ev === "object" && typeof ev.t === "string") {
          lobby.pushEventFromPlayer(profile.id, roomId, ev);
        }
      }
    }
    return NextResponse.json({ ok: true, room: lobby.toNetState(room, since) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Sync failed";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
