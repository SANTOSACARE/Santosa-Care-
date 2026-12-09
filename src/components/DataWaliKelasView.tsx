import { Check, Link2, Pencil, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import type { WaliKelas } from '../types.ts';
import { TablePaginationFooter, type PageSizeOption } from './TablePaginationFooter.tsx';
import { showCenterNotice } from '../utils/centerNotice.ts';

const DEFAULT_DASI_WALIKELAS_URL =
  'https://docs.google.com/spreadsheets/d/1zlyeqCO2QawsbC5ex00GfW42U_uOM_iyaAHkxcmJREI/edit?gid=931142905#gid=931142905';

interface DataWaliKelasViewProps {
  waliKelas: WaliKelas[];
  isAdmin: boolean;
  onSyncDasi: (sheetUrl?: string) => Promise<number>;
  onAddWaliKelas: (payload: Omit<WaliKelas, 'id'>) => Promise<void>;
  onUpdateWaliKelas: (id: string, payload: Omit<WaliKelas, 'id'>) => Promise<void>;
  onDeleteWaliKelas: (id: string) => Promise<void>;
  onBulkDeleteWaliKelas: (ids: string[]) => Promise<number>;
}

export function DataWaliKelasView({
  waliKelas,
  isAdmin,
  onSyncDasi,
  onAddWaliKelas,
  onUpdateWaliKelas,
  onDeleteWaliKelas,
  onBulkDeleteWaliKelas,
}: DataWaliKelasViewProps) {
  const [searchName, setSearchName] = useState('');
  const [selectedClass, setSelectedClass] = useState('ALL');
  const [syncing, setSyncing] = useState(false);
  const [deletingBulk, setDeletingBulk] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [errorMessage, setErrorMessage] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [showSourceInput, setShowSourceInput] = useState(false);
  const [sheetUrl, setSheetUrl] = useState(DEFAULT_DASI_WALIKELAS_URL);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(25);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editState, setEditState] = useState({ kelas: '', namaGuru: '', nuptk: '' });

  const [formState, setFormState] = useState({
    kelas: '',
    namaGuru: '',
    nuptk: '',
  });

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    for (const w of waliKelas) {
      if (w.kelas) set.add(w.kelas);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [waliKelas]);

  const filtered = useMemo(() => {
    const q = searchName.trim().toLowerCase();
    return waliKelas.filter((w) => {
      if (selectedClass !== 'ALL' && w.kelas !== selectedClass) return false;
      if (
        q &&
        !w.namaGuru.toLowerCase().includes(q) &&
        !w.nuptk.toLowerCase().includes(q) &&
        !w.kelas.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [waliKelas, selectedClass, searchName]);

  const effectiveLimit = pageSize === 'ALL' ? Math.max(1, filtered.length) : pageSize;
  const totalPages = pageSize === 'ALL' ? 1 : Math.max(1, Math.ceil(filtered.length / effectiveLimit));
  const currentPage = Math.min(page, totalPages);
  const pagedRows =
    pageSize === 'ALL'
      ? filtered
      : filtered.slice((currentPage - 1) * effectiveLimit, currentPage * effectiveLimit);

  const existingIdSet = useMemo(() => new Set(waliKelas.map((w) => w.id)), [waliKelas]);
  const activeSelectedIds = useMemo(
    () => selectedIds.filter((id) => existingIdSet.has(id)),
    [selectedIds, existingIdSet],
  );
  const selectedSet = useMemo(() => new Set(activeSelectedIds), [activeSelectedIds]);
  const allFilteredSelected =
    filtered.length > 0 && filtered.every((w) => selectedSet.has(w.id));
  const someFilteredSelected =
    filtered.some((w) => selectedSet.has(w.id)) && !allFilteredSelected;

  function toggleSelectAll() {
    if (allFilteredSelected) {
      const filteredSet = new Set(filtered.map((w) => w.id));
      setSelectedIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      const merged = new Set(activeSelectedIds);
      for (const w of filtered) merged.add(w.id);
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
      const deletedCount = await onBulkDeleteWaliKelas(activeSelectedIds);
      setSelectedIds([]);
      setPage(1);
      showCenterNotice(`${deletedCount} data wali kelas terpilih berhasil dihapus.`, {
        title: 'Berhasil Dihapus',
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal menghapus data wali kelas terpilih.',
      );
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
      showCenterNotice(
        `Singkron Dasi berhasil: ${count} data wali kelas berhasil dimuat dari spreadsheet.`,
        { title: 'Sinkronisasi Berhasil' },
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal sinkronisasi Dasi Wali Kelas.');
    } finally {
      setSyncing(false);
    }
  }

  async function handleAddSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMessage('');
    try {
      await onAddWaliKelas(formState);
      setFormState({ kelas: '', namaGuru: '', nuptk: '' });
      setShowAddForm(false);
      showCenterNotice('Data wali kelas berhasil ditambahkan.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal menambah wali kelas.');
    }
  }

  async function handleSaveEdit(id: string) {
    setErrorMessage('');
    try {
      await onUpdateWaliKelas(id, editState);
      setEditingId(null);
      showCenterNotice('Data wali kelas berhasil diperbarui.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal memperbarui wali kelas.');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
          Data Wali Kelas
        </h2>

        <div className="flex flex-wrap items-center gap-2.5">
          {isAdmin && activeSelectedIds.length > 0 && (
            <button
              type="button"
              disabled={deletingBulk}
              onClick={() => void handleBulkDelete()}
              title={`Hapus ${activeSelectedIds.length} data wali kelas terpilih`}
              aria-label={`Hapus ${activeSelectedIds.length} data wali kelas terpilih`}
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
              <span>{showAddForm ? 'Tutup Form' : 'Tambah Wali Kelas'}</span>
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
            URL Google Spreadsheet Sumber Dasi Wali Kelas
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
              onClick={() => setSheetUrl(DEFAULT_DASI_WALIKELAS_URL)}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              Reset Default
            </button>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Pastikan tab spreadsheet pada link di atas sudah berisi seluruh kelas (mis. 7A–9F) dan berstatus dapat diakses/dibaca.
          </p>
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
              Kelas
            </label>
            <input
              type="text"
              required
              placeholder="Contoh: 8F"
              value={formState.kelas}
              onChange={(e) => setFormState({ ...formState, kelas: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Nama Guru
            </label>
            <input
              type="text"
              required
              value={formState.namaGuru}
              onChange={(e) => setFormState({ ...formState, namaGuru: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              NUPTK / PegID
            </label>
            <input
              type="text"
              value={formState.nuptk}
              onChange={(e) => setFormState({ ...formState, nuptk: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
            />
          </div>
          <div className="md:col-span-3 flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
            >
              Simpan Wali Kelas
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
            placeholder="Cari berdasarkan nama guru atau NUPTK..."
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
        {pagedRows.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {waliKelas.length === 0
                ? 'Belum ada data wali kelas. Klik tombol "Singkron Dasi" untuk mengambil data dari Google Sheets Dasi.'
                : 'Tidak ada data wali kelas yang sesuai dengan filter.'}
            </p>
            {waliKelas.length === 0 && isAdmin && (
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
                  {activeSelectedIds.length} data wali kelas dipilih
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
                          aria-label="Pilih semua data wali kelas"
                          className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-teal-700 cursor-pointer align-middle"
                        />
                      </th>
                    )}
                    <th className="w-16">No</th>
                    <th className="w-32">Kelas</th>
                    <th className="min-w-[220px]">Nama Guru</th>
                    <th className="min-w-[160px]">NUPTK</th>
                    {isAdmin && <th className="text-right w-32">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 text-sm">
                  {pagedRows.map((wk, idx) => (
                    <tr
                      key={wk.id}
                      className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors ${
                        selectedSet.has(wk.id) ? 'bg-teal-50/60 dark:bg-teal-950/30' : ''
                      }`}
                    >
                      {isAdmin && (
                        <td className="text-center">
                          <input
                            type="checkbox"
                            checked={selectedSet.has(wk.id)}
                            onChange={() => toggleSelectRow(wk.id)}
                            aria-label={`Pilih ${wk.namaGuru}`}
                            className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-teal-700 cursor-pointer align-middle"
                          />
                        </td>
                      )}
                      <td className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                        {(pageSize === 'ALL' ? 0 : (currentPage - 1) * effectiveLimit) + idx + 1}
                      </td>
                      <td className="font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        {editingId === wk.id ? (
                          <input
                            type="text"
                            value={editState.kelas}
                            onChange={(e) => setEditState({ ...editState, kelas: e.target.value })}
                            className="w-20 px-2 py-1 text-xs rounded border border-teal-500 bg-white dark:bg-slate-800"
                          />
                        ) : (
                          wk.kelas
                        )}
                      </td>
                      <td className="font-medium text-slate-800 dark:text-slate-200">
                        {editingId === wk.id ? (
                          <input
                            type="text"
                            value={editState.namaGuru}
                            onChange={(e) =>
                              setEditState({ ...editState, namaGuru: e.target.value })
                            }
                            className="w-full px-2 py-1 text-xs rounded border border-teal-500 bg-white dark:bg-slate-800"
                          />
                        ) : (
                          wk.namaGuru
                        )}
                      </td>
                      <td className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                        {editingId === wk.id ? (
                          <input
                            type="text"
                            value={editState.nuptk}
                            onChange={(e) => setEditState({ ...editState, nuptk: e.target.value })}
                            className="w-full px-2 py-1 text-xs rounded border border-teal-500 bg-white dark:bg-slate-800"
                          />
                        ) : (
                          wk.nuptk || '-'
                        )}
                      </td>
                      {isAdmin && (
                        <td className="text-right">
                          <div className="inline-flex items-center gap-1">
                            {editingId === wk.id ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void handleSaveEdit(wk.id)}
                                  title="Simpan"
                                  className="p-1.5 rounded-md text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                                >
                                  <Check className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingId(null)}
                                  title="Batal"
                                  className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingId(wk.id);
                                    setEditState({
                                      kelas: wk.kelas,
                                      namaGuru: wk.namaGuru,
                                      nuptk: wk.nuptk,
                                    });
                                  }}
                                  title="Edit wali kelas"
                                  className="p-1.5 rounded-md text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void onDeleteWaliKelas(wk.id)}
                                  title="Hapus wali kelas"
                                  className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
                            )}
                          </div>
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
          totalUploaded={waliKelas.length}
          filteredCount={filtered.length}
          currentPage={currentPage}
          pageSize={pageSize}
          itemLabel="wali kelas"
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
