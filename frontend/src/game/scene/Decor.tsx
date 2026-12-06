import { useLayoutEffect, useMemo, useRef } from "react";
import { AdditiveBlending, CanvasTexture, Color, Matrix4, Quaternion, Vector3, type InstancedMesh } from "three";
import { STATIONS, type Station } from "../sim/layout";
import { Model } from "./Model";
import { screenTexture, type ScreenKind } from "./textures";

const PI = Math.PI;
const WOOD = "#b8794f";
const CREAM = "#f6f1e8";
const DARK = "#262a44";

function Screen({ kind, w, h }: { kind: ScreenKind; w: number; h: number }) {
  const map = useMemo(() => screenTexture(kind), [kind]);
  return (
    <mesh>
      <planeGeometry args={[w, h]} />
      <meshBasicMaterial map={map} toneMapped={false} />
    </mesh>
  );
}

/** A desk monitor. Its screen faces local -z, toward whoever sits at the desk. */
function Monitor({ kind, x = 0 }: { kind: ScreenKind; x?: number }) {
  return (
    <group position={[x, 0, 0]}>
      <mesh position={[0, 0.015, 0]} castShadow>
        <cylinderGeometry args={[0.13, 0.15, 0.03, 20]} />
        <meshStandardMaterial color={DARK} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.14, 0.02]}>
        <boxGeometry args={[0.05, 0.26, 0.04]} />
        <meshStandardMaterial color={DARK} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.4, 0]} castShadow>
        <boxGeometry args={[0.74, 0.46, 0.05]} />
        <meshStandardMaterial color={DARK} roughness={0.4} />
      </mesh>
      <group position={[0, 0.4, -0.027]} rotation-y={PI}>
        <Screen kind={kind} w={0.68} h={0.4} />
      </group>
    </group>
  );
}

const SCREEN_BY_ROOM: Partial<Record<Station["room"], ScreenKind>> = {
  gerencia: "dash",
  coordenacao: "kanban",
  pesquisa: "sheet",
  inteligencia: "dash",
  gestao: "dash",
  prospeccao: "chat",
  relacionamento: "chat",
  crm: "sheet",
  marketing: "mood",
};

/** Hanging globe lamps, one or two per room. */
const GLOBES: [number, number][] = [
  [-12.5, -7.2], [-7.5, -8.4], [-1.5, -8], [5.5, -8], [12, -7], [-11.6, 0.6], [-5.5, 0.3], [1, 0.3], [6.75, 0.3], [12.25, 0.3],
  [-12, 9.45], [-10, 9.45], [-5.2, 9.3], [-2.2, 8.7], [3.4, 8.4], [9.2, 9.6], [12.6, 10.4],
];

const MUGS = ["#6d4cf0", "#ffd166", "#f6f1e8", "#3f7cf2"];

/** Desk, chair, monitor and small items for one work seat. */
function Workstation({ s, index }: { s: Station; index: number }) {
  const kind = SCREEN_BY_ROOM[s.room] ?? "code";
  const dual = s.room === "inteligencia" || s.room === "gestao";
  return (
    <group position={[s.seat[0], 0, s.seat[1]]} rotation-y={s.rot}>
      <Model name="chairC" x={0} z={-0.05} />
      <group position={[0, 0, 1.0]}>
        <Model name="tableLong" x={0} z={0} s={[0.63, 0.8, 0.5]} />
        <group position={[0, 0.8, 0.18]}>
          {dual ? (
            <>
              <Monitor kind={kind} x={-0.4} />
              <Monitor kind="code" x={0.4} />
            </>
          ) : (
            <Monitor kind={kind} />
          )}
        </group>
        <mesh position={[0, 0.815, -0.2]} castShadow>
          <boxGeometry args={[0.5, 0.025, 0.17]} />
          <meshStandardMaterial color="#e9e4da" roughness={0.6} />
        </mesh>
        <mesh position={[0.7, 0.86, -0.1]} castShadow>
          <cylinderGeometry args={[0.055, 0.05, 0.12, 14]} />
          <meshStandardMaterial color={MUGS[index % MUGS.length] ?? CREAM} roughness={0.5} />
        </mesh>
        {index % 3 === 0 && <Model name="cactusSmall" x={-0.72} z={0.15} y={0.8} s={0.55} />}
        {index % 3 === 1 && <Model name="bookSet" x={-0.68} z={0.2} y={0.94} s={0.55} rot={0.3} />}
      </group>
    </group>
  );
}

const GREENS = ["#3f8a52", "#4f9d5d", "#2f7a4a", "#62ad63", "#7abf6a"];

