import { describe, expect, it } from 'vitest';
import { MAX_DIGITS, countDigits, isValidDecimal, parseDecimal } from '../../src/core/validation';

describe('parseDecimal — accepted input', () => {
  it.each([
    // [input, numeric value, normalized string]
    ['0', 0, '0'],
    ['5', 5, '5'],
    ['-5', -5, '-5'],
    ['+5', 5, '5'],
    ['3.14', 3.14, '3.14'],
    ['-3.14', -3.14, '-3.14'],
    ['0.5', 0.5, '0.5'],
    ['-0.5', -0.5, '-0.5'],
    ['.5', 0.5, '0.5'],
    ['-.5', -0.5, '-0.5'],
    ['5.', 5, '5'],
    ['-5.', -5, '-5'],
    ['1.50', 1.5, '1.50'],
    ['123456789012345', 123456789012345, '123456789012345'],
    ['0.00001', 0.00001, '0.00001'],
  ])('parses %j as %d', (input, value, normalized) => {
    const result = parseDecimal(input);
    expect(result).toEqual({ ok: true, value, normalized });
  });

  it('trims surrounding whitespace', () => {
    expect(parseDecimal('  42.5 \t\n')).toEqual({ ok: true, value: 42.5, normalized: '42.5' });
  });

  it.each(['-0', '+0', '-0.0', '-.0'])('normalizes negative/positive zero %j to unsigned 0', (input) => {
    const result = parseDecimal(input);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(Object.is(result.value, -0)).toBe(false);
      expect(result.normalized.startsWith('-')).toBe(false);
      expect(result.normalized.startsWith('+')).toBe(false);
    }
  });
});

describe('parseDecimal — rejected input', () => {
  it.each([
    ['empty string', ''],
    ['only whitespace', '   '],
  ])('rejects %s with EMPTY', (_label, input) => {
    expect(parseDecimal(input)).toMatchObject({ ok: false, code: 'EMPTY' });
  });

  it.each([
    ['letters', 'abc'],
    ['trailing letters', '12abc'],
    ['two decimal points', '1.2.3'],
    ['double minus', '--5'],
    ['plus-minus', '+-5'],
    ['sign only', '-'],
    ['point only', '.'],
    ['sign and point only', '-.'],
    ['scientific notation', '1e5'],
    ['scientific notation (upper)', '1E5'],
    ['comma as decimal separator', '3,14'],
    ['thousands separator', '1,000'],
    ['inner whitespace', '1 000'],
    ['hexadecimal', '0x1A'],
    ['binary', '0b101'],
    ['leading zeros', '007'],
    ['leading zeros with fraction', '00.5'],
    ['Infinity', 'Infinity'],
    ['-Infinity', '-Infinity'],
    ['NaN', 'NaN'],
    ['unicode minus sign', '−5'],
    ['arabic-indic digits', '٥'],
    ['full-width digits', '５'],
    ['expression', '2+3'],
    ['trailing operator', '5-'],
    ['underscore separator', '1_000'],
  ])('rejects %s (%j) with INVALID_FORMAT', (_label, input) => {
    expect(parseDecimal(input)).toMatchObject({ ok: false, code: 'INVALID_FORMAT' });
  });

  it.each([
    ['number', 5],
    ['null', null],
    ['undefined', undefined],
    ['boolean', true],
    ['object', { value: '5' }],
    ['array', ['5']],
    ['NaN number', Number.NaN],
  ])('rejects non-string %s with NOT_A_STRING', (_label, input) => {
    expect(parseDecimal(input)).toMatchObject({ ok: false, code: 'NOT_A_STRING' });
  });

  it(`rejects more than ${MAX_DIGITS} digits with TOO_MANY_DIGITS`, () => {
    expect(parseDecimal('1234567890123456')).toMatchObject({ ok: false, code: 'TOO_MANY_DIGITS' });
    expect(parseDecimal('0.123456789012345')).toMatchObject({ ok: false, code: 'TOO_MANY_DIGITS' });
    expect(parseDecimal('-12345678.12345678')).toMatchObject({ ok: false, code: 'TOO_MANY_DIGITS' });
  });

  it(`accepts exactly ${MAX_DIGITS} digits`, () => {
    expect(parseDecimal('-1234567.12345678').ok).toBe(true);
  });

  it('returns a human-readable message for every rejection', () => {
    for (const input of ['', 'abc', 5, '1234567890123456']) {
      const result = parseDecimal(input);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.message.length).toBeGreaterThan(0);
    }
  });
});

describe('isValidDecimal', () => {
  it('mirrors parseDecimal', () => {
    expect(isValidDecimal('-12.5')).toBe(true);
    expect(isValidDecimal('12..5')).toBe(false);
    expect(isValidDecimal(12.5)).toBe(false);
  });
});

describe('countDigits', () => {
  it.each([
    ['0', 1],
    ['-12.5', 3],
    ['.5', 1],
    ['', 0],
    ['-', 0],
  ])('counts digits in %j as %d', (input, expected) => {
    expect(countDigits(input)).toBe(expected);
  });
});
