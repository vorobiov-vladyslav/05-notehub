import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, it, vi } from 'vitest';
import session from '../api/session';
import list from '../api/notes';
import item from '../api/note-item';

it('authenticates and exercises GET, POST, DELETE through actual HTTP with mocked upstream', async () => {
  const app = createServer((req, res) => {
    const path = req.url?.split('?')[0];
    void (
      path === '/api/session'
        ? session
        : path === '/api/note-item'
          ? item
          : list
    )(req, res);
  });
  await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + (app.address() as AddressInfo).port;
  const realFetch = globalThis.fetch;
  const data = {
    id: 'fixture-1',
    title: 'Test note',
    content: '',
    tag: 'Work',
    createdAt: '2026-12-19T00:00:00Z',
    updatedAt: '2026-12-19T00:00:00Z',
  };
  const outbound = vi.fn<typeof fetch>(async (_url, opts) =>
    Response.json(
      opts?.method === 'GET' ? { notes: [data], totalPages: 1 } : data,
    ),
  );
  vi.stubGlobal('fetch', outbound);
  vi.stubEnv('NOTEHUB_TOKEN', 'synthetic-server-canary');
  vi.stubEnv('NOTEHUB_ACCESS_CODE', 'fixture-access-value-only-1234');
  vi.stubEnv(
    'NOTEHUB_SESSION_SECRET',
    'synthetic-signing-secret-not-for-use-123',
  );
  vi.stubEnv('NOTEHUB_ORIGIN', origin);
  const client = (p: string, o?: RequestInit) => realFetch(origin + p, o);
  const post = (p: string, body: unknown, cookie = '', from = origin) =>
    client(p, {
      method: 'POST',
      headers: { origin: from, cookie, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  try {
    for (const method of ['GET', 'POST', 'DELETE']) {
      expect((await client('/api/notes', { method })).status).toBe(401);
    }
    expect(outbound).not.toHaveBeenCalled();
    expect((await post('/api/session', { code: 'wrong' })).status).toBe(401);
    expect(
      (
        await post(
          '/api/session',
          { code: process.env.NOTEHUB_ACCESS_CODE },
          '',
          'https://outside.invalid',
        )
      ).status,
    ).toBe(403);
    const signed = await post('/api/session', {
      code: process.env.NOTEHUB_ACCESS_CODE,
    });
    expect(signed.status).toBe(200);
    const set = signed.headers.get('set-cookie') ?? '';
    expect(set).toMatch(
      /__Host-notehub_review=.*; Path=\/; Secure; HttpOnly; SameSite=Strict/,
    );
    const cookie = set.split(';')[0];
    expect((await client('/api/session', { headers: { cookie } })).status).toBe(
      200,
    );
    expect(
      (await client('/api/notes', { headers: { cookie: 'x' + cookie } }))
        .status,
    ).toBe(401);
    expect(
      (await post('/api/notes', data, cookie, 'https://outside.invalid'))
        .status,
    ).toBe(403);
    expect(
      (await post('/api/notes', { title: 'a', tag: 'Work' }, cookie)).status,
    ).toBe(400);
    expect(
      (await client('/api/notes?page=1&page=2', { headers: { cookie } }))
        .status,
    ).toBe(400);
    expect(outbound).not.toHaveBeenCalled();
    const listResponse = await client(
      '/api/notes?page=1&perPage=12&search=Test',
      { headers: { cookie } },
    );
    expect(await listResponse.json()).toEqual({ notes: [data], totalPages: 1 });
    expect(listResponse.headers.get('cache-control')).toBe('no-store');
    const created = await post(
      '/api/notes',
      { title: data.title, tag: data.tag, content: '' },
      cookie,
    );
    expect(created.status).toBe(201);
    expect(await created.json()).toEqual(data);
    const removed = await client('/api/note-item?noteId=fixture-1', {
      method: 'DELETE',
      headers: { cookie, origin },
    });
    expect(removed.status).toBe(200);
    expect(await removed.json()).toEqual(data);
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
    const failed = await client('/api/notes', { headers: { cookie } });
    expect(failed.status).toBe(502);
    expect(await failed.text()).not.toContain('synthetic-server-canary');
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    await new Promise<void>((resolve) => app.close(() => resolve()));
  }
});
