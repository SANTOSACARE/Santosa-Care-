import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { normalizeHeader, parseCsv } from './server/csv.ts';
import {
  createSessionToken,
  getDb,
  hashPassword,
  persistDb,
  toPublicUser,
  verifyEnvPasscode,
  verifyPassword,
  verifySessionToken,
  type SessionClaims,
} from './server/store.ts';
import type {
  AccentThemeKey,
  AppSettings,
  ArchivedLetterRecord,
  ArchivedLetterSource,
  ConsultationRecord,
  GuestAttendanceRecord,
  GuestAttendeeRelation,
  HandlingStatus,
  InteractiveThemeKey,
  LetterDirection,
  SchoolProfile,
  SpRulesConfig,
  StandaloneBapRecord,
  Student,
  SummonsLetter,
  UserRole,
  ViolationCategory,
  ViolationRecord,
  ViolationType,
  WaliKelas,
  WallpaperPresetKey,
} from './src/types.ts';
import {
  formatOfficialNomorSurat,
  formatSequenceUrut,
  parseNomorUrutSequence,
} from './src/utils/letterNumbering.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const DASI_SPREADSHEET_ID = '1zlyeqCO2QawsbC5ex00GfW42U_uOM_iyaAHkxcmJREI';
const DASI_SISWA_GID = '0';
const DASI_WALIKELAS_GID = '931142905';

interface AuthenticatedRequest extends Request {
  auth?: SessionClaims;
  authFullName?: string;
}

function getEnvAdminPasscode(): string {
  return (process.env.ADMIN_PASSCODE || '').trim();
}

function hasAdminConfigured(): boolean {
  const db = getDb();
  return db.users.some((u) => u.role === 'admin' && u.active) || getEnvAdminPasscode().length > 0;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesi tidak ditemukan. Silakan login kembali.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const claims = verifySessionToken(token);
  if (!claims) {
    res.status(401).json({ error: 'Sesi berakhir atau tidak valid. Silakan login kembali.' });
    return;
  }

  const db = getDb();
  if (claims.userId === 'env-admin') {
    if (getEnvAdminPasscode().length === 0) {
      res.status(401).json({ error: 'Sesi admin tidak lagi berlaku.' });
      return;
    }
    req.auth = claims;
    req.authFullName = 'Administrator';
    next();
    return;
  }

  const user = db.users.find((u) => u.id === claims.userId);
  if (!user || !user.active) {
    res.status(401).json({ error: 'Akun tidak aktif atau tidak ditemukan.' });
    return;
  }
  req.auth = { ...claims, role: user.role, username: user.username };
  req.authFullName = user.fullName;
  next();
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.auth?.role !== 'admin') {
      res.status(403).json({ error: 'Akses ditolak. Fitur ini hanya untuk Admin.' });
      return;
    }
    next();
  });
}

function cleanText(value: unknown, maxLen = 300): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function isValidImageDataUrl(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  if (value === '') return true;
  if (value.length > 2_800_000) return false;
  return /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(value);
}

function isValidCategory(value: unknown): value is ViolationCategory {
  return value === 'Ringan' || value === 'Sedang' || value === 'Berat';
}

function isValidHandlingStatus(value: unknown): value is HandlingStatus {
  return (
    value === 'Belum Ditangani' ||
    value === 'Proses Penanganan' ||
    value === 'Selesai Ditangani'
  );
}

function isValidRole(value: unknown): value is UserRole {
  return value === 'admin' || value === 'wali_kelas' || value === 'bpbk';
}

function isValidAccentColor(value: unknown): value is AccentThemeKey {
  return (
    value === 'teal' ||
    value === 'blue' ||
    value === 'emerald' ||
    value === 'indigo' ||
    value === 'amber' ||
    value === 'rose'
  );
}

function isValidWallpaperPreset(value: unknown): value is WallpaperPresetKey {
  return (
    value === 'default' ||
    value === 'slate-mist' ||
    value === 'teal-tint' ||
    value === 'ocean-soft' ||
    value === 'emerald-soft' ||
    value === 'warm-stone' ||
    value === 'custom'
  );
}

function isValidInteractiveTheme(value: unknown): value is InteractiveThemeKey {
  return (
    value === 'klasik' ||
    value === 'aurora-nusantara' ||
    value === 'samudra-berombak' ||
    value === 'taman-zamrud' ||
    value === 'senja-hangat' ||
    value === 'galaksi-indigo'
  );
}

function isValidHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

function extractSafeDasiTarget(
  rawUrl: unknown,
  fallbackId: string,
  fallbackGid: string,
): { spreadsheetId: string; gid: string } {
  if (typeof rawUrl !== 'string' || rawUrl.trim() === '') {
    return { spreadsheetId: fallbackId, gid: fallbackGid };
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('URL Dasi tidak valid.');
  }
  if (parsed.protocol !== 'https:' || parsed.hostname !== 'docs.google.com') {
    throw new Error('URL Dasi harus berasal dari https://docs.google.com.');
  }
  const match = parsed.pathname.match(/^\/spreadsheets\/d\/([a-zA-Z0-9_-]{10,120})(?:\/|$)/);
  if (!match) {
    throw new Error('Format path Google Spreadsheet Dasi tidak valid.');
  }
  let gid = parsed.searchParams.get('gid') || '';
  if (!gid && parsed.hash) {
    const hashMatch = parsed.hash.match(/gid=([0-9]+)/);
    if (hashMatch) gid = hashMatch[1];
  }
  if (!/^[0-9]+$/.test(gid)) {
    gid = fallbackGid;
  }
  return { spreadsheetId: match[1], gid };
}

async function fetchDasiCsv(spreadsheetId: string, gid: string): Promise<string[][]> {
  const url = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=csv&gid=${gid}&_t=${Date.now()}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
      headers: {
        Accept: 'text/csv,text/plain;q=0.9,*/*;q=0.8',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
      },
    });
    if (!response.ok) {
      throw new Error(`Gagal mengambil data Dasi (HTTP ${response.status}).`);
    }
    const text = await response.text();
    const rows = parseCsv(text);
    if (rows.length < 2) {
      throw new Error('Data sheet Dasi kosong atau tidak memiliki baris data.');
    }
    return rows;
  } finally {
    clearTimeout(timer);
  }
}

function detectHeaderRowIndex(rows: string[][], requiredAny: string[]): number {
  const limit = Math.min(rows.length, 15);
  for (let i = 0; i < limit; i++) {
    const rowNorm = rows[i].map((c) => normalizeHeader(c));
    if (requiredAny.some((cand) => rowNorm.includes(normalizeHeader(cand)))) {
      return i;
    }
  }
  return 0;
}

function findColumnIndex(headers: string[], candidates: string[]): number {
  const normalized = headers.map((h) => normalizeHeader(h));
  for (const candidate of candidates) {
    const target = normalizeHeader(candidate);
    const idx = normalized.indexOf(target);
    if (idx !== -1) return idx;
  }
  return -1;
}

function normalizeClassKey(kelas?: string): string {
  return (kelas || '').trim().toUpperCase().replace(/\s+/g, '');
}

