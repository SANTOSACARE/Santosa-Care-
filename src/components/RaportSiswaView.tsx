import {
  Award,
  FileDown,
  Image as ImageIcon,
  Printer,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  AppSettings,
  HandlingStatus,
  SchoolProfile,
  Student,
  ViolationCategory,
  ViolationRecord,
} from '../types.ts';
import { formatShortSlashDate, todayTitimangsa } from '../utils/dateFormat.ts';
import { exportRaportPdf } from '../utils/raportPdf.ts';
import { KopSekolahHeader } from './KopSekolahHeader.tsx';
import { StudentSearchPicker } from './StudentSearchPicker.tsx';
import { TablePaginationFooter, type PageSizeOption } from './TablePaginationFooter.tsx';
import {
  getStudentTtl,
  matchesViolationToStudent,
  normalizeClassCode,
} from '../utils/studentLookup.ts';

interface RaportSiswaViewProps {
  students: Student[];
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

function getCategoryBadgeClass(cat: ViolationCategory): string {
  if (cat === 'Berat') {
    return 'border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300';
  }
  if (cat === 'Sedang') {
    return 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300';
  }
  return 'border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300';
}

function getStatusBadgeClass(status: HandlingStatus): string {
  if (status === 'Selesai Ditangani') {
    return 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300';
  }
  if (status === 'Proses Penanganan') {
    return 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300';
  }
  return 'border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300';
}

export function RaportSiswaView({
  students,
  violations,
  schoolProfile,
  appSettings,
}: RaportSiswaViewProps) {
  const [selectedStudentId, setSelectedStudentId] = useState<string>('ALL');
  const [studentPickerQuery, setStudentPickerQuery] = useState('');
  const [angkatanFilter, setAngkatanFilter] = useState('ALL');
  const [kelasFilter, setKelasFilter] = useState('ALL');
  const [kategoriFilter, setKategoriFilter] = useState<'ALL' | ViolationCategory>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | HandlingStatus>('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(25);
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [pdfError, setPdfError] = useState('');

  const levelOptions = useMemo(() => {
    const set = new Set<string>(['7', '8', '9']);
    for (const s of students) {
      const lvl = extractClassLevel(s.paralel);
      if (lvl) set.add(lvl);
    }
    for (const v of violations) {
      const lvl = extractClassLevel(v.studentSnapshot.kelas);
      if (lvl) set.add(lvl);
    }
    return Array.from(set).sort((a, b) => Number(a) - Number(b));
  }, [students, violations]);

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    for (const s of students) {
      if (!s.paralel) continue;
      if (angkatanFilter !== 'ALL' && extractClassLevel(s.paralel) !== angkatanFilter) continue;
      set.add(s.paralel);
    }
    for (const v of violations) {
      const cls = v.studentSnapshot.kelas;
      if (!cls) continue;
      if (angkatanFilter !== 'ALL' && extractClassLevel(cls) !== angkatanFilter) continue;
      set.add(cls);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [students, violations, angkatanFilter]);

  const studentSelectOptions = useMemo(() => {
    return [...students]
      .filter((s) => {
        if (angkatanFilter !== 'ALL' && extractClassLevel(s.paralel) !== angkatanFilter) {
          return false;
        }
        if (
          kelasFilter !== 'ALL' &&
          normalizeClassCode(s.paralel) !== normalizeClassCode(kelasFilter)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.nama.localeCompare(b.nama));
  }, [students, angkatanFilter, kelasFilter]);

  const selectedStudent = useMemo(
    () =>
      selectedStudentId === 'ALL'
        ? null
        : students.find((s) => s.id === selectedStudentId) || null,
    [students, selectedStudentId],
  );

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...violations]
      .filter((v) => {
        if (selectedStudent) {
          if (!matchesViolationToStudent(v, selectedStudent)) return false;
        } else if (selectedStudentId !== 'ALL' && v.studentId !== selectedStudentId) {
          return false;
        }
        if (angkatanFilter !== 'ALL' && extractClassLevel(v.studentSnapshot.kelas) !== angkatanFilter) {
          return false;
        }
        if (
          kelasFilter !== 'ALL' &&
          normalizeClassCode(v.studentSnapshot.kelas) !== normalizeClassCode(kelasFilter)
        ) {
          return false;
        }
        if (kategoriFilter !== 'ALL' && v.kategori !== kategoriFilter) return false;
        if (statusFilter !== 'ALL' && v.status !== statusFilter) return false;
        if (q) {
          const hay = `${v.studentSnapshot.nama} ${v.studentSnapshot.kelas} ${v.jenisPelanggaran} ${v.keterangan || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => `${b.tanggal} ${b.jam}`.localeCompare(`${a.tanggal} ${a.jam}`));
  }, [
    violations,
    selectedStudent,
    selectedStudentId,
    angkatanFilter,
    kelasFilter,
    kategoriFilter,
    statusFilter,
    search,
  ]);

  const summary = useMemo(() => {
    return {
      total: filteredRecords.length,
      ringan: filteredRecords.filter((v) => v.kategori === 'Ringan').length,
      sedang: filteredRecords.filter((v) => v.kategori === 'Sedang').length,
      berat: filteredRecords.filter((v) => v.kategori === 'Berat').length,
      selesai: filteredRecords.filter((v) => v.status === 'Selesai Ditangani').length,
      proses: filteredRecords.filter((v) => v.status === 'Proses Penanganan').length,
      belum: filteredRecords.filter((v) => v.status === 'Belum Ditangani').length,
    };
  }, [filteredRecords]);

  const groupedByStudent = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        nama: string;
        kelas: string;
        ringan: number;
        sedang: number;
        berat: number;
        total: number;
      }
    >();
    filteredRecords.forEach((v) => {
      const key = v.studentId || v.studentSnapshot.nama.trim().toLowerCase();
      const existing = map.get(key) || {
        key,
        nama: v.studentSnapshot.nama || '-',
        kelas: v.studentSnapshot.kelas || '-',
        ringan: 0,
        sedang: 0,
        berat: 0,
        total: 0,
      };
      if (v.kategori === 'Ringan') existing.ringan += 1;
      else if (v.kategori === 'Sedang') existing.sedang += 1;
      else if (v.kategori === 'Berat') existing.berat += 1;
      existing.total += 1;
      map.set(key, existing);
    });
    return Array.from(map.values()).sort(
      (a, b) =>
        b.total - a.total ||
        b.berat - a.berat ||
        b.sedang - a.sedang ||
        a.nama.localeCompare(b.nama, 'id'),
    );
  }, [filteredRecords]);

  const groupedByType = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        jenisPelanggaran: string;
        kategori: ViolationRecord['kategori'];
        count: number;
      }
    >();
    filteredRecords.forEach((v) => {
      const key = `${v.jenisPelanggaran.trim().toLowerCase()}::${v.kategori}`;
      const existing = map.get(key) || {
        key,
        jenisPelanggaran: v.jenisPelanggaran,
        kategori: v.kategori,
        count: 0,
      };
      existing.count += 1;
      map.set(key, existing);
    });
    return Array.from(map.values()).sort(
      (a, b) => b.count - a.count || a.jenisPelanggaran.localeCompare(b.jenisPelanggaran, 'id'),
    );
  }, [filteredRecords]);

  const effectiveLimit = pageSize === 'ALL' ? Math.max(1, filteredRecords.length) : pageSize;
  const totalPages =
    pageSize === 'ALL' ? 1 : Math.max(1, Math.ceil(filteredRecords.length / effectiveLimit));
  const currentPage = Math.min(page, totalPages);
  const pagedRecords =
    pageSize === 'ALL'
      ? filteredRecords
      : filteredRecords.slice((currentPage - 1) * effectiveLimit, currentPage * effectiveLimit);

  async function handleExportPdf() {
    setExportingPdf(true);
    setPdfError('');
    try {
      await exportRaportPdf(filteredRecords, schoolProfile, {
        student: selectedStudent,
        kotaTitimangsa: appSettings.defaultKotaTitimangsa || 'Garut',
        appName: appSettings.appName,
      });
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'Gagal membuat file PDF raport siswa.');
    } finally {
      setExportingPdf(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Raport Siswa (Catatan Pelanggaran &amp; Ketertiban)
          </h2>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={exportingPdf}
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
            <span>Cetak Raport</span>
          </button>
        </div>
      </div>

      {pdfError && (
        <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs font-medium text-red-700 dark:text-red-300 no-print">
          {pdfError}
        </div>
      )}

      {/* Filter Bar */}
      <div className="p-4 rounded-xl border border-teal-200/80 dark:border-teal-900/50 bg-white dark:bg-slate-900 motif-religi grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 no-print items-end">
        <div className="lg:col-span-2">
          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
            Cari &amp; Pilih Siswa ({studentSelectOptions.length} siswa)
          </label>
          <StudentSearchPicker
            students={studentSelectOptions}
            selectedStudentId={selectedStudentId === 'ALL' ? '' : selectedStudentId}
            query={studentPickerQuery}
            onQueryChange={setStudentPickerQuery}
            onSelectStudent={(stu) => {
              setSelectedStudentId(stu ? stu.id : 'ALL');
              setPage(1);
            }}
            placeholder="Ketik nama siswa, kelas (mis. 7A), atau NISN..."
            allClearedLabel="Semua Siswa"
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
              setSelectedStudentId('ALL');
              setStudentPickerQuery('');
              setPage(1);
            }}
            className="w-full px-3 py-2.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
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
            onChange={(e) => {
              setKelasFilter(e.target.value);
              setSelectedStudentId('ALL');
              setStudentPickerQuery('');
              setPage(1);
            }}
            className="w-full px-3 py-2.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          >
            <option value="ALL">Semua Kelas</option>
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
            onChange={(e) => {
              setKategoriFilter(e.target.value as 'ALL' | ViolationCategory);
              setPage(1);
            }}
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
            Status Proses
          </label>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'ALL' | HandlingStatus);
              setPage(1);
            }}
            className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          >
            <option value="ALL">Semua Status</option>
            <option value="Belum Ditangani">Belum Ditangani</option>
            <option value="Proses Penanganan">Proses Penanganan</option>
            <option value="Selesai Ditangani">Selesai Ditangani</option>
          </select>
        </div>

        <div className="sm:col-span-2 lg:col-span-6 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Cari nama siswa, kelas, jenis pelanggaran, atau keterangan..."
            className="w-full pl-9 pr-3 py-1.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          />
        </div>
      </div>

      {/* Printable Raport Container */}
      <div className="rounded-xl border border-teal-200/80 dark:border-teal-900/50 bg-white dark:bg-slate-900 motif-religi p-5 sm:p-7 print-only-container space-y-5">
        <div className="hidden print:block">
          <KopSekolahHeader profile={schoolProfile} />
        </div>

        <div className="text-center">
          <h3 className="font-display text-base font-bold uppercase tracking-wide text-slate-900 dark:text-white print:text-black">
            Raport Catatan Pelanggaran &amp; Ketertiban Siswa
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 print:text-black mt-0.5">
            {schoolProfile.namaMadrasah || 'Madrasah'} ·{' '}
            {selectedStudent
              ? `${selectedStudent.nama} (Kelas ${selectedStudent.paralel || '-'})`
              : 'Rekapitulasi Seluruh Catatan Siswa'}
          </p>
        </div>

        {/* Selected Student Profile & Merit Badge */}
        {selectedStudent && (
          <div className="p-4 rounded-xl border border-sky-200 dark:border-sky-900/60 bg-sky-50/50 dark:bg-sky-950/25 print:border-slate-400 print:bg-white grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
            <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-xs">
              <div>
                <span className="text-slate-500 dark:text-slate-400 print:text-black">Nama Siswa: </span>
                <strong className="text-slate-900 dark:text-white print:text-black">
                  {selectedStudent.nama}
                </strong>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 print:text-black">Kelas: </span>
                <strong className="text-slate-900 dark:text-white print:text-black">
                  {selectedStudent.paralel || '-'}
                </strong>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 print:text-black">NISN: </span>
                <strong className="font-mono text-slate-900 dark:text-white print:text-black">
                  {selectedStudent.nisn || '-'}
                </strong>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 print:text-black">TTL: </span>
                <span className="text-slate-800 dark:text-slate-200 print:text-black">
                  {getStudentTtl(selectedStudent)}
                </span>
              </div>
              <div className="sm:col-span-2">
                <span className="text-slate-500 dark:text-slate-400 print:text-black">Orang Tua: </span>
                <strong className="text-slate-900 dark:text-white print:text-black">
                  {selectedStudent.ayahKandung || '-'} / {selectedStudent.ibuKandung || '-'}
                </strong>
              </div>
              <div className="sm:col-span-2">
                <span className="text-slate-500 dark:text-slate-400 print:text-black">Alamat: </span>
                <span className="text-slate-800 dark:text-slate-200 print:text-black">
                  {selectedStudent.alamatKp || '-'}
                </span>
              </div>
            </div>

            <div className="md:col-span-4 flex md:justify-end">
              {summary.total === 0 ? (
                <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-xs font-bold">
                  <Award className="w-4 h-4 shrink-0" />
                  <span>Teladan / Tertib (Nihil Pelanggaran)</span>
                </div>
              ) : (
                <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-xs font-bold">
                  <UserCheck className="w-4 h-4 shrink-0" />
                  <span>
                    {summary.berat > 0
                      ? 'Status: Pembinaan Khusus (Berat)'
                      : summary.sedang > 0
                        ? 'Status: Pembinaan Sedang'
                        : 'Status: Pembinaan Ringan'}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-center">
          {[
            {
              label: 'Total Catatan',
              value: summary.total,
              tone: 'border-teal-200 dark:border-teal-900/60 bg-teal-50/70 dark:bg-teal-950/35 text-teal-800 dark:text-teal-300',
            },
            {
              label: 'Ringan',
              value: summary.ringan,
              tone: 'border-sky-200 dark:border-sky-900/60 bg-sky-50/70 dark:bg-sky-950/35 text-sky-800 dark:text-sky-300',
            },
            {
              label: 'Sedang',
              value: summary.sedang,
              tone: 'border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/35 text-amber-800 dark:text-amber-300',
            },
            {
              label: 'Berat',
              value: summary.berat,
              tone: 'border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/35 text-rose-800 dark:text-rose-300',
            },
            {
              label: 'Selesai',
              value: summary.selesai,
              tone: 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-300',
            },
            {
              label: 'Proses',
              value: summary.proses,
              tone: 'border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/70 dark:bg-indigo-950/35 text-indigo-800 dark:text-indigo-300',
            },
            {
              label: 'Belum',
              value: summary.belum,
              tone: 'border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/35 text-red-800 dark:text-red-300',
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className={`p-2.5 rounded-xl border ${stat.tone} print:border-slate-400 print:bg-white`}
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

        {/* Complete Raport Table: No, Waktu, [Siswa], Jenis Pelanggaran, Kategori, Status Proses, Foto */}
        {pagedRecords.length === 0 ? (
          <div className="py-10 text-center space-y-1 text-sm text-slate-500 dark:text-slate-400">
            <p className="font-medium text-slate-700 dark:text-slate-200">
              {selectedStudent
                ? `${selectedStudent.nama} belum memiliki catatan pelanggaran (Siswa Tertib).`
                : 'Tidak ada data catatan pelanggaran sesuai filter raport.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left table-religi text-xs">
              <thead>
                <tr className="border-y border-slate-300 dark:border-slate-700 print:bg-slate-100 text-slate-700 dark:text-slate-200 print:text-black font-semibold">
                  <th className="w-14">No</th>
                  <th className="min-w-[130px]">Waktu</th>
                  {!selectedStudent && <th className="min-w-[170px]">Siswa &amp; Kelas</th>}
                  <th className="min-w-[220px]">Jenis Pelanggaran</th>
                  <th className="min-w-[110px]">Kategori</th>
                  <th className="min-w-[140px]">Status Proses</th>
                  <th className="min-w-[90px] text-center">Foto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 print:divide-slate-300">
                {pagedRecords.map((item, idx) => (
                  <tr
                    key={item.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="font-mono tabular-nums text-slate-500 dark:text-slate-400 print:text-black">
                      {(pageSize === 'ALL' ? 0 : (currentPage - 1) * effectiveLimit) + idx + 1}
                    </td>
                    <td className="font-mono tabular-nums whitespace-nowrap">
                      <div className="font-semibold text-slate-900 dark:text-white print:text-black">
                        {formatShortSlashDate(item.tanggal)}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 print:text-black">
                        {item.jam} WIB
                      </div>
                    </td>
                    {!selectedStudent && (
                      <td>
                        <div className="font-semibold text-slate-900 dark:text-white print:text-black">
                          {item.studentSnapshot.nama}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 print:text-black">
                          Kelas {item.studentSnapshot.kelas || '-'}
                        </div>
                      </td>
                    )}
                    <td>
                      <div className="font-medium text-slate-900 dark:text-slate-100 print:text-black">
                        {item.jenisPelanggaran}
                      </div>
                      {item.keterangan && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 print:text-black mt-0.5">
                          {item.keterangan}
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-semibold print:border-slate-400 print:bg-white print:text-black ${getCategoryBadgeClass(
                          item.kategori,
                        )}`}
                      >
                        {item.kategori}
                      </span>
                    </td>
                    <td className="whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-semibold print:border-slate-400 print:bg-white print:text-black ${getStatusBadgeClass(
                          item.status,
                        )}`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="text-center">
                      {item.fotoDataUrl ? (
                        <button
                          type="button"
                          onClick={() => setPreviewPhotoUrl(item.fotoDataUrl || null)}
                          title="Klik untuk memperbesar foto"
                          className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden hover:ring-2 hover:ring-teal-500 cursor-pointer print:border-0"
                        >
                          <img
                            src={item.fotoDataUrl}
                            alt={`Foto ${item.jenisPelanggaran}`}
                            className="w-12 h-12 object-cover"
                          />
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 dark:text-slate-500">
                          <ImageIcon className="w-3.5 h-3.5 print:hidden" />
                          <span>-</span>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-300 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/70 print:bg-slate-100 text-xs font-bold text-slate-900 dark:text-white print:text-black">
                  <td colSpan={selectedStudent ? 3 : 4} className="py-2.5 px-3">
                    TOTAL PELANGGARAN YANG DILAKUKAN
                  </td>
                  <td colSpan={2} className="py-2.5 px-3 text-[11px] font-semibold text-slate-600 dark:text-slate-300 print:text-black">
                    Ringan: {summary.ringan} · Sedang: {summary.sedang} · Berat: {summary.berat}
                  </td>
                  <td className="py-2.5 px-3 text-center whitespace-nowrap tabular-nums text-teal-800 dark:text-teal-300 print:text-black">
                    {summary.total} Kali
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {/* Rekap Jumlah Pelanggaran yang Dilakukan & Hitung Total */}
        {filteredRecords.length > 0 && (
          <div className="pt-2 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 print:text-black">
                {selectedStudent
                  ? `Rekap Jumlah Pelanggaran yang Dilakukan (${selectedStudent.nama})`
                  : 'Rekap Jumlah Pelanggaran yang Dilakukan per Siswa'}
              </h4>
              <span className="text-xs font-bold text-teal-800 dark:text-teal-300 print:text-black tabular-nums">
                Total Keseluruhan: {summary.total} Kali Pelanggaran
              </span>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 print:border-slate-400">
              {selectedStudent ? (
                <table className="w-full text-left table-religi text-xs">
                  <thead>
                    <tr className="border-b border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 print:bg-slate-100 text-slate-700 dark:text-slate-200 print:text-black font-semibold">
                      <th className="w-12">No</th>
                      <th>Jenis Pelanggaran</th>
                      <th className="w-28">Kategori</th>
                      <th className="w-36 text-center">Jumlah Dilakukan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 print:divide-slate-300">
                    {groupedByType.map((row, idx) => (
                      <tr key={row.key}>
                        <td className="font-mono tabular-nums text-slate-500 dark:text-slate-400 print:text-black">
                          {idx + 1}
                        </td>
                        <td className="font-medium text-slate-900 dark:text-slate-100 print:text-black">
                          {row.jenisPelanggaran}
                        </td>
                        <td>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-semibold print:border-slate-400 print:bg-white print:text-black ${getCategoryBadgeClass(
                              row.kategori,
                            )}`}
                          >
                            {row.kategori}
                          </span>
                        </td>
                        <td className="text-center font-bold tabular-nums text-slate-900 dark:text-white print:text-black">
                          {row.count} Kali
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-300 dark:border-slate-700 bg-teal-50/70 dark:bg-teal-950/30 print:bg-slate-100 font-bold text-slate-900 dark:text-white print:text-black">
                      <td colSpan={2} className="py-2.5 px-3">
                        TOTAL PELANGGARAN YANG DILAKUKAN
                      </td>
                      <td className="py-2.5 px-3 text-[11px] font-semibold text-slate-600 dark:text-slate-300 print:text-black whitespace-nowrap">
                        R:{summary.ringan} · S:{summary.sedang} · B:{summary.berat}
                      </td>
                      <td className="py-2.5 px-3 text-center tabular-nums text-teal-800 dark:text-teal-300 print:text-black">
                        {summary.total} Kali
                      </td>
                    </tr>
                  </tfoot>
                </table>
              ) : (
                <table className="w-full text-left table-religi text-xs">
                  <thead>
                    <tr className="border-b border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 print:bg-slate-100 text-slate-700 dark:text-slate-200 print:text-black font-semibold">
                      <th className="w-12">No</th>
                      <th>Nama Siswa</th>
                      <th className="w-24">Kelas</th>
                      <th className="w-20 text-center">Ringan</th>
                      <th className="w-20 text-center">Sedang</th>
                      <th className="w-20 text-center">Berat</th>
                      <th className="w-32 text-center">Jumlah Dilakukan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 print:divide-slate-300">
                    {groupedByStudent.map((row, idx) => (
                      <tr key={row.key}>
                        <td className="font-mono tabular-nums text-slate-500 dark:text-slate-400 print:text-black">
                          {idx + 1}
                        </td>
                        <td className="font-semibold text-slate-900 dark:text-white print:text-black">
                          {row.nama}
                        </td>
                        <td className="text-slate-600 dark:text-slate-300 print:text-black">
                          {row.kelas}
                        </td>
                        <td className="text-center tabular-nums text-emerald-700 dark:text-emerald-300 print:text-black font-semibold">
                          {row.ringan}
                        </td>
                        <td className="text-center tabular-nums text-amber-700 dark:text-amber-300 print:text-black font-semibold">
                          {row.sedang}
                        </td>
                        <td className="text-center tabular-nums text-red-700 dark:text-red-300 print:text-black font-semibold">
                          {row.berat}
                        </td>
                        <td className="text-center tabular-nums font-bold text-slate-900 dark:text-white print:text-black">
                          {row.total} Kali
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-300 dark:border-slate-700 bg-teal-50/70 dark:bg-teal-950/30 print:bg-slate-100 font-bold text-slate-900 dark:text-white print:text-black">
                      <td colSpan={3} className="py-2.5 px-3">
                        TOTAL KESELURUHAN ({groupedByStudent.length} Siswa)
                      </td>
                      <td className="py-2.5 px-3 text-center tabular-nums">{summary.ringan}</td>
                      <td className="py-2.5 px-3 text-center tabular-nums">{summary.sedang}</td>
                      <td className="py-2.5 px-3 text-center tabular-nums">{summary.berat}</td>
                      <td className="py-2.5 px-3 text-center tabular-nums text-teal-800 dark:text-teal-300 print:text-black">
                        {summary.total} Kali
                      </td>
                    </tr>
                  </tfoot>
                </table>
              )}
            </div>
          </div>
        )}

        <div className="no-print">
          <TablePaginationFooter
            totalUploaded={violations.length}
            filteredCount={filteredRecords.length}
            currentPage={currentPage}
            pageSize={pageSize}
            itemLabel="catatan raport siswa"
            onPageChange={(nextPage) => setPage(nextPage)}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
          />
        </div>

        {/* Print Signature Footer */}
        <div className="hidden print:grid grid-cols-2 gap-10 mt-10 text-xs text-black font-serif">
          <div>
            <p>Mengetahui,</p>
            <p>Kepala Madrasah</p>
            <div className="h-16" />
            <p className="font-bold underline">{schoolProfile.namaKepala || '......................'}</p>
            <p>NUPTK. {schoolProfile.nuptkKepala || '-'}</p>
          </div>
          <div>
            <p>{todayTitimangsa(appSettings.defaultKotaTitimangsa || 'Garut')}</p>
            <p>Koordinator BP/BK</p>
            <div className="h-16" />
            <p className="font-bold underline">{schoolProfile.namaBpBk || '......................'}</p>
            <p>NUPTK. {schoolProfile.nuptkBpBk || '-'}</p>
          </div>
        </div>
      </div>

      {/* Photo Lightbox Modal */}
      {previewPhotoUrl && (
        <div
          onClick={() => setPreviewPhotoUrl(null)}
          className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4 no-print"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-3xl max-h-[90vh] bg-white dark:bg-slate-900 rounded-xl p-3 shadow-2xl border border-slate-200 dark:border-slate-700"
          >
            <button
              type="button"
              onClick={() => setPreviewPhotoUrl(null)}
              className="absolute top-3 right-3 p-1.5 rounded-full bg-slate-900/80 text-white hover:bg-slate-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={previewPhotoUrl}
              alt="Pratinjau Foto Pelanggaran"
              className="max-h-[82vh] w-auto rounded-lg object-contain mx-auto"
            />
          </div>
        </div>
      )}
    </div>
  );
}
