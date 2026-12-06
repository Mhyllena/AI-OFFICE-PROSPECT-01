import { Maximize2, Minimize2, ScanSearch, X } from "lucide-react";
import { useEffect, useState } from "react";
import { ROOMS, getRoom } from "../sim/layout";
import type { Sim } from "../sim/office";
import { useOffice } from "../store";

function BrandMark() {
  return (
    <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden="true">
      <rect width="32" height="32" rx="9" className="fill-primary" />
      <path d="M9 18l7-8 7 8M16 11v12" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" className="text-primary-foreground" />
    </svg>
  );
}

const SOON = "Disponível depois da aprovação da direção artística";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-border px-5 py-4">
      <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}

function SoonList({ items }: { items: string[] }) {
  return (
    <ul className="space-y-1.5">
      {items.map((f) => (
        <li key={f}>
          <button type="button" disabled title={SOON} className="flex w-full items-center justify-between rounded-lg border border-border bg-secondary/60 px-3 py-2 text-left text-sm text-secondary-foreground opacity-70">
            <span>{f}</span>
            <span className="text-[10px] uppercase tracking-wide text-muted-foreground">em breve</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function SidePanel({ sim }: { sim: Sim }) {
  const focus = useOffice((s) => s.focus);
  const ui = useOffice((s) => s.ui);
  const setFocus = useOffice((s) => s.setFocus);
  if (focus.kind === "overview") return null;

  const close = (
    <button type="button" onClick={() => setFocus({ kind: "overview" })} aria-label="Fechar painel" className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground">
      <X className="size-4" />
    </button>
  );

  if (focus.kind === "agent") {
    const agent = sim.agents.find((a) => a.id === focus.id);
    if (!agent) return null;
    const live = ui[agent.id];
    const where = getRoom(live?.room ?? agent.room);
    return (
      <aside className="pointer-events-auto absolute bottom-20 right-4 top-20 z-30 flex w-80 max-w-[calc(100vw-2rem)] flex-col overflow-y-auto rounded-2xl border border-border bg-card/95 text-card-foreground shadow-panel backdrop-blur-md">
        <header className="flex items-start justify-between gap-3 px-5 py-4">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">{getRoom(agent.dept).name}</p>
            <h2 className="truncate text-xl font-bold">{agent.name}</h2>
            <p className="text-sm text-muted-foreground">{agent.role}</p>
          </div>
          {close}
        </header>
        <Section title="Agora">
          <p className="text-sm font-medium">{live?.activity ?? agent.activity}</p>
          <p className="mt-1 text-xs text-muted-foreground">Local: {where.name}</p>
          <p className="mt-3 rounded-lg bg-secondary/60 px-3 py-2 text-xs text-muted-foreground">Movimentação de demonstração. Ainda não há tarefas reais ligadas a este agente.</p>
        </Section>
        <Section title="Com este agente">
          <SoonList items={["Conversar", "Solicitar tarefa", "Acompanhar atividades", "Ver histórico", "Aprovar ações"]} />
        </Section>
      </aside>
    );
  }

  const room = getRoom(focus.id);
  const team = sim.agents.filter((a) => a.dept === room.id);
  const visitors = sim.agents.filter((a) => a.dept !== room.id && (ui[a.id]?.room ?? a.room) === room.id);
  return (
    <aside className="pointer-events-auto absolute bottom-20 right-4 top-20 z-30 flex w-80 max-w-[calc(100vw-2rem)] flex-col overflow-y-auto rounded-2xl border border-border bg-card/95 text-card-foreground shadow-panel backdrop-blur-md">
      <header className="flex items-start justify-between gap-3 px-5 py-4">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">Departamento</p>
          <h2 className="text-xl font-bold">{room.name}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{room.blurb}</p>
        </div>
        {close}
      </header>
      {team.length > 0 && (
        <Section title="Equipe">
          <ul className="space-y-1.5">
            {team.map((a) => (
              <li key={a.id}>
                <button type="button" onClick={() => setFocus({ kind: "agent", id: a.id })} className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-secondary">
                  <span className="size-7 shrink-0 rounded-full border-2 border-card" style={{ backgroundColor: a.look.shirt }} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{a.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">{ui[a.id]?.activity ?? a.activity}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section title="Aqui agora">
        {visitors.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum agente de outro departamento no momento.</p>
        ) : (
          <ul className="space-y-1.5">
            {visitors.map((a) => (
              <li key={a.id}>
                <button type="button" onClick={() => setFocus({ kind: "agent", id: a.id })} className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-secondary">
                  <span className="size-7 shrink-0 rounded-full border-2 border-card" style={{ backgroundColor: a.look.shirt }} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{a.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">{a.role}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Section>
      {room.functions.length > 0 && (
        <Section title="Funções do departamento">
          <SoonList items={room.functions} />
        </Section>
      )}
    </aside>
  );
}

export function Hud({ sim }: { sim: Sim }) {
  const focus = useOffice((s) => s.focus);
  const setFocus = useOffice((s) => s.setFocus);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const on = () => setFull(document.fullscreenElement !== null);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen();
  };
  const tool = "pointer-events-auto inline-flex items-center gap-2 rounded-full border border-border bg-card/90 px-3.5 py-2 text-sm font-semibold text-card-foreground shadow-md backdrop-blur-md transition-colors hover:bg-card disabled:opacity-50";

  return (
    <div className="pointer-events-none absolute inset-0 z-30">
      <header className="absolute left-4 right-4 top-4 flex items-start justify-between gap-3">
        <div className="pointer-events-auto flex min-w-0 items-center gap-3 rounded-full border border-border bg-card/90 py-1.5 pl-1.5 pr-4 shadow-md backdrop-blur-md">
          <BrandMark />
          <div className="min-w-0 leading-tight">
            <h1 className="truncate text-sm font-bold text-card-foreground">
              Dealer<span className="text-primary">UP</span> · Escritório Virtual
            </h1>
            <p className="truncate text-[11px] text-muted-foreground">Prévia visual · movimentações de demonstração</p>
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <button type="button" className={tool} onClick={() => setFocus({ kind: "overview" })} disabled={false}>
            <ScanSearch className="size-4" />
            <span className="hidden sm:inline">Visão geral</span>
          </button>
          <button type="button" className={tool} onClick={toggleFull} aria-label={full ? "Sair da tela cheia" : "Tela cheia"}>
            {full ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
            <span className="hidden sm:inline">{full ? "Sair da tela cheia" : "Tela cheia"}</span>
          </button>
        </div>
      </header>

      <SidePanel sim={sim} />

      <nav aria-label="Departamentos" className="pointer-events-auto absolute bottom-4 left-4 right-4 mx-auto flex max-w-fit gap-1.5 overflow-x-auto rounded-full border border-border bg-card/90 p-1.5 shadow-md backdrop-blur-md">
        {ROOMS.map((r) => {
          const active = focus.kind === "room" && focus.id === r.id;
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => setFocus({ kind: "room", id: r.id })}
              className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`}
            >
              {r.name.split(" e ")[0]}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
