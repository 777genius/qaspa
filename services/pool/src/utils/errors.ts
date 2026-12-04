/**
 * Error handling utilities
 *
 * Provides consistent error message extraction across the codebase.
 */

/**
 * Extract error message from unknown error type.
 *
 * Use this instead of inline `error instanceof Error ? error.message : String(error)`
 *
 * @param error - Unknown error (from catch block)
 * @returns Error message string
 */
export function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}
