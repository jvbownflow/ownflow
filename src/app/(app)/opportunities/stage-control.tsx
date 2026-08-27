"use client";

import { useActionState } from "react";
import { changeStageAction } from "./actions";
import { emptyFormState } from "@/components/form";

type Stage = "qualification" | "proposal" | "negotiation" | "won" | "lost";

const FLOW: Record<Stage, { label: string; stage: Stage }[]> = {
  qualification: [{ label: "→ Proposta", stage: "proposal" }, { label: "Perder", stage: "lost" }],
  proposal: [{ label: "→ Negociação", stage: "negotiation" }, { label: "Perder", stage: "lost" }],
  negotiation: [{ label: "Ganhar", stage: "won" }, { label: "Perder", stage: "lost" }],
  won: [],
  lost: [],
};

export function StageControl({ opportunityId, stage }: { opportunityId: string; stage: Stage }) {
  const [state, action, pending] = useActionState(changeStageAction, emptyFormState);
  const options = FLOW[stage] ?? [];
  if (options.length === 0) return null;

  return (
    <form action={action} className="mt-2 flex flex-wrap items-center gap-1">
      <input type="hidden" name="opportunityId" value={opportunityId} />
      {options.map((o) => (
        <button
          key={o.stage}
          type="submit"
          name="stage"
          value={o.stage}
          disabled={pending}
          className="rounded-sm border border-border-strong px-1.5 py-0.5 text-xs text-ink-muted hover:bg-surface-muted hover:text-ink disabled:opacity-50"
        >
          {o.label}
        </button>
      ))}
      {state.error ? <span className="w-full text-xs text-critical">{state.error}</span> : null}
    </form>
  );
}
