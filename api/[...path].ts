import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApiApp } from '../server/app.ts';

const app = createApiApp();

interface VercelIncomingMessage extends IncomingMessage {
  url?: string;
  query?: Record<string, string | string[] | undefined>;
}

export default function handler(req: VercelIncomingMessage, res: ServerResponse) {
  const currentUrl = req.url || '/';

  // Normalize catch-all placeholder URLs if Vercel rewrites /api/* to /api/[...path]
  if (currentUrl.startsWith('/api/[...path]') || currentUrl === '/api' || currentUrl.startsWith('/api?')) {
    const parsed = new URL(currentUrl, 'http://localhost');
    const pathParam = req.query?.path ?? parsed.searchParams.getAll('path');
    const segments = Array.isArray(pathParam)
      ? pathParam.flatMap((s) => String(s).split('/').filter(Boolean))
      : pathParam
        ? String(pathParam).split('/').filter(Boolean)
        : [];
    parsed.searchParams.delete('path');
    parsed.searchParams.delete('...path');
    const remainingQs = parsed.searchParams.toString();
    req.url = `/api${segments.length > 0 ? `/${segments.join('/')}` : ''}${remainingQs ? `?${remainingQs}` : ''}`;
  } else if (!currentUrl.startsWith('/api')) {
    req.url = `/api${currentUrl.startsWith('/') ? currentUrl : `/${currentUrl}`}`;
  }

  return app(req as never, res as never);
}
