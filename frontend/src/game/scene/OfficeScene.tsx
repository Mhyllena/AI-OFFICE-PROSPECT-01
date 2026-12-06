import { PALETTES } from "../theme";
import { Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useRef, useState } from "react";
import { stepSim, type Sim } from "../sim/office";
import { useOffice } from "../store";
import { Building } from "./Building";
import { CameraRig } from "./CameraRig";
import { Character } from "./Character";
import { Decor } from "./Decor";
import { TagProjector } from "./tags";

/** The one place that advances the office each frame. */
function Stepper({ sim }: { sim: Sim }) {
  const paused = useRef(false);
  useEffect(()=>{const f=(e:Event)=>{paused.current=!!(e as CustomEvent).detail};window.addEventListener("office-pause",f);return ()=>window.removeEventListener("office-pause",f)},[]);
  useFrame((_, delta) => {if(!paused.current) stepSim(sim, Math.min(delta, 0.05));});
  return null;
}

function Ready() {
  const setReady = useOffice((s) => s.setReady);
  useEffect(() => {
    const id = requestAnimationFrame(() => requestAnimationFrame(setReady));
    return () => cancelAnimationFrame(id);
  }, [setReady]);
  return null;
}

const LOW = typeof navigator !== "undefined" && (((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 4 || window.innerWidth < 760);

export function OfficeScene({ sim }: { sim: Sim }) {
  const [hidden, setHidden] = useState(typeof document !== "undefined" && document.hidden);
  useEffect(() => { const f = () => setHidden(document.hidden); document.addEventListener("visibilitychange", f); return () => document.removeEventListener("visibilitychange", f); }, []);
  const theme = useOffice((s) => s.theme);
  const palette = PALETTES[theme];
  const setFocus = useOffice((s) => s.setFocus);
  return (
    <Canvas shadows frameloop={hidden ? "never" : "always"} dpr={[1, LOW ? 1.25 : 2]} gl={{ antialias: true, alpha: true }} onPointerMissed={(e) => e.type === "click" && setFocus({ kind: "overview" })}>
      <Stepper sim={sim} />
      <CameraRig sim={sim} />
      <TagProjector sim={sim} />

      <hemisphereLight args={[...palette.hemi]} />
      <directionalLight
        position={[-12, 30, 22]}
        intensity={palette.sun[1]}
        color={palette.sun[0]}
        castShadow
        shadow-mapSize={LOW ? [1024, 1024] : [2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
        shadow-radius={6}
      >
        <orthographicCamera attach="shadow-camera" args={[-26, 26, 22, -22, 1, 90]} />
      </directionalLight>
      <pointLight position={[-12, 2.4, 1.5]} intensity={14} distance={9} color={theme === "dark" ? "#FFD0B0" : "#ffd9a3"} />
      <pointLight position={[4, 2.4, 9.3]} intensity={12} distance={8} color={theme === "dark" ? "#FFD0B0" : "#ffd9a3"} />
      <pointLight position={[11, 2.4, 9]} intensity={12} distance={8} color={theme === "dark" ? "#FFD0B0" : "#ffd9a3"} />
      <pointLight position={[-12.5, 2.4, -8.5]} intensity={10} distance={7} color={theme === "dark" ? "#FFD0B0" : "#ffd9a3"} />
      <Environment>
        <Lightformer intensity={palette.env[1]} color={palette.env[0]} position={[0, 8, 0]} rotation-x={Math.PI / 2} scale={[30, 30, 1]} />
        <Lightformer intensity={0.9} color={palette.env[2]} position={[-10, 2, -4]} rotation-y={Math.PI / 2} scale={[24, 4, 1]} />
        <Lightformer intensity={0.7} color={palette.env[3]} position={[10, 2, 6]} rotation-y={-Math.PI / 2} scale={[24, 4, 1]} />
      </Environment>

      <Building />
      {sim.agents.map((a, i) => (
        <Character key={a.id} agent={a} index={i} />
      ))}
      <Suspense fallback={null}>
        <Decor />
        <Ready />
      </Suspense>
    </Canvas>
  );
}
