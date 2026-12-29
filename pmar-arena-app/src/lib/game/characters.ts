import * as THREE from "three";
import { getCharacter, WEAPONS, type Appearance, type CharacterDef } from "./types";
import { glowTexture } from "./textures";

export interface WeaponModel {
  group: THREE.Group;
  muzzle: THREE.Object3D;
}

export interface CharacterRig {
  root: THREE.Group;
  body: THREE.Group;
  hips: THREE.Group;
  chest: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  elbowL: THREE.Group;
  armR: THREE.Group;
  elbowR: THREE.Group;
  legL: THREE.Group;
  kneeL: THREE.Group;
  legR: THREE.Group;
  kneeR: THREE.Group;
  weaponMount: THREE.Group;
  weapon: WeaponModel;
  accentMat: THREE.MeshStandardMaterial;
  primaryMat: THREE.MeshStandardMaterial;
  eyeGlow: THREE.Mesh;
  height: number;
  phase: number;
  recoil: number;
  deadAmount: number;
}

function mat(color: string, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness: 0.55,
    metalness: 0.35,
    ...opts,
  });
}

function capsule(radius: number, length: number, material: THREE.Material, seg = 8) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 4, seg), material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function box(w: number, h: number, d: number, material: THREE.Material) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Detailed procedural weapon model, swapped per character loadout. */
export function buildWeapon(weaponId: string, accent: string): WeaponModel {
  const def = WEAPONS[weaponId] ?? WEAPONS.pulse_rifle;
  const group = new THREE.Group();
  const bodyMat = mat("#22262e", { roughness: 0.45, metalness: 0.75 });
  const gripMat = mat("#12141a", { roughness: 0.85, metalness: 0.1 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accent),
    emissive: new THREE.Color(accent),
    emissiveIntensity: 2.4,
    roughness: 0.3,
    metalness: 0.2,
  });

  const long =
    def.sound === "sniper" ? 1.5 : def.sound === "cannon" ? 1.2 : def.sound === "shotgun" ? 0.95 : 1.05;

  const receiver = box(0.09, 0.13, long, bodyMat);
  receiver.position.set(0, 0, -long * 0.4);
  group.add(receiver);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, long * 0.7, 10), bodyMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.012, -long * 0.95);
  barrel.castShadow = true;
  group.add(barrel);

  const shroud = box(0.06, 0.06, long * 0.3, mat("#2f3542", { metalness: 0.8, roughness: 0.35 }));
  shroud.position.set(0, 0.012, -long * 0.72);
  group.add(shroud);

  const mag = box(0.055, 0.2, 0.1, gripMat);
  mag.position.set(0, -0.15, -long * 0.35);
  group.add(mag);

  const grip = box(0.05, 0.14, 0.07, gripMat);
  grip.position.set(0, -0.12, -0.02);
  grip.rotation.x = -0.22;
  group.add(grip);

  const stock = box(0.05, 0.1, 0.26, bodyMat);
  stock.position.set(0, 0.0, 0.14);
  group.add(stock);

  const sight = box(0.03, 0.05, 0.12, bodyMat);
  sight.position.set(0, 0.1, -long * 0.35);
  group.add(sight);

  const strip = box(0.028, 0.022, long * 0.5, glowMat);
  strip.position.set(0, 0.062, -long * 0.45);
  group.add(strip);

  // muzzle
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.012, -long * 1.3);
  group.add(muzzle);

  const flash = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture(),
      color: new THREE.Color(def.color),
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    }),
  );
  flash.scale.setScalar(0.001);
  flash.name = "muzzleFlash";
  muzzle.add(flash);

  return { group, muzzle };
}

