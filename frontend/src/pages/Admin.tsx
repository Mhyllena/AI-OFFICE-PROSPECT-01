import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Shell, { Kpi, Page } from "@/components/Shell";
import { useAgents } from "@/components/AgentPanel";
import { apiDelete, apiGet, apiPatch, apiPost, errMsg } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { queryClient } from "@/lib/queryClient";
import { supabase } from "@/lib/supabase";
import type { Dashboard as D, Integration, Member } from "@/lib/types";

export function Dashboard() {
  const d = useQuery({ queryKey: ["dashboard"], queryFn: () => apiGet<D>("/dashboard") });
  const agents = useAgents();
  const x = d.data;
  const stages = Object.entries(x?.by_stage ?? {}).map(([name, n]) => ({ name, n }));
  return <Shell title="Dashboard"><Page title="Dashboard comercial">
    <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6" data-testid="dashboard-kpis">
      <Kpi label="Grupos cadastrados" value={x?.groups ?? "—"} testid="kpi-groups" /><Kpi label="Concessionárias" value={x?.dealerships ?? "—"} testid="kpi-dealers" /><Kpi label="Marcas identificadas" value={x?.brands ?? "—"} testid="kpi-brands" />
      <Kpi label="Gestores identificados" value={x?.contacts ?? "—"} testid="kpi-contacts" /><Kpi label="Leads ativos" value={x?.active_leads ?? "—"} testid="kpi-active" /><Kpi label="Apresentações agendadas" value={x?.presentations_scheduled ?? "—"} testid="kpi-pres-sched" />
      <Kpi label="Apresentações realizadas" value={x?.presentations_done ?? "—"} testid="kpi-pres-done" /><Kpi label="Propostas enviadas" value={x?.proposals_sent ?? "—"} testid="kpi-proposals" /><Kpi label="Negociações" value={x?.negotiations ?? "—"} testid="kpi-negotiations" />
      <Kpi label="Contratos fechados" value={x?.closed ?? "—"} testid="kpi-closed" /><Kpi label="Follow-ups pendentes" value={x?.followups_pending ?? "—"} testid="kpi-followups" /><Kpi label="Tarefas atrasadas" value={x?.tasks_overdue ?? "—"} testid="kpi-overdue" />
      <Kpi label="Conversão" value={x ? `${x.conversion}%` : "—"} testid="kpi-conversion" /><Kpi label="Chamadas de IA (24h)" value={x?.ai_calls_24h ?? "—"} testid="kpi-ai" /></div>
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="du-card"><h3 className="mb-2 font-bold">Leads por etapa</h3><div className="h-72"><ResponsiveContainer><BarChart data={stages} layout="vertical" margin={{ left: 60 }}><XAxis type="number" allowDecimals={false} stroke="var(--du-muted)" /><YAxis type="category" dataKey="name" width={150} tick={{ fontSize: 11, fill: "var(--du-muted)" }} /><Tooltip /><Bar dataKey="n" fill="#FF329B" radius={4} /></BarChart></ResponsiveContainer></div><Link to="/crm" className="du-btn-soft mt-2 inline-block">Abrir CRM</Link></div>
      <div className="space-y-4"><div className="du-card"><h3 className="mb-2 font-bold">Oportunidades por produto</h3>{Object.entries(x?.opportunities_by_product ?? {}).map(([k, v]) => <p key={k} className="flex justify-between text-sm"><span>{k}</span><b>{v}</b></p>)}{!Object.keys(x?.opportunities_by_product ?? {}).length && <p className="du-muted text-sm">Sem dados.</p>}</div>
        <div className="du-card"><h3 className="mb-2 font-bold">Distribuição geográfica</h3>{Object.entries(x?.geo ?? {}).sort((a, b) => b[1] - a[1]).map(([k, v]) => <p key={k} className="flex justify-between text-sm"><span>{k}</span><b>{v}</b></p>)}<Link to="/mapa" className="du-btn-soft mt-2 inline-block">Abrir mapa</Link></div>
        <div className="du-card"><h3 className="mb-2 font-bold">Atividades dos agentes</h3>{(x?.agent_activity ?? []).map((a, i) => <p key={i} className="flex justify-between text-sm"><span>{agents.data?.find((g) => g.id === a.agent_id)?.name ?? a.agent_id} · {a.status}</span><b>{a.n}</b></p>)}<Link to="/tarefas" className="du-btn-soft mt-2 inline-block">Ver tarefas</Link></div></div></div>
  </Page></Shell>;
}

export function Integrations() {
  const list = useQuery({ queryKey: ["integrations"], queryFn: () => apiGet<Integration[]>("/integrations") });
  const test = useMutation({ mutationFn: (k: string) => apiPost(`/integrations/${k}/test`), onSuccess: () => list.refetch(), onError: (e) => toast.error(errMsg(e)) });
  const cls = (s: string) => (s === "ok" ? "du-chip ok" : s === "erro" ? "du-chip err" : s === "disponível" || s === "configurado" ? "du-chip blue" : "du-chip warn");
  return <Shell title="Integrações"><Page title="Central de integrações">
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{(list.data ?? []).map((i) => <div key={i.key} className="du-card space-y-2 text-sm" data-testid={`integration-${i.key}`}>
      <div className="flex items-start justify-between gap-2"><b>{i.name}</b><span className={cls(i.status)} data-testid={`integration-status-${i.key}`}>{i.status}</span></div>
      <p className="du-muted">{i.purpose}</p>{i.detail && <p className="text-xs">{i.detail}</p>}{i.tested_at && <p className="du-muted text-xs">Último teste: {new Date(i.tested_at).toLocaleString("pt-BR")}</p>}
      <button className="du-btn-soft !py-1 text-xs" disabled={test.isPending && test.variables === i.key} onClick={() => test.mutate(i.key)} data-testid={`integration-test-${i.key}`}>{test.isPending && test.variables === i.key ? "Testando…" : "Testar conexão"}</button></div>)}</div>
    <p className="du-muted mt-4 text-xs">Status real baseado no último teste — uma chave cadastrada não é considerada funcional sem teste. Chaves ficam apenas no backend.</p>
  </Page></Shell>;
}

