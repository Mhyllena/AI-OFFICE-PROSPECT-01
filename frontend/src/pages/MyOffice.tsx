import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import { OrbitControls, RoundedBox } from "@react-three/drei";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import type { Group as TGroup } from "three";
import Shell from "@/components/Shell";
import { apiGet, apiPut, errMsg } from "@/lib/api";
import type { MyOfficeConfig, OfficeItem } from "@/lib/types";

type V3 = [number, number, number];
const B = ({ p, s, c, r = 0.04 }: { p: V3; s: V3; c: string; r?: number }) => <RoundedBox position={p} args={s} radius={r} smoothness={2} castShadow receiveShadow><meshStandardMaterial color={c} roughness={0.6} /></RoundedBox>;
const Cyl = ({ p, a, c }: { p: V3; a: [number, number, number, number?]; c: string }) => <mesh position={p} castShadow><cylinderGeometry args={[a[0], a[1], a[2], a[3] ?? 16]} /><meshStandardMaterial color={c} roughness={0.6} /></mesh>;
const Ball = ({ p, r, c, e }: { p: V3; r: number; c: string; e?: boolean }) => <mesh position={p} castShadow><sphereGeometry args={[r, 16, 12]} /><meshStandardMaterial color={c} emissive={e ? c : "#000"} emissiveIntensity={e ? 1.2 : 0} /></mesh>;

