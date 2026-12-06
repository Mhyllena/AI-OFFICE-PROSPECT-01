import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/components/Shell";

type Mode = "login" | "signup" | "forgot" | "reset";

export default function Login() {
  useTheme();
  const { session, recovery, clearRecovery } = useAuth();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const nav = useNavigate();
  useEffect(() => { document.body.classList.add("du"); }, []);
  useEffect(() => { if (recovery) setMode("reset"); else if (session && mode !== "reset") nav("/"); }, [session, recovery, mode, nav]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const sb = await supabase();
      if (mode === "login") {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
        toast.success("Bem-vinda(o)!");
      } else if (mode === "signup") {
        if (password.length < 8) throw new Error("A senha deve ter ao menos 8 caracteres");
        const { data, error } = await sb.auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: `${location.origin}/login` } });
        if (error) throw error;
        toast.success(data.session ? "Conta criada." : "Conta criada! Confirme seu e-mail pelo link enviado.");
        setMode("login");
      } else if (mode === "forgot") {
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/login` });
        if (error) throw error;
        toast.success("Enviamos o link de redefinição para o seu e-mail.");
        setMode("login");
      } else {
        if (password.length < 8) throw new Error("A senha deve ter ao menos 8 caracteres");
        const { error } = await sb.auth.updateUser({ password });
        if (error) throw error;
        toast.success("Senha redefinida.");
        clearRecovery();
        nav("/");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Falha na autenticação");
    } finally { setBusy(false); }
  };

  const titles: Record<Mode, string> = { login: "Entrar", signup: "Criar conta", forgot: "Recuperar senha", reset: "Nova senha" };
  return <div className="flex min-h-screen items-center justify-center p-4">
    <form onSubmit={submit} className="du-card w-full max-w-md space-y-4 p-8" data-testid="auth-form">
      <img src="/logo-ai-office.png" alt="AI Office Prospect" className="mx-auto w-48" />
      <p className="du-muted text-center text-xs tracking-widest">AI OFFICE PROSPECT</p>
      <div className="du-hero !my-2 !p-4"><h1 className="!text-2xl">{titles[mode]}</h1></div>
      <div className="du-main !p-0 space-y-3">
        {mode === "signup" && <input data-testid="auth-name-input" placeholder="Seu nome" value={name} onChange={(e) => setName(e.target.value)} required />}
        {mode !== "reset" && <input data-testid="auth-email-input" type="email" placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} required />}
        {mode !== "forgot" && <input data-testid="auth-password-input" type="password" placeholder={mode === "reset" ? "Nova senha (mín. 8)" : "Senha"} value={password} onChange={(e) => setPassword(e.target.value)} required />}
      </div>
      <button className="du-btn-grad w-full" disabled={busy} data-testid="auth-submit-button">{busy ? "Aguarde…" : titles[mode]}</button>
      <div className="flex justify-between text-sm">
        {mode === "login" ? <>
          <button type="button" className="du-muted hover:underline" data-testid="auth-goto-signup" onClick={() => setMode("signup")}>Criar conta</button>
          <button type="button" className="du-muted hover:underline" data-testid="auth-goto-forgot" onClick={() => setMode("forgot")}>Esqueci minha senha</button>
        </> : <button type="button" className="du-muted hover:underline" data-testid="auth-goto-login" onClick={() => { clearRecovery(); setMode("login"); }}>Voltar ao login</button>}
      </div>
      <p className="du-muted text-center text-xs">Login com Google/Microsoft/Apple: ainda não configurado no Supabase (OAuth pendente).</p>
    </form>
  </div>;
}
