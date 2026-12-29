"use client";

import { useCallback, useEffect, useState } from "react";
import { getCharacter, getMap, getMode, type PlayerProfile } from "@/lib/game/types";
import { lobbyAction } from "@/lib/client/api";
import type { NetRoomState } from "@/lib/net/protocol";
import { getAudio } from "@/lib/game/audio";

interface Props {
  room: NetRoomState;
  profile: PlayerProfile;
  onRoom: (room: NetRoomState) => void;
  onStarted: (room: NetRoomState) => void;
  onLeave: () => void;
}

export default function LobbyScreen({ room, profile, onRoom, onStarted, onLeave }: Props) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const isHost = room.hostId === profile.id;
  const me = room.members.find((m) => m.id === profile.id);
  const modeDef = getMode(room.mode);
  const mapDef = getMap(room.mapId);

  const refresh = useCallback(async () => {
    try {
      const res = await lobbyAction({ action: "refresh", roomId: room.id, since: room.seq });
      if (res.room) {
        onRoom(res.room);
        if (res.room.status === "countdown" || res.room.status === "playing") onStarted(res.room);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Lost connection to lobby");
    }
  }, [room.id, room.seq, onRoom, onStarted]);

  useEffect(() => {
    const t = window.setInterval(() => void refresh(), 900);
    void refresh();
    return () => window.clearInterval(t);
  }, [refresh]);

  const act = async (payload: Parameters<typeof lobbyAction>[0], label: string) => {
    setBusy(label);
    setError("");
    try {
      const res = await lobbyAction(payload);
      if (res.room) onRoom(res.room);
      getAudio().play("uiClick", 0.6);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action failed");
    } finally {
      setBusy("");
    }
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setError("Clipboard unavailable — copy the code manually");
    }
  };

  const teamA = room.members.filter((m) => m.team === 0);
  const teamB = room.members.filter((m) => m.team === 1);
  const readyCount = room.members.filter((m) => m.ready).length;

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-y-auto p-6">
      <div className="arena-bg-grid" />
      <div className="glass relative z-10 w-full max-w-4xl rounded-2xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-[0.45em] text-cyan-300/70">Lobby</div>
            <h1 className="text-3xl font-black uppercase tracking-tight text-white title-glow">{room.name}</h1>
            <p className="mt-1 text-[11px] uppercase tracking-[0.2em] text-cyan-200/50">
              {modeDef.name} · {mapDef.name} · {room.members.length}/{room.maxPlayers} operators
            </p>
          </div>
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-[0.3em] text-cyan-200/50">
              {room.isPrivate ? "Private room code" : "Room code"}
            </div>
            <button
              onClick={() => void copyCode()}
              className="mono mt-1 rounded-lg border border-cyan-300/40 bg-black/40 px-4 py-1.5 text-2xl font-black tracking-[0.35em] text-cyan-200 transition hover:border-cyan-300 hover:bg-cyan-400/10"
              title="Click to copy"
            >
              {room.code}
            </button>
            <div className="mt-1 text-[10px] uppercase tracking-widest text-cyan-200/40">
              {copied ? "Copied!" : "Share with friends"}
            </div>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-rose-400/40 bg-rose-500/10 px-4 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {[teamA, teamB].map((team, i) => (
            <div key={i} className="glass-soft rounded-xl p-4">
              <div className="flex items-center justify-between">
                <span
                  className={`text-[10px] font-bold uppercase tracking-[0.3em] ${
                    i === 0 ? "text-sky-300" : "text-rose-300"
                  }`}
                >
                  {room.mode === "tdm" ? `Squad ${i === 0 ? "Alpha" : "Bravo"}` : `Team ${i + 1}`}
                </span>
                <span className="mono text-[11px] text-cyan-200/40">
                  {team.length} {team.length === 1 ? "operator" : "operators"}
                </span>
              </div>
              <ul className="mt-3 space-y-1.5">
                {team.map((m) => (
                  <li
                    key={m.id}
                    className={`flex items-center justify-between rounded-md border px-3 py-2 ${
                      m.id === profile.id ? "border-cyan-300/50 bg-cyan-400/10" : "border-cyan-400/10"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className="h-6 w-6 rounded"
                        style={{
                          background: `linear-gradient(140deg, ${m.appearance.primary}, ${m.appearance.secondary})`,
                        }}
                      />
                      <span className="text-xs font-bold text-white">{m.name}</span>
                      {m.isHost && <span className="chip !py-0 !text-[8px]">Host</span>}
                      {!m.online && <span className="chip !py-0 !text-[8px] !text-rose-300">Away</span>}
                    </span>
                    <span className="text-[10px] uppercase tracking-widest text-cyan-200/40">
                      {getCharacter(m.character).name}
                    </span>
                  </li>
                ))}
                {team.length === 0 && (
                  <li className="rounded-md border border-dashed border-cyan-400/12 px-3 py-3 text-center text-[11px] text-cyan-100/30">
                    Empty slot
                  </li>
                )}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-2">
          {room.mode === "tdm" && (
            <>
              <button className="btn !py-2 !text-[10px]" onClick={() => void act({ action: "team", roomId: room.id, team: 0 }, "team")}>
                Join Alpha
              </button>
              <button className="btn !py-2 !text-[10px]" onClick={() => void act({ action: "team", roomId: room.id, team: 1 }, "team")}>
                Join Bravo
              </button>
            </>
          )}
          <button
            className={`btn !py-2 !text-[10px] ${me?.ready ? "!border-emerald-400/70 !text-emerald-200" : ""}`}
            disabled={busy !== ""}
            onClick={() => void act({ action: "ready", roomId: room.id, ready: !me?.ready }, "ready")}
          >
            {me?.ready ? "✓ Ready" : "Mark ready"}
          </button>
          <span className="ml-auto text-[10px] uppercase tracking-[0.25em] text-cyan-200/45">
            {readyCount}/{room.members.length} ready
          </span>
        </div>

        <div className="mt-6 flex flex-wrap gap-2">
          {isHost ? (
            <button
              className="btn btn-primary flex-1"
              disabled={busy !== ""}
              onClick={() => void act({ action: "start", roomId: room.id }, "start")}
            >
              {busy === "start" ? "Starting…" : "▶ Start match"}
            </button>
          ) : (
            <div className="flex-1 rounded-lg border border-cyan-400/15 bg-black/30 px-4 py-3 text-center text-[11px] uppercase tracking-[0.25em] text-cyan-200/50">
              Waiting for {room.members.find((m) => m.isHost)?.name ?? "host"} to start
            </div>
          )}
          <button
            className="btn btn-danger"
            onClick={async () => {
              try {
                await lobbyAction({ action: "leave" });
              } catch {
                /* ignore */
              }
              onLeave();
            }}
          >
            Leave
          </button>
        </div>

        <p className="mt-4 text-[10px] uppercase tracking-[0.2em] text-cyan-200/30">
          Match starts for everyone the moment the host deploys. Keep this tab focused.
        </p>
      </div>
    </div>
  );
}
