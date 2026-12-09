import { Eraser, FileDown, PenTool, Printer } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import type {
  AppSettings,
  HandlingStatus,
  SchoolProfile,
  ViolationCategory,
  ViolationRecord,
} from '../types.ts';
import { formatShortSlashDate, todayTitimangsa } from '../utils/dateFormat.ts';
import { exportReportPdf } from '../utils/reportPdf.ts';
import { KopSekolahHeader } from './KopSekolahHeader.tsx';

interface ReportViewProps {
  violations: ViolationRecord[];
  schoolProfile: SchoolProfile;
  appSettings: AppSettings;
}

const ROMAN_LEVEL_MAP: Record<string, string> = {
  VII: '7',
  VIII: '8',
  IX: '9',
  X: '10',
  XI: '11',
  XII: '12',
};

function extractClassLevel(kelas: string): string | null {
  const cleaned = (kelas || '').trim().toUpperCase();
  if (!cleaned) return null;

  const digitMatch = cleaned.match(/^(?:KELAS\s*)?(\d{1,2})(?=$|[^0-9])/);
  if (digitMatch) {
    return digitMatch[1];
  }

  const romanMatch = cleaned.match(/^(?:KELAS\s*)?(VIII|VII|XII|XI|IX|X)(?=$|[\s.\-_0-9A-Z])/);
  if (romanMatch) {
    return ROMAN_LEVEL_MAP[romanMatch[1]] || null;
  }

  return null;
}

interface ReportSignaturePadProps {
  label: string;
  signerName: string;
  value?: string;
  onChange: (dataUrl: string) => void;
}

