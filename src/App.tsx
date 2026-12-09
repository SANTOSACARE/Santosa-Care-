import {
  AlertTriangle,
  Archive,
  BarChart3,
  BookOpenCheck,
  Building2,
  CalendarDays,
  ClipboardCheck,
  Clock,
  FileSignature,
  FileSpreadsheet,
  GitBranch,
  GraduationCap,
  Home,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  MessageSquareHeart,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldAlert,
  SlidersHorizontal,
  Sun,
  UserCog,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AdministrasiView } from './components/AdministrasiView.tsx';
import { ArsipSuratView } from './components/ArsipSuratView.tsx';
import { BrandMark } from './components/BrandMark.tsx';
import { CenterNoticeModal } from './components/CenterNoticeModal.tsx';
import { DaftarHadirTamuView } from './components/DaftarHadirTamuView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { DataSiswaView } from './components/DataSiswaView.tsx';
import { DataWaliKelasView } from './components/DataWaliKelasView.tsx';
import { DokumenPerjanjianView } from './components/DokumenPerjanjianView.tsx';
import { InputPelanggaranView } from './components/InputPelanggaranView.tsx';
import { InteractiveBackdrop } from './components/InteractiveBackdrop.tsx';
import { JenisPelanggaranView } from './components/JenisPelanggaranView.tsx';
import { KonsultasiSiswaView } from './components/KonsultasiSiswaView.tsx';
import { LoadingPage } from './components/LoadingPage.tsx';
import { LoginScreen } from './components/LoginScreen.tsx';
import { ManajemenAkunView } from './components/ManajemenAkunView.tsx';
import { ProfilSekolahView } from './components/ProfilSekolahView.tsx';
import { RaportSiswaView } from './components/RaportSiswaView.tsx';
import { ReportView } from './components/ReportView.tsx';
import { RiwayatSiswaView } from './components/RiwayatSiswaView.tsx';
import { SettingAplikasiView } from './components/SettingAplikasiView.tsx';
import type {
  AppBootstrapPayload,
  AppSettings,
  ArchivedLetterRecord,
  ArchivedLetterSource,
  BapArchivePayload,
  ConsultationRecord,
  GuestAttendanceRecord,
  GuestAttendeeRelation,
  HandlingStatus,
  LetterDirection,
  PerjanjianArchivePayload,
  ResignationLetterData,
  SchoolProfile,
  SpRulesConfig,
  StandaloneBapRecord,
  Student,
  SummonsLetter,
  UserAccount,
  UserRole,
  ViolationCategory,
  ViolationRecord,
  ViolationType,
  WaliKelas,
} from './types.ts';
import { apiRequest, apiUrl, setMemoryAuthToken } from './utils/api.ts';
import { showCenterNotice } from './utils/centerNotice.ts';
import { formatLiveHeaderClock } from './utils/dateFormat.ts';
import { getNextLetterSequence } from './utils/letterNumbering.ts';
import { DEFAULT_APP_SETTINGS, resolveThemeCssVars } from './utils/themeConfig.ts';

type MenuTab =
  | 'dashboard'
  | 'siswa'
  | 'walikelas'
  | 'jenis'
  | 'pelanggaran'
  | 'perjanjian'
  | 'administrasi'
  | 'tamu'
  | 'konsultasi'
  | 'riwayat'
  | 'report'
  | 'raport'
  | 'arsip_surat'
  | 'profil'
  | 'akun'
  | 'setting';

