import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useRef } from "react";
import type { Group, Mesh } from "three";
import type { Agent } from "../sim/office";
import { useOffice } from "../store";

const PI = Math.PI;
const HIP = 0.66; // hip height when standing
const SIT_DROP = 0.17; // how far the hips lower onto a chair
const LIMB_EASE = 12; // how quickly limbs settle into a new pose

function Hair({ style, color }: { style: Agent["look"]["hairStyle"]; color: string }) {
  const mat = <meshStandardMaterial color={color} roughness={0.75} />;
  const cap = (len: number, r = 0.318) => (
    <mesh rotation-x={-0.38} castShadow>
      <sphereGeometry args={[r, 24, 14, 0, PI * 2, 0, PI * len]} />
      {mat}
    </mesh>
  );
  if (style === "buzz") return cap(0.42, 0.308);
  if (style === "short") return cap(0.5);
  if (style === "bun")
    return (
      <>
        {cap(0.5)}
        <mesh position={[0, 0.3, -0.14]} castShadow>
          <sphereGeometry args={[0.13, 16, 12]} />
          {mat}
        </mesh>
      </>
    );
  if (style === "long")
    return (
      <>
        {cap(0.52)}
        <mesh position={[0, -0.2, -0.16]} scale={[1.02, 1.5, 0.62]} castShadow>
          <sphereGeometry args={[0.3, 18, 14]} />
          {mat}
        </mesh>
      </>
    );
  if (style === "bob")
    return (
      <>
        {cap(0.52)}
        <mesh position={[0, -0.06, -0.1]} scale={[1.1, 1, 0.8]} castShadow>
          <sphereGeometry args={[0.3, 18, 14]} />
          {mat}
        </mesh>
      </>
    );
  const curls: [number, number, number][] = [[0, 0.27, 0], [0.2, 0.2, 0.02], [-0.2, 0.2, 0.02], [0.12, 0.22, -0.18], [-0.12, 0.22, -0.18], [0, 0.12, -0.26], [0.24, 0.05, -0.12], [-0.24, 0.05, -0.12], [0.1, 0.27, 0.14], [-0.1, 0.27, 0.14]];
  return (
    <>
      {curls.map((p, i) => (
        <mesh key={i} position={p} castShadow>
          <sphereGeometry args={[0.14, 12, 10]} />
          {mat}
        </mesh>
      ))}
    </>
  );
}

function Leg({ side, pants, hipRef, kneeRef }: { side: 1 | -1; pants: string; hipRef: React.RefObject<Group | null>; kneeRef: React.RefObject<Group | null> }) {
  return (
    <group ref={hipRef} position={[0.13 * side, HIP, 0]}>
      <mesh position={[0, -0.15, 0]} castShadow>
        <capsuleGeometry args={[0.105, 0.2, 6, 12]} />
        <meshStandardMaterial color={pants} roughness={0.85} />
      </mesh>
      <group ref={kneeRef} position={[0, -0.3, 0]}>
        <mesh position={[0, -0.14, 0]} castShadow>
          <capsuleGeometry args={[0.095, 0.18, 6, 12]} />
          <meshStandardMaterial color={pants} roughness={0.85} />
        </mesh>
        <mesh position={[0, -0.31, 0.05]} scale={[1, 0.6, 1.5]} castShadow>
          <sphereGeometry args={[0.105, 14, 10]} />
          <meshStandardMaterial color="#f3efe6" roughness={0.6} />
        </mesh>
      </group>
    </group>
  );
}

function Arm({ side, shirt, skin, armRef }: { side: 1 | -1; shirt: string; skin: string; armRef: React.RefObject<Group | null> }) {
  return (
    <group ref={armRef} position={[0.31 * side, 1.2, 0]}>
      <mesh position={[0.03 * side, -0.2, 0]} castShadow>
        <capsuleGeometry args={[0.08, 0.3, 6, 12]} />
        <meshStandardMaterial color={shirt} roughness={0.8} />
      </mesh>
      <mesh position={[0.03 * side, -0.45, 0]} castShadow>
        <sphereGeometry args={[0.08, 12, 10]} />
        <meshStandardMaterial color={skin} roughness={0.7} />
      </mesh>
    </group>
  );
}

