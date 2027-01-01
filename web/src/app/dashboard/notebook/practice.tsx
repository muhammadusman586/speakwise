"use client";

import { useState } from "react";
import { Mic, Square, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { compareSpeech, useListen, useSpeak } from "@/hooks/use-speech";

export function Practice({ text, slow }: { text: string; slow: boolean }) {
  const speech = useSpeak();
  const mic = useListen();
  const [feedback, setFeedback] = useState("");
  const playing = !!speech.speakingId;
  const listening = !!mic.listeningId;

  async function repeat() {
    if (listening) return mic.stop();
    setFeedback("");
    const heard = await mic.listen("repeat", { continuous: !slow });
    if (!heard) return setFeedback("Nothing heard. Try again.");
    const score = Math.max(...heard.alternatives.map((said) => compareSpeech(text, said).score));
    setFeedback(score === 100 ? "Full match" : `${score}% match · Heard “${heard.alternatives[0]}”`);
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-[var(--column)] p-3 text-[13px]">
      {speech.supported && (
        <Button
          variant="ghost"
          className="btn-quiet"
          disabled={listening}
          onClick={() => speech.speak("example", text, slow ? 0.6 : 0.85)}
        >
          {playing ? <Square /> : <Volume2 />} {playing ? "Stop" : "Listen"}
        </Button>
      )}
      {mic.supported ? (
        <Button variant={listening ? "destructive" : "default"} onClick={repeat}>
          {listening ? <Square /> : <Mic />} {listening ? "Done" : "Say it"}
        </Button>
      ) : (
        <span className="text-muted-foreground">Use Chrome, Edge or Safari to practise speaking.</span>
      )}
      <span role="status" className="min-w-0 [overflow-wrap:anywhere]">
        {mic.error ?? feedback}
      </span>
    </div>
  );
}
