"use client";

import { useActionState } from "react";
import { changeTaskStatusAction } from "./actions";
import { emptyFormState } from "@/components/form";

type Status = "todo" | "in_progress" | "done" | "cancelled";

const NEXT: Record<Status, { label: string; next: Status }[]> = {
  todo: [
    { label: "Iniciar", next: "in_progress" },
    { label: "Concluir", next: "done" },
  ],
  in_progress: [{ label: "Concluir", next: "done" }],
  done: [{ label: "Reabrir", next: "in_progress" }],
  cancelled: [{ label: "Reabrir", next: "todo" }],
};

export function TaskStatusControl({ taskId, status }: { taskId: string; status: Status }) {
  const [state, action, pending] = useActionState(changeTaskStatusAction, emptyFormState);
  const options = NEXT[status] ?? [];
  if (options.length === 0) return null;

  return (
    <form action={action} className="inline-flex items-center gap-1.5">
      <input type="hidden" name="taskId" value={taskId} />
      {options.map((o) => (
        <button
          key={o.next}
          type="submit"
          name="next"
          value={o.next}
          disabled={pending}
          className="rounded-sm border border-border-strong px-1.5 py-0.5 text-xs text-ink-muted hover:bg-surface-muted hover:text-ink disabled:opacity-50"
        >
          {o.label}
        </button>
      ))}
      {state.error ? <span className="text-xs text-critical">{state.error}</span> : null}
    </form>
  );
}
