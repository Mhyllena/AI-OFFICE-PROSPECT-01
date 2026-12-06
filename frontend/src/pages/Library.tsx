import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import Shell, { confirmDanger, Page } from "@/components/Shell";
import { apiBlob, apiDelete, apiGet, apiPatch, apiPost, apiPut, apiUpload, downloadFile, errMsg } from "@/lib/api";
import { PRODUCTS, type Group, type Knowledge, type Material, type PItem, type Proposal } from "@/lib/types";

const useGroups = () => useQuery({ queryKey: ["groups", "mini"], queryFn: () => apiGet<Group[]>("/groups") });
const CATS = ["Imagem", "Logotipo", "Card de ferramenta", "Banner", "Apresentação", "Proposta", "PDF", "Documento", "Vídeo", "Institucional", "Case", "Template", "Referência"];

export function Marketing() {
  const groups = useGroups();
  const [f, setF] = useState({ category: "", product: "", group_id: "", q: "" });
  const [up, setUp] = useState({ category: "Imagem", product: "", campaign: "", segment: "", group_id: "" });
  const [preview, setPreview] = useState<{ url: string; mime: string } | null>(null);
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  const mats = useQuery({ queryKey: ["materials", qs], queryFn: () => apiGet<Material[]>(`/materials?${qs}`) });
  const upload = useMutation({ mutationFn: (fl: File) => apiUpload<Material>(fl, up), onSuccess: () => { mats.refetch(); toast.success("Arquivo armazenado"); }, onError: (e) => toast.error(errMsg(e)) });
  const link = useMutation({ mutationFn: ({ m, gid }: { m: Material; gid: string }) => apiPatch(`/materials/${m.id}`, { group_ids: [...new Set([...m.group_ids, gid])] }), onSuccess: () => { mats.refetch(); toast.success("Material vinculado ao lead"); } });
  const del = useMutation({ mutationFn: (id: string) => apiDelete(`/materials/${id}`), onSuccess: () => mats.refetch() });
  const view = async (m: Material) => { const b = await apiBlob(`/files/${m.id}?inline=true`); setPreview({ url: URL.createObjectURL(b), mime: m.mime }); };
  return <Shell title="Materiais comerciais"><Page title="Marketing e biblioteca de materiais">
    <div className="du-card mb-4 grid gap-2 md:grid-cols-6">
      <select value={up.category} onChange={(e) => setUp({ ...up, category: e.target.value })} data-testid="material-upload-category">{CATS.map((c) => <option key={c}>{c}</option>)}</select>
      <select value={up.product} onChange={(e) => setUp({ ...up, product: e.target.value })} data-testid="material-upload-product"><option value="">Produto</option>{PRODUCTS.map((p) => <option key={p}>{p}</option>)}</select>
      <input placeholder="Campanha" value={up.campaign} onChange={(e) => setUp({ ...up, campaign: e.target.value })} data-testid="material-upload-campaign" />
      <input placeholder="Segmento" value={up.segment} onChange={(e) => setUp({ ...up, segment: e.target.value })} />
      <select value={up.group_id} onChange={(e) => setUp({ ...up, group_id: e.target.value })} data-testid="material-upload-group"><option value="">Vincular a lead</option>{(groups.data ?? []).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
      <label className="du-btn-grad cursor-pointer text-center" data-testid="material-upload-label">{upload.isPending ? "Enviando…" : "Enviar arquivo"}<input type="file" hidden onChange={(e) => e.target.files?.[0] && upload.mutate(e.target.files[0])} data-testid="material-upload-input" /></label>
      <p className="du-muted text-xs md:col-span-6">Imagens de referência: escolha a categoria “Referência”. Geração de imagens por IA ainda não configurada — dependência externa pendente (Integrações).</p></div>
    <div className="mb-3 grid gap-2 md:grid-cols-4"><input placeholder="Buscar" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} data-testid="material-filter-q" />
      <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} data-testid="material-filter-category"><option value="">Categorias</option>{CATS.map((c) => <option key={c}>{c}</option>)}</select>
      <select value={f.product} onChange={(e) => setF({ ...f, product: e.target.value })}><option value="">Produtos</option>{PRODUCTS.map((p) => <option key={p}>{p}</option>)}</select>
      <select value={f.group_id} onChange={(e) => setF({ ...f, group_id: e.target.value })}><option value="">Leads</option>{(groups.data ?? []).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></div>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{(mats.data ?? []).map((m) => <div key={m.id} className="du-card space-y-2 !p-3 text-sm" data-testid={`material-card-${m.id}`}>
      <b className="block truncate">{m.title}</b><p className="du-muted text-xs">{m.category}{m.product ? ` · ${m.product}` : ""} · {(m.size / 1024).toFixed(0)} KB · {m.group_ids.length} lead(s)</p>
      <div className="flex flex-wrap gap-1"><button className="du-btn-soft !px-2 !py-1 text-xs" onClick={() => view(m)} data-testid="material-view-button">Visualizar</button>
        <button className="du-btn-soft !px-2 !py-1 text-xs" onClick={() => downloadFile(`/files/${m.id}`, m.filename)} data-testid="material-download-button">Baixar</button>
        <button className="du-btn-soft !px-2 !py-1 text-xs" onClick={() => confirmDanger(`Excluir ${m.title}?`) && del.mutate(m.id)}>Excluir</button></div>
      <select className="!p-1 text-xs" value="" onChange={(e) => e.target.value && link.mutate({ m, gid: e.target.value })} data-testid="material-link-select"><option value="">Vincular a lead…</option>{(groups.data ?? []).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></div>)}</div>
    {preview && <div className="fixed inset-0 z-[80] grid place-items-center bg-black/70 p-6" onClick={() => setPreview(null)} data-testid="material-preview">{preview.mime.startsWith("image/") ? <img src={preview.url} className="max-h-full max-w-full rounded-xl" /> : preview.mime.startsWith("video/") ? <video src={preview.url} controls className="max-h-full" /> : <iframe src={preview.url} className="h-full w-full rounded-xl bg-white" />}</div>}
  </Page></Shell>;
}

const EMPTY = { title: "", group_id: "", dealership_ids: [] as string[], items: [] as PItem[], discount_pct: 0, conditions: "", validity: "", notes: "", material_ids: [] as string[], status: "Rascunho", sent_at: null as string | null, response: "" };
const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function Proposals() {
  const [params] = useSearchParams();
  const groups = useGroups();
  const catalog = useQuery({ queryKey: ["knowledge"], queryFn: () => apiGet<Knowledge[]>("/knowledge") });
  const products = [...new Set([...(catalog.data ?? []).filter((item) => item.category === "Produto")
    .map((item) => item.product || item.title), ...PRODUCTS])];
  const list = useQuery({ queryKey: ["proposals"], queryFn: () => apiGet<Proposal[]>("/proposals") });
  const [id, setId] = useState<string | null>(null);
  const [p, setP] = useState({ ...EMPTY, group_id: params.get("group") ?? "" });
  const [email, setEmail] = useState("");
  const g = useQuery({ queryKey: ["group", p.group_id], queryFn: () => apiGet<Group>(`/groups/${p.group_id}`), enabled: !!p.group_id });
  const save = useMutation({ mutationFn: () => (id ? apiPut<Proposal>(`/proposals/${id}`, { ...p, group_id: p.group_id || null }) : apiPost<Proposal>("/proposals", { ...p, group_id: p.group_id || null })),
    onSuccess: (r) => { setId(r.id); list.refetch(); toast.success(`Versão ${r.version} salva`); }, onError: (e) => toast.error(errMsg(e)) });
  const mail = useMutation({ mutationFn: () => apiPost<{ email: string }>(`/proposals/${id}/email`), onSuccess: (r) => setEmail(r.email), onError: (e) => toast.error(errMsg(e)) });
  const load = async (pid: string) => { const r = await apiGet<Proposal>(`/proposals/${pid}`); setId(pid); setP({ ...EMPTY, ...r, group_id: r.group_id ?? "", sent_at: r.sent_at ?? null }); };
  const impl = p.items.reduce((a, i) => a + i.implementation * i.quantity, 0), mon = p.items.reduce((a, i) => a + i.monthly * i.quantity, 0), k = 1 - p.discount_pct / 100;
  const setItem = (i: number, patch: Partial<PItem>) => setP({ ...p, items: p.items.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  return <Shell title="Propostas"><Page title="Propostas comerciais" actions={<button className="du-btn-soft" onClick={() => { setId(null); setP({ ...EMPTY }); setEmail(""); }} data-testid="proposal-new-button">Nova proposta</button>}>
    <div className="grid gap-4 lg:grid-cols-[1fr_300px]"><div className="du-card space-y-3" data-testid="proposal-editor">
      <div className="grid gap-2 md:grid-cols-3"><input placeholder="Título da proposta" value={p.title} onChange={(e) => setP({ ...p, title: e.target.value })} data-testid="proposal-title-input" />
        <select value={p.group_id} onChange={(e) => setP({ ...p, group_id: e.target.value, dealership_ids: [] })} data-testid="proposal-group-select"><option value="">Grupo</option>{(groups.data ?? []).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        <select value={p.status} onChange={(e) => setP({ ...p, status: e.target.value, sent_at: e.target.value === "Enviada" ? new Date().toISOString().slice(0, 10) : p.sent_at })} data-testid="proposal-status-select">{["Rascunho", "Enviada", "Em negociação", "Aceita", "Recusada"].map((s) => <option key={s}>{s}</option>)}</select></div>
      {g.data?.dealerships?.length ? <div className="flex flex-wrap gap-2 text-xs">{g.data.dealerships.map((d) => <label key={d.id} className="flex items-center gap-1"><input type="checkbox" checked={p.dealership_ids.includes(d.id)} onChange={(e) => setP({ ...p, dealership_ids: e.target.checked ? [...p.dealership_ids, d.id] : p.dealership_ids.filter((x) => x !== d.id) })} />{d.name}</label>)}</div> : null}
      <table className="du-table"><thead><tr><th>Solução</th><th>Descrição</th><th>Qtd</th><th>Implantação (R$)</th><th>Mensalidade (R$)</th><th /></tr></thead><tbody>{p.items.map((it, i) => <tr key={i}>
        <td><select value={it.product} onChange={(e) => setItem(i, { product: e.target.value })}>{[...new Set([...products, it.product])].map((x) => <option key={x}>{x}</option>)}</select></td><td><input value={it.description} onChange={(e) => setItem(i, { description: e.target.value })} /></td>
        <td><input type="number" min={1} className="!w-16" value={it.quantity} onChange={(e) => setItem(i, { quantity: +e.target.value || 1 })} /></td><td><input type="number" min={0} value={it.implementation} onChange={(e) => setItem(i, { implementation: +e.target.value })} data-testid={`proposal-impl-${i}`} /></td>
        <td><input type="number" min={0} value={it.monthly} onChange={(e) => setItem(i, { monthly: +e.target.value })} data-testid={`proposal-monthly-${i}`} /></td><td><button onClick={() => setP({ ...p, items: p.items.filter((_, j) => j !== i) })}>✕</button></td></tr>)}</tbody></table>
      <button className="du-btn-soft" onClick={() => setP({ ...p, items: [...p.items, { product: products[0], description: "", implementation: 0, monthly: 0, quantity: 1 }] })} data-testid="proposal-add-item">+ Solução</button>
      <div className="grid gap-2 md:grid-cols-3"><label className="text-xs">Desconto (%)<input type="number" min={0} max={100} value={p.discount_pct} onChange={(e) => setP({ ...p, discount_pct: +e.target.value })} data-testid="proposal-discount-input" /></label>
        <label className="text-xs">Validade<input value={p.validity} onChange={(e) => setP({ ...p, validity: e.target.value })} placeholder="ex.: 30 dias" data-testid="proposal-validity-input" /></label>
        <label className="text-xs">Retorno do cliente<input value={p.response} onChange={(e) => setP({ ...p, response: e.target.value })} /></label></div>
      <textarea placeholder="Condições comerciais (definidas por você)" value={p.conditions} onChange={(e) => setP({ ...p, conditions: e.target.value })} data-testid="proposal-conditions-input" />
      <textarea placeholder="Observações" value={p.notes} onChange={(e) => setP({ ...p, notes: e.target.value })} />
      <div className="du-card !p-3 text-sm" data-testid="proposal-totals">Implantação: {brl(impl)} → <b>{brl(impl * k)}</b> · Mensalidade: {brl(mon)} → <b>{brl(mon * k)}</b></div>
      <div className="flex flex-wrap gap-2"><button className="du-btn-grad" disabled={p.title.length < 2 || save.isPending} onClick={() => save.mutate()} data-testid="proposal-save-button">Salvar versão</button>
        <button className="du-btn-soft" disabled={!id} onClick={() => downloadFile(`/proposals/${id}/pdf`, `${p.title}.pdf`).catch((error) => toast.error(errMsg(error)))} data-testid="proposal-pdf-button">Exportar PDF</button>
        <button className="du-btn-soft" disabled={!id} onClick={() => downloadFile(`/proposals/${id}/pptx`, `${p.title}.pptx`).catch((error) => toast.error(errMsg(error)))} data-testid="proposal-pptx-button">Exportar PPTX</button>
        <button className="du-btn-soft" disabled={!id || mail.isPending} onClick={() => mail.mutate()} data-testid="proposal-email-button">Gerar e-mail de encaminhamento</button></div>
      {email && <pre className="whitespace-pre-wrap rounded-lg p-3 text-sm" style={{ background: "var(--du-bg)" }} data-testid="proposal-email-text">{email}</pre>}
      <p className="du-muted text-xs">Os valores da proposta são definidos por você.</p></div>
      <div className="du-card h-fit"><h3 className="mb-2 font-bold">Propostas</h3>{(list.data ?? []).map((x) => <button key={x.id} onClick={() => load(x.id)} className={`block w-full rounded p-2 text-left text-sm hover:bg-pink-500/10 ${x.id === id ? "bg-pink-500/15" : ""}`} data-testid={`proposal-item-${x.id}`}>{x.title}<span className="du-muted block text-xs">{x.group_name ?? "—"} · {x.status} · v{x.version}</span></button>)}</div></div>
  </Page></Shell>;
}

export function KnowledgeBase() {
  const items = useQuery({ queryKey: ["knowledge"], queryFn: () => apiGet<Knowledge[]>("/knowledge") });
  const [f, setF] = useState({ id: "", title: "", category: "Produto", product: "", content: "" });
  const save = useMutation({ mutationFn: () => (f.id ? apiPut(`/knowledge/${f.id}`, f) : apiPost("/knowledge", f)), onSuccess: () => { items.refetch(); setF({ id: "", title: "", category: "Produto", product: "", content: "" }); toast.success("Base atualizada"); }, onError: (e) => toast.error(errMsg(e)) });
  const del = useMutation({ mutationFn: (id: string) => apiDelete(`/knowledge/${id}`), onSuccess: () => items.refetch() });
  return <Shell title="Base de conhecimento"><Page title="Base de conhecimento AI Office Prospect">
    <div className="du-card mb-4 grid gap-2 md:grid-cols-4"><input placeholder="Título" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} data-testid="kb-title-input" />
      <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} data-testid="kb-category-select">{["Produto", "Funcionalidade", "Diferencial", "Integração", "Condição comercial", "Restrição", "Argumento de venda", "Objeção", "Material", "Case", "Documento"].map((c) => <option key={c}>{c}</option>)}</select>
      <select value={f.product} onChange={(e) => setF({ ...f, product: e.target.value })}><option value="">Produto</option>{PRODUCTS.map((p) => <option key={p}>{p}</option>)}</select>
      <button className="du-btn-grad" disabled={f.title.length < 2} onClick={() => save.mutate()} data-testid="kb-save-button">{f.id ? "Salvar edição" : "Adicionar"}</button>
      <textarea className="md:col-span-4" placeholder="Conteúdo (os agentes consultam esta base; não invente preços)" value={f.content} onChange={(e) => setF({ ...f, content: e.target.value })} data-testid="kb-content-input" /></div>
    <div className="grid gap-3 md:grid-cols-2">{(items.data ?? []).map((k) => <div key={k.id} className="du-card text-sm" data-testid={`kb-item-${k.id}`}><div className="flex justify-between"><b>{k.title}</b><span className="du-chip">{k.category}</span></div><p className="du-muted mt-1 whitespace-pre-wrap">{k.content}</p>
      <div className="mt-2 flex gap-2"><button className="du-btn-soft !py-1 text-xs" onClick={() => setF({ ...k })}>Editar</button><button className="du-btn-soft !py-1 text-xs" onClick={() => confirmDanger(`Excluir ${k.title}?`) && del.mutate(k.id)}>Excluir</button></div></div>)}</div>
  </Page></Shell>;
}
