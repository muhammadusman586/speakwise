/** Keep this job's conversation, editor and drill clock alive across a page reload. */
export class RejoinWindow {
  private timeout?: ReturnType<typeof setTimeout>;
  private ended = false;

  constructor(private readonly shutdown: () => void) {}

  get away() {
    return this.ended || !!this.timeout;
  }

  leave() {
    if (!this.away) this.timeout = setTimeout(() => this.end(), 90_000);
  }

  dispose() {
    this.ended = true;
    clearTimeout(this.timeout);
  }

  join() {
    clearTimeout(this.timeout);
    this.timeout = undefined;
  }

  end() {
    if (this.ended) return;
    this.dispose();
    this.shutdown();
  }
}