export function Character({ agent, index }: { agent: Agent; index: number }) {
  const setFocus = useOffice((s) => s.setFocus);
  const selected = useOffice((s) => s.focus.kind === "agent" && s.focus.id === agent.id);
  const root = useRef<Group>(null);
  const body = useRef<Group>(null);
  const head = useRef<Group>(null);
  const mouth = useRef<Mesh>(null);
  const eyes = useRef<Group>(null);
  const hipL = useRef<Group>(null);
  const hipR = useRef<Group>(null);
  const kneeL = useRef<Group>(null);
  const kneeR = useRef<Group>(null);
  const armL = useRef<Group>(null);
  const armR = useRef<Group>(null);
  const cur = useRef({ drop: SIT_DROP, hl: -PI / 2, hr: -PI / 2, kl: PI / 2, kr: PI / 2, al: -1.1, ar: -1.1, az: 0 });
  const { look } = agent;

  useFrame((state, delta) => {
    const g = root.current;
    if (!g) return;
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime + index * 1.7;
    g.position.set(agent.x, 0, agent.z);
    g.rotation.y = agent.rot;

    // where each joint wants to be for the current pose
    let drop = 0, hl = 0, hr = 0, kl = 0, kr = 0, al = 0.05, ar = 0.05, az = 0, bob = 0, nod = 0;
    if (agent.pose === "walk") {
      const p = agent.walkPhase;
      hl = Math.sin(p) * 0.65;
      hr = -Math.sin(p) * 0.65;
      kl = Math.max(0, Math.cos(p)) * 0.9;
      kr = Math.max(0, -Math.cos(p)) * 0.9;
      al = -Math.sin(p) * 0.55;
      ar = Math.sin(p) * 0.55;
      bob = Math.abs(Math.sin(p)) * 0.045;
    } else {
      if (agent.pose === "sit") {
        drop = SIT_DROP;
        hl = hr = -PI / 2;
        kl = kr = PI / 2;
        al = ar = -0.45;
      }
      if (agent.anim === "type") {
        al = -1.12 + Math.sin(t * 11) * 0.07;
        ar = -1.12 + Math.sin(t * 11 + 2) * 0.07;
        nod = Math.sin(t * 0.7) * 0.06;
      } else if (agent.anim === "phone") {
        al = -1.05;
        ar = -2.6;
        az = 0.45;
        nod = Math.sin(t * 2.2) * 0.05;
      } else if (agent.anim === "talk") {
        ar = -1.1 + Math.sin(t * 5) * 0.3;
        al = -0.25 + Math.sin(t * 3.1) * 0.12;
        nod = Math.sin(t * 4) * 0.07;
      } else {
        bob = Math.sin(t * 1.6) * 0.008;
      }
    }
    const c = cur.current;
    const k = 1 - Math.exp(-LIMB_EASE * dt);
    c.drop += (drop - c.drop) * k;
    c.hl += (hl - c.hl) * k;
    c.hr += (hr - c.hr) * k;
    c.kl += (kl - c.kl) * k;
    c.kr += (kr - c.kr) * k;
    c.al += (al - c.al) * k;
    c.ar += (ar - c.ar) * k;
    c.az += (az - c.az) * k;
    if (body.current) body.current.position.y = bob - c.drop;
    if (hipL.current) hipL.current.rotation.x = c.hl;
    if (hipR.current) hipR.current.rotation.x = c.hr;
    if (kneeL.current) kneeL.current.rotation.x = c.kl;
    if (kneeR.current) kneeR.current.rotation.x = c.kr;
    if (armL.current) armL.current.rotation.x = c.al;
    if (armR.current) {
      armR.current.rotation.x = c.ar;
      armR.current.rotation.z = c.az;
    }
    if (head.current) {
      head.current.rotation.x = nod;
      head.current.rotation.y = agent.anim === "type" ? Math.sin(t * 0.5) * 0.12 : 0;
    }
    if (eyes.current) eyes.current.scale.y = t % 3.7 < 0.13 ? 0.15 : 1;
    if (mouth.current) {
      const speaking = agent.bubble !== null || agent.anim === "talk" || agent.anim === "phone";
      mouth.current.scale.y = speaking ? 0.7 + Math.abs(Math.sin(t * 9)) * 1.3 : 1;
    }
  });

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 4) return;
    e.stopPropagation();
    setFocus({ kind: "agent", id: agent.id });
  };

  return (
    <group
      ref={root}
      onClick={onClick}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        document.body.style.cursor = "";
      }}
    >
      {selected && (
        <mesh rotation-x={-PI / 2} position={[0, 0.03, 0]}>
          <ringGeometry args={[0.5, 0.62, 40]} />
          <meshBasicMaterial color="#ffd166" toneMapped={false} />
        </mesh>
      )}
      {/* generous invisible target so small figures are easy to click */}
      <mesh position={[0, 1, 0]} visible={false}>
        <cylinderGeometry args={[0.5, 0.5, 2.1, 8]} />
      </mesh>
      <group ref={body}>
        <Leg side={1} pants={look.pants} hipRef={hipL} kneeRef={kneeL} />
        <Leg side={-1} pants={look.pants} hipRef={hipR} kneeRef={kneeR} />
        <mesh position={[0, 0.72, 0]} scale={[1, 0.7, 0.8]} castShadow>
          <sphereGeometry args={[0.25, 16, 12]} />
          <meshStandardMaterial color={look.pants} roughness={0.85} />
        </mesh>
        <mesh position={[0, 1.0, 0]} scale={[1, 1, 0.78]} castShadow>
          <capsuleGeometry args={[0.25, 0.32, 8, 16]} />
          <meshStandardMaterial color={look.shirt} roughness={0.8} />
        </mesh>
        <Arm side={1} shirt={look.shirt} skin={look.skin} armRef={armL} />
        <Arm side={-1} shirt={look.shirt} skin={look.skin} armRef={armR} />
        <mesh position={[0, 1.36, 0]}>
          <cylinderGeometry args={[0.085, 0.1, 0.12, 12]} />
          <meshStandardMaterial color={look.skin} roughness={0.7} />
        </mesh>
        <group ref={head} position={[0, 1.64, 0]}>
          <mesh scale={[1, 1.04, 0.97]} castShadow>
            <sphereGeometry args={[0.3, 28, 20]} />
            <meshStandardMaterial color={look.skin} roughness={0.65} />
          </mesh>
          <Hair style={look.hairStyle} color={look.hair} />
          <group ref={eyes} position={[0, 0.02, 0.275]}>
            {[-0.105, 0.105].map((x) => (
              <mesh key={x} position={[x, 0, 0]} scale={[1, 1.25, 0.5]}>
                <sphereGeometry args={[0.036, 10, 8]} />
                <meshStandardMaterial color="#231c2b" roughness={0.3} />
              </mesh>
            ))}
          </group>
          {[-0.17, 0.17].map((x) => (
            <mesh key={x} position={[x, -0.07, 0.235]} scale={[1, 0.7, 0.4]}>
              <sphereGeometry args={[0.05, 10, 8]} />
              <meshStandardMaterial color="#f08f8a" transparent opacity={0.55} roughness={0.9} />
            </mesh>
          ))}
          <mesh ref={mouth} position={[0, -0.11, 0.283]} rotation-z={PI}>
            <torusGeometry args={[0.05, 0.013, 6, 14, PI]} />
            <meshStandardMaterial color="#7a2f38" roughness={0.6} />
          </mesh>
          {look.glasses &&
            [-0.105, 0.105].map((x) => (
              <mesh key={x} position={[x, 0.02, 0.29]}>
                <torusGeometry args={[0.062, 0.011, 6, 18]} />
                <meshStandardMaterial color="#2a2740" roughness={0.4} />
              </mesh>
            ))}
          {look.headset && (
            <>
              <mesh rotation-y={PI / 2} position={[0, 0.02, 0]}>
                <torusGeometry args={[0.33, 0.022, 6, 20, PI]} />
                <meshStandardMaterial color="#2a2740" roughness={0.4} />
              </mesh>
              <mesh position={[0.32, 0, 0]} scale={[0.5, 1, 1]}>
                <sphereGeometry args={[0.085, 12, 10]} />
                <meshStandardMaterial color="#2a2740" roughness={0.4} />
              </mesh>
              <mesh position={[0.28, -0.11, 0.14]} rotation-x={1.0}>
                <cylinderGeometry args={[0.012, 0.012, 0.26, 6]} />
                <meshStandardMaterial color="#2a2740" roughness={0.4} />
              </mesh>
            </>
          )}
        </group>
      </group>
    </group>
  );
}
