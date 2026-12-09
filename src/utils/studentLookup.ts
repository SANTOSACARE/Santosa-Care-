import type { Student, ViolationRecord, WaliKelas } from '../types.ts';

export function normalizeClassCode(kelas?: string): string {
  return (kelas || '').trim().toUpperCase().replace(/\s+/g, '');
}

export function normalizePersonName(name?: string): string {
  return (name || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function getStudentTtl(stu?: Partial<Student> | null): string {
  if (!stu) return '-';
  const combined = (stu.ttl || [stu.tempatLahir, stu.tanggalLahir].filter(Boolean).join(', ')).trim();
  return combined || '-';
}

export function findWaliKelasMatch(
  waliKelas: WaliKelas[],
  kelas?: string,
): WaliKelas | null {
  const target = normalizeClassCode(kelas);
  if (!target) return null;
  return waliKelas.find((w) => normalizeClassCode(w.kelas) === target) || null;
}

export function findStudentMatch(
  students: Student[],
  studentId?: string,
  fallbackName?: string,
  fallbackClass?: string,
): Student | null {
  const cleanId = (studentId || '').trim();
  if (cleanId) {
    const direct = students.find((s) => s.id === cleanId);
    if (direct) return direct;

    // Fallback when Dasi re-sync shifted row suffix in id (e.g. stu-0136294060-1 vs stu-0136294060-2)
    const nisnFromId = cleanId.match(/^stu-(?:nisn-)?([0-9]{6,20})(?:-|$)/)?.[1];
    if (nisnFromId) {
      const byNisn = students.find((s) => s.nisn.trim() === nisnFromId);
      if (byNisn) return byNisn;
    }
  }

  const normName = normalizePersonName(fallbackName);
  if (!normName) return null;

  const normClass = normalizeClassCode(fallbackClass);
  if (normClass) {
    const byNameAndClass = students.find(
      (s) =>
        normalizePersonName(s.nama) === normName &&
        normalizeClassCode(s.paralel) === normClass,
    );
    if (byNameAndClass) return byNameAndClass;
  }

  const byNameMatches = students.filter((s) => normalizePersonName(s.nama) === normName);
  if (byNameMatches.length === 1) return byNameMatches[0];
  return byNameMatches[0] || null;
}

export function findExactTypedStudent(
  students: Student[],
  rawQuery: string,
): Student | null {
  const trimmed = rawQuery.trim();
  if (!trimmed) return null;

  const exactNisn = students.filter((s) => s.nisn.trim() !== '' && s.nisn.trim() === trimmed);
  if (exactNisn.length === 1) return exactNisn[0];

  const normName = normalizePersonName(trimmed);
  const exactNames = students.filter((s) => normalizePersonName(s.nama) === normName);
  if (exactNames.length === 1) return exactNames[0];

  return null;
}

export function filterStudentsByQuery(
  students: Student[],
  rawQuery: string,
): Student[] {
  const trimmed = rawQuery.trim();
  if (!trimmed) return students;

  const qLower = trimmed.toLowerCase();
  const qCompact = normalizeClassCode(trimmed).toLowerCase();

  const startsWithMatches: Student[] = [];
  const otherMatches: Student[] = [];

  for (const s of students) {
    const namaLower = s.nama.toLowerCase();
    const kelasLower = (s.paralel || '').toLowerCase();
    const kelasCompact = normalizeClassCode(s.paralel).toLowerCase();
    const nisnLower = (s.nisn || '').toLowerCase();
    const ayahLower = (s.ayahKandung || '').toLowerCase();
    const ibuLower = (s.ibuKandung || '').toLowerCase();

    if (
      namaLower.startsWith(qLower) ||
      (nisnLower !== '' && nisnLower.startsWith(qLower)) ||
      (qCompact !== '' && kelasCompact === qCompact)
    ) {
      startsWithMatches.push(s);
    } else if (
      namaLower.includes(qLower) ||
      kelasLower.includes(qLower) ||
      (qCompact !== '' && kelasCompact.includes(qCompact)) ||
      nisnLower.includes(qLower) ||
      ayahLower.includes(qLower) ||
      ibuLower.includes(qLower)
    ) {
      otherMatches.push(s);
    }
  }

  return [...startsWithMatches, ...otherMatches];
}

export function matchesViolationToStudent(
  v: ViolationRecord,
  stu: Student,
): boolean {
  if (v.studentId === stu.id) return true;
  if (normalizePersonName(v.studentSnapshot.nama) !== normalizePersonName(stu.nama)) {
    return false;
  }
  const vClass = normalizeClassCode(v.studentSnapshot.kelas);
  const sClass = normalizeClassCode(stu.paralel);
  if (vClass && sClass) {
    return vClass === sClass;
  }
  return true;
}