// Catalog: real 3D models built from primitives. `link` = real platform module opened by the object.
interface Cat { label: string; group: "Mobiliário" | "Equipamentos" | "Decoração"; color: string; draw: (c: string) => React.ReactNode; link?: string; action?: "light" | "bounce" }
const CAT: Record<string, Cat> = {
  desk: { label: "Mesa de escritório", group: "Mobiliário", color: "#e9d5c3", draw: (c) => <><B p={[0, .74, 0]} s={[1.6, .06, .8]} c={c} />{[[-.72, -.32], [.72, -.32], [-.72, .32], [.72, .32]].map(([x, z], i) => <B key={i} p={[x, .37, z]} s={[.06, .74, .06]} c="#cbb7a5" />)}</> },
  ldesk: { label: "Mesa em L", group: "Mobiliário", color: "#f2e6da", draw: (c) => <><B p={[0, .74, 0]} s={[1.8, .06, .7]} c={c} /><B p={[.6, .74, .7]} s={[.6, .06, .8]} c={c} /><B p={[-.8, .37, 0]} s={[.06, .74, .6]} c="#bba" /><B p={[.8, .37, .9]} s={[.5, .74, .06]} c="#bba" /></> },
  chair: { label: "Cadeira de escritório", group: "Mobiliário", color: "#FF8FC1", draw: (c) => <><Cyl p={[0, .22, 0]} a={[.05, .05, .44]} c="#555" /><B p={[0, .48, 0]} s={[.5, .08, .5]} c={c} /><B p={[0, .82, -.22]} s={[.48, .6, .07]} c={c} /></> },
  gamer: { label: "Cadeira gamer", group: "Mobiliário", color: "#8957FF", draw: (c) => <><Cyl p={[0, .22, 0]} a={[.05, .05, .44]} c="#333" /><B p={[0, .5, 0]} s={[.55, .1, .55]} c={c} /><B p={[0, 1, -.24]} s={[.5, .95, .1]} c={c} /><B p={[0, 1.2, -.18]} s={[.3, .14, .06]} c="#FF329B" /></> },
  armchair: { label: "Poltrona", group: "Mobiliário", color: "#FFD7C1", draw: (c) => <><B p={[0, .3, 0]} s={[.9, .4, .8]} c={c} r={.12} /><B p={[0, .65, -.32]} s={[.9, .5, .18]} c={c} r={.08} />{[-.4, .4].map((x) => <B key={x} p={[x, .5, 0]} s={[.14, .3, .8]} c={c} r={.06} />)}</>, action: "bounce" },
  sofa: { label: "Sofá", group: "Mobiliário", color: "#F4C7E1", draw: (c) => <><B p={[0, .3, 0]} s={[2, .4, .85]} c={c} r={.12} /><B p={[0, .68, -.34]} s={[2, .55, .18]} c={c} r={.08} /><B p={[-.5, .58, -.1]} s={[.4, .3, .12]} c="#FFAD55" r={.06} /><B p={[.5, .58, -.1]} s={[.4, .3, .12]} c="#648CFF" r={.06} /></>, action: "bounce" },
  shelf: { label: "Estante (biblioteca)", group: "Mobiliário", color: "#f0e4d7", draw: (c) => <><B p={[0, .9, 0]} s={[1.1, 1.8, .35]} c={c} />{[.45, .9, 1.35].map((y) => <B key={y} p={[0, y, .02]} s={[1, .04, .3]} c="#d9c6b3" />)}{[-.3, -.15, 0, .2].map((x, i) => <B key={i} p={[x, 1.08, .05]} s={[.1, .3, .22]} c={["#FF329B", "#8957FF", "#FFAD55", "#648CFF"][i]} />)}</>, link: "/marketing" },
  cabinet: { label: "Armário", group: "Mobiliário", color: "#eadcf7", draw: (c) => <><B p={[0, .5, 0]} s={[.9, 1, .45]} c={c} /><B p={[0, .5, .23]} s={[.02, .9, .01]} c="#bbb" /></> },
  sidetable: { label: "Mesa de apoio", group: "Mobiliário", color: "#fff", draw: (c) => <><Cyl p={[0, .5, 0]} a={[.3, .3, .04]} c={c} /><Cyl p={[0, .25, 0]} a={[.04, .04, .5]} c="#ccc" /></> },
  pouf: { label: "Puff", group: "Mobiliário", color: "#FF626D", draw: (c) => <Cyl p={[0, .2, 0]} a={[.3, .3, .4, 24]} c={c} />, action: "bounce" },
  laptop: { label: "Notebook (CRM, IA, agentes)", group: "Equipamentos", color: "#c9c9d6", draw: (c) => <><B p={[0, .8, 0]} s={[.5, .02, .34]} c={c} r={.01} /><B p={[0, .96, -.16]} s={[.5, .32, .02]} c={c} r={.01} /><mesh position={[0, .96, -.148]}><planeGeometry args={[.44, .26]} /><meshStandardMaterial color="#FF9ACB" emissive="#FF329B" emissiveIntensity={.5} /></mesh></>, link: "/chat" },
  monitor: { label: "Monitor (dashboard)", group: "Equipamentos", color: "#2b2633", draw: (c) => <><B p={[0, 1.08, 0]} s={[.8, .46, .04]} c={c} r={.01} /><mesh position={[0, 1.08, .022]}><planeGeometry args={[.74, .4]} /><meshStandardMaterial color="#648CFF" emissive="#648CFF" emissiveIntensity={.6} /></mesh><B p={[0, .86, 0]} s={[.06, .14, .06]} c={c} /></>, link: "/dashboard" },
  phone: { label: "Smartphone (abordagens)", group: "Equipamentos", color: "#FF329B", draw: (c) => <B p={[0, .79, 0]} s={[.09, .015, .17]} c={c} r={.01} />, link: "/abordagens" },
  deskphone: { label: "Telefone (contatos)", group: "Equipamentos", color: "#f5f5f5", draw: (c) => <><B p={[0, .8, 0]} s={[.25, .07, .2]} c={c} /><B p={[0, .86, -.03]} s={[.24, .04, .07]} c="#8957FF" /></>, link: "/crm" },
  headset: { label: "Fone de ouvido", group: "Equipamentos", color: "#8957FF", draw: (c) => <mesh position={[0, .85, 0]} rotation-x={Math.PI / 2}><torusGeometry args={[.1, .02, 8, 16, Math.PI]} /><meshStandardMaterial color={c} /></mesh> },
  lamp: { label: "Luminária (interruptor)", group: "Equipamentos", color: "#FFAD55", draw: (c) => <><Cyl p={[0, .9, 0]} a={[.02, .02, .3]} c="#888" /><Cyl p={[0, 1.08, 0]} a={[.06, .14, .14]} c={c} /></>, action: "light" },
  folder: { label: "Pasta de documentos (propostas)", group: "Equipamentos", color: "#FFD7C1", draw: (c) => <B p={[0, .79, 0]} s={[.32, .03, .24]} c={c} r={.01} />, link: "/propostas" },
  calendar: { label: "Agenda / calendário", group: "Decoração", color: "#fff", draw: (c) => <><B p={[0, .86, 0]} s={[.24, .18, .03]} c={c} r={.01} /><B p={[0, .93, .016]} s={[.24, .04, .01]} c="#FF626D" r={.005} /></>, link: "/tarefas" },
  board: { label: "Mural de recados", group: "Decoração", color: "#e8cfa9", draw: (c) => <><B p={[0, 1.5, 0]} s={[1.1, .7, .04]} c={c} />{[[-.3, .1, "#FFAD55"], [.1, -.1, "#F4C7E1"], [.32, .15, "#DCD2FA"]].map(([x, y, col], i) => <B key={i} p={[x as number, 1.5 + (y as number), .03]} s={[.2, .2, .01]} c={col as string} r={.005} />)}</>, link: "/tarefas" },
  mapframe: { label: "Mapa na parede", group: "Decoração", color: "#FF8FC1", draw: (c) => <><B p={[0, 1.6, 0]} s={[.9, .7, .04]} c="#fff" /><Ball p={[0, 1.6, .04]} r={.22} c={c} /></>, link: "/mapa" },
  door: { label: "Porta (escritório coletivo)", group: "Decoração", color: "#c8a2f0", draw: (c) => <><B p={[0, 1.05, 0]} s={[.95, 2.1, .08]} c={c} /><Ball p={[.35, 1, .06]} r={.04} c="#FFAD55" /></>, link: "/" },
  plant: { label: "Planta", group: "Decoração", color: "#5fae7d", draw: (c) => <><Cyl p={[0, .2, 0]} a={[.18, .14, .4]} c="#f3d1c0" /><Ball p={[0, .6, 0]} r={.28} c={c} /><Ball p={[.15, .75, .05]} r={.16} c={c} /></> },
  flowers: { label: "Flores", group: "Decoração", color: "#FF329B", draw: (c) => <><Cyl p={[0, .12, 0]} a={[.08, .06, .24]} c="#fff" />{[[-.05, 0], [.05, .03], [0, -.05]].map(([x, z], i) => <Ball key={i} p={[x, .32, z]} r={.05} c={c} />)}</> },
  frame: { label: "Quadro", group: "Decoração", color: "#DCD2FA", draw: (c) => <><B p={[0, 1.6, 0]} s={[.6, .45, .04]} c="#fff" /><B p={[0, 1.6, .02]} s={[.5, .35, .01]} c={c} r={.005} /></> },
  mirror: { label: "Espelho", group: "Decoração", color: "#dde6ff", draw: (c) => <mesh position={[0, 1.4, 0]}><circleGeometry args={[.35, 32]} /><meshStandardMaterial color={c} metalness={.9} roughness={.05} /></mesh> },
  rug: { label: "Tapete", group: "Decoração", color: "#F4C7E1", draw: (c) => <mesh position={[0, .011, 0]} rotation-x={-Math.PI / 2} receiveShadow><circleGeometry args={[1, 40]} /><meshStandardMaterial color={c} /></mesh> },
  mug: { label: "Caneca", group: "Decoração", color: "#FFAD55", draw: (c) => <Cyl p={[0, .82, 0]} a={[.04, .04, .09]} c={c} /> },
  coffee: { label: "Cafeteira", group: "Decoração", color: "#3b3340", draw: (c) => <><B p={[0, .9, 0]} s={[.22, .3, .2]} c={c} /><Cyl p={[0, .8, .05]} a={[.04, .04, .08]} c="#fff" /></>, action: "bounce" },
  candle: { label: "Vela decorativa", group: "Decoração", color: "#fff3e0", draw: (c) => <><Cyl p={[0, .84, 0]} a={[.04, .04, .12]} c={c} /><Ball p={[0, .93, 0]} r={.02} c="#FFAD55" e /></> },
  plush: { label: "Pelúcia", group: "Decoração", color: "#FFD7C1", draw: (c) => <><Ball p={[0, .3, 0]} r={.2} c={c} /><Ball p={[0, .56, 0]} r={.14} c={c} /><Ball p={[-.1, .68, 0]} r={.05} c={c} /><Ball p={[.1, .68, 0]} r={.05} c={c} /></> },
  clock: { label: "Relógio", group: "Decoração", color: "#fff", draw: (c) => <mesh position={[0, 1.9, 0]}><cylinderGeometry args={[.2, .2, .04, 32]} /><meshStandardMaterial color={c} /></mesh> },
  neon: { label: "Letreiro neon", group: "Decoração", color: "#FF329B", draw: (c) => <mesh position={[0, 1.8, 0]}><torusGeometry args={[.3, .03, 8, 32]} /><meshStandardMaterial color={c} emissive={c} emissiveIntensity={2.5} /></mesh> },
  lights: { label: "Cordão de luz", group: "Decoração", color: "#FFE2A8", draw: (c) => <>{Array.from({ length: 9 }, (_, i) => <Ball key={i} p={[i * .2 - .8, 2.2 - Math.sin(i / 8 * Math.PI) * .15, 0]} r={.035} c={c} e />)}</> },
  books: { label: "Livros", group: "Decoração", color: "#8957FF", draw: (c) => <>{[0, 1, 2].map((i) => <B key={i} p={[i * .07 - .07, .86, 0]} s={[.06, .2, .16]} c={i === 1 ? "#FFAD55" : c} r={.005} />)}</> },
};

