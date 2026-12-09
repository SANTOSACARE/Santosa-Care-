import type { ArchivedLetterRecord, SummonsLetter } from '../types.ts';

/**
 * Extracts a numeric sequence from user input like "005", "012/XI/2026", or "15".
 */
export function parseNomorUrutSequence(rawNomor: string): number {
  const cleaned = (rawNomor || '').trim();
  if (!cleaned) return 0;
  const leadingMatch = cleaned.match(/^0*(\d+)/);
  if (leadingMatch) {
    const num = Number.parseInt(leadingMatch[1], 10);
    return Number.isFinite(num) && num > 0 ? num : 0;
  }
  return 0;
}

/**
 * Formats an integer sequence as 3+ digit zero-padded string, e.g., 1 -> "001", 12 -> "012".
 */
export function formatSequenceUrut(seq: number): string {
  const safe = Math.max(1, Math.floor(seq || 1));
  return String(safe).padStart(3, '0');
}

/**
 * Computes the next available letter sequence number across all archived letters and configured counter.
 */
export function getNextLetterSequence(
  letterArchive: ArchivedLetterRecord[],
  lastLetterNumber = 0,
  legacyLetters: SummonsLetter[] = [],
): number {
  let maxSeq = Math.max(0, Math.floor(Number(lastLetterNumber) || 0));

  for (const item of letterArchive) {
    if (typeof item.sequenceNumber === 'number' && item.sequenceNumber > maxSeq) {
      maxSeq = item.sequenceNumber;
    } else if (item.rawNomorUrut) {
      const parsed = parseNomorUrutSequence(item.rawNomorUrut);
      if (parsed > maxSeq) maxSeq = parsed;
    }
  }

  for (const ltr of legacyLetters) {
    const parsed = parseNomorUrutSequence(ltr.nomorSurat);
    if (parsed > maxSeq) maxSeq = parsed;
  }

  return maxSeq + 1;
}

/**
 * Formats full official letter number with the sequential number ALWAYS at the front (awal):
 * - With subCode: "001/SPD/MTs.10.06.2.0012/PP.01.1/2026"
 * - Without subCode: "001/MTs.10.06.2.0012/PP.01.1/2026"
 */
export function formatOfficialNomorSurat(
  rawNomor: string,
  defaultPrefix: string,
  subCode?: string,
): string {
  const num = (rawNomor || '').trim() || '...';
  const cleanPrefix = (defaultPrefix || '').trim().replace(/^\/+|\/+$/g, '');
  const year = new Date().getFullYear();

  if (cleanPrefix && num.includes(cleanPrefix)) {
    return num;
  }

  if (subCode) {
    if (cleanPrefix) {
      return `${num}/${subCode}/${cleanPrefix}/${year}`;
    }
    return `${num}/${subCode}/${year}`;
  }

  if (cleanPrefix) {
    return `${num}/${cleanPrefix}/${year}`;
  }
  return num;
}
