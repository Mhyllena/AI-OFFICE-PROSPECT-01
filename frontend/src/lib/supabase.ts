import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";

interface PublicConfig { supabase_url: string; supabase_anon_key: string; stages: string[]; products: string[] }

let client: SupabaseClient | null = null;
let cfg: PublicConfig | null = null;
let ready: Promise<SupabaseClient> | null = null;

/** Supabase Auth client; URL + anon (publishable) key come from the backend — no secret ever reaches the browser. */
export function supabase(): Promise<SupabaseClient> {
  if (!ready) {
    ready = fetch("/api/config")
      .then(async (response): Promise<PublicConfig> => {
        if (!response.headers.get("content-type")?.includes("application/json")) {
          throw new Error("Backend indisponível. Verifique a porta 8001.");
        }
        const result = await response.json();
        if (!response.ok) throw new Error(result.detail || "Configuração do backend indisponível.");
        return result;
      })
      .then((c) => {
        cfg = c;
        client = createClient(c.supabase_url, c.supabase_anon_key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
        return client;
      })
      .catch((error) => { ready = null; throw error; });
  }
  return ready;
}

export const publicConfig = () => cfg;

export async function accessToken(): Promise<string | null> {
  const sb = await supabase();
  const { data } = await sb.auth.getSession();
  return data.session?.access_token ?? null;
}

export type { Session };
