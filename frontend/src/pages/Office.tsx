import { lazy, Suspense, useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Paperclip } from "lucide-react";
import Shell from "@/components/Shell";
import { AgentPanel, invalidateWork, useAgents } from "@/components/AgentPanel";
import { apiGet, apiPost, apiUpload, errMsg } from "@/lib/api";
import type { Dashboard, Material, ResearchJob, Task } from "@/lib/types";
import { useOffice } from "@/game/store";
import { ROOMS, type RoomId } from "@/game/sim/layout";

const OfficeApp = lazy(() => import("@/game/OfficeApp"));

export default function Office() {
  const nav = useNavigate();
  const agents = useAgents();
  const dash = useQuery({ queryKey: ["dashboard"], queryFn: () => apiGet<Dashboard>("/dashboard") });
  const [company, setCompany] = useState("");
  const [prompt, setPrompt] = useState("");
  const [recipient, setRecipient] = useState("lia");
  const [file, setFile] = useState<File | null>(null);
  const [paused, setPaused] = useState(false);
  const [panel, setPanel] = useState<string | null>(null);
  const focus = useOffice((s) => s.focus);
  const st = useOffice.getState();
  useEffect(() => { if (focus.kind === "agent") setPanel(focus.id); }, [focus]);

  const research = useMutation({
    mutationFn: () => apiPost<ResearchJob>("/research", { query: company }),
    onSuccess: (j) => { toast.success("Pesquisa iniciada — Bruno está pesquisando na internet"); invalidateWork(); nav(`/pesquisa?job=${j.id}`); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const delegate = useMutation({
    mutationFn: async () => {
      const ids = file ? [(await apiUpload<Material>(file, { purpose: "attachment" })).id] : [];
      return apiPost<Task>("/tasks", { title: prompt.slice(0, 120), instruction: prompt, agent_id: recipient, priority: "media", file_ids: ids });
    },
    onSuccess: () => { toast.success("Tarefa delegada e em execução"); setPrompt(""); setFile(null); invalidateWork(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const statuses = (agents.data ?? []).map((a) => ({ id: a.id, status: a.status }));
  const busy = (agents.data ?? []).filter((a) => a.status !== "Disponível").length;

  return <Shell title="Escritório virtual">
    <section className="du-hero" data-testid="office-hero">
      <h1>O que vamos criar hoje?</h1>
      <p className="opacity-80">Sua equipe. Suas ideias. Um só lugar.</p>
      <div className="mx-auto mt-4 flex max-w-3xl flex-col gap-2 sm:flex-row">
        <input className="min-w-0 flex-1" placeholder="Nome do grupo ou concessionária" value={company} onChange={(e) => setCompany(e.target.value)} onKeyDown={(e) => e.key === "Enter" && company.length > 1 && research.mutate()} data-testid="hero-company-input" />
        <button className="du-btn-grad" disabled={company.length < 2 || research.isPending} onClick={() => research.mutate()} data-testid="hero-research-button">{research.isPending ? "Iniciando…" : "Pesquisar e cadastrar"}</button>
      </div>
      <div className="mx-auto mt-2 max-w-3xl"><textarea className="!w-full" rows={3} placeholder="Descreva uma tarefa para sua equipe" value={prompt} onChange={(e) => setPrompt(e.target.value)} data-testid="hero-task-input" /></div>
      <div className="mx-auto mt-2 flex max-w-3xl flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 max-w-full items-center gap-2">
          <select className="min-w-0 max-w-[62vw] sm:max-w-none" value={recipient} onChange={(e) => setRecipient(e.target.value)} data-testid="hero-agent-select">{(agents.data ?? []).map((a) => <option key={a.id} value={a.id}>{a.name} — {a.department}</option>)}</select>
          <label className="du-btn-soft !py-2 text-xs" data-testid="hero-attach-label"><Paperclip size={14} />{file ? file.name.slice(0, 18) : "Anexo"}<input type="file" hidden onChange={(e) => setFile(e.target.files?.[0] ?? null)} data-testid="hero-attach-input" /></label>
        </div>
        <button className="du-btn-grad" disabled={!prompt.trim() || delegate.isPending} onClick={() => delegate.mutate()} data-testid="hero-delegate-button">✦ Delegar tarefa</button>
      </div>
    </section>
    <section className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <span data-testid="office-stats">{ROOMS.length} ambientes · {agents.data?.length ?? 17} personagens · {busy} agentes com atividades · {dash.data?.tasks_open ?? 0} tarefas · {dash.data?.groups ?? 0} leads</span>
      <div className="flex flex-wrap gap-2">
        <button className="du-btn-soft !px-3 !py-1 text-xs" onClick={() => st.zoomBy(-1)} data-testid="office-zoom-out">−</button>
        <button className="du-btn-soft !px-3 !py-1 text-xs" onClick={() => st.zoomBy(1)} data-testid="office-zoom-in">+</button>
        <button className="du-btn-soft !py-1 text-xs" onClick={() => st.setFocus({ kind: "overview" })} data-testid="office-overview">Visão geral</button>
        <select className="du-btn-soft !w-auto !py-1 text-xs" defaultValue="" onChange={(e) => e.target.value && st.setFocus({ kind: "room", id: e.target.value as RoomId })} data-testid="office-room-select"><option value="">Ir para departamento</option>{ROOMS.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
        <button className="du-btn-soft !py-1 text-xs" onClick={() => { setPaused(!paused); window.dispatchEvent(new CustomEvent("office-pause", { detail: !paused })); }} data-testid="office-pause">{paused ? "Retomar movimento" : "Pausar movimento"}</button>
      </div>
    </section>
    <div className="du-viewport" data-testid="office-viewport"><Suspense fallback={<div className="bg-stage absolute inset-0" />}><OfficeApp statuses={statuses} /></Suspense></div>
    <small className="du-muted">Arraste para navegar · Scroll/pinça para aproximar · Clique nos agentes para conversar e delegar. Movimentos ambientais são simulações; balões de trabalho refletem tarefas reais.</small>
    {panel && <AgentPanel agentId={panel} onClose={() => { setPanel(null); st.setFocus({ kind: "overview" }); }} />}
  </Shell>;
}
