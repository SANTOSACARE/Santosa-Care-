import { Link2, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import type { Student } from '../types.ts';
import { TablePaginationFooter, type PageSizeOption } from './TablePaginationFooter.tsx';
import { showCenterNotice } from '../utils/centerNotice.ts';

const DEFAULT_DASI_SISWA_URL =
  'https://docs.google.com/spreadsheets/d/1zlyeqCO2QawsbC5ex00GfW42U_uOM_iyaAHkxcmJREI/edit?gid=0#gid=0';

interface DataSiswaViewProps {
  students: Student[];
  isAdmin: boolean;
  onSyncDasi: (sheetUrl?: string) => Promise<number>;
  onAddStudent: (payload: Omit<Student, 'id'>) => Promise<void>;
  onDeleteStudent: (id: string) => Promise<void>;
  onBulkDeleteStudents: (ids: string[]) => Promise<number>;
}

export function DataSiswaView({
  students,
  isAdmin,
  onSyncDasi,
  onAddStudent,
  onDeleteStudent,
  onBulkDeleteStudents,
}: DataSiswaViewProps) {
  const [searchName, setSearchName] = useState('');
  const [selectedClass, setSelectedClass] = useState('ALL');
  const [syncing, setSyncing] = useState(false);
  const [deletingBulk, setDeletingBulk] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [errorMessage, setErrorMessage] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [showSourceInput, setShowSourceInput] = useState(false);
  const [sheetUrl, setSheetUrl] = useState(DEFAULT_DASI_SISWA_URL);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(25);

  const [formState, setFormState] = useState({
    nama: '',
    jenisKelamin: 'L',
    paralel: '',
    nisn: '',
    tempatLahir: '',
    tanggalLahir: '',
    ayahKandung: '',
    ibuKandung: '',
    alamatKp: '',
  });

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    for (const s of students) {
      if (s.paralel) set.add(s.paralel);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [students]);

  const filtered = useMemo(() => {
    const q = searchName.trim().toLowerCase();
    return students.filter((s) => {
      if (selectedClass !== 'ALL' && s.paralel !== selectedClass) return false;
      if (q && !s.nama.toLowerCase().includes(q) && !s.nisn.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [students, selectedClass, searchName]);

  const effectiveLimit = pageSize === 'ALL' ? Math.max(1, filtered.length) : pageSize;
  const totalPages = pageSize === 'ALL' ? 1 : Math.max(1, Math.ceil(filtered.length / effectiveLimit));
  const currentPage = Math.min(page, totalPages);
  const pagedStudents =
    pageSize === 'ALL'
      ? filtered
      : filtered.slice((currentPage - 1) * effectiveLimit, currentPage * effectiveLimit);

  const existingIdSet = useMemo(() => new Set(students.map((s) => s.id)), [students]);
  const activeSelectedIds = useMemo(
    () => selectedIds.filter((id) => existingIdSet.has(id)),
    [selectedIds, existingIdSet],
  );
  const selectedSet = useMemo(() => new Set(activeSelectedIds), [activeSelectedIds]);
  const allFilteredSelected =
    filtered.length > 0 && filtered.every((s) => selectedSet.has(s.id));
  const someFilteredSelected =
    filtered.some((s) => selectedSet.has(s.id)) && !allFilteredSelected;

  function toggleSelectAll() {
    if (allFilteredSelected) {
      const filteredSet = new Set(filtered.map((s) => s.id));
      setSelectedIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      const merged = new Set(activeSelectedIds);
      for (const s of filtered) merged.add(s.id);
      setSelectedIds(Array.from(merged));
    }
  }

  function toggleSelectRow(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  async function handleBulkDelete() {
    if (activeSelectedIds.length === 0) return;
    setDeletingBulk(true);
    setErrorMessage('');
    try {
      const deletedCount = await onBulkDeleteStudents(activeSelectedIds);
      setSelectedIds([]);
      setPage(1);
      showCenterNotice(`${deletedCount} data siswa terpilih berhasil dihapus.`, {
        title: 'Berhasil Dihapus',
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal menghapus data siswa terpilih.');
    } finally {
      setDeletingBulk(false);
    }
  }

  async function handleSync() {
    setSyncing(true);
    setErrorMessage('');
    try {
      const count = await onSyncDasi(sheetUrl.trim() || undefined);
      setSelectedClass('ALL');
      setSearchName('');
      setPage(1);
      showCenterNotice(`Singkron Dasi berhasil: ${count} data siswa diperbarui dari spreadsheet.`, {
        title: 'Sinkronisasi Berhasil',
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal melakukan sinkronisasi Dasi.');
    } finally {
      setSyncing(false);
    }
  }

  async function handleAddSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMessage('');
    try {
      await onAddStudent({
        ...formState,
        ttl: [formState.tempatLahir, formState.tanggalLahir].filter(Boolean).join(', '),
      });
      setFormState({
        nama: '',
        jenisKelamin: 'L',
        paralel: '',
        nisn: '',
        tempatLahir: '',
        tanggalLahir: '',
        ayahKandung: '',
        ibuKandung: '',
        alamatKp: '',
      });
      setShowAddForm(false);
      showCenterNotice('Data siswa berhasil ditambahkan.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal menambah siswa.');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
          Data Siswa
        </h2>

        <div className="flex flex-wrap items-center gap-2.5">
          {isAdmin && activeSelectedIds.length > 0 && (
            <button
              type="button"
              disabled={deletingBulk}
              onClick={() => void handleBulkDelete()}
              title={`Hapus ${activeSelectedIds.length} data siswa terpilih`}
              aria-label={`Hapus ${activeSelectedIds.length} data siswa terpilih`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <Trash2 className="w-4 h-4" />
              <span>{deletingBulk ? 'Menghapus...' : `Hapus (${activeSelectedIds.length})`}</span>
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowSourceInput((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Sumber Dasi</span>
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {showAddForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>{showAddForm ? 'Tutup Form' : 'Tambah Siswa'}</span>
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              disabled={syncing}
              onClick={() => void handleSync()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'Menyinkronkan...' : 'Singkron Dasi'}</span>
            </button>
          )}
        </div>
      </div>

      {showSourceInput && isAdmin && (
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            URL Google Spreadsheet Sumber Dasi Siswa
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={sheetUrl}
              onChange={(e) => setSheetUrl(e.target.value)}
              className="flex-1 px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={() => setSheetUrl(DEFAULT_DASI_SISWA_URL)}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              Reset Default
            </button>
          </div>
        </div>
      )}

      {errorMessage && (
        <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs font-medium text-red-700 dark:text-red-300">
          {errorMessage}
        </div>
      )}

      {showAddForm && isAdmin && (
        <form
          onSubmit={handleAddSubmit}
          className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 grid grid-cols-1 md:grid-cols-3 gap-4"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Nama Lengkap
            </label>
            <input
              type="text"
              required
              value={formState.nama}
              onChange={(e) => setFormState({ ...formState, nama: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Jenis Kelamin
            </label>
            <select
              value={formState.jenisKelamin}
              onChange={(e) => setFormState({ ...formState, jenisKelamin: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              <option value="L">Laki-laki (L)</option>
              <option value="P">Perempuan (P)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Paralel / Kelas
            </label>
            <input
              type="text"
              required
              placeholder="Contoh: 7A"
              value={formState.paralel}
              onChange={(e) => setFormState({ ...formState, paralel: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              NISN
            </label>
            <input
              type="text"
              value={formState.nisn}
              onChange={(e) => setFormState({ ...formState, nisn: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Tempat Lahir
            </label>
            <input
              type="text"
              value={formState.tempatLahir}
              onChange={(e) => setFormState({ ...formState, tempatLahir: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Tanggal Lahir
            </label>
            <input
              type="text"
              placeholder="Contoh: 12 Mei 2012"
              value={formState.tanggalLahir}
              onChange={(e) => setFormState({ ...formState, tanggalLahir: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Ayah Kandung
            </label>
            <input
              type="text"
              value={formState.ayahKandung}
              onChange={(e) => setFormState({ ...formState, ayahKandung: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Ibu Kandung
            </label>
            <input
              type="text"
              value={formState.ibuKandung}
              onChange={(e) => setFormState({ ...formState, ibuKandung: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Alamat KP
            </label>
            <input
              type="text"
              value={formState.alamatKp}
              onChange={(e) => setFormState({ ...formState, alamatKp: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="md:col-span-3 flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
            >
              Simpan Data Siswa
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="p-4 rounded-xl border border-teal-200/70 dark:border-teal-900/50 bg-white dark:bg-slate-900 motif-religi flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchName}
            onChange={(e) => {
              setSearchName(e.target.value);
              setPage(1);
            }}
            placeholder="Cari berdasarkan nama siswa atau NISN..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>
        <select
          value={selectedClass}
          onChange={(e) => {
            setSelectedClass(e.target.value);
            setPage(1);
          }}
          aria-label="Filter berdasarkan kelas"
          className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 sm:w-48"
        >
          <option value="ALL">Semua Kelas</option>
          {classOptions.map((cls) => (
            <option key={cls} value={cls}>
              Kelas {cls}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 motif-religi overflow-hidden">
        {pagedStudents.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {students.length === 0
                ? 'Belum ada data siswa. Klik tombol "Singkron Dasi" di kanan atas untuk mengimpor data dari Google Sheets Dasi.'
                : 'Tidak ada siswa yang sesuai dengan filter pencarian.'}
            </p>
            {students.length === 0 && isAdmin && (
              <button
                type="button"
                disabled={syncing}
                onClick={() => void handleSync()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
                <span>Singkron Dasi</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {isAdmin && activeSelectedIds.length > 0 && (
              <div className="px-4 py-2.5 border-b border-red-200 dark:border-red-900/50 bg-red-50/90 dark:bg-red-950/35 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-semibold text-red-800 dark:text-red-200 tabular-nums">
                  {activeSelectedIds.length} data siswa dipilih
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-red-200 dark:border-red-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Batal</span>
                  </button>
                  <button
                    type="button"
                    disabled={deletingBulk}
                    onClick={() => void handleBulkDelete()}
                    title="Hapus semua data terpilih"
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{deletingBulk ? 'Menghapus...' : 'Hapus Terpilih'}</span>
                  </button>
                </div>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-left table-religi">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {isAdmin && (
                      <th className="w-12 text-center">
                        <input
                          type="checkbox"
                          checked={allFilteredSelected}
                          ref={(el) => {
                            if (el) el.indeterminate = someFilteredSelected;
                          }}
                          onChange={toggleSelectAll}
                          title="Pilih semua data"
                          aria-label="Pilih semua data siswa"
                          className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-teal-700 cursor-pointer align-middle"
                        />
                      </th>
                    )}
                    <th className="w-14">No</th>
                    <th className="min-w-[190px]">Nama</th>
                    <th className="whitespace-nowrap">JK</th>
                    <th className="whitespace-nowrap">Paralel</th>
                    <th className="whitespace-nowrap">NISN</th>
                    <th className="min-w-[180px]">Tempat, Tanggal Lahir</th>
                    <th className="min-w-[140px]">Ayah Kandung</th>
                    <th className="min-w-[140px]">Ibu Kandung</th>
                    <th className="min-w-[200px]">Alamat KP</th>
                    {isAdmin && <th className="text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 text-sm">
                  {pagedStudents.map((stu, idx) => (
                    <tr
                      key={stu.id}
                      className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors ${
                        selectedSet.has(stu.id) ? 'bg-teal-50/60 dark:bg-teal-950/30' : ''
                      }`}
                    >
                      {isAdmin && (
                        <td className="text-center">
                          <input
                            type="checkbox"
                            checked={selectedSet.has(stu.id)}
                            onChange={() => toggleSelectRow(stu.id)}
                            aria-label={`Pilih ${stu.nama}`}
                            className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-teal-700 cursor-pointer align-middle"
                          />
                        </td>
                      )}
                      <td className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                        {(pageSize === 'ALL' ? 0 : (currentPage - 1) * effectiveLimit) + idx + 1}
                      </td>
                      <td className="font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        {stu.nama}
                      </td>
                      <td className="text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {stu.jenisKelamin || '-'}
                      </td>
                      <td className="font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {stu.paralel || '-'}
                      </td>
                      <td className="font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {stu.nisn || '-'}
                      </td>
                      <td className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {stu.ttl || [stu.tempatLahir, stu.tanggalLahir].filter(Boolean).join(', ') || '-'}
                      </td>
                      <td className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {stu.ayahKandung || '-'}
                      </td>
                      <td className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {stu.ibuKandung || '-'}
                      </td>
                      <td className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 max-w-xs truncate" title={stu.alamatKp}>
                        {stu.alamatKp || '-'}
                      </td>
                      {isAdmin && (
                        <td className="text-right">
                          <button
                            type="button"
                            onClick={() => void onDeleteStudent(stu.id)}
                            title="Hapus siswa"
                            className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        <TablePaginationFooter
          totalUploaded={students.length}
          filteredCount={filtered.length}
          currentPage={currentPage}
          pageSize={pageSize}
          itemLabel="siswa"
          onPageChange={(nextPage) => setPage(nextPage)}
          onPageSizeChange={(nextSize) => {
            setPageSize(nextSize);
            setPage(1);
          }}
        />
      </div>
    </div>
  );
}
