import ReactPaginate from 'react-paginate';
import css from './Pagination.module.css';
interface PaginationProps {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}
export default function Pagination({
  page,
  totalPages,
  onPageChange,
}: PaginationProps) {
  if (totalPages <= 1) return null;
  return (
    <nav aria-label="Notes pages">
      <ReactPaginate
        pageCount={totalPages}
        forcePage={Math.min(page, totalPages) - 1}
        onPageChange={({ selected }) => onPageChange(selected + 1)}
        containerClassName={css.pagination}
        activeClassName={css.active}
        previousLabel="←"
        nextLabel="→"
        breakLabel="…"
        pageRangeDisplayed={2}
        marginPagesDisplayed={1}
      />
    </nav>
  );
}