interface Leaf {
  x: number;
  y: number;
  z: number;
  tilt: number;
  turn: number;
  len: number;
  wide: number;
}

/** A clump of leaf blades drawn as one instanced mesh. */
function Leaves({ leaves, seed }: { leaves: Leaf[]; seed: number }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new Matrix4();
    const q = new Quaternion();
    const dir = new Vector3();
    const up = new Vector3(0, 1, 0);
    const pos = new Vector3();
    const scl = new Vector3();
    const col = new Color();
    leaves.forEach((l, i) => {
      dir.set(Math.sin(l.tilt) * Math.cos(l.turn), Math.cos(l.tilt), Math.sin(l.tilt) * Math.sin(l.turn));
      q.setFromUnitVectors(up, dir);
      pos.set(l.x, l.y, l.z).addScaledVector(dir, l.len / 2);
      scl.set(l.wide, l.len / 2, l.wide * 0.3);
      mesh.setMatrixAt(i, m.compose(pos, q, scl));
      mesh.setColorAt(i, col.set(GREENS[(i + seed) % GREENS.length] ?? "#3f8a52"));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [leaves, seed]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, leaves.length]} castShadow>
      <sphereGeometry args={[1, 10, 8]} />
      <meshStandardMaterial roughness={0.7} />
    </instancedMesh>
  );
}

const frac = (n: number) => n - Math.floor(n);
const noise = (seed: number, i: number) => frac(Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453);

function clump(seed: number, count: number, x: number, y: number, z: number, minTilt: number, maxTilt: number, len: number, wide: number): Leaf[] {
  return Array.from({ length: count }, (_, i) => ({
    x,
    y,
    z,
    tilt: minTilt + (maxTilt - minTilt) * noise(seed, i),
    turn: (i / count) * Math.PI * 2 + noise(seed, i + 50) * 0.8,
    len: len * (0.75 + noise(seed, i + 100) * 0.5),
    wide: wide * (0.8 + noise(seed, i + 150) * 0.4),
  }));
}

function Plant({ x, z, y = 0, tall = false, pot = CREAM }: { x: number; z: number; y?: number; tall?: boolean; pot?: string }) {
  const seed = Math.round(x * 7 + z * 13);
  const leaves = useMemo(
    () =>
      tall
        ? [...clump(seed, 9, 0, 1.0, 0, 0.35, 1.15, 0.75, 0.15), ...clump(seed + 3, 5, 0, 1.05, 0, 0.05, 0.4, 0.7, 0.13)]
        : [...clump(seed, 8, 0, 0.36, 0, 0.3, 0.95, 0.6, 0.12), ...clump(seed + 3, 4, 0, 0.38, 0, 0.02, 0.3, 0.7, 0.11)],
    [seed, tall],
  );
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, 0.2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.27, 0.2, 0.4, 20]} />
        <meshStandardMaterial color={pot} roughness={0.7} />
      </mesh>
      {tall && (
        <mesh position={[0, 0.72, 0]}>
          <cylinderGeometry args={[0.04, 0.06, 0.7, 8]} />
          <meshStandardMaterial color="#6b4a33" roughness={0.9} />
        </mesh>
      )}
      <Leaves leaves={leaves} seed={seed} />
    </group>
  );
}

/** A long planter that separates an open area from the corridor. */
function Planter({ x0, x1, z }: { x0: number; x1: number; z: number }) {
  const seed = Math.round(x0 * 5 + z * 11);
  const leaves = useMemo(() => {
    const n = Math.max(1, Math.round((x1 - x0) / 0.5));
    return Array.from({ length: n }, (_, i) => clump(seed + i, 6, x0 + ((i + 0.5) * (x1 - x0)) / n, 0.5, z, 0.1, 0.85, 0.55, 0.11)).flat();
  }, [seed, x0, x1, z]);
  return (
    <group>
      <mesh position={[(x0 + x1) / 2, 0.28, z]} castShadow receiveShadow>
        <boxGeometry args={[x1 - x0, 0.56, 0.5]} />
        <meshStandardMaterial color={WOOD} roughness={0.7} />
      </mesh>
      <mesh position={[(x0 + x1) / 2, 0.03, z]}>
        <boxGeometry args={[x1 - x0 + 0.06, 0.04, 0.56]} />
        <meshBasicMaterial color="#ffe2b0" toneMapped={false} />
      </mesh>
      <Leaves leaves={leaves} seed={seed} />
    </group>
  );
}

