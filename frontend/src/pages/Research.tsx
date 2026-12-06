import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import Shell, { Logo, Page, Valid } from "@/components/Shell";
import { invalidateWork, useAgents } from "@/components/AgentPanel";
import { apiGet, apiPost, errMsg } from "@/lib/api";
import type { ResearchJob } from "@/lib/types";

const FOCUS = [["grupo", "Grupo e controlador"], ["concessionarias", "Concessionárias"], ["gestores", "Gestores e decisores"], ["contatos", "Contatos"], ["matriz", "Matriz"], ["tecnologias", "Tecnologias"]];
const RUNNING = ["Na fila", "Pesquisando", "Analisando"];

export default function Research() {
  const [params, setParams] = useSearchParams();
  const jobId = params.get("job");
  const [q, setQ] = useState("");
  const [focus, setFocus] = useState<string[]>([]);
  const [save, setSave] = useState(true);
  const [agent, setAgent] = useState("bruno");
  const agents = useAgents();
  const list = useQuery({ queryKey: ["research"], queryFn: () => apiGet<ResearchJob[]>("/research") });
  const job = useQuery({ queryKey: ["research", jobId], queryFn: () => apiGet<ResearchJob>(`/research/${jobId}`), enabled: !!jobId,
    refetchInterval: (x) => (x.state.data && RUNNING.includes(x.state.data.status) ? 2500 : false) });
  const start = useMutation({ mutationFn: (force: boolean) => apiPost<ResearchJob>("/research", { query: q, focus, save, agent_id: agent, force }),
    onSuccess: (j) => { setParams({ job: j.id }); invalidateWork(); list.refetch(); }, onError: (e) => toast.error(errMsg(e)) });
  const flow = useMutation({ mutationFn: () => apiPost<{ research_job_id: string }>("/flows/prospect", { company: q }),
    onSuccess: (r) => { setParams({ job: r.research_job_id }); toast.success("Fluxo completo iniciado: 7 agentes em sequência (acompanhe em Tarefas)"); invalidateWork(); }, onError: (e) => toast.error(errMsg(e)) });
  const j = job.data;
  if (j && !RUNNING.includes(j.status) && list.data?.find((x) => x.id === j.id)?.status !== j.status) { list.refetch(); invalidateWork(); }
  const r = j?.result;
  return <Shell title="Pesquisa inteligente"><Page title="Pesquisa inteligente na internet">
    <div className="du-card mb-4 space-y-3">
      <textarea placeholder='Ex.: "Perkal Concessionária é um grupo ou pertence a algum grupo? Quais outras concessionárias pertencem a eles?"' value={q} onChange={(e) => setQ(e.target.value)} data-testid="research-query-input" />
      <div className="flex flex-wrap gap-3 text-sm">{FOCUS.map(([k, l]) => <label key={k} className="flex items-center gap-1"><input type="checkbox" checked={focus.includes(k)} onChange={(e) => setFocus(e.target.checked ? [...focus, k] : focus.filter((x) => x !== k))} data-testid={`research-focus-${k}`} />{l}</label>)}
        <label className="flex items-center gap-1"><input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} data-testid="research-save-checkbox" />Cadastrar no CRM</label></div>
      <div className="flex flex-wrap items-center gap-2">
        <select className="!w-auto" value={agent} onChange={(e) => setAgent(e.target.value)} data-testid="research-agent-select">{(agents.data ?? []).filter((a) => a.tools.includes("pesquisa_web")).map((a) => <option key={a.id} value={a.id}>{a.name} — {a.role}</option>)}</select>
        <button className="du-btn-grad" disabled={q.length < 2 || start.isPending} onClick={() => start.mutate(false)} data-testid="research-start-button">Pesquisar{save ? " e cadastrar" : ""}</button>
        <button className="du-btn-soft" disabled={q.length < 2 || start.isPending} onClick={() => start.mutate(true)} data-testid="research-force-button">Pesquisar novamente (ignorar cache)</button>
        <button className="du-btn-soft" disabled={q.length < 2 || flow.isPending} onClick={() => flow.mutate()} data-testid="research-flow-button">Fluxo completo entre agentes</button>
      </div>
      <p className="du-muted text-xs">Fontes: Google Search (via Gemini) {"+"} Tavily quando a chave for válida. Dados não confirmados ficam como “pendente de validação”. Evidências ficam disponíveis por 3 dias e não são armazenadas permanentemente.</p>
    </div>
    {j && <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <div className="space-y-4">
        <div className="du-card" data-testid="research-status"><div className="flex items-center justify-between"><b>“{j.query}”</b><span className="du-chip">{j.status}</span></div>
          <ol className="mt-2 space-y-1 text-sm">{j.steps.map((s, i) => <li key={i} className={s.status === "erro" ? "text-red-400" : s.status === "aviso" ? "text-amber-400" : ""}>• {s.label}</li>)}</ol>
          {RUNNING.includes(j.status) && <p className="du-muted mt-2 animate-pulse text-sm">Pesquisando fontes reais…</p>}
          {j.merge && <Link to={`/crm/${j.merge.group_id}`} className="du-btn-grad mt-3 inline-block" data-testid="research-open-profile">Abrir ficha cadastrada</Link>}</div>
        {r && <>
          <div className="du-card"><div className="flex items-center gap-3"><Logo name={r.group.name} /><div><h2 className="text-lg font-bold" data-testid="research-group-name">{r.group.name}</h2>
            <p className="du-muted text-sm">{r.group.legal_name ?? "Razão social pendente"} · CNPJ {r.group.cnpj ?? "pendente"} · {r.group.hq_city ?? "?"}/{r.group.hq_uf ?? "?"}</p></div></div>
            <p className="mt-3 whitespace-pre-wrap text-sm" data-testid="research-answer">{r.answer}</p>
            <p className="mt-2 text-sm">Marcas: {r.group.brands.join(", ") || "pendente"} · Unidades encontradas: {r.dealerships.length}{r.group.official_unit_count ? ` · oficialmente informadas: ${r.group.official_unit_count}` : ""}</p></div>
          <div className="du-card"><h3 className="mb-2 font-bold">Concessionárias ({r.dealerships.length})</h3><table className="du-table"><tbody>{r.dealerships.map((d, i) => <tr key={i}><td><b>{d.name}</b><div className="du-muted text-xs">{d.address}</div></td><td>{d.brand}</td><td>{d.city}/{d.uf}</td><td>{d.phone}</td><td><Valid v={d.validation} /></td></tr>)}</tbody></table></div>
          <div className="du-card"><h3 className="mb-2 font-bold">Gestores e decisores ({r.people.length})</h3><table className="du-table"><tbody>{r.people.map((p, i) => <tr key={i}><td><b>{p.name}</b></td><td>{p.role}</td><td>{p.linkedin ? <a className="text-pink-400 underline" href={p.linkedin} target="_blank" rel="noreferrer">LinkedIn</a> : "—"}</td><td>{p.email ?? "e-mail pendente"}</td><td><Valid v={p.validation} /></td></tr>)}</tbody></table></div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="du-card"><h3 className="mb-2 font-bold">Tecnologias</h3>{r.technologies.map((t, i) => <p key={i} className="text-sm">{t.category}: <b>{t.name}</b> <Valid v={t.validation} /></p>)}{!r.technologies.length && <p className="du-muted text-sm">Nenhuma identificada.</p>}</div>
            <div className="du-card"><h3 className="mb-2 font-bold">Oportunidades</h3>{r.opportunities.map((o, i) => <p key={i} className="text-sm"><span className="du-chip">{o.product}</span> {o.reason}</p>)}</div>
            <div className="du-card"><h3 className="mb-2 font-bold">Pendentes de pesquisa</h3><ul className="du-muted list-disc pl-5 text-sm">{r.pending.map((p, i) => <li key={i}>{p}</li>)}</ul></div>
            <div className="du-card"><h3 className="mb-2 font-bold">Divergências</h3><ul className="du-muted list-disc pl-5 text-sm">{r.divergences.map((p, i) => <li key={i}>{p}</li>)}{!r.divergences.length && <li>Nenhuma identificada</li>}</ul></div>
          </div></>}
      </div>
      <div className="du-card h-fit" data-testid="research-evidence"><h3 className="mb-2 font-bold">Evidências ({j.sources.length})</h3>
        <ul className="space-y-1 text-xs">{j.sources.map((s, i) => <li key={i}>{s.url ? <a href={s.url} target="_blank" rel="noreferrer" className="hover:underline">[{i}] {s.title}</a> : <span className="du-muted">{s.title}</span>}</li>)}</ul></div>
    </div>}
    <div className="du-card mt-4"><h3 className="mb-2 font-bold">Pesquisas recentes</h3>{(list.data ?? []).map((x) => <button key={x.id} className="block w-full rounded p-1.5 text-left text-sm hover:bg-pink-500/10" onClick={() => setParams({ job: x.id })}>{x.query} <span className="du-muted">· {x.status}</span></button>)}</div>
  </Page></Shell>;
}
