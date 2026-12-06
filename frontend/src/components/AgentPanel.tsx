import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { X } from "lucide-react";
import { apiGet, apiPost, apiUpload, errMsg } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import type { Agent, Material, Message, Task } from "@/lib/types";

const ACTIVE = ["Na fila", "Pesquisando", "Analisando", "Criando conteúdo", "Executando", "Encaminhando"];
export const dotClass = (s: string) => (s === "Falha na execução" ? "du-dot fail" : ACTIVE.includes(s) ? "du-dot busy" : "du-dot");

export function useAgents() {
  return useQuery({ queryKey: ["agents"], queryFn: () => apiGet<Agent[]>("/agents"), refetchInterval: (q) => (q.state.data?.some((a) => ACTIVE.includes(a.status)) ? 4000 : 20000) });
}

export function invalidateWork() {
  for (const k of ["agents", "tasks", "dashboard", "groups", "notifications", "group"]) queryClient.invalidateQueries({ queryKey: [k] });
}

export function TaskCard({ t, agents }: { t: Task; agents: Agent[] }) {
  const [fb, setFb] = useState("");
  const [fwd, setFwd] = useState("");
  const act = useMutation({
    mutationFn: (b: { action: string; feedback?: string; agent_id?: string }) => apiPost<Task>(`/tasks/${t.id}/action`, b),
    onSuccess: () => { invalidateWork(); toast.success("Tarefa atualizada"); }, onError: (e) => toast.error(errMsg(e)),
  });
  const agent = agents.find((a) => a.id === t.agent_id);
  return <div className="du-card space-y-2 !p-3 text-sm" data-testid={`task-card-${t.id}`}>
    <div className="flex items-start justify-between gap-2">
      <div><b>{t.title}</b><div className="du-muted text-xs">{agent ? `${agent.name} · ${agent.department}` : "Tarefa manual"} · prioridade {t.priority}{t.due ? ` · prazo ${t.due.replace("T", " ")}` : ""}</div></div>
      <span className="du-chip whitespace-nowrap" data-testid="task-status"><i className={dotClass(t.status)} /> {t.status}</span>
    </div>
    {t.result && <div className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-lg p-2 text-[13px]" style={{ background: "var(--du-bg)" }} data-testid="task-result">{t.result}</div>}
    {t.error && <p className="text-xs text-red-400" data-testid="task-error">Erro: {t.error}</p>}
    {t.actions?.length ? <p className="du-muted text-xs">Ferramentas usadas: {t.actions.join(", ")}</p> : null}
    {t.status === "Aguardando aprovação" && <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <button className="du-btn-grad !py-1.5 text-xs" data-testid="task-approve-button" onClick={() => act.mutate({ action: "approve" })}>Aprovar</button>
        <button className="du-btn-soft !py-1.5 text-xs" data-testid="task-reject-button" onClick={() => act.mutate({ action: "reject", feedback: fb })}>Rejeitar</button>
        <button className="du-btn-soft !py-1.5 text-xs" data-testid="task-changes-button" disabled={!fb} onClick={() => act.mutate({ action: "changes", feedback: fb })}>Solicitar alterações</button>
      </div>
      <input className="du-input" placeholder="Comentário / alterações desejadas" value={fb} onChange={(e) => setFb(e.target.value)} data-testid="task-feedback-input" />
    </div>}
    {t.agent_id && !ACTIVE.includes(t.status) && <div className="flex gap-2">
      <select className="du-input" value={fwd} onChange={(e) => setFwd(e.target.value)} data-testid="task-forward-select"><option value="">Encaminhar para…</option>{agents.filter((a) => a.id !== t.agent_id).map((a) => <option key={a.id} value={a.id}>{a.name} — {a.department}</option>)}</select>
      <button className="du-btn-soft !py-1.5 text-xs" disabled={!fwd} data-testid="task-forward-button" onClick={() => act.mutate({ action: "forward", agent_id: fwd, feedback: fb || t.instruction })}>Encaminhar</button>
      {t.status === "Falha na execução" && <button className="du-btn-soft !py-1.5 text-xs" data-testid="task-retry-button" onClick={() => act.mutate({ action: "retry" })}>Tentar novamente</button>}
    </div>}
  </div>;
}

export function AgentPanel({ agentId, onClose }: { agentId: string; onClose: () => void }) {
  const agents = useAgents();
  const agent = agents.data?.find((a) => a.id === agentId);
  const [tab, setTab] = useState<"chat" | "tasks" | "info">("chat");
  const [text, setText] = useState("");
  const [conv, setConv] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<Message[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const tasks = useQuery({ queryKey: ["tasks", "agent", agentId], queryFn: () => apiGet<Task[]>(`/tasks?agent_id=${agentId}`), refetchInterval: 5000 });
  const send = useMutation({
    mutationFn: () => apiPost<{ conversation_id: string; message: Message }>("/chat", { conversation_id: conv, agent_id: agentId, text }),
    onMutate: () => setMsgs((m) => [...m, { id: "tmp", role: "user", content: text, created_at: "" }]),
    onSuccess: (r) => { setConv(r.conversation_id); setMsgs((m) => [...m, r.message]); setText(""); invalidateWork(); }, onError: (e) => toast.error(errMsg(e)),
  });
  const delegate = useMutation({
    mutationFn: async () => {
      const ids = file ? [(await apiUpload<Material>(file, { purpose: "attachment", category: "Documento" })).id] : [];
      return apiPost<Task>("/tasks", { title: text.slice(0, 120), instruction: text, agent_id: agentId, priority: "media", file_ids: ids });
    },
    onSuccess: () => { toast.success(`Tarefa delegada para ${agent?.name}`); setText(""); setFile(null); setTab("tasks"); invalidateWork(); }, onError: (e) => toast.error(errMsg(e)),
  });
  if (!agent) return null;
  return <div className="du-panel" data-testid="agent-panel">
    <div className="flex items-start justify-between"><div><h2 className="text-xl font-extrabold">{agent.name}</h2><p className="du-muted text-sm">{agent.role} · {agent.department}</p>
      <span className="du-chip mt-1" data-testid="agent-status"><i className={dotClass(agent.status)} /> {agent.status}{agent.current ? ` — ${agent.current}` : ""}</span></div>
      <button className="du-btn-soft" onClick={onClose} data-testid="agent-panel-close"><X size={16} /></button></div>
    <div className="du-tabs mt-4">{(["chat", "tasks", "info"] as const).map((t) => <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)} data-testid={`agent-tab-${t}`}>{t === "chat" ? "Conversar / delegar" : t === "tasks" ? `Tarefas (${tasks.data?.length ?? 0})` : "Responsabilidades"}</button>)}</div>
    {tab === "chat" && <div className="space-y-3">
      <div className="max-h-[45vh] space-y-2 overflow-y-auto" data-testid="agent-chat-messages">{msgs.map((m, i) => <div key={i} className={`du-msg ${m.role}`}>{m.content}</div>)}
        {send.isPending && <div className="du-msg assistant du-muted">{agent.name} está pensando…</div>}</div>
      <textarea className="du-input" placeholder={`Fale com ${agent.name} ou descreva uma tarefa`} value={text} onChange={(e) => setText(e.target.value)} data-testid="agent-chat-input" />
      <input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} data-testid="agent-attach-input" className="text-xs" />
      <div className="flex gap-2"><button className="du-btn-soft" disabled={!text || send.isPending} onClick={() => send.mutate()} data-testid="agent-chat-send">Conversar</button>
        <button className="du-btn-grad" disabled={!text || delegate.isPending} onClick={() => delegate.mutate()} data-testid="agent-delegate-button">✦ Delegar tarefa</button></div>
    </div>}
    {tab === "tasks" && <div className="space-y-2">{(tasks.data ?? []).map((t) => <TaskCard key={t.id} t={t} agents={agents.data ?? []} />)}{!tasks.data?.length && <p className="du-muted">Nenhuma tarefa ainda.</p>}</div>}
    {tab === "info" && <div className="space-y-2 text-sm"><p>{agent.responsibilities}</p><p className="du-muted">Ferramentas: {agent.tools.join(", ")}</p><p className="du-muted">Concluídas: {agent.done} · Pendentes: {agent.pending}</p></div>}
  </div>;
}
