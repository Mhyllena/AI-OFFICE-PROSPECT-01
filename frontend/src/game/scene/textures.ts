// Canvas-drawn surfaces: floors, screens, boards and the wall logo. Browser only.
import { CanvasTexture, RepeatWrapping, SRGBColorSpace, type Texture } from "three";
import type { FloorKind } from "../sim/layout";

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2d canvas unavailable");
  return [c, ctx];
}

function finish(c: HTMLCanvasElement, repeat = false): CanvasTexture {
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

function wood(hue: number, sat: number, light: number): CanvasTexture {
  const [c, g] = canvas(512, 512);
  const r = rng(7 + hue);
  const rows = 8;
  const rh = 512 / rows;
  for (let i = 0; i < rows; i++) {
    let x = -r() * 200;
    while (x < 512) {
      const w = 170 + r() * 150;
      const l = light + (r() - 0.5) * 9;
      g.fillStyle = `hsl(${hue + (r() - 0.5) * 6} ${sat}% ${l}%)`;
      g.fillRect(x, i * rh, w, rh);
      g.strokeStyle = `hsla(${hue} ${sat}% ${l - 9}% / 0.35)`;
      g.lineWidth = 1;
      for (let k = 0; k < 5; k++) {
        const y = i * rh + 6 + r() * (rh - 12);
        g.beginPath();
        g.moveTo(x + 4, y);
        g.bezierCurveTo(x + w * 0.3, y + (r() - 0.5) * 6, x + w * 0.6, y + (r() - 0.5) * 6, x + w - 4, y);
        g.stroke();
      }
      g.fillStyle = `hsla(${hue} ${sat}% ${light - 22}% / 0.55)`;
      g.fillRect(x + w - 1.5, i * rh, 2, rh);
      x += w;
    }
    g.fillStyle = `hsla(${hue} ${sat}% ${light - 22}% / 0.55)`;
    g.fillRect(0, i * rh, 512, 2);
  }
  return finish(c, true);
}

function speckle(base: string, dots: string[], count: number, size: number): CanvasTexture {
  const [c, g] = canvas(256, 256);
  const r = rng(count);
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < count; i++) {
    g.fillStyle = dots[Math.floor(r() * dots.length)] ?? base;
    const s = size * (0.4 + r());
    g.fillRect(r() * 256, r() * 256, s, s);
  }
  return finish(c, true);
}

function tile(): CanvasTexture {
  const [c, g] = canvas(256, 256);
  g.fillStyle = "#ece6da";
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = "#dcd3c3";
  g.fillRect(0, 0, 128, 128);
  g.fillRect(128, 128, 128, 128);
  g.strokeStyle = "#c9bfae";
  g.lineWidth = 3;
  g.strokeRect(0, 0, 128, 128);
  g.strokeRect(128, 128, 128, 128);
  g.strokeRect(128, 0, 128, 128);
  g.strokeRect(0, 128, 128, 128);
  return finish(c, true);
}

const floorCache = new Map<string, CanvasTexture>();
function baseFloor(kind: FloorKind | "corridor"): CanvasTexture {
  let t = floorCache.get(kind);
  if (!t) {
    if (kind === "wood") t = wood(30, 46, 56);
    else if (kind === "woodLight") t = wood(36, 42, 68);
    else if (kind === "carpetPurple") t = speckle("#6a55b8", ["#7461c4", "#5f4bab", "#7b6acb"], 2600, 3);
    else if (kind === "carpetBlue") t = speckle("#4f71b8", ["#5a7cc4", "#4666aa", "#6385cc"], 2600, 3);
    else if (kind === "tile") t = tile();
    else t = wood(34, 34, 78);
    floorCache.set(kind, t);
  }
  return t;
}

/** A floor texture tiled for a surface of w x d units. */
export function floorTexture(kind: FloorKind | "corridor", w: number, d: number): Texture {
  const t = baseFloor(kind).clone();
  const unit = kind === "tile" ? 2 : kind === "wood" || kind === "woodLight" || kind === "corridor" ? 4.5 : 3;
  t.repeat.set(w / unit, d / unit);
  t.needsUpdate = true;
  return t;
}

