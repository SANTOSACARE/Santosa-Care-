import type { CSSProperties } from 'react';
import type { InteractiveThemeKey } from '../types.ts';
import { BrandMark } from './BrandMark.tsx';
import { InteractiveBackdrop } from './InteractiveBackdrop.tsx';

interface LoadingPageProps {
  appName?: string;
  schoolName?: string;
  logoDataUrl?: string;
  statusText?: string;
  themeStyle?: CSSProperties;
  interactiveTheme?: InteractiveThemeKey;
  isDark?: boolean;
  fullScreen?: boolean;
}

export function LoadingPage({
  appName = 'SANTOSA CARE+',
  schoolName = '',
  logoDataUrl,
  statusText = 'Memuat sistem...',
  themeStyle,
  interactiveTheme = 'klasik',
  isDark = false,
  fullScreen = true,
}: LoadingPageProps) {
  return (
    <div
      style={themeStyle}
      className={`relative ${
        fullScreen ? 'min-h-screen' : 'min-h-[65vh]'
      } flex flex-col items-center justify-center p-6 text-slate-700 dark:text-slate-200 motif-religi`}
    >
      <InteractiveBackdrop theme={interactiveTheme} isDark={isDark} />
      <div className="relative z-10 flex flex-col items-center gap-6 px-8 py-9 rounded-3xl border border-blue-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs shadow-xl text-center max-w-xs w-full">
        {/* Spinner Lingkaran Memutar + Logo Aplikasi */}
        <div
          role="status"
          aria-live="polite"
          aria-label={`${statusText} ${appName}`}
          className="relative w-40 h-40 flex items-center justify-center"
        >
          {/* Glow halus di belakang lingkaran */}
          <div
            aria-hidden="true"
            className="absolute inset-2 rounded-full bg-gradient-to-tr from-[#0a4ca3]/20 via-transparent to-[#f59e0b]/25 blur-md animate-pulse"
          />

          {/* Track dasar */}
          <div
            aria-hidden="true"
            className="absolute inset-0 rounded-full border-4 border-slate-200/80 dark:border-slate-800"
          />

          {/* Cincin luar putus-putus berputar searah jarum jam lambat */}
          <div
            aria-hidden="true"
            className="absolute -inset-2 rounded-full border-2 border-dashed border-[#0a4ca3]/35 dark:border-sky-400/35 animate-spin-slow"
          />

          {/* Cincin utama memutar cepat dengan gradien warna logo SC+ */}
          <div
            aria-hidden="true"
            className="absolute inset-0 rounded-full border-4 border-transparent border-t-[#0a4ca3] border-r-[#f59e0b] animate-spin"
          />

          {/* Cincin dalam berputar berlawanan arah + titik orbit emas */}
          <div
            aria-hidden="true"
            className="absolute inset-2.5 rounded-full border-[3px] border-transparent border-b-[#f59e0b] border-l-[#0a4ca3]/70 animate-spin-reverse"
          >
            <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[#f59e0b] shadow-xs" />
          </div>

          {/* Medali Putih di Tengah Berisi Logo SC+ */}
          <div className="relative w-26 h-26 rounded-full bg-white border border-slate-200/90 shadow-inner flex items-center justify-center p-2.5 overflow-hidden">
            <BrandMark
              className="w-20 h-14"
              logoDataUrl={logoDataUrl}
              appName={appName}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <h2 className="font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
            {appName}
          </h2>
          {schoolName && schoolName !== appName && (
            <p className="text-xs font-semibold text-[#0a4ca3] dark:text-sky-400">
              {schoolName}
            </p>
          )}
          <div className="inline-flex items-center justify-center gap-2 pt-1">
            <span className="w-2 h-2 rounded-full bg-[#0a4ca3] animate-ping" />
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {statusText}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
