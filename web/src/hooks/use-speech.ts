"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

/* ---------- Reading text aloud (browser text-to-speech) ---------- */

const PREFERRED_VOICES = [/Google UK English Female/i, /Google US English/i, /Samantha/i, /Daniel/i, /Microsoft (Aria|Jenny|Libby)/i];

function pickVoice(voices: SpeechSynthesisVoice[]) {
  const english = voices.filter((v) => v.lang?.toLowerCase().startsWith("en"));
  for (const re of PREFERRED_VOICES) {
    const v = english.find((x) => re.test(x.name));
    if (v) return v;
  }
  return english.find((v) => v.lang === "en-US") ?? english[0] ?? null;
}

const subscribeVoices = (cb: () => void) => {
  if (typeof window === "undefined" || !window.speechSynthesis) return () => {};
  window.speechSynthesis.addEventListener("voiceschanged", cb);
  return () => window.speechSynthesis.removeEventListener("voiceschanged", cb);
};
const canSpeakNow = () => typeof window !== "undefined" && "speechSynthesis" in window;

/** Reads English text aloud. Only one thing plays at a time across the page. */
export function useSpeak() {
  const supported = useSyncExternalStore(subscribeVoices, canSpeakNow, () => false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  const speak = useCallback((id: string, text: string, rate = 0.9) => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    if (speakingId === id) return setSpeakingId(null);
    const u = new SpeechSynthesisUtterance(text);
    const voice = pickVoice(synth.getVoices());
    if (voice) u.voice = voice;
    u.lang = voice?.lang ?? "en-US";
    u.rate = rate;
    u.onend = u.onerror = () => setSpeakingId((cur) => (cur === id ? null : cur));
    setSpeakingId(id);
    synth.speak(u);
  }, [speakingId]);

  return { supported, speak, speakingId };
}

/* ---------- Listening to the learner (browser speech recognition) ---------- */

interface RecognitionResultList {
  length: number;
  [i: number]: { length: number; isFinal: boolean; [j: number]: { transcript: string; confidence: number } };
}
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { results: RecognitionResultList }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type RecognitionCtor = new () => Recognition;

const getRecognition = (): RecognitionCtor | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};
const noop = () => () => {};

export interface Heard {
  /** Best guess first. */
  alternatives: string[];
}

/** Listens once (until the learner stops talking) and returns what was heard. Chrome, Edge and Safari support this. */
export function useListen() {
  const supported = useSyncExternalStore(noop, () => getRecognition() !== null, () => false);
  const [listeningId, setListeningId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<Recognition | null>(null);

  useEffect(() => () => rec.current?.abort(), []);

  const listen = useCallback((id: string, opts: { continuous?: boolean } = {}) => {
    const Ctor = getRecognition();
    if (!Ctor) return Promise.resolve<Heard | null>(null);
    rec.current?.abort();
    window.speechSynthesis?.cancel();
    setError(null);
    return new Promise<Heard | null>((resolve) => {
      const r = new Ctor();
      rec.current = r;
      r.lang = "en-US";
      r.interimResults = false;
      r.continuous = !!opts.continuous;
      r.maxAlternatives = 5;
      const finals: string[] = [];
      let alternatives: string[] = [];
      r.onresult = (e) => {
        finals.length = 0;
        alternatives = [];
        for (let i = 0; i < e.results.length; i++) {
          const res = e.results[i]!;
          finals.push(res[0]!.transcript);
          if (e.results.length === 1) for (let j = 0; j < res.length; j++) alternatives.push(res[j]!.transcript);
        }
      };
      r.onerror = (e) => {
        if (e.error === "not-allowed") setError("Allow microphone access to practise.");
        else if (e.error !== "no-speech" && e.error !== "aborted") setError("Could not hear you. Try again.");
      };
      r.onend = () => {
        setListeningId((cur) => (cur === id ? null : cur));
        const joined = finals.join(" ").trim();
        resolve(joined ? { alternatives: alternatives.length ? alternatives : [joined] } : null);
      };
      setListeningId(id);
      r.start();
    });
  }, []);

  const stop = useCallback(() => rec.current?.stop(), []);

  return { supported, listen, stop, listeningId, error };
}

/* ---------- Comparing what was said with the target ---------- */

export const toWords = (s: string) =>
  s.toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9' ]+/g, " ").split(/\s+/).filter(Boolean);

/** Which target words the learner said, in order (longest common subsequence), and the match percentage. */
export function compareSpeech(target: string, said: string) {
  const t = toWords(target);
  const s = toWords(said);
  const dp = Array.from({ length: t.length + 1 }, () => new Array<number>(s.length + 1).fill(0));
  for (let i = t.length - 1; i >= 0; i--)
    for (let j = s.length - 1; j >= 0; j--) dp[i]![j] = t[i] === s[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
  const hit = new Array<boolean>(t.length).fill(false);
  for (let i = 0, j = 0; i < t.length && j < s.length; ) {
    if (t[i] === s[j]) {
      hit[i] = true;
      i++;
      j++;
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) i++;
    else j++;
  }
  const score = t.length ? Math.round((dp[0]![0]! / t.length) * 100) : 0;
  return { words: t.map((w, i) => ({ word: w, said: hit[i]! })), score };
}
