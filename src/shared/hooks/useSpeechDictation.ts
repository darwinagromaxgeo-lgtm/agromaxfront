import { useEffect, useRef, useState } from 'react';

interface RecognitionResult { isFinal: boolean; [index: number]: { transcript: string }; }
interface RecognitionEvent { resultIndex: number; results: ArrayLike<RecognitionResult>; }
interface Recognition {
  lang: string; continuous: boolean; interimResults: boolean;
  phrases?: unknown[];
  onresult: ((event: RecognitionEvent) => void) | null; onstart: (() => void) | null;
  onend: (() => void) | null; onerror: ((event: { error: string }) => void) | null;
  start(): void; stop(): void; abort(): void;
}
type SpeechWindow = Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition; SpeechRecognitionPhrase?: new (phrase: string, boost: number) => unknown };
const errors: Record<string, string> = { 'not-allowed': 'Permite el uso del micrófono en el navegador y vuelve a intentar.', 'service-not-allowed': 'El navegador no permite el servicio de dictado. Puedes escribir el texto.', 'audio-capture': 'No se encontró un micrófono disponible.', network: 'El dictado necesita conexión. Revisa internet o escribe el texto.', 'no-speech': 'No se escuchó una frase. Intenta nuevamente.', 'language-not-supported': 'No está disponible el dictado en español en este navegador.' };

export function useSpeechDictation(onText: (text: string) => void, phrases: string[] = []) {
  const callback = useRef(onText); callback.current = onText;
  const vocabulary = useRef(phrases); vocabulary.current = phrases;
  const biasUnsupported = useRef(false), restart = useRef<() => void>();
  const controller = useRef<Recognition | null>(null);
  const mounted = useRef(true);
  const [active, setActive] = useState(false), [interim, setInterim] = useState(''), [error, setError] = useState('');
  const constructor = typeof window === 'undefined' ? undefined : (window as SpeechWindow).SpeechRecognition || (window as SpeechWindow).webkitSpeechRecognition;
  const supported = !!constructor && (typeof window === 'undefined' || window.isSecureContext !== false);
  const clear = (recognition: Recognition, abort: boolean) => {
    recognition.onresult = null; recognition.onstart = null; recognition.onend = null; recognition.onerror = null;
    if (controller.current === recognition) controller.current = null;
    if (abort) { try { recognition.abort(); } catch { /* Already stopped. */ } }
    if (mounted.current) { setActive(false); setInterim(''); }
  };
  const cancel = () => { if (controller.current) clear(controller.current, true); };
  const start = () => {
    if (!constructor || !supported || controller.current) return;
    setError(''); setInterim('');
    let recognition: Recognition;
    try { recognition = new constructor(); }
    catch { setError('No se pudo iniciar el micrófono. Puedes escribir el texto.'); return; }
    const finalized = new Set<number>();
    controller.current = recognition; recognition.lang = 'es-PE'; recognition.continuous = false; recognition.interimResults = true;
    const Phrase = (window as SpeechWindow).SpeechRecognitionPhrase;
    if (!biasUnsupported.current && Phrase && 'phrases' in recognition && vocabulary.current.length) {
      try { recognition.phrases = vocabulary.current.map(phrase => new Phrase(phrase, 3)); }
      catch { biasUnsupported.current = true; }
    }
    recognition.onstart = () => { if (mounted.current) setActive(true); };
    recognition.onresult = event => {
      if (!mounted.current || controller.current !== recognition) return;
      const partial: string[] = [];
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i], text = result[0]?.transcript?.trim(); if (!text) continue;
        if (result.isFinal) { if (!finalized.has(i)) { finalized.add(i); callback.current(text); } }
        else partial.push(text);
      }
      setInterim(partial.join(' '));
    };
    recognition.onerror = event => {
      if (event.error === 'phrases-not-supported' && !biasUnsupported.current) {
        biasUnsupported.current = true; clear(recognition, true);
        if (mounted.current && !finalized.size) restart.current?.();
        return;
      }
      if (event.error !== 'aborted' && mounted.current) setError(errors[event.error] || 'No se pudo reconocer la voz. Puedes corregir o escribir el texto.');
      clear(recognition, true);
    };
    recognition.onend = () => clear(recognition, false);
    try { setActive(true); recognition.start(); }
    catch { clear(recognition, true); setError('No se pudo iniciar el micrófono. Revisa los permisos del navegador.'); }
  };
  restart.current = start;
  const stop = () => { try { controller.current?.stop(); } catch { cancel(); } };
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; if (controller.current) clear(controller.current, true); }; }, []);
  return { supported, active, interim, error, start, stop, cancel };
}
