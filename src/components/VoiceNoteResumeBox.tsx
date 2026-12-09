import {
  FileAudio,
  Loader2,
  Mic,
  RotateCcw,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { apiRequest } from '../utils/api.ts';

interface VoiceNoteResumeBoxProps {
  context: 'bap' | 'konsultasi';
  studentName?: string;
  currentText: string;
  onApplySummary: (nextText: string) => void;
  title?: string;
}

type VoiceOutputMode = 'transcript_and_recap' | 'transcript_only' | 'recap_only';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike {
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructorLike = new () => SpeechRecognitionInstanceLike;

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructorLike | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructorLike;
    webkitSpeechRecognition?: SpeechRecognitionConstructorLike;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return 'audio/webm';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function normalizeIndonesianSentence(raw: string): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  const withSentenceCaps = cleaned.replace(/(^|[.!?]\s+)([a-z])/g, (_, prefix: string, ch: string) => {
    return `${prefix}${ch.toUpperCase()}`;
  });
  return /[.!?]$/.test(withSentenceCaps) ? withSentenceCaps : `${withSentenceCaps}.`;
}

function buildRecapText(
  transcript: string,
  summary: string,
  mode: VoiceOutputMode,
  context: 'bap' | 'konsultasi',
  studentName?: string,
): string {
  const cleanTranscript = normalizeIndonesianSentence(transcript);
  const cleanSummary = summary.trim();
  const contextHeader =
    context === 'konsultasi' ? 'Hasil Konsultasi Siswa' : 'Hasil Pemeriksaan (BAP)';

  if (mode === 'transcript_only') {
    return cleanTranscript || cleanSummary;
  }
  if (mode === 'recap_only') {
    return cleanSummary || cleanTranscript;
  }

  // transcript_and_recap: pastikan apa yang diucapkan diketik ulang lengkap + direkap rapi
  if (cleanTranscript && cleanSummary && cleanSummary !== cleanTranscript) {
    const normalizedSummaryCheck = cleanSummary.toLowerCase();
    const normalizedTranscriptCheck = cleanTranscript.toLowerCase();
    if (normalizedSummaryCheck.includes(normalizedTranscriptCheck)) {
      return cleanSummary;
    }
    return `Transkrip Ucapan Voice Note:\n${cleanTranscript}\n\nRekap ${contextHeader}${studentName ? ` (${studentName})` : ''}:\n${cleanSummary}`;
  }

  if (cleanTranscript) {
    return `${contextHeader}${studentName ? ` (${studentName})` : ''}:\n${cleanTranscript}`;
  }
  return cleanSummary;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) {
        reject(new Error('Gagal membaca data audio.'));
        return;
      }
      resolve(result.slice(commaIdx + 1));
    };
    reader.onerror = () => reject(new Error('Gagal mengonversi file audio.'));
    reader.readAsDataURL(blob);
  });
}

