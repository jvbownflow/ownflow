"use client";

import { useActionState } from "react";
import { approveQuoteAction, type ActionState } from "../actions";

const initial: ActionState = {};

export function ApproveButton({ quoteId }: { quoteId: string }) {
  const [state, formAction, pending] = useActionState(approveQuoteAction, initial);

  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="quoteId" value={quoteId} />
      <button
        type="submit"
        disabled={pending}
        className="rounded-sm bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-ink disabled:opacity-60"
      >
        {pending ? "Aprovando…" : "Aprovar orçamento"}
      </button>
      {state.error ? <span className="text-xs text-critical">{state.error}</span> : null}
      {state.ok ? <span className="text-xs text-positive">Aprovado. Operação iniciada.</span> : null}
    </form>
  );
}
