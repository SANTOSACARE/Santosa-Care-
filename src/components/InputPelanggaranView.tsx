import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Clock,
  FileDown,
  FileText,
  Image as ImageIcon,
  Pencil,
  PenTool,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import type {
  AppSettings,
  ArchivedLetterRecord,
  BapArchivePayload,
  HandlingStatus,
  SchoolProfile,
  StandaloneBapRecord,
  Student,
  UserAccount,
  ViolationCategory,
  ViolationRecord,
  ViolationType,
  WaliKelas,
} from '../types.ts';
import { captureVideoFrameToDataUrl, compressPhotoFileToDataUrl } from '../utils/api.ts';
import { exportBapPdf, exportStandaloneBapPdf } from '../utils/bapPdf.ts';
import { showCenterNotice } from '../utils/centerNotice.ts';
import {
  formatHariTanggalLengkap,
  formatShortSlashDate,
  nowHm,
  todayYmd,
} from '../utils/dateFormat.ts';
import {
  formatOfficialNomorSurat,
  formatSequenceUrut,
  parseNomorUrutSequence,
} from '../utils/letterNumbering.ts';
import { KopSekolahHeader } from './KopSekolahHeader.tsx';
import { SignaturePadBox } from './SignaturePadBox.tsx';
import { StudentSearchPicker } from './StudentSearchPicker.tsx';
import { VoiceNoteResumeBox } from './VoiceNoteResumeBox.tsx';
import { findStudentMatch, findWaliKelasMatch, getStudentTtl } from '../utils/studentLookup.ts';

interface InputPelanggaranViewProps {
  students: Student[];
  waliKelas: WaliKelas[];
  violationTypes: ViolationType[];
  violations: ViolationRecord[];
  bapRecords: StandaloneBapRecord[];
  schoolProfile: SchoolProfile;
  appSettings: Pick<AppSettings, 'defaultNomorPrefix'>;
  letterArchive: ArchivedLetterRecord[];
  nextLetterSeq: number;
  currentUser: UserAccount;
  initialStatusFilter?: 'ALL' | HandlingStatus;
  onCreateViolation: (payload: {
    studentId: string;
    tanggal: string;
    jam: string;
    kategori: ViolationCategory;
    jenisPelanggaranId: string;
    keterangan: string;
    fotoDataUrl?: string;
    status: HandlingStatus;
  }) => Promise<void>;
  onUpdateViolation: (
    id: string,
    payload: {
      studentId?: string;
      tanggal?: string;
      jam?: string;
      kategori?: ViolationCategory;
      jenisPelanggaranId?: string;
      keterangan?: string;
      fotoDataUrl?: string;
      bapSignatureDataUrl?: string;
      status?: HandlingStatus;
    },
  ) => Promise<void>;
  onDeleteViolation: (id: string) => Promise<void>;
  onArchiveBap: (payload: {
    sequenceNumber: number;
    rawNomorUrut: string;
    nomorSurat: string;
    tanggal: string;
    waktu: string;
    nama: string;
    kelas?: string;
    studentId?: string;
    statusSurat: 'Keluar';
    perihal: string;
    sourceType: 'bap';
    sourceRefId: string;
    keterangan?: string;
    bapData: BapArchivePayload;
  }) => Promise<ArchivedLetterRecord>;
  onCreateBapRecord: (payload: {
    violationId?: string;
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
  }) => Promise<StandaloneBapRecord>;
}

const CATEGORIES: ViolationCategory[] = ['Ringan', 'Sedang', 'Berat'];
const STATUS_OPTIONS: HandlingStatus[] = [
  'Belum Ditangani',
  'Proses Penanganan',
  'Selesai Ditangani',
];

const DEFAULT_TEMPAT_BAP = 'MT Tonjongsari';

