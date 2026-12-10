import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MAX_BODY_BYTES, createCalculatorServer } from '../../server/index';

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  server = createCalculatorServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
});

function post(body: string, contentType = 'application/json') {
  return fetch(`${baseUrl}/api/calculate`, {
    method: 'POST',
    headers: { 'content-type': contentType },
    body,
  });
}

describe('HTTP server', () => {
  it('GET /api/health -> 200', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it('POST /api/calculate -> 200 with result', async () => {
    const res = await post(JSON.stringify({ a: '12.5', operator: '*', b: '-2' }));
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/application\/json/);
    expect(await res.json()).toEqual({ ok: true, result: '-25', value: -25 });
  });

  it('accepts a content type with charset', async () => {
    const res = await post(JSON.stringify({ a: '1', operator: '+', b: '1' }), 'application/json; charset=utf-8');
    expect(res.status).toBe(200);
  });

  it('sets defensive headers', async () => {
    const res = await post(JSON.stringify({ a: '1', operator: '+', b: '1' }));
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('validation error -> 400', async () => {
    const res = await post(JSON.stringify({ a: 'abc', operator: '+', b: '1' }));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ ok: false, error: { code: 'INVALID_FORMAT', field: 'a' } });
  });

  it('division by zero -> 422', async () => {
    const res = await post(JSON.stringify({ a: '1', operator: '/', b: '0' }));
    expect(res.status).toBe(422);
  });

  it('malformed JSON -> 400 INVALID_JSON', async () => {
    const res = await post('{"a": "1",');
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ ok: false, error: { code: 'INVALID_JSON' } });
  });

  it('wrong content type -> 415', async () => {
    const res = await post('a=1&operator=%2B&b=2', 'application/x-www-form-urlencoded');
    expect(res.status).toBe(415);
  });

  it(`body larger than ${MAX_BODY_BYTES} bytes -> 413`, async () => {
    const res = await post(JSON.stringify({ a: '1'.repeat(MAX_BODY_BYTES), operator: '+', b: '1' }));
    expect(res.status).toBe(413);
  });

  it('a huge body (> 64 KiB) is not drained: the connection is dropped', async () => {
    await expect(post('x'.repeat(200 * 1024))).rejects.toThrow();
    // The server stays healthy afterwards.
    expect((await fetch(`${baseUrl}/api/health`)).status).toBe(200);
  });

  it('wrong method -> 405 with Allow header', async () => {
    const res = await fetch(`${baseUrl}/api/calculate`);
    expect(res.status).toBe(405);
    expect(res.headers.get('allow')).toBe('POST');
  });

  it('unknown route -> 404', async () => {
    const res = await fetch(`${baseUrl}/nope`);
    expect(res.status).toBe(404);
  });
});
