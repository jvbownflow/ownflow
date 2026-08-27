import { getActorContext } from "@/core/session";
import { can } from "@/core/context";
import { Card, EmptyState, LinkButton, PageHeader, StatusBadge, formatDate } from "@/components/ui";
import { TaskStatusControl } from "./task-status-control";

type TaskStatus = "todo" | "in_progress" | "done" | "cancelled";

export const dynamic = "force-dynamic";

export default async function TasksPage() {
  const ctx = await getActorContext();
  const canUpdate = can(ctx.role, "update");
  const rows = (
    await ctx.db.query<{
      id: string; title: string; status: TaskStatus; priority: string; due_at: string | null;
      assignee: string | null; customer_name: string | null; work_order_number: string | null;
    }>(
      `select t.id, t.title, t.status, t.priority, t.due_at,
              u.full_name as assignee, c.name as customer_name, w.number as work_order_number
         from tasks t
         left join users u on u.id = t.assignee_user_id
         left join customers c on c.id = t.customer_id
         left join work_orders w on w.id = t.work_order_id
        where t.organization_id = $1
        order by (t.status in ('todo','in_progress')) desc, t.due_at asc nulls last`,
      [ctx.organizationId],
    )
  ).rows;

  return (
    <>
      <PageHeader
        title="Tarefas"
        description="Vinculadas a clientes, orçamentos e serviços."
        action={can(ctx.role, "create") ? <LinkButton href="/tasks/new">Nova tarefa</LinkButton> : undefined}
      />
      <Card>
        {rows.length === 0 ? <EmptyState title="Nenhuma tarefa" /> : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-ink-muted border-b border-border">
                <th className="px-4 py-2 font-medium">Tarefa</th>
                <th className="px-4 py-2 font-medium">Prioridade</th>
                <th className="px-4 py-2 font-medium">Responsável</th>
                <th className="px-4 py-2 font-medium">Vínculo</th>
                <th className="px-4 py-2 font-medium">Prazo</th>
                <th className="px-4 py-2 font-medium">Status</th>
                {canUpdate ? <th className="px-4 py-2 font-medium">Ações</th> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => {
                const overdue = t.due_at && new Date(t.due_at) < new Date() && ["todo", "in_progress"].includes(t.status);
                return (
                  <tr key={t.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-2 text-ink">{t.title}</td>
                    <td className="px-4 py-2"><StatusBadge status={t.priority} /></td>
                    <td className="px-4 py-2 text-ink-muted">{t.assignee ?? "—"}</td>
                    <td className="px-4 py-2 text-ink-muted">{t.work_order_number ?? t.customer_name ?? "—"}</td>
                    <td className={`px-4 py-2 ${overdue ? "text-critical" : "text-ink-muted"}`}>{formatDate(t.due_at)}</td>
                    <td className="px-4 py-2"><StatusBadge status={t.status} /></td>
                    {canUpdate ? (
                      <td className="px-4 py-2">
                        <TaskStatusControl taskId={t.id} status={t.status} />
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
