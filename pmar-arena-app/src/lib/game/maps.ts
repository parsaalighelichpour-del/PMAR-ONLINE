import * as THREE from "three";
import type { GraphicsLevel, MapId } from "./types";
import { getMap } from "./types";
import {
  concreteTexture,
  crateTexture,
  gridTexture,
  hazardTexture,
  metalTexture,
  sandTexture,
} from "./textures";

export interface Collider {
  min: THREE.Vector3;
  max: THREE.Vector3;
}

export interface SpawnPoint {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface Arena {
  group: THREE.Group;
  colliders: Collider[];
  spawns: SpawnPoint[];
  half: number;
  ceiling: number;
  update: (t: number, dt: number) => void;
  dispose: () => void;
}

class Builder {
  group = new THREE.Group();
  colliders: Collider[] = [];
  animated: { obj: THREE.Object3D; fn: (t: number, obj: THREE.Object3D) => void }[] = [];
  disposables: { dispose: () => void }[] = [];

  materials = new Map<string, THREE.MeshStandardMaterial>();

  material(key: string, factory: () => THREE.MeshStandardMaterial) {
    const existing = this.materials.get(key);
    if (existing) return existing;
    const m = factory();
    this.materials.set(key, m);
    this.disposables.push(m);
    return m;
  }

  add(
    mesh: THREE.Mesh,
    x: number,
    y: number,
    z: number,
    opts: { collide?: boolean; shadow?: boolean; rotY?: number; rotX?: number; rotZ?: number } = {},
  ) {
    mesh.position.set(x, y, z);
    if (opts.rotY) mesh.rotation.y = opts.rotY;
    if (opts.rotX) mesh.rotation.x = opts.rotX;
    if (opts.rotZ) mesh.rotation.z = opts.rotZ;
    mesh.castShadow = opts.shadow !== false;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    if (opts.collide) {
      mesh.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(mesh);
      this.colliders.push({ min: box.min.clone(), max: box.max.clone() });
    }
    return mesh;
  }

  box(
    w: number,
    h: number,
    d: number,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
    opts: { collide?: boolean; rotY?: number; shadow?: boolean } = {},
  ) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    this.disposables.push(mesh.geometry);
    return this.add(mesh, x, y, z, opts);
  }
}

