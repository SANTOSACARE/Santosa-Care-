import {
  Eye,
  FileDown,
  FileText,
  MessageSquareHeart,
  Printer,
  Save,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type {
  AppSettings,
  ConsultationRecord,
  SchoolProfile,
  Student,
  UserAccount,
  WaliKelas,
} from '../types.ts';
import { formatHariTanggalLengkap, formatShortSlashDate, nowHm, todayYmd } from '../utils/dateFormat.ts';
import { exportConsultationPdf, exportConsultationRecapPdf } from '../utils/konsultasiPdf.ts';
import { formatOfficialNomorSurat, formatSequenceUrut } from '../utils/letterNumbering.ts';
import { KopSekolahHeader } from './KopSekolahHeader.tsx';
import { SignaturePadBox } from './SignaturePadBox.tsx';
import { StudentSearchPicker } from './StudentSearchPicker.tsx';
import { VoiceNoteResumeBox } from './VoiceNoteResumeBox.tsx';
import { showCenterNotice } from '../utils/centerNotice.ts';
import { findWaliKelasMatch, getStudentTtl } from '../utils/studentLookup.ts';

interface KonsultasiSiswaViewProps {
  students: Student[];
  waliKelas: WaliKelas[];
  records: ConsultationRecord[];
  schoolProfile: SchoolProfile;
  appSettings: Pick<AppSettings, 'defaultNomorPrefix' | 'defaultKotaTitimangsa'>;
  nextLetterSeq: number;
  currentUser: UserAccount;
  onCreateRecord: (payload: {
    nomorSurat: string;
    tanggal: string;
    tempat: string;
    waktu: string;
    studentId: string;
    keterangan: string;
    signatureDataUrl?: string;
    makerConfirmed?: boolean;
    makerSignatureDataUrl?: string;
    waliKelasName?: string;
    waliKelasNuptk?: string;
    waliKelasSignatureDataUrl?: string;
    hideBpBk?: boolean;
    hideWaliKelas?: boolean;
  }) => Promise<ConsultationRecord>;
  onDeleteRecord: (id: string) => Promise<void>;
}

interface StudentRecapRow {
  studentId: string;
  nama: string;
  kelas: string;
  ayah: string;
  ibu: string;
  sessionCount: number;
  latestTanggal: string;
  latestWaktu: string;
  latestKeterangan: string;
  latestRecord: ConsultationRecord;
}

export function KonsultasiSiswaView({
  students,
  waliKelas,
  records,
  schoolProfile,
  appSettings,
  nextLetterSeq,
  currentUser,
  onCreateRecord,
  onDeleteRecord,
}: KonsultasiSiswaViewProps) {
  const [tanggal, setTanggal] = useState(todayYmd());
  const [tempat, setTempat] = useState('MT Tonjongsari');
  const [waktu, setWaktu] = useState(nowHm());
  const [nomorInput, setNomorInput] = useState(() => formatSequenceUrut(nextLetterSeq));
  const [nomorManualEdited, setNomorManualEdited] = useState(false);

  const [studentSearch, setStudentSearch] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');

  const [keterangan, setKeterangan] = useState('');
  const [makerConfirmed, setMakerConfirmed] = useState(false);
  const [showMakerConfirmDialog, setShowMakerConfirmDialog] = useState(false);
  const [makerSignatureDataUrl, setMakerSignatureDataUrl] = useState('');

  const [showBpBk, setShowBpBk] = useState(true);
  const [signatureDataUrl, setSignatureDataUrl] = useState('');
  const [showWaliKelas, setShowWaliKelas] = useState(false);
  const [waliSignatureDataUrl, setWaliSignatureDataUrl] = useState('');

  const [saving, setSaving] = useState(false);
  const [savingPdf, setSavingPdf] = useState(false);
  const [exportingRecap, setExportingRecap] = useState(false);
  const [error, setError] = useState('');

  const [tableSearch, setTableSearch] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const [previewRecord, setPreviewRecord] = useState<ConsultationRecord | null>(null);

  useEffect(() => {
    if (!nomorManualEdited) {
      setNomorInput(formatSequenceUrut(nextLetterSeq));
    }
  }, [nextLetterSeq, nomorManualEdited]);

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) || null,
    [students, selectedStudentId],
  );

  const matchedWaliKelas = useMemo(
    () => findWaliKelasMatch(waliKelas, selectedStudent?.paralel),
    [selectedStudent, waliKelas],
  );

  const formattedNomorPreview = formatOfficialNomorSurat(
    nomorInput || formatSequenceUrut(nextLetterSeq),
    appSettings.defaultNomorPrefix,
    'KONS',
  );

  const officerName = schoolProfile.namaBpBk || currentUser.fullName || 'Guru BP/BK';
  const officerNuptk = schoolProfile.nuptkBpBk || currentUser.nuptk || '';
  const waliName = matchedWaliKelas?.namaGuru || (selectedStudent ? `Wali Kelas ${selectedStudent.paralel}` : 'Wali Kelas');
  const waliNuptk = matchedWaliKelas?.nuptk || '';

  const availableClasses = useMemo(() => {
    const set = new Set<string>();
    for (const r of records) {
      if (r.kelas && r.kelas !== '-') set.add(r.kelas);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return records.filter((r) => {
      if (classFilter !== 'ALL' && r.kelas !== classFilter) return false;
      if (q) {
        const hay = `${r.nomorSurat} ${r.nama} ${r.kelas} ${r.tempat} ${r.keterangan}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, classFilter, tableSearch]);

  // Rekapan per siswa untuk melihat siapa saja yang berkonsultasi
  const studentRecapRows = useMemo<StudentRecapRow[]>(() => {
    const map = new Map<string, ConsultationRecord[]>();
    for (const r of filteredRecords) {
      const key = r.studentId || r.nama.toLowerCase();
      const arr = map.get(key) || [];
      arr.push(r);
      map.set(key, arr);
    }
    const rows: StudentRecapRow[] = [];
    for (const [, list] of map.entries()) {
      const sorted = [...list].sort((a, b) =>
        `${b.tanggal} ${b.waktu}`.localeCompare(`${a.tanggal} ${a.waktu}`),
      );
      const latest = sorted[0];
      rows.push({
        studentId: latest.studentId,
        nama: latest.nama,
        kelas: latest.kelas,
        ayah: latest.ayah,
        ibu: latest.ibu,
        sessionCount: sorted.length,
        latestTanggal: latest.tanggal,
        latestWaktu: latest.waktu,
        latestKeterangan: latest.keterangan,
        latestRecord: latest,
      });
    }
    rows.sort((a, b) =>
      `${b.latestTanggal} ${b.latestWaktu}`.localeCompare(`${a.latestTanggal} ${a.latestWaktu}`),
    );
    return rows;
  }, [filteredRecords]);

  const currentMonthPrefix = todayYmd().slice(0, 7);
  const thisMonthCount = useMemo(
    () => records.filter((r) => r.tanggal.startsWith(currentMonthPrefix)).length,
    [records, currentMonthPrefix],
  );
  const totalUniqueStudents = useMemo(
    () => new Set(records.map((r) => r.studentId || r.nama.toLowerCase())).size,
    [records],
  );

  function buildDraftRecord(): ConsultationRecord {
    return {
      id: 'draft-konsultasi',
      sequenceNumber: nextLetterSeq,
      rawNomorUrut: nomorInput || formatSequenceUrut(nextLetterSeq),
      nomorSurat: formattedNomorPreview,
      tanggal,
      tempat: tempat.trim() || 'MT Tonjongsari',
      waktu,
      studentId: selectedStudent?.id || '',
      nama: selectedStudent?.nama || '-',
      kelas: selectedStudent?.paralel || '-',
      ayah: selectedStudent?.ayahKandung || '-',
      ibu: selectedStudent?.ibuKandung || '-',
      alamat: selectedStudent?.alamatKp || '-',
      keterangan: keterangan.trim(),
      makerConfirmed,
      makerSignatureDataUrl: makerConfirmed ? makerSignatureDataUrl || undefined : undefined,
      signatureDataUrl: showBpBk ? signatureDataUrl || undefined : undefined,
      officerName,
      officerNuptk,
      waliKelasName: showWaliKelas ? waliName : undefined,
      waliKelasNuptk: showWaliKelas ? waliNuptk : undefined,
      waliKelasSignatureDataUrl: showWaliKelas ? waliSignatureDataUrl || undefined : undefined,
      hideBpBk: !showBpBk,
      hideWaliKelas: !showWaliKelas,
      createdByName: currentUser.fullName,
      createdAt: new Date().toISOString(),
    };
  }

  function resetFormAfterSave() {
    setSelectedStudentId('');
    setStudentSearch('');
    setKeterangan('');
    setMakerConfirmed(false);
    setMakerSignatureDataUrl('');
    setSignatureDataUrl('');
    setWaliSignatureDataUrl('');
    setNomorManualEdited(false);
    setWaktu(nowHm());
  }

  async function submitConsultation(mode: 'save' | 'pdf' | 'print') {
    setError('');

    if (!selectedStudent) {
      setError('Silakan pilih nama siswa terlebih dahulu.');
      return;
    }
    if (!keterangan.trim()) {
      setError('Keterangan konsultasi wajib diisi (atau rekam Voice Note untuk resume otomatis).');
      return;
    }

    const willSavePdf = mode === 'pdf';
    setSaving(true);
    setSavingPdf(willSavePdf);
    try {
      const created = await onCreateRecord({
        nomorSurat: (nomorInput || formatSequenceUrut(nextLetterSeq)).trim(),
        tanggal,
        tempat: tempat.trim() || 'MT Tonjongsari',
        waktu,
        studentId: selectedStudent.id,
        keterangan: keterangan.trim(),
        signatureDataUrl: showBpBk ? signatureDataUrl || undefined : undefined,
        makerConfirmed,
        makerSignatureDataUrl: makerConfirmed ? makerSignatureDataUrl || undefined : undefined,
        waliKelasName: showWaliKelas ? waliName : undefined,
        waliKelasNuptk: showWaliKelas ? waliNuptk : undefined,
        waliKelasSignatureDataUrl: showWaliKelas ? waliSignatureDataUrl || undefined : undefined,
        hideBpBk: !showBpBk,
        hideWaliKelas: !showWaliKelas,
      });

      if (mode === 'pdf') {
        await exportConsultationPdf(created, schoolProfile);
        showCenterNotice(
          `Konsultasi ${created.nama} disimpan & PDF diunduh (Arsip Surat No. ${created.nomorSurat}). Tidak tercatat sebagai pelanggaran.`,
        );
      } else if (mode === 'print') {
        setPreviewRecord(created);
        showCenterNotice(
          `Konsultasi ${created.nama} disimpan (No. ${created.nomorSurat}). Silakan cetak pada pratinjau.`,
        );
        window.setTimeout(() => window.print(), 120);
      } else {
        showCenterNotice(
          `Konsultasi siswa ${created.nama} berhasil disimpan ke Rekapan Konsultasi & Arsip Surat (No. ${created.nomorSurat}).`,
        );
      }

      resetFormAfterSave();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data konsultasi siswa.');
    } finally {
      setSaving(false);
      setSavingPdf(false);
    }
  }

  async function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    await submitConsultation('save');
  }

  async function handleDelete(rec: ConsultationRecord) {
    setError('');
    try {
      await onDeleteRecord(rec.id);
      if (previewRecord?.id === rec.id) setPreviewRecord(null);
      showCenterNotice(`Data konsultasi ${rec.nama} telah dihapus.`, {
        title: 'Berhasil Dihapus',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus data konsultasi.');
    }
  }

  async function handleExportRecap() {
    setExportingRecap(true);
    try {
      await exportConsultationRecapPdf(filteredRecords, schoolProfile, appSettings);
    } finally {
      setExportingRecap(false);
    }
  }

  const visibleSignerCount = 1 + (showBpBk ? 1 : 0) + (showWaliKelas ? 1 : 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Konsultasi Siswa (Bimbingan Konseling Non-Pelanggaran)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Catatan layanan konsultasi siswa dengan format BAP Pemeriksaan dan Voice Note Resume
            Otomatis. Data konsultasi direkap terpisah dan tidak masuk ke pelanggaran siswa.
          </p>
        </div>

        <button
          type="button"
          disabled={exportingRecap}
          onClick={() => void handleExportRecap()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
        >
          <FileDown className="w-4 h-4" />
          <span>{exportingRecap ? 'Membuat Rekap...' : 'Unduh Rekap PDF Konsultasi'}</span>
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 no-print">
        <div className="p-4 rounded-xl border border-teal-200/80 dark:border-teal-900/50 bg-white dark:bg-slate-900 motif-religi flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Total Sesi Konsultasi
            </p>
            <p className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {records.length}
            </p>
          </div>
          <MessageSquareHeart className="w-7 h-7 text-teal-700 dark:text-teal-400 opacity-85" />
        </div>

        <div className="p-4 rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/50 dark:bg-indigo-950/25 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-indigo-800 dark:text-indigo-300">
              Siswa Pernah Konsultasi
            </p>
            <p className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {totalUniqueStudents}
            </p>
          </div>
          <Users className="w-7 h-7 text-indigo-700 dark:text-indigo-400 opacity-85" />
        </div>

        <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/25 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
              Konsultasi Bulan Ini
            </p>
            <p className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {thisMonthCount}
            </p>
          </div>
          <FileText className="w-7 h-7 text-emerald-700 dark:text-emerald-400 opacity-85" />
        </div>
      </div>

      {/* Form Input Konsultasi Siswa */}
      <form
        onSubmit={handleFormSubmit}
        className="p-5 sm:p-6 rounded-xl border border-teal-200/80 dark:border-teal-900/50 bg-white dark:bg-slate-900 motif-religi space-y-5 no-print"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Formulir Berita Acara Konsultasi Siswa
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Penomoran surat otomatis melanjutkan nomor arsip surat terbaru.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-md bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
            Terpisah dari Data Pelanggaran
          </span>
        </div>

        {error && (
          <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs font-medium text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {/* Nomor, Tanggal, Tempat, Waktu */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Nomor Surat (Otomatis)
              </label>
              <span className="text-[10px] font-semibold text-teal-700 dark:text-teal-400">
                Urut #{formatSequenceUrut(nextLetterSeq)}
              </span>
            </div>
            <input
              type="text"
              value={nomorInput}
              onChange={(e) => {
                setNomorInput(e.target.value);
                setNomorManualEdited(true);
              }}
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
            <p className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400 mt-1 truncate">
              {formattedNomorPreview}
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Hari / Tanggal
            </label>
            <input
              type="date"
              required
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              {formatHariTanggalLengkap(tanggal)}
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Tempat
            </label>
            <input
              type="text"
              required
              value={tempat}
              onChange={(e) => setTempat(e.target.value)}
              placeholder="MT Tonjongsari"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Waktu
            </label>
            <input
              type="time"
              required
              value={waktu}
              onChange={(e) => setWaktu(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
            />
          </div>
        </div>

        {/* Pilih Nama Siswa */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            Pilih Nama Siswa
          </label>
          <StudentSearchPicker
            students={students}
            selectedStudentId={selectedStudentId}
            query={studentSearch}
            onQueryChange={setStudentSearch}
            onSelectStudent={(stu) => setSelectedStudentId(stu?.id || '')}
            placeholder="Ketik nama siswa, kelas (mis. 7A), atau NISN..."
          />
        </div>

        {/* Identitas Otomatis */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 text-xs">
          <div>
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Kelas (Otomatis)
            </span>
            <span className="text-sm font-semibold text-slate-900 dark:text-white">
              {selectedStudent?.paralel || '-'}
            </span>
          </div>
          <div>
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              NISN (Otomatis)
            </span>
            <span className="text-sm font-mono font-medium text-slate-800 dark:text-slate-200">
              {selectedStudent?.nisn || '-'}
            </span>
          </div>
          <div>
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Tempat, Tanggal Lahir
            </span>
            <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
              {getStudentTtl(selectedStudent)}
            </span>
          </div>
          <div>
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Wali Kelas (Otomatis)
            </span>
            <span className="text-sm font-medium text-teal-700 dark:text-teal-400">
              {matchedWaliKelas?.namaGuru || '-'}
            </span>
          </div>
          <div>
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Nama Ayah (Otomatis)
            </span>
            <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
              {selectedStudent?.ayahKandung || '-'}
            </span>
          </div>
          <div>
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Nama Ibu (Otomatis)
            </span>
            <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
              {selectedStudent?.ibuKandung || '-'}
            </span>
          </div>
          <div className="sm:col-span-2">
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Alamat (Otomatis)
            </span>
            <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
              {selectedStudent?.alamatKp || '-'}
            </span>
          </div>
        </div>

        {/* Keterangan Konsultasi + Voice Note Resume Otomatis */}
        <div className="space-y-2.5">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Keterangan Konsultasi
          </label>
          <VoiceNoteResumeBox
            context="konsultasi"
            studentName={selectedStudent?.nama}
            currentText={keterangan}
            onApplySummary={setKeterangan}
            title="Voice Note Konsultasi & Resume Otomatis"
          />
          <textarea
            rows={4}
            required
            value={keterangan}
            onChange={(e) => setKeterangan(e.target.value)}
            placeholder="Tuliskan topik konsultasi, curahan/masalah yang dibahas, saran pembinaan, serta rencana tindak lanjut, atau rekam Voice Note untuk meresume otomatis..."
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          />
        </div>

        {/* Checkbox Tampilkan Penandatangan */}
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center gap-4 text-xs">
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            Tampilkan Penandatangan (ceklis untuk menampilkan):
          </span>
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-[11px] font-semibold text-teal-800 dark:text-teal-300">
            Yang Membuat Keterangan (Wajib Ada)
          </span>
          <label className="inline-flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showBpBk}
              onChange={(e) => {
                const checked = e.target.checked;
                setShowBpBk(checked);
                if (!checked) setSignatureDataUrl('');
              }}
              className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer"
            />
            <span>Guru BP/BK</span>
          </label>
          <label className="inline-flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showWaliKelas}
              onChange={(e) => {
                const checked = e.target.checked;
                setShowWaliKelas(checked);
                if (!checked) setWaliSignatureDataUrl('');
              }}
              className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer"
            />
            <span>Wali Kelas</span>
          </label>
        </div>

        {/* Kolom Tanda Tangan */}
        <div
          className={`grid grid-cols-1 ${
            visibleSignerCount === 2 ? 'lg:grid-cols-2' : visibleSignerCount === 3 ? 'lg:grid-cols-3' : ''
          } gap-4 items-start`}
        >
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 space-y-2.5">
            <div>
              <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                Yang Membuat Keterangan (Wajib)
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {selectedStudent
                  ? `${selectedStudent.nama} (Kelas ${selectedStudent.paralel})`
                  : 'Pilih siswa terlebih dahulu'}
              </p>
            </div>

            <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={makerConfirmed}
                onChange={(e) => {
                  if (e.target.checked) {
                    setShowMakerConfirmDialog(true);
                  } else {
                    setMakerConfirmed(false);
                    setMakerSignatureDataUrl('');
                  }
                }}
                className="mt-0.5 w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer"
              />
              <span className="text-xs font-medium text-amber-900 dark:text-amber-200">
                Klik kotak ini untuk konfirmasi pernyataan sebelum menandatangani.
              </span>
            </label>

            {makerConfirmed ? (
              <SignaturePadBox
                label="Tanda Tangan Yang Membuat Keterangan"
                signerName={selectedStudent?.nama || 'Siswa'}
                value={makerSignatureDataUrl}
                onChange={setMakerSignatureDataUrl}
              />
            ) : (
              <div className="p-3 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-center text-[11px] text-slate-500 dark:text-slate-400">
                Kolom tanda tangan tersembunyi. Ceklis kotak konfirmasi dan pilih{' '}
                <strong>Ya</strong> untuk menampilkan kolom tanda tangan.
              </div>
            )}
          </div>

          {showWaliKelas && (
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 space-y-2.5">
              <div>
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  Wali Kelas
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {waliName} {waliNuptk ? `(NUPTK. ${waliNuptk})` : ''}
                </p>
              </div>
              <SignaturePadBox
                label="Tanda Tangan Digital Wali Kelas"
                signerName={waliName}
                value={waliSignatureDataUrl}
                onChange={setWaliSignatureDataUrl}
              />
            </div>
          )}

          {showBpBk && (
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 space-y-2.5">
              <div>
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  Guru BP/BK
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {officerName} {officerNuptk ? `(NUPTK. ${officerNuptk})` : ''}
                </p>
              </div>
              <SignaturePadBox
                label="Tanda Tangan Digital Guru BP/BK"
                signerName={officerName}
                value={signatureDataUrl}
                onChange={setSignatureDataUrl}
              />
            </div>
          )}
        </div>

        {/* Form Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            disabled={saving}
            onClick={() => setPreviewRecord(buildDraftRecord())}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
          >
            <Eye className="w-4 h-4" />
            <span>Pratinjau Dokumen</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void submitConsultation('pdf')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
          >
            <FileDown className="w-4 h-4" />
            <span>{savingPdf ? 'Menyimpan PDF...' : 'Save PDF'}</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void submitConsultation('print')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak PDF</span>
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{saving && !savingPdf ? 'Menyimpan...' : 'Simpan Konsultasi'}</span>
          </button>
        </div>
      </form>

      {/* Filter Bar untuk Rekapan Konsultasi */}
      <div className="p-4 rounded-xl border border-teal-200/80 dark:border-teal-900/50 bg-white dark:bg-slate-900 motif-religi flex flex-col sm:flex-row gap-3 no-print">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={tableSearch}
            onChange={(e) => setTableSearch(e.target.value)}
            placeholder="Cari nama siswa, kelas, nomor surat, atau isi konsultasi..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          />
        </div>
        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 sm:w-48"
        >
          <option value="ALL">Semua Kelas</option>
          {availableClasses.map((cls) => (
            <option key={cls} value={cls}>
              Kelas {cls}
            </option>
          ))}
        </select>
      </div>

      {/* Rekapan Siswa yang Berkonsultasi (Ringkasan Per Siswa) */}
      <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-900/50 bg-white dark:bg-slate-900 motif-religi overflow-hidden no-print">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Rekapan Siswa yang Berkonsultasi
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Daftar siswa yang telah mengikuti sesi konsultasi beserta jumlah pertemuan &amp; topik terakhir.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-md bg-indigo-50 dark:bg-indigo-950/40 text-xs font-bold text-indigo-700 dark:text-indigo-300 tabular-nums">
            {studentRecapRows.length} Siswa
          </span>
        </div>

        {studentRecapRows.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            Belum ada siswa yang tercatat berkonsultasi.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left table-religi text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 font-semibold">
                  <th className="w-12">No</th>
                  <th className="min-w-[170px]">Nama Siswa</th>
                  <th className="w-24">Kelas</th>
                  <th className="w-32 text-center">Jumlah Konsultasi</th>
                  <th className="min-w-[125px]">Konsultasi Terakhir</th>
                  <th className="min-w-[240px]">Ringkasan Terakhir</th>
                  <th className="text-right min-w-[110px]">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {studentRecapRows.map((row, idx) => (
                  <tr key={row.studentId || row.nama} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {idx + 1}
                    </td>
                    <td>
                      <p className="font-semibold text-slate-900 dark:text-white">{row.nama}</p>
                      <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                        Ortu: {row.ayah} / {row.ibu}
                      </p>
                    </td>
                    <td className="font-semibold text-teal-700 dark:text-teal-400">{row.kelas}</td>
                    <td className="text-center">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 font-mono font-bold text-indigo-700 dark:text-indigo-300 tabular-nums">
                        {row.sessionCount}x
                      </span>
                    </td>
                    <td className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatShortSlashDate(row.latestTanggal)} · {row.latestWaktu}
                    </td>
                    <td className="text-slate-600 dark:text-slate-300 max-w-xs truncate" title={row.latestKeterangan}>
                      {row.latestKeterangan}
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        onClick={() => setPreviewRecord(row.latestRecord)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Lihat</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Riwayat Lengkap Konsultasi Siswa */}
      <div className="rounded-xl border border-teal-200/80 dark:border-teal-900/50 bg-white dark:bg-slate-900 motif-religi overflow-hidden no-print">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Daftar Riwayat Sesi Konsultasi Siswa
          </h3>
          <span className="text-xs font-mono font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
            {filteredRecords.length} Catatan
          </span>
        </div>

        {filteredRecords.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            Belum ada riwayat sesi konsultasi siswa.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left table-religi text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 font-semibold">
                  <th className="w-12">No</th>
                  <th className="min-w-[155px]">Nomor Surat</th>
                  <th className="min-w-[130px]">Waktu</th>
                  <th className="min-w-[155px]">Nama Siswa</th>
                  <th className="w-20">Kelas</th>
                  <th className="min-w-[115px]">Tempat</th>
                  <th className="min-w-[230px]">Keterangan Konsultasi</th>
                  <th className="text-right min-w-[175px]">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredRecords.map((rec, idx) => (
                  <tr key={rec.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {idx + 1}
                    </td>
                    <td className="font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                      {rec.nomorSurat}
                    </td>
                    <td className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      <div>{formatShortSlashDate(rec.tanggal)}</div>
                      <div className="text-[11px] text-slate-500">{rec.waktu} WIB</div>
                    </td>
                    <td className="font-semibold text-slate-900 dark:text-white">{rec.nama}</td>
                    <td className="font-semibold text-teal-700 dark:text-teal-400">{rec.kelas}</td>
                    <td className="text-slate-700 dark:text-slate-300">{rec.tempat}</td>
                    <td className="text-slate-600 dark:text-slate-300 max-w-xs">
                      <p className="line-clamp-2" title={rec.keterangan}>
                        {rec.keterangan}
                      </p>
                    </td>
                    <td className="text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewRecord(rec)}
                          title="Pratinjau & Cetak"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Lihat</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void exportConsultationPdf(rec, schoolProfile)}
                          title="Unduh File PDF Konsultasi"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                        >
                          <FileDown className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(rec)}
                          title="Hapus data konsultasi"
                          className="p-1.5 rounded-md text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Confirmation Dialog for Yang Membuat Keterangan */}
      {showMakerConfirmDialog && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4 no-print">
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-2xl space-y-4">
            <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Konfirmasi Keterangan Konsultasi
            </h4>
            <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
              Apakah keterangan yang anda berikan sudah benar dan dapat dipertanggungjawabkan?
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setMakerConfirmed(false);
                  setMakerSignatureDataUrl('');
                  setShowMakerConfirmDialog(false);
                }}
                className="px-4 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Tidak
              </button>
              <button
                type="button"
                onClick={() => {
                  setMakerConfirmed(true);
                  setShowMakerConfirmDialog(false);
                }}
                className="px-4 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
              >
                Ya
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Pratinjau & Cetak A4 Berita Acara Konsultasi Siswa */}
      {previewRecord && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-start justify-center p-4 sm:p-6 overflow-y-auto print:static print:p-0 print:bg-white">
          <div className="w-full max-w-3xl bg-white text-black rounded-xl shadow-2xl overflow-hidden print:shadow-none print-only-container">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2 no-print">
              <span className="text-sm font-semibold">
                Berita Acara Konsultasi Siswa — {previewRecord.nama}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void exportConsultationPdf(previewRecord, schoolProfile)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                >
                  <FileDown className="w-4 h-4" />
                  <span>Save PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewRecord(null)}
                  className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-8 sm:p-10 text-[13.5px] leading-relaxed font-serif text-black">
              <KopSekolahHeader profile={schoolProfile} />

              <h3 className="text-center font-bold text-base tracking-wide underline underline-offset-4 mt-5 mb-1">
                BERITA ACARA KONSULTASI SISWA
              </h3>
              <p className="text-center text-xs font-normal mb-5">
                Nomor : {previewRecord.nomorSurat}
              </p>

              <p className="mb-4 text-justify">
                Pada hari ini <strong>{formatHariTanggalLengkap(previewRecord.tanggal)}</strong>,
                bertempat di <strong>{previewRecord.tempat || 'MT Tonjongsari'}</strong>, pukul{' '}
                <strong>{previewRecord.waktu || '08:00'} WIB</strong>, telah dilaksanakan layanan
                konsultasi / bimbingan konseling siswa terhadap peserta didik berikut:
              </p>

              <table className="w-full mb-5 text-[13.5px]">
                <tbody>
                  <tr>
                    <td className="py-0.5 w-36 font-semibold">Hari / Tanggal</td>
                    <td className="py-0.5 w-4">:</td>
                    <td className="py-0.5">{formatHariTanggalLengkap(previewRecord.tanggal)}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5 font-semibold">Tempat</td>
                    <td className="py-0.5">:</td>
                    <td className="py-0.5">{previewRecord.tempat || 'MT Tonjongsari'}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5 font-semibold">Waktu</td>
                    <td className="py-0.5">:</td>
                    <td className="py-0.5">{previewRecord.waktu || '08:00'} WIB</td>
                  </tr>
                  <tr>
                    <td className="py-0.5 font-semibold">Nama Siswa</td>
                    <td className="py-0.5">:</td>
                    <td className="py-0.5 font-bold">{previewRecord.nama}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5 font-semibold">Kelas</td>
                    <td className="py-0.5">:</td>
                    <td className="py-0.5">{previewRecord.kelas || '-'}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5 font-semibold">Nama Ayah</td>
                    <td className="py-0.5">:</td>
                    <td className="py-0.5">{previewRecord.ayah || '-'}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5 font-semibold">Nama Ibu</td>
                    <td className="py-0.5">:</td>
                    <td className="py-0.5">{previewRecord.ibu || '-'}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5 font-semibold align-top">Alamat</td>
                    <td className="py-0.5 align-top">:</td>
                    <td className="py-0.5">{previewRecord.alamat || '-'}</td>
                  </tr>
                </tbody>
              </table>

              <div className="mb-4">
                <p className="font-bold mb-1">Keterangan / Hasil Konsultasi :</p>
                <p className="whitespace-pre-wrap text-justify">{previewRecord.keterangan}</p>
              </div>

              <p className="mb-8 text-justify">
                Demikian Berita Acara Konsultasi Siswa ini dibuat sebagai dokumentasi layanan
                bimbingan dan konseling (bukan merupakan catatan pelanggaran siswa) untuk
                dipergunakan sebagaimana mestinya.
              </p>

              {(() => {
                const includeWali =
                  !previewRecord.hideWaliKelas &&
                  (previewRecord.hideWaliKelas === false || Boolean(previewRecord.waliKelasName));
                const includeBpBk = !previewRecord.hideBpBk;
                const totalCols = 1 + (includeWali ? 1 : 0) + (includeBpBk ? 1 : 0);
                return (
                  <div
                    className={`grid gap-6 mt-6 text-xs ${
                      totalCols === 3 ? 'grid-cols-3' : totalCols === 2 ? 'grid-cols-2' : 'grid-cols-1'
                    }`}
                  >
                    <div>
                      <p className="mb-1">&nbsp;</p>
                      <p className="mb-2">Yang Membuat Keterangan,</p>
                      <div className="h-20 flex items-center my-1">
                        {previewRecord.makerSignatureDataUrl ? (
                          <img
                            src={previewRecord.makerSignatureDataUrl}
                            alt="Tanda Tangan Siswa"
                            className="max-h-16 max-w-40 object-contain"
                          />
                        ) : (
                          <div className="w-36 h-14 border border-dashed border-slate-300 rounded flex items-center justify-center text-[10px] text-slate-400 font-sans no-print">
                            Belum TTD
                          </div>
                        )}
                      </div>
                      <p className="font-bold underline">{previewRecord.nama}</p>
                      {previewRecord.kelas && previewRecord.kelas !== '-' && (
                        <p>Kelas {previewRecord.kelas}</p>
                      )}
                    </div>

                    {includeWali && (
                      <div>
                        <p className="mb-1">&nbsp;</p>
                        <p className="mb-2">Wali Kelas,</p>
                        <div className="h-20 flex items-center my-1">
                          {previewRecord.waliKelasSignatureDataUrl && (
                            <img
                              src={previewRecord.waliKelasSignatureDataUrl}
                              alt="Tanda Tangan Wali Kelas"
                              className="max-h-16 max-w-40 object-contain"
                            />
                          )}
                        </div>
                        <p className="font-bold underline">
                          {previewRecord.waliKelasName || '......................'}
                        </p>
                        {previewRecord.waliKelasNuptk && (
                          <p>NUPTK. {previewRecord.waliKelasNuptk}</p>
                        )}
                      </div>
                    )}

                    {includeBpBk && (
                      <div>
                        <p className="mb-1">
                          {previewRecord.tempat || 'MT Tonjongsari'},{' '}
                          {formatHariTanggalLengkap(previewRecord.tanggal)}
                        </p>
                        <p className="mb-2">Guru BP/BK,</p>
                        <div className="h-20 flex items-center my-1">
                          {previewRecord.signatureDataUrl && (
                            <img
                              src={previewRecord.signatureDataUrl}
                              alt="Tanda Tangan Guru BP/BK"
                              className="max-h-16 max-w-40 object-contain"
                            />
                          )}
                        </div>
                        <p className="font-bold underline">
                          {schoolProfile.namaBpBk || previewRecord.officerName || '......................'}
                        </p>
                        {(schoolProfile.nuptkBpBk || previewRecord.officerNuptk) && (
                          <p>NUPTK. {schoolProfile.nuptkBpBk || previewRecord.officerNuptk}</p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
