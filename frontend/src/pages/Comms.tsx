import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Copy, Paperclip, Pencil, RefreshCw, Trash2 } from "lucide-react";
import Shell, { confirmDanger, Page } from "@/components/Shell";
import { invalidateWork, useAgents } from "@/components/AgentPanel";
import { apiDelete, apiGet, apiPost, apiUpload, errMsg } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { STAGES, type Approach, type Conversation, type Group, type Material, type Message, type Variant } from "@/lib/types";

const copy = (t: string) => { navigator.clipboard.writeText(t); toast.success("Copiado"); };
const useGroups = () => useQuery({ queryKey: ["groups", "mini"], queryFn: () => apiGet<Group[]>("/groups") });

export function Chat() {
  const agents = useAgents();
  const convs = useQuery({ queryKey: ["conversations"], queryFn: () => apiGet<Conversation[]>("/conversations") });
  const [cid, setCid] = useState<string | null>(null);
  const [agent, setAgent] = useState("");
  const [text, setText] = useState("");
  const [files, setFiles] = useState<Material[]>([]);
  const conv = useQuery({ queryKey: ["conversation", cid], queryFn: () => apiGet<Conversation>(`/conversations/${cid}`), enabled: !!cid });
  const [pending, setPending] = useState<string | null>(null);
  const send = useMutation({
    mutationFn: (b: { text: string; regenerate?: boolean; edit_message_id?: string }) => apiPost<{ conversation_id: string; message: Message }>("/chat", { conversation_id: cid, agent_id: agent || null, file_ids: files.map((f) => f.id), ...b }),
    onMutate: (b) => setPending(b.text), onSettled: () => setPending(null),
    onSuccess: (r) => { setCid(r.conversation_id); setText(""); setFiles([]); queryClient.invalidateQueries({ queryKey: ["conversation", r.conversation_id] }); queryClient.invalidateQueries({ queryKey: ["conversations"] }); invalidateWork(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const del = useMutation({ mutationFn: (id: string) => apiDelete(`/conversations/${id}`), onSuccess: () => { setCid(null); convs.refetch(); } });
  const attach = async (fl: FileList | null) => { for (const f of Array.from(fl ?? [])) try { const m = await apiUpload<Material>(f, { purpose: "attachment" }); setFiles((x) => [...x, m]); } catch (e) { toast.error(errMsg(e)); } };
  const msgs = conv.data?.messages ?? [];
  const lastUser = [...msgs].reverse().find((m) => m.role === "user");
  return <Shell title="Chat IA"><div className="grid h-[calc(100vh-110px)] gap-4 md:grid-cols-[250px_1fr]">
    <div className="du-card hidden overflow-y-auto md:block"><button className="du-btn-grad mb-3 w-full" onClick={() => setCid(null)} data-testid="chat-new-button">+ Nova conversa</button>
      {(convs.data ?? []).map((c) => <div key={c.id} className={`group flex items-center rounded p-2 text-sm ${c.id === cid ? "bg-pink-500/15" : "hover:bg-pink-500/10"}`}><button className="flex-1 truncate text-left" onClick={() => setCid(c.id)} data-testid={`chat-conv-${c.id}`}>{c.title}</button><button onClick={() => confirmDanger("Excluir conversa?") && del.mutate(c.id)}><Trash2 size={13} /></button></div>)}</div>
    <div className="du-card flex min-h-0 flex-col">
      <div className="mb-2 flex items-center gap-2"><select className="du-input !w-auto" value={agent} onChange={(e) => setAgent(e.target.value)} data-testid="chat-agent-select"><option value="">Assistente geral AI Office Prospect</option>{(agents.data ?? []).map((a) => <option key={a.id} value={a.id}>{a.name} — {a.department}</option>)}</select>
        <span className="du-muted text-xs">Consulta o CRM real, pesquisa na internet e executa ações autorizadas.</span></div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-1" data-testid="chat-messages">
        {!msgs.length && !pending && <div className="du-muted p-6 text-sm"><p className="mb-2 font-bold">Experimente:</p>{["Quais leads estão aguardando retorno?", "Pesquise o Grupo Barigui e identifique todas as suas concessionárias.", "Organize minhas tarefas de hoje.", "Quais clientes possuem oportunidades para o Inteligência de Mercado?", "Crie um follow-up gentil para um cliente que recebeu uma proposta."].map((s) => <button key={s} className="du-chip m-1" onClick={() => setText(s)}>{s}</button>)}</div>}
        {msgs.map((m) => <div key={m.id}><div className={`du-msg ${m.role}`} data-testid={`chat-msg-${m.role}`}>{m.content}</div>
          <div className={`mt-1 flex gap-2 text-xs ${m.role === "user" ? "justify-end" : ""}`}>{m.actions?.length ? <span className="du-chip blue">ações: {m.actions.join(", ")}</span> : null}
            <button onClick={() => copy(m.content)} title="Copiar" data-testid="chat-copy"><Copy size={13} /></button>
            {m.role === "user" && <button onClick={() => { const t = prompt("Editar solicitação", m.content); if (t) send.mutate({ text: t, edit_message_id: m.id }); }} title="Editar" data-testid="chat-edit"><Pencil size={13} /></button>}
            {m.role === "assistant" && m.id === msgs[msgs.length - 1].id && lastUser && <button onClick={() => send.mutate({ text: lastUser.content, regenerate: true })} title="Regenerar" data-testid="chat-regenerate"><RefreshCw size={13} /></button>}</div></div>)}
        {pending && <><div className="du-msg user">{pending}</div><div className="du-msg assistant du-muted animate-pulse">Pensando e consultando ferramentas…</div></>}
      </div>
      <div className="mt-2 space-y-2">{files.length > 0 && <div className="flex flex-wrap gap-1">{files.map((f) => <span key={f.id} className="du-chip">{f.filename}</span>)}</div>}
        <div className="flex gap-2"><label className="du-btn-soft cursor-pointer" data-testid="chat-attach-label"><Paperclip size={16} /><input type="file" multiple hidden accept="image/*,application/pdf,.xlsx,.csv,.txt,audio/*" onChange={(e) => attach(e.target.files)} data-testid="chat-attach-input" /></label>
          <textarea className="du-input !min-h-12 flex-1" placeholder="Pergunte ou peça uma ação (ex.: Pesquise o Grupo Perkal e cadastre as concessionárias)" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && text.trim()) { e.preventDefault(); send.mutate({ text }); } }} data-testid="chat-input" />
          <button className="du-btn-grad" disabled={!text.trim() || send.isPending} onClick={() => send.mutate({ text })} data-testid="chat-send-button">Enviar</button></div></div>
    </div></div></Shell>;
}

const CHANNELS = ["WhatsApp institucional", "WhatsApp para gestores", "WhatsApp para diretores", "LinkedIn", "E-mail comercial", "Roteiro de ligação"];
const OBJECTIVES = ["Primeiro contato", "Follow-up", "Retomada de negociação", "Solicitação de retorno", "Solicitação de direcionamento", "Agendamento de apresentação", "Envio de proposta", "Solicitação de documentação", "Resposta a objeção", "Mensagem pós-reunião"];

export function Approaches() {
  const [params] = useSearchParams();
  const groups = useGroups();
  const [f, setF] = useState({ group_id: params.get("group") ?? "", contact_id: "", channel: CHANNELS[1], objective: OBJECTIVES[0], tone: "consultivo e gentil", variants: 2, extra: "" });
  const [vs, setVs] = useState<Variant[]>([]);
  const g = useQuery({ queryKey: ["group", f.group_id], queryFn: () => apiGet<Group>(`/groups/${f.group_id}`), enabled: !!f.group_id });
  const saved = useQuery({ queryKey: ["approaches"], queryFn: () => apiGet<Approach[]>("/approaches") });
  const gen = useMutation({ mutationFn: () => apiPost<{ variants: Variant[] }>("/approaches/generate", { ...f, group_id: f.group_id || null, contact_id: f.contact_id || null }), onSuccess: (r) => setVs(r.variants), onError: (e) => toast.error(errMsg(e)) });
  const save = useMutation({ mutationFn: (v: Variant) => apiPost<Approach>("/approaches", { ...f, group_id: f.group_id || null, contact_id: f.contact_id || null, title: v.title, subject: v.subject, text: v.text }),
    onSuccess: () => { saved.refetch(); toast.success("Abordagem salva e vinculada ao histórico"); } });
  const set = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return <Shell title="Abordagens"><Page title="Central de abordagens comerciais">
    <div className="du-card mb-4 grid gap-2 md:grid-cols-3">
      <select value={f.group_id} onChange={set("group_id")} data-testid="approach-group-select"><option value="">Grupo / lead</option>{(groups.data ?? []).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
      <select value={f.contact_id} onChange={set("contact_id")} data-testid="approach-contact-select"><option value="">Gestor (opcional)</option>{(g.data?.contacts ?? []).map((c) => <option key={c.id} value={c.id}>{c.name} — {c.role}</option>)}</select>
      <select value={f.channel} onChange={set("channel")} data-testid="approach-channel-select">{CHANNELS.map((c) => <option key={c}>{c}</option>)}</select>
      <select value={f.objective} onChange={set("objective")} data-testid="approach-objective-select">{OBJECTIVES.map((c) => <option key={c}>{c}</option>)}</select>
      <select value={f.tone} onChange={set("tone")} data-testid="approach-tone-select">{["consultivo e gentil", "objetivo e direto", "caloroso e próximo", "formal executivo"].map((c) => <option key={c}>{c}</option>)}</select>
      <input placeholder="Contexto extra (soluções apresentadas, último contato…)" value={f.extra} onChange={set("extra")} data-testid="approach-extra-input" />
      <button className="du-btn-grad md:col-span-3" disabled={gen.isPending} onClick={() => gen.mutate()} data-testid="approach-generate-button">{gen.isPending ? "Gerando com IA…" : vs.length ? "Gerar alternativas novamente" : "Gerar abordagens"}</button></div>
    <div className="grid gap-3 md:grid-cols-2">{vs.map((v, i) => <div key={i} className="du-card space-y-2" data-testid="approach-variant"><b>{v.title}</b>{v.subject && <p className="text-sm">Assunto: {v.subject}</p>}
      <textarea className="du-input !min-h-40" value={v.text} onChange={(e) => setVs(vs.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} data-testid="approach-variant-text" />
      <div className="flex gap-2"><button className="du-btn-soft" onClick={() => copy(v.text)} data-testid="approach-copy-button">Copiar</button><button className="du-btn-grad" onClick={() => save.mutate(v)} data-testid="approach-save-button">Salvar e vincular ao histórico</button></div></div>)}</div>
    <p className="du-muted my-3 text-xs">Nada é enviado automaticamente: copie e envie pelo canal desejado.</p>
    <div className="du-card"><h3 className="mb-2 font-bold">Abordagens salvas</h3>{(saved.data ?? []).map((a) => <details key={a.id} className="border-b py-2 text-sm" style={{ borderColor: "var(--du-line)" }}><summary className="cursor-pointer">{a.channel} · {a.objective} <span className="du-muted">{new Date(a.created_at).toLocaleDateString("pt-BR")}</span></summary><p className="whitespace-pre-wrap p-2">{a.text}</p><button className="du-btn-soft !py-1 text-xs" onClick={() => copy(a.text)}>Copiar</button></details>)}</div>
  </Page></Shell>;
}

interface Analysis { date?: string | null; channel?: string | null; contact_name?: string | null; contact_role?: string | null; summary?: string | null; relevant?: string | null; status?: string | null; pending?: string | null; next_step?: string | null; followup?: string | null }

export function ResumoCRM() {
  const groups = useGroups();
  const [gid, setGid] = useState("");
  const [text, setText] = useState("");
  const [files, setFiles] = useState<Material[]>([]);
  const [a, setA] = useState<Analysis | null>(null);
  const [summary, setSummary] = useState("");
  const analyze = useMutation({ mutationFn: () => apiPost<Analysis>("/history/analyze", { group_id: gid || null, text, file_ids: files.map((f) => f.id) }), onSuccess: setA, onError: (e) => toast.error(errMsg(e)) });
  const save = useMutation({ mutationFn: () => apiPost("/history", { ...a, group_id: gid, summary: a?.summary || text.slice(0, 500), kind: "interaction" }),
    onSuccess: () => { toast.success("Tratativa registrada no histórico"); setA(null); setText(""); setFiles([]); queryClient.invalidateQueries({ queryKey: ["group"] }); }, onError: (e) => toast.error(errMsg(e)) });
  const sum = useMutation({ mutationFn: () => apiPost<{ summary: string }>(`/groups/${gid}/crm-summary`), onSuccess: (r) => setSummary(r.summary), onError: (e) => toast.error(errMsg(e)) });
  const attach = async (fl: FileList | null) => { for (const f of Array.from(fl ?? [])) try { setFiles((x) => [...x]); const m = await apiUpload<Material>(f, { purpose: "attachment" }); setFiles((x) => [...x, m]); } catch (e) { toast.error(errMsg(e)); } };
  const fields: [keyof Analysis, string][] = [["date", "Data"], ["channel", "Canal"], ["contact_name", "Contato"], ["contact_role", "Cargo"], ["summary", "Resumo"], ["relevant", "Informações relevantes"], ["pending", "Pendências"], ["next_step", "Próximo passo"], ["followup", "Sugestão de follow-up"]];
  return <Shell title="ResumoCRM"><Page title="Atualização inteligente de leads e resumo comercial">
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="du-card space-y-2"><select value={gid} onChange={(e) => setGid(e.target.value)} data-testid="crm-summary-group-select"><option value="">Selecione o lead</option>{(groups.data ?? []).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
        <textarea className="!min-h-40" placeholder="Cole aqui a conversa de WhatsApp/LinkedIn, e-mail ou transcrição" value={text} onChange={(e) => setText(e.target.value)} data-testid="crm-summary-text-input" />
        <label className="du-btn-soft w-fit cursor-pointer"><Paperclip size={14} /> Prints, e-mails, PDFs ({files.length})<input type="file" multiple hidden accept="image/*,application/pdf,.txt" onChange={(e) => attach(e.target.files)} data-testid="crm-summary-attach-input" /></label>
        <button className="du-btn-grad" disabled={(!text && !files.length) || analyze.isPending} onClick={() => analyze.mutate()} data-testid="crm-summary-analyze-button">{analyze.isPending ? "Organizando…" : "Organizar com IA"}</button></div>
      <div className="du-card space-y-2">{a ? <><h3 className="font-bold">Revise antes de salvar</h3>{fields.map(([k, l]) => <label key={k} className="block text-xs">{l}<input value={a[k] ?? ""} onChange={(e) => setA({ ...a, [k]: e.target.value })} data-testid={`crm-summary-field-${k}`} /></label>)}
        <label className="block text-xs">Atualizar etapa<select value={a.status ?? ""} onChange={(e) => setA({ ...a, status: e.target.value || null })} data-testid="crm-summary-field-status"><option value="">Manter etapa</option>{STAGES.map((s) => <option key={s}>{s}</option>)}</select></label>
        <button className="du-btn-grad" disabled={!gid} onClick={() => save.mutate()} data-testid="crm-summary-save-button">Salvar no histórico</button></> : <p className="du-muted">A análise estruturada aparecerá aqui para revisão.</p>}</div>
    </div>
    <div className="du-card mt-4"><button className="du-btn-grad" disabled={!gid || sum.isPending} onClick={() => sum.mutate()} data-testid="crm-summary-generate-summary">{sum.isPending ? "Gerando…" : "Gerar resumo para atualização no CRM externo"}</button>
      {summary && <><pre className="mt-2 whitespace-pre-wrap text-sm" data-testid="crm-summary-output">{summary}</pre><button className="du-btn-soft mt-2" onClick={() => copy(summary)}>Copiar para colar no CRM externo</button></>}
      <p className="du-muted mt-2 text-xs">Sem integração direta com o CRM externo: copie e cole manualmente.</p></div>
  </Page></Shell>;
}
