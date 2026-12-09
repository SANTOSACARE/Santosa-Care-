import type { CSSProperties } from 'react';
import type {
  AccentThemeKey,
  AppSettings,
  InteractiveThemeKey,
  WallpaperPresetKey,
} from '../types.ts';

export const DEFAULT_APP_SETTINGS: AppSettings = {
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

export interface AccentThemeConfig {
  key: AccentThemeKey;
  label: string;
  hex: string;
  hoverHex: string;
  darkHex: string;
  darkHoverHex: string;
  textLight: string;
  textDark: string;
}

export const ACCENT_THEMES: Record<AccentThemeKey, AccentThemeConfig> = {
  teal: {
    key: 'teal',
    label: 'Teal Tosca',
    hex: '#0f766e',
    hoverHex: '#115e59',
    darkHex: '#0d9488',
    darkHoverHex: '#14b8a6',
    textLight: '#0f766e',
    textDark: '#2dd4bf',
  },
  blue: {
    key: 'blue',
    label: 'Biru Samudra',
    hex: '#1d4ed8',
    hoverHex: '#1e40af',
    darkHex: '#2563eb',
    darkHoverHex: '#3b82f6',
    textLight: '#1d4ed8',
    textDark: '#60a5fa',
  },
  emerald: {
    key: 'emerald',
    label: 'Hijau Zamrud',
    hex: '#047857',
    hoverHex: '#065f46',
    darkHex: '#059669',
    darkHoverHex: '#10b981',
    textLight: '#047857',
    textDark: '#34d399',
  },
  indigo: {
    key: 'indigo',
    label: 'Indigo Nila',
    hex: '#4338ca',
    hoverHex: '#3730a3',
    darkHex: '#4f46e5',
    darkHoverHex: '#6366f1',
    textLight: '#4338ca',
    textDark: '#818cf8',
  },
  amber: {
    key: 'amber',
    label: 'Amber Emas',
    hex: '#b45309',
    hoverHex: '#92400e',
    darkHex: '#b45309',
    darkHoverHex: '#d97706',
    textLight: '#b45309',
    textDark: '#fbbf24',
  },
  rose: {
    key: 'rose',
    label: 'Merah Marun',
    hex: '#be123c',
    hoverHex: '#9f1239',
    darkHex: '#e11d48',
    darkHoverHex: '#f43f5e',
    textLight: '#be123c',
    textDark: '#fb7185',
  },
};

export const ACCENT_THEME_LIST: AccentThemeConfig[] = Object.values(ACCENT_THEMES);

export interface WallpaperPresetConfig {
  key: WallpaperPresetKey;
  label: string;
  description: string;
  lightHex: string;
  darkHex: string;
}

export const WALLPAPER_PRESETS: Record<WallpaperPresetKey, WallpaperPresetConfig> = {
  default: {
    key: 'default',
    label: 'Slate Bersih',
    description: 'Bawaan bersih & netral',
    lightHex: '#f8fafc',
    darkHex: '#020617',
  },
  'slate-mist': {
    key: 'slate-mist',
    label: 'Abu Sejuk',
    description: 'Latar sejuk sedikit kontras',
    lightHex: '#f1f5f9',
    darkHex: '#0f172a',
  },
  'teal-tint': {
    key: 'teal-tint',
    label: 'Tosca Lembut',
    description: 'Nuansa hijau tosca tenang',
    lightHex: '#f0fdfa',
    darkHex: '#041f1e',
  },
  'ocean-soft': {
    key: 'ocean-soft',
    label: 'Biru Langit',
    description: 'Nuansa biru lembut',
    lightHex: '#eff6ff',
    darkHex: '#08162e',
  },
  'emerald-soft': {
    key: 'emerald-soft',
    label: 'Hijau Daun',
    description: 'Nuansa hijau segar',
    lightHex: '#ecfdf5',
    darkHex: '#051e16',
  },
  'warm-stone': {
    key: 'warm-stone',
    label: 'Krem Hangat',
    description: 'Nuansa kertas hangat',
    lightHex: '#faf8f5',
    darkHex: '#171412',
  },
  custom: {
    key: 'custom',
    label: 'Warna Kustom',
    description: 'Pilih warna pilihan Anda sendiri',
    lightHex: '#f8fafc',
    darkHex: '#020617',
  },
};

export const WALLPAPER_PRESET_LIST: WallpaperPresetConfig[] = Object.values(WALLPAPER_PRESETS);

export interface InteractiveThemeConfig {
  key: Exclude<InteractiveThemeKey, 'klasik'>;
  label: string;
  tagline: string;
  description: string;
  recommendedAccent: AccentThemeKey;
  recommendedWallpaper: WallpaperPresetKey;
  previewGradientLight: string;
  previewGradientDark: string;
  orbPrimary: string;
  orbSecondary: string;
}

export const INTERACTIVE_THEMES: Record<
  Exclude<InteractiveThemeKey, 'klasik'>,
  InteractiveThemeConfig
> = {
  'aurora-nusantara': {
    key: 'aurora-nusantara',
    label: 'Aurora Khatulistiwa',
    tagline: 'Gelombang Cahaya & Aura Kursor',
    description: 'Pita cahaya tosca-biru mengalir lembut mengikuti gerakan kursor.',
    recommendedAccent: 'teal',
    recommendedWallpaper: 'teal-tint',
    previewGradientLight: 'linear-gradient(135deg, #ccfbf1 0%, #e0f2fe 52%, #d1fae5 100%)',
    previewGradientDark: 'linear-gradient(135deg, #042f2e 0%, #0c4a6e 52%, #064e3b 100%)',
    orbPrimary: '#0d9488',
    orbSecondary: '#0284c7',
  },
  'samudra-berombak': {
    key: 'samudra-berombak',
    label: 'Samudra Berombak',
    tagline: 'Ombak Biru & Riak Sentuhan',
    description: 'Ombak samudra dinamis dengan efek riak air saat layar diklik.',
    recommendedAccent: 'blue',
    recommendedWallpaper: 'ocean-soft',
    previewGradientLight: 'linear-gradient(135deg, #dbeafe 0%, #e0f2fe 55%, #fef3c7 100%)',
    previewGradientDark: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 60%, #0c4a6e 100%)',
    orbPrimary: '#1d4ed8',
    orbSecondary: '#f59e0b',
  },
  'taman-zamrud': {
    key: 'taman-zamrud',
    label: 'Taman Zamrud',
    tagline: 'Lentera Khatam & Kilau Emas',
    description: 'Ornamen islami mengambang halus dengan kilau partikel zamrud-emas.',
    recommendedAccent: 'emerald',
    recommendedWallpaper: 'emerald-soft',
    previewGradientLight: 'linear-gradient(135deg, #d1fae5 0%, #ecfdf5 55%, #fef9c3 100%)',
    previewGradientDark: 'linear-gradient(135deg, #022c22 0%, #064e3b 55%, #1e293b 100%)',
    orbPrimary: '#059669',
    orbSecondary: '#eab308',
  },
  'senja-hangat': {
    key: 'senja-hangat',
    label: 'Senja Hangat',
    tagline: 'Sorot Mentari & Cahaya Hangat',
    description: 'Nuansa senja keemasan yang berdenyut hidup mengikuti fokus kursor.',
    recommendedAccent: 'amber',
    recommendedWallpaper: 'warm-stone',
    previewGradientLight: 'linear-gradient(135deg, #fef3c7 0%, #ffedd5 50%, #ffe4e6 100%)',
    previewGradientDark: 'linear-gradient(135deg, #271509 0%, #451a03 52%, #4c0519 100%)',
    orbPrimary: '#d97706',
    orbSecondary: '#e11d48',
  },
  'galaksi-indigo': {
    key: 'galaksi-indigo',
    label: 'Galaksi Cendekia',
    tagline: 'Konstelasi Bintang & Nebula',
    description: 'Bintang berkelip & konstelasi cahaya yang bereaksi terhadap kursor.',
    recommendedAccent: 'indigo',
    recommendedWallpaper: 'slate-mist',
    previewGradientLight: 'linear-gradient(135deg, #e0e7ff 0%, #ede9fe 52%, #dbeafe 100%)',
    previewGradientDark: 'linear-gradient(135deg, #0f172a 0%, #312e81 55%, #1e1b4b 100%)',
    orbPrimary: '#4f46e5',
    orbSecondary: '#8b5cf6',
  },
};

export const INTERACTIVE_THEME_LIST: InteractiveThemeConfig[] = Object.values(INTERACTIVE_THEMES);

export function resolveWallpaperColor(settings: AppSettings, isDark: boolean): string {
  if (settings.wallpaperPreset === 'custom') {
    const raw = isDark ? settings.customDarkWallpaperColor : settings.customWallpaperColor;
    if (/^#[0-9a-fA-F]{6}$/.test(raw || '')) {
      return raw;
    }
    return isDark ? '#020617' : '#f8fafc';
  }
  const preset = WALLPAPER_PRESETS[settings.wallpaperPreset] || WALLPAPER_PRESETS.default;
  return isDark ? preset.darkHex : preset.lightHex;
}

export function resolveThemeCssVars(settings: AppSettings, isDark: boolean): CSSProperties {
  const accent = ACCENT_THEMES[settings.accentColor] || ACCENT_THEMES.teal;
  const wallpaper = resolveWallpaperColor(settings, isDark);
  return {
    backgroundColor: wallpaper,
    ['--app-accent' as string]: isDark ? accent.darkHex : accent.hex,
    ['--app-accent-hover' as string]: isDark ? accent.darkHoverHex : accent.hoverHex,
    ['--app-accent-text' as string]: isDark ? accent.textDark : accent.textLight,
    ['--app-wallpaper' as string]: wallpaper,
  };
}
