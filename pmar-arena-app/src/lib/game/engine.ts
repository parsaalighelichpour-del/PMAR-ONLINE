import * as THREE from "three";
import {
  animateRig,
  buildCharacter,
  decayMuzzleFlash,
  disposeRig,
  triggerMuzzleFlash,
  type CharacterRig,
} from "./characters";
import { buildArena, type Arena, type Collider } from "./maps";
import { getAudio } from "./audio";
import { glowTexture, impactTexture } from "./textures";
import {
  getCharacter,
  getMap,
  getMode,
  WEAPONS,
  type Appearance,
  type GameMode,
  type GameSettings,
  type MapId,
  type WeaponDef,
} from "./types";
import type { NetEvent, NetPlayerState, NetRoomState } from "@/lib/net/protocol";

export interface HudPlayer {
  id: number;
  name: string;
  team: number;
  kills: number;
  deaths: number;
  score: number;
  self: boolean;
  isBot: boolean;
}

export interface HudRadar {
  x: number;
  z: number;
  team: number;
  self: boolean;
  alive: boolean;
  bot: boolean;
}

export interface HudState {
  hp: number;
  maxHp: number;
  ammo: number;
  magSize: number;
  reloading: boolean;
  alive: boolean;
  respawnIn: number;
  score: number;
  kills: number;
  deaths: number;
  streak: number;
  timeLeft: number;
  teamScores: [number, number];
  scoreLimit: number;
  wave: number;
  botsLeft: number;
  fps: number;
  weaponName: string;
  radar: HudRadar[];
  board: HudPlayer[];
  countdown: number;
  pointerLocked: boolean;
  paused: boolean;
  online: boolean;
  thirdPerson: boolean;
  matchOver: boolean;
}

export interface KillFeedEntry {
  id: number;
  killer: string;
  victim: string;
  killerTeam: number;
  victimTeam: number;
  headshot: boolean;
  self: boolean;
}

export interface MatchResultData {
  mode: GameMode;
  mapId: MapId;
  kills: number;
  deaths: number;
  score: number;
  won: boolean;
  duration: number;
  bestStreak: number;
  winnerTeam?: number;
  winnerId?: number;
  board: { playerId?: number; name: string; team: number; kills: number; deaths: number; score: number; won: boolean; self: boolean; isBot: boolean }[];
}

export interface EngineConfig {
  canvas: HTMLCanvasElement;
  fxLayer: HTMLElement;
  mode: GameMode;
  mapId: MapId;
  settings: GameSettings;
  profile: { id: number; name: string; character: string; appearance: Appearance; level: number };
  online?: {
    roomId: string;
    roomCode: string;
    selfId: number;
    token: string;
    initial: NetRoomState;
  };
  onHud: (hud: HudState) => void;
  onKill: (entry: KillFeedEntry) => void;
  onNotify: (text: string, kind?: "info" | "good" | "bad") => void;
  onFinish: (result: MatchResultData) => void;
  onPauseRequest: () => void;
}

interface Entity {
  id: number;
  name: string;
  isLocal: boolean;
  isBot: boolean;
  characterId: string;
  weaponId: string;
  team: number;
  rig: CharacterRig;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  pitch: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnAt: number;
  kills: number;
  deaths: number;
  score: number;
  streak: number;
  bestStreak: number;
  grounded: boolean;
  lastFireAt: number;
  reloadStart: number;
  reloadEnd: number;
  ammo: number;
  speed: number;
  damageMul: number;
  radius: number;
  height: number;
  healthBar: THREE.Sprite;
  hpFill: THREE.Sprite;
  tag: THREE.Sprite;
  // bot
  botTarget: number | null;
  botNextThink: number;
  botStrafe: number;
  botStrafeUntil: number;
  botGoal: THREE.Vector3 | null;
  botStuckUntil: number;
  botSkill: number;
  botPassive: boolean;
  // network interpolation
  netPos: THREE.Vector3;
  netYaw: number;
  netPitch: number;
  netFiring: boolean;
  netSeen: number;
  // audio
  stepPhase: number;
  lastHurtSound: number;
}

const BOT_NAMES = [
  "V3X", "Nova", "Riptide", "Kilo", "Ember", "Zenith", "Onyx", "Havoc", "Spectre", "Blitz",
  "Talon", "Cipher", "Rogue", "Frost", "Pyro", "Echo", "Wraith", "Nyx", "Volt", "Raze",
];

const TMP_V1 = new THREE.Vector3();
const TMP_V2 = new THREE.Vector3();
const TMP_V3 = new THREE.Vector3();

function randName(used: Set<string>) {
  for (let i = 0; i < 40; i += 1) {
    const n = BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)];
    const suffix = Math.floor(Math.random() * 90 + 10);
    const name = `${n}_${suffix}`;
    if (!used.has(name)) {
      used.add(name);
      return name;
    }
  }
  return `Bot_${Math.floor(Math.random() * 9999)}`;
}

export class ArenaEngine {
  private cfg: EngineConfig;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private arena: Arena;
  private colliders: Collider[] = [];
  private clock = new THREE.Clock();
  private entities = new Map<number, Entity>();
  private selfId: number;
  private self!: Entity;
  private raf = 0;
  private disposed = false;

  // input
  private keys = new Set<string>();
  private mouseDown = false;
  private yaw = 0;
  private pitch = 0;
  private pointerLocked = false;
  private fallbackAim = false;

  // match state
  private mode: GameMode;
  private scoreLimit: number;
  private timeLeft: number;
  private elapsed = 0;
  private teamScores: [number, number] = [0, 0];
  private wave = 0;
  private waveState: "idle" | "active" | "break" = "idle";
  private waveBreakUntil = 0;
  private matchOver = false;
  private countdown = 3;
  private started = false;
  private botDifficulty: number;

  // fx pools
  private tracers: { line: THREE.Line; life: number; mat: THREE.LineBasicMaterial }[] = [];
  private particles: { sprite: THREE.Sprite; vel: THREE.Vector3; life: number; maxLife: number; grav: number }[] = [];
  private damageNumbers: { el: HTMLDivElement; pos: THREE.Vector3; life: number }[] = [];
  private fxGroup = new THREE.Group();

  // net
  private online = false;
  private roomId = "";
  private token = "";
  private netPlayerId = 0;
  private roomCode = "";
  private netSeq = 0;
  private netQueue: NetEvent[] = [];
  private netNextSync = 0;
  private netInFlight = false;
  private netState: NetRoomState | null = null;
  private netSeedSent = false;

  // timers
  private hudNext = 0;
  private fpsAvg = 60;
  private lastFrame = performance.now();
  private respawnTimer = 0;
  private killFeedId = 1;
  private paused = false;

