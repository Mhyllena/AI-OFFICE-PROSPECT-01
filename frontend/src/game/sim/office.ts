// Office simulation: agents, their action queues and the demo script.
// Pure TypeScript: the scene only draws this state.
import { buildPath, getRoom, getStation, type RoomId, type Station, type Vec2 } from "./layout";

export const WALK_SPEED = 2.1; // units per second
export const TURN_RATE = 9; // how fast agents turn toward where they are going
export const STRIDE = 3.4; // walk-cycle radians per unit walked

export type BubbleKind = "new" | "work" | "wait" | "done" | "talk";
export interface Bubble {
  text: string;
  kind: BubbleKind;
}
/** Operational state shown by the light each agent carries. */
export type Status = "available" | "running" | "waiting" | "done" | "blocked";

/** The state an agent's current bubble stands for. The demo script never blocks anyone. */
export function statusOf(a: { bubble: Bubble | null }): Status {
  const kind = a.bubble?.kind;
  if (kind === "new" || kind === "work") return "running";
  if (kind === "wait") return "waiting";
  if (kind === "done") return "done";
  return "available";
}

export type Pose = "sit" | "stand" | "walk";
export type Anim = "type" | "phone" | "idle" | "talk";

export interface Look {
  skin: string;
  hair: string;
  hairStyle: "short" | "long" | "bun" | "bob" | "curly" | "buzz";
  shirt: string;
  pants: string;
  glasses?: boolean;
  headset?: boolean;
}

type Action =
  | { t: "go"; station: Station }
  | { t: "goTo"; room: RoomId; to: Vec2 }
  | { t: "pose"; pose: Pose; anim: Anim; rot?: number }
  | { t: "face"; x: number; z: number }
  | { t: "say"; text: string; kind: BubbleKind; dur: number }
  | { t: "bubble"; bubble: Bubble | null }
  | { t: "activity"; text: string }
  | { t: "wait"; dur: number }
  | { t: "cue"; fn: (sim: Sim) => void };

export interface Agent {
  id: string;
  name: string;
  role: string;
  dept: RoomId;
  look: Look;
  home: Station;
  homeAnim: Anim;
  idleActivity: string;
  // live state
  x: number;
  z: number;
  rot: number;
  rotGoal: number;
  pose: Pose;
  anim: Anim;
  walkPhase: number;
  room: RoomId;
  at: Station | null;
  path: Vec2[];
  queue: Action[];
  timer: number;
  started: boolean;
  bubble: Bubble | null;
  activity: string;
}

export interface Sim {
  time: number;
  agents: Agent[];
  timers: { at: number; fn: (sim: Sim) => void }[];
  breakIndex: number;
  /** Called when something the interface shows has changed. */
  onUi: ((a: Agent) => void) | null;
}

const SKIN = ["#f2c9a5", "#e0a57e", "#c68658", "#8d5a3b", "#f6d7bd", "#a9714b"];
const HAIR = ["#2b1d16", "#5a3520", "#c98a3c", "#1c1c22", "#8a4b2a", "#d8c7a8"];

interface Def {
  id: string;
  name: string;
  role: string;
  idle: string;
  anim?: Anim;
  look: Look;
}
const look = (skin: number, hair: number, hairStyle: Look["hairStyle"], shirt: string, pants: string, extra: Partial<Look> = {}): Look => ({
  skin: SKIN[skin] ?? "#e0a57e",
  hair: HAIR[hair] ?? "#2b1d16",
  hairStyle,
  shirt,
  pants,
  ...extra,
});

const PURPLE = "#6d4cf0";
const BLUE = "#3f7cf2";
const WHITE = "#f4f1ea";
const YELLOW = "#f2b63c";
const TEAL = "#2fa59a";
const CORAL = "#e9735e";
const NAVY = "#2c3352";
const SAND = "#b9a58a";
const GREY = "#565b6e";

