import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import Shell, { confirmDanger, Page } from "@/components/Shell";
import { AgentPanel, dotClass, invalidateWork, TaskCard, useAgents } from "@/components/AgentPanel";
import { apiDelete, apiGet, apiPost, errMsg } from "@/lib/api";
import type { Group, Task } from "@/lib/types";

export function Agents() {
  const agents = useAgents();
  const [open, setOpen] = useState<string | null>(null);
  const deps = [...new Set((agents.data ?? []).map((a) => a.department))];
  return <Shell title="Agentes"><Page title="Agentes operacionais">
    {deps.map((dep) => <div key={dep} className="mb-5"><h3 className="du-muted mb-2 text-xs font-bold uppercase tracking-wider">{dep}</h3>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{(agents.data ?? []).filter((a) => a.department === dep).map((a) => <button key={a.id} onClick={() => setOpen(a.id)} className="du-card du-card-hover text-left" data-testid={`agent-card-${a.id}`}>
        <div className="flex items-center justify-between"><b>{a.name}</b><span className="du-chip text-[11px]"><i className={dotClass(a.status)} /> {a.status}</span></div>
        <p className="du-muted text-xs">{a.role}</p><p className="mt-2 line-clamp-3 text-sm">{a.responsibilities}</p>
        <p className="du-muted mt-2 text-xs">{a.pending} pendentes · {a.done} concluídas</p></button>)}</div></div>)}
    {open && <AgentPanel agentId={open} onClose={() => setOpen(null)} />}
  </Page></Shell>;
}

const TYPE_LABEL: Record<string, string> = { task: "Tarefa", followup: "Follow-up", meeting: "Reunião", presentation: "Apresentação", agent: "Agente" };

