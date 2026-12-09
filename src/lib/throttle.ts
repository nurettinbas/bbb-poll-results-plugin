export interface Clock {
  now: () => number;
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
}

export const realClock: Clock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
};

export interface Throttle<T> {
  /** Offer the latest value; it is sent now or at the end of the current interval. */
  push: (value: T) => void;
  /** Drop a pending value without sending it. */
  cancel: () => void;
}

/**
 * Leading + trailing throttle: the first value goes out at once, later values inside the interval
 * collapse into one send at its end, so the last value is never lost.
 */
export function createThrottle<T>(
  send: (value: T) => void,
  intervalFor: (value: T) => number,
  clock: Clock = realClock,
): Throttle<T> {
  let lastSent = -Infinity;
  let timer: unknown = null;
  let pending: { value: T } | null = null;

  const fire = () => {
    timer = null;
    if (!pending) return;
    const { value } = pending;
    pending = null;
    lastSent = clock.now();
    send(value);
  };

  return {
    push(value: T) {
      pending = { value };
      if (timer !== null) return;
      const wait = lastSent + intervalFor(value) - clock.now();
      if (wait <= 0) {
        fire();
      } else {
        timer = clock.setTimeout(fire, wait);
      }
    },
    cancel() {
      pending = null;
      if (timer !== null) clock.clearTimeout(timer);
      timer = null;
    },
  };
}
