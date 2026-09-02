"use client";

import { useActionState, useState } from "react";
import { simulateInboundAction } from "./actions";
import { Field, FormError, Input, Select, SubmitButton, Textarea, emptyFormState } from "@/components/form";

export function SimulateInboundForm() {
  const [state, action] = useActionState(simulateInboundAction, emptyFormState);
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-xs text-ink-subtle hover:text-ink border border-border-strong rounded-sm px-2 py-1"
      >
        Simular mensagem recebida (dev)
      </button>
    );
  }

  return (
    <form action={action} className="max-w-md space-y-3 rounded-md border border-border bg-surface p-3">
      <p className="text-xs text-ink-subtle">
        Substitui o webhook de um provider real (Fase F). Cria ou reabre a conversa como <code>pending</code>.
      </p>
      <FormError state={state} />
      <div className="grid grid-cols-2 gap-2">
        <Field label="Canal" htmlFor="channelKind">
          <Select id="channelKind" name="channelKind" defaultValue="whatsapp">
            <option value="whatsapp">WhatsApp</option>
            <option value="email">E-mail</option>
            <option value="sms">SMS</option>
            <option value="internal">Interno</option>
          </Select>
        </Field>
        <Field label="Remetente (telefone/e-mail)" htmlFor="fromIdentity" error={state.fieldErrors?.fromIdentity}>
          <Input id="fromIdentity" name="fromIdentity" required placeholder="+55 11 9…" />
        </Field>
      </div>
      <Field label="Mensagem" htmlFor="body" error={state.fieldErrors?.body}>
        <Textarea id="body" name="body" required rows={2} placeholder="Texto que o cliente enviou…" />
      </Field>
      <div className="flex items-center gap-3">
        <SubmitButton pendingLabel="Enviando…">Simular recebimento</SubmitButton>
        <button type="button" onClick={() => setOpen(false)} className="text-sm text-ink-muted hover:text-ink">
          Cancelar
        </button>
      </div>
    </form>
  );
}
