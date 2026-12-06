import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import type { OnApplicationBootstrap, BeforeApplicationShutdown } from '@nestjs/common';
import { OutboxRunner, type OutboxDispatcher } from './outbox-runner.js';

export const OUTBOX_DISPATCHER = Symbol('OUTBOX_DISPATCHER');

@Injectable()
export class OutboxLifecycleService implements OnApplicationBootstrap, BeforeApplicationShutdown {
  private readonly abort = new AbortController();
  private running: Promise<void> | undefined;
  private runner: OutboxRunner | undefined;

  constructor(@Optional() @Inject(OUTBOX_DISPATCHER) private readonly dispatcher?: OutboxDispatcher) {}

  onApplicationBootstrap(): void {
    if (!this.dispatcher) {
      Logger.warn('Outbox transport not configured; dispatch is disabled', 'Worker');
      return;
    }
    this.runner = new OutboxRunner(this.dispatcher);
    this.running = this.runner.run(this.abort.signal).catch(() => {
      Logger.error('Outbox runner stopped unexpectedly', 'Worker');
      process.exitCode = 1;
    });
  }

  async beforeApplicationShutdown(): Promise<void> {
    this.abort.abort();
    await this.running;
  }

  snapshot(): { configured: boolean; delivered: number; failures: number; idle: number } {
    return { configured: Boolean(this.dispatcher), ...(this.runner?.metrics ?? { delivered: 0, failures: 0, idle: 0 }) };
  }
}
