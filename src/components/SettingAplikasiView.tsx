import {
  Check,
  ImagePlus,
  Palette,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Type,
} from 'lucide-react';
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import type { AppSettings } from '../types.ts';
import { readImageFileAsDataUrl } from '../utils/api.ts';
import {
  ACCENT_THEMES,
  ACCENT_THEME_LIST,
  DEFAULT_APP_SETTINGS,
  INTERACTIVE_THEMES,
  INTERACTIVE_THEME_LIST,
  WALLPAPER_PRESET_LIST,
  resolveWallpaperColor,
} from '../utils/themeConfig.ts';
import { BrandMark } from './BrandMark.tsx';
import { InteractiveBackdrop } from './InteractiveBackdrop.tsx';
import { showCenterNotice } from '../utils/centerNotice.ts';

interface SettingAplikasiViewProps {
  settings: AppSettings;
  isDark: boolean;
  isAdmin: boolean;
  onSaveSettings: (settings: AppSettings) => Promise<void>;
  onPreviewSettings?: (preview: AppSettings | null) => void;
}

export function SettingAplikasiView({
  settings,
  isDark,
  isAdmin,
  onSaveSettings,
  onPreviewSettings,
}: SettingAplikasiViewProps) {
  const [form, setForm] = useState<AppSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  useEffect(() => {
    return () => {
      onPreviewSettings?.(null);
    };
  }, [onPreviewSettings]);

  function updateFormWithPreview(next: AppSettings) {
    setForm(next);
    onPreviewSettings?.(next);
  }

  async function handleLogoUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const dataUrl = await readImageFileAsDataUrl(file);
      updateFormWithPreview({ ...form, appLogoDataUrl: dataUrl });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membaca file logo.');
    } finally {
      e.target.value = '';
    }
  }

  function handleResetDefault() {
    const resetForm: AppSettings = {
      ...DEFAULT_APP_SETTINGS,
      defaultKotaTitimangsa: form.defaultKotaTitimangsa,
      defaultNomorPrefix: form.defaultNomorPrefix,
      lastLetterNumber: form.lastLetterNumber,
    };
    updateFormWithPreview(resetForm);
    setError('');
    showCenterNotice(
      'Nilai tampilan formulir dikembalikan ke bawaan. Klik "Simpan Pengaturan Aplikasi" untuk menerapkan.',
      { title: 'Reset ke Default', variant: 'info' },
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!isAdmin) return;
    if (!form.appName.trim()) {
      setError('Nama aplikasi wajib diisi.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSaveSettings({
        ...form,
        appName: form.appName.trim(),
        appSubtitle: form.appSubtitle.trim(),
        sidebarTagline: form.sidebarTagline.trim(),
        interactiveTheme: form.interactiveTheme || 'klasik',
        defaultKotaTitimangsa: settings.defaultKotaTitimangsa || 'Garut',
        defaultNomorPrefix: settings.defaultNomorPrefix,
        lastLetterNumber: settings.lastLetterNumber,
        footerText: form.footerText.trim(),
        copyrightText: (form.copyrightText || '').trim(),
      });
      onPreviewSettings?.(null);
      showCenterNotice('Pengaturan aplikasi berhasil disimpan dan langsung diterapkan.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan aplikasi.');
    } finally {
      setSaving(false);
    }
  }

  const previewAccent = ACCENT_THEMES[form.accentColor] || ACCENT_THEMES.teal;
  const previewBg = resolveWallpaperColor(form, isDark);
  const activeInteractive =
    form.interactiveTheme && form.interactiveTheme !== 'klasik'
      ? INTERACTIVE_THEMES[form.interactiveTheme]
      : null;

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Setting Aplikasi
          </h2>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={handleResetDefault}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset ke Default</span>
          </button>
        )}
      </div>

      {!isAdmin && (
        <div className="p-3.5 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 text-xs font-medium text-amber-800 dark:text-amber-300">
          Hanya pengguna dengan peran Admin yang dapat mengubah pengaturan aplikasi.
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs font-medium text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Live Preview Strip */}
        <div className="rounded-xl border border-teal-200/80 dark:border-teal-900/50 bg-white dark:bg-slate-900 motif-religi p-5 sm:p-6 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Pratinjau Langsung Tampilan Aplikasi
            </span>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              {activeInteractive ? `Tema Hidup: ${activeInteractive.label} · ` : ''}
              {isDark ? 'Mode Redup' : 'Mode Terang'} · {previewBg}
            </span>
          </div>

          <div
            className="relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors"
            style={{ backgroundColor: previewBg }}
          >
            <InteractiveBackdrop
              theme={form.interactiveTheme || 'klasik'}
              isDark={isDark}
              contained
            />
            <div className="relative z-10 flex items-center gap-3 min-w-0">
              <div
                style={{
                  ['--app-accent' as string]: isDark ? previewAccent.darkHex : previewAccent.hex,
                }}
                className="rounded-lg bg-white p-1 border border-slate-200/80 shrink-0"
              >
                <BrandMark
                  className="w-10 h-7 shrink-0"
                  logoDataUrl={form.appLogoDataUrl}
                  appName={form.appName || 'SANTOSA CARE+'}
                />
              </div>
              <div className="min-w-0">
                <p className="font-display text-sm font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
                  {form.appName || 'SANTOSA CARE+'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {form.sidebarTagline || 'Administrasi BP/BK'}
                </p>
              </div>
            </div>

            <div className="relative z-10 flex items-center gap-2 shrink-0">
              <span
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white shadow-xs"
                style={{
                  backgroundColor: isDark ? previewAccent.darkHex : previewAccent.hex,
                }}
              >
                Contoh Tombol Utama
              </span>
            </div>
          </div>
          {activeInteractive && (
            <p className="text-[11px] text-teal-700 dark:text-teal-300 font-medium">
              Pratinjau langsung aktif: gerakkan kursor atau klik area layar untuk melihat efek interaktif tema {activeInteractive.label}, lalu klik Simpan Pengaturan Aplikasi.
            </p>
          )}
        </div>

        {/* Section 1: Nama & Identitas Aplikasi */}
        <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/30 dark:bg-emerald-950/20 motif-religi p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-emerald-200/70 dark:border-emerald-900/40 pb-3">
            <Type className="w-4 h-4 text-app-accent" />
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Identitas &amp; Nama Aplikasi
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Nama Aplikasi
              </label>
              <input
                type="text"
                required
                maxLength={80}
                disabled={!isAdmin}
                value={form.appName}
                onChange={(e) => setForm({ ...form, appName: e.target.value })}
                placeholder="Contoh: SANTOSA CARE+"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Label Ringkas Sidebar
              </label>
              <input
                type="text"
                maxLength={60}
                disabled={!isAdmin}
                value={form.sidebarTagline}
                onChange={(e) => setForm({ ...form, sidebarTagline: e.target.value })}
                placeholder="Contoh: Administrasi BP/BK"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Subjudul Halaman Login
              </label>
              <input
                type="text"
                maxLength={180}
                disabled={!isAdmin}
                value={form.appSubtitle}
                onChange={(e) => setForm({ ...form, appSubtitle: e.target.value })}
                placeholder="Contoh: Comprehensive Assistance & Student Counseling System"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Teks Catatan Kaki / Footer (Opsional)
              </label>
              <input
                type="text"
                maxLength={120}
                disabled={!isAdmin}
                value={form.footerText}
                onChange={(e) => setForm({ ...form, footerText: e.target.value })}
                placeholder="Contoh: Unit Layanan Bimbingan & Konseling MTs Santosa"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Teks Copyright (Halaman Login)
              </label>
              <input
                type="text"
                maxLength={160}
                disabled={!isAdmin}
                value={form.copyrightText || ''}
                onChange={(e) => setForm({ ...form, copyrightText: e.target.value })}
                placeholder={`Contoh: © ${new Date().getFullYear()} MTs Santosa. All rights reserved.`}
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Ditampilkan di bagian bawah halaman masuk sistem. Jika kosong, otomatis memakai nama sekolah/aplikasi.
              </p>
            </div>
          </div>
        </div>

        {/* Section 2: Upload Logo Aplikasi */}
        <div className="rounded-xl border border-sky-200/80 dark:border-sky-900/50 bg-sky-50/30 dark:bg-sky-950/20 motif-religi p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-sky-200/70 dark:border-sky-900/40 pb-3">
            <ImagePlus className="w-4 h-4 text-app-accent" />
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Logo Aplikasi (Sidebar &amp; Halaman Login)
            </h3>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            <div className="w-28 h-20 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white flex items-center justify-center p-2 shrink-0 overflow-hidden">
              {form.appLogoDataUrl ? (
                <img
                  src={form.appLogoDataUrl}
                  alt="Logo Aplikasi"
                  referrerPolicy="no-referrer"
                  className="max-h-full max-w-full object-contain"
                />
              ) : (
                <BrandMark className="w-24 h-14" appName={form.appName} />
              )}
            </div>

            <div className="space-y-2.5 flex-1">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Unggah gambar logo dalam format <strong>PNG, JPG, atau WEBP</strong> (maksimal 2 MB). Jika dikosongkan, aplikasi menggunakan logo SC+ bawaan.
              </p>

              {isAdmin && (
                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>{form.appLogoDataUrl ? 'Ganti Logo' : 'Upload Logo'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/jpg,image/webp"
                      className="hidden"
                      onChange={(e) => void handleLogoUpload(e)}
                    />
                  </label>

                  {form.appLogoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, appLogoDataUrl: '' })}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Pakai Logo Bawaan</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Section 3: 5 Pilihan Tema Interaktif & Hidup + Warna Aksen & Wallpaper */}
        <div className="rounded-xl border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/30 dark:bg-amber-950/20 motif-religi p-5 sm:p-6 space-y-6">
          <div className="flex items-center justify-between flex-wrap gap-2 border-b border-amber-200/70 dark:border-amber-900/40 pb-3">
            <div className="flex items-center gap-2">
              <Palette className="w-4 h-4 text-app-accent" />
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Pilihan Tema Interaktif &amp; Hidup, Warna Aksen &amp; Wallpaper
              </h3>
            </div>
            {(form.interactiveTheme || 'klasik') !== 'klasik' && isAdmin && (
              <button
                type="button"
                onClick={() =>
                  updateFormWithPreview({ ...form, interactiveTheme: 'klasik' })
                }
                className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
              >
                Kembali ke Tema Klasik (Tanpa Animasi)
              </button>
            )}
          </div>

          {/* 5 Pilihan Tema Interaktif & Hidup */}
          <div className="space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <Sparkles className="w-3.5 h-3.5 text-app-accent" />
                <span>5 Pilihan Tema Interaktif &amp; Hidup (Klik untuk Pratinjau Langsung)</span>
              </label>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Bereaksi terhadap gerakan kursor &amp; klik layar
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {INTERACTIVE_THEME_LIST.map((themeItem) => {
                const selected = form.interactiveTheme === themeItem.key;
                const stageBg = isDark
                  ? themeItem.previewGradientDark
                  : themeItem.previewGradientLight;

                return (
                  <button
                    key={themeItem.key}
                    type="button"
                    disabled={!isAdmin}
                    onClick={() =>
                      updateFormWithPreview({
                        ...form,
                        interactiveTheme: themeItem.key,
                        accentColor: themeItem.recommendedAccent,
                        wallpaperPreset: themeItem.recommendedWallpaper,
                      })
                    }
                    className={`group rounded-xl border text-left overflow-hidden transition-all duration-200 cursor-pointer disabled:opacity-60 hover:-translate-y-0.5 hover:shadow-md ${
                      selected
                        ? 'border-slate-900 dark:border-white ring-2 ring-app-accent/30 bg-white dark:bg-slate-900 shadow-sm'
                        : 'border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 hover:border-slate-400 dark:hover:border-slate-600'
                    }`}
                  >
                    {/* Animated Live Mini Stage */}
                    <div
                      className="relative h-24 w-full overflow-hidden border-b border-slate-200/70 dark:border-slate-800"
                      style={{ background: stageBg }}
                    >
                      <InteractiveBackdrop
                        theme={themeItem.key}
                        isDark={isDark}
                        contained
                      />
                      <div className="relative z-10 h-full p-3 flex flex-col justify-between">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="px-2 py-0.5 rounded text-[10px] font-bold text-white shadow-2xs"
                            style={{ backgroundColor: themeItem.orbPrimary }}
                          >
                            Hidup · Interaktif
                          </span>
                          {selected && (
                            <span className="w-5 h-5 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center shadow-xs">
                              <Check className="w-3 h-3" />
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-white/80 shadow-2xs"
                            style={{ backgroundColor: themeItem.orbPrimary }}
                          />
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-white/80 shadow-2xs"
                            style={{ backgroundColor: themeItem.orbSecondary }}
                          />
                          <span className="text-[10.5px] font-semibold text-slate-800 dark:text-slate-100 truncate">
                            {themeItem.tagline}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="p-3 space-y-0.5">
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        {themeItem.label}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                        {themeItem.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Accent Color Selector */}
          <div className="space-y-2.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Warna Aksen Utama (Menu Aktif &amp; Tombol)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
              {ACCENT_THEME_LIST.map((theme) => {
                const selected = form.accentColor === theme.key;
                return (
                  <button
                    key={theme.key}
                    type="button"
                    disabled={!isAdmin}
                    onClick={() => updateFormWithPreview({ ...form, accentColor: theme.key })}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-60 ${
                      selected
                        ? 'border-slate-900 dark:border-white bg-slate-50 dark:bg-slate-800'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <span
                      className="w-5 h-5 rounded-md shrink-0 flex items-center justify-center text-white"
                      style={{ backgroundColor: theme.hex }}
                    >
                      {selected && <Check className="w-3.5 h-3.5" />}
                    </span>
                    <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                      {theme.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Wallpaper Color Presets */}
          <div className="space-y-3">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Pilihan Warna Wallpaper Latar
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {WALLPAPER_PRESET_LIST.map((preset) => {
                const selected = form.wallpaperPreset === preset.key;
                const lightHex =
                  preset.key === 'custom' ? form.customWallpaperColor : preset.lightHex;
                const darkHex =
                  preset.key === 'custom' ? form.customDarkWallpaperColor : preset.darkHex;

                return (
                  <button
                    key={preset.key}
                    type="button"
                    disabled={!isAdmin}
                    onClick={() => updateFormWithPreview({ ...form, wallpaperPreset: preset.key })}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-60 ${
                      selected
                        ? 'border-slate-900 dark:border-white bg-slate-50 dark:bg-slate-800/80'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-6 h-6 rounded-md border border-slate-300 dark:border-slate-600"
                          style={{ backgroundColor: lightHex }}
                          title={`Mode Terang: ${lightHex}`}
                        />
                        <span
                          className="w-6 h-6 rounded-md border border-slate-300 dark:border-slate-600"
                          style={{ backgroundColor: darkHex }}
                          title={`Mode Redup: ${darkHex}`}
                        />
                      </div>
                      {selected && (
                        <span className="w-5 h-5 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center">
                          <Check className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      {preset.label}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {preset.description}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Custom Color Pickers */}
            {form.wallpaperPreset === 'custom' && (
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Warna Wallpaper Mode Terang
                  </label>
                  <div className="flex items-center gap-2.5">
                    <input
                      type="color"
                      disabled={!isAdmin}
                      value={form.customWallpaperColor}
                      onChange={(e) =>
                        updateFormWithPreview({ ...form, customWallpaperColor: e.target.value })
                      }
                      className="w-10 h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white cursor-pointer p-0.5"
                    />
                    <input
                      type="text"
                      disabled={!isAdmin}
                      maxLength={7}
                      value={form.customWallpaperColor}
                      onChange={(e) =>
                        updateFormWithPreview({ ...form, customWallpaperColor: e.target.value })
                      }
                      placeholder="#f8fafc"
                      className="flex-1 px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Warna Wallpaper Mode Redup (Gelap)
                  </label>
                  <div className="flex items-center gap-2.5">
                    <input
                      type="color"
                      disabled={!isAdmin}
                      value={form.customDarkWallpaperColor}
                      onChange={(e) =>
                        updateFormWithPreview({
                          ...form,
                          customDarkWallpaperColor: e.target.value,
                        })
                      }
                      className="w-10 h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-900 cursor-pointer p-0.5"
                    />
                    <input
                      type="text"
                      disabled={!isAdmin}
                      maxLength={7}
                      value={form.customDarkWallpaperColor}
                      onChange={(e) =>
                        updateFormWithPreview({
                          ...form,
                          customDarkWallpaperColor: e.target.value,
                        })
                      }
                      placeholder="#020617"
                      className="flex-1 px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {isAdmin && (
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-app-accent text-white text-xs font-semibold cursor-pointer disabled:opacity-60 transition-colors"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan Aplikasi'}</span>
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
