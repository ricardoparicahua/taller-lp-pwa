import { useCallback, useEffect, useRef, useState } from 'react';

type RecognitionResult = { results: ArrayLike<ArrayLike<{ transcript: string }>> };

interface SpeechLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: RecognitionResult) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

type RecognitionCtor = new () => SpeechLike;

function getCtor(): RecognitionCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function useSpeech(onTranscript: (texto: string) => void) {
  const [escuchando, setEscuchando] = useState(false);
  const [soportado, setSoportado] = useState(() => !!getCtor());
  const ref = useRef<SpeechLike | null>(null);
  const cb = useRef(onTranscript);
  cb.current = onTranscript;

  useEffect(() => {
    return () => {
      try { ref.current?.stop(); } catch { /* ignorar */ }
    };
  }, []);

  const iniciar = useCallback(() => {
    const Ctor = getCtor();
    if (!Ctor) {
      setSoportado(false);
      return;
    }
    try {
      const rec = new Ctor();
      rec.lang = 'es-PE';
      rec.continuous = false;
      rec.interimResults = false;
      rec.onresult = (e) => {
        const texto = e.results[0]?.[0]?.transcript ?? '';
        if (texto) cb.current(texto);
      };
      rec.onerror = () => setEscuchando(false);
      rec.onend = () => setEscuchando(false);
      rec.start();
      ref.current = rec;
      setEscuchando(true);
      setSoportado(true);
    } catch {
      setEscuchando(false);
    }
  }, []);

  const detener = useCallback(() => {
    try { ref.current?.stop(); } catch { /* ignorar */ }
    setEscuchando(false);
  }, []);

  return { escuchando, soportado, iniciar, detener };
}
