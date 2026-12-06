import { useGLTF } from "@react-three/drei";
import { useMemo } from "react";
import { Mesh, MeshStandardMaterial, type Object3D } from "three";
const armchair = { url: "/models/armchair-pillows.glb" };
const bookSet = { url: "/models/book-set.glb" };
const cabinetMedium = { url: "/models/cabinet-medium-decorated.glb" };
const cabinetSmall = { url: "/models/cabinet-small-decorated.glb" };
const cactusMedium = { url: "/models/cactus-medium-a.glb" };
const cactusSmall = { url: "/models/cactus-small-a.glb" };
const chairA = { url: "/models/chair-a.glb" };
const chairC = { url: "/models/chair-c.glb" };
const stool = { url: "/models/chair-stool.glb" };
const couch = { url: "/models/couch-pillows.glb" };
const lampStanding = { url: "/models/lamp-standing.glb" };
const lampTable = { url: "/models/lamp-table.glb" };
const frameLargeA = { url: "/models/pictureframe-large-a.glb" };
const frameLargeB = { url: "/models/pictureframe-large-b.glb" };
const frameMedium = { url: "/models/pictureframe-medium.glb" };
const rugOval = { url: "/models/rug-oval-a.glb" };
const rugRect = { url: "/models/rug-rectangle-a.glb" };
const shelf = { url: "/models/shelf-b-large-decorated.glb" };
const tableLow = { url: "/models/table-low.glb" };
const tableLong = { url: "/models/table-medium-long.glb" };
const tableMedium = { url: "/models/table-medium.glb" };
const tableSmall = { url: "/models/table-small.glb" };
import { recolor, type Variant } from "./textures";

export const MODELS = {
  armchair: armchair.url,
  bookSet: bookSet.url,
  cabinetMedium: cabinetMedium.url,
  cabinetSmall: cabinetSmall.url,
  cactusMedium: cactusMedium.url,
  cactusSmall: cactusSmall.url,
  chairA: chairA.url,
  chairC: chairC.url,
  stool: stool.url,
  couch: couch.url,
  lampStanding: lampStanding.url,
  lampTable: lampTable.url,
  frameLargeA: frameLargeA.url,
  frameLargeB: frameLargeB.url,
  frameMedium: frameMedium.url,
  rugOval: rugOval.url,
  rugRect: rugRect.url,
  shelf: shelf.url,
  tableLow: tableLow.url,
  tableLong: tableLong.url,
  tableMedium: tableMedium.url,
  tableSmall: tableSmall.url,
} as const;
export type ModelName = keyof typeof MODELS;

/** Furniture from the kit is modelled chunky; this brings it to office scale. */
export const FURNITURE_SCALE = 0.8;

export interface ModelProps {
  name: ModelName;
  x: number;
  z: number;
  y?: number;
  rot?: number;
  s?: number | [number, number, number];
  variant?: Variant;
  shadow?: boolean;
}

export function Model({ name, x, z, y = 0, rot = 0, s = FURNITURE_SCALE, variant, shadow = true }: ModelProps) {
  const { scene } = useGLTF(MODELS[name]);
  const object = useMemo(() => {
    const clone: Object3D = scene.clone(true);
    clone.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      o.castShadow = shadow;
      o.receiveShadow = true;
      if (variant && o.material instanceof MeshStandardMaterial && o.material.map) {
        const m = o.material.clone();
        m.map = recolor(o.material.map, variant);
        o.material = m;
      }
    });
    return clone;
  }, [scene, variant, shadow]);
  return <primitive object={object} position={[x, y, z]} rotation-y={rot} scale={s} />;
}

for (const url of Object.values(MODELS)) useGLTF.preload(url);
