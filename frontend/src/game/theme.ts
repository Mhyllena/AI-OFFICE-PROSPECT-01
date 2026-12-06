// Colours for the two looks of the office. Pure data: no React, no three.js.
import type { Status } from "./sim/office";

export type ThemeName = "dark" | "light";

export interface Palette {
  name: ThemeName;
  /** Opaque gradient drawn behind the office, or null to show the page behind the canvas. */
  backdrop: { top: string; bottom: string; glow: string } | null;
  wall: string;
  trim: string;
  glass: string;
  glassOpacity: number;
  slab: string;
  /** Multiplied into every floor texture. */
  floorTint: string;
  neonViolet: string;
  neonCyan: string;
  /** How far past white the light strips go; above 1 only makes sense with bloom on. */
  glow: number;
  /** LED strips along wall bases, partitions and desks. */
  leds: boolean;
  cove: string;
  feature: readonly [string, string, string];
  brandWall: string;
  signLine: string;
  body: string;
  wood: string;
  metal: string;
  screenFrame: string;
  globe: string;
  globeHalo: string;
  warmHalo: string;
  beanbags: readonly [string, string];
  hemi: readonly [string, string, number];
  sun: readonly [string, number];
  pools: readonly [string, string, number];
  env: readonly [string, number, string, string];
  shadow: readonly [string, number];
}

export const PALETTES: Record<ThemeName, Palette> = {
  dark: {
    name: "dark",
    backdrop: { top: "#100D1E", bottom: "#28132F", glow: "#6932A8" },
    wall: "#383047",
    trim: "#241B35",
    glass: "#302448",
    glassOpacity: 0.34,
    slab: "#21172E",
    floorTint: "#B3A5BF",
    neonViolet: "#8957FF",
    neonCyan: "#FF329B",
    glow: 2.2,
    leds: true,
    cove: "#8957FF",
    feature: ["#5938A0", "#354C91", "#794052"],
    brandWall: "#59308E",
    signLine: "#FF329B",
    body: "#23223b",
    wood: "#8a5a3c",
    metal: "#3a3d55",
    screenFrame: "#0e0f20",
    globe: "#efeaff",
    globeHalo: "#a98bff",
    warmHalo: "#FFAD55",
    beanbags: ["#3f8a52", "#6339f5"],
    hemi: ["#c9c6ff", "#3a2a70", 1.05],
    sun: ["#d9d6ff", 1.5],
    pools: ["#8957FF", "#648CFF", 9],
    env: ["#c8c4ff", 1.0, "#8957FF", "#648CFF"],
    shadow: ["#05040f", 0.5],
  },
  light: {
    name: "light",
    backdrop: null,
    wall: "#f4eee3",
    trim: "#5a4e8c",
    glass: "#cfe0ff",
    glassOpacity: 0.16,
    slab: "#b98a63",
    floorTint: "#ffffff",
    neonViolet: "#b8a4ff",
    neonCyan: "#b8f1ff",
    glow: 1,
    leds: false,
    cove: "#ffe2b0",
    feature: ["#4b3aa8", "#35508f", "#8a6a4a"],
    brandWall: "#5b3fe0",
    signLine: "#ffd166",
    body: "#f6f1e8",
    wood: "#b8794f",
    metal: "#dfe3ea",
    screenFrame: "#262a44",
    globe: "#fff0cf",
    globeHalo: "#ffd28c",
    warmHalo: "#ffd28c",
    beanbags: ["#4f9d5d", "#f2b63c"],
    hemi: ["#fff1dc", "#c9b6ff", 0.95],
    sun: ["#ffdfb8", 2.2],
    pools: ["#ffd9a3", "#ffd9a3", 12],
    env: ["#fff1dc", 1.6, "#b9a9ff", "#9cc2ff"],
    shadow: ["#4b3aa8", 0.16],
  },
};

/** The light each agent carries, by operational state. */
export const STATUS: Record<Status, { color: string; label: string }> = {
  available: { color: "#00D9FF", label: "Disponível" },
  running: { color: "#A855F7", label: "Em execução" },
  waiting: { color: "#FFD166", label: "Aguardando aprovação" },
  done: { color: "#35E08A", label: "Concluído" },
  blocked: { color: "#FF4D5E", label: "Erro ou bloqueio" },
};
export const STATUS_ORDER: Status[] = ["available", "running", "waiting", "done", "blocked"];
