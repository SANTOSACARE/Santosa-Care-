import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const CWD_DATA_DIR = path.resolve(process.cwd(), 'data');
const CWD_DB_PATH = path.join(CWD_DATA_DIR, 'santosacare.json');
const REL_DB_PATH = path.resolve(MODULE_DIR, '../data/santosacare.json');
const BUNDLED_DB_PATH = fs.existsSync(CWD_DB_PATH) ? CWD_DB_PATH : REL_DB_PATH;
const IS_VERCEL = process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV);
const DATA_DIR = IS_VERCEL ? '/tmp' : CWD_DATA_DIR;
const DB_PATH = path.join(DATA_DIR, 'santosacare.json');
const KV_STORAGE_KEY = process.env.SANTOSACARE_KV_KEY || 'santosacare:db';

function getKvConfig(): { url: string; token: string } | null {
  const url = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '').trim();
  const token = (process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ''), token };
}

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

function hydrateParsedDb(parsed: Partial<DatabaseState>): DatabaseState {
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
      tanggal:
        ltr.waktuPemanggilan ||
        (ltr.createdAt ? ltr.createdAt.slice(0, 10) : new Date().toISOString().slice(0, 10)),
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
}

function loadLocalFileDb(): DatabaseState {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DB_PATH)) {
      if (IS_VERCEL && fs.existsSync(BUNDLED_DB_PATH)) {
        const bundledRaw = fs.readFileSync(BUNDLED_DB_PATH, 'utf8');
        fs.writeFileSync(DB_PATH, bundledRaw, 'utf8');
        return hydrateParsedDb(JSON.parse(bundledRaw) as Partial<DatabaseState>);
      }
      const initial = createEmptyDb();
      fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), 'utf8');
      return initial;
    }
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    return hydrateParsedDb(JSON.parse(raw) as Partial<DatabaseState>);
  } catch {
    if (fs.existsSync(BUNDLED_DB_PATH)) {
      try {
        const bundledRaw = fs.readFileSync(BUNDLED_DB_PATH, 'utf8');
        return hydrateParsedDb(JSON.parse(bundledRaw) as Partial<DatabaseState>);
      } catch {
        return createEmptyDb();
      }
    }
    return createEmptyDb();
  }
}

let dbState: DatabaseState = loadLocalFileDb();
let writeChain: Promise<void> = Promise.resolve();
let kvSyncPromise: Promise<DatabaseState> | null = null;
let lastKvSyncedAt = 0;

async function fetchFromKv(kv: { url: string; token: string }): Promise<string | null> {
  const res = await fetch(`${kv.url}/get/${encodeURIComponent(KV_STORAGE_KEY)}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${kv.token}`,
    },
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`KV read failed (${res.status})`);
  }
  const data = (await res.json()) as { result?: unknown };
  if (typeof data.result === 'string' && data.result.trim()) {
    return data.result;
  }
  return null;
}

async function saveToKv(kv: { url: string; token: string }, snapshot: string): Promise<void> {
  const res = await fetch(`${kv.url}/set/${encodeURIComponent(KV_STORAGE_KEY)}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${kv.token}`,
      'Content-Type': 'text/plain',
    },
    body: snapshot,
  });
  if (!res.ok) {
    throw new Error(`KV write failed (${res.status})`);
  }
}

export async function ensureDbLoaded(): Promise<DatabaseState> {
  const kv = getKvConfig();
  if (!kv) {
    return dbState;
  }
  const now = Date.now();
  if (now - lastKvSyncedAt < 1500 && lastKvSyncedAt > 0) {
    return dbState;
  }
  if (kvSyncPromise) {
    return kvSyncPromise;
  }
  kvSyncPromise = (async () => {
    try {
      const raw = await fetchFromKv(kv);
      if (raw) {
        dbState = hydrateParsedDb(JSON.parse(raw) as Partial<DatabaseState>);
      } else {
        // Seed KV from bundled/local DB on very first startup
        await saveToKv(kv, JSON.stringify(dbState));
      }
      lastKvSyncedAt = Date.now();
    } catch (err) {
      console.error('KV load fallback to local/bundled DB:', err);
    } finally {
      kvSyncPromise = null;
    }
    return dbState;
  })();
  return kvSyncPromise;
}

export function getDb(): DatabaseState {
  return dbState;
}

export function persistDb(): Promise<void> {
  const snapshot = JSON.stringify(dbState, null, 2);
  const kv = getKvConfig();
  writeChain = writeChain.then(async () => {
    if (kv) {
      await saveToKv(kv, snapshot);
      lastKvSyncedAt = Date.now();
    }
    if (!kv || !IS_VERCEL) {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmpPath = `${DB_PATH}.${process.pid}.tmp`;
      await fs.promises.writeFile(tmpPath, snapshot, 'utf8');
      await fs.promises.rename(tmpPath, DB_PATH);
    }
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

function resolveSessionSecret(): string {
  const configured = (process.env.SESSION_SECRET || '').trim();
  if (configured) return configured;
  if (IS_VERCEL) {
    const seed = [
      process.env.VERCEL_PROJECT_PRODUCTION_URL || '',
      process.env.ADMIN_PASSCODE || '',
      process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '',
      'santosacare-vercel-session-fallback',
    ].join(':');
    return crypto.createHash('sha256').update(seed).digest('hex');
  }
  return crypto.randomBytes(32).toString('hex');
}

const SESSION_SECRET = resolveSessionSecret();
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
