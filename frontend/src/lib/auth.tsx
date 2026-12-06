import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "./api";
import { queryClient } from "./queryClient";
import { supabase, type Session } from "./supabase";
import type { Member } from "./types";

interface AuthState { session: Session | null; loading: boolean; member: Member | undefined; memberError: unknown; recovery: boolean; clearRecovery: () => void }
const Ctx = createContext<AuthState>({ session: null, loading: true, member: undefined, memberError: null, recovery: false, clearRecovery: () => {} });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [recovery, setRecovery] = useState(false);
  useEffect(() => {
    let unsub: (() => void) | undefined;
    supabase().then((sb) => {
      sb.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false); });
      const { data } = sb.auth.onAuthStateChange((ev, s) => {
        if (ev === "PASSWORD_RECOVERY") setRecovery(true);
        setSession(s);
      });
      unsub = () => data.subscription.unsubscribe();
    }).catch(() => setLoading(false));
    return () => unsub?.();
  }, []);
  const me = useQuery({ queryKey: ["me", session?.user.id], queryFn: () => apiGet<Member>("/me"), enabled: !!session });
  return <Ctx.Provider value={{ session, loading, member: me.data, memberError: me.error, recovery, clearRecovery: () => setRecovery(false) }}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);

/** Every sign-out goes through here so the next account never sees the previous cache. */
export async function endSession() {
  const sb = await supabase();
  await sb.auth.signOut();
  queryClient.clear();
}

export const canWrite = (m?: Member) => !!m && m.role !== "visualizador";
