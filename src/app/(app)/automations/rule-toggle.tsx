"use client";

import { useActionState } from "react";
import { toggleRuleAction } from "./actions";
import { emptyFormState } from "@/components/form";

export function RuleToggle({ ruleId, enabled }: { ruleId: string; enabled: boolean }) {
  const [state, action, pending] = useActionState(toggleRuleAction, emptyFormState);
  return (
    <form action={action} className="inline-flex items-center gap-2">
      <input type="hidden" name="ruleId" value={ruleId} />
      <input type="hidden" name="enabled" value={(!enabled).toString()} />
      <button
        type="submit"
        disabled={pending}
        className="rounded-sm border border-border-strong px-1.5 py-0.5 text-xs text-ink-muted hover:bg-surface-muted hover:text-ink disabled:opacity-50"
      >
        {enabled ? "Desativar" : "Ativar"}
      </button>
      {state.error ? <span className="text-xs text-critical">{state.error}</span> : null}
    </form>
  );
}
