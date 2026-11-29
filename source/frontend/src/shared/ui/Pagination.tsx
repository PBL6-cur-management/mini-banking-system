import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button';

export function Pagination({
  page,
  pageSize,
  total,
  onChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  onChange: (page: number) => void;
}) {
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="flex items-center justify-between gap-3 text-sm text-gray-600">
      <span>
        Trang {page} / {lastPage} · {total} kết quả
      </span>
      <div className="flex gap-2">
        <Button variant="secondary" className="h-9 px-3" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Trang trước">
          <ChevronLeft className="size-4" />
        </Button>
        <Button
          variant="secondary"
          className="h-9 px-3"
          disabled={page >= lastPage}
          onClick={() => onChange(page + 1)}
          aria-label="Trang sau"
        >
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </div>
  );
}
