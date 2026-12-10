/**
 * Minimal, dependency-free HTTP server exposing the calculator API.
 *
 *   POST /api/calculate   { "a": "1.5", "operator": "+", "b": "2" }
 *   GET  /api/health
 *
 * The browser app computes locally; this server exists so the validation is
 * also enforced server-side (never trust the client) and is ready if the app
 * is later moved to a client/server architecture.
 *
 * Run: npm run server   (PORT env var, default 3000)
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { pathToFileURL } from 'node:url';
import { handleCalculateRequest } from '../src/core/api';

export const MAX_BODY_BYTES = 1024;

class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

function send(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
  const json = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(json),
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(json);
}

/** Bodies above this are not drained any more: the connection is dropped. */
const MAX_DRAIN_BYTES = 64 * 1024;

/**
 * Reads the request body. The whole body is always consumed (bytes beyond
 * MAX_BODY_BYTES are discarded) before we answer: replying while the client is
 * still sending makes the socket close with unread data, which resets the TCP
 * connection and the client sees ECONNRESET instead of our 413.
 */
function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_DRAIN_BYTES) {
        reject(new HttpError(413, 'PAYLOAD_TOO_LARGE', 'Body far exceeds the limit.'));
        req.destroy();
        return;
      }
      if (size <= MAX_BODY_BYTES) chunks.push(chunk);
    });
    req.on('end', () => {
      if (size > MAX_BODY_BYTES) {
        reject(new HttpError(413, 'PAYLOAD_TOO_LARGE', `Body exceeds ${MAX_BODY_BYTES} bytes.`));
      } else {
        resolve(Buffer.concat(chunks).toString('utf8'));
      }
    });
    req.on('error', reject);
  });
}

async function handleCalculate(req: IncomingMessage, res: ServerResponse): Promise<void> {
  // Consume the body first (see readBody) so every error reply is delivered cleanly.
  const raw = await readBody(req);

  const contentType = req.headers['content-type'] ?? '';
  if (!/^application\/json(\s*;|$)/i.test(contentType)) {
    throw new HttpError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Content-Type must be application/json.');
  }

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    throw new HttpError(400, 'INVALID_JSON', 'Body is not valid JSON.');
  }

  const { status, body } = handleCalculateRequest(payload);
  send(res, status, body);
}

async function route(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const path = new URL(req.url ?? '/', 'http://localhost').pathname;

  if (path === '/api/health' && req.method === 'GET') return send(res, 200, { ok: true });

  if (path === '/api/calculate') {
    if (req.method !== 'POST') {
      return send(res, 405, { ok: false, error: { code: 'METHOD_NOT_ALLOWED', message: 'Use POST.' } }, { Allow: 'POST' });
    }
    return handleCalculate(req, res);
  }

  send(res, 404, { ok: false, error: { code: 'NOT_FOUND', message: 'Not found.' } });
}

export function createCalculatorServer(): Server {
  return createServer((req, res) => {
    route(req, res).catch((err: unknown) => {
      if (err instanceof HttpError) {
        send(res, err.status, { ok: false, error: { code: err.code, message: err.message } });
        return;
      }
      /* v8 ignore start -- unexpected failures only */
      console.error(err);
      send(res, 500, { ok: false, error: { code: 'INTERNAL_ERROR', message: 'Internal server error.' } });
      /* v8 ignore stop */
    });
  });
}

/* v8 ignore start -- CLI entry point */
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 3000);
  createCalculatorServer().listen(port, () => {
    console.log(`Calculator API listening on http://localhost:${port}`);
  });
}
/* v8 ignore stop */
