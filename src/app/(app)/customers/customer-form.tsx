"use client";

import { useActionState } from "react";
import Link from "next/link";
import { createCustomerAction, updateCustomerAction } from "./actions";
import { Field, FormError, Input, Select, SubmitButton, emptyFormState } from "@/components/form";

interface CustomerValues {
  id: string;
  name: string;
  kind: string;
  status: string;
  email: string | null;
  phone: string | null;
}

export function CustomerForm({ customer }: { customer?: CustomerValues }) {
  const editing = !!customer;
  const [state, action] = useActionState(
    editing ? updateCustomerAction : createCustomerAction,
    emptyFormState,
  );

  return (
    <form action={action} className="max-w-lg space-y-4">
      {editing ? <input type="hidden" name="id" value={customer.id} /> : null}
      <FormError state={state} />
      <Field label="Nome" htmlFor="name" error={state.fieldErrors?.name}>
        <Input id="name" name="name" required autoFocus defaultValue={customer?.name} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Tipo" htmlFor="kind">
          <Select id="kind" name="kind" defaultValue={customer?.kind ?? "company"}>
            <option value="company">Empresa</option>
            <option value="person">Pessoa</option>
          </Select>
        </Field>
        <Field label="Status" htmlFor="status">
          <Select id="status" name="status" defaultValue={customer?.status ?? "lead"}>
            <option value="lead">Lead</option>
            <option value="active">Ativo</option>
            <option value="inactive">Inativo</option>
            <option value="archived">Arquivado</option>
          </Select>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="E-mail" htmlFor="email" error={state.fieldErrors?.email}>
          <Input id="email" name="email" type="email" defaultValue={customer?.email ?? ""} />
        </Field>
        <Field label="Telefone" htmlFor="phone">
          <Input id="phone" name="phone" defaultValue={customer?.phone ?? ""} />
        </Field>
      </div>
      <div className="flex items-center gap-3 pt-2">
        <SubmitButton pendingLabel="Salvando…">{editing ? "Salvar" : "Criar cliente"}</SubmitButton>
        <Link
          href={editing ? `/customers/${customer.id}` : "/customers"}
          className="text-sm text-ink-muted hover:text-ink"
        >
          Cancelar
        </Link>
      </div>
    </form>
  );
}
