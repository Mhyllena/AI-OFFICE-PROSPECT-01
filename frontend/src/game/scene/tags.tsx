// Labels and speech bubbles are ordinary page elements laid over the canvas.
// The scene projects their anchor points to the screen every frame.
import { useFrame, useThree } from "@react-three/fiber";
import { useMemo } from "react";
import { Vector3 } from "three";
import { ROOMS } from "../sim/layout";
import type { Sim } from "../sim/office";

const els = new Map<string, HTMLElement>();

/** Ref callback that registers an overlay element under a key. */
export const tagRef = (key: string) => (el: HTMLElement | null) => {
  if (el) els.set(key, el);
  else els.delete(key);
};

const LABEL_HEIGHT = 2.55;
const BUBBLE_HEIGHT = 2.45;

export function TagProjector({ sim }: { sim: Sim }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const v = useMemo(() => new Vector3(), []);
  // mounted after the camera rig, so this runs once the camera has moved this frame
  useFrame(() => {
    const place = (key: string, x: number, y: number, z: number) => {
      const el = els.get(key);
      if (!el) return;
      v.set(x, y, z).project(camera);
      const px = (v.x * 0.5 + 0.5) * size.width;
      const py = (-v.y * 0.5 + 0.5) * size.height;
      el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -50%)`;
    };
    for (const r of ROOMS) place(`room:${r.id}`, (r.x0 + r.x1) / 2, LABEL_HEIGHT, r.z0 + 0.1);
    for (const a of sim.agents) place(`agent:${a.id}`, a.x, BUBBLE_HEIGHT - (a.pose === "sit" ? 0.17 : 0), a.z);
  });
  return null;
}
