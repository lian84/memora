import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  DEFAULT_OFFICE_BOTS,
  type OfficeDirectSession,
  OFFICE_APPROVAL_POLICIES,
  OFFICE_BOT_STATUSES,
  OFFICE_LIMITS,
  OFFICE_MEMORY_SCOPES,
  OFFICE_TASK_STATUSES,
  isAgentColor,
  isChatProvider,
  isMcpServerId,
  isProjectIcon,
  OFFICE_PM_PROFILE_ID,
  REASONING_LEVELS,
  type OfficeBot,
  type OfficeBotPatch,
  type OfficeDocumentTheme,
  type OfficeRequestBrief,
  type OfficeRequestBriefInput,
  type OfficeQuestion,
  type OfficeSnapshot,
  type OfficeTask,
  type OfficeTaskInput,
  type OfficeTaskStatus,
  type OfficeSubtask,
  type OfficeSubtaskStatus,
} from '@memora/shared';

interface BotsFile {
  version: 1;
  bots: OfficeBot[];
}

interface RequestsFile {
  version: 1;
  requests: OfficeRequestBrief[];
}

export class OfficeStoreError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly statusCode = 400
  ) {
    super(message);
    this.name = 'OfficeStoreError';
  }
}

export interface OfficeStoreOptions {
  dataDir: string;
  warn?: (message: string) => void;
  now?: () => number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown, field: string, max: number): string {
  if (typeof value !== 'string')
    throw new OfficeStoreError('invalid_office_bot', `${field} non valido`);
  const normalized = value.replace(/\r\n/g, '\n').trim();
  if (
    !normalized ||
    normalized.length > max ||
    [...normalized].some((char) => char.charCodeAt(0) < 32 && char !== '\n' && char !== '\t')
  ) {
    throw new OfficeStoreError('invalid_office_bot', `${field} non valido`);
  }
  return normalized;
}

function optionalText(value: unknown, field: string, max: number): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  return text(value, field, max);
}

function optionalId(value: unknown, field: string): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(value)) {
    throw new OfficeStoreError('invalid_office_bot', `${field} non valido`);
  }
  return value;
}

function integer(value: unknown, field: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) {
    throw new OfficeStoreError('invalid_office_bot', `${field} non valido`);
  }
  return value;
}

function safeTemplatePath(value: unknown): string {
  if (typeof value !== 'string') throw new OfficeStoreError('invalid_office_request', 'Template non valido');
  const normalized = value.replaceAll('\\', '/').trim();
  if (!normalized || normalized.length > 500 || normalized.startsWith('/') || normalized.split('/').some(segment => segment === '' || segment === '.' || segment === '..')) {
    throw new OfficeStoreError('invalid_office_request', 'Template non valido');
  }
  return normalized;
}

function normalizeDocumentTheme(value: unknown): OfficeDocumentTheme | undefined {
  if (!isRecord(value)) return undefined;
  const text = (key: string, max: number) => {
    const item = value[key];
    return typeof item === 'string' && item.trim() ? item.trim().slice(0, max) : undefined;
  };
  const color = (key: string) => {
    const item = value[key];
    return typeof item === 'string' && /^#[0-9a-f]{6}$/i.test(item) ? item : undefined;
  };
  const size = (key: string, min: number, max: number) => {
    const item = value[key];
    return typeof item === 'number' && Number.isFinite(item) && item >= min && item <= max ? Math.round(item * 10) / 10 : undefined;
  };
  const marginValue = (key: string) => {
    const item = isRecord(value.pageMargins) ? value.pageMargins[key] : undefined;
    return typeof item === 'number' && Number.isFinite(item) && item >= 18 && item <= 120 ? Math.round(item * 10) / 10 : undefined;
  };
  const margins = isRecord(value.pageMargins) ? {
    ...(marginValue('top') ? { top: marginValue('top') } : {}),
    ...(marginValue('right') ? { right: marginValue('right') } : {}),
    ...(marginValue('bottom') ? { bottom: marginValue('bottom') } : {}),
    ...(marginValue('left') ? { left: marginValue('left') } : {}),
  } : undefined;
  const theme: OfficeDocumentTheme = {
    ...(text('fontFamily', 80) ? { fontFamily: text('fontFamily', 80) } : {}),
    ...(text('headingFontFamily', 80) ? { headingFontFamily: text('headingFontFamily', 80) } : {}),
    ...(size('bodySize', 7, 24) ? { bodySize: size('bodySize', 7, 24) } : {}),
    ...(color('headingColor') ? { headingColor: color('headingColor') } : {}),
    ...(color('textColor') ? { textColor: color('textColor') } : {}),
    ...(color('accentColor') ? { accentColor: color('accentColor') } : {}),
    ...(margins && Object.keys(margins).length > 0 ? { pageMargins: margins } : {}),
    ...(text('header', 300) ? { header: text('header', 300) } : {}),
    ...(text('footer', 300) ? { footer: text('footer', 300) } : {}),
  };
  return Object.keys(theme).length > 0 ? theme : undefined;
}

function normalizeRequestBrief(value: unknown): OfficeRequestBrief {
  if (!isRecord(value)) throw new OfficeStoreError('invalid_office_request', 'Brief non valido');
  const requestId = optionalId(value.requestId, 'Richiesta');
  if (!requestId) throw new OfficeStoreError('invalid_office_request', 'requestId obbligatorio');
  const projectId = optionalId(value.projectId, 'Progetto');
  const title = text(value.title, 'Titolo', 160);
  const objective = text(value.objective, 'Obiettivo', OFFICE_LIMITS.objectiveMax);
  return {
    requestId,
    ...(projectId ? { projectId } : {}),
    title,
    objective,
    ...(optionalText(value.audience, 'Pubblico', 500) ? { audience: optionalText(value.audience, 'Pubblico', 500) } : {}),
    ...(optionalText(value.format, 'Formato', 500) ? { format: optionalText(value.format, 'Formato', 500) } : {}),
    ...(optionalText(value.style, 'Stile', 2_000) ? { style: optionalText(value.style, 'Stile', 2_000) } : {}),
    ...(optionalText(value.layout, 'Layout', 2_000) ? { layout: optionalText(value.layout, 'Layout', 2_000) } : {}),
    ...(value.templatePath ? { templatePath: safeTemplatePath(value.templatePath) } : {}),
    ...(normalizeDocumentTheme(value.documentSpec) ? { documentSpec: normalizeDocumentTheme(value.documentSpec) } : {}),
    ...(optionalText(value.acceptanceCriteria, 'Criteri di accettazione', OFFICE_LIMITS.acceptanceCriteriaMax) ? { acceptanceCriteria: optionalText(value.acceptanceCriteria, 'Criteri di accettazione', OFFICE_LIMITS.acceptanceCriteriaMax) } : {}),
    createdAt: typeof value.createdAt === 'number' ? value.createdAt : Date.now(),
    updatedAt: typeof value.updatedAt === 'number' ? value.updatedAt : Date.now(),
  };
}

