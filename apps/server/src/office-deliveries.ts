import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { OfficeDelivery, OfficeDeliveryArtifact } from '@memora/shared';

const PROJECT_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const REQUEST_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/;
const TASK_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/;
const MAX_DELIVERIES = 500;
const MAX_SUMMARY = 50_000;
const MAX_ARTIFACTS = 100;
const MAX_NOTES = 100;

interface DeliveriesFile {
  version: 1;
  deliveries: OfficeDelivery[];
}

export interface OfficeDeliveryInput {
  projectId: string;
  requestId: string;
  title: string;
  summary: string;
  artifacts?: OfficeDeliveryArtifact[];
  taskIds?: string[];
  notePaths?: string[];
}

export class OfficeDeliveryError extends Error {
  constructor(public readonly code: string, message: string, public readonly statusCode = 400) {
    super(message);
    this.name = 'OfficeDeliveryError';
  }
}

function text(value: unknown, field: string, max: number): string {
  if (typeof value !== 'string' || !value.trim()) throw new OfficeDeliveryError('invalid_office_delivery', `${field} obbligatorio`);
  return value.trim().slice(0, max);
}

function optionalPath(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim() || value.length > 500) throw new OfficeDeliveryError('invalid_office_delivery', `${field} non valido`);
  const normalized = value.replaceAll('\\', '/').trim();
  if (normalized.startsWith('/') || normalized.split('/').some(segment => segment === '..' || segment === '.' || segment === '')) {
    throw new OfficeDeliveryError('invalid_office_delivery', `${field} non valido`);
  }
  return normalized;
}

function normalizeArtifact(value: unknown): OfficeDeliveryArtifact | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const record = value as Record<string, unknown>;
  if (typeof record.name !== 'string' || !record.name.trim()) return undefined;
  try {
    return {
      name: record.name.trim().slice(0, 180),
      projectPath: optionalPath(record.projectPath, 'Percorso artefatto'),
      ...(typeof record.kind === 'string' ? { kind: record.kind as OfficeDeliveryArtifact['kind'] } : {}),
    };
  } catch {
    return undefined;
  }
}

function artifactKey(item: OfficeDeliveryArtifact): string {
  return `${item.kind ?? ''}:${item.name.trim().toLowerCase()}`;
}

