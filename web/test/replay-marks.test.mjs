import assert from "node:assert/strict";
import test from "node:test";
import { groupMarks, keepMarks, pickMark } from "../src/lib/replay-marks.ts";

const xOf = (mark) => mark.at;
const marksAt = (...at) => at.map((value) => ({ at: value }));

test("a lone mark gets a 24 px target centred on its dot", () => {
  assert.deepEqual(
    groupMarks(marksAt(100), xOf).map(({ left, width }) => [left, width]),
    [[88, 24]],
  );
});

test("every mark sits inside exactly one target, and targets are wide enough and never overlap", () => {
  const cases = [marksAt(0, 0, 0), marksAt(0, 20, 30, 53, 54, 250), Array.from({ length: 80 }, (_, i) => ({ at: (i * 97) % 251 }))];
  for (const marks of cases) {
    const groups = groupMarks(marks, xOf);
    assert.equal(groups.flatMap((group) => group.marks).length, marks.length);
    assert.equal(new Set(groups.flatMap((group) => group.marks)).size, marks.length);
    for (const [i, { marks: own, left, width }] of groups.entries()) {
      assert.ok(width >= 24);
      if (i) assert.ok(left >= groups[i - 1].left + groups[i - 1].width);
      for (const mark of own) assert.ok(mark.at >= left && mark.at <= left + width);
    }
  }
});

test("pressing a group again steps through its marks and starts over", () => {
  const group = marksAt(5, 5, 9);
  let active = null;
  const order = [0, 1, 2, 3].map(() => group.indexOf((active = pickMark(group, active, null))));
  assert.deepEqual(order, [0, 1, 2, 0]);
});

test("a click picks the dot nearest the pointer", () => {
  const all = marksAt(5, 15, 40);
  assert.equal(pickMark(all.slice(0, 2), null, { all, x: 13, xOf }), all[1]);
});

test("a first click on stacked dots picks the one drawn on top", () => {
  const all = marksAt(5, 5, 5);
  assert.equal(pickMark(all, null, { all, x: 5, xOf }), all[2]);
});

test("refetched marks keep the objects already shown, one for one", () => {
  const um = () => ({ kind: "filler", at: 5, label: '"um"' });
  const fast = () => ({ kind: "fast", at: 5, end: 9, label: "Too fast" });
  const grammar = { kind: "grammar", at: 5, end: 9, label: "Grammar" };
  const shown = [um(), um(), fast()];
  const kept = keepMarks(shown, [um(), grammar, um(), fast()]);
  assert.equal(kept.length, 4);
  assert.ok(kept[0] === shown[0] && kept[1] === grammar && kept[2] === shown[1] && kept[3] === shown[2]);
});
