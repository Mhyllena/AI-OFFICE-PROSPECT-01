import { Fragment, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import Shell, { confirmDanger, Logo, Page, Valid } from "@/components/Shell";
import { HistoryBox, readLogo, Timeline } from "@/pages/GroupProfile";
import { apiDelete, apiGet, apiPatch, errMsg } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { STAGES, type Dealership } from "@/lib/types";

const FIELDS: [keyof Dealership, string][] = [["name", "Nome"], ["brand", "Marca"], ["segment", "Segmento"], ["cnpj", "CNPJ"], ["kind", "Matriz ou filial"], ["address", "Endereço"], ["city", "Cidade"], ["uf", "UF"], ["cep", "CEP"], ["phone", "Telefone"], ["whatsapp", "WhatsApp"], ["email", "E-mail"], ["website", "Site"]];

export default function DealerProfile() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const d = useQuery({ queryKey: ["dealer", id], queryFn: () => apiGet<Dealership>(`/dealerships/${id}`) });
  const [edit, setEdit] = useState<Record<string, string> | null>(null);
  const refresh = () => { queryClient.invalidateQueries({ queryKey: ["dealer", id] }); queryClient.invalidateQueries({ queryKey: ["dealerships"] }); queryClient.invalidateQueries({ queryKey: ["group"] }); };
  const patch = useMutation({ mutationFn: (data: Record<string, unknown>) => apiPatch(`/dealerships/${id}`, { data }), onSuccess: () => { refresh(); setEdit(null); toast.success("Unidade atualizada"); }, onError: (e) => toast.error(errMsg(e)) });
  const del = useMutation({ mutationFn: () => apiDelete(`/dealerships/${id}`), onSuccess: () => { refresh(); nav(`/crm/${d.data?.group_id}`); } });
  const x = d.data;
  if (!x) return <Shell title="Concessionária"><p className="du-muted">{d.isError ? "Unidade não encontrada." : "Carregando…"}</p></Shell>;
  return <Shell title="Concessionária"><Page title="">
    <div className="du-card mb-4 flex flex-wrap items-center gap-4">
      <label className="cursor-pointer"><Logo name={x.name} url={x.logo_url ?? x.group?.logo_url} size={60} /><input type="file" accept="image/*" hidden data-testid="dealer-logo-upload" onChange={async (e) => { const f = e.target.files?.[0]; if (f) try { patch.mutate({ logo_url: await readLogo(f) }); } catch (er) { toast.error(errMsg(er)); } }} /></label>
      <div className="flex-1"><h1 className="text-2xl font-extrabold" data-testid="dealer-name">{x.name}</h1><p className="du-muted text-sm">Grupo: <Link to={`/crm/${x.group_id}`} className="underline" data-testid="dealer-group-link">{x.group?.name}</Link> · {x.brand} · {x.city}/{x.uf}</p></div>
      <Valid v={x.validation} />
      <select className="!w-auto" value={x.stage} onChange={(e) => patch.mutate({ stage: e.target.value })} data-testid="dealer-stage-select">{STAGES.map((s) => <option key={s}>{s}</option>)}</select>
      <Link to={`/mapa?dealer=${x.id}`} className="du-btn-soft" data-testid="dealer-open-map">Localizar no mapa</Link>
      {x.validation !== "confirmado" && <button className="du-btn-soft" onClick={() => patch.mutate({ validation: "confirmado" })} data-testid="dealer-validate-button">Validar dados</button>}
      <button className="du-btn-soft" onClick={() => confirmDanger(`Excluir ${x.name}?`) && del.mutate()} data-testid="dealer-delete-button">Excluir</button>
    </div>
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="du-card"><div className="mb-2 flex justify-between"><h3 className="font-bold">Dados da unidade</h3>{edit ? <button className="du-btn-grad !py-1" onClick={() => patch.mutate(Object.fromEntries(Object.entries(edit).map(([k, v]) => [k, v || null])))} data-testid="dealer-save-button">Salvar</button> : <button className="du-btn-soft !py-1" onClick={() => setEdit(Object.fromEntries(FIELDS.map(([k]) => [k, String(x[k] ?? "")])))} data-testid="dealer-edit-button">Editar</button>}</div>
        {edit ? <div className="grid gap-2 sm:grid-cols-2">{FIELDS.map(([k, l]) => <label key={k} className="text-xs">{l}<input value={edit[k]} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} data-testid={`dealer-field-${k}`} /></label>)}</div>
          : <dl className="grid grid-cols-[130px_1fr] gap-1 text-sm">{FIELDS.slice(1).map(([k, l]) => <Fragment key={k}><dt className="du-muted">{l}</dt><dd>{x[k] ? String(x[k]) : <span className="du-chip warn">pendente</span>}</dd></Fragment>)}
            <dt className="du-muted">Localização</dt><dd>{x.lat ? `${x.lat.toFixed(5)}, ${x.lng?.toFixed(5)} (OpenStreetMap, endereço)` : `Presença por ${x.geo_precision ?? "—"} (sem coordenada exata)`}</dd>
            <dt className="du-muted">Fonte</dt><dd className="text-xs">{x.source_url ?? "—"}</dd></dl>}</div>
      <div className="space-y-4"><div className="du-card"><h3 className="mb-2 font-bold">Gestores da unidade</h3>{x.contacts?.map((c) => <p key={c.id} className="text-sm">{c.name} — {c.role}</p>)}{!x.contacts?.length && <p className="du-muted text-sm">Nenhum gestor vinculado especificamente a esta unidade. Veja os gestores do grupo.</p>}</div>
        <div className="du-card"><h3 className="mb-2 font-bold">Tarefas, oportunidades e propostas</h3>{x.tasks?.map((t) => <p key={t.id} className="text-sm">• {t.title} — {t.status}</p>)}{x.proposals?.map((p) => <p key={p.id} className="text-sm">• Proposta {p.title} — {p.status}</p>)}{!x.tasks?.length && !x.proposals?.length && <p className="du-muted text-sm">Nada vinculado ainda.</p>}</div></div>
    </div>
    <h3 className="mb-2 mt-6 font-bold">Histórico da unidade</h3><HistoryBox groupId={x.group_id} dealershipId={x.id} /><Timeline items={x.history ?? []} />
  </Page></Shell>;
}
