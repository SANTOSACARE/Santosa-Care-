import {
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Eye,
  FileCheck2,
  FileText,
  Mail,
  MessageSquareHeart,
  Search,
  ShieldAlert,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type {
  ArchivedLetterRecord,
  ConsultationRecord,
  GuestAttendanceRecord,
  StandaloneBapRecord,
  Student,
  SummonsLetter,
  ViolationRecord,
  WaliKelas,
} from '../types.ts';
import { formatShortSlashDate } from '../utils/dateFormat.ts';
import {
  findStudentMatch,
  findWaliKelasMatch,
  getStudentTtl,
  normalizeClassCode,
  normalizePersonName,
} from '../utils/studentLookup.ts';

interface RiwayatSiswaViewProps {
  students?: Student[];
  waliKelas?: WaliKelas[];
  violations: ViolationRecord[];
  letters: SummonsLetter[];
  letterArchive?: ArchivedLetterRecord[];
  bapRecords?: StandaloneBapRecord[];
  consultations?: ConsultationRecord[];
  guestAttendance?: GuestAttendanceRecord[];
}

interface StudentProcessEvent {
  id: string;
  sortKey: string;
  tanggal: string;
  waktu: string;
  kind: 'pelanggaran' | 'status_log' | 'bap' | 'pemanggilan' | 'perjanjian' | 'konsultasi' | 'tamu';
  badge: string;
  title: string;
  subtitle?: string;
  detail?: string;
  actor?: string;
  docNumber?: string;
}

interface StudentTimelineGroup {
  studentId: string;
  matchedStudent: Student | null;
  nama: string;
  kelas: string;
  nisn: string;
  ttl: string;
  ayah: string;
  ibu: string;
  alamat: string;
  waliKelasName: string;
  items: ViolationRecord[];
  lettersCount: number;
  bapsCount: number;
  agreementsCount: number;
  consultationsCount: number;
  guestsCount: number;
  processEvents: StudentProcessEvent[];
  currentStep: 1 | 2 | 3 | 4;
  overallLabel: string;
}

const PIPELINE_STEPS = [
  { step: 1, label: 'Laporan Masuk' },
  { step: 2, label: 'Proses Penanganan' },
  { step: 3, label: 'Pembinaan & BAP' },
  { step: 4, label: 'Selesai Ditangani' },
] as const;

function matchesGroupStudent(
  recordStudentId: string | undefined,
  recordName: string | undefined,
  recordClass: string | undefined,
  groupStudentId: string,
  matchedStu: Student | null,
  groupName: string,
  groupClass: string,
): boolean {
  const cleanRecId = (recordStudentId || '').trim();
  if (cleanRecId) {
    if (cleanRecId === groupStudentId) return true;
    if (matchedStu && cleanRecId === matchedStu.id) return true;
    if (matchedStu?.nisn) {
      const nisnFromId = cleanRecId.match(/^stu-(?:nisn-)?([0-9]{6,20})(?:-|$)/)?.[1];
      if (nisnFromId && nisnFromId === matchedStu.nisn.trim()) return true;
    }
  }

  const normRecName = normalizePersonName(recordName);
  const normGroupName = normalizePersonName(groupName);
  if (!normRecName || !normGroupName || normRecName !== normGroupName) {
    return false;
  }

  const normRecClass = normalizeClassCode(recordClass);
  const normGroupClass = normalizeClassCode(groupClass);
  if (normRecClass && normGroupClass) {
    return normRecClass === normGroupClass;
  }
  return true;
}

function normalizeSortDateTime(tanggal?: string, waktu?: string): string {
  const cleanDate = (tanggal || '').trim().slice(0, 10) || '0000-00-00';
  const cleanTime = (waktu || '').trim().slice(0, 5) || '00:00';
  return `${cleanDate} ${cleanTime}`;
}

export function RiwayatSiswaView({
  students = [],
  waliKelas = [],
  violations,
  letters,
  letterArchive = [],
  bapRecords = [],
  consultations = [],
  guestAttendance = [],
}: RiwayatSiswaViewProps) {
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PROSES' | 'SELESAI'>('ALL');
  const [expandedStudentId, setExpandedStudentId] = useState<string | null>(null);
  const [fullDetailStudentId, setFullDetailStudentId] = useState<string | null>(null);
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string | null>(null);

  const groupedStudents = useMemo<StudentTimelineGroup[]>(() => {
    const map = new Map<string, ViolationRecord[]>();
    for (const v of violations) {
      const list = map.get(v.studentId) || [];
      list.push(v);
      map.set(v.studentId, list);
    }

    const result: StudentTimelineGroup[] = [];
    for (const [studentId, list] of map.entries()) {
      const sorted = [...list].sort((a, b) =>
        `${a.tanggal} ${a.jam}`.localeCompare(`${b.tanggal} ${b.jam}`),
      );
      const latest = sorted[sorted.length - 1];
      const matchedStu = findStudentMatch(
        students,
        latest.studentId,
        latest.studentSnapshot.nama,
        latest.studentSnapshot.kelas,
      );
      const nama = matchedStu?.nama || latest.studentSnapshot.nama;
      const kelas = matchedStu?.paralel || latest.studentSnapshot.kelas || '-';
      const matchedWali = findWaliKelasMatch(waliKelas, kelas);

      const studentLetters = letters.filter((l) =>
        matchesGroupStudent(l.studentId, l.studentName, l.studentClass, studentId, matchedStu, nama, kelas),
      );
      const studentArchive = letterArchive.filter((a) =>
        matchesGroupStudent(a.studentId, a.nama, a.kelas, studentId, matchedStu, nama, kelas),
      );
      const studentBaps = bapRecords.filter((b) =>
        matchesGroupStudent(b.studentId, b.nama, b.kelas, studentId, matchedStu, nama, kelas),
      );
      const studentConsultations = consultations.filter((c) =>
        matchesGroupStudent(c.studentId, c.nama, c.kelas, studentId, matchedStu, nama, kelas),
      );
      const studentGuests = guestAttendance.filter((g) =>
        matchesGroupStudent(g.studentId, g.nama, g.kelas, studentId, matchedStu, nama, kelas),
      );

      // Deduplicated counts & unified chronological process events
      const processEvents: StudentProcessEvent[] = [];
      const seenBapRefOrNomor = new Set<string>();
      const seenSummonsRefOrNomor = new Set<string>();
      const seenConsultRefOrNomor = new Set<string>();

      for (const v of sorted) {
        processEvents.push({
          id: `vio-${v.id}`,
          sortKey: `${normalizeSortDateTime(v.tanggal, v.jam)}-1`,
          tanggal: v.tanggal,
          waktu: v.jam,
          kind: 'pelanggaran',
          badge: `Pelanggaran ${v.kategori}`,
          title: v.jenisPelanggaran,
          subtitle: `Status: ${v.status}`,
          detail: v.keterangan || undefined,
          actor: v.handledByName || undefined,
        });

        for (let hIdx = 0; hIdx < (v.historyLog || []).length; hIdx++) {
          const entry = v.historyLog[hIdx];
          const isoDate = entry.timestamp ? entry.timestamp.slice(0, 10) : v.tanggal;
          const isoTime = entry.timestamp && entry.timestamp.length >= 16 ? entry.timestamp.slice(11, 16) : v.jam;
          processEvents.push({
            id: `hlog-${v.id}-${hIdx}`,
            sortKey: `${normalizeSortDateTime(isoDate, isoTime)}-2`,
            tanggal: isoDate,
            waktu: isoTime,
            kind: 'status_log',
            badge: `Tahap Penanganan: ${entry.status}`,
            title: `Pembaruan status pelanggaran "${v.jenisPelanggaran}"`,
            detail: entry.note || undefined,
            actor: entry.actor || undefined,
          });
        }
      }

      let bapsCount = 0;
      for (const b of studentBaps) {
        bapsCount += 1;
        seenBapRefOrNomor.add(b.id);
        if (b.nomorSurat) seenBapRefOrNomor.add(b.nomorSurat.trim());
        processEvents.push({
          id: `bap-${b.id}`,
          sortKey: `${normalizeSortDateTime(b.tanggal, b.waktu)}-3`,
          tanggal: b.tanggal,
          waktu: b.waktu,
          kind: 'bap',
          badge: 'BAP / Pemeriksaan',
          title: 'Berita Acara Pemeriksaan (BAP) Siswa',
          subtitle: b.tempat ? `Tempat: ${b.tempat}` : undefined,
          detail: b.keterangan || undefined,
          actor: b.officerName || b.createdByName || undefined,
          docNumber: b.nomorSurat || undefined,
        });
      }

      let summonsCount = 0;
      for (const l of studentLetters) {
        summonsCount += 1;
        seenSummonsRefOrNomor.add(l.id);
        if (l.nomorSurat) seenSummonsRefOrNomor.add(l.nomorSurat.trim());
        processEvents.push({
          id: `let-${l.id}`,
          sortKey: `${normalizeSortDateTime(l.waktuPemanggilan, l.pukul)}-4`,
          tanggal: l.waktuPemanggilan,
          waktu: l.pukul,
          kind: 'pemanggilan',
          badge: 'Pemanggilan Orang Tua',
          title: l.judulSurat || 'Surat Pemanggilan Orang Tua / Wali',
          subtitle: l.tempat ? `Bertempat di ${l.tempat}` : undefined,
          detail: l.jenisPermasalahan || undefined,
          actor: l.createdByName || undefined,
          docNumber: l.nomorSurat || undefined,
        });
      }

      let consultationsCount = 0;
      for (const c of studentConsultations) {
        consultationsCount += 1;
        seenConsultRefOrNomor.add(c.id);
        if (c.nomorSurat) seenConsultRefOrNomor.add(c.nomorSurat.trim());
        processEvents.push({
          id: `con-${c.id}`,
          sortKey: `${normalizeSortDateTime(c.tanggal, c.waktu)}-5`,
          tanggal: c.tanggal,
          waktu: c.waktu,
          kind: 'konsultasi',
          badge: 'Konsultasi Siswa',
          title: 'Sesi Konsultasi & Bimbingan BP/BK',
          subtitle: c.tempat ? `Tempat: ${c.tempat}` : undefined,
          detail: c.keterangan || undefined,
          actor: c.officerName || c.createdByName || undefined,
          docNumber: c.nomorSurat || undefined,
        });
      }

      let agreementsCount = 0;
      for (const arch of studentArchive) {
        const refId = (arch.sourceRefId || '').trim();
        const nomor = (arch.nomorSurat || '').trim();
        if (arch.sourceType === 'bap') {
          if ((refId && seenBapRefOrNomor.has(refId)) || (nomor && seenBapRefOrNomor.has(nomor))) {
            continue;
          }
          bapsCount += 1;
          processEvents.push({
            id: `arch-bap-${arch.id}`,
            sortKey: `${normalizeSortDateTime(arch.tanggal, arch.waktu)}-3`,
            tanggal: arch.tanggal,
            waktu: arch.waktu,
            kind: 'bap',
            badge: 'BAP / Pembinaan',
            title: arch.perihal || 'Berita Acara Pemeriksaan (BAP)',
            detail: arch.keterangan || arch.bapData?.record?.jenisPelanggaran || undefined,
            actor: arch.bapData?.handlingTeacher?.nama || arch.createdByName || undefined,
            docNumber: arch.nomorSurat || undefined,
          });
        } else if (arch.sourceType === 'pemanggilan') {
          if ((refId && seenSummonsRefOrNomor.has(refId)) || (nomor && seenSummonsRefOrNomor.has(nomor))) {
            continue;
          }
          summonsCount += 1;
          processEvents.push({
            id: `arch-let-${arch.id}`,
            sortKey: `${normalizeSortDateTime(arch.tanggal, arch.waktu)}-4`,
            tanggal: arch.tanggal,
            waktu: arch.waktu,
            kind: 'pemanggilan',
            badge: 'Surat Pemanggilan',
            title: arch.perihal || 'Surat Pemanggilan Orang Tua',
            detail: arch.keterangan || arch.summonsData?.jenisPermasalahan || undefined,
            actor: arch.createdByName || undefined,
            docNumber: arch.nomorSurat || undefined,
          });
        } else if (arch.sourceType === 'konsultasi') {
          if ((refId && seenConsultRefOrNomor.has(refId)) || (nomor && seenConsultRefOrNomor.has(nomor))) {
            continue;
          }
          consultationsCount += 1;
          processEvents.push({
            id: `arch-con-${arch.id}`,
            sortKey: `${normalizeSortDateTime(arch.tanggal, arch.waktu)}-5`,
            tanggal: arch.tanggal,
            waktu: arch.waktu,
            kind: 'konsultasi',
            badge: 'Konsultasi Siswa',
            title: arch.perihal || 'Konsultasi & Bimbingan Siswa',
            detail: arch.keterangan || arch.konsultasiData?.keterangan || undefined,
            actor: arch.konsultasiData?.officerName || arch.createdByName || undefined,
            docNumber: arch.nomorSurat || undefined,
          });
        } else {
          agreementsCount += 1;
          const spBadge = arch.perjanjianData?.spLevel
            ? `Surat Perjanjian (${arch.perjanjianData.spLevel})`
            : arch.sourceType === 'pengunduran_diri'
              ? 'Surat Pengunduran Diri'
              : 'Dokumen / Surat Pembinaan';
          processEvents.push({
            id: `arch-doc-${arch.id}`,
            sortKey: `${normalizeSortDateTime(arch.tanggal, arch.waktu)}-6`,
            tanggal: arch.tanggal,
            waktu: arch.waktu,
            kind: 'perjanjian',
            badge: spBadge,
            title: arch.perihal || spBadge,
            subtitle: arch.perjanjianData
              ? `Kategori ${arch.perjanjianData.category} · ${arch.perjanjianData.violationCount} pelanggaran`
              : undefined,
            detail: arch.keterangan || arch.resignationData?.reason || undefined,
            actor: arch.createdByName || undefined,
            docNumber: arch.nomorSurat || undefined,
          });
        }
      }

      for (const g of studentGuests) {
        const attendeeInfo =
          g.sourceType === 'selain_siswa'
            ? `${g.yangHadir || 'Orang Tua/Wali'}${g.namaYangHadir ? ` (${g.namaYangHadir})` : ''}`
            : 'Siswa Hadir';
        processEvents.push({
          id: `guest-${g.id}`,
          sortKey: `${normalizeSortDateTime(g.tanggal, g.waktu)}-7`,
          tanggal: g.tanggal,
          waktu: g.waktu,
          kind: 'tamu',
          badge: 'Daftar Hadir Tamu',
          title: `${attendeeInfo} · ${g.tujuan || 'Kunjungan Sekolah'}`,
          detail: g.tindakLanjut || undefined,
          actor: g.recordedByName || undefined,
        });
      }

      processEvents.sort((a, b) => a.sortKey.localeCompare(b.sortKey));

      const hasPending = sorted.some((x) => x.status === 'Belum Ditangani');
      const hasInProgress = sorted.some((x) => x.status === 'Proses Penanganan');

      let currentStep: 1 | 2 | 3 | 4 = 4;
      let overallLabel = 'Selesai Ditangani';

      if (hasPending) {
        currentStep = 1;
        overallLabel = 'Belum Ditangani';
      } else if (hasInProgress) {
        currentStep = summonsCount > 0 || bapsCount > 0 || agreementsCount > 0 ? 3 : 2;
        overallLabel = 'Sedang Dalam Proses';
      }

      result.push({
        studentId,
        matchedStudent: matchedStu,
        nama,
        kelas,
        nisn: matchedStu?.nisn || '-',
        ttl: getStudentTtl(matchedStu),
        ayah: matchedStu?.ayahKandung || latest.studentSnapshot.ayah || '-',
        ibu: matchedStu?.ibuKandung || latest.studentSnapshot.ibu || '-',
        alamat: matchedStu?.alamatKp || latest.studentSnapshot.alamat || '-',
        waliKelasName: matchedWali?.namaGuru || '-',
        items: sorted,
        lettersCount: summonsCount,
        bapsCount,
        agreementsCount,
        consultationsCount,
        guestsCount: studentGuests.length,
        processEvents,
        currentStep,
        overallLabel,
      });
    }

    return result.sort((a, b) => a.nama.localeCompare(b.nama));
  }, [
    violations,
    letters,
    letterArchive,
    bapRecords,
    consultations,
    guestAttendance,
    students,
    waliKelas,
  ]);

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    for (const g of groupedStudents) {
      if (g.kelas) set.add(g.kelas);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [groupedStudents]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return groupedStudents.filter((g) => {
      if (
        classFilter !== 'ALL' &&
        normalizeClassCode(g.kelas) !== normalizeClassCode(classFilter)
      ) {
        return false;
      }
      if (statusFilter === 'PROSES' && g.currentStep === 4) return false;
      if (statusFilter === 'SELESAI' && g.currentStep !== 4) return false;
      if (
        q &&
        !g.nama.toLowerCase().includes(q) &&
        !g.kelas.toLowerCase().includes(q) &&
        !g.nisn.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [groupedStudents, classFilter, statusFilter, search]);

  const fullDetailGroup = useMemo(
    () => groupedStudents.find((g) => g.studentId === fullDetailStudentId) || null,
    [groupedStudents, fullDetailStudentId],
  );

  useEffect(() => {
    if (!fullDetailGroup && !previewPhotoUrl) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (previewPhotoUrl) {
          setPreviewPhotoUrl(null);
        } else {
          setFullDetailStudentId(null);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [fullDetailGroup, previewPhotoUrl]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
          Riwayat Siswa (Alur Penanganan)
        </h2>
      </div>

      {/* Filters */}
      <div className="p-4 rounded-xl border border-teal-200/80 dark:border-teal-900/50 bg-white dark:bg-slate-900 motif-religi flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama siswa, kelas, atau NISN..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          />
        </div>
        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 sm:w-40"
        >
          <option value="ALL">Semua Kelas</option>
          {classOptions.map((c) => (
            <option key={c} value={c}>
              Kelas {c}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'PROSES' | 'SELESAI')}
          className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 sm:w-48"
        >
          <option value="ALL">Semua Tahap</option>
          <option value="PROSES">Lagi Proses / Belum</option>
          <option value="SELESAI">Sudah Selesai</option>
        </select>
      </div>

      {/* Alur Penanganan Cards / Table */}
      {filtered.length === 0 ? (
        <div className="p-12 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center text-sm text-slate-500 dark:text-slate-400">
          Belum ada riwayat pelanggaran siswa yang dapat ditampilkan.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((group, idx) => {
            const isExpanded = expandedStudentId === group.studentId;
            const cardTone =
              group.currentStep === 4
                ? 'border-emerald-200/90 dark:border-emerald-900/50 bg-emerald-50/35 dark:bg-emerald-950/20'
                : group.currentStep >= 2
                  ? 'border-amber-200/90 dark:border-amber-900/50 bg-amber-50/35 dark:bg-amber-950/20'
                  : 'border-rose-200/90 dark:border-rose-900/50 bg-rose-50/35 dark:bg-rose-950/20';
            return (
              <div
                key={group.studentId}
                className={`group rounded-xl border ${cardTone} motif-religi overflow-hidden`}
              >
                {/* Header Row */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setExpandedStudentId(isExpanded ? null : group.studentId)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setExpandedStudentId(isExpanded ? null : group.studentId);
                    }
                  }}
                  className="w-full p-5 sm:p-6 text-left hover:bg-white/60 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <span className="font-mono text-xs tabular-nums text-slate-400 pt-1 w-6 shrink-0">
                        {idx + 1}.
                      </span>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                            {group.nama}
                          </h3>
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            · Kelas {group.kelas || '-'}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            · {group.items.length} catatan pelanggaran
                          </span>
                        </div>
                        <p
                          className={`text-xs font-semibold mt-1 ${
                            group.currentStep === 4
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : group.currentStep >= 2
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-red-700 dark:text-red-400'
                          }`}
                        >
                          Status Terkini: {group.overallLabel}
                        </p>
                      </div>
                    </div>

                    {/* Registration-style Stepper Flow + Discreet Detail Icon at End */}
                    <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0">
                      {PIPELINE_STEPS.map((st, sIdx) => {
                        const completed =
                          group.currentStep > st.step || (group.currentStep === 4 && st.step === 4);
                        const active = group.currentStep === st.step && group.currentStep < 4;
                        return (
                          <div key={st.step} className="flex items-center gap-2 shrink-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold tabular-nums border ${
                                  completed
                                    ? 'bg-emerald-600 border-emerald-600 text-white'
                                    : active
                                      ? 'bg-teal-700 border-teal-700 text-white'
                                      : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {completed ? <Check className="w-3.5 h-3.5" /> : st.step}
                              </span>
                              <span
                                className={`text-xs font-medium whitespace-nowrap ${
                                  completed || active
                                    ? 'text-slate-900 dark:text-white font-semibold'
                                    : 'text-slate-400 dark:text-slate-500'
                                }`}
                              >
                                {st.label}
                              </span>
                            </div>
                            {sIdx < PIPELINE_STEPS.length - 1 && (
                              <div
                                className={`w-5 h-px ${
                                  group.currentStep > st.step
                                    ? 'bg-emerald-500'
                                    : 'bg-slate-300 dark:bg-slate-700'
                                }`}
                              />
                            )}
                          </div>
                        );
                      })}

                      {/* Subtle Detail Icon Button at the end of Step 4 (Selesai Ditangani) */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setFullDetailStudentId(group.studentId);
                        }}
                        title={`Lihat detail lengkap riwayat & proses ${group.nama}`}
                        aria-label={`Lihat detail lengkap riwayat dan proses ${group.nama}`}
                        className="ml-1.5 w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-slate-400/75 opacity-75 sm:opacity-45 sm:group-hover:opacity-100 focus-visible:opacity-100 hover:opacity-100 hover:text-teal-700 hover:bg-teal-100/80 dark:text-slate-500 dark:hover:text-teal-300 dark:hover:bg-teal-900/40 transition-all cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                      </button>

                      <span className="text-slate-400 shrink-0">
                        {isExpanded ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronRight className="w-4 h-4" />
                        )}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Detailed Chronological Timeline (Start to End) */}
                {isExpanded && (
                  <div className="px-5 pb-5 pt-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 space-y-3">
                    <div className="p-3 rounded-lg bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                      <p>
                        <span className="text-slate-500 dark:text-slate-400">NISN:</span>{' '}
                        <strong className="font-mono text-slate-900 dark:text-white">{group.nisn}</strong>
                      </p>
                      <p>
                        <span className="text-slate-500 dark:text-slate-400">TTL:</span>{' '}
                        <span className="text-slate-800 dark:text-slate-200">{group.ttl}</span>
                      </p>
                      <p>
                        <span className="text-slate-500 dark:text-slate-400">Ayah / Ibu:</span>{' '}
                        <span className="text-slate-800 dark:text-slate-200">
                          {group.ayah} / {group.ibu}
                        </span>
                      </p>
                      <p>
                        <span className="text-slate-500 dark:text-slate-400">Wali Kelas:</span>{' '}
                        <strong className="text-teal-700 dark:text-teal-400">{group.waliKelasName}</strong>
                      </p>
                      <p className="sm:col-span-2 lg:col-span-4">
                        <span className="text-slate-500 dark:text-slate-400">Alamat:</span>{' '}
                        <span className="text-slate-800 dark:text-slate-200">{group.alamat}</span>
                      </p>
                    </div>
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Kronologi Pelanggaran Dari Awal Hingga Akhir
                    </p>
                    <ol className="relative ml-3 border-l border-slate-300 dark:border-slate-700 space-y-4">
                      {group.items.map((item, itemIdx) => (
                        <li key={item.id} className="pl-5 relative">
                          <span
                            className={`w-2.5 h-2.5 rounded-full absolute -left-[5.5px] top-1.5 ${
                              item.status === 'Selesai Ditangani'
                                ? 'bg-emerald-600'
                                : item.status === 'Proses Penanganan'
                                  ? 'bg-amber-500'
                                  : 'bg-red-600'
                            }`}
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                              Tahap #{itemIdx + 1} · {formatShortSlashDate(item.tanggal)} pukul {item.jam}
                            </div>
                            <span
                              className={`text-xs font-semibold ${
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
                          <p className="text-sm font-medium text-slate-800 dark:text-slate-200 mt-1">
                            [{item.kategori}] {item.jenisPelanggaran}
                          </p>
                          {item.keterangan && (
                            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                              Keterangan: {item.keterangan}
                            </p>
                          )}
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                            Ditangani oleh: {item.handledByName || '-'}
                          </p>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Full-Screen Detail Modal (Hidden by default until Detail icon clicked) */}
      {fullDetailGroup &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="full-riwayat-title"
            className="fixed inset-0 z-[9990] flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden"
          >
            {/* Top Sticky Header */}
            <header className="shrink-0 px-4 sm:px-6 lg:px-8 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4 shadow-sm">
              <div className="min-w-0 flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2
                      id="full-riwayat-title"
                      className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate"
                    >
                      Detail Riwayat & Proses Siswa: {fullDetailGroup.nama}
                    </h2>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      Kelas {fullDetailGroup.kelas}
                    </span>
                    <span
                      className={`px-2 py-0.5 text-[11px] font-semibold rounded-md ${
                        fullDetailGroup.currentStep === 4
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : fullDetailGroup.currentStep >= 2
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                      }`}
                    >
                      {fullDetailGroup.overallLabel}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    NISN: <span className="font-mono">{fullDetailGroup.nisn}</span> · Wali Kelas:{' '}
                    {fullDetailGroup.waliKelasName}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setFullDetailStudentId(null)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
                <span>Tutup</span>
              </button>
            </header>

            {/* Full-Screen Scrollable Content */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6">
              <div className="max-w-6xl mx-auto space-y-6">
                {/* Pipeline Banner + Identitas Siswa */}
                <section className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5 shadow-sm">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                        Status Alur Penanganan
                      </p>
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white mt-0.5">
                        Tahap {fullDetailGroup.currentStep} dari 4 · {fullDetailGroup.overallLabel}
                      </h3>
                    </div>
                    <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0">
                      {PIPELINE_STEPS.map((st, sIdx) => {
                        const completed =
                          fullDetailGroup.currentStep > st.step ||
                          (fullDetailGroup.currentStep === 4 && st.step === 4);
                        const active =
                          fullDetailGroup.currentStep === st.step && fullDetailGroup.currentStep < 4;
                        return (
                          <div key={st.step} className="flex items-center gap-2 shrink-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold tabular-nums border ${
                                  completed
                                    ? 'bg-emerald-600 border-emerald-600 text-white'
                                    : active
                                      ? 'bg-teal-700 border-teal-700 text-white'
                                      : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {completed ? <Check className="w-3.5 h-3.5" /> : st.step}
                              </span>
                              <span
                                className={`text-xs font-medium whitespace-nowrap ${
                                  completed || active
                                    ? 'text-slate-900 dark:text-white font-semibold'
                                    : 'text-slate-400 dark:text-slate-500'
                                }`}
                              >
                                {st.label}
                              </span>
                            </div>
                            {sIdx < PIPELINE_STEPS.length - 1 && (
                              <div
                                className={`w-6 h-0.5 ${
                                  fullDetailGroup.currentStep > st.step
                                    ? 'bg-emerald-500'
                                    : 'bg-slate-200 dark:bg-slate-700'
                                }`}
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Identitas Siswa */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                      <span className="text-slate-500 dark:text-slate-400 block">Nama Lengkap</span>
                      <strong className="text-slate-900 dark:text-white text-sm mt-0.5 block">
                        {fullDetailGroup.nama}
                      </strong>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                      <span className="text-slate-500 dark:text-slate-400 block">Kelas / NISN</span>
                      <strong className="text-slate-900 dark:text-white text-sm mt-0.5 block">
                        Kelas {fullDetailGroup.kelas} ·{' '}
                        <span className="font-mono">{fullDetailGroup.nisn}</span>
                      </strong>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                      <span className="text-slate-500 dark:text-slate-400 block">
                        Tempat, Tanggal Lahir
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-white text-sm mt-0.5 block">
                        {fullDetailGroup.ttl}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                      <span className="text-slate-500 dark:text-slate-400 block">Wali Kelas</span>
                      <strong className="text-teal-700 dark:text-teal-400 text-sm mt-0.5 block">
                        {fullDetailGroup.waliKelasName}
                      </strong>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 sm:col-span-2">
                      <span className="text-slate-500 dark:text-slate-400 block">
                        Nama Ayah / Nama Ibu
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-white text-sm mt-0.5 block">
                        {fullDetailGroup.ayah} / {fullDetailGroup.ibu}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 sm:col-span-2">
                      <span className="text-slate-500 dark:text-slate-400 block">Alamat Rumah</span>
                      <span className="font-medium text-slate-800 dark:text-slate-200 text-sm mt-0.5 block">
                        {fullDetailGroup.alamat}
                      </span>
                    </div>
                  </div>
                </section>

                {/* Ringkasan Proses yang Sudah Dilalui */}
                <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                  <div className="p-4 rounded-xl border border-rose-200/80 dark:border-rose-900/50 bg-white dark:bg-slate-900">
                    <div className="flex items-center justify-between text-rose-700 dark:text-rose-400">
                      <span className="text-xs font-semibold">Total Pelanggaran</span>
                      <ShieldAlert className="w-4 h-4" />
                    </div>
                    <p className="font-display text-2xl font-extrabold text-slate-900 dark:text-white mt-2 tabular-nums">
                      {fullDetailGroup.items.length}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      {fullDetailGroup.items.filter((x) => x.status === 'Selesai Ditangani').length}{' '}
                      selesai ·{' '}
                      {fullDetailGroup.items.filter((x) => x.status !== 'Selesai Ditangani').length}{' '}
                      belum/proses
                    </p>
                  </div>

                  <div className="p-4 rounded-xl border border-amber-200/80 dark:border-amber-900/50 bg-white dark:bg-slate-900">
                    <div className="flex items-center justify-between text-amber-700 dark:text-amber-400">
                      <span className="text-xs font-semibold">BAP & Pemeriksaan</span>
                      <FileCheck2 className="w-4 h-4" />
                    </div>
                    <p className="font-display text-2xl font-extrabold text-slate-900 dark:text-white mt-2 tabular-nums">
                      {fullDetailGroup.bapsCount}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      Berita acara pemeriksaan siswa
                    </p>
                  </div>

                  <div className="p-4 rounded-xl border border-teal-200/80 dark:border-teal-900/50 bg-white dark:bg-slate-900">
                    <div className="flex items-center justify-between text-teal-700 dark:text-teal-400">
                      <span className="text-xs font-semibold">Surat & Perjanjian</span>
                      <Mail className="w-4 h-4" />
                    </div>
                    <p className="font-display text-2xl font-extrabold text-slate-900 dark:text-white mt-2 tabular-nums">
                      {fullDetailGroup.lettersCount + fullDetailGroup.agreementsCount}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      {fullDetailGroup.lettersCount} pemanggilan · {fullDetailGroup.agreementsCount}{' '}
                      SP/surat lain
                    </p>
                  </div>

                  <div className="p-4 rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-white dark:bg-slate-900">
                    <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400">
                      <span className="text-xs font-semibold">Konsultasi & Tamu</span>
                      <MessageSquareHeart className="w-4 h-4" />
                    </div>
                    <p className="font-display text-2xl font-extrabold text-slate-900 dark:text-white mt-2 tabular-nums">
                      {fullDetailGroup.consultationsCount + fullDetailGroup.guestsCount}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      {fullDetailGroup.consultationsCount} konsultasi · {fullDetailGroup.guestsCount}{' '}
                      kehadiran tamu/ortu
                    </p>
                  </div>
                </section>

                {/* Two-Column Breakdown: Rincian Pelanggaran & Linimasa Proses */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Left: Rincian Pelanggaran */}
                  <section className="lg:col-span-6 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4 shadow-sm">
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                      <div className="flex items-center gap-2">
                        <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                        <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                          Rincian Catatan Pelanggaran ({fullDetailGroup.items.length})
                        </h3>
                      </div>
                    </div>

                    <div className="space-y-3">
                      {fullDetailGroup.items.map((item, idx) => (
                        <article
                          key={item.id}
                          className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                                #{idx + 1}
                              </span>
                              <span
                                className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                                  item.kategori === 'Berat'
                                    ? 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300'
                                    : item.kategori === 'Sedang'
                                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                      : 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                                }`}
                              >
                                {item.kategori}
                              </span>
                              <span className="text-xs text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 tabular-nums">
                                <Calendar className="w-3 h-3" />
                                {formatShortSlashDate(item.tanggal)} · {item.jam}
                              </span>
                            </div>
                            <span
                              className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                                item.status === 'Selesai Ditangani'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : item.status === 'Proses Penanganan'
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                    : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                              }`}
                            >
                              {item.status}
                            </span>
                          </div>

                          <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                            {item.jenisPelanggaran}
                          </h4>

                          {item.keterangan && (
                            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                              <span className="font-semibold">Keterangan:</span> {item.keterangan}
                            </p>
                          )}

                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Petugas / Ditangani oleh:{' '}
                            <strong className="text-slate-700 dark:text-slate-200">
                              {item.handledByName || '-'}
                            </strong>
                          </p>

                          {item.fotoDataUrl && (
                            <div className="pt-1">
                              <button
                                type="button"
                                onClick={() => setPreviewPhotoUrl(item.fotoDataUrl || null)}
                                className="group/img inline-flex items-center gap-2 p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-500 transition-colors cursor-pointer"
                              >
                                <img
                                  src={item.fotoDataUrl}
                                  alt={`Bukti ${item.jenisPelanggaran}`}
                                  className="w-12 h-12 object-cover rounded"
                                />
                                <span className="text-[11px] font-medium text-teal-700 dark:text-teal-400 pr-2">
                                  Lihat Foto Bukti
                                </span>
                              </button>
                            </div>
                          )}

                          {item.historyLog && item.historyLog.length > 0 && (
                            <div className="pt-2 mt-2 border-t border-slate-200/80 dark:border-slate-700/80 space-y-1">
                              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                Jejak Status Pelanggaran:
                              </p>
                              {item.historyLog.map((hl, hlIdx) => (
                                <div
                                  key={`${item.id}-hl-${hlIdx}`}
                                  className="text-[11px] text-slate-600 dark:text-slate-300 flex items-start gap-1.5"
                                >
                                  <CheckCircle2 className="w-3 h-3 text-teal-600 shrink-0 mt-0.5" />
                                  <span>
                                    <strong>{hl.status}</strong> — {hl.note || 'Diperbarui'}{' '}
                                    {hl.actor ? `(${hl.actor})` : ''}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </article>
                      ))}
                    </div>
                  </section>

                  {/* Right: Linimasa Proses Pembinaan yang Sudah Dilalui Anak */}
                  <section className="lg:col-span-6 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4 shadow-sm">
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                        <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                          Proses yang Sudah Dilalui Anak ({fullDetailGroup.processEvents.length})
                        </h3>
                      </div>
                    </div>

                    <ol className="relative ml-3 border-l-2 border-slate-200 dark:border-slate-800 space-y-4">
                      {fullDetailGroup.processEvents.map((ev) => {
                        const dotTone =
                          ev.kind === 'pelanggaran'
                            ? 'bg-rose-600'
                            : ev.kind === 'bap'
                              ? 'bg-amber-500'
                              : ev.kind === 'pemanggilan'
                                ? 'bg-indigo-600'
                                : ev.kind === 'perjanjian'
                                  ? 'bg-teal-600'
                                  : ev.kind === 'konsultasi'
                                    ? 'bg-emerald-600'
                                    : ev.kind === 'tamu'
                                      ? 'bg-cyan-600'
                                      : 'bg-slate-500';
                        const badgeTone =
                          ev.kind === 'pelanggaran'
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                            : ev.kind === 'bap'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                              : ev.kind === 'pemanggilan'
                                ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300'
                                : ev.kind === 'perjanjian'
                                  ? 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
                                  : ev.kind === 'konsultasi'
                                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                    : ev.kind === 'tamu'
                                      ? 'bg-cyan-100 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300'
                                      : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';

                        return (
                          <li key={ev.id} className="pl-5 relative">
                            <span
                              className={`w-3 h-3 rounded-full ring-4 ring-white dark:ring-slate-900 absolute -left-[7px] top-1.5 ${dotTone}`}
                            />
                            <div className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className={`text-[11px] font-semibold px-2 py-0.5 rounded ${badgeTone}`}>
                                  {ev.badge}
                                </span>
                                <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                  {ev.tanggal ? formatShortSlashDate(ev.tanggal) : '-'}
                                  {ev.waktu ? ` · ${ev.waktu}` : ''}
                                </span>
                              </div>
                              <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                                {ev.title}
                              </p>
                              {ev.docNumber && (
                                <p className="text-[11px] font-mono text-teal-700 dark:text-teal-400">
                                  No. Dokumen: {ev.docNumber}
                                </p>
                              )}
                              {ev.subtitle && (
                                <p className="text-xs text-slate-600 dark:text-slate-300">
                                  {ev.subtitle}
                                </p>
                              )}
                              {ev.detail && (
                                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                                  {ev.detail}
                                </p>
                              )}
                              {ev.actor && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 pt-0.5">
                                  {ev.kind === 'tamu' ? (
                                    <Users className="w-3 h-3" />
                                  ) : (
                                    <UserCheck className="w-3 h-3" />
                                  )}
                                  <span>Petugas / Pencatat: {ev.actor}</span>
                                </p>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  </section>
                </div>
              </div>
            </div>

            {/* Optional Lightbox for Violation Photo Evidence */}
            {previewPhotoUrl && (
              <div
                role="dialog"
                aria-modal="true"
                onClick={() => setPreviewPhotoUrl(null)}
                className="fixed inset-0 z-[9995] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="relative max-w-3xl max-h-[90vh] bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-700 shadow-2xl"
                >
                  <button
                    type="button"
                    onClick={() => setPreviewPhotoUrl(null)}
                    aria-label="Tutup foto bukti"
                    className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-slate-900 text-white border border-slate-700 flex items-center justify-center hover:bg-slate-800 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <img
                    src={previewPhotoUrl}
                    alt="Foto bukti pelanggaran"
                    className="max-h-[82vh] w-auto rounded-xl object-contain"
                  />
                </div>
              </div>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}
