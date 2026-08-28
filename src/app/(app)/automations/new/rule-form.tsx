"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { createRuleAction } from "../actions";
import { Field, FormError, Input, Select, Textarea, SubmitButton, emptyFormState } from "@/components/form";

const TRIGGERS: { value: string; label: string }[] = [
  { value: "quote.approved", label: "Orçamento aprovado" },
  { value: "quote.rejected", label: "Orçamento rejeitado" },
  { value: "opportunity.won", label: "Oportunidade ganha" },
  { value: "opportunity.lost", label: "Oportunidade perdida" },
  { value: "finance_entry.paid", label: "Lançamento quitado" },
];

const ACTIONS = [
  { value: "create_work_order", label: "Criar serviço / ordem" },
  { value: "create_task", label: "Criar tarefa" },
  { value: "create_receivable", label: "Criar recebível" },
  { value: "send_communication", label: "Enviar comunicação" },
];

export function RuleForm() {
  const [state, action] = useActionState(createRuleAction, emptyFormState);
  const [enabled, setEnabled] = useState<Record<string, boolean>>({});
  const toggle = (v: string) => setEnabled((e) => ({ ...e, [v]: !e[v] }));

  return (
    <form action={action} className="max-w-xl space-y-5">
      <FormError state={state} />

      <Field label="Nome" htmlFor="name" error={state.fieldErrors?.name}>
        <Input id="name" name="name" required autoFocus placeholder="Ex.: Orçamento aprovado → operação" />
      </Field>
      <Field label="Descrição" htmlFor="description">
        <Textarea id="description" name="description" placeholder="O que esta automação faz e por quê." />
      </Field>
      <Field label="Gatilho" htmlFor="triggerEvent">
        <Select id="triggerEvent" name="triggerEvent" defaultValue="quote.approved">
          {TRIGGERS.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </Select>
      </Field>

      <div>
        <span className="text-xs font-medium text-ink-muted">Ações</span>
        <div className="mt-2 space-y-2">
          {ACTIONS.map((a) => (
            <div key={a.value} className="rounded-sm border border-border p-2.5">
              <label className="flex items-center gap-2 text-sm text-ink">
                <input type="checkbox" name="action" value={a.value} checked={!!enabled[a.value]} onChange={() => toggle(a.value)} />
                {a.label}
              </label>

              {enabled[a.value] && a.value === "create_work_order" ? (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Select name="wo_kind" defaultValue="service">
                    <option value="service">Serviço</option>
                    <option value="order">Pedido</option>
                    <option value="project">Projeto</option>
                  </Select>
                </div>
              ) : null}

              {enabled[a.value] && a.value === "create_task" ? (
                <div className="mt-2 grid grid-cols-3 gap-2">
                  <Input name="task_title" placeholder="Título da tarefa" className="col-span-3" />
                  <Select name="task_priority" defaultValue="normal">
                    <option value="low">Baixa</option>
                    <option value="normal">Normal</option>
                    <option value="high">Alta</option>
                    <option value="urgent">Urgente</option>
                  </Select>
                  <Input name="task_dueInDays" type="number" min="0" defaultValue="3" placeholder="Prazo (dias)" />
                </div>
              ) : null}

              {enabled[a.value] && a.value === "create_receivable" ? (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Input name="rcv_category" placeholder="Categoria (opcional)" />
                  <Input name="rcv_dueInDays" type="number" min="0" defaultValue="30" placeholder="Vencimento (dias)" />
                </div>
              ) : null}

              {enabled[a.value] && a.value === "send_communication" ? (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Select name="comm_channelKind" defaultValue="whatsapp">
                    <option value="whatsapp">WhatsApp</option>
                    <option value="email">E-mail</option>
                    <option value="sms">SMS</option>
                    <option value="internal">Interno</option>
                  </Select>
                  <Input name="comm_templateKey" placeholder="Chave do template (opcional)" />
                  <Textarea name="comm_body" placeholder="Ou mensagem direta com {{variáveis}}" className="col-span-2" />
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-3 pt-1">
        <SubmitButton pendingLabel="Criando…">Criar automação</SubmitButton>
        <Link href="/automations" className="text-sm text-ink-muted hover:text-ink">
          Cancelar
        </Link>
      </div>
    </form>
  );
}
