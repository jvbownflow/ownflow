// server-only: this module must never be imported by a client component.
import type { ActorContext } from "@/core/context";

export interface DashboardSummary {
  openOpportunities: number;
  pipelineValue: string;
  quotesAwaiting: number;
  approvedQuotes30d: number;
  openWorkOrders: number;
  tasksOpen: number;
  tasksOverdue: number;
  receivablesPending: string;
  receivablesReceived30d: string;
}

// All indicators are derived from source-of-truth tables — never stored/decorative.
export async function getDashboardSummary(ctx: ActorContext): Promise<DashboardSummary> {
  const org = ctx.organizationId;
  const q = <T>(sql: string, params: unknown[] = []) =>
    ctx.db.query<T>(sql, [org, ...params] as never[]);

  const [opp, quotes, wo, tasks, fin] = await Promise.all([
    q<{ count: string; value: string }>(
      "select count(*)::text as count, coalesce(sum(estimated_value),0)::text as value from opportunities where organization_id = $1 and status = 'open'",
    ),
    q<{ awaiting: string; approved: string }>(
      `select
         count(*) filter (where status in ('draft','sent'))::text as awaiting,
         count(*) filter (where status = 'approved' and decided_at > now() - interval '30 days')::text as approved
       from quotes where organization_id = $1`,
    ),
    q<{ count: string }>(
      "select count(*)::text as count from work_orders where organization_id = $1 and status in ('open','in_progress','blocked')",
    ),
    q<{ open: string; overdue: string }>(
      `select
         count(*) filter (where status in ('todo','in_progress'))::text as open,
         count(*) filter (where status in ('todo','in_progress') and due_at < now())::text as overdue
       from tasks where organization_id = $1`,
    ),
    q<{ pending: string; received: string }>(
      `select
         coalesce(sum(amount - paid_amount) filter (where direction = 'inflow' and status in ('pending','partially_paid','overdue')),0)::text as pending,
         coalesce(sum(paid_amount) filter (where direction = 'inflow' and updated_at > now() - interval '30 days'),0)::text as received
       from finance_entries where organization_id = $1`,
    ),
  ]);

  return {
    openOpportunities: Number(opp.rows[0]?.count ?? 0),
    pipelineValue: opp.rows[0]?.value ?? "0",
    quotesAwaiting: Number(quotes.rows[0]?.awaiting ?? 0),
    approvedQuotes30d: Number(quotes.rows[0]?.approved ?? 0),
    openWorkOrders: Number(wo.rows[0]?.count ?? 0),
    tasksOpen: Number(tasks.rows[0]?.open ?? 0),
    tasksOverdue: Number(tasks.rows[0]?.overdue ?? 0),
    receivablesPending: fin.rows[0]?.pending ?? "0",
    receivablesReceived30d: fin.rows[0]?.received ?? "0",
  };
}

export interface TimelineItem {
  id: string;
  summary: string;
  action: string;
  entity_type: string;
  actor_kind: string;
  created_at: string;
}

export async function getRecentActivity(ctx: ActorContext, limit = 15): Promise<TimelineItem[]> {
  return (
    await ctx.db.query<TimelineItem>(
      `select id, summary, action, entity_type, actor_kind, created_at
         from audit_events where organization_id = $1
        order by created_at desc limit $2`,
      [ctx.organizationId, limit],
    )
  ).rows;
}
