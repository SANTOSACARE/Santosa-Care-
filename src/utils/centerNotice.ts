export type CenterNoticeVariant = 'success' | 'info' | 'error';

export interface CenterNoticePayload {
  id: number;
  title?: string;
  message: string;
  variant?: CenterNoticeVariant;
  durationMs: number;
}

export const CENTER_NOTICE_EVENT = 'santosa:center-notice';

let noticeSeq = 0;

export function showCenterNotice(
  message: string,
  options?: {
    title?: string;
    variant?: CenterNoticeVariant;
    durationMs?: number;
  },
): void {
  if (typeof window === 'undefined' || !message.trim()) return;
  noticeSeq += 1;
  const detail: CenterNoticePayload = {
    id: noticeSeq,
    message: message.trim(),
    title: options?.title,
    variant: options?.variant || 'success',
    durationMs: options?.durationMs ?? 2400,
  };
  window.dispatchEvent(new CustomEvent<CenterNoticePayload>(CENTER_NOTICE_EVENT, { detail }));
}
