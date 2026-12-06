// Pure office geometry: rooms, walls, seats. No React, no three.js.
export type Vec2 = readonly [number, number];

export type RoomId =
  | "recepcao"
  | "gerencia"
  | "coordenacao"
  | "pesquisa"
  | "inteligencia"
  | "gestao"
  | "prospeccao"
  | "relacionamento"
  | "crm"
  | "marketing"
  | "reunioes"
  | "copa"
  | "lounge";

export type FloorKind = "wood" | "woodLight" | "carpetPurple" | "carpetBlue" | "tile";
export type Corridor = "A" | "B";

export interface Room {
  id: RoomId;
  name: string;
  blurb: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  floor: FloorKind;
  corridor: Corridor;
  /** Point just inside the door, and the point on the corridor lane in front of it. */
  inner: Vec2;
  outer: Vec2;
  /** Where a visiting agent stands. */
  visit: Vec2;
  /** Things this department will let the manager do once it is wired up. */
  functions: string[];
}

export const BOUNDS = { x0: -15, x1: 15, z0: -12, z1: 12 } as const;
export const LANE_A = -3.75;
export const LANE_B = 5.5;
/** North-south lane through the reception, joining the two corridors. */
export const LANE_X = -12.2;

type Row = "top" | "mid" | "front";

function room(
  id: RoomId,
  name: string,
  blurb: string,
  row: Row,
  x0: number,
  x1: number,
  floor: FloorKind,
  functions: string[],
  doorX?: number,
): Room {
  const cx = doorX ?? (x0 + x1) / 2;
  if (row === "top") {
    return { id, name, blurb, x0, x1, z0: -12, z1: -5, floor, corridor: "A", inner: [cx, -6], outer: [cx, LANE_A], visit: [cx, -7], functions };
  }
  if (row === "mid") {
    return { id, name, blurb, x0, x1, z0: -2.5, z1: 4.5, floor, corridor: "A", inner: [cx, -1.5], outer: [cx, LANE_A], visit: [cx, -0.4], functions };
  }
  return { id, name, blurb, x0, x1, z0: 6.5, z1: 12, floor, corridor: "B", inner: [cx, 7.4], outer: [cx, LANE_B], visit: [cx, 8.2], functions };
}

export const ROOMS: Room[] = [
  room("recepcao", "Recepção", "Entrada do escritório e ponto de chegada das solicitações.", "mid", -15, -9, "woodLight", ["Registrar solicitações", "Encaminhar para a gerência"], LANE_X),
  room("gerencia", "Gerência Comercial", "Recebe as solicitações e aprova as ações da operação.", "top", -15, -10, "carpetPurple", ["Aprovar ações", "Definir prioridades", "Acompanhar a operação"]),
  room("coordenacao", "Coordenação", "Distribui as atividades entre os departamentos.", "top", -10, -5, "wood", ["Distribuir tarefas", "Acompanhar prazos"]),
  room("pesquisa", "Pesquisa e Mapeamento", "Mapeia empresas e contatos para a operação comercial.", "top", -5, 2, "wood", ["Solicitar mapeamento", "Consultar pesquisas"]),
  room("inteligencia", "Inteligência Comercial", "Analisa as informações e qualifica as oportunidades.", "top", 2, 9, "carpetBlue", ["Solicitar análise", "Consultar qualificações"]),
  room("gestao", "Gestão e Indicadores", "Acompanha os números e o andamento da operação.", "top", 9, 15, "wood", ["Consultar indicadores", "Gerar status ResumoCRM"]),
  room("prospeccao", "Prospecção e Atendimento", "Aborda os contatos por telefone, e-mail e WhatsApp.", "mid", -9, -2, "wood", ["Solicitar abordagem", "Aprovar mensagens", "Ver conversas"]),
  room("relacionamento", "Relacionamento e Follow-up", "Mantém o contato com quem já foi abordado.", "mid", -2, 4, "woodLight", ["Agendar follow-up", "Ver histórico de contatos"]),
  room("crm", "CRM e Operações", "Mantém os registros e o pipeline atualizados.", "mid", 4, 9.5, "wood", ["Consultar pipeline", "Atualizar registros"]),
  room("marketing", "Marketing", "Prepara os materiais de apoio às abordagens.", "mid", 9.5, 15, "woodLight", ["Solicitar material", "Ver materiais prontos"]),
  room("reunioes", "Sala de Reuniões", "Espaço para alinhamentos entre os agentes.", "front", -15, -7, "carpetPurple", ["Convocar reunião"]),
  room("copa", "Copa e Cafeteria", "Pausa para o café.", "front", -7, 1, "tile", []),
  room("lounge", "Lounge", "Espaço de convivência dos agentes disponíveis.", "front", 1, 15, "woodLight", [], 7),
];

