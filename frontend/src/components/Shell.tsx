import { useEffect, useState, type ReactNode } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Bell, Building2, Home, Menu, Search, X } from "lucide-react";
import { toast } from "sonner";
import { apiGet, apiPost } from "@/lib/api";
import { endSession, useAuth } from "@/lib/auth";
import { queryClient } from "@/lib/queryClient";
import type { Notification, SearchResult } from "@/lib/types";
import { useOffice } from "@/game/store";

export const NAV: [string, string, string][] = [
  ["/", "Escritório", "nav-office"], ["/meu-escritorio", "Meu Escritório", "nav-my-office"], ["/agentes", "Agentes", "nav-agents"],
  ["/pesquisa", "Pesquisa inteligente", "nav-research"], ["/crm", "CRM Comercial", "nav-crm"], ["/mapa", "◉ Mapa de Mercado", "nav-map"],
  ["/chat", "Chat IA", "nav-chat"], ["/abordagens", "Abordagens", "nav-approaches"], ["/tarefas", "Tarefas e Agenda", "nav-tasks"],
  ["/crm-summary", "ResumoCRM", "nav-crm-summary"], ["/marketing", "Materiais comerciais", "nav-marketing"], ["/propostas", "Propostas", "nav-proposals"],
  ["/conhecimento", "Base de conhecimento", "nav-knowledge"], ["/dashboard", "Dashboard", "nav-dashboard"], ["/integracoes", "Integrações", "nav-integrations"],
  ["/usuarios", "Usuários e perfil", "nav-users"],
];

export function useTheme() {
  const [light, setLight] = useState(() => localStorage.getItem("du-theme") === "light");
  useEffect(() => {
    document.documentElement.classList.toggle("light", light);
    document.documentElement.classList.toggle("dark", !light);
    localStorage.setItem("du-theme", light ? "light" : "dark");
    useOffice.getState().setTheme(light ? "light" : "dark");
  }, [light]);
  return [light, setLight] as const;
}

export function Logo({ name, url, size = 40 }: { name: string; url?: string | null; size?: number }) {
  const [bad, setBad] = useState(false);
  const initials = name.replace(/^grupo\s+/i, "").split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return <span className="du-logo" style={{ width: size, height: size, fontSize: size / 3 }} data-testid="company-logo">
    {url && !bad ? <img src={url} alt={name} onError={() => setBad(true)} /> : initials}</span>;
}

export function Kpi({ label, value, testid }: { label: string; value: ReactNode; testid: string }) {
  return <div className="du-kpi" data-testid={testid}><strong>{value}</strong><span>{label}</span></div>;
}

export function Valid({ v }: { v?: string | null }) {
  return v === "confirmado" ? <span className="du-chip ok">confirmado</span> : <span className="du-chip warn">pendente de validação</span>;
}

export function confirmDanger(msg: string) { return window.confirm(`${msg}\n\nEsta ação não pode ser desfeita.`); }

