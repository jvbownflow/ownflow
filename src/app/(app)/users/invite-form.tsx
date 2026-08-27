"use client";

import { useActionState } from "react";
import { inviteMemberAction } from "./actions";
import { Field, FormError, Input, Select, SubmitButton, emptyFormState } from "@/components/form";

export function InviteForm() {
  const [state, action] = useActionState(inviteMemberAction, emptyFormState);

  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <div className="flex-1 min-w-[160px]">
        <Field label="Nome" htmlFor="fullName" error={state.fieldErrors?.fullName}>
          <Input id="fullName" name="fullName" required />
        </Field>
      </div>
      <div className="flex-1 min-w-[180px]">
        <Field label="E-mail" htmlFor="email" error={state.fieldErrors?.email}>
          <Input id="email" name="email" type="email" required />
        </Field>
      </div>
      <div className="w-32">
        <Field label="Papel" htmlFor="role">
          <Select id="role" name="role" defaultValue="member">
            <option value="admin">admin</option>
            <option value="manager">manager</option>
            <option value="member">member</option>
            <option value="viewer">viewer</option>
          </Select>
        </Field>
      </div>
      <SubmitButton pendingLabel="Adicionando…">Adicionar</SubmitButton>
      {state.ok ? <span className="w-full text-xs text-positive">Membro adicionado.</span> : null}
      <div className="w-full">
        <FormError state={state} />
      </div>
    </form>
  );
}
