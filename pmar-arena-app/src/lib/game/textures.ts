import * as THREE from "three";

const cache = new Map<string, THREE.Texture>();

function canvas(size = 256) {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  return c;
}

function rand(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function finish(c: HTMLCanvasElement, repeat = 1, aniso = 4): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = aniso;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Brushed industrial metal with rivets and wear. */
export function metalTexture(base = "#5a6674", accent = "#8d9aa8", repeat = 1) {
  const key = `metal:${base}:${accent}:${repeat}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = canvas();
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);

  // brushed streaks
  const r = rand(7);
  for (let i = 0; i < 900; i += 1) {
    const y = r() * 256;
    const alpha = 0.02 + r() * 0.05;
    ctx.strokeStyle = r() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
    ctx.beginPath();
    ctx.moveTo(r() * 256, y);
    ctx.lineTo(r() * 256, y + (r() - 0.5) * 3);
    ctx.stroke();
  }

  // panel seams
  ctx.strokeStyle = "rgba(0,0,0,0.45)";
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, 252, 252);
  ctx.strokeStyle = "rgba(255,255,255,0.10)";
  ctx.lineWidth = 1;
  ctx.strokeRect(6, 6, 244, 244);

  // rivets
  ctx.fillStyle = accent;
  for (let x = 22; x < 256; x += 53) {
    for (let y = 22; y < 256; y += 53) {
      ctx.beginPath();
      ctx.arc(x, y, 3.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.beginPath();
      ctx.arc(x + 1, y + 1.4, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = accent;
    }
  }
  const tex = finish(c, repeat);
  cache.set(key, tex);
  return tex;
}

/** Cracked concrete / stone. */
export function concreteTexture(base = "#6b6f76", repeat = 1) {
  const key = `concrete:${base}:${repeat}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = canvas();
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  const r = rand(19);
  for (let i = 0; i < 12000; i += 1) {
    const x = r() * 256;
    const y = r() * 256;
    const v = r();
    ctx.fillStyle = v > 0.5 ? `rgba(255,255,255,${v * 0.09})` : `rgba(0,0,0,${v * 0.13})`;
    ctx.fillRect(x, y, 1 + r() * 3, 1 + r() * 3);
  }
  ctx.strokeStyle = "rgba(0,0,0,0.28)";
  for (let i = 0; i < 22; i += 1) {
    ctx.lineWidth = 0.6 + r() * 1.4;
    ctx.beginPath();
    let x = r() * 256;
    let y = r() * 256;
    ctx.moveTo(x, y);
    for (let s = 0; s < 6; s += 1) {
      x += (r() - 0.5) * 70;
      y += (r() - 0.5) * 70;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // subtle grid for scale
  ctx.strokeStyle = "rgba(0,0,0,0.12)";
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, 256, 256);
  const tex = finish(c, repeat);
  cache.set(key, tex);
  return tex;
}

/** Warm desert sand with ripples. */
export function sandTexture(repeat = 1) {
  const key = `sand:${repeat}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = canvas();
  const ctx = c.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, "#d9b37c");
  g.addColorStop(1, "#c39a63");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const r = rand(91);
  for (let i = 0; i < 260; i += 1) {
    const y = r() * 256;
    ctx.strokeStyle = `rgba(${r() > 0.5 ? "255,240,210" : "120,90,55"},${0.05 + r() * 0.12})`;
    ctx.lineWidth = 1 + r() * 2;
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 16) {
      const yy = y + Math.sin((x + i * 13) * 0.035) * 6;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 5000; i += 1) {
    ctx.fillStyle = `rgba(255,255,255,${r() * 0.06})`;
    ctx.fillRect(r() * 256, r() * 256, 1.5, 1.5);
  }
  const tex = finish(c, repeat);
  cache.set(key, tex);
  return tex;
}

/** Emissive tech grid used for floors and energy walls. */
export function gridTexture(color = "#5ff3ff", repeat = 4, dark = "#05070c") {
  const key = `grid:${color}:${repeat}:${dark}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = canvas(128);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = dark;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 6;
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 128; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
  ctx.fillStyle = color;
  for (let i = 0; i <= 128; i += 32) {
    for (let j = 0; j <= 128; j += 32) {
      ctx.fillRect(i - 1.5, j - 1.5, 3, 3);
    }
  }
  const tex = finish(c, repeat);
  cache.set(key, tex);
  return tex;
}

/** Hazard stripes for edge padding. */
export function hazardTexture(repeat = 1) {
  const key = `hazard:${repeat}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = canvas(128);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#14161c";
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = "#f2b134";
  for (let i = -128; i < 128; i += 32) {
    ctx.save();
    ctx.translate(i, 0);
    ctx.rotate(-Math.PI / 5);
    ctx.fillRect(0, -60, 14, 260);
    ctx.restore();
  }
  const tex = finish(c, repeat);
  cache.set(key, tex);
  return tex;
}

/** Crate / ammo box panel with stencil markings. */
export function crateTexture(color = "#3d4b5c", repeat = 1) {
  const key = `crate:${color}:${repeat}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = canvas(256);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 256, 256);
  const r = rand(53);
  for (let i = 0; i < 4000; i += 1) {
    ctx.fillStyle = `rgba(${r() > 0.5 ? "255,255,255" : "0,0,0"},${r() * 0.08})`;
    ctx.fillRect(r() * 256, r() * 256, 2, 2);
  }
  ctx.strokeStyle = "rgba(0,0,0,0.6)";
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 248);
  ctx.strokeStyle = "rgba(255,255,255,0.18)";
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 20, 216, 216);
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.font = "bold 44px monospace";
  ctx.fillText("PMAR", 44, 128);
  ctx.font = "bold 22px monospace";
  ctx.fillText("CARGO 04", 52, 166);
  const tex = finish(c, repeat);
  cache.set(key, tex);
  return tex;
}

/** Soft radial sprite for glows and particles. */
export function glowTexture() {
  const key = "glow";
  const hit = cache.get(key);
  if (hit) return hit;
  const c = canvas(64);
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.28, "rgba(255,255,255,0.72)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, tex);
  return tex;
}

/** Impact decal-ish sprite: a bright splatter ring. */
export function impactTexture() {
  const key = "impact";
  const hit = cache.get(key);
  if (hit) return hit;
  const c = canvas(64);
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.4, "rgba(255,255,255,0.35)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const r = rand(3);
  for (let i = 0; i < 14; i += 1) {
    const a = r() * Math.PI * 2;
    const d = 8 + r() * 22;
    ctx.strokeStyle = "rgba(255,255,255,0.5)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(32 + Math.cos(a) * 4, 32 + Math.sin(a) * 4);
    ctx.lineTo(32 + Math.cos(a) * d, 32 + Math.sin(a) * d);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, tex);
  return tex;
}

export function disposeTextureCache() {
  cache.forEach((t) => t.dispose());
  cache.clear();
}
