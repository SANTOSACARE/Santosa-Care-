import { useEffect, useRef, useState } from 'react';
import type { InteractiveThemeKey } from '../types.ts';

interface InteractiveBackdropProps {
  theme?: InteractiveThemeKey;
  isDark?: boolean;
  contained?: boolean;
}

interface ClickRipple {
  id: number;
  x: number;
  y: number;
}

const STAR_COORDS = [
  { x: 8, y: 14, size: 3, delay: '0s' },
  { x: 18, y: 32, size: 2, delay: '0.7s' },
  { x: 27, y: 12, size: 4, delay: '1.4s' },
  { x: 36, y: 58, size: 2.5, delay: '0.3s' },
  { x: 45, y: 22, size: 3, delay: '1.9s' },
  { x: 54, y: 74, size: 2, delay: '0.9s' },
  { x: 63, y: 16, size: 3.5, delay: '2.2s' },
  { x: 72, y: 42, size: 2.5, delay: '1.1s' },
  { x: 81, y: 20, size: 4, delay: '0.4s' },
  { x: 89, y: 64, size: 3, delay: '1.6s' },
  { x: 93, y: 34, size: 2.5, delay: '2.5s' },
  { x: 14, y: 78, size: 3, delay: '1.2s' },
  { x: 42, y: 86, size: 2.5, delay: '2.1s' },
  { x: 76, y: 82, size: 3.5, delay: '0.6s' },
];

const LANTERN_ORBS = [
  { x: 12, y: 26, size: 42, delay: '0s' },
  { x: 28, y: 68, size: 32, delay: '1.5s' },
  { x: 48, y: 35, size: 46, delay: '0.8s' },
  { x: 68, y: 74, size: 36, delay: '2.4s' },
  { x: 84, y: 24, size: 44, delay: '1.1s' },
  { x: 90, y: 62, size: 28, delay: '3.0s' },
];

