import { create } from "zustand";
import type { RoomId } from "./sim/layout";
import type { Bubble } from "./sim/office";
import { PALETTES, type Palette, type ThemeName } from "./theme";

export type Focus = { kind: "overview" } | { kind: "room"; id: RoomId } | { kind: "agent"; id: string };

export interface AgentUi {
  bubble: Bubble | null;
  activity: string;
  room: RoomId;
}

interface OfficeState {
  focus: Focus;
  /** Bumped on every focus request so the camera re-centres even on the same target. */
  nonce: number;
  ui: Record<string, AgentUi>;
  ready: boolean;
  theme: ThemeName;
  /** Zoom requests from the buttons: the camera applies `dir` each time `n` changes. */
  zoom: { dir: 1 | -1; n: number };
  setTheme: (t: ThemeName) => void;
  zoomBy: (dir: 1 | -1) => void;
  setFocus: (f: Focus) => void;
  setUi: (id: string, ui: AgentUi) => void;
  setReady: () => void;
}

export const useOffice = create<OfficeState>((set) => ({
  focus: { kind: "overview" },
  nonce: 0,
  ui: {},
  ready: false,
  theme: "dark",
  zoom: { dir: 1, n: 0 },
  setTheme: (theme) => set({ theme }),
  zoomBy: (dir) => set((s) => ({ zoom: { dir, n: s.zoom.n + 1 } })),
  setFocus: (focus) => set((s) => ({ focus, nonce: s.nonce + 1 })),
  setUi: (id, ui) => set((s) => ({ ui: { ...s.ui, [id]: ui } })),
  setReady: () => set({ ready: true }),
}));

/** The colours of the look that is switched on. */
export function usePalette(): Palette {
  return PALETTES[useOffice((s) => s.theme)];
}
