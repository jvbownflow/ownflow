"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { createFinanceEntryAction } from "../actions";
import { Field, FormError, Input, Select, SubmitButton, emptyFormState } from "@/components/form";

export function EntryForm({
  customers,
  categories,
}: {
  customers: { id: string; name: string }[];
  categories: { id: string; name: string; direction: "inflow" | "outflow" }[];
}) {
  const [state, action] = useActionState(createFinanceEntryAction, emptyFormState);
  const [direction, setDirection] = useState<"inflow" | "outflow">("inflow");

  return (
    <form action={action} className="max-w-lg space-y-4">
      <FormError state={state} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Tipo" htmlFor="direction">
          <Select
            id="direction"
            name="direction"
            value={direction}
            onChange={(e) => setDirection(e.target.value as "inflow" | "outflow")}
          >
            <option value="inflow">A receber</option>
            <option value="outflow">A pagar</option>
          </Select>
        </Field>
        <Field label="Vencimento" htmlFor="dueDate" error={state.fieldErrors?.dueDate}>
          <Input id="dueDate" name="dueDate" type="date" required />
        </Field>
      </div>
      <Field label="Descrição" htmlFor="description" error={state.fieldErrors?.description}>
        <Input id="description" name="description" required autoFocus />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Valor" htmlFor="amount" error={state.fieldErrors?.amount}>
          <Input id="amount" name="amount" type="number" min="0.01" step="0.01" required />
        </Field>
        <Field label="Categoria" htmlFor="categoryId">
          <Select id="categoryId" name="categoryId" defaultValue="">
            <option value="">—</option>
            {categories
              .filter((c) => c.direction === direction)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </Select>
        </Field>
      </div>
      <Field label="Cliente" htmlFor="customerId">
        <Select id="customerId" name="customerId" defaultValue="">
          <option value="">—</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>
      <div className="flex items-center gap-3 pt-1">
        <SubmitButton pendingLabel="Criando…">Criar lançamento</SubmitButton>
        <Link href="/finance" className="text-sm text-ink-muted hover:text-ink">
          Cancelar
        </Link>
      </div>
    </form>
  );
}
