"use client";

import { useActionState } from "react";
import { sendMessageAction, setStatusAction } from "../actions";
import { emptyFormState } from "@/components/form";

interface Msg {
  id: string;
  direction: "inbound" | "outbound";
  body: string;
  status: string;
  simulated: boolean;
  source_type: string | null;
  sender_name: string | null;
  created_at: string;
}

const time = (v: string) =>
  new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(v));

export function Thread({
  conversationId,
  status,
  messages,
  canReply,
}: {
  conversationId: string;
  status: string;
  messages: Msg[];
  canReply: boolean;
}) {
  const [sendState, send, sending] = useActionState(sendMessageAction, emptyFormState);
  const [, setStatus] = useActionState(setStatusAction, emptyFormState);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <span className="text-xs text-ink-muted">Status:</span>
        <form action={setStatus} className="flex items-center gap-1">
          <input type="hidden" name="conversationId" value={conversationId} />
          {(["open", "pending", "closed"] as const).map((s) => (
            <button
              key={s}
              type="submit"
              name="status"
              value={s}
              className={`rounded-sm border px-1.5 py-0.5 text-xs ${
                status === s
                  ? "border-brand bg-brand/10 text-brand"
                  : "border-border-strong text-ink-muted hover:bg-surface-muted"
              }`}
            >
              {s}
            </button>
          ))}
        </form>
      </div>

      <div className="space-y-2">
        {messages.length === 0 ? (
          <p className="text-sm text-ink-muted">Sem mensagens.</p>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={`max-w-[75%] rounded-md border px-3 py-2 text-sm ${
                m.direction === "outbound"
                  ? "ml-auto border-brand/30 bg-brand/5"
                  : "border-border bg-surface-muted"
              }`}
            >
              <p className="text-ink whitespace-pre-wrap">{m.body}</p>
              <p className="mt-1 text-xs text-ink-subtle">
                {m.direction === "outbound" ? m.sender_name ?? "Sistema" : "Cliente"} · {time(m.created_at)} ·{" "}
                {m.status}
                {m.simulated ? " · simulado (dev)" : ""}
                {m.source_type === "automation" ? " · automação" : ""}
              </p>
            </div>
          ))
        )}
      </div>

      {canReply ? (
        <form action={send} className="flex items-end gap-2 border-t border-border pt-3">
          <input type="hidden" name="conversationId" value={conversationId} />
          <textarea
            name="body"
            required
            rows={2}
            placeholder="Escrever mensagem…"
            className="flex-1 rounded-sm border border-border-strong bg-surface px-2.5 py-1.5 text-sm outline-none focus:border-brand"
          />
          <button
            type="submit"
            disabled={sending}
            className="rounded-sm bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-ink disabled:opacity-60"
          >
            {sending ? "Enviando…" : "Enviar"}
          </button>
        </form>
      ) : null}
      {sendState.error ? <p className="text-xs text-critical">{sendState.error}</p> : null}
      {sendState.ok ? (
        <p className="text-xs text-ink-muted">Mensagem registrada (envio real chega com o provider oficial).</p>
      ) : null}
    </div>
  );
}
