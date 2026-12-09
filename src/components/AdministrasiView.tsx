import {
  Eye,
  FileDown,
  FileSignature,
  FileSpreadsheet,
  Lock,
  PenTool,
  Printer,
  Save,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type {
  AppSettings,
  ArchivedLetterRecord,
  ResignationLetterData,
  SchoolProfile,
  Student,
  SummonsLetter,
  WaliKelas,
} from '../types.ts';
import {
  formatHariTanggalLengkap,
  formatHariTanggalSlash,
  formatShortSlashDate,
  formatTitimangsa,
  nowHm,
  todayTitimangsa,
  todayYmd,
} from '../utils/dateFormat.ts';
import {
  formatOfficialNomorSurat,
  formatSequenceUrut,
  parseNomorUrutSequence,
} from '../utils/letterNumbering.ts';
import { exportResignationPdf } from '../utils/resignationPdf.ts';
import { exportSummonsPdf } from '../utils/summonsPdf.ts';
import { KopSekolahHeader } from './KopSekolahHeader.tsx';
import { SignaturePadBox } from './SignaturePadBox.tsx';
import { StudentSearchPicker } from './StudentSearchPicker.tsx';
import { showCenterNotice } from '../utils/centerNotice.ts';
import { findWaliKelasMatch, getStudentTtl } from '../utils/studentLookup.ts';

interface AdministrasiViewProps {
  students: Student[];
  waliKelas: WaliKelas[];
  letters: SummonsLetter[];
  letterArchive: ArchivedLetterRecord[];
  nextLetterSeq: number;
  schoolProfile: SchoolProfile;
  appSettings: AppSettings;
  onCreateLetter: (payload: {
    studentId: string;
    waliKelasName: string;
    judulSurat: string;
    nomorSurat: string;
    titimangsaSurat: string;
    waktuPemanggilan: string;
    pukul: string;
    tempat: string;
    jenisPermasalahanMode: 'otomatis' | 'custom';
    jenisPermasalahan: string;
  }) => Promise<SummonsLetter>;
  onDeleteLetter: (id: string) => Promise<void>;
  onArchiveResignation: (payload: {
    sequenceNumber: number;
    rawNomorUrut: string;
    nomorSurat: string;
    tanggal: string;
    waktu: string;
    nama: string;
    kelas?: string;
    studentId?: string;
    statusSurat: 'Masuk';
    perihal: string;
    sourceType: 'pengunduran_diri';
    keterangan?: string;
    resignationData: ResignationLetterData;
  }) => Promise<ArchivedLetterRecord>;
  onDeleteArchivedLetter: (id: string) => Promise<void>;
}

type AdminSubMenu = 'pemanggilan' | 'pengunduran_diri';

const DEFAULT_OTOMATIS_PERMASALAHAN =
  'Dalam rangka kelancaran proses belajar mengajar dan kesinambungan anak didik antar sekolah dan keluarga';

const RESIGNATION_REASONS = [
  'Mengikuti kepindahan tempat tinggal / domisili orang tua',
  'Pindah ke sekolah / madrasah lain',
  'Pertimbangan kondisi kesehatan dan keluarga',
];

export function AdministrasiView({
  students,
  waliKelas,
  letters,
  letterArchive,
  nextLetterSeq,
  schoolProfile,
  appSettings,
  onCreateLetter,
  onDeleteLetter,
  onArchiveResignation,
  onDeleteArchivedLetter,
}: AdministrasiViewProps) {
  const [activeSubMenu, setActiveSubMenu] = useState<AdminSubMenu>('pemanggilan');

  // --- Sub 1: Surat Pemanggilan Orang Tua ---
  const [studentQuery, setStudentQuery] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');

  const [judulSurat, setJudulSurat] = useState('Pemanggilan Orang Tua Siswa');
  const [nomorSurat, setNomorSurat] = useState(() => formatSequenceUrut(nextLetterSeq));
  const [nomorManuallyEdited, setNomorManuallyEdited] = useState(false);
  const [titimangsaSurat, setTitimangsaSurat] = useState(() =>
    todayTitimangsa(appSettings.defaultKotaTitimangsa || 'Garut'),
  );
  const [waktuPemanggilan, setWaktuPemanggilan] = useState(todayYmd());
  const [pukul, setPukul] = useState('09.00 WIB');
  const [tempat, setTempat] = useState('Ruang BP/BK');
  const [permasalahanMode, setPermasalahanMode] = useState<'otomatis' | 'custom'>('otomatis');
  const [customPermasalahan, setCustomPermasalahan] = useState('');

  const [saving, setSaving] = useState(false);
  const [exportingSummonsPdf, setExportingSummonsPdf] = useState(false);
  const [error, setError] = useState('');
  const [activeLetterPreview, setActiveLetterPreview] = useState<SummonsLetter | null>(null);

  // --- Sub 2: Surat Pengunduran Diri ---
  const [resQuery, setResQuery] = useState('');
  const [resStudentId, setResStudentId] = useState('');
  const [resNomor, setResNomor] = useState(() => formatSequenceUrut(nextLetterSeq));
  const [resNomorManual, setResNomorManual] = useState(false);
  const [resTitimangsaDate, setResTitimangsaDate] = useState(todayYmd());
  const [resEffectiveDate, setResEffectiveDate] = useState(todayYmd());
  const [resParentRelation, setResParentRelation] = useState<'Ayah' | 'Ibu' | 'Wali'>('Ayah');
  const [resWaliName, setResWaliName] = useState('');
  const [resReason, setResReason] = useState(RESIGNATION_REASONS[0]);
  const [resKepalaMode, setResKepalaMode] = useState<'auto' | 'manual'>(() =>
    schoolProfile.stempelTtdDataUrl ? 'auto' : 'manual',
  );
  const [resSignatures, setResSignatures] = useState<ResignationLetterData['signatures']>({});
  const [resSaving, setResSaving] = useState(false);
  const [resExportingPdf, setResExportingPdf] = useState(false);
  const [resError, setResError] = useState('');
  const [activeResPreview, setActiveResPreview] = useState<ArchivedLetterRecord | null>(null);

  // Keep draft nomor surat synchronized automatically whenever nextLetterSeq increments
  useEffect(() => {
    if (!nomorManuallyEdited && !activeLetterPreview) {
      setNomorSurat(formatSequenceUrut(nextLetterSeq));
    }
  }, [nextLetterSeq, nomorManuallyEdited, activeLetterPreview]);

  useEffect(() => {
    if (!resNomorManual && !activeResPreview) {
      setResNomor(formatSequenceUrut(nextLetterSeq));
    }
  }, [nextLetterSeq, resNomorManual, activeResPreview]);

  const lockedKota = (appSettings.defaultKotaTitimangsa || 'Garut').trim() || 'Garut';

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) || null,
    [students, selectedStudentId],
  );

  const matchedWaliKelas = useMemo(
    () => findWaliKelasMatch(waliKelas, selectedStudent?.paralel),
    [selectedStudent, waliKelas],
  );

  const resSelectedStudent = useMemo(
    () => students.find((s) => s.id === resStudentId) || null,
    [students, resStudentId],
  );

  const resMatchedWali = useMemo(
    () => findWaliKelasMatch(waliKelas, resSelectedStudent?.paralel),
    [resSelectedStudent, waliKelas],
  );

  const savedResignations = useMemo(
    () =>
      letterArchive.filter((a) => a.sourceType === 'pengunduran_diri' && a.resignationData),
    [letterArchive],
  );

  const effectivePermasalahan =
    permasalahanMode === 'otomatis'
      ? DEFAULT_OTOMATIS_PERMASALAHAN
      : customPermasalahan || DEFAULT_OTOMATIS_PERMASALAHAN;

  const previewData = activeLetterPreview
    ? {
        studentName: activeLetterPreview.studentName,
        studentClass: activeLetterPreview.studentClass,
        waliKelasName: activeLetterPreview.waliKelasName,
        judulSurat: activeLetterPreview.judulSurat,
        nomorSurat: activeLetterPreview.nomorSurat,
        titimangsaSurat: activeLetterPreview.titimangsaSurat,
        waktuPemanggilan: activeLetterPreview.waktuPemanggilan,
        pukul: activeLetterPreview.pukul,
        tempat: activeLetterPreview.tempat,
        jenisPermasalahan: activeLetterPreview.jenisPermasalahan,
      }
    : {
        studentName: selectedStudent?.nama || '<<Nama Siswa>>',
        studentClass: selectedStudent?.paralel || '-',
        waliKelasName: matchedWaliKelas?.namaGuru || '<<wali kelas sesuai kelas siswa>>',
        judulSurat,
        nomorSurat,
        titimangsaSurat,
        waktuPemanggilan,
        pukul,
        tempat,
        jenisPermasalahan: effectivePermasalahan,
      };

  const resolvedResParentName = useMemo(() => {
    if (!resSelectedStudent) {
      return resParentRelation === 'Wali' ? resWaliName.trim() || '<<Nama Wali>>' : '<<Orang Tua>>';
    }
    if (resParentRelation === 'Ayah') return resSelectedStudent.ayahKandung || 'Ayah Kandung';
    if (resParentRelation === 'Ibu') return resSelectedStudent.ibuKandung || 'Ibu Kandung';
    return resWaliName.trim() || 'Wali Siswa';
  }, [resSelectedStudent, resParentRelation, resWaliName]);

  const resPreviewData: ResignationLetterData = activeResPreview?.resignationData
    ? activeResPreview.resignationData
    : {
        studentId: resSelectedStudent?.id || '',
        studentName: resSelectedStudent?.nama || '<<Nama Siswa>>',
        studentClass: resSelectedStudent?.paralel || '-',
        nisn: resSelectedStudent?.nisn || '-',
        ttl: getStudentTtl(resSelectedStudent),
        address: resSelectedStudent?.alamatKp || '-',
        ayahName: resSelectedStudent?.ayahKandung || '-',
        ibuName: resSelectedStudent?.ibuKandung || '-',
        waliKelasName: resMatchedWali?.namaGuru || '<<Wali Kelas>>',
        waliKelasNuptk: resMatchedWali?.nuptk || '',
        parentRelation: resParentRelation,
        parentSignerName: resolvedResParentName,
        nomorSurat: formatOfficialNomorSurat(resNomor, appSettings.defaultNomorPrefix, 'SPD'),
        effectiveDate: resEffectiveDate,
        reason: resReason,
        titimangsaDate: resTitimangsaDate,
        titimangsaFormatted: formatTitimangsa(lockedKota, resTitimangsaDate),
        kepalaTtdMode: resKepalaMode,
        signatures: {
          ...resSignatures,
          ttdKepalaSekolah:
            resKepalaMode === 'auto'
              ? schoolProfile.stempelTtdDataUrl
              : resSignatures.ttdKepalaSekolah,
        },
      };

  async function handleSaveLetter(e: FormEvent) {
    e.preventDefault();
    if (!selectedStudentId) {
      setError('Silakan pilih nama siswa terlebih dahulu.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const created = await onCreateLetter({
        studentId: selectedStudentId,
        waliKelasName: matchedWaliKelas?.namaGuru || '-',
        judulSurat,
        nomorSurat,
        titimangsaSurat,
        waktuPemanggilan,
        pukul,
        tempat,
        jenisPermasalahanMode: permasalahanMode,
        jenisPermasalahan: effectivePermasalahan,
      });
      setActiveLetterPreview(created);
      setNomorManuallyEdited(false);
      showCenterNotice('Surat pemanggilan orang tua berhasil disimpan & tercatat ke Arsip Surat.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan surat.');
    } finally {
      setSaving(false);
    }
  }

  async function ensureSummonsArchived(): Promise<SummonsLetter | null> {
    if (activeLetterPreview) return activeLetterPreview;
    if (!selectedStudentId) {
      setError('Silakan pilih nama siswa terlebih dahulu agar surat tercatat otomatis di Arsip Surat.');
      return null;
    }
    const created = await onCreateLetter({
      studentId: selectedStudentId,
      waliKelasName: matchedWaliKelas?.namaGuru || '-',
      judulSurat,
      nomorSurat,
      titimangsaSurat,
      waktuPemanggilan,
      pukul,
      tempat,
      jenisPermasalahanMode: permasalahanMode,
      jenisPermasalahan: effectivePermasalahan,
    });
    setActiveLetterPreview(created);
    setNomorManuallyEdited(false);
    showCenterNotice('Surat pemanggilan orang tua berhasil disimpan & tercatat otomatis ke Arsip Surat.');
    return created;
  }

  async function handleExportSummonsPdf() {
    setExportingSummonsPdf(true);
    setError('');
    try {
      const targetLetter = await ensureSummonsArchived();
      if (!targetLetter) return;
      await exportSummonsPdf(targetLetter, schoolProfile, appSettings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunduh PDF surat.');
    } finally {
      setExportingSummonsPdf(false);
    }
  }

  async function handlePrintSummons() {
    setError('');
    try {
      const targetLetter = await ensureSummonsArchived();
      if (!targetLetter) return;
      window.setTimeout(() => window.print(), 60);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan surat sebelum cetak.');
    }
  }

  async function ensureResignationArchived(): Promise<ArchivedLetterRecord | null> {
    if (activeResPreview) return activeResPreview;
    if (!resSelectedStudent) {
      setResError('Silakan pilih nama siswa terlebih dahulu agar surat tercatat otomatis di Arsip Surat.');
      return null;
    }
    if (resParentRelation === 'Wali' && !resWaliName.trim()) {
      setResError('Nama wali wajib diisi karena memilih Wali.');
      return null;
    }
    if (!resNomor.trim()) {
      setResError('Nomor surat wajib diisi.');
      return null;
    }
    if (!resReason.trim()) {
      setResError('Alasan pengunduran diri wajib diisi.');
      return null;
    }

    const formattedNo = formatOfficialNomorSurat(
      resNomor,
      appSettings.defaultNomorPrefix,
      'SPD',
    );
    const payloadData: ResignationLetterData = {
      ...resPreviewData,
      nomorSurat: formattedNo,
    };
    const saved = await onArchiveResignation({
      sequenceNumber: parseNomorUrutSequence(resNomor),
      rawNomorUrut: resNomor.trim(),
      nomorSurat: formattedNo,
      tanggal: resTitimangsaDate || todayYmd(),
      waktu: nowHm(),
      nama: resSelectedStudent.nama,
      kelas: resSelectedStudent.paralel,
      studentId: resSelectedStudent.id,
      statusSurat: 'Masuk',
      perihal: `Permohonan Pengunduran Diri Siswa (${resSelectedStudent.nama})`,
      sourceType: 'pengunduran_diri',
      keterangan: resReason.trim(),
      resignationData: payloadData,
    });
    setActiveResPreview(saved);
    setResNomorManual(false);
    showCenterNotice(
      'Surat Pengunduran Diri berhasil disimpan & tercatat otomatis sebagai Surat Masuk di Arsip Surat.',
    );
    return saved;
  }

  async function handleSaveResignation(e: FormEvent) {
    e.preventDefault();
    setResSaving(true);
    setResError('');
    try {
      await ensureResignationArchived();
    } catch (err) {
      setResError(err instanceof Error ? err.message : 'Gagal menyimpan surat pengunduran diri.');
    } finally {
      setResSaving(false);
    }
  }

  async function handleExportResignationPdf() {
    setResExportingPdf(true);
    setResError('');
    try {
      const saved = await ensureResignationArchived();
      if (!saved) return;
      await exportResignationPdf(saved.resignationData || resPreviewData, schoolProfile);
    } catch (err) {
      setResError(err instanceof Error ? err.message : 'Gagal membuat file PDF pengunduran diri.');
    } finally {
      setResExportingPdf(false);
    }
  }

  async function handlePrintResignation() {
    setResError('');
    try {
      const saved = await ensureResignationArchived();
      if (!saved) return;
      window.setTimeout(() => window.print(), 60);
    } catch (err) {
      setResError(err instanceof Error ? err.message : 'Gagal menyimpan surat sebelum cetak.');
    }
  }

  return (
    <div className="space-y-6">
      {/* Header + Sub-Menu Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div className="space-y-2">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            {activeSubMenu === 'pemanggilan'
              ? 'Administrasi — Surat Pemanggilan Orang Tua'
              : 'Administrasi — Surat Pengunduran Diri Siswa'}
          </h2>

          {/* Sub Menu Switcher */}
          <div className="inline-flex flex-wrap rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1 gap-1">
            <button
              type="button"
              onClick={() => setActiveSubMenu('pemanggilan')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeSubMenu === 'pemanggilan'
                  ? 'bg-app-accent text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Surat Pemanggilan Orang Tua</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSubMenu('pengunduran_diri')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeSubMenu === 'pengunduran_diri'
                  ? 'bg-app-accent text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <FileSignature className="w-3.5 h-3.5" />
              <span>Surat Pengunduran Diri</span>
              {savedResignations.length > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums ${
                    activeSubMenu === 'pengunduran_diri'
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {savedResignations.length}
                </span>
              )}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {activeSubMenu === 'pemanggilan' ? (
            <>
              <button
                type="button"
                disabled={exportingSummonsPdf}
                onClick={() => void handleExportSummonsPdf()}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-60"
              >
                <FileDown className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <span>{exportingSummonsPdf ? 'Membuat PDF...' : 'Unduh PDF'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handlePrintSummons()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak Surat</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={resExportingPdf}
                onClick={() => void handleExportResignationPdf()}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-60"
              >
                <FileDown className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <span>{resExportingPdf ? 'Membuat PDF...' : 'Unduh PDF'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handlePrintResignation()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak Surat</span>
              </button>
            </>
          )}
        </div>
      </div>

      {activeSubMenu === 'pemanggilan' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 lg:gap-7 items-start">
          {/* Form Input (Left) */}
          <form
            onSubmit={handleSaveLetter}
            className="xl:col-span-5 rounded-xl border border-teal-200/70 dark:border-teal-900/50 bg-white dark:bg-slate-900 motif-religi p-5 sm:p-6 space-y-4 no-print"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Isian Data Surat Pemanggilan
              </h3>
              {activeLetterPreview && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveLetterPreview(null);
                    setNomorManuallyEdited(false);
                    setNomorSurat(formatSequenceUrut(nextLetterSeq));
                  }}
                  className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  Kembali ke Mode Baru
                </button>
              )}
            </div>

            {error && (
              <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs font-medium text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            {/* Pilih Nama Siswa */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nama Siswa
              </label>
              <StudentSearchPicker
                students={students}
                selectedStudentId={selectedStudentId}
                query={studentQuery}
                onQueryChange={(nextQuery) => {
                  setStudentQuery(nextQuery);
                  setActiveLetterPreview(null);
                }}
                onSelectStudent={(stu) => {
                  setSelectedStudentId(stu?.id || '');
                  setActiveLetterPreview(null);
                  if (stu) {
                    setNomorManuallyEdited(false);
                    setNomorSurat(formatSequenceUrut(nextLetterSeq));
                  }
                }}
                placeholder="Ketik nama siswa, kelas (mis. 7A), atau NISN..."
              />
            </div>

            {selectedStudent && (
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                <p>
                  <span className="text-slate-500 dark:text-slate-400">Kelas:</span>{' '}
                  <strong className="text-slate-900 dark:text-white">{selectedStudent.paralel || '-'}</strong>
                </p>
                <p>
                  <span className="text-slate-500 dark:text-slate-400">Orang Tua (Ayah / Ibu):</span>{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {selectedStudent.ayahKandung || '-'} / {selectedStudent.ibuKandung || '-'}
                  </strong>
                </p>
                <p>
                  <span className="text-slate-500 dark:text-slate-400">Wali Kelas Otomatis:</span>{' '}
                  <strong className="text-teal-700 dark:text-teal-400">
                    {matchedWaliKelas?.namaGuru || 'Belum terdata di Data Wali Kelas'}
                  </strong>
                </p>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Judul Surat (Hal)
              </label>
              <input
                type="text"
                required
                value={judulSurat}
                onChange={(e) => {
                  setJudulSurat(e.target.value);
                  setActiveLetterPreview(null);
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Nomor Surat (Arsip)
                  </label>
                  <span className="text-[10px] font-semibold text-teal-700 dark:text-teal-400">
                    Urut #{formatSequenceUrut(nextLetterSeq)}
                  </span>
                </div>
                <input
                  type="text"
                  required
                  value={nomorSurat}
                  onChange={(e) => {
                    setNomorSurat(e.target.value);
                    setNomorManuallyEdited(true);
                    setActiveLetterPreview(null);
                  }}
                  placeholder={`Contoh: ${formatSequenceUrut(nextLetterSeq)}`}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                />
                <p className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400 mt-1 truncate">
                  {formatOfficialNomorSurat(nomorSurat, appSettings.defaultNomorPrefix)}
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Titimangsa Surat
                </label>
                <input
                  type="text"
                  required
                  value={titimangsaSurat}
                  onChange={(e) => {
                    setTitimangsaSurat(e.target.value);
                    setActiveLetterPreview(null);
                  }}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Waktu Pemanggilan
                </label>
                <input
                  type="date"
                  required
                  value={waktuPemanggilan}
                  onChange={(e) => {
                    setWaktuPemanggilan(e.target.value);
                    setActiveLetterPreview(null);
                  }}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                  Format surat: {formatHariTanggalSlash(waktuPemanggilan)}
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Pukul
                </label>
                <input
                  type="text"
                  required
                  value={pukul}
                  onChange={(e) => {
                    setPukul(e.target.value);
                    setActiveLetterPreview(null);
                  }}
                  placeholder="Contoh: 09.00 WIB"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Tempat
              </label>
              <input
                type="text"
                required
                value={tempat}
                onChange={(e) => {
                  setTempat(e.target.value);
                  setActiveLetterPreview(null);
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>

            {/* Jenis Permasalahan (Otomatis / Custom) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Jenis Permasalahan Dipanggil
                </label>
                <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-100 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setPermasalahanMode('otomatis');
                      setActiveLetterPreview(null);
                    }}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                      permasalahanMode === 'otomatis'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Otomatis
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPermasalahanMode('custom');
                      setActiveLetterPreview(null);
                    }}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                      permasalahanMode === 'custom'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Custom
                  </button>
                </div>
              </div>

              {permasalahanMode === 'otomatis' ? (
                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-700 dark:text-slate-300">
                  {DEFAULT_OTOMATIS_PERMASALAHAN}
                </div>
              ) : (
                <textarea
                  rows={3}
                  required
                  value={customPermasalahan}
                  onChange={(e) => {
                    setCustomPermasalahan(e.target.value);
                    setActiveLetterPreview(null);
                  }}
                  placeholder="Tuliskan alasan/permasalahan pemanggilan orang tua..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              )}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Menyimpan...' : 'Simpan Surat ke Arsip'}</span>
            </button>
          </form>

          {/* Live Official Letter Preview (Right, Printable) */}
          <div className="xl:col-span-7 space-y-6">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white text-black p-8 sm:p-10 font-serif text-[13.5px] leading-relaxed print-only-container">
              <KopSekolahHeader profile={schoolProfile} />

              <div className="grid grid-cols-12 gap-4 mt-4 mb-5">
                <div className="col-span-7">
                  <table className="w-full text-[13px]">
                    <tbody>
                      <tr>
                        <td className="w-16 align-top">Nomor</td>
                        <td className="w-3 align-top">:</td>
                        <td className="align-top">
                          {formatOfficialNomorSurat(
                            previewData.nomorSurat,
                            appSettings.defaultNomorPrefix,
                          )}
                        </td>
                      </tr>
                      <tr>
                        <td className="align-top">Lam</td>
                        <td className="align-top">:</td>
                        <td className="align-top">-</td>
                      </tr>
                      <tr>
                        <td className="align-top">Hal</td>
                        <td className="align-top">:</td>
                        <td className="align-top font-semibold">
                          {previewData.judulSurat || 'Pemanggilan Orang Tua Siswa'}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="col-span-5 text-[13px]">
                  <p>Kepada Yth.</p>
                  <p>Bapak/Ibu Orang Tua / Wali Siswa/i</p>
                  <p className="font-bold">{previewData.studentName}</p>
                  <p>Di Tempat</p>
                </div>
              </div>

              <p className="italic mb-3">Assalamualaikum Wr. Wb.</p>

              <p className="mb-4 text-justify">
                {previewData.jenisPermasalahan}, maka kami mengharap kehadiran Bapak/Ibu pada :
              </p>

              <table className="ml-6 mb-4 text-[13.5px]">
                <tbody>
                  <tr>
                    <td className="w-32 py-0.5">Hari / Tanggal</td>
                    <td className="w-4 py-0.5">:</td>
                    <td className="py-0.5 font-semibold">
                      {formatHariTanggalSlash(previewData.waktuPemanggilan)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-0.5">Pukul</td>
                    <td className="py-0.5">:</td>
                    <td className="py-0.5">{previewData.pukul} s.d. Selesai</td>
                  </tr>
                  <tr>
                    <td className="py-0.5">Tempat</td>
                    <td className="py-0.5">:</td>
                    <td className="py-0.5">{previewData.tempat}</td>
                  </tr>
                </tbody>
              </table>

              <p className="mb-3 text-justify">
                Mengingat pentingnya acara tersebut, kami sangat mengharapkan kehadiran Bapak/Ibu
                Orang Tua/Wali sesuai jadwal yang telah ditentukan tersebut.
              </p>

              <p className="mb-3 text-justify">
                Demikian surat ini kami sampaikan, atas segala perhatian kami ucapkan terima kasih.
              </p>

              <p className="italic mb-6">Wassalamu’alaikum Wr.Wb.</p>

              {/* Signatures */}
              <div className="grid grid-cols-2 gap-8 mt-4 text-[13px]">
                <div>
                  <p className="invisible">Spacer</p>
                  <p>Wakamad Kesiswaan,</p>
                  <div className="h-16" />
                  <p className="font-bold underline">
                    {schoolProfile.namaKesiswaan || '<<Kesiswaan>>'}
                  </p>
                  <p>NUPTK. {schoolProfile.nuptkKesiswaan || '<<nuptk Kesiswaan>>'}</p>
                </div>

                <div>
                  <p>{previewData.titimangsaSurat}</p>
                  <p>Wali Kelas</p>
                  <div className="h-16" />
                  <p className="font-bold underline">{previewData.waliKelasName}</p>
                  {previewData.studentClass !== '-' && (
                    <p className="text-xs">Wali Kelas {previewData.studentClass}</p>
                  )}
                </div>
              </div>

              <div className="mt-6 text-center text-[13px] relative">
                <p>Mengetahui;</p>
                <p>Kepala Madrasah</p>
                <div className="h-16 flex items-center justify-center relative">
                  {schoolProfile.stempelTtdDataUrl && (
                    <img
                      src={schoolProfile.stempelTtdDataUrl}
                      alt="Stempel dan TTD Kepala Madrasah"
                      referrerPolicy="no-referrer"
                      className="max-h-20 object-contain"
                    />
                  )}
                </div>
                <p className="font-bold underline">
                  {schoolProfile.namaKepala || '<<Kepala Madrasah>>'}
                </p>
                <p>NUPTK. {schoolProfile.nuptkKepala || '<<nuptk kepala madrasah>>'}</p>
              </div>
            </div>

            {/* Saved Letters Archive */}
            <div className="rounded-xl border border-sky-200/70 dark:border-sky-900/50 bg-white dark:bg-slate-900 motif-religi p-5 sm:p-6 no-print">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white mb-3">
                Arsip Surat Pemanggilan Tersimpan ({letters.length})
              </h3>
              {letters.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Belum ada surat yang disimpan.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {letters.map((ltr) => (
                    <div
                      key={ltr.id}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          {ltr.studentName} ({ltr.studentClass || '-'}) · No. {ltr.nomorSurat}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatHariTanggalSlash(ltr.waktuPemanggilan)} · Pukul {ltr.pukul} · {ltr.tempat}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setActiveLetterPreview(ltr)}
                          title="Lihat & Cetak"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Buka</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteLetter(ltr.id)}
                          title="Hapus arsip"
                          className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* SUB MENU 2: SURAT PENGUNDURAN DIRI SISWA (Ditujukan ke Kepala Sekolah + TTD Digital) */
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 lg:gap-7 items-start">
          <form
            onSubmit={handleSaveResignation}
            className="xl:col-span-5 rounded-xl border border-teal-200/70 dark:border-teal-900/50 bg-white dark:bg-slate-900 motif-religi p-5 sm:p-6 space-y-4 no-print"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Isian Surat Pengunduran Diri Siswa
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Dari Siswa kepada Kepala {schoolProfile.namaMadrasah || 'Sekolah'} · Status: Surat Masuk
                </p>
              </div>
              {activeResPreview && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveResPreview(null);
                    setResNomorManual(false);
                    setResNomor(formatSequenceUrut(nextLetterSeq));
                  }}
                  className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  Buat Baru
                </button>
              )}
            </div>

            {resError && (
              <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs font-medium text-red-700 dark:text-red-300">
                {resError}
              </div>
            )}

            {/* Pilih Siswa */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nama Siswa Pemohon (Pilih dari Data Siswa)
              </label>
              <StudentSearchPicker
                students={students}
                selectedStudentId={resStudentId}
                query={resQuery}
                onQueryChange={(nextQuery) => {
                  setResQuery(nextQuery);
                  setActiveResPreview(null);
                }}
                onSelectStudent={(stu) => {
                  setResStudentId(stu?.id || '');
                  setActiveResPreview(null);
                  if (stu) {
                    setResNomorManual(false);
                    setResNomor(formatSequenceUrut(nextLetterSeq));
                    if (!stu.ayahKandung && stu.ibuKandung) {
                      setResParentRelation('Ibu');
                    } else {
                      setResParentRelation('Ayah');
                    }
                  }
                }}
                placeholder="Ketik nama siswa, kelas (mis. 7A), atau NISN..."
              />
            </div>

            {resSelectedStudent && (
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                <p>
                  <span className="text-slate-500 dark:text-slate-400">Kelas / NISN:</span>{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {resSelectedStudent.paralel || '-'} / {resSelectedStudent.nisn || '-'}
                  </strong>
                </p>
                <p>
                  <span className="text-slate-500 dark:text-slate-400">Ayah / Ibu:</span>{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {resSelectedStudent.ayahKandung || '-'} / {resSelectedStudent.ibuKandung || '-'}
                  </strong>
                </p>
                <p>
                  <span className="text-slate-500 dark:text-slate-400">Wali Kelas:</span>{' '}
                  <strong className="text-teal-700 dark:text-teal-400">
                    {resMatchedWali?.namaGuru || '-'}
                  </strong>
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Nomor Surat (Arsip)
                  </label>
                  <span className="text-[10px] font-semibold text-teal-700 dark:text-teal-400">
                    Urut #{formatSequenceUrut(nextLetterSeq)}
                  </span>
                </div>
                <input
                  type="text"
                  required
                  value={resNomor}
                  onChange={(e) => {
                    setResNomor(e.target.value);
                    setResNomorManual(true);
                    setActiveResPreview(null);
                  }}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
                <p className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400 mt-1 truncate">
                  {formatOfficialNomorSurat(resNomor, appSettings.defaultNomorPrefix, 'SPD')}
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Tanggal Efektif Keluar
                </label>
                <input
                  type="date"
                  required
                  value={resEffectiveDate}
                  onChange={(e) => {
                    setResEffectiveDate(e.target.value);
                    setActiveResPreview(null);
                  }}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
                />
              </div>
            </div>

            {/* Titimangsa Tempat Terkunci + Pilih Tanggal */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Titimangsa Surat (Tempat Terkunci + Tanggal)
              </label>
              <div className="flex items-center gap-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 shrink-0">
                  <Lock className="w-3 h-3 text-slate-500" />
                  <span>{lockedKota}</span>
                </div>
                <input
                  type="date"
                  required
                  value={resTitimangsaDate}
                  onChange={(e) => {
                    setResTitimangsaDate(e.target.value);
                    setActiveResPreview(null);
                  }}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
                />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Tampil pada surat: <strong>{formatTitimangsa(lockedKota, resTitimangsaDate)}</strong>
              </p>
            </div>

            {/* Orang Tua / Wali Penandatangan */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Orang Tua / Wali yang Mengetahui &amp; Menyetujui
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['Ayah', 'Ibu', 'Wali'] as const).map((rel) => (
                  <button
                    key={rel}
                    type="button"
                    onClick={() => {
                      setResParentRelation(rel);
                      setActiveResPreview(null);
                    }}
                    className={`py-2 px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                      resParentRelation === rel
                        ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300'
                        : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {rel}
                  </button>
                ))}
              </div>
              {resParentRelation === 'Wali' && (
                <input
                  type="text"
                  required
                  value={resWaliName}
                  onChange={(e) => {
                    setResWaliName(e.target.value);
                    setActiveResPreview(null);
                  }}
                  placeholder="Masukkan nama lengkap wali..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              )}
            </div>

            {/* Alasan Pengunduran Diri */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Alasan Pengunduran Diri
              </label>
              <div className="flex flex-wrap gap-1.5">
                {RESIGNATION_REASONS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setResReason(preset);
                      setActiveResPreview(null);
                    }}
                    className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] text-slate-600 dark:text-slate-300 hover:border-teal-500 cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <textarea
                rows={3}
                required
                value={resReason}
                onChange={(e) => {
                  setResReason(e.target.value);
                  setActiveResPreview(null);
                }}
                placeholder="Tuliskan alasan lengkap pengunduran diri siswa..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>

            {/* Tanda Tangan Digital */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                <PenTool className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                <span>Tanda Tangan Digital Surat Pengunduran Diri</span>
              </div>

              <div className="grid grid-cols-1 gap-3">
                <SignaturePadBox
                  label="TTD Siswa (Pemohon)"
                  signerName={resPreviewData.studentName}
                  value={resPreviewData.signatures.ttdSiswa}
                  onChange={(url) => {
                    setActiveResPreview(null);
                    setResSignatures((prev) => ({ ...prev, ttdSiswa: url }));
                  }}
                />
                <SignaturePadBox
                  label={`TTD Orang Tua (${resPreviewData.parentRelation})`}
                  signerName={resPreviewData.parentSignerName}
                  value={resPreviewData.signatures.ttdOrangTua}
                  onChange={(url) => {
                    setActiveResPreview(null);
                    setResSignatures((prev) => ({ ...prev, ttdOrangTua: url }));
                  }}
                />
                <SignaturePadBox
                  label="TTD Wali Kelas"
                  signerName={resPreviewData.waliKelasName}
                  value={resPreviewData.signatures.ttdWaliKelas}
                  onChange={(url) => {
                    setActiveResPreview(null);
                    setResSignatures((prev) => ({ ...prev, ttdWaliKelas: url }));
                  }}
                />
                <SignaturePadBox
                  label="TTD Koordinator BP/BK"
                  signerName={schoolProfile.namaBpBk || 'Koordinator BP/BK'}
                  value={resPreviewData.signatures.ttdBpBk}
                  onChange={(url) => {
                    setActiveResPreview(null);
                    setResSignatures((prev) => ({ ...prev, ttdBpBk: url }));
                  }}
                />
              </div>

              {/* TTD Kepala Sekolah Otomatis / Manual */}
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    TTD Kepala Sekolah / Madrasah
                  </span>
                  <div className="flex items-center gap-3">
                    <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={resKepalaMode === 'auto'}
                        onChange={() => setResKepalaMode('auto')}
                        className="w-3.5 h-3.5 rounded border-slate-300 text-teal-700"
                      />
                      <span>Otomatis</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={resKepalaMode === 'manual'}
                        onChange={() => setResKepalaMode('manual')}
                        className="w-3.5 h-3.5 rounded border-slate-300 text-teal-700"
                      />
                      <span>Manual</span>
                    </label>
                  </div>
                </div>
                {resKepalaMode === 'auto' ? (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {schoolProfile.stempelTtdDataUrl
                      ? 'Menggunakan stempel/TTD Kepala Sekolah dari Profil Sekolah.'
                      : 'Belum ada TTD Kepala pada Profil Sekolah — pilih Manual untuk tanda tangan langsung.'}
                  </p>
                ) : (
                  <SignaturePadBox
                    label="TTD Kepala Sekolah"
                    signerName={schoolProfile.namaKepala || 'Kepala Sekolah'}
                    value={resSignatures.ttdKepalaSekolah}
                    onChange={(url) => {
                      setActiveResPreview(null);
                      setResSignatures((prev) => ({ ...prev, ttdKepalaSekolah: url }));
                    }}
                  />
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={resSaving}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>{resSaving ? 'Menyimpan...' : 'Simpan Surat Pengunduran Diri'}</span>
            </button>
          </form>

          {/* Live Official Preview & Saved List (Right) */}
          <div className="xl:col-span-7 space-y-6">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white text-black p-8 sm:p-10 font-serif text-[13.5px] leading-relaxed print-only-container">
              <div className="text-center mb-4">
                <h3 className="font-bold text-[15px] uppercase tracking-wide underline">
                  SURAT PERNYATAAN PENGUNDURAN DIRI SISWA
                </h3>
                <p className="text-[12.5px] mt-1 font-mono">
                  Nomor: {resPreviewData.nomorSurat}
                </p>
              </div>

              <div className="text-right text-[13px] mb-4">
                <p>{resPreviewData.titimangsaFormatted}</p>
              </div>

              <div className="text-[13px] mb-5">
                <p>Kepada Yth.</p>
                <p className="font-bold">
                  Kepala {schoolProfile.namaMadrasah || 'Madrasah / Sekolah'}
                </p>
                <p>Di Tempat</p>
              </div>

              <p className="italic mb-3">Assalamualaikum Wr. Wb.</p>
              <p className="mb-3">Saya yang bertanda tangan di bawah ini:</p>

              <table className="ml-4 mb-4 text-[13px] w-full max-w-lg">
                <tbody>
                  <tr>
                    <td className="w-40 py-0.5 align-top">Nama Lengkap Siswa</td>
                    <td className="w-4 py-0.5 align-top">:</td>
                    <td className="py-0.5 font-bold">{resPreviewData.studentName}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5 align-top">NISN</td>
                    <td className="py-0.5 align-top">:</td>
                    <td className="py-0.5 font-mono">{resPreviewData.nisn}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5 align-top">Kelas</td>
                    <td className="py-0.5 align-top">:</td>
                    <td className="py-0.5">{resPreviewData.studentClass}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5 align-top">Tempat, Tgl Lahir</td>
                    <td className="py-0.5 align-top">:</td>
                    <td className="py-0.5">{resPreviewData.ttl}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5 align-top">Orang Tua / Wali</td>
                    <td className="py-0.5 align-top">:</td>
                    <td className="py-0.5">
                      {resPreviewData.parentSignerName} ({resPreviewData.parentRelation})
                    </td>
                  </tr>
                  <tr>
                    <td className="py-0.5 align-top">Alamat</td>
                    <td className="py-0.5 align-top">:</td>
                    <td className="py-0.5">{resPreviewData.address}</td>
                  </tr>
                </tbody>
              </table>

              <p className="mb-3 text-justify">
                Dengan ini mengajukan permohonan pengunduran diri sebagai peserta didik di{' '}
                <strong>{schoolProfile.namaMadrasah || 'Madrasah / Sekolah'}</strong>, terhitung
                mulai tanggal <strong>{formatHariTanggalLengkap(resPreviewData.effectiveDate)}</strong>.
              </p>

              <p className="mb-3 text-justify">
                Adapun alasan pengunduran diri ini adalah: {resPreviewData.reason}
              </p>

              <p className="mb-3 text-justify">
                Surat pernyataan pengunduran diri ini dibuat dengan penuh kesadaran tanpa ada
                paksaan dari pihak manapun serta telah diketahui dan disetujui oleh Orang Tua/Wali
                dan pihak sekolah.
              </p>

              <p className="mb-3 text-justify">
                Demikian surat pengunduran diri ini disampaikan, atas perhatian Bapak/Ibu Kepala
                Sekolah kami ucapkan terima kasih.
              </p>

              <p className="italic mb-6">Wassalamu’alaikum Wr. Wb.</p>

              {/* Row 1: Orang Tua/Wali & Pemohon (Siswa) */}
              <div className="grid grid-cols-2 gap-8 text-center text-[12.5px]">
                <div>
                  <p>Mengetahui &amp; Menyetujui,</p>
                  <p>Orang Tua / {resPreviewData.parentRelation}</p>
                  <div className="h-16 flex items-center justify-center">
                    {resPreviewData.signatures.ttdOrangTua && (
                      <img
                        src={resPreviewData.signatures.ttdOrangTua}
                        alt="TTD Orang Tua"
                        className="max-h-14 object-contain"
                      />
                    )}
                  </div>
                  <p className="font-bold underline">{resPreviewData.parentSignerName}</p>
                </div>

                <div>
                  <p>{resPreviewData.titimangsaFormatted}</p>
                  <p>Hormat saya, Pemohon (Siswa)</p>
                  <div className="h-16 flex items-center justify-center">
                    {resPreviewData.signatures.ttdSiswa && (
                      <img
                        src={resPreviewData.signatures.ttdSiswa}
                        alt="TTD Siswa"
                        className="max-h-14 object-contain"
                      />
                    )}
                  </div>
                  <p className="font-bold underline">{resPreviewData.studentName}</p>
                  {resPreviewData.nisn !== '-' && (
                    <p className="text-[11px]">NISN. {resPreviewData.nisn}</p>
                  )}
                </div>
              </div>

              {/* Row 2: Wali Kelas & Koordinator BP/BK */}
              <div className="grid grid-cols-2 gap-8 mt-6 text-center text-[12.5px]">
                <div>
                  <p>Wali Kelas {resPreviewData.studentClass !== '-' ? resPreviewData.studentClass : ''}</p>
                  <div className="h-16 flex items-center justify-center">
                    {resPreviewData.signatures.ttdWaliKelas && (
                      <img
                        src={resPreviewData.signatures.ttdWaliKelas}
                        alt="TTD Wali Kelas"
                        className="max-h-14 object-contain"
                      />
                    )}
                  </div>
                  <p className="font-bold underline">{resPreviewData.waliKelasName}</p>
                  {resPreviewData.waliKelasNuptk && (
                    <p className="text-[11px]">NUPTK. {resPreviewData.waliKelasNuptk}</p>
                  )}
                </div>

                <div>
                  <p>Koordinator BP/BK</p>
                  <div className="h-16 flex items-center justify-center">
                    {resPreviewData.signatures.ttdBpBk && (
                      <img
                        src={resPreviewData.signatures.ttdBpBk}
                        alt="TTD BP/BK"
                        className="max-h-14 object-contain"
                      />
                    )}
                  </div>
                  <p className="font-bold underline">
                    {schoolProfile.namaBpBk || '......................'}
                  </p>
                  <p className="text-[11px]">NUPTK. {schoolProfile.nuptkBpBk || '-'}</p>
                </div>
              </div>

              {/* Row 3: Kepala Sekolah */}
              <div className="mt-6 text-center text-[12.5px]">
                <p>Menyetujui / Mengetahui,</p>
                <p>Kepala {schoolProfile.namaMadrasah || 'Madrasah / Sekolah'}</p>
                <div className="h-16 flex items-center justify-center">
                  {resPreviewData.signatures.ttdKepalaSekolah && (
                    <img
                      src={resPreviewData.signatures.ttdKepalaSekolah}
                      alt="TTD Kepala Sekolah"
                      referrerPolicy="no-referrer"
                      className="max-h-16 object-contain"
                    />
                  )}
                </div>
                <p className="font-bold underline">
                  {schoolProfile.namaKepala || '......................'}
                </p>
                <p className="text-[11px]">NUPTK. {schoolProfile.nuptkKepala || '-'}</p>
              </div>
            </div>

            {/* Daftar Surat Pengunduran Diri Tersimpan */}
            <div className="rounded-xl border border-sky-200/70 dark:border-sky-900/50 bg-white dark:bg-slate-900 motif-religi p-5 sm:p-6 no-print">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white mb-3">
                Daftar Surat Pengunduran Diri Tersimpan ({savedResignations.length})
              </h3>
              {savedResignations.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Belum ada surat pengunduran diri yang disimpan.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {savedResignations.map((item) => (
                    <div
                      key={item.id}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          {item.nama} ({item.kelas || '-'}) · {item.nomorSurat}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 tabular-nums truncate">
                          {formatShortSlashDate(item.tanggal)} · {item.keterangan || item.perihal}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setActiveResPreview(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Buka</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (item.resignationData) {
                              void exportResignationPdf(item.resignationData, schoolProfile);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-teal-700 text-white font-medium hover:bg-teal-800 cursor-pointer"
                        >
                          <FileDown className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteArchivedLetter(item.id)}
                          title="Hapus arsip"
                          className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
