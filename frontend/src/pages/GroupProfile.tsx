import { Fragment, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import Shell, { confirmDanger, Logo, Page, Valid } from "@/components/Shell";
import { apiDelete, apiGet, apiPatch, apiPost, errMsg } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { STAGES, type Contact, type Dealership, type Group, type HistoryItem } from "@/lib/types";

const TABS = ["Visão geral", "Concessionárias", "Gestores e contatos", "Tecnologias e oportunidades", "Histórico", "Atividades"] as const;

export function readLogo(file: File): Promise<string> {
  return new Promise((ok, fail) => {
    if (file.size > 400_000) return fail(new Error("Imagem acima de 400 KB"));
    const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => fail(new Error("Falha ao ler imagem")); r.readAsDataURL(file);
  });
}

export function HistoryBox({ groupId, dealershipId }: { groupId: string; dealershipId?: string }) {
  const [h, setH] = useState({ summary: "", channel: "WhatsApp", contact_name: "", next_step: "", date: new Date().toISOString().slice(0, 10) });
  const add = useMutation({ mutationFn: () => apiPost<HistoryItem>("/history", { ...h, group_id: groupId, dealership_id: dealershipId }),
    onSuccess: () => { setH({ ...h, summary: "", next_step: "" }); queryClient.invalidateQueries({ queryKey: ["group"] }); queryClient.invalidateQueries({ queryKey: ["dealer"] }); toast.success("Histórico registrado"); }, onError: (e) => toast.error(errMsg(e)) });
  return <div className="du-card mb-3 grid gap-2 md:grid-cols-4">
    <input type="date" value={h.date} onChange={(e) => setH({ ...h, date: e.target.value })} data-testid="history-date-input" />
    <select value={h.channel} onChange={(e) => setH({ ...h, channel: e.target.value })} data-testid="history-channel-select">{["WhatsApp", "E-mail", "LinkedIn", "Ligação", "Reunião", "Outro"].map((c) => <option key={c}>{c}</option>)}</select>
    <input placeholder="Contato" value={h.contact_name} onChange={(e) => setH({ ...h, contact_name: e.target.value })} data-testid="history-contact-input" />
    <input placeholder="Próximo passo" value={h.next_step} onChange={(e) => setH({ ...h, next_step: e.target.value })} data-testid="history-next-input" />
    <textarea className="md:col-span-3" placeholder="Resumo da tratativa" value={h.summary} onChange={(e) => setH({ ...h, summary: e.target.value })} data-testid="history-summary-input" />
    <button className="du-btn-grad" disabled={!h.summary} onClick={() => add.mutate()} data-testid="history-add-button">Registrar</button>
  </div>;
}

export function Timeline({ items }: { items: HistoryItem[] }) {
  return <ol className="space-y-2" data-testid="history-timeline">{items.map((x) => <li key={x.id} className="du-card !p-3 text-sm"><div className="du-muted text-xs">{x.date} · {x.kind}{x.channel ? ` · ${x.channel}` : ""}{x.contact_name ? ` · ${x.contact_name}` : ""} · {x.created_by}</div>
    <p className="whitespace-pre-wrap">{x.summary}</p>{x.next_step && <p className="text-xs">➜ {x.next_step}</p>}</li>)}{!items.length && <p className="du-muted">Sem histórico.</p>}</ol>;
}

export default function GroupProfile() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const [tab, setTab] = useState<(typeof TABS)[number]>("Visão geral");
  const [edit, setEdit] = useState<Record<string, string> | null>(null);
  const [nd, setNd] = useState({ name: "", brand: "", city: "", uf: "" });
  const [nc, setNc] = useState({ name: "", role: "", department: "", email: "" });
  const [summary, setSummary] = useState("");
  const g = useQuery({ queryKey: ["group", id], queryFn: () => apiGet<Group>(`/groups/${id}`) });
  const refresh = () => { queryClient.invalidateQueries({ queryKey: ["group", id] }); queryClient.invalidateQueries({ queryKey: ["groups"] }); queryClient.invalidateQueries({ queryKey: ["dashboard"] }); };
  const patch = useMutation({ mutationFn: (data: Record<string, unknown>) => apiPatch<Group>(`/groups/${id}`, { data }), onSuccess: () => { refresh(); toast.success("Ficha atualizada"); setEdit(null); }, onError: (e) => toast.error(errMsg(e)) });
  const del = useMutation({ mutationFn: () => apiDelete(`/groups/${id}`), onSuccess: () => { refresh(); nav("/crm"); toast.success("Grupo excluído"); }, onError: (e) => toast.error(errMsg(e)) });
  const addD = useMutation({ mutationFn: () => apiPost<Dealership>(`/groups/${id}/dealerships`, nd), onSuccess: () => { setNd({ name: "", brand: "", city: "", uf: "" }); refresh(); }, onError: (e) => toast.error(errMsg(e)) });
  const addC = useMutation({ mutationFn: () => apiPost<Contact>(`/groups/${id}/contacts`, nc), onSuccess: () => { setNc({ name: "", role: "", department: "", email: "" }); refresh(); }, onError: (e) => toast.error(errMsg(e)) });
  const delC = useMutation({ mutationFn: (cid: string) => apiDelete(`/contacts/${cid}`), onSuccess: refresh });
  const validC = useMutation({ mutationFn: (cid: string) => apiPatch(`/contacts/${cid}`, { data: { validation: "confirmado" } }), onSuccess: refresh });
  const research = useMutation({ mutationFn: () => apiPost<{ id: string }>("/research", { query: g.data?.name ?? "" }), onSuccess: (j) => nav(`/pesquisa?job=${j.id}`), onError: (e) => toast.error(errMsg(e)) });
  const dul = useMutation({ mutationFn: () => apiPost<{ summary: string }>(`/groups/${id}/crm-summary`), onSuccess: (r) => setSummary(r.summary), onError: (e) => toast.error(errMsg(e)) });
  if (g.isError) return <Shell title="CRM Comercial"><p className="du-muted">Ficha não encontrada. <Link to="/crm" className="underline">Voltar ao CRM</Link></p></Shell>;
  const d = g.data;
  if (!d) return <Shell title="CRM Comercial"><p className="du-muted">Carregando ficha…</p></Shell>;
  const F: [string, string][] = [["name", "Nome"], ["trade_name", "Nome fantasia"], ["legal_name", "Razão social"], ["controller_group", "Grupo controlador"], ["cnpj", "CNPJ"], ["founded", "Fundação"], ["website", "Site"], ["phone", "Telefone"], ["whatsapp", "WhatsApp"], ["email", "E-mail institucional"], ["linkedin", "LinkedIn"], ["logo_url", "URL do logotipo"]];
  const startEdit = () => setEdit(Object.fromEntries([...F.map(([k]) => [k, String((d as unknown as Record<string, unknown>)[k] ?? "")]), ["hq_address", d.hq?.address ?? ""], ["hq_city", d.hq?.city ?? ""], ["hq_uf", d.hq?.uf ?? ""], ["hq_cep", d.hq?.cep ?? ""], ["brands", d.brands.join(", ")], ["segments", d.segments.join(", ")]]));
  const saveEdit = () => { if (!edit) return; const { hq_address, hq_city, hq_uf, hq_cep, brands, segments, ...rest } = edit;
    patch.mutate({ ...Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, v || null])), name: rest.name || d.name, hq: { address: hq_address || null, city: hq_city || null, uf: hq_uf.toUpperCase() || null, cep: hq_cep || null }, brands: brands.split(",").map((x) => x.trim()).filter(Boolean), segments: segments.split(",").map((x) => x.trim()).filter(Boolean) }); };
  return <Shell title="Ficha comercial"><Page title="" actions={null}>
    <div className="du-card mb-4 flex flex-wrap items-center gap-4">
      <label className="cursor-pointer" title="Substituir logotipo"><Logo name={d.name} url={d.logo_url} size={64} /><input type="file" accept="image/*" hidden data-testid="group-logo-upload" onChange={async (e) => { const f = e.target.files?.[0]; if (f) try { patch.mutate({ logo_url: await readLogo(f) }); } catch (er) { toast.error(errMsg(er)); } }} /></label>
      <div className="min-w-0 flex-1 basis-72"><h1 className="text-2xl font-extrabold" data-testid="group-name">{d.name}</h1><p className="du-muted text-sm">{d.controller_group ? `Controlador: ${d.controller_group} · ` : ""}{d.hq?.city ?? "Cidade pendente"}/{d.hq?.uf ?? "UF"} · {d.dealerships?.length} concessionárias · {d.contacts?.length} gestores {d.logo_source ? `· logo: ${d.logo_source}` : ""}</p></div>
      <select className="!w-auto" value={d.stage} onChange={(e) => patch.mutate({ stage: e.target.value })} data-testid="group-stage-select">{STAGES.map((s) => <option key={s}>{s}</option>)}</select>
      <button className="du-btn-soft" onClick={() => research.mutate()} data-testid="group-research-again">Pesquisar novamente</button>
      <Link className="du-btn-soft" to={`/mapa?group=${d.id}`} data-testid="group-open-map">Ver no mapa</Link>
      <Link className="du-btn-soft" to={`/abordagens?group=${d.id}`} data-testid="group-approach-link">Abordagem</Link>
      <Link className="du-btn-soft" to={`/propostas?group=${d.id}`} data-testid="group-proposal-link">Proposta</Link>
      <button className="du-btn-soft" onClick={() => patch.mutate({ archived: !d.archived })} data-testid="group-archive-button">{d.archived ? "Reativar" : "Arquivar"}</button>
      <button className="du-btn-soft" onClick={() => confirmDanger(`Excluir o grupo ${d.name}, suas concessionárias, gestores e histórico?`) && del.mutate()} data-testid="group-delete-button">Excluir</button>
    </div>
    <div className="du-tabs">{TABS.map((t) => <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)} data-testid={`group-tab-${t}`}>{t}</button>)}</div>
    {tab === "Visão geral" && <div className="grid gap-4 lg:grid-cols-2">
      <div className="du-card" data-testid="group-institutional">
        <div className="mb-2 flex justify-between"><h3 className="font-bold">Dados institucionais</h3>{edit ? <div className="flex gap-2"><button className="du-btn-grad !py-1" onClick={saveEdit} data-testid="group-save-button">Salvar</button><button className="du-btn-soft !py-1" onClick={() => setEdit(null)}>Cancelar</button></div> : <button className="du-btn-soft !py-1" onClick={startEdit} data-testid="group-edit-button">Editar</button>}</div>
        {edit ? <div className="grid gap-2 sm:grid-cols-2">{Object.keys(edit).map((k) => <label key={k} className="text-xs">{F.find((x) => x[0] === k)?.[1] ?? k.replace("hq_", "Matriz: ")}<input value={edit[k]} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} data-testid={`group-field-${k}`} /></label>)}</div>
          : <dl className="grid grid-cols-[150px_1fr] gap-1 text-sm">{F.slice(1, 11).map(([k, l]) => { const v = (d as unknown as Record<string, unknown>)[k] as string | null; return <Fragment key={k}><dt className="du-muted">{l}</dt><dd>{v ? (k === "website" || k === "linkedin" ? <a className="text-pink-400 underline" href={v.startsWith("http") ? v : `https://${v}`} target="_blank" rel="noreferrer">{v}</a> : v) : <span className="du-chip warn">pendente</span>} {d.validated_fields.includes(k) && <span className="du-chip ok">validado</span>}</dd></Fragment>; })}
            <dt className="du-muted">Matriz</dt><dd>{[d.hq?.address, d.hq?.city, d.hq?.uf, d.hq?.cep].filter(Boolean).join(", ") || <span className="du-chip warn">pendente</span>}</dd>
            <dt className="du-muted">Fundadores/Sócios</dt><dd>{[...d.founders, ...d.partners].filter((x, i, a) => a.indexOf(x) === i).join(", ") || "pendente"}</dd>
            <dt className="du-muted">Marcas</dt><dd>{d.brands.map((b) => <span key={b} className="du-chip blue mr-1">{b}</span>)}</dd>
            <dt className="du-muted">Segmentos</dt><dd>{d.segments.join(", ") || "—"}</dd>
            <dt className="du-muted">Unidades</dt><dd>{d.dealerships?.length} identificadas{d.official_unit_count ? ` · ${d.official_unit_count} oficialmente informadas` : ""} · {new Set(d.dealerships?.map((x) => x.brand).filter(Boolean)).size} marcas · {d.companies.length} empresas vinculadas</dd></dl>}
      </div>
      <div className="space-y-4">
        <div className="du-card"><h3 className="mb-2 font-bold">Observações e próximos passos</h3>
          <textarea defaultValue={d.notes} onBlur={(e) => e.target.value !== d.notes && patch.mutate({ notes: e.target.value })} data-testid="group-notes-input" placeholder="Observações" />
          <textarea className="mt-2" defaultValue={d.next_steps ?? ""} onBlur={(e) => e.target.value !== (d.next_steps ?? "") && patch.mutate({ next_steps: e.target.value })} data-testid="group-next-steps-input" placeholder="Próximos passos" /></div>
        <div className="du-card"><h3 className="mb-2 font-bold">Gerar resumo para atualização no CRM externo</h3>
          <button className="du-btn-grad" onClick={() => dul.mutate()} disabled={dul.isPending} data-testid="crm-summary-button">{dul.isPending ? "Gerando…" : "Gerar resumo para atualização no CRM externo"}</button>
          {summary && <div className="mt-2"><pre className="whitespace-pre-wrap rounded-lg p-2 text-sm" style={{ background: "var(--du-bg)" }} data-testid="crm-summary-text">{summary}</pre><button className="du-btn-soft mt-1" onClick={() => { navigator.clipboard.writeText(summary); toast.success("Copiado"); }} data-testid="crm-summary-copy-button">Copiar</button></div>}</div>
        {d.pending.length > 0 && <div className="du-card"><h3 className="mb-2 font-bold">Pendentes de pesquisa/validação</h3><ul className="du-muted list-disc pl-5 text-sm">{d.pending.map((p) => <li key={p}>{p}</li>)}</ul></div>}
      </div></div>}
    {tab === "Concessionárias" && <div>
      <div className="du-card mb-3 grid gap-2 md:grid-cols-5"><input placeholder="Nome da unidade" value={nd.name} onChange={(e) => setNd({ ...nd, name: e.target.value })} data-testid="dealer-new-name" /><input placeholder="Marca" value={nd.brand} onChange={(e) => setNd({ ...nd, brand: e.target.value })} data-testid="dealer-new-brand" /><input placeholder="Cidade" value={nd.city} onChange={(e) => setNd({ ...nd, city: e.target.value })} data-testid="dealer-new-city" /><input placeholder="UF" maxLength={2} value={nd.uf} onChange={(e) => setNd({ ...nd, uf: e.target.value.toUpperCase() })} data-testid="dealer-new-uf" /><button className="du-btn-grad" disabled={nd.name.length < 2} onClick={() => addD.mutate()} data-testid="dealer-add-button">Adicionar unidade</button></div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{d.dealerships?.map((x) => <Link to={`/concessionaria/${x.id}`} key={x.id} className="du-card du-card-hover block !p-3" data-testid={`dealer-card-${x.id}`}>
        <div className="flex items-center gap-2"><Logo name={x.name} url={x.logo_url ?? d.logo_url} size={32} /><div><b className="text-sm">{x.name}</b><div className="du-muted text-xs">{x.brand} · {x.city}/{x.uf} · {x.kind ?? "matriz/filial ?"}</div></div></div>
        <div className="mt-2 flex flex-wrap gap-1"><Valid v={x.validation} /><span className="du-chip">{x.stage}</span>{x.lat ? <span className="du-chip ok">coordenada verificada</span> : <span className="du-chip blue">presença: {x.geo_precision ?? "—"}</span>}</div></Link>)}</div></div>}
    {tab === "Gestores e contatos" && <div>
      <div className="du-card mb-3 grid gap-2 md:grid-cols-5"><input placeholder="Nome" value={nc.name} onChange={(e) => setNc({ ...nc, name: e.target.value })} data-testid="contact-new-name" /><input placeholder="Cargo" value={nc.role} onChange={(e) => setNc({ ...nc, role: e.target.value })} data-testid="contact-new-role" /><input placeholder="Departamento" value={nc.department} onChange={(e) => setNc({ ...nc, department: e.target.value })} /><input placeholder="E-mail profissional público" value={nc.email} onChange={(e) => setNc({ ...nc, email: e.target.value })} /><button className="du-btn-grad" disabled={nc.name.length < 2} onClick={() => addC.mutate()} data-testid="contact-add-button">Vincular gestor</button></div>
      <div className="du-card overflow-x-auto"><table className="du-table" data-testid="contacts-table"><thead><tr><th>Nome</th><th>Cargo</th><th>Departamento</th><th>LinkedIn</th><th>E-mail</th><th>Telefone</th><th>Validação</th><th /></tr></thead><tbody>{d.contacts?.map((c) => <tr key={c.id}><td><b>{c.name}</b></td><td>{c.role}</td><td>{c.department}</td><td>{c.linkedin ? <a className="text-pink-400 underline" href={c.linkedin} target="_blank" rel="noreferrer">perfil</a> : "—"}</td><td>{c.email ?? <span className="du-muted">pendente</span>}</td><td>{c.phone ?? "—"}</td><td><Valid v={c.validation} /></td>
        <td className="whitespace-nowrap">{c.validation !== "confirmado" && <button className="du-btn-soft !px-2 !py-1 text-xs" onClick={() => validC.mutate(c.id)}>Validar</button>} <button className="du-btn-soft !px-2 !py-1 text-xs" onClick={() => confirmDanger(`Excluir ${c.name}?`) && delC.mutate(c.id)}>Excluir</button></td></tr>)}</tbody></table></div></div>}
    {tab === "Tecnologias e oportunidades" && <div className="grid gap-4 md:grid-cols-2">
      <div className="du-card"><h3 className="mb-2 font-bold">Tecnologias utilizadas</h3>{d.technologies.map((t, i) => <p key={i} className="text-sm">{t.category}: <b>{t.name}</b> <Valid v={t.validation} /></p>)}{!d.technologies.length && <p className="du-muted">Nenhuma identificada.</p>}</div>
      <div className="du-card"><h3 className="mb-2 font-bold">Oportunidades comerciais</h3>{d.opportunities.map((o, i) => <p key={i} className="mb-1 text-sm"><span className="du-chip">{o.product}</span> {o.reason}</p>)}</div></div>}
    {tab === "Histórico" && <div><HistoryBox groupId={id} /><Timeline items={d.history ?? []} /></div>}
    {tab === "Atividades" && <div className="grid gap-4 md:grid-cols-2">
      <div className="du-card"><h3 className="mb-2 font-bold">Tarefas e follow-ups ({d.tasks?.length})</h3>{d.tasks?.map((t) => <p key={t.id} className="text-sm">• {t.title} <span className="du-muted">— {t.status}{t.due ? ` · ${t.due}` : ""}</span></p>)}<Link to="/tarefas" className="du-btn-soft mt-2 inline-block">Gerenciar tarefas</Link></div>
      <div className="du-card"><h3 className="mb-2 font-bold">Propostas ({d.proposals?.length})</h3>{d.proposals?.map((p) => <p key={p.id} className="text-sm">• {p.title} <span className="du-muted">— {p.status} v{p.version}</span></p>)}</div>
      <div className="du-card"><h3 className="mb-2 font-bold">Abordagens ({d.approaches?.length})</h3>{d.approaches?.map((a) => <p key={a.id} className="text-sm">• {a.channel} — {a.objective}</p>)}</div>
      <div className="du-card"><h3 className="mb-2 font-bold">Materiais comerciais ({d.materials?.length})</h3>{d.materials?.map((m) => <p key={m.id} className="text-sm">• {m.title}</p>)}</div></div>}
  </Page></Shell>;
}
