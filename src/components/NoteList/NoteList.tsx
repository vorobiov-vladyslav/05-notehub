import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  deleteNote,
  getErrorMessage,
  type FetchNotesResponse,
} from '../../services/noteService';
import type { Note } from '../../types/note';
import css from './NoteList.module.css';
interface NoteListProps {
  notes: Note[];
}
export default function NoteList({ notes }: NoteListProps) {
  const queryClient = useQueryClient();
  const deletion = useMutation({
    mutationFn: deleteNote,
    onSuccess: async (deleted) => {
      // Cancel first: a pre-delete GET (or its cancellation rollback) must not
      // restore the removed note after the confirmed cache update.
      await queryClient.cancelQueries({ queryKey: ['notes'] });
      queryClient.setQueriesData<FetchNotesResponse>(
        { queryKey: ['notes'] },
        (cached) =>
          cached
            ? {
                ...cached,
                notes: cached.notes.filter((note) => note.id !== deleted.id),
              }
            : cached,
      );
      // Keep the last server totalPages; failed refreshes retain the removal.
      await queryClient.invalidateQueries({ queryKey: ['notes'] });
    },
  });
  return (
    <>
      {deletion.isError && (
        <p role="alert">{getErrorMessage(deletion.error)}</p>
      )}
      <ul className={css.list} aria-label="Notes">
        {notes.map((note) => (
          <li key={note.id} className={css.listItem}>
            <h2 className={css.title}>{note.title}</h2>
            <p className={css.content}>{note.content}</p>
            <div className={css.footer}>
              <span className={css.tag}>{note.tag}</span>
              <button
                className={css.button}
                type="button"
                disabled={deletion.isPending}
                aria-label={`Delete ${note.title}`}
                onClick={() => deletion.mutate(note.id)}
              >
                {deletion.isPending && deletion.variables === note.id
                  ? 'Deleting…'
                  : 'Delete'}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
