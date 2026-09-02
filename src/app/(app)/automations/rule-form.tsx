"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { createRuleAction, updateRuleAction } from "./actions";
import { Field, FormError, Input, Select, Textarea, SubmitButton, emptyFormState } from "@/components/form";
import type { AutomationRule } from "@/modules/automation/rules.service";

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

const OPS: { value: string; label: string }[] = [
  { value: "eq", label: "=" },
  { value: "neq", label: "≠" },
  { value: "gt", label: ">" },
  { value: "gte", label: "≥" },
  { value: "lt", label: "<" },
  { value: "lte", label: "≤" },
];

interface ConditionRow {
  key: number;
  field: string;
  op: string;
  value: string;
}

let seq = 0;
const newCondition = (init?: Partial<ConditionRow>): ConditionRow => ({
  key: seq++,
  field: init?.field ?? "",
  op: init?.op ?? "eq",
  value: init?.value ?? "",
});

function actionParam(rule: AutomationRule | undefined, type: string, key: string, fallback = "") {
  const action = rule?.actions.find((a) => a.type === type);
  if (!action) return fallback;
  const value = (action.params as Record<string, unknown>)[key];
  return value === undefined || value === null ? fallback : String(value);
}

export function RuleForm({ rule }: { rule?: AutomationRule }) {
  const editing = !!rule;
  const [state, action] = useActionState(editing ? updateRuleAction : createRuleAction, emptyFormState);
  const [enabled, setEnabled] = useState<Record<string, boolean>>(
    () => Object.fromEntries((rule?.actions ?? []).map((a) => [a.type, true])),
  );
  const toggle = (v: string) => setEnabled((e) => ({ ...e, [v]: !e[v] }));
  const [conditions, setConditions] = useState<ConditionRow[]>(
    (rule?.conditions ?? []).map((c) => newCondition({ field: c.field, op: c.op, value: String(c.value) })),
  );
  const updateCondition = (key: number, patch: Partial<ConditionRow>) =>
    setConditions((cs) => cs.map((c) => (c.key === key ? { ...c, ...patch } : c)));

  return (
    <form action={action} className="max-w-xl space-y-5">
      <FormError state={state} />
      {editing ? <input type="hidden" name="ruleId" value={rule.id} /> : null}

      <Field label="Nome" htmlFor="name" error={state.fieldErrors?.name}>
        <Input id="name" name="name" required autoFocus placeholder="Ex.: Orçamento aprovado → operação" defaultValue={rule?.name} />
      </Field>
      <Field label="Descrição" htmlFor="description">
        <Textarea id="description" name="description" placeholder="O que esta automação faz e por quê." defaultValue={rule?.description ?? ""} />
      </Field>
      <Field label="Gatilho" htmlFor="triggerEvent">
        <Select id="triggerEvent" name="triggerEvent" defaultValue={rule?.trigger_event ?? "quote.approved"}>
          {TRIGGERS.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </Select>
      </Field>

      <div>
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-ink-muted">Condições (opcional)</span>
          <button
            type="button"
            onClick={() => setConditions((cs) => [...cs, newCondition()])}
            className="text-xs text-brand hover:underline"
          >
            + Adicionar condição
          </button>
        </div>
        <p className="text-xs text-ink-subtle mt-1">
          Compara um campo do payload do evento. Sem condições, a regra dispara sempre que o gatilho ocorre.
        </p>
        <div className="mt-2 space-y-2">
          {conditions.map((c) => (
            <div key={c.key} className="grid grid-cols-[1fr_70px_1fr_28px] gap-2 items-center">
              <Input
                name="cond_field"
                placeholder="campo (ex.: totalAmount)"
                value={c.field}
                onChange={(e) => updateCondition(c.key, { field: e.target.value })}
              />
              <Select name="cond_op" value={c.op} onChange={(e) => updateCondition(c.key, { op: e.target.value })}>
                {OPS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
              <Input
                name="cond_value"
                placeholder="valor"
                value={c.value}
                onChange={(e) => updateCondition(c.key, { value: e.target.value })}
              />
              <button
                type="button"
                onClick={() => setConditions((cs) => cs.filter((x) => x.key !== c.key))}
                className="px-1 py-1.5 text-ink-subtle hover:text-critical"
                aria-label="Remover condição"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      </div>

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
                  <Select name="wo_kind" defaultValue={actionParam(rule, "create_work_order", "kind", "service")}>
                    <option value="service">Serviço</option>
                    <option value="order">Pedido</option>
                    <option value="project">Projeto</option>
                  </Select>
                </div>
              ) : null}

              {enabled[a.value] && a.value === "create_task" ? (
                <div className="mt-2 grid grid-cols-3 gap-2">
                  <Input
                    name="task_title"
                    placeholder="Título da tarefa"
                    className="col-span-3"
                    defaultValue={actionParam(rule, "create_task", "title")}
                  />
                  <Select name="task_priority" defaultValue={actionParam(rule, "create_task", "priority", "normal")}>
                    <option value="low">Baixa</option>
                    <option value="normal">Normal</option>
                    <option value="high">Alta</option>
                    <option value="urgent">Urgente</option>
                  </Select>
                  <Input
                    name="task_dueInDays"
                    type="number"
                    min="0"
                    defaultValue={actionParam(rule, "create_task", "dueInDays", "3")}
                    placeholder="Prazo (dias)"
                  />
                </div>
              ) : null}

              {enabled[a.value] && a.value === "create_receivable" ? (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Input name="rcv_category" placeholder="Categoria (opcional)" defaultValue={actionParam(rule, "create_receivable", "category")} />
                  <Input
                    name="rcv_dueInDays"
                    type="number"
                    min="0"
                    defaultValue={actionParam(rule, "create_receivable", "dueInDays", "30")}
                    placeholder="Vencimento (dias)"
                  />
                </div>
              ) : null}

              {enabled[a.value] && a.value === "send_communication" ? (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Select name="comm_channelKind" defaultValue={actionParam(rule, "send_communication", "channelKind", "whatsapp")}>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="email">E-mail</option>
                    <option value="sms">SMS</option>
                    <option value="internal">Interno</option>
                  </Select>
                  <Input name="comm_templateKey" placeholder="Chave do template (opcional)" defaultValue={actionParam(rule, "send_communication", "templateKey")} />
                  <Textarea
                    name="comm_body"
                    placeholder="Ou mensagem direta com {{variáveis}}"
                    className="col-span-2"
                    defaultValue={actionParam(rule, "send_communication", "body")}
                  />
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-3 pt-1">
        <SubmitButton pendingLabel={editing ? "Salvando…" : "Criando…"}>
          {editing ? "Salvar automação" : "Criar automação"}
        </SubmitButton>
        <Link href="/automations" className="text-sm text-ink-muted hover:text-ink">
          Cancelar
        </Link>
      </div>
    </form>
  );
}
