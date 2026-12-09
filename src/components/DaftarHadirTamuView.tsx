import {
  Eraser,
  FileDown,
  Plus,
  Printer,
  Search,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import type {
  AppSettings,
  GuestAttendanceRecord,
  GuestAttendeeRelation,
  GuestSourceType,
  SchoolProfile,
  Student,
} from '../types.ts';
import { formatShortSlashDate, nowHm, todayTitimangsa, todayYmd } from '../utils/dateFormat.ts';
import { exportGuestAttendancePdf } from '../utils/guestAttendancePdf.ts';
import { KopSekolahHeader } from './KopSekolahHeader.tsx';
import { StudentSearchPicker } from './StudentSearchPicker.tsx';
import { TablePaginationFooter, type PageSizeOption } from './TablePaginationFooter.tsx';
import { showCenterNotice } from '../utils/centerNotice.ts';

interface DaftarHadirTamuViewProps {
  students: Student[];
  records: GuestAttendanceRecord[];
  schoolProfile: SchoolProfile;
  appSettings: AppSettings;
  onCreateRecord: (payload: {
    tanggal: string;
    waktu: string;
    sourceType: GuestSourceType;
    studentId?: string;
    nama: string;
    pekerjaan: string;
    kelas: string;
    tujuan: string;
    tindakLanjut?: string;
    ayah?: string;
    ibu?: string;
    yangHadir?: GuestAttendeeRelation;
    namaWali?: string;
    namaYangHadir?: string;
    signatureDataUrl: string;
  }) => Promise<void>;
  onDeleteRecord: (id: string) => Promise<void>;
}

const ATTENDEE_OPTIONS: GuestAttendeeRelation[] = ['Ayah', 'Ibu', 'Wali'];

export function DaftarHadirTamuView({
  students,
  records,
  schoolProfile,
  appSettings,
  onCreateRecord,
  onDeleteRecord,
}: DaftarHadirTamuViewProps) {
  // Separated Category Tab: 'siswa' vs 'selain_siswa'
  const [activeCategory, setActiveCategory] = useState<GuestSourceType>('siswa');

  const [showForm, setShowForm] = useState(false);
  const [tanggal, setTanggal] = useState(todayYmd());
  const [waktu, setWaktu] = useState(nowHm());

  // Shared automatic student picker
  const [studentQuery, setStudentQuery] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');

  // Siswa-specific fields
  const [tindakLanjut, setTindakLanjut] = useState('');

  // Selain Siswa-specific fields
  const [yangHadir, setYangHadir] = useState<GuestAttendeeRelation>('Ayah');
  const [namaWali, setNamaWali] = useState('');

  // Shared Keperluan (stored in tujuan)
  const [keperluan, setKeperluan] = useState('');

  // Signature pad
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const hasStrokeRef = useRef(false);
  const [hasSignature, setHasSignature] = useState(false);

  // Table filter & pagination
  const [searchFilter, setSearchFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(25);

  const [saving, setSaving] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [error, setError] = useState('');

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) || null,
    [students, selectedStudentId],
  );

  // Split all records strictly between Siswa and Selain Siswa
  const siswaAllRecords = useMemo(
    () => records.filter((r) => r.sourceType === 'siswa'),
    [records],
  );
  const selainSiswaAllRecords = useMemo(
    () => records.filter((r) => r.sourceType !== 'siswa'),
    [records],
  );

  const activeCategoryRecords = activeCategory === 'siswa' ? siswaAllRecords : selainSiswaAllRecords;

  const filteredRecords = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    return activeCategoryRecords.filter((r) => {
      if (dateFrom && r.tanggal < dateFrom) return false;
      if (dateTo && r.tanggal > dateTo) return false;
      if (q) {
        const haystack = [
          r.nama,
          r.kelas,
          r.tujuan,
          r.tindakLanjut || '',
          r.ayah || '',
          r.ibu || '',
          r.yangHadir || '',
          r.namaWali || '',
          r.namaYangHadir || '',
          r.pekerjaan || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [activeCategoryRecords, searchFilter, dateFrom, dateTo]);

  // Rekapitulasi per active category (computed from filteredRecords so dates/search match printed report)
  const siswaRecap = useMemo(() => {
    const uniqueStudents = new Set(filteredRecords.map((r) => r.studentId || r.nama)).size;
    const withFollowUp = filteredRecords.filter(
      (r) => (r.tindakLanjut || '').trim() !== '' && r.tindakLanjut !== '-',
    ).length;
    const byClassMap = new Map<string, number>();
    for (const r of filteredRecords) {
      const cls = r.kelas || '-';
      byClassMap.set(cls, (byClassMap.get(cls) || 0) + 1);
    }
    const byClass = Array.from(byClassMap.entries()).sort((a, b) => b[1] - a[1]);
    return {
      total: filteredRecords.length,
      uniqueStudents,
      withFollowUp,
      withoutFollowUp: Math.max(0, filteredRecords.length - withFollowUp),
      byClass,
    };
  }, [filteredRecords]);

  const selainSiswaRecap = useMemo(() => {
    let ayahCount = 0;
    let ibuCount = 0;
    let waliCount = 0;
    const byClassMap = new Map<string, number>();
    for (const r of filteredRecords) {
      if (r.yangHadir === 'Ayah') ayahCount += 1;
      else if (r.yangHadir === 'Ibu') ibuCount += 1;
      else if (r.yangHadir === 'Wali') waliCount += 1;
      const cls = r.kelas || '-';
      byClassMap.set(cls, (byClassMap.get(cls) || 0) + 1);
    }
    const byClass = Array.from(byClassMap.entries()).sort((a, b) => b[1] - a[1]);
    return {
      total: filteredRecords.length,
      ayahCount,
      ibuCount,
      waliCount,
      byClass,
    };
  }, [filteredRecords]);

  const effectiveLimit = pageSize === 'ALL' ? Math.max(1, filteredRecords.length) : pageSize;
  const totalPages =
    pageSize === 'ALL' ? 1 : Math.max(1, Math.ceil(filteredRecords.length / effectiveLimit));
  const currentPage = Math.min(page, totalPages);
  const pagedRecords =
    pageSize === 'ALL'
      ? filteredRecords
      : filteredRecords.slice((currentPage - 1) * effectiveLimit, currentPage * effectiveLimit);

  function getCanvasCoords(e: PointerEvent<HTMLCanvasElement>): { x: number; y: number } {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  function handlePointerDown(e: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const { x, y } = getCanvasCoords(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0f172a';
  }

  function handlePointerMove(e: PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCanvasCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    hasStrokeRef.current = true;
    if (!hasSignature) setHasSignature(true);
  }

  function handlePointerUp(e: PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const canvas = canvasRef.current;
    if (canvas && canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
  }

  function clearSignature() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    hasStrokeRef.current = false;
    setHasSignature(false);
  }

  function switchCategory(nextCategory: GuestSourceType) {
    setActiveCategory(nextCategory);
    setPage(1);
    setError('');
    if (showForm) {
      window.setTimeout(() => clearSignature(), 0);
    }
  }

  function openNewForm(targetCategory: GuestSourceType = activeCategory) {
    setActiveCategory(targetCategory);
    setTanggal(todayYmd());
    setWaktu(nowHm());
    setSelectedStudentId('');
    setStudentQuery('');
    setKeperluan('');
    setTindakLanjut('');
    setYangHadir('Ayah');
    setNamaWali('');
    setError('');
    setShowForm(true);
    window.setTimeout(() => clearSignature(), 0);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');

    if (!selectedStudent) {
      setError('Silakan pilih nama siswa terlebih dahulu dari daftar siswa.');
      return;
    }

    if (activeCategory === 'selain_siswa' && yangHadir === 'Wali' && !namaWali.trim()) {
      setError('Silakan masukkan nama wali karena pilihan Yang Hadir adalah Wali.');
      return;
    }

    if (!keperluan.trim()) {
      setError('Kolom keperluan wajib diisi.');
      return;
    }

    if ((!hasSignature && !hasStrokeRef.current) || !canvasRef.current) {
      setError('Tanda tangan digital wajib diisi pada kotak tanda tangan.');
      return;
    }

    const signatureDataUrl = canvasRef.current.toDataURL('image/png');
    setSaving(true);
    try {
      if (activeCategory === 'siswa') {
        await onCreateRecord({
          tanggal,
          waktu,
          sourceType: 'siswa',
          studentId: selectedStudent.id,
          nama: selectedStudent.nama,
          pekerjaan: 'Siswa',
          kelas: selectedStudent.paralel || '-',
          tujuan: keperluan.trim(),
          tindakLanjut: tindakLanjut.trim(),
          signatureDataUrl,
        });
      } else {
        const cleanWaliName = namaWali.trim();
        const resolvedAttendeeName =
          yangHadir === 'Wali'
            ? cleanWaliName
            : yangHadir === 'Ayah'
              ? selectedStudent.ayahKandung || 'Ayah'
              : selectedStudent.ibuKandung || 'Ibu';

        await onCreateRecord({
          tanggal,
          waktu,
          sourceType: 'selain_siswa',
          studentId: selectedStudent.id,
          nama: selectedStudent.nama,
          pekerjaan: yangHadir === 'Wali' ? `Wali (${cleanWaliName})` : yangHadir,
          kelas: selectedStudent.paralel || '-',
          ayah: selectedStudent.ayahKandung || '-',
          ibu: selectedStudent.ibuKandung || '-',
          yangHadir,
          namaWali: yangHadir === 'Wali' ? cleanWaliName : undefined,
          namaYangHadir: resolvedAttendeeName,
          tujuan: keperluan.trim(),
          signatureDataUrl,
        });
      }

      setShowForm(false);
      clearSignature();
      showCenterNotice(
        activeCategory === 'siswa'
          ? 'Daftar hadir siswa berhasil dicatat.'
          : 'Daftar hadir selain siswa (orang tua/wali) berhasil dicatat.',
      );
      setPage(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan daftar hadir tamu.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSavePdf() {
    if (filteredRecords.length === 0) {
      setError('Tidak ada data tamu untuk disimpan ke PDF pada kategori ini.');
      return;
    }
    setExportingPdf(true);
    setError('');
    try {
      await exportGuestAttendancePdf(
        filteredRecords,
        schoolProfile,
        activeCategory,
        dateFrom,
        dateTo,
        appSettings.defaultKotaTitimangsa || 'Garut',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat file PDF.');
    } finally {
      setExportingPdf(false);
    }
  }

  function renderOrangTuaCell(item: GuestAttendanceRecord) {
    if (item.ayah === undefined && item.ibu === undefined) {
      return <span className="text-slate-400">-</span>;
    }
    return (
      <div className="space-y-0.5 text-xs">
        <p className="text-slate-700 dark:text-slate-200">
          <span className="font-semibold text-slate-500 dark:text-slate-400">Ayah:</span>{' '}
          {item.ayah || '-'}
        </p>
        <p className="text-slate-700 dark:text-slate-200">
          <span className="font-semibold text-slate-500 dark:text-slate-400">Ibu:</span>{' '}
          {item.ibu || '-'}
        </p>
      </div>
    );
  }

  function renderYangHadirCell(item: GuestAttendanceRecord) {
    if (!item.yangHadir) {
      return (
        <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
          {item.pekerjaan || '-'}
        </span>
      );
    }
    const badgeColor =
      item.yangHadir === 'Ayah'
        ? 'border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300'
        : item.yangHadir === 'Ibu'
          ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
          : 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300';

    const detailName =
      item.yangHadir === 'Wali'
        ? item.namaWali || item.namaYangHadir || ''
        : item.namaYangHadir || (item.yangHadir === 'Ayah' ? item.ayah : item.ibu) || '';

    return (
      <div className="space-y-1">
        <span
          className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold ${badgeColor}`}
        >
          {item.yangHadir}
        </span>
        {detailName && detailName !== '-' && detailName !== item.yangHadir && (
          <p className="text-xs font-medium text-slate-700 dark:text-slate-200 leading-tight">
            {detailName}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Daftar Hadir Tamu
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={filteredRecords.length === 0}
            onClick={() => window.print()}
            title="Cetak Daftar Hadir Kategori Aktif"
            aria-label="Cetak Daftar Hadir"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak</span>
          </button>
          <button
            type="button"
            disabled={exportingPdf || filteredRecords.length === 0}
            onClick={() => void handleSavePdf()}
            title="Simpan sebagai PDF Kategori Aktif"
            aria-label="Simpan sebagai PDF"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <FileDown className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <span>{exportingPdf ? 'Membuat PDF...' : 'Save PDF'}</span>
          </button>
          <button
            type="button"
            onClick={() => (showForm ? setShowForm(false) : openNewForm(activeCategory))}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>
              {showForm
                ? 'Tutup Form'
                : activeCategory === 'siswa'
                  ? 'Catat Hadir Siswa'
                  : 'Catat Hadir Selain Siswa'}
            </span>
          </button>
        </div>
      </div>

      {/* Separated Category Tabs: Siswa vs Selain Siswa */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 no-print">
        <button
          type="button"
          onClick={() => switchCategory('siswa')}
          className={`flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl border text-left transition-all cursor-pointer ${
            activeCategory === 'siswa'
              ? 'border-teal-600 bg-teal-700 text-white shadow-sm'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-teal-400'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                activeCategory === 'siswa'
                  ? 'bg-white/15 text-white'
                  : 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-400'
              }`}
            >
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <p className="font-display text-sm font-bold">Daftar Hadir Siswa</p>
              <p
                className={`text-[11px] ${
                  activeCategory === 'siswa'
                    ? 'text-teal-100'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Tgl, Waktu, Siswa, Kelas, Keperluan, Tindak Lanjut &amp; TTD
              </p>
            </div>
          </div>
          <span
            className={`px-2.5 py-1 rounded-md font-mono text-xs font-bold tabular-nums shrink-0 ${
              activeCategory === 'siswa'
                ? 'bg-white/20 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
            }`}
          >
            {siswaAllRecords.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => switchCategory('selain_siswa')}
          className={`flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl border text-left transition-all cursor-pointer ${
            activeCategory === 'selain_siswa'
              ? 'border-teal-600 bg-teal-700 text-white shadow-sm'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-teal-400'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                activeCategory === 'selain_siswa'
                  ? 'bg-white/15 text-white'
                  : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400'
              }`}
            >
              <Users className="w-5 h-5" />
            </div>
            <div>
              <p className="font-display text-sm font-bold">Daftar Hadir Selain Siswa</p>
              <p
                className={`text-[11px] ${
                  activeCategory === 'selain_siswa'
                    ? 'text-teal-100'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Orang Tua (Ayah / Ibu / Wali), Siswa, Keperluan &amp; TTD
              </p>
            </div>
          </div>
          <span
            className={`px-2.5 py-1 rounded-md font-mono text-xs font-bold tabular-nums shrink-0 ${
              activeCategory === 'selain_siswa'
                ? 'bg-white/20 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
            }`}
          >
            {selainSiswaAllRecords.length}
          </span>
        </button>
      </div>

      {error && !showForm && (
        <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs font-medium text-red-700 dark:text-red-300 no-print">
          {error}
        </div>
      )}

      {/* Input Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="p-5 rounded-xl border border-teal-200/80 dark:border-teal-900/50 bg-white dark:bg-slate-900 space-y-5 no-print"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              {activeCategory === 'siswa'
                ? 'Form Daftar Hadir Siswa'
                : 'Form Daftar Hadir Selain Siswa (Orang Tua / Wali)'}
            </h3>

            <div className="inline-flex items-center gap-1 p-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => switchCategory('siswa')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  activeCategory === 'siswa'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Siswa
              </button>
              <button
                type="button"
                onClick={() => switchCategory('selain_siswa')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  activeCategory === 'selain_siswa'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Selain Siswa
              </button>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs font-medium text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {/* Tanggal & Waktu */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Tanggal (Tgl)
              </label>
              <input
                type="date"
                required
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Waktu
              </label>
              <input
                type="time"
                required
                value={waktu}
                onChange={(e) => setWaktu(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
              />
            </div>
          </div>

          {/* Nama Siswa (Pilih Otomatis) + Kelas (Otomatis) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Nama Siswa (Pilih Otomatis)
              </label>
              <StudentSearchPicker
                students={students}
                selectedStudentId={selectedStudentId}
                query={studentQuery}
                onQueryChange={setStudentQuery}
                onSelectStudent={(stu) => setSelectedStudentId(stu?.id || '')}
                placeholder="Ketik nama siswa, kelas (mis. 7A), atau NISN..."
              />
              {selectedStudent && (
                <p className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                  NISN: <span className="font-mono font-semibold">{selectedStudent.nisn || '-'}</span> · Ayah:{' '}
                  <strong>{selectedStudent.ayahKandung || '-'}</strong> · Ibu:{' '}
                  <strong>{selectedStudent.ibuKandung || '-'}</strong>
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Kelas (Otomatis)
              </label>
              <input
                type="text"
                readOnly
                value={selectedStudent?.paralel || ''}
                placeholder="Otomatis sesuai kelas siswa"
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 font-semibold"
              />
            </div>
          </div>

          {activeCategory === 'siswa' ? (
            /* Format Siswa: Keperluan & Tindak Lanjut */
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Keperluan
                </label>
                <input
                  type="text"
                  required
                  value={keperluan}
                  onChange={(e) => setKeperluan(e.target.value)}
                  placeholder="Contoh: Konsultasi pribadi, izin pulang, pembinaan..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Tindak Lanjut
                </label>
                <input
                  type="text"
                  value={tindakLanjut}
                  onChange={(e) => setTindakLanjut(e.target.value)}
                  placeholder="Contoh: Diberikan arahan / konseling / izin disetujui..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          ) : (
            /* Format Selain Siswa: Orang Tua (Ayah & Ibu Otomatis), Yang Hadir (Ayah/Ibu/Wali + Nama Wali), Keperluan */
            <div className="space-y-4">
              {/* Orang Tua Ayah & Ibu (Otomatis) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Orang Tua — Ayah (Otomatis)
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={selectedStudent ? selectedStudent.ayahKandung || '-' : ''}
                    placeholder="Otomatis terisi nama ayah siswa"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Orang Tua — Ibu (Otomatis)
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={selectedStudent ? selectedStudent.ibuKandung || '-' : ''}
                    placeholder="Otomatis terisi nama ibu siswa"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300"
                  />
                </div>
              </div>

              {/* Yang Hadir (Ayah, Ibu, Wali) + Conditional Nama Wali */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Yang Hadir (Pilih Ayah / Ibu / Wali)
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {ATTENDEE_OPTIONS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          setYangHadir(opt);
                          if (opt !== 'Wali') setNamaWali('');
                        }}
                        className={`py-2 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                          yangHadir === opt
                            ? 'border-teal-700 bg-teal-700 text-white'
                            : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-teal-500'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                {yangHadir === 'Wali' ? (
                  <div>
                    <label className="block text-xs font-semibold text-amber-700 dark:text-amber-300 mb-1.5">
                      Nama Wali (Wajib Diisi karena memilih Wali)
                    </label>
                    <input
                      type="text"
                      required
                      value={namaWali}
                      onChange={(e) => setNamaWali(e.target.value)}
                      placeholder="Masukkan nama lengkap wali yang hadir..."
                      className="w-full px-3 py-2 text-sm rounded-lg border-2 border-amber-400 dark:border-amber-600 bg-amber-50/40 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Nama {yangHadir} yang Hadir (Otomatis)
                    </label>
                    <input
                      type="text"
                      readOnly
                      value={
                        selectedStudent
                          ? (yangHadir === 'Ayah'
                              ? selectedStudent.ayahKandung
                              : selectedStudent.ibuKandung) || '-'
                          : ''
                      }
                      placeholder={`Otomatis mengikuti nama ${yangHadir.toLowerCase()} siswa`}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300"
                    />
                  </div>
                )}
              </div>

              {/* Keperluan */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Keperluan
                </label>
                <input
                  type="text"
                  required
                  value={keperluan}
                  onChange={(e) => setKeperluan(e.target.value)}
                  placeholder="Contoh: Memenuhi surat pemanggilan orang tua, konsultasi perkembangan anak..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          )}

          {/* Tanda Tangan Digital */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Tanda Tangan (Signature)
              </label>
              <button
                type="button"
                onClick={clearSignature}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>Ulangi Tanda Tangan</span>
              </button>
            </div>
            <div className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white overflow-hidden max-w-xl">
              <canvas
                ref={canvasRef}
                width={560}
                height={180}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="w-full h-44 touch-none cursor-crosshair block bg-white"
              />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {hasSignature
                ? 'Tanda tangan telah direkam.'
                : 'Silakan goreskan tanda tangan di area putih di atas.'}
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : 'Simpan Daftar Hadir'}
            </button>
          </div>
        </form>
      )}

      {/* Separated Recapitulation Panel (Rekapitulasi Kategori Aktif) */}
      <div className="p-4 sm:p-5 rounded-xl border border-teal-200/80 dark:border-teal-900/50 bg-white dark:bg-slate-900 motif-religi space-y-3 no-print">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            {activeCategory === 'siswa'
              ? 'Rekapitulasi Daftar Hadir Siswa'
              : 'Rekapitulasi Daftar Hadir Selain Siswa (Orang Tua / Wali)'}
          </h3>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            {filteredRecords.length} dari {activeCategoryRecords.length} entri
          </span>
        </div>

        {activeCategory === 'siswa' ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-lg border border-teal-200/70 dark:border-teal-900/50 bg-teal-50/50 dark:bg-teal-950/20">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-teal-800 dark:text-teal-300">
                Total Kehadiran Siswa
              </p>
              <p className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                {siswaRecap.total}
              </p>
            </div>
            <div className="p-3.5 rounded-lg border border-sky-200/70 dark:border-sky-900/50 bg-sky-50/50 dark:bg-sky-950/20">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-sky-800 dark:text-sky-300">
                Siswa Unik Hadir
              </p>
              <p className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                {siswaRecap.uniqueStudents}
              </p>
            </div>
            <div className="p-3.5 rounded-lg border border-emerald-200/70 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/20">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
                Ada Tindak Lanjut
              </p>
              <p className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                {siswaRecap.withFollowUp}
              </p>
            </div>
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                Sebaran Kelas
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {siswaRecap.byClass.length === 0 ? (
                  <span className="text-xs text-slate-400">-</span>
                ) : (
                  siswaRecap.byClass.slice(0, 6).map(([cls, count]) => (
                    <span
                      key={cls}
                      className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200 tabular-nums"
                    >
                      {cls}: {count}
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="p-3.5 rounded-lg border border-teal-200/70 dark:border-teal-900/50 bg-teal-50/50 dark:bg-teal-950/20">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-teal-800 dark:text-teal-300">
                Total Tamu Selain Siswa
              </p>
              <p className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                {selainSiswaRecap.total}
              </p>
            </div>
            <div className="p-3.5 rounded-lg border border-sky-200/70 dark:border-sky-900/50 bg-sky-50/50 dark:bg-sky-950/20">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-sky-800 dark:text-sky-300">
                Hadir Sebagai Ayah
              </p>
              <p className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                {selainSiswaRecap.ayahCount}
              </p>
            </div>
            <div className="p-3.5 rounded-lg border border-emerald-200/70 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/20">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
                Hadir Sebagai Ibu
              </p>
              <p className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                {selainSiswaRecap.ibuCount}
              </p>
            </div>
            <div className="p-3.5 rounded-lg border border-amber-200/70 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/20">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                Hadir Sebagai Wali
              </p>
              <p className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                {selainSiswaRecap.waliCount}
              </p>
            </div>
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 col-span-2 lg:col-span-1">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                Sebaran Kelas
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {selainSiswaRecap.byClass.length === 0 ? (
                  <span className="text-xs text-slate-400">-</span>
                ) : (
                  selainSiswaRecap.byClass.slice(0, 6).map(([cls, count]) => (
                    <span
                      key={cls}
                      className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200 tabular-nums"
                    >
                      {cls}: {count}
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Filter Bar */}
      <div className="p-4 rounded-xl border border-teal-200/80 dark:border-teal-900/50 bg-white dark:bg-slate-900 motif-religi flex flex-col lg:flex-row gap-4 no-print">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchFilter}
            onChange={(e) => {
              setSearchFilter(e.target.value);
              setPage(1);
            }}
            placeholder={
              activeCategory === 'siswa'
                ? 'Cari nama siswa, kelas, keperluan, atau tindak lanjut...'
                : 'Cari nama siswa, kelas, orang tua, yang hadir, atau keperluan...'
            }
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <span>Dari</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
            />
          </label>
          <label className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <span>Sampai</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
            />
          </label>
          {(dateFrom || dateTo) && (
            <button
              type="button"
              onClick={() => {
                setDateFrom('');
                setDateTo('');
                setPage(1);
              }}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Table + Printable Guestbook for Active Category */}
      <div className="rounded-xl border border-teal-200/80 dark:border-teal-900/50 bg-white dark:bg-slate-900 motif-religi overflow-hidden print-only-container">
        {/* Print Header + Print Rekapitulasi */}
        <div className="hidden print:block p-6 pb-3">
          <KopSekolahHeader profile={schoolProfile} />
          <h3 className="text-center font-bold text-base uppercase tracking-wide text-black mt-3">
            {activeCategory === 'siswa'
              ? 'DAFTAR HADIR TAMU BP/BK — KATEGORI SISWA'
              : 'DAFTAR HADIR TAMU BP/BK — SELAIN SISWA (ORANG TUA / WALI)'}
          </h3>
          <p className="text-center text-xs text-black mb-3">
            {schoolProfile.namaMadrasah || 'Madrasah'}
          </p>
          <div className="border border-slate-400 rounded px-3 py-2 text-[11px] text-black bg-slate-50">
            {activeCategory === 'siswa' ? (
              <span>
                <strong>Rekapitulasi Siswa:</strong> Total Hadir: {siswaRecap.total} · Siswa Unik:{' '}
                {siswaRecap.uniqueStudents} · Ada Tindak Lanjut: {siswaRecap.withFollowUp}
              </span>
            ) : (
              <span>
                <strong>Rekapitulasi Selain Siswa:</strong> Total Hadir: {selainSiswaRecap.total} ·
                Ayah: {selainSiswaRecap.ayahCount} · Ibu: {selainSiswaRecap.ibuCount} · Wali:{' '}
                {selainSiswaRecap.waliCount}
              </span>
            )}
          </div>
        </div>

        {pagedRecords.length === 0 ? (
          <div className="p-12 text-center space-y-3 no-print">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {activeCategoryRecords.length === 0
                ? activeCategory === 'siswa'
                  ? 'Belum ada data daftar hadir siswa yang tercatat.'
                  : 'Belum ada data daftar hadir selain siswa yang tercatat.'
                : 'Tidak ada data yang sesuai filter pencarian.'}
            </p>
            {activeCategoryRecords.length === 0 && (
              <button
                type="button"
                onClick={() => openNewForm(activeCategory)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {activeCategory === 'siswa'
                    ? 'Catat Hadir Siswa'
                    : 'Catat Hadir Selain Siswa'}
                </span>
              </button>
            )}
          </div>
        ) : activeCategory === 'siswa' ? (
          <>
            {/* Interactive Paginated Table — SISWA */}
            <div className="overflow-x-auto no-print">
              <table className="w-full text-left table-religi">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <th className="w-16">No</th>
                    <th className="whitespace-nowrap min-w-[110px]">Tgl</th>
                    <th className="whitespace-nowrap min-w-[90px]">Waktu</th>
                    <th className="min-w-[190px]">Nama Siswa</th>
                    <th className="whitespace-nowrap min-w-[100px]">Kelas</th>
                    <th className="min-w-[220px]">Keperluan</th>
                    <th className="min-w-[220px]">Tindak Lanjut</th>
                    <th className="text-center whitespace-nowrap min-w-[160px]">Tanda Tangan</th>
                    <th className="text-right min-w-[80px]">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm">
                  {pagedRecords.map((item, idx) => (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        {(pageSize === 'ALL' ? 0 : (currentPage - 1) * effectiveLimit) + idx + 1}
                      </td>
                      <td className="font-mono text-xs tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-200">
                        {formatShortSlashDate(item.tanggal)}
                      </td>
                      <td className="font-mono text-xs tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-200">
                        {item.waktu}
                      </td>
                      <td className="font-medium text-slate-900 dark:text-white whitespace-nowrap">
                        {item.nama}
                      </td>
                      <td className="font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {item.kelas || '-'}
                      </td>
                      <td className="text-xs text-slate-700 dark:text-slate-300 max-w-xs leading-relaxed">
                        {item.tujuan}
                      </td>
                      <td className="text-xs text-slate-700 dark:text-slate-300 max-w-xs leading-relaxed">
                        {item.tindakLanjut || '-'}
                      </td>
                      <td className="text-center">
                        <div className="inline-flex items-center justify-center bg-white rounded border border-slate-200 dark:border-slate-700 p-1">
                          <img
                            src={item.signatureDataUrl}
                            alt={`Tanda tangan ${item.nama}`}
                            referrerPolicy="no-referrer"
                            className="h-10 w-28 object-contain"
                          />
                        </div>
                      </td>
                      <td className="text-right">
                        <button
                          type="button"
                          onClick={() => void onDeleteRecord(item.id)}
                          title="Hapus catatan"
                          className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Print Table — SISWA */}
            <div className="hidden print:block px-6 pb-2">
              <table className="w-full text-left border-collapse text-xs text-black">
                <thead>
                  <tr className="border-y border-black bg-slate-100 font-semibold">
                    <th className="py-2 px-2 w-10">No</th>
                    <th className="py-2 px-2 whitespace-nowrap">Tgl</th>
                    <th className="py-2 px-2 whitespace-nowrap">Waktu</th>
                    <th className="py-2 px-2">Nama Siswa</th>
                    <th className="py-2 px-2 whitespace-nowrap">Kelas</th>
                    <th className="py-2 px-2">Keperluan</th>
                    <th className="py-2 px-2">Tindak Lanjut</th>
                    <th className="py-2 px-2 text-center whitespace-nowrap">Tanda Tangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-300">
                  {filteredRecords.map((item, idx) => (
                    <tr key={`print-siswa-${item.id}`}>
                      <td className="py-2 px-2 font-mono tabular-nums">{idx + 1}</td>
                      <td className="py-2 px-2 font-mono tabular-nums whitespace-nowrap">
                        {formatShortSlashDate(item.tanggal)}
                      </td>
                      <td className="py-2 px-2 font-mono tabular-nums whitespace-nowrap">
                        {item.waktu}
                      </td>
                      <td className="py-2 px-2 font-medium">{item.nama}</td>
                      <td className="py-2 px-2">{item.kelas || '-'}</td>
                      <td className="py-2 px-2">{item.tujuan}</td>
                      <td className="py-2 px-2">{item.tindakLanjut || '-'}</td>
                      <td className="py-1.5 px-2 text-center">
                        <img
                          src={item.signatureDataUrl}
                          alt={`Tanda tangan ${item.nama}`}
                          referrerPolicy="no-referrer"
                          className="h-9 w-24 object-contain mx-auto"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <>
            {/* Interactive Paginated Table — SELAIN SISWA */}
            <div className="overflow-x-auto no-print">
              <table className="w-full text-left table-religi">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <th className="w-16">No</th>
                    <th className="whitespace-nowrap min-w-[105px]">Tgl</th>
                    <th className="whitespace-nowrap min-w-[85px]">Waktu</th>
                    <th className="min-w-[175px]">Nama Siswa</th>
                    <th className="whitespace-nowrap min-w-[90px]">Kelas</th>
                    <th className="min-w-[200px]">Orang Tua (Ayah &amp; Ibu)</th>
                    <th className="min-w-[160px]">Yang Hadir</th>
                    <th className="min-w-[210px]">Keperluan</th>
                    <th className="text-center whitespace-nowrap min-w-[155px]">Tanda Tangan</th>
                    <th className="text-right min-w-[80px]">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm">
                  {pagedRecords.map((item, idx) => (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        {(pageSize === 'ALL' ? 0 : (currentPage - 1) * effectiveLimit) + idx + 1}
                      </td>
                      <td className="font-mono text-xs tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-200">
                        {formatShortSlashDate(item.tanggal)}
                      </td>
                      <td className="font-mono text-xs tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-200">
                        {item.waktu}
                      </td>
                      <td className="font-medium text-slate-900 dark:text-white whitespace-nowrap">
                        {item.nama}
                      </td>
                      <td className="font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {item.kelas || '-'}
                      </td>
                      <td>{renderOrangTuaCell(item)}</td>
                      <td>{renderYangHadirCell(item)}</td>
                      <td className="text-xs text-slate-700 dark:text-slate-300 max-w-xs leading-relaxed">
                        {item.tujuan}
                      </td>
                      <td className="text-center">
                        <div className="inline-flex items-center justify-center bg-white rounded border border-slate-200 dark:border-slate-700 p-1">
                          <img
                            src={item.signatureDataUrl}
                            alt={`Tanda tangan ${item.nama}`}
                            referrerPolicy="no-referrer"
                            className="h-10 w-28 object-contain"
                          />
                        </div>
                      </td>
                      <td className="text-right">
                        <button
                          type="button"
                          onClick={() => void onDeleteRecord(item.id)}
                          title="Hapus catatan"
                          className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Print Table — SELAIN SISWA */}
            <div className="hidden print:block px-6 pb-2">
              <table className="w-full text-left border-collapse text-xs text-black">
                <thead>
                  <tr className="border-y border-black bg-slate-100 font-semibold">
                    <th className="py-2 px-1.5 w-8">No</th>
                    <th className="py-2 px-1.5 whitespace-nowrap">Tgl</th>
                    <th className="py-2 px-1.5 whitespace-nowrap">Waktu</th>
                    <th className="py-2 px-1.5">Nama Siswa</th>
                    <th className="py-2 px-1.5 whitespace-nowrap">Kelas</th>
                    <th className="py-2 px-1.5">Orang Tua (Ayah &amp; Ibu)</th>
                    <th className="py-2 px-1.5">Yang Hadir</th>
                    <th className="py-2 px-1.5">Keperluan</th>
                    <th className="py-2 px-1.5 text-center whitespace-nowrap">Tanda Tangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-300">
                  {filteredRecords.map((item, idx) => (
                    <tr key={`print-non-siswa-${item.id}`}>
                      <td className="py-2 px-1.5 font-mono tabular-nums">{idx + 1}</td>
                      <td className="py-2 px-1.5 font-mono tabular-nums whitespace-nowrap">
                        {formatShortSlashDate(item.tanggal)}
                      </td>
                      <td className="py-2 px-1.5 font-mono tabular-nums whitespace-nowrap">
                        {item.waktu}
                      </td>
                      <td className="py-2 px-1.5 font-medium">{item.nama}</td>
                      <td className="py-2 px-1.5">{item.kelas || '-'}</td>
                      <td className="py-2 px-1.5 text-[11px]">
                        {item.ayah !== undefined || item.ibu !== undefined ? (
                          <>
                            <div>Ayah: {item.ayah || '-'}</div>
                            <div>Ibu: {item.ibu || '-'}</div>
                          </>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="py-2 px-1.5 text-[11px]">
                        {item.yangHadir === 'Wali'
                          ? `Wali (${item.namaWali || item.namaYangHadir || '-'})`
                          : item.yangHadir
                            ? `${item.yangHadir}${item.namaYangHadir && item.namaYangHadir !== '-' ? ` (${item.namaYangHadir})` : ''}`
                            : item.pekerjaan || '-'}
                      </td>
                      <td className="py-2 px-1.5">{item.tujuan}</td>
                      <td className="py-1.5 px-1.5 text-center">
                        <img
                          src={item.signatureDataUrl}
                          alt={`Tanda tangan ${item.nama}`}
                          referrerPolicy="no-referrer"
                          className="h-9 w-24 object-contain mx-auto"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        <div className="no-print">
          <TablePaginationFooter
            totalUploaded={activeCategoryRecords.length}
            filteredCount={filteredRecords.length}
            currentPage={currentPage}
            pageSize={pageSize}
            itemLabel={activeCategory === 'siswa' ? 'kunjungan siswa' : 'tamu selain siswa'}
            onPageChange={(nextPage) => setPage(nextPage)}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
          />
        </div>

        <div className="hidden print:flex justify-end p-8 pt-6 text-xs text-black font-serif">
          <div className="w-60 text-left">
            <p>{todayTitimangsa(appSettings.defaultKotaTitimangsa || 'Garut')}</p>
            <p>Koordinator BP/BK,</p>
            <div className="h-14" />
            <p className="font-bold underline">{schoolProfile.namaBpBk || '......................'}</p>
            <p>NUPTK. {schoolProfile.nuptkBpBk || '-'}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