function normalizeNameKey(nama?: string): string {
  return (nama || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function resolveStudentRecord(
  students: Student[],
  studentId: string,
  fallbackName?: string,
  fallbackClass?: string,
): Student | undefined {
  if (studentId) {
    const direct = students.find((s) => s.id === studentId);
    if (direct) return direct;
    const nisnFromId = studentId.match(/^stu-(?:nisn-)?([0-9]{6,20})(?:-|$)/)?.[1];
    if (nisnFromId) {
      const byNisn = students.find((s) => s.nisn.trim() === nisnFromId);
      if (byNisn) return byNisn;
    }
  }
  const normName = normalizeNameKey(fallbackName);
  if (!normName) return undefined;
  const normCls = normalizeClassKey(fallbackClass);
  if (normCls) {
    const exact = students.find(
      (s) => normalizeNameKey(s.nama) === normName && normalizeClassKey(s.paralel) === normCls,
    );
    if (exact) return exact;
  }
  const matches = students.filter((s) => normalizeNameKey(s.nama) === normName);
  return matches.length === 1 ? matches[0] : matches[0];
}

async function startServer(): Promise<void> {
  const app = express();
  const corsOrigins = (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  if (corsOrigins.length > 0) {
    app.use((req, res, next) => {
      const origin = req.headers.origin;
      if (origin && (corsOrigins.includes('*') || corsOrigins.includes(origin))) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
      }
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
      next();
    });
  }
  app.use(express.json({ limit: '6mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.get('/api/auth/status', (_req, res) => {
    const db = getDb();
    res.json({
      needsAdminSetup: !hasAdminConfigured(),
      envAdminActive: getEnvAdminPasscode().length > 0,
      appSettings: db.appSettings,
      schoolLogoDataUrl: db.schoolProfile.logoDataUrl,
      schoolName: db.schoolProfile.namaMadrasah,
    });
  });

  app.post('/api/auth/setup-admin', async (req, res) => {
    if (hasAdminConfigured()) {
      res.status(409).json({ error: 'Akun admin sudah diaktifkan.' });
      return;
    }
    const username = cleanText(req.body?.username, 60).toLowerCase();
    const fullName = cleanText(req.body?.fullName, 120) || 'Administrator BP/BK';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!/^[a-z0-9_.-]{3,40}$/.test(username)) {
      res.status(400).json({ error: 'Username harus 3–40 karakter (huruf kecil, angka, titik, atau underscore).' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password minimal 6 karakter.' });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const db = getDb();
    const adminUser = {
      id: `usr-${crypto.randomUUID()}`,
      username,
      fullName,
      role: 'admin' as UserRole,
      assignedClass: '',
      nuptk: '',
      active: true,
      createdAt: new Date().toISOString(),
      passwordHash: hash,
      passwordSalt: salt,
    };

    db.users.push(adminUser);
    await persistDb();

    const token = createSessionToken(adminUser);
    res.status(201).json({
      token,
      user: toPublicUser(adminUser),
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const username = cleanText(req.body?.username, 60).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!username || !password) {
      res.status(400).json({ error: 'Username dan password wajib diisi.' });
      return;
    }

    const db = getDb();
    const envPasscode = getEnvAdminPasscode();
    const foundUser = db.users.find((u) => u.username.toLowerCase() === username);

    if (username === 'admin' && envPasscode.length > 0 && verifyEnvPasscode(password, envPasscode)) {
      if (foundUser && foundUser.active) {
        const token = createSessionToken(foundUser);
        res.json({ token, user: toPublicUser(foundUser) });
        return;
      }
      const envAdminUser = {
        id: 'env-admin',
        username: 'admin',
        fullName: 'Administrator',
        role: 'admin' as UserRole,
        assignedClass: '',
        nuptk: '',
        active: true,
        createdAt: new Date().toISOString(),
      };
      const token = createSessionToken(envAdminUser);
      res.json({ token, user: envAdminUser });
      return;
    }

    if (!foundUser || !foundUser.active) {
      res.status(401).json({ error: 'Username atau password salah.' });
      return;
    }

    if (!verifyPassword(password, foundUser.passwordHash, foundUser.passwordSalt)) {
      res.status(401).json({ error: 'Username atau password salah.' });
      return;
    }

    const token = createSessionToken(foundUser);
    res.json({ token, user: toPublicUser(foundUser) });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    if (req.auth?.userId === 'env-admin') {
      res.json({
        user: {
          id: 'env-admin',
          username: 'admin',
          fullName: 'Administrator',
          role: 'admin',
          assignedClass: '',
          nuptk: '',
          active: true,
          createdAt: new Date().toISOString(),
        },
      });
      return;
    }
    const user = db.users.find((u) => u.id === req.auth?.userId);
    if (!user) {
      res.status(404).json({ error: 'User tidak ditemukan.' });
      return;
    }
    res.json({ user: toPublicUser(user) });
  });

  app.get('/api/bootstrap', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const isAdmin = req.auth?.role === 'admin';
    res.json({
      students: db.students,
      waliKelas: db.waliKelas,
      violationTypes: db.violationTypes,
      violations: db.violations,
      letters: db.letters,
      letterArchive: db.letterArchive,
      bapRecords: db.bapRecords,
      consultations: db.consultations,
      guestAttendance: db.guestAttendance,
      schoolProfile: db.schoolProfile,
      appSettings: db.appSettings,
      spRules: db.spRules,
      users: isAdmin ? db.users.map(toPublicUser) : undefined,
    });
  });

  // --- User Management (Admin only) ---
  app.get('/api/users', requireAdmin, (_req, res) => {
    const db = getDb();
    res.json({ users: db.users.map(toPublicUser) });
  });

  app.post('/api/users', requireAdmin, async (req, res) => {
    const username = cleanText(req.body?.username, 60).toLowerCase();
    const fullName = cleanText(req.body?.fullName, 120);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const role = req.body?.role;
    const assignedClass = cleanText(req.body?.assignedClass, 40);
    const nuptk = cleanText(req.body?.nuptk, 60);

    if (!/^[a-z0-9_.-]{3,40}$/.test(username)) {
      res.status(400).json({ error: 'Username harus 3–40 karakter (huruf kecil, angka, titik, underscore).' });
      return;
    }
    if (!fullName) {
      res.status(400).json({ error: 'Nama lengkap wajib diisi.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password minimal 6 karakter.' });
      return;
    }
    if (!isValidRole(role)) {
      res.status(400).json({ error: 'Role tidak valid.' });
      return;
    }

    const db = getDb();
    if (db.users.some((u) => u.username.toLowerCase() === username)) {
      res.status(409).json({ error: 'Username sudah terdaftar.' });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const newUser = {
      id: `usr-${crypto.randomUUID()}`,
      username,
      fullName,
      role,
      assignedClass,
      nuptk,
      active: true,
      createdAt: new Date().toISOString(),
      passwordHash: hash,
      passwordSalt: salt,
    };

    db.users.push(newUser);
    await persistDb();
    res.status(201).json({ user: toPublicUser(newUser) });
  });

  app.put('/api/users/:id', requireAdmin, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Akun tidak ditemukan.' });
      return;
    }

    const fullName = cleanText(req.body?.fullName, 120);
    const role = req.body?.role;
    const assignedClass = cleanText(req.body?.assignedClass, 40);
    const nuptk = cleanText(req.body?.nuptk, 60);
    const active = typeof req.body?.active === 'boolean' ? req.body.active : target.active;
    const newPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    if (fullName) target.fullName = fullName;
    if (isValidRole(role)) {
      if (target.id === req.auth?.userId && role !== 'admin') {
        res.status(400).json({ error: 'Anda tidak dapat menurunkan role akun yang sedang digunakan.' });
        return;
      }
      target.role = role;
    }
    target.assignedClass = assignedClass;
    target.nuptk = nuptk;
    if (target.id === req.auth?.userId && !active) {
      res.status(400).json({ error: 'Anda tidak dapat menonaktifkan akun yang sedang digunakan.' });
      return;
    }
    target.active = active;

    if (newPassword.length > 0) {
      if (newPassword.length < 6 || newPassword.length > 128) {
        res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
        return;
      }
      const { hash, salt } = hashPassword(newPassword);
      target.passwordHash = hash;
      target.passwordSalt = salt;
    }

    await persistDb();
    res.json({ user: toPublicUser(target) });
  });

  app.delete('/api/users/:id', requireAdmin, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    if (req.params.id === req.auth?.userId) {
      res.status(400).json({ error: 'Tidak dapat menghapus akun yang sedang login.' });
      return;
    }
    const idx = db.users.findIndex((u) => u.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Akun tidak ditemukan.' });
      return;
    }
    db.users.splice(idx, 1);
    await persistDb();
    res.json({ ok: true });
  });

  // --- Students & Singkron Dasi ---
  app.post('/api/students/sync', requireAdmin, async (req, res) => {
    try {
      const target = extractSafeDasiTarget(
        req.body?.sheetUrl,
        DASI_SPREADSHEET_ID,
        DASI_SISWA_GID,
      );
      const rows = await fetchDasiCsv(target.spreadsheetId, target.gid);
      const headerIdx = detectHeaderRowIndex(rows, ['NAMA', 'NAMA SISWA', 'NAMA LENGKAP', 'NAMA PESERTA DIDIK']);
      const headers = rows[headerIdx];

      const idxNama = findColumnIndex(headers, ['NAMA', 'NAMA SISWA', 'NAMA LENGKAP', 'NAMA PESERTA DIDIK']);
      const idxJk = findColumnIndex(headers, ['JENIS KELAMIN', 'JK', 'L/P', 'KELAMIN']);
      const idxParalel = findColumnIndex(headers, ['PARALEL', 'KELAS', 'KLS', 'ROMBEL', 'KELAS PARALEL']);
      const idxKls = findColumnIndex(headers, ['KLS', 'KELAS', 'ROMBEL']);
      const idxNisn = findColumnIndex(headers, ['NISN', 'NO NISN']);
      const idxTempat = findColumnIndex(headers, ['TEMPAT LAHIR', 'TEMPAT', 'TMP LAHIR']);
      const idxTglLahir = findColumnIndex(headers, ['TANGGAL LAHIR', 'TGL LAHIR']);
      const idxTtl = findColumnIndex(headers, ['Tempat, Tanggal Lahir', 'TEMPAT TANGGAL LAHIR', 'TTL']);
      const idxAyah = findColumnIndex(headers, ['AYAH KANDUNG', 'AYAH', 'NAMA AYAH']);
      const idxIbu = findColumnIndex(headers, ['IBU KANDUNG', 'IBU', 'NAMA IBU']);
      const idxAlamat = findColumnIndex(headers, ['ALAMAT KP', 'ALAMAT KP.', 'ALAMAT LENGKAP', 'ALAMAT RUMAH', 'ALAMAT']);

      if (idxNama === -1) {
        res.status(422).json({ error: 'Kolom NAMA tidak ditemukan pada sumber Dasi Siswa.' });
        return;
      }

      const db = getDb();
      const prevIdByNisn = new Map<string, string>();
      const prevIdByNameClass = new Map<string, string>();
      for (const prevStu of db.students) {
        const cleanNisn = prevStu.nisn.trim();
        if (cleanNisn && !prevIdByNisn.has(cleanNisn)) {
          prevIdByNisn.set(cleanNisn, prevStu.id);
        }
        const ncKey = `${normalizeNameKey(prevStu.nama)}|${normalizeClassKey(prevStu.paralel)}`;
        if (ncKey !== '|' && !prevIdByNameClass.has(ncKey)) {
          prevIdByNameClass.set(ncKey, prevStu.id);
        }
      }

      const usedIds = new Set<string>();
      const synced: Student[] = [];
      for (let r = headerIdx + 1; r < rows.length; r++) {
        const row = rows[r];
        const nama = cleanText(row[idxNama] || '', 160);
        if (!nama) continue;

        const tempatLahir = idxTempat !== -1 ? cleanText(row[idxTempat] || '', 100) : '';
        const tanggalLahir = idxTglLahir !== -1 ? cleanText(row[idxTglLahir] || '', 60) : '';
        const ttlRaw = idxTtl !== -1 ? cleanText(row[idxTtl] || '', 160) : '';
        const ttl =
          ttlRaw ||
          [tempatLahir, tanggalLahir].filter(Boolean).join(', ');

        const paralelRaw = idxParalel !== -1 ? cleanText(row[idxParalel] || '', 40) : '';
        const klsRaw = idxKls !== -1 ? cleanText(row[idxKls] || '', 40) : '';
        const paralel = paralelRaw || klsRaw;
        const nisn = idxNisn !== -1 ? cleanText(row[idxNisn] || '', 40).replace(/^'/, '') : '';

        const ncKey = `${normalizeNameKey(nama)}|${normalizeClassKey(paralel)}`;
        let candidateId =
          (nisn && prevIdByNisn.get(nisn)) ||
          prevIdByNameClass.get(ncKey) ||
          (nisn ? `stu-nisn-${nisn}` : `stu-row-${r}`);
        if (usedIds.has(candidateId)) {
          candidateId = `${candidateId}-${r}`;
        }
        usedIds.add(candidateId);

        synced.push({
          id: candidateId,
          nama,
          jenisKelamin: idxJk !== -1 ? cleanText(row[idxJk] || '', 30) : '',
          paralel,
          nisn,
          tempatLahir,
          tanggalLahir,
          ttl,
          ayahKandung: idxAyah !== -1 ? cleanText(row[idxAyah] || '', 140) : '',
          ibuKandung: idxIbu !== -1 ? cleanText(row[idxIbu] || '', 140) : '',
          alamatKp: idxAlamat !== -1 ? cleanText(row[idxAlamat] || '', 260) : '',
        });
      }

      db.students = synced;
      await persistDb();
      res.json({ students: synced, count: synced.length });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Gagal sinkronisasi Dasi Siswa.';
      res.status(502).json({ error: msg });
    }
  });

  app.post('/api/students', requireAdmin, async (req, res) => {
    const nama = cleanText(req.body?.nama, 160);
    if (!nama) {
      res.status(400).json({ error: 'Nama siswa wajib diisi.' });
      return;
    }
    const tempatLahir = cleanText(req.body?.tempatLahir, 100);
    const tanggalLahir = cleanText(req.body?.tanggalLahir, 60);
    const ttlInput = cleanText(req.body?.ttl, 160);
    const student: Student = {
      id: `stu-${crypto.randomUUID()}`,
      nama,
      jenisKelamin: cleanText(req.body?.jenisKelamin, 30),
      paralel: cleanText(req.body?.paralel, 40),
      nisn: cleanText(req.body?.nisn, 40),
      tempatLahir,
      tanggalLahir,
      ttl: ttlInput || [tempatLahir, tanggalLahir].filter(Boolean).join(', '),
      ayahKandung: cleanText(req.body?.ayahKandung, 140),
      ibuKandung: cleanText(req.body?.ibuKandung, 140),
      alamatKp: cleanText(req.body?.alamatKp, 260),
    };
    const db = getDb();
    db.students.push(student);
    await persistDb();
    res.status(201).json({ student });
  });

  app.post('/api/students/bulk-delete', requireAdmin, async (req, res) => {
    const rawIds: unknown[] = Array.isArray(req.body?.ids) ? req.body.ids : [];
    const ids = new Set(
      rawIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0),
    );
    if (ids.size === 0) {
      res.status(400).json({ error: 'Pilih minimal satu data siswa untuk dihapus.' });
      return;
    }
    const db = getDb();
    const beforeCount = db.students.length;
    db.students = db.students.filter((s) => !ids.has(s.id));
    const deletedCount = beforeCount - db.students.length;
    await persistDb();
    res.json({ deletedCount, students: db.students });
  });

  app.delete('/api/students/:id', requireAdmin, async (req, res) => {
    const db = getDb();
    const idx = db.students.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Siswa tidak ditemukan.' });
      return;
    }
    db.students.splice(idx, 1);
    await persistDb();
    res.json({ ok: true });
  });

  // --- Wali Kelas & Singkron Dasi ---
  app.post('/api/wali-kelas/sync', requireAdmin, async (req, res) => {
    try {
      const target = extractSafeDasiTarget(
        req.body?.sheetUrl,
        DASI_SPREADSHEET_ID,
        DASI_WALIKELAS_GID,
      );
      const rows = await fetchDasiCsv(target.spreadsheetId, target.gid);
      const headerIdx = detectHeaderRowIndex(rows, ['KELAS', 'NAMA GURU']);
      const headers = rows[headerIdx];

      const idxKelas = findColumnIndex(headers, ['KELAS', 'PARALEL']);
      const idxNamaGuru = findColumnIndex(headers, ['NAMA GURU', 'NAMA', 'WALI KELAS']);
      const idxNuptk = findColumnIndex(headers, ['NUPTK', 'PEGID']);

      if (idxKelas === -1 || idxNamaGuru === -1) {
        res.status(422).json({ error: 'Kolom KELAS atau NAMA GURU tidak ditemukan pada sumber Dasi Wali Kelas.' });
        return;
      }

      const synced: WaliKelas[] = [];
      for (let r = headerIdx + 1; r < rows.length; r++) {
        const row = rows[r];
        const kelas = cleanText(row[idxKelas] || '', 40);
        const namaGuru = cleanText(row[idxNamaGuru] || '', 160);
        if (!kelas && !namaGuru) continue;
        synced.push({
          id: `wk-${r}-${kelas || 'cls'}`,
          kelas,
          namaGuru,
          nuptk: idxNuptk !== -1 ? cleanText(row[idxNuptk] || '', 80) : '',
        });
      }

      const db = getDb();
      db.waliKelas = synced;
      await persistDb();
      res.json({ waliKelas: synced, count: synced.length });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Gagal sinkronisasi Dasi Wali Kelas.';
      res.status(502).json({ error: msg });
    }
  });

  app.post('/api/wali-kelas', requireAdmin, async (req, res) => {
    const kelas = cleanText(req.body?.kelas, 40);
    const namaGuru = cleanText(req.body?.namaGuru, 160);
    const nuptk = cleanText(req.body?.nuptk, 80);
    if (!kelas || !namaGuru) {
      res.status(400).json({ error: 'Kelas dan Nama Guru wajib diisi.' });
      return;
    }
    const item: WaliKelas = {
      id: `wk-${crypto.randomUUID()}`,
      kelas,
      namaGuru,
      nuptk,
    };
    const db = getDb();
    db.waliKelas.push(item);
    await persistDb();
    res.status(201).json({ waliKelas: item });
  });

  app.put('/api/wali-kelas/:id', requireAdmin, async (req, res) => {
    const db = getDb();
    const item = db.waliKelas.find((w) => w.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Data Wali Kelas tidak ditemukan.' });
      return;
    }
    const kelas = cleanText(req.body?.kelas, 40);
    const namaGuru = cleanText(req.body?.namaGuru, 160);
    const nuptk = cleanText(req.body?.nuptk, 80);
    if (!kelas || !namaGuru) {
      res.status(400).json({ error: 'Kelas dan Nama Guru wajib diisi.' });
      return;
    }
    item.kelas = kelas;
    item.namaGuru = namaGuru;
    item.nuptk = nuptk;
    await persistDb();
    res.json({ waliKelas: item });
  });

  app.post('/api/wali-kelas/bulk-delete', requireAdmin, async (req, res) => {
    const rawIds: unknown[] = Array.isArray(req.body?.ids) ? req.body.ids : [];
    const ids = new Set(
      rawIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0),
    );
    if (ids.size === 0) {
      res.status(400).json({ error: 'Pilih minimal satu data wali kelas untuk dihapus.' });
      return;
    }
    const db = getDb();
    const beforeCount = db.waliKelas.length;
    db.waliKelas = db.waliKelas.filter((w) => !ids.has(w.id));
    const deletedCount = beforeCount - db.waliKelas.length;
    await persistDb();
    res.json({ deletedCount, waliKelas: db.waliKelas });
  });

  app.delete('/api/wali-kelas/:id', requireAdmin, async (req, res) => {
    const db = getDb();
    const idx = db.waliKelas.findIndex((w) => w.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Data Wali Kelas tidak ditemukan.' });
      return;
    }
    db.waliKelas.splice(idx, 1);
    await persistDb();
    res.json({ ok: true });
  });

  // --- Violation Types (Infut Jenis Pelanggaran) ---
  app.post('/api/violation-types', requireAdmin, async (req, res) => {
    const kategori = req.body?.kategori;
    const nama = cleanText(req.body?.nama, 200);
    if (!isValidCategory(kategori)) {
      res.status(400).json({ error: 'Kategori harus Ringan, Sedang, atau Berat.' });
      return;
    }
    if (!nama) {
      res.status(400).json({ error: 'Nama jenis pelanggaran wajib diisi.' });
      return;
    }
    const item: ViolationType = {
      id: `vt-${crypto.randomUUID()}`,
      kategori,
      nama,
    };
    const db = getDb();
    db.violationTypes.push(item);
    await persistDb();
    res.status(201).json({ violationType: item });
  });

  app.put('/api/violation-types/:id', requireAdmin, async (req, res) => {
    const db = getDb();
    const item = db.violationTypes.find((v) => v.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Jenis pelanggaran tidak ditemukan.' });
      return;
    }
    if (req.body?.kategori !== undefined) {
      if (!isValidCategory(req.body.kategori)) {
        res.status(400).json({ error: 'Kategori tidak valid.' });
        return;
      }
      item.kategori = req.body.kategori;
    }
    if (req.body?.nama !== undefined) {
      const nama = cleanText(req.body.nama, 200);
      if (!nama) {
        res.status(400).json({ error: 'Nama jenis pelanggaran wajib diisi.' });
        return;
      }
      item.nama = nama;
    }
    await persistDb();
    res.json({ violationType: item });
  });

  app.post('/api/violation-types/bulk-delete', requireAdmin, async (req, res) => {
    const rawIds: unknown[] = Array.isArray(req.body?.ids) ? req.body.ids : [];
    const ids = new Set(
      rawIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0),
    );
    if (ids.size === 0) {
      res.status(400).json({ error: 'Pilih minimal satu jenis pelanggaran untuk dihapus.' });
      return;
    }
    const db = getDb();
    const beforeCount = db.violationTypes.length;
    db.violationTypes = db.violationTypes.filter((v) => !ids.has(v.id));
    const deletedCount = beforeCount - db.violationTypes.length;
    await persistDb();
    res.json({ deletedCount, violationTypes: db.violationTypes });
  });

  app.delete('/api/violation-types/:id', requireAdmin, async (req, res) => {
    const db = getDb();
    const idx = db.violationTypes.findIndex((v) => v.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Jenis pelanggaran tidak ditemukan.' });
      return;
    }
    db.violationTypes.splice(idx, 1);
    await persistDb();
    res.json({ ok: true });
  });

  // --- Violations (Infut Pelanggaran) ---
  app.post('/api/violations', requireAuth, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const studentId = cleanText(req.body?.studentId, 120);
    const student = resolveStudentRecord(db.students, studentId);
    if (!student) {
      res.status(400).json({ error: 'Siswa harus dipilih dari daftar siswa.' });
      return;
    }

    const tanggal = cleanText(req.body?.tanggal, 20);
    const jam = cleanText(req.body?.jam, 10);
    const kategori = req.body?.kategori;
    const jenisPelanggaranId = cleanText(req.body?.jenisPelanggaranId, 120);
    const keterangan = cleanText(req.body?.keterangan, 500);
    const fotoDataUrl = typeof req.body?.fotoDataUrl === 'string' ? req.body.fotoDataUrl : '';
    const bapSignatureDataUrl =
      typeof req.body?.bapSignatureDataUrl === 'string' ? req.body.bapSignatureDataUrl : '';
    const status = isValidHandlingStatus(req.body?.status) ? req.body.status : 'Belum Ditangani';

    if (fotoDataUrl !== '' && !isValidImageDataUrl(fotoDataUrl)) {
      res.status(400).json({ error: 'Format foto bukti harus JPG/PNG/WEBP dan maksimal ~2 MB.' });
      return;
    }
    if (bapSignatureDataUrl !== '' && !isValidImageDataUrl(bapSignatureDataUrl)) {
      res.status(400).json({ error: 'Format tanda tangan digital tidak valid.' });
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
      res.status(400).json({ error: 'Format tanggal tidak valid (YYYY-MM-DD).' });
      return;
    }
    if (!jam) {
      res.status(400).json({ error: 'Jam kejadian wajib diisi.' });
      return;
    }
    if (!isValidCategory(kategori)) {
      res.status(400).json({ error: 'Kategori pelanggaran harus Ringan, Sedang, atau Berat.' });
      return;
    }

    const vType = db.violationTypes.find((v) => v.id === jenisPelanggaranId && v.kategori === kategori);
    if (!vType) {
      res.status(400).json({ error: 'Jenis pelanggaran tidak sesuai dengan kategori yang dipilih.' });
      return;
    }

    const now = new Date().toISOString();
    const actorName = req.authFullName || req.auth?.username || 'Guru';

    const record: ViolationRecord = {
      id: `vio-${crypto.randomUUID()}`,
      studentId: student.id,
      studentSnapshot: {
        nama: student.nama,
        kelas: student.paralel,
        jenisKelamin: student.jenisKelamin,
        ttl: student.ttl || [student.tempatLahir, student.tanggalLahir].filter(Boolean).join(', '),
        ayah: student.ayahKandung,
        ibu: student.ibuKandung,
        alamat: student.alamatKp,
      },
      tanggal,
      jam,
      kategori,
      jenisPelanggaranId: vType.id,
      jenisPelanggaran: vType.nama,
      keterangan,
      fotoDataUrl,
      bapSignatureDataUrl,
      status,
      handledByUserId: req.auth?.userId || '',
      handledByName: actorName,
      createdAt: now,
      updatedAt: now,
      historyLog: [
        {
          status,
          timestamp: now,
          note: keterangan || `Pelanggaran dicatat (${vType.nama})`,
          actor: actorName,
        },
      ],
    };

    db.violations.unshift(record);
    await persistDb();
    res.status(201).json({ violation: record });
  });

  app.put('/api/violations/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const record = db.violations.find((v) => v.id === req.params.id);
    if (!record) {
      res.status(404).json({ error: 'Data pelanggaran tidak ditemukan.' });
      return;
    }

    const now = new Date().toISOString();
    const actorName = req.authFullName || req.auth?.username || 'Guru';

    if (req.body?.studentId) {
      const student = resolveStudentRecord(db.students, cleanText(req.body.studentId, 120));
      if (!student) {
        res.status(400).json({ error: 'Siswa tidak ditemukan.' });
        return;
      }
      record.studentId = student.id;
      record.studentSnapshot = {
        nama: student.nama,
        kelas: student.paralel,
        jenisKelamin: student.jenisKelamin,
        ttl: student.ttl || [student.tempatLahir, student.tanggalLahir].filter(Boolean).join(', '),
        ayah: student.ayahKandung,
        ibu: student.ibuKandung,
        alamat: student.alamatKp,
      };
    }

    if (req.body?.tanggal !== undefined) {
      const tgl = cleanText(req.body.tanggal, 20);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(tgl)) {
        res.status(400).json({ error: 'Format tanggal tidak valid.' });
        return;
      }
      record.tanggal = tgl;
    }

    if (req.body?.jam !== undefined) {
      record.jam = cleanText(req.body.jam, 10) || record.jam;
    }

    if (req.body?.kategori !== undefined || req.body?.jenisPelanggaranId !== undefined) {
      const nextKategori = req.body?.kategori ?? record.kategori;
      const nextTypeId = cleanText(req.body?.jenisPelanggaranId ?? record.jenisPelanggaranId, 120);
      if (!isValidCategory(nextKategori)) {
        res.status(400).json({ error: 'Kategori pelanggaran tidak valid.' });
        return;
      }
      const vType = db.violationTypes.find((v) => v.id === nextTypeId && v.kategori === nextKategori);
      if (!vType) {
        res.status(400).json({ error: 'Jenis pelanggaran tidak sesuai kategori.' });
        return;
      }
      record.kategori = nextKategori;
      record.jenisPelanggaranId = vType.id;
      record.jenisPelanggaran = vType.nama;
    }

    if (req.body?.keterangan !== undefined) {
      record.keterangan = cleanText(req.body.keterangan, 500);
    }

    if (req.body?.fotoDataUrl !== undefined) {
      const nextFoto = typeof req.body.fotoDataUrl === 'string' ? req.body.fotoDataUrl : '';
      if (nextFoto !== '' && !isValidImageDataUrl(nextFoto)) {
        res.status(400).json({ error: 'Format foto bukti harus JPG/PNG/WEBP dan maksimal ~2 MB.' });
        return;
      }
      record.fotoDataUrl = nextFoto;
    }

    if (req.body?.bapSignatureDataUrl !== undefined) {
      const nextSignature =
        typeof req.body.bapSignatureDataUrl === 'string' ? req.body.bapSignatureDataUrl : '';
      if (nextSignature !== '' && !isValidImageDataUrl(nextSignature)) {
        res.status(400).json({ error: 'Format tanda tangan digital tidak valid.' });
        return;
      }
      record.bapSignatureDataUrl = nextSignature;
    }

    if (req.body?.status !== undefined) {
      if (!isValidHandlingStatus(req.body.status)) {
        res.status(400).json({ error: 'Status penanganan tidak valid.' });
        return;
      }
      if (req.body.status !== record.status) {
        record.status = req.body.status;
        record.handledByUserId = req.auth?.userId || record.handledByUserId;
        record.handledByName = actorName;
        record.historyLog.push({
          status: req.body.status,
          timestamp: now,
          note: cleanText(req.body?.statusNote, 200) || `Status diubah menjadi ${req.body.status}`,
          actor: actorName,
        });
      }
    }

    record.updatedAt = now;
    await persistDb();
    res.json({ violation: record });
  });

  app.delete('/api/violations/:id', requireAuth, async (req, res) => {
    const db = getDb();
    const idx = db.violations.findIndex((v) => v.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Data pelanggaran tidak ditemukan.' });
      return;
    }
    db.violations.splice(idx, 1);
    await persistDb();
    res.json({ ok: true });
  });

  // --- Administrasi (Surat Pemanggilan Orang Tua) ---
  app.post('/api/letters', requireAuth, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const studentId = cleanText(req.body?.studentId, 120);
    const student = resolveStudentRecord(db.students, studentId);
    if (!student) {
      res.status(400).json({ error: 'Siswa harus dipilih dari data siswa.' });
      return;
    }

    const judulSurat = cleanText(req.body?.judulSurat, 160) || 'Pemanggilan Orang Tua Siswa';
    const nomorSurat = cleanText(req.body?.nomorSurat, 80);
    const titimangsaSurat = cleanText(req.body?.titimangsaSurat, 120);
    const waktuPemanggilan = cleanText(req.body?.waktuPemanggilan, 20);
    const pukul = cleanText(req.body?.pukul, 40);
    const tempat = cleanText(req.body?.tempat, 160);
    const jenisPermasalahanMode = req.body?.jenisPermasalahanMode === 'custom' ? 'custom' : 'otomatis';
    const jenisPermasalahan = cleanText(req.body?.jenisPermasalahan, 600);

    if (!nomorSurat || !titimangsaSurat || !waktuPemanggilan || !pukul || !tempat || !jenisPermasalahan) {
      res.status(400).json({ error: 'Seluruh kolom surat pemanggilan wajib diisi.' });
      return;
    }

    const matchedWali = db.waliKelas.find(
      (w) => normalizeClassKey(w.kelas) === normalizeClassKey(student.paralel),
    );

    const now = new Date();
    const nowIso = now.toISOString();
    const nowHm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const todayDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const actorName = req.authFullName || req.auth?.username || 'Admin';

    const letter: SummonsLetter = {
      id: `srt-${crypto.randomUUID()}`,
      studentId: student.id,
      studentName: student.nama,
      studentClass: student.paralel,
      waliKelasName: matchedWali?.namaGuru || cleanText(req.body?.waliKelasName, 160) || '-',
      waliKelasNuptk: matchedWali?.nuptk || '',
      judulSurat,
      nomorSurat,
      titimangsaSurat,
      waktuPemanggilan,
      pukul,
      tempat,
      jenisPermasalahanMode,
      jenisPermasalahan,
      createdByName: actorName,
      createdAt: nowIso,
    };

    const seq = parseNomorUrutSequence(nomorSurat);
    const archived: ArchivedLetterRecord = {
      id: `arc-pem-${letter.id}`,
      sequenceNumber: seq,
      rawNomorUrut: nomorSurat,
      nomorSurat: formatOfficialNomorSurat(nomorSurat, db.appSettings.defaultNomorPrefix),
      tanggal: todayDate,
      waktu: nowHm,
      nama: student.nama,
      kelas: student.paralel,
      studentId: student.id,
      statusSurat: 'Keluar',
      perihal: judulSurat,
      sourceType: 'pemanggilan',
      sourceRefId: letter.id,
      keterangan: jenisPermasalahan,
      summonsData: letter,
      createdByName: actorName,
      createdAt: nowIso,
    };

    if (seq > (db.appSettings.lastLetterNumber || 0)) {
      db.appSettings.lastLetterNumber = seq;
    }

    db.letters.unshift(letter);
    db.letterArchive.unshift(archived);
    await persistDb();
    res.status(201).json({
      letter,
      archivedLetter: archived,
      lastLetterNumber: db.appSettings.lastLetterNumber,
    });
  });

  app.delete('/api/letters/:id', requireAuth, async (req, res) => {
    const db = getDb();
    const idx = db.letters.findIndex((l) => l.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Surat tidak ditemukan.' });
      return;
    }
    db.letters.splice(idx, 1);
    db.letterArchive = db.letterArchive.filter(
      (a) => !(a.sourceType === 'pemanggilan' && a.sourceRefId === req.params.id),
    );
    await persistDb();
    res.json({ ok: true });
  });

  // --- Arsip Surat (Masuk & Keluar) + Penomoran Otomatis ---
  app.post('/api/letter-archive', requireAuth, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const rawSource = req.body?.sourceType;
    const sourceType: ArchivedLetterSource =
      rawSource === 'perjanjian' ||
      rawSource === 'pengunduran_diri' ||
      rawSource === 'pemanggilan' ||
      rawSource === 'bap' ||
      rawSource === 'konsultasi'
        ? rawSource
        : 'manual';
    const rawStatus = req.body?.statusSurat;
    const statusSurat: LetterDirection = rawStatus === 'Masuk' ? 'Masuk' : 'Keluar';
    const rawNomorUrut = cleanText(req.body?.rawNomorUrut, 80);
    const nomorSurat = cleanText(req.body?.nomorSurat, 140);
    const tanggal = cleanText(req.body?.tanggal, 20);
    const waktu = cleanText(req.body?.waktu, 15) || '08:00';
    const nama = cleanText(req.body?.nama, 160);
    const kelas = cleanText(req.body?.kelas, 40);
    const studentId = cleanText(req.body?.studentId, 120);
    const perihal = cleanText(req.body?.perihal, 220);
    const sourceRefId = cleanText(req.body?.sourceRefId, 160);
    const keterangan = cleanText(req.body?.keterangan, 500);
    const attachmentPdfDataUrl =
      typeof req.body?.attachmentPdfDataUrl === 'string' ? req.body.attachmentPdfDataUrl : '';

    if (!nomorSurat) {
      res.status(400).json({ error: 'Nomor surat wajib diisi.' });
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
      res.status(400).json({ error: 'Format tanggal surat tidak valid (YYYY-MM-DD).' });
      return;
    }
    if (!nama) {
      res.status(400).json({ error: 'Nama siswa / pengirim / tujuan surat wajib diisi.' });
      return;
    }
    if (!perihal) {
      res.status(400).json({ error: 'Perihal surat wajib diisi.' });
      return;
    }
    if (
      attachmentPdfDataUrl !== '' &&
      (attachmentPdfDataUrl.length > 3_600_000 ||
        !/^data:application\/pdf;base64,[A-Za-z0-9+/=]+$/.test(attachmentPdfDataUrl))
    ) {
      res.status(400).json({ error: 'Lampiran file harus berformat PDF dan maksimal ~2,5 MB.' });
      return;
    }

    const seqFromBody = Number(req.body?.sequenceNumber);
    const parsedSeq =
      Number.isInteger(seqFromBody) && seqFromBody >= 0
        ? seqFromBody
        : parseNomorUrutSequence(rawNomorUrut || nomorSurat);

    const nowIso = new Date().toISOString();
    const actorName = req.authFullName || req.auth?.username || 'Admin';

    // Upsert by sourceRefId if re-saving/updating same SP or BAP document
    const existingIdx =
      sourceRefId && (sourceType === 'perjanjian' || sourceType === 'bap')
        ? db.letterArchive.findIndex(
            (a) => a.sourceType === sourceType && a.sourceRefId === sourceRefId,
          )
        : -1;

    const record: ArchivedLetterRecord = {
      id: existingIdx !== -1 ? db.letterArchive[existingIdx].id : `arc-${crypto.randomUUID()}`,
      sequenceNumber: parsedSeq,
      rawNomorUrut: rawNomorUrut || nomorSurat,
      nomorSurat,
      tanggal,
      waktu,
      nama,
      ...(kelas ? { kelas } : {}),
      ...(studentId ? { studentId } : {}),
      statusSurat,
      perihal,
      sourceType,
      ...(sourceRefId ? { sourceRefId } : {}),
      ...(keterangan ? { keterangan } : {}),
      ...(req.body?.perjanjianData ? { perjanjianData: req.body.perjanjianData } : {}),
      ...(req.body?.resignationData ? { resignationData: req.body.resignationData } : {}),
      ...(req.body?.bapData ? { bapData: req.body.bapData } : {}),
      ...(req.body?.konsultasiData ? { konsultasiData: req.body.konsultasiData } : {}),
      ...(attachmentPdfDataUrl ? { attachmentPdfDataUrl } : {}),
      createdByName: actorName,
      createdAt: existingIdx !== -1 ? db.letterArchive[existingIdx].createdAt : nowIso,
    };

    if (existingIdx !== -1) {
      db.letterArchive[existingIdx] = record;
    } else {
      db.letterArchive.unshift(record);
    }

    if (parsedSeq > (db.appSettings.lastLetterNumber || 0)) {
      db.appSettings.lastLetterNumber = parsedSeq;
    }

    await persistDb();
    res.status(existingIdx !== -1 ? 200 : 201).json({
      archivedLetter: record,
      lastLetterNumber: db.appSettings.lastLetterNumber,
    });
  });

  app.put('/api/letter-archive/numbering', requireAuth, async (req, res) => {
    const db = getDb();
    const nextNumber = Number(req.body?.nextLetterNumber);
    const defaultNomorPrefix =
      req.body?.defaultNomorPrefix !== undefined
        ? cleanText(req.body.defaultNomorPrefix, 120)
        : db.appSettings.defaultNomorPrefix;
    const defaultKotaTitimangsa =
      req.body?.defaultKotaTitimangsa !== undefined
        ? cleanText(req.body.defaultKotaTitimangsa, 80) || 'Garut'
        : db.appSettings.defaultKotaTitimangsa;

    if (!Number.isInteger(nextNumber) || nextNumber < 1 || nextNumber > 999999) {
      res.status(400).json({ error: 'Nomor urut berikutnya harus berupa bilangan bulat minimal 1.' });
      return;
    }

    db.appSettings.defaultNomorPrefix = defaultNomorPrefix;
    db.appSettings.defaultKotaTitimangsa = defaultKotaTitimangsa;
    db.appSettings.lastLetterNumber = nextNumber - 1;
    await persistDb();
    res.json({ appSettings: db.appSettings });
  });

  app.delete('/api/letter-archive/:id', requireAuth, async (req, res) => {
    const db = getDb();
    const idx = db.letterArchive.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Arsip surat tidak ditemukan.' });
      return;
    }
    const [removed] = db.letterArchive.splice(idx, 1);
    if (removed?.sourceType === 'pemanggilan' && removed.sourceRefId) {
      db.letters = db.letters.filter((l) => l.id !== removed.sourceRefId);
    }
    if (removed?.sourceType === 'bap' && removed.sourceRefId) {
      db.bapRecords = db.bapRecords.filter((b) => b.id !== removed.sourceRefId);
    }
    if (removed?.sourceType === 'konsultasi' && removed.sourceRefId) {
      db.consultations = db.consultations.filter((c) => c.id !== removed.sourceRefId);
    }
    if (removed && removed.sequenceNumber >= (db.appSettings.lastLetterNumber || 0)) {
      let maxSeq = 0;
      for (const a of db.letterArchive) {
        if (a.sequenceNumber > maxSeq) maxSeq = a.sequenceNumber;
      }
      for (const l of db.letters) {
        const s = parseNomorUrutSequence(l.nomorSurat);
        if (s > maxSeq) maxSeq = s;
      }
      db.appSettings.lastLetterNumber = maxSeq;
    }
    await persistDb();
    res.json({ ok: true, lastLetterNumber: db.appSettings.lastLetterNumber });
  });

  app.post('/api/letter-archive/bulk-delete', requireAuth, async (req, res) => {
    const rawIds: unknown[] = Array.isArray(req.body?.ids) ? req.body.ids : [];
    const ids = new Set(
      rawIds.filter((x): x is string => typeof x === 'string' && x.trim().length > 0),
    );
    if (ids.size === 0) {
      res.status(400).json({ error: 'Pilih minimal satu arsip surat untuk dihapus.' });
      return;
    }

    const db = getDb();
    const removedItems = db.letterArchive.filter((a) => ids.has(a.id));
    if (removedItems.length === 0) {
      res.status(404).json({ error: 'Arsip surat yang dipilih tidak ditemukan.' });
      return;
    }

    db.letterArchive = db.letterArchive.filter((a) => !ids.has(a.id));

    const pemanggilanRefIds = new Set(
      removedItems
        .filter((a) => a.sourceType === 'pemanggilan' && a.sourceRefId)
        .map((a) => a.sourceRefId as string),
    );
    const bapRefIds = new Set(
      removedItems
        .filter((a) => a.sourceType === 'bap' && a.sourceRefId)
        .map((a) => a.sourceRefId as string),
    );
    const konsultasiRefIds = new Set(
      removedItems
        .filter((a) => a.sourceType === 'konsultasi' && a.sourceRefId)
        .map((a) => a.sourceRefId as string),
    );

    if (pemanggilanRefIds.size > 0) {
      db.letters = db.letters.filter((l) => !pemanggilanRefIds.has(l.id));
    }
    if (bapRefIds.size > 0) {
      db.bapRecords = db.bapRecords.filter((b) => !bapRefIds.has(b.id));
    }
    if (konsultasiRefIds.size > 0) {
      db.consultations = db.consultations.filter((c) => !konsultasiRefIds.has(c.id));
    }

    let maxSeq = 0;
    for (const a of db.letterArchive) {
      if (a.sequenceNumber > maxSeq) maxSeq = a.sequenceNumber;
    }
    for (const l of db.letters) {
      const s = parseNomorUrutSequence(l.nomorSurat);
      if (s > maxSeq) maxSeq = s;
    }
    db.appSettings.lastLetterNumber = maxSeq;

    await persistDb();
    res.json({
      deletedCount: removedItems.length,
      lastLetterNumber: db.appSettings.lastLetterNumber,
      letterArchive: db.letterArchive,
      letters: db.letters,
      bapRecords: db.bapRecords,
      consultations: db.consultations,
    });
  });

  // --- Menu BAP (Berita Acara Pemeriksaan) + Auto Arsip Surat ---
  app.post('/api/bap-records', requireAuth, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const tanggal = cleanText(req.body?.tanggal, 20);
    const tempat = cleanText(req.body?.tempat, 160) || 'MT Tonjongsari';
    const waktu = cleanText(req.body?.waktu, 15);
    const studentId = cleanText(req.body?.studentId, 120);
    const violationId = cleanText(req.body?.violationId, 120);
    const keterangan = cleanText(req.body?.keterangan, 1500);
    const rawNomorInput = cleanText(req.body?.nomorSurat, 80);
    const signatureDataUrl =
      typeof req.body?.signatureDataUrl === 'string' ? req.body.signatureDataUrl : '';
    const makerConfirmed = Boolean(req.body?.makerConfirmed);
    const makerSignatureDataUrl =
      makerConfirmed && typeof req.body?.makerSignatureDataUrl === 'string'
        ? req.body.makerSignatureDataUrl
        : '';
    const hideBpBk = Boolean(req.body?.hideBpBk);
    const hideWaliKelas = Boolean(req.body?.hideWaliKelas);
    const reqWaliName = cleanText(req.body?.waliKelasName, 160);
    const reqWaliNuptk = cleanText(req.body?.waliKelasNuptk, 80);
    const waliKelasSignatureDataUrl =
      !hideWaliKelas && typeof req.body?.waliKelasSignatureDataUrl === 'string'
        ? req.body.waliKelasSignatureDataUrl
        : '';

    if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
      res.status(400).json({ error: 'Format hari/tanggal tidak valid (YYYY-MM-DD).' });
      return;
    }
    if (!waktu) {
      res.status(400).json({ error: 'Waktu pemeriksaan wajib diisi.' });
      return;
    }
    const student = resolveStudentRecord(db.students, studentId);
    const linkedViolation = violationId
      ? db.violations.find((v) => v.id === violationId)
      : db.violations.find((v) => v.studentId === studentId);
    if (!student && !linkedViolation) {
      res.status(400).json({ error: 'Nama siswa wajib dipilih dari Data Siswa.' });
      return;
    }
    if (!keterangan) {
      res.status(400).json({ error: 'Keterangan BAP wajib diisi.' });
      return;
    }
    if (
      (signatureDataUrl !== '' &&
        (signatureDataUrl.length > 600_000 ||
          !/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(signatureDataUrl))) ||
      (makerSignatureDataUrl !== '' &&
        (makerSignatureDataUrl.length > 600_000 ||
          !/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(makerSignatureDataUrl))) ||
      (waliKelasSignatureDataUrl !== '' &&
        (waliKelasSignatureDataUrl.length > 600_000 ||
          !/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(
            waliKelasSignatureDataUrl,
          )))
    ) {
      res.status(400).json({ error: 'Format tanda tangan digital tidak valid.' });
      return;
    }

    let currentMaxSeq = Math.max(0, Number(db.appSettings.lastLetterNumber) || 0);
    for (const a of db.letterArchive) {
      if (a.sequenceNumber > currentMaxSeq) currentMaxSeq = a.sequenceNumber;
    }
    for (const l of db.letters) {
      const s = parseNomorUrutSequence(l.nomorSurat);
      if (s > currentMaxSeq) currentMaxSeq = s;
    }

    const rawNomorUrut = rawNomorInput || formatSequenceUrut(currentMaxSeq + 1);
    const parsedSeq = parseNomorUrutSequence(rawNomorUrut) || currentMaxSeq + 1;
    const formattedNomor = formatOfficialNomorSurat(
      rawNomorUrut,
      db.appSettings.defaultNomorPrefix,
      'BAP',
    );

    const nowIso = new Date().toISOString();
    const actorName = req.authFullName || req.auth?.username || 'Admin';
    const officerName = db.schoolProfile.namaBpBk || actorName;
    const officerNuptk = db.schoolProfile.nuptkBpBk || '';

    const resolvedName = student?.nama || linkedViolation?.studentSnapshot.nama || '-';
    const resolvedClass = student?.paralel || linkedViolation?.studentSnapshot.kelas || '-';
    const resolvedAyah = student?.ayahKandung || linkedViolation?.studentSnapshot.ayah || '-';
    const resolvedIbu = student?.ibuKandung || linkedViolation?.studentSnapshot.ibu || '-';
    const resolvedAlamat = student?.alamatKp || linkedViolation?.studentSnapshot.alamat || '-';

    const matchedWk = db.waliKelas.find(
      (w) => normalizeClassKey(w.kelas) === normalizeClassKey(resolvedClass),
    );
    const waliKelasName = reqWaliName || matchedWk?.namaGuru || '';
    const waliKelasNuptk = reqWaliNuptk || matchedWk?.nuptk || '';

    const bapRecord: StandaloneBapRecord = {
      id: `bap-${crypto.randomUUID()}`,
      ...(violationId ? { violationId } : {}),
      sequenceNumber: parsedSeq,
      rawNomorUrut,
      nomorSurat: formattedNomor,
      tanggal,
      tempat,
      waktu,
      studentId: student?.id || linkedViolation?.studentId || studentId,
      nama: resolvedName,
      kelas: resolvedClass,
      ayah: resolvedAyah,
      ibu: resolvedIbu,
      alamat: resolvedAlamat,
      keterangan,
      ...(makerConfirmed ? { makerConfirmed: true } : {}),
      ...(makerSignatureDataUrl ? { makerSignatureDataUrl } : {}),
      ...(!hideBpBk && signatureDataUrl ? { signatureDataUrl } : {}),
      officerName,
      ...(officerNuptk ? { officerNuptk } : {}),
      ...(waliKelasName ? { waliKelasName } : {}),
      ...(waliKelasNuptk ? { waliKelasNuptk } : {}),
      ...(!hideWaliKelas && waliKelasSignatureDataUrl ? { waliKelasSignatureDataUrl } : {}),
      ...(hideBpBk ? { hideBpBk: true } : {}),
      ...(hideWaliKelas ? { hideWaliKelas: true } : {}),
      createdByName: actorName,
      createdAt: nowIso,
    };

    const archived: ArchivedLetterRecord = {
      id: `arc-bap-${bapRecord.id}`,
      sequenceNumber: parsedSeq,
      rawNomorUrut,
      nomorSurat: formattedNomor,
      tanggal,
      waktu,
      nama: resolvedName,
      kelas: resolvedClass,
      studentId: bapRecord.studentId,
      statusSurat: 'Keluar',
      perihal: `Berita Acara Pemeriksaan (${resolvedName})`,
      sourceType: 'bap',
      sourceRefId: bapRecord.id,
      keterangan: `${tempat} · ${keterangan}`,
      bapData: {
        standalone: bapRecord,
        nomorSurat: formattedNomor,
      },
      createdByName: actorName,
      createdAt: nowIso,
    };

    if (parsedSeq > (db.appSettings.lastLetterNumber || 0)) {
      db.appSettings.lastLetterNumber = parsedSeq;
    }

    db.bapRecords.unshift(bapRecord);
    db.letterArchive.unshift(archived);
    await persistDb();
    res.status(201).json({
      bapRecord,
      archivedLetter: archived,
      lastLetterNumber: db.appSettings.lastLetterNumber,
    });
  });

  app.delete('/api/bap-records/:id', requireAuth, async (req, res) => {
    const db = getDb();
    const idx = db.bapRecords.findIndex((b) => b.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Data BAP tidak ditemukan.' });
      return;
    }
    const [removedBap] = db.bapRecords.splice(idx, 1);
    db.letterArchive = db.letterArchive.filter(
      (a) => !(a.sourceType === 'bap' && a.sourceRefId === req.params.id),
    );
    if (removedBap && removedBap.sequenceNumber >= (db.appSettings.lastLetterNumber || 0)) {
      let maxSeq = 0;
      for (const a of db.letterArchive) {
        if (a.sequenceNumber > maxSeq) maxSeq = a.sequenceNumber;
      }
      for (const l of db.letters) {
        const s = parseNomorUrutSequence(l.nomorSurat);
        if (s > maxSeq) maxSeq = s;
      }
      db.appSettings.lastLetterNumber = maxSeq;
    }
    await persistDb();
    res.json({ ok: true, lastLetterNumber: db.appSettings.lastLetterNumber });
  });

  // --- Menu Konsultasi Siswa (Terpisah dari Pelanggaran Siswa) + Auto Arsip Surat ---
  app.post('/api/consultations', requireAuth, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const tanggal = cleanText(req.body?.tanggal, 20);
    const tempat = cleanText(req.body?.tempat, 160) || 'MT Tonjongsari';
    const waktu = cleanText(req.body?.waktu, 15);
    const studentId = cleanText(req.body?.studentId, 120);
    const keterangan = cleanText(req.body?.keterangan, 2500);
    const rawNomorInput = cleanText(req.body?.nomorSurat, 80);
    const signatureDataUrl =
      typeof req.body?.signatureDataUrl === 'string' ? req.body.signatureDataUrl : '';
    const makerConfirmed = Boolean(req.body?.makerConfirmed);
    const makerSignatureDataUrl =
      makerConfirmed && typeof req.body?.makerSignatureDataUrl === 'string'
        ? req.body.makerSignatureDataUrl
        : '';
    const hideBpBk = Boolean(req.body?.hideBpBk);
    const hideWaliKelas = Boolean(req.body?.hideWaliKelas);
    const reqWaliName = cleanText(req.body?.waliKelasName, 160);
    const reqWaliNuptk = cleanText(req.body?.waliKelasNuptk, 80);
    const waliKelasSignatureDataUrl =
      !hideWaliKelas && typeof req.body?.waliKelasSignatureDataUrl === 'string'
        ? req.body.waliKelasSignatureDataUrl
        : '';

    if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
      res.status(400).json({ error: 'Format hari/tanggal tidak valid (YYYY-MM-DD).' });
      return;
    }
    if (!waktu) {
      res.status(400).json({ error: 'Waktu konsultasi wajib diisi.' });
      return;
    }
    const student = resolveStudentRecord(db.students, studentId);
    if (!student) {
      res.status(400).json({ error: 'Nama siswa wajib dipilih dari Data Siswa.' });
      return;
    }
    if (!keterangan) {
      res.status(400).json({ error: 'Keterangan konsultasi wajib diisi.' });
      return;
    }
    if (
      (signatureDataUrl !== '' &&
        (signatureDataUrl.length > 600_000 ||
          !/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(signatureDataUrl))) ||
      (makerSignatureDataUrl !== '' &&
        (makerSignatureDataUrl.length > 600_000 ||
          !/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(
            makerSignatureDataUrl,
          ))) ||
      (waliKelasSignatureDataUrl !== '' &&
        (waliKelasSignatureDataUrl.length > 600_000 ||
          !/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(
            waliKelasSignatureDataUrl,
          )))
    ) {
      res.status(400).json({ error: 'Format tanda tangan digital tidak valid.' });
      return;
    }

    let currentMaxSeq = Math.max(0, Number(db.appSettings.lastLetterNumber) || 0);
    for (const a of db.letterArchive) {
      if (a.sequenceNumber > currentMaxSeq) currentMaxSeq = a.sequenceNumber;
    }
    for (const l of db.letters) {
      const s = parseNomorUrutSequence(l.nomorSurat);
      if (s > currentMaxSeq) currentMaxSeq = s;
    }

    const rawNomorUrut = rawNomorInput || formatSequenceUrut(currentMaxSeq + 1);
    const parsedSeq = parseNomorUrutSequence(rawNomorUrut) || currentMaxSeq + 1;
    const formattedNomor = formatOfficialNomorSurat(
      rawNomorUrut,
      db.appSettings.defaultNomorPrefix,
      'KONS',
    );

    const nowIso = new Date().toISOString();
    const actorName = req.authFullName || req.auth?.username || 'Admin';
    const officerName = db.schoolProfile.namaBpBk || actorName;
    const officerNuptk = db.schoolProfile.nuptkBpBk || '';

    const matchedWk = db.waliKelas.find(
      (w) => normalizeClassKey(w.kelas) === normalizeClassKey(student.paralel),
    );
    const waliKelasName = reqWaliName || matchedWk?.namaGuru || '';
    const waliKelasNuptk = reqWaliNuptk || matchedWk?.nuptk || '';

    const consultation: ConsultationRecord = {
      id: `kons-${crypto.randomUUID()}`,
      sequenceNumber: parsedSeq,
      rawNomorUrut,
      nomorSurat: formattedNomor,
      tanggal,
      tempat,
      waktu,
      studentId: student.id,
      nama: student.nama,
      kelas: student.paralel || '-',
      ayah: student.ayahKandung || '-',
      ibu: student.ibuKandung || '-',
      alamat: student.alamatKp || '-',
      keterangan,
      ...(makerConfirmed ? { makerConfirmed: true } : {}),
      ...(makerSignatureDataUrl ? { makerSignatureDataUrl } : {}),
      ...(!hideBpBk && signatureDataUrl ? { signatureDataUrl } : {}),
      officerName,
      ...(officerNuptk ? { officerNuptk } : {}),
      ...(waliKelasName ? { waliKelasName } : {}),
      ...(waliKelasNuptk ? { waliKelasNuptk } : {}),
      ...(!hideWaliKelas && waliKelasSignatureDataUrl ? { waliKelasSignatureDataUrl } : {}),
      ...(hideBpBk ? { hideBpBk: true } : {}),
      ...(hideWaliKelas ? { hideWaliKelas: true } : {}),
      createdByName: actorName,
      createdAt: nowIso,
    };

    const archived: ArchivedLetterRecord = {
      id: `arc-kons-${consultation.id}`,
      sequenceNumber: parsedSeq,
      rawNomorUrut,
      nomorSurat: formattedNomor,
      tanggal,
      waktu,
      nama: student.nama,
      kelas: student.paralel || '-',
      studentId: student.id,
      statusSurat: 'Keluar',
      perihal: `Berita Acara Konsultasi Siswa (${student.nama})`,
      sourceType: 'konsultasi',
      sourceRefId: consultation.id,
      keterangan: `${tempat} · ${keterangan}`,
      konsultasiData: consultation,
      createdByName: actorName,
      createdAt: nowIso,
    };

    if (parsedSeq > (db.appSettings.lastLetterNumber || 0)) {
      db.appSettings.lastLetterNumber = parsedSeq;
    }

    db.consultations.unshift(consultation);
    db.letterArchive.unshift(archived);
    await persistDb();
    res.status(201).json({
      consultation,
      archivedLetter: archived,
      lastLetterNumber: db.appSettings.lastLetterNumber,
    });
  });

  app.delete('/api/consultations/:id', requireAuth, async (req, res) => {
    const db = getDb();
    const idx = db.consultations.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Data konsultasi siswa tidak ditemukan.' });
      return;
    }
    const [removed] = db.consultations.splice(idx, 1);
    db.letterArchive = db.letterArchive.filter(
      (a) => !(a.sourceType === 'konsultasi' && a.sourceRefId === req.params.id),
    );
    if (removed && removed.sequenceNumber >= (db.appSettings.lastLetterNumber || 0)) {
      let maxSeq = 0;
      for (const a of db.letterArchive) {
        if (a.sequenceNumber > maxSeq) maxSeq = a.sequenceNumber;
      }
      for (const l of db.letters) {
        const s = parseNomorUrutSequence(l.nomorSurat);
        if (s > maxSeq) maxSeq = s;
      }
      db.appSettings.lastLetterNumber = maxSeq;
    }
    await persistDb();
    res.json({ ok: true, lastLetterNumber: db.appSettings.lastLetterNumber });
  });

  // --- Transkripsi & Resume Otomatis Voice Note (Gemini Server-Side + Speech Fallback) ---
  app.post('/api/voice-note/resume', requireAuth, async (req, res) => {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    const contextType = req.body?.context === 'konsultasi' ? 'konsultasi' : 'bap';
    const studentName = cleanText(req.body?.studentName, 140);
    const hintTranscript = cleanText(req.body?.hintTranscript, 8000);

    const normalizeTranscript = (raw: string): string => {
      const cleaned = raw.replace(/\s+/g, ' ').trim();
      if (!cleaned) return '';
      const capitalized = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
      return /[.!?]$/.test(capitalized) ? capitalized : `${capitalized}.`;
    };

    const buildFallbackSummary = (rawTranscript: string): string => {
      const normalized = normalizeTranscript(rawTranscript);
      if (!normalized) return '';
      const prefix =
        contextType === 'konsultasi'
          ? `Berdasarkan hasil konsultasi${studentName ? ` bersama ${studentName}` : ''}, diperoleh keterangan sebagai berikut: `
          : `Berdasarkan hasil pemeriksaan (BAP)${studentName ? ` terhadap ${studentName}` : ''}, diperoleh keterangan sebagai berikut: `;
      return `${prefix}${normalized}`;
    };

    const rawMime = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim() : '';
    const baseMime = rawMime.split(';')[0].trim().toLowerCase();
    const audioBase64 = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64.trim() : '';

    if (!apiKey) {
      if (hintTranscript) {
        const transcript = normalizeTranscript(hintTranscript);
        const summary = buildFallbackSummary(transcript);
        res.json({ transcript, summary, mode: 'speech_fallback' });
        return;
      }
      res.status(503).json({
        error:
          'Layanan transkripsi file audio di server belum aktif (GEMINI_API_KEY belum tersedia). Gunakan tombol Rekam Voice Note langsung di browser Chrome/Edge agar ucapan otomatis diketik ulang.',
      });
      return;
    }

    const allowedAudioMimes = new Set([
      'audio/webm',
      'audio/mp4',
      'audio/m4a',
      'audio/x-m4a',
      'audio/ogg',
      'audio/wav',
      'audio/x-wav',
      'audio/mpeg',
      'audio/mp3',
      'audio/aac',
    ]);
    if (!allowedAudioMimes.has(baseMime)) {
      if (hintTranscript) {
        const transcript = normalizeTranscript(hintTranscript);
        res.json({ transcript, summary: buildFallbackSummary(transcript), mode: 'speech_fallback' });
        return;
      }
      res.status(400).json({
        error: 'Format audio tidak didukung. Gunakan rekaman mikrofon atau file MP3/WAV/M4A/WEBM/OGG.',
      });
      return;
    }

    if (
      !audioBase64 ||
      audioBase64.length > 5_500_000 ||
      !/^[A-Za-z0-9+/=]+$/.test(audioBase64)
    ) {
      if (hintTranscript) {
        const transcript = normalizeTranscript(hintTranscript);
        res.json({ transcript, summary: buildFallbackSummary(transcript), mode: 'speech_fallback' });
        return;
      }
      res.status(400).json({
        error: 'Data audio tidak valid atau melebihi batas ukuran maksimal (~4 MB).',
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const transcriptionResponse = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: baseMime,
                data: audioBase64,
              },
            },
            {
              text: 'Transkripsikan rekaman suara percakapan bimbingan dan konseling sekolah ini ke dalam bahasa Indonesia secara akurat, lengkap, bertanda baca rapi, dan sesuai persis dengan apa yang dibicarakan.',
            },
          ],
        },
      });

      const rawAiTranscript = (transcriptionResponse.text || '').trim();
      const transcript = normalizeTranscript(rawAiTranscript || hintTranscript);
      if (!transcript) {
        res.status(422).json({
          error: 'Suara tidak terdeteksi atau terlalu pelan untuk ditranskripsikan. Silakan coba rekam ulang.',
        });
        return;
      }

      const contextLabel =
        contextType === 'konsultasi'
          ? 'Berita Acara Konsultasi Siswa (Bimbingan Konseling non-pelanggaran)'
          : 'Berita Acara Pemeriksaan (BAP) Pelanggaran Siswa';

      const summaryPrompt = `Anda adalah asisten administrasi Bimbingan & Konseling (BP/BK) madrasah/sekolah di Indonesia.
Tugas Anda: Buat RESUME / RANGKUMAN RESMI dalam Bahasa Indonesia baku untuk kolom Keterangan pada dokumen ${contextLabel}${studentName ? ` atas nama siswa ${studentName}` : ''}.

Aturan penulisan:
1. Tulis langsung ringkasan yang padat, jelas, objektif, dan formal (1–2 paragraf singkat) berdasarkan transkrip berikut.
2. Cantumkan pokok permasalahan/topik pembicaraan, hasil pemeriksaan/konseling, pernyataan atau komitmen siswa, dan rencana tindak lanjut apabila disebutkan dalam rekaman.
3. Jangan mengarang fakta yang tidak ada dalam transkrip. Jangan beri salam pembuka atau penjelasan meta.

Transkrip rekaman suara:
"""
${transcript}
"""`;

      const resumeResponse = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: summaryPrompt,
      });

      const summary = (resumeResponse.text || '').trim() || buildFallbackSummary(transcript);
      res.json({ transcript, summary, mode: 'ai' });
    } catch (err) {
      console.error('Voice note resume failed:', err);
      if (hintTranscript) {
        const transcript = normalizeTranscript(hintTranscript);
        res.json({
          transcript,
          summary: buildFallbackSummary(transcript),
          mode: 'speech_fallback',
        });
        return;
      }
      const message =
        err instanceof Error ? err.message : 'Gagal memproses transkripsi dan resume suara.';
      res.status(502).json({ error: `Gagal memproses voice note: ${message}` });
    }
  });

  // --- Guest Attendance (Daftar Hadir Tamu) ---
  app.post('/api/guest-attendance', requireAuth, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const tanggal = cleanText(req.body?.tanggal, 20);
    const waktu = cleanText(req.body?.waktu, 15);
    const rawSource = req.body?.sourceType;
    const sourceType: GuestAttendanceRecord['sourceType'] =
      rawSource === 'siswa' ? 'siswa' : rawSource === 'manual' ? 'manual' : 'selain_siswa';
    const tujuan = cleanText(req.body?.tujuan, 400);
    const signatureDataUrl =
      typeof req.body?.signatureDataUrl === 'string' ? req.body.signatureDataUrl : '';

    if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
      res.status(400).json({ error: 'Format tanggal tidak valid (YYYY-MM-DD).' });
      return;
    }
    if (!waktu) {
      res.status(400).json({ error: 'Waktu kunjungan wajib diisi.' });
      return;
    }
    if (!tujuan) {
      res.status(400).json({ error: 'Keperluan kunjungan wajib diisi.' });
      return;
    }
    if (
      !signatureDataUrl ||
      signatureDataUrl.length > 600_000 ||
      !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(signatureDataUrl)
    ) {
      res.status(400).json({ error: 'Tanda tangan digital wajib diisi dengan format yang valid.' });
      return;
    }

    let nama = cleanText(req.body?.nama, 160);
    let pekerjaan = cleanText(req.body?.pekerjaan, 120);
    let kelas = cleanText(req.body?.kelas, 60);
    let studentId: string | undefined;
    let tindakLanjut: string | undefined;
    let ayah: string | undefined;
    let ibu: string | undefined;
    let yangHadir: GuestAttendeeRelation | undefined;
    let namaWali: string | undefined;
    let namaYangHadir: string | undefined;

    if (sourceType === 'siswa') {
      const sid = cleanText(req.body?.studentId, 120);
      const student = resolveStudentRecord(db.students, sid);
      if (!student) {
        res.status(400).json({ error: 'Nama siswa harus dipilih dari daftar data siswa.' });
        return;
      }
      studentId = student.id;
      nama = student.nama;
      pekerjaan = 'Siswa';
      kelas = student.paralel || '-';
      tindakLanjut = cleanText(req.body?.tindakLanjut, 400);
    } else if (sourceType === 'selain_siswa') {
      const sid = cleanText(req.body?.studentId, 120);
      const student = resolveStudentRecord(db.students, sid);
      if (!student) {
        res.status(400).json({ error: 'Nama siswa harus dipilih dari daftar data siswa.' });
        return;
      }
      const rawRelation = req.body?.yangHadir;
      if (rawRelation !== 'Ayah' && rawRelation !== 'Ibu' && rawRelation !== 'Wali') {
        res.status(400).json({ error: 'Pilih yang hadir: Ayah, Ibu, atau Wali.' });
        return;
      }
      yangHadir = rawRelation;
      studentId = student.id;
      nama = student.nama;
      kelas = student.paralel || '-';
      ayah = student.ayahKandung || '-';
      ibu = student.ibuKandung || '-';

      if (yangHadir === 'Wali') {
        const cleanWali = cleanText(req.body?.namaWali, 160);
        if (!cleanWali) {
          res.status(400).json({ error: 'Nama wali wajib diisi karena memilih Wali.' });
          return;
        }
        namaWali = cleanWali;
        namaYangHadir = cleanWali;
        pekerjaan = `Wali (${cleanWali})`;
      } else if (yangHadir === 'Ayah') {
        namaYangHadir = student.ayahKandung || 'Ayah';
        pekerjaan = 'Ayah';
      } else {
        namaYangHadir = student.ibuKandung || 'Ibu';
        pekerjaan = 'Ibu';
      }
    } else {
      if (!nama) {
        res.status(400).json({ error: 'Nama tamu wajib diisi.' });
        return;
      }
      if (!pekerjaan) {
        res.status(400).json({ error: 'Pekerjaan tamu wajib diisi.' });
        return;
      }
    }

    const record: GuestAttendanceRecord = {
      id: `tamu-${crypto.randomUUID()}`,
      tanggal,
      waktu,
      sourceType,
      studentId,
      nama,
      pekerjaan,
      kelas: kelas || '-',
      tujuan,
      ...(tindakLanjut !== undefined ? { tindakLanjut } : {}),
      ...(ayah !== undefined ? { ayah } : {}),
      ...(ibu !== undefined ? { ibu } : {}),
      ...(yangHadir !== undefined ? { yangHadir } : {}),
      ...(namaWali !== undefined ? { namaWali } : {}),
      ...(namaYangHadir !== undefined ? { namaYangHadir } : {}),
      signatureDataUrl,
      recordedByName: req.authFullName || req.auth?.username || 'Admin',
      createdAt: new Date().toISOString(),
    };

    db.guestAttendance.unshift(record);
    await persistDb();
    res.status(201).json({ record });
  });

  app.delete('/api/guest-attendance/:id', requireAuth, async (req, res) => {
    const db = getDb();
    const idx = db.guestAttendance.findIndex((g) => g.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Data daftar hadir tamu tidak ditemukan.' });
      return;
    }
    db.guestAttendance.splice(idx, 1);
    await persistDb();
    res.json({ ok: true });
  });

  // --- Profil Sekolah (Admin only for update) ---
  app.put('/api/school-profile', requireAdmin, async (req, res) => {
    const body = req.body as Partial<SchoolProfile>;
    if (
      (body.kopSekolahDataUrl !== undefined && !isValidImageDataUrl(body.kopSekolahDataUrl)) ||
      (body.logoDataUrl !== undefined && !isValidImageDataUrl(body.logoDataUrl)) ||
      (body.stempelTtdDataUrl !== undefined && !isValidImageDataUrl(body.stempelTtdDataUrl))
    ) {
      res.status(400).json({ error: 'Format gambar harus JPG/PNG/WEBP dan maksimal ~2 MB.' });
      return;
    }

    const db = getDb();
    const current = db.schoolProfile;
    db.schoolProfile = {
      namaMadrasah: body.namaMadrasah !== undefined ? cleanText(body.namaMadrasah, 160) : current.namaMadrasah,
      kopSekolahDataUrl: body.kopSekolahDataUrl !== undefined ? body.kopSekolahDataUrl : current.kopSekolahDataUrl,
      logoDataUrl: body.logoDataUrl !== undefined ? body.logoDataUrl : current.logoDataUrl,
      stempelTtdDataUrl: body.stempelTtdDataUrl !== undefined ? body.stempelTtdDataUrl : current.stempelTtdDataUrl,
      namaKepala: body.namaKepala !== undefined ? cleanText(body.namaKepala, 140) : current.namaKepala,
      nuptkKepala: body.nuptkKepala !== undefined ? cleanText(body.nuptkKepala, 80) : current.nuptkKepala,
      namaKesiswaan: body.namaKesiswaan !== undefined ? cleanText(body.namaKesiswaan, 140) : current.namaKesiswaan,
      nuptkKesiswaan: body.nuptkKesiswaan !== undefined ? cleanText(body.nuptkKesiswaan, 80) : current.nuptkKesiswaan,
      namaBpBk: body.namaBpBk !== undefined ? cleanText(body.namaBpBk, 140) : current.namaBpBk,
      nuptkBpBk: body.nuptkBpBk !== undefined ? cleanText(body.nuptkBpBk, 80) : current.nuptkBpBk,
    };

    await persistDb();
    res.json({ schoolProfile: db.schoolProfile });
  });

  // --- Setting Aplikasi (Admin only for update) ---
  app.put('/api/app-settings', requireAdmin, async (req, res) => {
    const body = req.body as Partial<AppSettings>;
    if (body.appLogoDataUrl !== undefined && !isValidImageDataUrl(body.appLogoDataUrl)) {
      res.status(400).json({ error: 'Format logo aplikasi harus JPG/PNG/WEBP dan maksimal ~2 MB.' });
      return;
    }
    if (body.accentColor !== undefined && !isValidAccentColor(body.accentColor)) {
      res.status(400).json({ error: 'Pilihan warna aksen tidak valid.' });
      return;
    }
    if (body.wallpaperPreset !== undefined && !isValidWallpaperPreset(body.wallpaperPreset)) {
      res.status(400).json({ error: 'Pilihan wallpaper tidak valid.' });
      return;
    }
    if (
      body.interactiveTheme !== undefined &&
      !isValidInteractiveTheme(body.interactiveTheme)
    ) {
      res.status(400).json({ error: 'Pilihan tema interaktif tidak valid.' });
      return;
    }
    if (body.customWallpaperColor !== undefined && !isValidHexColor(body.customWallpaperColor)) {
      res.status(400).json({ error: 'Kode warna wallpaper terang harus format hex (#RRGGBB).' });
      return;
    }
    if (
      body.customDarkWallpaperColor !== undefined &&
      !isValidHexColor(body.customDarkWallpaperColor)
    ) {
      res.status(400).json({ error: 'Kode warna wallpaper redup harus format hex (#RRGGBB).' });
      return;
    }

    const db = getDb();
    const cur = db.appSettings;
    const nextName = body.appName !== undefined ? cleanText(body.appName, 80) : cur.appName;
    if (!nextName) {
      res.status(400).json({ error: 'Nama aplikasi tidak boleh kosong.' });
      return;
    }

    db.appSettings = {
      appName: nextName,
      appSubtitle:
        body.appSubtitle !== undefined ? cleanText(body.appSubtitle, 180) : cur.appSubtitle,
      sidebarTagline:
        body.sidebarTagline !== undefined ? cleanText(body.sidebarTagline, 60) : cur.sidebarTagline,
      appLogoDataUrl:
        body.appLogoDataUrl !== undefined ? body.appLogoDataUrl : cur.appLogoDataUrl,
      accentColor: body.accentColor ?? cur.accentColor,
      wallpaperPreset: body.wallpaperPreset ?? cur.wallpaperPreset,
      interactiveTheme: body.interactiveTheme ?? cur.interactiveTheme ?? 'klasik',
      customWallpaperColor: body.customWallpaperColor
        ? body.customWallpaperColor.trim()
        : cur.customWallpaperColor,
      customDarkWallpaperColor: body.customDarkWallpaperColor
        ? body.customDarkWallpaperColor.trim()
        : cur.customDarkWallpaperColor,
      defaultKotaTitimangsa:
        body.defaultKotaTitimangsa !== undefined
          ? cleanText(body.defaultKotaTitimangsa, 80) || 'Garut'
          : cur.defaultKotaTitimangsa,
      defaultNomorPrefix:
        body.defaultNomorPrefix !== undefined
          ? cleanText(body.defaultNomorPrefix, 120)
          : cur.defaultNomorPrefix,
      lastLetterNumber:
        typeof body.lastLetterNumber === 'number' &&
        Number.isInteger(body.lastLetterNumber) &&
        body.lastLetterNumber >= 0
          ? body.lastLetterNumber
          : cur.lastLetterNumber || 0,
      footerText: body.footerText !== undefined ? cleanText(body.footerText, 120) : cur.footerText,
      copyrightText:
        body.copyrightText !== undefined ? cleanText(body.copyrightText, 160) : cur.copyrightText || '',
    };

    await persistDb();
    res.json({ appSettings: db.appSettings });
  });

  // --- Pengaturan Batas SP / Dokumen Perjanjian ---
  app.put('/api/sp-rules', requireAuth, async (req, res) => {
    const body = req.body as Partial<SpRulesConfig>;
    const categories: ViolationCategory[] = ['Ringan', 'Sedang', 'Berat'];
    const db = getDb();
    const nextRules: SpRulesConfig = {
      Ringan: { ...db.spRules.Ringan },
      Sedang: { ...db.spRules.Sedang },
      Berat: { ...db.spRules.Berat },
    };

    for (const cat of categories) {
      const incoming = body?.[cat];
      if (!incoming) continue;
      const sp1 = Number(incoming.sp1);
      const sp2 = Number(incoming.sp2);
      const sp3 = Number(incoming.sp3);
      if (
        !Number.isInteger(sp1) ||
        !Number.isInteger(sp2) ||
        !Number.isInteger(sp3) ||
        sp1 < 1 ||
        sp2 < 1 ||
        sp3 < 1 ||
        sp1 > 100 ||
        sp2 > 100 ||
        sp3 > 100
      ) {
        res.status(400).json({
          error: `Batas SP pada kategori ${cat} harus berupa bilangan bulat antara 1 sampai 100.`,
        });
        return;
      }
      nextRules[cat] = { sp1, sp2, sp3 };
    }

    db.spRules = nextRules;
    await persistDb();
    res.json({ spRules: db.spRules });
  });

  // --- Static / Vite Mounting ---
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SANTOSA CARE+ server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
