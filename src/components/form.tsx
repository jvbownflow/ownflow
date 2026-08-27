"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

export interface FormActionState {
  error?: string;
  ok?: boolean;
  fieldErrors?: Record<string, string[]>;
}

export const emptyFormState: FormActionState = {};

const fieldBase =
  "w-full rounded-sm border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-ink " +
  "outline-none focus:border-brand focus:ring-1 focus:ring-brand disabled:opacity-60";

export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string[];
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={htmlFor} className="text-xs font-medium text-ink-muted">
        {label}
      </label>
      {children}
      {hint && !error ? <span className="text-xs text-ink-subtle">{hint}</span> : null}
      {error?.length ? <span className="text-xs text-critical">{error[0]}</span> : null}
    </div>
  );
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${fieldBase} ${props.className ?? ""}`} />;
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`${fieldBase} min-h-[72px] ${props.className ?? ""}`} />;
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`${fieldBase} ${props.className ?? ""}`} />;
}

export function SubmitButton({
  children,
  pendingLabel,
  variant = "primary",
}: {
  children: ReactNode;
  pendingLabel?: string;
  variant?: "primary" | "secondary";
}) {
  const { pending } = useFormStatus();
  const cls =
    variant === "primary"
      ? "bg-brand text-white hover:bg-brand-ink"
      : "border border-border-strong text-ink hover:bg-surface-muted";
  return (
    <button
      type="submit"
      disabled={pending}
      className={`rounded-sm px-3 py-1.5 text-sm font-medium disabled:opacity-60 ${cls}`}
    >
      {pending ? (pendingLabel ?? "Salvando…") : children}
    </button>
  );
}

export function FormError({ state }: { state: FormActionState }) {
  if (!state.error) return null;
  return (
    <div className="rounded-sm border border-critical/30 bg-critical/10 px-3 py-2 text-sm text-critical">
      {state.error}
    </div>
  );
}
