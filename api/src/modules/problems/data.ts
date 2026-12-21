/**
 * Coding problems for the technical interview. The browser gets the public part
 * (statement, starter code, tests); only the interviewer sees the private notes.
 */

export interface ProblemTest {
  args: unknown[];
  expected: unknown;
}

export interface InterviewerNotes {
  /** The idea that unlocks a good solution. */
  insight: string;
  pitfalls: string[];
  /** Hints from gentle to specific. The interviewer climbs one rung at a time. */
  hintLadder: string[];
  /** The complexity a strong answer reaches. */
  optimal: string;
}

export interface Problem {
  id: string;
  title: string;
  difficulty: "easy" | "medium";
  /** The technique the problem teaches, used to suggest what to practise next. */
  pattern: string;
  functionName: string;
  statement: string;
  examples: { input: string; output: string; note?: string }[];
  starterCode: string;
  tests: ProblemTest[];
  /** How results are compared. "unordered" sorts arrays first. */
  compare?: "exact" | "unordered";
  notes: InterviewerNotes;
}

export const problems: Problem[] = [
  {
    id: "pair-sum",
    title: "Pair that adds up",
    difficulty: "easy",
    pattern: "Hash map",
    functionName: "pairSum",
    statement:
      "Given an array of numbers and a target, return the positions (indices) of the two different items that add up to the target. There is always exactly one answer.",
    examples: [
      { input: "nums = [3, 8, 11, 4], target = 12", output: "[1, 3]", note: "8 + 4 = 12" },
      { input: "nums = [5, 5], target = 10", output: "[0, 1]" },
    ],
    starterCode: "function pairSum(nums, target) {\n  \n}\n",
    tests: [
      { args: [[3, 8, 11, 4], 12], expected: [1, 3] },
      { args: [[5, 5], 10], expected: [0, 1] },
      { args: [[1, 2, 3, 9], 5], expected: [1, 2] },
      { args: [[-4, 7, 0, 10], 6], expected: [0, 3] },
      { args: [[2, 15, 6, 8, 1], 3], expected: [0, 4] },
    ],
    compare: "unordered",
    notes: {
      insight:
        "For each number, the partner needed is target minus that number. Keep a map from value to index of numbers already seen, and look for the partner before storing the current number.",
      pitfalls: [
        "Two nested loops work but take quadratic time; ask whether they can do better",
        "Storing the current number before checking can pair an item with itself",
        "Returning the values instead of the indices",
      ],
      hintLadder: [
        "If you are looking at 8 and the target is 12, which number are you hoping to find?",
        "What structure tells you in constant time whether you have already seen a value?",
        "Walk the array once: work out the partner, check the map, otherwise store the number with its index.",
      ],
      optimal: "One pass with a hash map: O(n) time, O(n) space.",
    },
  },
  {
    id: "balanced-brackets",
    title: "Balanced brackets",
    difficulty: "easy",
    pattern: "Stack",
    functionName: "isBalanced",
    statement:
      "Given a string made only of the characters ( ) [ ] { }, return true if every opening bracket is closed by the same type of bracket in the right order, otherwise false.",
    examples: [
      { input: 's = "([]{})"', output: "true" },
      { input: 's = "(]"', output: "false" },
      { input: 's = "(("', output: "false" },
    ],
    starterCode: "function isBalanced(s) {\n  \n}\n",
    tests: [
      { args: ["([]{})"], expected: true },
      { args: ["(]"], expected: false },
      { args: ["(("], expected: false },
      { args: [""], expected: true },
      { args: ["{[()]}()"], expected: true },
      { args: ["([)]"], expected: false },
      { args: ["]"], expected: false },
    ],
    notes: {
      insight: "Push opening brackets on a stack; each closing bracket must match the top of the stack. At the end the stack must be empty.",
      pitfalls: [
        "Only counting brackets, which misses wrong order like ([)]",
        "Popping from an empty stack when the string starts with a closing bracket",
        "Forgetting to check the stack is empty at the end",
      ],
      hintLadder: [
        "When you see a closing bracket, which opening bracket must it match?",
        "Which data structure gives you the most recent item you added?",
        "Push openers; on a closer, pop and compare; at the end check nothing is left.",
      ],
      optimal: "A stack: O(n) time, O(n) space.",
    },
  },
  {
    id: "best-trade",
    title: "Best single trade",
    difficulty: "easy",
    pattern: "One pass",
    functionName: "bestTrade",
    statement:
      "You get a list of daily prices. Buy on one day and sell on a later day. Return the largest profit you can make, or 0 if no profit is possible.",
    examples: [
      { input: "prices = [9, 3, 6, 1, 7, 4]", output: "6", note: "buy at 1, sell at 7" },
      { input: "prices = [8, 6, 5]", output: "0" },
    ],
    starterCode: "function bestTrade(prices) {\n  \n}\n",
    tests: [
      { args: [[9, 3, 6, 1, 7, 4]], expected: 6 },
      { args: [[8, 6, 5]], expected: 0 },
      { args: [[2, 4]], expected: 2 },
      { args: [[5]], expected: 0 },
      { args: [[3, 3, 5, 0, 0, 3, 1, 4]], expected: 4 },
    ],
    notes: {
      insight: "Walk the prices once, remembering the lowest price so far; the best profit is the largest gap between today's price and that lowest price.",
      pitfalls: [
        "Comparing every pair of days, which is quadratic",
        "Selling before buying by taking the global max minus the global min",
        "Returning a negative number instead of 0",
      ],
      hintLadder: [
        "If you sell today, which earlier day would you have wanted to buy on?",
        "What single value can you keep updated as you walk forward?",
        "Track the minimum price so far and the best profit so far in one loop.",
      ],
      optimal: "One pass: O(n) time, O(1) space.",
    },
  },
  {
    id: "first-unique",
    title: "First unique character",
    difficulty: "easy",
    pattern: "Counting",
    functionName: "firstUnique",
    statement: "Given a string of lowercase letters, return the index of the first character that appears only once, or -1 if there is none.",
    examples: [
      { input: 's = "swiss"', output: "1", note: '"w" is the first letter that appears once' },
      { input: 's = "aabb"', output: "-1" },
    ],
    starterCode: "function firstUnique(s) {\n  \n}\n",
    tests: [
      { args: ["swiss"], expected: 1 },
      { args: ["aabb"], expected: -1 },
      { args: ["z"], expected: 0 },
      { args: ["loveleetcode"], expected: 2 },
      { args: ["abcabd"], expected: 2 },
    ],
    notes: {
      insight: "Count every character in one pass, then walk the string again and return the first index whose count is 1.",
      pitfalls: [
        "Using indexOf and lastIndexOf for every character, which is quadratic",
        "Returning the character instead of its index",
        "Returning the first character seen once so far in a single pass, before later repeats are known",
      ],
      hintLadder: [
        "How would you know a letter is unique before you have seen the whole string?",
        "What could you store about each letter in a first pass?",
        "Count letters in a map, then scan again and return the first index with a count of one.",
      ],
      optimal: "Two passes with a count map: O(n) time, O(1) extra space for a fixed alphabet.",
    },
  },
  {
    id: "stair-ways",
    title: "Ways up the stairs",
    difficulty: "easy",
    pattern: "Dynamic programming",
    functionName: "stairWays",
    statement:
      "You climb a staircase with n steps. Each move takes you up 1 or 2 steps. Return how many different ways there are to reach the top.",
    examples: [
      { input: "n = 3", output: "3", note: "1+1+1, 1+2, 2+1" },
      { input: "n = 1", output: "1" },
    ],
    starterCode: "function stairWays(n) {\n  \n}\n",
    tests: [
      { args: [1], expected: 1 },
      { args: [2], expected: 2 },
      { args: [3], expected: 3 },
      { args: [5], expected: 8 },
      { args: [10], expected: 89 },
      { args: [40], expected: 165580141 },
    ],
    notes: {
      insight:
        "The last move is either 1 step or 2 steps, so ways(n) = ways(n - 1) + ways(n - 2). Build it up from the bottom keeping only the last two values.",
      pitfalls: [
        "Plain recursion without memory repeats work and is exponential; n = 40 becomes very slow",
        "Wrong base cases, for example returning 0 for n = 1",
        "Off-by-one errors when building the table",
      ],
      hintLadder: [
        "If you are standing on the top step, where could your last move have started?",
        "Think of it as reusing answers to smaller staircases: dynamic programming.",
        "Keep two numbers for the previous two staircases and add them as you go up to n.",
      ],
      optimal: "Bottom-up with two variables: O(n) time, O(1) space.",
    },
  },
  {
    id: "longest-unique-run",
    title: "Longest run without repeats",
    difficulty: "medium",
    pattern: "Sliding window",
    functionName: "longestUniqueRun",
    statement:
      "Given a string, return the length of the longest stretch of consecutive characters in which no character appears twice.",
    examples: [
      { input: 's = "abcabcbb"', output: "3", note: '"abc"' },
      { input: 's = "bbbb"', output: "1" },
      { input: 's = ""', output: "0" },
    ],
    starterCode: "function longestUniqueRun(s) {\n  \n}\n",
    tests: [
      { args: ["abcabcbb"], expected: 3 },
      { args: ["bbbb"], expected: 1 },
      { args: [""], expected: 0 },
      { args: ["pwwkew"], expected: 3 },
      { args: ["abba"], expected: 2 },
      { args: ["dvdf"], expected: 3 },
    ],
    notes: {
      insight:
        "Slide a window over the string. Remember the last index of each character; when the new character was seen inside the window, move the window's start just past that earlier position.",
      pitfalls: [
        "Checking every substring is cubic or quadratic",
        "Moving the start backwards (for example on \"abba\"); the start must only move forward",
        "Forgetting the empty string",
      ],
      hintLadder: [
        "When you meet a character you have already seen in your current stretch, what must you drop?",
        "Consider a sliding window with two pointers and a map of where each character was last seen.",
        "Move the right end one step at a time; if the character's last position is inside the window, jump the left end past it; track the best width.",
      ],
      optimal: "Sliding window with a map: O(n) time, O(k) space for k distinct characters.",
    },
  },
  {
    id: "merge-meetings",
    title: "Merge meeting times",
    difficulty: "medium",
    pattern: "Sorting intervals",
    functionName: "mergeMeetings",
    statement:
      "Given a list of meetings as [start, end] pairs in any order, merge the ones that overlap or touch and return the merged list sorted by start time.",
    examples: [
      { input: "meetings = [[1, 3], [2, 6], [8, 10]]", output: "[[1, 6], [8, 10]]" },
      { input: "meetings = [[4, 5], [1, 4]]", output: "[[1, 5]]", note: "touching meetings merge" },
    ],
    starterCode: "function mergeMeetings(meetings) {\n  \n}\n",
    tests: [
      { args: [[[1, 3], [2, 6], [8, 10]]], expected: [[1, 6], [8, 10]] },
      { args: [[[4, 5], [1, 4]]], expected: [[1, 5]] },
      { args: [[[5, 7]]], expected: [[5, 7]] },
      { args: [[[1, 10], [2, 3], [4, 5]]], expected: [[1, 10]] },
      { args: [[[6, 8], [1, 2], [3, 4]]], expected: [[1, 2], [3, 4], [6, 8]] },
      { args: [[]], expected: [] },
    ],
    notes: {
      insight:
        "Sort by start time. Walk the list keeping the last merged meeting; if the next one starts at or before its end, extend the end to the larger of the two, otherwise start a new meeting.",
      pitfalls: [
        "Forgetting to sort first",
        "Setting the end to the next meeting's end instead of the larger end, which breaks [[1, 10], [2, 3]]",
        "Treating touching meetings like [1, 4] and [4, 5] as separate",
      ],
      hintLadder: [
        "If the meetings were in order of start time, how would you spot an overlap?",
        "Sort first, then you only need to compare each meeting with the last merged one.",
        "Sort by start; for each meeting, either stretch the last merged end with Math.max or push a new meeting.",
      ],
      optimal: "Sort then one pass: O(n log n) time, O(n) space for the output.",
    },
  },
];