export function Users() {
  const { member } = useAuth();
  const isAdmin = member?.role === "admin";
  const u = useQuery({ queryKey: ["users"], queryFn: () => apiGet<{ members: Member[]; invites: { email: string; role: string }[]; roles: string[] }>("/users"), enabled: isAdmin });
  const [name, setName] = useState(member?.name ?? "");
  const [pwd, setPwd] = useState("");
  const [inv, setInv] = useState({ email: "", role: "colaborador" });
  const prof = useMutation({ mutationFn: (b: Record<string, string>) => apiPatch("/me", b), onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["me"] }); toast.success("Perfil salvo"); } });
  const patch = useMutation({ mutationFn: ({ id, ...b }: { id: string; role?: string; status?: string }) => apiPatch(`/users/${id}`, b), onSuccess: () => u.refetch(), onError: (e) => toast.error(errMsg(e)) });
  const invite = useMutation({ mutationFn: () => apiPost("/invites", inv), onSuccess: () => { u.refetch(); setInv({ email: "", role: "colaborador" }); toast.success("Usuário autorizado: ao criar a conta entrará neste workspace"); }, onError: (e) => toast.error(errMsg(e)) });
  const delInv = useMutation({ mutationFn: (e: string) => apiDelete(`/invites/${encodeURIComponent(e)}`), onSuccess: () => u.refetch() });
  const changePwd = async () => { const sb = await supabase(); const { error } = await sb.auth.updateUser({ password: pwd }); if (error) toast.error(error.message); else { toast.success("Senha alterada"); setPwd(""); } };
  return <Shell title="Usuários e perfil"><Page title="Perfil e usuários">
    <div className="grid gap-4 lg:grid-cols-2"><div className="du-card space-y-2" data-testid="profile-card"><h3 className="font-bold">Meu perfil</h3><p className="du-muted text-sm">{member?.email} · {member?.role} · workspace {member?.ws}</p>
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome" data-testid="profile-name-input" /><button className="du-btn-soft" onClick={() => prof.mutate({ name })} data-testid="profile-save-button">Salvar nome</button>
      <label className="block text-sm">Escritório inicial após login<select value={member?.start_office ?? "coletivo"} onChange={(e) => prof.mutate({ start_office: e.target.value })} data-testid="profile-start-office"><option value="coletivo">Escritório coletivo</option><option value="particular">Meu Escritório</option></select></label>
      <input type="password" value={pwd} onChange={(e) => setPwd(e.target.value)} placeholder="Nova senha (mín. 8)" data-testid="profile-password-input" /><button className="du-btn-soft" disabled={pwd.length < 8} onClick={changePwd} data-testid="profile-password-button">Alterar senha</button></div>
      {isAdmin && <div className="du-card space-y-2"><h3 className="font-bold">Autorizar usuário no workspace</h3><div className="flex gap-2"><input placeholder="e-mail" value={inv.email} onChange={(e) => setInv({ ...inv, email: e.target.value })} data-testid="invite-email-input" />
        <select className="!w-40" value={inv.role} onChange={(e) => setInv({ ...inv, role: e.target.value })} data-testid="invite-role-select">{["admin", "gestor", "colaborador", "visualizador"].map((r) => <option key={r}>{r}</option>)}</select><button className="du-btn-grad" onClick={() => invite.mutate()} data-testid="invite-button">Autorizar</button></div>
        {(u.data?.invites ?? []).map((i) => <p key={i.email} className="text-sm">{i.email} · {i.role} <button className="du-muted underline" onClick={() => delInv.mutate(i.email)}>remover</button></p>)}</div>}</div>
    {isAdmin && <div className="du-card mt-4 overflow-x-auto"><h3 className="mb-2 font-bold">Usuários</h3><table className="du-table" data-testid="users-table"><thead><tr><th>Nome</th><th>E-mail</th><th>Permissão</th><th>Status</th><th /></tr></thead><tbody>{(u.data?.members ?? []).map((m) => <tr key={m.id}><td>{m.name}</td><td>{m.email}</td>
      <td><select value={m.role} onChange={(e) => patch.mutate({ id: m.id, role: e.target.value })}>{["admin", "gestor", "colaborador", "visualizador"].map((r) => <option key={r}>{r}</option>)}</select></td><td>{m.status === "pending" ? <span className="du-chip warn">aguardando</span> : m.status}</td>
      <td>{m.status !== "active" ? <button className="du-btn-soft !py-1 text-xs" onClick={() => patch.mutate({ id: m.id, status: "active" })} data-testid={`user-approve-${m.id}`}>Autorizar acesso</button> : m.id !== member?.id && <button className="du-btn-soft !py-1 text-xs" onClick={() => patch.mutate({ id: m.id, status: "blocked" })}>Bloquear</button>}</td></tr>)}</tbody></table></div>}
  </Page></Shell>;
}
