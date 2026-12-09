/**
 * The course's way to return an expected failure: as a value, not an exception.
 * Model output that doesn't parse, a tool that isn't defined, a message that fails
 * validation: those are all normal, so they come back as `{ ok: false, error }`.
 * Throw only for bugs.
 */
export type Result<T, E = AppError> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

/** A failure the app expects and can show to a person. */
export interface AppError {
  readonly code: string;
  readonly message: string;
}

/** Wraps a value as a success. */
export const ok = <T>(value: T): Result<T, never> => ({ ok: true, value });

/** Wraps an error as a failure. */
export const err = <E = AppError>(error: E): Result<never, E> => ({ ok: false, error });
