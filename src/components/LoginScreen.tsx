import { Eye, EyeOff, Lock, LogIn, User } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { AppSettings, UserAccount } from '../types.ts';
import { apiRequest } from '../utils/api.ts';
import { resolveThemeCssVars } from '../utils/themeConfig.ts';
import { BrandMark } from './BrandMark.tsx';
import { InteractiveBackdrop } from './InteractiveBackdrop.tsx';

interface LoginScreenProps {
  needsAdminSetup: boolean;
  isDark: boolean;
  appSettings: AppSettings;
  schoolName?: string;
  onAuthenticated: (token: string, user: UserAccount) => void;
}

export function LoginScreen({
  needsAdminSetup,
  isDark,
  appSettings,
  schoolName,
  onAuthenticated,
}: LoginScreenProps) {
  const [username, setUsername] = useState(needsAdminSetup ? 'admin' : '');
  const [fullName, setFullName] = useState('Administrator BP/BK');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const themeStyle = resolveThemeCssVars(appSettings, isDark);
  const displayAppName = appSettings.appName || 'SANTOSA CARE+';
  const displaySubtitle =
    appSettings.appSubtitle || 'Comprehensive Assistance & Student Counseling System';
  const copyrightOwner = appSettings.footerText || schoolName || displayAppName;
  const currentYear = new Date().getFullYear();
  const displayCopyright =
    (appSettings.copyrightText || '').trim() ||
    `© ${currentYear} ${copyrightOwner}. All rights reserved.`;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (needsAdminSetup) {
        const res = await apiRequest<{ token: string; user: UserAccount }>('/api/auth/setup-admin', {
          method: 'POST',
          body: JSON.stringify({ username, fullName, password }),
        });
        onAuthenticated(res.token, res.user);
      } else {
        const res = await apiRequest<{ token: string; user: UserAccount }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ username, password }),
        });
        onAuthenticated(res.token, res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk ke sistem.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      style={themeStyle}
      className="relative min-h-screen text-slate-900 dark:text-slate-100 flex items-center justify-center p-5 sm:p-8 transition-colors duration-200 motif-religi"
    >
      <InteractiveBackdrop theme={appSettings.interactiveTheme} isDark={isDark} />
      <div className="relative z-10 w-full max-w-md rounded-2xl border border-teal-200/80 dark:border-teal-900/50 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm motif-religi shadow-xl p-7 sm:p-9 space-y-7">
        {/* 1. Logo Aplikasi, 2. Nama Aplikasi (Besar), 3. Deskripsi Aplikasi */}
        <div className="text-center space-y-3">
          <div className="flex justify-center">
            <div className="px-4 py-2.5 rounded-2xl border border-blue-200/80 dark:border-slate-700 bg-white shadow-xs">
              <BrandMark
                className="w-32 h-20"
                logoDataUrl={appSettings.appLogoDataUrl}
                appName={displayAppName}
              />
            </div>
          </div>

          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
            {displayAppName}
          </h1>

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {displaySubtitle}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-xs font-medium text-red-700 dark:text-red-300 text-center"
          >
            {error}
          </div>
        )}

        {/* 4. Username, 5. Password, 6. Icon Masuk Sistem */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="login-username"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Username
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="login-username"
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Masukkan username"
                className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
              />
            </div>
          </div>

          {needsAdminSetup && (
            <div>
              <label
                htmlFor="login-fullname"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Nama Lengkap Admin
              </label>
              <input
                id="login-fullname"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Contoh: Koordinator BP/BK"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="login-password"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete={needsAdminSetup ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={needsAdminSetup ? 'Minimal 6 karakter' : 'Masukkan password'}
                className="w-full pl-10 pr-11 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                title={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-4 rounded-xl bg-app-accent text-white text-sm font-semibold inline-flex items-center justify-center gap-2.5 shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
          >
            <LogIn className="w-4 h-4 shrink-0" />
            <span>
              {loading
                ? 'Memproses...'
                : needsAdminSetup
                  ? 'Aktifkan Admin & Masuk Sistem'
                  : 'Masuk Sistem'}
            </span>
          </button>
        </form>

        {/* 7. Copyright */}
        <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 text-center">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {displayCopyright}
          </p>
        </div>
      </div>
    </div>
  );
}