/** Builds a complete humanoid character rig from primitives. */
export function buildCharacter(
  characterId: string,
  appearance?: Appearance,
  detail: "low" | "full" = "full",
): CharacterRig {
  const def: CharacterDef = getCharacter(characterId);
  const app = appearance ?? def.defaultAppearance;
  const build = def.build;
  const scale = def.scale;

  const primaryMat = mat(app.primary, { roughness: 0.42, metalness: 0.5 });
  const secondaryMat = mat(app.secondary, { roughness: 0.72, metalness: 0.3 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(app.accent),
    emissive: new THREE.Color(app.accent),
    emissiveIntensity: 1.9,
    roughness: 0.35,
    metalness: 0.4,
  });
  const jointMat = mat("#1a1d24", { roughness: 0.85, metalness: 0.2 });

  const bulk = build === "heavy" ? 1.35 : build === "mech" ? 1.25 : build === "light" ? 0.86 : 1;
  const full = detail === "full";

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  root.scale.setScalar(scale);

  // ---- hips ----
  const hips = new THREE.Group();
  hips.position.y = 0.98;
  body.add(hips);
  const pelvis = box(0.34 * bulk, 0.2, 0.24 * bulk, secondaryMat);
  pelvis.position.y = 0.02;
  hips.add(pelvis);
  const belt = box(0.37 * bulk, 0.07, 0.27 * bulk, primaryMat);
  belt.position.y = 0.1;
  hips.add(belt);
  if (full) {
    const buckle = box(0.09, 0.07, 0.03, accentMat);
    buckle.position.set(0, 0.1, 0.14 * bulk);
    hips.add(buckle);
  }

  // ---- chest ----
  const chest = new THREE.Group();
  chest.position.y = 0.16;
  hips.add(chest);
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.21 * bulk, 0.18 * bulk, 0.46, 10, 1),
    primaryMat,
  );
  torso.scale.z = 0.72;
  torso.position.y = 0.22;
  torso.castShadow = true;
  torso.receiveShadow = true;
  chest.add(torso);

  const chestPlate = box(0.26 * bulk, 0.2, 0.06, secondaryMat);
  chestPlate.position.set(0, 0.28, 0.15 * bulk);
  chest.add(chestPlate);

  if (full) {
    const core = box(0.1, 0.05, 0.03, accentMat);
    core.position.set(0, 0.3, 0.19 * bulk);
    chest.add(core);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.1, 10), secondaryMat);
    collar.position.y = 0.46;
    chest.add(collar);

    // neck
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.08, 8), jointMat);
    neck.position.y = 0.52;
    chest.add(neck);
  }

  // ---- head ----
  const head = new THREE.Group();
  head.position.y = 0.6;
  chest.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 14), primaryMat);
  skull.scale.set(1, 1.1, 1.02);
  skull.castShadow = true;
  head.add(skull);

  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.152, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
    secondaryMat,
  );
  helmet.position.y = 0.015;
  helmet.castShadow = true;
  head.add(helmet);

  const visor = box(0.21, 0.075, 0.09, new THREE.MeshStandardMaterial({
    color: new THREE.Color("#0a0d12"),
    emissive: new THREE.Color(app.accent),
    emissiveIntensity: 1.6,
    metalness: 0.9,
    roughness: 0.15,
  }));
  visor.position.set(0, 0.015, 0.1);
  head.add(visor);

  const eyeGlow = box(0.14, 0.02, 0.02, accentMat);
  eyeGlow.position.set(0, 0.015, 0.145);
  head.add(eyeGlow);

  if (full) {
    const jaw = box(0.15, 0.06, 0.13, secondaryMat);
    jaw.position.set(0, -0.085, 0.03);
    head.add(jaw);
  }

  if (full && build === "mech") {
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.22, 6), accentMat);
    antenna.position.set(0.12, 0.18, -0.02);
    antenna.rotation.z = -0.35;
    head.add(antenna);
  }
  if (full && build === "light") {
    // scarf / hood tail
    const scarf = box(0.16, 0.5, 0.03, secondaryMat);
    scarf.position.set(0, 0.2, -0.16);
    scarf.rotation.x = 0.16;
    chest.add(scarf);
  }
  if (!full) {
    // no backpack on the low detail path
  } else if (build === "heavy" || build === "mech") {
    const pack = box(0.3 * bulk, 0.32, 0.14, secondaryMat);
    pack.position.set(0, 0.24, -0.19 * bulk);
    chest.add(pack);
    const vent = box(0.18, 0.03, 0.03, accentMat);
    vent.position.set(0, 0.34, -0.255 * bulk);
    chest.add(vent);
  } else {
    const pack = box(0.2, 0.2, 0.09, secondaryMat);
    pack.position.set(0, 0.26, -0.17);
    chest.add(pack);
  }

  // ---- arms ----
  function makeArm(side: 1 | -1) {
    const shoulder = new THREE.Group();
    shoulder.position.set(0.235 * bulk * side, 0.4, 0);
    chest.add(shoulder);

    const pauldron = new THREE.Mesh(
      new THREE.SphereGeometry(0.088 * (build === "heavy" ? 1.7 : build === "mech" ? 1.5 : 1.05), 12, 10),
      primaryMat,
    );
    pauldron.scale.set(1.1, 0.85, 1.1);
    pauldron.castShadow = true;
    shoulder.add(pauldron);

    const upper = capsule(0.055 * bulk, 0.2, secondaryMat);
    upper.position.y = -0.14;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.27;
    shoulder.add(elbow);
    const fore = capsule(0.05 * bulk, 0.2, primaryMat);
    fore.position.y = -0.13;
    elbow.add(fore);

    const hand = box(0.085, 0.1, 0.09, jointMat);
    hand.position.y = -0.27;
    elbow.add(hand);

    return { shoulder, elbow };
  }
  const armRigR = makeArm(1);
  const armRigL = makeArm(-1);

  // ---- legs ----
  function makeLeg(side: 1 | -1) {
    const hip = new THREE.Group();
    hip.position.set(0.115 * bulk * side, -0.02, 0);
    hips.add(hip);

    const upper = capsule(0.072 * bulk, 0.28, secondaryMat);
    upper.position.y = -0.2;
    hip.add(upper);

    const knee = new THREE.Group();
    knee.position.y = -0.42;
    hip.add(knee);

    if (full) {
      const kneePad = box(0.11 * bulk, 0.09, 0.1, primaryMat);
      kneePad.position.set(0, 0.01, 0.055);
      knee.add(kneePad);
    }

    const shin = capsule(0.062 * bulk, 0.28, primaryMat);
    shin.position.y = -0.2;
    knee.add(shin);

    const boot = box(0.115 * bulk, 0.1, 0.24, jointMat);
    boot.position.set(0, -0.42, 0.045);
    knee.add(boot);

    return { hip, knee };
  }
  const legRigR = makeLeg(1);
  const legRigL = makeLeg(-1);

  // ---- weapon mount ----
  const weaponMount = new THREE.Group();
  weaponMount.position.set(0.16, 0.3, 0.06);
  chest.add(weaponMount);
  const weapon = buildWeapon(def.weaponId, app.accent);
  weapon.group.position.set(0, 0, 0);
  weaponMount.add(weapon.group);

  // default ready pose
  armRigR.shoulder.rotation.set(-1.32, 0.14, -0.22);
  armRigR.elbow.rotation.set(-0.72, 0, 0.1);
  armRigL.shoulder.rotation.set(-1.42, -0.5, 0.5);
  armRigL.elbow.rotation.set(-0.95, 0, -0.25);

  const rig: CharacterRig = {
    root,
    body,
    hips,
    chest,
    head,
    armL: armRigL.shoulder,
    elbowL: armRigL.elbow,
    armR: armRigR.shoulder,
    elbowR: armRigR.elbow,
    legL: legRigL.hip,
    kneeL: legRigL.knee,
    legR: legRigR.hip,
    kneeR: legRigR.knee,
    weaponMount,
    weapon,
    accentMat,
    primaryMat,
    eyeGlow,
    height: 1.85 * scale,
    phase: Math.random() * Math.PI * 2,
    recoil: 0,
    deadAmount: 0,
  };
  return rig;
}