function ReportSignaturePad({ label, signerName, value, onChange }: ReportSignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const hasStrokeRef = useRef(false);
  const [editing, setEditing] = useState(!value);

  useEffect(() => {
    if (!value) {
      setEditing(true);
    }
  }, [value]);

  function getCoords(e: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * canvas.width) / rect.width,
      y: ((e.clientY - rect.top) * canvas.height) / rect.height,
    };
  }

  function handleDown(e: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const { x, y } = getCoords(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0f172a';
  }

  function handleMove(e: PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    hasStrokeRef.current = true;
  }

  function handleUp(e: PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const canvas = canvasRef.current;
    if (canvas) {
      if (canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
      if (hasStrokeRef.current) {
        onChange(canvas.toDataURL('image/png'));
      }
    }
  }

  function handleClear() {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    hasStrokeRef.current = false;
    onChange('');
    setEditing(true);
  }

  return (
    <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">{label}</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {signerName || '-'}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {value ? (
            <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-semibold">
              Terisi
            </span>
          ) : (
            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[10px] font-semibold">
              Kosong
            </span>
          )}
          <button
            type="button"
            onClick={handleClear}
            title={`Ulangi ${label}`}
            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            <Eraser className="w-3 h-3" />
            <span>Ulangi</span>
          </button>
        </div>
      </div>

      {value && !editing ? (
        <div
          onClick={() => setEditing(true)}
          title="Klik untuk tanda tangan ulang"
          className="h-24 rounded border border-emerald-200 dark:border-emerald-800 bg-slate-50 flex items-center justify-center p-2 cursor-pointer hover:border-teal-400"
        >
          <img
            src={value}
            alt={label}
            className="max-h-full max-w-full object-contain"
          />
        </div>
      ) : (
        <div className="relative rounded border border-dashed border-slate-300 dark:border-slate-600 bg-white overflow-hidden">
          <canvas
            ref={canvasRef}
            width={340}
            height={110}
            onPointerDown={handleDown}
            onPointerMove={handleMove}
            onPointerUp={handleUp}
            onPointerCancel={handleUp}
            className="w-full h-24 touch-none cursor-crosshair block bg-white"
          />
          {!value && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <span className="text-[11px] text-slate-400">Goreskan {label} di sini</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const REPORT_SIG_STORAGE_KEY = 'santosa_report_signatures_v1';

interface ReportSignatureSettings {
  kepalaTtdMode: 'auto' | 'manual';
  ttdKepalaManual: string;
  ttdBpBk: string;
}

export function ReportView({ violations, schoolProfile, appSettings }: ReportViewProps) {
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [angkatanFilter, setAngkatanFilter] = useState('ALL');
  const [kelasFilter, setKelasFilter] = useState('ALL');
  const [kategoriFilter, setKategoriFilter] = useState<'ALL' | ViolationCategory>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | HandlingStatus>('ALL');
  const [exportingPdf, setExportingPdf] = useState(false);
  const [pdfError, setPdfError] = useState('');

  const [sigSettings, setSigSettings] = useState<ReportSignatureSettings>(() => {
    const defaultMode: 'auto' | 'manual' = schoolProfile.stempelTtdDataUrl ? 'auto' : 'manual';
    try {
      const saved = window.localStorage.getItem(REPORT_SIG_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<ReportSignatureSettings>;
        return {
          kepalaTtdMode:
            parsed.kepalaTtdMode === 'auto' || parsed.kepalaTtdMode === 'manual'
              ? parsed.kepalaTtdMode
              : defaultMode,
          ttdKepalaManual: parsed.ttdKepalaManual || '',
          ttdBpBk: parsed.ttdBpBk || '',
        };
      }
    } catch {
      // ignore storage errors
    }
    return {
      kepalaTtdMode: defaultMode,
      ttdKepalaManual: '',
      ttdBpBk: '',
    };
  });

  function updateSigSettings(
    updater: (prev: ReportSignatureSettings) => ReportSignatureSettings,
  ) {
    setSigSettings((prev) => {
      const next = updater(prev);
      try {
        window.localStorage.setItem(REPORT_SIG_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  }

  const effectiveKepalaSignature =
    sigSettings.kepalaTtdMode === 'auto'
      ? schoolProfile.stempelTtdDataUrl
      : sigSettings.ttdKepalaManual;

  const levelOptions = useMemo(() => {
    const set = new Set<string>(['7', '8', '9']);
    for (const v of violations) {
      const lvl = extractClassLevel(v.studentSnapshot.kelas);
      if (lvl) set.add(lvl);
    }
    return Array.from(set).sort((a, b) => Number(a) - Number(b));
  }, [violations]);

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    for (const v of violations) {
      const cls = v.studentSnapshot.kelas;
      if (!cls) continue;
      if (angkatanFilter !== 'ALL' && extractClassLevel(cls) !== angkatanFilter) {
        continue;
      }
      set.add(cls);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [violations, angkatanFilter]);

  const filtered = useMemo(() => {
    return violations.filter((v) => {
      if (dateFrom && v.tanggal < dateFrom) return false;
      if (dateTo && v.tanggal > dateTo) return false;
      if (angkatanFilter !== 'ALL' && extractClassLevel(v.studentSnapshot.kelas) !== angkatanFilter) {
        return false;
      }
      if (kelasFilter !== 'ALL' && v.studentSnapshot.kelas !== kelasFilter) return false;
      if (kategoriFilter !== 'ALL' && v.kategori !== kategoriFilter) return false;
      if (statusFilter !== 'ALL' && v.status !== statusFilter) return false;
      return true;
    });
  }, [violations, dateFrom, dateTo, angkatanFilter, kelasFilter, kategoriFilter, statusFilter]);

  const breakdown = useMemo(() => {
    return {
      total: filtered.length,
      ringan: filtered.filter((v) => v.kategori === 'Ringan').length,
      sedang: filtered.filter((v) => v.kategori === 'Sedang').length,
      berat: filtered.filter((v) => v.kategori === 'Berat').length,
      selesai: filtered.filter((v) => v.status === 'Selesai Ditangani').length,
      proses: filtered.filter((v) => v.status === 'Proses Penanganan').length,
      belum: filtered.filter((v) => v.status === 'Belum Ditangani').length,
    };
  }, [filtered]);

  async function handleExportPdf() {
    setExportingPdf(true);
    setPdfError('');
    try {
      await exportReportPdf(filtered, breakdown, schoolProfile, {
        appName: appSettings.appName,
        dateFrom,
        dateTo,
        angkatanFilter,
        kelasFilter,
        kategoriFilter,
        statusFilter,
        kotaTitimangsa: appSettings.defaultKotaTitimangsa || 'Garut',
        ttdKepala: effectiveKepalaSignature,
        ttdBpBk: sigSettings.ttdBpBk,
      });
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'Gagal membuat file PDF laporan.');
    } finally {
      setExportingPdf(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Report &amp; Rekapitulasi BP/BK
          </h2>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={exportingPdf || filtered.length === 0}
            onClick={() => void handleExportPdf()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <FileDown className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <span>{exportingPdf ? 'Membuat PDF...' : 'Unduh PDF'}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak Laporan</span>
          </button>
        </div>
      </div>

      {pdfError && (
        <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs font-medium text-red-700 dark:text-red-300 no-print">
          {pdfError}
        </div>
      )}

      {/* Filters */}
      <div className="p-4 rounded-xl border border-teal-200/80 dark:border-teal-900/50 bg-white dark:bg-slate-900 motif-religi grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4 no-print">
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
            Dari Tanggal
          </label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
            Sampai Tanggal
          </label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
            Kelas Angkatan
          </label>
          <select
            value={angkatanFilter}
            onChange={(e) => {
              setAngkatanFilter(e.target.value);
              setKelasFilter('ALL');
            }}
            className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-medium"
          >
            <option value="ALL">Semua Angkatan</option>
            {levelOptions.map((lvl) => (
              <option key={lvl} value={lvl}>
                Kelas {lvl}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
            Kelas (Paralel)
          </label>
          <select
            value={kelasFilter}
            onChange={(e) => setKelasFilter(e.target.value)}
            className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          >
            <option value="ALL">
              {angkatanFilter === 'ALL'
                ? 'Semua Kelas'
                : `Semua Kelas ${angkatanFilter} (Paralel)`}
            </option>
            {classOptions.map((c) => (
              <option key={c} value={c}>
                Kelas {c}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
            Kategori
          </label>
          <select
            value={kategoriFilter}
            onChange={(e) => setKategoriFilter(e.target.value as 'ALL' | ViolationCategory)}
            className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          >
            <option value="ALL">Semua Kategori</option>
            <option value="Ringan">Ringan</option>
            <option value="Sedang">Sedang</option>
            <option value="Berat">Berat</option>
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
            Status Penanganan
          </label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | HandlingStatus)}
            className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          >
            <option value="ALL">Semua Status</option>
            <option value="Belum Ditangani">Belum Ditangani</option>
            <option value="Proses Penanganan">Proses Penanganan</option>
            <option value="Selesai Ditangani">Selesai Ditangani</option>
          </select>
        </div>
      </div>

      {/* Pengaturan Tanda Tangan Sebelum Cetak / Unduh PDF */}
      <div className="p-4 sm:p-5 rounded-xl border border-teal-200/80 dark:border-teal-900/50 bg-white dark:bg-slate-900 motif-religi space-y-4 no-print">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <PenTool className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800 dark:text-slate-100">
              Pengaturan Tanda Tangan Sebelum Cetak / Unduh PDF
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              TTD Kepala Sekolah:
            </span>
            <label className="inline-flex items-center gap-2 text-xs text-slate-800 dark:text-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={sigSettings.kepalaTtdMode === 'auto'}
                onChange={() =>
                  updateSigSettings((prev) => ({
                    ...prev,
                    kepalaTtdMode: 'auto',
                  }))
                }
                className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer"
              />
              <span>
                <strong>Otomatis</strong>{' '}
                <span className="text-slate-500 dark:text-slate-400">(Profil Sekolah)</span>
              </span>
            </label>

            <label className="inline-flex items-center gap-2 text-xs text-slate-800 dark:text-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={sigSettings.kepalaTtdMode === 'manual'}
                onChange={() =>
                  updateSigSettings((prev) => ({
                    ...prev,
                    kepalaTtdMode: 'manual',
                  }))
                }
                className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer"
              />
              <span>
                <strong>Manual</strong>{' '}
                <span className="text-slate-500 dark:text-slate-400">(Tanda tangan langsung)</span>
              </span>
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sigSettings.kepalaTtdMode === 'auto' ? (
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                    TTD Kepala Madrasah (Otomatis)
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {schoolProfile.namaKepala || 'Kepala Madrasah'}
                  </p>
                </div>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                    schoolProfile.stempelTtdDataUrl
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {schoolProfile.stempelTtdDataUrl ? 'Otomatis' : 'Belum diunggah'}
                </span>
              </div>
              <div className="h-24 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 flex items-center justify-center p-2">
                {schoolProfile.stempelTtdDataUrl ? (
                  <img
                    src={schoolProfile.stempelTtdDataUrl}
                    alt="Stempel & TTD Kepala Madrasah"
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <span className="text-[11px] text-amber-700 text-center px-2">
                    Belum ada Stempel &amp; TTD Kepala di Profil Sekolah. Silakan unggah terlebih
                    dahulu atau pilih mode Manual.
                  </span>
                )}
              </div>
            </div>
          ) : (
            <ReportSignaturePad
              label="TTD Kepala Madrasah (Manual)"
              signerName={schoolProfile.namaKepala || 'Kepala Madrasah'}
              value={sigSettings.ttdKepalaManual}
              onChange={(url) =>
                updateSigSettings((prev) => ({
                  ...prev,
                  ttdKepalaManual: url,
                }))
              }
            />
          )}

          <ReportSignaturePad
            label="TTD Koordinator BP/BK"
            signerName={schoolProfile.namaBpBk || 'Koordinator BP/BK'}
            value={sigSettings.ttdBpBk}
            onChange={(url) =>
              updateSigSettings((prev) => ({
                ...prev,
                ttdBpBk: url,
              }))
            }
          />
        </div>
      </div>

      {/* Printable Report Sheet */}
      <div className="rounded-xl border border-teal-200/80 dark:border-teal-900/50 bg-white dark:bg-slate-900 motif-religi p-6 sm:p-8 print-only-container">
        <div className="hidden print:block">
          <KopSekolahHeader profile={schoolProfile} />
        </div>

        <div className="mb-5 text-center">
          <h3 className="font-display text-base font-bold uppercase tracking-wide text-slate-900 dark:text-white print:text-black">
            Laporan Rekapitulasi Pelanggaran &amp; Konseling Siswa
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 print:text-black mt-1 tabular-nums">
            {schoolProfile.namaMadrasah || 'Madrasah'} · Periode:{' '}
            {dateFrom ? formatShortSlashDate(dateFrom) : 'Awal'} s.d.{' '}
            {dateTo ? formatShortSlashDate(dateTo) : 'Sekarang'}
            {kelasFilter !== 'ALL'
              ? ` · Kelas ${kelasFilter}`
              : angkatanFilter !== 'ALL'
                ? ` · Kelas ${angkatanFilter} (Semua Paralel)`
                : ''}
          </p>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-4 mb-6 text-center">
          {[
            {
              label: 'Total Kasus',
              value: breakdown.total,
              tone: 'border-teal-200 dark:border-teal-900/60 bg-teal-50/70 dark:bg-teal-950/35 text-teal-800 dark:text-teal-300',
            },
            {
              label: 'Ringan',
              value: breakdown.ringan,
              tone: 'border-sky-200 dark:border-sky-900/60 bg-sky-50/70 dark:bg-sky-950/35 text-sky-800 dark:text-sky-300',
            },
            {
              label: 'Sedang',
              value: breakdown.sedang,
              tone: 'border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/35 text-amber-800 dark:text-amber-300',
            },
            {
              label: 'Berat',
              value: breakdown.berat,
              tone: 'border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/35 text-rose-800 dark:text-rose-300',
            },
            {
              label: 'Selesai',
              value: breakdown.selesai,
              tone: 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-300',
            },
            {
              label: 'Proses',
              value: breakdown.proses,
              tone: 'border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/70 dark:bg-indigo-950/35 text-indigo-800 dark:text-indigo-300',
            },
            {
              label: 'Belum',
              value: breakdown.belum,
              tone: 'border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/35 text-red-800 dark:text-red-300',
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className={`p-3 rounded-xl border ${stat.tone} motif-religi print:border-slate-400 print:bg-white`}
            >
              <div className="font-display text-lg font-bold tabular-nums print:text-black">
                {stat.value}
              </div>
              <div className="text-[11px] font-medium opacity-85 print:text-black">
                {stat.label}
              </div>
            </div>
          ))}
        </div>

        {/* Report Table */}
        {filtered.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Tidak ada data pelanggaran sesuai filter laporan.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left table-religi text-xs">
              <thead>
                <tr className="border-y border-slate-300 dark:border-slate-700 print:bg-slate-100 text-slate-700 dark:text-slate-200 print:text-black font-semibold">
                  <th className="w-14">No</th>
                  <th className="min-w-[110px]">Tanggal</th>
                  <th className="min-w-[180px]">Nama Siswa</th>
                  <th className="min-w-[96px]">Kelas</th>
                  <th className="min-w-[110px]">Kategori</th>
                  <th className="min-w-[200px]">Jenis Pelanggaran</th>
                  <th className="min-w-[210px]">Keterangan</th>
                  <th className="min-w-[140px]">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 print:divide-slate-300">
                {filtered.map((item, idx) => (
                  <tr key={item.id}>
                    <td className="font-mono tabular-nums">{idx + 1}</td>
                    <td className="font-mono tabular-nums whitespace-nowrap">
                      {formatShortSlashDate(item.tanggal)}
                    </td>
                    <td className="font-medium text-slate-900 dark:text-white print:text-black">
                      {item.studentSnapshot.nama}
                    </td>
                    <td className="whitespace-nowrap">{item.studentSnapshot.kelas || '-'}</td>
                    <td className="whitespace-nowrap">{item.kategori}</td>
                    <td>{item.jenisPelanggaran}</td>
                    <td>{item.keterangan || '-'}</td>
                    <td className="whitespace-nowrap font-medium">{item.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Print Signature Footer */}
        <div className="hidden print:grid grid-cols-2 gap-10 mt-10 text-xs text-black font-serif">
          <div>
            <p>Mengetahui,</p>
            <p>Kepala Madrasah</p>
            <div className="h-16 flex items-center justify-start my-1">
              {effectiveKepalaSignature && (
                <img
                  src={effectiveKepalaSignature}
                  alt="TTD Kepala Madrasah"
                  className="max-h-14 max-w-36 object-contain"
                />
              )}
            </div>
            <p className="font-bold underline">{schoolProfile.namaKepala || '......................'}</p>
            <p>NUPTK. {schoolProfile.nuptkKepala || '-'}</p>
          </div>
          <div>
            <p>{todayTitimangsa(appSettings.defaultKotaTitimangsa || 'Garut')}</p>
            <p>Koordinator BP/BK</p>
            <div className="h-16 flex items-center justify-start my-1">
              {sigSettings.ttdBpBk && (
                <img
                  src={sigSettings.ttdBpBk}
                  alt="TTD Koordinator BP/BK"
                  className="max-h-14 max-w-36 object-contain"
                />
              )}
            </div>
            <p className="font-bold underline">{schoolProfile.namaBpBk || '......................'}</p>
            <p>NUPTK. {schoolProfile.nuptkBpBk || '-'}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
