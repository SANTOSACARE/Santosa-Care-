import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileDown,
  FileSignature,
  Lock,
  PenTool,
  Printer,
  Save,
  Search,
  Stamp,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import type {
  AppSettings,
  ArchivedLetterRecord,
  HandlingStatus,
  PerjanjianArchivePayload,
  SchoolProfile,
  SpRulesConfig,
  Student,
  ViolationCategory,
  ViolationRecord,
  WaliKelas,
} from '../types.ts';
import { compressPhotoFileToDataUrl } from '../utils/api.ts';
import { formatShortSlashDate, formatTitimangsa, nowHm, todayYmd } from '../utils/dateFormat.ts';
import {
  formatOfficialNomorSurat,
  formatSequenceUrut,
  parseNomorUrutSequence,
} from '../utils/letterNumbering.ts';
import { exportPerjanjianPdf, type SpSignatures } from '../utils/perjanjianPdf.ts';
import { KopSekolahHeader } from './KopSekolahHeader.tsx';
import { SignaturePadBox } from './SignaturePadBox.tsx';
import { TablePaginationFooter, type PageSizeOption } from './TablePaginationFooter.tsx';
import { showCenterNotice } from '../utils/centerNotice.ts';
import { findStudentMatch, findWaliKelasMatch } from '../utils/studentLookup.ts';

const DEFAULT_EMATERAI_PORTAL_URL = 'https://e-materai.co.id';

function sanitizeSafeHttpUrl(raw?: string): string {
  const candidate = (raw || '').trim() || DEFAULT_EMATERAI_PORTAL_URL;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Fallback to default official portal
  }
  return DEFAULT_EMATERAI_PORTAL_URL;
}

interface DokumenPerjanjianViewProps {
  students: Student[];
  waliKelas: WaliKelas[];
  violations: ViolationRecord[];
  schoolProfile: SchoolProfile;
  appSettings: AppSettings;
  spRules: SpRulesConfig;
  letterArchive: ArchivedLetterRecord[];
  nextLetterSeq: number;
  onSaveSpRules: (nextRules: SpRulesConfig) => Promise<void>;
  onUpdateViolationStatus: (id: string, payload: { status: HandlingStatus }) => Promise<void>;
  onArchiveLetter: (payload: {
    sequenceNumber: number;
    rawNomorUrut: string;
    nomorSurat: string;
    tanggal: string;
    waktu: string;
    nama: string;
    kelas?: string;
    studentId?: string;
    statusSurat: 'Masuk' | 'Keluar';
    perihal: string;
    sourceType: 'perjanjian';
    sourceRefId: string;
    keterangan?: string;
    perjanjianData: PerjanjianArchivePayload;
  }) => Promise<ArchivedLetterRecord>;
}

type SpLevelLabel = 'SP 1' | 'SP 2' | 'SP 3';

interface StudentSpEntry {
  key: string;
  studentId: string;
  nama: string;
  kelas: string;
  nisn: string;
  ayahName: string;
  ibuName: string;
  parentName: string;
  address: string;
  waliKelasName: string;
  waliKelasNuptk: string;
  count: number;
  spLevel: SpLevelLabel;
  latestViolation: ViolationRecord;
  records: ViolationRecord[];
}

interface SpDocSettings {
  noSurat: string;
  titimangsaDate: string;
  noHp: string;
  parentSigner: {
    ayah: boolean;
    ibu: boolean;
  };
  kepalaTtdMode: 'auto' | 'manual';
  useEmaterai: boolean;
  emateraiUrl: string;
  emateraiImageDataUrl: string;
  signatures: SpSignatures;
}

function getSelectedParentSignerName(
  entry: StudentSpEntry,
  parentSigner: { ayah: boolean; ibu: boolean },
): string {
  const parts: string[] = [];
  if (parentSigner.ayah && entry.ayahName && entry.ayahName !== '-') {
    parts.push(entry.ayahName);
  }
  if (parentSigner.ibu && entry.ibuName && entry.ibuName !== '-') {
    parts.push(entry.ibuName);
  }
  if (parts.length > 0) return parts.join(' / ');
  if (parentSigner.ayah && parentSigner.ibu) return 'Ayah / Ibu Siswa';
  if (parentSigner.ayah) return 'Ayah Siswa';
  if (parentSigner.ibu) return 'Ibu Siswa';
  return '( ........................ )';
}

const CATEGORIES: ViolationCategory[] = ['Ringan', 'Sedang', 'Berat'];

function getCategoryMeta(cat: ViolationCategory) {
  if (cat === 'Berat') {
    return {
      tabActive: 'border-rose-600 bg-rose-700 text-white shadow-sm',
      label: 'Pelanggaran Berat',
    };
  }
  if (cat === 'Sedang') {
    return {
      tabActive: 'border-amber-600 bg-amber-600 text-white shadow-sm',
      label: 'Pelanggaran Sedang',
    };
  }
  return {
    tabActive: 'border-teal-600 bg-teal-700 text-white shadow-sm',
    label: 'Pelanggaran Ringan',
  };
}

function getSpBadgeClass(spLevel: SpLevelLabel): string {
  if (spLevel === 'SP 3') {
    return 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300';
  }
  if (spLevel === 'SP 2') {
    return 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300';
  }
  return 'border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300';
}

function getSpActionLabel(spLevel: SpLevelLabel): string {
  if (spLevel === 'SP 1') return 'File SP1';
  if (spLevel === 'SP 2') return 'File SP2';
  return 'File SP3';
}

function formatSpNomorSurat(noSurat: string, defaultPrefix: string): string {
  return formatOfficialNomorSurat(
    noSurat,
    defaultPrefix || 'MTs.10.06.2.0012/PP.01.1/',
    'BP-BK',
  );
}

function computeStudentSpEntries(
  category: ViolationCategory,
  violations: ViolationRecord[],
  students: Student[],
  waliKelas: WaliKelas[],
  threshold: { sp1: number; sp2: number; sp3: number },
): StudentSpEntry[] {
  const isBerat = category === 'Berat';
  const sp1At = Math.max(1, Number(threshold.sp1) || 1);
  const sp2At = isBerat ? sp1At : sp1At + Math.max(1, Number(threshold.sp2) || 1);
  const sp3At = isBerat
    ? sp1At + Math.max(1, Number(threshold.sp3) || 1)
    : sp2At + Math.max(1, Number(threshold.sp3) || 1);

  const grouped = new Map<string, ViolationRecord[]>();

  for (const v of violations) {
    if (v.kategori !== category) continue;
    const key = v.studentId || `name:${v.studentSnapshot.nama.trim().toLowerCase()}`;
    const list = grouped.get(key) || [];
    list.push(v);
    grouped.set(key, list);
  }

  const results: StudentSpEntry[] = [];
  for (const [key, list] of grouped.entries()) {
    const sorted = [...list].sort((a, b) =>
      `${b.tanggal} ${b.jam}`.localeCompare(`${a.tanggal} ${a.jam}`),
    );
    const count = sorted.length;
    let spLevel: SpLevelLabel | null = null;
    if (count >= sp3At) spLevel = 'SP 3';
    else if (!isBerat && count >= sp2At) spLevel = 'SP 2';
    else if (count >= sp1At) spLevel = 'SP 1';

    if (!spLevel) continue;

    const latest = sorted[0];
    const stu = findStudentMatch(
      students,
      latest.studentId,
      latest.studentSnapshot.nama,
      latest.studentSnapshot.kelas,
    );
    const kelas = stu?.paralel || latest.studentSnapshot.kelas || '-';
    const matchedWali = findWaliKelasMatch(waliKelas, kelas);
    const ayahName = stu?.ayahKandung || latest.studentSnapshot.ayah || '-';
    const ibuName = stu?.ibuKandung || latest.studentSnapshot.ibu || '-';
    const parentName = [ayahName, ibuName].filter((p) => p && p !== '-').join(' / ') || '-';

    results.push({
      key,
      studentId: latest.studentId,
      nama: stu?.nama || latest.studentSnapshot.nama,
      kelas,
      nisn: stu?.nisn || '-',
      ayahName,
      ibuName,
      parentName,
      address: stu?.alamatKp || latest.studentSnapshot.alamat || '-',
      waliKelasName: matchedWali?.namaGuru || '-',
      waliKelasNuptk: matchedWali?.nuptk || '',
      count,
      spLevel,
      latestViolation: latest,
      records: sorted,
    });
  }

  const spRank: Record<SpLevelLabel, number> = { 'SP 3': 3, 'SP 2': 2, 'SP 1': 1 };
  results.sort((a, b) => {
    const rankDiff = spRank[b.spLevel] - spRank[a.spLevel];
    if (rankDiff !== 0) return rankDiff;
    if (b.count !== a.count) return b.count - a.count;
    return a.nama.localeCompare(b.nama);
  });

  return results;
}

