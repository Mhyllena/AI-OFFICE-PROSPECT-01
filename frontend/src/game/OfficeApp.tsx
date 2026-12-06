import { useEffect, useState } from "react";
import { OfficeScene } from "./scene/OfficeScene";
import { createSim, setRealWork, type BubbleKind, type Sim } from "./sim/office";
import { useOffice } from "./store";
import { Tags } from "./ui/Tags";

export interface RealStatus { id: string; status: string }

const KIND: Record<string, BubbleKind> = { "Aguardando aprovação": "wait", "Falha na execução": "wait", "Na fila": "new" };

/** The original 3D office, embedded directly (no iframe). Work bubbles mirror real backend task statuses. */
export default function OfficeApp({ statuses }: { statuses: RealStatus[] }) {
  const theme = useOffice((s) => s.theme);
  const ready = useOffice((s) => s.ready);
  const [sim, setSim] = useState<Sim | null>(null);

  useEffect(() => {
    let live = true;
    const s = createSim();
    const setUi = useOffice.getState().setUi;
    const push = (a: Sim["agents"][number]) => setUi(a.id, { bubble: a.bubble, activity: a.activity, room: a.room });
    s.onUi = push;
    s.agents.forEach(push);
    const fonts = document.fonts.load('800 40px "Plus Jakarta Sans Variable"').catch(() => undefined);
    void Promise.race([fonts, new Promise((r) => setTimeout(r, 1500))]).then(() => live && setSim(s));
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (!sim) return;
    for (const st of statuses) setRealWork(sim, st.id, st.status === "Disponível" ? null : st.status, KIND[st.status] ?? "work");
  }, [sim, statuses]);

  return (
    <div className="bg-stage absolute inset-0 overflow-hidden" data-testid="office-3d"
      style={theme === "dark" ? { background: "radial-gradient(ellipse at 15% 80%, #493080 0%, transparent 55%),radial-gradient(ellipse at 85% 20%, #70245D 0%, transparent 50%),radial-gradient(ellipse at 90% 100%, #62364A 0%, transparent 45%),linear-gradient(145deg,#100D1E,#21152D)" } : undefined}
      {...(ready ? { "data-scene-ready": "" } : {})}>
      {sim && <OfficeScene sim={sim} />}
      {sim && <Tags sim={sim} />}
      {!ready && (
        <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center">
          <p className="rounded-full border border-border bg-card/90 px-4 py-2 text-sm font-semibold text-card-foreground shadow-md">Montando o escritório…</p>
        </div>
      )}
    </div>
  );
}
