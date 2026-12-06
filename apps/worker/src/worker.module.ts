import { Module } from '@nestjs/common';
import { OutboxLifecycleService } from './outbox/outbox-lifecycle.service.js';

@Module({ providers: [OutboxLifecycleService] })
export class WorkerModule {}

