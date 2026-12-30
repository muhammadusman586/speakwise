import { AccessToken } from "livekit-server-sdk";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface JsonLlm {
  completeJson(messages: ChatMessage[], opts?: { temperature?: number; timeoutMs?: number }): Promise<string>;
}

interface InferenceResponse {
  error?: { code?: unknown; type?: unknown };
  choices?: { message?: { content?: unknown } }[];
}

function isIdentifier(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(value);
}

export class InferenceError extends Error {}

const GATEWAY_URL = "https://agent-gateway.livekit.cloud/v1";

/**
 * Calls a language model through LiveKit Inference, using the same LiveKit project keys as the voice calls.
 * The gateway speaks the OpenAI chat-completions format and accepts a short-lived token with an inference grant.
 */
export class LiveKitInferenceLlm implements JsonLlm {
  constructor(private opts: { apiKey: string; apiSecret: string; model: string; baseUrl?: string }) {}

  private async token() {
    const at = new AccessToken(this.opts.apiKey, this.opts.apiSecret, { identity: "speakwise-api", ttl: 600 });
    at.addInferenceGrant({ perform: true });
    return at.toJwt();
  }

  async completeJson(messages: ChatMessage[], { temperature = 0.2, timeoutMs = 60_000 } = {}) {
    const signal = AbortSignal.timeout(timeoutMs);
    let res: Response;
    try {
      res = await fetch(`${this.opts.baseUrl ?? GATEWAY_URL}/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${await this.token()}` },
        body: JSON.stringify({
          model: this.opts.model,
          messages,
          temperature,
          stream: false,
          response_format: { type: "json_object" },
        }),
        signal,
      });
    } catch {
      throw new InferenceError(signal.aborted ? "Language model request timed out" : "Language model request failed");
    }

    const body: InferenceResponse | null = await res.json().catch(() => null);
    if (signal.aborted) throw new InferenceError(`Language model request timed out (${res.status})`);
    if (!res.ok) {
      const code = [body?.error?.code, body?.error?.type].find(isIdentifier);
      throw new InferenceError(`Language model request failed (${res.status})${code ? ` ${code}` : ""}`);
    }
    if (!body) throw new InferenceError(`Language model returned an invalid response (${res.status})`);
    const content = body.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content) throw new InferenceError("Language model returned an empty answer");
    return content;
  }
}