export function getRoom(id: RoomId): Room {
  const r = ROOMS.find((x) => x.id === id);
  if (!r) throw new Error(`unknown room ${id}`);
  return r;
}

// ---------------------------------------------------------------- walls
export type WallKind = "solid" | "glass" | "half" | "stub";
/** axis "x": runs along x at z = c. axis "z": runs along z at x = c. */
export interface WallSeg {
  axis: "x" | "z";
  c: number;
  a: number;
  b: number;
  kind: WallKind;
}

function line(axis: "x" | "z", c: number, a: number, b: number, kind: WallKind, gaps: Vec2[] = []): WallSeg[] {
  const out: WallSeg[] = [];
  let start = a;
  for (const [center, width] of [...gaps].sort((p, q) => p[0] - q[0])) {
    const g0 = center - width / 2;
    const g1 = center + width / 2;
    if (g0 > start) out.push({ axis, c, a: start, b: g0, kind });
    start = g1;
  }
  if (b > start) out.push({ axis, c, a: start, b, kind });
  return out;
}

const DOOR = 1.5;
const doorsOf = (ids: RoomId[]): Vec2[] => ids.map((id) => [getRoom(id).inner[0], DOOR] as const);

export const WALLS: WallSeg[] = [
  // outer shell: tall at the back, cut away at the front
  ...line("x", -12, -15, 15, "solid"),
  ...line("z", -15, -12, 12, "solid"),
  ...line("x", 12, -15, 15, "stub"),
  ...line("z", 15, -12, 12, "stub"),
  // top row
  ...line("x", -5, -15, 15, "glass", doorsOf(["gerencia", "coordenacao", "pesquisa", "inteligencia", "gestao"])),
  ...[-10, -5, 2, 9].flatMap((x) => line("z", x, -12, -5, "half")),
  // middle row (the reception stays open to both corridors)
  ...line("x", -2.5, -9, 15, "glass", doorsOf(["prospeccao", "relacionamento", "crm", "marketing"])),
  ...line("x", 4.5, -9, 15, "glass"),
  ...[-9, -2, 4, 9.5].flatMap((x) => line("z", x, -2.5, 4.5, "half")),
  // front row (copa and lounge open onto the corridor)
  ...line("x", 6.5, -15, -7, "glass", doorsOf(["reunioes"])),
  ...line("z", -7, 6.5, 12, "solid"),
  ...line("z", 1, 6.5, 12, "half"),
];

// ---------------------------------------------------------------- seats
export type StationKind = "desk" | "counter" | "seat" | "sofa" | "stand";
export interface Station {
  id: string;
  room: RoomId;
  kind: StationKind;
  seat: Vec2;
  /** Facing as a Y rotation: 0 looks toward +z (the camera side). */
  rot: number;
  /** Waypoints between the room door and the seat, door side first. */
  approach: Vec2[];
}

const PI = Math.PI;
const st = (id: string, roomId: RoomId, kind: StationKind, seat: Vec2, rot: number, approach: Vec2[] = []): Station => ({
  id,
  room: roomId,
  kind,
  seat,
  rot,
  approach,
});

