export function learnerContext({ targetRole, level }: { targetRole: string; level?: string }) {
  if (!targetRole) return "Use only what the learner says to understand their background.";
  return `The learner's target role is ${[level, targetRole].filter(Boolean).join(" ")}.`;
}
