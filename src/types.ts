export type UserRole = 'admin' | 'wali_kelas' | 'bpbk';

export interface UserAccount {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  assignedClass: string;
  nuptk: string;
  active: boolean;
  createdAt: string;
}

export interface Student {
  id: string;
  nama: string;
  jenisKelamin: string;
  paralel: string;
  nisn: string;
  tempatLahir: string;
  tanggalLahir: string;
  ttl: string;
  ayahKandung: string;
  ibuKandung: string;
  alamatKp: string;
}

export interface WaliKelas {
  id: string;
  kelas: string;
  namaGuru: string;
  nuptk: string;
}

export type ViolationCategory = 'Ringan' | 'Sedang' | 'Berat';

export interface ViolationType {
  id: string;
  kategori: ViolationCategory;
  nama: string;
}

export type HandlingStatus = 'Belum Ditangani' | 'Proses Penanganan' | 'Selesai Ditangani';

export interface ViolationHistoryEntry {
  status: HandlingStatus;
  timestamp: string;
  note: string;
  actor: string;
}

export interface ViolationRecord {
  id: string;
  studentId: string;
  studentSnapshot: {
    nama: string;
    kelas: string;
    jenisKelamin: string;
    ttl: string;
    ayah: string;
    ibu: string;
    alamat: string;
  };
  tanggal: string; // YYYY-MM-DD
  jam: string; // HH:mm
  kategori: ViolationCategory;
  jenisPelanggaranId: string;
  jenisPelanggaran: string;
  keterangan: string;
  fotoDataUrl?: string;
  bapSignatureDataUrl?: string;
  status: HandlingStatus;
  handledByUserId: string;
  handledByName: string;
  createdAt: string;
  updatedAt: string;
  historyLog: ViolationHistoryEntry[];
}

export interface SummonsLetter {
  id: string;
  studentId: string;
  studentName: string;
  studentClass: string;
  waliKelasName: string;
  waliKelasNuptk: string;
  judulSurat: string;
  nomorSurat: string;
  titimangsaSurat: string;
  waktuPemanggilan: string; // YYYY-MM-DD (formatted in letter as dddd, dd/mm/yyyy)
  pukul: string;
  tempat: string;
  jenisPermasalahanMode: 'otomatis' | 'custom';
  jenisPermasalahan: string;
  createdByName: string;
  createdAt: string;
}

export interface SchoolProfile {
  namaMadrasah: string;
  kopSekolahDataUrl: string;
  logoDataUrl: string;
  stempelTtdDataUrl: string;
  namaKepala: string;
  nuptkKepala: string;
  namaKesiswaan: string;
  nuptkKesiswaan: string;
  namaBpBk: string;
  nuptkBpBk: string;
}

export type GuestSourceType = 'siswa' | 'selain_siswa';
export type GuestAttendeeRelation = 'Ayah' | 'Ibu' | 'Wali';

export interface GuestAttendanceRecord {
  id: string;
  tanggal: string; // YYYY-MM-DD
  waktu: string; // HH:mm
  sourceType: 'siswa' | 'selain_siswa' | 'manual';
  studentId?: string;
  nama: string;
  pekerjaan: string;
  kelas: string;
  tujuan: string; // Keperluan
  tindakLanjut?: string; // Khusus Siswa
  ayah?: string; // Otomatis dari data siswa (Selain Siswa)
  ibu?: string; // Otomatis dari data siswa (Selain Siswa)
  yangHadir?: GuestAttendeeRelation; // Ayah | Ibu | Wali
  namaWali?: string; // Diisi jika yangHadir === 'Wali'
  namaYangHadir?: string; // Nama ayah/ibu/wali yang hadir
  signatureDataUrl: string;
  recordedByName: string;
  createdAt: string;
}

export type AccentThemeKey = 'teal' | 'blue' | 'emerald' | 'indigo' | 'amber' | 'rose';
export type WallpaperPresetKey =
  | 'default'
  | 'slate-mist'
  | 'teal-tint'
  | 'ocean-soft'
  | 'emerald-soft'
  | 'warm-stone'
  | 'custom';

export type InteractiveThemeKey =
  | 'klasik'
  | 'aurora-nusantara'
  | 'samudra-berombak'
  | 'taman-zamrud'
  | 'senja-hangat'
  | 'galaksi-indigo';

export interface AppSettings {
  appName: string;
  appSubtitle: string;
  sidebarTagline: string;
  appLogoDataUrl: string;
  accentColor: AccentThemeKey;
  wallpaperPreset: WallpaperPresetKey;
  interactiveTheme?: InteractiveThemeKey;
  customWallpaperColor: string;
  customDarkWallpaperColor: string;
  defaultKotaTitimangsa: string;
  defaultNomorPrefix: string;
  lastLetterNumber?: number;
  footerText: string;
  copyrightText: string;
}

export interface SpLevelThreshold {
  sp1: number;
  sp2: number;
  sp3: number;
}

export type SpRulesConfig = Record<ViolationCategory, SpLevelThreshold>;

export type LetterDirection = 'Masuk' | 'Keluar';

export type ArchivedLetterSource =
  | 'pemanggilan'
  | 'perjanjian'
  | 'pengunduran_diri'
  | 'bap'
  | 'konsultasi'
  | 'manual';

