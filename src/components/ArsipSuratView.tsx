import {
  Archive,
  ArrowDownLeft,
  ArrowUpRight,
  FileDown,
  Hash,
  Plus,
  Save,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import type {
  AppSettings,
  ArchivedLetterRecord,
  ArchivedLetterSource,
  LetterDirection,
  SchoolProfile,
} from '../types.ts';
import { readPdfFileAsDataUrl } from '../utils/api.ts';
import {
  downloadArchivedLetterPdf,
  exportLetterArchiveRegisterPdf,
} from '../utils/archiveLetterPdf.ts';
import { formatShortSlashDate, nowHm, todayYmd } from '../utils/dateFormat.ts';
import {
  formatOfficialNomorSurat,
  formatSequenceUrut,
  parseNomorUrutSequence,
} from '../utils/letterNumbering.ts';
import { TablePaginationFooter, type PageSizeOption } from './TablePaginationFooter.tsx';
import { showCenterNotice } from '../utils/centerNotice.ts';

interface ArsipSuratViewProps {
  letterArchive: ArchivedLetterRecord[];
  nextLetterSeq: number;
  schoolProfile: SchoolProfile;
  appSettings: AppSettings;
  onUpdateNumbering: (payload: {
    nextLetterNumber: number;
    defaultNomorPrefix: string;
    defaultKotaTitimangsa: string;
  }) => Promise<void>;
  onCreateManualArchive: (payload: {
    sequenceNumber: number;
    rawNomorUrut: string;
    nomorSurat: string;
    tanggal: string;
    waktu: string;
    nama: string;
    kelas?: string;
    statusSurat: LetterDirection;
    perihal: string;
    sourceType: 'manual';
    keterangan?: string;
    attachmentPdfDataUrl?: string;
  }) => Promise<ArchivedLetterRecord>;
  onDeleteArchivedLetter: (id: string) => Promise<void>;
  onBulkDeleteArchivedLetters: (ids: string[]) => Promise<number>;
}

function getSourceBadge(sourceType: ArchivedLetterSource): { label: string; cls: string } {
  switch (sourceType) {
    case 'pemanggilan':
      return {
        label: 'Administrasi · Pemanggilan',
        cls: 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800',
      };
    case 'perjanjian':
      return {
        label: 'Dokumen Perjanjian · SP',
        cls: 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800',
      };
    case 'pengunduran_diri':
      return {
        label: 'Administrasi · Pengunduran Diri',
        cls: 'bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800',
      };
    case 'bap':
      return {
        label: 'Input Pelanggaran · BAP',
        cls: 'bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800',
      };
    case 'konsultasi':
      return {
        label: 'Konsultasi Siswa',
        cls: 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
      };
    default:
      return {
        label: 'Input Manual',
        cls: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700',
      };
  }
}

export function ArsipSuratView({
  letterArchive,
  nextLetterSeq,
  schoolProfile,
  appSettings,
  onUpdateNumbering,
  onCreateManualArchive,
  onDeleteArchivedLetter,
  onBulkDeleteArchivedLetters,
}: ArsipSuratViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | LetterDirection>('ALL');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | ArchivedLetterSource>('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(25);

  // Automatic numbering & letter default settings state
  const [kotaInput, setKotaInput] = useState(appSettings.defaultKotaTitimangsa || 'Garut');
  const [prefixInput, setPrefixInput] = useState(appSettings.defaultNomorPrefix || '');
  const [nextNumInput, setNextNumInput] = useState<number>(nextLetterSeq);
  const [savingNumbering, setSavingNumbering] = useState(false);
  const [numberingErr, setNumberingErr] = useState('');

  // Add manual Masuk / Keluar modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [manualStatus, setManualStatus] = useState<LetterDirection>('Masuk');
  const [manualUseAutoNo, setManualUseAutoNo] = useState(true);
  const [manualNomor, setManualNomor] = useState(() => formatSequenceUrut(nextLetterSeq));
  const [manualTanggal, setManualTanggal] = useState(todayYmd());
  const [manualWaktu, setManualWaktu] = useState(nowHm());
  const [manualNama, setManualNama] = useState('');
  const [manualPerihal, setManualPerihal] = useState('');
  const [manualKeterangan, setManualKeterangan] = useState('');
  const [manualPdfDataUrl, setManualPdfDataUrl] = useState('');
  const [manualPdfName, setManualPdfName] = useState('');
  const [savingManual, setSavingManual] = useState(false);
  const [manualErr, setManualErr] = useState('');

  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [exportingRegister, setExportingRegister] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deletingBulk, setDeletingBulk] = useState(false);
  const [bulkError, setBulkError] = useState('');

  useEffect(() => {
    setKotaInput(appSettings.defaultKotaTitimangsa || 'Garut');
  }, [appSettings.defaultKotaTitimangsa]);

  useEffect(() => {
    setPrefixInput(appSettings.defaultNomorPrefix || '');
  }, [appSettings.defaultNomorPrefix]);

  useEffect(() => {
    setNextNumInput(nextLetterSeq);
    if (manualUseAutoNo) {
      setManualNomor(formatSequenceUrut(nextLetterSeq));
    }
  }, [nextLetterSeq, manualUseAutoNo]);

  const sortedArchive = useMemo(() => {
    return [...letterArchive].sort((a, b) => {
      const cmpDate = `${b.tanggal} ${b.waktu}`.localeCompare(`${a.tanggal} ${a.waktu}`);
      if (cmpDate !== 0) return cmpDate;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
  }, [letterArchive]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortedArchive.filter((item) => {
      if (statusFilter !== 'ALL' && item.statusSurat !== statusFilter) return false;
      if (sourceFilter !== 'ALL' && item.sourceType !== sourceFilter) return false;
      if (q) {
        const srcLabel = getSourceBadge(item.sourceType).label;
        const hay = `${item.nomorSurat} ${item.nama} ${item.kelas || ''} ${item.perihal} ${srcLabel} ${item.keterangan || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sortedArchive, statusFilter, sourceFilter, search]);

  const counts = useMemo(() => {
    return {
      total: letterArchive.length,
      masuk: letterArchive.filter((a) => a.statusSurat === 'Masuk').length,
      keluar: letterArchive.filter((a) => a.statusSurat === 'Keluar').length,
    };
  }, [letterArchive]);

  const effectiveLimit = pageSize === 'ALL' ? Math.max(1, filtered.length) : pageSize;
  const totalPages =
    pageSize === 'ALL' ? 1 : Math.max(1, Math.ceil(filtered.length / effectiveLimit));
  const currentPage = Math.min(page, totalPages);
  const paged =
    pageSize === 'ALL'
      ? filtered
      : filtered.slice((currentPage - 1) * effectiveLimit, currentPage * effectiveLimit);

  const filteredIdSet = useMemo(() => new Set(filtered.map((item) => item.id)), [filtered]);
  const activeSelectedIds = useMemo(
    () => selectedIds.filter((id) => filteredIdSet.has(id)),
    [selectedIds, filteredIdSet],
  );
  const selectedSet = useMemo(() => new Set(activeSelectedIds), [activeSelectedIds]);
  const allPageSelected = paged.length > 0 && paged.every((item) => selectedSet.has(item.id));
  const somePageSelected = paged.some((item) => selectedSet.has(item.id)) && !allPageSelected;

  function toggleSelectPageAll() {
    if (allPageSelected) {
      const pageIdSet = new Set(paged.map((item) => item.id));
      setSelectedIds((prev) => prev.filter((id) => !pageIdSet.has(id)));
    } else {
      const merged = new Set(activeSelectedIds);
      for (const item of paged) merged.add(item.id);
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
    setBulkError('');
    try {
      await onBulkDeleteArchivedLetters(activeSelectedIds);
      setSelectedIds([]);
    } catch (err) {
      setBulkError(err instanceof Error ? err.message : 'Gagal menghapus arsip surat terpilih.');
    } finally {
      setDeletingBulk(false);
    }
  }

  async function handleSaveNumbering(e: FormEvent) {
    e.preventDefault();
    setSavingNumbering(true);
    setNumberingErr('');
    try {
      const nextKota = kotaInput.trim() || 'Garut';
      await onUpdateNumbering({
        nextLetterNumber: Math.max(1, Math.floor(Number(nextNumInput) || 1)),
        defaultNomorPrefix: prefixInput.trim(),
        defaultKotaTitimangsa: nextKota,
      });
      showCenterNotice(
        `Pengaturan bawaan surat disimpan (Tempat/Kota: ${nextKota}). Nomor urut berikutnya di semua menu: ${formatSequenceUrut(
          nextNumInput,
        )}.`,
      );
    } catch (err) {
      setNumberingErr(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan surat & penomoran.');
    } finally {
      setSavingNumbering(false);
    }
  }

  async function handlePdfUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setManualErr('');
    try {
      const dataUrl = await readPdfFileAsDataUrl(file);
      setManualPdfDataUrl(dataUrl);
      setManualPdfName(file.name);
    } catch (err) {
      setManualErr(err instanceof Error ? err.message : 'Gagal membaca file PDF.');
    } finally {
      e.target.value = '';
    }
  }

  async function handleSubmitManual(e: FormEvent) {
    e.preventDefault();
    if (!manualNomor.trim() || !manualNama.trim() || !manualPerihal.trim()) {
      setManualErr('Nomor surat, nama, dan perihal wajib diisi.');
      return;
    }
    setSavingManual(true);
    setManualErr('');
    try {
      const fullNomor = manualUseAutoNo
        ? formatOfficialNomorSurat(manualNomor, appSettings.defaultNomorPrefix)
        : manualNomor.trim();
      const seq = manualUseAutoNo ? parseNomorUrutSequence(manualNomor) : 0;

      await onCreateManualArchive({
        sequenceNumber: seq,
        rawNomorUrut: manualNomor.trim(),
        nomorSurat: fullNomor,
        tanggal: manualTanggal,
        waktu: manualWaktu || nowHm(),
        nama: manualNama.trim(),
        statusSurat: manualStatus,
        perihal: manualPerihal.trim(),
        sourceType: 'manual',
        keterangan: manualKeterangan.trim(),
        attachmentPdfDataUrl: manualPdfDataUrl || undefined,
      });

      setShowAddModal(false);
      setManualNama('');
      setManualPerihal('');
      setManualKeterangan('');
      setManualPdfDataUrl('');
      setManualPdfName('');
      showCenterNotice('Arsip surat berhasil disimpan.');
    } catch (err) {
      setManualErr(err instanceof Error ? err.message : 'Gagal menyimpan arsip surat.');
    } finally {
      setSavingManual(false);
    }
  }

  async function handleDownloadItemPdf(item: ArchivedLetterRecord) {
    setDownloadingId(item.id);
    try {
      await downloadArchivedLetterPdf(item, schoolProfile, appSettings);
    } finally {
      setDownloadingId(null);
    }
  }

  async function handleExportRegister() {
    setExportingRegister(true);
    try {
      await exportLetterArchiveRegisterPdf(filtered, schoolProfile, appSettings);
    } finally {
      setExportingRegister(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Arsip Surat Masuk &amp; Keluar
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Rekapitulasi otomatis seluruh aktivitas surat keluar &amp; masuk dari setiap menu beserta
            nomor surat berurutan otomatis.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {activeSelectedIds.length > 0 && (
            <button
              type="button"
              disabled={deletingBulk}
              onClick={() => void handleBulkDelete()}
              title={`Hapus ${activeSelectedIds.length} arsip surat terpilih`}
              aria-label={`Hapus ${activeSelectedIds.length} arsip surat terpilih`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <Trash2 className="w-4 h-4" />
              <span>{deletingBulk ? 'Menghapus...' : `Hapus (${activeSelectedIds.length})`}</span>
            </button>
          )}

          <button
            type="button"
            disabled={exportingRegister}
            onClick={() => void handleExportRegister()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-60"
          >
            <FileDown className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <span>{exportingRegister ? 'Membuat PDF...' : 'Unduh Rekap PDF'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setManualErr('');
              setManualUseAutoNo(true);
              setManualNomor(formatSequenceUrut(nextLetterSeq));
              setManualTanggal(todayYmd());
              setManualWaktu(nowHm());
              setShowAddModal(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Catat Surat Masuk / Keluar</span>
          </button>
        </div>
      </div>

      {/* Pengaturan Bawaan Surat: Tempat (Kota Titimangsa) & Penomoran Surat Otomatis */}
      <form
        onSubmit={handleSaveNumbering}
        className="p-4 sm:p-5 rounded-xl border border-teal-200/80 dark:border-teal-900/50 bg-white dark:bg-slate-900 motif-religi space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
          <div className="flex items-center gap-2">
            <Hash className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Pengaturan Bawaan Surat, Tempat &amp; Nomor Surat Otomatis (Berlaku untuk Semua Menu)
            </h3>
          </div>
          <span className="px-2.5 py-1 rounded-md bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 text-xs font-mono font-bold text-teal-800 dark:text-teal-300 tabular-nums">
            Nomor Berikutnya: #{formatSequenceUrut(nextLetterSeq)}
          </span>
        </div>

        {numberingErr && (
          <div className="p-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs font-medium text-red-700 dark:text-red-300">
            {numberingErr}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
          <div className="md:col-span-3">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Tempat / Kota Titimangsa Default
            </label>
            <input
              type="text"
              maxLength={80}
              value={kotaInput}
              onChange={(e) => setKotaInput(e.target.value)}
              placeholder="Contoh: Garut"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
            <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-1">
              Otomatis muncul pada titimangsa surat &amp; dokumen cetak.
            </p>
          </div>

          <div className="md:col-span-4">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Kode Instansi Nomor Surat (Nomor Urut di Awal)
            </label>
            <input
              type="text"
              maxLength={120}
              value={prefixInput}
              onChange={(e) => setPrefixInput(e.target.value)}
              placeholder="Contoh: MTs.10.06.2.0012/PP.01.1/"
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
            <p className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400 mt-1 truncate">
              Contoh semua menu: {formatOfficialNomorSurat(formatSequenceUrut(nextNumInput), prefixInput)}
            </p>
          </div>

          <div className="md:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Nomor Urut Berikutnya
            </label>
            <input
              type="number"
              min={1}
              max={999999}
              required
              value={nextNumInput}
              onChange={(e) => setNextNumInput(Math.max(1, Number.parseInt(e.target.value || '1', 10) || 1))}
              className="w-full px-3 py-2 text-xs font-mono font-bold rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
            />
          </div>

          <div className="md:col-span-3 md:pt-5">
            <button
              type="submit"
              disabled={savingNumbering}
              className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingNumbering ? 'Menyimpan...' : 'Terapkan Pengaturan'}</span>
            </button>
          </div>
        </div>
      </form>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-4 rounded-xl border border-teal-200/80 dark:border-teal-900/50 bg-white dark:bg-slate-900 motif-religi flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Total Arsip Surat
            </p>
            <p className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {counts.total}
            </p>
          </div>
          <Archive className="w-7 h-7 text-teal-700 dark:text-teal-400 opacity-80" />
        </div>

        <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/25 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
              Surat Masuk
            </p>
            <p className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {counts.masuk}
            </p>
          </div>
          <ArrowDownLeft className="w-7 h-7 text-emerald-700 dark:text-emerald-400 opacity-85" />
        </div>

        <div className="p-4 rounded-xl border border-sky-200 dark:border-sky-900/60 bg-sky-50/50 dark:bg-sky-950/25 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-sky-800 dark:text-sky-300">
              Surat Keluar
            </p>
            <p className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {counts.keluar}
            </p>
          </div>
          <ArrowUpRight className="w-7 h-7 text-sky-700 dark:text-sky-400 opacity-85" />
        </div>
      </div>

      {/* Filter Bar */}
      <div className="p-4 rounded-xl border border-teal-200/80 dark:border-teal-900/50 bg-white dark:bg-slate-900 motif-religi grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Cari nomor surat, nama, atau perihal..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as 'ALL' | LetterDirection);
            setPage(1);
          }}
          className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
        >
          <option value="ALL">Semua Status (Masuk &amp; Keluar)</option>
          <option value="Masuk">Surat Masuk</option>
          <option value="Keluar">Surat Keluar</option>
        </select>

        <select
          value={sourceFilter}
          onChange={(e) => {
            setSourceFilter(e.target.value as 'ALL' | ArchivedLetterSource);
            setPage(1);
          }}
          className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
        >
          <option value="ALL">Semua Sumber Surat</option>
          <option value="pemanggilan">Administrasi · Pemanggilan Ortu</option>
          <option value="pengunduran_diri">Administrasi · Pengunduran Diri</option>
          <option value="perjanjian">Dokumen Perjanjian (SP 1/2/3)</option>
          <option value="bap">Input Pelanggaran (BAP)</option>
          <option value="konsultasi">Konsultasi Siswa</option>
          <option value="manual">Input Manual Masuk / Keluar</option>
        </select>
      </div>

      {/* Main Archive Table: Checkbox, No, Nomor Surat, Waktu, Nama, Status Surat, Perihal, Sumber Surat, Aksi */}
      <div className="rounded-xl border border-teal-200/80 dark:border-teal-900/50 bg-white dark:bg-slate-900 motif-religi overflow-hidden">
        {bulkError && (
          <div className="m-4 p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs font-medium text-red-700 dark:text-red-300">
            {bulkError}
          </div>
        )}

        {activeSelectedIds.length > 0 && (
          <div className="px-4 py-2.5 bg-red-50/80 dark:bg-red-950/30 border-b border-red-200 dark:border-red-900/60 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-red-800 dark:text-red-200">
              {activeSelectedIds.length} surat dipilih
            </span>
            <button
              type="button"
              disabled={deletingBulk}
              onClick={() => void handleBulkDelete()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{deletingBulk ? 'Menghapus...' : `Hapus (${activeSelectedIds.length})`}</span>
            </button>
          </div>
        )}

        {paged.length === 0 ? (
          <div className="p-12 text-center space-y-2 text-sm text-slate-500 dark:text-slate-400">
            <p className="font-semibold text-slate-700 dark:text-slate-200">
              Belum ada data arsip surat sesuai filter.
            </p>
            <p className="text-xs">
              Setiap pembuatan, cetak, atau unduh PDF surat dari menu Administrasi, Surat
              Pengunduran Diri, Dokumen Perjanjian (SP), Input Pelanggaran (BAP), maupun catatan
              manual langsung masuk otomatis ke sini.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left table-religi text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 font-semibold">
                  <th className="w-10 text-center">
                    <input
                      type="checkbox"
                      aria-label="Pilih semua surat di halaman ini"
                      checked={allPageSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = somePageSelected;
                      }}
                      onChange={toggleSelectPageAll}
                      className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-teal-700 focus:ring-teal-600 cursor-pointer align-middle"
                    />
                  </th>
                  <th className="w-12">No</th>
                  <th className="min-w-[175px]">Nomor Surat</th>
                  <th className="min-w-[105px]">Waktu</th>
                  <th className="min-w-[155px]">Nama</th>
                  <th className="min-w-[115px]">Status Surat</th>
                  <th className="min-w-[210px]">Perihal</th>
                  <th className="min-w-[165px]">Sumber Surat</th>
                  <th className="min-w-[195px] text-right">Aksi (Salinan File PDF Surat)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {paged.map((item, idx) => {
                  const src = getSourceBadge(item.sourceType);
                  const isMasuk = item.statusSurat === 'Masuk';
                  const isChecked = selectedSet.has(item.id);
                  return (
                    <tr
                      key={item.id}
                      className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors ${
                        isChecked ? 'bg-red-50/40 dark:bg-red-950/20' : ''
                      }`}
                    >
                      <td className="text-center">
                        <input
                          type="checkbox"
                          aria-label={`Pilih surat ${item.nomorSurat}`}
                          checked={isChecked}
                          onChange={() => toggleSelectRow(item.id)}
                          className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-teal-700 focus:ring-teal-600 cursor-pointer align-middle"
                        />
                      </td>
                      <td className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {(pageSize === 'ALL' ? 0 : (currentPage - 1) * effectiveLimit) + idx + 1}
                      </td>
                      <td className="font-mono font-semibold text-slate-900 dark:text-white">
                        {item.nomorSurat}
                      </td>
                      <td className="font-mono tabular-nums whitespace-nowrap">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {formatShortSlashDate(item.tanggal)}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {item.waktu || '08:00'} WIB
                        </div>
                      </td>
                      <td>
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {item.nama}
                        </div>
                        {item.kelas && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Kelas {item.kelas}
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md border text-[11px] font-bold ${
                            isMasuk
                              ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                              : 'border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300'
                          }`}
                        >
                          {isMasuk ? (
                            <ArrowDownLeft className="w-3 h-3" />
                          ) : (
                            <ArrowUpRight className="w-3 h-3" />
                          )}
                          <span>Surat {item.statusSurat}</span>
                        </span>
                      </td>
                      <td>
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {item.perihal}
                        </div>
                      </td>
                      <td className="whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-semibold ${src.cls}`}
                        >
                          {src.label}
                        </span>
                      </td>
                      <td className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={downloadingId === item.id}
                            onClick={() => void handleDownloadItemPdf(item)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                          >
                            <FileDown className="w-3.5 h-3.5" />
                            <span>
                              {downloadingId === item.id ? 'Membuat...' : 'Salinan PDF'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void onDeleteArchivedLetter(item.id)}
                            title="Hapus dari arsip"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <TablePaginationFooter
          totalUploaded={letterArchive.length}
          filteredCount={filtered.length}
          currentPage={currentPage}
          pageSize={pageSize}
          itemLabel="arsip surat"
          onPageChange={(nextPage) => setPage(nextPage)}
          onPageSizeChange={(nextSize) => {
            setPageSize(nextSize);
            setPage(1);
          }}
        />
      </div>

      {/* Modal Tambah Arsip Surat Manual (Surat Masuk / Surat Keluar) */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
              <span className="text-sm font-semibold">Catat Surat Masuk / Keluar</span>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitManual} className="p-5 space-y-4">
              {manualErr && (
                <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs font-medium text-red-700 dark:text-red-300">
                  {manualErr}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Status Surat
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {(['Masuk', 'Keluar'] as const).map((dir) => (
                    <button
                      key={dir}
                      type="button"
                      onClick={() => setManualStatus(dir)}
                      className={`py-2 px-3 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                        manualStatus === dir
                          ? dir === 'Masuk'
                            ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                            : 'border-sky-600 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300'
                          : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {dir === 'Masuk' ? (
                        <ArrowDownLeft className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      )}
                      <span>Surat {dir}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Nomor Surat
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={manualUseAutoNo}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setManualUseAutoNo(checked);
                        if (checked) {
                          setManualNomor(formatSequenceUrut(nextLetterSeq));
                        }
                      }}
                      className="w-3.5 h-3.5 rounded border-slate-300 text-teal-700"
                    />
                    <span>Nomor Otomatis (#{formatSequenceUrut(nextLetterSeq)})</span>
                  </label>
                </div>
                <input
                  type="text"
                  required
                  value={manualNomor}
                  onChange={(e) => setManualNomor(e.target.value)}
                  placeholder={
                    manualUseAutoNo
                      ? formatSequenceUrut(nextLetterSeq)
                      : 'Masukkan nomor surat lengkap (mis. 045/DISDIK/2026)'
                  }
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
                {manualUseAutoNo && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-mono">
                    Format: {formatOfficialNomorSurat(manualNomor, appSettings.defaultNomorPrefix)}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Tanggal Surat
                  </label>
                  <input
                    type="date"
                    required
                    value={manualTanggal}
                    onChange={(e) => setManualTanggal(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Waktu
                  </label>
                  <input
                    type="time"
                    required
                    value={manualWaktu}
                    onChange={(e) => setManualWaktu(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama ({manualStatus === 'Masuk' ? 'Pengirim / Siswa' : 'Tujuan / Siswa'})
                </label>
                <input
                  type="text"
                  required
                  value={manualNama}
                  onChange={(e) => setManualNama(e.target.value)}
                  placeholder="Contoh: Dinas Pendidikan / Orang Tua Siswa..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Perihal Surat
                </label>
                <input
                  type="text"
                  required
                  value={manualPerihal}
                  onChange={(e) => setManualPerihal(e.target.value)}
                  placeholder="Contoh: Permohonan Izin / Undangan Rapat / Pemberitahuan..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Keterangan (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={manualKeterangan}
                  onChange={(e) => setManualKeterangan(e.target.value)}
                  placeholder="Catatan tambahan..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Lampiran File PDF Surat (Opsional)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{manualPdfName ? 'Ganti File PDF' : 'Upload File PDF'}</span>
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      className="hidden"
                      onChange={(e) => void handlePdfUpload(e)}
                    />
                  </label>
                  {manualPdfName && (
                    <span className="text-xs text-emerald-700 dark:text-emerald-300 font-medium truncate max-w-[220px]">
                      {manualPdfName}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingManual}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingManual ? 'Menyimpan...' : 'Simpan Arsip Surat'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
