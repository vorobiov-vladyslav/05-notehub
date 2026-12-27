import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AxiosHeaders,
  type AxiosAdapter,
  type InternalAxiosRequestConfig,
} from 'axios';
import { createNoteStore, makeNotes } from '../server/mockApi';
import {
  fetchNotes,
  createNote,
  deleteNote,
  noteApi,
} from '../src/services/noteService';
import { noteSchema } from '../src/components/NoteForm/NoteForm';
import { noteTags } from '../src/types/note';

const originalAdapter = noteApi.defaults.adapter;
afterEach(() => {
  noteApi.defaults.adapter = originalAdapter;
  vi.unstubAllEnvs();
});
describe('API contract and fixtures', () => {
  it('serializes list params and returns the documented envelope', async () => {
    let request: InternalAxiosRequestConfig | undefined;
    const data = { notes: makeNotes(1), totalPages: 2 };
    const adapter: AxiosAdapter = async (config) => {
      request = config;
      return {
        data,
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
      };
    };
    noteApi.defaults.adapter = adapter;
    const result = await fetchNotes({
      page: 2,
      perPage: 12,
      search: 'meeting',
    });
    expect(request?.params).toEqual({
      page: 2,
      perPage: 12,
      search: 'meeting',
    });
    expect(request?.headers.Authorization).toBe('Bearer local-review-only');
    expect(result).toEqual(data);
  });
  it('returns complete created and deleted notes instead of Axios responses', async () => {
    const requests: InternalAxiosRequestConfig[] = [];
    const note = makeNotes(1)[0];
    noteApi.defaults.adapter = async (config) => {
      requests.push(config);
      return {
        data: note,
        status: config.method === 'post' ? 201 : 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
      };
    };
    expect(
      await createNote({
        title: note.title,
        content: note.content,
        tag: note.tag,
      }),
    ).toEqual(note);
    expect(JSON.parse(requests[0].data as string)).toEqual({
      title: note.title,
      content: note.content,
      tag: note.tag,
    });
    expect(await deleteNote(note.id)).toEqual(note);
    expect(requests[1].url).toBe(`/notes/${note.id}`);
    expect(requests[1].method).toBe('delete');
  });
  it('deletes through the direct production function and preserves the documented 200 Note', async () => {
    vi.stubEnv('MODE', 'production');
    const note = { ...makeNotes(1)[0], id: '655fa51f8610c998ac7ddeda' };
    const adapter: AxiosAdapter = async (config) => {
      expect(config.method).toBe('delete');
      expect(config.baseURL).toBe('/api');
      expect(config.url).toBe('/note-item');
      expect(config.params).toEqual({ noteId: note.id });
      return {
        data: note,
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
      };
    };
    noteApi.defaults.adapter = adapter;
    await expect(deleteNote(note.id)).resolves.toEqual(note);
  });
  it('passes cancellation to Axios', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      fetchNotes({ page: 1, perPage: 12, signal: controller.signal }),
    ).rejects.toMatchObject({ code: 'ERR_CANCELED' });
  });
  it('paginates 40 synthetic notes, searches both fields, returns created/deleted objects', () => {
    const store = createNoteStore();
    expect(store.list(1, 12, '').notes).toHaveLength(12);
    expect(store.list(4, 12, '').notes).toHaveLength(4);
    expect(store.list(1, 12, '').totalPages).toBe(4);
    expect(store.list(1, 12, 'Demo note 40').notes).toHaveLength(1);
    expect(store.list(1, 12, 'MEETING').totalPages).toBe(2);
    const note = store.create({ title: 'Sample', tag: 'Todo' });
    expect(note?.content).toBe('');
    expect(store.delete(note!.id)).toEqual(note);
    expect(store.delete(note!.id)).toBeNull();
    expect(store.create({ title: '', tag: 'Invalid' })).toBeNull();
  });
});
describe('LMS form boundaries', () => {
  const valid = { title: 'abc', content: '', tag: 'Todo' };
  it.each(['', 'ab', 'x'.repeat(51), '   '])(
    'rejects invalid title %s',
    async (title) => {
      expect(await noteSchema.isValid({ ...valid, title })).toBe(false);
    },
  );
  it.each([3, 50])('accepts title length %i', async (length) => {
    expect(
      await noteSchema.isValid({ ...valid, title: 'a'.repeat(length) }),
    ).toBe(true);
  });
  it('accepts optional content and 500 characters, rejects 501', async () => {
    expect(await noteSchema.isValid({ title: 'abc', tag: 'Todo' })).toBe(true);
    expect(
      await noteSchema.isValid({ ...valid, content: 'c'.repeat(500) }),
    ).toBe(true);
    expect(
      await noteSchema.isValid({ ...valid, content: 'c'.repeat(501) }),
    ).toBe(false);
  });
  it('accepts only the five required tags', async () => {
    for (const tag of noteTags)
      expect(await noteSchema.isValid({ ...valid, tag })).toBe(true);
    for (const tag of ['', 'Invalid', undefined])
      expect(await noteSchema.isValid({ ...valid, tag })).toBe(false);
  });
});