export interface RigAnimState {
  time: number;
  speed: number;
  grounded: boolean;
  firing: number; // seconds since last shot (large = not firing)
  reload: number; // 0..1 reload progress, 0 = not reloading
  dead: boolean;
  pitch: number;
  sprint?: boolean;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Animates the whole rig procedurally: locomotion, aiming, recoil, death. */
export function animateRig(rig: CharacterRig, dt: number, s: RigAnimState) {
  const d = Math.min(dt, 0.05);
  const moveSpeed = s.speed;
  const cycleSpeed = 2.1 + moveSpeed * 0.78;
  rig.phase += d * cycleSpeed * (moveSpeed > 0.25 ? 1 : 0.22);
  const ph = rig.phase;

  // ---- death handling ----
  const deathTarget = s.dead ? 1 : 0;
  rig.deadAmount = lerp(rig.deadAmount, deathTarget, Math.min(1, d * 7));
  const dead = rig.deadAmount;

  // ---- locomotion blend ----
  const runBlend = Math.min(1, moveSpeed / 6.2);
  const idle = 1 - runBlend;

  const swingA = Math.sin(ph) * 0.78 * runBlend;
  const swingB = Math.sin(ph + Math.PI) * 0.78 * runBlend;

  if (s.grounded) {
    rig.legR.rotation.x = lerp(rig.legR.rotation.x, -swingA, Math.min(1, d * 16));
    rig.legL.rotation.x = lerp(rig.legL.rotation.x, -swingB, Math.min(1, d * 16));
    rig.kneeR.rotation.x = lerp(rig.kneeR.rotation.x, Math.max(0, Math.sin(ph - 0.8)) * 1.25 * runBlend, Math.min(1, d * 16));
    rig.kneeL.rotation.x = lerp(rig.kneeL.rotation.x, Math.max(0, Math.sin(ph + Math.PI - 0.8)) * 1.25 * runBlend, Math.min(1, d * 16));
  } else {
    // airborne tuck
    rig.legR.rotation.x = lerp(rig.legR.rotation.x, 0.55, Math.min(1, d * 9));
    rig.kneeR.rotation.x = lerp(rig.kneeR.rotation.x, 1.25, Math.min(1, d * 9));
    rig.legL.rotation.x = lerp(rig.legL.rotation.x, -0.35, Math.min(1, d * 9));
    rig.kneeL.rotation.x = lerp(rig.kneeL.rotation.x, 0.55, Math.min(1, d * 9));
  }

  // vertical bob + breathing
  const bob = Math.abs(Math.sin(ph * 2)) * 0.045 * runBlend;
  const breathe = Math.sin(s.time * 1.7) * 0.012 * idle;
  rig.hips.position.y = lerp(rig.hips.position.y, 0.98 + bob + breathe + (s.sprint ? -0.05 * runBlend : 0), Math.min(1, d * 14));

  // torso lean forward when running
  rig.hips.rotation.x = lerp(rig.hips.rotation.x, runBlend * (s.sprint ? 0.2 : 0.12), Math.min(1, d * 8));
  rig.chest.rotation.y = lerp(rig.chest.rotation.y, -Math.sin(ph) * 0.12 * runBlend, Math.min(1, d * 10));
  rig.chest.rotation.z = lerp(rig.chest.rotation.z, Math.sin(ph) * 0.05 * runBlend, Math.min(1, d * 10));

  // ---- aim pitch on the weapon mount + upper body ----
  const targetPitch = THREE.MathUtils.clamp(s.pitch, -1.1, 1.1);
  rig.weaponMount.rotation.x = lerp(rig.weaponMount.rotation.x, -targetPitch, Math.min(1, d * 18));
  rig.chest.rotation.x = lerp(rig.chest.rotation.x, -targetPitch * 0.34, Math.min(1, d * 12));
  rig.head.rotation.x = lerp(rig.head.rotation.x, -targetPitch * 0.55, Math.min(1, d * 14));

  // ---- recoil ----
  const kick = s.firing < 0.12 ? 1 : 0;
  rig.recoil = lerp(rig.recoil, kick, Math.min(1, d * (kick ? 40 : 12)));
  rig.weaponMount.position.z = 0.06 + rig.recoil * 0.09;
  rig.weaponMount.rotation.x += rig.recoil * 0.1;
  rig.chest.rotation.x += rig.recoil * 0.04;
  rig.armR.rotation.x = -1.32 - rig.recoil * 0.14 + targetPitch * 0.2;
  rig.armL.rotation.x = -1.42 - rig.recoil * 0.1 + targetPitch * 0.2;

  // idle sway
  rig.armR.rotation.z = -0.22 + Math.sin(s.time * 1.3) * 0.02 * idle;
  rig.armL.rotation.z = 0.5 + Math.sin(s.time * 1.1 + 1) * 0.02 * idle;

  // reload dip
  if (s.reload > 0) {
    const r = Math.sin(s.reload * Math.PI);
    rig.weaponMount.rotation.z = r * 0.75;
    rig.weaponMount.position.y = 0.3 - r * 0.08;
    rig.armL.rotation.x = -1.42 + r * 0.5;
  } else {
    rig.weaponMount.rotation.z = lerp(rig.weaponMount.rotation.z, 0, Math.min(1, d * 12));
    rig.weaponMount.position.y = lerp(rig.weaponMount.position.y, 0.3, Math.min(1, d * 12));
  }

  // ---- death pose ----
  if (dead > 0.001) {
    rig.body.rotation.x = dead * -1.45;
    rig.body.position.y = -dead * 0.42;
    rig.body.rotation.z = dead * 0.28;
    rig.hips.position.y -= dead * 0.15;
    rig.armR.rotation.x = lerp(rig.armR.rotation.x, -0.4, dead);
    rig.armL.rotation.x = lerp(rig.armL.rotation.x, -0.5, dead);
    rig.chest.rotation.x = lerp(rig.chest.rotation.x, 0.3, dead);
  } else if (rig.deadAmount < 0.001 && rig.body.rotation.x !== 0) {
    rig.body.rotation.x = 0;
    rig.body.position.y = 0;
    rig.body.rotation.z = 0;
  }
}

/** Simple weapon flash trigger: scales the muzzle sprite and returns it. */
export function triggerMuzzleFlash(rig: CharacterRig, color: string) {
  const flash = rig.weapon.muzzle.getObjectByName("muzzleFlash") as THREE.Sprite | undefined;
  if (!flash) return;
  (flash.material as THREE.SpriteMaterial).color.set(color);
  flash.scale.setScalar(0.75 + Math.random() * 0.35);
  (flash.material as THREE.SpriteMaterial).rotation = Math.random() * Math.PI * 2;
}

export function decayMuzzleFlash(rig: CharacterRig, dt: number) {
  const flash = rig.weapon.muzzle.getObjectByName("muzzleFlash") as THREE.Sprite | undefined;
  if (!flash) return;
  const next = flash.scale.x - dt * 8;
  flash.scale.setScalar(next > 0.001 ? next : 0.001);
}

export function disposeRig(rig: CharacterRig) {
  rig.root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const material = (mesh as unknown as { material?: THREE.Material | THREE.Material[] }).material;
    if (Array.isArray(material)) material.forEach((m) => m.dispose());
    else if (material) material.dispose();
  });
}
