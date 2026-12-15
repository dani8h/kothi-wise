/**
 * Errors the service layer raises when a rule is broken.
 *
 * They describe what went wrong in domain terms, not HTTP terms: the API layer
 * maps each kind to a status code, and a page can map them to its own
 * behaviour (a missing group becomes a 404 page, for instance).
 */

export type DomainErrorKind =
  /** It does not exist, or the caller is not allowed to know it exists. */
  | "not_found"
  /** It exists and the caller can see it, but may not do this. */
  | "forbidden"
  /** The request clashes with the current state. */
  | "conflict"
  /** The input breaks a rule. */
  | "invalid"
  /** It existed but can no longer be used, such as an expired invite. */
  | "gone";

export class DomainError extends Error {
  constructor(
    readonly kind: DomainErrorKind,
    message: string,
  ) {
    super(message);
    this.name = "DomainError";
  }
}

export const notFound = (message: string) => new DomainError("not_found", message);
export const forbidden = (message: string) => new DomainError("forbidden", message);
export const conflict = (message: string) => new DomainError("conflict", message);
export const invalid = (message: string) => new DomainError("invalid", message);
export const gone = (message: string) => new DomainError("gone", message);

export function isDomainError(
  error: unknown,
  kind?: DomainErrorKind,
): error is DomainError {
  return error instanceof DomainError && (kind === undefined || error.kind === kind);
}
