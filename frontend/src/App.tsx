import { lazy, Suspense, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider, endSession, useAuth } from "@/lib/auth";
import Login from "@/pages/Login";

// Temporary visual-preview access for screenshots. It bypasses the login gate only;
// API operations remain protected by the backend and require a real Supabase session.
const previewRequested = new URLSearchParams(window.location.search).get("preview") === "1";
if (previewRequested) sessionStorage.setItem("du-preview-mode", "1");
const PREVIEW_MODE = previewRequested || sessionStorage.getItem("du-preview-mode") === "1";

const Office = lazy(() => import("@/pages/Office"));
const MyOffice = lazy(() => import("@/pages/MyOffice"));
const Research = lazy(() => import("@/pages/Research"));
const CRM = lazy(() => import("@/pages/CRM"));
const GroupProfile = lazy(() => import("@/pages/GroupProfile"));
const DealerProfile = lazy(() => import("@/pages/DealerProfile"));
const MarketMap = lazy(() => import("@/pages/MarketMap"));
const Agents = lazy(() => import("@/pages/Work").then((m) => ({ default: m.Agents })));
const Tasks = lazy(() => import("@/pages/Work").then((m) => ({ default: m.Tasks })));
const Chat = lazy(() => import("@/pages/Comms").then((m) => ({ default: m.Chat })));
const Approaches = lazy(() => import("@/pages/Comms").then((m) => ({ default: m.Approaches })));
const ResumoCRM = lazy(() => import("@/pages/Comms").then((m) => ({ default: m.ResumoCRM })));
const Marketing = lazy(() => import("@/pages/Library").then((m) => ({ default: m.Marketing })));
const Proposals = lazy(() => import("@/pages/Library").then((m) => ({ default: m.Proposals })));
const KnowledgeBase = lazy(() => import("@/pages/Library").then((m) => ({ default: m.KnowledgeBase })));
const Dashboard = lazy(() => import("@/pages/Admin").then((m) => ({ default: m.Dashboard })));
const Integrations = lazy(() => import("@/pages/Admin").then((m) => ({ default: m.Integrations })));
const Users = lazy(() => import("@/pages/Admin").then((m) => ({ default: m.Users })));

const Wait = ({ text }: { text: string }) => <div className="flex min-h-screen items-center justify-center"><p className="du-muted">{text}</p></div>;

function Guard({ children }: { children: ReactNode }) {
  const { session, loading, member, memberError } = useAuth();
  const loc = useLocation();
  if (PREVIEW_MODE) return <Suspense fallback={<Wait text="Carregando…" />}>{children}</Suspense>;
  if (loading) return <Wait text="Carregando sessão…" />;
  if (!session) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  if (memberError) return <Wait text="Não foi possível validar sua sessão. Atualize a página." />;
  if (!member) return <Wait text="Validando acesso…" />;
  if (member.status !== "active") return <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center" data-testid="access-pending">
    <h1 className="text-2xl font-extrabold">Acesso aguardando autorização</h1><p className="du-muted max-w-md">Sua conta ({member.email}) foi criada{member.email_confirmed ? "" : " — confirme seu e-mail pelo link enviado"}. Um administrador precisa autorizar seu acesso ao workspace antes que você veja dados comerciais.</p>
    <button className="du-btn-soft" onClick={() => endSession().then(() => location.assign("/login"))}>Sair</button></div>;
  return <Suspense fallback={<Wait text="Carregando…" />}>{children}</Suspense>;
}

function Home() {
  const { member } = useAuth();
  const first = !sessionStorage.getItem("du-start");
  if (first && member?.start_office === "particular") { sessionStorage.setItem("du-start", "1"); return <Navigate to="/meu-escritorio" replace />; }
  sessionStorage.setItem("du-start", "1");
  return <Office />;
}

const P = (el: ReactNode) => <Guard>{el}</Guard>;

export default function App() {
  return <AuthProvider>
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={P(<Home />)} />
      <Route path="/meu-escritorio" element={P(<MyOffice />)} />
      <Route path="/agentes" element={P(<Agents />)} />
      <Route path="/pesquisa" element={P(<Research />)} />
      <Route path="/crm" element={P(<CRM />)} />
      <Route path="/crm/:id" element={P(<GroupProfile />)} />
      <Route path="/concessionaria/:id" element={P(<DealerProfile />)} />
      <Route path="/mapa" element={P(<MarketMap />)} />
      <Route path="/chat" element={P(<Chat />)} />
      <Route path="/abordagens" element={P(<Approaches />)} />
      <Route path="/tarefas" element={P(<Tasks />)} />
      <Route path="/crm-summary" element={P(<ResumoCRM />)} />
      <Route path="/marketing" element={P(<Marketing />)} />
      <Route path="/propostas" element={P(<Proposals />)} />
      <Route path="/conhecimento" element={P(<KnowledgeBase />)} />
      <Route path="/dashboard" element={P(<Dashboard />)} />
      <Route path="/integracoes" element={P(<Integrations />)} />
      <Route path="/usuarios" element={P(<Users />)} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    <Toaster richColors />
  </AuthProvider>;
}