function normalizeLimit(
  value: unknown,
  previous: number,
  field: string,
  min: number,
  max: number
): number {
  if (value === undefined) return previous;
  return integer(value, field, min, max);
}

function normalizeBot(value: unknown, previous?: OfficeBot, now = Date.now()): OfficeBot {
  if (!isRecord(value)) throw new OfficeStoreError('invalid_office_bot', 'Bot non valido');
  const body = value;
  const id = previous?.id ?? optionalId(body.id, 'ID bot');
  if (!id) throw new OfficeStoreError('invalid_office_bot', 'ID bot non valido');
  const name =
    body.name === undefined && previous
      ? previous.name
      : text(body.name, 'Nome', OFFICE_LIMITS.nameMax);
  const description =
    body.description === undefined && previous
      ? previous.description
      : text(body.description, 'Descrizione', OFFICE_LIMITS.descriptionMax);
  const mission =
    body.mission === undefined && previous
      ? previous.mission
      : text(body.mission, 'Missione', OFFICE_LIMITS.missionMax);
  const icon =
    body.icon === undefined && previous
      ? previous.icon
      : isProjectIcon(body.icon)
        ? body.icon
        : null;
  if (!icon) throw new OfficeStoreError('invalid_office_bot', 'Icona non valida');
  const color =
    body.color === undefined && previous
      ? previous.color
      : isAgentColor(body.color)
        ? body.color
        : null;
  if (!color) throw new OfficeStoreError('invalid_office_bot', 'Colore non valido');
  const role = previous?.role ?? (body.role === 'manager' ? 'manager' : 'specialist');
  const agentProfileId =
    body.agentProfileId === undefined
      ? previous?.agentProfileId
      : body.agentProfileId === null || body.agentProfileId === ''
        ? undefined
        : optionalId(body.agentProfileId, 'Profilo agente');
  const provider =
    body.provider === undefined
      ? previous?.provider
      : body.provider === null || body.provider === ''
        ? undefined
        : isChatProvider(body.provider)
          ? body.provider
          : null;
  if (provider === null) throw new OfficeStoreError('invalid_office_bot', 'Provider non valido');
  const modelId =
    body.modelId === undefined
      ? previous?.modelId
      : body.modelId === null || body.modelId === ''
        ? undefined
        : optionalText(body.modelId, 'Modello', 200);
  const reasoningLevel =
    body.reasoningLevel === undefined
      ? (previous?.reasoningLevel ?? 'medium')
      : body.reasoningLevel;
  if (!REASONING_LEVELS.includes(reasoningLevel as never))
    throw new OfficeStoreError('invalid_office_bot', 'Reasoning non valido');
  const status = body.status === undefined ? (previous?.status ?? 'active') : body.status;
  if (!OFFICE_BOT_STATUSES.includes(status as never))
    throw new OfficeStoreError('invalid_office_bot', 'Stato non valido');
  const memoryScope =
    body.memoryScope === undefined ? (previous?.memoryScope ?? 'project') : body.memoryScope;
  if (!OFFICE_MEMORY_SCOPES.includes(memoryScope as never))
    throw new OfficeStoreError('invalid_office_bot', 'Scope memoria non valido');
  const approvalPolicy =
    body.approvalPolicy === undefined
      ? (previous?.approvalPolicy ?? 'external')
      : body.approvalPolicy;
  if (!OFFICE_APPROVAL_POLICIES.includes(approvalPolicy as never))
    throw new OfficeStoreError('invalid_office_bot', 'Policy di approvazione non valida');

  const rawTools = body.tools;
  if (rawTools !== undefined && !isRecord(rawTools))
    throw new OfficeStoreError('invalid_office_bot', 'Tool non validi');
  const toolBody = isRecord(rawTools) ? rawTools : {};
  const previousTools = previous?.tools ?? { web: false, mcp: { enabled: [] } };
  const web = toolBody.web === undefined ? previousTools.web : toolBody.web === true;
  const rawMcp = toolBody.mcp;
  if (rawMcp !== undefined && !isRecord(rawMcp))
    throw new OfficeStoreError('invalid_office_bot', 'MCP non valido');
  const mcpBody = isRecord(rawMcp) ? rawMcp : {};
  const enabled = mcpBody.enabled === undefined ? previousTools.mcp.enabled : mcpBody.enabled;
  if (!Array.isArray(enabled) || enabled.some((server) => !isMcpServerId(server)))
    throw new OfficeStoreError('invalid_office_bot', 'Server MCP non valido');
  const allowWrites =
    mcpBody.allowWrites === undefined
      ? previousTools.mcp.allowWrites === true
      : mcpBody.allowWrites === true;

  const rawLimits = body.limits;
  if (rawLimits !== undefined && !isRecord(rawLimits))
    throw new OfficeStoreError('invalid_office_bot', 'Limiti non validi');
  const limitBody = isRecord(rawLimits) ? rawLimits : {};
  const previousLimits = previous?.limits ?? {
    timeoutMinutes: 10,
    maxAttempts: 1,
    maxRunsPerDay: 50,
  };

  return {
    id,
    name,
    role,
    description,
    icon,
    color,
    mission,
    ...(agentProfileId ? { agentProfileId } : {}),
    ...(provider ? { provider } : {}),
    ...(modelId ? { modelId } : {}),
    reasoningLevel: reasoningLevel as OfficeBot['reasoningLevel'],
    status: status as OfficeBot['status'],
    tools: {
      web,
      mcp: { enabled: [...new Set(enabled)], ...(allowWrites ? { allowWrites: true } : {}) },
    },
    memoryScope: memoryScope as OfficeBot['memoryScope'],
    approvalPolicy: approvalPolicy as OfficeBot['approvalPolicy'],
    limits: {
      timeoutMinutes: normalizeLimit(
        limitBody.timeoutMinutes,
        previousLimits.timeoutMinutes,
        'Timeout',
        OFFICE_LIMITS.timeoutMinutesMin,
        OFFICE_LIMITS.timeoutMinutesMax
      ),
      maxAttempts: normalizeLimit(
        limitBody.maxAttempts,
        previousLimits.maxAttempts,
        'Tentativi',
        1,
        OFFICE_LIMITS.maxAttemptsMax
      ),
      maxRunsPerDay: normalizeLimit(
        limitBody.maxRunsPerDay,
        previousLimits.maxRunsPerDay,
        'Run al giorno',
        1,
        OFFICE_LIMITS.maxRunsPerDayMax
      ),
    },
    createdAt: previous?.createdAt ?? now,
    updatedAt: now,
  };
}

