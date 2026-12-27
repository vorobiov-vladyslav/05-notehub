import { useCallback, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useDebouncedCallback } from 'use-debounce';
import { fetchNotes, getErrorMessage } from '../../services/noteService';
import SearchBox from '../SearchBox/SearchBox';
import Pagination from '../Pagination/Pagination';
import NoteList from '../NoteList/NoteList';
import Modal from '../Modal/Modal';
import NoteForm from '../NoteForm/NoteForm';
import css from './App.module.css';

export default function App() {
  const [searchInput, setSearchInput] = useState('');
  const [filters, setFilters] = useState({ search: '', page: 1 });
  const [isModalOpen, setIsModalOpen] = useState(false);
  const closeModal = useCallback(() => setIsModalOpen(false), []);
  const updateSearch = useDebouncedCallback(
    (search: string) => setFilters({ search: search.trim(), page: 1 }),
    300,
  );
  useEffect(() => () => updateSearch.cancel(), [updateSearch]);
  const notes = useQuery({
    queryKey: ['notes', filters.search, filters.page],
    queryFn: ({ signal }) => fetchNotes({ ...filters, perPage: 12, signal }),
  });
  // A deletion may shrink totalPages. Move to the last valid page even after a concurrent deletion.
  useEffect(() => {
    if (notes.data && filters.page > Math.max(1, notes.data.totalPages)) {
      setFilters((current) => ({
        ...current,
        page: Math.max(1, notes.data!.totalPages),
      }));
    }
  }, [notes.data, filters.page]);
  const correctingPage = Boolean(
    notes.data && filters.page > Math.max(1, notes.data.totalPages),
  );
  return (
    <main className={css.app}>
      <h1>NoteHub</h1>
      {import.meta.env.MODE === 'fixture' ? (
        <p className={css.demo}>
          Local demo · Synthetic notes only. Changes reset when the server
          restarts.
        </p>
      ) : (
        <p className={css.demo}>
          Public homework demo. Anyone can see, create, or delete notes here. Do
          not enter personal information.
        </p>
      )}
      <header className={css.toolbar}>
        <SearchBox
          value={searchInput}
          onChange={(value) => {
            setSearchInput(value);
            updateSearch(value);
          }}
        />
        {notes.data && notes.data.totalPages > 1 && (
          <Pagination
            page={filters.page}
            totalPages={notes.data.totalPages}
            onPageChange={(page) =>
              setFilters((current) => ({ ...current, page }))
            }
          />
        )}
        <button
          className={css.button}
          type="button"
          onClick={() => setIsModalOpen(true)}
        >
          Create note +
        </button>
      </header>
      {(notes.isPending || notes.isFetching || correctingPage) && (
        <p role="status">Loading notes…</p>
      )}
      {notes.isError && (
        <div role="alert">
          <p>{getErrorMessage(notes.error)}</p>
          <button type="button" onClick={() => void notes.refetch()}>
            Try again
          </button>
        </div>
      )}
      {!correctingPage && notes.data && notes.data.notes.length > 0 && (
        <NoteList notes={notes.data.notes} />
      )}
      {!notes.isPending &&
        !notes.isError &&
        !correctingPage &&
        notes.data?.notes.length === 0 && <p role="status">No notes found.</p>}
      {isModalOpen && (
        <Modal label="Create note" onClose={closeModal}>
          <NoteForm
            onCancel={closeModal}
            onSuccess={() => {
              updateSearch.cancel();
              setSearchInput('');
              setFilters({ search: '', page: 1 });
              closeModal();
            }}
          />
        </Modal>
      )}
    </main>
  );
}
