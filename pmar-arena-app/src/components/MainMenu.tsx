"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import CharacterPreview from "./CharacterPreview";
import {
  CHARACTERS,
  GAME_MODES,
  MAPS,
  WEAPONS,
  getCharacter,
  levelFromXp,
  type GameMode,
  type GameSettings,
  type MapId,
  type PlayerProfile,
} from "@/lib/game/types";
import { fetchLeaderboard, listRooms, lobbyAction, patchProfile, type LeaderboardRow } from "@/lib/client/api";
import type { RoomSummary, NetRoomState } from "@/lib/net/protocol";
import { getAudio } from "@/lib/game/audio";

type Tab = "play" | "operators" | "leaderboard" | "profile" | "settings";

interface Props {
  profile: PlayerProfile;
  onProfile: (p: PlayerProfile) => void;
  onSettings: (patch: Partial<GameSettings>) => void;
  onStartLocal: (mode: GameMode, mapId: MapId) => void;
  onEnterRoom: (room: NetRoomState) => void;
  onLogout: () => void;
}

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: "play", label: "Deploy", icon: "▶" },
  { id: "operators", label: "Operators", icon: "◆" },
  { id: "leaderboard", label: "Rankings", icon: "★" },
  { id: "profile", label: "Profile", icon: "☰" },
  { id: "settings", label: "Settings", icon: "⚙" },
];

