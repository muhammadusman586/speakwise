import { waitUntil } from "@vercel/functions";
import { logger } from "./logger.js";

export class BackgroundJobs {
  private running = new Set<Promise<void>>();

  run(name: string, fn: () => Promise<void>) {
    const p = fn()
      .catch((err) => logger.error({ err, job: name }, "background job failed"))
      .finally(() => this.running.delete(p));
    this.running.add(p);
    waitUntil(p);
  }

  async idle() {
    while (this.running.size) await Promise.all([...this.running]);
  }
}
