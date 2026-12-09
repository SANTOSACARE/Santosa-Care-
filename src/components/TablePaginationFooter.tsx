import { ChevronLeft, ChevronRight } from 'lucide-react';

export type PageSizeOption = 10 | 25 | 50 | 100 | 'ALL';

interface TablePaginationFooterProps {
  totalUploaded: number;
  filteredCount: number;
  currentPage: number;
  pageSize: PageSizeOption;
  itemLabel: string;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: PageSizeOption) => void;
}

function buildPageNumbers(current: number, total: number): Array<number | 'ellipsis'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: Array<number | 'ellipsis'> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);

  if (start > 2) pages.push('ellipsis');
  for (let p = start; p <= end; p++) {
    pages.push(p);
  }
  if (end < total - 1) pages.push('ellipsis');
  pages.push(total);
  return pages;
}

export function TablePaginationFooter({
  totalUploaded,
  filteredCount,
  currentPage,
  pageSize,
  itemLabel,
  onPageChange,
  onPageSizeChange,
}: TablePaginationFooterProps) {
  const effectiveSize = pageSize === 'ALL' ? Math.max(1, filteredCount) : pageSize;
  const totalPages = pageSize === 'ALL' ? 1 : Math.max(1, Math.ceil(filteredCount / effectiveSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);

  const startIdx = filteredCount === 0 ? 0 : (safePage - 1) * effectiveSize + 1;
  const endIdx =
    filteredCount === 0
      ? 0
      : pageSize === 'ALL'
        ? filteredCount
        : Math.min(filteredCount, safePage * effectiveSize);

  const pageNumbers = buildPageNumbers(safePage, totalPages);

  return (
    <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
      {/* Jumlah data yang di-upload & rentang yang ditampilkan */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
        <span className="font-semibold text-slate-800 dark:text-slate-100">
          Total data terupload: {totalUploaded} {itemLabel}
        </span>
        <span aria-hidden="true" className="text-slate-400">
          ·
        </span>
        <span>
          Menampilkan {startIdx}–{endIdx} dari {filteredCount} data
        </span>
      </div>

      {/* Filter jumlah data + Urutan halaman dari jumlah halaman */}
      <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 sm:gap-4">
        <label className="inline-flex items-center gap-2 whitespace-nowrap">
          <span className="text-slate-500 dark:text-slate-400">Tampilkan:</span>
          <select
            value={String(pageSize)}
            onChange={(e) => {
              const val = e.target.value;
              onPageSizeChange(val === 'ALL' ? 'ALL' : (Number(val) as 10 | 25 | 50 | 100));
            }}
            aria-label="Filter jumlah data yang ditampilkan"
            className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 tabular-nums cursor-pointer"
          >
            <option value="10">10 data</option>
            <option value="25">25 data</option>
            <option value="50">50 data</option>
            <option value="100">100 data</option>
            <option value="ALL">Semua ({filteredCount})</option>
          </select>
        </label>

        <div className="flex items-center gap-2 tabular-nums">
          <span className="font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">
            Halaman {safePage} dari {totalPages}
          </span>

          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => onPageChange(safePage - 1)}
              aria-label="Halaman sebelumnya"
              className="p-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-default"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            {pageNumbers.map((item, idx) =>
              item === 'ellipsis' ? (
                <span key={`el-${idx}`} className="px-1.5 text-slate-400">
                  ...
                </span>
              ) : (
                <button
                  key={item}
                  type="button"
                  onClick={() => onPageChange(item)}
                  className={`min-w-[28px] h-7 px-2 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                    item === safePage
                      ? 'bg-teal-700 border-teal-700 text-white dark:bg-teal-600 dark:border-teal-600'
                      : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {item}
                </button>
              ),
            )}

            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => onPageChange(safePage + 1)}
              aria-label="Halaman berikutnya"
              className="p-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-default"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