export interface PerjanjianSignaturesPayload {
  ttdOrangTua?: string;
  ttdSiswa?: string;
  ttdBpBk?: string;
  ttdWaliKelas?: string;
  ttdWakamadKesiswaan?: string;
  ttdKepalaSekolah?: string;
}

export interface PerjanjianArchivePayload {
  studentName: string;
  studentClass: string;
  nisn: string;
  ayahName: string;
  ibuName: string;
  parentSignerName?: string;
  address: string;
  noHp?: string;
  waliKelasName: string;
  waliKelasNuptk?: string;
  category: ViolationCategory;
  spLevel: 'SP 1' | 'SP 2' | 'SP 3';
  violationCount: number;
  violations: ViolationRecord[];
  noSuratFormatted: string;
  titimangsa: string;
  useEmaterai?: boolean;
  emateraiUrl?: string;
  emateraiImageDataUrl?: string;
  signatures: PerjanjianSignaturesPayload;
}

export interface ResignationLetterData {
  studentId: string;
  studentName: string;
  studentClass: string;
  nisn: string;
  ttl: string;
  address: string;
  ayahName: string;
  ibuName: string;
  waliKelasName: string;
  waliKelasNuptk: string;
  parentRelation: 'Ayah' | 'Ibu' | 'Wali';
  parentSignerName: string;
  nomorSurat: string;
  effectiveDate: string; // YYYY-MM-DD
  reason: string;
  titimangsaDate: string; // YYYY-MM-DD
  titimangsaFormatted: string;
  kepalaTtdMode: 'auto' | 'manual';
  signatures: {
    ttdSiswa?: string;
    ttdOrangTua?: string;
    ttdWaliKelas?: string;
    ttdBpBk?: string;
    ttdKepalaSekolah?: string;
  };
}

export interface StandaloneBapRecord {
  id: string;
  violationId?: string;
  sequenceNumber: number;
  rawNomorUrut: string;
  nomorSurat: string;
  tanggal: string; // YYYY-MM-DD
  tempat: string;
  waktu: string; // HH:mm
  studentId: string;
  nama: string;
  kelas: string;
  ayah: string;
  ibu: string;
  alamat: string;
  keterangan: string;
  makerConfirmed?: boolean;
  makerSignatureDataUrl?: string;
  signatureDataUrl?: string;
  officerName: string;
  officerNuptk?: string;
  waliKelasName?: string;
  waliKelasNuptk?: string;
  waliKelasSignatureDataUrl?: string;
  hideBpBk?: boolean;
  hideWaliKelas?: boolean;
  createdByName: string;
  createdAt: string;
}

export interface BapArchivePayload {
  record?: ViolationRecord;
  handlingTeacher?: {
    nama: string;
    nuptk: string;
  };
  signatureDataUrl?: string;
  waliKelasTeacher?: {
    nama: string;
    nuptk: string;
  };
  waliKelasSignatureDataUrl?: string;
  hideBpBk?: boolean;
  hideWaliKelas?: boolean;
  nomorSurat?: string;
  standalone?: StandaloneBapRecord;
}

export interface ConsultationRecord {
  id: string;
  sequenceNumber: number;
  rawNomorUrut: string;
  nomorSurat: string;
  tanggal: string; // YYYY-MM-DD
  tempat: string;
  waktu: string; // HH:mm
  studentId: string;
  nama: string;
  kelas: string;
  ayah: string;
  ibu: string;
  alamat: string;
  keterangan: string;
  makerConfirmed?: boolean;
  makerSignatureDataUrl?: string;
  signatureDataUrl?: string;
  officerName: string;
  officerNuptk?: string;
  waliKelasName?: string;
  waliKelasNuptk?: string;
  waliKelasSignatureDataUrl?: string;
  hideBpBk?: boolean;
  hideWaliKelas?: boolean;
  createdByName: string;
  createdAt: string;
}

export interface ArchivedLetterRecord {
  id: string;
  sequenceNumber: number;
  rawNomorUrut: string;
  nomorSurat: string;
  tanggal: string; // YYYY-MM-DD
  waktu: string; // HH:mm
  nama: string;
  kelas?: string;
  studentId?: string;
  statusSurat: LetterDirection;
  perihal: string;
  sourceType: ArchivedLetterSource;
  sourceRefId?: string;
  keterangan?: string;
  summonsData?: SummonsLetter;
  perjanjianData?: PerjanjianArchivePayload;
  resignationData?: ResignationLetterData;
  bapData?: BapArchivePayload;
  konsultasiData?: ConsultationRecord;
  attachmentPdfDataUrl?: string;
  createdByName: string;
  createdAt: string;
}

export interface AppBootstrapPayload {
  students: Student[];
  waliKelas: WaliKelas[];
  violationTypes: ViolationType[];
  violations: ViolationRecord[];
  letters: SummonsLetter[];
  letterArchive?: ArchivedLetterRecord[];
  bapRecords?: StandaloneBapRecord[];
  consultations?: ConsultationRecord[];
  guestAttendance: GuestAttendanceRecord[];
  schoolProfile: SchoolProfile;
  appSettings: AppSettings;
  spRules?: SpRulesConfig;
  users?: UserAccount[];
}

