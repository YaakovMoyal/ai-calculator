/**
 * Framework-agnostic API handler for "calculate" requests.
 *
 * Takes an already-parsed JSON payload of unknown shape and returns an HTTP
 * status plus a JSON body. It owns all request-level validation (shape, strict
 * field set) and delegates operand/operator validation to the calculator core.
 * Any HTTP framework (node:http, Express, Fastify, a serverless function) can
 * wrap it without re-implementing validation.
 */
import { calculate, type CalcErrorCode, type CalcField } from './calculator';

export type ApiErrorCode = CalcErrorCode | 'INVALID_PAYLOAD' | 'MISSING_FIELD' | 'UNKNOWN_FIELD';

export interface ApiError {
  code: ApiErrorCode;
  message: string;
  field?: string;
}

export type ApiBody = { ok: true; result: string; value: number } | { ok: false; error: ApiError };

export interface ApiResponse {
  status: number;
  body: ApiBody;
}

const FIELDS: readonly CalcField[] = ['a', 'operator', 'b'];

/** Errors where the request was well-formed but cannot be computed. */
const UNPROCESSABLE: ReadonlySet<ApiErrorCode> = new Set(['DIVISION_BY_ZERO', 'OVERFLOW']);

function failure(code: ApiErrorCode, message: string, field?: string): ApiResponse {
  const error: ApiError = field === undefined ? { code, message } : { code, message, field };
  return { status: UNPROCESSABLE.has(code) ? 422 : 400, body: { ok: false, error } };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function handleCalculateRequest(payload: unknown): ApiResponse {
  if (!isPlainObject(payload)) {
    return failure('INVALID_PAYLOAD', 'Body must be a JSON object: { "a": string, "operator": string, "b": string }.');
  }

  // Object.keys() also lists an own "__proto__" key created by JSON.parse.
  const unknownKey = Object.keys(payload).find((key) => !(FIELDS as readonly string[]).includes(key));
  if (unknownKey !== undefined) {
    return failure('UNKNOWN_FIELD', `Unknown field "${unknownKey}".`, unknownKey);
  }

  for (const field of FIELDS) {
    if (!Object.hasOwn(payload, field)) return failure('MISSING_FIELD', `Missing field "${field}".`, field);
  }

  const result = calculate(payload.a, payload.operator, payload.b);
  if (!result.ok) return failure(result.code, result.message, result.field);

  return { status: 200, body: { ok: true, result: result.display, value: result.value } };
}
