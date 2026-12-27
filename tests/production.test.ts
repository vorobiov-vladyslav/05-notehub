import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, it, vi } from 'vitest';
import list from '../api/notes';
import item from '../api/note-item';

it('fails closed until explicitly configured and exercises public notes operations through HTTP', async () => {
  const app = createServer((req, res) => {
    void (req.url?.split('?')[0] === '/api/note-item' ? item : list)(req, res);
  });
  await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
  const origin = 'https://notehub-fixture.example';
  const local = 'http://127.0.0.1:' + (app.address() as AddressInfo).port;
  const realFetch = globalThis.fetch;
  const note = {
    id: 'fixture-1',
    title: 'Test note',
    content: '',
    tag: 'Work',
    createdAt: '2026-12-19T00:00:00Z',
    updatedAt: '2026-12-19T00:00:00Z',
  };
  const data = { title: note.title, content: note.content, tag: note.tag };
  const outbound = vi.fn<typeof fetch>(async (_url, opts) =>
    Response.json(
      opts?.method === 'GET' ? { notes: [note], totalPages: 1 } : note,
    ),
  );
  vi.stubGlobal('fetch', outbound);
  vi.stubEnv('NOTEHUB_TOKEN', 'synthetic-server-canary');
  vi.stubEnv('NOTEHUB_ORIGIN', origin);
  const client = (p: string, o?: RequestInit) => realFetch(local + p, o);
  const post = (body: unknown, from = origin) =>
    client('/api/notes', {
      method: 'POST',
      headers: { origin: from, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  const remove = (from?: string) =>
    client('/api/note-item?noteId=fixture-1', {
      method: 'DELETE',
      headers: from ? { origin: from } : {},
    });
  try {
    for (const enabled of [undefined, 'false', 'yes']) {
      vi.stubEnv('NOTEHUB_PUBLIC_DEMO', enabled);
      expect((await client('/api/notes')).status).toBe(503);
      expect((await post(data)).status).toBe(503);
      expect((await remove(origin)).status).toBe(503);
    }
    vi.stubEnv('NOTEHUB_PUBLIC_DEMO', 'true');
    vi.stubEnv('NOTEHUB_TOKEN', '');
    expect((await client('/api/notes')).status).toBe(503);
    vi.stubEnv('NOTEHUB_TOKEN', 'synthetic-server-canary');
    for (const invalid of [
      '',
      'http://insecure.example',
      origin + '/path',
      origin + '/',
    ]) {
      vi.stubEnv('NOTEHUB_ORIGIN', invalid);
      expect((await client('/api/notes')).status).toBe(503);
    }
    vi.stubEnv('NOTEHUB_ORIGIN', origin);
    expect((await post(data, 'https://outside.invalid')).status).toBe(403);
    expect((await remove('https://outside.invalid')).status).toBe(403);
    expect((await remove()).status).toBe(403);
    expect((await post({ ...data, title: 'a' })).status).toBe(400);
    expect((await client('/api/notes?page=1&page=2')).status).toBe(400);
    expect((await client('/api/notes', { method: 'PATCH' })).status).toBe(405);
    expect((await client('/api/note-item?noteId=%2Fauth')).status).toBe(400);
    expect(outbound).not.toHaveBeenCalled();

    const listResponse = await client(
      '/api/notes?page=1&perPage=12&search=Test',
    );
    expect(listResponse.status).toBe(200);
    expect(await listResponse.json()).toEqual({ notes: [note], totalPages: 1 });
    expect(listResponse.headers.get('cache-control')).toBe('no-store');
    expect(listResponse.headers.has('set-cookie')).toBe(false);
    const created = await post(data);
    expect(created.status).toBe(201);
    expect(await created.json()).toEqual(note);
    const removed = await remove(origin);
    expect(removed.status).toBe(200);
    expect(await removed.json()).toEqual(note);
    expect(
      outbound.mock.calls.map(([url, opts]) => [String(url), opts?.method]),
    ).toEqual([
      [
        'https://notehub-public.goit.study/api/notes?page=1&perPage=12&search=Test',
        'GET',
      ],
      ['https://notehub-public.goit.study/api/notes', 'POST'],
      ['https://notehub-public.goit.study/api/notes/fixture-1', 'DELETE'],
    ]);
    expect(outbound.mock.calls[0][1]?.headers).toMatchObject({
      Authorization: 'Bearer synthetic-server-canary',
    });
    outbound.mockResolvedValueOnce(
      new Response('synthetic-server-canary', { status: 401 }),
    );
    const failed = await client('/api/notes');
    expect(failed.status).toBe(502);
    expect(await failed.text()).not.toContain('synthetic-server-canary');
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    await new Promise<void>((resolve) => app.close(() => resolve()));
  }
});