const PRESETS: Record<string, { label: string; wall: string; floor: string; trim: string; light: string; items: [string, number, number, number, string?][] }> = {
  lovable: { label: "Lovable Office", wall: "#F4C7E1", floor: "#FFD7C1", trim: "#FF8FC1", light: "#ffe7f2", items: [["ldesk", 0, -2.3, 0], ["gamer", 0, -1.4, Math.PI, "#FF329B"], ["laptop", -.3, -2.4, 0], ["monitor", .4, -2.55, 0], ["phone", .5, -2.2, 0], ["calendar", -.7, -2.5, 0], ["shelf", -3.2, -2.7, 0], ["sofa", 2.2, 1.2, -Math.PI / 2], ["rug", 1, .6, 0], ["plant", -3.2, 2.5, 0], ["board", 1.8, -2.92, 0], ["mapframe", -1.6, -2.92, 0], ["neon", 3.1, -2.9, 0, "#8957FF"], ["door", 3.4, 2.92, Math.PI], ["lamp", -.9, -2.2, 0], ["folder", .1, -2.15, 0], ["deskphone", -1, -2.25, 0]] },
  cozy: { label: "Cozy Office", wall: "#f6e3d3", floor: "#d8b48f", trim: "#c59a74", light: "#ffd9a8", items: [["desk", 0, -2.3, 0, "#c99c74"], ["chair", 0, -1.5, Math.PI, "#FFAD55"], ["laptop", 0, -2.4, 0], ["armchair", 2.4, .6, -Math.PI / 2], ["rug", 1.2, .5, 0, "#e9c8a8"], ["plant", -3, 2.5, 0], ["lights", 0, -2.95, 0], ["coffee", -.6, -2.4, 0], ["mug", .5, -2.2, 0], ["shelf", -3.2, -2.7, 0], ["door", 3.4, 2.92, Math.PI], ["board", 1.8, -2.92, 0], ["mapframe", -1.6, -2.92, 0]] },
  clean: { label: "Clean Office", wall: "#fbfaf7", floor: "#e8dcc8", trim: "#ddd", light: "#ffffff", items: [["desk", 0, -2.3, 0, "#f4efe6"], ["chair", 0, -1.5, Math.PI, "#eee"], ["laptop", 0, -2.4, 0], ["monitor", .5, -2.55, 0], ["plant", 3, -2.5, 0], ["shelf", -3.2, -2.7, 0, "#f7f3ec"], ["door", 3.4, 2.92, Math.PI], ["mapframe", -1.6, -2.92, 0], ["board", 1.8, -2.92, 0]] },
  pink: { label: "Pink Office", wall: "#ffd1e6", floor: "#fbe4ee", trim: "#FF329B", light: "#ffe0f0", items: [["desk", 0, -2.3, 0, "#fff"], ["chair", 0, -1.5, Math.PI], ["laptop", 0, -2.4, 0, "#ffc0dd"], ["flowers", -.6, -2.4, 0], ["plush", 2.6, 1.8, 0], ["sofa", 2.3, .6, -Math.PI / 2, "#FF8FC1"], ["mirror", -3.45, 0, Math.PI / 2], ["neon", 0, -2.95, 0], ["door", 3.4, 2.92, Math.PI], ["shelf", -3.2, -2.7, 0], ["mapframe", -1.6, -2.92, 0]] },
  botanical: { label: "Botanical Office", wall: "#e3efe2", floor: "#b89470", trim: "#7da27d", light: "#fff6e0", items: [["desk", 0, -2.3, 0, "#b98a60"], ["chair", 0, -1.5, Math.PI, "#7da27d"], ["laptop", 0, -2.4, 0], ["plant", -3, 2.4, 0], ["plant", 3, 2.4, 0], ["plant", -3, -2.4, 0], ["flowers", .6, -2.4, 0, "#FFAD55"], ["shelf", 3.2, -2.7, 0, "#b98a60"], ["rug", 0, .5, 0, "#cfe3c8"], ["door", 3.4, 2.92, Math.PI]] },
  neon: { label: "Neon Office", wall: "#231E29", floor: "#18151D", trim: "#FF329B", light: "#8a6bff", items: [["ldesk", 0, -2.3, 0, "#2b2633"], ["gamer", 0, -1.4, Math.PI], ["monitor", -.4, -2.55, 0], ["monitor", .45, -2.55, 0], ["neon", 0, -2.95, 0], ["neon", 3.1, -2.95, 0, "#648CFF"], ["lights", -2, -2.95, 0, "#FF329B"], ["headset", .7, -2.2, 0], ["door", 3.4, 2.92, Math.PI], ["mapframe", -1.8, -2.92, 0]] },
  executive: { label: "Executive Office", wall: "#e9e3dc", floor: "#6b4f3a", trim: "#3d2b20", light: "#fff0d8", items: [["desk", 0, -2.3, 0, "#4a3428"], ["armchair", 0, -1.4, Math.PI, "#2d2a33"], ["laptop", 0, -2.4, 0], ["shelf", -3.2, -2.7, 0, "#4a3428"], ["sofa", 2.3, .8, -Math.PI / 2, "#3a3542"], ["frame", 1.8, -2.92, 0], ["clock", -1.6, -2.92, 0], ["plant", 3, -2.5, 0], ["door", 3.4, 2.92, Math.PI]] },
  gamer: { label: "Gamer Office", wall: "#2c2440", floor: "#1d1a26", trim: "#8957FF", light: "#ff7ad9", items: [["ldesk", 0, -2.3, 0, "#111"], ["gamer", 0, -1.4, Math.PI, "#FF329B"], ["monitor", -.4, -2.55, 0], ["monitor", .45, -2.55, 0], ["headset", .7, -2.2, 0], ["neon", 3, -2.95, 0], ["lights", -1.5, -2.95, 0, "#648CFF"], ["pouf", 2.5, 1.5, 0], ["door", 3.4, 2.92, Math.PI], ["mapframe", -2.6, -2.92, 0]] },
};
const VIEWS: Record<string, string> = { cidade: "#9fc3ff", natureza: "#a8e0b0", dia: "#bfe3ff", "pôr do sol": "#ffb38a", "cidade à noite": "#1e1b3a" };
const SKIN = ["#f6d7c3", "#e8b896", "#c98e6a", "#8d5a3b", "#5a3825"], HAIR = ["#2b1d16", "#6b4423", "#d9a35b", "#f2d16b", "#FF8FC1", "#8957FF"];
const uid = () => Math.random().toString(36).slice(2, 9);
const fromPreset = (k: string): Pick<MyOfficeConfig, "room" | "items" | "lighting"> => { const p = PRESETS[k]; return { room: { wall: p.wall, floor: p.floor, trim: p.trim, view: "dia", wallpaper: "liso" }, lighting: { intensity: 1, color: p.light, night: false, rgb: k === "neon" || k === "gamer", on: true }, items: p.items.map(([type, x, z, rot, color]) => ({ uid: uid(), type, x, z, rot, color: color ?? CAT[type].color, scale: 1 })) }; };
const DEFAULT_AVATAR = { model: "feminino", skin: SKIN[0], face: "redondo", eyes: "#4a3426", hair: "coque", hairColor: HAIR[0], top: "#FF329B", bottom: "#3b3340", shoes: "#ffffff", glasses: "não", accessory: "nenhum" };

