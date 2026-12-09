import { Check, ChevronDown, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { Student } from '../types.ts';
import { filterStudentsByQuery, findExactTypedStudent } from '../utils/studentLookup.ts';

interface StudentSearchPickerProps {
  students: Student[];
  selectedStudentId: string;
  query: string;
  onQueryChange: (nextQuery: string) => void;
  onSelectStudent: (student: Student | null) => void;
  placeholder?: string;
  emptyStudentsPlaceholder?: string;
  showParentInfo?: boolean;
  showNisn?: boolean;
  maxResults?: number;
  disabled?: boolean;
  allClearedLabel?: string;
}

export function StudentSearchPicker({
  students,
  selectedStudentId,
  query,
  onQueryChange,
  onSelectStudent,
  placeholder = 'Ketik nama siswa, kelas, atau NISN...',
  emptyStudentsPlaceholder = 'Belum ada data siswa (lakukan Singkron Dasi terlebih dahulu)...',
  showParentInfo = true,
  showNisn = true,
  maxResults = 60,
  disabled = false,
  allClearedLabel,
}: StudentSearchPickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(0);

  const selectedStudent = useMemo(
    () => (selectedStudentId ? students.find((s) => s.id === selectedStudentId) || null : null),
    [students, selectedStudentId],
  );

  // If user selected a student, clicking/focusing with the exact selected name shows all matches when they edit or click dropdown
  const effectiveQuery = useMemo(() => {
    if (selectedStudent && query === selectedStudent.nama) {
      return '';
    }
    return query;
  }, [selectedStudent, query]);

  const allMatches = useMemo(
    () => filterStudentsByQuery(students, effectiveQuery),
    [students, effectiveQuery],
  );

  const visibleMatches = useMemo(
    () => allMatches.slice(0, maxResults),
    [allMatches, maxResults],
  );

  useEffect(() => {
    setHighlightIndex(0);
  }, [effectiveQuery, open]);

  useEffect(() => {
    if (!open) return;
    function handleOutsidePointerDown(event: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('pointerdown', handleOutsidePointerDown);
    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointerDown);
    };
  }, [open]);

  function commitSelection(stu: Student) {
    onSelectStudent(stu);
    onQueryChange(stu.nama);
    setOpen(false);
  }

  function handleClear() {
    onSelectStudent(null);
    onQueryChange('');
    setOpen(true);
    window.setTimeout(() => {
      inputRef.current?.focus();
    }, 0);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setOpen(true);
      return;
    }
    if (e.key === 'Escape') {
      setOpen(false);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (visibleMatches.length > 0) {
        setHighlightIndex((prev) => (prev + 1) % visibleMatches.length);
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (visibleMatches.length > 0) {
        setHighlightIndex((prev) => (prev - 1 + visibleMatches.length) % visibleMatches.length);
      }
      return;
    }
    if (e.key === 'Enter' && open) {
      if (visibleMatches.length > 0) {
        e.preventDefault();
        const picked = visibleMatches[highlightIndex] || visibleMatches[0];
        if (picked) {
          commitSelection(picked);
        }
      }
    }
  }

  const hasRightBadge = Boolean(selectedStudent) || query.trim().length > 0;

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          disabled={disabled}
          value={query}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          onChange={(e) => {
            const nextVal = e.target.value;
            onQueryChange(nextVal);
            setOpen(true);

            const exact = findExactTypedStudent(students, nextVal);
            if (exact) {
              onSelectStudent(exact);
            } else if (selectedStudent && nextVal !== selectedStudent.nama) {
              onSelectStudent(null);
            }
          }}
          placeholder={students.length === 0 ? emptyStudentsPlaceholder : placeholder}
          className={`w-full pl-9 ${
            hasRightBadge ? 'pr-24' : 'pr-9'
          } py-2.5 text-sm rounded-lg border ${
            selectedStudent
              ? 'border-teal-500 dark:border-teal-600 bg-teal-50/40 dark:bg-teal-950/25'
              : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800'
          } text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:opacity-60`}
        />

        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
          {selectedStudent && (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-teal-700 dark:bg-teal-600 text-white text-[10px] font-semibold select-none">
              <Check className="w-2.5 h-2.5" />
              <span>{selectedStudent.paralel || 'OK'}</span>
            </span>
          )}
          {(selectedStudent || query.trim().length > 0) && !disabled && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleClear}
              title={allClearedLabel || 'Hapus pilihan siswa'}
              aria-label={allClearedLabel || 'Hapus pilihan siswa'}
              className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setOpen((prev) => !prev);
              if (!open) inputRef.current?.focus();
            }}
            title="Buka daftar siswa"
            aria-label="Buka daftar siswa"
            className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {open && (
        <div className="absolute z-30 mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
          {students.length === 0 ? (
            <div className="px-3.5 py-3 text-xs text-slate-500 dark:text-slate-400">
              Belum ada data siswa. Admin perlu menjalankan <strong>Singkron Dasi</strong> pada menu{' '}
              <strong>Data Siswa</strong> terlebih dahulu.
            </div>
          ) : visibleMatches.length === 0 ? (
            <div className="px-3.5 py-3 text-xs text-slate-500 dark:text-slate-400">
              Tidak ada siswa yang cocok dengan pencarian &ldquo;<strong>{query}</strong>&rdquo;.
            </div>
          ) : (
            <>
              <div className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-[10.5px] text-slate-500 dark:text-slate-400">
                <span>
                  {allMatches.length > maxResults
                    ? `Menampilkan ${maxResults} dari ${allMatches.length} siswa cocok`
                    : `${allMatches.length} siswa ditemukan`}
                </span>
                {allClearedLabel && selectedStudent && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      onSelectStudent(null);
                      onQueryChange('');
                      setOpen(false);
                    }}
                    className="font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                  >
                    {allClearedLabel}
                  </button>
                )}
              </div>

              <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {visibleMatches.map((stu, idx) => {
                  const isSelected = stu.id === selectedStudentId;
                  const isHighlighted = idx === highlightIndex;
                  const metaParts: string[] = [];
                  if (showNisn) metaParts.push(`NISN: ${stu.nisn || '-'}`);
                  if (showParentInfo) {
                    metaParts.push(`Ayah: ${stu.ayahKandung || '-'}`);
                    if (stu.ibuKandung) metaParts.push(`Ibu: ${stu.ibuKandung}`);
                  }
                  return (
                    <button
                      key={stu.id}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setHighlightIndex(idx)}
                      onClick={() => commitSelection(stu)}
                      className={`w-full px-3.5 py-2 text-left flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-teal-50 dark:bg-teal-950/40'
                          : isHighlighted
                            ? 'bg-slate-100 dark:bg-slate-800'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                          {stu.nama}
                        </p>
                        {metaParts.length > 0 && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
                            {metaParts.join(' · ')}
                          </p>
                        )}
                      </div>
                      <span className="text-xs font-semibold text-teal-700 dark:text-teal-400 whitespace-nowrap shrink-0">
                        Kelas {stu.paralel || '-'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
