import { NextResponse } from "next/server";
import { z } from "zod";
import {
  authPlayer,
  claimDaily,
  globalStats,
  leaderboard,
  unlockCharacter,
  updatePlayer,
} from "@/server/players";

export const dynamic = "force-dynamic";

function bearer(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  if (header.toLowerCase().startsWith("bearer ")) return header.slice(7).trim();
  return "";
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = bearer(request) || url.searchParams.get("token") || "";

  if (url.searchParams.get("view") === "leaderboard") {
    const [rows, stats] = await Promise.all([leaderboard(30), globalStats()]);
    return NextResponse.json({ ok: true, leaderboard: rows, stats });
  }

  const profile = await authPlayer(token);
  if (!profile) return NextResponse.json({ ok: false, error: "Not authenticated" }, { status: 401 });
  return NextResponse.json({ ok: true, profile });
}

const patchSchema = z.object({
  character: z.string().max(32).optional(),
  appearance: z
    .object({
      primary: z.string().max(9).optional(),
      secondary: z.string().max(9).optional(),
      accent: z.string().max(9).optional(),
    })
    .optional(),
  settings: z.record(z.string(), z.any()).optional(),
  action: z.enum(["unlock", "daily"]).optional(),
  characterId: z.string().max(32).optional(),
});

export async function PATCH(request: Request) {
  try {
    const token = bearer(request);
    const body = await request.json();
    const parsed = patchSchema.parse(body ?? {});

    if (parsed.action === "unlock" && parsed.characterId) {
      const result = await unlockCharacter(token, parsed.characterId);
      return NextResponse.json({ ok: true, ...result });
    }
    if (parsed.action === "daily") {
      const result = await claimDaily(token);
      return NextResponse.json({ ok: true, ...result });
    }

    const profile = await updatePlayer(token, {
      character: parsed.character,
      appearance: parsed.appearance as never,
      settings: parsed.settings as never,
    });
    return NextResponse.json({ ok: true, profile });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Update failed";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