  constructor(cfg: EngineConfig) {
    this.cfg = cfg;
    this.mode = cfg.mode;
    this.selfId = cfg.profile.id;
    this.botDifficulty = cfg.settings.botDifficulty === "easy" ? 0.42 : cfg.settings.botDifficulty === "hard" ? 0.9 : 0.66;

    const quality = cfg.settings.graphics;
    const deviceDpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    const dpr = quality === "high" ? Math.min(deviceDpr, 2) : quality === "medium" ? Math.min(deviceDpr, 1.35) : Math.min(deviceDpr, 1);

    this.renderer = new THREE.WebGLRenderer({
      canvas: cfg.canvas,
      antialias: quality !== "low",
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(cfg.canvas.clientWidth || window.innerWidth, cfg.canvas.clientHeight || window.innerHeight, false);
    this.renderer.shadowMap.enabled = cfg.settings.shadows && quality !== "low";
    this.renderer.shadowMap.type = quality === "high" ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.camera = new THREE.PerspectiveCamera(cfg.settings.fieldOfView, 16 / 9, 0.1, 600);
    this.scene.add(this.camera);
    this.scene.add(this.fxGroup);

    this.arena = buildArena(cfg.mapId, quality);
    this.scene.add(this.arena.group);
    this.colliders = this.arena.colliders;

    this.setupEnvironment();
    this.setupPools();

    if (cfg.online) {
      this.online = true;
      this.roomId = cfg.online.roomId;
      this.roomCode = cfg.online.roomCode;
      this.token = cfg.online.token;
      this.netPlayerId = cfg.online.selfId;
      this.netState = cfg.online.initial;
      this.netSeq = cfg.online.initial.seq;
      this.scoreLimit = cfg.online.initial.scoreLimit;
      this.timeLeft = cfg.online.initial.timeLeft;
      this.teamScores = [cfg.online.initial.teamScores[0], cfg.online.initial.teamScores[1]];
      this.countdown = cfg.online.initial.countdown;
    } else {
      const modeDef = getMode(cfg.mode);
      this.scoreLimit = modeDef.scoreLimit;
      this.timeLeft = modeDef.timeLimit;
      this.countdown = 3;
    }

    this.spawnLocal();
    if (!this.online || this.mode === "survival" || this.mode === "practice") this.spawnBots();
    if (this.online) this.syncFromRoom(this.netState!);

    this.bindEvents();
    this.resize();
    this.loop();
  }

  // ------------------------------------------------------------------ setup
  private setupEnvironment() {
    const def = getMap(this.cfg.mapId);
    const quality = this.cfg.settings.graphics;

    // sky dome
    const skyGeo = new THREE.SphereGeometry(300, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: {
        topColor: { value: new THREE.Color(def.skyTop) },
        bottomColor: { value: new THREE.Color(def.skyBottom) },
        offset: { value: 30 },
        exponent: { value: 0.75 },
      },
      vertexShader: `
        varying vec3 vWorldPosition;
        void main() {
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPosition.xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        uniform float offset;
        uniform float exponent;
        varying vec3 vWorldPosition;
        void main() {
          float h = normalize(vWorldPosition + vec3(0.0, offset, 0.0)).y;
          gl_FragColor = vec4(mix(bottomColor, topColor, pow(max(h, 0.0), exponent)), 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(sky);

    // stars
    if (def.mode !== "desert") {
      const count = quality === "low" ? 240 : 600;
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i += 1) {
        const r = 200 + Math.random() * 80;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(Math.random() * 0.9);
        positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = Math.abs(r * Math.cos(phi)) + 20;
        positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      const stars = new THREE.Points(
        geo,
        new THREE.PointsMaterial({ color: 0xdff0ff, size: 1.6, sizeAttenuation: true, transparent: true, opacity: 0.85 }),
      );
      this.scene.add(stars);
    }

    this.scene.fog = new THREE.Fog(new THREE.Color(def.fog), 55, 190);

    const hemi = new THREE.HemisphereLight(
      new THREE.Color(def.skyBottom),
      new THREE.Color(def.mode === "desert" ? "#7a6242" : "#12161e"),
      def.ambient * 0.85,
    );
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(new THREE.Color(def.sun), def.sunIntensity);
    sun.position.set(def.size * 0.55, 46, def.size * 0.35);
    if (this.renderer.shadowMap.enabled) {
      sun.castShadow = true;
      const size = def.size * 0.62;
      sun.shadow.camera.left = -size;
      sun.shadow.camera.right = size;
      sun.shadow.camera.top = size;
      sun.shadow.camera.bottom = -size;
      sun.shadow.camera.near = 1;
      sun.shadow.camera.far = 160;
      const mapSize = quality === "high" ? 2048 : 1024;
      sun.shadow.mapSize.set(mapSize, mapSize);
      sun.shadow.bias = -0.0008;
      sun.shadow.normalBias = 0.03;
    }
    this.scene.add(sun);
    this.scene.add(sun.target);
    sun.target.position.set(0, 0, 0);
  }

  private setupPools() {
    const tracerMat = () =>
      new THREE.LineBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
    for (let i = 0; i < 26; i += 1) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(6), 3));
      const mat = tracerMat();
      const line = new THREE.Line(geo, mat);
      line.frustumCulled = false;
      line.visible = false;
      this.fxGroup.add(line);
      this.tracers.push({ line, life: 0, mat });
    }
  }

  // ------------------------------------------------------------------ entities
  private spawnLocal() {
    const p = this.cfg.profile;
    const def = getCharacter(p.character);
    const spawn = this.pickSpawn(0);
    const e = this.createEntity({
      id: this.selfId,
      name: p.name,
      isLocal: true,
      isBot: false,
      characterId: p.character,
      appearance: p.appearance,
      team: 0,
      x: spawn.x,
      y: spawn.y,
      z: spawn.z,
      yaw: spawn.yaw,
    });
    if (def.health !== e.maxHp) e.maxHp = def.health;
    e.hp = e.maxHp;
    this.self = e;
    this.yaw = spawn.yaw;
    this.pitch = 0;
  }

  private createEntity(opts: {
    id: number;
    name: string;
    isLocal: boolean;
    isBot: boolean;
    characterId: string;
    appearance: Appearance;
    team: number;
    x: number;
    y: number;
    z: number;
    yaw: number;
    skill?: number;
    passive?: boolean;
  }) {
    const def = getCharacter(opts.characterId);
    const rig = buildCharacter(
      opts.characterId,
      opts.appearance,
      this.cfg.settings.graphics === "low" ? "low" : "full",
    );
    this.scene.add(rig.root);

    const healthBar = new THREE.Sprite(
      new THREE.SpriteMaterial({ color: 0x0a0e14, transparent: true, opacity: 0.62, depthWrite: false }),
    );
    healthBar.scale.set(0.92, 0.11, 1);
    healthBar.center.set(0, 0.5);
    const hpFill = new THREE.Sprite(
      new THREE.SpriteMaterial({ color: 0x4ade80, transparent: true, opacity: 0.95, depthWrite: false }),
    );
    hpFill.scale.set(0.86, 0.075, 1);
    hpFill.center.set(0, 0.5);
    const barGroup = new THREE.Group();
    barGroup.add(healthBar);
    barGroup.add(hpFill);
    barGroup.position.set(-0.43, def.health > 0 ? def.scale * 2.05 : 2.05, 0);
    rig.root.add(barGroup);

    const tag = this.makeNameTag(opts.name, opts.team === 0 ? "#7dd3fc" : "#fca5a5");
    tag.position.set(0, def.scale * 2.28, 0);
    rig.root.add(tag);

    const e: Entity = {
      id: opts.id,
      name: opts.name,
      isLocal: opts.isLocal,
      isBot: opts.isBot,
      characterId: opts.characterId,
      weaponId: def.weaponId,
      team: opts.team,
      rig,
      pos: new THREE.Vector3(opts.x, opts.y, opts.z),
      vel: new THREE.Vector3(),
      yaw: opts.yaw,
      pitch: 0,
      hp: def.health,
      maxHp: def.health,
      alive: true,
      respawnAt: 0,
      kills: 0,
      deaths: 0,
      score: 0,
      streak: 0,
      bestStreak: 0,
      grounded: true,
      lastFireAt: -10,
      reloadStart: 0,
      reloadEnd: 0,
      ammo: WEAPONS[def.weaponId].magSize,
      speed: def.speed,
      damageMul: def.damageMul,
      radius: 0.42 * def.scale,
      height: 1.78 * def.scale,
      healthBar: hpFill,
      hpFill,
      tag,
      botTarget: null,
      botNextThink: 0,
      botStrafe: Math.random() > 0.5 ? 1 : -1,
      botStrafeUntil: 0,
      botGoal: null,
      botStuckUntil: 0,
      botSkill: opts.skill ?? 0.6,
      botPassive: Boolean(opts.passive),
      netPos: new THREE.Vector3(opts.x, opts.y, opts.z),
      netYaw: opts.yaw,
      netPitch: 0,
      netFiring: false,
      netSeen: performance.now(),
      stepPhase: 0,
      lastHurtSound: 0,
    };
    // keep a reference to the bar background for width updates
    (e as Entity & { barBg: THREE.Sprite }).barBg = healthBar;
    (e as Entity & { barGroup: THREE.Group }).barGroup = barGroup;
    this.entities.set(opts.id, e);
    return e;
  }

  private makeNameTag(name: string, color: string) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, 256, 64);
    ctx.font = "bold 34px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 7;
    ctx.strokeStyle = "rgba(2,6,12,0.85)";
    ctx.strokeText(name, 128, 34);
    ctx.fillStyle = color;
    ctx.fillText(name, 128, 34);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false }),
    );
    sprite.scale.set(1.9, 0.48, 1);
    sprite.renderOrder = 5;
    return sprite;
  }

  private pickSpawn(team: number): { x: number; y: number; z: number; yaw: number } {
    const spawns = this.arena.spawns;
    let best = spawns[0];
    let bestScore = -Infinity;
    for (let i = 0; i < 8; i += 1) {
      const s = spawns[Math.floor(Math.random() * spawns.length)];
      let minDist = 999;
      for (const e of this.entities.values()) {
        if (!e.alive) continue;
        if (e.team === team && e.id !== this.selfId) continue;
        const d = Math.hypot(e.pos.x - s.x, e.pos.z - s.z);
        if (d < minDist) minDist = d;
      }
      if (minDist > bestScore) {
        bestScore = minDist;
        best = s;
      }
    }
    return best;
  }

  private spawnBots() {
    const used = new Set<string>();
    const settings = this.cfg.settings;
    const count = Math.max(0, Math.min(11, settings.botCount));
    const isSurvival = this.mode === "survival";
    const isPractice = this.mode === "practice";

    if (isSurvival) {
      this.startWave(1);
      return;
    }

    const charIds = ["vanguard", "ronin", "juggernaut", "phantom", "striker", "titan"];
    for (let i = 0; i < count; i += 1) {
      const id = -(i + 2);
      const characterId = charIds[Math.floor(Math.random() * charIds.length)];
      const def = getCharacter(characterId);
      const name = randName(used);
      let team: number;
      if (this.mode === "tdm") team = i % 2 === 0 ? 1 : 0;
      else if (isPractice) team = 1;
      else team = id;
      const spawn = this.pickSpawn(team);
      const e = this.createEntity({
        id,
        name,
        isLocal: false,
        isBot: true,
        characterId,
        appearance: def.palette[Math.floor(Math.random() * def.palette.length)],
        team,
        x: spawn.x + (Math.random() - 0.5) * 4,
        y: spawn.y,
        z: spawn.z + (Math.random() - 0.5) * 4,
        yaw: spawn.yaw,
        skill: this.botDifficulty * (0.8 + Math.random() * 0.4),
        passive: isPractice,
      });
      if (isPractice) e.hp = e.maxHp = 220;
    }
  }

  private startWave(wave: number) {
    this.wave = wave;
    this.waveState = "active";
    const count = Math.min(9, 2 + Math.round(wave * 0.9));
    const used = new Set<string>();
    const charIds = ["ronin", "vanguard", "striker", "juggernaut", "phantom"];
    for (let i = 0; i < count; i += 1) {
      const existing = [...this.entities.values()].find((e) => e.isBot && !e.alive);
      const id = existing ? existing.id : -(this.entities.size + 2);
      const characterId = charIds[Math.floor(Math.random() * charIds.length)];
      const def = getCharacter(characterId);
      const spawn = this.pickSpawn(1);
      if (existing) {
        existing.characterId = characterId;
        existing.name = randName(used);
        existing.hp = existing.maxHp = Math.round(def.health * (1 + wave * 0.12));
        existing.damageMul = def.damageMul * (1 + wave * 0.08);
        existing.botSkill = Math.min(0.95, this.botDifficulty + wave * 0.04);
        existing.pos.set(spawn.x, spawn.y, spawn.z);
        existing.vel.set(0, 0, 0);
        existing.alive = true;
        existing.rig.root.visible = true;
        existing.ammo = WEAPONS[def.weaponId].magSize;
      } else {
        const e = this.createEntity({
          id,
          name: randName(used),
          isLocal: false,
          isBot: true,
          characterId,
          appearance: def.palette[Math.floor(Math.random() * def.palette.length)],
          team: 1,
          x: spawn.x,
          y: spawn.y,
          z: spawn.z,
          yaw: spawn.yaw,
          skill: Math.min(0.95, this.botDifficulty + wave * 0.04),
        });
        e.hp = e.maxHp = Math.round(def.health * (1 + wave * 0.12));
        e.damageMul = def.damageMul * (1 + wave * 0.08);
      }
    }
    getAudio().play("wave");
    this.cfg.onNotify(`Wave ${wave} incoming`, "bad");
  }

  // ------------------------------------------------------------------ netcode
  private syncFromRoom(room: NetRoomState) {
    this.netState = room;
    this.scoreLimit = room.scoreLimit;
    this.teamScores = [room.teamScores[0], room.teamScores[1]];
    this.timeLeft = room.timeLeft;
    this.countdown = room.countdown;
    if (room.status === "countdown") {
      this.started = false;
    }
    if (room.status === "playing") this.started = true;

    for (const p of room.players) {
      if (p.id === this.selfId) continue;
      let e = this.entities.get(p.id);
      if (!e) {
        const def = getCharacter(p.character);
        e = this.createEntity({
          id: p.id,
          name: p.name,
          isLocal: false,
          isBot: false,
          characterId: p.character,
          appearance: p.appearance ?? def.defaultAppearance,
          team: p.team,
          x: p.x,
          y: p.y,
          z: p.z,
          yaw: p.yaw,
        });
        e.netPos.set(p.x, p.y, p.z);
      }
      e.team = p.team;
      e.netPos.set(p.x, p.y, p.z);
      e.netYaw = p.yaw;
      e.netPitch = p.pitch;
      e.netFiring = Boolean(p.firing);
      e.netSeen = performance.now();
      e.kills = p.kills;
      e.deaths = p.deaths;
      e.score = p.score;
      e.maxHp = p.maxHp || e.maxHp;
      if (p.hp <= 0 && e.alive) {
        this.killEntity(e, undefined, "unknown");
      } else if (p.hp > 0 && !e.alive && e.netPos.y > -900) {
        e.alive = true;
        e.rig.root.visible = true;
      }
      if (e.alive) e.hp = p.hp;
    }

    // remove entities that left
    for (const [id, e] of this.entities) {
      if (e.isLocal || e.isBot) continue;
      if (!room.players.some((p) => p.id === id)) {
        disposeRig(e.rig);
        this.scene.remove(e.rig.root);
        this.entities.delete(id);
      }
    }

    // local hp authoritative (competitive modes only — offline-style bot modes stay client side)
    const serverHp = this.mode === "tdm" || this.mode === "ffa";
    const mine = room.players.find((p) => p.id === this.selfId);
    if (mine && serverHp) {
      if (mine.hp < (this.self?.hp ?? 0)) {
        this.self.hp = mine.hp;
        this.flashDamage();
      } else {
        this.self.hp = mine.hp;
      }
      this.self.maxHp = mine.maxHp || this.self.maxHp;
      this.self.kills = mine.kills;
      this.self.deaths = mine.deaths;
      this.self.score = mine.score;
      if (mine.hp <= 0 && this.self.alive) {
        this.killEntity(this.self, undefined, "unknown");
      }
    }

    for (const ev of room.events) {
      this.netSeq = Math.max(this.netSeq, ev.seq);
      this.applyNetEvent(ev.data);
    }

    if (room.status === "ended" && !this.matchOver) {
      this.finishMatch(room.winnerTeam, room.winnerId);
    }
  }

  private applyNetEvent(ev: NetEvent) {
    switch (ev.t) {
      case "shot": {
        const shooter = this.entities.get(ev.from);
        if (shooter) {
          this.lastFireAtSet(shooter);
          const origin = new THREE.Vector3(...ev.origin);
          const dir = new THREE.Vector3(...ev.dir);
          const end = ev.hit ? new THREE.Vector3(...ev.hit) : origin.clone().add(dir.clone().multiplyScalar(60));
          this.spawnTracer(origin, end, WEAPONS[shooter.weaponId]?.color ?? "#ffffff");
          triggerMuzzleFlash(shooter.rig, WEAPONS[shooter.weaponId]?.color ?? "#ffffff");
          const dist = origin.distanceTo(this.camera.position);
          getAudio().play((WEAPONS[shooter.weaponId]?.sound ?? "rifle") as never, Math.max(0.08, 0.7 * (1 - Math.min(1, dist / 70))));
        }
        break;
      }
      case "damage": {
        const victim = this.entities.get(ev.to);
        if (victim && victim.id !== this.selfId) {
          victim.hp = Math.max(0, victim.hp - ev.dmg);
          this.spawnImpact(victim.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), "#ff5d6c");
          this.showDamageNumber(victim.pos.clone().add(new THREE.Vector3(0, 1.9, 0)), ev.dmg, false);
        }
        break;
      }
      case "kill": {
        const killer = this.entities.get(ev.killer);
        const victim = this.entities.get(ev.victim);
        if (victim && victim.alive) {
          this.killEntity(victim, killer, "unknown", true);
        }
        break;
      }
      default:
        break;
    }
  }

  private async pollNet() {
    if (!this.online || this.netInFlight || this.disposed) return;
    this.netInFlight = true;
    try {
      const self = this.self;
      const body: Record<string, unknown> = {
        roomId: this.roomId,
        since: this.netSeq,
        events: this.netQueue.splice(0, this.netQueue.length),
      };
      if (self) {
        body.self = {
          x: Number(self.pos.x.toFixed(2)),
          y: Number(self.pos.y.toFixed(2)),
          z: Number(self.pos.z.toFixed(2)),
          yaw: Number(self.yaw.toFixed(3)),
          pitch: Number(this.pitch.toFixed(3)),
          anim: self.alive ? "run" : "dead",
          firing: self.lastFireAt > this.elapsed - 0.2,
          hp: self.hp,
          alive: self.alive,
        };
      }
      const res = await fetch("/api/lobby/state", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${this.token}` },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (json?.ok && json.room && !this.disposed) this.syncFromRoom(json.room as NetRoomState);
    } catch {
      /* ignore transient network failures */
    } finally {
      this.netInFlight = false;
    }
  }

  private queueNet(ev: NetEvent) {
    if (!this.online) return;
    this.netQueue.push(ev);
    if (this.netQueue.length > 24) this.netQueue.splice(0, this.netQueue.length - 24);
  }

  // ------------------------------------------------------------------ input
  private onKeyDown = (ev: KeyboardEvent) => {
    if (ev.code === "Tab") ev.preventDefault();
    this.keys.add(ev.code);
    if (ev.code === "KeyR") this.startReload(this.self);
    if (ev.code === "Escape") this.cfg.onPauseRequest();
    if (ev.code === "KeyV") this.toggleCamera();
  };
  private onKeyUp = (ev: KeyboardEvent) => {
    this.keys.delete(ev.code);
  };
  private onMouseDown = (ev: MouseEvent) => {
    if (ev.button === 0) this.mouseDown = true;
  };
  private onMouseUp = (ev: MouseEvent) => {
    if (ev.button === 0) this.mouseDown = false;
  };
  private onMouseMove = (ev: MouseEvent) => {
    if (!this.canAim() || this.paused) return;
    const sens = 0.0022 * this.cfg.settings.mouseSensitivity;
    this.yaw -= ev.movementX * sens;
    this.pitch -= ev.movementY * sens * (this.cfg.settings.invertY ? -1 : 1);
    this.pitch = THREE.MathUtils.clamp(this.pitch, -1.15, 1.15);
  };
  private onPointerLockChange = () => {
    const locked = document.pointerLockElement === this.cfg.canvas;
    if (locked) this.fallbackAim = false;
    this.pointerLocked = locked || this.fallbackAim;
    if (!this.pointerLocked) {
      this.mouseDown = false;
      this.keys.clear();
    }
  };
  private onWheel = (ev: WheelEvent) => {
    if (!this.pointerLocked) return;
    ev.preventDefault();
  };
  private onResize = () => this.resize();
  private onContextMenu = (ev: Event) => ev.preventDefault();

  private bindEvents() {
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("mousemove", this.onMouseMove);
    window.addEventListener("mouseup", this.onMouseUp);
    window.addEventListener("resize", this.onResize);
    document.addEventListener("pointerlockchange", this.onPointerLockChange);
    this.cfg.canvas.addEventListener("mousedown", this.onMouseDown);
    this.cfg.canvas.addEventListener("wheel", this.onWheel, { passive: false });
    this.cfg.canvas.addEventListener("contextmenu", this.onContextMenu);
  }

  requestPointerLock() {
    getAudio().resume();
    const el = this.cfg.canvas;
    if (document.pointerLockElement === el) return;
    try {
      const result = el.requestPointerLock?.() as unknown;
      if (result && typeof (result as Promise<void>).then === "function") {
        (result as Promise<void>).catch(() => {
          // Sandboxed iframes can block pointer lock: fall back to raw mouse deltas.
          this.fallbackAim = true;
          this.pointerLocked = true;
        });
      }
    } catch {
      this.fallbackAim = true;
      this.pointerLocked = true;
    }
  }

  private canAim() {
    return this.pointerLocked || this.fallbackAim;
  }

  toggleCamera() {
    this.cfg.settings.thirdPerson = !this.cfg.settings.thirdPerson;
    if (this.self) this.self.rig.root.visible = this.cfg.settings.thirdPerson;
    this.cfg.onNotify(this.cfg.settings.thirdPerson ? "Third person camera" : "First person camera", "info");
  }

  setPaused(paused: boolean) {
    this.paused = paused;
    if (paused && document.pointerLockElement === this.cfg.canvas) document.exitPointerLock();
  }

  resize() {
    const parent = this.cfg.canvas.parentElement;
    const w = parent?.clientWidth || window.innerWidth;
    const h = parent?.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  // ------------------------------------------------------------------ combat
  private lastFireAtSet(e: Entity) {
    e.lastFireAt = this.elapsed;
  }

  private tryFire(e: Entity, dt: number) {
    if (!e.alive || this.matchOver || !this.started) return;
    const w = WEAPONS[e.weaponId];
    const now = this.elapsed;
    if (now - e.lastFireAt < 1 / w.fireRate) return;
    if (now < e.reloadEnd) return;
    if (e.ammo <= 0) {
      if (e.isLocal) {
        getAudio().play("empty", 0.6);
        this.startReload(e);
      } else {
        this.startReload(e);
      }
      return;
    }
    e.lastFireAt = now;
    e.ammo -= 1;

    const origin = new THREE.Vector3();
    const dir = new THREE.Vector3();
    if (e.isLocal) {
      this.camera.getWorldPosition(origin);
      this.camera.getWorldDirection(dir);
      // start the pellet trail slightly in front of the camera
      origin.add(dir.clone().multiplyScalar(1.0));
    } else {
      origin.copy(e.pos).add(new THREE.Vector3(0, 1.35 * (e.height / 1.85), 0));
      const cp = Math.cos(e.pitch);
      dir.set(Math.sin(e.yaw) * cp, Math.sin(e.pitch), Math.cos(e.yaw) * cp).normalize();
    }

    triggerMuzzleFlash(e.rig, w.color);
    getAudio().play(w.sound, e.isLocal ? 0.85 : 0.55);

    if (e.isLocal) {
      // recoil kick on the view
      this.pitch = THREE.MathUtils.clamp(this.pitch + w.recoil, -1.15, 1.15);
      this.yaw += (Math.random() - 0.5) * w.recoil * 0.7;
      this.cfg.onHud({ ...this.buildHud(), ammo: e.ammo });
    }

    let hitPoint: THREE.Vector3 | null = null;
    for (let p = 0; p < w.pellets; p += 1) {
      const spread = w.spread;
      const jitter = new THREE.Vector3(
        (Math.random() - 0.5) * 2 * spread,
        (Math.random() - 0.5) * 2 * spread,
        (Math.random() - 0.5) * 2 * spread,
      );
      const pelletDir = dir.clone().add(jitter).normalize();
      const ray = new THREE.Ray(origin.clone(), pelletDir);
      const hit = this.hitscan(ray, w.range, e);
      const end = hit ? hit.point : origin.clone().add(pelletDir.clone().multiplyScalar(w.range));
      this.spawnTracer(origin.clone(), end, w.color);
      if (hit) {
        hitPoint = hit.point;
        if (hit.entity) {
          const headshot = hit.headshot;
          const dmg = Math.round(w.damage * e.damageMul * (headshot ? 1.85 : 1) * (hit.entity.botPassive ? 1 : 1));
          this.damageEntity(hit.entity, dmg, e, w.id, headshot);
          this.spawnImpact(hit.point, "#ff6b7a");
        } else {
          this.spawnImpact(hit.point, w.color);
        }
      }
    }

    if (e.isLocal) {
      getAudio().play("hit", 0.35);
      if (this.online) {
        this.queueNet({
          t: "shot",
          from: this.selfId,
          origin: [origin.x, origin.y, origin.z],
          dir: [dir.x, dir.y, dir.z],
          weapon: w.id,
          hit: hitPoint ? [hitPoint.x, hitPoint.y, hitPoint.z] : null,
        });
      }
    }

    if (e.ammo <= 0) this.startReload(e);
  }

  private hitscan(ray: THREE.Ray, range: number, shooter: Entity) {
    let bestT = range;
    let bestEntity: Entity | null = null;
    let bestHead = false;
    let bestPoint: THREE.Vector3 | null = null;

    // world occlusion first
    let worldT = range;
    for (const c of this.colliders) {
      const box = new THREE.Box3(c.min, c.max);
      const hit = ray.intersectBox(box, TMP_V1);
      if (hit) {
        const t = ray.origin.distanceTo(hit);
        if (t < worldT) worldT = t;
      }
    }

    for (const e of this.entities.values()) {
      if (e === shooter || !e.alive || e === this.self && shooter.isLocal) continue;
      if (this.mode === "tdm" && e.team === shooter.team) continue;
      if (this.mode === "practice" && e.isBot && shooter.isLocal === false) continue;
      if (this.mode === "survival" && shooter.isBot && e.isBot) continue;
      const bottom = TMP_V2.set(e.pos.x, e.pos.y + 0.3, e.pos.z);
      const top = TMP_V3.set(e.pos.x, e.pos.y + e.height, e.pos.z);
      const segPoint = new THREE.Vector3();
      const rayPoint = new THREE.Vector3();
      const d2 = ray.distanceSqToSegment(bottom, top, rayPoint, segPoint);
      const radius = e.radius + 0.12;
      if (d2 > radius * radius) continue;
      const t = ray.origin.distanceTo(rayPoint);
      if (t < bestT && t < worldT && t > 0.2) {
        bestT = t;
        bestEntity = e;
        bestPoint = rayPoint.clone();
        bestHead = segPoint.y > e.pos.y + e.height * 0.78;
      }
    }

    if (bestEntity && bestPoint) {
      return { entity: bestEntity, point: bestPoint, headshot: bestHead };
    }
    // nothing hit: report world impact if closer than range
    if (worldT < range) {
      const pt = ray.at(worldT, new THREE.Vector3());
      return { entity: null, point: pt, headshot: false };
    }
    return null;
  }

  private damageEntity(target: Entity, dmg: number, attacker: Entity | null, weaponId: string, headshot = false) {
    if (!target.alive) return;
    target.hp = Math.max(0, target.hp - dmg);
    const now = performance.now();

    if (target.isLocal) {
      this.flashDamage();
      if (now - target.lastHurtSound > 220) {
        getAudio().play("hurt", 0.7);
        target.lastHurtSound = now;
      }
    } else {
      this.spawnImpact(target.pos.clone().add(new THREE.Vector3(0, 1.1, 0)), "#ffd35f");
    }

    if (attacker?.isLocal) {
      getAudio().play("hitmarker", 0.8);
      this.showDamageNumber(target.pos.clone().add(new THREE.Vector3(0, target.height + 0.25, 0)), dmg, headshot);
      this.cfg.onHud(this.buildHud());
    }

    if (this.online && attacker?.isLocal && !target.isBot) {
      this.queueNet({ t: "damage", from: this.selfId, to: target.id, dmg });
    }

    if (target.hp <= 0) {
      this.killEntity(target, attacker, weaponId, false, headshot);
      if (this.online && attacker?.isLocal && !target.isBot) {
        this.queueNet({ t: "kill", killer: this.selfId, victim: target.id, weapon: weaponId });
      }
    }
  }

  private killEntity(victim: Entity, killer: Entity | null | undefined, _weapon: string, remote = false, headshot = false) {
    if (!victim.alive && victim.respawnAt !== 0) return;
    victim.alive = false;
    victim.hp = 0;
    victim.deaths += 1;
    victim.streak = 0;
    victim.respawnAt = this.elapsed + 3.2;
    getAudio().play("death", victim.isLocal ? 0.8 : 0.5);

    if (victim.isLocal) {
      this.mouseDown = false;
      this.spawnImpact(victim.pos.clone().add(new THREE.Vector3(0, 1, 0)), "#ff5d6c");
    }
    if (killer && killer.id !== victim.id) {
      killer.kills += 1;
      killer.streak += 1;
      killer.bestStreak = Math.max(killer.bestStreak, killer.streak);
      killer.score += 100 + (headshot ? 25 : 0);
      if (this.mode === "tdm" && !this.online) {
        this.teamScores[killer.team] += 1;
      } else if (this.mode === "survival") {
        killer.score += 50;
      }
    }

    this.cfg.onKill({
      id: this.killFeedId++,
      killer: killer ? killer.name : "Arena",
      victim: victim.name,
      killerTeam: killer?.team ?? 0,
      victimTeam: victim.team,
      headshot,
      self: Boolean(killer?.isLocal || victim.isLocal),
    });

    if (killer?.isLocal) {
      getAudio().play("kill", 0.85);
      if (killer.streak > 0 && killer.streak % 3 === 0) {
        this.cfg.onNotify(`${killer.streak} kill streak!`, "good");
      }
    }

    if (!this.online) this.checkScoreLimit();
    if (remote) victim.respawnAt = this.elapsed + 3.2;
  }

  private startReload(e: Entity) {
    const w = WEAPONS[e.weaponId];
    if (this.elapsed < e.reloadEnd) return;
    if (e.ammo >= w.magSize) return;
    e.reloadStart = this.elapsed;
    e.reloadEnd = this.elapsed + w.reloadTime;
    getAudio().play("reload", e.isLocal ? 0.7 : 0.35);
    if (e.isLocal) this.cfg.onHud(this.buildHud());
  }

  private checkScoreLimit() {
    if (this.matchOver || !this.started) return;
    if (this.mode === "tdm") {
      if (this.teamScores[0] >= this.scoreLimit || this.teamScores[1] >= this.scoreLimit) {
        this.finishMatch(this.teamScores[0] >= this.teamScores[1] ? 0 : 1, undefined);
      }
    } else if (this.mode === "ffa") {
      for (const e of this.entities.values()) {
        if (e.kills >= this.scoreLimit) {
          this.finishMatch(undefined, e.id);
          break;
        }
      }
    }
  }

  private finishMatch(winnerTeam?: number, winnerId?: number) {
    if (this.matchOver) return;
    this.matchOver = true;
    this.mouseDown = false;
    const board = [...this.entities.values()]
      .map((e) => ({
        playerId: e.isBot ? undefined : e.id,
        name: e.name,
        team: e.team,
        kills: e.kills,
        deaths: e.deaths,
        score: e.score,
        won: false,
        self: e.isLocal,
        isBot: e.isBot,
      }))
      .sort((a, b) => b.kills - a.kills || b.score - a.score);

    const selfWon = this.didWin(this.self, winnerTeam, winnerId);
    for (const row of board) {
      const e = [...this.entities.values()].find((ent) => ent.name === row.name);
      row.won = e ? this.didWin(e, winnerTeam, winnerId) : false;
    }

    this.cfg.onFinish({
      mode: this.mode,
      mapId: this.cfg.mapId,
      kills: this.self.kills,
      deaths: this.self.deaths,
      score: this.self.score,
      won: selfWon,
      duration: this.elapsed,
      bestStreak: this.self.bestStreak,
      winnerTeam,
      winnerId,
      board,
    });
  }

  private didWin(e: Entity, winnerTeam?: number, winnerId?: number) {
    if (winnerId !== undefined) return e.id === winnerId;
    if (winnerTeam !== undefined) return e.team === winnerTeam;
    return false;
  }

  // ------------------------------------------------------------------ fx
  private spawnTracer(from: THREE.Vector3, to: THREE.Vector3, color: string) {
    const tracer = this.tracers.find((t) => t.life <= 0);
    if (!tracer) return;
    const pos = tracer.line.geometry.getAttribute("position") as THREE.BufferAttribute;
    pos.setXYZ(0, from.x, from.y, from.z);
    pos.setXYZ(1, to.x, to.y, to.z);
    pos.needsUpdate = true;
    tracer.mat.color.set(color);
    tracer.mat.opacity = 0.85;
    tracer.line.visible = true;
    tracer.life = 0.09;
    tracer.line.geometry.computeBoundingSphere();
  }

  private spawnImpact(point: THREE.Vector3, color: string) {
    const count = this.cfg.settings.graphics === "low" ? 3 : this.cfg.settings.graphics === "medium" ? 5 : 8;
    for (let i = 0; i < count; i += 1) {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: impactTexture(),
          color: new THREE.Color(color),
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      sprite.position.copy(point);
      sprite.scale.setScalar(0.28 + Math.random() * 0.25);
      this.fxGroup.add(sprite);
      this.particles.push({
        sprite,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 3.4,
          Math.random() * 2.6 + 0.4,
          (Math.random() - 0.5) * 3.4,
        ),
        life: 0.45,
        maxLife: 0.45,
        grav: 7,
      });
    }
    const flash = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture(),
        color: new THREE.Color(color),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    flash.position.copy(point);
    flash.scale.setScalar(1.1);
    this.fxGroup.add(flash);
    this.particles.push({ sprite: flash, vel: new THREE.Vector3(), life: 0.12, maxLife: 0.12, grav: 0 });
  }

  private showDamageNumber(point: THREE.Vector3, dmg: number, crit: boolean) {
    if (this.cfg.settings.graphics === "low" && this.damageNumbers.length > 6) return;
    let slot = this.damageNumbers.find((d) => d.life <= 0);
    if (!slot) {
      if (this.damageNumbers.length >= 14) return;
      const el = document.createElement("div");
      el.className = "dmg-number";
      this.cfg.fxLayer.appendChild(el);
      slot = { el, pos: point.clone(), life: 0 };
      this.damageNumbers.push(slot);
    }
    slot.pos.copy(point);
    slot.life = 0.9;
    slot.el.textContent = String(dmg);
    slot.el.style.color = crit ? "#ffd35f" : "#ffffff";
    slot.el.style.fontSize = crit ? "22px" : "17px";
    slot.el.style.opacity = "1";
  }

  private flashDamage() {
    const el = document.createElement("div");
    el.className = "damage-vignette";
    this.cfg.fxLayer.appendChild(el);
    window.setTimeout(() => el.remove(), 380);
  }

  // ------------------------------------------------------------------ physics
  private moveEntity(e: Entity, wishX: number, wishZ: number, jump: boolean, dt: number, sprint: boolean): number {
    const accel = e.grounded ? 62 : 22;
    const maxSpeed = e.speed * (sprint ? 1.32 : 1);
    const targetVX = wishX * maxSpeed;
    const targetVZ = wishZ * maxSpeed;

    e.vel.x = THREE.MathUtils.lerp(e.vel.x, targetVX, Math.min(1, dt * (accel / maxSpeed)));
    e.vel.z = THREE.MathUtils.lerp(e.vel.z, targetVZ, Math.min(1, dt * (accel / maxSpeed)));

    if (jump && e.grounded) {
      e.vel.y = 7.1;
      e.grounded = false;
      if (e.isLocal) getAudio().play("jump", 0.5);
    }
    e.vel.y -= 22 * dt;
    if (e.vel.y < -40) e.vel.y = -40;

    e.pos.x += e.vel.x * dt;
    e.pos.y += e.vel.y * dt;
    e.pos.z += e.vel.z * dt;

    // world bounds
    const lim = this.arena.half - e.radius - 0.1;
    e.pos.x = THREE.MathUtils.clamp(e.pos.x, -lim, lim);
    e.pos.z = THREE.MathUtils.clamp(e.pos.z, -lim, lim);

    let grounded = false;
    let snapY: number | null = null;
    const r = e.radius;
    const feet = e.pos.y;
    const headY = feet + e.height;

    for (const c of this.colliders) {
      if (e.pos.x + r < c.min.x || e.pos.x - r > c.max.x) continue;
      if (e.pos.z + r < c.min.z || e.pos.z - r > c.max.z) continue;
      if (headY <= c.min.y + 0.002) continue;
      const dy = c.max.y - feet;
      if (e.vel.y <= 0.02 && dy <= 0.36 && dy > -0.001) {
        snapY = snapY === null ? c.max.y : Math.max(snapY, c.max.y);
        grounded = true;
        continue;
      }
      if (feet >= c.max.y) continue;
      // ceiling bonk
      if (e.vel.y > 0 && feet < c.min.y && headY > c.min.y) {
        e.vel.y = 0;
        e.pos.y = c.min.y - e.height;
        continue;
      }
      const dxMin = e.pos.x + r - c.min.x;
      const dxMax = c.max.x - (e.pos.x - r);
      const dzMin = e.pos.z + r - c.min.z;
      const dzMax = c.max.z - (e.pos.z - r);
      const pen = Math.min(dxMin, dxMax, dzMin, dzMax);
      if (pen <= 0) continue;
      if (pen === dxMin) {
        e.pos.x -= dxMin;
        e.vel.x = Math.min(0, e.vel.x);
      } else if (pen === dxMax) {
        e.pos.x += dxMax;
        e.vel.x = Math.max(0, e.vel.x);
      } else if (pen === dzMin) {
        e.pos.z -= dzMin;
        e.vel.z = Math.min(0, e.vel.z);
      } else {
        e.pos.z += dzMax;
        e.vel.z = Math.max(0, e.vel.z);
      }
    }

    if (snapY !== null) {
      e.pos.y = snapY;
      e.vel.y = 0;
    }
    if (e.pos.y <= 0) {
      if (!e.grounded && e.vel.y < -6) {
        if (e.isLocal) getAudio().play("land", Math.min(0.7, Math.abs(e.vel.y) / 22));
      }
      e.pos.y = 0;
      e.vel.y = 0;
      grounded = true;
    }
    e.grounded = grounded;
    if (e.pos.y > this.arena.ceiling) {
      e.pos.y = this.arena.ceiling;
      e.vel.y = Math.min(0, e.vel.y);
    }

    // footstep audio for local player
    const horizSpeed = Math.hypot(e.vel.x, e.vel.z);
    if (e.isLocal && grounded) {
      e.stepPhase += horizSpeed * dt * 1.05;
      if (e.stepPhase > 1) {
        e.stepPhase = 0;
        getAudio().play("step", 0.28 + Math.min(0.3, horizSpeed / 22));
      }
    }
    return horizSpeed;
  }

  private lineOfSight(from: THREE.Vector3, to: THREE.Vector3) {
    const dir = TMP_V1.copy(to).sub(from);
    const dist = dir.length();
    if (dist < 0.001) return true;
    dir.divideScalar(dist);
    const ray = new THREE.Ray(from.clone(), dir.clone());
    for (const c of this.colliders) {
      const box = new THREE.Box3(c.min, c.max);
      const hit = ray.intersectBox(box, TMP_V2);
      if (hit) {
        const t = from.distanceTo(hit);
        if (t < dist - 0.4) return false;
      }
    }
    return true;
  }

  // ------------------------------------------------------------------ bots
  private updateBot(e: Entity, dt: number) {
    if (!e.alive) return;
    const now = this.elapsed;
    let target: Entity | null = null;

    if (now >= e.botNextThink) {
      e.botNextThink = now + 0.22 + Math.random() * 0.15;
      let bestDist = Infinity;
      for (const other of this.entities.values()) {
        if (other === e || !other.alive) continue;
        if (this.mode === "tdm" && other.team === e.team) continue;
        if (this.mode === "ffa" && other.id === e.id) continue;
        const d = e.pos.distanceTo(other.pos);
        if (d > 55) continue;
        const eye = TMP_V1.set(e.pos.x, e.pos.y + e.height * 0.85, e.pos.z).clone();
        const to = TMP_V2.set(other.pos.x, other.pos.y + other.height * 0.7, other.pos.z).clone();
        if (!this.lineOfSight(eye, to)) continue;
        if (d < bestDist) {
          bestDist = d;
          target = other;
        }
      }
      e.botTarget = target ? target.id : null;
      if (!target) {
        // wander toward a random spawn if no target
        if (!e.botGoal || e.pos.distanceTo(e.botGoal) < 3) {
          const s = this.arena.spawns[Math.floor(Math.random() * this.arena.spawns.length)];
          e.botGoal = new THREE.Vector3(s.x, s.y, s.z);
        }
      }
    }

    const tgt = e.botTarget !== null ? this.entities.get(e.botTarget) : null;
    let wishX = 0;
    let wishZ = 0;
    let jump = false;

    if (tgt && tgt.alive) {
      const to = TMP_V1.copy(tgt.pos).sub(e.pos);
      const dist = Math.hypot(to.x, to.z) || 1;
      const nx = to.x / dist;
      const nz = to.z / dist;

      // aim
      const eyeY = e.pos.y + e.height * 0.85;
      const targetY = tgt.pos.y + tgt.height * 0.62;
      const desiredYaw = Math.atan2(tgt.pos.x - e.pos.x, tgt.pos.z - e.pos.z);
      const desiredPitch = Math.atan2(targetY - eyeY, dist);
      const aimJitter = (1 - e.botSkill) * 0.13 * Math.sin(now * 4.2 + e.id);
      e.yaw = this.angleLerp(e.yaw, desiredYaw + aimJitter, Math.min(1, dt * (4 + e.botSkill * 9)));
      e.pitch = THREE.MathUtils.lerp(e.pitch, desiredPitch, Math.min(1, dt * (4 + e.botSkill * 7)));

      const w = WEAPONS[e.weaponId];
      const ideal = w.range > 60 ? 22 : w.range > 40 ? 14 : 8;
      if (dist > ideal * 1.25) {
        wishX = nx;
        wishZ = nz;
      } else if (dist < ideal * 0.55) {
        wishX = -nx;
        wishZ = -nz;
      } else {
        if (now > e.botStrafeUntil) {
          e.botStrafe = Math.random() > 0.5 ? 1 : -1;
          e.botStrafeUntil = now + 0.7 + Math.random() * 0.8;
        }
        wishX = -nz * e.botStrafe;
        wishZ = nx * e.botStrafe;
      }
      if (w.range < 40 && dist > 12 && e.grounded && Math.random() < 0.02) jump = true;

      // fire when roughly aimed
      const aimError = Math.abs(this.angleDiff(desiredYaw, e.yaw));
      if (!e.botPassive && aimError < 0.22 && dist < w.range * 0.92) {
        if (w.kind === "semi" && e.botSkill < 0.5 && Math.random() < 0.4) {
          // pause between shots for weak bots
        } else {
          this.tryFire(e, dt);
        }
      }
    } else if (e.botGoal) {
      const to = TMP_V1.copy(e.botGoal).sub(e.pos);
      const d = Math.hypot(to.x, to.z) || 1;
      wishX = to.x / d;
      wishZ = to.z / d;
      e.yaw = this.angleLerp(e.yaw, Math.atan2(to.x, to.z), Math.min(1, dt * 5));
      e.pitch = THREE.MathUtils.lerp(e.pitch, 0, Math.min(1, dt * 5));
    }

    // stuck handling
    if (now < e.botStuckUntil) {
      const side = e.botStrafe;
      const swap = wishX;
      wishX = wishZ * side * 1.4;
      wishZ = -swap * side * 1.4;
    }
    const moved = this.moveEntity(e, wishX, wishZ, jump, dt, false);
    if (Math.abs(moved - Math.hypot(wishX, wishZ) * e.speed) > 3 && e.grounded && now > e.botStuckUntil) {
      e.botStuckUntil = now + 0.55;
      e.botStrafe = -e.botStrafe;
    }

    e.rig.root.position.copy(e.pos);
    e.rig.root.rotation.y = e.yaw;
    animateRig(e.rig, dt, {
      time: now + e.id,
      speed: Math.hypot(e.vel.x, e.vel.z),
      grounded: e.grounded,
      firing: now - e.lastFireAt,
      reload: now < e.reloadEnd ? (now - e.reloadStart) / Math.max(0.01, e.reloadEnd - e.reloadStart) : 0,
      dead: !e.alive,
      pitch: e.pitch,
    });
    decayMuzzleFlash(e.rig, dt);
  }

  private angleLerp(a: number, b: number, t: number) {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * t;
  }
  private angleDiff(a: number, b: number) {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return diff;
  }

  // ------------------------------------------------------------------ loop
  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const rawDt = Math.min(0.06, this.clock.getDelta());
    const now = performance.now();
    const frameMs = now - this.lastFrame;
    this.lastFrame = now;
    this.fpsAvg = this.fpsAvg * 0.92 + (1000 / Math.max(1, frameMs)) * 0.08;

    if (this.paused) {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    const dt = rawDt;
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
  };

  private update(dt: number) {
    const now = this.elapsed;

    // match start countdown
    if (!this.started) {
      if (this.online) {
        this.countdown = this.netState?.countdown ?? 0;
        if (this.netState?.status === "playing") {
          this.started = true;
          getAudio().startMusic("combat");
        }
      } else {
        const before = Math.ceil(this.countdown);
        this.countdown -= dt;
        const after = Math.ceil(this.countdown);
        if (after !== before && after > 0) getAudio().play("countdown", 0.5);
        if (this.countdown <= 0) {
          this.started = true;
          getAudio().play("uiConfirm", 0.6);
          getAudio().startMusic("combat");
        }
      }
    }

    if (this.started && !this.matchOver) {
      this.elapsed += dt;
      if (this.mode !== "survival" && this.mode !== "practice") {
        this.timeLeft = Math.max(0, this.timeLeft - dt);
        if (this.timeLeft <= 0 && !this.online) {
          if (this.mode === "tdm") {
            this.finishMatch(this.teamScores[0] >= this.teamScores[1] ? 0 : 1, undefined);
          } else {
            let best: Entity | null = null;
            for (const e of this.entities.values()) if (!best || e.kills > best.kills) best = e;
            this.finishMatch(undefined, best?.id);
          }
        }
      } else if (this.mode === "survival") {
        this.updateSurvival(dt);
      }
    }

    // ---- local player ----
    const self = this.self;
    if (self) {
      if (!self.alive) {
        if (this.started && !this.matchOver) {
          if (this.elapsed >= self.respawnAt) this.respawn(self);
        }
      } else {
        const forward = (this.keys.has("KeyW") ? 1 : 0) - (this.keys.has("KeyS") ? 1 : 0);
        const strafe = (this.keys.has("KeyD") ? 1 : 0) - (this.keys.has("KeyA") ? 1 : 0);
        const sinY = Math.sin(this.yaw);
        const cosY = Math.cos(this.yaw);
        let wishX = -sinY * forward + cosY * strafe;
        let wishZ = -cosY * forward - sinY * strafe;
        const len = Math.hypot(wishX, wishZ);
        if (len > 1) {
          wishX /= len;
          wishZ /= len;
        }
        const sprint = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight");
        const jump = this.keys.has("Space");
        this.moveEntity(self, wishX, wishZ, jump, dt, sprint);
        self.yaw = this.yaw;

        // reload completion
        if (self.reloadEnd > 0 && this.elapsed >= self.reloadEnd) {
          self.reloadEnd = 0;
          self.ammo = WEAPONS[self.weaponId].magSize;
        }

        if (this.mouseDown && this.started && !this.matchOver && this.canAim()) {
          const w = WEAPONS[self.weaponId];
          if (w.kind === "auto" || this.elapsed - self.lastFireAt > 0.16) {
            this.tryFire(self, dt);
          }
        }

        self.rig.root.position.copy(self.pos);
        self.rig.root.rotation.y = self.yaw;
        const reloadProgress = now < self.reloadEnd ? (now - self.reloadStart) / Math.max(0.01, self.reloadEnd - self.reloadStart) : 0;
        animateRig(self.rig, dt, {
          time: now,
          speed: Math.hypot(self.vel.x, self.vel.z),
          grounded: self.grounded,
          firing: now - self.lastFireAt,
          reload: reloadProgress,
          dead: false,
          pitch: this.pitch,
          sprint,
        });
        decayMuzzleFlash(self.rig, dt);
        self.rig.root.visible = this.cfg.settings.thirdPerson;
      }
    }

    // ---- other entities ----
    for (const e of this.entities.values()) {
      if (e.reloadEnd > 0 && this.elapsed >= e.reloadEnd) {
        e.reloadEnd = 0;
        e.ammo = WEAPONS[e.weaponId].magSize;
      }
      if (e.isLocal) continue;
      if (e.isBot) {
        if (e.alive) this.updateBot(e, dt);
        else {
          e.rig.root.position.copy(e.pos);
          animateRig(e.rig, dt, {
            time: now,
            speed: 0,
            grounded: true,
            firing: 99,
            reload: 0,
            dead: true,
            pitch: 0,
          });
          if (this.elapsed >= e.respawnAt && !this.matchOver && this.mode !== "survival") {
            this.respawn(e);
          }
        }
      } else {
        // remote player interpolation
        const lerp = Math.min(1, dt * 12);
        e.pos.lerp(e.netPos, lerp);
        e.yaw = this.angleLerp(e.yaw, e.netYaw, lerp);
        e.pitch = THREE.MathUtils.lerp(e.pitch, e.netPitch, lerp);
        e.rig.root.position.copy(e.pos);
        e.rig.root.rotation.y = e.yaw;
        if (e.alive) {
          animateRig(e.rig, dt, {
            time: now + e.id,
            speed: Math.min(8, e.pos.distanceTo(e.netPos) * 12),
            grounded: true,
            firing: e.netFiring ? 0 : 99,
            reload: 0,
            dead: false,
            pitch: e.pitch,
          });
        } else {
          animateRig(e.rig, dt, { time: now, speed: 0, grounded: true, firing: 99, reload: 0, dead: true, pitch: 0 });
        }
        decayMuzzleFlash(e.rig, dt);
      }

      // health bar visibility & width
      const barGroup = (e as Entity & { barGroup: THREE.Group }).barGroup;
      if (barGroup) {
        const show = !e.isLocal && e.alive && e.hp < e.maxHp;
        barGroup.visible = show;
        if (show) {
          const frac = Math.max(0, e.hp / e.maxHp);
          e.hpFill.scale.x = 0.86 * frac;
          const mat = e.hpFill.material as THREE.SpriteMaterial;
          mat.color.setHSL(frac * 0.33, 0.85, 0.55);
        }
      }
      if (e.tag) {
        e.tag.visible =
          !e.isLocal &&
          e.alive &&
          (this.mode === "practice" ||
            this.mode === "ffa" ||
            this.mode === "survival" ||
            e.team !== this.self?.team);
      }
    }

    // arena animation
    this.arena.update(now, dt);

    // fx update
    for (const t of this.tracers) {
      if (t.life > 0) {
        t.life -= dt;
        t.mat.opacity = Math.max(0, t.life / 0.09) * 0.85;
        if (t.life <= 0) t.line.visible = false;
      }
    }
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.fxGroup.remove(p.sprite);
        (p.sprite.material as THREE.SpriteMaterial).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= p.grav * dt;
      p.sprite.position.addScaledVector(p.vel, dt);
      const fade = p.life / p.maxLife;
      (p.sprite.material as THREE.SpriteMaterial).opacity = fade;
      p.sprite.scale.setScalar(p.sprite.scale.x * (1 + dt * 0.6));
    }

    // damage numbers
    const w = this.cfg.canvas.clientWidth;
    const h = this.cfg.canvas.clientHeight;
    for (const d of this.damageNumbers) {
      if (d.life <= 0) {
        if (d.el.style.opacity !== "0") d.el.style.opacity = "0";
        continue;
      }
      d.life -= dt;
      d.pos.y += dt * 0.9;
      d.pos.x += (Math.random() - 0.5) * dt * 0.4;
      const p = TMP_V1.copy(d.pos).project(this.camera);
      const sx = (p.x * 0.5 + 0.5) * w;
      const sy = (-p.y * 0.5 + 0.5) * h;
      d.el.style.transform = `translate(-50%, -50%) translate(${sx}px, ${sy}px)`;
      d.el.style.opacity = String(Math.max(0, Math.min(1, d.life / 0.55)));
      d.el.style.visibility = p.z < 1 ? "visible" : "hidden";
    }

    this.updateCamera(dt);

    // netcode + hud
    if (this.online && now >= this.netNextSync) {
      this.netNextSync = now + 0.085;
      void this.pollNet();
    }
    const perf = performance.now();
    if (perf >= this.hudNext) {
      this.hudNext = perf + 90;
      this.cfg.onHud(this.buildHud());
    }
  }