function Avatar({ a, target }: { a: Record<string, string>; target: [number, number] }) {
  const ref = useRef<TGroup>(null);
  useFrame((st, dt) => { const g = ref.current; if (!g) return; const dx = target[0] - g.position.x, dz = target[1] - g.position.z, d = Math.hypot(dx, dz);
    if (d > .05) { const s = Math.min(d, dt * 1.8); g.position.x += dx / d * s; g.position.z += dz / d * s; g.rotation.y = Math.atan2(dx, dz); g.position.y = Math.abs(Math.sin(st.clock.elapsedTime * 10)) * .04; } else g.position.y = 0; });
  const wide = a.model === "masculino" ? 1.12 : 1;
  return <group ref={ref} position={[0, 0, 0]} data-testid="avatar">
    <B p={[-.09 * wide, .05, 0]} s={[.13, .1, .22]} c={a.shoes} /><B p={[.09 * wide, .05, 0]} s={[.13, .1, .22]} c={a.shoes} />
    <B p={[0, .38, 0]} s={[.32 * wide, .55, .2]} c={a.bottom} /><B p={[0, .82, 0]} s={[.42 * wide, .45, .26]} c={a.top} r={.08} />
    <mesh position={[0, 1.22, 0]} scale={a.face === "oval" ? [.9, 1.1, .95] : a.face === "quadrado" ? [1, 1, 1] : [1, 1, 1]} castShadow>{a.face === "quadrado" ? <boxGeometry args={[.34, .36, .32]} /> : <sphereGeometry args={[.19, 20, 16]} />}<meshStandardMaterial color={a.skin} /></mesh>
    <Ball p={[-.07, 1.25, .17]} r={.025} c={a.eyes} /><Ball p={[.07, 1.25, .17]} r={.025} c={a.eyes} />
    <mesh position={[0, 1.32, -.02]} scale={a.hair === "curto" ? [1.05, .6, 1.05] : [1.08, .75, 1.1]}><sphereGeometry args={[.2, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshStandardMaterial color={a.hairColor} /></mesh>
    {a.hair === "coque" && <Ball p={[0, 1.47, -.1]} r={.09} c={a.hairColor} />}{a.hair === "longo" && <B p={[0, 1.05, -.15]} s={[.36, .45, .08]} c={a.hairColor} />}
    {a.glasses === "sim" && <B p={[0, 1.26, .18]} s={[.3, .05, .02]} c="#222" r={.01} />}
    {a.accessory === "headset" && <mesh position={[0, 1.3, 0]}><torusGeometry args={[.21, .02, 8, 16, Math.PI]} /><meshStandardMaterial color="#8957FF" /></mesh>}
    {a.accessory === "laço" && <Ball p={[.12, 1.42, .05]} r={.05} c="#FF329B" />}
  </group>;
}

function Item({ it, selected, onPick }: { it: OfficeItem; selected: boolean; onPick: (e: ThreeEvent<MouseEvent>) => void }) {
  const ref = useRef<TGroup>(null);
  const [bump, setBump] = useState(0);
  useFrame((_, dt) => { if (ref.current && bump > 0) { ref.current.position.y = Math.sin(bump * 12) * .05; setBump(Math.max(0, bump - dt)); } });
  const c = CAT[it.type]; if (!c) return null;
  return <group ref={ref} position={[it.x, 0, it.z]} rotation-y={it.rot} scale={it.scale} onClick={(e) => { e.stopPropagation(); if (c.action === "bounce") setBump(.6); onPick(e); }} data-testid={`office-item-${it.type}`}>
    {c.draw(it.color)}{selected && <mesh position={[0, .02, 0]} rotation-x={-Math.PI / 2}><ringGeometry args={[.55, .62, 32]} /><meshBasicMaterial color="#FF329B" /></mesh>}</group>;
}

export default function MyOffice() {
  const nav = useNavigate();
  const q = useQuery({ queryKey: ["my-office"], queryFn: () => apiGet<MyOfficeConfig>("/my-office") });
  const [cfg, setCfg] = useState<MyOfficeConfig | null>(null);
  const [past, setPast] = useState<MyOfficeConfig[]>([]), [future, setFuture] = useState<MyOfficeConfig[]>([]);
  const [mode, setMode] = useState<"usar" | "decorar" | "avatar">("usar");
  const [sel, setSel] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const [grid, setGrid] = useState(true);
  const [target, setTarget] = useState<[number, number]>([0, .5]);
  useEffect(() => { if (q.data && !cfg) { if (q.data.created) setCfg(q.data); else { setCfg({ created: true, avatar: DEFAULT_AVATAR, preset: "lovable", saved: [], ...fromPreset("lovable") }); setMode("avatar"); } } }, [q.data, cfg]);
  const save = useMutation({ mutationFn: (c: MyOfficeConfig) => apiPut("/my-office", c), onSuccess: () => toast.success("Escritório salvo na sua conta"), onError: (e) => toast.error(errMsg(e)) });
  const upd = (next: MyOfficeConfig) => { if (cfg) setPast((p) => [...p.slice(-30), cfg]); setFuture([]); setCfg(next); };
  const item = useMemo(() => cfg?.items.find((i) => i.uid === sel), [cfg, sel]);
  if (!cfg) return <Shell title="Meu Escritório"><p className="du-muted">{q.isError ? "Não foi possível carregar seu escritório." : "Preparando seu escritório…"}</p></Shell>;
  const L = cfg.lighting as { intensity: number; color: string; night: boolean; rgb: boolean; on: boolean };
  const setItem = (patch: Partial<OfficeItem>) => item && upd({ ...cfg, items: cfg.items.map((i) => (i.uid === item.uid ? { ...i, ...patch } : i)) });
  const snap = (v: number) => (grid ? Math.round(v * 4) / 4 : v);
  const free = (x: number, z: number) => !cfg.items.some((i) => i.uid !== sel && Math.hypot(i.x - x, i.z - z) < .35 && !["rug", "neon", "lights", "frame", "mapframe", "board", "clock", "mirror"].includes(i.type));
  const add = (type: string) => { let x = 0, z = 0; for (let t = 0; t < 40 && !free(x, z); t++) { x = Math.round((Math.random() * 5 - 2.5) * 4) / 4; z = Math.round((Math.random() * 4 - 1.5) * 4) / 4; }
    const n = { uid: uid(), type, x, z, rot: 0, color: CAT[type].color, scale: 1 }; upd({ ...cfg, items: [...cfg.items, n] }); setSel(n.uid); };
  const pick = (it: OfficeItem) => { if (mode === "decorar") { setSel(it.uid); setDrag(true); return; } const c = CAT[it.type];
    if (c.action === "light") upd({ ...cfg, lighting: { ...L, on: !L.on } }); else if (c.link) { toast(`Abrindo ${c.label}`); nav(c.link); } else setTarget([it.x, it.z + .7]); };
  const night = L.night || cfg.room.view === "cidade à noite";
  const A = cfg.avatar;
  return <Shell title="Meu Escritório">
    <div className="mb-3 flex flex-wrap items-center gap-2">{(["usar", "decorar", "avatar"] as const).map((m) => <button key={m} className={mode === m ? "du-btn-grad" : "du-btn-soft"} onClick={() => { setMode(m); setSel(null); }} data-testid={`my-office-mode-${m}`}>{m === "usar" ? "Usar escritório" : m === "decorar" ? "Decorar meu escritório" : "Meu avatar"}</button>)}
      <button className="du-btn-soft" disabled={!past.length} onClick={() => { setFuture([cfg, ...future]); setCfg(past[past.length - 1]); setPast(past.slice(0, -1)); }} data-testid="my-office-undo">Desfazer</button>
      <button className="du-btn-soft" disabled={!future.length} onClick={() => { setPast([...past, cfg]); setCfg(future[0]); setFuture(future.slice(1)); }} data-testid="my-office-redo">Refazer</button>
      <button className="du-btn-grad" onClick={() => save.mutate(cfg)} disabled={save.isPending} data-testid="my-office-save">{save.isPending ? "Salvando…" : "Salvar"}</button>
      <button className="du-btn-soft" onClick={() => nav("/")} data-testid="my-office-go-collective">Ir ao escritório coletivo</button></div>
    <div className="grid gap-3 lg:grid-cols-[1fr_320px]">
      <div className="du-viewport" data-testid="my-office-viewport"><Canvas shadows camera={{ position: [6.5, 6.5, 6.5], fov: 40 }} dpr={[1, 1.6]}>
        <color attach="background" args={[night ? "#15121c" : "#fdf3f7"]} />
        <ambientLight intensity={(night ? .25 : .55) * L.intensity * (L.on ? 1 : .4)} color={L.color} />
        <directionalLight position={[4, 8, 5]} intensity={(night ? .2 : 1.1) * L.intensity} castShadow shadow-mapSize={[1024, 1024]} />
        {L.on && <pointLight position={[0, 2.4, 0]} intensity={8 * L.intensity} distance={9} color={L.color} />}
        {L.rgb && <><pointLight position={[-3, 1.5, -2.5]} intensity={6} distance={5} color="#FF329B" /><pointLight position={[3, 1.5, -2.5]} intensity={6} distance={5} color="#648CFF" /></>}
        <mesh rotation-x={-Math.PI / 2} receiveShadow onClick={(e) => { if (mode === "usar") setTarget([e.point.x, e.point.z]); else { setSel(null); setDrag(false); } }}
          onPointerMove={(e) => { if (mode === "decorar" && drag && item) { const x = snap(Math.max(-3.3, Math.min(3.3, e.point.x))), z = snap(Math.max(-2.8, Math.min(2.8, e.point.z))); if (free(x, z)) setCfg({ ...cfg, items: cfg.items.map((i) => (i.uid === item.uid ? { ...i, x, z } : i)) }); } }}
          onPointerUp={() => { if (drag && item) { setDrag(false); setPast((p) => [...p, cfg]); } }} data-testid="my-office-floor">
          <planeGeometry args={[7, 6]} /><meshStandardMaterial color={cfg.room.floor} roughness={.8} /></mesh>
        {grid && mode === "decorar" && <gridHelper args={[7, 28, "#FF329B", "#ffffff33"]} position={[0, .005, 0]} />}
        <mesh position={[0, 1.5, -3]} receiveShadow><boxGeometry args={[7, 3, .1]} /><meshStandardMaterial color={cfg.room.wall} /></mesh>
        <mesh position={[-3.5, 1.5, 0]} receiveShadow><boxGeometry args={[.1, 3, 6]} /><meshStandardMaterial color={cfg.room.wall} /></mesh>
        {cfg.room.wallpaper === "listras" && Array.from({ length: 14 }, (_, i) => <mesh key={i} position={[-3.25 + i * .5, 1.5, -2.94]}><planeGeometry args={[.2, 3]} /><meshStandardMaterial color={cfg.room.trim} transparent opacity={.25} /></mesh>)}
        <mesh position={[0, .06, -2.93]}><boxGeometry args={[7, .12, .04]} /><meshStandardMaterial color={cfg.room.trim} /></mesh>
        <mesh position={[-3.43, 1.7, .6]} rotation-y={Math.PI / 2}><planeGeometry args={[1.8, 1.2]} /><meshStandardMaterial color={VIEWS[cfg.room.view] ?? "#bfe3ff"} emissive={VIEWS[cfg.room.view] ?? "#bfe3ff"} emissiveIntensity={.5} /></mesh>
        <mesh position={[-3.42, 1.7, .6]} rotation-y={Math.PI / 2}><ringGeometry args={[.0, .0, 4]} /><meshBasicMaterial /></mesh>
        {[-.35, .35].map((o) => <mesh key={o} position={[-3.38, 1.7, .6 + o * 3]} rotation-y={Math.PI / 2}><planeGeometry args={[.5, 1.5]} /><meshStandardMaterial color={cfg.room.trim} side={2} /></mesh>)}
        {cfg.items.map((it) => <Item key={it.uid} it={it} selected={it.uid === sel} onPick={() => pick(it)} />)}
        <Avatar a={A} target={target} />
        <OrbitControls enablePan={false} minDistance={4} maxDistance={14} maxPolarAngle={Math.PI / 2.3} enabled={!drag} />
      </Canvas></div>
      <div className="du-card max-h-[75vh] space-y-3 overflow-y-auto text-sm" data-testid="my-office-panel">
        {mode === "usar" && <><h3 className="font-bold">Seu escritório particular</h3><p className="du-muted">Clique no chão para caminhar. Objetos funcionais: notebook → chat/IA e agentes; smartphone → abordagens; telefone → contatos/CRM; agenda e mural → tarefas; estante → materiais; monitor → dashboard; pasta → propostas; mapa → mercado; porta → escritório coletivo; luminária → luz.</p>
          <div className="grid grid-cols-2 gap-2">{[["/chat", "Delegar aos agentes"], ["/pesquisa", "Pesquisar empresa"], ["/crm", "CRM"], ["/tarefas", "Agenda"]].map(([to, l]) => <button key={to} className="du-btn-soft !py-1.5 text-xs" onClick={() => nav(to)}>{l}</button>)}</div></>}
        {mode === "avatar" && <><h3 className="font-bold">Crie seu personagem</h3>{([["model", "Modelo", ["feminino", "masculino", "neutro"]], ["face", "Rosto", ["redondo", "oval", "quadrado"]], ["hair", "Cabelo", ["coque", "curto", "longo"]], ["glasses", "Óculos", ["não", "sim"]], ["accessory", "Acessório", ["nenhum", "headset", "laço"]]] as [string, string, string[]][]).map(([k, l, opts]) => <label key={k} className="block">{l}<select value={A[k]} onChange={(e) => upd({ ...cfg, avatar: { ...A, [k]: e.target.value } })} data-testid={`avatar-${k}`}>{opts.map((o) => <option key={o}>{o}</option>)}</select></label>)}
          <div>Tom de pele<div className="flex gap-1">{SKIN.map((c) => <button key={c} className="h-7 w-7 rounded-full border-2" style={{ background: c, borderColor: A.skin === c ? "#FF329B" : "transparent" }} onClick={() => upd({ ...cfg, avatar: { ...A, skin: c } })} />)}</div></div>
          <div>Cor do cabelo<div className="flex gap-1">{HAIR.map((c) => <button key={c} className="h-7 w-7 rounded-full border-2" style={{ background: c, borderColor: A.hairColor === c ? "#FF329B" : "transparent" }} onClick={() => upd({ ...cfg, avatar: { ...A, hairColor: c } })} />)}</div></div>
          {([["eyes", "Olhos"], ["top", "Roupa (superior)"], ["bottom", "Roupa (inferior)"], ["shoes", "Calçados"]] as [string, string][]).map(([k, l]) => <label key={k} className="flex items-center justify-between">{l}<input type="color" value={A[k]} onChange={(e) => upd({ ...cfg, avatar: { ...A, [k]: e.target.value } })} data-testid={`avatar-color-${k}`} /></label>)}
          <button className="du-btn-grad w-full" onClick={() => { save.mutate(cfg); setMode("usar"); }} data-testid="avatar-done">Concluir avatar</button></>}
        {mode === "decorar" && <>
          <h3 className="font-bold">Estilos</h3><select value={cfg.preset} onChange={(e) => { upd({ ...cfg, preset: e.target.value, ...fromPreset(e.target.value) }); setSel(null); }} data-testid="decor-preset-select">{Object.entries(PRESETS).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}</select>
          <button className="du-btn-soft w-full !py-1 text-xs" onClick={() => upd({ ...cfg, ...fromPreset(cfg.preset) })} data-testid="decor-reset">Restaurar decoração original do estilo</button>
          <h3 className="font-bold">Sala</h3>{([["wall", "Paredes"], ["floor", "Piso"], ["trim", "Rodapé/cortinas"]] as [string, string][]).map(([k, l]) => <label key={k} className="flex items-center justify-between gap-2">{l}<span className="flex items-center gap-1"><input className="!w-24 !p-1 text-xs" value={cfg.room[k]} onChange={(e) => /^#[0-9a-f]{6}$/i.test(e.target.value) && upd({ ...cfg, room: { ...cfg.room, [k]: e.target.value } })} data-testid={`decor-hex-${k}`} /><input type="color" value={cfg.room[k]} onChange={(e) => upd({ ...cfg, room: { ...cfg.room, [k]: e.target.value } })} data-testid={`decor-color-${k}`} /></span></label>)}
          <div className="flex flex-wrap gap-1">{["#FF329B", "#F4C7E1", "#FF626D", "#FFD7C1", "#FFAD55", "#DCD2FA", "#8957FF", "#648CFF", "#ffffff", "#e8dcc8"].map((c) => <button key={c} title={c} className="h-6 w-6 rounded" style={{ background: c }} onClick={() => upd({ ...cfg, room: { ...cfg.room, wall: c } })} />)}</div>
          <label className="block">Papel de parede<select value={cfg.room.wallpaper} onChange={(e) => upd({ ...cfg, room: { ...cfg.room, wallpaper: e.target.value } })} data-testid="decor-wallpaper"><option>liso</option><option>listras</option></select></label>
          <label className="block">Paisagem da janela<select value={cfg.room.view} onChange={(e) => upd({ ...cfg, room: { ...cfg.room, view: e.target.value } })} data-testid="decor-view">{Object.keys(VIEWS).map((v) => <option key={v}>{v}</option>)}</select></label>
          <h3 className="font-bold">Iluminação</h3><label className="block">Intensidade<input type="range" min={.3} max={2} step={.1} value={L.intensity} onChange={(e) => upd({ ...cfg, lighting: { ...L, intensity: +e.target.value } })} data-testid="decor-light-intensity" /></label>
          <label className="flex items-center justify-between">Cor da luz (quente/fria)<input type="color" value={L.color} onChange={(e) => upd({ ...cfg, lighting: { ...L, color: e.target.value } })} data-testid="decor-light-color" /></label>
          <label className="flex gap-2"><input type="checkbox" checked={L.night} onChange={(e) => upd({ ...cfg, lighting: { ...L, night: e.target.checked } })} data-testid="decor-night" />Ambiente noturno</label><label className="flex gap-2"><input type="checkbox" checked={L.rgb} onChange={(e) => upd({ ...cfg, lighting: { ...L, rgb: e.target.checked } })} />Luzes RGB</label><label className="flex gap-2"><input type="checkbox" checked={grid} onChange={(e) => setGrid(e.target.checked)} />Grade de posicionamento</label>
          {item && <div className="du-card space-y-2 !p-3" data-testid="decor-selected"><b>{CAT[item.type]?.label}</b><p className="du-muted text-xs">Arraste o objeto pelo chão para mover.</p>
            <label className="flex items-center justify-between">Cor<input type="color" value={item.color} onChange={(e) => setItem({ color: e.target.value })} data-testid="decor-item-color" /></label>
            <label className="block">Tamanho<input type="range" min={.6} max={1.6} step={.1} value={item.scale} onChange={(e) => setItem({ scale: +e.target.value })} data-testid="decor-item-scale" /></label>
            <select value={item.type} onChange={(e) => setItem({ type: e.target.value })} data-testid="decor-item-model">{Object.entries(CAT).filter(([, c]) => c.group === CAT[item.type].group).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}</select>
            <div className="flex flex-wrap gap-1"><button className="du-btn-soft !px-2 !py-1 text-xs" onClick={() => setItem({ rot: item.rot + Math.PI / 4 })} data-testid="decor-rotate">Girar</button>
              {([["←", -.25, 0], ["→", .25, 0], ["↑", 0, -.25], ["↓", 0, .25]] as [string, number, number][]).map(([l, dx, dz]) => <button key={l} className="du-btn-soft !px-2 !py-1 text-xs" onClick={() => free(item.x + dx, item.z + dz) && setItem({ x: item.x + dx, z: item.z + dz })} data-testid={`decor-move-${l}`}>{l}</button>)}
              <button className="du-btn-soft !px-2 !py-1 text-xs" onClick={() => { const n = { ...item, uid: uid(), x: item.x + .5 }; upd({ ...cfg, items: [...cfg.items, n] }); setSel(n.uid); }} data-testid="decor-duplicate">Duplicar</button>
              <button className="du-btn-soft !px-2 !py-1 text-xs" onClick={() => { upd({ ...cfg, items: cfg.items.filter((i) => i.uid !== item.uid) }); setSel(null); }} data-testid="decor-remove">Remover</button></div></div>}
          <h3 className="font-bold">Catálogo</h3>{(["Mobiliário", "Equipamentos", "Decoração"] as const).map((g) => <div key={g}><p className="du-muted mb-1 text-xs font-bold uppercase">{g}</p><div className="grid grid-cols-2 gap-1">{Object.entries(CAT).filter(([, c]) => c.group === g).map(([k, c]) => <button key={k} className="du-btn-soft !px-2 !py-1 text-left text-xs" onClick={() => add(k)} data-testid={`catalog-${k}`}><span className="inline-block h-3 w-3 rounded-full" style={{ background: c.color }} />{c.label}</button>)}</div></div>)}
          <h3 className="font-bold">Configurações salvas</h3><button className="du-btn-soft w-full !py-1 text-xs" onClick={() => { const name = prompt("Nome da configuração"); if (name) upd({ ...cfg, saved: [...cfg.saved.slice(-19), { name, room: cfg.room, items: cfg.items, lighting: cfg.lighting }] }); }} data-testid="decor-save-config">Salvar configuração atual</button>
          {cfg.saved.map((s, i) => <button key={i} className="block w-full rounded p-1 text-left text-xs hover:bg-pink-500/10" onClick={() => upd({ ...cfg, room: s.room, items: s.items, lighting: s.lighting })}>↺ {s.name}</button>)}
        </>}
      </div></div>
  </Shell>;
}