export const STATIONS: Station[] = [
  st("lia", "recepcao", "counter", [-14.25, 0.5], PI / 2, [[-12.9, -1.5], [-14.25, -1.5]]),
  st("helena", "gerencia", "desk", [-12.5, -10.3], 0, [[-10.7, -8.4], [-10.7, -10.3]]),
  st("rafael", "coordenacao", "desk", [-8.6, -10.1], PI),
  st("bruno", "pesquisa", "desk", [-3.4, -10.1], PI),
  st("camila", "pesquisa", "desk", [-0.9, -10.1], PI),
  st("sofia", "inteligencia", "desk", [3.7, -10.1], PI),
  st("diego", "inteligencia", "desk", [6.3, -10.1], PI),
  st("otavio", "gestao", "desk", [12, -8.6], PI),
  st("marina", "prospeccao", "desk", [-7.6, 2.6], 0),
  st("thiago", "prospeccao", "desk", [-5.5, 2.6], 0),
  st("julia", "prospeccao", "desk", [-3.4, 2.6], 0),
  st("pedro", "relacionamento", "desk", [-0.5, 2.6], 0),
  st("ana", "relacionamento", "desk", [2.3, 2.6], 0),
  st("lucas", "crm", "desk", [5.5, 2.6], 0),
  st("bia", "crm", "desk", [8, 2.6], 0),
  st("nina", "marketing", "desk", [11, 2.6], 0),
  st("caio", "marketing", "desk", [13.4, 2.6], 0),
  // meeting room
  st("m1", "reunioes", "seat", [-12.1, 8.35], 0),
  st("m2", "reunioes", "seat", [-11, 8.35], 0),
  st("m3", "reunioes", "seat", [-9.9, 8.35], 0),
  st("m4", "reunioes", "seat", [-12.1, 10.55], PI, [[-8.7, 7.6], [-8.7, 11.2], [-12.1, 11.3]]),
  st("m5", "reunioes", "seat", [-11, 10.55], PI, [[-8.7, 7.6], [-8.7, 11.2], [-11, 11.3]]),
  st("m6", "reunioes", "seat", [-9.9, 10.55], PI, [[-8.7, 7.6], [-8.7, 11.2], [-9.9, 11.3]]),
  // copa
  st("c1", "copa", "stand", [-5.3, 8.6], 0.5),
  st("c2", "copa", "stand", [-4.7, 9.9], -2.3),
  st("c3", "copa", "stand", [-1.9, 8.7], PI / 2),
  // lounge
  st("l1", "lounge", "sofa", [2.05, 8.8], PI / 2, [[3.1, 8.8]]),
  st("l2", "lounge", "sofa", [2.05, 9.9], PI / 2, [[3.1, 9.9]]),
  st("l3", "lounge", "sofa", [10, 7.45], 0, [[10, 8.4]]),
  st("l4", "lounge", "sofa", [11.1, 7.45], 0, [[11.1, 8.4]]),
  st("l5", "lounge", "sofa", [13.3, 9.5], -PI / 2, [[12.3, 9.5]]),
];

export function getStation(id: string): Station {
  const s = STATIONS.find((x) => x.id === id);
  if (!s) throw new Error(`unknown station ${id}`);
  return s;
}

// ---------------------------------------------------------------- paths
function exitPoints(roomId: RoomId, toward: Corridor): Vec2[] {
  if (roomId === "recepcao") {
    return toward === "A"
      ? [[LANE_X, -1.5], [LANE_X, LANE_A]]
      : [[LANE_X, 3.5], [LANE_X, LANE_B]];
  }
  const r = getRoom(roomId);
  return [r.inner, r.outer];
}

/** Waypoints from one seat to another, through doors and corridors. */
export function buildPath(fromRoom: RoomId, fromApproach: Vec2[], toRoom: RoomId, toApproach: Vec2[], to: Vec2): Vec2[] {
  const pts: Vec2[] = [...fromApproach].reverse();
  if (fromRoom !== toRoom) {
    const ca = fromRoom === "recepcao" ? getRoom(toRoom).corridor : getRoom(fromRoom).corridor;
    const cb = toRoom === "recepcao" ? ca : getRoom(toRoom).corridor;
    pts.push(...exitPoints(fromRoom, ca));
    if (ca !== cb) {
      pts.push([LANE_X, ca === "A" ? LANE_A : LANE_B], [LANE_X, cb === "A" ? LANE_A : LANE_B]);
    }
    pts.push(...[...exitPoints(toRoom, cb)].reverse());
  }
  pts.push(...toApproach, to);
  return pts;
}
