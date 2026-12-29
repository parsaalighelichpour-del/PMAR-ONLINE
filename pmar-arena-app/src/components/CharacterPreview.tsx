"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { animateRig, buildCharacter, disposeRig } from "@/lib/game/characters";
import { getCharacter, type Appearance } from "@/lib/game/types";
import { glowTexture, gridTexture } from "@/lib/game/textures";

interface Props {
  characterId: string;
  appearance: Appearance;
  className?: string;
  autoRotate?: boolean;
}

/** Live 3D preview of an operator, used in the menu and loadout screen. */
export default function CharacterPreview({ characterId, appearance, className, autoRotate = true }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef({ active: false, lastX: 0, angle: 0.35 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
    camera.position.set(0, 1.35, 4.6);
    camera.lookAt(0, 1.0, 0);

    const hemi = new THREE.HemisphereLight(0x9fd9ff, 0x0a1220, 1.1);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffffff, 2.6);
    key.position.set(3, 6, 4);
    scene.add(key);
    const rim = new THREE.PointLight(new THREE.Color(appearance.accent), 28, 14, 2);
    rim.position.set(-2.4, 1.8, -2.2);
    scene.add(rim);
    const fill = new THREE.PointLight(new THREE.Color(appearance.primary), 16, 12, 2);
    fill.position.set(2.4, 1.2, 2.2);
    scene.add(fill);

    // pedestal
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.25, 1.32, 0.16, 40),
      new THREE.MeshStandardMaterial({ color: 0x0d1624, metalness: 0.8, roughness: 0.35 }),
    );
    disc.position.y = -0.08;
    scene.add(disc);

    const ringMat = new THREE.MeshBasicMaterial({ map: gridTexture(appearance.accent, 3), transparent: true, opacity: 0.65 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.035, 8, 60), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.02;
    scene.add(ring);

    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture(),
        color: new THREE.Color(appearance.accent),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.45,
      }),
    );
    halo.scale.setScalar(4.4);
    halo.position.y = 0.9;
    scene.add(halo);

    const rig = buildCharacter(characterId, appearance);
    rig.root.rotation.y = 0.35;
    scene.add(rig.root);

    const resize = () => {
      const parent = canvas.parentElement;
      const w = parent?.clientWidth ?? 320;
      const h = parent?.clientHeight ?? 420;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    };
    resize();
    const observer = new ResizeObserver(resize);
    if (canvas.parentElement) observer.observe(canvas.parentElement);

    const onDown = (e: PointerEvent) => {
      dragRef.current.active = true;
      dragRef.current.lastX = e.clientX;
    };
    const onMove = (e: PointerEvent) => {
      if (!dragRef.current.active) return;
      dragRef.current.angle += (e.clientX - dragRef.current.lastX) * 0.012;
      dragRef.current.lastX = e.clientX;
    };
    const onUp = () => {
      dragRef.current.active = false;
    };
    canvas.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);

    let raf = 0;
    let start = performance.now();
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const t = (performance.now() - start) / 1000;
      if (autoRotate && !dragRef.current.active) dragRef.current.angle += 0.0045;
      rig.root.rotation.y = dragRef.current.angle;
      ring.rotation.z = t * 0.25;
      halo.material.opacity = 0.34 + Math.sin(t * 1.6) * 0.1;
      const def = getCharacter(characterId);
      animateRig(rig, 1 / 60, {
        time: t,
        speed: 0,
        grounded: true,
        firing: 99,
        reload: 0,
        dead: false,
        pitch: Math.sin(t * 0.6) * 0.06,
      });
      rig.root.position.y = Math.sin(t * 0.9) * 0.012;
      rig.root.rotation.y = dragRef.current.angle;
      void def;
      renderer.render(scene, camera);
    };
    loop();

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      disposeRig(rig);
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const m = (mesh as unknown as { material?: THREE.Material | THREE.Material[] }).material;
        if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
        else if (m) m.dispose();
      });
      renderer.dispose();
    };
  }, [characterId, appearance.primary, appearance.secondary, appearance.accent, autoRotate]);

  return (
    <div className={`relative ${className ?? ""}`}>
      <canvas ref={canvasRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
      <div className="pointer-events-none absolute bottom-2 left-0 right-0 text-center text-[10px] uppercase tracking-[0.3em] text-cyan-200/50">
        Drag to rotate
      </div>
    </div>
  );
}
