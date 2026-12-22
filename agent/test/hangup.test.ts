import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { HangUp, LAST_TURN_LIMIT_MS, SETTLE_MS, TurnSignal, isHangUp, onLearnerLeft } from "../src/hangup.js";
import { RejoinWindow } from "../src/rejoin.js";
import { TranscriptUploader, TurnMerger, type Segment } from "../src/transcript.js";

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

function rig(opts: { pending?: boolean; commit?: (deliver: (text: string) => void) => void } = {}) {
  const log: string[] = [];
  const sent: Segment[] = [];
  const uploader = new TranscriptUploader(async (segments) => {
    await new Promise((r) => setTimeout(r, 50));
    sent.push(...segments);
    log.push(`saved:${segments[0]!.text}`);
  });
  const turns = new TurnMerger((segment) => uploader.push(segment));
  const turn = new TurnSignal();
  let joins = 0;
  const deliver = (text: string) => {
    turns.push({ speaker: "user", text, start: 10, end: 12 });
    turn.notify();
  };
  const hangUp = new HangUp({
    commit: () => {
      log.push("commit");
      opts.commit?.(deliver);
    },
    pending: () => opts.pending ?? false,
    turn,
    flush: async () => {
      turns.flush();
      await uploader.flush();
    },
    joins: () => joins,
    end: () => log.push("end"),
  });
  return { hangUp, log, sent, turns, deliver, join: () => joins++ };
}

it("saves a last sentence that is committed after the hang-up, before the call ends", async () => {
  const r = rig({ pending: true, commit: (deliver) => void setTimeout(() => deliver("I would use a queue here"), 900) });
  const done = r.hangUp.run();
  await vi.advanceTimersByTimeAsync(899);
  expect(r.log).toEqual(["commit"]);
  await vi.advanceTimersByTimeAsync(1000);
  expect(await done).toBe("ended");
  expect(r.log).toEqual(["commit", "saved:I would use a queue here", "end"]);
  expect(r.sent).toHaveLength(1);
});

it("does not wait the full limit once the last turn has arrived", async () => {
  const r = rig({ pending: true, commit: (deliver) => void setTimeout(() => deliver("done"), 100) });
  const done = r.hangUp.run();
  await vi.advanceTimersByTimeAsync(LAST_TURN_LIMIT_MS - 1);
  expect(await done).toBe("ended");
  expect(r.log.at(-1)).toBe("end");
});

it("stops waiting at the limit when words were pending but no turn is ever committed", async () => {
  const r = rig({ pending: true });
  const done = r.hangUp.run();
  await vi.advanceTimersByTimeAsync(LAST_TURN_LIMIT_MS - 1);
  expect(r.log).toEqual(["commit"]);
  await vi.advanceTimersByTimeAsync(1);
  expect(await done).toBe("ended");
  expect(r.log).toEqual(["commit", "end"]);
});

it("ends after a short settle when the learner had nothing pending", async () => {
  const r = rig({ pending: false });
  const done = r.hangUp.run();
  await vi.advanceTimersByTimeAsync(SETTLE_MS - 1);
  expect(r.log).toEqual(["commit"]);
  await vi.advanceTimersByTimeAsync(1);
  expect(await done).toBe("ended");
});

it("flushes a turn the merger was still holding", async () => {
  const r = rig({ pending: false });
  r.turns.push({ speaker: "user", text: "held answer", start: 1, end: 3 });
  const done = r.hangUp.run();
  await vi.advanceTimersByTimeAsync(SETTLE_MS + 100);
  await done;
  expect(r.log).toEqual(["commit", "saved:held answer", "end"]);
});

it("still ends if committing the turn throws", async () => {
  const r = rig({ commit: () => { throw new Error("AgentSession is not running"); } });
  const done = r.hangUp.run();
  await vi.advanceTimersByTimeAsync(SETTLE_MS);
  expect(await done).toBe("ended");
});

it("runs once even if the end event and the disconnect both ask", async () => {
  const r = rig();
  const first = r.hangUp.run();
  const second = await r.hangUp.run();
  await vi.advanceTimersByTimeAsync(SETTLE_MS);
  expect(second).toBe("already");
  expect(await first).toBe("ended");
  expect(r.log.filter((l) => l === "end")).toHaveLength(1);
  expect(r.log.filter((l) => l === "commit")).toHaveLength(1);
});

it("does not end the call if the learner rejoins while the last turn is awaited", async () => {
  const r = rig({ pending: true });
  const done = r.hangUp.run();
  await vi.advanceTimersByTimeAsync(2000);
  r.join();
  await vi.advanceTimersByTimeAsync(LAST_TURN_LIMIT_MS);
  expect(await done).toBe("back");
  expect(r.log).not.toContain("end");
  expect(r.hangUp.active).toBe(false);
});

it("classifies the departure by the call status, and a failed check is not a hang-up", async () => {
  expect(await isHangUp(async () => "ending")).toBe(true);
  expect(await isHangUp(async () => "in_progress")).toBe(false);
  expect(await isHangUp(async () => "completed")).toBe(false);
  expect(await isHangUp(async () => { throw new Error("fetch failed"); })).toBe(false);
});

function leaveWith(status: () => Promise<string>) {
  const shutdown = vi.fn();
  const rejoin = new RejoinWindow(shutdown);
  const hangUp = vi.fn(async () => rejoin.end());
  let joins = 0;
  rejoin.leave();
  const left = onLearnerLeft({ status, joins: () => joins, hangUp });
  return { shutdown, rejoin, hangUp, left, join: () => { joins++; rejoin.join(); } };
}

it("a hang-up ends the window as soon as the hang-up steps finish", async () => {
  const t = leaveWith(async () => "ending");
  await t.left;
  expect(t.hangUp).toHaveBeenCalledOnce();
  expect(t.shutdown).toHaveBeenCalledOnce();
});

it("a refresh keeps the 90 second window exactly", async () => {
  const t = leaveWith(async () => "in_progress");
  await t.left;
  expect(t.hangUp).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(89_999);
  expect(t.shutdown).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(t.shutdown).toHaveBeenCalledOnce();
});

it("a failed status check keeps the 90 second window exactly", async () => {
  const t = leaveWith(async () => { throw new Error("API unreachable"); });
  await t.left;
  expect(t.hangUp).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(89_999);
  expect(t.shutdown).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(t.shutdown).toHaveBeenCalledOnce();
});

it("a rejoin that lands while the status check is in flight is not ended, even if the status says ending", async () => {
  let answer!: (status: string) => void;
  const t = leaveWith(() => new Promise<string>((resolve) => { answer = resolve; }));
  await vi.advanceTimersByTimeAsync(2000);
  t.join();
  answer("ending");
  await t.left;
  expect(t.hangUp).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(200_000);
  expect(t.shutdown).not.toHaveBeenCalled();
  expect(t.rejoin.away).toBe(false);
});

it("a rejoin after a refresh's status check still cancels the window", async () => {
  const t = leaveWith(async () => "in_progress");
  await t.left;
  await vi.advanceTimersByTimeAsync(60_000);
  t.join();
  await vi.advanceTimersByTimeAsync(200_000);
  expect(t.shutdown).not.toHaveBeenCalled();
});
