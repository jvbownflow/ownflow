"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { createQuoteAction, updateQuoteAction } from "./actions";
import { Field, FormError, Input, Select, SubmitButton, Textarea, emptyFormState } from "@/components/form";
import { formatBRL } from "@/components/ui";

interface Line {
  key: number;
  description: string;
  quantity: string;
  price: string;
}

let seq = 0;
const newLine = (init?: Partial<Line>): Line => ({
  key: seq++,
  description: init?.description ?? "",
  quantity: init?.quantity ?? "1",
  price: init?.price ?? "0",
});

export interface QuoteEditValues {
  id: string;
  customerName: string;
  validUntil: string | null;
  notes: string | null;
  discountAmount: string;
  items: { description: string; quantity: string; unitPrice: string }[];
}

export interface OpportunitySource {
  id: string;
  title: string;
  customer_id: string;
  customer_name: string;
  estimated_value: string;
}

export function QuoteForm({
  customers,
  quote,
  fromOpportunity,
}: {
  customers?: { id: string; name: string }[];
  quote?: QuoteEditValues;
  fromOpportunity?: OpportunitySource;
}) {
  const editing = !!quote;
  const [state, action] = useActionState(editing ? updateQuoteAction : createQuoteAction, emptyFormState);
  const [lines, setLines] = useState<Line[]>(
    quote
      ? quote.items.map((it) => newLine({ description: it.description, quantity: it.quantity, price: it.unitPrice }))
      : fromOpportunity
        ? [newLine({ description: fromOpportunity.title, price: fromOpportunity.estimated_value })]
        : [newLine()],
  );
  const [discount, setDiscount] = useState(quote?.discountAmount ?? "0");

  const update = (key: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const subtotal = lines.reduce((s, l) => s + (Number(l.quantity) || 0) * (Number(l.price) || 0), 0);
  const total = Math.max(0, subtotal - (Number(discount) || 0));

  return (
    <form action={action} className="max-w-2xl space-y-5">
      <FormError state={state} />
      {editing ? <input type="hidden" name="quoteId" value={quote.id} /> : null}
      {fromOpportunity ? <input type="hidden" name="opportunityId" value={fromOpportunity.id} /> : null}

      <div className="grid grid-cols-2 gap-3">
        <Field label="Cliente" htmlFor="customerId" error={state.fieldErrors?.customerId}>
          {editing ? (
            <Input value={quote.customerName} disabled />
          ) : fromOpportunity ? (
            <>
              <Input value={fromOpportunity.customer_name} disabled />
              <input type="hidden" name="customerId" value={fromOpportunity.customer_id} />
            </>
          ) : (
            <Select id="customerId" name="customerId" required defaultValue="">
              <option value="" disabled>
                Selecione…
              </option>
              {(customers ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Validade" htmlFor="validUntil">
          <Input id="validUntil" name="validUntil" type="date" defaultValue={quote?.validUntil ?? ""} />
        </Field>
      </div>

      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium text-ink-muted">Itens</span>
          <button
            type="button"
            onClick={() => setLines((ls) => [...ls, newLine()])}
            className="text-xs text-brand hover:underline"
          >
            + Adicionar item
          </button>
        </div>
        <div className="space-y-2">
          {lines.map((l) => (
            <div key={l.key} className="grid grid-cols-[1fr_80px_110px_110px_28px] gap-2 items-start">
              <Input
                name="item_description"
                placeholder="Descrição"
                value={l.description}
                onChange={(e) => update(l.key, { description: e.target.value })}
              />
              <Input
                name="item_quantity"
                type="number"
                min="0"
                step="0.01"
                value={l.quantity}
                onChange={(e) => update(l.key, { quantity: e.target.value })}
              />
              <Input
                name="item_price"
                type="number"
                min="0"
                step="0.01"
                value={l.price}
                onChange={(e) => update(l.key, { price: e.target.value })}
              />
              <div className="px-1 py-1.5 text-sm text-ink-muted tabular-nums text-right">
                {formatBRL((Number(l.quantity) || 0) * (Number(l.price) || 0))}
              </div>
              <button
                type="button"
                onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((x) => x.key !== l.key) : ls))}
                className="px-1 py-1.5 text-ink-subtle hover:text-critical"
                aria-label="Remover item"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 max-w-xs ml-auto text-sm">
        <span className="text-ink-muted">Subtotal</span>
        <span className="text-right tabular-nums">{formatBRL(subtotal)}</span>
        <label htmlFor="discount" className="text-ink-muted self-center">
          Desconto
        </label>
        <Input
          id="discount"
          name="discount"
          type="number"
          min="0"
          step="0.01"
          value={discount}
          onChange={(e) => setDiscount(e.target.value)}
          className="text-right"
        />
        <span className="font-semibold text-ink">Total</span>
        <span className="text-right font-semibold tabular-nums">{formatBRL(total)}</span>
      </div>

      <Field label="Observações" htmlFor="notes">
        <Textarea id="notes" name="notes" placeholder="Condições, prazos, escopo…" defaultValue={quote?.notes ?? ""} />
      </Field>

      <div className="flex items-center gap-3 pt-1">
        <SubmitButton pendingLabel="Salvando…">{editing ? "Salvar revisão" : "Criar orçamento"}</SubmitButton>
        <Link href={editing ? `/quotes/${quote.id}` : "/quotes"} className="text-sm text-ink-muted hover:text-ink">
          Cancelar
        </Link>
      </div>
    </form>
  );
}
