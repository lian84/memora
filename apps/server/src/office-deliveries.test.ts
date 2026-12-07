import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { OfficeDeliveryStore } from './office-deliveries.js';

const roots: string[] = [];
async function fixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'memora-office-deliveries-'));
  roots.push(root);
  const store = new OfficeDeliveryStore(root);
  await store.load();
  return { root, store };
}
afterEach(async () => { await Promise.all(roots.splice(0).map(root => fs.rm(root, { recursive: true, force: true }))); });

describe('OfficeDeliveryStore', () => {
  it('persists one delivery per project request and updates it in place', async () => {
    const { root, store } = await fixture();
    const delivery = await store.publish({
      projectId: 'alpha',
      requestId: 'req-1',
      title: 'Report',
      summary: 'Prima relazione',
      artifacts: [{ name: 'report.pdf', projectPath: 'artifacts/req-1/task_1/report.pdf' }],
      taskIds: ['task_1'],
      notePaths: ['files/notes/req-1/task_1-scout.md'],
    });
    expect(delivery.id).toMatch(/^delivery_/);
    expect(store.list('alpha')).toHaveLength(1);
    expect(store.list('beta')).toHaveLength(0);
    const updated = await store.publish({
      projectId: 'alpha',
      requestId: 'req-1',
      title: 'Report aggiornato',
      summary: 'Seconda relazione',
      taskIds: ['task_1', 'task_2'],
    });
    expect(updated.id).toBe(delivery.id);
    expect(updated.createdAt).toBe(delivery.createdAt);
    expect(updated.title).toBe('Report aggiornato');
    expect(updated.artifacts).toHaveLength(0);
    expect(store.list('alpha')).toHaveLength(1);
    const file = path.join(root, 'office', 'deliveries.json');
    expect((await fs.stat(file)).mode & 0o777).toBe(0o600);
    const reloaded = new OfficeDeliveryStore(root);
    await reloaded.load();
    expect(reloaded.list('alpha')[0]).toMatchObject({ requestId: 'req-1', title: 'Report aggiornato', taskIds: ['task_1', 'task_2'] });
  });

  it('keeps one final file per name and hides markdown sources', async () => {
    const { store } = await fixture();
    const delivery = await store.publish({
      projectId: 'alpha',
      requestId: 'req-2',
      title: 'Scheda',
      summary: 'Due formati',
      artifacts: [
        { name: 'scheda.pdf', projectPath: 'artifacts/req-2/task_a/scheda.pdf', kind: 'pdf' },
        { name: 'scheda.docx', projectPath: 'artifacts/req-2/task_a/scheda.docx', kind: 'docx' },
        { name: 'scheda.pdf', projectPath: 'artifacts/req-2/task_b/scheda.pdf', kind: 'pdf' },
        { name: 'scheda.docx', projectPath: 'artifacts/req-2/task_b/scheda.docx', kind: 'docx' },
        { name: 'scheda.md', projectPath: 'artifacts/req-2/task_c/scheda.md', kind: 'markdown' },
      ],
    });
    expect(delivery.artifacts).toEqual([
      { name: 'scheda.pdf', projectPath: 'artifacts/req-2/task_a/scheda.pdf', kind: 'pdf' },
      { name: 'scheda.docx', projectPath: 'artifacts/req-2/task_a/scheda.docx', kind: 'docx' },
    ]);
  });

  it('rejects invalid project and request IDs', async () => {
    const { store } = await fixture();
    await expect(store.publish({ projectId: '../alpha', requestId: 'req-1', title: 'x', summary: 'x' })).rejects.toThrow('Progetto non valido');
    await expect(store.publish({ projectId: 'alpha', requestId: '../req', title: 'x', summary: 'x' })).rejects.toThrow('Richiesta non valida');
  });
});
