import { OrthographicCamera } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { Vector3, type OrthographicCamera as OrthoCam } from "three";
import { BOUNDS, getRoom } from "../sim/layout";
import { getAgent, type Sim } from "../sim/office";
import { officeDebug } from "../debug";
import { useOffice } from "../store";

const OFFSET = new Vector3(40, 40, 40); // fixed isometric direction
const SIN_ELEVATION = 1 / Math.sqrt(3);
const EASE = 5; // how quickly the camera settles on its goal
const ROOM_ZOOM = 2.1;
const AGENT_ZOOM = 3.2;
const MAX_ZOOM = 5.5;
const MIN_ZOOM = 0.75;
const PANEL_SHIFT = 170; // px: half the side panel, so the subject stays clear of it
const RIGHT = new Vector3(1, 0, -1).normalize();

export function CameraRig({ sim }: { sim: Sim }) {
  const cam = useRef<OrthoCam>(null);
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const target = useRef(new Vector3(0, 0, 0));
  const goal = useRef(new Vector3(0, 0, 0));
  const zoom = useRef(0);
  const zoomGoal = useRef(0);
  const following = useRef<string | null>(null);
  const shift = useRef(0);
  const shiftGoal = useRef(0);
  const look = useRef(new Vector3());
  const base = Math.min(size.width / 46, size.height / 31);
  const baseRef = useRef(base);
  baseRef.current = base;

  // focus requests from the interface
  const nonce = useOffice((s) => s.nonce);
  useEffect(() => {
    const { focus } = useOffice.getState();
    following.current = null;
    shiftGoal.current = focus.kind !== "overview" && window.innerWidth > 900 ? PANEL_SHIFT : 0;
    if (focus.kind === "overview") {
      goal.current.set(0, 0, 0);
      zoomGoal.current = baseRef.current;
    } else if (focus.kind === "room") {
      const r = getRoom(focus.id);
      goal.current.set((r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2);
      zoomGoal.current = baseRef.current * ROOM_ZOOM;
    } else {
      following.current = focus.id;
      zoomGoal.current = baseRef.current * AGENT_ZOOM;
    }
  }, [nonce]);

  // keep the overview fitted when the window changes size
  useEffect(() => {
    if (useOffice.getState().focus.kind === "overview") zoomGoal.current = base;
    if (zoom.current === 0) zoom.current = base;
  }, [base]);

  // drag to move around the map, wheel or pinch to zoom
  useEffect(() => {
    const el = gl.domElement;
    el.style.touchAction = "none";
    let dragging = false;
    let lx = 0;
    let ly = 0;
    const down = (e: PointerEvent) => {
      dragging = true;
      lx = e.clientX;
      ly = e.clientY;
    };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lx;
      const dy = e.clientY - ly;
      lx = e.clientX;
      ly = e.clientY;
      if (Math.abs(dx) + Math.abs(dy) > 0) following.current = null;
      const z = zoom.current || 1;
      const right = dx / z / Math.SQRT2;
      const up = dy / z / SIN_ELEVATION / Math.SQRT2;
      goal.current.x += -right - up;
      goal.current.z += right - up;
      goal.current.x = Math.max(BOUNDS.x0 - 3, Math.min(BOUNDS.x1 + 3, goal.current.x));
      goal.current.z = Math.max(BOUNDS.z0 - 3, Math.min(BOUNDS.z1 + 3, goal.current.z));
      target.current.copy(goal.current);
    };
    const up = () => {
      dragging = false;
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const b = baseRef.current;
      zoomGoal.current = Math.max(b * MIN_ZOOM, Math.min(b * MAX_ZOOM, zoomGoal.current * Math.exp(-e.deltaY * 0.0015)));
    };
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      el.removeEventListener("wheel", wheel);
    };
  }, [gl]);

  useFrame((_, delta) => {
    const c = cam.current;
    if (!c) return;
    const dt = Math.min(delta, 0.05);
    if (following.current) {
      const a = getAgent(sim, following.current);
      goal.current.set(a.x, 0, a.z);
    }
    const k = 1 - Math.exp(-EASE * dt);
    target.current.lerp(goal.current, k);
    zoom.current += (zoomGoal.current - zoom.current) * k;
    shift.current += (shiftGoal.current - shift.current) * k;
    look.current.copy(target.current).addScaledVector(RIGHT, shift.current / (zoom.current || 1));
    c.position.copy(look.current).add(OFFSET);
    c.lookAt(look.current);
    c.zoom = zoom.current;
    c.updateProjectionMatrix();
    const dbg = officeDebug();
    if (dbg) {
      dbg.sim = sim;
      dbg.cameraSettled = target.current.distanceTo(goal.current) < 0.05 && Math.abs(zoomGoal.current - zoom.current) < 0.3 && Math.abs(shiftGoal.current - shift.current) < 2;
    }
  });

  return <OrthographicCamera ref={cam} makeDefault near={0.1} far={220} position={[40, 40, 40]} zoom={base} />;
}
