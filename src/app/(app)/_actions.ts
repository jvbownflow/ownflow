import type { DomainError } from "@/core/result";
import type { FormActionState } from "@/components/form";

/** Maps a failed domain Result error into a form state for the UI. */
export function toFormError(error: DomainError): FormActionState {
  const issues = (error.details?.issues as { fieldErrors?: Record<string, string[]> } | undefined)?.fieldErrors;
  return { error: error.message, fieldErrors: issues };
}
