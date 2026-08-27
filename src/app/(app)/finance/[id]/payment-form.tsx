"use client";

import { useActionState } from "react";
import { registerPaymentAction } from "../actions";
import { Field, FormError, Input, SubmitButton, emptyFormState } from "@/components/form";
import { formatBRL } from "@/components/ui";

export function PaymentForm({ entryId, remaining }: { entryId: string; remaining: number }) {
  const [state, action] = useActionState(registerPaymentAction, emptyFormState);

  if (remaining <= 0) {
    return <p className="text-sm text-positive">Lançamento quitado.</p>;
  }

  return (
    <form action={action} className="space-y-3 max-w-sm">
      <input type="hidden" name="entryId" value={entryId} />
      <FormError state={state} />
      {state.ok ? <p className="text-sm text-positive">Pagamento registrado.</p> : null}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Valor" htmlFor="amount" hint={`Em aberto: ${formatBRL(remaining)}`}>
          <Input
            id="amount"
            name="amount"
            type="number"
            min="0.01"
            step="0.01"
            max={remaining}
            defaultValue={remaining.toFixed(2)}
            required
          />
        </Field>
        <Field label="Data" htmlFor="paidAt">
          <Input id="paidAt" name="paidAt" type="date" />
        </Field>
      </div>
      <Field label="Forma / observação" htmlFor="method">
        <Input id="method" name="method" placeholder="PIX, boleto, transferência…" />
      </Field>
      <SubmitButton pendingLabel="Registrando…">Registrar pagamento</SubmitButton>
    </form>
  );
}
