export const SETTLE_MS = 1500;
export const LAST_TURN_LIMIT_MS = 6000;

export class TurnSignal {
  private waiters = new Set<() => void>();

  notify() {
    const waiting = [...this.waiters];
    this.waiters.clear();
    for (const wake of waiting) wake();
  }

  next(): Promise<void> {
    return new Promise((resolve) => this.waiters.add(resolve));
  }
}

function waitFor(signal: Promise<void>, ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    void signal.then(() => {
      clearTimeout(timer);
      resolve();
    });
  });
}

export interface HangUpSteps {
  commit: () => void;
  pending: () => boolean;
  turn: TurnSignal;
  flush: () => Promise<void>;
  joins: () => number;
  end: () => void;
}

export class HangUp {
  private started = false;

  constructor(private readonly steps: HangUpSteps) {}

  get active() {
    return this.started;
  }

  async run(): Promise<"ended" | "back" | "already"> {
    if (this.started) return "already";
    this.started = true;
    const { steps } = this;
    const joinsAtStart = steps.joins();
    const arrived = steps.turn.next();
    const wasPending = steps.pending();
    try { steps.commit(); } catch {}
    await waitFor(arrived, wasPending ? LAST_TURN_LIMIT_MS : SETTLE_MS);
    if (steps.joins() !== joinsAtStart) {
      this.started = false;
      return "back";
    }
    await steps.flush();
    steps.end();
    return "ended";
  }
}

export async function isHangUp(status: () => Promise<string>): Promise<boolean> {
  try {
    return (await status()) === "ending";
  } catch {
    return false;
  }
}

export async function onLearnerLeft(deps: { status: () => Promise<string>; joins: () => number; hangUp: () => Promise<unknown> }) {
  const joinsAtLeave = deps.joins();
  if (!(await isHangUp(deps.status))) return;
  if (deps.joins() !== joinsAtLeave) return;
  await deps.hangUp();
}