const DEFS: Def[] = [
  { id: "lia", name: "Lia", role: "Recepcionista", idle: "Recebendo solicitações", look: look(0, 2, "bun", PURPLE, NAVY) },
  { id: "helena", name: "Helena", role: "Gerente Comercial", idle: "Acompanhando a operação", look: look(1, 0, "long", WHITE, NAVY, { glasses: true }) },
  { id: "rafael", name: "Rafael", role: "Coordenador", idle: "Organizando as atividades", look: look(2, 3, "short", BLUE, GREY) },
  { id: "bruno", name: "Bruno", role: "Agente de Pesquisa", idle: "Disponível", look: look(4, 1, "curly", TEAL, NAVY) },
  { id: "camila", name: "Camila", role: "Agente de Mapeamento", idle: "Disponível", look: look(3, 3, "bob", YELLOW, GREY) },
  { id: "sofia", name: "Sofia", role: "Analista de Inteligência Comercial", idle: "Disponível", look: look(0, 4, "long", PURPLE, SAND, { glasses: true }) },
  { id: "diego", name: "Diego", role: "Analista de Inteligência Comercial", idle: "Disponível", look: look(5, 0, "buzz", WHITE, NAVY) },
  { id: "otavio", name: "Otávio", role: "Analista de Indicadores", idle: "Acompanhando os indicadores", look: look(1, 5, "short", NAVY, SAND, { glasses: true }) },
  { id: "marina", name: "Marina", role: "Agente de Prospecção", idle: "Disponível", look: look(2, 0, "bun", CORAL, NAVY, { headset: true }) },
  { id: "thiago", name: "Thiago", role: "Agente de Atendimento", idle: "Disponível", anim: "phone", look: look(4, 2, "short", BLUE, GREY, { headset: true }) },
  { id: "julia", name: "Júlia", role: "Agente de Prospecção", idle: "Disponível", look: look(3, 3, "curly", PURPLE, SAND, { headset: true }) },
  { id: "pedro", name: "Pedro", role: "Agente de Follow-up", idle: "Disponível", look: look(0, 1, "short", TEAL, NAVY) },
  { id: "ana", name: "Ana", role: "Agente de Relacionamento", idle: "Disponível", anim: "phone", look: look(5, 0, "long", YELLOW, NAVY) },
  { id: "lucas", name: "Lucas", role: "Agente de CRM", idle: "Disponível", look: look(1, 3, "buzz", PURPLE, GREY, { glasses: true }) },
  { id: "bia", name: "Bia", role: "Agente de Operações", idle: "Disponível", look: look(4, 4, "bob", WHITE, NAVY) },
  { id: "nina", name: "Nina", role: "Agente de Marketing", idle: "Disponível", look: look(2, 2, "long", CORAL, SAND) },
  { id: "caio", name: "Caio", role: "Designer de Materiais", idle: "Disponível", look: look(0, 0, "curly", BLUE, NAVY) },
];

export function createSim(): Sim {
  const agents = DEFS.map((d): Agent => {
    const home = getStation(d.id);
    return {
      id: d.id,
      name: d.name,
      role: d.role,
      dept: home.room,
      look: d.look,
      home,
      homeAnim: d.anim ?? "type",
      idleActivity: d.idle,
      x: home.seat[0],
      z: home.seat[1],
      rot: home.rot,
      rotGoal: home.rot,
      pose: "sit",
      anim: d.anim ?? "type",
      walkPhase: 0,
      room: home.room,
      at: home,
      path: [],
      queue: [],
      timer: 0,
      started: false,
      bubble: null,
      activity: d.idle,
    };
  });
  const sim: Sim = { time: 0, agents, timers: [], breakIndex: 0, onUi: null };
  // The scripted demo request loop (stageRequest) is disabled: work bubbles now come only from real backend tasks.
  void stageRequest;
  after(sim, 6, sideEvent);
  return sim;
}

export function getAgent(sim: Sim, id: string): Agent {
  const a = sim.agents.find((x) => x.id === id);
  if (!a) throw new Error(`unknown agent ${id}`);
  return a;
}

const after = (sim: Sim, delay: number, fn: (sim: Sim) => void) => {
  sim.timers.push({ at: sim.time + delay, fn });
};

