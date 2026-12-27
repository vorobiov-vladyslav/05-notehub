import type { IncomingMessage, ServerResponse } from 'node:http';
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
export function publicDemoConfigured(): boolean {
  if (
    process.env.NOTEHUB_PUBLIC_DEMO !== 'true' ||
    !process.env.NOTEHUB_TOKEN?.trim()
  )
    return false;
  const origin = process.env.NOTEHUB_ORIGIN;
  if (!origin) return false;
  try {
    const url = new URL(origin);
    return url.protocol === 'https:' && url.origin === origin;
  } catch {
    return false;
  }
}