export function InputPelanggaranView({
  students,
  waliKelas,
  violationTypes,
  violations,
  bapRecords,
  schoolProfile,
  appSettings,
  letterArchive,
  nextLetterSeq,
  currentUser,
  initialStatusFilter,
  onCreateViolation,
  onUpdateViolation,
  onDeleteViolation,
  onArchiveBap,
  onCreateBapRecord,
}: InputPelanggaranViewProps) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [bapRecord, setBapRecord] = useState<ViolationRecord | null>(null);
  const [bapNomorSurat, setBapNomorSurat] = useState(() => formatSequenceUrut(nextLetterSeq));
  const [bapNomorManual, setBapNomorManual] = useState(false);
  const [perjShowBpBk, setPerjShowBpBk] = useState(true);
  const [perjShowWaliKelas, setPerjShowWaliKelas] = useState(true);
  const [perjBpBkSignature, setPerjBpBkSignature] = useState('');
  const [perjWaliSignature, setPerjWaliSignature] = useState('');
  const [bapSignatureError, setBapSignatureError] = useState('');
  const [savingBapSignature, setSavingBapSignature] = useState(false);
  const [exportingBapPdf, setExportingBapPdf] = useState(false);

  // Berita Acara Pemeriksaan modal states (settings from Menu BAP except student selection)
  const [pemeriksaanTarget, setPemeriksaanTarget] = useState<ViolationRecord | null>(null);
  const [pemNomorInput, setPemNomorInput] = useState(() => formatSequenceUrut(nextLetterSeq));
  const [pemNomorManual, setPemNomorManual] = useState(false);
  const [pemTanggal, setPemTanggal] = useState(todayYmd());
  const [pemTempat, setPemTempat] = useState(DEFAULT_TEMPAT_BAP);
  const [pemWaktu, setPemWaktu] = useState(nowHm());
  const [pemKeterangan, setPemKeterangan] = useState('');
  const [pemMakerConfirmed, setPemMakerConfirmed] = useState(false);
  const [pemShowMakerConfirmModal, setPemShowMakerConfirmModal] = useState(false);
  const [pemMakerSignatureDataUrl, setPemMakerSignatureDataUrl] = useState('');
  const [pemShowBpBk, setPemShowBpBk] = useState(true);
  const [pemShowWaliKelas, setPemShowWaliKelas] = useState(true);
  const [pemTeacherSignatureDataUrl, setPemTeacherSignatureDataUrl] = useState('');
  const [pemWaliSignatureDataUrl, setPemWaliSignatureDataUrl] = useState('');
  const [pemSaving, setPemSaving] = useState(false);
  const [pemSavingPdf, setPemSavingPdf] = useState(false);
  const [pemError, setPemError] = useState('');
  const [pemSavedRecord, setPemSavedRecord] = useState<StandaloneBapRecord | null>(null);
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string | null>(null);
  const [tableSearch, setTableSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | HandlingStatus>(
    initialStatusFilter || 'ALL',
  );
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);

  useEffect(() => {
    if (initialStatusFilter) {
      setStatusFilter(initialStatusFilter);
    }
  }, [initialStatusFilter]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Form states
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [editingStudentFallback, setEditingStudentFallback] = useState<{
    nama: string;
    kelas: string;
  } | null>(null);
  const [tanggal, setTanggal] = useState(todayYmd());
  const [jam, setJam] = useState(nowHm());
  const [kategori, setKategori] = useState<ViolationCategory>('Ringan');
  const [jenisPelanggaranId, setJenisPelanggaranId] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [fotoDataUrl, setFotoDataUrl] = useState('');
  const [status, setStatus] = useState<HandlingStatus>('Belum Ditangani');

  // Direct Camera Capture state
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  async function startCamera(mode: 'environment' | 'user' = facingMode) {
    setCameraError('');
    stopCamera();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Kamera langsung tidak didukung pada browser ini. Gunakan tombol Upload Manual atau pilih kamera perangkat.',
      );
      return;
    }
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: mode } },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      streamRef.current = stream;
      setCameraActive(true);
      window.setTimeout(() => {
        if (videoRef.current && streamRef.current) {
          videoRef.current.srcObject = streamRef.current;
          void videoRef.current.play().catch(() => undefined);
        }
      }, 40);
    } catch {
      setCameraError(
        'Izin kamera ditolak atau kamera tidak tersedia. Pastikan izin kamera aktif atau gunakan Upload Manual.',
      );
    }
  }

  function handleCapturePhoto() {
    if (!videoRef.current) return;
    try {
      const captured = captureVideoFrameToDataUrl(videoRef.current);
      setFotoDataUrl(captured);
      stopCamera();
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Gagal mengambil foto.');
    }
  }

  async function handleManualPhotoUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setCameraError('');
    try {
      const compressed = await compressPhotoFileToDataUrl(file);
      setFotoDataUrl(compressed);
      stopCamera();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses file foto.');
    } finally {
      e.target.value = '';
    }
  }

  const selectedStudent = useMemo(
    () =>
      findStudentMatch(
        students,
        selectedStudentId,
        editingStudentFallback?.nama,
        editingStudentFallback?.kelas,
      ),
    [students, selectedStudentId, editingStudentFallback],
  );

  const selectedWaliKelas = useMemo(
    () => findWaliKelasMatch(waliKelas, selectedStudent?.paralel),
    [waliKelas, selectedStudent],
  );

  const typesForCategory = useMemo(
    () => violationTypes.filter((v) => v.kategori === kategori),
    [violationTypes, kategori],
  );

  function openCreateForm() {
    stopCamera();
    setEditingId(null);
    setSelectedStudentId('');
    setEditingStudentFallback(null);
    setStudentSearch('');
    setTanggal(todayYmd());
    setJam(nowHm());
    setKategori('Ringan');
    const firstRingan = violationTypes.find((v) => v.kategori === 'Ringan');
    setJenisPelanggaranId(firstRingan?.id || '');
    setKeterangan('');
    setFotoDataUrl('');
    setCameraError('');
    setStatus('Belum Ditangani');
    setError('');
    setShowForm(true);
  }

  function openEditForm(rec: ViolationRecord) {
    stopCamera();
    setEditingId(rec.id);
    const matched = findStudentMatch(
      students,
      rec.studentId,
      rec.studentSnapshot.nama,
      rec.studentSnapshot.kelas,
    );
    setSelectedStudentId(matched?.id || rec.studentId);
    setEditingStudentFallback({
      nama: rec.studentSnapshot.nama,
      kelas: rec.studentSnapshot.kelas,
    });
    setStudentSearch(matched?.nama || rec.studentSnapshot.nama);
    setTanggal(rec.tanggal);
    setJam(rec.jam);
    setKategori(rec.kategori);
    setJenisPelanggaranId(rec.jenisPelanggaranId);
    setKeterangan(rec.keterangan);
    setFotoDataUrl(rec.fotoDataUrl || '');
    setCameraError('');
    setStatus(rec.status);
    setError('');
    setShowForm(true);
  }

  function handleCategoryChange(nextCat: ViolationCategory) {
    setKategori(nextCat);
    const first = violationTypes.find((v) => v.kategori === nextCat);
    setJenisPelanggaranId(first?.id || '');
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const resolvedStudentId = selectedStudent?.id || selectedStudentId;
    if (!resolvedStudentId) {
      setError('Pilih siswa terlebih dahulu dari daftar pencarian nama siswa.');
      return;
    }
    if (!jenisPelanggaranId) {
      setError('Pilih jenis pelanggaran terlebih dahulu.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      if (editingId) {
        await onUpdateViolation(editingId, {
          studentId: resolvedStudentId,
          tanggal,
          jam,
          kategori,
          jenisPelanggaranId,
          keterangan,
          fotoDataUrl,
          status,
        });
      } else {
        await onCreateViolation({
          studentId: resolvedStudentId,
          tanggal,
          jam,
          kategori,
          jenisPelanggaranId,
          keterangan,
          fotoDataUrl,
          status,
        });
      }
      stopCamera();
      setShowForm(false);
      setEditingStudentFallback(null);
      showCenterNotice(
        editingId
          ? 'Data pelanggaran siswa berhasil diperbarui.'
          : 'Data pelanggaran siswa berhasil disimpan.',
      );
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pelanggaran.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSetStatus(rec: ViolationRecord, nextStatus: HandlingStatus) {
    if (rec.status === nextStatus || updatingStatusId === rec.id) return;
    setUpdatingStatusId(rec.id);
    setError('');
    try {
      await onUpdateViolation(rec.id, { status: nextStatus });
      showCenterNotice(
        `Status penanganan ${rec.studentSnapshot.nama} diperbarui menjadi "${nextStatus}".`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status penanganan.');
    } finally {
      setUpdatingStatusId(null);
    }
  }

  async function handleCycleStatus(rec: ViolationRecord) {
    const nextStatus: HandlingStatus =
      rec.status === 'Belum Ditangani'
        ? 'Proses Penanganan'
        : rec.status === 'Proses Penanganan'
          ? 'Selesai Ditangani'
          : 'Belum Ditangani';
    await handleSetStatus(rec, nextStatus);
  }

  const filteredViolations = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return violations.filter((v) => {
      if (statusFilter !== 'ALL' && v.status !== statusFilter) return false;
      if (
        q &&
        !v.studentSnapshot.nama.toLowerCase().includes(q) &&
        !v.studentSnapshot.kelas.toLowerCase().includes(q) &&
        !v.jenisPelanggaran.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [violations, tableSearch, statusFilter]);

  function resolveWaliKelas(rec: ViolationRecord): { nama: string; nuptk: string } {
    const matchedWk = findWaliKelasMatch(waliKelas, rec.studentSnapshot.kelas);
    if (matchedWk) {
      return { nama: matchedWk.namaGuru, nuptk: matchedWk.nuptk };
    }
    if (currentUser.role === 'wali_kelas') {
      return { nama: currentUser.fullName, nuptk: currentUser.nuptk || '' };
    }
    return { nama: rec.handledByName || '......................', nuptk: '' };
  }

  function resolveBpBkTeacher(): { nama: string; nuptk: string } {
    return {
      nama: schoolProfile.namaBpBk || currentUser.fullName || '......................',
      nuptk: schoolProfile.nuptkBpBk || (currentUser.role === 'bpbk' ? currentUser.nuptk || '' : ''),
    };
  }

  function resolveHandlingTeacher(rec: ViolationRecord): { nama: string; nuptk: string } {
    return resolveWaliKelas(rec);
  }

  useEffect(() => {
    if (!bapRecord || bapNomorManual) return;
    const existing = letterArchive.find(
      (a) => a.sourceType === 'bap' && a.sourceRefId === bapRecord.id,
    );
    if (!existing) {
      setBapNomorSurat(formatSequenceUrut(nextLetterSeq));
    }
  }, [bapRecord, bapNomorManual, letterArchive, nextLetterSeq]);

  useEffect(() => {
    if (!pemeriksaanTarget || pemNomorManual || pemSavedRecord) return;
    setPemNomorInput(formatSequenceUrut(nextLetterSeq));
  }, [pemeriksaanTarget, pemNomorManual, pemSavedRecord, nextLetterSeq]);

  function openPemeriksaanModal(rec: ViolationRecord) {
    setBapRecord(null);
    const existing = bapRecords.find((b) => b.violationId === rec.id) || null;
    setPemeriksaanTarget(rec);
    setPemSavedRecord(existing);
    setPemNomorInput(existing?.rawNomorUrut || formatSequenceUrut(nextLetterSeq));
    setPemNomorManual(false);
    setPemTanggal(existing?.tanggal || rec.tanggal || todayYmd());
    setPemTempat(existing?.tempat || DEFAULT_TEMPAT_BAP);
    setPemWaktu(existing?.waktu || rec.jam || nowHm());
    const defaultKet = rec.keterangan
      ? `${rec.jenisPelanggaran} (${rec.kategori}) - ${rec.keterangan}`
      : `${rec.jenisPelanggaran} (${rec.kategori})`;
    setPemKeterangan(existing?.keterangan || defaultKet);
    setPemMakerConfirmed(Boolean(existing?.makerConfirmed || existing?.makerSignatureDataUrl));
    setPemShowMakerConfirmModal(false);
    setPemMakerSignatureDataUrl(existing?.makerSignatureDataUrl || '');
    setPemShowBpBk(existing ? !existing.hideBpBk : true);
    setPemShowWaliKelas(existing ? !existing.hideWaliKelas : true);
    setPemTeacherSignatureDataUrl(existing?.signatureDataUrl || '');
    setPemWaliSignatureDataUrl(existing?.waliKelasSignatureDataUrl || '');
    setPemError('');
  }

  function buildPemeriksaanDraftRecord(rec: ViolationRecord): StandaloneBapRecord {
    const rawUrut = pemNomorInput.trim() || formatSequenceUrut(nextLetterSeq);
    const formattedNo = formatOfficialNomorSurat(rawUrut, appSettings.defaultNomorPrefix, 'BAP');
    const wk = resolveWaliKelas(rec);
    const bpbk = resolveBpBkTeacher();
    return {
      id: pemSavedRecord?.id || `draft-${rec.id}`,
      violationId: rec.id,
      sequenceNumber: parseNomorUrutSequence(rawUrut) || nextLetterSeq,
      rawNomorUrut: rawUrut,
      nomorSurat: formattedNo,
      tanggal: pemTanggal || rec.tanggal || todayYmd(),
      tempat: pemTempat.trim() || DEFAULT_TEMPAT_BAP,
      waktu: pemWaktu || rec.jam || nowHm(),
      studentId: rec.studentId,
      nama: rec.studentSnapshot.nama,
      kelas: rec.studentSnapshot.kelas || '-',
      ayah: rec.studentSnapshot.ayah || '-',
      ibu: rec.studentSnapshot.ibu || '-',
      alamat: rec.studentSnapshot.alamat || '-',
      keterangan: pemKeterangan.trim() || '-',
      makerConfirmed: pemMakerConfirmed,
      ...(pemMakerConfirmed && pemMakerSignatureDataUrl
        ? { makerSignatureDataUrl: pemMakerSignatureDataUrl }
        : {}),
      ...(pemShowBpBk && pemTeacherSignatureDataUrl
        ? { signatureDataUrl: pemTeacherSignatureDataUrl }
        : {}),
      officerName: bpbk.nama,
      officerNuptk: bpbk.nuptk,
      waliKelasName: wk.nama,
      waliKelasNuptk: wk.nuptk,
      ...(pemShowWaliKelas && pemWaliSignatureDataUrl
        ? { waliKelasSignatureDataUrl: pemWaliSignatureDataUrl }
        : {}),
      hideBpBk: !pemShowBpBk,
      hideWaliKelas: !pemShowWaliKelas,
      createdByName: currentUser.fullName,
      createdAt: pemSavedRecord?.createdAt || new Date().toISOString(),
    };
  }

  async function submitPemeriksaanBap(mode: 'save' | 'pdf' | 'print') {
    if (!pemeriksaanTarget) return;
    if (!pemKeterangan.trim()) {
      setPemError('Keterangan BAP wajib diisi.');
      return;
    }
    if (!pemWaktu.trim()) {
      setPemError('Waktu pemeriksaan wajib diisi.');
      return;
    }

    const wk = resolveWaliKelas(pemeriksaanTarget);
    setPemSaving(true);
    if (mode === 'pdf') setPemSavingPdf(true);
    setPemError('');
    try {
      const created = await onCreateBapRecord({
        violationId: pemeriksaanTarget.id,
        nomorSurat: pemNomorInput.trim() || formatSequenceUrut(nextLetterSeq),
        tanggal: pemTanggal,
        tempat: pemTempat.trim() || DEFAULT_TEMPAT_BAP,
        waktu: pemWaktu || nowHm(),
        studentId: pemeriksaanTarget.studentId,
        keterangan: pemKeterangan.trim(),
        ...(pemShowBpBk && pemTeacherSignatureDataUrl
          ? { signatureDataUrl: pemTeacherSignatureDataUrl }
          : {}),
        makerConfirmed: pemMakerConfirmed,
        ...(pemMakerConfirmed && pemMakerSignatureDataUrl
          ? { makerSignatureDataUrl: pemMakerSignatureDataUrl }
          : {}),
        waliKelasName: wk.nama,
        waliKelasNuptk: wk.nuptk,
        ...(pemShowWaliKelas && pemWaliSignatureDataUrl
          ? { waliKelasSignatureDataUrl: pemWaliSignatureDataUrl }
          : {}),
        hideBpBk: !pemShowBpBk,
        hideWaliKelas: !pemShowWaliKelas,
      });
      setPemSavedRecord(created);
      if (mode === 'pdf') {
        await exportStandaloneBapPdf(created, schoolProfile);
        showCenterNotice(
          `Berita Acara Pemeriksaan (${created.nomorSurat}) berhasil disimpan ke Arsip Surat dan diunduh sebagai PDF.`,
        );
      } else if (mode === 'print') {
        showCenterNotice(
          `Berita Acara Pemeriksaan (${created.nomorSurat}) berhasil disimpan ke Arsip Surat & siap dicetak.`,
        );
        window.setTimeout(() => window.print(), 60);
      } else {
        showCenterNotice(
          `Berita Acara Pemeriksaan (${created.nomorSurat}) berhasil disimpan dan tercatat otomatis di Arsip Surat.`,
        );
      }
    } catch (err) {
      setPemError(err instanceof Error ? err.message : 'Gagal menyimpan Berita Acara Pemeriksaan.');
    } finally {
      setPemSaving(false);
      setPemSavingPdf(false);
    }
  }

  function openBapModal(rec: ViolationRecord) {
    setPemeriksaanTarget(null);
    setBapRecord(rec);
    const existingArchive = letterArchive.find(
      (a) => a.sourceType === 'bap' && a.sourceRefId === rec.id,
    );
    setBapNomorSurat(existingArchive?.rawNomorUrut || formatSequenceUrut(nextLetterSeq));
    setBapNomorManual(false);
    setPerjShowBpBk(existingArchive?.bapData ? !existingArchive.bapData.hideBpBk : true);
    setPerjShowWaliKelas(existingArchive?.bapData ? !existingArchive.bapData.hideWaliKelas : true);
    setPerjBpBkSignature(existingArchive?.bapData?.signatureDataUrl || '');
    setPerjWaliSignature(
      existingArchive?.bapData?.waliKelasSignatureDataUrl || rec.bapSignatureDataUrl || '',
    );
    setBapSignatureError('');
  }

  async function persistBapSignatureIfNeeded(): Promise<boolean> {
    if (!bapRecord) return false;
    if (perjShowBpBk && !perjBpBkSignature) {
      setBapSignatureError(
        'Silakan bubuhkan tanda tangan digital Guru BP/BK atau hapus ceklis BP/BK jika tidak ditampilkan.',
      );
      return false;
    }
    if (perjShowWaliKelas && !perjWaliSignature) {
      setBapSignatureError(
        'Silakan bubuhkan tanda tangan digital Wali Kelas atau hapus ceklis Wali Kelas jika tidak ditampilkan.',
      );
      return false;
    }

    const primarySig = (perjShowWaliKelas && perjWaliSignature) || (perjShowBpBk && perjBpBkSignature) || '';
    if (primarySig && primarySig !== (bapRecord.bapSignatureDataUrl || '')) {
      setSavingBapSignature(true);
      setBapSignatureError('');
      try {
        await onUpdateViolation(bapRecord.id, { bapSignatureDataUrl: primarySig });
        setBapRecord((prev) => (prev ? { ...prev, bapSignatureDataUrl: primarySig } : prev));
      } catch (err) {
        setBapSignatureError(
          err instanceof Error ? err.message : 'Gagal menyimpan tanda tangan digital.',
        );
        return false;
      } finally {
        setSavingBapSignature(false);
      }
    }
    return true;
  }

  function getFormattedBapNomor(rawNo: string): string {
    return formatOfficialNomorSurat(rawNo, appSettings.defaultNomorPrefix, 'BAP');
  }

  async function persistBapToArchive(rec: ViolationRecord): Promise<string> {
    const rawNo = bapNomorSurat.trim() || formatSequenceUrut(nextLetterSeq);
    const formattedNo = getFormattedBapNomor(rawNo);
    const bpbk = resolveBpBkTeacher();
    const wk = resolveWaliKelas(rec);
    const sigBpBk = perjShowBpBk ? perjBpBkSignature : '';
    const sigWk = perjShowWaliKelas ? perjWaliSignature : '';
    await onArchiveBap({
      sequenceNumber: parseNomorUrutSequence(rawNo),
      rawNomorUrut: rawNo,
      nomorSurat: formattedNo,
      tanggal: rec.tanggal || todayYmd(),
      waktu: rec.jam || nowHm(),
      nama: rec.studentSnapshot.nama,
      kelas: rec.studentSnapshot.kelas,
      studentId: rec.studentId,
      statusSurat: 'Keluar',
      perihal: `Berita Acara Perjanjian (${rec.jenisPelanggaran})`,
      sourceType: 'bap',
      sourceRefId: rec.id,
      keterangan: `${rec.kategori} - ${rec.keterangan || rec.jenisPelanggaran}`,
      bapData: {
        record: { ...rec, bapSignatureDataUrl: sigWk || sigBpBk || rec.bapSignatureDataUrl },
        handlingTeacher: bpbk,
        signatureDataUrl: sigBpBk,
        waliKelasTeacher: wk,
        waliKelasSignatureDataUrl: sigWk,
        hideBpBk: !perjShowBpBk,
        hideWaliKelas: !perjShowWaliKelas,
        nomorSurat: formattedNo,
      },
    });
    return formattedNo;
  }

  async function handlePrintBap() {
    if (!bapRecord) return;
    const ok = await persistBapSignatureIfNeeded();
    if (!ok) return;
    try {
      await persistBapToArchive(bapRecord);
      showCenterNotice(
        'Dokumen Berita Acara Perjanjian dicetak & tercatat otomatis di Arsip Surat.',
      );
    } catch (err) {
      setBapSignatureError(
        err instanceof Error ? err.message : 'Gagal mencatat dokumen ke Arsip Surat.',
      );
      return;
    }
    window.setTimeout(() => window.print(), 60);
  }

  async function handleExportBapPdf() {
    if (!bapRecord) return;
    const ok = await persistBapSignatureIfNeeded();
    if (!ok) return;
    setExportingBapPdf(true);
    setBapSignatureError('');
    try {
      const formattedNo = await persistBapToArchive(bapRecord);
      await exportBapPdf(
        bapRecord,
        schoolProfile,
        resolveBpBkTeacher(),
        perjShowBpBk ? perjBpBkSignature : '',
        formattedNo,
        {
          waliKelasTeacher: resolveHandlingTeacher(bapRecord),
          waliKelasSignatureDataUrl: perjShowWaliKelas ? perjWaliSignature : '',
          hideBpBk: !perjShowBpBk,
          hideWaliKelas: !perjShowWaliKelas,
        },
      );
      showCenterNotice(
        'PDF Berita Acara Perjanjian diunduh & tercatat otomatis di Arsip Surat.',
      );
    } catch (err) {
      setBapSignatureError(
        err instanceof Error ? err.message : 'Gagal menyimpan PDF Berita Acara Perjanjian.',
      );
    } finally {
      setExportingBapPdf(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
          Input Pelanggaran Siswa
        </h2>

        <button
          type="button"
          onClick={() => {
            if (showForm) {
              stopCamera();
              setShowForm(false);
            } else {
              openCreateForm();
            }
          }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>{showForm ? 'Tutup Form' : 'Tambah Pelanggaran'}</span>
        </button>
      </div>

      {/* Add / Edit Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5 no-print"
        >
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              {editingId ? 'Edit Data Pelanggaran' : 'Form Input Pelanggaran Baru'}
            </h3>
          </div>

          {error && (
            <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs font-medium text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {/* a. Search berdasarkan nama */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Cari &amp; Pilih Nama Siswa
            </label>
            <StudentSearchPicker
              students={students}
              selectedStudentId={selectedStudent?.id || selectedStudentId}
              query={studentSearch}
              onQueryChange={(nextQuery) => {
                setStudentSearch(nextQuery);
                setEditingStudentFallback(null);
              }}
              onSelectStudent={(stu) => {
                setSelectedStudentId(stu?.id || '');
                setEditingStudentFallback(null);
              }}
              placeholder="Ketik nama siswa, kelas (mis. 7A), atau NISN..."
            />
          </div>

          {/* b. Identitas Siswa Terisi Otomatis */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
            <div>
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Kelas / Paralel
              </span>
              <span className="text-sm font-semibold text-slate-900 dark:text-white">
                {selectedStudent?.paralel || '-'}
              </span>
            </div>
            <div>
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                NISN
              </span>
              <span className="text-sm font-mono font-medium text-slate-800 dark:text-slate-200">
                {selectedStudent?.nisn || '-'}
              </span>
            </div>
            <div>
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Jenis Kelamin
              </span>
              <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
                {selectedStudent?.jenisKelamin || '-'}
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
                Ayah Kandung
              </span>
              <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
                {selectedStudent?.ayahKandung || '-'}
              </span>
            </div>
            <div>
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Ibu Kandung
              </span>
              <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
                {selectedStudent?.ibuKandung || '-'}
              </span>
            </div>
            <div>
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Alamat
              </span>
              <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
                {selectedStudent?.alamatKp || '-'}
              </span>
            </div>
            <div>
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Wali Kelas (Otomatis)
              </span>
              <span className="text-sm font-medium text-teal-700 dark:text-teal-400">
                {selectedWaliKelas?.namaGuru || '-'}
              </span>
            </div>
          </div>

          {/* c, d, e, f, g */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Tanggal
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
                Jam
              </label>
              <input
                type="time"
                required
                value={jam}
                onChange={(e) => setJam(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Kategori Pelanggaran
              </label>
              <select
                value={kategori}
                onChange={(e) => handleCategoryChange(e.target.value as ViolationCategory)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Status Penanganan
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as HandlingStatus)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                {STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Jenis Pelanggaran (Kategori {kategori})
              </label>
              <select
                required
                value={jenisPelanggaranId}
                onChange={(e) => setJenisPelanggaranId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                {typesForCategory.length === 0 ? (
                  <option value="">Belum ada jenis pelanggaran pada kategori ini</option>
                ) : (
                  typesForCategory.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nama}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Keterangan (Opsional)
              </label>
              <input
                type="text"
                value={keterangan}
                onChange={(e) => setKeterangan(e.target.value)}
                placeholder="Catatan kronologi singkat atau keterangan tambahan..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Bukti Foto (Upload Manual atau Foto Langsung Kamera) */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Foto Dokumentasi Pelanggaran (Opsional)
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Unggah foto dari perangkat secara manual atau ambil foto langsung menggunakan kamera.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Manual</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/jpg,image/webp"
                    className="hidden"
                    onChange={(e) => void handleManualPhotoUpload(e)}
                  />
                </label>

                <button
                  type="button"
                  onClick={() => (cameraActive ? stopCamera() : void startCamera(facingMode))}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-teal-600 dark:border-teal-500 bg-teal-50 dark:bg-teal-950/40 text-xs font-semibold text-teal-800 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/50 whitespace-nowrap cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{cameraActive ? 'Tutup Kamera' : 'Foto Langsung'}</span>
                </button>
              </div>
            </div>

            {cameraError && (
              <div className="p-2.5 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span>{cameraError}</span>
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 text-xs font-semibold cursor-pointer shrink-0">
                  <Camera className="w-3.5 h-3.5" />
                  <span>Buka Kamera Perangkat</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => void handleManualPhotoUpload(e)}
                  />
                </label>
              </div>
            )}

            {cameraActive && (
              <div className="rounded-lg border border-slate-300 dark:border-slate-700 bg-black overflow-hidden max-w-md space-y-2 p-2">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full max-h-64 object-cover rounded bg-slate-900"
                />
                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      const nextMode = facingMode === 'environment' ? 'user' : 'environment';
                      setFacingMode(nextMode);
                      void startCamera(nextMode);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-white text-xs font-medium cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Putar Kamera</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCapturePhoto}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Ambil Foto</span>
                  </button>
                </div>
              </div>
            )}

            {fotoDataUrl && !cameraActive && (
              <div className="flex items-start gap-3">
                <div className="relative rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-1.5 inline-block">
                  <img
                    src={fotoDataUrl}
                    alt="Pratinjau foto pelanggaran"
                    referrerPolicy="no-referrer"
                    className="h-28 w-auto max-w-xs object-contain rounded"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setFotoDataUrl('')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus Foto</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                stopCamera();
                setShowForm(false);
              }}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : editingId ? 'Perbarui Pelanggaran' : 'Simpan Pelanggaran'}
            </button>
          </div>
        </form>
      )}

      {/* Table-level error banner when form is closed */}
      {!showForm && error && (
        <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs font-medium text-red-700 dark:text-red-300 no-print">
          {error}
        </div>
      )}

      {/* Search & Filter */}
      <div className="p-4 rounded-xl border border-teal-200/70 dark:border-teal-900/50 bg-white dark:bg-slate-900 motif-religi flex flex-col sm:flex-row gap-4 no-print">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={tableSearch}
            onChange={(e) => setTableSearch(e.target.value)}
            placeholder="Cari nama siswa, kelas, atau jenis pelanggaran..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'ALL' | HandlingStatus)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 sm:w-52"
        >
          <option value="ALL">Semua Status</option>
          {STATUS_OPTIONS.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 motif-religi overflow-hidden no-print">
        {filteredViolations.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {statusFilter !== 'ALL' || tableSearch.trim()
                ? `Belum ada data pelanggaran untuk filter${
                    statusFilter !== 'ALL' ? ` status "${statusFilter}"` : ''
                  }${tableSearch.trim() ? ` "${tableSearch.trim()}"` : ''}.`
                : 'Belum ada data pelanggaran yang tercatat.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {(statusFilter !== 'ALL' || tableSearch.trim()) && (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('ALL');
                    setTableSearch('');
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                >
                  <span>Tampilkan Semua Status</span>
                </button>
              )}
              <button
                type="button"
                onClick={openCreateForm}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Pelanggaran</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left table-religi">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <th className="w-14">No</th>
                  <th className="whitespace-nowrap min-w-[140px]">Tgl</th>
                  <th className="min-w-[180px]">Nama</th>
                  <th className="whitespace-nowrap w-24">Kelas</th>
                  <th className="whitespace-nowrap">Kategori</th>
                  <th className="min-w-[220px]">Jenis Pelanggaran</th>
                  <th className="min-w-[180px]">Keterangan</th>
                  <th className="text-center whitespace-nowrap">Foto</th>
                  <th className="whitespace-nowrap">Penanganan</th>
                  <th className="text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 text-sm">
                {filteredViolations.map((rec, idx) => (
                  <tr
                    key={rec.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                      {idx + 1}
                    </td>
                    <td className="font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {formatShortSlashDate(rec.tanggal)} · {rec.jam}
                    </td>
                    <td className="font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                      {rec.studentSnapshot.nama}
                    </td>
                    <td className="font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {rec.studentSnapshot.kelas || '-'}
                    </td>
                    <td className="whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${
                          rec.kategori === 'Berat'
                            ? 'text-red-700 dark:text-red-400'
                            : rec.kategori === 'Sedang'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-teal-700 dark:text-teal-400'
                        }`}
                      >
                        {rec.kategori}
                      </span>
                    </td>
                    <td className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 max-w-[240px]">
                      {rec.jenisPelanggaran}
                    </td>
                    <td className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-[200px] truncate" title={rec.keterangan}>
                      {rec.keterangan || '-'}
                    </td>
                    <td className="text-center whitespace-nowrap">
                      {rec.fotoDataUrl ? (
                        <button
                          type="button"
                          onClick={() => setPreviewPhotoUrl(rec.fotoDataUrl || null)}
                          title="Lihat foto pelanggaran"
                          className="inline-flex items-center justify-center rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-0.5 hover:border-teal-600 cursor-pointer"
                        >
                          <img
                            src={rec.fotoDataUrl}
                            alt={`Foto ${rec.studentSnapshot.nama}`}
                            referrerPolicy="no-referrer"
                            className="h-9 w-12 object-cover rounded-sm"
                          />
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>-</span>
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void handleCycleStatus(rec)}
                        title="Klik untuk mengubah status penanganan"
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                          rec.status === 'Selesai Ditangani'
                            ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                            : rec.status === 'Proses Penanganan'
                              ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                              : 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                        }`}
                      >
                        {rec.status === 'Selesai Ditangani' ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        <span>{rec.status}</span>
                      </button>
                    </td>
                    <td className="text-right whitespace-nowrap">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openPemeriksaanModal(rec)}
                          title="Buka Berita Acara Pemeriksaan"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-teal-300 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/40 text-xs font-semibold text-teal-800 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/50 cursor-pointer"
                        >
                          {bapRecords.some((b) => b.violationId === rec.id) ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <FileText className="w-3.5 h-3.5" />
                          )}
                          <span>Berita Acara Pemeriksaan</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openBapModal(rec)}
                          title={
                            rec.bapSignatureDataUrl
                              ? 'Buka Berita Acara Perjanjian (Sudah ditandatangani)'
                              : 'Buka Berita Acara Perjanjian'
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {rec.bapSignatureDataUrl ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <FileText className="w-3.5 h-3.5" />
                          )}
                          <span>Berita Acara Perjanjian</span>
                        </button>
                        <div
                          role="group"
                          aria-label={`Status penanganan ${rec.studentSnapshot.nama}`}
                          className="inline-flex items-center rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/60 p-0.5 gap-0.5"
                        >
                          <button
                            type="button"
                            disabled={updatingStatusId === rec.id}
                            onClick={() => void handleSetStatus(rec, 'Belum Ditangani')}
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
                            onClick={() => void handleSetStatus(rec, 'Proses Penanganan')}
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
                            onClick={() => void handleSetStatus(rec, 'Selesai Ditangani')}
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
                          onClick={() => openEditForm(rec)}
                          title="Edit"
                          className="p-1.5 rounded-md text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteViolation(rec.id)}
                          title="Hapus"
                          className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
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

      {/* Photo Lightbox Modal */}
      {previewPhotoUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4 no-print"
          onClick={() => setPreviewPhotoUrl(null)}
        >
          <div
            className="relative max-w-2xl w-full bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Foto Dokumentasi Pelanggaran
              </span>
              <button
                type="button"
                onClick={() => setPreviewPhotoUrl(null)}
                className="p-1 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 flex items-center justify-center bg-slate-100 dark:bg-slate-950">
              <img
                src={previewPhotoUrl}
                alt="Dokumentasi Pelanggaran"
                referrerPolicy="no-referrer"
                className="max-h-[75vh] w-auto object-contain rounded"
              />
            </div>
          </div>
        </div>
      )}

      {/* File 2: Berita Acara Perjanjian Modal & Printable A4 Document */}
      {bapRecord && (() => {
        const perjAllHidden = !perjShowBpBk && !perjShowWaliKelas;
        const perjReady =
          (!perjShowBpBk || Boolean(perjBpBkSignature)) &&
          (!perjShowWaliKelas || Boolean(perjWaliSignature));
        const wkInfo = resolveWaliKelas(bapRecord);
        const bpbkInfo = resolveBpBkTeacher();
        const visiblePerjCount = (perjShowWaliKelas ? 1 : 0) + (perjShowBpBk ? 1 : 0);
        return (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-start justify-center p-4 sm:p-6 overflow-y-auto print:static print:p-0 print:bg-white">
          <div className="w-full max-w-3xl bg-white text-black rounded-xl shadow-2xl overflow-hidden print-only-container">
            {/* Modal Controls (hidden on print) */}
            <div className="px-5 py-3.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2 no-print">
              <span className="text-sm font-semibold">
                Pratinjau Dokumen — Berita Acara Perjanjian
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleExportBapPdf()}
                  disabled={exportingBapPdf || savingBapSignature}
                  title="Simpan dokumen Berita Acara Perjanjian sebagai PDF"
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-white text-xs font-semibold cursor-pointer transition-colors disabled:opacity-60 ${
                    perjReady || perjAllHidden
                      ? 'bg-emerald-600 hover:bg-emerald-500'
                      : 'bg-slate-700 hover:bg-slate-600 text-slate-200'
                  }`}
                >
                  <FileDown className="w-4 h-4" />
                  <span>{exportingBapPdf ? 'Menyimpan...' : 'Save PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handlePrintBap()}
                  disabled={exportingBapPdf || savingBapSignature}
                  title="Cetak / Print PDF Berita Acara Perjanjian"
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-white text-xs font-semibold cursor-pointer transition-colors disabled:opacity-60 ${
                    perjReady || perjAllHidden
                      ? 'bg-teal-600 hover:bg-teal-500'
                      : 'bg-slate-700 hover:bg-slate-600 text-slate-200'
                  }`}
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBapRecord(null)}
                  className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Required Digital Signature & Visibility Checkbox Panel (hidden on print) */}
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 space-y-3 no-print">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <PenTool className="w-4 h-4 text-teal-700" />
                  <span className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                    Pengaturan Penandatangan &amp; Tanda Tangan Digital
                  </span>
                </div>
                {perjReady ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-100 px-2.5 py-0.5 rounded-md">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Siap Cetak / Save PDF</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 bg-amber-100 px-2.5 py-0.5 rounded-md">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Belum Ditandatangani</span>
                  </span>
                )}
              </div>

              {/* Nomor Surat BAP Otomatis */}
              <div className="p-3 rounded-lg border border-slate-200 bg-white grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-700">
                      Nomor Surat Berita Acara Perjanjian (Otomatis Lanjut)
                    </label>
                    <span className="text-[10px] font-semibold text-teal-700">
                      Urut #{formatSequenceUrut(nextLetterSeq)}
                    </span>
                  </div>
                  <input
                    type="text"
                    value={bapNomorSurat}
                    onChange={(e) => {
                      setBapNomorSurat(e.target.value);
                      setBapNomorManual(true);
                    }}
                    placeholder={formatSequenceUrut(nextLetterSeq)}
                    className="w-full px-3 py-1.5 text-sm font-mono rounded-lg border border-slate-300 bg-slate-50 text-slate-900"
                  />
                </div>
                <div className="text-xs text-slate-600">
                  <p className="font-semibold text-slate-700">Pratinjau Nomor Lengkap:</p>
                  <p className="font-mono text-slate-900 truncate mt-0.5">
                    {getFormattedBapNomor(bapNomorSurat)}
                  </p>
                </div>
              </div>

              {/* Checkbox Tampilkan Penandatangan (ceklis untuk menampilkan) */}
              <div className="p-3 rounded-lg border border-slate-200 bg-white flex flex-wrap items-center gap-4 text-xs">
                <span className="font-semibold text-slate-700">
                  Tampilkan Penandatangan (ceklis untuk menampilkan):
                </span>
                <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={perjShowBpBk}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setPerjShowBpBk(checked);
                      setBapSignatureError('');
                      if (!checked) setPerjBpBkSignature('');
                    }}
                    className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer"
                  />
                  <span>BP/BK</span>
                </label>
                <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={perjShowWaliKelas}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setPerjShowWaliKelas(checked);
                      setBapSignatureError('');
                      if (!checked) setPerjWaliSignature('');
                    }}
                    className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer"
                  />
                  <span>Wali Kelas</span>
                </label>
              </div>

              {bapSignatureError && (
                <div className="p-2.5 rounded-lg border border-red-300 bg-red-50 text-xs font-medium text-red-700">
                  {bapSignatureError}
                </div>
              )}

              {!perjAllHidden && (
                <div
                  className={`grid grid-cols-1 ${
                    visiblePerjCount > 1 ? 'md:grid-cols-2' : ''
                  } gap-4 items-start`}
                >
                  {perjShowWaliKelas && (
                    <div className="p-3 rounded-lg border border-slate-200 bg-white space-y-2">
                      <div>
                        <p className="text-xs font-bold text-slate-800">Tanda Tangan Wali Kelas</p>
                        <p className="text-[11px] text-slate-500">
                          {wkInfo.nama} {wkInfo.nuptk ? `(NUPTK. ${wkInfo.nuptk})` : ''}
                        </p>
                      </div>
                      <SignaturePadBox
                        label="Tanda Tangan Digital Wali Kelas"
                        signerName={wkInfo.nama}
                        value={perjWaliSignature}
                        onChange={(val) => {
                          setPerjWaliSignature(val);
                          if (bapSignatureError) setBapSignatureError('');
                        }}
                      />
                    </div>
                  )}

                  {perjShowBpBk && (
                    <div className="p-3 rounded-lg border border-slate-200 bg-white space-y-2">
                      <div>
                        <p className="text-xs font-bold text-slate-800">Tanda Tangan Guru BP/BK</p>
                        <p className="text-[11px] text-slate-500">
                          {bpbkInfo.nama} {bpbkInfo.nuptk ? `(NUPTK. ${bpbkInfo.nuptk})` : ''}
                        </p>
                      </div>
                      <SignaturePadBox
                        label="Tanda Tangan Digital Guru BP/BK"
                        signerName={bpbkInfo.nama}
                        value={perjBpBkSignature}
                        onChange={(val) => {
                          setPerjBpBkSignature(val);
                          if (bapSignatureError) setBapSignatureError('');
                        }}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* A4 Printable Body */}
            <div className="p-8 sm:p-10 text-[13.5px] leading-relaxed font-serif text-black">
              <KopSekolahHeader profile={schoolProfile} />

              <h3 className="text-center font-bold text-base tracking-wide underline underline-offset-4 mt-5 mb-1">
                BERITA ACARA PERJANJIAN
              </h3>
              <p className="text-center text-xs font-normal mb-5">
                Nomor : {getFormattedBapNomor(bapNomorSurat)}
              </p>

              <p className="mb-4">
                Pada Hari/Tanggal ini <strong>{formatHariTanggalLengkap(bapRecord.tanggal)}</strong>{' '}
                pukul <strong>{bapRecord.jam}</strong> telah dilakukan penanganan terhadap:
              </p>

              <table className="w-full mb-5 text-[13.5px]">
                <tbody>
                  <tr>
                    <td className="py-0.5 w-32 font-semibold">NAMA</td>
                    <td className="py-0.5 w-4">:</td>
                    <td className="py-0.5 font-semibold">{bapRecord.studentSnapshot.nama}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5 font-semibold">KELAS</td>
                    <td className="py-0.5">:</td>
                    <td className="py-0.5">{bapRecord.studentSnapshot.kelas || '-'}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5 font-semibold">AYAH</td>
                    <td className="py-0.5">:</td>
                    <td className="py-0.5">{bapRecord.studentSnapshot.ayah || '-'}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5 font-semibold">IBU</td>
                    <td className="py-0.5">:</td>
                    <td className="py-0.5">{bapRecord.studentSnapshot.ibu || '-'}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5 font-semibold align-top">ALAMAT</td>
                    <td className="py-0.5 align-top">:</td>
                    <td className="py-0.5">{bapRecord.studentSnapshot.alamat || '-'}</td>
                  </tr>
                </tbody>
              </table>

              <p className="mb-3 text-justify">
                Yang bersangkutan telah melakukan pelanggaran terhadap tata tertib sekolah berupa:{' '}
                <strong>
                  {bapRecord.jenisPelanggaran} ({bapRecord.kategori})
                </strong>
                {bapRecord.keterangan ? ` yaitu ${bapRecord.keterangan}` : ''}.
              </p>

              <p className="mb-3 text-justify">
                Pelanggaran tersebut telah ditindaklanjuti dan ditangani oleh pihak Guru sesuai
                dengan ketentuan yang berlaku. Setelah dilakukan pembinaan, permasalahan tersebut{' '}
                <strong>dinyatakan telah selesai ditangani</strong> dan siswa yang bersangkutan
                telah diberikan arahan untuk tidak mengulangi pelanggaran di kemudian hari.
              </p>

              <p className="mb-8 text-justify">
                Demikian berita acara ini dibuat dengan sebenar-benarnya untuk dapat dipergunakan
                sebagaimana mestinya.
              </p>

              {!perjAllHidden && (
                <div
                  className={
                    visiblePerjCount === 1
                      ? 'flex justify-end mt-6'
                      : 'grid grid-cols-2 gap-8 mt-6'
                  }
                >
                  {perjShowWaliKelas && (
                    <div className={visiblePerjCount === 1 ? 'w-64 text-left' : 'text-left'}>
                      <p className="mb-2">Wali Kelas,</p>
                      <div className="h-20 flex items-center my-1">
                        {perjWaliSignature ? (
                          <img
                            src={perjWaliSignature}
                            alt="Tanda Tangan Digital Wali Kelas"
                            className="max-h-18 max-w-48 object-contain"
                          />
                        ) : (
                          <div className="w-44 h-16 border border-dashed border-slate-300 rounded flex items-center justify-center text-[11px] text-slate-400 font-sans no-print">
                            Menunggu TTD Wali Kelas
                          </div>
                        )}
                      </div>
                      <p className="font-bold underline">{wkInfo.nama}</p>
                      {wkInfo.nuptk && <p className="text-xs">NUPTK. {wkInfo.nuptk}</p>}
                    </div>
                  )}

                  {perjShowBpBk && (
                    <div className={visiblePerjCount === 1 ? 'w-64 text-left' : 'text-left'}>
                      <p className="mb-2">Guru BP/BK,</p>
                      <div className="h-20 flex items-center my-1">
                        {perjBpBkSignature ? (
                          <img
                            src={perjBpBkSignature}
                            alt="Tanda Tangan Digital Guru BP/BK"
                            className="max-h-18 max-w-48 object-contain"
                          />
                        ) : (
                          <div className="w-44 h-16 border border-dashed border-slate-300 rounded flex items-center justify-center text-[11px] text-slate-400 font-sans no-print">
                            Menunggu TTD BP/BK
                          </div>
                        )}
                      </div>
                      <p className="font-bold underline">{bpbkInfo.nama}</p>
                      {bpbkInfo.nuptk && <p className="text-xs">NUPTK. {bpbkInfo.nuptk}</p>}
                    </div>
                  )}
                </div>
              )}

              {bapRecord.fotoDataUrl && (
                <div className="mt-8 pt-4 border-t border-slate-300">
                  <p className="text-xs font-bold mb-2">Lampiran Foto Dokumentasi:</p>
                  <img
                    src={bapRecord.fotoDataUrl}
                    alt="Lampiran Dokumentasi BAP"
                    referrerPolicy="no-referrer"
                    className="max-h-48 object-contain border border-slate-300 p-1"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
        );
      })()}

      {/* File 1: Berita Acara Pemeriksaan Modal (Semua pengaturan Menu BAP tanpa pemilihan nama) */}
      {pemeriksaanTarget && (() => {
        const draftRec = buildPemeriksaanDraftRecord(pemeriksaanTarget);
        return (
          <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-start justify-center p-4 sm:p-6 overflow-y-auto print:static print:p-0 print:bg-white">
            <div className="w-full max-w-4xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-xl shadow-2xl overflow-hidden print:bg-white print:text-black print:shadow-none print-only-container">
              {/* Modal Controls */}
              <div className="px-5 py-3.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2 no-print">
                <div>
                  <span className="text-sm font-semibold block">
                    Berita Acara Pemeriksaan (BAP) — {pemeriksaanTarget.studentSnapshot.nama}
                  </span>
                  <span className="text-[11px] text-slate-300">
                    Seluruh pengaturan BAP dengan identitas siswa otomatis dari Input Pelanggaran
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={pemSaving}
                    onClick={() => void submitPemeriksaanBap('pdf')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    <FileDown className="w-4 h-4" />
                    <span>{pemSavingPdf ? 'Menyimpan PDF...' : 'Save PDF'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={pemSaving}
                    onClick={() => void submitPemeriksaanBap('save')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    <Save className="w-4 h-4" />
                    <span>
                      {pemSaving && !pemSavingPdf ? 'Menyimpan...' : 'Simpan & Arsip'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={pemSaving}
                    onClick={() => void submitPemeriksaanBap('print')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Cetak PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPemeriksaanTarget(null)}
                    className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Panel Pengaturan BAP (dialihkan dari Menu BAP kecuali pemilihan nama) */}
              <div className="p-5 sm:p-6 bg-slate-50 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800 space-y-4 no-print">
                {pemError && (
                  <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs font-medium text-red-700 dark:text-red-300">
                    {pemError}
                  </div>
                )}

                {/* Identitas Siswa Otomatis dari Input Pelanggaran */}
                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/60 grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                  <div>
                    <span className="block text-[10.5px] text-slate-500 dark:text-slate-400">
                      Nama (Otomatis)
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {pemeriksaanTarget.studentSnapshot.nama}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10.5px] text-slate-500 dark:text-slate-400">
                      Kelas (Otomatis)
                    </span>
                    <span className="font-semibold text-teal-700 dark:text-teal-400">
                      {pemeriksaanTarget.studentSnapshot.kelas || '-'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10.5px] text-slate-500 dark:text-slate-400">
                      Nama Ayah (Otomatis)
                    </span>
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {pemeriksaanTarget.studentSnapshot.ayah || '-'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10.5px] text-slate-500 dark:text-slate-400">
                      Nama Ibu (Otomatis)
                    </span>
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {pemeriksaanTarget.studentSnapshot.ibu || '-'}
                    </span>
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <span className="block text-[10.5px] text-slate-500 dark:text-slate-400">
                      Alamat (Otomatis)
                    </span>
                    <span className="font-medium text-slate-800 dark:text-slate-200 line-clamp-2">
                      {pemeriksaanTarget.studentSnapshot.alamat || '-'}
                    </span>
                  </div>
                </div>

                {/* Nomor Surat, Hari/Tanggal, Tempat, Waktu */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Nomor Surat (Otomatis)
                      </label>
                      <span className="text-[10px] font-semibold text-teal-700 dark:text-teal-400">
                        #{formatSequenceUrut(nextLetterSeq)}
                      </span>
                    </div>
                    <input
                      type="text"
                      value={pemNomorInput}
                      onChange={(e) => {
                        setPemNomorInput(e.target.value);
                        setPemNomorManual(true);
                      }}
                      className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    />
                    <p className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400 mt-1 truncate">
                      {draftRec.nomorSurat}
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Hari / Tanggal
                    </label>
                    <input
                      type="date"
                      value={pemTanggal}
                      onChange={(e) => setPemTanggal(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
                    />
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      {formatHariTanggalLengkap(pemTanggal)}
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Tempat
                    </label>
                    <input
                      type="text"
                      value={pemTempat}
                      onChange={(e) => setPemTempat(e.target.value)}
                      placeholder="MT Tonjongsari"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Waktu
                    </label>
                    <input
                      type="time"
                      value={pemWaktu}
                      onChange={(e) => setPemWaktu(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
                    />
                  </div>
                </div>

                {/* Keterangan BAP + Voice Note Resume Otomatis */}
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Keterangan BAP
                  </label>
                  <VoiceNoteResumeBox
                    context="bap"
                    studentName={pemeriksaanTarget.studentSnapshot.nama}
                    currentText={pemKeterangan}
                    onApplySummary={setPemKeterangan}
                    title="Voice Note BAP & Resume Otomatis"
                  />
                  <textarea
                    rows={4}
                    value={pemKeterangan}
                    onChange={(e) => setPemKeterangan(e.target.value)}
                    placeholder="Tuliskan kronologi, hasil pemeriksaan/pembinaan, pernyataan siswa, atau gunakan Rekam Voice Note untuk meresume otomatis..."
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>

                {/* Checkbox Tampilkan Penandatangan (Guru BP/BK & Wali Kelas; Yang Membuat Keterangan wajib ada) */}
                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/60 flex flex-wrap items-center gap-4 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Tampilkan Penandatangan (ceklis untuk menampilkan):
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-[11px] font-semibold text-teal-800 dark:text-teal-300">
                    Yang Membuat Keterangan (Wajib Ada)
                  </span>
                  <label className="inline-flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={pemShowBpBk}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setPemShowBpBk(checked);
                        if (!checked) setPemTeacherSignatureDataUrl('');
                      }}
                      className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer"
                    />
                    <span>Guru BP/BK</span>
                  </label>
                  <label className="inline-flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={pemShowWaliKelas}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setPemShowWaliKelas(checked);
                        if (!checked) setPemWaliSignatureDataUrl('');
                      }}
                      className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer"
                    />
                    <span>Wali Kelas</span>
                  </label>
                </div>

                {/* Penandatangan: 1. Yang Membuat Keterangan (Wajib Ada), plus Wali Kelas & Guru BP/BK jika diceklis tampil */}
                {(() => {
                  const wkInfo = resolveWaliKelas(pemeriksaanTarget);
                  const visibleSignerCards =
                    1 + (pemShowWaliKelas ? 1 : 0) + (pemShowBpBk ? 1 : 0);
                  return (
                    <div
                      className={`grid grid-cols-1 ${
                        visibleSignerCards === 2
                          ? 'lg:grid-cols-2'
                          : visibleSignerCards === 3
                            ? 'lg:grid-cols-3'
                            : ''
                      } gap-4 items-start`}
                    >
                      <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/60 space-y-2.5">
                        <div>
                          <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                            Yang Membuat Keterangan (Wajib)
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {pemeriksaanTarget.studentSnapshot.nama} (Kelas{' '}
                            {pemeriksaanTarget.studentSnapshot.kelas || '-'})
                          </p>
                        </div>

                        <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={pemMakerConfirmed}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setPemShowMakerConfirmModal(true);
                              } else {
                                setPemMakerConfirmed(false);
                                setPemMakerSignatureDataUrl('');
                              }
                            }}
                            className="mt-0.5 w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer"
                          />
                          <span className="text-xs font-medium text-amber-900 dark:text-amber-200">
                            Klik kotak ini untuk konfirmasi pernyataan sebelum menandatangani BAP.
                          </span>
                        </label>

                        {pemMakerConfirmed ? (
                          <SignaturePadBox
                            label="Tanda Tangan Yang Membuat Keterangan"
                            signerName={pemeriksaanTarget.studentSnapshot.nama}
                            value={pemMakerSignatureDataUrl}
                            onChange={setPemMakerSignatureDataUrl}
                          />
                        ) : (
                          <div className="p-4 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 text-center text-xs text-slate-500 dark:text-slate-400">
                            Kolom tanda tangan tersembunyi. Centang kotak konfirmasi di atas dan pilih{' '}
                            <strong>Ya</strong> untuk menampilkan kolom tanda tangan.
                          </div>
                        )}
                      </div>

                      {pemShowWaliKelas && (
                        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/60 space-y-2.5">
                          <div>
                            <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                              Tanda Tangan Wali Kelas
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {wkInfo.nama}
                            </p>
                          </div>
                          <SignaturePadBox
                            label="Tanda Tangan Digital Wali Kelas"
                            signerName={wkInfo.nama}
                            value={pemWaliSignatureDataUrl}
                            onChange={setPemWaliSignatureDataUrl}
                          />
                        </div>
                      )}

                      {pemShowBpBk && (
                        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/60 space-y-2.5">
                          <div>
                            <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                              Tanda Tangan Guru BP/BK
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {schoolProfile.namaBpBk || currentUser.fullName}
                            </p>
                          </div>
                          <SignaturePadBox
                            label="Tanda Tangan Digital Guru BP/BK"
                            signerName={schoolProfile.namaBpBk || currentUser.fullName}
                            value={pemTeacherSignatureDataUrl}
                            onChange={setPemTeacherSignatureDataUrl}
                          />
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* A4 Printable Preview: BERITA ACARA PEMERIKSAAN (BAP) */}
              <div className="p-8 sm:p-10 bg-white text-black text-[13.5px] leading-relaxed font-serif">
                <KopSekolahHeader profile={schoolProfile} />

                <h3 className="text-center font-bold text-base tracking-wide underline underline-offset-4 mt-5 mb-1">
                  BERITA ACARA PEMERIKSAAN (BAP)
                </h3>
                <p className="text-center text-xs mb-5">Nomor : {draftRec.nomorSurat}</p>

                <p className="mb-4 text-justify">
                  Pada hari ini <strong>{formatHariTanggalLengkap(draftRec.tanggal)}</strong>,
                  bertempat di <strong>{draftRec.tempat}</strong>, pukul{' '}
                  <strong>{draftRec.waktu} WIB</strong>, telah dilakukan pemeriksaan/pembinaan BP/BK
                  terhadap peserta didik berikut:
                </p>

                <table className="w-full mb-5 text-[13.5px]">
                  <tbody>
                    <tr>
                      <td className="py-0.5 w-36 font-semibold">Hari / Tanggal</td>
                      <td className="py-0.5 w-4">:</td>
                      <td className="py-0.5">{formatHariTanggalLengkap(draftRec.tanggal)}</td>
                    </tr>
                    <tr>
                      <td className="py-0.5 font-semibold">Tempat</td>
                      <td className="py-0.5">:</td>
                      <td className="py-0.5">{draftRec.tempat}</td>
                    </tr>
                    <tr>
                      <td className="py-0.5 font-semibold">Waktu</td>
                      <td className="py-0.5">:</td>
                      <td className="py-0.5">{draftRec.waktu} WIB</td>
                    </tr>
                    <tr>
                      <td className="py-0.5 font-semibold">Nama Siswa</td>
                      <td className="py-0.5">:</td>
                      <td className="py-0.5 font-semibold">{draftRec.nama}</td>
                    </tr>
                    <tr>
                      <td className="py-0.5 font-semibold">Kelas</td>
                      <td className="py-0.5">:</td>
                      <td className="py-0.5">{draftRec.kelas}</td>
                    </tr>
                    <tr>
                      <td className="py-0.5 font-semibold">Nama Ayah</td>
                      <td className="py-0.5">:</td>
                      <td className="py-0.5">{draftRec.ayah}</td>
                    </tr>
                    <tr>
                      <td className="py-0.5 font-semibold">Nama Ibu</td>
                      <td className="py-0.5">:</td>
                      <td className="py-0.5">{draftRec.ibu}</td>
                    </tr>
                    <tr>
                      <td className="py-0.5 font-semibold align-top">Alamat</td>
                      <td className="py-0.5 align-top">:</td>
                      <td className="py-0.5">{draftRec.alamat}</td>
                    </tr>
                  </tbody>
                </table>

                <div className="mb-5">
                  <p className="font-semibold mb-1">Keterangan BAP :</p>
                  <p className="text-justify whitespace-pre-line">{draftRec.keterangan}</p>
                </div>

                <p className="mb-8 text-justify">
                  Demikian Berita Acara Pemeriksaan (BAP) ini dibuat dengan sebenar-benarnya untuk
                  dapat dipergunakan sebagaimana mestinya.
                </p>

                {(() => {
                  const previewSlots: Array<{
                    roleLabel: string;
                    nama: string;
                    subLabel?: string;
                    sig?: string;
                    showDate?: boolean;
                  }> = [
                    {
                      roleLabel: 'Yang Membuat Keterangan,',
                      nama: draftRec.nama,
                      subLabel:
                        draftRec.kelas && draftRec.kelas !== '-'
                          ? `Kelas ${draftRec.kelas}`
                          : undefined,
                      sig: draftRec.makerSignatureDataUrl,
                    },
                  ];
                  if (!draftRec.hideWaliKelas) {
                    previewSlots.push({
                      roleLabel: 'Wali Kelas,',
                      nama: draftRec.waliKelasName || '......................',
                      subLabel: draftRec.waliKelasNuptk
                        ? `NUPTK. ${draftRec.waliKelasNuptk}`
                        : undefined,
                      sig: draftRec.waliKelasSignatureDataUrl,
                    });
                  }
                  if (!draftRec.hideBpBk) {
                    previewSlots.push({
                      roleLabel: 'Guru BP/BK,',
                      nama: draftRec.officerName,
                      subLabel: draftRec.officerNuptk
                        ? `NUPTK. ${draftRec.officerNuptk}`
                        : undefined,
                      sig: draftRec.signatureDataUrl,
                      showDate: true,
                    });
                  } else {
                    previewSlots[previewSlots.length - 1].showDate = true;
                  }

                  return (
                    <div
                      className={
                        previewSlots.length === 1
                          ? 'flex justify-end mt-6'
                          : previewSlots.length === 2
                            ? 'grid grid-cols-2 gap-8 mt-6'
                            : 'grid grid-cols-3 gap-6 mt-6'
                      }
                    >
                      {previewSlots.map((slot) => (
                        <div
                          key={slot.roleLabel}
                          className={previewSlots.length === 1 ? 'w-72 text-left' : 'text-left'}
                        >
                          <p className={slot.showDate ? '' : 'invisible select-none'}>
                            {draftRec.tempat}, {formatHariTanggalLengkap(draftRec.tanggal)}
                          </p>
                          <p className="mb-2">{slot.roleLabel}</p>
                          <div className="h-20 flex items-center my-1">
                            {slot.sig && (
                              <img
                                src={slot.sig}
                                alt={`Tanda Tangan ${slot.roleLabel}`}
                                className="max-h-18 max-w-44 object-contain"
                              />
                            )}
                          </div>
                          <p className="font-bold underline">{slot.nama}</p>
                          {slot.subLabel && <p className="text-xs">{slot.subLabel}</p>}
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Notifikasi Konfirmasi Kebenaran Keterangan BAP */}
      {pemShowMakerConfirmModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pelanggaran-bap-maker-confirm-title"
          className="fixed inset-0 z-[60] bg-slate-950/75 flex items-center justify-center p-4 no-print"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
              <span id="pelanggaran-bap-maker-confirm-title" className="text-sm font-semibold">
                Konfirmasi Keterangan BAP
              </span>
              <button
                type="button"
                onClick={() => {
                  setPemMakerConfirmed(false);
                  setPemMakerSignatureDataUrl('');
                  setPemShowMakerConfirmModal(false);
                }}
                className="p-1 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-5">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-100 leading-relaxed">
                Apakah keterangan yang anda berikan sudah benar dan dapat dipertanggungjawabkan?
              </p>
              <div className="flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setPemMakerConfirmed(false);
                    setPemMakerSignatureDataUrl('');
                    setPemShowMakerConfirmModal(false);
                  }}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Tidak
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPemMakerConfirmed(true);
                    setPemShowMakerConfirmModal(false);
                  }}
                  className="px-5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
                >
                  Ya
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
