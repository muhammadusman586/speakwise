import { pino } from "pino";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { loggerOptions } from "../src/lib/logger.js";

const secrets = {
  authorization: "Bearer secret-sign-in-token",
  cookie: "__session=secret-session-cookie",
  "x-agent-key": "secret-agent-key",
};
const setCookie = "__client=secret-response-cookie";

async function logsFor(path: string, options: Parameters<typeof pino>[0]) {
  const lines: string[] = [];
  const app = createApp({
    coach: null,
    hints: null,
    requestLogger: pino(options, { write: (line: string) => void lines.push(line) }),
    auth: {
      middleware: (_req, res, next) => {
        res.setHeader("set-cookie", [setCookie]);
        if (path === "/health?fail") return next(new Error("boom"));
        next();
      },
      userIdFrom: () => null,
    },
  });
  await request(app).get(path).set(secrets);
  await new Promise((resolve) => setImmediate(resolve));
  return lines.join("");
}

describe("request logs", () => {
  it.each(["/health", "/api/sessions", "/health?fail"])("hide credentials for %s", async (path) => {
    const output = await logsFor(path, { ...loggerOptions, level: "info" });
    expect(output).toContain("request ");
    expect(output).toContain("[redacted]");
    for (const value of [...Object.values(secrets), setCookie]) expect(output).not.toContain(value);
  });

  it("would contain them without redaction", async () => {
    const output = await logsFor("/health", {});
    for (const value of [...Object.values(secrets), setCookie]) expect(output).toContain(value);
  });
});
