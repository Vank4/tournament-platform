import { setTimeout as delay } from 'node:timers/promises';

export interface OutboxDispatcher {
  // Adapter must use a bounded publisher and transactional publish-then-ack.
  dispatchOne(): Promise<boolean>;
}
export interface RunnerMetrics { delivered: number; failures: number; idle: number; }
export type Pause = (milliseconds: number, signal: AbortSignal) => Promise<void>;

export class OutboxRunner {
  readonly metrics: RunnerMetrics = { delivered: 0, failures: 0, idle: 0 };
  constructor(
    private readonly dispatcher: OutboxDispatcher,
    private readonly pause: Pause = async (milliseconds, signal) => { await delay(milliseconds, undefined, { signal }); },
    private readonly options = { idleMilliseconds: 250, retryMilliseconds: 500, maxRetryMilliseconds: 30000 },
  ) {
    if (!Object.values(options).every((value) => Number.isInteger(value) && value > 0) || options.maxRetryMilliseconds < options.retryMilliseconds) {
      throw new Error('Invalid outbox runner timing');
    }
  }

  async run(signal: AbortSignal): Promise<void> {
    let failures = 0;
    while (!signal.aborted) {
      let wait = 0;
      try {
        if (await this.dispatcher.dispatchOne()) this.metrics.delivered++;
        else { this.metrics.idle++; wait = this.options.idleMilliseconds; }
        failures = 0;
      } catch {
        // Never log payload, credentials or raw transport/database errors.
        this.metrics.failures++;
        failures++;
        wait = Math.min(this.options.maxRetryMilliseconds, this.options.retryMilliseconds * 2 ** Math.min(failures - 1, 16));
      }
      if (wait && !signal.aborted) {
        try { await this.pause(wait, signal); }
        catch (error) { if (!signal.aborted) throw error; }
      }
    }
    // A running transaction is drained rather than abandoned on shutdown.
    // dispatchOne's transport timeout must bound shutdown duration.
  }
}
