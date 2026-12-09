export interface SubscriptionResult<T> {
  loading: boolean;
  data?: T;
  error?: unknown;
}

/** Uses the full query when it works, else the basic one; while either is still loading, reports loading. */
export function preferWorking<T>(
  full: SubscriptionResult<T> | undefined,
  basic: SubscriptionResult<T> | undefined,
): SubscriptionResult<T> | undefined {
  if (full && !full.error && full.data) return full;
  if (basic && !basic.error && basic.data) return basic;
  if (full?.loading || basic?.loading) return { loading: true };
  return full?.error ? { loading: false, error: full.error } : (full ?? basic);
}

/** GraphQL validation messages name fields, not user data, so they are safe to log. */
export function errorMessage(error: unknown): string {
  if (!error) return '';
  const message = (error as { message?: unknown }).message;
  return typeof message === 'string' ? message.slice(0, 300) : 'unknown error';
}