const FONT = `"Plus Jakarta Sans Variable", system-ui, sans-serif`;

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

/** The AI Office Prospect wordmark, white on transparent, for the reception wall. */
export function logoTexture(): CanvasTexture {
  const [c, g] = canvas(1024, 256);
  const texture = finish(c);
  const image = new Image();
  image.onload = () => { const scale = Math.min(980/image.width, 230/image.height); g.clearRect(0,0,1024,256); g.drawImage(image,(1024-image.width*scale)/2,(256-image.height*scale)/2,image.width*scale,image.height*scale); texture.needsUpdate=true; };
  image.src = "/ai-office-logo.webp";
  return texture;
}

export type ScreenKind = "code" | "sheet" | "chat" | "kanban" | "map" | "dash" | "mood" | "tv";

/** Decorative screen and board contents. Shapes only: no numbers, no claims. */
export function screenTexture(kind: ScreenKind): CanvasTexture {
  const [c, g] = canvas(512, 320);
  const r = rng(kind.length * 31 + kind.charCodeAt(0));
  const dark = kind === "code" || kind === "dash" || kind === "tv" || kind === "chat";
  g.fillStyle = dark ? "#1b1f3a" : "#f7f4ee";
  g.fillRect(0, 0, 512, 320);
  const pal = ["#7c5cff", "#4c8dff", "#ffd166", "#35c9a5", "#ff7a6b"];
  const pick = () => pal[Math.floor(r() * pal.length)] ?? "#7c5cff";
  if (kind === "code" || kind === "chat") {
    g.fillStyle = "#2a2f55";
    g.fillRect(0, 0, 512, 34);
    for (let i = 0; i < 9; i++) {
      const right = kind === "chat" && i % 3 === 1;
      const w = 90 + r() * 260;
      g.fillStyle = kind === "chat" ? (right ? "#7c5cff" : "#39406e") : pick();
      roundRect(g, right ? 492 - w : 22 + (kind === "code" ? Math.floor(r() * 3) * 26 : 0), 52 + i * 29, w, kind === "chat" ? 20 : 10, 8);
      g.fill();
    }
  } else if (kind === "sheet") {
    g.fillStyle = "#6d4cf0";
    g.fillRect(0, 0, 512, 40);
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 5; x++) {
        g.fillStyle = x === 4 ? pick() : "#d9d3c7";
        roundRect(g, 18 + x * 98, 58 + y * 32, 60 + r() * 26, 12, 6);
        g.fill();
      }
  } else if (kind === "kanban") {
    for (let col = 0; col < 4; col++) {
      g.fillStyle = "#e9e3d7";
      roundRect(g, 14 + col * 124, 16, 112, 288, 12);
      g.fill();
      const n = 2 + Math.floor(r() * 4);
      for (let i = 0; i < n; i++) {
        g.fillStyle = pick();
        roundRect(g, 24 + col * 124, 46 + i * 58, 92, 46, 8);
        g.fill();
      }
    }
  } else if (kind === "map") {
    g.fillStyle = "#dfe8f5";
    g.fillRect(0, 0, 512, 320);
    g.fillStyle = "#b9d3a8";
    for (let i = 0; i < 7; i++) {
      g.beginPath();
      g.ellipse(60 + r() * 400, 50 + r() * 220, 50 + r() * 70, 30 + r() * 50, r() * 3, 0, Math.PI * 2);
      g.fill();
    }
    for (let i = 0; i < 16; i++) {
      g.fillStyle = i % 3 === 0 ? "#ff7a6b" : "#6d4cf0";
      g.beginPath();
      g.arc(40 + r() * 430, 40 + r() * 240, 8, 0, Math.PI * 2);
      g.fill();
    }
  } else if (kind === "dash") {
    for (let i = 0; i < 7; i++) {
      g.fillStyle = i % 2 ? "#4c8dff" : "#7c5cff";
      const h = 40 + r() * 120;
      roundRect(g, 28 + i * 38, 190 - h, 24, h, 6);
      g.fill();
    }
    g.strokeStyle = "#ffd166";
    g.lineWidth = 6;
    g.beginPath();
    for (let i = 0; i < 8; i++) g.lineTo(28 + i * 36, 290 - r() * 60);
    g.stroke();
    g.lineWidth = 30;
    const arcs: [string, number][] = [["#7c5cff", 0.45], ["#4c8dff", 0.3], ["#35c9a5", 0.25]];
    let a0 = -Math.PI / 2;
    for (const [col, f] of arcs) {
      g.strokeStyle = col;
      g.beginPath();
      g.arc(400, 110, 62, a0, a0 + f * Math.PI * 2);
      g.stroke();
      a0 += f * Math.PI * 2;
    }
    for (let i = 0; i < 3; i++) {
      g.fillStyle = "#39406e";
      roundRect(g, 320, 216 + i * 30, 160, 16, 8);
      g.fill();
    }
  } else if (kind === "mood") {
    for (let y = 0; y < 3; y++)
      for (let x = 0; x < 5; x++) {
        g.fillStyle = pick();
        g.save();
        g.translate(56 + x * 100, 60 + y * 100);
        g.rotate((r() - 0.5) * 0.25);
        roundRect(g, -40, -40, 80, 80, 8);
        g.fill();
        g.restore();
      }
  } else {
    const grad = g.createLinearGradient(0, 0, 512, 320);
    grad.addColorStop(0, "#5b3fe0");
    grad.addColorStop(1, "#3f7cf2");
    g.fillStyle = grad;
    g.fillRect(0, 0, 512, 320);
    g.font = `800 76px ${FONT}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "#fff";
    g.fillText("AI OFFICE", 256, 160, 460);
  }
  return finish(c);
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = (((h % 360) + 360) % 360) / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  const [r, g, b] = hp < 1 ? [c, x, 0] : hp < 2 ? [x, c, 0] : hp < 3 ? [0, c, x] : hp < 4 ? [0, x, c] : hp < 5 ? [x, 0, c] : [c, 0, x];
  const m = l - c / 2;
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

export type Variant = "brand" | "violet";
const variantCache = new Map<string, CanvasTexture>();

/**
 * Recolours the furniture kit's palette texture toward the AI Office Prospect colours:
 * "brand" turns the yellow upholstery purple, "violet" turns the blue violet.
 */
export function recolor(source: Texture, variant: Variant): Texture {
  const key = `${source.uuid}:${variant}`;
  const hit = variantCache.get(key);
  if (hit) return hit;
  const img = source.image as HTMLImageElement | ImageBitmap;
  const [c, g] = canvas(img.width, img.height);
  g.drawImage(img, 0, 0);
  const data = g.getImageData(0, 0, c.width, c.height);
  const p = data.data;
  for (let i = 0; i < p.length; i += 4) {
    const [h, s, l] = rgbToHsl(p[i] ?? 0, p[i + 1] ?? 0, p[i + 2] ?? 0);
    if (s < 0.25) continue;
    let out: [number, number, number] | null = null;
    if (variant === "brand" && h > 28 && h < 62 && l > 0.45) out = hslToRgb(256, 0.62, l * 0.8);
    if (variant === "violet" && h > 180 && h < 235) out = hslToRgb(254, s * 0.75, l);
    if (out) {
      p[i] = out[0];
      p[i + 1] = out[1];
      p[i + 2] = out[2];
    }
  }
  g.putImageData(data, 0, 0);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.flipY = source.flipY;
  t.magFilter = source.magFilter;
  t.minFilter = source.minFilter;
  t.wrapS = source.wrapS;
  t.wrapT = source.wrapT;
  variantCache.set(key, t);
  return t;
}
