// C0/C1 control characters and bidi override/isolate characters (used to spoof text direction).
// eslint-disable-next-line no-control-regex
const UNSAFE = /[\u0000-\u001F\u007F-\u009F‎‏‪-‮⁦-⁩]/g;

/** Plain, single-line text of at most `max` characters. Non-strings become ''. */
export function cleanText(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  const text = value.replace(UNSAFE, ' ').replace(/\s+/g, ' ').trim();
  return Array.from(text).slice(0, max).join('');
}

/** Non-negative integer within [0, max]; anything else is null. */
export function cleanCount(value: unknown, max: number): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > max) return null;
  return value;
}

/** Ids from BBB (pollId, userId): short, no whitespace or control characters. */
export function cleanId(value: unknown, max: number): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > max) return '';
  return /^[^\s\u0000-\u001F\u007F]+$/.test(value) ? value : '';
}