  private updateSurvival(dt: number) {
    const bots = [...this.entities.values()].filter((e) => e.isBot);
    const aliveBots = bots.filter((b) => b.alive).length;
    const modeDef = getMode("survival");
    if (this.waveState === "active" && aliveBots === 0) {
      if (this.wave >= modeDef.scoreLimit) {
        this.finishMatch(0);
        return;
      }
      this.waveState = "break";
      this.waveBreakUntil = this.elapsed + 4;
      this.self.score += 250 * this.wave;
      this.cfg.onNotify(`Wave ${this.wave} cleared! +${250 * this.wave} score`, "good");
    } else if (this.waveState === "break" && this.elapsed >= this.waveBreakUntil) {
      this.startWave(this.wave + 1);
    }
  }

  private respawn(e: Entity) {
    const spawn = this.pickSpawn(e.team);
    e.pos.set(spawn.x, spawn.y + 0.2, spawn.z);
    e.vel.set(0, 0, 0);
    e.hp = e.maxHp;
    e.alive = true;
    e.ammo = WEAPONS[e.weaponId].magSize;
    e.reloadEnd = 0;
    e.respawnAt = 0;
    e.rig.deadAmount = 0;
    e.rig.root.visible = true;
    e.rig.root.position.copy(e.pos);
    if (e.isLocal) {
      this.yaw = spawn.yaw;
      this.pitch = 0;
      getAudio().play("respawn", 0.7);
      this.cfg.onNotify("Redeployed", "info");
      if (this.online) {
        this.queueNet({ t: "spawn", id: this.selfId, x: spawn.x, y: spawn.y, z: spawn.z });
      }
    }
  }

