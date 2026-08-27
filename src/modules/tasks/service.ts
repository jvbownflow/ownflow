import "server-only";
import { z } from "zod";
import type { ActorContext } from "@/core/context";
import { can } from "@/core/context";
import { DomainError, err, ok, type Result } from "@/core/result";
import { appendAudit } from "@/core/events";

export interface Task {
  id: string;
  title: string;
  description: string | null;
  status: "todo" | "in_progress" | "done" | "cancelled";
  priority: "low" | "normal" | "high" | "urgent";
  assignee_user_id: string | null;
  due_at: string | null;
  completed_at: string | null;
  customer_id: string | null;
  work_order_id: string | null;
  created_at: string;
}

export async function listTasks(ctx: ActorContext): Promise<Task[]> {
  return (
    await ctx.db.query<Task>(
      `select id, title, description, status, priority, assignee_user_id, due_at, completed_at,
              customer_id, work_order_id, created_at
         from tasks where organization_id = $1
        order by (status in ('todo','in_progress')) desc, due_at asc nulls last, created_at desc`,
      [ctx.organizationId],
    )
  ).rows;
}

const createSchema = z.object({
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(2000).optional(),
  priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
  assigneeUserId: z.string().uuid().optional().or(z.literal("")),
  dueAt: z.string().optional(),
  customerId: z.string().uuid().optional().or(z.literal("")),
  workOrderId: z.string().uuid().optional().or(z.literal("")),
});

export async function createTask(ctx: ActorContext, input: unknown): Promise<Result<Task>> {
  if (!can(ctx.role, "create")) {
    return err(new DomainError("forbidden", "Sem permissão para criar tarefas."));
  }
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) {
    return err(new DomainError("validation", "Dados inválidos.", { issues: parsed.error.flatten() }));
  }
  const d = parsed.data;
  return ctx.db.transaction(async (tx) => {
    const row = (
      await tx.query<Task>(
        `insert into tasks
           (organization_id, title, description, status, priority, assignee_user_id, due_at,
            customer_id, work_order_id, created_by_user_id)
         values ($1,$2,$3,'todo',$4,$5,$6::timestamptz,$7,$8,$9)
         returning id, title, description, status, priority, assignee_user_id, due_at, completed_at,
                   customer_id, work_order_id, created_at`,
        [
          ctx.organizationId, d.title, d.description ?? null, d.priority, d.assigneeUserId || null,
          d.dueAt || null, d.customerId || null, d.workOrderId || null, ctx.userId,
        ],
      )
    ).rows[0]!;
    await appendAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "task",
      entityId: row.id,
      action: "created",
      summary: `Tarefa "${row.title}" criada.`,
    });
    return ok(row);
  });
}

const VALID_TRANSITIONS: Record<Task["status"], Task["status"][]> = {
  todo: ["in_progress", "done", "cancelled"],
  in_progress: ["todo", "done", "cancelled"],
  done: ["in_progress"],
  cancelled: ["todo"],
};

export async function changeTaskStatus(
  ctx: ActorContext,
  taskId: string,
  next: Task["status"],
): Promise<Result<Task>> {
  if (!can(ctx.role, "update")) {
    return err(new DomainError("forbidden", "Sem permissão para alterar tarefas."));
  }
  return ctx.db.transaction(async (tx) => {
    const current = (
      await tx.query<Task>(
        `select id, title, description, status, priority, assignee_user_id, due_at, completed_at,
                customer_id, work_order_id, created_at
           from tasks where id = $1 and organization_id = $2 for update`,
        [taskId, ctx.organizationId],
      )
    ).rows[0];
    if (!current) return err(new DomainError("not_found", "Tarefa não encontrada."));
    if (current.status === next) return ok(current);
    if (!VALID_TRANSITIONS[current.status].includes(next)) {
      return err(
        new DomainError("invalid_state", `Transição inválida: ${current.status} → ${next}.`),
      );
    }

    const updated = (
      await tx.query<Task>(
        `update tasks
            set status = $3,
                completed_at = case when $3 = 'done' then now() else null end
          where id = $1 and organization_id = $2
          returning id, title, description, status, priority, assignee_user_id, due_at, completed_at,
                    customer_id, work_order_id, created_at`,
        [taskId, ctx.organizationId, next],
      )
    ).rows[0]!;
    await appendAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "task",
      entityId: taskId,
      action: "status_changed",
      summary: `Tarefa "${updated.title}": ${current.status} → ${next}.`,
    });
    return ok(updated);
  });
}
