export const DEFAULT_APP_LOGO_URL = '/assets/aistudio/Modern_SC__Care_Logo_46f8888b.png';

interface BrandMarkProps {
  className?: string;
  logoDataUrl?: string;
  appName?: string;
}

export function BrandMark({
  className = 'w-9 h-9',
  logoDataUrl,
  appName = 'SANTOSA CARE+',
}: BrandMarkProps) {
  const src = (logoDataUrl || '').trim() || DEFAULT_APP_LOGO_URL;

  return (
    <img
      src={src}
      alt={`Logo ${appName}`}
      referrerPolicy="no-referrer"
      className={`${className} object-contain rounded-lg`}
    />
  );
}
