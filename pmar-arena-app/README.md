# PMAR ARENA

A complete, playable **3D multiplayer arena shooter** built with Next.js (App Router), Three.js,
PostgreSQL + Drizzle ORM. Everything is procedural — characters, maps, textures, animations and
sound are generated at runtime, so there are **no external asset downloads** and the game boots fast.

## Launch

```bash
npm install
npx drizzle-kit push     # create the tables (players / matches / match_results)
npm run dev              # http://localhost:3000
```

Production:

```bash
npm run build
npm run start
```

The game runs entirely in the browser. Click the arena to lock the mouse, then fight.

## Controls

| Input | Action |
| --- | --- |
| `W A S D` | Move |
| `Shift` | Sprint |
| `Space` | Jump |
| Mouse | Aim |
| `LMB` | Fire |
| `R` | Reload |
| `V` | Toggle third / first person camera |
| `Tab` | Scoreboard |
| `Esc` | Pause menu |

## Game modes

- **Team Deathmatch** — 6v6 squads, first to 50 eliminations or highest score at time out.
- **Free For All** — every operator for themselves, first to 25 kills.
- **Survival** — endless waves of escalating bots, clear 10 waves to win.
- **Practice Range** — passive target dummies, no timer, free reload practice.

## Features

### 3D engine (`src/lib/game/`)

- `engine.ts` — the game loop: capsule character physics with step-up/ledge collision against
  AABB arena colliders, hitscan weapons with pellet spread, headshots and wall occlusion,
  third-person camera with collision, pooled tracers/particles/damage numbers, bot AI
  (line-of-sight targeting, range keeping, strafing, stuck recovery, difficulty scaling),
  wave director for Survival and the full online sync client.
- `characters.ts` — humanoid rig builder (hips → chest → head/arms/legs hierarchy, pauldrons,
  armour, visors, emissive accents, backpacks, 9-part weapon models) and a procedural animator:
  run cycle, breathing, lean, aim pitch, recoil, reload dip and death collapse.
- `maps.ts` — three hand-authored arenas: **Neon Foundry** (industrial, catwalks, containers),
  **Desert Outpost** (fort, watchtowers, rocks, sandbags) and **Sky Citadel** (floating platform,
  bridges, energy barriers, animated crystal spires). Colliders, spawn points, lighting and
  animated props are generated together.
- `textures.ts` — canvas-generated metal, concrete, sand, cargo-crate, hazard, tech-grid, glow and
  impact textures (cached and shared).
- `audio.ts` — a Web Audio synthesiser: every weapon report, footstep, hit marker, explosion, UI
  blip and the ambient score are generated from oscillators and filtered noise. No audio files.

### Performance

Low / Medium / High presets switch pixel ratio, antialiasing, shadow maps (off / 1024 / 2048),
dynamic point lights, particle counts and a reduced-detail character mesh path for weak PCs.

### Progression & database

`players`, `matches` and `match_results` tables (Drizzle ORM) persist callsigns, XP, levels,
credits, unlocks, statistics and full match scoreboards. Ranked on the in-game leaderboard.

### Online multiplayer

The lobby lives in `src/server/lobby.ts` (single Node process, in-memory rooms) and is exposed
through `/api/lobby/*`:

- create public or **private rooms** with a shareable code
- join by code, browse the open lobby list, or use **Quick Match** matchmaking
- team selection, ready states, host-controlled start, live member presence
- in-match sync at ~12 Hz: clients push their transform, server keeps authoritative health,
  damage, kills and team scores and rebroadcasts events for remote players

### API surface

| Route | Purpose |
| --- | --- |
| `POST /api/auth/session` | Create / restore a callsign |
| `GET, PATCH /api/player` | Profile, loadout, settings, unlocks, daily reward, leaderboard |
| `POST /api/match/complete` | Save a finished match, award XP / credits / level ups |
| `GET /api/lobby/rooms` | Open lobby list |
| `POST /api/lobby/actions` | create · join · quick · ready · team · start · leave · refresh |
| `POST /api/lobby/state` | In-match state + event sync |
| `GET /api/health` | Health check |
