import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { OfficeStore } from './office-store.js';

const roots: string[] = [];
async function fixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'memora-office-'));
  roots.push(root);
  const store = new OfficeStore({ dataDir: root });
  await store.load();
  return { root, store };
}
afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => fs.rm(root, { recursive: true, force: true })));
});

describe('OfficeStore', () => {
  it('seeds the default office and persists bot settings', async () => {
    const { root, store } = await fixture();
    expect(store.listBots().map((bot) => bot.id)).toEqual([
      'pm',
      'scout',
      'scribe',
      'impaginatore',
      'librarian',
      'sentinel',
    ]);
    const scout = store.getBot('scout')!;
    expect(scout.tools.web).toBe(true);
    expect(scout.agentProfileId).toBe('ricercatore');
    const updated = await store.updateBot('scout', {
      modelId: 'gpt-5-mini',
      provider: 'openai',
      status: 'paused',
      limits: { timeoutMinutes: 7 },
    });
    expect(updated).toMatchObject({
      modelId: 'gpt-5-mini',
      provider: 'openai',
      status: 'paused',
      limits: { timeoutMinutes: 7, maxAttempts: 2 },
    });
    const botsFile = path.join(root, 'office', 'bots.json');
    expect((await fs.stat(botsFile)).mode & 0o777).toBe(0o600);
    const reloaded = new OfficeStore({ dataDir: root });
    await reloaded.load();
    expect(reloaded.getBot('scout')).toMatchObject({ modelId: 'gpt-5-mini', status: 'paused' });
  });

  it('persists a shared request brief and control sessions', async () => {
    const { root, store } = await fixture();
    const brief = await store.saveRequestBrief({
      requestId: 'req-1',
      projectId: 'alpha',
      title: 'Due PDF',
      objective: 'Due canzoni',
      audience: 'Pubblico italiano',
      format: 'PDF A4',
      style: 'Stesso font e palette',
      layout: 'Copertina, header, footer',
      templatePath: 'files/templates/canzoni.html',
      documentSpec: { fontFamily: 'Inter', headingColor: '#1e3a8a', pageMargins: { top: 60, left: 48 } },
      acceptanceCriteria: 'Stesso template per entrambi',
    });
    expect(brief.templatePath).toBe('files/templates/canzoni.html');
    expect(brief.documentSpec).toMatchObject({ fontFamily: 'Inter', headingColor: '#1e3a8a', pageMargins: { top: 60, left: 48 } });
    expect(store.getRequestBrief('req-1')).toMatchObject({ projectId: 'alpha', format: 'PDF A4' });
    const updated = await store.saveRequestBrief({ requestId: 'req-1', title: 'Due PDF', objective: 'Due canzoni aggiornate', style: 'Nuovo stile' });
    expect(updated.createdAt).toBe(brief.createdAt);
    expect(updated.projectId).toBe('alpha');
    await expect(store.saveRequestBrief({ requestId: 'req-1', projectId: 'beta', title: 'x', objective: 'x' })).rejects.toThrow('altro progetto');
    const reloaded = new OfficeStore({ dataDir: root });
    await reloaded.load();
    expect(reloaded.getRequestBrief('req-1')).toMatchObject({ objective: 'Due canzoni aggiornate', style: 'Nuovo stile' });
    await store.setPmControlSessionId('control-global');
    await store.setPmControlSessionId('control-alpha', 'alpha');
    expect(store.snapshot().pmControlSessions).toEqual({ global: 'control-global', alpha: 'control-alpha' });
  });

  it('deletes queued and terminal tasks but protects active work', async () => {
    const { root, store } = await fixture();
    const queued = await store.createTask({ botId: 'scout', objective: 'Da rimuovere' });
    const deleted = await store.deleteTask(queued.id);
    expect(deleted.id).toBe(queued.id);
    expect(store.getTask(queued.id)).toBeUndefined();
    await expect(fs.access(path.join(root, 'office', 'tasks', `${queued.id}.json`))).rejects.toThrow();

    const running = await store.createTask({ botId: 'scout', objective: 'In corso' });
    await store.startTask(running.id);
    await expect(store.deleteTask(running.id)).rejects.toThrow('in esecuzione o in attesa');

    const done = await store.createTask({ botId: 'scout', objective: 'Concluso' });
    await store.finishTask(done.id, { status: 'completed', output: 'ok' });
    await expect(store.deleteTask(done.id)).resolves.toMatchObject({ id: done.id, status: 'completed' });
  });

  it('archives terminal tasks and hides them from the active board', async () => {
    const { root, store } = await fixture();
    const task = await store.createTask({ botId: 'scout', objective: 'Concluso' });
    await store.finishTask(task.id, { status: 'completed', output: 'ok' });
    const archived = await store.setTaskArchived(task.id, true);
    expect(archived).toMatchObject({ archived: true, status: 'completed' });
    expect(store.getTask(task.id)?.archived).toBe(true);
    const reloaded = new OfficeStore({ dataDir: root });
    await reloaded.load();
    expect(reloaded.getTask(task.id)?.archived).toBe(true);
    const restored = await reloaded.setTaskArchived(task.id, false);
    expect(restored.archived).toBe(false);
    const queued = await reloaded.createTask({ botId: 'scout', objective: 'In coda' });
    await expect(reloaded.setTaskArchived(queued.id, true)).rejects.toThrow('conclusi');
  });

  it('stores pending PM questions and answers', async () => {
    const { root, store } = await fixture();
    const question = await store.askUser({ sessionId: 'pm-alpha', projectId: 'alpha', question: 'Che stile?', options: ['Classico', 'Moderno'], allowCustom: true });
    expect(store.snapshot().questions).toEqual([expect.objectContaining({ id: question.id, status: 'pending', options: ['Classico', 'Moderno'] })]);
    const answered = await store.answerQuestion(question.id, 'Classico');
    expect(answered).toMatchObject({ status: 'answered', answer: 'Classico' });
    expect(store.snapshot().questions).toHaveLength(0);
    const reloaded = new OfficeStore({ dataDir: root });
    await reloaded.load();
    expect(reloaded.snapshot().questions).toHaveLength(0);
  });

  it('keeps a global PM session and one PM session per project', async () => {
    const { root, store } = await fixture();
    await store.setPmSessionId('pm-global');
    await store.setPmSessionId('pm-alpha', 'alpha');
    await store.setPmSessionId('pm-beta', 'beta');
    expect(store.getPmSessionId()).toBe('pm-global');
    expect(store.getPmSessionId('alpha')).toBe('pm-alpha');
    expect(store.snapshot().pmProjectSessions).toEqual({ alpha: 'pm-alpha', beta: 'pm-beta' });
    const reloaded = new OfficeStore({ dataDir: root });
    await reloaded.load();
    expect(reloaded.getPmSessionId('beta')).toBe('pm-beta');
    await reloaded.clearPmSessionId('alpha');
    expect(reloaded.getPmSessionId('alpha')).toBeUndefined();
    expect(reloaded.getPmSessionId('beta')).toBe('pm-beta');
  });

  it('creates and updates the operational checklist', async () => {
    const { store } = await fixture();
    const task = await store.createTask({ botId: 'scout', objective: 'Ricerca', subtasks: [{ title: 'Cerca fonti' }, { title: 'Verifica date' }] });
    expect(task.subtasks).toHaveLength(2);
    const first = task.subtasks![0]!;
    const started = await store.updateSubtask(task.id, first.id, 'in_progress');
    expect(started.subtasks?.find(item => item.id === first.id)?.status).toBe('in_progress');
    const completed = await store.updateSubtask(task.id, first.id, 'completed');
    expect(completed.subtasks?.filter(item => item.status === 'completed')).toHaveLength(1);
  });

  it('groups tasks by request and enforces dependencies', async () => {
    const { store } = await fixture();
    const research = await store.createTask({ botId: 'scout', objective: 'Ricerca', requestId: 'req-1', projectId: 'alfa' });
    const write = await store.createTask({ botId: 'scribe', objective: 'PDF 1', requestId: 'req-1', projectId: 'alfa', dependsOn: [research.id] });
    expect(write.dependsOn).toEqual([research.id]);
    await expect(store.startTask(write.id)).rejects.toMatchObject({ code: 'office_task_dependencies_pending' });
    await store.startTask(research.id);
    await store.finishTask(research.id, { status: 'completed', output: 'Nota ricerca' });
    const started = await store.startTask(write.id);
    expect(started.status).toBe('running');
    await store.finishTask(write.id, { status: 'completed' });
    expect(store.snapshot().requests).toEqual([{ requestId: 'req-1', projectId: 'alfa', total: 2, completed: 2, running: 0, waitingApproval: 0, failed: 0 }]);
  });

  it('migrates the PM bot to the office profile and persists the task session early', async () => {
    const { root } = await fixture();
    const file = path.join(root, 'office', 'bots.json');
    const document = JSON.parse(await fs.readFile(file, 'utf8'));
    const pm = document.bots.find((bot: { id: string }) => bot.id === 'pm');
    delete pm.agentProfileId;
    await fs.writeFile(file, JSON.stringify(document), { mode: 0o600 });
    const migrated = new OfficeStore({ dataDir: root });
    await migrated.load();
    expect(migrated.getBot('pm')?.agentProfileId).toBe('project-manager');

    const task = await migrated.createTask({ botId: 'scribe', objective: 'Bozza' });
    await migrated.startTask(task.id);
    const withSession = await migrated.setTaskSession(task.id, 'session-office-1');
    expect(withSession).toMatchObject({ status: 'running', sessionId: 'session-office-1' });
  });

  it('does not duplicate an impaginatore task with the same request and inputs', async () => {
    const { store } = await fixture();
    const first = await store.createTask({
      botId: 'impaginatore',
      projectId: 'alpha',
      requestId: 'req-layout',
      objective: 'Impagina la scheda',
      dependsOn: [],
      inputRefs: ['artifacts/req-layout/task_src/scheda.md'],
    });
    const second = await store.createTask({
      botId: 'impaginatore',
      projectId: 'alpha',
      requestId: 'req-layout',
      objective: 'Impagina la scheda in PDF e DOCX',
      dependsOn: [],
      inputRefs: ['artifacts/req-layout/task_src/scheda.md'],
    });
    expect(second.id).toBe(first.id);
    expect(store.listTasks()).toHaveLength(1);
    const other = await store.createTask({
      botId: 'impaginatore',
      projectId: 'alpha',
      requestId: 'req-layout',
      objective: 'Impagina il glossario',
      dependsOn: [],
      inputRefs: ['artifacts/req-layout/task_src/glossario.md'],
    });
    expect(other.id).not.toBe(first.id);
  });

  it('creates, starts and finishes a task with artifacts', async () => {
    const { root, store } = await fixture();
    const task = await store.createTask({
      botId: 'scout',
      objective: 'Raccogliere fonti sul progetto Alfa',
      projectId: 'alfa',
    });
    expect(task).toMatchObject({
      botId: 'scout',
      status: 'queued',
      attempts: 0,
      maxAttempts: 2,
      projectId: 'alfa',
    });
    const running = await store.startTask(task.id);
    expect(running.status).toBe('running');
    expect(running.attempts).toBe(1);
    const completed = await store.finishTask(task.id, {
      status: 'completed',
      sessionId: 'sess_1',
      output: 'Sintesi finale',
      artifacts: [{ id: 'art_1', name: 'report.pdf', kind: 'pdf', version: 1 }],
    });
    expect(completed).toMatchObject({
      status: 'completed',
      attempts: 1,
      sessionId: 'sess_1',
      output: 'Sintesi finale',
    });
    const reloaded = new OfficeStore({ dataDir: root });
    await reloaded.load();
    expect(reloaded.getTask(task.id)).toMatchObject({
      status: 'completed',
      artifacts: [{ id: 'art_1', kind: 'pdf' }],
    });
    expect(reloaded.snapshot().summary).toMatchObject({
      totalBots: 6,
      activeBots: 6,
      completedTasks: 1,
      failedTasks: 0,
    });
  });

  it('requires approval when the bot policy requires it and enforces attempt limits', async () => {
    const { store } = await fixture();
    const task = await store.createTask({ botId: 'sentinel', objective: 'Controlla i backup' });
    expect(task.approvalRequired).toBe(true);
    await store.startTask(task.id);
    await store.finishTask(task.id, { status: 'waiting_approval', output: 'Nessun problema', approval: { status: 'pending', requestedAt: Date.now() } });
    expect(store.snapshot().summary.waitingApprovalTasks).toBe(1);
    await expect(store.startTask(task.id)).rejects.toMatchObject({ code: 'office_task_closed' });
    const approved = await store.approveTask(task.id);
    expect(approved).toMatchObject({ status: 'completed', approval: { status: 'approved' } });

    const rejectedTask = await store.createTask({ botId: 'pm', objective: 'Decisione', approvalRequired: true });
    await store.startTask(rejectedTask.id);
    await store.finishTask(rejectedTask.id, { status: 'waiting_approval', output: 'Bozza', approval: { status: 'pending', requestedAt: Date.now() } });
    const rejected = await store.rejectTask(rejectedTask.id, 'Non va bene');
    expect(rejected).toMatchObject({ status: 'revision_requested', approval: { status: 'rejected', note: 'Non va bene' } });
    const revision = await store.createRevision(rejected.id, 'Non va bene');
    expect(revision).toMatchObject({ status: 'queued', revisionOf: rejected.id, revisionFeedback: 'Non va bene' });

    const failedTask = await store.createTask({ botId: 'sentinel', objective: 'Fallisce' });
    await store.startTask(failedTask.id);
    await store.finishTask(failedTask.id, { status: 'failed', error: 'errore' });
    await expect(store.startTask(failedTask.id)).rejects.toMatchObject({ code: 'office_task_attempts_exhausted' });
  });

  it('marks running tasks interrupted on reload and validates settings', async () => {
    const { root, store } = await fixture();
    const task = await store.createTask({ botId: 'pm', objective: 'Preparare un piano' });
    await store.startTask(task.id);
    const reloaded = new OfficeStore({ dataDir: root });
    await reloaded.load();
    expect(reloaded.getTask(task.id)).toMatchObject({
      status: 'interrupted',
      error: 'Esecuzione interrotta dal riavvio di Memora',
    });
    await expect(
      store.updateBot('scout', { provider: 'bad-provider' as never })
    ).rejects.toMatchObject({ code: 'invalid_office_bot' });
    await expect(store.updateBot('missing', { name: 'X' })).rejects.toMatchObject({
      statusCode: 404,
    });
    await expect(store.createTask({ botId: 'missing', objective: 'X' })).rejects.toMatchObject({
      statusCode: 404,
    });
    await store.updateBot('scout', { status: 'paused' });
    await expect(store.createTask({ botId: 'scout', objective: 'X' })).rejects.toMatchObject({
      code: 'office_bot_paused',
      statusCode: 409,
    });
  });
});