function normalizeTaskStatus(value: unknown): OfficeTaskStatus {
  if (typeof value !== 'string' || !OFFICE_TASK_STATUSES.includes(value as never))
    throw new OfficeStoreError('invalid_office_task', 'Stato task non valido');
  return value as OfficeTaskStatus;
}

function normalizeSubtasks(value: unknown): OfficeSubtask[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap((item, index) => {
    if (!isRecord(item) || typeof item.title !== 'string' || !item.title.trim()) return [];
    const id = typeof item.id === 'string' && /^[A-Za-z0-9._-]{1,80}$/.test(item.id) ? item.id : `subtask-${index + 1}`;
    if (seen.has(id)) return [];
    seen.add(id);
    const status: OfficeSubtaskStatus = item.status === 'in_progress' || item.status === 'completed' ? item.status : 'pending';
    return [{ id, title: item.title.trim().slice(0, 240), status }];
  }).slice(0, 30);
}

function taskFrom(value: unknown): OfficeTask {
  if (!isRecord(value)) throw new OfficeStoreError('invalid_office_task', 'Task non valido');
  if (
    typeof value.id !== 'string' ||
    typeof value.botId !== 'string' ||
    typeof value.objective !== 'string'
  ) {
    throw new OfficeStoreError('invalid_office_task', 'Task non valido');
  }
  if (!Array.isArray(value.artifacts))
    throw new OfficeStoreError('invalid_office_task', 'Artefatti task non validi');
  return {
    id: value.id,
    botId: value.botId,
    ...(typeof value.projectId === 'string' && value.projectId
      ? { projectId: value.projectId }
      : {}),
    ...(typeof value.requestId === 'string' && value.requestId ? { requestId: value.requestId } : {}),
    ...(typeof value.parentTaskId === 'string' && value.parentTaskId ? { parentTaskId: value.parentTaskId } : {}),
    ...(Array.isArray(value.dependsOn) ? { dependsOn: value.dependsOn.filter((item): item is string => typeof item === 'string') } : {}),
    ...(Array.isArray(value.inputRefs) ? { inputRefs: value.inputRefs.filter((item): item is string => typeof item === 'string') } : {}),
    ...(value.noteRequired === true ? { noteRequired: true } : {}),
    ...(typeof value.notePath === 'string' && value.notePath ? { notePath: value.notePath } : {}),
    objective: value.objective,
    ...(typeof value.acceptanceCriteria === 'string' && value.acceptanceCriteria
      ? { acceptanceCriteria: value.acceptanceCriteria }
      : {}),
    status: normalizeTaskStatus(value.status),
    attempts:
      typeof value.attempts === 'number' && Number.isFinite(value.attempts)
        ? Math.max(0, Math.floor(value.attempts))
        : 0,
    maxAttempts:
      typeof value.maxAttempts === 'number' && Number.isFinite(value.maxAttempts)
        ? Math.max(1, Math.floor(value.maxAttempts))
        : 1,
    ...(typeof value.sessionId === 'string' && value.sessionId
      ? { sessionId: value.sessionId }
      : {}),
    ...(typeof value.output === 'string' && value.output ? { output: value.output } : {}),
    ...(typeof value.error === 'string' && value.error ? { error: value.error } : {}),
    ...(value.archived === true ? { archived: true } : {}),
    ...(typeof value.archivedAt === 'number' ? { archivedAt: value.archivedAt } : {}),
    artifacts: value.artifacts.flatMap((item) => {
      if (
        !isRecord(item) ||
        typeof item.id !== 'string' ||
        typeof item.name !== 'string' ||
        typeof item.kind !== 'string' ||
        typeof item.version !== 'number'
      )
        return [];
      return [
        {
          id: item.id,
          name: item.name,
          kind: item.kind as OfficeTask['artifacts'][number]['kind'],
          version: Math.max(1, Math.floor(item.version)),
          ...(typeof item.projectPath === 'string' && item.projectPath ? { projectPath: item.projectPath } : {}),
        },
      ];
    }),
    approvalRequired: value.approvalRequired === true,
    ...(Array.isArray(value.subtasks) ? { subtasks: normalizeSubtasks(value.subtasks) } : {}),
    ...(typeof value.revisionOf === 'string' && value.revisionOf ? { revisionOf: value.revisionOf } : {}),
    ...(typeof value.revisionFeedback === 'string' && value.revisionFeedback ? { revisionFeedback: value.revisionFeedback } : {}),
    ...(isRecord(value.approval) && (value.approval.status === 'pending' || value.approval.status === 'approved' || value.approval.status === 'rejected')
      ? {
          approval: {
            status: value.approval.status,
            requestedAt: typeof value.approval.requestedAt === 'number' ? value.approval.requestedAt : Date.now(),
            ...(typeof value.approval.decidedAt === 'number' ? { decidedAt: value.approval.decidedAt } : {}),
            ...(typeof value.approval.note === 'string' && value.approval.note ? { note: value.approval.note } : {}),
          },
        }
      : {}),
    createdAt: typeof value.createdAt === 'number' ? value.createdAt : Date.now(),
    updatedAt: typeof value.updatedAt === 'number' ? value.updatedAt : Date.now(),
    ...(typeof value.startedAt === 'number' ? { startedAt: value.startedAt } : {}),
    ...(typeof value.finishedAt === 'number' ? { finishedAt: value.finishedAt } : {}),
  };
}