let haloTexture: CanvasTexture | null = null;
function halo(): CanvasTexture {
  if (!haloTexture) {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d");
    if (g) {
      const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
      grad.addColorStop(0, "rgba(255, 226, 170, 0.85)");
      grad.addColorStop(0.4, "rgba(255, 210, 140, 0.28)");
      grad.addColorStop(1, "rgba(255, 200, 120, 0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, 128, 128);
    }
    haloTexture = new CanvasTexture(c);
  }
  return haloTexture;
}

/** A glowing globe: hanging from a cord, or standing on a small base. */
function Globe({ x, z, y = 2.55, table = false }: { x: number; z: number; y?: number; table?: boolean }) {
  const r = table ? 0.15 : 0.24;
  return (
    <group position={[x, y, z]}>
      {table ? (
        <mesh position={[0, 0.03, 0]}>
          <cylinderGeometry args={[0.09, 0.11, 0.06, 14]} />
          <meshStandardMaterial color={WOOD} roughness={0.6} />
        </mesh>
      ) : (
        <mesh position={[0, r + 1.0, 0]}>
          <cylinderGeometry args={[0.012, 0.012, 2.0, 5]} />
          <meshStandardMaterial color={DARK} />
        </mesh>
      )}
      <mesh position={[0, table ? r + 0.05 : 0, 0]}>
        <sphereGeometry args={[r, 20, 16]} />
        <meshBasicMaterial color="#fff0cf" toneMapped={false} />
      </mesh>
      <sprite position={[0, table ? r + 0.05 : 0, 0]} scale={r * 7}>
        <spriteMaterial map={halo()} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
      </sprite>
    </group>
  );
}

function Beanbag({ x, z, color }: { x: number; z: number; color: string }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.3, 0]} scale={[1, 0.55, 1]} castShadow receiveShadow>
        <sphereGeometry args={[0.62, 24, 16]} />
        <meshStandardMaterial color={color} roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.5, -0.22]} scale={[0.85, 0.6, 0.6]} castShadow>
        <sphereGeometry args={[0.55, 20, 14]} />
        <meshStandardMaterial color={color} roughness={0.95} />
      </mesh>
    </group>
  );
}

/** A framed screen or pin board. Faces +z before rotation. */
function Board({ x, y, z, rot = 0, w, h, kind, legs = false }: { x: number; y: number; z: number; rot?: number; w: number; h: number; kind: ScreenKind; legs?: boolean }) {
  return (
    <group position={[x, y, z]} rotation-y={rot}>
      <mesh castShadow>
        <boxGeometry args={[w + 0.12, h + 0.12, 0.06]} />
        <meshStandardMaterial color={DARK} roughness={0.5} />
      </mesh>
      <group position={[0, 0, 0.032]}>
        <Screen kind={kind} w={w} h={h} />
      </group>
      {legs &&
        [-w / 2 + 0.15, w / 2 - 0.15].map((lx) => (
          <mesh key={lx} position={[lx, -h / 2 - (y - h / 2) / 2, -0.05]} castShadow>
            <boxGeometry args={[0.06, y - h / 2, 0.06]} />
            <meshStandardMaterial color={WOOD} roughness={0.7} />
          </mesh>
        ))}
    </group>
  );
}

function Counter({ x, z, w, d, accent = false }: { x: number; z: number; w: number; d: number; accent?: boolean }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.48, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, 0.96, d]} />
        <meshStandardMaterial color={CREAM} roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.99, 0]} castShadow>
        <boxGeometry args={[w + 0.1, 0.07, d + 0.1]} />
        <meshStandardMaterial color={WOOD} roughness={0.55} />
      </mesh>
      {accent && (
        <>
          <mesh position={[w / 2 + 0.02, 0.5, 0]}>
            <boxGeometry args={[0.04, 0.7, d - 0.3]} />
            <meshStandardMaterial color="#5b3fe0" roughness={0.6} />
          </mesh>
          <mesh position={[w / 2 + 0.03, 0.08, 0]}>
            <boxGeometry args={[0.03, 0.04, d - 0.1]} />
            <meshBasicMaterial color="#ffd166" toneMapped={false} />
          </mesh>
        </>
      )}
    </group>
  );
}

