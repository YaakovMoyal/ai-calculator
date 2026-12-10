import { describe, expect, it } from 'vitest';
import {
  MAX_RESULT,
  OPERATORS,
  add,
  calculate,
  divide,
  formatResult,
  isOperator,
  multiply,
  subtract,
} from '../../src/core/calculator';

describe('arithmetic primitives', () => {
  it('add', () => {
    expect(add(2, 3)).toBe(5);
    expect(add(-2, 3)).toBe(1);
    expect(add(-2, -3)).toBe(-5);
    expect(add(2.5, 0.25)).toBe(2.75);
  });

  it('subtract', () => {
    expect(subtract(5, 3)).toBe(2);
    expect(subtract(3, 5)).toBe(-2);
    expect(subtract(-3, -5)).toBe(2);
    expect(subtract(0.75, 0.5)).toBe(0.25);
  });

  it('multiply', () => {
    expect(multiply(4, 3)).toBe(12);
    expect(multiply(-4, 3)).toBe(-12);
    expect(multiply(-4, -3)).toBe(12);
    expect(multiply(2.5, 4)).toBe(10);
    expect(multiply(7, 0)).toBe(0);
  });

  it('divide', () => {
    expect(divide(12, 3)).toBe(4);
    expect(divide(-12, 3)).toBe(-4);
    expect(divide(1, 4)).toBe(0.25);
    expect(divide(0, 5)).toBe(0);
  });

  it('divide throws on division by zero (defense in depth)', () => {
    expect(() => divide(1, 0)).toThrow(RangeError);
    expect(() => divide(1, -0)).toThrow(RangeError);
  });

  it.each([
    ['add', add],
    ['subtract', subtract],
    ['multiply', multiply],
    ['divide', divide],
  ])('%s rejects non-finite operands', (_name, fn) => {
    expect(() => fn(Number.NaN, 1)).toThrow(RangeError);
    expect(() => fn(1, Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});

describe('isOperator', () => {
  it.each(OPERATORS)('accepts %j', (op) => {
    expect(isOperator(op)).toBe(true);
  });

  it.each(['x', '×', '÷', '−', '%', '^', '', ' +', null, 1, {}])('rejects %j', (op) => {
    expect(isOperator(op)).toBe(false);
  });
});

describe('calculate — happy path', () => {
  it.each([
    ['2', '+', '3', 5, '5'],
    ['10', '-', '4', 6, '6'],
    ['6', '*', '7', 42, '42'],
    ['20', '/', '4', 5, '5'],
    ['-2.5', '+', '1', -1.5, '-1.5'],
    ['-3', '*', '-3', 9, '9'],
    ['7', '/', '-2', -3.5, '-3.5'],
    ['.5', '+', '5.', 5.5, '5.5'],
    ['0', '-', '0', 0, '0'],
  ])('%s %s %s = %s', (a, op, b, value, display) => {
    expect(calculate(a, op, b)).toEqual({ ok: true, value, display });
  });
});

describe('calculate — floating point precision', () => {
  it('0.1 + 0.2 = 0.3 (no binary floating point noise)', () => {
    expect(calculate('0.1', '+', '0.2')).toEqual({ ok: true, value: 0.3, display: '0.3' });
  });

  it('0.3 - 0.1 = 0.2', () => {
    expect(calculate('0.3', '-', '0.1')).toMatchObject({ ok: true, display: '0.2' });
  });

  it('1.1 * 3 = 3.3', () => {
    expect(calculate('1.1', '*', '3')).toMatchObject({ ok: true, display: '3.3' });
  });

  it('rounds repeating decimals to 10 fraction digits', () => {
    expect(calculate('1', '/', '3')).toMatchObject({ ok: true, display: '0.3333333333' });
    expect(calculate('2', '/', '3')).toMatchObject({ ok: true, display: '0.6666666667' });
  });

  it('keeps at most 15 significant digits for large results', () => {
    const result = calculate('123456789012', '/', '7');
    expect(result).toMatchObject({ ok: true, display: '17636684144.5714' });
  });

  it('never returns negative zero', () => {
    const result = calculate('-0.00000000001', '*', '1');
    expect(result).toEqual({ ok: true, value: 0, display: '0' });
    if (result.ok) expect(Object.is(result.value, -0)).toBe(false);
  });

  it('result display is always a valid operand for the next calculation (chaining)', () => {
    const samples: [string, string, string][] = [
      ['1', '/', '3'],
      ['999999999999999', '/', '7'],
      ['0.0000001', '/', '3'],
      ['-123456.789', '*', '1000'],
    ];
    for (const [a, op, b] of samples) {
      const first = calculate(a, op, b);
      expect(first.ok).toBe(true);
      if (first.ok) {
        expect(calculate(first.display, '+', '0')).toMatchObject({ ok: true });
      }
    }
  });
});

describe('calculate — errors', () => {
  it('division by zero', () => {
    expect(calculate('5', '/', '0')).toMatchObject({ ok: false, code: 'DIVISION_BY_ZERO' });
    expect(calculate('5', '/', '-0')).toMatchObject({ ok: false, code: 'DIVISION_BY_ZERO' });
    expect(calculate('0', '/', '0.0')).toMatchObject({ ok: false, code: 'DIVISION_BY_ZERO' });
  });

  it(`overflow when |result| >= ${MAX_RESULT}`, () => {
    expect(calculate('999999999999999', '+', '1')).toMatchObject({ ok: false, code: 'OVERFLOW' });
    expect(calculate('99999999', '*', '99999999')).toMatchObject({ ok: false, code: 'OVERFLOW' });
    expect(calculate('-999999999999999', '-', '1')).toMatchObject({ ok: false, code: 'OVERFLOW' });
  });

  it('invalid operator', () => {
    expect(calculate('1', '%', '2')).toMatchObject({ ok: false, code: 'INVALID_OPERATOR', field: 'operator' });
    expect(calculate('1', undefined, '2')).toMatchObject({ ok: false, code: 'INVALID_OPERATOR' });
  });

  it('reports which operand is invalid', () => {
    expect(calculate('abc', '+', '2')).toMatchObject({ ok: false, code: 'INVALID_FORMAT', field: 'a' });
    expect(calculate('1', '+', '')).toMatchObject({ ok: false, code: 'EMPTY', field: 'b' });
    expect(calculate(1, '+', '2')).toMatchObject({ ok: false, code: 'NOT_A_STRING', field: 'a' });
  });

  it('every error carries a human-readable message', () => {
    const result = calculate('5', '/', '0');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toMatch(/zero/i);
  });
});

describe('formatResult', () => {
  it.each([
    [0, '0'],
    [-0, '0'],
    [5, '5'],
    [-5.5, '-5.5'],
    [0.0000001, '0.0000001'],
    [1e-11, '0'],
    [123456789012345, '123456789012345'],
  ])('formats %d as %j (plain notation, no exponent)', (value, expected) => {
    expect(formatResult(value)).toBe(expected);
  });
});
