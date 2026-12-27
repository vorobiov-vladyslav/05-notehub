import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
const COOKIE = '__Host-notehub_review';
const TTL = 28800;
export const safe = (res: ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(JSON.stringify(body));
};
export const sameOrigin = (req: IncomingMessage) =>
  Boolean(
    process.env.NOTEHUB_ORIGIN &&
    req.headers.origin === process.env.NOTEHUB_ORIGIN,
  );
export async function readJson(
  req: IncomingMessage,
): Promise<Record<string, unknown>> {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json')
    throw Error();
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    const bytes = Buffer.from(chunk);
    size += bytes.length;
    if (size > 8192) {
      req.resume();
      throw Error();
    }
    chunks.push(bytes);
  }
  const data: unknown = JSON.parse(Buffer.concat(chunks).toString());
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error();
  return data as Record<string, unknown>;
}
const secret = () => process.env.NOTEHUB_SESSION_SECRET ?? '';
const mac = (value: string) =>
  createHmac('sha256', secret()).update(value).digest('base64url');
const equal = (a: string, b: string) => {
  const aa = Buffer.from(a),
    bb = Buffer.from(b);
  return aa.length === bb.length && timingSafeEqual(aa, bb);
};
export function authorized(req: IncomingMessage): boolean {
  if (
    secret().length < 32 ||
    !process.env.NOTEHUB_TOKEN ||
    !process.env.NOTEHUB_ORIGIN ||
    (process.env.NOTEHUB_ACCESS_CODE?.length ?? 0) < 24
  )
    return false;
  const cookie =
    req.headers.cookie
      ?.split(';')
      .map((s) => s.trim())
      .find((s) => s.startsWith(COOKIE + '='))
      ?.slice(COOKIE.length + 1) ?? '';
  const match = /^([0-9]{10}\.[A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/.exec(
    cookie,
  );
  return Boolean(
    match &&
    Number(match[1].split('.')[0]) > Date.now() / 1000 &&
    equal(mac(match[1]), match[2]),
  );
}
export async function session(req: IncomingMessage, res: ServerResponse) {
  if (req.method === 'GET')
    return safe(res, authorized(req) ? 200 : 401, {
      authenticated: authorized(req),
    });
  if (!['POST', 'DELETE'].includes(req.method ?? ''))
    return safe(res, 405, { message: 'Method not allowed' });
  if (!sameOrigin(req)) return safe(res, 403, { message: 'Access denied' });
  if (req.method === 'DELETE') {
    res.setHeader(
      'Set-Cookie',
      `${COOKIE}=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0`,
    );
    return safe(res, 200, { authenticated: false });
  }
  const code = process.env.NOTEHUB_ACCESS_CODE ?? '';
  if (code.length < 24 || secret().length < 32 || !process.env.NOTEHUB_TOKEN)
    return safe(res, 503, { message: 'Not configured' });
  let input: Record<string, unknown>;
  try {
    input = await readJson(req);
  } catch {
    return safe(res, 400, { message: 'Invalid request' });
  }
  if (typeof input.code !== 'string' || !equal(mac(input.code), mac(code)))
    return safe(res, 401, { message: 'Access denied' });
  const value = `${Math.floor(Date.now() / 1000) + TTL}.${randomBytes(16).toString('base64url')}`;
  res.setHeader(
    'Set-Cookie',
    `${COOKIE}=${value}.${mac(value)}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${TTL}`,
  );
  return safe(res, 200, { authenticated: true });
}
