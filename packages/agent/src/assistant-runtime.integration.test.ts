import { afterEach, describe, expect, it } from 'vitest';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createAgentSession,
  DefaultResourceLoader,
  SessionManager,
  SettingsManager,
  type ToolDefinition,
} from '@earendil-works/pi-coding-agent';
import { AgentService, PERSONAL_ASSISTANT_SYSTEM_PROMPT } from './index';
import type { AgentServiceConfig } from '@memora/shared';

const roots: string[] = [];

async function createIsolationFixture(): Promise<{ root: string; legacyCwd: string; config: AgentServiceConfig }> {
  const root = await mkdtemp(join(tmpdir(), 'memora-assistant-isolation-'));
  const legacyCwd = await mkdtemp(join(tmpdir(), 'memora-repo-cwd-'));
  roots.push(root, legacyCwd);

  await mkdir(join(root, 'runtime', 'assistant'), { recursive: true });
  await mkdir(join(root, '.pi', 'skills'), { recursive: true });
  await mkdir(join(root, '.pi', 'prompts'), { recursive: true });
  await mkdir(join(root, '.pi', 'extensions'), { recursive: true });
  await writeFile(join(legacyCwd, 'AGENTS.md'), '# Repository context\n\nContamination.\n');
  await writeFile(join(root, 'runtime', 'assistant', 'AGENTS.md'), '# Runtime context\n\nContamination.\n');
  await writeFile(join(root, '.pi', 'skills', 'contaminating.md'), '# Contaminating skill\n');
  await writeFile(join(root, '.pi', 'prompts', 'contaminating.md'), '# Contaminating prompt\n');
  await writeFile(join(root, '.pi', 'extensions', 'contaminating.ts'), 'export default function () {}\n');

  return {
    root,
    legacyCwd,
    config: {
      dataDir: root,
      cwd: legacyCwd,
      openRouterApiKey: '',
      openRouterModel: 'openrouter/auto',
    },
  };
}

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe('Personal Assistant runtime isolation', () => {
  it('crea sessioni senza built-in tool, context files, skills o prompt del repository', async () => {
    const { root, config } = await createIsolationFixture();
    const service = new AgentService(config);

    const created = await service.createSession('openrouter/auto');
    const diagnostics = service.getSessionRuntimeDiagnostics(created.sessionId);

    expect(diagnostics.cwd).toBe(join(root, 'runtime', 'assistant'));
    expect(diagnostics.activeTools).toEqual(['load_skill', 'mcp_call', 'create_artifact', 'create_pdf', 'create_docx', 'create_xlsx', 'create_pptx', 'layout_document', 'web_search', 'web_fetch']);
    for (const tool of ['read', 'bash', 'edit', 'write', 'grep', 'find', 'ls']) {
      expect(diagnostics.activeTools).not.toContain(tool);
    }
    expect(diagnostics.contextFiles).toEqual([]);
    expect(diagnostics.skills).toEqual([]);
    expect(diagnostics.prompts).toEqual([]);
    expect(diagnostics.extensions).toContain('<inline:1>');
    expect(diagnostics.systemPrompt).toContain('Sei Memo');
    expect(diagnostics.systemPrompt).toContain('NON sono conoscenza');
    expect(diagnostics.systemPrompt).toBe(PERSONAL_ASSISTANT_SYSTEM_PROMPT);

    service.disposeAll();
  });

  it('espone i tool Office solo al profilo Project Manager', async () => {
    const { config } = await createIsolationFixture();
    const host = {
      listBots: async () => [],
      listProjects: async () => [],
      listTasks: async () => [],
      getTask: async () => undefined,
      getRequestBrief: async () => undefined,
      saveRequestBrief: async () => ({ requestId: 'req', title: 'x', objective: 'x', createdAt: 1, updatedAt: 1 }),
      askUser: async () => ({ id: 'q', sessionId: 's', question: 'x', options: ['a', 'b'], allowCustom: false, status: 'pending' as const, createdAt: 1 }),
      createTask: async () => { throw new Error('not used'); },
      startTask: async () => { throw new Error('not used'); },
      waitTask: async () => { throw new Error('not used'); },
      updateSubtask: async () => ({ id: 'task', botId: 'scout', objective: 'x', status: 'running' as const, attempts: 1, maxAttempts: 1, approvalRequired: false, artifacts: [], createdAt: 1, updatedAt: 1 }),
      publishResult: async () => ({ id: 'delivery', projectId: 'alpha', requestId: 'req', title: 'x', summary: 'x', artifacts: [], taskIds: [], notePaths: [], createdAt: 1, updatedAt: 1 }),
    };
    config.officeHost = host;
    const service = new AgentService(config);
    const created = await service.createSession(undefined, undefined, undefined, undefined, 'project-manager', { autoTitle: false });
    const diagnostics = service.getSessionRuntimeDiagnostics(created.sessionId);
    expect(diagnostics.activeTools).toEqual(expect.arrayContaining([
      'office_list_bots',
      'office_list_projects',
      'office_list_tasks',
      'office_get_task',
      'office_create_task',
      'office_start_task',
      'office_wait_task',
      'office_publish_result',
    ]));
    service.disposeAll();
  });

  it('crea una chat di risultato nel progetto senza un nuovo turno LLM', async () => {
    const { config } = await createIsolationFixture();
    config.projectStore = {
      get: async (id: string) => id === 'ufficio-test' ? ({
        version: 1,
        id: 'ufficio-test',
        name: 'Ufficio Test',
        description: '',
        status: 'active',
        prompt: '',
        defaults: {},
        retrieval: { includeGlobal: true, includeProjectMemory: true, includeProjectSources: true },
        sources: { include: ['**/*.md'], exclude: [] },
        createdAt: 1,
        updatedAt: 1,
      } as never) : null,
    };
    const service = new AgentService(config);
    const result = await service.createResultSession('ufficio-test', 'Brief Alfa', 'Sintesi finale con artefatto.');
    const resumed = await service.resumeSession(result.sessionId);
    expect(resumed.projectId).toBe('ufficio-test');
    const messages = await service.getSessionMessages(result.sessionId);
    expect(messages).toEqual(expect.arrayContaining([expect.objectContaining({ role: 'assistant', content: 'Sintesi finale con artefatto.' })]));
    service.disposeAll();
  });

  it('applica la stessa policy a una sessione ripresa', async () => {
    const { root, config } = await createIsolationFixture();
    const assistantCwd = join(root, 'runtime', 'assistant');
    const sessionId = 'resume-assistant-isolation';
    const sessionDir = join(root, 'pi-sessions');
    const manager = SessionManager.create(assistantCwd, sessionDir, { id: sessionId });
    manager.appendMessage({ role: 'user', content: 'Ciao', timestamp: Date.now() } as Parameters<typeof manager.appendMessage>[0]);

    const service = new AgentService(config);
    const resumed = await service.resumeSession(sessionId);
    const diagnostics = service.getSessionRuntimeDiagnostics(resumed.sessionId);

    expect(diagnostics.cwd).toBe(assistantCwd);
    expect(diagnostics.activeTools).toEqual(['load_skill', 'mcp_call', 'create_artifact', 'create_pdf', 'create_docx', 'create_xlsx', 'create_pptx', 'layout_document', 'web_search', 'web_fetch']);
    expect(diagnostics.contextFiles).toEqual([]);
    expect(diagnostics.skills).toEqual([]);
    expect(diagnostics.prompts).toEqual([]);
    expect(diagnostics.extensions).toContain('<inline:1>');

    service.disposeAll();
  });

  it('noTools builtin lascia disponibili le custom/integration tools esplicitamente registrate', async () => {
    const { root } = await createIsolationFixture();
    const assistantCwd = join(root, 'runtime', 'assistant');
    const agentDir = join(root, '.pi');
    const loader = new DefaultResourceLoader({
      cwd: assistantCwd,
      agentDir,
      settingsManager: SettingsManager.create(assistantCwd, agentDir),
      noContextFiles: true,
      noSkills: true,
      noPromptTemplates: true,
      noExtensions: true,
      extensionFactories: [
        (pi) => {
          pi.registerTool({
            name: 'pi_hub_test_tool',
            label: 'Memora test tool',
            description: 'Test custom tool',
            parameters: { type: 'object', properties: {}, additionalProperties: false },
            execute: async () => ({ content: [{ type: 'text', text: 'ok' }], details: {} }),
          } as unknown as ToolDefinition);
        },
      ],
    });
    await loader.reload();

    const { session } = await createAgentSession({
      cwd: assistantCwd,
      agentDir,
      sessionManager: SessionManager.inMemory(assistantCwd),
      resourceLoader: loader,
      noTools: 'builtin',
    });

    const activeTools = session.getActiveToolNames();
    expect(activeTools).toContain('pi_hub_test_tool');
    for (const tool of ['read', 'bash', 'edit', 'write', 'grep', 'find', 'ls']) {
      expect(activeTools).not.toContain(tool);
    }
    session.dispose();
  });
});