export function InteractiveBackdrop({
  theme = 'klasik',
  isDark = false,
  contained = false,
}: InteractiveBackdropProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [ripples, setRipples] = useState<ClickRipple[]>([]);
  const active = theme && theme !== 'klasik';

  useEffect(() => {
    if (!active || contained) return;
    let rafId = 0;
    let targetX = '50%';
    let targetY = '35%';

    const flush = () => {
      rafId = 0;
      if (containerRef.current) {
        containerRef.current.style.setProperty('--mx', targetX);
        containerRef.current.style.setProperty('--my', targetY);
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      targetX = `${e.clientX}px`;
      targetY = `${e.clientY}px`;
      if (!rafId) {
        rafId = window.requestAnimationFrame(flush);
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      const id = Date.now() + Math.random();
      setRipples((prev) => [...prev.slice(-4), { id, x: e.clientX, y: e.clientY }]);
      window.setTimeout(() => {
        setRipples((prev) => prev.filter((r) => r.id !== id));
      }, 900);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [active, contained]);

  if (!active) return null;

  const wrapperClass = contained
    ? 'absolute inset-0 pointer-events-none overflow-hidden z-0 no-print'
    : 'fixed inset-0 pointer-events-none overflow-hidden z-0 no-print';

  const spotlightColor =
    theme === 'aurora-nusantara'
      ? isDark
        ? 'rgba(45, 212, 191, 0.22)'
        : 'rgba(13, 148, 136, 0.16)'
      : theme === 'samudra-berombak'
        ? isDark
          ? 'rgba(56, 189, 248, 0.24)'
          : 'rgba(29, 78, 216, 0.15)'
        : theme === 'taman-zamrud'
          ? isDark
            ? 'rgba(52, 211, 153, 0.22)'
            : 'rgba(5, 150, 105, 0.15)'
          : theme === 'senja-hangat'
            ? isDark
              ? 'rgba(251, 191, 36, 0.22)'
              : 'rgba(217, 119, 6, 0.16)'
            : isDark
              ? 'rgba(129, 140, 248, 0.26)'
              : 'rgba(79, 70, 229, 0.16)';

  const rippleColor =
    theme === 'samudra-berombak'
      ? 'border-sky-500/45'
      : theme === 'taman-zamrud'
        ? 'border-emerald-500/45'
        : theme === 'senja-hangat'
          ? 'border-amber-500/45'
          : theme === 'galaksi-indigo'
            ? 'border-indigo-500/45'
            : 'border-teal-500/45';

  return (
    <div ref={containerRef} aria-hidden="true" className={wrapperClass}>
      {/* Interactive pointer-following aura */}
      {!contained && (
        <div
          className="absolute inset-0 transition-opacity duration-300"
          style={{
            background: `radial-gradient(520px circle at var(--mx, 50%) var(--my, 35%), ${spotlightColor}, transparent 70%)`,
          }}
        />
      )}

      {/* 1. Aurora Khatulistiwa */}
      {theme === 'aurora-nusantara' && (
        <>
          <div
            className="absolute -top-24 -left-20 w-[62%] h-[58%] rounded-full blur-3xl animate-theme-aurora"
            style={{
              background: isDark
                ? 'radial-gradient(circle, rgba(20,184,166,0.28) 0%, rgba(14,165,233,0.12) 60%, transparent 78%)'
                : 'radial-gradient(circle, rgba(20,184,166,0.26) 0%, rgba(56,189,248,0.16) 60%, transparent 78%)',
            }}
          />
          <div
            className="absolute -bottom-28 -right-16 w-[58%] h-[56%] rounded-full blur-3xl animate-theme-aurora-slow"
            style={{
              background: isDark
                ? 'radial-gradient(circle, rgba(56,189,248,0.24) 0%, rgba(16,185,129,0.14) 55%, transparent 78%)'
                : 'radial-gradient(circle, rgba(14,165,233,0.22) 0%, rgba(16,185,129,0.16) 55%, transparent 78%)',
            }}
          />
        </>
      )}

      {/* 2. Samudra Berombak */}
      {theme === 'samudra-berombak' && (
        <>
          <div
            className="absolute -top-24 right-10 w-[50%] h-[45%] rounded-full blur-3xl animate-theme-aurora"
            style={{
              background: isDark
                ? 'radial-gradient(circle, rgba(37,99,235,0.26) 0%, rgba(245,158,11,0.08) 65%, transparent 80%)'
                : 'radial-gradient(circle, rgba(59,130,246,0.22) 0%, rgba(251,191,36,0.14) 65%, transparent 80%)',
            }}
          />
          <div className="absolute inset-x-0 bottom-0 h-44 overflow-hidden opacity-85">
            <svg
              viewBox="0 0 1200 120"
              preserveAspectRatio="none"
              className="w-[200%] h-full animate-theme-wave"
            >
              <path
                d="M0,48 C150,95 300,5 450,48 C600,90 750,10 900,48 C1050,86 1150,25 1200,48 L1200,120 L0,120 Z"
                fill={isDark ? 'rgba(37, 99, 235, 0.22)' : 'rgba(59, 130, 246, 0.16)'}
              />
            </svg>
          </div>
          <div className="absolute inset-x-0 bottom-0 h-32 overflow-hidden opacity-80">
            <svg
              viewBox="0 0 1200 120"
              preserveAspectRatio="none"
              className="w-[200%] h-full animate-theme-wave-slow"
            >
              <path
                d="M0,62 C180,15 360,105 540,56 C720,10 900,100 1080,52 C1140,36 1175,45 1200,58 L1200,120 L0,120 Z"
                fill={isDark ? 'rgba(14, 165, 233, 0.18)' : 'rgba(14, 165, 233, 0.14)'}
              />
            </svg>
          </div>
        </>
      )}

      {/* 3. Taman Zamrud */}
      {theme === 'taman-zamrud' && (
        <>
          <div
            className="absolute -top-20 left-1/4 w-[55%] h-[50%] rounded-full blur-3xl animate-theme-aurora"
            style={{
              background: isDark
                ? 'radial-gradient(circle, rgba(16,185,129,0.22) 0%, rgba(234,179,8,0.09) 65%, transparent 80%)'
                : 'radial-gradient(circle, rgba(16,185,129,0.20) 0%, rgba(250,204,21,0.14) 65%, transparent 80%)',
            }}
          />
          {LANTERN_ORBS.map((orb, idx) => (
            <div
              key={idx}
              className="absolute animate-theme-lantern"
              style={{
                left: `${orb.x}%`,
                top: `${orb.y}%`,
                width: `${orb.size}px`,
                height: `${orb.size}px`,
                animationDelay: orb.delay,
              }}
            >
              <svg viewBox="0 0 64 64" className="w-full h-full">
                <g
                  fill="none"
                  stroke={idx % 2 === 0 ? (isDark ? '#34d399' : '#059669') : isDark ? '#fbbf24' : '#d97706'}
                  strokeWidth="1.6"
                  strokeOpacity={isDark ? '0.42' : '0.32'}
                >
                  <rect x="16" y="16" width="32" height="32" rx="3" />
                  <rect x="16" y="16" width="32" height="32" rx="3" transform="rotate(45 32 32)" />
                  <circle cx="32" cy="32" r="5" />
                </g>
              </svg>
            </div>
          ))}
        </>
      )}

      {/* 4. Senja Hangat */}
      {theme === 'senja-hangat' && (
        <>
          <div
            className="absolute -top-28 -right-20 w-[64%] h-[60%] rounded-full blur-3xl animate-theme-aurora"
            style={{
              background: isDark
                ? 'radial-gradient(circle, rgba(245,158,11,0.28) 0%, rgba(225,29,72,0.16) 58%, transparent 78%)'
                : 'radial-gradient(circle, rgba(251,191,36,0.32) 0%, rgba(251,113,133,0.18) 58%, transparent 78%)',
            }}
          />
          <div
            className="absolute -bottom-24 -left-20 w-[54%] h-[50%] rounded-full blur-3xl animate-theme-aurora-slow"
            style={{
              background: isDark
                ? 'radial-gradient(circle, rgba(244,63,94,0.22) 0%, rgba(217,119,6,0.12) 60%, transparent 78%)'
                : 'radial-gradient(circle, rgba(253,186,116,0.28) 0%, rgba(244,114,182,0.16) 60%, transparent 78%)',
            }}
          />
        </>
      )}

      {/* 5. Galaksi Cendekia */}
      {theme === 'galaksi-indigo' && (
        <>
          <div
            className="absolute top-0 left-1/3 w-[56%] h-[52%] rounded-full blur-3xl animate-theme-aurora"
            style={{
              background: isDark
                ? 'radial-gradient(circle, rgba(99,102,241,0.32) 0%, rgba(139,92,246,0.18) 60%, transparent 78%)'
                : 'radial-gradient(circle, rgba(99,102,241,0.22) 0%, rgba(167,139,250,0.18) 60%, transparent 78%)',
            }}
          />
          {STAR_COORDS.map((star, idx) => (
            <span
              key={idx}
              className="absolute rounded-full animate-theme-twinkle"
              style={{
                left: `${star.x}%`,
                top: `${star.y}%`,
                width: `${star.size * 2}px`,
                height: `${star.size * 2}px`,
                animationDelay: star.delay,
                backgroundColor:
                  idx % 3 === 0
                    ? isDark
                      ? '#c4b5fd'
                      : '#6366f1'
                    : isDark
                      ? '#93c5fd'
                      : '#818cf8',
                boxShadow: isDark ? '0 0 10px rgba(165,180,252,0.7)' : '0 0 6px rgba(99,102,241,0.45)',
              }}
            />
          ))}
        </>
      )}

      {/* Interactive click ripples */}
      {!contained &&
        ripples.map((r) => (
          <span
            key={r.id}
            className={`fixed -translate-x-1/2 -translate-y-1/2 rounded-full border-2 ${rippleColor} animate-theme-ripple`}
            style={{ left: `${r.x}px`, top: `${r.y}px` }}
          />
        ))}
    </div>
  );
}
