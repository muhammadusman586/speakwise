import { AccessToken } from "livekit-server-sdk";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

/** Anything that can turn chat messages into a JSON string. Swapped for a fake in tests. */
export interface JsonLlm {
  completeJson(messages: ChatMessage[], opts?: { temperature?: number; timeoutMs?: number }): Promise<string>;
}

const GATEWAY_URL = "https://agent-gateway.livekit.cloud/v1";

/**
 * Calls a language model through LiveKit Inference, using the same LiveKit project keys as the voice calls.
 * The gateway speaks the OpenAI chat-completions format and accepts a short-lived token with an inference grant.
 */
export class LiveKitInferenceLlm implements JsonLlm {
  constructor(
    private opts: { apiKey: string; apiSecret: string; model: string; baseUrl?: string },
  ) {}

  private async token() {
    const at = new AccessToken(this.opts.apiKey, this.opts.apiSecret, { identity: "speakwise-api", ttl: 600 });
    at.addInferenceGrant({ perform: true });
    return at.toJwt();
  }

  async completeJson(messages: ChatMessage[], { temperature = 0.2, timeoutMs = 60_000 } = {}) {
    const res = await fetch(`${this.opts.baseUrl ?? GATEWAY_URL}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${await this.token()}` },
      body: JSON.stringify({
        model: this.opts.model,
        messages,
        temperature,
        stream: false,
        response_format: { type: "json_object" },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      const detail = (await res.text().catch(() => "")).slice(0, 300);
      throw new Error(`Language model request failed (${res.status}) ${detail}`);
    }
    const body = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const content = body.choices?.[0]?.message?.content;
    if (!content) throw new Error("Language model returned an empty answer");
    return content;
  }
}