export function getProblem(id: string): Problem | undefined {
  return problems.find((p) => p.id === id);
}

export type PublicProblem = Omit<Problem, "notes">;

export const toPublicProblem = ({ notes: _notes, ...rest }: Problem): PublicProblem => rest;

/** Picks the problem the learner has seen least, so repeat calls rotate. */
export function pickProblem(seen: readonly string[], random = Math.random): Problem {
  const counts = new Map(problems.map((p) => [p.id, 0]));
  for (const id of seen) if (counts.has(id)) counts.set(id, counts.get(id)! + 1);
  const least = Math.min(...counts.values());
  const pool = problems.filter((p) => counts.get(p.id) === least);
  return pool[Math.floor(random() * pool.length)]!;
}

/** What the interviewer privately knows about the problem, for its instructions. */
export function interviewerBrief(p: Problem): string {
  return (
    `The problem on the candidate's screen is "${p.title}". Function: ${p.functionName}. Statement: ${p.statement} ` +
    `Private notes, never read them out word for word: key insight: ${p.notes.insight} ` +
    `Common mistakes: ${p.notes.pitfalls.join("; ")}. ` +
    `Hint ladder, one rung at a time: ${p.notes.hintLadder.map((h, i) => `${i + 1}) ${h}`).join(" ")} ` +
    `A strong answer reaches: ${p.notes.optimal}`
  );
}
