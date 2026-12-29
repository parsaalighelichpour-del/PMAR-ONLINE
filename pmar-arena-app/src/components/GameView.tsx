"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArenaEngine,
  type HudState,
  type KillFeedEntry,
  type MatchResultData,
} from "@/lib/game/engine";
import { getAudio } from "@/lib/game/audio";
import { getMap, getMode, type GameMode, type GameSettings, type MapId, type PlayerProfile } from "@/lib/game/types";
import { completeMatch } from "@/lib/client/api";
import type { NetRoomState } from "@/lib/net/protocol";

interface Props {
  mode: GameMode;
  mapId: MapId;
  settings: GameSettings;
  profile: PlayerProfile;
  online?: { roomId: string; roomCode: string; selfId: number; token: string; initial: NetRoomState };
  onExit: () => void;
  onProfileUpdate: (profile: PlayerProfile) => void;
  onRematch?: () => void;
}

interface Toast {
  id: number;
  text: string;
  kind: "info" | "good" | "bad";
}

const EMPTY_HUD: HudState = {
  hp: 100,
  maxHp: 100,
  ammo: 0,
  magSize: 30,
  reloading: false,
  alive: true,
  respawnIn: 0,
  score: 0,
  kills: 0,
  deaths: 0,
  streak: 0,
  timeLeft: 0,
  teamScores: [0, 0],
  scoreLimit: 0,
  wave: 0,
  botsLeft: 0,
  fps: 60,
  weaponName: "",
  radar: [],
  board: [],
  countdown: 3,
  pointerLocked: false,
  paused: false,
  online: false,
  thirdPerson: true,
  matchOver: false,
};

