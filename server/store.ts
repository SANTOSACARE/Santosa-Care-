import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AppSettings,
  ArchivedLetterRecord,
  ConsultationRecord,
  GuestAttendanceRecord,
  SchoolProfile,
  SpRulesConfig,
  StandaloneBapRecord,
  Student,
  SummonsLetter,
  UserAccount,
  UserRole,
  ViolationRecord,
  ViolationType,
  WaliKelas,
} from '../src/types.ts';
import {
  formatOfficialNomorSurat,
  formatSequenceUrut,
  parseNomorUrutSequence,
} from '../src/utils/letterNumbering.ts';

export interface StoredUser extends UserAccount {
  passwordHash: string;
  passwordSalt: string;
}

export interface DatabaseState {
  users: StoredUser[];
  students: Student[];
  waliKelas: WaliKelas[];
  violationTypes: ViolationType[];
  violations: ViolationRecord[];
  letters: SummonsLetter[];
  letterArchive: ArchivedLetterRecord[];
  bapRecords: StandaloneBapRecord[];
  consultations: ConsultationRecord[];
  guestAttendance: GuestAttendanceRecord[];
  schoolProfile: SchoolProfile;
  appSettings: AppSettings;
  spRules: SpRulesConfig;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'santosacare.json');

const DEFAULT_VIOLATION_TYPES: ViolationType[] = [
  { id: 'vt-r1', kategori: 'Ringan', nama: 'Terlambat masuk sekolah / kelas' },
  { id: 'vt-r2', kategori: 'Ringan', nama: 'Tidak memakai atribut seragam lengkap' },
  { id: 'vt-r3', kategori: 'Ringan', nama: 'Tidak mengerjakan tugas / PR' },
  { id: 'vt-r4', kategori: 'Ringan', nama: 'Membuang sampah sembarangan' },
  { id: 'vt-s1', kategori: 'Sedang', nama: 'Membolos saat jam pelajaran berlangsung' },
  { id: 'vt-s2', kategori: 'Sedang', nama: 'Mengganggu ketertiban belajar di kelas' },
  { id: 'vt-s3', kategori: 'Sedang', nama: 'Membawa perangkat elektronik tanpa izin' },
  { id: 'vt-s4', kategori: 'Sedang', nama: 'Berkata kasar atau tidak sopan kepada guru/teman' },
  { id: 'vt-b1', kategori: 'Berat', nama: 'Perkelahian atau perundungan (bullying)' },
  { id: 'vt-b2', kategori: 'Berat', nama: 'Merokok atau membawa barang terlarang di lingkungan sekolah' },
  { id: 'vt-b3', kategori: 'Berat', nama: 'Merusak fasilitas atau inventaris madrasah' },
  { id: 'vt-b4', kategori: 'Berat', nama: 'Pemalsuan dokumen atau tanda tangan orang tua/wali' },
];

const DEFAULT_SCHOOL_PROFILE: SchoolProfile = {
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
};

const DEFAULT_APP_SETTINGS: AppSettings = {
  appName: 'SANTOSA CARE+',
  appSubtitle: 'Comprehensive Assistance & Student Counseling System',
  sidebarTagline: 'Administrasi BP/BK',
  appLogoDataUrl: '',
  accentColor: 'teal',
  wallpaperPreset: 'default',
  interactiveTheme: 'klasik',
  customWallpaperColor: '#f8fafc',
  customDarkWallpaperColor: '#020617',
  defaultKotaTitimangsa: 'Garut',
  defaultNomorPrefix: 'MTs.10.06.2.0012/PP.01.1/',
  lastLetterNumber: 0,
  footerText: '',
  copyrightText: '',
};

export const DEFAULT_SP_RULES: SpRulesConfig = {
  Ringan: { sp1: 3, sp2: 3, sp3: 3 },
  Sedang: { sp1: 2, sp2: 2, sp3: 2 },
  Berat: { sp1: 1, sp2: 1, sp3: 1 },
};

function createEmptyDb(): DatabaseState {
  return {
    users: [],
    students: [],
    waliKelas: [],
    violationTypes: DEFAULT_VIOLATION_TYPES,
    violations: [],
    letters: [],
    letterArchive: [],
    bapRecords: [],
    consultations: [],
    guestAttendance: [],
    schoolProfile: DEFAULT_SCHOOL_PROFILE,
    appSettings: DEFAULT_APP_SETTINGS,
    spRules: {
      Ringan: { ...DEFAULT_SP_RULES.Ringan },
      Sedang: { ...DEFAULT_SP_RULES.Sedang },
      Berat: { ...DEFAULT_SP_RULES.Berat },
    },
  };
}

let dbState: DatabaseState = loadDb();
let writeChain: Promise<void> = Promise.resolve();

