import { PALETTES } from "../theme";
import type { ThreeEvent } from "@react-three/fiber";
import { useMemo } from "react";
import { BOUNDS, ROOMS, WALLS, type Room, type WallSeg } from "../sim/layout";
import { useOffice } from "../store";
import { floorTexture, logoTexture } from "./textures";

const T = 0.2; // wall thickness
const H = 2.8; // full wall height
const GLASS_TOP = 2.3;




function Wall({ seg }: { seg: WallSeg }) {
  const palette = PALETTES[useOffice((s) => s.theme)];
  const WALL = palette.wall;
  const TRIM = palette.trim;
  const len = seg.b - seg.a;
  const mid = (seg.a + seg.b) / 2;
  const pos = (y: number): [number, number, number] => (seg.axis === "x" ? [mid, y, seg.c] : [seg.c, y, mid]);
  const size = (h: number, t: number): [number, number, number] => (seg.axis === "x" ? [len, h, t] : [t, h, len]);
  if (seg.kind === "solid") {
    return (
      <group>
        <mesh position={pos(H / 2)} castShadow receiveShadow>
          <boxGeometry args={size(H, T)} />
          <meshStandardMaterial color={WALL} roughness={0.92} />
        </mesh>
        <mesh position={pos(H + 0.04)}>
          <boxGeometry args={size(0.08, T + 0.06)} />
          <meshStandardMaterial color={TRIM} roughness={0.6} />
        </mesh>
      </group>
    );
  }
  if (seg.kind === "stub") {
    return (
      <mesh position={pos(0.16)} receiveShadow>
        <boxGeometry args={size(0.32, T)} />
        <meshStandardMaterial color={TRIM} roughness={0.7} />
      </mesh>
    );
  }
  const base = seg.kind === "half" ? 1.0 : 0.14;
  return (
    <group>
      <mesh position={pos(base / 2)} castShadow receiveShadow>
        <boxGeometry args={size(base, T * 0.8)} />
        <meshStandardMaterial color={seg.kind === "half" ? WALL : TRIM} roughness={0.9} />
      </mesh>
      <mesh position={pos((base + GLASS_TOP) / 2)}>
        <boxGeometry args={size(GLASS_TOP - base, 0.05)} />
        <meshStandardMaterial color={palette.glass} transparent opacity={palette.glassOpacity} roughness={0.05} metalness={0.2} depthWrite={false} />
      </mesh>
      <mesh position={pos(GLASS_TOP + 0.03)}>
        <boxGeometry args={size(0.06, 0.09)} />
        <meshStandardMaterial color={TRIM} roughness={0.5} metalness={0.3} />
      </mesh>
    </group>
  );
}

function RoomFloor({ room }: { room: Room }) {
  const palette = PALETTES[useOffice((s) => s.theme)];
  const setFocus = useOffice((s) => s.setFocus);
  const w = room.x1 - room.x0;
  const d = room.z1 - room.z0;
  const map = useMemo(() => floorTexture(room.floor, w, d), [room.floor, w, d]);
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 4) return; // that was a drag of the map, not a click
    e.stopPropagation();
    setFocus({ kind: "room", id: room.id });
  };
  return (
    <mesh rotation-x={-Math.PI / 2} position={[(room.x0 + room.x1) / 2, 0.012, (room.z0 + room.z1) / 2]} receiveShadow onClick={onClick}>
      <planeGeometry args={[w - 0.1, d - 0.1]} />
      <meshStandardMaterial color={palette.floorTint} map={map} roughness={room.floor.startsWith("wood") ? 0.55 : 0.95} />
    </mesh>
  );
}

/** Painted or panelled feature walls behind some rooms. */
const FEATURE: { x0: number; x1: number; color: string }[] = [
  { x0: -15, x1: -10, color: "#4b3aa8" },
  { x0: 2, x1: 9, color: "#35508f" },
  { x0: 9, x1: 15, color: "#8a6a4a" },
];