interface NavItem {
  id: MenuTab;
  label: string;
  adminOnly?: boolean;
  icon: typeof LayoutDashboard;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const DEFAULT_SP_RULES: SpRulesConfig = {
  Ringan: { sp1: 3, sp2: 3, sp3: 3 },
  Sedang: { sp1: 2, sp2: 2, sp3: 2 },
  Berat: { sp1: 1, sp2: 1, sp3: 1 },
};

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'UTAMA',
    items: [{ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    title: 'DATA',
    items: [
      { id: 'siswa', label: 'Data Siswa', icon: Users },
      { id: 'walikelas', label: 'Data Wali Kelas', icon: GraduationCap },
      { id: 'jenis', label: 'Jenis Pelanggaran', icon: ListChecks },
    ],
  },
  {
    title: 'PENANGANAN',
    items: [
      { id: 'pelanggaran', label: 'Input Pelanggaran', icon: ShieldAlert },
      { id: 'tamu', label: 'Daftar Hadir Tamu', icon: ClipboardCheck },
      { id: 'konsultasi', label: 'Konsultasi Siswa', icon: MessageSquareHeart },
      { id: 'perjanjian', label: 'Dokumen Perjanjian', icon: FileSignature },
      { id: 'administrasi', label: 'Administrasi', icon: FileSpreadsheet },
    ],
  },
  {
    title: 'LAPORAN',
    items: [
      { id: 'riwayat', label: 'Riwayat Siswa', icon: GitBranch },
      { id: 'report', label: 'Report', icon: BarChart3 },
      { id: 'raport', label: 'Raport Siswa', icon: BookOpenCheck },
      { id: 'arsip_surat', label: 'Arsip Surat', icon: Archive },
    ],
  },
  {
    title: 'SYSTEM',
    items: [
      { id: 'profil', label: 'Profil Sekolah', icon: Building2 },
      { id: 'akun', label: 'Manajemen Akun', adminOnly: true, icon: UserCog },
      { id: 'setting', label: 'Setting Aplikasi', adminOnly: true, icon: SlidersHorizontal },
    ],
  },
];

const ALL_NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

const MOBILE_SHORTCUTS: Array<{
  id: MenuTab;
  shortLabel: string;
  fullLabel: string;
  icon: typeof Home;
}> = [
  { id: 'dashboard', shortLabel: 'Home', fullLabel: 'Home (Dashboard)', icon: Home },
  {
    id: 'pelanggaran',
    shortLabel: 'Pelanggaran',
    fullLabel: 'Input Pelanggaran',
    icon: ShieldAlert,
  },
  {
    id: 'konsultasi',
    shortLabel: 'Konsultasi',
    fullLabel: 'Konsultasi Siswa',
    icon: MessageSquareHeart,
  },
  {
    id: 'tamu',
    shortLabel: 'Hadir Tamu',
    fullLabel: 'Daftar Hadir Tamu',
    icon: ClipboardCheck,
  },
  {
    id: 'riwayat',
    shortLabel: 'Riwayat',
    fullLabel: 'Riwayat Siswa',
    icon: GitBranch,
  },
];

export default function App() {
  const [isDark, setIsDark] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [splashDone, setSplashDone] = useState(false);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [activeTab, setActiveTab] = useState<MenuTab>('dashboard');
  const [pelanggaranStatusFilter, setPelanggaranStatusFilter] = useState<'ALL' | HandlingStatus>(
    'ALL',
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      const saved = window.localStorage.getItem('santosa_sidebar_collapsed');
      if (saved === 'true') return true;
      if (saved === 'false') return false;
      return typeof window !== 'undefined' && window.innerWidth < 1024;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem('santosa_sidebar_collapsed', String(sidebarCollapsed));
    } catch {
      // ignore storage errors
    }
  }, [sidebarCollapsed]);
  const [publicSchoolLogo, setPublicSchoolLogo] = useState(() => {
    try {
      return window.localStorage.getItem('santosa_school_logo') || '';
    } catch {
      return '';
    }
  });
  const [publicSchoolName, setPublicSchoolName] = useState(() => {
    try {
      return window.localStorage.getItem('santosa_school_name') || 'MTs Santosa';
    } catch {
      return 'MTs Santosa';
    }
  });

  // Header live time & connectivity state
  const [now, setNow] = useState(() => new Date());
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  // Domain state
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState('');
  const [syncingAll, setSyncingAll] = useState(false);
  const [students, setStudents] = useState<Student[]>([]);
  const [waliKelas, setWaliKelas] = useState<WaliKelas[]>([]);
  const [violationTypes, setViolationTypes] = useState<ViolationType[]>([]);
  const [violations, setViolations] = useState<ViolationRecord[]>([]);
  const [letters, setLetters] = useState<SummonsLetter[]>([]);
  const [letterArchive, setLetterArchive] = useState<ArchivedLetterRecord[]>([]);
  const [bapRecords, setBapRecords] = useState<StandaloneBapRecord[]>([]);
  const [consultations, setConsultations] = useState<ConsultationRecord[]>([]);
  const [guestAttendance, setGuestAttendance] = useState<GuestAttendanceRecord[]>([]);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [schoolProfile, setSchoolProfile] = useState<SchoolProfile>({
    namaMadrasah: 'MTs Santosa',
    kopSekolahDataUrl: '',
    logoDataUrl: '',
    stempelTtdDataUrl: '',
    namaKepala: '',
    nuptkKepala: '',
    namaKesiswaan: '',
    nuptkKesiswaan: '',
    namaBpBk: '',
    nuptkBpBk: '',
  });
  const [appSettings, setAppSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [previewAppSettings, setPreviewAppSettings] = useState<AppSettings | null>(null);
  const [spRules, setSpRules] = useState<SpRulesConfig>(DEFAULT_SP_RULES);

  // Sync Tailwind .dark class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  // Sync dynamic document title with appSettings
  useEffect(() => {
    const base = appSettings.appName || 'SANTOSA CARE+';
    document.title = appSettings.appSubtitle ? `${base} — ${appSettings.appSubtitle}` : base;
  }, [appSettings.appName, appSettings.appSubtitle]);

  // Live clock (updates every second)
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Tampilkan loading page memutar singkat saat aplikasi baru dibuka/dimuat ulang
  useEffect(() => {
    const id = window.setTimeout(() => setSplashDone(true), 900);
    return () => window.clearTimeout(id);
  }, []);

  // Real online/offline detection via browser events + periodic /api/health check
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const checkHealth = async () => {
      try {
        const res = await fetch(apiUrl('/api/health'));
        setIsOnline(res.ok);
      } catch {
        setIsOnline(false);
      }
    };
    const interval = window.setInterval(checkHealth, 30000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.clearInterval(interval);
    };
  }, []);

  const checkAuthStatus = useCallback(async () => {
    try {
      const status = await apiRequest<{
        needsAdminSetup: boolean;
        appSettings?: AppSettings;
        schoolLogoDataUrl?: string;
        schoolName?: string;
      }>('/api/auth/status');
      setNeedsAdminSetup(status.needsAdminSetup);
      if (status.appSettings) {
        setAppSettings(status.appSettings);
      }
      if (status.schoolLogoDataUrl !== undefined) {
        setPublicSchoolLogo(status.schoolLogoDataUrl);
        try {
          window.localStorage.setItem('santosa_school_logo', status.schoolLogoDataUrl);
        } catch {
          // ignore storage quota errors
        }
      }
      if (status.schoolName) {
        setPublicSchoolName(status.schoolName);
        try {
          window.localStorage.setItem('santosa_school_name', status.schoolName);
        } catch {
          // ignore storage quota errors
        }
      }
    } catch {
      setNeedsAdminSetup(false);
    } finally {
      setAuthChecked(true);
    }
  }, []);

  useEffect(() => {
    void checkAuthStatus();
  }, [checkAuthStatus]);

  const loadBootstrap = useCallback(async () => {
    setLoadingData(true);
    setDataError('');
    try {
      const payload = await apiRequest<AppBootstrapPayload>('/api/bootstrap');
      setStudents(payload.students);
      setWaliKelas(payload.waliKelas);
      setViolationTypes(payload.violationTypes);
      setViolations(payload.violations);
      setLetters(payload.letters);
      setLetterArchive(payload.letterArchive || []);
      setBapRecords(payload.bapRecords || []);
      setConsultations(payload.consultations || []);
      setGuestAttendance(payload.guestAttendance || []);
      setSchoolProfile(payload.schoolProfile);
      setPublicSchoolLogo(payload.schoolProfile.logoDataUrl || '');
      setPublicSchoolName(payload.schoolProfile.namaMadrasah || 'MTs Santosa');
      try {
        window.localStorage.setItem('santosa_school_logo', payload.schoolProfile.logoDataUrl || '');
        window.localStorage.setItem(
          'santosa_school_name',
          payload.schoolProfile.namaMadrasah || 'MTs Santosa',
        );
      } catch {
        // ignore storage errors
      }
      if (payload.appSettings) {
        setAppSettings(payload.appSettings);
      }
      if (payload.spRules) {
        setSpRules(payload.spRules);
      }
      if (payload.users) {
        setUsers(payload.users);
      }
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Gagal memuat data aplikasi.');
    } finally {
      setLoadingData(false);
    }
  }, []);

  async function handleAuthenticated(token: string, user: UserAccount) {
    setMemoryAuthToken(token);
    setCurrentUser(user);
    setNeedsAdminSetup(false);
    setActiveTab('dashboard');
    await loadBootstrap();
  }

  function handleLogout() {
    setMemoryAuthToken(null);
    setCurrentUser(null);
    setStudents([]);
    setWaliKelas([]);
    setViolations([]);
    setLetters([]);
    setLetterArchive([]);
    setBapRecords([]);
    setConsultations([]);
    setGuestAttendance([]);
    setUsers([]);
    void checkAuthStatus();
  }

  // API Mutations
  async function syncStudentsDasi(sheetUrl?: string): Promise<number> {
    const res = await apiRequest<{ students: Student[]; count: number }>('/api/students/sync', {
      method: 'POST',
      body: JSON.stringify(sheetUrl ? { sheetUrl } : {}),
    });
    setStudents(res.students);
    return res.count;
  }

  async function syncWaliKelasDasi(sheetUrl?: string): Promise<number> {
    const res = await apiRequest<{ waliKelas: WaliKelas[]; count: number }>('/api/wali-kelas/sync', {
      method: 'POST',
      body: JSON.stringify(sheetUrl ? { sheetUrl } : {}),
    });
    setWaliKelas(res.waliKelas);
    return res.count;
  }

  async function syncAllDasi() {
    setSyncingAll(true);
    setDataError('');
    try {
      const [studentCount, waliCount] = await Promise.all([
        syncStudentsDasi(),
        syncWaliKelasDasi(),
      ]);
      showCenterNotice(
        `Singkron Dasi berhasil: ${studentCount} siswa dan ${waliCount} wali kelas diperbarui.`,
        { title: 'Sinkronisasi Berhasil' },
      );
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Gagal menyinkronkan Dasi.');
    } finally {
      setSyncingAll(false);
    }
  }

  async function addStudent(payload: Omit<Student, 'id'>) {
    const res = await apiRequest<{ student: Student }>('/api/students', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setStudents((prev) => [...prev, res.student]);
  }

  async function deleteStudent(id: string) {
    await apiRequest('/api/students/' + encodeURIComponent(id), { method: 'DELETE' });
    setStudents((prev) => prev.filter((s) => s.id !== id));
  }

  async function bulkDeleteStudents(ids: string[]): Promise<number> {
    const res = await apiRequest<{ deletedCount: number; students: Student[] }>(
      '/api/students/bulk-delete',
      {
        method: 'POST',
        body: JSON.stringify({ ids }),
      },
    );
    setStudents(res.students);
    return res.deletedCount;
  }

  async function addWaliKelas(payload: Omit<WaliKelas, 'id'>) {
    const res = await apiRequest<{ waliKelas: WaliKelas }>('/api/wali-kelas', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setWaliKelas((prev) => [...prev, res.waliKelas]);
  }

  async function updateWaliKelas(id: string, payload: Omit<WaliKelas, 'id'>) {
    const res = await apiRequest<{ waliKelas: WaliKelas }>(
      '/api/wali-kelas/' + encodeURIComponent(id),
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
    );
    setWaliKelas((prev) => prev.map((w) => (w.id === id ? res.waliKelas : w)));
  }

  async function deleteWaliKelas(id: string) {
    await apiRequest('/api/wali-kelas/' + encodeURIComponent(id), { method: 'DELETE' });
    setWaliKelas((prev) => prev.filter((w) => w.id !== id));
  }

  async function bulkDeleteWaliKelas(ids: string[]): Promise<number> {
    const res = await apiRequest<{ deletedCount: number; waliKelas: WaliKelas[] }>(
      '/api/wali-kelas/bulk-delete',
      {
        method: 'POST',
        body: JSON.stringify({ ids }),
      },
    );
    setWaliKelas(res.waliKelas);
    return res.deletedCount;
  }

  async function createViolationType(kategori: ViolationCategory, nama: string) {
    const res = await apiRequest<{ violationType: ViolationType }>('/api/violation-types', {
      method: 'POST',
      body: JSON.stringify({ kategori, nama }),
    });
    setViolationTypes((prev) => [...prev, res.violationType]);
  }

  async function updateViolationType(id: string, kategori: ViolationCategory, nama: string) {
    const res = await apiRequest<{ violationType: ViolationType }>(
      '/api/violation-types/' + encodeURIComponent(id),
      {
        method: 'PUT',
        body: JSON.stringify({ kategori, nama }),
      },
    );
    setViolationTypes((prev) => prev.map((v) => (v.id === id ? res.violationType : v)));
  }

  async function deleteViolationType(id: string) {
    await apiRequest('/api/violation-types/' + encodeURIComponent(id), { method: 'DELETE' });
    setViolationTypes((prev) => prev.filter((v) => v.id !== id));
  }

  async function bulkDeleteViolationTypes(ids: string[]): Promise<number> {
    const res = await apiRequest<{ deletedCount: number; violationTypes: ViolationType[] }>(
      '/api/violation-types/bulk-delete',
      {
        method: 'POST',
        body: JSON.stringify({ ids }),
      },
    );
    setViolationTypes(res.violationTypes);
    return res.deletedCount;
  }

  async function createViolation(payload: {
    studentId: string;
    tanggal: string;
    jam: string;
    kategori: ViolationCategory;
    jenisPelanggaranId: string;
    keterangan: string;
    fotoDataUrl?: string;
    status: HandlingStatus;
  }) {
    const res = await apiRequest<{ violation: ViolationRecord }>('/api/violations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setViolations((prev) => [res.violation, ...prev]);
  }

  async function updateViolation(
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
  ) {
    const res = await apiRequest<{ violation: ViolationRecord }>(
      '/api/violations/' + encodeURIComponent(id),
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
    );
    setViolations((prev) => prev.map((v) => (v.id === id ? res.violation : v)));
  }

  async function deleteViolation(id: string) {
    await apiRequest('/api/violations/' + encodeURIComponent(id), { method: 'DELETE' });
    setViolations((prev) => prev.filter((v) => v.id !== id));
  }

  async function createLetter(payload: {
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
  }) {
    const res = await apiRequest<{
      letter: SummonsLetter;
      archivedLetter?: ArchivedLetterRecord;
      lastLetterNumber?: number;
    }>('/api/letters', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setLetters((prev) => [res.letter, ...prev]);
    if (res.archivedLetter) {
      const createdArchive = res.archivedLetter;
      setLetterArchive((prev) => [createdArchive, ...prev]);
    }
    if (typeof res.lastLetterNumber === 'number') {
      setAppSettings((prev) => ({ ...prev, lastLetterNumber: res.lastLetterNumber }));
    }
    return res.letter;
  }

  async function deleteLetter(id: string) {
    await apiRequest('/api/letters/' + encodeURIComponent(id), { method: 'DELETE' });
    setLetters((prev) => prev.filter((l) => l.id !== id));
    setLetterArchive((prev) =>
      prev.filter((a) => !(a.sourceType === 'pemanggilan' && a.sourceRefId === id)),
    );
  }

  async function archiveLetter(payload: {
    sequenceNumber: number;
    rawNomorUrut: string;
    nomorSurat: string;
    tanggal: string;
    waktu: string;
    nama: string;
    kelas?: string;
    studentId?: string;
    statusSurat: LetterDirection;
    perihal: string;
    sourceType: ArchivedLetterSource;
    sourceRefId?: string;
    keterangan?: string;
    perjanjianData?: PerjanjianArchivePayload;
    resignationData?: ResignationLetterData;
    bapData?: BapArchivePayload;
    attachmentPdfDataUrl?: string;
  }): Promise<ArchivedLetterRecord> {
    const res = await apiRequest<{
      archivedLetter: ArchivedLetterRecord;
      lastLetterNumber?: number;
    }>('/api/letter-archive', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setLetterArchive((prev) => {
      const idx = prev.findIndex((a) => a.id === res.archivedLetter.id);
      if (idx !== -1) {
        const next = [...prev];
        next[idx] = res.archivedLetter;
        return next;
      }
      return [res.archivedLetter, ...prev];
    });
    if (typeof res.lastLetterNumber === 'number') {
      setAppSettings((prev) => ({ ...prev, lastLetterNumber: res.lastLetterNumber }));
    }
    return res.archivedLetter;
  }

  async function updateLetterNumbering(payload: {
    nextLetterNumber: number;
    defaultNomorPrefix: string;
    defaultKotaTitimangsa?: string;
  }) {
    const res = await apiRequest<{ appSettings: AppSettings }>('/api/letter-archive/numbering', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    setAppSettings(res.appSettings);
  }

  async function deleteArchivedLetter(id: string) {
    const target = letterArchive.find((a) => a.id === id);
    const res = await apiRequest<{ ok: boolean; lastLetterNumber?: number }>(
      '/api/letter-archive/' + encodeURIComponent(id),
      { method: 'DELETE' },
    );
    setLetterArchive((prev) => prev.filter((a) => a.id !== id));
    if (target?.sourceType === 'pemanggilan' && target.sourceRefId) {
      setLetters((prev) => prev.filter((l) => l.id !== target.sourceRefId));
    }
    if (target?.sourceType === 'bap' && target.sourceRefId) {
      setBapRecords((prev) => prev.filter((b) => b.id !== target.sourceRefId));
    }
    if (target?.sourceType === 'konsultasi' && target.sourceRefId) {
      setConsultations((prev) => prev.filter((c) => c.id !== target.sourceRefId));
    }
    if (typeof res.lastLetterNumber === 'number') {
      setAppSettings((prev) => ({ ...prev, lastLetterNumber: res.lastLetterNumber }));
    }
  }

  async function bulkDeleteArchivedLetters(ids: string[]): Promise<number> {
    const res = await apiRequest<{
      deletedCount: number;
      lastLetterNumber?: number;
      letterArchive: ArchivedLetterRecord[];
      letters: SummonsLetter[];
      bapRecords: StandaloneBapRecord[];
      consultations: ConsultationRecord[];
    }>('/api/letter-archive/bulk-delete', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    });
    setLetterArchive(res.letterArchive);
    setLetters(res.letters);
    setBapRecords(res.bapRecords);
    setConsultations(res.consultations || []);
    if (typeof res.lastLetterNumber === 'number') {
      setAppSettings((prev) => ({ ...prev, lastLetterNumber: res.lastLetterNumber }));
    }
    return res.deletedCount;
  }

  async function createBapRecord(payload: {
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
  }): Promise<StandaloneBapRecord> {
    const res = await apiRequest<{
      bapRecord: StandaloneBapRecord;
      archivedLetter?: ArchivedLetterRecord;
      lastLetterNumber?: number;
    }>('/api/bap-records', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setBapRecords((prev) => [res.bapRecord, ...prev]);
    if (res.archivedLetter) {
      const arc = res.archivedLetter;
      setLetterArchive((prev) => [arc, ...prev]);
    }
    if (typeof res.lastLetterNumber === 'number') {
      setAppSettings((prev) => ({ ...prev, lastLetterNumber: res.lastLetterNumber }));
    }
    return res.bapRecord;
  }

  async function createConsultation(payload: {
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
  }): Promise<ConsultationRecord> {
    const res = await apiRequest<{
      consultation: ConsultationRecord;
      archivedLetter?: ArchivedLetterRecord;
      lastLetterNumber?: number;
    }>('/api/consultations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setConsultations((prev) => [res.consultation, ...prev]);
    if (res.archivedLetter) {
      const arc = res.archivedLetter;
      setLetterArchive((prev) => [arc, ...prev]);
    }
    if (typeof res.lastLetterNumber === 'number') {
      setAppSettings((prev) => ({ ...prev, lastLetterNumber: res.lastLetterNumber }));
    }
    return res.consultation;
  }

  async function deleteConsultation(id: string) {
    const res = await apiRequest<{ ok: boolean; lastLetterNumber?: number }>(
      '/api/consultations/' + encodeURIComponent(id),
      { method: 'DELETE' },
    );
    setConsultations((prev) => prev.filter((c) => c.id !== id));
    setLetterArchive((prev) =>
      prev.filter((a) => !(a.sourceType === 'konsultasi' && a.sourceRefId === id)),
    );
    if (typeof res.lastLetterNumber === 'number') {
      setAppSettings((prev) => ({ ...prev, lastLetterNumber: res.lastLetterNumber }));
    }
  }

  async function createGuestAttendance(payload: {
    tanggal: string;
    waktu: string;
    sourceType: 'siswa' | 'selain_siswa';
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
  }) {
    const res = await apiRequest<{ record: GuestAttendanceRecord }>('/api/guest-attendance', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setGuestAttendance((prev) => [res.record, ...prev]);
  }

  async function deleteGuestAttendance(id: string) {
    await apiRequest('/api/guest-attendance/' + encodeURIComponent(id), { method: 'DELETE' });
    setGuestAttendance((prev) => prev.filter((g) => g.id !== id));
  }

  async function saveSchoolProfile(profile: SchoolProfile) {
    const res = await apiRequest<{ schoolProfile: SchoolProfile }>('/api/school-profile', {
      method: 'PUT',
      body: JSON.stringify(profile),
    });
    setSchoolProfile(res.schoolProfile);
    setPublicSchoolLogo(res.schoolProfile.logoDataUrl || '');
    setPublicSchoolName(res.schoolProfile.namaMadrasah || 'MTs Santosa');
    try {
      window.localStorage.setItem('santosa_school_logo', res.schoolProfile.logoDataUrl || '');
      window.localStorage.setItem(
        'santosa_school_name',
        res.schoolProfile.namaMadrasah || 'MTs Santosa',
      );
    } catch {
      // ignore storage errors
    }
  }

  async function saveAppSettings(nextSettings: AppSettings) {
    const res = await apiRequest<{ appSettings: AppSettings }>('/api/app-settings', {
      method: 'PUT',
      body: JSON.stringify(nextSettings),
    });
    setAppSettings(res.appSettings);
  }

  async function saveSpRules(nextRules: SpRulesConfig) {
    const res = await apiRequest<{ spRules: SpRulesConfig }>('/api/sp-rules', {
      method: 'PUT',
      body: JSON.stringify(nextRules),
    });
    setSpRules(res.spRules);
  }

  async function createUser(payload: {
    username: string;
    fullName: string;
    password: string;
    role: UserRole;
    assignedClass: string;
    nuptk: string;
  }) {
    const res = await apiRequest<{ user: UserAccount }>('/api/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setUsers((prev) => [...prev, res.user]);
  }

  async function updateUser(
    id: string,
    payload: {
      fullName?: string;
      password?: string;
      role?: UserRole;
      assignedClass?: string;
      nuptk?: string;
      active?: boolean;
    },
  ) {
    const res = await apiRequest<{ user: UserAccount }>(
      '/api/users/' + encodeURIComponent(id),
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
    );
    setUsers((prev) => prev.map((u) => (u.id === id ? res.user : u)));
  }

  async function deleteUser(id: string) {
    await apiRequest('/api/users/' + encodeURIComponent(id), { method: 'DELETE' });
    setUsers((prev) => prev.filter((u) => u.id !== id));
  }

  const effectiveSettings = previewAppSettings || appSettings;
  const themeStyle = resolveThemeCssVars(effectiveSettings, isDark);
  const nextLetterSeq = getNextLetterSequence(
    letterArchive,
    appSettings.lastLetterNumber || 0,
    letters,
  );
  const displayAppName = effectiveSettings.appName || 'SANTOSA CARE+';
  const displaySidebarTagline = effectiveSettings.sidebarTagline || 'Administrasi BP/BK';
  const loadingSchoolName = schoolProfile.namaMadrasah || publicSchoolName || displayAppName;

  if (!authChecked || !splashDone) {
    return (
      <LoadingPage
        appName={displayAppName}
        schoolName={loadingSchoolName}
        logoDataUrl={effectiveSettings.appLogoDataUrl}
        statusText="Memuat sistem..."
        themeStyle={themeStyle}
        interactiveTheme={effectiveSettings.interactiveTheme}
        isDark={isDark}
        fullScreen
      />
    );
  }

  if (!currentUser) {
    return (
      <LoginScreen
        needsAdminSetup={needsAdminSetup}
        isDark={isDark}
        appSettings={effectiveSettings}
        schoolName={publicSchoolName}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const isAdmin = currentUser.role === 'admin';
  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.adminOnly || isAdmin),
  })).filter((group) => group.items.length > 0);
  const { dateText, dateShortText, timeText, timeShortText } = formatLiveHeaderClock(now);
  const activeTitle = ALL_NAV_ITEMS.find((n) => n.id === activeTab)?.label || 'Dashboard';

  function selectTab(tab: MenuTab, options?: { statusFilter?: 'ALL' | HandlingStatus }) {
    if (tab === 'pelanggaran') {
      setPelanggaranStatusFilter(options?.statusFilter || 'ALL');
    }
    setActiveTab(tab);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <div
      style={themeStyle}
      className="relative min-h-screen text-slate-900 dark:text-slate-100 flex transition-colors duration-200 motif-religi"
    >
      <InteractiveBackdrop theme={effectiveSettings.interactiveTheme} isDark={isDark} />

      {/* Desktop & Tablet Left Sidebar */}
      <aside
        className={`hidden md:flex ${
          sidebarCollapsed ? 'md:w-16' : 'md:w-64'
        } md:flex-col md:fixed md:inset-y-0 z-20 border-r border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs motif-religi transition-all duration-200 no-print`}
      >
        <div
          className={`h-16 flex items-center border-b border-slate-200 dark:border-slate-800 ${
            sidebarCollapsed ? 'px-2 justify-center' : 'px-4 gap-2.5'
          }`}
        >
          <div className="rounded-lg bg-white p-1 border border-slate-200/80 dark:border-slate-700 shrink-0 shadow-2xs">
            <BrandMark
              className="w-8 h-6"
              logoDataUrl={appSettings.appLogoDataUrl}
              appName={displayAppName}
            />
          </div>
          {!sidebarCollapsed && (
            <div className="min-w-0">
              <span className="block font-display text-sm font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
                {displayAppName}
              </span>
              <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {displaySidebarTagline}
              </span>
            </div>
          )}
        </div>

        <nav className={`flex-1 py-3 space-y-3 overflow-y-auto ${sidebarCollapsed ? 'px-2' : 'px-3'}`}>
          {visibleGroups.map((group, gIdx) => (
            <div key={group.title} className="space-y-1">
              {sidebarCollapsed ? (
                gIdx > 0 && (
                  <div
                    aria-hidden="true"
                    className="mx-2 my-2 border-t border-slate-200/80 dark:border-slate-800"
                  />
                )
              ) : (
                <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {group.title}
                </p>
              )}
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectTab(item.id)}
                    title={item.label}
                    aria-label={item.label}
                    className={`flex items-center rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      sidebarCollapsed ? 'w-10 h-10 mx-auto justify-center' : 'w-full gap-3 px-3 py-2'
                    } ${
                      active
                        ? 'bg-app-accent text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className={`${sidebarCollapsed ? 'w-[18px] h-[18px]' : 'w-4 h-4'} shrink-0`} />
                    {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className={`border-t border-slate-200 dark:border-slate-800 ${sidebarCollapsed ? 'p-2.5' : 'p-4 space-y-3'}`}>
          {!sidebarCollapsed && (
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                {currentUser.fullName}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                @{currentUser.username} · {isAdmin ? 'Admin' : currentUser.assignedClass ? `Wali ${currentUser.assignedClass}` : 'Guru BP/BK'}
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            title="Keluar"
            aria-label="Keluar"
            className={`flex items-center justify-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer ${
              sidebarCollapsed ? 'w-10 h-10 mx-auto' : 'w-full px-3 py-2'
            }`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span>Keluar</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col z-10">
            <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="rounded-lg bg-white p-1 border border-slate-200/80 dark:border-slate-700 shrink-0">
                  <BrandMark
                    className="w-8 h-6"
                    logoDataUrl={appSettings.appLogoDataUrl}
                    appName={displayAppName}
                  />
                </div>
                <span className="font-display text-sm font-extrabold truncate">{displayAppName}</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Tutup menu"
                className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-3 space-y-4 overflow-y-auto">
              {visibleGroups.map((group) => (
                <div key={group.title} className="space-y-1">
                  <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    {group.title}
                  </p>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => selectTab(item.id)}
                        className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-app-accent text-white'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </nav>
            <div className="p-4 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div
        className={`relative z-10 flex-1 ${
          sidebarCollapsed ? 'md:pl-16' : 'md:pl-64'
        } flex flex-col min-w-0 pb-16 lg:pb-0 print:pb-0 transition-all duration-200`}
      >
        {/* Top Header */}
        <header className="h-16 sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm motif-religi px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 no-print">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu"
              className="md:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={sidebarCollapsed ? 'Tampilkan menu penuh' : 'Minimize menu (ikon saja)'}
              title={sidebarCollapsed ? 'Tampilkan menu penuh' : 'Minimize menu (ikon saja)'}
              className="hidden md:inline-flex p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                {activeTitle}
              </h1>
            </div>
          </div>

          {/* Right Header Controls: Date Icon + Time Icon + WiFi Icon + Sun/Moon Theme Icon */}
          <div className="flex items-center gap-2 sm:gap-4 shrink-0">
            <div className="flex items-center gap-2 sm:gap-3 px-2.5 py-1.5 rounded-lg border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/90 dark:bg-slate-800/80 tabular-nums">
              {/* Date Icon & Tanggal */}
              <div
                className="inline-flex items-center gap-1 text-[11px] sm:text-xs text-slate-700 dark:text-slate-200 whitespace-nowrap"
                title={dateText}
              >
                <CalendarDays className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-app-accent shrink-0" />
                <span className="sm:hidden font-medium">{dateShortText}</span>
                <span className="hidden sm:inline font-medium">{dateText}</span>
              </div>

              <span aria-hidden="true" className="h-3.5 w-px bg-slate-300 dark:bg-slate-600" />

              {/* Time Icon & Jam */}
              <div
                className="inline-flex items-center gap-1 text-[11px] sm:text-xs text-slate-700 dark:text-slate-200 whitespace-nowrap"
                title={`Pukul ${timeText}`}
              >
                <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-app-accent shrink-0" />
                <span className="sm:hidden font-mono font-semibold">{timeShortText}</span>
                <span className="hidden sm:inline font-mono font-semibold">{timeText}</span>
              </div>

              <span aria-hidden="true" className="h-3.5 w-px bg-slate-300 dark:bg-slate-600" />

              {/* Online WiFi Icon */}
              <div
                className={`inline-flex items-center gap-1 text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 ${
                  isOnline
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
                title={isOnline ? 'Online · Terhubung ke server' : 'Offline · Koneksi terputus'}
              >
                {isOnline ? <Wifi className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <WifiOff className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
                <span className="hidden md:inline">{isOnline ? 'Online' : 'Offline'}</span>
              </div>
            </div>

            {/* Sun & Moon Toggle (Mode Terang & Redup) */}
            <button
              type="button"
              onClick={() => setIsDark((d) => !d)}
              aria-label={isDark ? 'Mode Terang' : 'Mode Redup'}
              title={isDark ? 'Pindah ke Mode Terang' : 'Pindah ke Mode Redup'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isDark ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-600" />
              )}
              <span className="hidden sm:inline">{isDark ? 'Terang' : 'Redup'}</span>
            </button>
          </div>
        </header>

        {/* Viewport Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {dataError && (
            <div className="mb-5 p-3.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 flex items-center gap-2.5 text-xs font-medium text-red-700 dark:text-red-300 no-print">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{dataError}</span>
            </div>
          )}

          {loadingData ? (
            <LoadingPage
              appName={displayAppName}
              schoolName={loadingSchoolName}
              logoDataUrl={effectiveSettings.appLogoDataUrl}
              statusText={`Memuat data ${displayAppName}...`}
              interactiveTheme={effectiveSettings.interactiveTheme}
              isDark={isDark}
              fullScreen={false}
            />
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView
                  students={students}
                  violations={violations}
                  isAdmin={isAdmin}
                  syncingAll={syncingAll}
                  onSyncAllDasi={syncAllDasi}
                  onNavigate={(tab, options) => selectTab(tab as MenuTab, options)}
                />
              )}

              {activeTab === 'siswa' && (
                <DataSiswaView
                  students={students}
                  isAdmin={isAdmin}
                  onSyncDasi={syncStudentsDasi}
                  onAddStudent={addStudent}
                  onDeleteStudent={deleteStudent}
                  onBulkDeleteStudents={bulkDeleteStudents}
                />
              )}

              {activeTab === 'walikelas' && (
                <DataWaliKelasView
                  waliKelas={waliKelas}
                  isAdmin={isAdmin}
                  onSyncDasi={syncWaliKelasDasi}
                  onAddWaliKelas={addWaliKelas}
                  onUpdateWaliKelas={updateWaliKelas}
                  onDeleteWaliKelas={deleteWaliKelas}
                  onBulkDeleteWaliKelas={bulkDeleteWaliKelas}
                />
              )}

              {activeTab === 'jenis' && (
                <JenisPelanggaranView
                  violationTypes={violationTypes}
                  isAdmin={isAdmin}
                  onCreateType={createViolationType}
                  onUpdateType={updateViolationType}
                  onDeleteType={deleteViolationType}
                  onBulkDeleteTypes={bulkDeleteViolationTypes}
                />
              )}

              {activeTab === 'pelanggaran' && (
                <InputPelanggaranView
                  students={students}
                  waliKelas={waliKelas}
                  violationTypes={violationTypes}
                  violations={violations}
                  bapRecords={bapRecords}
                  schoolProfile={schoolProfile}
                  appSettings={appSettings}
                  letterArchive={letterArchive}
                  nextLetterSeq={nextLetterSeq}
                  currentUser={currentUser}
                  initialStatusFilter={pelanggaranStatusFilter}
                  onCreateViolation={createViolation}
                  onUpdateViolation={updateViolation}
                  onDeleteViolation={deleteViolation}
                  onArchiveBap={archiveLetter}
                  onCreateBapRecord={createBapRecord}
                />
              )}

              {activeTab === 'perjanjian' && (
                <DokumenPerjanjianView
                  students={students}
                  waliKelas={waliKelas}
                  violations={violations}
                  schoolProfile={schoolProfile}
                  appSettings={appSettings}
                  spRules={spRules}
                  letterArchive={letterArchive}
                  nextLetterSeq={nextLetterSeq}
                  onSaveSpRules={saveSpRules}
                  onArchiveLetter={archiveLetter}
                  onUpdateViolationStatus={updateViolation}
                />
              )}

              {activeTab === 'administrasi' && (
                <AdministrasiView
                  students={students}
                  waliKelas={waliKelas}
                  letters={letters}
                  letterArchive={letterArchive}
                  nextLetterSeq={nextLetterSeq}
                  schoolProfile={schoolProfile}
                  appSettings={appSettings}
                  onCreateLetter={createLetter}
                  onDeleteLetter={deleteLetter}
                  onArchiveResignation={archiveLetter}
                  onDeleteArchivedLetter={deleteArchivedLetter}
                />
              )}

              {activeTab === 'tamu' && (
                <DaftarHadirTamuView
                  students={students}
                  records={guestAttendance}
                  schoolProfile={schoolProfile}
                  appSettings={appSettings}
                  onCreateRecord={createGuestAttendance}
                  onDeleteRecord={deleteGuestAttendance}
                />
              )}

              {activeTab === 'konsultasi' && (
                <KonsultasiSiswaView
                  students={students}
                  waliKelas={waliKelas}
                  records={consultations}
                  schoolProfile={schoolProfile}
                  appSettings={appSettings}
                  nextLetterSeq={nextLetterSeq}
                  currentUser={currentUser}
                  onCreateRecord={createConsultation}
                  onDeleteRecord={deleteConsultation}
                />
              )}

              {activeTab === 'riwayat' && (
                <RiwayatSiswaView
                  students={students}
                  waliKelas={waliKelas}
                  violations={violations}
                  letters={letters}
                  letterArchive={letterArchive}
                  bapRecords={bapRecords}
                  consultations={consultations}
                  guestAttendance={guestAttendance}
                />
              )}

              {activeTab === 'report' && (
                <ReportView
                  violations={violations}
                  schoolProfile={schoolProfile}
                  appSettings={appSettings}
                />
              )}

              {activeTab === 'raport' && (
                <RaportSiswaView
                  students={students}
                  violations={violations}
                  schoolProfile={schoolProfile}
                  appSettings={appSettings}
                />
              )}

              {activeTab === 'arsip_surat' && (
                <ArsipSuratView
                  letterArchive={letterArchive}
                  nextLetterSeq={nextLetterSeq}
                  schoolProfile={schoolProfile}
                  appSettings={appSettings}
                  onUpdateNumbering={updateLetterNumbering}
                  onCreateManualArchive={archiveLetter}
                  onDeleteArchivedLetter={deleteArchivedLetter}
                  onBulkDeleteArchivedLetters={bulkDeleteArchivedLetters}
                />
              )}

              {activeTab === 'profil' && (
                <ProfilSekolahView
                  profile={schoolProfile}
                  isAdmin={isAdmin}
                  onSaveProfile={saveSchoolProfile}
                />
              )}

              {activeTab === 'akun' && isAdmin && (
                <ManajemenAkunView
                  users={users}
                  waliKelas={waliKelas}
                  currentUserId={currentUser.id}
                  onCreateUser={createUser}
                  onUpdateUser={updateUser}
                  onDeleteUser={deleteUser}
                />
              )}

              {activeTab === 'setting' && isAdmin && (
                <SettingAplikasiView
                  settings={appSettings}
                  isDark={isDark}
                  isAdmin={isAdmin}
                  onSaveSettings={saveAppSettings}
                  onPreviewSettings={setPreviewAppSettings}
                />
              )}
            </>
          )}
        </main>

        {(appSettings.footerText || appSettings.copyrightText) && (
          <footer className="px-4 sm:px-6 lg:px-8 pb-4 text-center text-xs text-slate-500 dark:text-slate-400 space-y-0.5 no-print">
            {appSettings.footerText && <p>{appSettings.footerText}</p>}
            {appSettings.copyrightText && <p>{appSettings.copyrightText}</p>}
          </footer>
        )}
      </div>

      {/* Mobile & Tablet Bottom Shortcut Navigation */}
      <nav
        aria-label="Menu pintasan cepat"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md no-print pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-16 max-w-2xl mx-auto">
          {MOBILE_SHORTCUTS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                title={item.fullLabel}
                aria-label={item.fullLabel}
                aria-current={active ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-1 px-0.5 min-w-0 transition-colors cursor-pointer ${
                  active
                    ? 'text-app-accent font-semibold'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 inset-x-3 h-0.5 rounded-b-full bg-app-accent"
                  />
                )}
                <Icon className="w-4 h-4 shrink-0" />
                <span className="text-[10px] leading-tight truncate w-full text-center">
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
      <CenterNoticeModal />
    </div>
  );
}
