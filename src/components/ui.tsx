import type { ReactNode } from "react";
import Link from "next/link";

export function LinkButton({
  href,
  children,
  variant = "primary",
}: {
  href: string;
  children: ReactNode;
  variant?: "primary" | "secondary";
}) {
  const cls =
    variant === "primary"
      ? "bg-brand text-white hover:bg-brand-ink"
      : "border border-border-strong text-ink hover:bg-surface-muted";
  return (
    <Link
      href={href}
      className={`inline-flex items-center rounded-sm px-3 py-1.5 text-sm font-medium ${cls}`}
    >
      {children}
    </Link>
  );
}

export function PageHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-border pb-4 mb-6">
      <div>
        <h1 className="text-lg font-semibold text-ink">{title}</h1>
        {description ? <p className="text-ink-muted mt-1 text-sm">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`bg-surface border border-border rounded-md ${className}`}>{children}</div>
  );
}

const STATUS_TONE: Record<string, string> = {
  approved: "bg-positive/10 text-positive",
  won: "bg-positive/10 text-positive",
  paid: "bg-positive/10 text-positive",
  rejected: "bg-critical/10 text-critical",
  lost: "bg-critical/10 text-critical",
  overdue: "bg-critical/10 text-critical",
  cancelled: "bg-surface-muted text-ink-subtle",
  draft: "bg-surface-muted text-ink-muted",
  pending: "bg-warning/10 text-warning",
  sent: "bg-brand/10 text-brand",
};

export function StatusBadge({ status }: { status: string }) {
  const tone = STATUS_TONE[status] ?? "bg-surface-muted text-ink-muted";
  return (
    <span className={`inline-flex items-center rounded-sm px-1.5 py-0.5 text-xs font-medium ${tone}`}>
      {status}
    </span>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="text-center py-12 px-4">
      <p className="text-ink font-medium">{title}</p>
      {hint ? <p className="text-ink-muted text-sm mt-1">{hint}</p> : null}
    </div>
  );
}

export function formatBRL(value: string | number): string {
  const n = typeof value === "number" ? value : Number(value);
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    Number.isFinite(n) ? n : 0,
  );
}

export function formatDate(value: string | null): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium" }).format(new Date(value));
}