export function buildArena(mapId: MapId, quality: GraphicsLevel): Arena {
  const def = getMap(mapId);
  const b = new Builder();
  const half = def.size / 2;
  const high = quality === "high";

  // ---------------------------------------------------------------- materials
  const M = {
    concrete: (color: string, repeat = 4) =>
      b.material(`cc:${color}:${repeat}`, () =>
        new THREE.MeshStandardMaterial({ map: concreteTexture(color, repeat), roughness: 0.92, metalness: 0.05 }),
      ),
    metal: (base: string, accent = "#8d9aa8", repeat = 3) =>
      b.material(`mt:${base}:${accent}:${repeat}`, () =>
        new THREE.MeshStandardMaterial({
          map: metalTexture(base, accent, repeat),
          roughness: 0.5,
          metalness: 0.75,
        }),
      ),
    sand: (repeat = 12) =>
      b.material(`sd:${repeat}`, () =>
        new THREE.MeshStandardMaterial({ map: sandTexture(repeat), roughness: 0.98, metalness: 0 }),
      ),
    crate: (color: string) =>
      b.material(`cr:${color}`, () =>
        new THREE.MeshStandardMaterial({ map: crateTexture(color), roughness: 0.72, metalness: 0.3 }),
      ),
    glow: (color: string, intensity = 2.2) =>
      b.material(`gl:${color}:${intensity}`, () =>
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(color),
          emissive: new THREE.Color(color),
          emissiveIntensity: intensity,
          roughness: 0.3,
          metalness: 0.2,
        }),
      ),
    glass: (color: string, opacity = 0.24) =>
      b.material(`gs:${color}:${opacity}`, () =>
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(color),
          transparent: true,
          opacity,
          emissive: new THREE.Color(color),
          emissiveIntensity: 0.8,
          roughness: 0.1,
          metalness: 0.2,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      ),
    grid: (color: string, repeat: number) =>
      b.material(`gd:${color}:${repeat}`, () =>
        new THREE.MeshStandardMaterial({
          map: gridTexture(color, repeat),
          emissive: new THREE.Color(color),
          emissiveIntensity: 0.55,
          roughness: 0.35,
          metalness: 0.6,
        }),
      ),
    hazard: () =>
      b.material("hz", () =>
        new THREE.MeshStandardMaterial({ map: hazardTexture(2), roughness: 0.85, metalness: 0.2 }),
      ),
  };

  // ---------------------------------------------------------------- ground
  const isDesert = def.mode === "desert";
  const isSky = def.mode === "sky";
  const groundMat = isDesert
    ? M.sand(Math.round(def.size / 8))
    : isSky
      ? M.grid("#6d5cff", Math.round(def.size / 5))
      : M.grid("#3ea8c9", Math.round(def.size / 5));

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(def.size, def.size, 1, 1), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  b.group.add(ground);
  b.disposables.push(ground.geometry);

  // ---------------------------------------------------------------- outer walls
  const wallH = isSky ? 5.5 : 7;
  const wallMat = isDesert ? M.concrete("#b79a6d", 8) : isSky ? M.metal("#2a2544", "#8f86c9", 6) : M.concrete("#404954", 6);
  const t = 2;
  b.box(def.size + t, wallH, t, wallMat, 0, wallH / 2, -half - t / 2, { collide: true });
  b.box(def.size + t, wallH, t, wallMat, 0, wallH / 2, half + t / 2, { collide: true });
  b.box(t, wallH, def.size + t, wallMat, -half - t / 2, wallH / 2, 0, { collide: true });
  b.box(t, wallH, def.size + t, wallMat, half + t / 2, wallH / 2, 0, { collide: true });

  // decorative wall caps
  const capMat = isDesert ? M.metal("#6b5c3f") : isSky ? M.glow("#a78bfa", 1.4) : M.metal("#3b4653");
  b.box(def.size + t + 0.6, 0.35, 0.6, capMat, 0, wallH + 0.1, -half - t / 2);
  b.box(def.size + t + 0.6, 0.35, 0.6, capMat, 0, wallH + 0.1, half + t / 2);
  b.box(0.6, 0.35, def.size + t + 0.6, capMat, -half - t / 2, wallH + 0.1, 0);
  b.box(0.6, 0.35, def.size + t + 0.6, capMat, half + t / 2, wallH + 0.1, 0);

  // ---------------------------------------------------------------- helpers
  const stairs = (
    x: number,
    z: number,
    width: number,
    steps: number,
    stepH: number,
    stepD: number,
    material: THREE.Material,
    axis: "x" | "z",
    dir: 1 | -1,
    collide = true,
  ) => {
    for (let i = 0; i < steps; i += 1) {
      const h = stepH * (i + 1);
      const off = dir * (i + 0.5) * stepD;
      if (axis === "x") b.box(stepD, h, width, material, x + off, h / 2, z, { collide });
      else b.box(width, h, stepD, material, x, h / 2, z + off, { collide });
    }
  };

  const pillar = (x: number, z: number, h: number, radius: number, material: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.12, h, 12), material);
    b.disposables.push(mesh.geometry);
    b.add(mesh, x, h / 2, z, { collide: true });
    const box = new THREE.Box3().setFromObject(mesh);
    b.colliders.push({ min: box.min.clone(), max: box.max.clone() });
    return mesh;
  };

  const container = (x: number, z: number, rotY = 0, color = "#3d4b5c", stacked = false) => {
    const mat = M.crate(color);
    b.box(3.6, 2.6, 6.4, mat, x, 1.3, z, { collide: true, rotY });
    if (stacked) b.box(3.2, 2.2, 5.6, M.crate("#2f3a48"), x, 3.7, z, { collide: true, rotY });
    // trim
    b.box(3.75, 0.14, 6.55, M.glow(isSky ? "#a78bfa" : "#3ea8c9", 1.2), x, 2.5, z, { rotY, shadow: false });
  };

  const crate = (x: number, z: number, size = 1.5, y = 0, color = "#4a5766") => {
    b.box(size, size, size, M.crate(color), x, y + size / 2, z, { collide: true });
  };

  const barrel = (x: number, z: number, color = "#b45309") => {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 1.1, 12),
      b.material(`br:${color}`, () =>
        new THREE.MeshStandardMaterial({ color: color, roughness: 0.55, metalness: 0.7 }),
      ),
    );
    b.disposables.push(mesh.geometry);
    b.add(mesh, x, 0.55, z, { collide: true });
    const box = new THREE.Box3().setFromObject(mesh);
    b.colliders.push({ min: box.min.clone(), max: box.max.clone() });
    // rim glow
    b.box(0.9, 0.06, 0.9, M.glow("#ff8a3d", 1.3), x, 1.12, z, { shadow: false });
  };

  const lamp = (x: number, z: number, y: number, color: string, range = 16, intensity = 30) => {
    const fixture = b.box(0.35, 0.14, 1.4, M.glow(color, 2.6), x, y, z, { shadow: false });
    fixture.castShadow = false;
    b.colliders.push({
      min: new THREE.Vector3(x - 0.6, y - 0.4, z - 0.9),
      max: new THREE.Vector3(x + 0.6, y + 0.4, z + 0.9),
    });
    if (high) {
      const light = new THREE.PointLight(new THREE.Color(color), intensity, range, 2);
      light.position.set(x, y - 0.5, z);
      b.group.add(light);
    }
    return fixture;
  };

  // ---------------------------------------------------------------- per-map layout
  if (def.mode === "industrial") {
    const floorTrim = M.metal("#2b333d");
    // central raised platform + tower
    b.box(16, 1.2, 16, floorTrim, 0, 0.6, 0, { collide: true });
    b.box(16.4, 0.16, 16.4, M.hazard(), 0, 1.24, 0, { shadow: false });
    b.box(10, 0.6, 10, floorTrim, 0, 1.5, 0, { collide: true });
    pillar(0, 0, 9, 1.5, M.metal("#39434f"));
    b.box(11, 0.4, 11, M.metal("#39434f"), 0, 9.2, 0, { collide: true });
    lampsAt(0, 0, 8.6, "#5ff3ff");
    stairs(9.5, 0, 5.5, 4, 0.3, 0.8, floorTrim, "x", 1);
    stairs(-9.5, 0, 5.5, 4, 0.3, 0.8, floorTrim, "x", -1);
    stairs(0, 9.5, 5.5, 4, 0.3, 0.8, floorTrim, "z", 1);
    stairs(0, -9.5, 5.5, 4, 0.3, 0.8, floorTrim, "z", -1);

    // catwalk ring
    for (let i = 0; i < 4; i += 1) {
      const a = (i * Math.PI) / 2;
      const cx = Math.cos(a) * 20;
      const cz = Math.sin(a) * 20;
      b.box(14, 0.5, 4, M.metal("#39434f"), cx * 0.9, 4.2, cz * 0.9, { collide: true, rotY: -a });
      b.box(14, 1.0, 0.2, M.glow("#5ff3ff", 1.1), cx * 0.9, 4.9, cz * 0.9 + 2, { rotY: -a, shadow: false });
      stairs(cx * 1.55, cz * 1.55, 3, 13, 0.32, 0.7, floorTrim, "z", -1);
    }

    // cover
    container(-22, -18, 0.2, "#3d4b5c");
    container(22, -18, -0.3, "#46535f", true);
    container(-22, 18, 1.4, "#3d4b5c");
    container(22, 18, 0.6, "#2f3a48", true);
    container(-14, -26, 0, "#455263");
    container(14, 26, 0, "#455263");
    crate(-11, 12, 1.8);
    crate(-9.5, 12.6, 1.2, 1.8);
    crate(11, -12, 1.8);
    crate(12.6, -11.2, 1.4);
    crate(-16, 0, 2.2);
    crate(16, 0, 2.2);
    barrel(-6, 16);
    barrel(-4.5, 17);
    barrel(6, -16);
    barrel(20, 6);
    barrel(-20, -6);
    // corner structures
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        pillar(sx * 26, sz * 26, 7, 1.1, M.metal("#39434f"));
        lamp(sx * 26, sz * 26, 6.6, sz > 0 ? "#5ff3ff" : "#ff5d6c", 18);
      }
    }
    pillar(0, 27, 6, 0.9, M.metal("#39434f"));
    pillar(0, -27, 6, 0.9, M.metal("#39434f"));
    lamp(0, 27, 5.6, "#5ff3ff", 18);
    lamp(0, -27, 5.6, "#5ff3ff", 18);
    // pipes along walls
    for (let i = -2; i <= 2; i += 1) {
      const pipe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.28, def.size - 8, 8),
        M.metal("#4b5563"),
      );
      pipe.rotation.z = Math.PI / 2;
      b.disposables.push(pipe.geometry);
      b.add(pipe, 0, 5.2 + (i % 2) * 0.7, -half + 1.6, { shadow: false });
      const pipe2 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.28, def.size - 8, 8),
        M.metal("#4b5563"),
      );
      pipe2.rotation.z = Math.PI / 2;
      b.disposables.push(pipe2.geometry);
      b.add(pipe2, 0, 5.2 + (i % 2) * 0.7, half - 1.6, { shadow: false });
    }
  }

  if (def.mode === "desert") {
    const rockMat = M.concrete("#c2a271", 4);
    const wallMat2 = M.concrete("#cbb187", 5);
    // central fort
    b.box(20, 2.6, 20, wallMat2, 0, 1.3, 0, { collide: true });
    b.box(20, 1.2, 20, M.metal("#8a7a55"), 0, 3.1, 0, { collide: true });
    b.box(14, 2.0, 14, wallMat2, 0, 3.6, 0, { collide: true });
    pillar(0, 0, 12, 1.6, M.metal("#7a6c4b"));
    b.box(12.5, 0.5, 12.5, M.metal("#7a6c4b"), 0, 12.2, 0, { collide: true });
    b.box(11, 0.35, 11, M.glow("#ffb703", 1.2), 0, 12.7, 0, { shadow: false });
    stairs(12, 0, 6, 9, 0.42, 0.9, wallMat2, "x", 1);
    stairs(-12, 0, 6, 9, 0.42, 0.9, wallMat2, "x", -1);
    stairs(0, 12, 6, 9, 0.42, 0.9, wallMat2, "z", 1);
    stairs(0, -12, 6, 9, 0.42, 0.9, wallMat2, "z", -1);

    // rocks / mesas
    const rockGeo = new THREE.DodecahedronGeometry(1, 1);
    b.disposables.push(rockGeo);
    const rockSpots: [number, number, number][] = [
      [-28, -28, 5],
      [28, -28, 6],
      [-28, 28, 5.5],
      [28, 28, 6.5],
      [-32, 4, 4],
      [32, -6, 4.5],
      [4, 32, 4],
      [-6, -32, 5],
      [-18, 8, 3.4],
      [18, -8, 3.8],
    ];
    for (const [x, z, s] of rockSpots) {
      const rock = new THREE.Mesh(rockGeo, rockMat);
      rock.scale.set(s, s * 0.85, s * 0.9);
      b.add(rock, x, s * 0.55, z, { collide: true, rotY: Math.random() * 3 });
      b.colliders.push({
        min: new THREE.Vector3(x - s * 0.8, 0, z - s * 0.8),
        max: new THREE.Vector3(x + s * 0.8, s * 1.5, z + s * 0.8),
      });
    }

    // sandbag walls
    for (const [x, z, ry] of [
      [-14, -14, 0.4],
      [14, 14, -0.4],
      [-14, 14, 1.2],
      [14, -14, -1.2],
      [0, 22, 0],
      [0, -22, 0],
      [22, 0, Math.PI / 2],
      [-22, 0, Math.PI / 2],
    ] as [number, number, number][]) {
      b.box(6.5, 1.4, 1.2, M.crate("#7a6a45"), x, 0.7, z, { collide: true, rotY: ry });
      b.box(6.5, 0.5, 1.0, M.crate("#8d7a50"), x, 1.6, z, { collide: true, rotY: ry });
    }

    // watchtowers
    for (const sx of [-1, 1]) {
      const x = sx * 30;
      const z = sx * 26;
      pillar(x - 1.4, z - 1.4, 7, 0.35, M.metal("#6b5c3f"));
      pillar(x + 1.4, z - 1.4, 7, 0.35, M.metal("#6b5c3f"));
      pillar(x - 1.4, z + 1.4, 7, 0.35, M.metal("#6b5c3f"));
      pillar(x + 1.4, z + 1.4, 7, 0.35, M.metal("#6b5c3f"));
      b.box(4.2, 0.4, 4.2, M.metal("#6b5c3f"), x, 7.2, z, { collide: true });
      b.box(4.2, 1.0, 0.2, M.crate("#7a6a45"), x, 7.9, z + 2, { collide: true });
      stairs(x, z + 5.6, 2.6, 16, 0.45, 0.7, wallMat2, "z", -1);
      lamp(x, z, 8.4, "#ffb703", 20, 35);
    }

    barrel(-20, -18);
    barrel(-18.6, -19.2);
    barrel(20, 18);
    crate(-8, 24, 1.9, 0, "#8d7a50");
    crate(8, -24, 1.9, 0, "#8d7a50");
    // tents (cones)
    const tents: [number, number, string][] = [
      [-24, -14, "#c98a2e"],
      [24, 14, "#b45309"],
      [-24, 14, "#a16207"],
      [24, -14, "#c98a2e"],
    ];
    for (const [x, z, c] of tents) {
      const tent = new THREE.Mesh(
        new THREE.ConeGeometry(3.2, 3.6, 8),
        b.material(`tn:${c}`, () =>
          new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, metalness: 0.05 }),
        ),
      );
      b.disposables.push(tent.geometry);
      b.add(tent, x, 1.8, z, { collide: true });
      b.colliders.push({
        min: new THREE.Vector3(x - 2.4, 0, z - 2.4),
        max: new THREE.Vector3(x + 2.4, 3.6, z + 2.4),
      });
    }
  }

  if (def.mode === "sky") {
    const stoneMat = M.concrete("#3a3556", 5);
    const trim = M.metal("#413a63", "#b7a8ff", 4);
    // main platform
    b.box(30, 1.6, 30, stoneMat, 0, 0.8, 0, { collide: true });
    b.box(30.5, 0.3, 30.5, M.glow("#6d5cff", 1.6), 0, 1.65, 0, { shadow: false });
    // ring hub
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(6, 6.6, 2.4, 16), trim);
    b.disposables.push(hub.geometry);
    b.add(hub, 0, 1.2, 0, { collide: true });
    b.colliders.push({
      min: new THREE.Vector3(-6.2, 0, -6.2),
      max: new THREE.Vector3(6.2, 2.4, 6.2),
    });
    // central spire
    pillar(0, 0, 13, 1.2, trim);
    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.6, 0),
      M.glow("#a78bfa", 2.6),
    );
    b.disposables.push(crystal.geometry);
    b.add(crystal, 0, 14.6, 0, { shadow: false });
    b.animated.push({
      obj: crystal,
      fn: (time, obj) => {
        obj.rotation.y = time * 0.55;
        obj.rotation.x = time * 0.24;
        obj.position.y = 14.6 + Math.sin(time * 1.3) * 0.35;
      },
    });

    // bridges to 4 side platforms
    for (let i = 0; i < 4; i += 1) {
      const a = (i * Math.PI) / 2;
      const cx = Math.cos(a);
      const cz = Math.sin(a);
      b.box(6, 1.0, 12, trim, cx * 20, 0.5, cz * 20, { collide: true, rotY: -a });
      b.box(6.2, 0.24, 12, M.glow("#6d5cff", 1.4), cx * 20, 1.1, cz * 20, { rotY: -a, shadow: false });
      // side platform
      b.box(16, 1.4, 16, stoneMat, cx * 29, 1.4, cz * 29, { collide: true, rotY: -a });
      b.box(16.4, 0.24, 16.4, M.glow("#22d3ee", 1.3), cx * 29, 2.2, cz * 29, { rotY: -a, shadow: false });
      pillar(cx * 35, cz * 35, 8, 1, trim);
      lamp(cx * 35, cz * 35, 8.5, i % 2 === 0 ? "#a78bfa" : "#22d3ee", 22, 34);
    }

    // floating shards / energy pylons
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * Math.PI * 2 + 0.3;
      const r = 11 + (i % 3) * 2.4;
      const h = 5 + (i % 4) * 1.2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      b.box(2.4, h, 2.4, stoneMat, x, h / 2, z, { collide: true, rotY: a });
      b.box(2.6, 0.5, 2.6, M.glow("#a78bfa", 1.8), x, h + 0.2, z, { rotY: a, shadow: false });
      const shard = new THREE.Mesh(new THREE.TetrahedronGeometry(0.9, 0), M.glow("#22d3ee", 2));
      b.disposables.push(shard.geometry);
      const ox = x * 1.35;
      const oz = z * 1.35;
      b.add(shard, ox, h + 3, oz, { shadow: false });
      b.animated.push({
        obj: shard,
        fn: (time, obj) => {
          obj.rotation.y = time * (0.6 + i * 0.05);
          obj.position.y = h + 3 + Math.sin(time * 1.1 + i) * 0.6;
        },
      });
    }

    crate(-9, -9, 1.7, 1.6, "#4a4268");
    crate(9, 9, 1.7, 1.6, "#4a4268");
    crate(-9, 9, 1.5, 1.6, "#3f3859");
    crate(9, -9, 1.5, 1.6, "#3f3859");

    // energy barriers (visual only)
    const barrier = new THREE.Mesh(new THREE.PlaneGeometry(10, 3.4), M.glass("#6d5cff", 0.18));
    b.group.add(barrier);
    barrier.position.set(0, 2.4, -16);
    b.disposables.push(barrier.geometry);
    b.animated.push({
      obj: barrier,
      fn: (time, obj) => {
        const m = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial;
        m.emissiveIntensity = 0.6 + Math.sin(time * 2.4) * 0.35;
      },
    });
  }

  // ---------------------------------------------------------------- spawn points
  const spawns: SpawnPoint[] = [];
  const sr = half - 7;
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2;
    const r = sr * (0.55 + (i % 3) * 0.22);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const yaw = Math.atan2(-x, -z);
    spawns.push({ x, y: 0.1, z, yaw });
  }
  // a few elevated spawns for variety on the inner ring
  spawns.push({ x: 0, y: 1.5, z: -12, yaw: 0 });
  spawns.push({ x: 0, y: 1.5, z: 12, yaw: Math.PI });
  spawns.push({ x: -12, y: 1.5, z: 0, yaw: Math.PI / 2 });
  spawns.push({ x: 12, y: 1.5, z: 0, yaw: -Math.PI / 2 });

  function lampsAt(x: number, z: number, y: number, color: string) {
    for (let i = 0; i < 4; i += 1) {
      const a = (i * Math.PI) / 2;
      const lx = x + Math.cos(a) * 2.4;
      const lz = z + Math.sin(a) * 2.4;
      const f = b.box(0.3, 0.14, 1.2, M.glow(color, 2.4), lx, y, lz, { shadow: false, rotY: -a });
      f.castShadow = false;
    }
    if (high) {
      const light = new THREE.PointLight(new THREE.Color(color), 45, 34, 2);
      light.position.set(x, y - 1.2, z);
      b.group.add(light);
    }
  }

  const disposables = b.disposables;
  return {
    group: b.group,
    colliders: b.colliders,
    spawns,
    half,
    ceiling: 26,
    update: (time: number) => {
      for (const a of b.animated) a.fn(time, a.obj);
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
      b.group.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
      });
      b.colliders.length = 0;
    },
  };
}