export function VoiceNoteResumeBox({
  context,
  studentName,
  currentText,
  onApplySummary,
  title = 'Voice Note & Rekap Ketik Otomatis',
}: VoiceNoteResumeBoxProps) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [statusInfo, setStatusInfo] = useState('');
  const [audioUrl, setAudioUrl] = useState('');
  const [lastBlob, setLastBlob] = useState<Blob | null>(null);
  const [lastMime, setLastMime] = useState('audio/webm');
  const [transcript, setTranscript] = useState('');
  const [summary, setSummary] = useState('');
  const [livePreview, setLivePreview] = useState('');
  const [appendMode, setAppendMode] = useState(false);
  const [outputMode, setOutputMode] = useState<VoiceOutputMode>('transcript_and_recap');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const recordingActiveRef = useRef(false);
  const committedSegmentsRef = useRef<string[]>([]);
  const currentSessionFinalRef = useRef('');
  const latestLiveTranscriptRef = useRef('');
  const baseTextBeforeRecordRef = useRef('');

  const currentTextRef = useRef(currentText);
  const appendModeRef = useRef(appendMode);
  const outputModeRef = useRef(outputMode);

  useEffect(() => {
    currentTextRef.current = currentText;
  }, [currentText]);

  useEffect(() => {
    appendModeRef.current = appendMode;
  }, [appendMode]);

  useEffect(() => {
    outputModeRef.current = outputMode;
  }, [outputMode]);

  useEffect(() => {
    return () => {
      recordingActiveRef.current = false;
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) track.stop();
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  function applyResultToColumn(nextBody: string, baseExisting?: string) {
    const cleanBody = nextBody.trim();
    if (!cleanBody) return;
    const base =
      baseExisting !== undefined ? baseExisting.trim() : currentTextRef.current.trim();
    const combined = appendModeRef.current && base ? `${base}\n\n${cleanBody}` : cleanBody;
    onApplySummary(combined);
  }

  async function processAudioResume(
    blob: Blob | null,
    mimeType: string,
    spokenTranscriptHint: string,
    baseExisting?: string,
  ) {
    const cleanHint = normalizeIndonesianSentence(spokenTranscriptHint);

    // Segera ketik ulang teks hasil tangkapan mikrofon ke kolom di bawahnya agar user langsung melihat hasil
    if (cleanHint) {
      setTranscript(cleanHint);
      const immediateText = buildRecapText(
        cleanHint,
        '',
        outputModeRef.current,
        context,
        studentName,
      );
      applyResultToColumn(immediateText, baseExisting);
    }

    if (!blob || blob.size < 256) {
      if (cleanHint) {
        setSummary(cleanHint);
        setStatusInfo('Ucapan voice note berhasil diketik ulang dan direkap ke kolom di bawah.');
      } else {
        setError('Suara belum terdeteksi. Silakan rekam ulang lebih jelas atau ketik manual.');
      }
      return;
    }

    if (blob.size > 3_900_000) {
      if (cleanHint) {
        setStatusInfo('Ucapan voice note berhasil diketik ulang dari suara langsung ke kolom di bawah.');
      } else {
        setError('Ukuran rekaman/file audio maksimal ~3,8 MB agar dapat diproses dengan cepat.');
      }
      return;
    }

    setProcessing(true);
    setError('');
    setStatusInfo(
      cleanHint
        ? 'Menyempurnakan ketikan & merekap hasil voice note ke kolom di bawah...'
        : 'Mentranskripsi & merekap pembicaraan secara otomatis ke kolom di bawah...',
    );
    try {
      const audioBase64 = await blobToBase64(blob);
      const res = await apiRequest<{ transcript: string; summary: string }>(
        '/api/voice-note/resume',
        {
          method: 'POST',
          body: JSON.stringify({
            audioBase64,
            mimeType: mimeType || blob.type || 'audio/webm',
            context,
            studentName: studentName || '',
            hintTranscript: cleanHint,
          }),
        },
      );
      const finalTranscript = normalizeIndonesianSentence(res.transcript || cleanHint);
      const finalSummary = (res.summary || '').trim();
      setTranscript(finalTranscript);
      setSummary(finalSummary);

      const formattedColumnText = buildRecapText(
        finalTranscript,
        finalSummary,
        outputModeRef.current,
        context,
        studentName,
      );
      if (formattedColumnText) {
        applyResultToColumn(formattedColumnText, baseExisting);
      }
      setStatusInfo(
        'Ucapan voice note berhasil diketik ulang dan direkap ke kolom keterangan di bawah.',
      );
    } catch (err) {
      if (cleanHint) {
        const fallbackText = buildRecapText(
          cleanHint,
          '',
          outputModeRef.current,
          context,
          studentName,
        );
        applyResultToColumn(fallbackText, baseExisting);
        setStatusInfo(
          'Ucapan voice note berhasil diketik ulang otomatis dari mikrofon ke kolom di bawah.',
        );
      } else {
        setStatusInfo('');
        setError(
          err instanceof Error
            ? err.message
            : 'Gagal memproses voice note. Anda tetap dapat mengetik keterangan secara manual.',
        );
      }
    } finally {
      setProcessing(false);
    }
  }

  function startSpeechRecognition(baseExisting: string) {
    const SpeechRec = getSpeechRecognitionConstructor();
    if (!SpeechRec) return false;
    try {
      const rec = new SpeechRec();
      rec.lang = 'id-ID';
      rec.continuous = true;
      rec.interimResults = true;

      rec.onresult = (ev: SpeechRecognitionEventLike) => {
        let sessionFinal = '';
        let sessionInterim = '';
        for (let i = 0; i < ev.results.length; i++) {
          const item = ev.results[i];
          const text = item?.[0]?.transcript || '';
          if (item.isFinal) {
            sessionFinal += `${text} `;
          } else {
            sessionInterim += `${text} `;
          }
        }
        currentSessionFinalRef.current = sessionFinal.trim();
        const fullLive = [
          ...committedSegmentsRef.current,
          currentSessionFinalRef.current,
          sessionInterim.trim(),
        ]
          .filter(Boolean)
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();

        latestLiveTranscriptRef.current = fullLive;
        setLivePreview(fullLive);

        // Langsung ketik ulang secara real-time di kolom keterangan bawahnya saat berbicara
        if (fullLive) {
          const liveNormalized = normalizeIndonesianSentence(fullLive);
          applyResultToColumn(liveNormalized, baseExisting);
        }
      };

      rec.onerror = () => {
        // Biarkan MediaRecorder tetap berjalan walau speech recognition mengalami gangguan sementara
      };

      rec.onend = () => {
        if (currentSessionFinalRef.current) {
          committedSegmentsRef.current.push(currentSessionFinalRef.current);
          currentSessionFinalRef.current = '';
        }
        if (recordingActiveRef.current) {
          try {
            rec.start();
          } catch {
            // ignore auto-restart failure
          }
        }
      };

      recognitionRef.current = rec;
      rec.start();
      return true;
    } catch {
      return false;
    }
  }

  async function startRecording() {
    setError('');
    setStatusInfo('');
    setLivePreview('');
    committedSegmentsRef.current = [];
    currentSessionFinalRef.current = '';
    latestLiveTranscriptRef.current = '';
    const snapshotBase = currentTextRef.current;
    baseTextBeforeRecordRef.current = snapshotBase;

    const hasMedia =
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== 'undefined';
    const hasSpeech = Boolean(getSpeechRecognitionConstructor());

    if (!hasMedia && !hasSpeech) {
      setError('Peramban tidak mendukung perekaman mikrofon langsung. Silakan gunakan Unggah Audio.');
      return;
    }

    recordingActiveRef.current = true;
    setRecording(true);
    setSeconds(0);
    timerRef.current = window.setInterval(() => {
      setSeconds((s) => s + 1);
    }, 1000);

    // Jalankan SpeechRecognition browser (id-ID) agar ucapan langsung diketik otomatis
    const speechStarted = startSpeechRecognition(snapshotBase);

    if (!hasMedia) {
      if (!speechStarted) {
        recordingActiveRef.current = false;
        setRecording(false);
        if (timerRef.current) window.clearInterval(timerRef.current);
        setError('Mikrofon tidak dapat diakses pada peramban ini.');
      }
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const chosenMime = pickSupportedAudioMime();
      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);
      const effectiveMime = (recorder.mimeType || chosenMime || 'audio/webm')
        .split(';')[0]
        .trim();

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        if (streamRef.current) {
          for (const track of streamRef.current.getTracks()) track.stop();
          streamRef.current = null;
        }

        // Tunggu sejenak agar hasil kata terakhir dari SpeechRecognition ikut tertangkap
        window.setTimeout(() => {
          const blob = new Blob(chunksRef.current, { type: effectiveMime || 'audio/webm' });
          chunksRef.current = [];
          setRecording(false);

          const capturedSpeech = latestLiveTranscriptRef.current.trim();
          if (blob.size >= 256) {
            const url = URL.createObjectURL(blob);
            setAudioUrl((prev) => {
              if (prev) URL.revokeObjectURL(prev);
              return url;
            });
            setLastBlob(blob);
            setLastMime(effectiveMime || 'audio/webm');
          }

          void processAudioResume(
            blob.size >= 256 ? blob : null,
            effectiveMime || 'audio/webm',
            capturedSpeech,
            baseTextBeforeRecordRef.current,
          );
        }, 280);
      };

      mediaRecorderRef.current = recorder;
      recorder.start(500);
    } catch {
      if (speechStarted) {
        // Jika SpeechRecognition berhasil jalan walau MediaRecorder gagal, biarkan user tetap dikte suara
        return;
      }
      recordingActiveRef.current = false;
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setError(
        'Izin mikrofon tidak tersedia atau ditolak. Aktifkan izin mikrofon di browser atau unggah rekaman audio.',
      );
      setRecording(false);
    }
  }

  function stopRecording() {
    recordingActiveRef.current = false;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      return;
    }

    // Mode fallback ketika hanya SpeechRecognition yang aktif tanpa MediaRecorder
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    window.setTimeout(() => {
      setRecording(false);
      const capturedSpeech = latestLiveTranscriptRef.current.trim();
      void processAudioResume(null, 'audio/webm', capturedSpeech, baseTextBeforeRecordRef.current);
    }, 280);
  }

  function handleAudioUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setStatusInfo('');
    setLivePreview('');
    const mime = (file.type || 'audio/mpeg').split(';')[0].trim().toLowerCase();
    const url = URL.createObjectURL(file);
    setAudioUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return url;
    });
    setLastBlob(file);
    setLastMime(mime);
    baseTextBeforeRecordRef.current = currentTextRef.current;
    void processAudioResume(file, mime, '', baseTextBeforeRecordRef.current);
  }

  function handleModeChange(nextMode: VoiceOutputMode) {
    setOutputMode(nextMode);
    outputModeRef.current = nextMode;
    if (transcript || summary) {
      const formatted = buildRecapText(transcript, summary, nextMode, context, studentName);
      if (formatted) {
        applyResultToColumn(formatted, baseTextBeforeRecordRef.current);
      }
    }
  }

  function handleClearVoiceNote() {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl('');
    setLastBlob(null);
    setTranscript('');
    setSummary('');
    setLivePreview('');
    setStatusInfo('');
    setError('');
    setSeconds(0);
  }

  return (
    <div className="p-3 rounded-lg border border-teal-200/80 dark:border-teal-900/60 bg-teal-50/40 dark:bg-teal-950/20 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
          <span className="text-xs font-bold text-slate-800 dark:text-slate-100">{title}</span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={outputMode}
            onChange={(e) => handleModeChange(e.target.value as VoiceOutputMode)}
            title="Format ketikan otomatis di kolom bawah"
            className="px-2 py-1 text-[11px] font-semibold rounded border border-teal-200 dark:border-teal-800 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            <option value="transcript_and_recap">Ketik Ulang + Rekap Otomatis</option>
            <option value="transcript_only">Ketik Ulang Ucapan Saja</option>
            <option value="recap_only">Rekap Resmi Saja</option>
          </select>

          <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={appendMode}
              onChange={(e) => setAppendMode(e.target.checked)}
              className="w-3.5 h-3.5 rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer"
            />
            <span>Tambahkan ke teks yang sudah ada</span>
          </label>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {!recording ? (
          <button
            type="button"
            disabled={processing}
            onClick={() => void startRecording()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
          >
            <Mic className="w-3.5 h-3.5" />
            <span>Rekam Voice Note</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={stopRecording}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            <span>Stop &amp; Rekap ke Kolom ({formatDuration(seconds)})</span>
          </button>
        )}

        <label
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer ${
            recording || processing ? 'opacity-50 pointer-events-none' : ''
          }`}
        >
          <FileAudio className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
          <span>Unggah Audio</span>
          <input
            type="file"
            accept="audio/webm,audio/mp4,audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/m4a,audio/aac"
            className="hidden"
            onChange={handleAudioUpload}
          />
        </label>

        {(lastBlob || transcript) && !recording && (
          <button
            type="button"
            disabled={processing}
            onClick={() =>
              void processAudioResume(
                lastBlob,
                lastMime,
                transcript || livePreview,
                baseTextBeforeRecordRef.current,
              )
            }
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-teal-300 dark:border-teal-800 bg-white dark:bg-slate-800 text-xs font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Rekap Ulang ke Kolom</span>
          </button>
        )}

        {(audioUrl || transcript || livePreview) && !recording && !processing && (
          <button
            type="button"
            onClick={handleClearVoiceNote}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Hapus Audio</span>
          </button>
        )}

        {processing && (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 dark:text-teal-300">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>Mengetik ulang &amp; merekap suara...</span>
          </span>
        )}
      </div>

      {recording && (
        <div className="space-y-1">
          <p className="text-[11px] font-medium text-red-700 dark:text-red-300">
            Sedang merekam ({formatDuration(seconds)}). Sistem langsung mengetik ucapan Anda ke
            kolom di bawah. Klik Stop &amp; Rekap ke Kolom setelah selesai.
          </p>
          {livePreview && (
            <p className="text-[11px] text-slate-700 dark:text-slate-200 bg-white/80 dark:bg-slate-900/70 border border-teal-200 dark:border-teal-800 rounded px-2.5 py-1.5 italic">
              &ldquo;{livePreview}&rdquo;
            </p>
          )}
        </div>
      )}

      {error && (
        <p className="text-[11px] font-medium text-red-700 dark:text-red-300">{error}</p>
      )}

      {statusInfo && !error && (
        <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
          {statusInfo}
        </p>
      )}

      {audioUrl && <audio controls src={audioUrl} className="w-full h-8 rounded" />}

      {transcript && (
        <details className="text-[11px] text-slate-600 dark:text-slate-300 bg-white/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-md px-2.5 py-1.5">
          <summary className="font-semibold cursor-pointer select-none">
            Lihat Teks Ucapan Asli Voice Note
          </summary>
          <p className="mt-1 whitespace-pre-wrap leading-relaxed">{transcript}</p>
        </details>
      )}
    </div>
  );
}