  private updateCamera(dt: number) {
    const self = this.self;
    if (!self) return;
    const thirdPerson = this.cfg.settings.thirdPerson;
    const headY = self.pos.y + self.height * 0.92;
    const eye = TMP_V1.set(self.pos.x, headY, self.pos.z);

    if (this.cfg.settings.thirdPerson) {
      const dist = 4.3;
      const cp = Math.cos(this.pitch);
      const dirX = Math.sin(this.yaw) * cp;
      const dirY = Math.sin(this.pitch);
      const dirZ = Math.cos(this.yaw) * cp;
      const desired = new THREE.Vector3(
        eye.x - dirX * dist,
        eye.y - dirY * dist + 0.55,
        eye.z - dirZ * dist,
      );
      // camera collision
      let maxDist = dist;
      const ray = new THREE.Ray(eye.clone(), desired.clone().sub(eye).normalize());
      const rayLen = desired.distanceTo(eye);
      for (const c of this.colliders) {
        const box = new THREE.Box3(c.min, c.max);
        const hit = ray.intersectBox(box, TMP_V2);
        if (hit) {
          const t = eye.distanceTo(hit);
          if (t < rayLen) maxDist = Math.min(maxDist, Math.max(0.9, t - 0.25));
        }
      }
      const finalDir = desired.clone().sub(eye).normalize();
      const pos = eye.clone().add(finalDir.multiplyScalar(maxDist));
      if (pos.y < 0.45) pos.y = 0.45;
      this.camera.position.lerp(pos, Math.min(1, dt * 18));
      const look = new THREE.Vector3(
        eye.x + dirX * 8,
        eye.y + dirY * 8 + 0.1,
        eye.z + dirZ * 8,
      );
      this.camera.lookAt(look);
    } else {
      this.camera.position.set(eye.x, headY, eye.z);
      const dirX = Math.sin(this.yaw) * Math.cos(this.pitch);
      const dirY = Math.sin(this.pitch);
      const dirZ = Math.cos(this.yaw) * Math.cos(this.pitch);
      this.camera.lookAt(eye.x + dirX * 10, headY + dirY * 10, eye.z + dirZ * 10);
    }
  }

