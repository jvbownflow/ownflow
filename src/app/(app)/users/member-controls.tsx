"use client";

import { useActionState } from "react";
import { changeRoleAction, setActiveAction } from "./actions";
import { emptyFormState } from "@/components/form";

const ROLES = ["admin", "manager", "member", "viewer"] as const;

export function RoleSelect({ userId, role }: { userId: string; role: string }) {
  const [state, action, pending] = useActionState(changeRoleAction, emptyFormState);
  return (
    <form action={action} className="inline-flex items-center gap-2">
      <input type="hidden" name="userId" value={userId} />
      <select
        name="role"
        defaultValue={role}
        disabled={pending}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className="rounded-sm border border-border-strong bg-surface px-1.5 py-0.5 text-xs outline-none focus:border-brand disabled:opacity-50"
      >
        {ROLES.map((r) => (
          <option key={r} value={r}>
            {r}
          </option>
        ))}
      </select>
      {state.error ? <span className="text-xs text-critical">{state.error}</span> : null}
    </form>
  );
}

export function ActiveToggle({ userId, active }: { userId: string; active: boolean }) {
  const [state, action, pending] = useActionState(setActiveAction, emptyFormState);
  return (
    <form action={action} className="inline-flex items-center gap-2">
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="active" value={(!active).toString()} />
      <button
        type="submit"
        disabled={pending}
        className="rounded-sm border border-border-strong px-1.5 py-0.5 text-xs text-ink-muted hover:bg-surface-muted hover:text-ink disabled:opacity-50"
      >
        {active ? "Desativar" : "Reativar"}
      </button>
      {state.error ? <span className="text-xs text-critical">{state.error}</span> : null}
    </form>
  );
}
