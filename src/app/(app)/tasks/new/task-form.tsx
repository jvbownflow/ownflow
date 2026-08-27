"use client";

import { useActionState } from "react";
import Link from "next/link";
import { createTaskAction } from "../actions";
import { Field, FormError, Input, Select, Textarea, SubmitButton, emptyFormState } from "@/components/form";

export function TaskForm({
  members,
  customers,
}: {
  members: { id: string; full_name: string }[];
  customers: { id: string; name: string }[];
}) {
  const [state, action] = useActionState(createTaskAction, emptyFormState);

  return (
    <form action={action} className="max-w-lg space-y-4">
      <FormError state={state} />
      <Field label="Título" htmlFor="title" error={state.fieldErrors?.title}>
        <Input id="title" name="title" required autoFocus />
      </Field>
      <Field label="Descrição" htmlFor="description">
        <Textarea id="description" name="description" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Prioridade" htmlFor="priority">
          <Select id="priority" name="priority" defaultValue="normal">
            <option value="low">Baixa</option>
            <option value="normal">Normal</option>
            <option value="high">Alta</option>
            <option value="urgent">Urgente</option>
          </Select>
        </Field>
        <Field label="Prazo" htmlFor="dueAt">
          <Input id="dueAt" name="dueAt" type="datetime-local" />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Responsável" htmlFor="assigneeUserId">
          <Select id="assigneeUserId" name="assigneeUserId" defaultValue="">
            <option value="">—</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.full_name}
              </option>
            ))}
          </Select>
        </Field>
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
      </div>
      <div className="flex items-center gap-3 pt-1">
        <SubmitButton pendingLabel="Criando…">Criar tarefa</SubmitButton>
        <Link href="/tasks" className="text-sm text-ink-muted hover:text-ink">
          Cancelar
        </Link>
      </div>
    </form>
  );
}
