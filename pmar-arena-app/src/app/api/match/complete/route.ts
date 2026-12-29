import { NextResponse } from "next/server";
import { db } from "@/db";
import { matchResults, matches } from "@/db/schema";
import { applyMatchProgress, authPlayer } from "@/server/players";

export const dynamic = "force-dynamic";

function bearer(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  if (header.toLowerCase().startsWith("bearer ")) return header.slice(7).trim();
  return "";
}

export async function POST(request: Request) {
  try {
    const token = bearer(request);
    const profile = await authPlayer(token);
    if (!profile) return NextResponse.json({ ok: false, error: "Not authenticated" }, { status: 401 });
    const body = await request.json();

    const mode = String(body?.mode ?? "tdm");
    const mapId = String(body?.mapId ?? "neon_foundry");
    const duration = Number(body?.duration ?? 0);
    const winnerTeam = typeof body?.winnerTeam === "number" ? body.winnerTeam : null;
    const roomCode = body?.roomCode ? String(body.roomCode).slice(0, 12) : null;

    const inserted = await db
      .insert(matches)
      .values({ mode, mapId, roomCode, winnerTeam, duration: Math.round(duration) })
      .returning();
    const matchId = inserted[0].id;

    const board = Array.isArray(body?.board) ? body.board : [];
    if (board.length > 0) {
      const rows = board.slice(0, 16).map((entry: Record<string, unknown>) => ({
        matchId,
        playerId: typeof entry.playerId === "number" ? entry.playerId : null,
        displayName: String(entry.name ?? "Unknown").slice(0, 24),
        team: Number(entry.team ?? 0) === 1 ? 1 : 0,
        kills: Number(entry.kills ?? 0),
        deaths: Number(entry.deaths ?? 0),
        score: Number(entry.score ?? 0),
        xpGained: Number(entry.xp ?? 0),
        won: Boolean(entry.won),
      }));
      await db.insert(matchResults).values(rows);
    }

    const progress = await applyMatchProgress(token, {
      kills: Number(body?.kills ?? 0),
      deaths: Number(body?.deaths ?? 0),
      score: Number(body?.score ?? 0),
      won: Boolean(body?.won),
      mode,
      duration,
      bestStreak: Number(body?.bestStreak ?? 0),
    });

    return NextResponse.json({ ok: true, ...progress, matchId });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save match";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
