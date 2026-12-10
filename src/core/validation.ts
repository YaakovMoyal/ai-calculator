/**
 * Decimal number validation.
 *
 * This module is the single source of truth for "what is a valid operand".
 * It is used by the UI (while typing / pasting), by the calculator core and by
 * the API layer, so every entry point enforces exactly the same rules.
 *
 * Accepted grammar (after trimming surrounding whitespace):
 *   [+|-] ( 0 | [1-9][0-9]* ) [ . [0-9]* ]      e.g. 5, -5, +5, 3.14, 5.
 *   [+|-] . [0-9]+                               e.g. .5, -.5
 *
 * Rejected on purpose: scientific notation (1e5), comma separators (3,14 / 1,000),
 * leading zeros (007), hex/binary literals, Infinity/NaN, non-ASCII digits and
 * the unicode minus sign. Input must be a string: numbers are rejected so
 * callers can never smuggle in values that already lost precision.
 */

/** Maximum number of digits in an operand (JS doubles are exact to ~15 significant digits). */
export const MAX_DIGITS = 15;

export type ValidationErrorCode = 'NOT_A_STRING' | 'EMPTY' | 'INVALID_FORMAT' | 'TOO_MANY_DIGITS';

export type ParseResult =
  | { ok: true; value: number; normalized: string }
  | { ok: false; code: ValidationErrorCode; message: string };

const DECIMAL_PATTERN = /^[+-]?(?:(?:0|[1-9]\d*)(?:\.\d*)?|\.\d+)$/;

const MESSAGES: Record<ValidationErrorCode, string> = {
  NOT_A_STRING: 'Input must be text.',
  EMPTY: 'Please enter a number.',
  INVALID_FORMAT: 'Not a valid decimal number.',
  TOO_MANY_DIGITS: `Numbers are limited to ${MAX_DIGITS} digits.`,
};

function fail(code: ValidationErrorCode): ParseResult {
  return { ok: false, code, message: MESSAGES[code] };
}

/** Counts the ASCII digits in a string. */
export function countDigits(text: string): number {
  let count = 0;
  for (const ch of text) if (ch >= '0' && ch <= '9') count++;
  return count;
}

/**
 * Canonical form: no "+" sign, a leading "0" before a bare fraction (".5" -> "0.5"),
 * no dangling point ("5." -> "5"), and no sign on zero ("-0.0" -> "0.0").
 */
function normalize(text: string, value: number): string {
  let sign = '';
  let body = text;
  if (body.startsWith('+') || body.startsWith('-')) {
    sign = body.startsWith('-') && value !== 0 ? '-' : '';
    body = body.slice(1);
  }
  if (body.startsWith('.')) body = `0${body}`;
  if (body.endsWith('.')) body = body.slice(0, -1);
  return sign + body;
}

export function parseDecimal(input: unknown): ParseResult {
  if (typeof input !== 'string') return fail('NOT_A_STRING');

  const text = input.trim();
  if (text === '') return fail('EMPTY');
  if (!DECIMAL_PATTERN.test(text)) return fail('INVALID_FORMAT');

  const parsed = Number(text);
  // The pattern guarantees a finite number; this is a defensive second check.
  if (!Number.isFinite(parsed)) return fail('INVALID_FORMAT');

  const value = parsed === 0 ? 0 : parsed; // collapse -0 into 0
  const normalized = normalize(text, value);
  if (countDigits(normalized) > MAX_DIGITS) return fail('TOO_MANY_DIGITS');

  return { ok: true, value, normalized };
}

export function isValidDecimal(input: unknown): boolean {
  return parseDecimal(input).ok;
}
