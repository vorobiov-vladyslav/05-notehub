import axios from 'axios';
import type { NewNote, Note } from '../types/note';

export interface FetchNotesParams {
  page: number;
  perPage: number;
  search?: string;
  signal?: AbortSignal;
}
export interface FetchNotesResponse {
  notes: Note[];
  totalPages: number;
}
export const noteApi = axios.create({
  baseURL: '/api',
  timeout: 10000,
});
// Optional direct Axios integration from the coursework specification.
// Keep the VITE variable empty on production: Vite embeds client variables.
function directToken(): string | undefined {
  return import.meta.env.MODE === 'fixture'
    ? undefined
    : import.meta.env.VITE_NOTEHUB_TOKEN?.trim() || undefined;
}
function requestConfig(token = directToken()) {
  if (import.meta.env.MODE === 'fixture')
    return { headers: { Authorization: 'Bearer local-review-only' } };
  return token
    ? {
        baseURL: 'https://notehub-public.goit.study/api',
        headers: { Authorization: `Bearer ${token}` },
      }
    : {};
}
export async function fetchNotes({
  signal,
  ...params
}: FetchNotesParams): Promise<FetchNotesResponse> {
  const { data } = await noteApi.get<FetchNotesResponse>('/notes', {
    ...requestConfig(),
    params,
    signal,
  });
  return data;
}
export async function createNote(note: NewNote): Promise<Note> {
  const { data } = await noteApi.post<Note>('/notes', note, requestConfig());
  return data;
}
export async function deleteNote(id: Note['id']): Promise<Note> {
  // Vercel may preserve the original URL while adding rewrite params. Call the
  // function directly in production so the exact validated route is unambiguous.
  const token = directToken();
  const { data } =
    token || import.meta.env.MODE === 'fixture'
      ? await noteApi.delete<Note>(
          `/notes/${encodeURIComponent(id)}`,
          requestConfig(token),
        )
      : await noteApi.delete<Note>('/note-item', { params: { noteId: id } });
  return data;
}
export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    if (error.response?.status === 401 || error.response?.status === 403) {
      return 'Access denied. Please check your connection configuration.';
    }
    if (!error.response)
      return 'Unable to reach the notes service. Please try again.';
  }
  return 'Something went wrong. Please try again.';
}
