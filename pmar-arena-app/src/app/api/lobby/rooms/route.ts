import { NextResponse } from "next/server";
import { lobby } from "@/server/lobby";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ ok: true, rooms: lobby.listRooms() });
}
