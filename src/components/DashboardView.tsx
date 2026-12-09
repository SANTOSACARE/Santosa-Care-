import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  RefreshCw,
  Users,
} from 'lucide-react';
import { useMemo, useRef, useState, type MouseEvent } from 'react';
import type { HandlingStatus, Student, ViolationRecord } from '../types.ts';
import { formatShortSlashDate } from '../utils/dateFormat.ts';
import {
  filterStudentsByQuery,
  findExactTypedStudent,
  getStudentTtl,
  matchesViolationToStudent,
} from '../utils/studentLookup.ts';
import { StudentSearchPicker } from './StudentSearchPicker.tsx';

interface DashboardViewProps {
  students: Student[];
  violations: ViolationRecord[];
  isAdmin: boolean;
  syncingAll: boolean;
  onSyncAllDasi: () => Promise<void>;
  onNavigate: (tab: string, options?: { statusFilter?: 'ALL' | HandlingStatus }) => void;
}

export function DashboardView({
  students,
  violations,
  isAdmin,
  syncingAll,
  onSyncAllDasi,
  onNavigate,
}: DashboardViewProps) {
  const [studentQuery, setStudentQuery] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const kpiCardRefs = useRef<Array<HTMLButtonElement | null>>([]);

  function resetKpiCardMotion(el: HTMLButtonElement | null) {
    if (!el) return;
    el.style.setProperty('--kpi-rx', '0deg');
    el.style.setProperty('--kpi-ry', '0deg');
    el.style.setProperty('--kpi-tx', '0px');
    el.style.setProperty('--kpi-ty', '0px');
    el.style.setProperty('--kpi-scale', '1');
    el.style.setProperty('--kpi-glow', '0');
  }

  function handleKpiSectionMouseMove(e: MouseEvent<HTMLElement>) {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const proximityRadius = 56;
    for (const el of kpiCardRefs.current) {
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const inside =
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom;

      if (inside) {
        const nx = Math.max(-1, Math.min(1, (e.clientX - cx) / (rect.width / 2)));
        const ny = Math.max(-1, Math.min(1, (e.clientY - cy) / (rect.height / 2)));
        el.style.setProperty('--kpi-rx', `${(-ny * 5).toFixed(2)}deg`);
        el.style.setProperty('--kpi-ry', `${(nx * 6).toFixed(2)}deg`);
        el.style.setProperty('--kpi-tx', `${(nx * 4.5).toFixed(2)}px`);
        el.style.setProperty('--kpi-ty', `${(ny * 4.5 - 7).toFixed(2)}px`);
        el.style.setProperty('--kpi-scale', '1.028');
        el.style.setProperty('--kpi-mx', `${((nx + 1) * 50).toFixed(1)}%`);
        el.style.setProperty('--kpi-my', `${((ny + 1) * 50).toFixed(1)}%`);
        el.style.setProperty('--kpi-glow', '1');
        continue;
      }

      const clampedX = Math.max(rect.left, Math.min(rect.right, e.clientX));
      const clampedY = Math.max(rect.top, Math.min(rect.bottom, e.clientY));
      const edgeDist = Math.hypot(e.clientX - clampedX, e.clientY - clampedY);

      if (edgeDist <= proximityRadius) {
        const factor = 1 - edgeDist / proximityRadius;
        const vecX = e.clientX - cx;
        const vecY = e.clientY - cy;
        const len = Math.hypot(vecX, vecY) || 1;
        const dirX = vecX / len;
        const dirY = vecY / len;
        el.style.setProperty('--kpi-rx', `${(-dirY * factor * 2.5).toFixed(2)}deg`);
        el.style.setProperty('--kpi-ry', `${(dirX * factor * 3).toFixed(2)}deg`);
        el.style.setProperty('--kpi-tx', `${(dirX * factor * 5).toFixed(2)}px`);
        el.style.setProperty('--kpi-ty', `${(dirY * factor * 4 - factor * 3).toFixed(2)}px`);
        el.style.setProperty('--kpi-scale', `${(1 + factor * 0.015).toFixed(4)}`);
        el.style.setProperty('--kpi-mx', `${(((clampedX - rect.left) / rect.width) * 100).toFixed(1)}%`);
        el.style.setProperty('--kpi-my', `${(((clampedY - rect.top) / rect.height) * 100).toFixed(1)}%`);
        el.style.setProperty('--kpi-glow', `${(factor * 0.55).toFixed(2)}`);
      } else {
        resetKpiCardMotion(el);
      }
    }
  }

  function handleKpiSectionMouseLeave() {
    for (const el of kpiCardRefs.current) {
      resetKpiCardMotion(el);
    }
  }

  // Compute unique students by handling status
  const statusSummary = useMemo(() => {
    const byStudent = new Map<string, ViolationRecord[]>();
    for (const v of violations) {
      const arr = byStudent.get(v.studentId) || [];
      arr.push(v);
      byStudent.set(v.studentId, arr);
    }

    let sudahDitangani = 0;
    let prosesPenanganan = 0;
    let belumDitangani = 0;

    for (const list of byStudent.values()) {
      if (list.some((x) => x.status === 'Belum Ditangani')) {
        belumDitangani++;
      } else if (list.some((x) => x.status === 'Proses Penanganan')) {
        prosesPenanganan++;
      } else {
        sudahDitangani++;
      }
    }

    const caseSudah = violations.filter((v) => v.status === 'Selesai Ditangani').length;
    const caseProses = violations.filter((v) => v.status === 'Proses Penanganan').length;
    const caseBelum = violations.filter((v) => v.status === 'Belum Ditangani').length;

    return {
      sudahDitangani,
      prosesPenanganan,
      belumDitangani,
      totalStudentsWithCases: byStudent.size,
      caseSudah,
      caseProses,
      caseBelum,
    };
  }, [violations]);

  // Student search filter for viewing student's personal history
  const matchingStudents = useMemo(() => {
    const q = studentQuery.trim();
    if (!q) {
      const idsWithViolations = new Set(violations.map((v) => v.studentId));
      const withCases = students.filter(
        (s) => idsWithViolations.has(s.id) || violations.some((v) => matchesViolationToStudent(v, s)),
      );
      return withCases.slice(0, 8);
    }
    return filterStudentsByQuery(students, q).slice(0, 8);
  }, [studentQuery, students, violations]);

  const activeStudent = useMemo(() => {
    if (selectedStudentId) {
      return students.find((s) => s.id === selectedStudentId) || null;
    }
    return findExactTypedStudent(students, studentQuery);
  }, [selectedStudentId, students, studentQuery]);

  const studentHistory = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    if (activeStudent) {
      return violations
        .filter((v) => matchesViolationToStudent(v, activeStudent))
        .sort((a, b) => `${b.tanggal} ${b.jam}`.localeCompare(`${a.tanggal} ${a.jam}`));
    }
    if (q) {
      return violations
        .filter(
          (v) =>
            v.studentSnapshot.nama.toLowerCase().includes(q) ||
            v.studentSnapshot.kelas.toLowerCase().includes(q),
        )
        .sort((a, b) => `${b.tanggal} ${b.jam}`.localeCompare(`${a.tanggal} ${a.jam}`));
    }
    return [];
  }, [activeStudent, studentQuery, violations]);

  // Top 10 students with most violations (with custom date filter)
  const top10Offenders = useMemo(() => {
    const filtered = violations.filter((v) => {
      if (dateFrom && v.tanggal < dateFrom) return false;
      if (dateTo && v.tanggal > dateTo) return false;
      return true;
    });

    const grouped = new Map<
      string,
      {
        studentId: string;
        nama: string;
        kelas: string;
        jenisSet: Set<string>;
        ringan: number;
        sedang: number;
        berat: number;
        count: number;
      }
    >();

    for (const v of filtered) {
      const existing = grouped.get(v.studentId);
      if (existing) {
        existing.count += 1;
        existing.jenisSet.add(v.jenisPelanggaran);
        if (v.kategori === 'Ringan') existing.ringan += 1;
        else if (v.kategori === 'Sedang') existing.sedang += 1;
        else if (v.kategori === 'Berat') existing.berat += 1;
      } else {
        grouped.set(v.studentId, {
          studentId: v.studentId,
          nama: v.studentSnapshot.nama,
          kelas: v.studentSnapshot.kelas,
          jenisSet: new Set([v.jenisPelanggaran]),
          ringan: v.kategori === 'Ringan' ? 1 : 0,
          sedang: v.kategori === 'Sedang' ? 1 : 0,
          berat: v.kategori === 'Berat' ? 1 : 0,
          count: 1,
        });
      }
    }

    return Array.from(grouped.values())
      .sort((a, b) => b.count - a.count || a.nama.localeCompare(b.nama))
      .slice(0, 10)
      .map((item) => ({
        ...item,
        jenisRingkasan: Array.from(item.jenisSet).join(', '),
      }));
  }, [violations, dateFrom, dateTo]);

  return (
    <div className="space-y-6">
      {students.length === 0 && (
        <div className="p-5 rounded-xl border border-teal-200 dark:border-teal-900/60 bg-teal-50/70 dark:bg-teal-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Data Siswa &amp; Wali Kelas Belum Disinkronkan
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
              Tarik data siswa dan wali kelas langsung dari spreadsheet Dasi agar pencarian siswa dan pencatatan pelanggaran siap digunakan.
            </p>
          </div>
          {isAdmin ? (
            <button
              type="button"
              disabled={syncingAll}
              onClick={() => void onSyncAllDasi()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${syncingAll ? 'animate-spin' : ''}`} />
              <span>{syncingAll ? 'Menyinkronkan...' : 'Singkron Dasi Sekarang'}</span>
            </button>
          ) : (
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Hubungi Admin untuk melakukan Singkron Dasi.
            </span>
          )}
        </div>
      )}

      {/* KPI Strip (Interactive Hover Motion & Click to Details) */}
      <section
        onMouseMove={handleKpiSectionMouseMove}
        onMouseLeave={handleKpiSectionMouseLeave}
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 lg:gap-6 p-1 -m-1"
      >
        <button
          ref={(el) => {
            kpiCardRefs.current[0] = el;
          }}
          type="button"
          onClick={() => onNavigate('pelanggaran', { statusFilter: 'Selesai Ditangani' })}
          title="Klik untuk melihat rincian data siswa yang sudah selesai ditangani"
          className="group kpi-interactive-card relative overflow-hidden text-left p-5 sm:p-6 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/85 dark:bg-emerald-950/35 motif-religi cursor-pointer hover:border-emerald-400 dark:hover:border-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          <span
            aria-hidden="true"
            className="kpi-interactive-glow pointer-events-none absolute inset-0"
          />
          <div className="relative z-10">
            <div className="flex items-center justify-between text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              <span>Sudah Ditangani</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 transition-transform duration-300 group-hover:scale-115 group-hover:rotate-6" />
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="font-display text-3xl font-bold tabular-nums text-emerald-950 dark:text-white">
                {statusSummary.sudahDitangani}
              </span>
              <span className="text-xs text-emerald-700 dark:text-emerald-300">Siswa</span>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-emerald-700/90 dark:text-emerald-300/80">
              <span className="tabular-nums">{statusSummary.caseSudah} kasus selesai ditangani</span>
              <span className="inline-flex items-center gap-0.5 font-semibold text-emerald-800 dark:text-emerald-300 opacity-75 group-hover:opacity-100 shrink-0">
                <span>Rincian</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1" />
              </span>
            </div>
          </div>
        </button>

        <button
          ref={(el) => {
            kpiCardRefs.current[1] = el;
          }}
          type="button"
          onClick={() => onNavigate('pelanggaran', { statusFilter: 'Proses Penanganan' })}
          title="Klik untuk melihat rincian data siswa yang sedang dalam proses penanganan"
          className="group kpi-interactive-card relative overflow-hidden text-left p-5 sm:p-6 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/85 dark:bg-amber-950/35 motif-religi cursor-pointer hover:border-amber-400 dark:hover:border-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
        >
          <span
            aria-hidden="true"
            className="kpi-interactive-glow pointer-events-none absolute inset-0"
          />
          <div className="relative z-10">
            <div className="flex items-center justify-between text-xs font-semibold text-amber-800 dark:text-amber-300">
              <span>Proses Penanganan</span>
              <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 transition-transform duration-300 group-hover:scale-115 group-hover:rotate-12" />
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="font-display text-3xl font-bold tabular-nums text-amber-950 dark:text-white">
                {statusSummary.prosesPenanganan}
              </span>
              <span className="text-xs text-amber-700 dark:text-amber-300">Siswa</span>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-amber-700/90 dark:text-amber-300/80">
              <span className="tabular-nums">{statusSummary.caseProses} kasus dalam pembinaan</span>
              <span className="inline-flex items-center gap-0.5 font-semibold text-amber-800 dark:text-amber-300 opacity-75 group-hover:opacity-100 shrink-0">
                <span>Rincian</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1" />
              </span>
            </div>
          </div>
        </button>

        <button
          ref={(el) => {
            kpiCardRefs.current[2] = el;
          }}
          type="button"
          onClick={() => onNavigate('pelanggaran', { statusFilter: 'Belum Ditangani' })}
          title="Klik untuk melihat rincian data siswa yang belum ditangani"
          className="group kpi-interactive-card relative overflow-hidden text-left p-5 sm:p-6 rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50/85 dark:bg-rose-950/35 motif-religi cursor-pointer hover:border-rose-400 dark:hover:border-rose-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
        >
          <span
            aria-hidden="true"
            className="kpi-interactive-glow pointer-events-none absolute inset-0"
          />
          <div className="relative z-10">
            <div className="flex items-center justify-between text-xs font-semibold text-rose-800 dark:text-rose-300">
              <span>Belum Ditangani</span>
              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 transition-transform duration-300 group-hover:scale-115 group-hover:-rotate-6" />
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="font-display text-3xl font-bold tabular-nums text-rose-950 dark:text-white">
                {statusSummary.belumDitangani}
              </span>
              <span className="text-xs text-rose-700 dark:text-rose-300">Siswa</span>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-rose-700/90 dark:text-rose-300/80">
              <span className="tabular-nums">{statusSummary.caseBelum} kasus menunggu tindak lanjut</span>
              <span className="inline-flex items-center gap-0.5 font-semibold text-rose-800 dark:text-rose-300 opacity-75 group-hover:opacity-100 shrink-0">
                <span>Rincian</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1" />
              </span>
            </div>
          </div>
        </button>

        <button
          ref={(el) => {
            kpiCardRefs.current[3] = el;
          }}
          type="button"
          onClick={() => onNavigate('siswa')}
          title="Klik untuk membuka rincian seluruh Data Siswa"
          className="group kpi-interactive-card relative overflow-hidden text-left p-5 sm:p-6 rounded-xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/85 dark:bg-teal-950/35 motif-religi cursor-pointer hover:border-teal-400 dark:hover:border-teal-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
        >
          <span
            aria-hidden="true"
            className="kpi-interactive-glow pointer-events-none absolute inset-0"
          />
          <div className="relative z-10">
            <div className="flex items-center justify-between text-xs font-semibold text-teal-800 dark:text-teal-300">
              <span>Total Data Siswa</span>
              <Users className="w-4 h-4 text-teal-700 dark:text-teal-400 transition-transform duration-300 group-hover:scale-115 group-hover:rotate-6" />
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="font-display text-3xl font-bold tabular-nums text-teal-950 dark:text-white">
                {students.length}
              </span>
              <span className="text-xs text-teal-700 dark:text-teal-300">Siswa</span>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-teal-700/90 dark:text-teal-300/80">
              <span className="tabular-nums">{violations.length} total catatan pelanggaran</span>
              <span className="inline-flex items-center gap-0.5 font-semibold text-teal-800 dark:text-teal-300 opacity-75 group-hover:opacity-100 shrink-0">
                <span>Rincian</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1" />
              </span>
            </div>
          </div>
        </button>
      </section>

      {/* Main Split: Student History Search + Top 10 Offenders */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 lg:gap-7">
        {/* Student Violation History Filter/Search */}
        <section className="xl:col-span-5 rounded-xl border border-sky-200/80 dark:border-sky-900/60 bg-white dark:bg-slate-900 motif-religi p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Riwayat Pelanggaran Siswa
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('riwayat')}
              className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Lihat Alur Lengkap
            </button>
          </div>

          <div className="mt-4 space-y-3">
            <StudentSearchPicker
              students={students}
              selectedStudentId={activeStudent?.id || selectedStudentId}
              query={studentQuery}
              onQueryChange={setStudentQuery}
              onSelectStudent={(stu) => setSelectedStudentId(stu?.id || '')}
              placeholder="Ketik nama siswa, kelas (mis. 7A), atau NISN..."
              allClearedLabel="Reset Pilihan"
            />

            {matchingStudents.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {matchingStudents.map((stu) => {
                  const active = (activeStudent?.id || selectedStudentId) === stu.id;
                  return (
                    <button
                      key={stu.id}
                      type="button"
                      onClick={() => {
                        if (active) {
                          setSelectedStudentId('');
                          setStudentQuery('');
                        } else {
                          setSelectedStudentId(stu.id);
                          setStudentQuery(stu.nama);
                        }
                      }}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-teal-700 border-teal-700 text-white dark:bg-teal-600 dark:border-teal-600'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-teal-500'
                      }`}
                    >
                      {stu.nama} ({stu.paralel || '-'})
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {activeStudent && (
            <div className="mt-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-800 text-xs grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
              <p>
                <span className="text-slate-500 dark:text-slate-400">Nama:</span>{' '}
                <strong className="text-slate-900 dark:text-white">{activeStudent.nama}</strong>
              </p>
              <p>
                <span className="text-slate-500 dark:text-slate-400">Kelas / NISN:</span>{' '}
                <strong className="text-slate-900 dark:text-white">
                  {activeStudent.paralel || '-'} · <span className="font-mono">{activeStudent.nisn || '-'}</span>
                </strong>
              </p>
              <p>
                <span className="text-slate-500 dark:text-slate-400">TTL:</span>{' '}
                <span className="text-slate-800 dark:text-slate-200">{getStudentTtl(activeStudent)}</span>
              </p>
              <p>
                <span className="text-slate-500 dark:text-slate-400">Ortu:</span>{' '}
                <span className="text-slate-800 dark:text-slate-200">
                  {activeStudent.ayahKandung || '-'} / {activeStudent.ibuKandung || '-'}
                </span>
              </p>
              <p className="sm:col-span-2 truncate" title={activeStudent.alamatKp || '-'}>
                <span className="text-slate-500 dark:text-slate-400">Alamat:</span>{' '}
                <span className="text-slate-800 dark:text-slate-200">{activeStudent.alamatKp || '-'}</span>
              </p>
            </div>
          )}

          <div className="mt-4 flex-1">
            {!studentQuery.trim() && !activeStudent ? (
              <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                Masukkan nama siswa atau pilih salah satu siswa di atas untuk menampilkan identitas dan riwayatnya.
              </div>
            ) : studentHistory.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                {activeStudent
                  ? `Siswa ${activeStudent.nama} belum memiliki catatan pelanggaran (Tertib / Nihil).`
                  : 'Belum ada catatan pelanggaran untuk pencarian ini.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-80 overflow-y-auto pr-1">
                {studentHistory.map((item) => (
                  <div key={item.id} className="py-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {item.studentSnapshot.nama}
                      </span>
                      <span
                        className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                          item.status === 'Selesai Ditangani'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : item.status === 'Proses Penanganan'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-red-700 dark:text-red-400'
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5 tabular-nums">
                      <span>{formatShortSlashDate(item.tanggal)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.jam}</span>
                      <span aria-hidden="true">·</span>
                      <span>Kelas {item.studentSnapshot.kelas || '-'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        Kategori {item.kategori}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300">
                      {item.jenisPelanggaran}
                      {item.keterangan ? ` — ${item.keterangan}` : ''}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Top 10 Offenders with Custom Date Range */}
        <section className="xl:col-span-7 rounded-xl border border-teal-200/80 dark:border-teal-900/60 bg-white dark:bg-slate-900 motif-religi p-5 sm:p-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              10 Siswa Terbanyak Melakukan Pelanggaran
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <span>Dari</span>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="px-2 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
                />
              </label>
              <label className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <span>Sampai</span>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="px-2 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
                />
              </label>
              {(dateFrom || dateTo) && (
                <button
                  type="button"
                  onClick={() => {
                    setDateFrom('');
                    setDateTo('');
                  }}
                  className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
            {top10Offenders.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                Belum ada data pelanggaran pada rentang tanggal ini.
              </div>
            ) : (
              <table className="w-full text-left table-religi">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <th className="w-14">No</th>
                    <th>Nama</th>
                    <th className="w-24">Kelas</th>
                    <th>Jenis Pelanggaran</th>
                    <th className="whitespace-nowrap">Kategori &amp; Jumlah</th>
                    <th className="text-right whitespace-nowrap">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 text-sm">
                  {top10Offenders.map((row, idx) => (
                    <tr
                      key={row.studentId}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <td className="tabular-nums font-mono text-xs text-slate-600 dark:text-slate-300">
                        {idx + 1}
                      </td>
                      <td className="font-semibold text-slate-900 dark:text-slate-100">
                        {row.nama}
                      </td>
                      <td className="text-slate-700 dark:text-slate-200 whitespace-nowrap font-medium">
                        {row.kelas || '-'}
                      </td>
                      <td
                        className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 max-w-xs truncate"
                        title={row.jenisRingkasan}
                      >
                        {row.jenisRingkasan}
                      </td>
                      <td className="whitespace-nowrap">
                        <div className="flex flex-wrap items-center gap-1">
                          {row.ringan > 0 && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 text-[11px] font-semibold tabular-nums">
                              Ringan: {row.ringan}
                            </span>
                          )}
                          {row.sedang > 0 && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-[11px] font-semibold tabular-nums">
                              Sedang: {row.sedang}
                            </span>
                          )}
                          {row.berat > 0 && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-[11px] font-semibold tabular-nums">
                              Berat: {row.berat}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="text-right font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                        {row.count}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