// ---------------------------------------------------------------- stepping
function angleDelta(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function startAction(sim: Sim, a: Agent, act: Action): void {
  switch (act.t) {
    case "go":
      a.path = buildPath(a.room, a.at?.approach ?? [], act.station.room, act.station.approach, act.station.seat);
      a.pose = "walk";
      a.at = null;
      break;
    case "goTo":
      a.path = buildPath(a.room, a.at?.approach ?? [], act.room, [], act.to);
      a.pose = "walk";
      a.at = null;
      break;
    case "pose":
      a.pose = act.pose;
      a.anim = act.anim;
      if (act.rot !== undefined) a.rotGoal = act.rot;
      break;
    case "face":
      a.rotGoal = Math.atan2(act.x - a.x, act.z - a.z);
      break;
    case "say":
      a.bubble = { text: act.text, kind: act.kind };
      a.timer = act.dur;
      if (a.pose !== "sit") a.anim = "talk";
      break;
    case "bubble":
      a.bubble = act.bubble;
      break;
    case "activity":
      a.activity = act.text;
      break;
    case "wait":
      a.timer = act.dur;
      break;
    case "cue":
      act.fn(sim);
      break;
  }
  sim.onUi?.(a);
}

/** Advances one action; returns true when it has finished. */
function runAction(sim: Sim, a: Agent, act: Action, dt: number): boolean {
  if (act.t === "go" || act.t === "goTo") {
    let budget = WALK_SPEED * dt;
    while (budget > 0) {
      const next = a.path[0];
      if (!next) break;
      const dx = next[0] - a.x;
      const dz = next[1] - a.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= budget) {
        a.x = next[0];
        a.z = next[1];
        a.path.shift();
        a.walkPhase += dist * STRIDE;
        budget -= dist;
      } else {
        a.x += (dx / dist) * budget;
        a.z += (dz / dist) * budget;
        a.rotGoal = Math.atan2(dx, dz);
        a.walkPhase += budget * STRIDE;
        budget = 0;
      }
    }
    if (a.path.length > 0) return false;
    a.pose = "stand";
    a.anim = "idle";
    if (act.t === "go") {
      a.room = act.station.room;
      a.at = act.station;
    } else {
      a.room = act.room;
    }
    sim.onUi?.(a);
    return true;
  }
  if (act.t === "say" || act.t === "wait") {
    a.timer -= dt;
    if (a.timer > 0) return false;
    if (act.t === "say") {
      a.bubble = null;
      if (a.anim === "talk") a.anim = "idle";
      sim.onUi?.(a);
    }
    return true;
  }
  return true;
}

export function stepSim(sim: Sim, dt: number): void {
  sim.time += dt;
  for (let i = sim.timers.length - 1; i >= 0; i--) {
    const t = sim.timers[i];
    if (t && t.at <= sim.time) {
      sim.timers.splice(i, 1);
      t.fn(sim);
    }
  }
  for (const a of sim.agents) {
    const act = a.queue[0];
    if (act) {
      if (!a.started) {
        a.started = true;
        startAction(sim, a, act);
      }
      if (runAction(sim, a, act, dt)) {
        a.queue.shift();
        a.started = false;
      }
    }
    a.rot += angleDelta(a.rot, a.rotGoal) * (1 - Math.exp(-TURN_RATE * dt));
  }
}

// ---------------------------------------------------------------- behaviours
const isFree = (a: Agent) => a.queue.length === 0 && a.at === a.home;

function goHome(a: Agent): Action[] {
  return [
    { t: "go", station: a.home },
    { t: "pose", pose: "sit", anim: a.homeAnim, rot: a.home.rot },
    { t: "activity", text: a.idleActivity },
  ];
}

/** Walk to a colleague's room, hand something over, come back. */
function handOff(sim: Sim, fromId: string, toId: string, text: string, kind: BubbleKind, onArrive: (sim: Sim) => void, then: (sim: Sim) => void): void {
  const a = getAgent(sim, fromId);
  const target = getAgent(sim, toId);
  const r = getRoom(target.home.room);
  a.queue.push(
    { t: "bubble", bubble: null },
    { t: "activity", text: `Levando tarefa para ${target.name}` },
    { t: "pose", pose: "stand", anim: "idle" },
    { t: "goTo", room: r.id, to: r.visit },
    { t: "face", x: target.home.seat[0], z: target.home.seat[1] },
    { t: "say", text, kind, dur: 3.2 },
    { t: "cue", fn: onArrive },
    ...goHome(a),
    { t: "cue", fn: then },
  );
}

function setWork(sim: Sim, id: string, text: string, activity: string, kind: BubbleKind = "work", anim: Anim = "type"): void {
  const a = getAgent(sim, id);
  a.bubble = { text, kind };
  a.activity = activity;
  if (a.pose === "sit") a.anim = anim;
  sim.onUi?.(a);
}

function clearWork(sim: Sim, id: string): void {
  const a = getAgent(sim, id);
  a.bubble = null;
  a.activity = a.idleActivity;
  a.anim = a.pose === "sit" ? a.homeAnim : a.anim;
  sim.onUi?.(a);
}

// The demo loop: one request travelling through the whole operation.
function stageRequest(sim: Sim): void {
  const lia = getAgent(sim, "lia");
  lia.queue.push({ t: "say", text: "Nova solicitação", kind: "new", dur: 3 });
  after(sim, 2.5, (s) =>
    handOff(s, "helena", "rafael", "Nova tarefa", "new",
      (s2) => setWork(s2, "rafael", "Planejando", "Distribuindo a tarefa"),
      (s2) => after(s2, 2, stageResearch)),
  );
}

