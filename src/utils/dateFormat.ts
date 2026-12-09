const HARI_ID = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

const BULAN_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const BULAN_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

function parseYmdLocal(yyyyMmDd: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(yyyyMmDd)) return null;
  const [y, m, d] = yyyyMmDd.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (Number.isNaN(dt.getTime())) return null;
  return dt;
}

/** Formats YYYY-MM-DD as "dddd, dd/mm/yyyy", e.g., "Senin, 23/11/2026" */
export function formatHariTanggalSlash(yyyyMmDd: string): string {
  const dt = parseYmdLocal(yyyyMmDd);
  if (!dt) return yyyyMmDd || '-';
  const dayName = HARI_ID[dt.getDay()];
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  return `${dayName}, ${dd}/${mm}/${yyyy}`;
}

/** Formats YYYY-MM-DD as "Senin, 23 November 2026" */
export function formatHariTanggalLengkap(yyyyMmDd: string): string {
  const dt = parseYmdLocal(yyyyMmDd);
  if (!dt) return yyyyMmDd || '-';
  const dayName = HARI_ID[dt.getDay()];
  const dd = dt.getDate();
  const monthName = BULAN_ID[dt.getMonth()];
  const yyyy = dt.getFullYear();
  return `${dayName}, ${dd} ${monthName} ${yyyy}`;
}

/** Formats YYYY-MM-DD as "23/11/2026" */
export function formatShortSlashDate(yyyyMmDd: string): string {
  const dt = parseYmdLocal(yyyyMmDd);
  if (!dt) return yyyyMmDd || '-';
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

/** Formats a Date object for live header display */
export function formatLiveHeaderClock(date: Date): {
  dateText: string;
  dateShortText: string;
  timeText: string;
  timeShortText: string;
} {
  const dayName = HARI_ID[date.getDay()];
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const monthShort = BULAN_SHORT_ID[date.getMonth()];
  const yyyy = date.getFullYear();
  const yy = String(yyyy).slice(-2);
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  const sec = String(date.getSeconds()).padStart(2, '0');
  return {
    dateText: `${dayName}, ${dd} ${monthShort} ${yyyy}`,
    dateShortText: `${dd}/${mm}/${yy}`,
    timeText: `${hh}:${min}:${sec}`,
    timeShortText: `${hh}:${min}`,
  };
}

export function todayYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function nowHm(): string {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function formatTitimangsa(kota: string, yyyyMmDd: string): string {
  const safeKota = (kota || 'Garut').trim() || 'Garut';
  const dt = parseYmdLocal(yyyyMmDd);
  if (!dt) return todayTitimangsa(safeKota);
  const dd = dt.getDate();
  const month = BULAN_ID[dt.getMonth()];
  const yyyy = dt.getFullYear();
  return `${safeKota}, ${dd} ${month} ${yyyy}`;
}

export function todayTitimangsa(kota = 'Garut'): string {
  const now = new Date();
  const dd = now.getDate();
  const month = BULAN_ID[now.getMonth()];
  const yyyy = now.getFullYear();
  return `${kota}, ${dd} ${month} ${yyyy}`;
}
