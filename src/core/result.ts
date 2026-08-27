// Explicit result type for domain operations — errors are values, not thrown control flow.

export type Ok<T> = { ok: true; value: T };
export type Err<E = DomainError> = { ok: false; error: E };
export type Result<T, E = DomainError> = Ok<T> | Err<E>;

export function ok<T>(value: T): Ok<T> {
  return { ok: true, value };
}

export function err<E = DomainError>(error: E): Err<E> {
  return { ok: false, error };
}

export type DomainErrorCode =
  | "not_found"
  | "forbidden"
  | "validation"
  | "conflict"
  | "invalid_state";

export class DomainError extends Error {
  constructor(
    readonly code: DomainErrorCode,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "DomainError";
  }
}
