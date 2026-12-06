// Dev-only window.__office: lets scripted checks read the live office state.
import type { Sim } from "./sim/office";

export interface OfficeDebug {
  sim: Sim | null;
  /** True once the camera has reached the place it was asked to show. */
  cameraSettled: boolean;
}

declare global {
  interface Window {
    __office?: OfficeDebug;
  }
}

export function officeDebug(): OfficeDebug | null {
  if (!import.meta.env.DEV) return null;
  window.__office ??= { sim: null, cameraSettled: false };
  return window.__office;
}
