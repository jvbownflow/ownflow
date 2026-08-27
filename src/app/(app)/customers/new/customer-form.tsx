"use client";

import { useActionState } from "react";
import Link from "next/link";
import { createCustomerAction } from "../actions";
import { Field, FormError, Input, Select, SubmitButton, emptyFormState } from "@/components/form";

export function CustomerForm() {
  const [state, action] = useActionState(createCustomerAction, emptyFormState);

  return (
    <form action={action} className="max-w-lg space-y-4">
      <FormError state={state} />
      <Field label="Nome" htmlFor="name" error={state.fieldErrors?.name}>
        <Input id="name" name="name" required autoFocus placeholder="Ex.: Metalúrgica Horizonte Ltda" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Tipo" htmlFor="kind">
          <Select id="kind" name="kind" defaultValue="company">
            <option value="company">Empresa</option>
            <option value="person">Pessoa</option>
          </Select>
        </Field>
        <Field label="Status" htmlFor="status">
          <Select id="status" name="status" defaultValue="lead">
            <option value="lead">Lead</option>
            <option value="active">Ativo</option>
            <option value="inactive">Inativo</option>
          </Select>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="E-mail" htmlFor="email" error={state.fieldErrors?.email}>
          <Input id="email" name="email" type="email" placeholder="contato@empresa.com" />
        </Field>
        <Field label="Telefone" htmlFor="phone">
          <Input id="phone" name="phone" placeholder="+55 11 90000-0000" />
        </Field>
      </div>
      <div className="flex items-center gap-3 pt-2">
        <SubmitButton pendingLabel="Criando…">Criar cliente</SubmitButton>
        <Link href="/customers" className="text-sm text-ink-muted hover:text-ink">
          Cancelar
        </Link>
      </div>
    </form>
  );
}
