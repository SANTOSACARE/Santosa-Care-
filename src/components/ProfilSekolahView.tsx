import { Save, Trash2, Upload } from 'lucide-react';
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import type { SchoolProfile } from '../types.ts';
import { readImageFileAsDataUrl } from '../utils/api.ts';
import { showCenterNotice } from '../utils/centerNotice.ts';

interface ProfilSekolahViewProps {
  profile: SchoolProfile;
  isAdmin: boolean;
  onSaveProfile: (profile: SchoolProfile) => Promise<void>;
}

export function ProfilSekolahView({
  profile,
  isAdmin,
  onSaveProfile,
}: ProfilSekolahViewProps) {
  const [form, setForm] = useState<SchoolProfile>(profile);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setForm(profile);
  }, [profile]);

  async function handleFileUpload(
    field: 'kopSekolahDataUrl' | 'logoDataUrl' | 'stempelTtdDataUrl',
    e: ChangeEvent<HTMLInputElement>,
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const dataUrl = await readImageFileAsDataUrl(file);
      setForm((prev) => ({ ...prev, [field]: dataUrl }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membaca file gambar.');
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await onSaveProfile(form);
      showCenterNotice('Profil sekolah berhasil disimpan.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan profil sekolah.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
          Profil Sekolah &amp; Pejabat Penandatangan
        </h2>
      </div>

      {error && (
        <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs font-medium text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Identitas & Pejabat */}
        <div className="p-5 sm:p-6 rounded-xl border border-teal-200/80 dark:border-teal-900/50 bg-teal-50/35 dark:bg-teal-950/20 motif-religi grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Nama Madrasah / Sekolah
            </label>
            <input
              type="text"
              required
              disabled={!isAdmin}
              value={form.namaMadrasah}
              onChange={(e) => setForm({ ...form, namaMadrasah: e.target.value })}
              placeholder="Contoh: MTs Santosa"
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Nama Kepala Madrasah
            </label>
            <input
              type="text"
              disabled={!isAdmin}
              value={form.namaKepala}
              onChange={(e) => setForm({ ...form, namaKepala: e.target.value })}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              NUPTK Kepala Madrasah
            </label>
            <input
              type="text"
              disabled={!isAdmin}
              value={form.nuptkKepala}
              onChange={(e) => setForm({ ...form, nuptkKepala: e.target.value })}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Nama Wakamad Kesiswaan
            </label>
            <input
              type="text"
              disabled={!isAdmin}
              value={form.namaKesiswaan}
              onChange={(e) => setForm({ ...form, namaKesiswaan: e.target.value })}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              NUPTK Kesiswaan
            </label>
            <input
              type="text"
              disabled={!isAdmin}
              value={form.nuptkKesiswaan}
              onChange={(e) => setForm({ ...form, nuptkKesiswaan: e.target.value })}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Nama Koordinator BP/BK
            </label>
            <input
              type="text"
              disabled={!isAdmin}
              value={form.namaBpBk}
              onChange={(e) => setForm({ ...form, namaBpBk: e.target.value })}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              NUPTK BP/BK
            </label>
            <input
              type="text"
              disabled={!isAdmin}
              value={form.nuptkBpBk}
              onChange={(e) => setForm({ ...form, nuptkBpBk: e.target.value })}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono disabled:opacity-60"
            />
          </div>
        </div>

        {/* Upload Aset Visual (Kop, Logo, Stempel & TTD) */}
        <div className="p-5 sm:p-6 rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/35 dark:bg-emerald-950/20 motif-religi grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              key: 'kopSekolahDataUrl' as const,
              label: 'Upload Kop Sekolah (JPG/PNG)',
              hint: 'Gambar kop surat resmi madrasah',
            },
            {
              key: 'logoDataUrl' as const,
              label: 'Upload Logo Sekolah (JPG/PNG)',
              hint: 'Logo madrasah / instansi',
            },
            {
              key: 'stempelTtdDataUrl' as const,
              label: 'Upload Stempel & TTD Kepala (JPG/PNG)',
              hint: 'Digunakan pada tanda tangan surat resmi',
            },
          ].map((slot) => (
            <div key={slot.key} className="space-y-2.5 flex flex-col">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {slot.label}
              </span>
              <div className="h-32 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-center p-2 overflow-hidden">
                {form[slot.key] ? (
                  <img
                    src={form[slot.key]}
                    alt={slot.label}
                    referrerPolicy="no-referrer"
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <span className="text-xs text-slate-400 text-center px-2">{slot.hint}</span>
                )}
              </div>

              {isAdmin && (
                <div className="flex items-center gap-2">
                  <label className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Pilih File</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/jpg"
                      className="hidden"
                      onChange={(e) => void handleFileUpload(slot.key, e)}
                    />
                  </label>
                  {form[slot.key] && (
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, [slot.key]: '' })}
                      title="Hapus gambar"
                      className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-500 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        {isAdmin && (
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Menyimpan...' : 'Simpan Profil Sekolah'}</span>
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