export function Building() {
  const theme = useOffice((s) => s.theme);
  const palette = PALETTES[theme];
  const W = BOUNDS.x1 - BOUNDS.x0;
  const D = BOUNDS.z1 - BOUNDS.z0;
  const corridor = useMemo(() => floorTexture("corridor", W, D), [W, D]);
  const logo = useMemo(() => logoTexture(), []);
  return (
    <group>
      {/* the slab the whole office stands on */}
      <mesh position={[0, -0.3, 0]} receiveShadow castShadow>
        <boxGeometry args={[W + 1, 0.6, D + 1]} />
        <meshStandardMaterial color={palette.slab} roughness={0.75} />
      </mesh>

      {theme === "dark" && (
        <group>
          {[
            { p: [0, -0.32, D / 2 + 0.51],
              g: [W + 1.04, 0.065, 0.045],
              c: "#FF329B" },
            { p: [0, -0.32, -D / 2 - 0.51],
              g: [W + 1.04, 0.065, 0.045],
              c: "#648CFF" },
            { p: [-W / 2 - 0.51, -0.32, 0],
              g: [0.045, 0.065, D + 1.04],
              c: "#8957FF" },
            { p: [W / 2 + 0.51, -0.32, 0],
              g: [0.045, 0.065, D + 1.04],
              c: "#FFAD55" }
          ].map((edge, i) => (
            <mesh
              key={i}
              position={edge.p as [number, number, number]}
            >
              <boxGeometry
                args={edge.g as [number, number, number]}
              />
              <meshBasicMaterial
                color={edge.c}
                toneMapped={false}
              />
            </mesh>
          ))}
        </group>
      )}

      {/* glowing edge under the slab */}
      <mesh position={[0, -0.62, 0]}>
        <boxGeometry args={[W + 1.3, 0.06, D + 1.3]} />
        <meshBasicMaterial color={palette.neonCyan} toneMapped={false} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.002, 0]} receiveShadow>
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial color={palette.floorTint} map={corridor} roughness={0.85} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.7, 0]} receiveShadow>
        <planeGeometry args={[120, 120]} />
        <shadowMaterial opacity={palette.shadow[1]} color={palette.shadow[0]} />
      </mesh>

      {ROOMS.map((r) => (
        <RoomFloor key={r.id} room={r} />
      ))}
      {WALLS.map((w, i) => (
        <Wall key={i} seg={w} />
      ))}

      {FEATURE.map((f, i) => (
        <mesh key={f.x0} position={[(f.x0 + f.x1) / 2, H / 2, -11.88]} receiveShadow>
          <boxGeometry args={[f.x1 - f.x0 - 0.3, H - 0.1, 0.05]} />
          <meshStandardMaterial color={theme === "dark" ? palette.feature[i] : f.color} roughness={0.85} />
        </mesh>
      ))}
      {/* warm indirect light along the top of the back walls */}
      <mesh position={[0, H - 0.14, -11.84]}>
        <boxGeometry args={[W - 0.4, 0.05, 0.05]} />
        <meshBasicMaterial color={palette.cove} toneMapped={false} />
      </mesh>
      <mesh position={[-14.84, H - 0.14, 0]}>
        <boxGeometry args={[0.05, 0.05, D - 0.4]} />
        <meshBasicMaterial color={palette.cove} toneMapped={false} />
      </mesh>

      {/* reception: brand wall with the AI Office Prospect sign */}
      <mesh position={[-14.87, H / 2, 1]} receiveShadow>
        <boxGeometry args={[0.06, H - 0.1, 6.8]} />
        <meshStandardMaterial color={palette.brandWall} roughness={0.8} />
      </mesh>
      <mesh position={[-14.82, 1.95, 0.5]} rotation-y={Math.PI / 2}>
        <planeGeometry args={[3.6, 0.9]} />
        <meshBasicMaterial map={logo} transparent toneMapped={false} />
      </mesh>
      <mesh position={[-14.83, 1.3, 0.5]}>
        <boxGeometry args={[0.03, 0.04, 3.4]} />
        <meshBasicMaterial color={palette.signLine} toneMapped={false} />
      </mesh>
    </group>
  );
}
