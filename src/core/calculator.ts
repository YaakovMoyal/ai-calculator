/**
 * Calculator core: pure functions, no DOM, no I/O.
 *
 * `calculate()` is the trusted boundary: it accepts `unknown` operands and
 * validates everything itself, so it is safe to call from a UI, an API handler
 * or a test with arbitrary input.
 */
import { MAX_DIGITS, parseDecimal, type ValidationErrorCode } from './validation';

export const OPERATORS = ['+', '-', '*', '/'] as const;
export type Operator = (typeof OPERATORS)[number];

/** Results must stay strictly below this magnitude (keeps 15-digit precision). */
export const MAX_RESULT = 1e15;
/** Maximum digits kept after the decimal point in a result. */
export const MAX_FRACTION_DIGITS = 10;

export type CalcErrorCode = ValidationErrorCode | 'INVALID_OPERATOR' | 'DIVISION_BY_ZERO' | 'OVERFLOW';
export type CalcField = 'a' | 'b' | 'operator';

export type CalcResult =
  | { ok: true; value: number; display: string }
  | { ok: false; code: CalcErrorCode; message: string; field?: CalcField };

export function isOperator(value: unknown): value is Operator {
  return typeof value === 'string' && (OPERATORS as readonly string[]).includes(value);
}

function assertFinite(...values: number[]): void {
  for (const v of values) {
    if (!Number.isFinite(v)) throw new RangeError(`Operand must be a finite number, got ${v}`);
  }
}

export function add(a: number, b: number): number {
  assertFinite(a, b);
  return a + b;
}

export function subtract(a: number, b: number): number {
  assertFinite(a, b);
  return a - b;
}

export function multiply(a: number, b: number): number {
  assertFinite(a, b);
  return a * b;
}

export function divide(a: number, b: number): number {
  assertFinite(a, b);
  if (b === 0) throw new RangeError('Division by zero');
  return a / b;
}

const OPERATIONS: Record<Operator, (a: number, b: number) => number> = {
  '+': add,
  '-': subtract,
  '*': multiply,
  '/': divide,
};

/**
 * How many fraction digits a value may keep so the total stays within
 * MAX_DIGITS significant digits (and never more than MAX_FRACTION_DIGITS).
 */
function fractionDigitsFor(value: number): number {
  const abs = Math.abs(value);
  const integerDigits = abs < 1 ? 0 : String(Math.trunc(abs)).length;
  return Math.max(0, Math.min(MAX_FRACTION_DIGITS, MAX_DIGITS - integerDigits));
}

/** Rounds away binary floating point noise (0.1 + 0.2 -> 0.3) and collapses -0. */
function roundResult(value: number): number {
  const rounded = Number(value.toFixed(fractionDigitsFor(value)));
  return rounded === 0 ? 0 : rounded;
}

/**
 * Formats a number in plain decimal notation (never exponent notation), so a
 * displayed result is always a valid operand for the next calculation.
 */
export function formatResult(value: number): string {
  let text = value.toFixed(fractionDigitsFor(value));
  if (text.includes('.')) text = text.replace(/\.?0+$/, '');
  return Number(text) === 0 ? '0' : text;
}

function error(code: CalcErrorCode, message: string, field?: CalcField): CalcResult {
  return field ? { ok: false, code, message, field } : { ok: false, code, message };
}

export function calculate(a: unknown, operator: unknown, b: unknown): CalcResult {
  const left = parseDecimal(a);
  if (!left.ok) return error(left.code, left.message, 'a');

  if (!isOperator(operator)) {
    return error('INVALID_OPERATOR', `Operator must be one of ${OPERATORS.join(' ')}.`, 'operator');
  }

  const right = parseDecimal(b);
  if (!right.ok) return error(right.code, right.message, 'b');

  if (operator === '/' && right.value === 0) {
    return error('DIVISION_BY_ZERO', 'Cannot divide by zero.');
  }

  const raw = OPERATIONS[operator](left.value, right.value);
  if (!Number.isFinite(raw) || Math.abs(raw) >= MAX_RESULT) {
    return error('OVERFLOW', 'Result is too large.');
  }

  const value = roundResult(raw);
  if (Math.abs(value) >= MAX_RESULT) return error('OVERFLOW', 'Result is too large.');

  return { ok: true, value, display: formatResult(value) };
}