function loadDb(): DatabaseState {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DB_PATH)) {
      const initial = createEmptyDb();
      fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), 'utf8');
      return initial;
    }
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DatabaseState>;
    const letters = Array.isArray(parsed.letters) ? parsed.letters : [];
    const appSettings: AppSettings = {
      ...DEFAULT_APP_SETTINGS,
      ...(parsed.appSettings || {}),
    };
    const existingArchive: ArchivedLetterRecord[] = Array.isArray(parsed.letterArchive)
      ? parsed.letterArchive
      : [];
    const existingRefs = new Set(
      existingArchive
        .filter((a) => a.sourceType === 'pemanggilan' && a.sourceRefId)
        .map((a) => a.sourceRefId as string),
    );

    const migratedFromLetters: ArchivedLetterRecord[] = [];
    for (const ltr of letters) {
      if (existingRefs.has(ltr.id)) continue;
      const seq = parseNomorUrutSequence(ltr.nomorSurat);
      const createdDt = ltr.createdAt ? new Date(ltr.createdAt) : new Date();
      const waktu = Number.isNaN(createdDt.getTime())
        ? '08:00'
        : `${String(createdDt.getHours()).padStart(2, '0')}:${String(createdDt.getMinutes()).padStart(2, '0')}`;
      migratedFromLetters.push({
        id: `arc-pem-${ltr.id}`,
        sequenceNumber: seq,
        rawNomorUrut: ltr.nomorSurat,
        nomorSurat: formatOfficialNomorSurat(ltr.nomorSurat, appSettings.defaultNomorPrefix),
        tanggal: ltr.waktuPemanggilan || (ltr.createdAt ? ltr.createdAt.slice(0, 10) : new Date().toISOString().slice(0, 10)),
        waktu,
        nama: ltr.studentName,
        kelas: ltr.studentClass,
        studentId: ltr.studentId,
        statusSurat: 'Keluar',
        perihal: ltr.judulSurat || 'Pemanggilan Orang Tua Siswa',
        sourceType: 'pemanggilan',
        sourceRefId: ltr.id,
        keterangan: ltr.jenisPermasalahan,
        summonsData: ltr,
        createdByName: ltr.createdByName || 'Admin',
        createdAt: ltr.createdAt || new Date().toISOString(),
      });
    }

    const cleanPrefix = (appSettings.defaultNomorPrefix || '').trim().replace(/^\/+|\/+$/g, '');
    const combinedArchive = [...existingArchive, ...migratedFromLetters].map((entry) => {
      if (
        cleanPrefix &&
        entry.nomorSurat &&
        entry.nomorSurat.startsWith(cleanPrefix) &&
        entry.sequenceNumber > 0
      ) {
        return {
          ...entry,
          nomorSurat: formatOfficialNomorSurat(
            entry.rawNomorUrut || formatSequenceUrut(entry.sequenceNumber),
            appSettings.defaultNomorPrefix,
          ),
        };
      }
      return entry;
    });
    let maxSeq = Math.max(0, Number(appSettings.lastLetterNumber) || 0);
    for (const entry of combinedArchive) {
      if (entry.sequenceNumber > maxSeq) maxSeq = entry.sequenceNumber;
    }
    appSettings.lastLetterNumber = maxSeq;

    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      students: Array.isArray(parsed.students) ? parsed.students : [],
      waliKelas: Array.isArray(parsed.waliKelas) ? parsed.waliKelas : [],
      violationTypes:
        Array.isArray(parsed.violationTypes) && parsed.violationTypes.length > 0
          ? parsed.violationTypes
          : DEFAULT_VIOLATION_TYPES,
      violations: Array.isArray(parsed.violations) ? parsed.violations : [],
      letters,
      letterArchive: combinedArchive,
      bapRecords: Array.isArray(parsed.bapRecords) ? parsed.bapRecords : [],
      consultations: Array.isArray(parsed.consultations) ? parsed.consultations : [],
      guestAttendance: Array.isArray(parsed.guestAttendance) ? parsed.guestAttendance : [],
      schoolProfile: {
        ...DEFAULT_SCHOOL_PROFILE,
        ...(parsed.schoolProfile || {}),
      },
      appSettings,
      spRules: {
        Ringan: {
          ...DEFAULT_SP_RULES.Ringan,
          ...(parsed.spRules?.Ringan || {}),
        },
        Sedang: {
          ...DEFAULT_SP_RULES.Sedang,
          ...(parsed.spRules?.Sedang || {}),
        },
        Berat: {
          ...DEFAULT_SP_RULES.Berat,
          ...(parsed.spRules?.Berat || {}),
        },
      },
    };
  } catch {
    return createEmptyDb();
  }
}

export function getDb(): DatabaseState {
  return dbState;
}

export function persistDb(): Promise<void> {
  const snapshot = JSON.stringify(dbState, null, 2);
  writeChain = writeChain.then(async () => {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${DB_PATH}.${process.pid}.tmp`;
    await fs.promises.writeFile(tmpPath, snapshot, 'utf8');
    await fs.promises.rename(tmpPath, DB_PATH);
  });
  return writeChain;
}

export function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return { hash: derived, salt: usedSalt };
}

export function verifyPassword(password: string, storedHash: string, storedSalt: string): boolean {
  if (!storedHash || !storedSalt) return false;
  const candidate = crypto.scryptSync(password, storedSalt, 64);
  const expected = Buffer.from(storedHash, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

export function verifyEnvPasscode(password: string, envPasscode: string): boolean {
  const a = Buffer.from(password, 'utf8');
  const b = Buffer.from(envPasscode, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

export interface SessionClaims {
  userId: string;
  username: string;
  role: UserRole;
  exp: number;
}

export function createSessionToken(user: Pick<UserAccount, 'id' | 'username' | 'role'>): string {
  const payload: SessionClaims = {
    userId: user.id,
    username: user.username,
    role: user.role,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionClaims | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const claims = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionClaims;
    if (!claims.userId || !claims.username || !claims.role || typeof claims.exp !== 'number') {
      return null;
    }
    if (Date.now() > claims.exp) {
      return null;
    }
    return claims;
  } catch {
    return null;
  }
}

export function toPublicUser(user: StoredUser): UserAccount {
  return {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    role: user.role,
    assignedClass: user.assignedClass,
    nuptk: user.nuptk,
    active: user.active,
    createdAt: user.createdAt,
  };
}
