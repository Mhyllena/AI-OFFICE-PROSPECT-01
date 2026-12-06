import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import Shell, { Kpi, Logo, Page } from "@/components/Shell";
import { apiGet } from "@/lib/api";
import shapes from "@/lib/brazil.json";
import { STAGES, type Dealership, type Group } from "@/lib/types";

const SH = shapes as { uf: string; name: string; d: string }[];
// Equirectangular fit of the existing SVG map (viewBox 0 0 750 720).
const px = (lng: number, lat: number) => [(lng + 74) * 19.1, (5.27 - lat) * 18.0] as const;

export default function MarketMap() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const ds = useQuery({ queryKey: ["dealerships"], queryFn: () => apiGet<Dealership[]>("/dealerships") });
  const gs = useQuery({ queryKey: ["groups", "map"], queryFn: () => apiGet<Group[]>("/groups") });
  const focusDealer = params.get("dealer");
  const [f, setF] = useState({ group: params.get("group") ?? "", brand: "", segment: "", city: "", uf: "", stage: "" });
  const [zoom, setZoom] = useState(1);
  const all = ds.data ?? [];
  const list = all.filter((d) => (!f.group || d.group_id === f.group) && (!f.brand || d.brand === f.brand) && (!f.segment || d.segment === f.segment) && (!f.city || d.city === f.city) && (!f.uf || d.uf === f.uf) && (!f.stage || (d.stage ?? d.group_stage) === f.stage));
  const counts = useMemo(() => list.reduce<Record<string, number>>((a, d) => (d.uf ? { ...a, [d.uf]: (a[d.uf] ?? 0) + 1 } : a), {}), [list]);
  const max = Math.max(1, ...Object.values(counts));
  const fill = (n: number) => (!n ? "var(--du-line)" : n / max > 0.75 ? "#e91672" : n / max > 0.5 ? "#f34b87" : n / max > 0.25 ? "#ff827e" : "#ffba98");
  // cluster verified markers on a grid that shrinks with zoom
  const clusters = useMemo(() => { const cell = 22 / zoom; const m = new Map<string, { x: number; y: number; items: Dealership[] }>();
    list.filter((d) => d.lat != null && d.lng != null).forEach((d) => { const [x, y] = px(d.lng!, d.lat!); const k = `${Math.round(x / cell)}:${Math.round(y / cell)}`; const c = m.get(k) ?? { x, y, items: [] }; c.items.push(d); m.set(k, c); });
    return [...m.values()]; }, [list, zoom]);
  const focus = all.find((d) => d.id === focusDealer);
  const center = focus?.lat != null ? px(focus.lng!, focus.lat!) : null;
  const vb = center && zoom > 1 ? `${center[0] - 375 / zoom} ${center[1] - 360 / zoom} ${750 / zoom} ${720 / zoom}` : `0 0 ${750 / zoom} ${720 / zoom}`;
  const opt = (vals: (string | null | undefined)[]) => [...new Set(vals.filter(Boolean))].sort() as string[];
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const ranking = Object.entries(list.reduce<Record<string, number>>((a, d) => ({ ...a, [d.group_name ?? "?"]: (a[d.group_name ?? "?"] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);
  return <Shell title="Mapa de Mercado"><Page title="Mapa de mercado automotivo" actions={<><button className="du-btn-soft" onClick={() => setZoom(Math.max(1, zoom / 1.5))} data-testid="map-zoom-out">−</button><button className="du-btn-soft" onClick={() => setZoom(Math.min(8, zoom * 1.5))} data-testid="map-zoom-in">+</button></>}>
    <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-6" data-testid="map-kpis">
      <Kpi label="Grupos cadastrados" value={new Set(list.map((d) => d.group_id)).size} testid="map-kpi-groups" /><Kpi label="Concessionárias" value={list.length} testid="map-kpi-dealers" />
      <Kpi label="Marcas representadas" value={opt(list.map((d) => d.brand)).length} testid="map-kpi-brands" /><Kpi label="Estados mapeados" value={Object.keys(counts).length} testid="map-kpi-states" />
      <Kpi label="Cidades mapeadas" value={opt(list.map((d) => d.city && `${d.city}/${d.uf}`)).length} testid="map-kpi-cities" /><Kpi label="Oportunidades" value={(gs.data ?? []).filter((g) => list.some((d) => d.group_id === g.id)).reduce((a, g) => a + g.opportunities.length, 0)} testid="map-kpi-opps" />
    </div>
    <div className="du-card mb-4 grid gap-2 md:grid-cols-6">
      <select value={f.group} onChange={set("group")} data-testid="map-filter-group"><option value="">Todos os grupos</option>{(gs.data ?? []).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
      <select value={f.brand} onChange={set("brand")} data-testid="map-filter-brand"><option value="">Todas as marcas</option>{opt(all.map((d) => d.brand)).map((x) => <option key={x}>{x}</option>)}</select>
      <select value={f.segment} onChange={set("segment")} data-testid="map-filter-segment"><option value="">Segmentos</option>{opt(all.map((d) => d.segment)).map((x) => <option key={x}>{x}</option>)}</select>
      <select value={f.uf} onChange={set("uf")} data-testid="map-filter-uf"><option value="">Estados</option>{SH.map((s) => <option key={s.uf} value={s.uf}>{s.name}</option>)}</select>
      <select value={f.city} onChange={set("city")} data-testid="map-filter-city"><option value="">Cidades</option>{opt(all.map((d) => d.city)).map((x) => <option key={x}>{x}</option>)}</select>
      <select value={f.stage} onChange={set("stage")} data-testid="map-filter-stage"><option value="">Status comercial</option>{STAGES.map((s) => <option key={s}>{s}</option>)}</select>
    </div>
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <div className="du-card"><svg viewBox={vb} className="w-full" style={{ maxHeight: "72vh" }} data-testid="map-svg">
        {SH.map((s) => <path key={s.uf} d={s.d} fill={fill(counts[s.uf] ?? 0)} fillRule="evenodd" stroke={f.uf === s.uf ? "#ed176c" : "#fff4f5"} strokeWidth={(f.uf === s.uf ? 3 : 1.2) / zoom} className="cursor-pointer transition-[fill] duration-300"
          onClick={() => setF({ ...f, uf: f.uf === s.uf ? "" : s.uf })} data-testid={`map-state-${s.uf}`}><title>{s.name}: {counts[s.uf] ?? 0} unidades cadastradas</title></path>)}
        {clusters.map((c, i) => <g key={i} className="cursor-pointer" onClick={() => c.items.length === 1 ? nav(`/concessionaria/${c.items[0].id}`) : setZoom(Math.min(8, zoom * 2))} data-testid="map-marker">
          <circle cx={c.x} cy={c.y} r={(c.items.length > 1 ? 9 : 6) / Math.sqrt(zoom)} fill={c.items.some((d) => d.id === focusDealer) ? "#FFAD55" : "#8957FF"} stroke="#fff" strokeWidth={1.5 / zoom} />
          {c.items.length > 1 && <text x={c.x} y={c.y + 3 / zoom} textAnchor="middle" fontSize={9 / Math.sqrt(zoom)} fill="#fff" fontWeight={700}>{c.items.length}</text>}<title>{c.items.map((d) => d.name).join("\n")}</title></g>)}
      </svg><p className="du-muted text-xs">Estados coloridos = presença geográfica de concessionárias cadastradas (não é market share de emplacamentos). Marcadores apenas para unidades com coordenadas verificadas pelo endereço (OpenStreetMap); demais aparecem só na presença por cidade/estado.</p></div>
      <div className="space-y-4">
        <div className="du-card max-h-[44vh] overflow-y-auto" data-testid="map-side-list"><h3 className="mb-2 font-bold">{f.uf ? SH.find((s) => s.uf === f.uf)?.name : "Unidades"} ({list.length})</h3>
          {list.map((d) => <Link key={d.id} to={`/concessionaria/${d.id}`} className={`flex items-center gap-2 rounded p-1.5 text-sm hover:bg-pink-500/10 ${d.id === focusDealer ? "ring-1 ring-orange-400" : ""}`} data-testid={`map-dealer-${d.id}`}>
            <Logo name={d.group_name ?? d.name} url={d.logo_url ?? d.group_logo} size={26} /><span className="min-w-0 flex-1 truncate">{d.name}<span className="du-muted block text-xs">{d.brand} · {d.city}/{d.uf} · {d.lat ? "📍" : d.geo_precision}</span></span></Link>)}</div>
        <div className="du-card"><h3 className="mb-2 font-bold">Ranking de presença geográfica</h3>{ranking.slice(0, 8).map(([n, c]) => <p key={n} className="flex justify-between text-sm"><span>{n}</span><b>{c}</b></p>)}
          <h3 className="mb-1 mt-3 font-bold">Indicadores regionais</h3>{Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([uf, n]) => <p key={uf} className="flex justify-between text-sm"><span>{uf}</span><b>{n}</b></p>)}</div>
      </div></div>
  </Page></Shell>;
}
