"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { Button } from "@/components/ui/button";

export function AnswerAgain({ question }: { question: string }) {
  const [open, setOpen] = useState(false);

  function begin() {
    window.speechSynthesis?.cancel();
    document.querySelectorAll("audio").forEach((audio) => audio.pause());
    setOpen(true);
  }

  return (
    <>
      <Button type="button" className="btn-brand min-h-11 sm:min-h-9" onClick={begin} aria-haspopup="dialog">
        <Mic /> Answer again
      </Button>
      {open && <RetryDialog question={question} onClose={() => setOpen(false)} />}
    </>
  );
}

function RetryDialog({ question, onClose }: { question: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const [phase, setPhase] = useState<"ready" | "requesting" | "recording" | "stopping">("ready");
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const supported = typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => {
      const current = recorder.current;
      recorder.current = null;
      if (current?.state === "recording") current.stop();
      current?.stream.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);

  async function record() {
    setError("");
    setPhase("requesting");
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!dialog.current?.open) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const current = new MediaRecorder(stream);
      recorder.current = current;
      const chunks: Blob[] = [];
      current.ondataavailable = ({ data }) => {
        if (data.size) chunks.push(data);
      };
      current.onerror = () => {
        if (recorder.current !== current) return;
        recorder.current = null;
        current.stream.getTracks().forEach((track) => track.stop());
        setError("Recording stopped. Try again.");
        setPhase("ready");
      };
      current.onstop = () => {
        if (recorder.current !== current) return;
        recorder.current = null;
        current.stream.getTracks().forEach((track) => track.stop());
        if (chunks.length) {
          setUrl(URL.createObjectURL(new Blob(chunks, { type: current.mimeType || chunks[0].type })));
        } else {
          setError("No audio captured. Try again.");
        }
        setPhase("ready");
      };
      current.start();
      setPhase("recording");
    } catch (err) {
      recorder.current = null;
      stream?.getTracks().forEach((track) => track.stop());
      setError(err instanceof DOMException && err.name === "NotAllowedError"
        ? "Allow microphone access to record your answer."
        : "Couldn’t start recording. Check your microphone and try again.");
      setPhase("ready");
    }
  }

  function stop() {
    setPhase("stopping");
    if (recorder.current?.state === "recording") recorder.current.stop();
  }

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby="retry-question"
      className="m-auto w-[calc(100%-2rem)] max-w-lg space-y-5 rounded-xl bg-card p-6 text-foreground ring-1 ring-ink/10 backdrop:bg-background"
    >
      <h2 id="retry-question" className="text-[22px] leading-snug font-medium wrap-anywhere">{question}</h2>
      {!supported ? (
        <p role="alert">Recording isn’t available in this browser.</p>
      ) : url ? (
        <audio
          aria-label="Your answer"
          controls
          src={url}
          className="w-full"
          onError={() => {
            setUrl("");
            setError("Couldn’t play that recording. Try again.");
          }}
        />
      ) : (
        <p role="status" className="text-sm text-[var(--text-2)]">
          {phase === "recording" ? "Recording…" : "Audio stays here until you close this window."}
        </p>
      )}
      {error && <p role="alert" className="text-sm text-danger-text">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {supported && !url && (
          phase === "recording" ? (
            <Button className="min-h-11" onClick={stop}><Square /> Stop recording</Button>
          ) : (
            <Button className="btn-brand min-h-11" disabled={phase !== "ready"} onClick={record}>
              <Mic /> {phase === "requesting" ? "Waiting for mic…" : phase === "stopping" ? "Finishing…" : "Record answer"}
            </Button>
          )
        )}
        <Button variant="outline" className="min-h-11" onClick={() => dialog.current?.close()}>Back to fix</Button>
      </div>
    </dialog>
  );
}
