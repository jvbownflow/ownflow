"use client";

import { useActionState, useRef } from "react";
import { addOpportunityNoteAction } from "../actions";
import { emptyFormState } from "@/components/form";

export function OpportunityNoteForm({ opportunityId }: { opportunityId: string }) {
  const [state, action, pending] = useActionState(addOpportunityNoteAction, emptyFormState);
  const ref = useRef<HTMLFormElement>(null);
  if (state.ok) ref.current?.reset();

  return (
    <form ref={ref} action={action} className="flex items-end gap-2 px-3 py-3 border-b border-border">
      <input type="hidden" name="opportunityId" value={opportunityId} />
      <textarea
        name="content"
        required
        rows={2}
        placeholder="Registrar uma nota…"
        className="flex-1 rounded-sm border border-border-strong bg-surface px-2.5 py-1.5 text-sm outline-none focus:border-brand"
      />
      <button
        type="submit"
        disabled={pending}
        className="rounded-sm border border-border-strong px-3 py-1.5 text-sm font-medium text-ink hover:bg-surface-muted disabled:opacity-60"
      >
        {pending ? "…" : "Adicionar"}
      </button>
      {state.error ? <span className="text-xs text-critical">{state.error}</span> : null}
    </form>
  );
}
