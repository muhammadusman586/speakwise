import { afterEach, expect, it, vi } from "vitest";
import { RejoinWindow } from "../src/rejoin.js";

afterEach(() => { vi.useRealTimers(); });

it("keeps the coach across repeated refreshes and expires only the last absence", () => {
  vi.useFakeTimers();
  const shutdown = vi.fn();
  const window = new RejoinWindow(shutdown);
  window.leave();
  vi.advanceTimersByTime(89_000);
  window.join();
  vi.advanceTimersByTime(2_000);
  expect(shutdown).not.toHaveBeenCalled();
  window.leave();
  window.leave();
  vi.advanceTimersByTime(90_000);
  expect(shutdown).toHaveBeenCalledOnce();
  window.join();
  expect(window.away).toBe(true);
});

it("hang-up and drill expiry cannot be cancelled by a rejoin", () => {
  vi.useFakeTimers();
  const shutdown = vi.fn();
  const window = new RejoinWindow(shutdown);
  window.leave();
  window.end();
  window.join();
  window.leave();
  vi.runAllTimers();
  expect(window.away).toBe(true);
  expect(shutdown).toHaveBeenCalledOnce();
});