export default function MainMenu({
  profile,
  onProfile,
  onSettings,
  onStartLocal,
  onEnterRoom,
  onLogout,
}: Props) {
  const [tab, setTab] = useState<Tab>("play");
  const [mode, setMode] = useState<GameMode>("tdm");
  const [mapId, setMapId] = useState<MapId>("neon_foundry");
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [joinCode, setJoinCode] = useState("");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const [board, setBoard] = useState<LeaderboardRow[]>([]);
  const [stats, setStats] = useState({ totalPlayers: 0, totalMatches: 0, totalKills: 0 });
  const [preview, setPreview] = useState(profile.character);
  const settings = profile.settings;

  const selectedPreview = useMemo(
    () => (preview === profile.character ? profile.appearance : getCharacter(preview).defaultAppearance),
    [preview, profile.character, profile.appearance],
  );

  const refreshRooms = useCallback(async () => {
    try {
      const res = await listRooms();
      setRooms(res.rooms);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (tab === "play") {
      void refreshRooms();
      const t = window.setInterval(refreshRooms, 4000);
      return () => window.clearInterval(t);
    }
  }, [tab, refreshRooms]);

  useEffect(() => {
    if (tab === "leaderboard") {
      void fetchLeaderboard()
        .then((res) => {
          setBoard(res.leaderboard);
          setStats(res.stats);
        })
        .catch(() => undefined);
    }
  }, [tab]);

  const flash = (text: string, bad = false) => {
    setMessage({ text, bad });
    window.setTimeout(() => setMessage(null), 3200);
  };

  const doOnline = async (payload: Parameters<typeof lobbyAction>[0], label: string) => {
    setBusy(label);
    try {
      const res = await lobbyAction(payload);
      if (res.room) {
        getAudio().play("uiConfirm");
        onEnterRoom(res.room);
      }
    } catch (e) {
      flash(e instanceof Error ? e.message : "Connection failed", true);
      getAudio().play("empty");
    } finally {
      setBusy("");
    }
  };

  const selectCharacter = async (id: string) => {
    const def = getCharacter(id);
    if (!profile.unlocked.includes(id)) {
      if (profile.coins < def.price) {
        flash(`Need ${def.price - profile.coins} more coins to unlock ${def.name}`, true);
        return;
      }
      try {
        const res = await patchProfile({ action: "unlock", characterId: id });
        onProfile(res.profile);
        flash(`${def.name} unlocked!`, false);
        getAudio().play("levelUp", 0.6);
      } catch (e) {
        flash(e instanceof Error ? e.message : "Unlock failed", true);
      }
      return;
    }
    try {
      const res = await patchProfile({ character: id, appearance: def.defaultAppearance });
      onProfile(res.profile);
      getAudio().play("uiClick");
    } catch (e) {
      flash(e instanceof Error ? e.message : "Could not select", true);
    }
  };

  const setAppearance = async (patch: Partial<PlayerProfile["appearance"]>) => {
    const next = { ...profile.appearance, ...patch };
    onProfile({ ...profile, appearance: next });
    try {
      const res = await patchProfile({ appearance: next });
      onProfile(res.profile);
    } catch {
      /* keep optimistic value */
    }
  };

  const claimDaily = async () => {
    try {
      const res = await patchProfile({ action: "daily" });
      onProfile(res.profile);
      flash(`Daily supply drop: +${res.bonus} coins`, false);
      getAudio().play("levelUp", 0.5);
    } catch (e) {
      flash(e instanceof Error ? e.message : "Failed", true);
    }
  };

  const levelInfo = levelFromXp(profile.xp);
  const kd = profile.deaths > 0 ? (profile.kills / profile.deaths).toFixed(2) : profile.kills.toFixed(2);
  const winRate = profile.matches > 0 ? Math.round((profile.wins / profile.matches) * 100) : 0;

  return (
    <div className="relative flex h-full w-full overflow-hidden">
      <div className="arena-bg-grid" />

      {/* ---------------------------------------------------------- sidebar */}
      <aside className="relative z-10 flex w-64 flex-col border-r border-cyan-400/12 bg-[#060b14]/80 p-5 backdrop-blur-xl">
        <div className="flex items-center gap-2">
          <div className="grid h-10 w-10 place-items-center rounded-lg bg-gradient-to-br from-cyan-300 to-sky-600 text-lg font-black text-[#04121a]">
            P
          </div>
          <div>
            <div className="text-sm font-black uppercase leading-none tracking-[0.22em] text-white">PMAR</div>
            <div className="text-[10px] uppercase tracking-[0.4em] text-cyan-300/70">Arena</div>
          </div>
        </div>

        <nav className="mt-8 flex flex-col gap-1.5">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => {
                setTab(t.id);
                getAudio().play("uiClick", 0.5);
              }}
              className={`group flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-bold uppercase tracking-[0.16em] transition-all ${
                tab === t.id
                  ? "bg-cyan-400/12 text-cyan-200 shadow-[inset_0_0_0_1px_rgba(95,243,255,0.35)]"
                  : "text-cyan-100/45 hover:bg-white/5 hover:text-cyan-100"
              }`}
            >
              <span className="text-sm">{t.icon}</span>
              {t.label}
            </button>
          ))}
        </nav>

        <div className="mt-auto">
          <div className="glass-soft rounded-lg p-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-[0.2em] text-cyan-300/70">Operator</span>
              <span className="mono text-[11px] text-cyan-200">LVL {profile.level}</span>
            </div>
            <div className="mt-1 text-sm font-bold text-white">{profile.name}</div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-900">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-violet-400"
                style={{ width: `${levelInfo.progress * 100}%` }}
              />
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-cyan-200/40">
              <span>{levelInfo.into} XP</span>
              <span>{levelInfo.next} XP</span>
            </div>
          </div>
          <button className="btn mt-2 w-full !py-2 !text-[10px]" onClick={onLogout}>
            Switch operator
          </button>
        </div>
      </aside>

      {/* ---------------------------------------------------------- content */}
      <main className="relative z-10 flex-1 overflow-y-auto scroll-thin p-6">
        {message && (
          <div
            className={`toast fixed left-1/2 top-5 z-50 -translate-x-1/2 rounded-lg px-5 py-2 text-xs font-bold uppercase tracking-[0.16em] ${
              message.bad
                ? "border border-rose-400/40 bg-rose-500/15 text-rose-200"
                : "border border-cyan-400/40 bg-cyan-500/15 text-cyan-100"
            }`}
          >
            {message.text}
          </div>
        )}

        {/* ======================================================== DEPLOY */}
        {tab === "play" && (
          <div className="mx-auto max-w-6xl">
            <header className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.45em] text-cyan-300/70">Mission control</div>
                <h1 className="text-4xl font-black uppercase tracking-tight text-white title-glow">Deploy to the arena</h1>
              </div>
              <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-cyan-200/50">
                <span className="chip">Coins {profile.coins}</span>
                <span className="chip">Wins {profile.wins}</span>
                <span className="chip">K/D {kd}</span>
              </div>
            </header>

            {/* modes */}
            <section className="mt-6">
              <h2 className="mb-2 text-[10px] font-bold uppercase tracking-[0.35em] text-cyan-300/60">Game mode</h2>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {GAME_MODES.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => {
                      setMode(m.id);
                      getAudio().play("uiClick", 0.4);
                    }}
                    className={`group relative overflow-hidden rounded-xl border p-4 text-left transition-all ${
                      mode === m.id
                        ? "border-cyan-300/70 bg-cyan-400/10 shadow-[0_0_40px_-12px_rgba(95,243,255,0.8)]"
                        : "border-cyan-400/12 bg-[#080f1a]/70 hover:border-cyan-300/40"
                    }`}
                  >
                    <div className="text-2xl">{m.icon}</div>
                    <div className="mt-2 text-sm font-black uppercase tracking-wide text-white">{m.name}</div>
                    <div className="mt-1 text-[11px] leading-snug text-cyan-100/45">{m.desc}</div>
                    <div className="mt-2 text-[9px] uppercase tracking-[0.2em] text-cyan-300/50">
                      {m.scoreLimit > 0 ? `Limit ${m.scoreLimit}` : "No limit"}
                      {m.timeLimit > 0 ? ` · ${Math.round(m.timeLimit / 60)} min` : ""}
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* maps */}
            <section className="mt-6">
              <h2 className="mb-2 text-[10px] font-bold uppercase tracking-[0.35em] text-cyan-300/60">Battle arena</h2>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {MAPS.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => {
                      setMapId(m.id);
                      getAudio().play("uiClick", 0.4);
                    }}
                    className={`relative h-32 overflow-hidden rounded-xl border text-left transition-all ${
                      mapId === m.id
                        ? "border-cyan-300/70 shadow-[0_0_40px_-12px_rgba(95,243,255,0.8)]"
                        : "border-cyan-400/12 hover:border-cyan-300/40"
                    }`}
                    style={{
                      background: `linear-gradient(140deg, ${m.skyTop}, ${m.skyBottom} 60%, ${m.fog})`,
                    }}
                  >
                    <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_20%,rgba(255,255,255,0.25),transparent_60%)]" />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-3">
                      <div className="text-sm font-black uppercase tracking-wide text-white">{m.name}</div>
                      <div className="text-[10px] uppercase tracking-[0.16em] text-cyan-100/60">{m.subtitle}</div>
                    </div>
                    {mapId === m.id && (
                      <div className="absolute right-2 top-2 chip !border-cyan-300/70 !text-cyan-200">Selected</div>
                    )}
                  </button>
                ))}
              </div>
            </section>

            {/* actions */}
            <section className="mt-6 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
              <div className="glass rounded-xl p-5">
                <h3 className="text-[10px] font-bold uppercase tracking-[0.35em] text-cyan-300/60">Offline & bots</h3>
                <p className="mt-1 text-[11px] text-cyan-100/45">
                  Jump straight in with AI opponents. No connection required — perfect for practice on any PC.
                </p>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-[10px] uppercase tracking-[0.2em] text-cyan-200/50">Bot count</span>
                    <input
                      type="range"
                      min={1}
                      max={11}
                      value={settings.botCount}
                      onChange={(e) => onSettings({ botCount: Number(e.target.value) })}
                      className="mt-2 w-full accent-cyan-400"
                    />
                    <span className="mono text-xs text-cyan-200">{settings.botCount} bots</span>
                  </label>
                  <div>
                    <span className="text-[10px] uppercase tracking-[0.2em] text-cyan-200/50">Difficulty</span>
                    <div className="mt-2 flex gap-1.5">
                      {(["easy", "normal", "hard"] as const).map((d) => (
                        <button
                          key={d}
                          onClick={() => onSettings({ botDifficulty: d })}
                          className={`flex-1 rounded-md border px-2 py-1.5 text-[10px] font-bold uppercase tracking-widest transition ${
                            settings.botDifficulty === d
                              ? "border-cyan-300/70 bg-cyan-400/15 text-cyan-100"
                              : "border-cyan-400/12 text-cyan-100/45 hover:border-cyan-300/40"
                          }`}
                        >
                          {d}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <button
                  className="btn btn-primary mt-5 w-full"
                  onClick={() => {
                    getAudio().resume();
                    getAudio().play("uiConfirm");
                    onStartLocal(mode, mapId);
                  }}
                >
                  ▶ Deploy offline match
                </button>
              </div>

              <div className="glass rounded-xl p-5">
                <h3 className="text-[10px] font-bold uppercase tracking-[0.35em] text-cyan-300/60">Online multiplayer</h3>
                <p className="mt-1 text-[11px] text-cyan-100/45">
                  Squad up with friends using a private room code, or drop into matchmaking.
                </p>
                <div className="mt-4 flex flex-col gap-2">
                  <button
                    className="btn w-full"
                    disabled={busy !== ""}
                    onClick={() => void doOnline({ action: "quick", mode, mapId }, "quick")}
                  >
                    {busy === "quick" ? "Searching…" : "⚡ Quick match"}
                  </button>
                  <button
                    className="btn w-full"
                    disabled={busy !== ""}
                    onClick={() =>
                      void doOnline({ action: "create", mode, mapId, isPrivate: true, maxPlayers: 8 }, "create")
                    }
                  >
                    {busy === "create" ? "Creating…" : "🔒 Create private room"}
                  </button>
                  <div className="flex gap-2">
                    <input
                      className="input mono uppercase"
                      placeholder="ROOM CODE"
                      maxLength={6}
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    />
                    <button
                      className="btn whitespace-nowrap"
                      disabled={busy !== "" || joinCode.length < 4}
                      onClick={() => void doOnline({ action: "join", code: joinCode }, "join")}
                    >
                      Join
                    </button>
                  </div>
                </div>

                <div className="mt-5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-[10px] font-bold uppercase tracking-[0.3em] text-cyan-300/60">Open lobbies</h4>
                    <button className="text-[10px] uppercase tracking-widest text-cyan-300/60 hover:text-cyan-200" onClick={() => void refreshRooms()}>
                      Refresh
                    </button>
                  </div>
                  <div className="mt-2 max-h-36 space-y-1.5 overflow-y-auto scroll-thin pr-1">
                    {rooms.length === 0 && (
                      <p className="rounded-md border border-dashed border-cyan-400/15 px-3 py-3 text-center text-[11px] text-cyan-100/35">
                        No open lobbies. Create one to get started.
                      </p>
                    )}
                    {rooms.map((r) => (
                      <button
                        key={r.id}
                        disabled={busy !== ""}
                        onClick={() => void doOnline({ action: "join", roomId: r.id }, "join")}
                        className="flex w-full items-center justify-between rounded-md border border-cyan-400/12 bg-[#080f1a]/70 px-3 py-2 text-left transition hover:border-cyan-300/50"
                      >
                        <span>
                          <span className="block text-[11px] font-bold uppercase tracking-wide text-cyan-100">{r.name}</span>
                          <span className="block text-[10px] uppercase tracking-widest text-cyan-200/40">
                            {r.mode} · {r.mapId.replace("_", " ")} · {r.code}
                          </span>
                        </span>
                        <span className="mono text-xs text-cyan-300">
                          {r.playerCount}/{r.maxPlayers}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ======================================================== OPERATORS */}
        {tab === "operators" && (
          <div className="mx-auto max-w-6xl">
            <div className="text-[10px] font-bold uppercase tracking-[0.45em] text-cyan-300/70">Loadout</div>
            <h1 className="text-4xl font-black uppercase tracking-tight text-white title-glow">Operators</h1>

            <div className="mt-6 grid gap-5 lg:grid-cols-[420px_1fr]">
              <div className="glass rounded-2xl p-4">
                <div className="relative h-[440px] overflow-hidden rounded-xl bg-gradient-to-b from-[#0a1524] to-[#05080f]">
                  <CharacterPreview characterId={preview} appearance={selectedPreview} className="h-full w-full" />
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <div>
                    <div className="text-lg font-black uppercase tracking-wide text-white">
                      {getCharacter(preview).name}
                    </div>
                    <div className="text-[10px] uppercase tracking-[0.3em] text-cyan-300/60">
                      {getCharacter(preview).role} · {WEAPONS[getCharacter(preview).weaponId].name}
                    </div>
                  </div>
                  {preview === profile.character ? (
                    <span className="chip !border-emerald-400/50 !text-emerald-300">Active</span>
                  ) : (
                    <button className="btn !py-2 !text-[10px]" onClick={() => void selectCharacter(preview)}>
                      {profile.unlocked.includes(preview) ? "Equip" : `Unlock ${getCharacter(preview).price}`}
                    </button>
                  )}
                </div>

                {preview === profile.character && (
                  <div className="mt-4">
                    <div className="text-[10px] uppercase tracking-[0.2em] text-cyan-200/50">Paint palette</div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {getCharacter(preview).palette.map((pal, i) => (
                        <button
                          key={i}
                          onClick={() => void setAppearance(pal)}
                          className={`h-9 w-14 rounded-md border-2 transition ${
                            profile.appearance.primary === pal.primary
                              ? "border-cyan-300"
                              : "border-transparent hover:border-cyan-300/50"
                          }`}
                          style={{
                            background: `linear-gradient(120deg, ${pal.primary} 0%, ${pal.primary} 45%, ${pal.secondary} 45%, ${pal.secondary} 75%, ${pal.accent} 75%)`,
                          }}
                        />
                      ))}
                      <div className="flex items-center gap-1.5 rounded-md border border-cyan-400/15 px-2">
                        {(["primary", "secondary", "accent"] as const).map((key) => (
                          <label key={key} className="flex flex-col items-center">
                            <input
                              type="color"
                              value={profile.appearance[key]}
                              onChange={(e) => void setAppearance({ [key]: e.target.value })}
                              className="h-6 w-6 cursor-pointer border-0 bg-transparent p-0"
                              title={`Custom ${key}`}
                            />
                            <span className="text-[8px] uppercase tracking-widest text-cyan-200/40">{key[0]}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {CHARACTERS.map((c) => {
                    const owned = profile.unlocked.includes(c.id);
                    const active = profile.character === c.id;
                    return (
                      <button
                        key={c.id}
                        onClick={() => {
                          setPreview(c.id);
                          getAudio().play("uiHover", 0.5);
                        }}
                        className={`relative overflow-hidden rounded-xl border p-3 text-left transition-all ${
                          preview === c.id
                            ? "border-cyan-300/70 bg-cyan-400/10"
                            : "border-cyan-400/12 bg-[#080f1a]/70 hover:border-cyan-300/40"
                        }`}
                      >
                        <div
                          className="mb-2 h-20 rounded-lg"
                          style={{
                            background: `linear-gradient(140deg, ${c.defaultAppearance.primary}, ${c.defaultAppearance.secondary})`,
                          }}
                        />
                        <div className="text-xs font-black uppercase tracking-wide text-white">{c.name}</div>
                        <div className="text-[9px] uppercase tracking-[0.2em] text-cyan-300/60">{c.role}</div>
                        <div className="mt-1 text-[10px] text-cyan-100/40">
                          {owned ? (active ? "Equipped" : "Owned") : `${c.price} coins · Lv ${c.unlockLevel}`}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="glass mt-4 rounded-xl p-5">
                  <div className="text-[10px] font-bold uppercase tracking-[0.3em] text-cyan-300/60">
                    {getCharacter(preview).name} · field report
                  </div>
                  <p className="mt-1 text-sm text-cyan-100/70">{getCharacter(preview).tagline}</p>
                  <div className="mt-4 space-y-3">
                    {[
                      { label: "Health", value: getCharacter(preview).health, max: 150, unit: "" },
                      { label: "Mobility", value: getCharacter(preview).speed, max: 8, unit: "" },
                      { label: "Damage", value: getCharacter(preview).damageMul * 10, max: 12, unit: "x" },
                    ].map((s) => (
                      <div key={s.label}>
                        <div className="flex justify-between text-[10px] uppercase tracking-[0.2em] text-cyan-200/50">
                          <span>{s.label}</span>
                          <span className="mono text-cyan-200">
                            {s.label === "Health" ? s.value : s.value.toFixed(1)}
                            {s.unit}
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-900">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-violet-400"
                            style={{ width: `${Math.min(100, (s.value / s.max) * 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 rounded-lg border border-cyan-400/12 bg-black/30 p-3">
                    <div className="text-[10px] uppercase tracking-[0.3em] text-cyan-300/60">Primary weapon</div>
                    <div className="mt-1 text-sm font-bold text-white">{WEAPONS[getCharacter(preview).weaponId].name}</div>
                    <div className="mt-1 grid grid-cols-3 gap-2 text-[10px] uppercase tracking-widest text-cyan-200/45">
                      <span>DMG {WEAPONS[getCharacter(preview).weaponId].damage}</span>
                      <span>RPM {Math.round(WEAPONS[getCharacter(preview).weaponId].fireRate * 60)}</span>
                      <span>MAG {WEAPONS[getCharacter(preview).weaponId].magSize}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== RANKINGS */}
        {tab === "leaderboard" && (
          <div className="mx-auto max-w-4xl">
            <div className="text-[10px] font-bold uppercase tracking-[0.45em] text-cyan-300/70">Hall of fame</div>
            <h1 className="text-4xl font-black uppercase tracking-tight text-white title-glow">Global rankings</h1>
            <div className="mt-4 grid grid-cols-3 gap-3">
              {[
                { label: "Operators", value: stats.totalPlayers },
                { label: "Matches", value: stats.totalMatches },
                { label: "Eliminations", value: stats.totalKills },
              ].map((s) => (
                <div key={s.label} className="glass rounded-xl px-4 py-3">
                  <div className="mono text-2xl font-black text-cyan-200">{s.value}</div>
                  <div className="text-[10px] uppercase tracking-[0.25em] text-cyan-200/45">{s.label}</div>
                </div>
              ))}
            </div>
            <div className="glass mt-4 overflow-hidden rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-white/5">
                  <tr className="text-[10px] uppercase tracking-[0.2em] text-cyan-200/50">
                    <th className="px-4 py-3">#</th>
                    <th className="px-4 py-3">Operator</th>
                    <th className="px-4 py-3 text-right">Level</th>
                    <th className="px-4 py-3 text-right">Kills</th>
                    <th className="px-4 py-3 text-right">Wins</th>
                    <th className="px-4 py-3 text-right">XP</th>
                  </tr>
                </thead>
                <tbody>
                  {board.map((row, i) => (
                    <tr
                      key={row.id}
                      className={`border-t border-cyan-400/10 ${row.id === profile.id ? "bg-cyan-400/10" : ""}`}
                    >
                      <td className="mono px-4 py-2.5 text-cyan-300/70">{i + 1}</td>
                      <td className="px-4 py-2.5 font-bold text-white">
                        {row.name}
                        <span className="ml-2 text-[10px] uppercase tracking-widest text-cyan-200/35">
                          {getCharacter(row.character).name}
                        </span>
                      </td>
                      <td className="mono px-4 py-2.5 text-right text-cyan-200">{row.level}</td>
                      <td className="mono px-4 py-2.5 text-right text-cyan-200">{row.kills}</td>
                      <td className="mono px-4 py-2.5 text-right text-cyan-200">{row.wins}</td>
                      <td className="mono px-4 py-2.5 text-right text-amber-300">{row.xp}</td>
                    </tr>
                  ))}
                  {board.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-cyan-100/40">
                        No ranked operators yet. Be the first.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ======================================================== PROFILE */}
        {tab === "profile" && (
          <div className="mx-auto max-w-4xl">
            <div className="text-[10px] font-bold uppercase tracking-[0.45em] text-cyan-300/70">Service record</div>
            <h1 className="text-4xl font-black uppercase tracking-tight text-white title-glow">{profile.name}</h1>

            <div className="mt-5 grid gap-4 md:grid-cols-[300px_1fr]">
              <div className="glass rounded-2xl p-4">
                <div className="h-72 overflow-hidden rounded-xl bg-gradient-to-b from-[#0a1524] to-[#05080f]">
                  <CharacterPreview characterId={profile.character} appearance={profile.appearance} className="h-full w-full" />
                </div>
                <div className="mt-3 text-center">
                  <div className="text-sm font-black uppercase tracking-wide text-white">
                    {getCharacter(profile.character).name}
                  </div>
                  <div className="text-[10px] uppercase tracking-[0.3em] text-cyan-300/60">
                    {getCharacter(profile.character).role}
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div className="glass rounded-2xl p-5">
                  <div className="flex items-end justify-between">
                    <div>
                      <div className="text-[10px] uppercase tracking-[0.3em] text-cyan-300/60">Level</div>
                      <div className="mono text-5xl font-black text-white">{profile.level}</div>
                    </div>
                    <div className="text-right text-[11px] text-cyan-200/50">
                      {levelInfo.into} / {levelInfo.next} XP to next level
                    </div>
                  </div>
                  <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-900">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-sky-400 to-violet-400"
                      style={{ width: `${levelInfo.progress * 100}%`, boxShadow: "0 0 18px rgba(95,243,255,0.6)" }}
                    />
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                      { label: "Kills", value: profile.kills },
                      { label: "Deaths", value: profile.deaths },
                      { label: "K/D", value: kd },
                      { label: "Win rate", value: `${winRate}%` },
                      { label: "Matches", value: profile.matches },
                      { label: "Wins", value: profile.wins },
                      { label: "Losses", value: profile.losses },
                      { label: "Best streak", value: profile.bestStreak },
                    ].map((s) => (
                      <div key={s.label} className="glass-soft rounded-lg px-3 py-2">
                        <div className="mono text-xl font-black text-cyan-200">{s.value}</div>
                        <div className="text-[9px] uppercase tracking-[0.2em] text-cyan-200/45">{s.label}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="glass rounded-2xl p-5">
                  <div className="text-[10px] uppercase tracking-[0.3em] text-cyan-300/60">Supply drop</div>
                  <p className="mt-1 text-[11px] text-cyan-100/45">
                    Grab a free cache of credits to unlock new operators and skins.
                  </p>
                  <div className="mt-3 flex items-center gap-3">
                    <div className="mono text-3xl font-black text-amber-300">{profile.coins}</div>
                    <span className="text-[10px] uppercase tracking-[0.2em] text-cyan-200/40">credits</span>
                    <button className="btn ml-auto" onClick={() => void claimDaily()}>
                      Claim +250
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== SETTINGS */}
        {tab === "settings" && (
          <div className="mx-auto max-w-3xl">
            <div className="text-[10px] font-bold uppercase tracking-[0.45em] text-cyan-300/70">System</div>
            <h1 className="text-4xl font-black uppercase tracking-tight text-white title-glow">Settings</h1>

            <div className="glass mt-5 rounded-2xl p-6">
              <h3 className="text-[10px] font-bold uppercase tracking-[0.35em] text-cyan-300/60">Graphics</h3>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {(["low", "medium", "high"] as const).map((g) => (
                  <button
                    key={g}
                    onClick={() => onSettings({ graphics: g })}
                    className={`rounded-lg border px-3 py-3 text-xs font-black uppercase tracking-widest transition ${
                      settings.graphics === g
                        ? "border-cyan-300/70 bg-cyan-400/15 text-cyan-100"
                        : "border-cyan-400/12 text-cyan-100/45 hover:border-cyan-300/40"
                    }`}
                  >
                    {g}
                    <span className="mt-1 block text-[9px] font-normal normal-case tracking-normal text-cyan-200/40">
                      {g === "low" ? "Max FPS · weak PCs" : g === "medium" ? "Balanced" : "Full detail + shadows"}
                    </span>
                  </button>
                ))}
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <label className="flex items-center justify-between rounded-lg border border-cyan-400/12 px-4 py-3">
                  <span className="text-xs uppercase tracking-widest text-cyan-100/70">Shadows</span>
                  <input
                    type="checkbox"
                    checked={settings.shadows}
                    onChange={(e) => onSettings({ shadows: e.target.checked })}
                    className="h-4 w-4 accent-cyan-400"
                  />
                </label>
                <label className="flex items-center justify-between rounded-lg border border-cyan-400/12 px-4 py-3">
                  <span className="text-xs uppercase tracking-widest text-cyan-100/70">Show FPS</span>
                  <input
                    type="checkbox"
                    checked={settings.showFps}
                    onChange={(e) => onSettings({ showFps: e.target.checked })}
                    className="h-4 w-4 accent-cyan-400"
                  />
                </label>
                <label className="flex items-center justify-between rounded-lg border border-cyan-400/12 px-4 py-3">
                  <span className="text-xs uppercase tracking-widest text-cyan-100/70">Third person camera</span>
                  <input
                    type="checkbox"
                    checked={settings.thirdPerson}
                    onChange={(e) => onSettings({ thirdPerson: e.target.checked })}
                    className="h-4 w-4 accent-cyan-400"
                  />
                </label>
                <label className="flex items-center justify-between rounded-lg border border-cyan-400/12 px-4 py-3">
                  <span className="text-xs uppercase tracking-widest text-cyan-100/70">Invert Y axis</span>
                  <input
                    type="checkbox"
                    checked={settings.invertY}
                    onChange={(e) => onSettings({ invertY: e.target.checked })}
                    className="h-4 w-4 accent-cyan-400"
                  />
                </label>
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                {[
                  { key: "fieldOfView" as const, label: "Field of view", min: 60, max: 110, step: 1, fmt: (v: number) => `${v}°` },
                  { key: "mouseSensitivity" as const, label: "Mouse sensitivity", min: 0.3, max: 2.5, step: 0.05, fmt: (v: number) => `${v.toFixed(2)}x` },
                ].map((s) => (
                  <label key={s.key} className="block">
                    <div className="flex justify-between text-[10px] uppercase tracking-[0.2em] text-cyan-200/50">
                      <span>{s.label}</span>
                      <span className="mono text-cyan-200">{s.fmt(settings[s.key])}</span>
                    </div>
                    <input
                      type="range"
                      min={s.min}
                      max={s.max}
                      step={s.step}
                      value={settings[s.key]}
                      onChange={(e) => onSettings({ [s.key]: Number(e.target.value) })}
                      className="mt-2 w-full accent-cyan-400"
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="glass mt-4 rounded-2xl p-6">
              <h3 className="text-[10px] font-bold uppercase tracking-[0.35em] text-cyan-300/60">Audio</h3>
              <div className="mt-3 grid gap-4 sm:grid-cols-3">
                {[
                  { key: "masterVolume" as const, label: "Master" },
                  { key: "sfxVolume" as const, label: "Effects" },
                  { key: "musicVolume" as const, label: "Music" },
                ].map((s) => (
                  <label key={s.key} className="block">
                    <div className="flex justify-between text-[10px] uppercase tracking-[0.2em] text-cyan-200/50">
                      <span>{s.label}</span>
                      <span className="mono text-cyan-200">{Math.round(settings[s.key] * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={settings[s.key]}
                      onChange={(e) => onSettings({ [s.key]: Number(e.target.value) })}
                      className="mt-2 w-full accent-cyan-400"
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="glass mt-4 rounded-2xl p-6">
              <h3 className="text-[10px] font-bold uppercase tracking-[0.35em] text-cyan-300/60">Controls</h3>
              <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] uppercase tracking-widest text-cyan-100/60 sm:grid-cols-4">
                {[
                  ["W A S D", "Move"],
                  ["Shift", "Sprint"],
                  ["Space", "Jump"],
                  ["LMB", "Fire"],
                  ["R", "Reload"],
                  ["Tab", "Scoreboard"],
                  ["Esc", "Pause"],
                  ["Mouse", "Aim"],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-md border border-cyan-400/12 px-3 py-2">
                    <span className="mono text-cyan-300">{k}</span>
                    <span className="ml-2 text-cyan-200/40">{v}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
