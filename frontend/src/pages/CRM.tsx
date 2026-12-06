import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import Shell, { Logo, Page } from "@/components/Shell";
import { apiGet, apiPatch, apiPost, errMsg } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { PRODUCTS, STAGES, type Group } from "@/lib/types";

export default function CRM() {
  const nav = useNavigate();
  const [view, setView] = useState<"kanban" | "list" | "cards">("kanban");
  const [f, setF] = useState({ q: "", stage: "", brand: "", uf: "", product: "", owner: "", archived: "false" });
  const [newName, setNewName] = useState("");
  const [over, setOver] = useState<string | null>(null);
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  const groups = useQuery({ queryKey: ["groups", qs], queryFn: () => apiGet<Group[]>(`/groups?${qs}`) });
  const move = useMutation({ mutationFn: ({ id, stage }: { id: string; stage: string }) => apiPatch<Group>(`/groups/${id}`, { data: { stage } }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["groups"] }); queryClient.invalidateQueries({ queryKey: ["dashboard"] }); toast.success("Etapa atualizada e registrada no histórico"); }, onError: (e) => toast.error(errMsg(e)) });
  const create = useMutation({ mutationFn: () => apiPost<Group>("/groups", { name: newName }), onSuccess: (g) => { setNewName(""); nav(`/crm/${g.id}`); }, onError: (e) => toast.error(errMsg(e)) });
  const list = groups.data ?? [];
  const brands = [...new Set(list.flatMap((g) => g.brands))].sort();
  const owners = [...new Set(list.map((g) => g.owner).filter(Boolean))] as string[];
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const card = (g: Group) => <div key={g.id} draggable onDragStart={(e) => e.dataTransfer.setData("id", g.id)} onClick={() => nav(`/crm/${g.id}`)} className="du-card du-card-hover !p-3" data-testid={`crm-card-${g.id}`}>
    <div className="flex items-center gap-2"><Logo name={g.name} url={g.logo_url} size={32} /><div className="min-w-0"><b className="block truncate text-sm">{g.name}</b><span className="du-muted text-xs">{g.hq?.city ?? "—"}/{g.hq?.uf ?? "—"}</span></div></div>
    <div className="mt-2 flex flex-wrap gap-1">{g.brands.slice(0, 4).map((b) => <span key={b} className="du-chip blue">{b}</span>)}</div>
    <p className="du-muted mt-1 text-xs">{g.dealer_count} unidades · {g.contact_count} gestores</p></div>;
  return <Shell title="CRM Comercial"><Page title="CRM Comercial" actions={<>
    {(["kanban", "list", "cards"] as const).map((v) => <button key={v} className={v === view ? "du-btn-grad" : "du-btn-soft"} onClick={() => setView(v)} data-testid={`crm-view-${v}`}>{v === "kanban" ? "Kanban" : v === "list" ? "Lista" : "Cards"}</button>)}</>}>
    <div className="du-card mb-4 grid gap-2 md:grid-cols-7">
      <input placeholder="Buscar grupo ou marca" value={f.q} onChange={set("q")} data-testid="crm-filter-q" />
      <select value={f.stage} onChange={set("stage")} data-testid="crm-filter-stage"><option value="">Todas as etapas</option>{STAGES.map((s) => <option key={s}>{s}</option>)}</select>
      <select value={f.brand} onChange={set("brand")} data-testid="crm-filter-brand"><option value="">Todas as marcas</option>{brands.map((b) => <option key={b}>{b}</option>)}</select>
      <input placeholder="UF" maxLength={2} value={f.uf} onChange={(e) => setF({ ...f, uf: e.target.value.toUpperCase() })} data-testid="crm-filter-uf" />
      <select value={f.product} onChange={set("product")} data-testid="crm-filter-product"><option value="">Todos os produtos</option>{PRODUCTS.map((p) => <option key={p}>{p}</option>)}</select>
      <select value={f.owner} onChange={set("owner")} data-testid="crm-filter-owner"><option value="">Responsável</option>{owners.map((o) => <option key={o}>{o}</option>)}</select>
      <select value={f.archived} onChange={set("archived")} data-testid="crm-filter-archived"><option value="false">Ativos</option><option value="true">Arquivados</option></select>
    </div>
    <div className="mb-4 flex gap-2"><input className="max-w-sm" placeholder="Cadastrar grupo manualmente" value={newName} onChange={(e) => setNewName(e.target.value)} data-testid="crm-new-group-input" />
      <button className="du-btn-grad" disabled={newName.length < 2} onClick={() => create.mutate()} data-testid="crm-new-group-button">Cadastrar</button></div>
    {groups.isError && <p className="du-muted">Não foi possível carregar o CRM.</p>}
    {view === "kanban" && <div className="du-kanban" data-testid="crm-kanban">{STAGES.map((s) => <div key={s} className={`du-col ${over === s ? "over" : ""}`} onDragOver={(e) => { e.preventDefault(); setOver(s); }} onDragLeave={() => setOver(null)}
      onDrop={(e) => { setOver(null); const id = e.dataTransfer.getData("id"); if (id) move.mutate({ id, stage: s }); }} data-testid={`crm-col-${s}`}>
      <p className="mb-2 text-xs font-bold uppercase tracking-wide">{s} <span className="du-muted">({list.filter((g) => g.stage === s).length})</span></p>
      <div className="space-y-2">{list.filter((g) => g.stage === s).map(card)}</div></div>)}</div>}
    {view === "cards" && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{list.map(card)}</div>}
    {view === "list" && <div className="du-card overflow-x-auto"><table className="du-table" data-testid="crm-table"><thead><tr><th>Grupo</th><th>Etapa</th><th>Marcas</th><th>Sede</th><th>Unidades</th><th>Gestores</th><th>Atualizado</th></tr></thead>
      <tbody>{list.map((g) => <tr key={g.id} className="click" onClick={() => nav(`/crm/${g.id}`)}><td><div className="flex items-center gap-2"><Logo name={g.name} url={g.logo_url} size={28} />{g.name}</div></td>
        <td onClick={(e) => e.stopPropagation()}><select value={g.stage} onChange={(e) => move.mutate({ id: g.id, stage: e.target.value })} data-testid={`crm-stage-select-${g.id}`}>{STAGES.map((s) => <option key={s}>{s}</option>)}</select></td>
        <td>{g.brands.join(", ")}</td><td>{g.hq?.city}/{g.hq?.uf}</td><td>{g.dealer_count}</td><td>{g.contact_count}</td><td className="du-muted text-xs">{new Date(g.updated_at).toLocaleDateString("pt-BR")}</td></tr>)}</tbody></table></div>}
    {!list.length && groups.isSuccess && <p className="du-muted mt-4">Nenhum lead. Use “Pesquisar e cadastrar” no escritório ou cadastre manualmente.</p>}
  </Page></Shell>;
}
