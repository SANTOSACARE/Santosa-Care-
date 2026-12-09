import type { SchoolProfile } from '../types.ts';

interface KopSekolahHeaderProps {
  profile: SchoolProfile;
}

export function KopSekolahHeader({ profile }: KopSekolahHeaderProps) {
  if (profile.kopSekolahDataUrl) {
    return (
      <div className="mb-4 pb-2 border-b-2 border-black">
        <img
          src={profile.kopSekolahDataUrl}
          alt={`Kop ${profile.namaMadrasah || 'Sekolah'}`}
          referrerPolicy="no-referrer"
          className="w-full max-h-36 object-contain mx-auto"
        />
      </div>
    );
  }

  return (
    <div className="mb-4 pb-3 border-b-[3px] border-double border-black flex items-center gap-4">
      {profile.logoDataUrl ? (
        <img
          src={profile.logoDataUrl}
          alt="Logo Madrasah"
          referrerPolicy="no-referrer"
          className="w-16 h-16 object-contain shrink-0"
        />
      ) : (
        <div className="w-14 h-14 border border-slate-400 rounded flex items-center justify-center text-[10px] font-bold text-slate-600 shrink-0">
          LOGO
        </div>
      )}
      <div className="flex-1 text-center">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-700">
          Kementerian Agama / Lembaga Pendidikan
        </p>
        <h3 className="text-lg font-bold uppercase tracking-wide text-black">
          {profile.namaMadrasah || 'MADRASAH TSANAWIYAH SANTOSA'}
        </h3>
        <p className="text-xs text-slate-700">
          Bimbingan Penyuluhan / Bimbingan Konseling (BP/BK)
        </p>
      </div>
    </div>
  );
}
