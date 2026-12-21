import { describe, expect, it } from "vitest";
import { TurnMerger, type Segment } from "../src/transcript.js";

const user = (text: string, start: number, end: number): Segment => ({ speaker: "user", text, start, end });
const agent = (text: string, start: number, end: number): Segment => ({ speaker: "agent", text, start, end });

describe("TurnMerger", () => {
  it("joins an answer the speech detector split in two", () => {
    const out: Segment[] = [];
    const m = new TurnMerger((s) => out.push(s));
    m.push(agent("Tell me about yourself.", 0, 3));
    m.push(user("Um, so I am a frontend developer.", 9.38, 19.43), [{ text: "Um", startTime: 100, endTime: 100.3 }]);
    m.push(user("I built many React apps.", 14.38, 20.78), [{ text: "I", startTime: 105, endTime: 105.2 }]);
    m.push(agent("Nice.", 22, 23));
    expect(out).toHaveLength(3);
    expect(out[1]).toMatchObject({ speaker: "user", text: "Um, so I am a frontend developer. I built many React apps.", start: 9.38, end: 20.78 });
    expect(out[1]!.words?.map((w) => w.word)).toEqual(["Um", "I"]);
    expect(out[2]!.text).toBe("Nice.");
  });

  it("keeps separate answers apart and sends the last one on flush", () => {
    const out: Segment[] = [];
    const m = new TurnMerger((s) => out.push(s));
    m.push(user("First.", 0, 2));
    m.push(user("Much later.", 10, 12));
    expect(out.map((s) => s.text)).toEqual(["First."]);
    m.flush();
    expect(out.map((s) => s.text)).toEqual(["First.", "Much later."]);
  });
});
