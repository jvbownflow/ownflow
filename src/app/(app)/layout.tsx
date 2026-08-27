import Link from "next/link";
import { getActorContext } from "@/core/session";

const NAV = [
  { href: "/dashboard", label: "Painel" },
  { href: "/customers", label: "Clientes" },
  { href: "/opportunities", label: "Comercial" },
  { href: "/quotes", label: "Orçamentos" },
  { href: "/work-orders", label: "Serviços" },
  { href: "/tasks", label: "Tarefas" },
  { href: "/agenda", label: "Agenda" },
  { href: "/finance", label: "Financeiro" },
  { href: "/conversations", label: "Conversas" },
  { href: "/automations", label: "Automações" },
  { href: "/users", label: "Usuários" },
] as const;

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getActorContext();
  const me = (
    await ctx.db.query<{ full_name: string; name: string }>(
      `select u.full_name, o.name
         from users u, organizations o
        where u.id = $1 and o.id = $2`,
      [ctx.userId, ctx.organizationId],
    )
  ).rows[0];

  return (
    <div className="grid min-h-screen grid-cols-[220px_1fr]">
      <aside className="border-r border-border bg-surface flex flex-col">
        <div className="px-4 py-4 border-b border-border">
          <div className="font-semibold text-ink">OwnFlow</div>
          <div className="text-xs text-ink-subtle mt-0.5 truncate">{me?.name}</div>
        </div>
        <nav className="flex-1 p-2">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="block rounded-sm px-3 py-1.5 text-sm text-ink-muted hover:bg-surface-muted hover:text-ink"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="px-4 py-3 border-t border-border text-xs text-ink-subtle">
          {me?.full_name} · {ctx.role}
        </div>
      </aside>
      <main className="px-8 py-6 max-w-[1200px] w-full">{children}</main>
    </div>
  );
}
