/**
 * Error type for the data-access layer. UI code catches ApiError (or any Error with a
 * message) and never has to know which backend produced it. The message is preserved
 * exactly, so toasts show the same text as before.
 */
export class ApiError extends Error {
  readonly code?: string;
  readonly status?: number;
  readonly cause?: unknown;
  /** Per-field validation messages (HTTP 422 from the Laravel backend). */
  readonly fieldErrors?: Record<string, string[]>;
  constructor(message: string, opts: { code?: string; status?: number; cause?: unknown; fieldErrors?: Record<string, string[]> } = {}) {
    super(message);
    this.name = "ApiError";
    this.code = opts.code;
    this.status = opts.status;
    this.cause = opts.cause;
    this.fieldErrors = opts.fieldErrors;
  }
}

interface BackendError { message?: string; code?: string; status?: number }

/** Normalise anything thrown by a backend client into an ApiError. */
export function toApiError(err: unknown, fallback = "Something went wrong"): ApiError {
  if (err instanceof ApiError) return err;
  const e = (err ?? {}) as BackendError;
  return new ApiError(e.message || fallback, { code: e.code, status: e.status, cause: err });
}

/** Throw if the backend reported an error; otherwise return the data. */
export function unwrap<T>(res: { data: T; error: unknown | null }): T {
  if (res.error) throw toApiError(res.error);
  return res.data;
}