/** Un solo artefatto per nome/formato; le copie Markdown sono sorgenti, non consegne. */
function uniqueDeliveryArtifacts(items: OfficeDeliveryArtifact[]): OfficeDeliveryArtifact[] {
  const seen = new Set<string>();
  const unique = items.filter(item => {
    const key = artifactKey(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const finalFiles = unique.filter(item => item.kind && item.kind !== 'markdown' && item.kind !== 'text');
  return (finalFiles.length > 0 ? finalFiles : unique).slice(0, MAX_ARTIFACTS);
}

function normalizeDelivery(value: unknown): OfficeDelivery | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const record = value as Record<string, unknown>;
  if (typeof record.id !== 'string' || typeof record.projectId !== 'string' || typeof record.requestId !== 'string' || typeof record.title !== 'string' || typeof record.summary !== 'string') return undefined;
  if (!PROJECT_ID.test(record.projectId) || !REQUEST_ID.test(record.requestId)) return undefined;
  const artifacts = Array.isArray(record.artifacts) ? uniqueDeliveryArtifacts(record.artifacts.flatMap(item => normalizeArtifact(item) ?? [])) : [];
  const taskIds = Array.isArray(record.taskIds) ? [...new Set(record.taskIds.filter((item): item is string => typeof item === 'string' && TASK_ID.test(item)))].slice(0, 100) : [];
  const notePaths = Array.isArray(record.notePaths) ? [...new Set(record.notePaths.filter((item): item is string => typeof item === 'string' && item.length <= 500))].slice(0, MAX_NOTES) : [];
  return {
    id: record.id,
    projectId: record.projectId,
    requestId: record.requestId,
    title: record.title.trim().slice(0, 160),
    summary: record.summary.trim().slice(0, MAX_SUMMARY),
    artifacts,
    taskIds,
    notePaths,
    createdAt: typeof record.createdAt === 'number' ? record.createdAt : Date.now(),
    updatedAt: typeof record.updatedAt === 'number' ? record.updatedAt : Date.now(),
  };
}

async function writeAtomic(file: string, content: string): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const temporary = `${file}.${process.pid}.${crypto.randomUUID()}.tmp`;
  try {
    await fs.writeFile(temporary, content, { mode: 0o600, flag: 'wx' });
    await fs.rename(temporary, file);
    await fs.chmod(file, 0o600);
  } catch (error) {
    await fs.unlink(temporary).catch(() => undefined);
    throw error;
  }
}

/** Catalogo file-based delle consegne concluse, una per richiesta PM. */
export class OfficeDeliveryStore {
  readonly filePath: string;
  private deliveries: OfficeDelivery[] = [];
  private writeChain: Promise<void> = Promise.resolve();

  constructor(dataDir: string) {
    this.filePath = path.join(dataDir, 'office', 'deliveries.json');
  }

  async load(): Promise<void> {
    try {
      const raw = JSON.parse(await fs.readFile(this.filePath, 'utf8')) as unknown;
      if (raw && typeof raw === 'object' && !Array.isArray(raw) && (raw as Partial<DeliveriesFile>).version === 1 && Array.isArray((raw as Partial<DeliveriesFile>).deliveries)) {
        this.deliveries = (raw as DeliveriesFile).deliveries.flatMap(item => normalizeDelivery(item) ?? []).slice(-MAX_DELIVERIES);
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') this.deliveries = [];
    }
    await fs.mkdir(path.dirname(this.filePath), { recursive: true, mode: 0o700 });
    await this.persist();
  }

  private async persist(): Promise<void> {
    const snapshot = structuredClone(this.deliveries);
    this.writeChain = this.writeChain.then(async () => {
      await writeAtomic(this.filePath, `${JSON.stringify({ version: 1, deliveries: snapshot }, null, 2)}\n`);
    }).catch(() => undefined);
    await this.writeChain;
  }

  async publish(input: OfficeDeliveryInput): Promise<OfficeDelivery> {
    if (!PROJECT_ID.test(input.projectId)) throw new OfficeDeliveryError('invalid_office_delivery', 'Progetto non valido');
    if (!REQUEST_ID.test(input.requestId)) throw new OfficeDeliveryError('invalid_office_delivery', 'Richiesta non valida');
    const title = text(input.title, 'Titolo', 160);
    const summary = text(input.summary, 'Sintesi', MAX_SUMMARY);
    const artifacts = (input.artifacts ?? []).flatMap(item => normalizeArtifact(item) ?? []);
    const uniqueArtifacts = uniqueDeliveryArtifacts(artifacts);
    const taskIds = [...new Set((input.taskIds ?? []).filter(item => TASK_ID.test(item)))].slice(0, 100);
    const notePaths = [...new Set((input.notePaths ?? []).filter(item => typeof item === 'string' && item.length <= 500))].slice(0, MAX_NOTES);
    const now = Date.now();
    const index = this.deliveries.findIndex(item => item.projectId === input.projectId && item.requestId === input.requestId);
    const existing = index >= 0 ? this.deliveries[index] : undefined;
    const delivery: OfficeDelivery = {
      id: existing?.id ?? `delivery_${crypto.randomUUID()}`,
      projectId: input.projectId,
      requestId: input.requestId,
      title,
      summary,
      artifacts: uniqueArtifacts,
      taskIds,
      notePaths,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    if (index >= 0) this.deliveries[index] = delivery;
    else this.deliveries.push(delivery);
    this.deliveries = this.deliveries.slice(-MAX_DELIVERIES);
    await this.persist();
    return structuredClone(delivery);
  }

  list(projectId?: string): OfficeDelivery[] {
    return this.deliveries
      .filter(item => !projectId || item.projectId === projectId)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map(item => structuredClone(item));
  }

  get(id: string): OfficeDelivery | undefined {
    const item = this.deliveries.find(delivery => delivery.id === id);
    return item ? structuredClone(item) : undefined;
  }
}
