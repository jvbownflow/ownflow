import { getActorContext } from "@/core/session";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";

export const dynamic = "force-dynamic";

interface AgendaItem {
  id: string;
  kind: "task" | "event";
  title: string;
  at: string;
  status: string;
  context: string | null;
}

export default async function AgendaPage() {
  const ctx = await getActorContext();

  // The Agenda is a unified view over dated tasks + calendar events — not a
  // separate scheduling system.
  const [tasks, events] = await Promise.all([
    ctx.db.query<{ id: string; title: string; due_at: string; status: string; customer_name: string | null }>(
      `select t.id, t.title, t.due_at, t.status, c.name as customer_name
         from tasks t left join customers c on c.id = t.customer_id
        where t.organization_id = $1 and t.due_at is not null and t.status in ('todo','in_progress')
        order by t.due_at asc`,
      [ctx.organizationId],
    ),
    ctx.db.query<{ id: string; title: string; starts_at: string; customer_name: string | null }>(
      `select e.id, e.title, e.starts_at, c.name as customer_name
         from calendar_events e left join customers c on c.id = e.customer_id
        where e.organization_id = $1 and e.starts_at >= now() - interval '1 day'
        order by e.starts_at asc`,
      [ctx.organizationId],
    ),
  ]);

  const items: AgendaItem[] = [
    ...tasks.rows.map((t): AgendaItem => ({ id: t.id, kind: "task", title: t.title, at: t.due_at, status: t.status, context: t.customer_name })),
    ...events.rows.map((e): AgendaItem => ({ id: e.id, kind: "event", title: e.title, at: e.starts_at, status: "event", context: e.customer_name })),
  ].sort((a, b) => +new Date(a.at) - +new Date(b.at));

  const fmt = new Intl.DateTimeFormat("pt-BR", { dateStyle: "full", timeStyle: "short" });
  const grouped = new Map<string, AgendaItem[]>();
  for (const it of items) {
    const day = new Intl.DateTimeFormat("pt-BR", { dateStyle: "full" }).format(new Date(it.at));
    (grouped.get(day) ?? grouped.set(day, []).get(day)!).push(it);
  }

  return (
    <>
      <PageHeader title="Agenda" description="Compromissos e tarefas com data." />
      {items.length === 0 ? (
        <Card><EmptyState title="Nada agendado" /></Card>
      ) : (
        <div className="space-y-6">
          {[...grouped.entries()].map(([day, dayItems]) => (
            <div key={day}>
              <h2 className="text-sm font-semibold text-ink mb-2 capitalize">{day}</h2>
              <Card>
                <ul className="divide-y divide-border">
                  {dayItems.map((it) => (
                    <li key={`${it.kind}-${it.id}`} className="px-4 py-2.5 flex items-center justify-between gap-3 text-sm">
                      <span className="text-ink">
                        {it.kind === "task" ? "☑ " : "📅 "}{it.title}
                        {it.context ? <span className="text-ink-subtle"> · {it.context}</span> : null}
                      </span>
                      <span className="flex items-center gap-3">
                        <span className="text-ink-subtle text-xs">{fmt.format(new Date(it.at))}</span>
                        <StatusBadge status={it.status} />
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