export function DokumenPerjanjianView({
  students,
  waliKelas,
  violations,
  schoolProfile,
  appSettings,
  spRules,
  letterArchive,
  nextLetterSeq,
  onSaveSpRules,
  onUpdateViolationStatus,
  onArchiveLetter,
}: DokumenPerjanjianViewProps) {
  const [activeSub, setActiveSub] = useState<ViolationCategory>('Ringan');
  const [draftRules, setDraftRules] = useState<SpRulesConfig>(spRules);
  const [saving, setSaving] = useState(false);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [error, setError] = useState('');

  // List filter & pagination
  const [searchFilter, setSearchFilter] = useState('');
  const [spFilter, setSpFilter] = useState<'ALL' | SpLevelLabel>('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(25);

  // Modal preview + settings before Cetak / PDF
  const [selectedEntry, setSelectedEntry] = useState<StudentSpEntry | null>(null);
  const [modalSpLevel, setModalSpLevel] = useState<SpLevelLabel>('SP 1');
  const [docSettings, setDocSettings] = useState<SpDocSettings>({
    noSurat: formatSequenceUrut(nextLetterSeq),
    titimangsaDate: todayYmd(),
    noHp: '',
    parentSigner: { ayah: true, ibu: false },
    kepalaTtdMode: schoolProfile.stempelTtdDataUrl ? 'auto' : 'manual',
    useEmaterai: false,
    emateraiUrl: DEFAULT_EMATERAI_PORTAL_URL,
    emateraiImageDataUrl: '',
    signatures: {},
  });
  const [modalError, setModalError] = useState('');
  const [exportingPdf, setExportingPdf] = useState(false);
  const [archivingSp, setArchivingSp] = useState(false);
  const [spNoManualEdited, setSpNoManualEdited] = useState(false);

  const lockedKotaTitimangsa = (appSettings.defaultKotaTitimangsa || 'Garut').trim() || 'Garut';
  const formattedTitimangsa = formatTitimangsa(lockedKotaTitimangsa, docSettings.titimangsaDate);
  const effectiveKepalaSignature =
    docSettings.kepalaTtdMode === 'auto'
      ? schoolProfile.stempelTtdDataUrl
      : docSettings.signatures.ttdKepalaSekolah;

  useEffect(() => {
    setDraftRules(spRules);
  }, [spRules]);

  useEffect(() => {
    if (!selectedEntry || spNoManualEdited) return;
    const refId = `${selectedEntry.key}_${activeSub}_${modalSpLevel}`;
    const existingArchived = letterArchive.find(
      (a) => a.sourceType === 'perjanjian' && a.sourceRefId === refId,
    );
    if (!existingArchived) {
      setDocSettings((prev) => ({
        ...prev,
        noSurat: formatSequenceUrut(nextLetterSeq),
      }));
    }
  }, [selectedEntry, activeSub, modalSpLevel, letterArchive, nextLetterSeq, spNoManualEdited]);

  const countsByCategory = useMemo(() => {
    return {
      Ringan: computeStudentSpEntries('Ringan', violations, students, waliKelas, draftRules.Ringan)
        .length,
      Sedang: computeStudentSpEntries('Sedang', violations, students, waliKelas, draftRules.Sedang)
        .length,
      Berat: computeStudentSpEntries('Berat', violations, students, waliKelas, draftRules.Berat)
        .length,
    };
  }, [violations, students, waliKelas, draftRules]);

  const isBerat = activeSub === 'Berat';
  const activeThreshold = draftRules[activeSub];
  const sp1Total = Math.max(1, Number(activeThreshold.sp1) || 1);
  const sp2Total = isBerat ? sp1Total : sp1Total + Math.max(1, Number(activeThreshold.sp2) || 1);
  const sp3Total = isBerat
    ? sp1Total + Math.max(1, Number(activeThreshold.sp3) || 1)
    : sp2Total + Math.max(1, Number(activeThreshold.sp3) || 1);

  const modalRequiresSixSignatures = modalSpLevel === 'SP 3' || isBerat;
  const modalIsSp3Penyerahan = modalSpLevel === 'SP 3';
  const safeEmateraiUrl = sanitizeSafeHttpUrl(docSettings.emateraiUrl);

  const activeSpEntries = useMemo(
    () => computeStudentSpEntries(activeSub, violations, students, waliKelas, activeThreshold),
    [activeSub, violations, students, waliKelas, activeThreshold],
  );

  const filteredEntries = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    return activeSpEntries.filter((entry) => {
      if (spFilter === 'SP 1' && entry.count < sp1Total) return false;
      if (!isBerat && spFilter === 'SP 2' && entry.count < sp2Total) return false;
      if (spFilter === 'SP 3' && entry.count < sp3Total) return false;
      if (
        q &&
        !entry.nama.toLowerCase().includes(q) &&
        !entry.kelas.toLowerCase().includes(q) &&
        !entry.nisn.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [activeSpEntries, isBerat, searchFilter, spFilter, sp1Total, sp2Total, sp3Total]);

  const spLevelBreakdown = useMemo(() => {
    return {
      total: activeSpEntries.length,
      sp1: activeSpEntries.filter((e) => e.count >= sp1Total).length,
      sp2: isBerat ? 0 : activeSpEntries.filter((e) => e.count >= sp2Total).length,
      sp3: activeSpEntries.filter((e) => e.count >= sp3Total).length,
    };
  }, [activeSpEntries, isBerat, sp1Total, sp2Total, sp3Total]);

  const effectiveLimit = pageSize === 'ALL' ? Math.max(1, filteredEntries.length) : pageSize;
  const totalPages =
    pageSize === 'ALL' ? 1 : Math.max(1, Math.ceil(filteredEntries.length / effectiveLimit));
  const currentPage = Math.min(page, totalPages);
  const pagedEntries =
    pageSize === 'ALL'
      ? filteredEntries
      : filteredEntries.slice((currentPage - 1) * effectiveLimit, currentPage * effectiveLimit);

  function updateThresholdField(
    category: ViolationCategory,
    field: 'sp1' | 'sp2' | 'sp3',
    rawValue: string,
  ) {
    const parsed = Math.max(1, Math.min(100, Number.parseInt(rawValue || '1', 10) || 1));
    setDraftRules((prev) => ({
      ...prev,
      [category]: {
        ...prev[category],
        [field]: parsed,
      },
    }));
    setError('');
  }

  async function handleSaveRules(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await onSaveSpRules(draftRules);
      showCenterNotice(
        `Pengaturan batas SP untuk kategori ${activeSub} (dan semua sub) berhasil disimpan.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan SP.');
    } finally {
      setSaving(false);
    }
  }

  function getDocStorageKey(entry: StudentSpEntry, spLevel: SpLevelLabel) {
    return `santosa_sp_doc_${entry.key}_${activeSub}_${spLevel}`;
  }

  function openSpFileModal(entry: StudentSpEntry, targetSpLevel: SpLevelLabel) {
    setSelectedEntry(entry);
    setModalSpLevel(targetSpLevel);
    setModalError('');
    setSpNoManualEdited(false);
    const defaultParentSigner = {
      ayah: entry.ayahName !== '-' || entry.ibuName === '-',
      ibu: entry.ayahName === '-' && entry.ibuName !== '-',
    };
    const defaultKepalaMode: 'auto' | 'manual' = schoolProfile.stempelTtdDataUrl ? 'auto' : 'manual';
    const refId = `${entry.key}_${activeSub}_${targetSpLevel}`;
    const existingArchived = letterArchive.find(
      (a) => a.sourceType === 'perjanjian' && a.sourceRefId === refId,
    );
    const autoNextNo = existingArchived?.rawNomorUrut || formatSequenceUrut(nextLetterSeq);

    const defaultSettings: SpDocSettings = {
      noSurat: autoNextNo,
      titimangsaDate: todayYmd(),
      noHp: '',
      parentSigner: defaultParentSigner,
      kepalaTtdMode: defaultKepalaMode,
      useEmaterai: targetSpLevel === 'SP 3',
      emateraiUrl: DEFAULT_EMATERAI_PORTAL_URL,
      emateraiImageDataUrl: '',
      signatures: {},
    };
    try {
      const saved = window.localStorage.getItem(getDocStorageKey(entry, targetSpLevel));
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<SpDocSettings>;
        setDocSettings({
          // Selalu lanjutkan nomor urut otomatis terbaru jika dokumen belum pernah masuk arsip
          noSurat: autoNextNo,
          titimangsaDate: parsed.titimangsaDate || defaultSettings.titimangsaDate,
          noHp: parsed.noHp || '',
          parentSigner: parsed.parentSigner
            ? {
                ayah: Boolean(parsed.parentSigner.ayah),
                ibu: Boolean(parsed.parentSigner.ibu),
              }
            : defaultParentSigner,
          kepalaTtdMode:
            parsed.kepalaTtdMode === 'auto' || parsed.kepalaTtdMode === 'manual'
              ? parsed.kepalaTtdMode
              : defaultKepalaMode,
          useEmaterai:
            typeof parsed.useEmaterai === 'boolean'
              ? parsed.useEmaterai
              : targetSpLevel === 'SP 3',
          emateraiUrl: parsed.emateraiUrl || DEFAULT_EMATERAI_PORTAL_URL,
          emateraiImageDataUrl: parsed.emateraiImageDataUrl || '',
          signatures: parsed.signatures || {},
        });
        return;
      }
    } catch {
      // ignore storage errors
    }
    setDocSettings(defaultSettings);
  }

  async function handleSetEntryStatus(entry: StudentSpEntry, nextStatus: HandlingStatus) {
    if (entry.latestViolation.status === nextStatus) return;
    setUpdatingStatusId(entry.latestViolation.id);
    setError('');
    try {
      await onUpdateViolationStatus(entry.latestViolation.id, { status: nextStatus });
      showCenterNotice(`Status penanganan ${entry.nama} diperbarui menjadi "${nextStatus}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status penanganan.');
    } finally {
      setUpdatingStatusId(null);
    }
  }

  async function handleEmateraiImageUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setModalError('');
    try {
      const dataUrl = await compressPhotoFileToDataUrl(file);
      updateDocSettings((prev) => ({
        ...prev,
        useEmaterai: true,
        emateraiImageDataUrl: dataUrl,
      }));
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Gagal membaca gambar e-Materai.');
    }
  }

  function updateDocSettings(updater: (prev: SpDocSettings) => SpDocSettings) {
    setDocSettings((prev) => {
      const next = updater(prev);
      if (selectedEntry) {
        try {
          window.localStorage.setItem(
            getDocStorageKey(selectedEntry, modalSpLevel),
            JSON.stringify(next),
          );
        } catch {
          // ignore quota errors
        }
      }
      return next;
    });
    if (modalError) setModalError('');
  }

  function validateBeforeOutput(): boolean {
    if (!docSettings.noSurat.trim()) {
      setModalError('No Surat wajib diisi sebelum mencetak atau menyimpan PDF.');
      return false;
    }
    if (!docSettings.titimangsaDate.trim()) {
      setModalError('Tanggal Titimangsa wajib dipilih sebelum mencetak atau menyimpan PDF.');
      return false;
    }
    return true;
  }

  function buildPerjanjianPayload(entry: StudentSpEntry): PerjanjianArchivePayload {
    const useEmaterai = modalSpLevel === 'SP 3' && Boolean(docSettings.useEmaterai);
    return {
      studentName: entry.nama,
      studentClass: entry.kelas,
      nisn: entry.nisn,
      ayahName: entry.ayahName,
      ibuName: entry.ibuName,
      parentSignerName: getSelectedParentSignerName(entry, docSettings.parentSigner),
      address: entry.address,
      noHp: docSettings.noHp,
      waliKelasName: entry.waliKelasName,
      waliKelasNuptk: entry.waliKelasNuptk,
      category: activeSub,
      spLevel: modalSpLevel,
      violationCount: entry.count,
      violations: entry.records,
      noSuratFormatted: formatSpNomorSurat(docSettings.noSurat, appSettings.defaultNomorPrefix),
      titimangsa: formattedTitimangsa,
      useEmaterai,
      emateraiUrl: useEmaterai ? sanitizeSafeHttpUrl(docSettings.emateraiUrl) : undefined,
      emateraiImageDataUrl:
        useEmaterai && docSettings.emateraiImageDataUrl
          ? docSettings.emateraiImageDataUrl
          : undefined,
      signatures: {
        ...docSettings.signatures,
        ttdKepalaSekolah: effectiveKepalaSignature,
      },
    };
  }

  async function persistSpToArchive(entry: StudentSpEntry): Promise<void> {
    const payload = buildPerjanjianPayload(entry);
    const refId = `${entry.key}_${activeSub}_${modalSpLevel}`;
    const isSp3 = modalSpLevel === 'SP 3';
    const perihal = isSp3
      ? `Surat Penyerahan Siswa kepada Orang Tua (${modalSpLevel} - ${activeSub})`
      : `Surat Peringatan ${modalSpLevel} (${activeSub})`;

    await onArchiveLetter({
      sequenceNumber: parseNomorUrutSequence(docSettings.noSurat),
      rawNomorUrut: docSettings.noSurat.trim(),
      nomorSurat: payload.noSuratFormatted,
      tanggal: docSettings.titimangsaDate || todayYmd(),
      waktu: nowHm(),
      nama: entry.nama,
      kelas: entry.kelas,
      studentId: entry.studentId,
      statusSurat: 'Keluar',
      perihal,
      sourceType: 'perjanjian',
      sourceRefId: refId,
      keterangan: `${entry.count}x pelanggaran kategori ${activeSub}`,
      perjanjianData: payload,
    });
  }

  async function handleSaveToArchiveOnly(entry: StudentSpEntry) {
    if (!validateBeforeOutput()) return;
    setArchivingSp(true);
    setModalError('');
    try {
      await persistSpToArchive(entry);
      showCenterNotice('Dokumen berhasil disimpan ke Arsip Surat.');
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Gagal menyimpan dokumen ke arsip.');
    } finally {
      setArchivingSp(false);
    }
  }

  async function handleExportPdf(entry: StudentSpEntry) {
    if (!validateBeforeOutput()) return;
    setExportingPdf(true);
    setModalError('');
    try {
      const payload = buildPerjanjianPayload(entry);
      await persistSpToArchive(entry);
      await exportPerjanjianPdf(payload, schoolProfile);
      showCenterNotice('PDF diunduh dan tercatat otomatis di Arsip Surat.');
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Gagal membuat file PDF.');
    } finally {
      setExportingPdf(false);
    }
  }

  async function handlePrintDocument() {
    if (!validateBeforeOutput() || !selectedEntry) return;
    setModalError('');
    try {
      await persistSpToArchive(selectedEntry);
      showCenterNotice('Dokumen dicetak dan tercatat otomatis di Arsip Surat.');
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Gagal mencatat dokumen ke arsip.');
      return;
    }
    window.setTimeout(() => window.print(), 60);
  }

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
          Dokumen Perjanjian (Surat Peringatan / SP)
        </h2>
      </div>

      {/* 3 Sub-Menu Tabs: Ringan, Sedang, Berat */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 no-print">
        {CATEGORIES.map((cat) => {
          const meta = getCategoryMeta(cat);
          const isActive = activeSub === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setActiveSub(cat);
                setSpFilter('ALL');
                setPage(1);
                setError('');
              }}
              className={`flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                isActive
                  ? meta.tabActive
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-teal-400'
              }`}
            >
              <div>
                <p className="font-display text-sm font-bold">{cat}</p>
                <p
                  className={`text-[11px] ${
                    isActive ? 'text-white/85' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {meta.label}
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-md font-mono text-xs font-bold tabular-nums shrink-0 ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                {countsByCategory[cat]} Siswa SP
              </span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 flex items-center gap-2 text-xs font-medium text-red-700 dark:text-red-300 no-print">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Pengaturan Batas Pelanggaran (SP 1, SP 2, SP 3) */}
      <form
        onSubmit={handleSaveRules}
        className="p-5 rounded-xl border border-teal-200/80 dark:border-teal-900/50 bg-white dark:bg-slate-900 motif-religi space-y-4 no-print"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Pengaturan Batas Pemanggilan BP/BK — Kategori {activeSub}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Masukkan jumlah kali pelanggaran pada kolom SP 1, SP 2, dan SP 3. Siswa yang mencapai
              batas otomatis muncul pada daftar di bawah.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan SP'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl border border-sky-200 dark:border-sky-900/60 bg-sky-50/50 dark:bg-sky-950/20 space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="input-sp1"
                className="text-xs font-bold uppercase tracking-wide text-sky-900 dark:text-sky-300"
              >
                Kolom SP 1
              </label>
              <span className="text-[11px] font-mono font-bold text-sky-700 dark:text-sky-300 tabular-nums">
                Batas: {sp1Total}x
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                id="input-sp1"
                type="number"
                min={1}
                max={100}
                required
                value={activeThreshold.sp1}
                onChange={(e) => updateThresholdField(activeSub, 'sp1', e.target.value)}
                className="w-full px-3 py-2 text-sm font-bold rounded-lg border border-sky-300 dark:border-sky-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white tabular-nums"
              />
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                Kali
              </span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              Diberi <strong>SP 1</strong> setelah melakukan{' '}
              <strong>{sp1Total}x</strong> pelanggaran {activeSub.toLowerCase()}.
            </p>
          </div>

          {isBerat ? (
            <div className="p-4 rounded-xl border border-dashed border-amber-300 dark:border-amber-800/70 bg-amber-50/35 dark:bg-amber-950/15 flex flex-col justify-between space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                  Kolom SP 2 (Dilewati)
                </span>
                <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                  Khusus Berat
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Pada kategori <strong>Berat</strong>, tahapan <strong>SP 2 ditiadakan</strong>.
                Setelah SP 1, apabila siswa mengulangi lagi maka langsung diberikan{' '}
                <strong>SP 3 (Berita Acara Penyerahan Siswa kepada Orang Tua)</strong>.
              </p>
            </div>
          ) : (
            <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20 space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="input-sp2"
                  className="text-xs font-bold uppercase tracking-wide text-amber-900 dark:text-amber-300"
                >
                  Kolom SP 2
                </label>
                <span className="text-[11px] font-mono font-bold text-amber-800 dark:text-amber-300 tabular-nums">
                  Total: {sp2Total}x
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  id="input-sp2"
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={activeThreshold.sp2}
                  onChange={(e) => updateThresholdField(activeSub, 'sp2', e.target.value)}
                  className="w-full px-3 py-2 text-sm font-bold rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white tabular-nums"
                />
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                  Kali lagi
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                Diberi <strong>SP 2</strong> jika melakukan{' '}
                <strong>{activeThreshold.sp2}x lagi</strong> setelah SP 1 (total{' '}
                <strong>{sp2Total}x</strong>).
              </p>
            </div>
          )}

          <div className="p-4 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/20 space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="input-sp3"
                className="text-xs font-bold uppercase tracking-wide text-rose-900 dark:text-rose-300"
              >
                {isBerat ? 'Kolom SP 3 (Penyerahan Siswa)' : 'Kolom SP 3'}
              </label>
              <span className="text-[11px] font-mono font-bold text-rose-700 dark:text-rose-300 tabular-nums">
                Total: {sp3Total}x
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                id="input-sp3"
                type="number"
                min={1}
                max={100}
                required
                value={activeThreshold.sp3}
                onChange={(e) => updateThresholdField(activeSub, 'sp3', e.target.value)}
                className="w-full px-3 py-2 text-sm font-bold rounded-lg border border-rose-300 dark:border-rose-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white tabular-nums"
              />
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                Kali lagi
              </span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              {isBerat ? (
                <>
                  Langsung diberi <strong>SP 3 (Penyerahan Siswa)</strong> jika mengulangi{' '}
                  <strong>{activeThreshold.sp3}x lagi</strong> setelah SP 1 (total{' '}
                  <strong>{sp3Total}x</strong>).
                </>
              ) : (
                <>
                  Diberi <strong>SP 3</strong> jika melakukan{' '}
                  <strong>{activeThreshold.sp3}x lagi</strong> setelah SP 2 (total{' '}
                  <strong>{sp3Total}x</strong>).
                </>
              )}
            </p>
          </div>
        </div>
      </form>

      {/* Sub Menu SP Level (Semua SP | SP 1 | [SP 2] | SP 3) */}
      <div
        className={`grid grid-cols-1 gap-3 no-print ${
          isBerat ? 'sm:grid-cols-3' : 'grid-cols-2 lg:grid-cols-4'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            setSpFilter('ALL');
            setPage(1);
          }}
          className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
            spFilter === 'ALL'
              ? 'border-teal-600 bg-teal-50/90 dark:bg-teal-950/40 ring-2 ring-teal-600/20'
              : 'border-teal-200/80 dark:border-teal-900/50 bg-white dark:bg-slate-900 motif-religi hover:border-teal-400'
          }`}
        >
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Semua SP ({activeSub})
          </p>
          <p className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
            {spLevelBreakdown.total}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setSpFilter('SP 1');
            setPage(1);
          }}
          className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
            spFilter === 'SP 1'
              ? 'border-sky-600 bg-sky-100/80 dark:bg-sky-950/60 ring-2 ring-sky-500/25'
              : 'border-sky-200 dark:border-sky-900/60 bg-sky-50/60 dark:bg-sky-950/30 hover:border-sky-400'
          }`}
        >
          <p className="text-[11px] font-semibold uppercase tracking-wide text-sky-800 dark:text-sky-300">
            Sub Menu SP 1 (&ge;{sp1Total}x)
          </p>
          <p className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
            {spLevelBreakdown.sp1}
          </p>
        </button>

        {!isBerat && (
          <button
            type="button"
            onClick={() => {
              setSpFilter('SP 2');
              setPage(1);
            }}
            className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
              spFilter === 'SP 2'
                ? 'border-amber-600 bg-amber-100/80 dark:bg-amber-950/60 ring-2 ring-amber-500/25'
                : 'border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/30 hover:border-amber-400'
            }`}
          >
            <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300">
              Sub Menu SP 2 (&ge;{sp2Total}x)
            </p>
            <p className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
              {spLevelBreakdown.sp2}
            </p>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setSpFilter('SP 3');
            setPage(1);
          }}
          className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
            spFilter === 'SP 3'
              ? 'border-rose-600 bg-rose-100/80 dark:bg-rose-950/60 ring-2 ring-rose-500/25'
              : 'border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/30 hover:border-rose-400'
          }`}
        >
          <p className="text-[11px] font-semibold uppercase tracking-wide text-rose-800 dark:text-rose-300">
            Sub Menu SP 3 · Penyerahan Siswa (&ge;{sp3Total}x)
          </p>
          <p className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
            {spLevelBreakdown.sp3}
          </p>
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="p-4 rounded-xl border border-teal-200/80 dark:border-teal-900/50 bg-white dark:bg-slate-900 motif-religi flex flex-col sm:flex-row gap-3 no-print">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchFilter}
            onChange={(e) => {
              setSearchFilter(e.target.value);
              setPage(1);
            }}
            placeholder="Cari nama siswa, kelas, atau NISN yang mencapai batas SP..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          />
        </div>
        <select
          value={spFilter}
          onChange={(e) => {
            setSpFilter(e.target.value as 'ALL' | SpLevelLabel);
            setPage(1);
          }}
          className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
        >
          <option value="ALL">Semua Tingkat SP</option>
          <option value="SP 1">Sub Menu SP 1</option>
          {!isBerat && <option value="SP 2">Sub Menu SP 2</option>}
          <option value="SP 3">Sub Menu SP 3 (Penyerahan Siswa)</option>
        </select>
      </div>

      {/* Table Siswa Mencapai Batas SP */}
      <div className="rounded-xl border border-teal-200/80 dark:border-teal-900/50 bg-white dark:bg-slate-900 motif-religi overflow-hidden no-print">
        {pagedEntries.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
              {spFilter === 'ALL'
                ? `Belum ada siswa yang mencapai batas ${activeSub} (minimal ${sp1Total}x pelanggaran).`
                : `Belum ada siswa pada kategori ${activeSub} dengan status ${spFilter}.`}
            </p>
            <p className="text-xs text-slate-400 dark:text-slate-500">
              Siswa akan muncul otomatis di daftar ini begitu jumlah pelanggaran kategori{' '}
              {activeSub} mencapai batas SP 1, SP 2, atau SP 3.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left table-religi">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <th className="w-16">No</th>
                  <th className="min-w-[200px]">Nama Siswa</th>
                  <th className="whitespace-nowrap min-w-[96px]">Kelas</th>
                  <th className="whitespace-nowrap min-w-[140px]">Jumlah Pelanggaran</th>
                  <th className="whitespace-nowrap min-w-[110px]">Status SP</th>
                  <th className="min-w-[250px]">Pelanggaran Terakhir</th>
                  <th className="text-right whitespace-nowrap min-w-[140px]">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm">
                {pagedEntries.map((entry, idx) => (
                  <tr
                    key={entry.key}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      {(pageSize === 'ALL' ? 0 : (currentPage - 1) * effectiveLimit) + idx + 1}
                    </td>
                    <td>
                      <p className="font-semibold text-slate-900 dark:text-white">{entry.nama}</p>
                      {entry.nisn && entry.nisn !== '-' && (
                        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                          NISN: {entry.nisn}
                        </p>
                      )}
                    </td>
                    <td className="font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                      {entry.kelas || '-'}
                    </td>
                    <td className="whitespace-nowrap">
                      <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                        {entry.count}x
                      </span>
                      <span className="ml-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        ({activeSub})
                      </span>
                    </td>
                    <td className="whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-xs font-bold ${getSpBadgeClass(
                          entry.spLevel,
                        )}`}
                      >
                        {entry.spLevel}
                      </span>
                    </td>
                    <td className="text-xs text-slate-700 dark:text-slate-300 max-w-xs">
                      <p className="font-medium truncate" title={entry.latestViolation.jenisPelanggaran}>
                        {entry.latestViolation.jenisPelanggaran}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatShortSlashDate(entry.latestViolation.tanggal)} ·{' '}
                        {entry.latestViolation.jam}
                      </p>
                    </td>
                    <td className="text-right whitespace-nowrap">
                      {(() => {
                        const effectiveTargetSp: SpLevelLabel =
                          spFilter === 'ALL' ? entry.spLevel : spFilter;
                        const rec = entry.latestViolation;
                        return (
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <div
                              role="group"
                              aria-label={`Status penanganan ${entry.nama}`}
                              className="inline-flex items-center rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/60 p-0.5 gap-0.5"
                            >
                              <button
                                type="button"
                                disabled={updatingStatusId === rec.id}
                                onClick={() => void handleSetEntryStatus(entry, 'Belum Ditangani')}
                                title="Belum Ditangani"
                                aria-label="Belum Ditangani"
                                aria-pressed={rec.status === 'Belum Ditangani'}
                                className={`inline-flex items-center gap-1 px-1.5 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                                  rec.status === 'Belum Ditangani'
                                    ? 'bg-red-600 text-white shadow-xs'
                                    : 'text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40'
                                }`}
                              >
                                <AlertCircle className="w-3.5 h-3.5" />
                                <span>Belum</span>
                              </button>
                              <button
                                type="button"
                                disabled={updatingStatusId === rec.id}
                                onClick={() => void handleSetEntryStatus(entry, 'Proses Penanganan')}
                                title="Proses Penanganan"
                                aria-label="Proses Penanganan"
                                aria-pressed={rec.status === 'Proses Penanganan'}
                                className={`inline-flex items-center gap-1 px-1.5 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                                  rec.status === 'Proses Penanganan'
                                    ? 'bg-amber-500 text-white shadow-xs'
                                    : 'text-slate-500 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                                }`}
                              >
                                <Clock className="w-3.5 h-3.5" />
                                <span>Proses</span>
                              </button>
                              <button
                                type="button"
                                disabled={updatingStatusId === rec.id}
                                onClick={() => void handleSetEntryStatus(entry, 'Selesai Ditangani')}
                                title="Selesai Ditangani (Sudah)"
                                aria-label="Selesai Ditangani (Sudah)"
                                aria-pressed={rec.status === 'Selesai Ditangani'}
                                className={`inline-flex items-center gap-1 px-1.5 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                                  rec.status === 'Selesai Ditangani'
                                    ? 'bg-emerald-600 text-white shadow-xs'
                                    : 'text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                                }`}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Sudah</span>
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => openSpFileModal(entry, effectiveTargetSp)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer"
                            >
                              <FileSignature className="w-3.5 h-3.5" />
                              <span>{getSpActionLabel(effectiveTargetSp)}</span>
                            </button>
                          </div>
                        );
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <TablePaginationFooter
          totalUploaded={activeSpEntries.length}
          filteredCount={filteredEntries.length}
          currentPage={currentPage}
          pageSize={pageSize}
          itemLabel={`siswa mencapai SP (${activeSub})`}
          onPageChange={(nextPage) => setPage(nextPage)}
          onPageSizeChange={(nextSize) => {
            setPageSize(nextSize);
            setPage(1);
          }}
        />
      </div>

      {/* Modal File SP1 / File SP2 / File SP3 + Pengaturan Sebelum Cetak PDF */}
      {selectedEntry && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-start justify-center p-4 sm:p-6 overflow-y-auto print:static print:p-0 print:bg-white">
          <div className="w-full max-w-4xl bg-white text-black rounded-xl shadow-2xl overflow-hidden print-only-container">
            {/* Top Modal Bar */}
            <div className="px-5 py-3.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2 no-print">
              <span className="text-sm font-semibold">
                {getSpActionLabel(modalSpLevel)} — Surat Perjanjian Siswa ({activeSub})
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={archivingSp}
                  onClick={() => void handleSaveToArchiveOnly(selectedEntry)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-600 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{archivingSp ? 'Menyimpan...' : 'Simpan Arsip'}</span>
                </button>
                <button
                  type="button"
                  disabled={exportingPdf}
                  onClick={() => void handleExportPdf(selectedEntry)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  <FileDown className="w-4 h-4" />
                  <span>{exportingPdf ? 'Membuat PDF...' : 'Save PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrintDocument}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedEntry(null)}
                  className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Pengaturan Sebelum Cetak PDF (no-print) */}
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 space-y-4 no-print">
              <div className="flex items-center gap-2">
                <PenTool className="w-4 h-4 text-teal-700" />
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                  Pengaturan Sebelum Cetak PDF — {getSpActionLabel(modalSpLevel)}
                </h4>
              </div>

              {modalError && (
                <div className="p-2.5 rounded-lg border border-red-300 bg-red-50 text-xs font-medium text-red-700">
                  {modalError}
                </div>
              )}

              {/* No Surat, Titimangsa, and No HP */}
              <div
                className={`grid grid-cols-1 gap-3 ${
                  modalRequiresSixSignatures ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-700">
                      No Surat (Otomatis)
                    </label>
                    <span className="text-[10px] font-semibold text-teal-700">
                      Urut #{formatSequenceUrut(nextLetterSeq)}
                    </span>
                  </div>
                  <input
                    type="text"
                    value={docSettings.noSurat}
                    onChange={(e) => {
                      setSpNoManualEdited(true);
                      updateDocSettings((prev) => ({ ...prev, noSurat: e.target.value }));
                    }}
                    placeholder={`Contoh: ${formatSequenceUrut(nextLetterSeq)}`}
                    className="w-full px-3 py-1.5 text-sm font-mono rounded-lg border border-slate-300 bg-white text-slate-900"
                  />
                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                    {formatSpNomorSurat(docSettings.noSurat, appSettings.defaultNomorPrefix)}
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Titimangsa ({modalSpLevel})
                  </label>
                  <div className="flex items-center gap-1.5">
                    <div
                      title="Tempat titimangsa terkunci otomatis dari menu Setting Aplikasi"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-100 text-xs font-semibold text-slate-700 shrink-0 select-none"
                    >
                      <Lock className="w-3 h-3 text-slate-500" />
                      <span>{lockedKotaTitimangsa}</span>
                    </div>
                    <input
                      type="date"
                      value={docSettings.titimangsaDate}
                      onChange={(e) =>
                        updateDocSettings((prev) => ({ ...prev, titimangsaDate: e.target.value }))
                      }
                      className="w-full px-2.5 py-1.5 text-sm rounded-lg border border-slate-300 bg-white text-slate-900"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                    Di surat: {formattedTitimangsa}
                  </p>
                </div>

                {modalRequiresSixSignatures && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      No HP Siswa / Orang Tua
                    </label>
                    <input
                      type="text"
                      value={docSettings.noHp}
                      onChange={(e) =>
                        updateDocSettings((prev) => ({ ...prev, noHp: e.target.value }))
                      }
                      placeholder="Contoh: 0812xxxxxxxx"
                      className="w-full px-3 py-1.5 text-sm font-mono rounded-lg border border-slate-300 bg-white text-slate-900"
                    />
                  </div>
                )}
              </div>

              {/* Checkbox Orang Tua & Mode TTD Kepala Sekolah (SP 3 & Semua SP Kategori Berat) */}
              {modalRequiresSixSignatures && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-3 rounded-lg border border-slate-200 bg-white space-y-2">
                    <p className="text-xs font-semibold text-slate-700">
                      Orang Tua yang Menandatangani (Pilih Ayah / Ibu):
                    </p>
                    <div className="flex flex-wrap items-center gap-4">
                      <label className="inline-flex items-center gap-2 text-xs text-slate-800 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={docSettings.parentSigner.ayah}
                          onChange={(e) =>
                            updateDocSettings((prev) => ({
                              ...prev,
                              parentSigner: {
                                ...prev.parentSigner,
                                ayah: e.target.checked,
                              },
                            }))
                          }
                          className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer"
                        />
                        <span>
                          <strong>Ayah</strong>{' '}
                          <span className="text-slate-500">
                            ({selectedEntry.ayahName !== '-' ? selectedEntry.ayahName : 'Belum diisi'})
                          </span>
                        </span>
                      </label>

                      <label className="inline-flex items-center gap-2 text-xs text-slate-800 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={docSettings.parentSigner.ibu}
                          onChange={(e) =>
                            updateDocSettings((prev) => ({
                              ...prev,
                              parentSigner: {
                                ...prev.parentSigner,
                                ibu: e.target.checked,
                              },
                            }))
                          }
                          className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer"
                        />
                        <span>
                          <strong>Ibu</strong>{' '}
                          <span className="text-slate-500">
                            ({selectedEntry.ibuName !== '-' ? selectedEntry.ibuName : 'Belum diisi'})
                          </span>
                        </span>
                      </label>
                    </div>
                  </div>

                  <div className="p-3 rounded-lg border border-slate-200 bg-white space-y-2">
                    <p className="text-xs font-semibold text-slate-700">
                      Tanda Tangan Kepala Sekolah / Madrasah:
                    </p>
                    <div className="flex flex-wrap items-center gap-4">
                      <label className="inline-flex items-center gap-2 text-xs text-slate-800 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={docSettings.kepalaTtdMode === 'auto'}
                          onChange={() =>
                            updateDocSettings((prev) => ({
                              ...prev,
                              kepalaTtdMode: 'auto',
                            }))
                          }
                          className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer"
                        />
                        <span>
                          <strong>TTD Otomatis</strong>{' '}
                          <span className="text-slate-500">(Profil Sekolah)</span>
                        </span>
                      </label>

                      <label className="inline-flex items-center gap-2 text-xs text-slate-800 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={docSettings.kepalaTtdMode === 'manual'}
                          onChange={() =>
                            updateDocSettings((prev) => ({
                              ...prev,
                              kepalaTtdMode: 'manual',
                            }))
                          }
                          className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer"
                        />
                        <span>
                          <strong>TTD Manual</strong>{' '}
                          <span className="text-slate-500">(Tanda tangan langsung)</span>
                        </span>
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {/* Pengaturan e-Materai pada TTD Orang Tua (Khusus SP 3 Penyerahan Siswa) */}
              {modalIsSp3Penyerahan && (
                <div className="p-3.5 rounded-lg border border-teal-200 bg-teal-50/40 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={docSettings.useEmaterai}
                        onChange={(e) =>
                          updateDocSettings((prev) => ({
                            ...prev,
                            useEmaterai: e.target.checked,
                          }))
                        }
                        className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer"
                      />
                      <Stamp className="w-4 h-4 text-teal-700" />
                      <span>Tampilkan e-Materai &amp; Link e-Materai pada TTD Orang Tua (SP 3)</span>
                    </label>

                    <a
                      href={safeEmateraiUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Buka Portal e-Materai</span>
                    </a>
                  </div>

                  {docSettings.useEmaterai && (
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                      <div className="md:col-span-7">
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Link e-Materai (tersemat di TTD Orang Tua &amp; file PDF)
                        </label>
                        <input
                          type="url"
                          value={docSettings.emateraiUrl}
                          onChange={(e) =>
                            updateDocSettings((prev) => ({
                              ...prev,
                              emateraiUrl: e.target.value,
                            }))
                          }
                          placeholder="https://e-materai.co.id"
                          className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-300 bg-white text-slate-900"
                        />
                      </div>

                      <div className="md:col-span-5 flex flex-wrap items-center gap-2 md:pt-4">
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer">
                          <Upload className="w-3.5 h-3.5 text-teal-700" />
                          <span>
                            {docSettings.emateraiImageDataUrl
                              ? 'Ganti Gambar e-Materai'
                              : 'Unggah Gambar e-Materai'}
                          </span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/jpg,image/webp"
                            className="hidden"
                            onChange={(e) => void handleEmateraiImageUpload(e)}
                          />
                        </label>
                        {docSettings.emateraiImageDataUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              updateDocSettings((prev) => ({
                                ...prev,
                                emateraiImageDataUrl: '',
                              }))
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 bg-white text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Signature Pads tailored per SP Level */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700">
                  Tanda Tangan Digital (Langsung tampil pada dokumen &amp; PDF):
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {modalRequiresSixSignatures && (
                    <SignaturePadBox
                      label="TTD Orang Tua"
                      signerName={getSelectedParentSignerName(
                        selectedEntry,
                        docSettings.parentSigner,
                      )}
                      value={docSettings.signatures.ttdOrangTua}
                      onChange={(url) =>
                        updateDocSettings((prev) => ({
                          ...prev,
                          signatures: { ...prev.signatures, ttdOrangTua: url },
                        }))
                      }
                    />
                  )}
                  <SignaturePadBox
                    label="TTD Siswa"
                    signerName={selectedEntry.nama}
                    value={docSettings.signatures.ttdSiswa}
                    onChange={(url) =>
                      updateDocSettings((prev) => ({
                        ...prev,
                        signatures: { ...prev.signatures, ttdSiswa: url },
                      }))
                    }
                  />
                  <SignaturePadBox
                    label="TTD BP/BK"
                    signerName={schoolProfile.namaBpBk || 'Guru BP/BK'}
                    value={docSettings.signatures.ttdBpBk}
                    onChange={(url) =>
                      updateDocSettings((prev) => ({
                        ...prev,
                        signatures: { ...prev.signatures, ttdBpBk: url },
                      }))
                    }
                  />
                  <SignaturePadBox
                    label="TTD Wali Kelas"
                    signerName={
                      selectedEntry.waliKelasName !== '-'
                        ? `${selectedEntry.waliKelasName} (${selectedEntry.kelas})`
                        : `Wali Kelas ${selectedEntry.kelas}`
                    }
                    value={docSettings.signatures.ttdWaliKelas}
                    onChange={(url) =>
                      updateDocSettings((prev) => ({
                        ...prev,
                        signatures: { ...prev.signatures, ttdWaliKelas: url },
                      }))
                    }
                  />
                  {(modalSpLevel === 'SP 2' || modalRequiresSixSignatures) && (
                    <SignaturePadBox
                      label="TTD Wakamad Kesiswaan"
                      signerName={schoolProfile.namaKesiswaan || 'Wakamad Kesiswaan'}
                      value={docSettings.signatures.ttdWakamadKesiswaan}
                      onChange={(url) =>
                        updateDocSettings((prev) => ({
                          ...prev,
                          signatures: { ...prev.signatures, ttdWakamadKesiswaan: url },
                        }))
                      }
                    />
                  )}
                  {modalRequiresSixSignatures &&
                    (docSettings.kepalaTtdMode === 'auto' ? (
                      <div className="p-3 rounded-lg border border-slate-200 bg-white space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-800 truncate">
                              TTD Kepala Sekolah (Otomatis)
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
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
                        <div className="h-24 rounded border border-slate-200 bg-slate-50/70 flex items-center justify-center p-2">
                          {schoolProfile.stempelTtdDataUrl ? (
                            <img
                              src={schoolProfile.stempelTtdDataUrl}
                              alt="Stempel & TTD Kepala Sekolah"
                              className="max-h-full max-w-full object-contain"
                            />
                          ) : (
                            <span className="text-[11px] text-amber-700 text-center px-2">
                              Unggah Stempel &amp; TTD Kepala di menu Profil Sekolah atau pilih TTD
                              Manual.
                            </span>
                          )}
                        </div>
                      </div>
                    ) : (
                      <SignaturePadBox
                        label="TTD Kepala Sekolah (Manual)"
                        signerName={schoolProfile.namaKepala || 'Kepala Madrasah'}
                        value={docSettings.signatures.ttdKepalaSekolah}
                        onChange={(url) =>
                          updateDocSettings((prev) => ({
                            ...prev,
                            signatures: { ...prev.signatures, ttdKepalaSekolah: url },
                          }))
                        }
                      />
                    ))}
                </div>
              </div>
            </div>

            {/* A4 Printable Document Body */}
            <div className="p-8 sm:p-10 text-[13.5px] leading-relaxed font-serif text-black">
              <KopSekolahHeader profile={schoolProfile} />

              <div className="text-center mt-5 mb-6">
                <h3 className="font-bold text-[15px] tracking-wide uppercase">
                  {modalIsSp3Penyerahan
                    ? 'SURAT PENYERAHAN SISWA KEPADA ORANG TUA'
                    : 'SURAT PERJANJIAN SISWA'}
                </h3>
                <h4 className="font-bold text-[14.5px] tracking-wide uppercase">
                  {modalIsSp3Penyerahan
                    ? isBerat
                      ? 'SURAT PERINGATAN KETIGA (SP 3) — PELANGGARAN BERAT'
                      : 'SURAT PERINGATAN KETIGA (SP 3)'
                    : isBerat && modalSpLevel === 'SP 1'
                      ? 'SURAT PERINGATAN PERTAMA (SP 1) — PELANGGARAN BERAT'
                      : modalSpLevel === 'SP 1'
                        ? 'SURAT PERINGATAN PERTAMA (SP 1)'
                        : 'SURAT PERINGATAN KEDUA (SP 2)'}
                </h4>
                <p className="text-[13px] mt-0.5">
                  Nomor:{' '}
                  {formatSpNomorSurat(docSettings.noSurat, appSettings.defaultNomorPrefix)}
                </p>
              </div>

              {modalIsSp3Penyerahan ? (
                <p className="mb-3 text-justify">
                  Pada hari ini, sesuai titimangsa <strong>{formattedTitimangsa}</strong>, pihak{' '}
                  <strong>{schoolProfile.namaMadrasah || 'Madrasah'}</strong> telah melaksanakan
                  pembinaan lanjutan dan menerbitkan Surat Penyerahan Siswa kepada Orang Tua bagi
                  siswa yang bersangkutan:
                </p>
              ) : (
                <p className="mb-3">Yang bertandatangan dibawah ini:</p>
              )}

              <table className="w-full mb-5 text-[13.5px]">
                <tbody>
                  <tr>
                    <td className="py-0.5 w-40">Nama</td>
                    <td className="py-0.5 w-4">:</td>
                    <td className="py-0.5 font-bold">{selectedEntry.nama}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5">Kelas</td>
                    <td className="py-0.5">:</td>
                    <td className="py-0.5">{selectedEntry.kelas || '-'}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5">NISN</td>
                    <td className="py-0.5">:</td>
                    <td className="py-0.5">{selectedEntry.nisn || '-'}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5">Nama Orang Tua</td>
                    <td className="py-0.5">:</td>
                    <td className="py-0.5">
                      {selectedEntry.ayahName || '-'} / {selectedEntry.ibuName || '-'}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-0.5 align-top">Alamat</td>
                    <td className="py-0.5 align-top">:</td>
                    <td className="py-0.5">{selectedEntry.address || '-'}</td>
                  </tr>
                  {modalRequiresSixSignatures && (
                    <tr>
                      <td className="py-0.5">No Hp</td>
                      <td className="py-0.5">:</td>
                      <td className="py-0.5">{docSettings.noHp || '-'}</td>
                    </tr>
                  )}
                </tbody>
              </table>

              <p className="mb-2 text-justify">
                {modalIsSp3Penyerahan ? (
                  isBerat ? (
                    <>
                      Berdasarkan catatan pembinaan BP/BK, siswa tersebut di atas telah kembali
                      mengulangi pelanggaran tata tertib sekolah kategori <strong>Berat</strong>{' '}
                      setelah sebelumnya diberikan <strong>Surat Peringatan Pertama (SP1)</strong>{' '}
                      (total <strong>{selectedEntry.count} kali</strong> pelanggaran), dengan
                      rincian sebagai berikut:
                    </>
                  ) : (
                    <>
                      Berdasarkan catatan pembinaan BP/BK, siswa tersebut di atas telah melakukan
                      pelanggaran tata tertib sekolah kategori <strong>{activeSub}</strong> melewati
                      tahap <strong>Surat Peringatan Pertama (SP1)</strong> dan{' '}
                      <strong>Surat Peringatan Kedua (SP2)</strong> (total{' '}
                      <strong>{selectedEntry.count} kali</strong> pelanggaran), dengan rincian
                      sebagai berikut:
                    </>
                  )
                ) : (
                  <>
                    Berdasarkan catatan pembinaan BP/BK, saya telah melakukan pelanggaran tata
                    tertib sekolah kategori <strong>{activeSub}</strong> sebanyak{' '}
                    <strong>{selectedEntry.count} kali</strong> sehingga diberikan status pembinaan{' '}
                    <strong>{modalSpLevel.replace(' ', '')}</strong>, dengan rincian
                    sebagai berikut:
                  </>
                )}
              </p>

              <ol className="list-decimal pl-6 mb-4 space-y-1 text-xs">
                {selectedEntry.records.slice(0, 10).map((rec) => (
                  <li key={rec.id}>
                    <span className="font-semibold">
                      {formatShortSlashDate(rec.tanggal)} ({rec.jam})
                    </span>{' '}
                    — {rec.jenisPelanggaran}
                    {rec.keterangan ? ` (${rec.keterangan})` : ''}
                  </li>
                ))}
                {selectedEntry.records.length > 10 && (
                  <li className="italic">
                    ... dan {selectedEntry.records.length - 10} catatan pelanggaran lainnya.
                  </li>
                )}
              </ol>

              <p className="mb-2 text-justify">
                {modalIsSp3Penyerahan ? (
                  isBerat ? (
                    <>
                      Sehubungan dengan hal tersebut, sesuai ketentuan tata tertib{' '}
                      <strong>{schoolProfile.namaMadrasah || 'Madrasah'}</strong> (SP2 ditiadakan
                      untuk pelanggaran kategori Berat), maka pembinaan dan pengawasan siswa
                      tersebut selanjutnya diserahkan kembali secara resmi kepada{' '}
                      <strong>Orang Tua/Wali Siswa</strong> melalui{' '}
                      <strong>Surat Peringatan Ketiga (SP3)</strong> ini.
                    </>
                  ) : (
                    <>
                      Sehubungan dengan hal tersebut, sesuai ketentuan tata tertib{' '}
                      <strong>{schoolProfile.namaMadrasah || 'Madrasah'}</strong>, maka pembinaan
                      dan pengawasan siswa tersebut selanjutnya diserahkan kembali secara resmi
                      kepada <strong>Orang Tua/Wali Siswa</strong> melalui{' '}
                      <strong>Surat Peringatan Ketiga (SP3)</strong> ini.
                    </>
                  )
                ) : (
                  <>
                    Dengan ini saya menyatakan berjanji secara sungguh-sungguh untuk memperbaiki
                    sikap, mematuhi seluruh tata tertib sekolah, serta tidak mengulangi pelanggaran
                    di kemudian hari.
                  </>
                )}
              </p>

              <p className="mb-8 text-justify">
                {modalIsSp3Penyerahan ? (
                  <>
                    Demikian Surat Penyerahan Siswa kepada Orang Tua ini dibuat dengan
                    sebenar-benarnya untuk diketahui dan dilaksanakan sebagaimana mestinya.
                  </>
                ) : isBerat && modalSpLevel === 'SP 1' ? (
                  <>
                    Apabila di kemudian hari saya kembali melakukan pelanggaran kategori Berat, saya
                    bersedia langsung diberikan <strong>Surat Peringatan Ketiga (SP3)</strong>{' '}
                    berupa <strong>Surat Penyerahan Siswa kepada Orang Tua</strong> (tanpa melalui
                    SP2).
                  </>
                ) : modalSpLevel === 'SP 1' ? (
                  <>
                    Apabila di kemudian hari saya kembali melakukan pelanggaran, saya bersedia
                    menerima pembinaan dan diberikan <strong>Surat Peringatan (SP2)</strong> yang
                    sesuai ketentuan tata tertib sekolah yang berlaku.
                  </>
                ) : (
                  <>
                    Apabila di kemudian hari saya kembali melakukan pelanggaran, saya bersedia
                    menerima pembinaan dan diberikan <strong>Surat Peringatan (SP3)</strong> serta{' '}
                    <strong>Surat Penyerahan Siswa kepada Orang Tua/Wali</strong>.
                  </>
                )}
              </p>

              {/* Signature Layout per SP Level */}
              {modalSpLevel === 'SP 1' && !isBerat && (
                <div className="grid grid-cols-3 gap-4 mt-6 text-center text-xs">
                  <div>
                    <p>Mengetahui;</p>
                    <p>Wali Kelas</p>
                    <div className="h-16 flex items-center justify-center my-1">
                      {docSettings.signatures.ttdWaliKelas && (
                        <img
                          src={docSettings.signatures.ttdWaliKelas}
                          alt="TTD Wali Kelas"
                          className="max-h-14 max-w-36 object-contain"
                        />
                      )}
                    </div>
                    <p className="font-bold underline">
                      {selectedEntry.waliKelasName !== '-'
                        ? selectedEntry.waliKelasName
                        : '( ........................ )'}
                    </p>
                    {selectedEntry.waliKelasNuptk && (
                      <p className="text-[11px]">NUPTK. {selectedEntry.waliKelasNuptk}</p>
                    )}
                  </div>

                  <div>
                    <p>&nbsp;</p>
                    <p>Guru BP/BK</p>
                    <div className="h-16 flex items-center justify-center my-1">
                      {docSettings.signatures.ttdBpBk && (
                        <img
                          src={docSettings.signatures.ttdBpBk}
                          alt="TTD Guru BP/BK"
                          className="max-h-14 max-w-36 object-contain"
                        />
                      )}
                    </div>
                    <p className="font-bold underline">
                      {schoolProfile.namaBpBk || '( ........................ )'}
                    </p>
                    {schoolProfile.nuptkBpBk && (
                      <p className="text-[11px]">NUPTK. {schoolProfile.nuptkBpBk}</p>
                    )}
                  </div>

                  <div>
                    <p>{formattedTitimangsa}</p>
                    <p>Yang Membuat Perjanjian,</p>
                    <div className="h-16 flex items-center justify-center my-1">
                      {docSettings.signatures.ttdSiswa && (
                        <img
                          src={docSettings.signatures.ttdSiswa}
                          alt="TTD Siswa"
                          className="max-h-14 max-w-36 object-contain"
                        />
                      )}
                    </div>
                    <p className="font-bold underline">{selectedEntry.nama}</p>
                  </div>
                </div>
              )}

              {modalSpLevel === 'SP 2' && !isBerat && (
                <div className="space-y-6 mt-6 text-center text-xs">
                  <div className="grid grid-cols-3 gap-4">
                    <div>
                      <p>&nbsp;</p>
                      <p>Wali Kelas</p>
                      <div className="h-16 flex items-center justify-center my-1">
                        {docSettings.signatures.ttdWaliKelas && (
                          <img
                            src={docSettings.signatures.ttdWaliKelas}
                            alt="TTD Wali Kelas"
                            className="max-h-14 max-w-36 object-contain"
                          />
                        )}
                      </div>
                      <p className="font-bold underline">
                        {selectedEntry.waliKelasName !== '-'
                          ? selectedEntry.waliKelasName
                          : '( ........................ )'}
                      </p>
                      {selectedEntry.waliKelasNuptk && (
                        <p className="text-[11px]">NUPTK. {selectedEntry.waliKelasNuptk}</p>
                      )}
                    </div>

                    <div>
                      <p>&nbsp;</p>
                      <p>Guru BP/BK</p>
                      <div className="h-16 flex items-center justify-center my-1">
                        {docSettings.signatures.ttdBpBk && (
                          <img
                            src={docSettings.signatures.ttdBpBk}
                            alt="TTD Guru BP/BK"
                            className="max-h-14 max-w-36 object-contain"
                          />
                        )}
                      </div>
                      <p className="font-bold underline">
                        {schoolProfile.namaBpBk || '( ........................ )'}
                      </p>
                      {schoolProfile.nuptkBpBk && (
                        <p className="text-[11px]">NUPTK. {schoolProfile.nuptkBpBk}</p>
                      )}
                    </div>

                    <div>
                      <p>{formattedTitimangsa}</p>
                      <p>Yang Membuat Perjanjian,</p>
                      <div className="h-16 flex items-center justify-center my-1">
                        {docSettings.signatures.ttdSiswa && (
                          <img
                            src={docSettings.signatures.ttdSiswa}
                            alt="TTD Siswa"
                            className="max-h-14 max-w-36 object-contain"
                          />
                        )}
                      </div>
                      <p className="font-bold underline">{selectedEntry.nama}</p>
                    </div>
                  </div>

                  <div className="flex justify-center">
                    <div className="w-60">
                      <p>Mengetahui;</p>
                      <p>Wakamad Kesiswaan,</p>
                      <div className="h-16 flex items-center justify-center my-1">
                        {docSettings.signatures.ttdWakamadKesiswaan && (
                          <img
                            src={docSettings.signatures.ttdWakamadKesiswaan}
                            alt="TTD Wakamad Kesiswaan"
                            className="max-h-14 max-w-36 object-contain"
                          />
                        )}
                      </div>
                      <p className="font-bold underline">
                        {schoolProfile.namaKesiswaan || '( ........................ )'}
                      </p>
                      {schoolProfile.nuptkKesiswaan && (
                        <p className="text-[11px]">NUPTK. {schoolProfile.nuptkKesiswaan}</p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {modalRequiresSixSignatures && (
                <div className="space-y-6 mt-6 text-center text-xs">
                  <div className="grid grid-cols-3 gap-4">
                    <div>
                      <p>&nbsp;</p>
                      <p>Orang Tua Siswa</p>
                      <div className="h-16 flex items-center justify-center gap-1.5 my-1">
                        {modalIsSp3Penyerahan && docSettings.useEmaterai && (
                          <a
                            href={safeEmateraiUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Buka & verifikasi e-Materai Rp 10.000"
                            className="inline-flex flex-col items-center justify-center w-12 h-12 border border-dashed border-teal-700 bg-teal-50/50 rounded-xs text-[7.5px] font-sans font-bold text-teal-800 leading-tight shrink-0 hover:bg-teal-100/70"
                          >
                            {docSettings.emateraiImageDataUrl ? (
                              <img
                                src={docSettings.emateraiImageDataUrl}
                                alt="e-Materai"
                                className="w-full h-full object-contain"
                              />
                            ) : (
                              <>
                                <span>e-MATERAI</span>
                                <span className="font-normal">Rp 10.000</span>
                              </>
                            )}
                          </a>
                        )}
                        {docSettings.signatures.ttdOrangTua && (
                          <img
                            src={docSettings.signatures.ttdOrangTua}
                            alt="TTD Orang Tua"
                            className="max-h-14 max-w-32 object-contain"
                          />
                        )}
                      </div>
                      <p className="font-bold underline">
                        {getSelectedParentSignerName(selectedEntry, docSettings.parentSigner)}
                      </p>
                      {modalIsSp3Penyerahan && docSettings.useEmaterai && (
                        <a
                          href={safeEmateraiUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-1 mt-0.5 text-[10px] font-sans font-semibold text-teal-700 underline hover:text-teal-900"
                        >
                          <span>e-Materai Online</span>
                          <ExternalLink className="w-2.5 h-2.5 no-print" />
                        </a>
                      )}
                    </div>

                    <div>
                      <p>&nbsp;</p>
                      <p>Guru BP/BK</p>
                      <div className="h-16 flex items-center justify-center my-1">
                        {docSettings.signatures.ttdBpBk && (
                          <img
                            src={docSettings.signatures.ttdBpBk}
                            alt="TTD Guru BP/BK"
                            className="max-h-14 max-w-36 object-contain"
                          />
                        )}
                      </div>
                      <p className="font-bold underline">
                        {schoolProfile.namaBpBk || '( ........................ )'}
                      </p>
                      {schoolProfile.nuptkBpBk && (
                        <p className="text-[11px]">NUPTK. {schoolProfile.nuptkBpBk}</p>
                      )}
                    </div>

                    <div>
                      <p>{formattedTitimangsa}</p>
                      <p>
                        {modalIsSp3Penyerahan
                          ? 'Siswa / Yang Bersangkutan,'
                          : 'Yang Membuat Perjanjian,'}
                      </p>
                      <div className="h-16 flex items-center justify-center my-1">
                        {docSettings.signatures.ttdSiswa && (
                          <img
                            src={docSettings.signatures.ttdSiswa}
                            alt="TTD Siswa"
                            className="max-h-14 max-w-36 object-contain"
                          />
                        )}
                      </div>
                      <p className="font-bold underline">{selectedEntry.nama}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-4">
                    <div>
                      <p>Mengetahui;</p>
                      <p>Kepala Madrasah,</p>
                      <div className="h-16 flex items-center justify-center my-1">
                        {effectiveKepalaSignature && (
                          <img
                            src={effectiveKepalaSignature}
                            alt="TTD Kepala Sekolah"
                            className="max-h-14 max-w-36 object-contain"
                          />
                        )}
                      </div>
                      <p className="font-bold underline">
                        {schoolProfile.namaKepala || '( ........................ )'}
                      </p>
                      {schoolProfile.nuptkKepala && (
                        <p className="text-[11px]">NUPTK. {schoolProfile.nuptkKepala}</p>
                      )}
                    </div>

                    <div>
                      <p>Mengetahui;</p>
                      <p>Wakamad Kesiswaan,</p>
                      <div className="h-16 flex items-center justify-center my-1">
                        {docSettings.signatures.ttdWakamadKesiswaan && (
                          <img
                            src={docSettings.signatures.ttdWakamadKesiswaan}
                            alt="TTD Wakamad Kesiswaan"
                            className="max-h-14 max-w-36 object-contain"
                          />
                        )}
                      </div>
                      <p className="font-bold underline">
                        {schoolProfile.namaKesiswaan || '( ........................ )'}
                      </p>
                      {schoolProfile.nuptkKesiswaan && (
                        <p className="text-[11px]">NUPTK. {schoolProfile.nuptkKesiswaan}</p>
                      )}
                    </div>

                    <div>
                      <p>Mengetahui;</p>
                      <p>Wali Kelas</p>
                      <div className="h-16 flex items-center justify-center my-1">
                        {docSettings.signatures.ttdWaliKelas && (
                          <img
                            src={docSettings.signatures.ttdWaliKelas}
                            alt="TTD Wali Kelas"
                            className="max-h-14 max-w-36 object-contain"
                          />
                        )}
                      </div>
                      <p className="font-bold underline">
                        {selectedEntry.waliKelasName !== '-'
                          ? selectedEntry.waliKelasName
                          : '( ........................ )'}
                      </p>
                      {selectedEntry.waliKelasNuptk && (
                        <p className="text-[11px]">NUPTK. {selectedEntry.waliKelasNuptk}</p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
