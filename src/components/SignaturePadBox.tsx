import { Eraser } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';

interface SignaturePadBoxProps {
  label: string;
  signerName: string;
  value?: string;
  onChange: (dataUrl: string) => void;
}

export function SignaturePadBox({ label, signerName, value, onChange }: SignaturePadBoxProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const hasStrokeRef = useRef(false);
  const [editing, setEditing] = useState(!value);

  useEffect(() => {
    if (!value) {
      setEditing(true);
    }
  }, [value]);

  function getCoords(e: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * canvas.width) / rect.width,
      y: ((e.clientY - rect.top) * canvas.height) / rect.height,
    };
  }

  function handleDown(e: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const { x, y } = getCoords(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0f172a';
  }

  function handleMove(e: PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    hasStrokeRef.current = true;
  }

  function handleUp(e: PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const canvas = canvasRef.current;
    if (canvas) {
      if (canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
      if (hasStrokeRef.current) {
        onChange(canvas.toDataURL('image/png'));
      }
    }
  }

  function handleClear() {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    hasStrokeRef.current = false;
    onChange('');
    setEditing(true);
  }

  return (
    <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">{label}</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {signerName || '-'}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {value ? (
            <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
              Terisi
            </span>
          ) : (
            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[10px] font-semibold">
              Kosong
            </span>
          )}
          <button
            type="button"
            onClick={handleClear}
            title={`Ulangi ${label}`}
            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            <Eraser className="w-3 h-3" />
            <span>Ulangi</span>
          </button>
        </div>
      </div>

      {value && !editing ? (
        <div
          onClick={() => setEditing(true)}
          title="Klik untuk tanda tangan ulang"
          className="h-24 rounded border border-emerald-200 dark:border-emerald-800 bg-slate-50 flex items-center justify-center p-2 cursor-pointer hover:border-teal-400"
        >
          <img src={value} alt={label} className="max-h-full max-w-full object-contain" />
        </div>
      ) : (
        <div className="relative rounded border border-dashed border-slate-300 dark:border-slate-700 bg-white overflow-hidden">
          <canvas
            ref={canvasRef}
            width={340}
            height={110}
            onPointerDown={handleDown}
            onPointerMove={handleMove}
            onPointerUp={handleUp}
            onPointerCancel={handleUp}
            className="w-full h-24 touch-none cursor-crosshair block bg-white"
          />
          {!value && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <span className="text-[11px] text-slate-400">Goreskan {label} di sini</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
