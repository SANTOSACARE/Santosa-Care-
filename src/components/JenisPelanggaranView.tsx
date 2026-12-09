import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import type { ViolationCategory, ViolationType } from '../types.ts';
import { showCenterNotice } from '../utils/centerNotice.ts';

interface JenisPelanggaranViewProps {
  violationTypes: ViolationType[];
  isAdmin: boolean;
  onCreateType: (kategori: ViolationCategory, nama: string) => Promise<void>;
  onUpdateType: (id: string, kategori: ViolationCategory, nama: string) => Promise<void>;
  onDeleteType: (id: string) => Promise<void>;
  onBulkDeleteTypes: (ids: string[]) => Promise<number>;
}

const CATEGORIES: ViolationCategory[] = ['Ringan', 'Sedang', 'Berat'];

export function JenisPelanggaranView({
  violationTypes,
  isAdmin,
  onCreateType,
  onUpdateType,
  onDeleteType,
  onBulkDeleteTypes,
}: JenisPelanggaranViewProps) {
  const [activeCategory, setActiveCategory] = useState<ViolationCategory>('Ringan');
  const [newNama, setNewNama] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingNama, setEditingNama] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingBulk, setDeletingBulk] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [error, setError] = useState('');

  const itemsInCategory = useMemo(
    () => violationTypes.filter((v) => v.kategori === activeCategory),
    [violationTypes, activeCategory],
  );

  const counts = useMemo(() => {
    return {
      Ringan: violationTypes.filter((v) => v.kategori === 'Ringan').length,
      Sedang: violationTypes.filter((v) => v.kategori === 'Sedang').length,
      Berat: violationTypes.filter((v) => v.kategori === 'Berat').length,
    };
  }, [violationTypes]);

  const categoryIdSet = useMemo(
    () => new Set(itemsInCategory.map((v) => v.id)),
    [itemsInCategory],
  );
  const activeSelectedIds = useMemo(
    () => selectedIds.filter((id) => categoryIdSet.has(id)),
    [selectedIds, categoryIdSet],
  );
  const selectedSet = useMemo(() => new Set(activeSelectedIds), [activeSelectedIds]);
  const allCategorySelected =
    itemsInCategory.length > 0 && itemsInCategory.every((v) => selectedSet.has(v.id));
  const someCategorySelected =
    itemsInCategory.some((v) => selectedSet.has(v.id)) && !allCategorySelected;

  function toggleSelectAll() {
    if (allCategorySelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(itemsInCategory.map((v) => v.id));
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
    setError('');
    try {
      await onBulkDeleteTypes(activeSelectedIds);
      setSelectedIds([]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menghapus jenis pelanggaran terpilih.',
      );
    } finally {
      setDeletingBulk(false);
    }
  }

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    if (!newNama.trim()) return;
    setSaving(true);
    setError('');
    try {
      await onCreateType(activeCategory, newNama.trim());
      setNewNama('');
      showCenterNotice('Jenis pelanggaran berhasil disimpan.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambah jenis pelanggaran.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveEdit(id: string) {
    if (!editingNama.trim()) return;
    setSaving(true);
    setError('');
    try {
      await onUpdateType(id, activeCategory, editingNama.trim());
      setEditingId(null);
      setEditingNama('');
      showCenterNotice('Jenis pelanggaran berhasil diperbarui.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui jenis pelanggaran.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
          Input Jenis Pelanggaran
        </h2>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/80">
          {CATEGORIES.map((cat) => {
            const active = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setActiveCategory(cat);
                  setEditingId(null);
                  setSelectedIds([]);
                }}
                className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Kategori {cat} ({counts[cat]})
              </button>
            );
          })}
        </div>

        {isAdmin && activeSelectedIds.length > 0 && (
          <button
            type="button"
            disabled={deletingBulk}
            onClick={() => void handleBulkDelete()}
            title={`Hapus ${activeSelectedIds.length} jenis pelanggaran terpilih`}
            aria-label={`Hapus ${activeSelectedIds.length} jenis pelanggaran terpilih`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <Trash2 className="w-4 h-4" />
            <span>{deletingBulk ? 'Menghapus...' : `Hapus (${activeSelectedIds.length})`}</span>
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs font-medium text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Add Violation Type Form */}
      {isAdmin && (
        <form
          onSubmit={handleAdd}
          className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row items-stretch sm:items-end gap-3"
        >
          <div className="flex-1">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Tambah Jenis Pelanggaran Kategori {activeCategory}
            </label>
            <input
              type="text"
              required
              value={newNama}
              onChange={(e) => setNewNama(e.target.value)}
              placeholder={`Tuliskan jenis pelanggaran kategori ${activeCategory.toLowerCase()}...`}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            <span>Simpan Jenis</span>
          </button>
        </form>
      )}

      {/* List */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 motif-religi overflow-hidden">
        {itemsInCategory.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Belum ada jenis pelanggaran untuk kategori {activeCategory}.
          </div>
        ) : (
          <>
            {isAdmin && activeSelectedIds.length > 0 && (
              <div className="px-4 py-2.5 border-b border-red-200 dark:border-red-900/50 bg-red-50/90 dark:bg-red-950/35 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-semibold text-red-800 dark:text-red-200 tabular-nums">
                  {activeSelectedIds.length} jenis pelanggaran dipilih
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
                          checked={allCategorySelected}
                          ref={(el) => {
                            if (el) el.indeterminate = someCategorySelected;
                          }}
                          onChange={toggleSelectAll}
                          title="Pilih semua data"
                          aria-label="Pilih semua jenis pelanggaran"
                          className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-teal-700 cursor-pointer align-middle"
                        />
                      </th>
                    )}
                    <th className="w-16">No</th>
                    <th className="w-36">Kategori</th>
                    <th className="min-w-[260px]">Jenis Pelanggaran</th>
                    {isAdmin && <th className="text-right w-32">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 text-sm">
                  {itemsInCategory.map((item, idx) => (
                    <tr
                      key={item.id}
                      className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors ${
                        selectedSet.has(item.id) ? 'bg-teal-50/60 dark:bg-teal-950/30' : ''
                      }`}
                    >
                      {isAdmin && (
                        <td className="text-center">
                          <input
                            type="checkbox"
                            checked={selectedSet.has(item.id)}
                            onChange={() => toggleSelectRow(item.id)}
                            aria-label={`Pilih ${item.nama}`}
                            className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-teal-700 cursor-pointer align-middle"
                          />
                        </td>
                      )}
                      <td className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                        {idx + 1}
                      </td>
                      <td>
                        <span
                          className={`text-xs font-semibold ${
                            item.kategori === 'Berat'
                              ? 'text-red-700 dark:text-red-400'
                              : item.kategori === 'Sedang'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-teal-700 dark:text-teal-400'
                          }`}
                        >
                          {item.kategori}
                        </span>
                      </td>
                      <td className="text-slate-800 dark:text-slate-200 font-medium">
                        {editingId === item.id ? (
                          <input
                            type="text"
                            value={editingNama}
                            onChange={(e) => setEditingNama(e.target.value)}
                            className="w-full px-2.5 py-1 text-sm rounded-md border border-teal-500 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                          />
                        ) : (
                          item.nama
                        )}
                      </td>
                      {isAdmin && (
                        <td className="text-right">
                          <div className="inline-flex items-center gap-1">
                            {editingId === item.id ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void handleSaveEdit(item.id)}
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
                                    setEditingId(item.id);
                                    setEditingNama(item.nama);
                                  }}
                                  title="Edit"
                                  className="p-1.5 rounded-md text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void onDeleteType(item.id)}
                                  title="Hapus"
                                  className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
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
      </div>
    </div>
  );
}
