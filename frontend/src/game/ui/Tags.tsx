import { Activity, Check, Clock, Coffee, Sparkles } from "lucide-react";
import { tagRef } from "../scene/tags";
import { ROOMS } from "../sim/layout";
import type { BubbleKind, Sim } from "../sim/office";
import { useOffice } from "../store";

const CHIP: Record<BubbleKind, string> = {
  new: "bg-bubble-new text-bubble-ink",
  work: "bg-bubble-work text-primary-foreground",
  wait: "bg-bubble-wait text-bubble-ink",
  done: "bg-bubble-done text-bubble-ink",
  talk: "bg-secondary text-secondary-foreground",
};
const ICON: Record<BubbleKind, typeof Check> = { new: Sparkles, work: Activity, wait: Clock, done: Check, talk: Coffee };

function Bubble({ id }: { id: string }) {
  const bubble = useOffice((s) => s.ui[id]?.bubble ?? null);
  const Icon = bubble ? ICON[bubble.kind] : null;
  return (
    <div ref={tagRef(`agent:${id}`)} className="absolute left-0 top-0 will-change-transform">
      {bubble && Icon && (
        <div key={bubble.text} className="animate-bubble-in relative -translate-y-3 whitespace-nowrap rounded-2xl bg-card py-1 pl-1 pr-3 text-[11px] font-semibold text-card-foreground shadow-panel">
          <span className="flex items-center gap-1.5">
            <span className={`flex size-5 items-center justify-center rounded-full ${CHIP[bubble.kind]}`}>
              <Icon className="size-3" strokeWidth={3} />
            </span>
            {bubble.text}
          </span>
          <span className="absolute left-1/2 top-full -mt-1.5 size-3 -translate-x-1/2 rotate-45 rounded-[3px] bg-card" />
        </div>
      )}
    </div>
  );
}

/** Department names and agent speech bubbles, floating over the office. */
export function Tags({ sim }: { sim: Sim }) {
  const focus = useOffice((s) => s.focus);
  const setFocus = useOffice((s) => s.setFocus);
  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      {ROOMS.map((r) => {
        const active = focus.kind === "room" && focus.id === r.id;
        return (
          <button
            key={r.id}
            ref={tagRef(`room:${r.id}`)}
            type="button"
            onClick={() => setFocus({ kind: "room", id: r.id })}
            className={`pointer-events-auto absolute left-0 top-0 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold shadow-md backdrop-blur-sm transition-colors will-change-transform ${
              active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card/85 text-card-foreground hover:bg-card"
            }`}
          >
            {r.name}
          </button>
        );
      })}
      {sim.agents.map((a) => (
        <Bubble key={a.id} id={a.id} />
      ))}
    </div>
  );
}