function stageResearch(sim: Sim): void {
  handOff(sim, "rafael", "bruno", "Nova tarefa", "new",
    (s) => setWork(s, "bruno", "Pesquisando", "Mapeando empresas"),
    (s) => after(s, 5, stageIntel));
}

function stageIntel(sim: Sim): void {
  handOff(sim, "bruno", "sofia", "Mapeamento pronto", "done",
    (s) => setWork(s, "sofia", "Analisando", "Qualificando oportunidades"),
    (s) => after(s, 5, stageProspect));
}

function stageProspect(sim: Sim): void {
  handOff(sim, "sofia", "marina", "Leads qualificados", "done",
    (s) => setWork(s, "marina", "Preparando abordagem", "Redigindo a abordagem"),
    (s) => after(s, 5, stageApproval));
}

function stageApproval(sim: Sim): void {
  handOff(sim, "marina", "helena", "Aguardando aprovação", "wait",
    (s) => getAgent(s, "helena").queue.push({ t: "say", text: "Aprovado", kind: "done", dur: 3 }),
    (s) => {
      setWork(s, "marina", "Em contato", "Falando com o contato", "work", "phone");
      after(s, 6, stageCrm);
    });
}

function stageCrm(sim: Sim): void {
  handOff(sim, "marina", "lucas", "Registrar contato", "new",
    (s) => setWork(s, "lucas", "Atualizando CRM", "Atualizando o registro"),
    (s) =>
      after(s, 4, (s2) => {
        clearWork(s2, "lucas");
        getAgent(s2, "lucas").queue.push({ t: "say", text: "Tarefa concluída", kind: "done", dur: 4 });
        after(s2, 8, stageRequest);
      }));
}

const BREAKERS = ["camila", "diego", "thiago", "ana", "bia", "caio", "julia", "pedro", "nina", "otavio"];
const BREAK_SPOTS = ["c1", "l1", "c2", "l3", "c3", "l5", "l2", "l4"];

function takeBreak(a: Agent, spot: Station, text: string, stay: number): void {
  const sitting = spot.kind !== "stand";
  a.queue.push(
    { t: "activity", text: spot.room === "copa" ? "Pausa na copa" : spot.room === "lounge" ? "Pausa no lounge" : "Em reunião" },
    { t: "pose", pose: "stand", anim: "idle" },
    { t: "go", station: spot },
    { t: "pose", pose: sitting ? "sit" : "stand", anim: "idle", rot: spot.rot },
    { t: "say", text, kind: "talk", dur: 2.6 },
    { t: "wait", dur: stay },
    { t: "pose", pose: "stand", anim: "idle" },
    ...goHome(a),
  );
}

function sideEvent(sim: Sim): void {
  const n = sim.breakIndex++;
  const occupied = new Set(sim.agents.flatMap((a) => a.queue.flatMap((q) => (q.t === "go" ? [q.station.id] : []))));
  for (const a of sim.agents) if (a.at) occupied.add(a.at.id);
  if (n % 5 === 4) {
    // a short alignment in the meeting room
    const seats = ["m1", "m2", "m3"].filter((s) => !occupied.has(s));
    const people = sim.agents.filter((a) => BREAKERS.includes(a.id) && isFree(a)).slice(0, 3);
    if (seats.length === 3 && people.length === 3) {
      people.forEach((a, i) => {
        const seat = seats[i];
        if (seat) takeBreak(a, getStation(seat), "Em reunião", 12);
      });
    }
  } else {
    const a = BREAKERS.map((id) => getAgent(sim, id)).find((x, i) => i >= n % BREAKERS.length && isFree(x));
    const spotId = BREAK_SPOTS.find((s, i) => i >= n % BREAK_SPOTS.length && !occupied.has(s));
    if (a && spotId) {
      const spot = getStation(spotId);
      takeBreak(a, spot, spot.room === "copa" ? "Café" : "Pausa", 9);
    }
  }
  after(sim, 9, sideEvent);
}

/** Real backend status → the agent's bubble. Ambient walks stay simulated; work bubbles never are. */
export function setRealWork(sim: Sim, id: string, text: string | null, kind: BubbleKind = "work"): void {
  const a = sim.agents.find((x) => x.id === id);
  if (!a) return;
  if (!text) { if (a.bubble && a.bubble.kind !== "talk") clearWork(sim, id); return; }
  if (a.bubble?.text === text) return;
  setWork(sim, id, text, text, kind, a.id === "thiago" || a.id === "ana" ? "phone" : "type");
}