export function Decor() {
  const desks = STATIONS.filter((s) => s.kind === "desk");
  const seats = STATIONS.filter((s) => s.kind === "seat");
  return (
    <group>
      {desks.map((s, i) => (
        <Workstation key={s.id} s={s} index={i} />
      ))}
      {seats.map((s) => (
        <Model key={s.id} name="chairA" x={s.seat[0]} z={s.seat[1]} rot={s.rot} />
      ))}

      {/* Recepção */}
      <Counter x={-13.45} z={0.5} w={0.75} d={2.6} accent />
      <Model name="chairC" x={-14.25} z={0.5} rot={PI / 2} />
      <group position={[-13.45, 1.03, 0.2]} rotation-y={PI / 2}>
        <Monitor kind="sheet" />
      </group>
      <Model name="cactusSmall" x={-13.45} z={1.45} y={1.03} s={0.6} />
      <Model name="couch" x={-9.8} z={2.3} rot={-PI / 2} variant="brand" />
      <Model name="rugOval" x={-11.1} z={2.3} rot={PI / 2} variant="violet" shadow={false} />
      <Model name="tableLow" x={-11.05} z={2.3} rot={PI / 2} s={0.5} />
      <Model name="lampStanding" x={-9.65} z={0.3} />
      <Plant x={-14.35} z={-1.95} tall pot="#5b3fe0" />
      <Plant x={-14.35} z={3.95} tall />
      <Plant x={-9.6} z={4.0} />

      {/* Gerência */}
      <Model name="chairA" x={-13.15} z={-7.9} rot={PI} />
      <Model name="chairA" x={-11.85} z={-7.9} rot={PI} />
      <Model name="cabinetMedium" x={-13.7} z={-11.35} />
      <Model name="frameLargeB" x={-11.2} z={-11.84} y={1.85} s={0.75} />
      <Model name="lampStanding" x={-10.5} z={-11.45} />
      <Plant x={-14.4} z={-5.7} tall />

      {/* Coordenação */}
      <Board x={-6.4} y={1.7} z={-11.84} w={2.3} h={1.4} kind="kanban" />
      <Model name="tableSmall" x={-6.3} z={-8.1} />
      <Model name="stool" x={-5.55} z={-8.1} />
      <Model name="stool" x={-6.3} z={-7.3} />
      <Plant x={-9.5} z={-5.65} />

      {/* Pesquisa e Mapeamento */}
      <Board x={1.0} y={1.7} z={-11.84} w={1.6} h={1.2} kind="map" />
      <Model name="shelf" x={-2.15} z={-11.88} y={2.0} />
      <Model name="cabinetSmall" x={1.45} z={-9.3} rot={-PI / 2} />
      <Model name="rugRect" x={-1.5} z={-7.4} s={0.8} variant="violet" shadow={false} />
      <Plant x={-4.45} z={-5.65} tall />

      {/* Inteligência Comercial */}
      <Board x={8.1} y={1.7} z={-11.84} w={1.5} h={1.2} kind="dash" />
      <Model name="frameMedium" x={5.0} z={-11.84} y={2.05} />
      <Model name="armchair" x={8.2} z={-6.7} rot={-PI / 2} />
      <Plant x={2.55} z={-5.65} />

      {/* Gestão e Indicadores */}
      <Board x={12} y={1.75} z={-11.84} w={3.8} h={1.7} kind="dash" />
      <Model name="cabinetMedium" x={14.4} z={-7.2} rot={-PI / 2} />
      <Plant x={9.55} z={-11.35} tall />
      <Plant x={14.4} z={-11.35} pot="#5b3fe0" />

      {/* Prospecção e Atendimento */}
      <Model name="cabinetSmall" x={-2.55} z={-0.9} rot={-PI / 2} />
      <Model name="rugRect" x={-5.5} z={0.5} s={0.9} variant="violet" shadow={false} />
      <Plant x={-8.45} z={-1.95} tall />

      {/* Relacionamento e Follow-up */}
      <Model name="armchair" x={3.15} z={-1.3} rot={-PI / 2} />
      <Model name="rugOval" x={1} z={0.6} s={0.75} shadow={false} />
      <Plant x={-1.45} z={-1.95} />

      {/* CRM e Operações */}
      <Model name="cabinetMedium" x={8.95} z={-1.1} rot={-PI / 2} />
      <Plant x={4.55} z={-1.95} tall pot="#5b3fe0" />

      {/* Marketing */}
      <Board x={13.9} y={1.35} z={-1.9} w={1.7} h={1.1} kind="mood" legs />
      <Model name="stool" x={12.3} z={-0.5} />
      <Model name="rugRect" x={12.2} z={0.6} s={0.8} shadow={false} />
      <Plant x={10.05} z={-1.95} />

      {/* Sala de Reuniões */}
      <Model name="tableLong" x={-11} z={9.45} s={[1.0, 0.8, 0.62]} />
      <Board x={-14.84} y={1.6} z={9.45} rot={PI / 2} w={2.6} h={1.5} kind="tv" />
      <Plant x={-14.35} z={11.35} tall />
      <Plant x={-14.35} z={7.1} />

      {/* Copa e Cafeteria: coffee bar against a purple wall */}
      <mesh position={[-6.87, 1.4, 9.25]} receiveShadow>
        <boxGeometry args={[0.06, 2.7, 5.3]} />
        <meshStandardMaterial color="#5b3fe0" roughness={0.8} />
      </mesh>
      <group position={[-6.4, 0, 9.3]} rotation-y={PI / 2}>
        <Counter x={0} z={0} w={3.6} d={0.75} />
      </group>
      <Model name="shelf" x={-6.84} z={8.5} y={1.75} rot={PI / 2} s={0.7} />
      <Model name="shelf" x={-6.84} z={10.3} y={2.05} rot={PI / 2} s={0.7} />
      <mesh position={[-6.45, 1.3, 8.4]} castShadow>
        <boxGeometry args={[0.45, 0.55, 0.5]} />
        <meshStandardMaterial color={DARK} roughness={0.35} metalness={0.3} />
      </mesh>
      <mesh position={[-6.21, 1.2, 8.4]}>
        <boxGeometry args={[0.03, 0.05, 0.3]} />
        <meshBasicMaterial color="#ffd166" toneMapped={false} />
      </mesh>
      {[9.0, 9.25, 9.5, 10.4].map((cz, i) => (
        <mesh key={cz} position={[-6.35, 1.09, cz]} castShadow>
          <cylinderGeometry args={[0.06, 0.05, 0.13, 14]} />
          <meshStandardMaterial color={MUGS[i % MUGS.length] ?? CREAM} roughness={0.5} />
        </mesh>
      ))}
      <Plant x={-6.45} z={10.8} y={0.72} />
      <Plant x={-6.4} z={11.5} tall pot="#5b3fe0" />
      <group position={[-0.1, 0, 11.3]}>
        <mesh position={[0, 0.95, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.85, 1.9, 0.8]} />
          <meshStandardMaterial color="#dfe3ea" roughness={0.35} metalness={0.4} />
        </mesh>
        <mesh position={[-0.3, 1.1, -0.42]}>
          <boxGeometry args={[0.05, 0.6, 0.04]} />
          <meshStandardMaterial color={DARK} />
        </mesh>
      </group>
      <Model name="tableSmall" x={-1.1} z={8.7} s={[0.8, 0.95, 0.8]} />
      <Model name="stool" x={-0.35} z={8.7} s={[0.7, 1.1, 0.7]} />
      <Model name="stool" x={-1.1} z={9.5} s={[0.7, 1.1, 0.7]} />
      <Planter x0={-6.7} x1={-4.7} z={6.45} />
      <Planter x0={-1.3} x1={0.7} z={6.45} />

      {/* Lounge */}
      <Model name="couch" x={2.05} z={9.35} rot={PI / 2} variant="brand" />
      <Model name="rugRect" x={4.35} z={9.35} rot={PI / 2} variant="violet" shadow={false} />
      <Model name="tableLow" x={4.3} z={9.35} rot={PI / 2} s={0.6} />
      <Model name="armchair" x={4.3} z={11.15} rot={PI} />
      <Model name="couch" x={10.55} z={7.45} variant="brand" />
      <Model name="rugOval" x={10.55} z={9.5} s={1.05} variant="violet" shadow={false} />
      <Model name="tableLow" x={10.55} z={9.45} s={0.6} />
      <Model name="armchair" x={13.3} z={9.5} rot={-PI / 2} />
      <Model name="lampStanding" x={12.6} z={7.3} />
      <Model name="cabinetMedium" x={14.4} z={7.6} rot={-PI / 2} />
      <Model name="lampTable" x={14.4} z={7.6} y={0.8} s={0.6} />
      <Plant x={8.8} z={7.15} tall pot="#5b3fe0" />
      <Plant x={14.35} z={11.35} tall />
      <Plant x={1.6} z={11.4} />
      <Beanbag x={6.5} z={10.7} color="#4f9d5d" />
      <Beanbag x={8.1} z={11.1} color="#f2b63c" />
      <Model name="tableSmall" x={7.3} z={9.9} s={0.5} />
      <Globe x={7.3} z={9.9} y={0.5} table />
      <Globe x={4.3} z={9.35} y={0.3} table />
      <Globe x={10.55} z={9.45} y={0.3} table />
      <Globe x={-11.05} z={2.3} y={0.25} table />
      <Globe x={-13.45} z={-0.45} y={1.03} table />
      <Globe x={-12.5} z={-8.6} y={0.8} table />
      {GLOBES.map(([gx, gz]) => (
        <Globe key={`${gx}:${gz}`} x={gx} z={gz} />
      ))}
      <Planter x0={1.4} x1={5.6} z={6.45} />
      <Planter x0={9.4} x1={14.6} z={6.45} />
    </group>
  );
}