export default function GameView({
  mode,
  mapId,
  settings,
  profile,
  online,
  onExit,
  onProfileUpdate,
  onRematch,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fxRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<ArenaEngine | null>(null);
  const radarRef = useRef<HTMLCanvasElement>(null);
  const [hud, setHud] = useState<HudState>(EMPTY_HUD);
  const [feed, setFeed] = useState<KillFeedEntry[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [paused, setPaused] = useState(false);
  const [showBoard, setShowBoard] = useState(false);
  const [result, setResult] = useState<MatchResultData | null>(null);
  const [rewards, setRewards] = useState<{ xp: number; coins: number; levelUp: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [fatal, setFatal] = useState<string | null>(null);
  const toastId = useRef(1);
  const savedRef = useRef(false);

  const modeDef = useMemo(() => getMode(mode), [mode]);
  const mapDef = useMemo(() => getMap(mapId), [mapId]);

  const pushToast = useCallback((text: string, kind: "info" | "good" | "bad" = "info") => {
    const id = toastId.current++;
    setToasts((prev) => [...prev.slice(-3), { id, text, kind }]);
    window.setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 2600);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const fx = fxRef.current;
    if (!canvas || !fx) return;

    let engine: ArenaEngine;
    try {
      engine = new ArenaEngine({
      canvas,
      fxLayer: fx,
      mode,
      mapId,
      settings,
      profile: {
        id: profile.id,
        name: profile.name,
        character: profile.character,
        appearance: profile.appearance,
        level: profile.level,
      },
      online: online
        ? {
            roomId: online.roomId,
            roomCode: online.roomCode,
            selfId: online.selfId,
            token: online.token,
            initial: online.initial,
          }
        : undefined,
      onHud: (next) => setHud(next),
      onKill: (entry) => {
        setFeed((prev) => [entry, ...prev].slice(0, 6));
        window.setTimeout(() => setFeed((prev) => prev.filter((e) => e.id !== entry.id)), 6500);
      },
      onNotify: pushToast,
      onFinish: (res) => setResult(res),
      onPauseRequest: () => {
        setPaused((p) => {
          const next = !p;
          engineRef.current?.setPaused(next);
          return next;
        });
      },
      });
    } catch (error) {
      setFatal(
        error instanceof Error
          ? error.message
          : "WebGL could not be initialised on this device. Try the Low graphics preset.",
      );
      return;
    }
    engineRef.current = engine;

    return () => {
      engineRef.current = null;
      engine.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ambient audio
  useEffect(() => {
    const audio = getAudio();
    audio.startMusic("menu");
    return () => {
      audio.stopMusic();
    };
  }, []);

  useEffect(() => {
    getAudio().setVolumes(settings.masterVolume, settings.sfxVolume, settings.musicVolume);
  }, [settings.masterVolume, settings.sfxVolume, settings.musicVolume]);

  // tab scoreboard
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === "Tab") setShowBoard(true);
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Tab") setShowBoard(false);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  // radar draw
  useEffect(() => {
    const c = radarRef.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const size = c.width;
    const half = mapDef.size / 2;
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = "rgba(5,10,18,0.72)";
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = "rgba(95,243,255,0.25)";
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, size - 1, size - 1);
    // grid
    ctx.strokeStyle = "rgba(95,243,255,0.08)";
    for (let i = 1; i < 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo((size / 4) * i, 0);
      ctx.lineTo((size / 4) * i, size);
      ctx.moveTo(0, (size / 4) * i);
      ctx.lineTo(size, (size / 4) * i);
      ctx.stroke();
    }
    const self = hud.radar.find((r) => r.self);
    for (const r of hud.radar) {
      if (!r.alive) continue;
      const x = ((r.x + half) / (half * 2)) * size;
      const y = ((r.z + half) / (half * 2)) * size;
      if (r.self) {
        ctx.fillStyle = "#5ff3ff";
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(95,243,255,0.7)";
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        const friendly = mode === "tdm" && self && r.team === self.team;
        ctx.fillStyle = friendly ? "#4ade80" : mode === "practice" ? "#ffb703" : "#ff4d6d";
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, [hud.radar, mapDef.size, mode]);

  const saveResult = useCallback(async () => {
    if (!result || savedRef.current) return;
    savedRef.current = true;
    setSaving(true);
    try {
      const res = await completeMatch({
        mode: result.mode,
        mapId: result.mapId,
        kills: result.kills,
        deaths: result.deaths,
        score: result.score,
        won: result.won,
        duration: result.duration,
        bestStreak: result.bestStreak,
        winnerTeam: result.winnerTeam,
        winnerId: result.winnerId,
        board: result.board.map((b) => ({
          playerId: b.playerId,
          name: b.name,
          team: b.team,
          kills: b.kills,
          deaths: b.deaths,
          score: b.score,
          won: b.won,
        })),
      });
      setRewards(res.rewards);
      onProfileUpdate(res.profile);
      if (res.rewards.levelUp) getAudio().play("levelUp", 0.8);
    } catch {
      /* progress is best-effort; the match still counts locally */
    } finally {
      setSaving(false);
    }
  }, [result, onProfileUpdate]);

  useEffect(() => {
    if (result) void saveResult();
  }, [result, saveResult]);

  const engage = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (result) return;
    engine.requestPointerLock();
    setPaused(false);
    engine.setPaused(false);
  }, [result]);

  const togglePause = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const next = !paused;
    setPaused(next);
    engine.setPaused(next);
    if (!next) engine.requestPointerLock();
  }, [paused]);

  const hpFrac = Math.max(0, hud.hp / Math.max(1, hud.maxHp));
  const isTdm = mode === "tdm";
  const isFfa = mode === "ffa";
  const isSurvival = mode === "survival";

  if (fatal) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#05070c] p-6">
        <div className="glass max-w-md rounded-2xl p-6 text-center">
          <div className="text-[10px] font-bold uppercase tracking-[0.4em] text-rose-300/80">Renderer error</div>
          <h2 className="mt-2 text-2xl font-black uppercase tracking-tight text-white">Arena offline</h2>
          <p className="mt-3 text-sm text-cyan-100/60">{fatal}</p>
          <p className="mt-2 text-xs text-cyan-100/40">
            Enable hardware acceleration or WebGL2 in your browser, or lower the graphics preset in Settings.
          </p>
          <button className="btn btn-primary mt-5 w-full" onClick={onExit}>
            Return to base
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-black select-none">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" onClick={engage} />
      <div ref={fxRef} className="fx-layer" />

      {/* low health vignette */}
      {hud.alive && hpFrac < 0.35 && <div className="pointer-events-none absolute inset-0 low-health z-10" />}

      {/* ---------------------------------------------------------- HUD */}
      <div className={`pointer-events-none absolute inset-0 z-30 transition-opacity ${paused || result ? "opacity-0" : "opacity-100"}`}>
        {/* crosshair */}
        {hud.alive && (
          <div className="crosshair">
            <span style={{ left: 12, top: 2, width: 2, height: 8 }} />
            <span style={{ left: 12, bottom: 2, width: 2, height: 8 }} />
            <span style={{ top: 12, left: 2, height: 2, width: 8 }} />
            <span style={{ top: 12, right: 2, height: 2, width: 8 }} />
            <span style={{ left: 12, top: 12, width: 2, height: 2, background: "#fff" }} />
          </div>
        )}

        {/* top left: match info */}
        <div className="absolute left-4 top-4 flex flex-col gap-2">
          <div className="glass-soft rounded-lg px-3 py-2">
            <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-300/80">
              <span>{modeDef.name}</span>
              <span className="text-cyan-200/30">•</span>
              <span className="text-cyan-200/60">{mapDef.name}</span>
              {hud.online && <span className="chip !py-0 text-[9px]">Online</span>}
            </div>
            <div className="mt-1 flex items-baseline gap-3">
              {isTdm ? (
                <>
                  <span className="mono text-2xl font-black text-sky-400">{hud.teamScores[0]}</span>
                  <span className="text-xs text-cyan-200/40">vs</span>
                  <span className="mono text-2xl font-black text-rose-400">{hud.teamScores[1]}</span>
                  <span className="mono text-[11px] text-cyan-200/50">/ {hud.scoreLimit}</span>
                </>
              ) : isSurvival ? (
                <>
                  <span className="mono text-2xl font-black text-amber-300">WAVE {Math.max(1, hud.wave)}</span>
                  <span className="mono text-[11px] text-cyan-200/50">/ {hud.scoreLimit}</span>
                </>
              ) : (
                <>
                  <span className="mono text-2xl font-black text-amber-300">{hud.kills}</span>
                  <span className="mono text-[11px] text-cyan-200/50">
                    {isFfa ? `kills / ${hud.scoreLimit}` : "kills"}
                  </span>
                </>
              )}
            </div>
          </div>
          {(modeDef.timeLimit > 0 || isSurvival || mode !== "practice") && (
            <div className="glass-soft rounded-lg px-3 py-1.5">
              <span className="mono text-lg font-bold tracking-widest text-cyan-100">
                {modeDef.timeLimit > 0
                  ? `${String(Math.floor(hud.timeLeft / 60)).padStart(2, "0")}:${String(Math.floor(hud.timeLeft % 60)).padStart(2, "0")}`
                  : isSurvival
                    ? `HOSTILES ${hud.botsLeft}`
                    : "FREE ROAM"}
              </span>
            </div>
          )}
        </div>

        {/* top center: countdown / toasts */}
        <div className="absolute left-1/2 top-4 flex -translate-x-1/2 flex-col items-center gap-2">
          {hud.countdown > 0 && !hud.matchOver && (
            <div className="mono text-6xl font-black text-cyan-200 title-glow">{hud.countdown}</div>
          )}
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`toast glass-soft rounded-md px-4 py-1.5 text-xs font-bold uppercase tracking-[0.16em] ${
                t.kind === "good" ? "text-emerald-300" : t.kind === "bad" ? "text-rose-300" : "text-cyan-200"
              }`}
            >
              {t.text}
            </div>
          ))}
        </div>

        {/* top right: radar + killfeed */}
        <div className="absolute right-4 top-4 flex flex-col items-end gap-2">
          <canvas ref={radarRef} width={144} height={144} className="rounded-lg border border-cyan-400/25 shadow-lg" />
          <div className="flex flex-col items-end gap-1">
            {feed.map((f) => (
              <div
                key={f.id}
                className={`killfeed-item glass-soft flex items-center gap-2 rounded px-2 py-1 text-[11px] font-semibold ${
                  f.self ? "border-cyan-300/60" : ""
                }`}
              >
                <span className={f.killerTeam === 0 ? "text-sky-300" : "text-rose-300"}>{f.killer}</span>
                <span className="text-cyan-200/50">{f.headshot ? "⌖" : "»"}</span>
                <span className={f.victimTeam === 0 ? "text-sky-300" : "text-rose-300"}>{f.victim}</span>
              </div>
            ))}
          </div>
        </div>

        {/* bottom left: vitals */}
        <div className="absolute bottom-5 left-4 w-64">
          <div className="glass-soft rounded-lg px-3 py-2.5">
            <div className="flex items-end justify-between">
              <span className="text-[10px] font-bold uppercase tracking-[0.24em] text-cyan-300/70">Vitals</span>
              <span className="mono text-xl font-black text-white">
                {hud.hp}
                <span className="text-xs text-cyan-200/40">/{hud.maxHp}</span>
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-900/80">
              <div
                className="h-full rounded-full transition-[width] duration-150"
                style={{
                  width: `${hpFrac * 100}%`,
                  background:
                    hpFrac > 0.6
                      ? "linear-gradient(90deg,#22d3ee,#4ade80)"
                      : hpFrac > 0.3
                        ? "linear-gradient(90deg,#fbbf24,#f59e0b)"
                        : "linear-gradient(90deg,#ff4d6d,#ef4444)",
                  boxShadow: "0 0 12px rgba(95,243,255,0.5)",
                }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[10px] uppercase tracking-widest text-cyan-200/50">
              <span>{profile.name}</span>
              <span>{hud.streak > 1 ? `${hud.streak} streak` : `${hud.kills}K / ${hud.deaths}D`}</span>
            </div>
          </div>
        </div>

        {/* bottom right: weapon */}
        <div className="absolute bottom-5 right-4 w-56">
          <div className="glass-soft rounded-lg px-3 py-2.5 text-right">
            <div className="text-[10px] font-bold uppercase tracking-[0.24em] text-cyan-300/70">{hud.weaponName}</div>
            <div className="mono text-3xl font-black text-white">
              {hud.reloading ? "…" : hud.ammo}
              <span className="text-sm text-cyan-200/40">/{hud.magSize}</span>
            </div>
            <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-900/80">
              <div
                className="h-full rounded-full bg-cyan-300 transition-[width] duration-100"
                style={{ width: `${(hud.ammo / Math.max(1, hud.magSize)) * 100}%` }}
              />
            </div>
            <div className="mt-1 text-[10px] uppercase tracking-widest text-cyan-200/40">
              {hud.reloading ? "Reloading" : "LMB fire · R reload"}
            </div>
          </div>
        </div>

        {/* death overlay */}
        {!hud.alive && !hud.matchOver && hud.countdown === 0 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/45">
            <div className="text-sm font-bold uppercase tracking-[0.4em] text-rose-300">Eliminated</div>
            <div className="mono mt-2 text-5xl font-black text-white">
              {Math.ceil(hud.respawnIn)}
            </div>
            <div className="mt-1 text-xs uppercase tracking-[0.3em] text-cyan-200/60">Redeploying</div>
          </div>
        )}

        {/* fps */}
        {settings.showFps && (
          <div className="absolute bottom-5 left-1/2 -translate-x-1/2 text-[10px] uppercase tracking-[0.3em] text-cyan-200/40">
            {hud.fps} fps
          </div>
        )}

        {/* tab scoreboard */}
        {showBoard && (
          <div className="absolute left-1/2 top-1/2 w-[560px] -translate-x-1/2 -translate-y-1/2">
            <div className="glass rounded-xl p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-sm font-bold uppercase tracking-[0.28em] text-cyan-300">Scoreboard</span>
                <span className="text-[11px] uppercase tracking-widest text-cyan-200/50">{mapDef.name}</span>
              </div>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="text-[10px] uppercase tracking-widest text-cyan-200/50">
                    <th className="pb-2">Operator</th>
                    <th className="pb-2 text-right">K</th>
                    <th className="pb-2 text-right">D</th>
                    <th className="pb-2 text-right">Score</th>
                  </tr>
                </thead>
                <tbody>
                  {hud.board.map((row) => (
                    <tr
                      key={row.id}
                      className={`border-t border-cyan-400/10 ${row.self ? "bg-cyan-400/10 text-cyan-100" : ""}`}
                    >
                      <td className="py-1.5 font-semibold">
                        <span className={isTdm ? (row.team === 0 ? "text-sky-300" : "text-rose-300") : ""}>
                          {row.name}
                        </span>
                        {row.self && <span className="ml-2 text-[9px] uppercase tracking-widest text-cyan-300/70">you</span>}
                        {row.isBot && <span className="ml-2 text-[9px] uppercase tracking-widest text-cyan-200/30">bot</span>}
                      </td>
                      <td className="py-1.5 text-right mono">{row.kills}</td>
                      <td className="py-1.5 text-right mono">{row.deaths}</td>
                      <td className="py-1.5 text-right mono">{row.score}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* click to play overlay */}
      {!hud.pointerLocked && !paused && !result && !hud.matchOver && (
        <div
          className="absolute inset-0 z-40 flex cursor-pointer flex-col items-center justify-center bg-gradient-to-b from-black/50 via-black/25 to-black/60"
          onClick={engage}
        >
          <div className="glass rounded-2xl px-8 py-6 text-center">
            <div className="text-[11px] font-bold uppercase tracking-[0.4em] text-cyan-300/80">Click to deploy</div>
            <div className="mt-2 text-2xl font-black uppercase tracking-[0.18em] text-white title-glow">PMAR Arena</div>
            <div className="mt-4 grid grid-cols-2 gap-x-8 gap-y-1 text-[11px] uppercase tracking-widest text-cyan-200/60">
              <span>WASD · Move</span>
              <span>Shift · Sprint</span>
              <span>Space · Jump</span>
              <span>LMB · Fire</span>
              <span>R · Reload</span>
              <span>Tab · Scores</span>
              <span>Esc · Pause</span>
              <span>Mouse · Aim</span>
            </div>
          </div>
        </div>
      )}

      {/* pause menu */}
      {paused && !result && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md">
          <div className="glass w-[360px] rounded-2xl p-6">
            <div className="text-[10px] font-bold uppercase tracking-[0.4em] text-cyan-300/70">Match paused</div>
            <h2 className="mt-1 text-3xl font-black uppercase tracking-tight text-white">Hangar</h2>
            <p className="mt-1 text-xs text-cyan-200/50">
              {modeDef.name} · {mapDef.name}
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button className="btn btn-primary" onClick={togglePause}>
                Resume battle
              </button>
              <button
                className="btn"
                onClick={() => {
                  engineRef.current?.toggleCamera();
                  togglePause();
                }}
              >
                Toggle camera
              </button>
              <button className="btn btn-danger" onClick={onExit}>
                Leave match
              </button>
            </div>
            <p className="mt-4 text-[10px] uppercase tracking-widest text-cyan-200/35">
              Quality and sensitivity changes apply on the next deployment.
            </p>
          </div>
        </div>
      )}

      {/* results */}
      {result && (
        <div className="absolute inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 p-6 backdrop-blur-md">
          <div className="glass w-full max-w-2xl rounded-2xl p-6">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.4em] text-cyan-300/70">Match complete</div>
                <h2
                  className={`mt-1 text-4xl font-black uppercase tracking-tight ${
                    result.won ? "text-emerald-300 title-glow" : "text-rose-300"
                  }`}
                >
                  {result.won ? "Victory" : isSurvival ? "Defeated" : "Defeat"}
                </h2>
                <p className="mt-1 text-xs uppercase tracking-[0.2em] text-cyan-200/50">
                  {modeDef.name} · {mapDef.name} · {Math.floor(result.duration / 60)}m {Math.floor(result.duration % 60)}s
                </p>
              </div>
              <div className="text-right">
                <div className="text-[10px] uppercase tracking-[0.3em] text-cyan-200/50">Rewards</div>
                <div className="mono text-2xl font-black text-cyan-200">
                  {rewards ? `+${rewards.xp} XP` : saving ? "…" : "—"}
                </div>
                <div className="mono text-sm font-bold text-amber-300">
                  {rewards ? `+${rewards.coins} coins` : ""}
                </div>
                {rewards?.levelUp && (
                  <div className="mt-1 inline-block rounded bg-violet-500/20 px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-violet-200">
                    Level up!
                  </div>
                )}
              </div>
            </div>

            <div className="mt-5 grid grid-cols-4 gap-3">
              {[
                { label: "Kills", value: result.kills },
                { label: "Deaths", value: result.deaths },
                { label: "Score", value: result.score },
                { label: "Best streak", value: result.bestStreak },
              ].map((s) => (
                <div key={s.label} className="glass-soft rounded-lg px-3 py-2 text-center">
                  <div className="mono text-2xl font-black text-white">{s.value}</div>
                  <div className="text-[9px] uppercase tracking-[0.2em] text-cyan-200/50">{s.label}</div>
                </div>
              ))}
            </div>

            <div className="mt-5 max-h-64 overflow-y-auto scroll-thin rounded-lg border border-cyan-400/10">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-[#0a1220]/95">
                  <tr className="text-[10px] uppercase tracking-widest text-cyan-200/50">
                    <th className="px-3 py-2">Operator</th>
                    <th className="px-3 py-2 text-right">K</th>
                    <th className="px-3 py-2 text-right">D</th>
                    <th className="px-3 py-2 text-right">Score</th>
                    <th className="px-3 py-2 text-right">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {result.board.map((row, i) => (
                    <tr
                      key={`${row.name}-${i}`}
                      className={`border-t border-cyan-400/10 ${row.self ? "bg-cyan-400/10 text-cyan-100" : ""}`}
                    >
                      <td className="px-3 py-1.5 font-semibold">
                        {row.name}
                        {row.self && <span className="ml-2 text-[9px] uppercase tracking-widest text-cyan-300/70">you</span>}
                      </td>
                      <td className="px-3 py-1.5 text-right mono">{row.kills}</td>
                      <td className="px-3 py-1.5 text-right mono">{row.deaths}</td>
                      <td className="px-3 py-1.5 text-right mono">{row.score}</td>
                      <td className={`px-3 py-1.5 text-right text-[10px] font-bold uppercase ${row.won ? "text-emerald-300" : "text-rose-300"}`}>
                        {row.won ? "Win" : "Loss"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-5 flex gap-2">
              {onRematch && !online && (
                <button className="btn btn-primary flex-1" onClick={onRematch}>
                  Rematch
                </button>
              )}
              <button className="btn flex-1" onClick={onExit}>
                Return to base
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
