"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import MainMenu from "./MainMenu";
import LobbyScreen from "./LobbyScreen";
import GameView from "./GameView";
import { getAudio } from "@/lib/game/audio";
import {
  DEFAULT_SETTINGS,
  type GameMode,
  type GameSettings,
  type MapId,
  type PlayerProfile,
} from "@/lib/game/types";
import { clearToken, fetchProfile, getToken, login, lobbyAction, patchProfile, setToken } from "@/lib/client/api";
import type { NetRoomState } from "@/lib/net/protocol";

type Screen = "boot" | "login" | "menu" | "lobby" | "game";

interface MatchConfig {
  mode: GameMode;
  mapId: MapId;
  online?: { roomId: string; roomCode: string; selfId: number; token: string; initial: NetRoomState };
}

export default function ArenaApp() {
  const [screen, setScreen] = useState<Screen>("boot");
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [room, setRoom] = useState<NetRoomState | null>(null);
  const [match, setMatch] = useState<MatchConfig | null>(null);
  const [gameKey, setGameKey] = useState(0);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const settingsTimer = useRef<number | null>(null);

  // ---- restore session
  useEffect(() => {
    const token = getToken();
    if (!token) {
      setScreen("login");
      return;
    }
    void fetchProfile()
      .then((res) => {
        setProfile(res.profile);
        setScreen("menu");
      })
      .catch(() => {
        clearToken();
        setScreen("login");
      });
  }, []);

  // ---- audio needs a user gesture
  useEffect(() => {
    const unlock = () => {
      getAudio().resume();
      if (profile) getAudio().startMusic("menu");
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [profile]);

  const doLogin = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await login(name);
      setToken(res.token);
      setProfile(res.profile);
      setScreen("menu");
      getAudio().resume();
      getAudio().startMusic("menu");
      getAudio().play("uiConfirm");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not connect");
    } finally {
      setBusy(false);
    }
  };

  const updateSettings = useCallback(
    (patch: Partial<GameSettings>) => {
      setProfile((prev) => (prev ? { ...prev, settings: { ...prev.settings, ...patch } } : prev));
      if (settingsTimer.current) window.clearTimeout(settingsTimer.current);
      settingsTimer.current = window.setTimeout(() => {
        void patchProfile({ settings: patch })
          .then((res) => setProfile(res.profile))
          .catch(() => undefined);
      }, 450);
    },
    [],
  );

  const startLocal = (mode: GameMode, mapId: MapId) => {
    setMatch({ mode, mapId });
    setGameKey((k) => k + 1);
    setScreen("game");
  };

  const enterRoom = (r: NetRoomState) => {
    setRoom(r);
    setScreen("lobby");
  };

  const startOnlineMatch = (r: NetRoomState) => {
    if (!profile) return;
    setMatch({
      mode: r.mode,
      mapId: r.mapId,
      online: {
        roomId: r.id,
        roomCode: r.code,
        selfId: profile.id,
        token: getToken(),
        initial: r,
      },
    });
    setGameKey((k) => k + 1);
    setScreen("game");
  };

  const exitGame = () => {
    if (match?.online) void lobbyAction({ action: "leave" }).catch(() => undefined);
    getAudio().stopMusic();
    getAudio().startMusic("menu");
    setMatch(null);
    setRoom(null);
    setScreen("menu");
  };

  const rematch = () => {
    setGameKey((k) => k + 1);
  };

  // -------------------------------------------------------------- rendering
  if (screen === "boot") {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#05070c]">
        <div className="text-center">
          <div className="mono text-sm uppercase tracking-[0.5em] text-cyan-300/70">PMAR Arena</div>
          <div className="mt-3 h-1 w-48 overflow-hidden rounded-full bg-slate-800">
            <div className="h-full w-1/2 animate-pulse rounded-full bg-cyan-400" />
          </div>
        </div>
      </div>
    );
  }

  if (screen === "login" || !profile) {
    return (
      <div className="relative flex h-screen w-screen items-center justify-center overflow-hidden p-6">
        <div className="arena-bg-grid" />
        <div className="arena-scanlines absolute inset-0" />
        <div className="glass relative z-10 w-full max-w-lg rounded-2xl p-8 text-center">
          <div className="text-[10px] font-bold uppercase tracking-[0.5em] text-cyan-300/70">
            Neural combat league
          </div>
          <h1 className="mt-2 text-6xl font-black uppercase leading-none tracking-tighter text-white title-glow">
            PMAR
            <span className="block text-2xl tracking-[0.4em] text-cyan-300">Arena</span>
          </h1>
          <p className="mx-auto mt-4 max-w-sm text-sm leading-relaxed text-cyan-100/55">
            A full 3D multiplayer arena shooter. Choose a callsign to create your operator — your progress,
            loadouts and rankings are saved automatically.
          </p>
          <form
            className="mt-6 flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!busy) void doLogin();
            }}
          >
            <input
              className="input text-center text-lg font-bold tracking-[0.2em] uppercase"
              placeholder="CALLSIGN"
              maxLength={16}
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
            {error && (
              <div className="rounded-lg border border-rose-400/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                {error}
              </div>
            )}
            <button className="btn btn-primary w-full !py-3" disabled={busy || name.trim().length < 3}>
              {busy ? "Connecting…" : "Enter the arena"}
            </button>
          </form>
          <div className="mt-5 grid grid-cols-3 gap-2 text-[10px] uppercase tracking-[0.2em] text-cyan-200/35">
            <span>3D maps</span>
            <span>4 game modes</span>
            <span>Online rooms</span>
          </div>
        </div>
      </div>
    );
  }

  if (screen === "lobby" && room) {
    return (
      <div className="h-screen w-screen overflow-hidden">
        <LobbyScreen
          room={room}
          profile={profile}
          onRoom={(r) => setRoom(r)}
          onStarted={startOnlineMatch}
          onLeave={() => {
            setRoom(null);
            setScreen("menu");
          }}
        />
      </div>
    );
  }

  if (screen === "game" && match) {
    return (
      <div className="h-screen w-screen overflow-hidden">
        <GameView
          key={gameKey}
          mode={match.mode}
          mapId={match.mapId}
          settings={{ ...DEFAULT_SETTINGS, ...profile.settings }}
          profile={profile}
          online={match.online}
          onExit={exitGame}
          onProfileUpdate={(p) => setProfile(p)}
          onRematch={rematch}
        />
      </div>
    );
  }

  return (
    <div className="h-screen w-screen overflow-hidden">
      <MainMenu
        profile={profile}
        onProfile={(p) => setProfile(p)}
        onSettings={updateSettings}
        onStartLocal={startLocal}
        onEnterRoom={enterRoom}
        onLogout={() => {
          clearToken();
          setProfile(null);
          setRoom(null);
          setScreen("login");
        }}
      />
    </div>
  );
}