function Agenda({ tasks }: { tasks: Task[] }) {
  const [mode, setMode] = useState<"dia" | "semana" | "mes">("semana");
  const [ref, setRef] = useState(() => new Date());
  const days = useMemo(() => {
    const start = new Date(ref); start.setHours(0, 0, 0, 0);
    if (mode === "semana") start.setDate(start.getDate() - start.getDay());
    if (mode === "mes") start.setDate(1);
    const n = mode === "dia" ? 1 : mode === "semana" ? 7 : new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
    return Array.from({ length: n }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  }, [mode, ref]);
  const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const shift = (k: number) => { const d = new Date(ref); if (mode === "mes") d.setMonth(d.getMonth() + k); else d.setDate(d.getDate() + k * (mode === "dia" ? 1 : 7)); setRef(d); };
  return <div className="du-card" data-testid="agenda">
    <div className="mb-3 flex flex-wrap items-center gap-2">{(["dia", "semana", "mes"] as const).map((m) => <button key={m} className={mode === m ? "du-btn-grad !py-1" : "du-btn-soft !py-1"} onClick={() => setMode(m)} data-testid={`agenda-mode-${m}`}>{m === "mes" ? "Mês" : m[0].toUpperCase() + m.slice(1)}</button>)}
      <button className="du-btn-soft !py-1" onClick={() => shift(-1)}>‹</button><b>{ref.toLocaleDateString("pt-BR", { month: "long", year: "numeric", ...(mode === "dia" ? { day: "numeric" } : {}) })}</b><button className="du-btn-soft !py-1" onClick={() => shift(1)}>›</button></div>
    <div className={`grid gap-2 ${mode === "dia" ? "" : "grid-cols-2 md:grid-cols-7"}`}>{days.map((d) => { const items = tasks.filter((t) => t.due?.startsWith(key(d)));
      return <div key={key(d)} className="min-h-20 rounded-lg border p-2 text-xs" style={{ borderColor: "var(--du-line)" }}><b>{d.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit" })}</b>
        {items.map((t) => <div key={t.id} className={`mt-1 rounded px-1 py-0.5 ${t.status === "Concluído" ? "line-through opacity-60" : ""}`} style={{ background: "#FF329B22" }}>{t.due?.slice(11, 16)} {TYPE_LABEL[t.type]}: {t.title}</div>)}</div>; })}</div>
  </div>;
}

export function Tasks() {
  const agents = useAgents();
  const tasks = useQuery({ queryKey: ["tasks"], queryFn: () => apiGet<Task[]>("/tasks"), refetchInterval: 8000 });
  const groups = useQuery({ queryKey: ["groups", "mini"], queryFn: () => apiGet<Group[]>("/groups") });
  const [f, setF] = useState({ title: "", type: "task", due: "", priority: "media", group_id: "", agent_id: "", subtasks: "" });
  const [tab, setTab] = useState<"lista" | "agenda" | "agentes">("lista");
  const create = useMutation({ mutationFn: () => apiPost<Task>("/tasks", { ...f, instruction: f.title, due: f.due || null, group_id: f.group_id || null, agent_id: f.agent_id || null, subtasks: f.subtasks.split("\n").filter(Boolean).map((text) => ({ text, done: false })) }),
    onSuccess: () => { setF({ ...f, title: "", subtasks: "" }); invalidateWork(); toast.success("Salvo no banco de dados"); }, onError: (e) => toast.error(errMsg(e)) });
  const act = useMutation({ mutationFn: ({ id, ...b }: { id: string; action: string; data?: Record<string, unknown> }) => apiPost(`/tasks/${id}/action`, b), onSuccess: invalidateWork });
  const del = useMutation({ mutationFn: (id: string) => apiDelete(`/tasks/${id}`), onSuccess: invalidateWork });
  const all = tasks.data ?? [];
  const nowS = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const manual = all.filter((t) => !t.agent_id);
  const overdue = manual.filter((t) => t.due && t.due < nowS && !["Concluído", "Cancelada"].includes(t.status));
  const gname = (id?: string | null) => groups.data?.find((g) => g.id === id)?.name;
  return <Shell title="Tarefas e Agenda"><Page title="Tarefas, follow-ups e agenda">
    <div className="du-card mb-4 grid gap-2 md:grid-cols-6">
      <input className="md:col-span-2" placeholder="Nova tarefa, follow-up ou reunião" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} data-testid="task-title-input" />
      <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} data-testid="task-type-select">{["task", "followup", "meeting", "presentation"].map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}</select>
      <input type="datetime-local" value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} data-testid="task-due-input" />
      <select value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })} data-testid="task-priority-select"><option value="baixa">Baixa</option><option value="media">Média</option><option value="alta">Alta</option></select>
      <select value={f.group_id} onChange={(e) => setF({ ...f, group_id: e.target.value })} data-testid="task-group-select"><option value="">Lead (opcional)</option>{(groups.data ?? []).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
      <select value={f.agent_id} onChange={(e) => setF({ ...f, agent_id: e.target.value })} data-testid="task-agent-select"><option value="">Para mim (manual)</option>{(agents.data ?? []).map((a) => <option key={a.id} value={a.id}>Delegar a {a.name}</option>)}</select>
      <textarea className="md:col-span-4 !min-h-10" placeholder="Subtarefas (uma por linha)" value={f.subtasks} onChange={(e) => setF({ ...f, subtasks: e.target.value })} data-testid="task-subtasks-input" />
      <button className="du-btn-grad" disabled={!f.title || create.isPending} onClick={() => create.mutate()} data-testid="task-create-button">Salvar</button>
    </div>
    <div className="du-tabs">{(["lista", "agenda", "agentes"] as const).map((t) => <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)} data-testid={`tasks-tab-${t}`}>{t === "lista" ? `Minhas tarefas (${manual.length})` : t === "agenda" ? "Agenda" : `Execuções dos agentes (${all.length - manual.length})`}</button>)}</div>
    {overdue.length > 0 && tab === "lista" && <p className="du-chip err mb-3" data-testid="tasks-overdue">{overdue.length} tarefa(s) atrasada(s)</p>}
    {tab === "lista" && <div className="du-card overflow-x-auto"><table className="du-table" data-testid="tasks-table"><thead><tr><th /><th>Tarefa</th><th>Tipo</th><th>Prazo</th><th>Prioridade</th><th>Lead</th><th>Status</th><th /></tr></thead><tbody>
      {manual.map((t) => <tr key={t.id} className={overdue.includes(t) ? "text-red-400" : ""}><td><input type="checkbox" checked={t.status === "Concluído"} onChange={(e) => act.mutate({ id: t.id, action: e.target.checked ? "complete" : "reopen" })} data-testid={`task-done-${t.id}`} /></td>
        <td><b>{t.title}</b>{t.subtasks.map((s, i) => <label key={i} className="block text-xs"><input type="checkbox" checked={s.done} onChange={() => act.mutate({ id: t.id, action: "update", data: { subtasks: t.subtasks.map((x, j) => (j === i ? { ...x, done: !x.done } : x)) } })} /> {s.text}</label>)}</td>
        <td>{TYPE_LABEL[t.type]}</td><td><input type="datetime-local" className="!w-44 !p-1 text-xs" defaultValue={t.due ?? ""} onBlur={(e) => e.target.value !== (t.due ?? "") && act.mutate({ id: t.id, action: "update", data: { due: e.target.value } })} data-testid={`task-reschedule-${t.id}`} /></td>
        <td>{t.priority}</td><td>{gname(t.group_id) ?? "—"}</td><td>{t.status}</td><td><button className="du-btn-soft !px-2 !py-1 text-xs" onClick={() => confirmDanger("Excluir tarefa?") && del.mutate(t.id)}>Excluir</button></td></tr>)}</tbody></table>
      {!manual.length && <p className="du-muted p-2">Nenhuma tarefa.</p>}</div>}
    {tab === "agenda" && <Agenda tasks={all} />}
    {tab === "agentes" && <div className="grid gap-3 lg:grid-cols-2">{all.filter((t) => t.agent_id).map((t) => <TaskCard key={t.id} t={t} agents={agents.data ?? []} />)}</div>}
  </Page></Shell>;
}