export function Page({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return <section>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-extrabold tracking-tight" data-testid="page-title">{title}</h1><div className="flex flex-wrap gap-2">{actions}</div></div>
    {children}
  </section>;
}

function GlobalSearch() {
  const [q, setQ] = useState("");
  const nav = useNavigate();
  const r = useQuery({ queryKey: ["search", q], queryFn: () => apiGet<SearchResult>(`/search?q=${encodeURIComponent(q)}`), enabled: q.length > 1 });
  return <div className="relative">
    <div className="flex items-center gap-2 rounded-xl border px-3 py-1.5" style={{ borderColor: "var(--du-line)", background: "var(--du-surface)" }}>
      <Search size={15} className="du-muted" /><input data-testid="global-search-input" className="w-44 bg-transparent text-sm outline-none md:w-64" placeholder="Pesquisa global no CRM" value={q} onChange={(e) => setQ(e.target.value)} />
    </div>
    {q.length > 1 && r.data && <div className="du-card absolute right-0 z-50 mt-1 w-80 space-y-1 p-2 text-sm" data-testid="global-search-results">
      {r.data.groups.map((g) => <button key={g.id} className="block w-full rounded p-1.5 text-left hover:bg-pink-500/10" onClick={() => { setQ(""); nav(`/crm/${g.id}`); }}>🏢 {g.name} <span className="du-muted">· {g.stage}</span></button>)}
      {r.data.dealerships.map((d) => <button key={d.id} className="block w-full rounded p-1.5 text-left hover:bg-pink-500/10" onClick={() => { setQ(""); nav(`/concessionaria/${d.id}`); }}>🚗 {d.name} <span className="du-muted">· {d.city}/{d.uf}</span></button>)}
      {r.data.contacts.map((c) => <button key={c.id} className="block w-full rounded p-1.5 text-left hover:bg-pink-500/10" onClick={() => { setQ(""); nav(`/crm/${c.group_id}`); }}>👤 {c.name} <span className="du-muted">· {c.role}</span></button>)}
      {r.data.tasks.map((t) => <button key={t.id} className="block w-full rounded p-1.5 text-left hover:bg-pink-500/10" onClick={() => { setQ(""); nav(`/tarefas`); }}>✓ {t.title}</button>)}
      {!r.data.groups.length && !r.data.dealerships.length && !r.data.contacts.length && !r.data.tasks.length && <p className="du-muted p-2">Nada encontrado.</p>}
    </div>}
  </div>;
}

function Notifications() {
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const n = useQuery({ queryKey: ["notifications"], queryFn: () => apiGet<{ items: Notification[]; unread: number }>("/notifications"), refetchInterval: 30000 });
  const read = useMutation({ mutationFn: () => apiPost("/notifications/read"), onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }) });
  return <div className="relative">
    <button className="du-btn-soft" data-testid="notifications-button" onClick={() => { setOpen(!open); if (!open && n.data?.unread) read.mutate(); }}>
      <Bell size={16} />{n.data?.unread ? <span className="du-chip" data-testid="notifications-unread">{n.data.unread}</span> : null}</button>
    {open && <div className="du-card absolute right-0 z-50 mt-1 max-h-96 w-80 overflow-y-auto p-2" data-testid="notifications-panel">
      {(n.data?.items ?? []).map((x) => <button key={x.id} className="block w-full rounded p-2 text-left text-sm hover:bg-pink-500/10" onClick={() => { setOpen(false); if (x.link) nav(x.link); }}>
        <b>{x.title}</b><div className="du-muted text-xs">{x.body}</div><div className="du-muted text-[10px]">{new Date(x.created_at).toLocaleString("pt-BR")}</div></button>)}
      {!n.data?.items.length && <p className="du-muted p-2 text-sm">Sem notificações.</p>}
    </div>}
  </div>;
}

export default function Shell({ children, title }: { children: ReactNode; title: string }) {
  const [light, setLight] = useTheme();
  const [immersive, setImmersive] = useState(false);
  const [menu, setMenu] = useState(false);
  const { member } = useAuth();
  const nav = useNavigate();
  useEffect(() => { document.body.classList.add("du"); }, []);
  const logout = async () => { await endSession(); toast.success("Sessão encerrada"); nav("/login"); };
  return <div className={`du-app ${immersive ? "du-immersive" : ""}`}>
    <aside className={`du-aside ${menu ? "open" : ""}`} data-testid="sidebar">
      <div className="flex items-start justify-between"><div><img src="/logo-ai-office.png" alt="AI Office Prospect" className="mb-2 w-40" style={{ filter: light ? "none" : "brightness(0) invert(1)" }} /><small>AI OFFICE PROSPECT</small></div>
        <button className="du-mobile-nav du-btn-soft" onClick={() => setMenu(false)} aria-label="Fechar menu"><X size={16} /></button></div>
      <nav className="du-nav">{NAV.map(([to, label, id]) => <NavLink key={to} to={to} end={to === "/"} data-testid={id} onClick={() => setMenu(false)}>
        {to === "/meu-escritorio" ? <Home size={15} /> : to === "/" ? <Building2 size={15} /> : null}{label}</NavLink>)}</nav>
      <button className="du-btn-soft" data-testid="theme-toggle" onClick={() => setLight(!light)}>☀ / ☾ Tema</button>
    </aside>
    <main className="du-main">
      <header className="du-header">
        <div className="flex items-center gap-2"><button className="du-mobile-nav du-btn-soft" data-testid="mobile-menu-button" onClick={() => setMenu(true)}><Menu size={16} /></button>
          <strong data-testid="breadcrumb">Meu workspace / {title}</strong></div>
        <div className="flex flex-wrap items-center gap-2">
          <GlobalSearch />
          {title === "Escritório virtual" && <button className="du-btn-soft" data-testid="immersive-toggle" onClick={() => setImmersive(!immersive)}>⛶ {immersive ? "Sair do imersivo" : "Imersivo"}</button>}
          <Notifications />
          <NavLink to="/usuarios" className="du-btn-soft" data-testid="profile-link">{member?.name ?? "Perfil"} · {member?.role}</NavLink>
          <button className="du-btn-soft" data-testid="logout-button" onClick={logout}>Sair da conta</button>
          <span className="du-chip ok" data-testid="connection-status">Supabase conectado</span>
        </div>
      </header>
      {children}
    </main>
  </div>;
}
