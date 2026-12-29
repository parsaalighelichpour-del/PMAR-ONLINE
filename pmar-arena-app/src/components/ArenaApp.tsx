"use client";

import { useState } from "react";
import GameView from "./GameView";
import { DEFAULT_SETTINGS, GAME_MODES, MAPS, getCharacter, type GameMode, type GameSettings, type MapId, type PlayerProfile } from "@/lib/game/types";

const localProfile: PlayerProfile = {
  id: 1,
  name: "PLAYER",
  level: 1,
  xp: 0,
  coins: 0,
  kills: 0,
  deaths: 0,
  wins: 0,
  losses: 0,
  matches: 0,
  bestStreak: 0,
  character: "vanguard",
  appearance: getCharacter("vanguard").defaultAppearance,
  unlocked: ["vanguard"],
  loadout: "pulse_rifle",
  settings: DEFAULT_SETTINGS,
};

export default function ArenaApp() {
  const [mode, setMode] = useState<GameMode>("survival");
  const [mapId, setMapId] = useState<MapId>("neon_foundry");
  const [settings, setSettings] = useState<GameSettings>({ ...DEFAULT_SETTINGS });
  const [playing, setPlaying] = useState(false);
  const [gameKey, setGameKey] = useState(0);

  if (playing) {
    return (
      <div className="h-screen w-screen overflow-hidden">
        <GameView
          key={gameKey}
          mode={mode}
          mapId={mapId}
          settings={settings}
          profile={{ ...localProfile, settings }}
          onExit={() => setPlaying(false)}
          onRematch={() => setGameKey((n) => n + 1)}
        />
      </div>
    );
  }

  return (
    <main className="relative min-h-screen w-full overflow-y-auto bg-[#05070c] px-4 py-8 text-slate-100">
      <div className="arena-bg-grid" />
      <div className="relative z-10 mx-auto max-w-5xl">
        <header className="mb-8 text-center">
          <div className="text-xs font-bold uppercase tracking-[0.55em] text-cyan-300/70">Offline combat</div>
          <h1 className="mt-2 text-6xl font-black uppercase tracking-tight text-white title-glow">PMAR <span className="text-cyan-300">Arena</span></h1>
          <p className="mt-3 text-sm text-cyan-100/55">نسخه آفلاین — بازی با ربات‌ها، بدون حساب کاربری و بدون دیتابیس</p>
        </header>

        <section className="glass rounded-2xl p-5 md:p-7">
          <h2 className="mb-3 text-sm font-black uppercase tracking-[0.25em] text-cyan-200">حالت بازی</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {GAME_MODES.map((m) => (
              <button key={m.id} onClick={() => setMode(m.id)} className={`rounded-xl border p-4 text-left transition ${mode === m.id ? "border-cyan-300 bg-cyan-400/15" : "border-cyan-400/15 bg-black/20 hover:border-cyan-300/50"}`}>
                <div className="text-2xl">{m.icon}</div>
                <div className="mt-2 text-sm font-black text-white">{m.name}</div>
                <div className="mt-1 text-xs text-cyan-100/50">{m.desc}</div>
              </button>
            ))}
          </div>

          <h2 className="mb-3 mt-7 text-sm font-black uppercase tracking-[0.25em] text-cyan-200">نقشه</h2>
          <div className="grid gap-3 md:grid-cols-3">
            {MAPS.map((m) => (
              <button key={m.id} onClick={() => setMapId(m.id)} className={`rounded-xl border p-4 text-left transition ${mapId === m.id ? "border-cyan-300 bg-cyan-400/15" : "border-cyan-400/15 bg-black/20 hover:border-cyan-300/50"}`}>
                <div className="text-lg font-black text-white">{m.name}</div>
                <div className="mt-1 text-xs text-cyan-100/50">{m.subtitle}</div>
              </button>
            ))}
          </div>

          <div className="mt-7 flex flex-wrap items-center justify-between gap-4">
            <label className="flex items-center gap-3 text-sm text-cyan-100/70">
              کیفیت گرافیک
              <select value={settings.graphics} onChange={(e) => setSettings((s) => ({ ...s, graphics: e.target.value as GameSettings["graphics"] }))} className="rounded-lg border border-cyan-400/30 bg-[#091321] px-3 py-2 text-white">
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </label>
            <button onClick={() => { setGameKey((n) => n + 1); setPlaying(true); }} className="btn btn-primary min-w-56 !py-4 text-base">
              ▶ شروع بازی
            </button>
          </div>
        </section>

        <section className="glass mt-5 rounded-2xl p-5">
          <h2 className="text-sm font-black uppercase tracking-[0.25em] text-cyan-200">کنترل‌ها</h2>
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-cyan-100/65 md:grid-cols-4">
            <div className="rounded-lg border border-cyan-400/10 p-3"><b className="text-white">W A S D</b> حرکت</div>
            <div className="rounded-lg border border-cyan-400/10 p-3"><b className="text-white">Mouse</b> نشانه‌گیری</div>
            <div className="rounded-lg border border-cyan-400/10 p-3"><b className="text-white">Shift</b> دویدن</div>
            <div className="rounded-lg border border-cyan-400/10 p-3"><b className="text-white">Space</b> پرش</div>
            <div className="rounded-lg border border-cyan-400/10 p-3"><b className="text-white">LMB</b> شلیک</div>
            <div className="rounded-lg border border-cyan-400/10 p-3"><b className="text-white">R</b> تعویض خشاب</div>
            <div className="rounded-lg border border-cyan-400/10 p-3"><b className="text-white">V</b> تغییر دوربین</div>
            <div className="rounded-lg border border-cyan-400/10 p-3"><b className="text-white">Esc</b> توقف</div>
          </div>
        </section>
        <p className="mt-5 text-center text-xs text-cyan-100/35">حالت آنلاین و اتاق‌های دوستانه در مرحله بعد اضافه می‌شوند.</p>
      </div>
    </main>
  );
}
