import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { OfficeTask } from '@memora/shared';

export type OfficeEventType =
  | 'task.completed'
  | 'task.failed'
  | 'task.timeout'
  | 'task.waiting_approval'
  | 'task.approved'
  | 'task.revision_requested'
  | 'task.closed';

export type OfficeEventStatus = 'pending' | 'processing' | 'done' | 'failed';

export interface OfficeEvent {
  id: string;
  type: OfficeEventType;
  taskId: string;
  requestId?: string;
  botId: string;
  projectId?: string;
  status: OfficeEventStatus;
  attempts: number;
  createdAt: number;
  updatedAt: number;
  claimedAt?: number;
  error?: string;
}

interface EventsFile {
  version: 1;
  events: OfficeEvent[];
}

export class OfficeEventStore {
  readonly filePath: string;
  private readonly maxEvents = 500;
  private events: OfficeEvent[] = [];
  private writeChain: Promise<void> = Promise.resolve();

  constructor(dataDir: string) {
    this.filePath = path.join(dataDir, 'office', 'events.json');
  }

  async load(): Promise<void> {
    try {
      const raw = JSON.parse(await fs.readFile(this.filePath, 'utf8')) as unknown;
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
      const data = raw as Partial<EventsFile>;
      if (data.version !== 1 || !Array.isArray(data.events)) return;
      this.events = data.events.flatMap(value => {
        if (!value || typeof value !== 'object') return [];
        const event = value as Partial<OfficeEvent>;
        if (typeof event.id !== 'string' || typeof event.type !== 'string' || typeof event.taskId !== 'string' || typeof event.botId !== 'string') return [];
        const status: OfficeEventStatus = event.status === 'done' || event.status === 'failed' ? event.status : 'pending';
        return [{
          id: event.id,
          type: event.type as OfficeEventType,
          taskId: event.taskId,
          ...(typeof event.requestId === 'string' && event.requestId ? { requestId: event.requestId } : {}),
          botId: event.botId,
          ...(typeof event.projectId === 'string' && event.projectId ? { projectId: event.projectId } : {}),
          status,
          attempts: typeof event.attempts === 'number' ? Math.max(0, Math.floor(event.attempts)) : 0,
          createdAt: typeof event.createdAt === 'number' ? event.createdAt : Date.now(),
          updatedAt: typeof event.updatedAt === 'number' ? event.updatedAt : Date.now(),
          ...(typeof event.claimedAt === 'number' ? { claimedAt: event.claimedAt } : {}),
          ...(typeof event.error === 'string' && event.error ? { error: event.error } : {}),
        }];
      }).slice(-this.maxEvents);
      // Un worker interrotto a metà non deve perdere l'evento: torna in coda.
      this.events = this.events.map(event => event.status === 'processing' ? { ...event, status: 'pending' as const, updatedAt: Date.now() } : event);
    } catch {
      this.events = [];
    }
    await fs.mkdir(path.dirname(this.filePath), { recursive: true, mode: 0o700 });
    await this.persist();
  }

  private async persist(): Promise<void> {
    const snapshot = structuredClone(this.events);
    this.writeChain = this.writeChain.then(async () => {
      await fs.mkdir(path.dirname(this.filePath), { recursive: true, mode: 0o700 });
      const temporary = `${this.filePath}.${process.pid}.tmp`;
      await fs.writeFile(temporary, `${JSON.stringify({ version: 1, events: snapshot } satisfies EventsFile, null, 2)}\n`, { mode: 0o600 });
      await fs.rename(temporary, this.filePath);
      await fs.chmod(this.filePath, 0o600);
    }).catch(() => undefined);
    await this.writeChain;
  }

  async enqueue(type: OfficeEventType, task: OfficeTask): Promise<OfficeEvent> {
    const existing = this.events.find(event => event.taskId === task.id && event.type === type && (event.status === 'pending' || event.status === 'processing'));
    if (existing) {
      existing.updatedAt = Date.now();
      await this.persist();
      return structuredClone(existing);
    }
    const now = Date.now();
    const event: OfficeEvent = {
      id: `event_${crypto.randomUUID()}`,
      type,
      taskId: task.id,
      ...(task.requestId ? { requestId: task.requestId } : {}),
      botId: task.botId,
      ...(task.projectId ? { projectId: task.projectId } : {}),
      status: 'pending',
      attempts: 0,
      createdAt: now,
      updatedAt: now,
    };
    this.events.push(event);
    this.events = this.events.slice(-this.maxEvents);
    await this.persist();
    return structuredClone(event);
  }

  listPending(limit = 20): OfficeEvent[] {
    return this.events.filter(event => event.status === 'pending').sort((a, b) => a.createdAt - b.createdAt).slice(0, limit).map(event => structuredClone(event));
  }

  get(id: string): OfficeEvent | undefined {
    const event = this.events.find(item => item.id === id);
    return event ? structuredClone(event) : undefined;
  }

  async claim(id: string): Promise<OfficeEvent | undefined> {
    const event = this.events.find(item => item.id === id && item.status === 'pending');
    if (!event) return undefined;
    event.status = 'processing';
    event.claimedAt = Date.now();
    event.attempts += 1;
    event.updatedAt = Date.now();
    await this.persist();
    return structuredClone(event);
  }

  async complete(id: string): Promise<void> {
    const event = this.events.find(item => item.id === id);
    if (!event) return;
    event.status = 'done';
    event.updatedAt = Date.now();
    await this.persist();
  }

  async fail(id: string, error: string): Promise<void> {
    const event = this.events.find(item => item.id === id);
    if (!event) return;
    event.error = error.slice(0, 2_000);
    event.status = event.attempts >= 3 ? 'failed' : 'pending';
    event.updatedAt = Date.now();
    await this.persist();
  }

  countPending(): number {
    return this.events.filter(event => event.status === 'pending').length;
  }
}
