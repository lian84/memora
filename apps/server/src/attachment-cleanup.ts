import fs from 'node:fs/promises';
import path from 'node:path';

const SESSION_ID = /^[A-Za-z0-9_-]{1,128}$/;
const ATTACHMENT_FILE = /^([A-Za-z0-9_-]{8,80})__/;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface AttachmentCleanupOptions {
  dataDir: string;
  olderThanDays?: number;
  now?: number;
  apply?: boolean;
}

export interface AttachmentCleanupSession {
  sessionId: string;
  referenced: number;
  recent: number;
  orphaned: number;
  removed: number;
}

export interface AttachmentCleanupResult {
  apply: boolean;
  olderThanDays: number;
  scanned: number;
  referenced: number;
  recent: number;
  orphaned: number;
  removed: number;
  sessions: AttachmentCleanupSession[];
}

async function isDirectory(pathname: string): Promise<boolean> {
  try {
    return (await fs.lstat(pathname)).isDirectory();
  } catch {
    return false;
  }
}

async function sessionText(sessionDir: string, sessionId: string): Promise<string> {
  try {
    return await fs.readFile(path.join(sessionDir, `${sessionId}.jsonl`), 'utf8');
  } catch {
    return '';
  }
}

/**
 * Rimuove solo allegati non referenziati nella sessione Pi e più vecchi della
 * soglia. Il chiamante deve usare apply=true esplicitamente; il default è
 * dry-run. Non segue symlink e non esce da chat-attachments/.
 */
export async function cleanupOrphanAttachments(options: AttachmentCleanupOptions): Promise<AttachmentCleanupResult> {
  const olderThanDays = options.olderThanDays ?? 30;
  if (!Number.isInteger(olderThanDays) || olderThanDays < 1 || olderThanDays > 3650) {
    throw new Error('olderThanDays deve essere un intero tra 1 e 3650');
  }
  const dataDir = path.resolve(options.dataDir);
  const attachmentsRoot = path.join(dataDir, 'chat-attachments');
  const sessionsRoot = path.join(dataDir, 'pi-sessions');
  const now = options.now ?? Date.now();
  const apply = options.apply === true;
  const cutoff = now - olderThanDays * DAY_MS;
  const result: AttachmentCleanupResult = {
    apply,
    olderThanDays,
    scanned: 0,
    referenced: 0,
    recent: 0,
    orphaned: 0,
    removed: 0,
    sessions: [],
  };

  if (!(await isDirectory(attachmentsRoot))) return result;

  const sessionEntries = await fs.readdir(attachmentsRoot, { withFileTypes: true }).catch(() => []);
  for (const sessionEntry of sessionEntries) {
    if (!sessionEntry.isDirectory() || !SESSION_ID.test(sessionEntry.name)) continue;
    const sessionId = sessionEntry.name;
    const directory = path.join(attachmentsRoot, sessionId);
    const content = await sessionText(sessionsRoot, sessionId);
    const files = await fs.readdir(directory, { withFileTypes: true }).catch(() => []);
    const summary: AttachmentCleanupSession = { sessionId, referenced: 0, recent: 0, orphaned: 0, removed: 0 };

    for (const file of files) {
      if (!file.isFile()) continue;
      const match = ATTACHMENT_FILE.exec(file.name);
      if (!match) continue;
      const attachmentId = match[1]!;
      const absolute = path.join(directory, file.name);
      let stat;
      try {
        stat = await fs.lstat(absolute);
      } catch {
        continue;
      }
      if (!stat.isFile() || stat.isSymbolicLink()) continue;
      result.scanned++;

      if (content.includes(attachmentId)) {
        result.referenced++;
        summary.referenced++;
        continue;
      }
      if (stat.mtimeMs > cutoff) {
        result.recent++;
        summary.recent++;
        continue;
      }

      result.orphaned++;
      summary.orphaned++;
      if (apply) {
        await fs.unlink(absolute);
        result.removed++;
        summary.removed++;
      }
    }

    if (summary.orphaned > 0) result.sessions.push(summary);
    if (apply) {
      const remaining = await fs.readdir(directory).catch(() => ['']);
      if (remaining.length === 0) await fs.rmdir(directory).catch(() => undefined);
    }
  }

  return result;
}
