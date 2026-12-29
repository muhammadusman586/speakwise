import { COACH_PORT } from "./env.mjs";

const gateway = "https://agent-gateway.livekit.cloud/v1/chat/completions";
const realFetch = globalThis.fetch;

globalThis.fetch = (input, init) => realFetch(input === gateway ? `http://localhost:${COACH_PORT}` : input, init);
