export const MARK_TARGET = 24;

export type MarkGroup<T> = { marks: T[]; left: number; width: number };

export function groupMarks<T extends { at: number }>(marks: T[], xOf: (mark: T) => number): MarkGroup<T>[] {
  const half = MARK_TARGET / 2;
  const sorted = [...marks].sort((a, b) => a.at - b.at);
  const anchors: number[] = [];
  for (const mark of sorted) {
    const x = xOf(mark);
    if (!anchors.length || x - anchors.at(-1)! >= MARK_TARGET) anchors.push(x);
  }
  return anchors.map((anchor, i) => {
    const left = anchor - half;
    const limit = (anchors[i + 1] ?? Infinity) - half;
    const own = sorted.filter((mark) => xOf(mark) >= left && xOf(mark) < limit);
    return { marks: own, left, width: Math.min(xOf(own.at(-1)!) + half, limit) - left };
  });
}

export function pickMark<T>(group: T[], active: T | null, near: { all: T[]; x: number; xOf: (mark: T) => number } | null): T {
  if (near) return near.all.reduce((best, mark) => (Math.abs(near.xOf(mark) - near.x) <= Math.abs(near.xOf(best) - near.x) ? mark : best));
  return group[(group.findIndex((mark) => mark === active) + 1) % group.length]!;
}

export function keepMarks<T>(shown: T[], next: T[]): T[] {
  const left = [...shown];
  return next.map((mark) => {
    const i = left.findIndex((old) => JSON.stringify(old) === JSON.stringify(mark));
    return i < 0 ? mark : left.splice(i, 1)[0]!;
  });
}
