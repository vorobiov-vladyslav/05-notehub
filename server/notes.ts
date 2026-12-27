import type { IncomingMessage, ServerResponse } from 'node:http';
import { noteTags } from '../src/types/note.js';
import { publicDemoConfigured, readJson, safe, sameOrigin } from './http.js';

function note(raw: unknown) {
  if (!raw || typeof raw !== 'object') throw Error();
  const { id, title, content, tag, createdAt, updatedAt } = raw as Record<
    string,
    unknown
  >;
  if (
    ![id, title, content, tag, createdAt, updatedAt].every(
      (x) => typeof x === 'string',
    ) ||
    !noteTags.some((x) => x === tag)
  )
    throw Error();
  return { id, title, content, tag, createdAt, updatedAt };
}
export async function notes(
  req: IncomingMessage,
  res: ServerResponse,
  item: boolean,
) {
  if (!publicDemoConfigured())
    return safe(res, 503, { message: 'Demo unavailable' });
  const method = req.method ?? '';
  if (!(item ? ['GET', 'DELETE'] : ['GET', 'POST']).includes(method))
    return safe(res, 405, { message: 'Method not allowed' });
  if (method !== 'GET' && !sameOrigin(req))
    return safe(res, 403, { message: 'Access denied' });
  let url: URL;
  try {
    url = new URL(req.url ?? '/', 'https://localhost');
  } catch {
    return safe(res, 400, { message: 'Invalid path' });
  }
  const itemRoute = /^\/api\/notes\/([A-Za-z0-9_-]{1,100})$/.exec(url.pathname);
  const rewritten = item && url.pathname === '/api/note-item';
  const candidates = url.searchParams.getAll('noteId');
  const id = !item
    ? null
    : rewritten
      ? candidates.length === 1 && /^[A-Za-z0-9_-]{1,100}$/.test(candidates[0])
        ? candidates[0]
        : null
      : itemRoute?.[1];
  if (rewritten) url.searchParams.delete('noteId');
  if (item ? !id : url.pathname !== '/api/notes')
    return safe(res, 400, { message: 'Invalid path' });
  const upstream = new URL(
    'https://notehub-public.goit.study/api/notes' + (id ? '/' + id : ''),
  );
  if (!item && method === 'GET') {
    for (const [key, value] of url.searchParams) {
      if (
        url.searchParams.getAll(key).length !== 1 ||
        !(
          (key === 'page' && /^[1-9][0-9]{0,3}$/.test(value)) ||
          (key === 'perPage' &&
            /^[1-9][0-9]?$/.test(value) &&
            Number(value) <= 50) ||
          (key === 'search' && value.length <= 200)
        )
      )
        return safe(res, 400, { message: 'Invalid query' });
      upstream.searchParams.set(key, value);
    }
  } else if (url.searchParams.size)
    return safe(res, 400, { message: 'Invalid query' });
  let body: string | undefined;
  if (method === 'POST') {
    try {
      const data = await readJson(req);
      const { title, content = '', tag } = data;
      if (
        Object.keys(data).some(
          (k) => !['title', 'content', 'tag'].includes(k),
        ) ||
        typeof title !== 'string' ||
        title.trim().length < 3 ||
        title.trim().length > 50 ||
        typeof content !== 'string' ||
        content.length > 500 ||
        !noteTags.some((x) => x === tag)
      )
        throw Error();
      body = JSON.stringify({ title: title.trim(), content, tag });
    } catch {
      return safe(res, 400, { message: 'Invalid note' });
    }
  }
  try {
    const reply = await fetch(upstream, {
      method,
      body,
      redirect: 'error',
      headers: {
        Authorization: `Bearer ${process.env.NOTEHUB_TOKEN}`,
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!reply.ok)
      return safe(res, reply.status === 404 ? 404 : 502, {
        message: 'Notes service request failed',
      });
    const data: unknown = await reply.json();
    if (!item && method === 'GET') {
      const page = data as { notes?: unknown; totalPages?: unknown } | null;
      if (
        !page ||
        !Array.isArray(page.notes) ||
        typeof page.totalPages !== 'number' ||
        !Number.isSafeInteger(page.totalPages) ||
        page.totalPages < 0
      )
        throw Error();
      return safe(res, 200, {
        notes: page.notes.map(note),
        totalPages: page.totalPages,
      });
    }
    return safe(res, method === 'POST' ? 201 : 200, note(data));
  } catch {
    return safe(res, 502, { message: 'Notes service request failed' });
  }
}
