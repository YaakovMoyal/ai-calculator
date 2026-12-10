import { describe, expect, it } from 'vitest';
import { handleCalculateRequest } from '../../src/core/api';

describe('handleCalculateRequest — success', () => {
  it('returns 200 with the result as string and number', () => {
    expect(handleCalculateRequest({ a: '0.1', operator: '+', b: '0.2' })).toEqual({
      status: 200,
      body: { ok: true, result: '0.3', value: 0.3 },
    });
  });

  it.each([
    ['+', '8'],
    ['-', '4'],
    ['*', '12'],
    ['/', '3'],
  ])('supports operator %j', (operator, result) => {
    expect(handleCalculateRequest({ a: '6', operator, b: '2' }).body).toMatchObject({ ok: true, result });
  });
});

describe('handleCalculateRequest — malformed payload (400)', () => {
  it.each([
    ['null', null],
    ['undefined', undefined],
    ['string', '{"a":"1"}'],
    ['number', 42],
    ['array', ['1', '+', '2']],
  ])('rejects %s payload with INVALID_PAYLOAD', (_label, payload) => {
    expect(handleCalculateRequest(payload)).toMatchObject({
      status: 400,
      body: { ok: false, error: { code: 'INVALID_PAYLOAD' } },
    });
  });

  it.each([
    ['a', { operator: '+', b: '1' }],
    ['operator', { a: '1', b: '1' }],
    ['b', { a: '1', operator: '+' }],
  ])('rejects missing field %j with MISSING_FIELD', (field, payload) => {
    expect(handleCalculateRequest(payload)).toMatchObject({
      status: 400,
      body: { ok: false, error: { code: 'MISSING_FIELD', field } },
    });
  });

  it('rejects unknown fields (strict schema)', () => {
    expect(handleCalculateRequest({ a: '1', operator: '+', b: '2', admin: true })).toMatchObject({
      status: 400,
      body: { ok: false, error: { code: 'UNKNOWN_FIELD' } },
    });
  });

  it('rejects a "__proto__" key from parsed JSON (prototype pollution attempt)', () => {
    const payload: unknown = JSON.parse('{"a":"1","operator":"+","b":"2","__proto__":{"polluted":true}}');
    expect(handleCalculateRequest(payload)).toMatchObject({ status: 400, body: { error: { code: 'UNKNOWN_FIELD' } } });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe('handleCalculateRequest — invalid values (400)', () => {
  it.each([
    [{ a: 1, operator: '+', b: '2' }, 'NOT_A_STRING', 'a'],
    [{ a: '1', operator: '+', b: 2 }, 'NOT_A_STRING', 'b'],
    [{ a: '1e5', operator: '+', b: '2' }, 'INVALID_FORMAT', 'a'],
    [{ a: '1', operator: '+', b: '' }, 'EMPTY', 'b'],
    [{ a: '1', operator: 'x', b: '2' }, 'INVALID_OPERATOR', 'operator'],
    [{ a: '1234567890123456', operator: '+', b: '2' }, 'TOO_MANY_DIGITS', 'a'],
  ])('%j -> %s on field %s', (payload, code, field) => {
    expect(handleCalculateRequest(payload)).toMatchObject({
      status: 400,
      body: { ok: false, error: { code, field } },
    });
  });
});

describe('handleCalculateRequest — unprocessable (422)', () => {
  it('division by zero', () => {
    expect(handleCalculateRequest({ a: '1', operator: '/', b: '0' })).toMatchObject({
      status: 422,
      body: { ok: false, error: { code: 'DIVISION_BY_ZERO' } },
    });
  });

  it('overflow', () => {
    expect(handleCalculateRequest({ a: '999999999999999', operator: '*', b: '10' })).toMatchObject({
      status: 422,
      body: { ok: false, error: { code: 'OVERFLOW' } },
    });
  });
});
