import { DrizzleQueryError } from "drizzle-orm/errors";
import { pino } from "pino";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { BackgroundJobs } from "../src/lib/jobs.js";
import { loggerOptions, requestContext, safeError } from "../src/lib/logger.js";

const UUID = /^[0-9a-f-]{36}$/;
const secrets = {
  authorization: "Bearer secret-sign-in-token",
  cookie: "__session=secret-session-cookie",
  "x-agent-key": "secret-agent-key",
  "x-forwarded-for": "203.0.113.77",
};
const setCookie = "__client=secret-response-cookie";

function setup(fail?: Error) {
  const lines: Record<string, any>[] = [];
  const log = pino({ ...loggerOptions, level: "info" }, { write: (line: string) => void lines.push(JSON.parse(line)) });
  const app = createApp({
    coach: null,
    hints: null,
    requestLogger: log,
    auth: {
      middleware: (_req, res, next) => {
        res.setHeader("set-cookie", [setCookie]);
        next(fail);
      },
      userIdFrom: (req) => req.header("x-test-user") ?? null,
    },
  });
  return { app, lines, log };
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

describe("request logs", () => {
  it.each([
    ["/health", undefined, 200, 30, undefined],
    ["/api/sessions?token=secret-query", undefined, 401, 40, "unauthenticated"],
    ["/health", new Error("boom"), 500, 50, "internal_error"],
  ])("write one safe line for %s (%s)", async (path, fail, status, level, code) => {
    const { app, lines } = setup(fail);
    const res = await request(app).get(path).set(secrets).expect(status);
    await settle();
    const done = lines.filter((l) => l.msg === "request completed");
    expect(done).toHaveLength(1);
    expect(done[0]).toMatchObject({ level, method: "GET", path: path.split("?")[0], status, requestId: res.headers["x-request-id"] });
    expect(done[0]!.code).toBe(code);
    expect(done[0]!.ms).toBeGreaterThanOrEqual(0);
    const output = JSON.stringify(lines);
    for (const value of [...Object.values(secrets), setCookie, "secret-query"]) expect(output).not.toContain(value);
  });

  it("gives the error line the same id as the response", async () => {
    const { app, lines } = setup(new Error("boom"));
    const res = await request(app).post("/api/sessions").send({ scenarioId: "viva" }).expect(500);
    const error = lines.find((l) => l.msg === "Unhandled error");
    expect(error).toMatchObject({ requestId: res.headers["x-request-id"], err: { message: "boom" } });
  });

  it("keeps a valid id from the caller and replaces anything else", async () => {
    const { app } = setup();
    const id = "3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b";
    expect((await request(app).get("/health").set("x-request-id", id)).headers["x-request-id"]).toBe(id);
    const other = (await request(app).get("/health").set("x-request-id", "not a real id")).headers["x-request-id"];
    expect(other).toMatch(UUID);
  });

  it("lets the browser read the id", async () => {
    const { app } = setup();
    const res = await request(app).get("/health").set("origin", "http://localhost:3000");
    expect(res.headers["access-control-expose-headers"]).toContain("X-Request-Id");
  });

  it("keeps separate ids for background jobs running at the same time", async () => {
    const { log, lines } = setup();
    const jobs = new BackgroundJobs();
    await Promise.all(["one", "two"].map((requestId) => requestContext.run({ requestId }, async () => {
      jobs.run("report", async () => {
        await settle();
        log.info({ expected: requestId }, "job");
      });
    })));
    await jobs.idle();
    const seen = lines.filter((l) => l.msg === "job");
    expect(seen).toHaveLength(2);
    for (const line of seen) expect(line.requestId).toBe(line.expected);
  });

  it("does not quote text that could not be parsed", () => {
    const parse = () => { try { JSON.parse("my private answer"); } catch (err) { return err; } };
    expect(JSON.stringify(safeError(parse()))).not.toContain("private");
  });

  it("never writes what a learner said when the database fails", async () => {
    const said = "my private $& answer\n    at home";
    const cause = Object.assign(new Error(`invalid input syntax for type integer: "${said}"`), { code: "22P02", detail: `Failing row contains (${said})` });
    const { app, lines } = setup(new DrizzleQueryError("insert into transcript_segments values ($1)", [said], cause));
    await request(app).get("/health").expect(500);
    const error = lines.find((l) => l.msg === "Unhandled error")!;
    expect(error.err).toMatchObject({ message: "Failed query: insert into transcript_segments values ($1)", cause: { message: "Database error", code: "22P02" } });
    expect(error.err.stack).toContain("logger.test.ts");
    expect(JSON.stringify(lines)).not.toContain("private");
  });
});
