'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { enqueue, pendingCount, syncPending } from '@/lib/queue';

type Phase = 'idle' | 'arming' | 'live' | 'saving';

function pickMime(): string {
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  for (const type of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) return type;
  }
  return '';
}

const BARS = 40;

export default function Recorder() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>('idle');
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState<number[]>(Array(BARS).fill(0.06));
  const [pending, setPending] = useState(0);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const startedAtRef = useRef<number>(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);
  const discardRef = useRef(false);

  const refreshPending = useCallback(async () => setPending(await pendingCount()), []);

  useEffect(() => {
    void refreshPending();
    const flush = async () => {
      const res = await syncPending();
      setPending(res.pending);
      if (res.uploaded) router.refresh();
    };
    void flush();
    window.addEventListener('online', flush);
    const timer = window.setInterval(flush, 30_000);
    return () => {
      window.removeEventListener('online', flush);
      window.clearInterval(timer);
    };
  }, [refreshPending, router]);

  const stopMeter = () => {
    cancelAnimationFrame(rafRef.current);
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    setLevel(Array(BARS).fill(0.06));
  };

  const teardown = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    recorderRef.current = null;
    stopMeter();
  };

  async function start() {
    setError('');
    setSaved(null);
    setPhase('arming');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser cannot record audio.');
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current = stream;

      const mimeType = pickMime();
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recorderRef.current = recorder;
      chunksRef.current = [];
      discardRef.current = false;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => void finish(recorder.mimeType || mimeType || 'audio/webm');

      recorder.start(1000);
      startedAtRef.current = Date.now();
      setSeconds(0);
      setPhase('live');

      // Level meter: RMS of the analyser, newest sample on the right.
      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.fftSize);

      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i += 1) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / data.length);
        setLevel((prev) => [...prev.slice(1), Math.min(1, Math.max(0.06, rms * 4))]);
        setSeconds(Math.floor((Date.now() - startedAtRef.current) / 1000));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch (err) {
      teardown();
      setPhase('idle');
      const message = (err as Error).message ?? '';
      setError(
        /denied|NotAllowed/i.test(message)
          ? 'Microphone access is blocked. Allow it for this site, then try again.'
          : message || 'Could not start recording.',
      );
    }
  }

  async function finish(mime: string) {
    const durationMs = Date.now() - startedAtRef.current;
    const blob = new Blob(chunksRef.current, { type: mime });
    chunksRef.current = [];
    teardown();

    if (discardRef.current) {
      setPhase('idle');
      return;
    }
    if (blob.size === 0) {
      setPhase('idle');
      setError('Nothing was captured — the microphone returned silence. Try again.');
      return;
    }

    setPhase('saving');
    const id = crypto.randomUUID();
    const recordedAt = new Date(startedAtRef.current).toISOString();

    // IndexedDB first: the audio exists on the device before any network call.
    await enqueue({ id, recorded_at: recordedAt, duration_ms: durationMs, mime, blob });
    setPending(await pendingCount());

    const res = await syncPending();
    setPending(res.pending);
    setSaved(`${Math.round(durationMs / 1000)}s note saved${res.pending ? ' — uploading when online' : ''}`);
    setPhase('idle');
    if (res.uploaded) router.refresh();
  }

  function stop() {
    recorderRef.current?.stop();
  }

  function cancel() {
    discardRef.current = true;
    recorderRef.current?.stop();
  }

  return (
    <div className="recorder">
      {pending > 0 && (
        <div className="pending">
          <span>{pending} note{pending > 1 ? 's' : ''} waiting to upload</span>
          <span className="spacer" />
          <button
            className="ghost"
            onClick={async () => {
              const res = await syncPending();
              setPending(res.pending);
              if (res.uploaded) router.refresh();
            }}
          >
            Retry
          </button>
        </div>
      )}

      <div className="timer">{formatClock(seconds)}</div>

      <div className="meter">
        {level.map((v, i) => (
          <span key={i} className="bar" style={{ height: `${Math.round(v * 56) + 4}px`, opacity: 0.35 + v }} />
        ))}
      </div>

      <button
        className={`record-btn ${phase === 'live' ? 'live' : ''}`}
        onClick={phase === 'live' ? stop : start}
        disabled={phase === 'arming' || phase === 'saving'}
        aria-label={phase === 'live' ? 'Stop recording' : 'Start recording'}
      >
        <span className="glyph" />
      </button>

      <p className="hint">
        {phase === 'live'
          ? 'Recording — tap the square to stop.'
          : phase === 'saving'
            ? 'Saving…'
            : error || saved || 'Tap to record. Keep this screen open while you talk.'}
      </p>

      {phase === 'live' && (
        <button className="ghost" onClick={cancel}>
          Discard
        </button>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  );
}

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
