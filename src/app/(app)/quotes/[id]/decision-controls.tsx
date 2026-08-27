"use client";

import { useActionState, useState } from "react";
import { approveQuoteAction, rejectQuoteAction, type ActionState } from "../actions";

const initial: ActionState = {};

export function DecisionControls({ quoteId }: { quoteId: string }) {
  const [approveState, approve, approving] = useActionState(approveQuoteAction, initial);
  const [rejectState, reject, rejecting] = useActionState(rejectQuoteAction, initial);
  const [showReject, setShowReject] = useState(false);

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex items-center gap-2">
        <form action={approve}>
          <input type="hidden" name="quoteId" value={quoteId} />
          <button
            type="submit"
            disabled={approving || rejecting}
            className="rounded-sm bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-ink disabled:opacity-60"
          >
            {approving ? "Aprovando…" : "Aprovar"}
          </button>
        </form>
        <button
          type="button"
          onClick={() => setShowReject((v) => !v)}
          disabled={approving || rejecting}
          className="rounded-sm border border-border-strong px-3 py-1.5 text-sm font-medium text-ink hover:bg-surface-muted disabled:opacity-60"
        >
          Rejeitar
        </button>
      </div>

      {showReject ? (
        <form action={reject} className="flex items-center gap-2">
          <input type="hidden" name="quoteId" value={quoteId} />
          <input
            name="reason"
            placeholder="Motivo (opcional)"
            className="rounded-sm border border-border-strong bg-surface px-2 py-1 text-sm outline-none focus:border-brand"
          />
          <button
            type="submit"
            disabled={rejecting}
            className="rounded-sm bg-critical px-2.5 py-1 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
          >
            {rejecting ? "…" : "Confirmar"}
          </button>
        </form>
      ) : null}

      {approveState.error ? <span className="text-xs text-critical">{approveState.error}</span> : null}
      {approveState.ok ? <span className="text-xs text-positive">Aprovado. Operação iniciada.</span> : null}
      {rejectState.error ? <span className="text-xs text-critical">{rejectState.error}</span> : null}
      {rejectState.ok ? <span className="text-xs text-ink-muted">Orçamento rejeitado.</span> : null}
    </div>
  );
}