async function writeAtomic(file: string, content: string): Promise<void> {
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

/** Store file-based dell'ufficio: bot e task persistenti, senza database proprietario. */
export class OfficeStore {
  readonly rootDir: string;
  readonly botsPath: string;
  readonly tasksDir: string;
  readonly statePath: string;
  readonly requestsPath: string;
  readonly questionsPath: string;
  private readonly warn: (message: string) => void;
  private readonly now: () => number;
  private bots: OfficeBot[] = [];
  private tasks: OfficeTask[] = [];
  private pmSessionId: string | undefined;
  private pmProjectSessions = new Map<string, string>();
  private pmControlSessionId: string | undefined;
  private pmControlProjectSessions = new Map<string, string>();
  private requests: OfficeRequestBrief[] = [];
  private questions: OfficeQuestion[] = [];
  private directSessions: OfficeDirectSession[] = [];

  constructor(options: OfficeStoreOptions) {
    this.rootDir = path.join(options.dataDir, 'office');
    this.botsPath = path.join(this.rootDir, 'bots.json');
    this.tasksDir = path.join(this.rootDir, 'tasks');
    this.statePath = path.join(this.rootDir, 'state.json');
    this.requestsPath = path.join(this.rootDir, 'requests.json');
    this.questionsPath = path.join(this.rootDir, 'questions.json');
    this.warn = options.warn ?? (() => undefined);
    this.now = options.now ?? Date.now;
  }

  async load(): Promise<void> {
    await fs.mkdir(this.rootDir, { recursive: true, mode: 0o700 });
    await fs.mkdir(this.tasksDir, { recursive: true, mode: 0o700 });
    this.bots = await this.loadBots();
    this.tasks = await this.loadTasks();
    await this.loadRequests();
    await this.loadQuestions();
    await this.loadState();
  }

  private async loadBots(): Promise<OfficeBot[]> {
    let raw: unknown;
    try {
      raw = JSON.parse(await fs.readFile(this.botsPath, 'utf8'));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        const seeded = DEFAULT_OFFICE_BOTS.map((seed) =>
          normalizeBot(seed, undefined, this.now())
        ).slice(0, OFFICE_LIMITS.maxBots);
        await this.persistBots(seeded);
        return seeded;
      }
      this.warn('office bots file ignored: invalid or unreadable format');
      return [];
    }
    if (!isRecord(raw) || raw.version !== 1 || !Array.isArray(raw.bots)) {
      this.warn('office bots file ignored: invalid format');
      return [];
    }
    const bots: OfficeBot[] = [];
    for (const value of raw.bots.slice(0, OFFICE_LIMITS.maxBots)) {
      try {
        bots.push(normalizeBot(value, undefined, this.now()));
      } catch {
        this.warn('office bot ignored: invalid entry');
      }
    }
    // Migrazione dei dati creati prima del profilo PM: il manager deve usare il
    // profilo che abilita i tool Office, altrimenti una chat PM non può delegare.
    let migrated = false;
    for (let index = 0; index < bots.length; index += 1) {
      const bot = bots[index];
      if (bot.id === 'pm' && !bot.agentProfileId) {
        bots[index] = { ...bot, agentProfileId: OFFICE_PM_PROFILE_ID, updatedAt: this.now() };
        migrated = true;
      }
    }
    if (!bots.some(bot => bot.id === 'impaginatore')) {
      const seed = DEFAULT_OFFICE_BOTS.find(bot => bot.id === 'impaginatore');
      if (seed) {
        bots.push(normalizeBot(seed, undefined, this.now()));
        migrated = true;
      }
    }
    if (migrated) await this.persistBots(bots);
    return bots;
  }

  private async loadTasks(): Promise<OfficeTask[]> {
    const tasks: OfficeTask[] = [];
    const entries = await fs.readdir(this.tasksDir).catch(() => [] as string[]);
    for (const name of entries) {
      if (!name.endsWith('.json')) continue;
      try {
        const task = taskFrom(
          JSON.parse(await fs.readFile(path.join(this.tasksDir, name), 'utf8'))
        );
        if (task.status === 'running') {
          const interrupted: OfficeTask = {
            ...task,
            status: 'interrupted',
            updatedAt: this.now(),
            error: 'Esecuzione interrotta dal riavvio di Memora',
          };
          await this.persistTask(interrupted);
          tasks.push(interrupted);
        } else {
          tasks.push(task);
        }
      } catch {
        this.warn(`office task ignored: invalid file ${name}`);
      }
    }
    return tasks.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, OFFICE_LIMITS.taskListLimit);
  }

  private async persistBots(bots: OfficeBot[]): Promise<void> {
    const payload: BotsFile = { version: 1, bots };
    await writeAtomic(this.botsPath, `${JSON.stringify(payload, null, 2)}\n`);
  }

  private async persistTask(task: OfficeTask): Promise<void> {
    await fs.mkdir(this.tasksDir, { recursive: true, mode: 0o700 });
    await writeAtomic(
      path.join(this.tasksDir, `${task.id}.json`),
      `${JSON.stringify(task, null, 2)}\n`
    );
  }

  private async loadRequests(): Promise<void> {
    try {
      const raw = JSON.parse(await fs.readFile(this.requestsPath, 'utf8')) as unknown;
      if (!isRecord(raw) || raw.version !== 1 || !Array.isArray(raw.requests)) return;
      this.requests = raw.requests.flatMap(value => {
        try {
          return [normalizeRequestBrief(value)];
        } catch {
          this.warn('office request brief ignored: invalid entry');
          return [];
        }
      }).slice(-500);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') this.warn('office requests file ignored: invalid or unreadable format');
    }
    await fs.mkdir(this.rootDir, { recursive: true, mode: 0o700 });
    await this.persistRequests();
  }

  private async persistRequests(): Promise<void> {
    await writeAtomic(this.requestsPath, `${JSON.stringify({ version: 1, requests: this.requests } satisfies RequestsFile, null, 2)}\n`);
  }

  getRequestBrief(requestId: string): OfficeRequestBrief | undefined {
    const request = this.requests.find(item => item.requestId === requestId);
    return request ? structuredClone(request) : undefined;
  }

  async saveRequestBrief(input: OfficeRequestBriefInput): Promise<OfficeRequestBrief> {
    if (!isRecord(input)) throw new OfficeStoreError('invalid_office_request', 'Brief non valido');
    const requestId = optionalId(input.requestId, 'Richiesta');
    if (!requestId) throw new OfficeStoreError('invalid_office_request', 'requestId obbligatorio');
    const projectId = input.projectId === undefined || input.projectId === null || input.projectId === ''
      ? undefined
      : optionalId(input.projectId, 'Progetto');
    const title = text(input.title, 'Titolo', 160);
    const objective = text(input.objective, 'Obiettivo', OFFICE_LIMITS.objectiveMax);
    const audience = optionalText(input.audience, 'Pubblico', 500);
    const format = optionalText(input.format, 'Formato', 500);
    const style = optionalText(input.style, 'Stile', 2_000);
    const layout = optionalText(input.layout, 'Layout', 2_000);
    const acceptanceCriteria = optionalText(input.acceptanceCriteria, 'Criteri di accettazione', OFFICE_LIMITS.acceptanceCriteriaMax);
    const templatePath = input.templatePath === undefined || input.templatePath === null || input.templatePath === ''
      ? undefined
      : safeTemplatePath(input.templatePath);
    const documentSpec = normalizeDocumentTheme(input.documentSpec);
    const existingIndex = this.requests.findIndex(item => item.requestId === requestId);
    const existing = existingIndex >= 0 ? this.requests[existingIndex] : undefined;
    if (existing?.projectId && projectId && existing.projectId !== projectId) {
      throw new OfficeStoreError('office_request_project_mismatch', 'La richiesta appartiene a un altro progetto', 409);
    }
    const now = this.now();
    const brief: OfficeRequestBrief = {
      requestId,
      ...(projectId ?? existing?.projectId ? { projectId: projectId ?? existing?.projectId } : {}),
      title,
      objective,
      ...(audience ? { audience } : {}),
      ...(format ? { format } : {}),
      ...(style ? { style } : {}),
      ...(layout ? { layout } : {}),
      ...(templatePath ? { templatePath } : {}),
      ...(documentSpec ? { documentSpec } : {}),
      ...(acceptanceCriteria ? { acceptanceCriteria } : {}),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    if (existingIndex >= 0) this.requests[existingIndex] = brief;
    else this.requests.push(brief);
    this.requests = this.requests.slice(-500);
    await this.persistRequests();
    return structuredClone(brief);
  }

  private async loadQuestions(): Promise<void> {
    try {
      const raw = JSON.parse(await fs.readFile(this.questionsPath, 'utf8')) as unknown;
      if (!isRecord(raw) || raw.version !== 1 || !Array.isArray(raw.questions)) return;
      this.questions = raw.questions.flatMap(value => {
        if (!isRecord(value) || typeof value.id !== 'string' || typeof value.sessionId !== 'string' || typeof value.question !== 'string') return [];
        const options = Array.isArray(value.options) ? value.options.filter((item): item is string => typeof item === 'string').slice(0, 8) : [];
        return [{
          id: value.id,
          sessionId: value.sessionId,
          ...(typeof value.projectId === 'string' && value.projectId ? { projectId: value.projectId } : {}),
          question: value.question,
          options,
          allowCustom: value.allowCustom === true,
          status: value.status === 'answered' ? 'answered' as const : 'pending' as const,
          ...(typeof value.answer === 'string' ? { answer: value.answer } : {}),
          createdAt: typeof value.createdAt === 'number' ? value.createdAt : Date.now(),
          ...(typeof value.answeredAt === 'number' ? { answeredAt: value.answeredAt } : {}),
        }];
      }).slice(-100);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') this.warn('office questions file ignored: invalid or unreadable format');
    }
    await fs.mkdir(this.rootDir, { recursive: true, mode: 0o700 });
    await this.persistQuestions();
  }

  private async persistQuestions(): Promise<void> {
    await writeAtomic(this.questionsPath, `${JSON.stringify({ version: 1, questions: this.questions }, null, 2)}\n`);
  }

  async askUser(input: { sessionId: string; projectId?: string; question: string; options: string[]; allowCustom?: boolean }): Promise<OfficeQuestion> {
    if (!input || typeof input.sessionId !== 'string' || !input.sessionId.trim()) throw new OfficeStoreError('invalid_office_question', 'Sessione domanda non valida');
    const options = Array.isArray(input.options) ? [...new Set(input.options.map(value => typeof value === 'string' ? value.trim().slice(0, 160) : '').filter(Boolean))].slice(0, 6) : [];
    if (options.length < 2) throw new OfficeStoreError('invalid_office_question', 'Servono almeno due opzioni');
    const question = text(input.question, 'Domanda', 1_000);
    const projectId = input.projectId ? optionalId(input.projectId, 'Progetto') : undefined;
    const item: OfficeQuestion = {
      id: `question_${crypto.randomUUID()}`,
      sessionId: input.sessionId.trim().slice(0, 200),
      ...(projectId ? { projectId } : {}),
      question,
      options,
      allowCustom: input.allowCustom === true,
      status: 'pending',
      createdAt: this.now(),
    };
    this.questions.push(item);
    this.questions = this.questions.slice(-100);
    await this.persistQuestions();
    return structuredClone(item);
  }

  listPendingQuestions(sessionId?: string): OfficeQuestion[] {
    return this.questions.filter(item => item.status === 'pending' && (!sessionId || item.sessionId === sessionId)).map(item => structuredClone(item));
  }

  async answerQuestion(id: string, answer: string): Promise<OfficeQuestion> {
    const index = this.questions.findIndex(item => item.id === id);
    if (index < 0) throw new OfficeStoreError('office_question_not_found', 'Domanda non trovata', 404);
    const item = this.questions[index];
    if (item.status !== 'pending') throw new OfficeStoreError('office_question_answered', 'Domanda già risposta', 409);
    const value = text(answer, 'Risposta', 500);
    const updated: OfficeQuestion = { ...item, status: 'answered', answer: value, answeredAt: this.now() };
    this.questions[index] = updated;
    await this.persistQuestions();
    return structuredClone(updated);
  }

  private async loadState(): Promise<void> {
    try {
      const raw = JSON.parse(await fs.readFile(this.statePath, 'utf8')) as unknown;
      if (isRecord(raw) && typeof raw.pmSessionId === 'string' && raw.pmSessionId) {
        this.pmSessionId = raw.pmSessionId;
      }
      if (isRecord(raw) && isRecord(raw.pmProjectSessions)) {
        for (const [projectId, sessionId] of Object.entries(raw.pmProjectSessions)) {
          if (/^[a-z0-9][a-z0-9-]{0,63}$/.test(projectId) && typeof sessionId === 'string' && sessionId.trim()) {
            this.pmProjectSessions.set(projectId, sessionId.trim());
          }
        }
      }
      if (isRecord(raw) && typeof raw.pmControlSessionId === 'string' && raw.pmControlSessionId) this.pmControlSessionId = raw.pmControlSessionId;
      if (isRecord(raw) && isRecord(raw.pmControlSessions)) {
        for (const [projectId, sessionId] of Object.entries(raw.pmControlSessions)) {
          if (/^[a-z0-9][a-z0-9-]{0,63}$/.test(projectId) && typeof sessionId === 'string' && sessionId.trim()) {
            this.pmControlProjectSessions.set(projectId, sessionId.trim());
          }
        }
      }
      if (isRecord(raw) && Array.isArray(raw.directSessions)) {
        this.directSessions = raw.directSessions.flatMap(value => isRecord(value) && typeof value.sessionId === 'string' && typeof value.botId === 'string' && typeof value.title === 'string'
          ? [{ sessionId: value.sessionId, botId: value.botId, title: value.title, createdAt: typeof value.createdAt === 'number' ? value.createdAt : Date.now() }]
          : []);
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') this.warn('office state ignored: invalid or unreadable format');
    }
  }

  getPmSessionId(projectId?: string): string | undefined {
    if (!projectId) return this.pmSessionId;
    return this.pmProjectSessions.get(projectId);
  }

  listPmProjectSessions(): Record<string, string> {
    return Object.fromEntries(this.pmProjectSessions);
  }

  async setPmSessionId(sessionId: string, projectId?: string): Promise<void> {
    if (typeof sessionId !== 'string' || !sessionId.trim() || sessionId.length > 200) {
      throw new OfficeStoreError('invalid_office_state', 'Sessione PM non valida');
    }
    const value = sessionId.trim();
    if (projectId) {
      if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(projectId)) throw new OfficeStoreError('invalid_office_state', 'Progetto PM non valido');
      this.pmProjectSessions.set(projectId, value);
    } else {
      this.pmSessionId = value;
    }
    await this.persistState();
  }

  async clearPmSessionId(projectId?: string): Promise<void> {
    if (projectId) this.pmProjectSessions.delete(projectId);
    else this.pmSessionId = undefined;
    await this.persistState();
  }

  getPmControlSessionId(projectId?: string): string | undefined {
    if (!projectId) return this.pmControlSessionId;
    return this.pmControlProjectSessions.get(projectId);
  }

  listPmControlSessions(): Record<string, string> {
    const sessions = Object.fromEntries(this.pmControlProjectSessions);
    if (this.pmControlSessionId) sessions.global = this.pmControlSessionId;
    return sessions;
  }

  async setPmControlSessionId(sessionId: string, projectId?: string): Promise<void> {
    if (typeof sessionId !== 'string' || !sessionId.trim() || sessionId.length > 200) throw new OfficeStoreError('invalid_office_state', 'Sessione PM control non valida');
    const value = sessionId.trim();
    if (projectId) {
      if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(projectId)) throw new OfficeStoreError('invalid_office_state', 'Progetto PM control non valido');
      this.pmControlProjectSessions.set(projectId, value);
    } else {
      this.pmControlSessionId = value;
    }
    await this.persistState();
  }

  async clearPmControlSessionId(projectId?: string): Promise<void> {
    if (projectId) this.pmControlProjectSessions.delete(projectId);
    else this.pmControlSessionId = undefined;
    await this.persistState();
  }

  listDirectSessions(botId?: string): OfficeDirectSession[] {
    return this.directSessions.filter(session => !botId || session.botId === botId).map(session => structuredClone(session));
  }

  async addDirectSession(botId: string, sessionId: string, title: string): Promise<OfficeDirectSession> {
    if (!this.bots.some(bot => bot.id === botId)) throw new OfficeStoreError('office_bot_not_found', 'Bot non trovato', 404);
    if (typeof sessionId !== 'string' || !sessionId.trim()) throw new OfficeStoreError('invalid_office_state', 'Sessione non valida');
    const session: OfficeDirectSession = { sessionId: sessionId.trim(), botId, title: title.trim() || 'Chat diretta', createdAt: this.now() };
    this.directSessions.unshift(session);
    this.directSessions = this.directSessions.slice(0, 200);
    await this.persistState();
    return structuredClone(session);
  }

  private async persistState(): Promise<void> {
    await writeAtomic(this.statePath, `${JSON.stringify({ version: 1, ...(this.pmSessionId ? { pmSessionId: this.pmSessionId } : {}), pmProjectSessions: Object.fromEntries(this.pmProjectSessions), ...(this.pmControlSessionId ? { pmControlSessionId: this.pmControlSessionId } : {}), pmControlSessions: Object.fromEntries(this.pmControlProjectSessions), directSessions: this.directSessions }, null, 2)}\n`);
  }

  listBots(): OfficeBot[] {
    return this.bots.map((bot) => structuredClone(bot));
  }

  getBot(id: string): OfficeBot | undefined {
    const bot = this.bots.find((item) => item.id === id);
    return bot ? structuredClone(bot) : undefined;
  }

  async updateBot(id: string, patch: OfficeBotPatch): Promise<OfficeBot> {
    const index = this.bots.findIndex((item) => item.id === id);
    if (index < 0) throw new OfficeStoreError('office_bot_not_found', 'Bot non trovato', 404);
    const updated = normalizeBot(patch, this.bots[index], this.now());
    this.bots[index] = updated;
    await this.persistBots(this.bots);
    return structuredClone(updated);
  }

  listTasks(): OfficeTask[] {
    return this.tasks.map((task) => structuredClone(task));
  }

  getTask(id: string): OfficeTask | undefined {
    const task = this.tasks.find((item) => item.id === id);
    return task ? structuredClone(task) : undefined;
  }

  async createTask(input: OfficeTaskInput): Promise<OfficeTask> {
    if (!isRecord(input)) throw new OfficeStoreError('invalid_office_task', 'Task non valido');
    const bot = this.bots.find((item) => item.id === input.botId);
    if (!bot) throw new OfficeStoreError('office_bot_not_found', 'Bot non trovato', 404);
    if (bot.status !== 'active')
      throw new OfficeStoreError('office_bot_paused', 'Il bot è in pausa', 409);
    const objective = text(input.objective, 'Obiettivo', OFFICE_LIMITS.objectiveMax);
    const acceptanceCriteria = optionalText(
      input.acceptanceCriteria,
      'Criteri di accettazione',
      OFFICE_LIMITS.acceptanceCriteriaMax
    );
    const projectId =
      input.projectId === undefined || input.projectId === null || input.projectId === ''
        ? undefined
        : optionalId(input.projectId, 'Progetto');
    const requestId = input.requestId === undefined || input.requestId === null || input.requestId === ''
      ? undefined
      : optionalId(input.requestId, 'Richiesta');
    const parentTaskId = input.parentTaskId === undefined || input.parentTaskId === null || input.parentTaskId === ''
      ? undefined
      : optionalId(input.parentTaskId, 'Task padre');
    if (requestId && this.tasks.filter(task => task.requestId === requestId && task.status !== 'cancelled' && task.status !== 'closed').length >= OFFICE_LIMITS.maxTasksPerRequest) {
      throw new OfficeStoreError('office_request_task_limit', 'Limite task per richiesta raggiunto', 409);
    }
    const dependsOn = Array.isArray(input.dependsOn) ? input.dependsOn.filter(value => typeof value === 'string' && /^[A-Za-z0-9._-]{1,120}$/.test(value)) : [];
    const inputRefs = Array.isArray(input.inputRefs) ? input.inputRefs.filter(value => typeof value === 'string' && value.length <= 500) : [];
    // Un task di impaginazione è già un contenitore multi-formato: non
    // duplicarlo quando due turni PM descrivono lo stesso lavoro.
    if (bot.id === 'impaginatore' && requestId) {
      const duplicate = this.tasks.find(item =>
        item.botId === bot.id
        && item.requestId === requestId
        && (item.projectId ?? undefined) === projectId
        && (item.status === 'queued' || item.status === 'running' || item.status === 'waiting_approval' || item.status === 'completed')
        && sameStringSet(item.dependsOn ?? [], dependsOn)
        && inputRefsOverlap(item.inputRefs ?? [], inputRefs),
      );
      if (duplicate) return structuredClone(duplicate);
    }
    const subtasks = normalizeSubtasks(input.subtasks);
    const now = this.now();
    const task: OfficeTask = {
      id: `task_${crypto.randomUUID()}`,
      botId: bot.id,
      ...(projectId ? { projectId } : {}),
      ...(requestId ? { requestId } : {}),
      ...(parentTaskId ? { parentTaskId } : {}),
      ...(dependsOn.length > 0 ? { dependsOn } : {}),
      ...(inputRefs.length > 0 ? { inputRefs } : {}),
      ...(input.noteRequired === true ? { noteRequired: true } : {}),
      objective,
      ...(acceptanceCriteria ? { acceptanceCriteria } : {}),
      status: 'queued',
      attempts: 0,
      maxAttempts: bot.limits.maxAttempts,
      approvalRequired: input.approvalRequired === true || bot.approvalPolicy === 'always',
      ...(subtasks.length > 0 ? { subtasks } : {}),
      artifacts: [],
      createdAt: now,
      updatedAt: now,
    };
    this.tasks.unshift(task);
    this.tasks = this.tasks.slice(0, OFFICE_LIMITS.taskListLimit);
    await this.persistTask(task);
    return structuredClone(task);
  }

  async setTaskSession(id: string, sessionId: string): Promise<OfficeTask> {
    const index = this.tasks.findIndex((item) => item.id === id);
    if (index < 0) throw new OfficeStoreError('office_task_not_found', 'Task non trovato', 404);
    if (typeof sessionId !== 'string' || !sessionId.trim()) throw new OfficeStoreError('invalid_office_task', 'Sessione task non valida');
    const updated: OfficeTask = { ...this.tasks[index], sessionId: sessionId.trim(), updatedAt: this.now() };
    this.tasks[index] = updated;
    await this.persistTask(updated);
    return structuredClone(updated);
  }

  async setTaskNotePath(id: string, notePath: string): Promise<OfficeTask> {
    const index = this.tasks.findIndex((item) => item.id === id);
    if (index < 0) throw new OfficeStoreError('office_task_not_found', 'Task non trovato', 404);
    const updated: OfficeTask = { ...this.tasks[index], notePath, updatedAt: this.now() };
    this.tasks[index] = updated;
    await this.persistTask(updated);
    return structuredClone(updated);
  }

  async updateSubtask(taskId: string, subtaskId: string, status: OfficeSubtaskStatus): Promise<OfficeTask> {
    if (status !== 'pending' && status !== 'in_progress' && status !== 'completed') throw new OfficeStoreError('invalid_office_task', 'Stato subtask non valido');
    const index = this.tasks.findIndex((item) => item.id === taskId);
    if (index < 0) throw new OfficeStoreError('office_task_not_found', 'Task non trovato', 404);
    const task = this.tasks[index];
    if (!task.subtasks?.some(item => item.id === subtaskId)) throw new OfficeStoreError('office_subtask_not_found', 'Subtask non trovato', 404);
    const updated: OfficeTask = {
      ...task,
      subtasks: task.subtasks.map(item => item.id === subtaskId ? { ...item, status } : item),
      updatedAt: this.now(),
    };
    this.tasks[index] = updated;
    await this.persistTask(updated);
    return structuredClone(updated);
  }

  async setTaskArchived(id: string, archived: boolean): Promise<OfficeTask> {
    const index = this.tasks.findIndex((item) => item.id === id);
    if (index < 0) throw new OfficeStoreError('office_task_not_found', 'Task non trovato', 404);
    const task = this.tasks[index];
    const terminal: OfficeTaskStatus[] = ['completed', 'failed', 'timeout', 'interrupted', 'cancelled', 'rejected', 'closed'];
    if (!terminal.includes(task.status)) throw new OfficeStoreError('office_task_not_archivable', 'Solo i task conclusi possono essere archiviati', 409);
    const updated: OfficeTask = { ...task, archived, archivedAt: archived ? this.now() : undefined, updatedAt: this.now() };
    this.tasks[index] = updated;
    await this.persistTask(updated);
    return structuredClone(updated);
  }

  async deleteTask(id: string): Promise<OfficeTask> {
    const index = this.tasks.findIndex((item) => item.id === id);
    if (index < 0) throw new OfficeStoreError('office_task_not_found', 'Task non trovato', 404);
    const task = this.tasks[index];
    const deletable: OfficeTaskStatus[] = ['queued', 'revision_requested', 'completed', 'failed', 'timeout', 'interrupted', 'cancelled', 'rejected', 'closed'];
    if (!deletable.includes(task.status)) {
      throw new OfficeStoreError('office_task_not_deletable', 'Il task è in esecuzione o in attesa di approvazione', 409);
    }
    this.tasks.splice(index, 1);
    await fs.unlink(path.join(this.tasksDir, `${task.id}.json`)).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error;
    });
    return structuredClone(task);
  }

  async startTask(id: string): Promise<OfficeTask> {
    const index = this.tasks.findIndex((item) => item.id === id);
    if (index < 0) throw new OfficeStoreError('office_task_not_found', 'Task non trovato', 404);
    const task = this.tasks[index];
    if (task.status === 'running')
      throw new OfficeStoreError('office_task_busy', 'Task già in esecuzione', 409);
    if (task.status === 'completed' || task.status === 'cancelled' || task.status === 'rejected' || task.status === 'closed' || task.status === 'revision_requested' || task.status === 'waiting_approval')
      throw new OfficeStoreError('office_task_closed', 'Task già concluso o in attesa di approvazione', 409);
    if (task.attempts >= task.maxAttempts)
      throw new OfficeStoreError('office_task_attempts_exhausted', 'Tentativi massimi esauriti', 409);
    const pendingDependency = (task.dependsOn ?? []).find(id => this.tasks.find(item => item.id === id)?.status !== 'completed');
    if (pendingDependency) throw new OfficeStoreError('office_task_dependencies_pending', 'Un task da cui dipende non è completato', 409);
    const now = this.now();
    const updated: OfficeTask = {
      ...task,
      status: 'running',
      attempts: task.attempts + 1,
      startedAt: now,
      updatedAt: now,
      finishedAt: undefined,
      error: undefined,
      output: undefined,
      artifacts: [],
    };
    this.tasks[index] = updated;
    await this.persistTask(updated);
    return structuredClone(updated);
  }

  async finishTask(
    id: string,
    patch: {
      status: OfficeTaskStatus;
      output?: string;
      error?: string;
      sessionId?: string;
      artifacts?: OfficeTask['artifacts'];
      approval?: OfficeTask['approval'];
    }
  ): Promise<OfficeTask> {
    const index = this.tasks.findIndex((item) => item.id === id);
    if (index < 0) throw new OfficeStoreError('office_task_not_found', 'Task non trovato', 404);
    const now = this.now();
    const updated: OfficeTask = {
      ...this.tasks[index],
      ...patch,
      output:
        patch.output === undefined ? undefined : patch.output.slice(0, OFFICE_LIMITS.outputMax),
      status: nodeStatus(patch.status),
      updatedAt: now,
      finishedAt: now,
    };
    this.tasks[index] = updated;
    await this.persistTask(updated);
    return structuredClone(updated);
  }

  async approveTask(id: string, note?: string): Promise<OfficeTask> {
    const index = this.tasks.findIndex((item) => item.id === id);
    if (index < 0) throw new OfficeStoreError('office_task_not_found', 'Task non trovato', 404);
    const task = this.tasks[index];
    if (task.status !== 'waiting_approval') throw new OfficeStoreError('office_task_not_waiting_approval', 'Il task non è in attesa di approvazione', 409);
    const now = this.now();
    const updated: OfficeTask = {
      ...task,
      status: 'completed',
      approval: { status: 'approved', requestedAt: task.approval?.requestedAt ?? now, decidedAt: now, ...(note ? { note } : {}) },
      updatedAt: now,
      finishedAt: now,
    };
    this.tasks[index] = updated;
    await this.persistTask(updated);
    return structuredClone(updated);
  }

  async rejectTask(id: string, note?: string): Promise<OfficeTask> {
    const index = this.tasks.findIndex((item) => item.id === id);
    if (index < 0) throw new OfficeStoreError('office_task_not_found', 'Task non trovato', 404);
    const task = this.tasks[index];
    if (task.status !== 'waiting_approval') throw new OfficeStoreError('office_task_not_waiting_approval', 'Il task non è in attesa di approvazione', 409);
    const now = this.now();
    const updated: OfficeTask = {
      ...task,
      status: 'revision_requested',
      approval: { status: 'rejected', requestedAt: task.approval?.requestedAt ?? now, decidedAt: now, ...(note ? { note } : {}) },
      ...(note ? { revisionFeedback: note } : {}),
      updatedAt: now,
      finishedAt: now,
    };
    this.tasks[index] = updated;
    await this.persistTask(updated);
    return structuredClone(updated);
  }

  async createRevision(id: string, note?: string): Promise<OfficeTask> {
    const original = this.tasks.find((item) => item.id === id);
    if (!original) throw new OfficeStoreError('office_task_not_found', 'Task non trovato', 404);
    if (original.status !== 'revision_requested') throw new OfficeStoreError('office_task_not_revisionable', 'Il task non è in revisione', 409);
    const bot = this.bots.find((item) => item.id === original.botId);
    if (!bot) throw new OfficeStoreError('office_bot_not_found', 'Bot non trovato', 404);
    if (bot.status !== 'active') throw new OfficeStoreError('office_bot_paused', 'Il bot è in pausa', 409);
    const now = this.now();
    const revision: OfficeTask = {
      id: `task_${crypto.randomUUID()}`,
      botId: original.botId,
      ...(original.projectId ? { projectId: original.projectId } : {}),
      objective: original.objective,
      ...(original.acceptanceCriteria ? { acceptanceCriteria: original.acceptanceCriteria } : {}),
      status: 'queued',
      attempts: 0,
      maxAttempts: original.maxAttempts,
      approvalRequired: original.approvalRequired,
      artifacts: [],
      revisionOf: original.id,
      ...(note ? { revisionFeedback: note } : {}),
      createdAt: now,
      updatedAt: now,
    };
    this.tasks.unshift(revision);
    await this.persistTask(revision);
    return structuredClone(revision);
  }

  async closeTask(id: string, note?: string): Promise<OfficeTask> {
    const index = this.tasks.findIndex((item) => item.id === id);
    if (index < 0) throw new OfficeStoreError('office_task_not_found', 'Task non trovato', 404);
    const task = this.tasks[index];
    if (task.status !== 'waiting_approval') throw new OfficeStoreError('office_task_not_waiting_approval', 'Il task non è in attesa di approvazione', 409);
    const now = this.now();
    const updated: OfficeTask = {
      ...task,
      status: 'closed',
      approval: { status: 'closed', requestedAt: task.approval?.requestedAt ?? now, decidedAt: now, ...(note ? { note } : {}) },
      updatedAt: now,
      finishedAt: now,
    };
    this.tasks[index] = updated;
    await this.persistTask(updated);
    return structuredClone(updated);
  }

  snapshot(): OfficeSnapshot {
    const tasks = this.listTasks();
    const done = tasks.filter((task) => task.status === 'completed').length;
    const failed = tasks.filter(
      (task) =>
        task.status === 'failed' || task.status === 'timeout' || task.status === 'interrupted' || task.status === 'rejected'
    ).length;
    const requests = new Map<string, OfficeSnapshot['requests'][number]>();
    for (const task of tasks) {
      if (!task.requestId) continue;
      const item = requests.get(task.requestId) ?? { requestId: task.requestId, ...(task.projectId ? { projectId: task.projectId } : {}), total: 0, completed: 0, running: 0, waitingApproval: 0, failed: 0 };
      item.total += 1;
      if (task.status === 'completed') item.completed += 1;
      else if (task.status === 'running' || task.status === 'queued') item.running += 1;
      else if (task.status === 'waiting_approval') item.waitingApproval += 1;
      else if (task.status === 'failed' || task.status === 'timeout' || task.status === 'interrupted' || task.status === 'rejected') item.failed += 1;
      requests.set(task.requestId, item);
    }
    return {
      bots: this.listBots(),
      tasks,
      requests: [...requests.values()],
      ...(this.pmSessionId ? { pmSessionId: this.pmSessionId } : {}),
      pmProjectSessions: this.listPmProjectSessions(),
      pmControlSessions: this.listPmControlSessions(),
      questions: this.listPendingQuestions(),
      directSessions: this.listDirectSessions(),
      summary: {
        totalBots: this.bots.length,
        activeBots: this.bots.filter((bot) => bot.status === 'active').length,
        runningTasks: tasks.filter((task) => task.status === 'running').length,
        queuedTasks: tasks.filter((task) => task.status === 'queued').length,
        completedTasks: done,
        failedTasks: failed,
        waitingApprovalTasks: tasks.filter((task) => task.status === 'waiting_approval').length,
      },
    };
  }
}

function sameStringSet(left: string[], right: string[]): boolean {
  if (left.length !== right.length) return false;
  const values = new Set(left);
  return right.every(value => values.has(value));
}

function inputRefsOverlap(left: string[], right: string[]): boolean {
  if (left.length === 0 && right.length === 0) return true;
  return left.some(value => right.includes(value));
}

function nodeStatus(value: unknown): OfficeTaskStatus {
  if (typeof value !== 'string' || !OFFICE_TASK_STATUSES.includes(value as never))
    throw new OfficeStoreError('invalid_office_task', 'Stato task non valido');
  return value as OfficeTaskStatus;
}
