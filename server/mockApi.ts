import type { Plugin } from 'vite';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { noteTags, type Note, type NoteTag } from '../src/types/note.js';

export function makeNotes(count = 40): Note[] {
  return Array.from({ length: count }, (_, index) => ({
    id: (index + 1).toString(16).padStart(24, '0'),
    title: `Demo note ${String(index + 1).padStart(2, '0')}`,
    content:
      index % 2 === 0
        ? 'Plan a sample meeting and review the test checklist.'
        : 'Synthetic shopping and personal planning note.',
    tag: noteTags[index % noteTags.length],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }));
}
export function createNoteStore(seed = makeNotes()) {
  let notes = structuredClone(seed);
  let nextId = 1000;
  return {
    list(page: number, perPage: number, search: string) {
      const query = search.toLowerCase();
      const filtered = notes.filter((note) =>
        `${note.title} ${note.content}`.toLowerCase().includes(query),
      );
      return {
        notes: filtered.slice((page - 1) * perPage, page * perPage),
        totalPages: Math.ceil(filtered.length / perPage),
      };
    },
    create(body: unknown): Note | null {
      if (!body || typeof body !== 'object') return null;
      const value = body as Record<string, unknown>;
      if (
        typeof value.title !== 'string' ||
        value.title.length < 1 ||
        !noteTags.includes(value.tag as NoteTag) ||
        (value.content !== undefined && typeof value.content !== 'string')
      )
        return null;
      const timestamp = new Date().toISOString();
      const note: Note = {
        id: (nextId++).toString(16).padStart(24, '0'),
        title: value.title,
        content: (value.content as string | undefined) ?? '',
        tag: value.tag as NoteTag,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      notes = [note, ...notes];
      return note;
    },
    delete(id: string): Note | null {
      const note = notes.find((item) => item.id === id);
      if (!note) return null;
      notes = notes.filter((item) => item.id !== id);
      return note;
    },
  };
}

// Fixture simulator only: in-memory data, no upstream URL, credentials, fetch, or proxy.
// Shared by local dev and local preview. It is NOT included as a deployable backend.
export function mockNotesPlugin(): Plugin {
  const store = createNoteStore();
  async function handle(
    req: IncomingMessage,
    res: ServerResponse,
    next: () => void,
  ) {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (!url.pathname.startsWith('/api/')) return next();
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    const send = (status: number, value: unknown) => {
      res.statusCode = status;
      res.end(JSON.stringify(value));
    };
    if (req.headers.authorization !== 'Bearer local-review-only')
      return send(401, { message: 'Authorization token required' });
    if (req.headers.origin) {
      try {
        if (new URL(req.headers.origin).host !== req.headers.host)
          return send(403, { message: 'Origin not allowed' });
      } catch {
        return send(403, { message: 'Origin not allowed' });
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 120));
    if (req.method === 'GET' && url.pathname === '/api/notes') {
      const page = Number(url.searchParams.get('page') ?? 1);
      const perPage = Number(url.searchParams.get('perPage') ?? 12);
      if (
        !Number.isInteger(page) ||
        page < 1 ||
        !Number.isInteger(perPage) ||
        perPage < 1 ||
        perPage > 100
      )
        return send(400, { message: 'Invalid pagination' });
      return send(
        200,
        store.list(page, perPage, url.searchParams.get('search') ?? ''),
      );
    }
    if (req.method === 'POST' && url.pathname === '/api/notes') {
      let raw = '';
      try {
        for await (const chunk of req) {
          raw += chunk.toString();
          if (raw.length > 8192)
            return send(413, { message: 'Request too large' });
        }
        const note = store.create(JSON.parse(raw));
        return note
          ? send(201, note)
          : send(400, { message: 'Validation failed' });
      } catch {
        return send(400, { message: 'Invalid JSON' });
      }
    }
    if (
      req.method === 'DELETE' &&
      /^\/api\/notes\/[a-f0-9]{24}$/.test(url.pathname)
    ) {
      const note = store.delete(url.pathname.split('/').at(-1)!);
      return note ? send(200, note) : send(404, { message: 'Note not found' });
    }
    send(404, { message: 'No fixture route' });
  }
  return {
    name: 'isolated-note-fixtures',
    configureServer: (server) => {
      server.middlewares.use((req, res, next) => {
        void handle(req, res, next);
      });
    },
    configurePreviewServer: (server) => {
      server.middlewares.use((req, res, next) => {
        void handle(req, res, next);
      });
    },
  };
}
