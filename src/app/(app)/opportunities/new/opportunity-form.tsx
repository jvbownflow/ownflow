"use client";

import { useActionState } from "react";
import Link from "next/link";
import { createOpportunityAction } from "../actions";
import { Field, FormError, Input, Select, Textarea, SubmitButton, emptyFormState } from "@/components/form";

export function OpportunityForm({ customers }: { customers: { id: string; name: string }[] }) {
  const [state, action] = useActionState(createOpportunityAction, emptyFormState);

  return (
    <form action={action} className="max-w-lg space-y-4">
      <FormError state={state} />
      <Field label="Cliente" htmlFor="customerId" error={state.fieldErrors?.customerId}>
        <Select id="customerId" name="customerId" required defaultValue="">
          <option value="" disabled>
            Selecione…
          </option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Título" htmlFor="title" error={state.fieldErrors?.title}>
        <Input id="title" name="title" required autoFocus placeholder="Ex.: Contrato anual de manutenção" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Estágio" htmlFor="stage">
          <Select id="stage" name="stage" defaultValue="qualification">
            <option value="qualification">Qualificação</option>
            <option value="proposal">Proposta</option>
            <option value="negotiation">Negociação</option>
          </Select>
        </Field>
        <Field label="Valor estimado" htmlFor="estimatedValue">
          <Input id="estimatedValue" name="estimatedValue" type="number" min="0" step="0.01" defaultValue="0" />
        </Field>
      </div>
      <Field label="Origem" htmlFor="source">
        <Input id="source" name="source" placeholder="Indicação, site, evento…" />
      </Field>
      <Field label="Próximo passo" htmlFor="nextStep">
        <Textarea id="nextStep" name="nextStep" />
      </Field>
      <div className="flex items-center gap-3 pt-1">
        <SubmitButton pendingLabel="Criando…">Criar oportunidade</SubmitButton>
        <Link href="/opportunities" className="text-sm text-ink-muted hover:text-ink">
          Cancelar
        </Link>
      </div>
    </form>
  );
}