  // ------------------------------------------------------------------ hud
  private buildHud(): HudState {
    const self = this.self;
    const w = self ? WEAPONS[self.weaponId] : WEAPONS.pulse_rifle;
    const board: HudPlayer[] = [...this.entities.values()]
      .map((e) => ({
        id: e.id,
        name: e.name,
        team: e.team,
        kills: e.kills,
        deaths: e.deaths,
        score: e.score,
        self: e.isLocal,
        isBot: e.isBot,
      }))
      .sort((a, b) => b.kills - a.kills || b.score - a.score);

    const radar: HudRadar[] = [...this.entities.values()].map((e) => ({
      x: e.pos.x,
      z: e.pos.z,
      team: e.team,
      self: e.isLocal,
      alive: e.alive,
      bot: e.isBot,
    }));

    return {
      hp: Math.round(self?.hp ?? 0),
      maxHp: Math.round(self?.maxHp ?? 100),
      ammo: self?.ammo ?? 0,
      magSize: w.magSize,
      reloading: self ? this.elapsed < self.reloadEnd : false,
      alive: self?.alive ?? false,
      respawnIn: self && !self.alive ? Math.max(0, self.respawnAt - this.elapsed) : 0,
      score: self?.score ?? 0,
      kills: self?.kills ?? 0,
      deaths: self?.deaths ?? 0,
      streak: self?.streak ?? 0,
      timeLeft: this.timeLeft,
      teamScores: [this.teamScores[0], this.teamScores[1]],
      scoreLimit: this.scoreLimit,
      wave: this.wave,
      botsLeft: [...this.entities.values()].filter((e) => e.isBot && e.alive).length,
      fps: Math.round(this.fpsAvg),
      weaponName: w.name,
      radar,
      board,
      countdown: Math.max(0, Math.ceil(this.countdown)),
      pointerLocked: this.pointerLocked,
      paused: this.paused,
      online: this.online,
      thirdPerson: this.cfg.settings.thirdPerson,
      matchOver: this.matchOver,
    };
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("mousemove", this.onMouseMove);
    window.removeEventListener("mouseup", this.onMouseUp);
    window.removeEventListener("resize", this.onResize);
    document.removeEventListener("pointerlockchange", this.onPointerLockChange);
    this.cfg.canvas.removeEventListener("mousedown", this.onMouseDown);
    this.cfg.canvas.removeEventListener("wheel", this.onWheel);
    this.cfg.canvas.removeEventListener("contextmenu", this.onContextMenu);
    if (document.pointerLockElement === this.cfg.canvas) document.exitPointerLock();

    for (const e of this.entities.values()) {
      disposeRig(e.rig);
      this.scene.remove(e.rig.root);
    }
    this.entities.clear();
    for (const d of this.damageNumbers) d.el.remove();
    this.damageNumbers = [];
    for (const p of this.particles) {
      (p.sprite.material as THREE.SpriteMaterial).dispose();
    }
    this.particles = [];
    for (const t of this.tracers) {
      t.line.geometry.dispose();
      t.mat.dispose();
    }
    this.arena.dispose();
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const m = (mesh as unknown as { material?: THREE.Material | THREE.Material[] }).material;
      if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
      else if (m) m.dispose();
    });
    this.renderer.dispose();
  }

  getRoomCode() {
    return this.roomCode;
  }

  getPlayerId() {
    return this.netPlayerId;
  }

  /** Expose the local player name for debugging / share codes. */
  getSelfName() {
    return this.self?.name ?? "";
  }
}
