import React, { useEffect, useRef, useState } from "react";
import { motion, useAnimationControls } from "framer-motion";
import pointerCursor from "@/assets/pointer-cursor.svg?url";
import type { DepthScene } from "./heroDepthScene";

/** One click's bloom: where it happened and the specks it threw. */
interface Pop {
  id: number;
  x: number;
  y: number;
  /** motes of light that drift out from the click: direction, distance, size in px */
  specks: { angle: number; reach: number; size: number }[];
}

const POP_MS = 1150;

/**
 * A bloom of white light at the click. Nothing here is drawn as a shape on
 * top of the photo: the light is blended into it, so the picture's own colours
 * brighten where it lands, the way a lens flare or a light leak does, and a few
 * soft motes drift outward and fade.
 */
const PopBurst: React.FC<{ pop: Pop }> = ({ pop }) => (
  <div aria-hidden="true" className="pointer-events-none absolute" style={{ left: pop.x, top: pop.y }}>
    {/* the wide wash: lifts the photo's own highlights and colour */}
    <motion.div
      className="absolute rounded-full"
      style={{
        width: 420,
        height: 420,
        left: -210,
        top: -210,
        mixBlendMode: "overlay",
        background: "radial-gradient(closest-side, #fff 0%, rgba(255,255,255,0.75) 22%, rgba(255,255,255,0.25) 55%, rgba(255,255,255,0) 100%)",
      }}
      initial={{ scale: 0.15, opacity: 0 }}
      animate={{ scale: [0.15, 1, 1.25], opacity: [0, 1, 0] }}
      transition={{ duration: POP_MS / 1000, times: [0, 0.25, 1], ease: ["easeOut", "easeInOut"] }}
    />
    {/* the hot centre: reads on dark parts of the photo, where the wash alone would not */}
    <motion.div
      className="absolute rounded-full"
      style={{
        width: 150,
        height: 150,
        left: -75,
        top: -75,
        mixBlendMode: "screen",
        background: "radial-gradient(closest-side, rgba(255,255,255,0.9) 0%, rgba(255,255,255,0.35) 35%, rgba(255,255,255,0) 100%)",
      }}
      initial={{ scale: 0.1, opacity: 0 }}
      animate={{ scale: [0.1, 1, 1.5], opacity: [0, 0.85, 0] }}
      transition={{ duration: POP_MS / 1000 * 0.7, times: [0, 0.22, 1], ease: ["easeOut", "easeInOut"] }}
    />
    {pop.specks.map((sp, i) => {
      const rad = (sp.angle * Math.PI) / 180;
      return (
        <motion.div
          key={i}
          className="absolute rounded-full"
          style={{
            width: sp.size,
            height: sp.size,
            left: -sp.size / 2,
            top: -sp.size / 2,
            mixBlendMode: "screen",
            background: "radial-gradient(closest-side, #fff 0%, rgba(255,255,255,0.6) 45%, rgba(255,255,255,0) 100%)",
          }}
          initial={{ x: Math.cos(rad) * 10, y: Math.sin(rad) * 10, opacity: 0, scale: 0.4 }}
          animate={{ x: Math.cos(rad) * sp.reach, y: Math.sin(rad) * sp.reach - 8, opacity: [0, 0.95, 0], scale: [0.4, 1, 0.7] }}
          transition={{ duration: POP_MS / 1000, times: [0, 0.3, 1], ease: [0.2, 0.7, 0.3, 1], delay: 0.02 * i }}
        />
      );
    })}
  </div>
);

/**
 * A hero photo that turns into a little 3D world on hover (see
 * heroDepthScene.ts). The plain <img> is always there underneath; the 3D
 * canvas is built in the background once the page is idle and shown the
 * instant the pointer arrives (it starts as the identical flat photo), then
 * hidden once it has sprung back flat. A green pointing-hand cursor marks it as
 * interactive. Desktop pointers only; nothing moves until you hover, and
 * reduced motion keeps the photo still.
 *
 * Clicking pops it: a bloom of white light blended into the photo at the pointer while the picture bulges
 * toward the click and springs back, all inside the photo's fixed frame.
 */
const HeroDepth: React.FC<{ src: string; depth: string; className?: string }> = ({ src, depth, className = "" }) => {
  const [pops, setPops] = useState<Pop[]>([]);
  const popId = useRef(0);
  const squash = useAnimationControls();
  const [origin, setOrigin] = useState("50% 50%");
  const pop = (x: number, y: number) => {
    const id = popId.current++;
    const base = Math.random() * 360;
    const specks = Array.from({ length: 7 }, (_, k) => ({
      angle: base + (360 / 7) * k + (Math.random() - 0.5) * 40,
      reach: 45 + Math.random() * 85,
      size: 5 + Math.random() * 9,
    }));
    setPops((ps) => [...ps, { id, x, y, specks }]);
    window.setTimeout(() => setPops((ps) => ps.filter((p) => p.id !== id)), POP_MS + 150);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setOrigin(`${x}px ${y}px`);
      void squash.start({ scale: [1, 1.05, 1.008, 1.018, 1], transition: { duration: 0.7, times: [0, 0.22, 0.52, 0.76, 1], ease: "easeOut" } });
    }
  };
  const boxRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<Promise<DepthScene> | null>(null);
  const [active, setActive] = useState(false);

  useEffect(() => () => void sceneRef.current?.then((s) => s.dispose()), []);

  // build the 3D scene in the background once the page is idle, so hovering responds instantly
  useEffect(() => {
    if (!enabled()) return;
    const idle = (window as unknown as { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback;
    const id = idle ? idle(() => void scene()) : window.setTimeout(() => void scene(), 1500);
    return () => {
      if (!idle) clearTimeout(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const enabled = () =>
    window.matchMedia("(hover: hover) and (pointer: fine)").matches &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const scene = () => {
    if (!sceneRef.current && layerRef.current) {
      sceneRef.current = import("./heroDepthScene").then(({ createDepthScene }) =>
        createDepthScene(layerRef.current!, src, depth, setActive)
      );
    }
    return sceneRef.current;
  };

  return (
    <div
      ref={boxRef}
      className={`relative overflow-hidden ${className}`}
      style={{ cursor: `url("${pointerCursor}") 11 4, pointer` }}
      onPointerEnter={() => {
        if (enabled()) setActive(true);
      }}
      onPointerMove={(e) => {
        if (!enabled()) return;
        const { clientX, clientY } = e;
        scene()?.then((s) => s.pointer({ clientX, clientY }));
      }}
      onPointerLeave={() => {
        sceneRef.current?.then((s) => s.pointer(null));
      }}
      // the canvas stays visible while springing back flat; the scene hides it once settled
      onClick={(e) => {
        const { clientX, clientY } = e;
        if (enabled()) scene()?.then((s) => s.click({ clientX, clientY }));
        const box = e.currentTarget.getBoundingClientRect();
        pop(clientX - box.left, clientY - box.top);
      }}
    >
      {/* the picture bulges toward the click inside its frame; the frame itself
          never changes size, and the scale never drops below 1, so no gap opens at its edges */}
      <motion.div animate={squash} className="relative w-full h-full" style={{ transformOrigin: origin }}>
      <img src={src} alt="" className="w-full h-full object-cover" draggable={false} />
      <div
        ref={layerRef}
        aria-hidden="true"
        className={`absolute inset-0 ${active ? "opacity-100" : "opacity-0"}`}
      />
      </motion.div>
      {pops.map((p) => (
        <PopBurst key={p.id} pop={p} />
      ))}
    </div>
  );
};

export default HeroDepth;
