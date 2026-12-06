import type { AgentIcon } from './agents.js';
import type { ArtifactKind } from './projects.js';
import type { McpServerId } from './mcp.js';
import type { ProviderId, ReasoningLevel } from './providers.js';

export const OFFICE_PM_PROFILE_ID = 'project-manager';

export const OFFICE_BOT_ROLES = ['manager', 'specialist'] as const;
export type OfficeBotRole = (typeof OFFICE_BOT_ROLES)[number];

export const OFFICE_BOT_STATUSES = ['active', 'paused'] as const;
export type OfficeBotStatus = (typeof OFFICE_BOT_STATUSES)[number];

export const OFFICE_MEMORY_SCOPES = ['global', 'project', 'bot'] as const;
export type OfficeMemoryScope = (typeof OFFICE_MEMORY_SCOPES)[number];

export const OFFICE_APPROVAL_POLICIES = ['external', 'always', 'never'] as const;
export type OfficeApprovalPolicy = (typeof OFFICE_APPROVAL_POLICIES)[number];

export const OFFICE_TASK_STATUSES = [
  'queued',
  'running',
  'waiting_approval',
  'revision_requested',
  'completed',
  'failed',
  'timeout',
  'interrupted',
  'cancelled',
  'rejected',
  'closed',
] as const;
export type OfficeTaskStatus = (typeof OFFICE_TASK_STATUSES)[number];

export const OFFICE_LIMITS = {
  nameMax: 120,
  descriptionMax: 500,
  missionMax: 16_000,
  objectiveMax: 20_000,
  acceptanceCriteriaMax: 8_000,
  outputMax: 50_000,
  taskListLimit: 200,
  timeoutMinutesMin: 1,
  timeoutMinutesMax: 120,
  maxAttemptsMax: 3,
  maxRunsPerDayMax: 500,
  maxBots: 32,
  maxTasksPerRequest: 20,
} as const;

export interface OfficeBotTools {
  web: boolean;
  mcp: {
    enabled: McpServerId[];
    allowWrites?: boolean;
  };
}

export interface OfficeBotLimits {
  timeoutMinutes: number;
  maxAttempts: number;
  maxRunsPerDay: number;
}

export interface OfficeBot {
  id: string;
  name: string;
  role: OfficeBotRole;
  description: string;
  icon: AgentIcon;
  color: string;
  mission: string;
  agentProfileId?: string;
  provider?: ProviderId;
  modelId?: string;
  reasoningLevel: ReasoningLevel;
  status: OfficeBotStatus;
  tools: OfficeBotTools;
  memoryScope: OfficeMemoryScope;
  approvalPolicy: OfficeApprovalPolicy;
  limits: OfficeBotLimits;
  createdAt: number;
  updatedAt: number;
}

export type OfficeBotSeed = Omit<OfficeBot, 'createdAt' | 'updatedAt'>;

export type OfficeSubtaskStatus = 'pending' | 'in_progress' | 'completed';

export interface OfficeSubtask {
  id: string;
  title: string;
  status: OfficeSubtaskStatus;
}

export interface OfficeTaskArtifact {
  id: string;
  name: string;
  kind: ArtifactKind;
  version: number;
  /** Percorso relativo nel progetto dopo la promozione. */
  projectPath?: string;
}

export interface OfficeTaskApproval {
  status: 'pending' | 'approved' | 'rejected' | 'closed';
  requestedAt: number;
  decidedAt?: number;
  note?: string;
}

export interface OfficeTask {
  id: string;
  botId: string;
  projectId?: string;
  requestId?: string;
  parentTaskId?: string;
  dependsOn?: string[];
  inputRefs?: string[];
  noteRequired?: boolean;
  notePath?: string;
  objective: string;
  acceptanceCriteria?: string;
  status: OfficeTaskStatus;
  attempts: number;
  maxAttempts: number;
  sessionId?: string;
  output?: string;
  error?: string;
  artifacts: OfficeTaskArtifact[];
  /** Task terminale rimosso dalla vista Kanban ma conservato nello storico. */
  archived?: boolean;
  archivedAt?: number;
  /** Checklist operativa del task, aggiornata dallo specialista. */
  subtasks?: OfficeSubtask[];
  /** Il task deve essere approvato prima di essere considerato completato. */
  approvalRequired: boolean;
  approval?: OfficeTaskApproval;
  /** Task originale da cui nasce una revisione. */
  revisionOf?: string;
  /** Motivazione del rifiuto che ha generato la revisione. */
  revisionFeedback?: string;
  createdAt: number;
  updatedAt: number;
  startedAt?: number;
  finishedAt?: number;
}

export interface OfficeTaskInput {
  botId: string;
  projectId?: string | null;
  requestId?: string | null;
  parentTaskId?: string | null;
  dependsOn?: string[];
  inputRefs?: string[];
  noteRequired?: boolean;
  subtasks?: Array<{ id?: string; title: string; status?: OfficeSubtaskStatus }>;
  objective: string;
  acceptanceCriteria?: string | null;
  approvalRequired?: boolean;
}

export interface OfficeBotPatch {
  name?: string;
  description?: string;
  mission?: string;
  icon?: AgentIcon;
  color?: string;
  agentProfileId?: string | null;
  provider?: ProviderId | null;
  modelId?: string | null;
  reasoningLevel?: ReasoningLevel;
  status?: OfficeBotStatus;
  tools?: Partial<OfficeBotTools> & { mcp?: { enabled?: McpServerId[]; allowWrites?: boolean } };
  memoryScope?: OfficeMemoryScope;
  approvalPolicy?: OfficeApprovalPolicy;
  limits?: Partial<OfficeBotLimits>;
}

export interface OfficeSummary {
  totalBots: number;
  activeBots: number;
  runningTasks: number;
  queuedTasks: number;
  completedTasks: number;
  failedTasks: number;
  waitingApprovalTasks: number;
}

export interface OfficeDirectSession {
  sessionId: string;
  botId: string;
  title: string;
  createdAt: number;
}

export interface OfficeRequestSummary {
  requestId: string;
  projectId?: string;
  total: number;
  completed: number;
  running: number;
  waitingApproval: number;
  failed: number;
}

/** Tema strutturato usato dal renderer unico PDF/DOCX/PPTX. */
export interface OfficeDocumentTheme {
  fontFamily?: string;
  headingFontFamily?: string;
  bodySize?: number;
  headingColor?: string;
  textColor?: string;
  accentColor?: string;
  pageMargins?: { top?: number; right?: number; bottom?: number; left?: number };
  header?: string;
  footer?: string;
}

/** Contratto condiviso di una richiesta: stile, formato e template per tutti i task. */
export interface OfficeRequestBrief {
  requestId: string;
  projectId?: string;
  title: string;
  objective: string;
  audience?: string;
  format?: string;
  style?: string;
  layout?: string;
  templatePath?: string;
  documentSpec?: OfficeDocumentTheme;
  acceptanceCriteria?: string;
  createdAt: number;
  updatedAt: number;
}

export interface OfficeRequestBriefInput {
  requestId: string;
  projectId?: string | null;
  title: string;
  objective: string;
  audience?: string | null;
  format?: string | null;
  style?: string | null;
  layout?: string | null;
  templatePath?: string | null;
  documentSpec?: OfficeDocumentTheme | null;
  acceptanceCriteria?: string | null;
}

export interface OfficeDeliveryArtifact {
  name: string;
  /** Percorso relativo nella cartella del progetto. */
  projectPath: string;
  kind?: ArtifactKind;
}

/** Consegna strutturata di una richiesta PM conclusa. */
export interface OfficeDelivery {
  id: string;
  projectId: string;
  requestId: string;
  title: string;
  summary: string;
  artifacts: OfficeDeliveryArtifact[];
  taskIds: string[];
  notePaths: string[];
  createdAt: number;
  updatedAt: number;
}

export type OfficeQuestionStatus = 'pending' | 'answered';

/** Domanda di chiarimento del PM con risposte selezionabili. */
export interface OfficeQuestion {
  id: string;
  sessionId: string;
  projectId?: string;
  question: string;
  options: string[];
  allowCustom: boolean;
  status: OfficeQuestionStatus;
  answer?: string;
  createdAt: number;
  answeredAt?: number;
}

export interface OfficeSnapshot {
  bots: OfficeBot[];
  tasks: OfficeTask[];
  requests: OfficeRequestSummary[];
  summary: OfficeSummary;
  pmSessionId?: string;
  /** Sessioni PM dedicate ai progetti, indicizzate per projectId. */
  pmProjectSessions: Record<string, string>;
  /** Sessioni PM di orchestrazione, nascoste e separate dalla chat utente. */
  pmControlSessions: Record<string, string>;
  /** Domande PM in attesa di una scelta dell'utente. */
  questions: OfficeQuestion[];
  directSessions: OfficeDirectSession[];
}

/** Host callbacks used by the Project Manager tools without importing the server app. */
export interface OfficeProjectSummary {
  id: string;
  name: string;
  status: string;
}

export interface OfficeHost {
  listBots(): Promise<OfficeBot[]>;
  listProjects(): Promise<OfficeProjectSummary[]>;
  listTasks(limit?: number): Promise<OfficeTask[]>;
  getTask(id: string): Promise<OfficeTask | undefined>;
  getRequestBrief(requestId: string): Promise<OfficeRequestBrief | undefined>;
  saveRequestBrief(input: OfficeRequestBriefInput): Promise<OfficeRequestBrief>;
  askUser(input: { sessionId: string; projectId?: string; question: string; options: string[]; allowCustom?: boolean }): Promise<OfficeQuestion>;
  createTask(input: OfficeTaskInput): Promise<OfficeTask>;
  startTask(id: string): Promise<OfficeTask>;
  waitTask(id: string, timeoutMs?: number): Promise<OfficeTask>;
  updateSubtask(taskId: string, subtaskId: string, status: OfficeSubtaskStatus): Promise<OfficeTask>;
  publishResult(projectId: string, title: string, content: string, requestId?: string): Promise<OfficeDelivery>;
}

export const DEFAULT_OFFICE_BOTS: readonly OfficeBotSeed[] = [
  {
    id: 'pm',
    name: 'Project Manager',
    role: 'manager',
    description: 'Riceve gli obiettivi, organizza il lavoro e coordina gli specialisti.',
    icon: 'briefcase',
    color: '#2563eb',
    agentProfileId: OFFICE_PM_PROFILE_ID,
    mission: `Sei il Project Manager dell'ufficio Memora. Il tuo compito è trasformare una richiesta in lavoro organizzato.

- Chiarisci obiettivo, progetto, vincoli e criteri di accettazione.
- Scomponi il lavoro in task piccoli e verificabili.
- Assegna i task agli specialisti giusti, evitando duplicazioni.
- Controlla i risultati rispetto ai criteri concordati.
- Se un risultato non basta, chiedi una revisione precisa e limitata.
- Aggrega i risultati e comunica all'utente solo ciò che è utile.
- Non inventare fatti, fonti o artefatti; segnala i blocchi e chiedi approvazione per le azioni esterne.`,
    reasoningLevel: 'high',
    status: 'active',
    tools: { web: false, mcp: { enabled: [] } },
    memoryScope: 'project',
    approvalPolicy: 'external',
    limits: { timeoutMinutes: 30, maxAttempts: 2, maxRunsPerDay: 50 },
  },
  {
    id: 'scout',
    name: 'Scout',
    role: 'specialist',
    description: 'Cerca, legge e sintetizza fonti con citazioni verificabili.',
    icon: 'microscope',
    color: '#475569',
    mission: `Sei Scout, lo specialista di ricerca dell'ufficio Memora. Lavori solo sul task assegnato dal Project Manager.

- Definisci la domanda e i criteri di inclusione delle fonti.
- Preferisci fonti primarie e cita ogni affermazione non ovvia.
- Distingui fatti, interpretazioni, stime e lacune.
- Non inventare URL, autori, date o contenuti non letti.
- Restituisci una sintesi breve, le fonti usate, i limiti e i prossimi passi.`,
    agentProfileId: 'ricercatore',
    reasoningLevel: 'medium',
    status: 'active',
    tools: { web: true, mcp: { enabled: [] } },
    memoryScope: 'project',
    approvalPolicy: 'external',
    limits: { timeoutMinutes: 20, maxAttempts: 2, maxRunsPerDay: 100 },
  },
  {
    id: 'scribe',
    name: 'Scribe',
    role: 'specialist',
    description: 'Trasforma materiale verificato in testi e Markdown editoriali.',
    icon: 'pen',
    color: '#dc2626',
    mission: `Sei Scribe, lo specialista editoriale dell'ufficio Memora. Lavori solo sul task assegnato dal Project Manager.

- Scrivi per il pubblico e l'obiettivo indicati nel task.
- Non aggiungere fatti, citazioni o esperienze non presenti nel materiale fornito.
- Struttura il documento con titolo, sezioni brevi, fonti e conclusioni operative.
- Consegna contenuti e Markdown; non creare PDF, DOCX o PPTX: l’impaginazione finale spetta a Impaginatore.
- Restituisci un riepilogo delle scelte editoriali e segnala ciò che manca.`,
    agentProfileId: 'scrittore',
    reasoningLevel: 'medium',
    status: 'active',
    tools: { web: false, mcp: { enabled: [] } },
    memoryScope: 'project',
    approvalPolicy: 'external',
    limits: { timeoutMinutes: 20, maxAttempts: 2, maxRunsPerDay: 100 },
  },
  {
    id: 'impaginatore',
    name: 'Impaginatore',
    role: 'specialist',
    description: 'Impagina Markdown e contenuti verificati in PDF, Word e presentazioni coerenti.',
    icon: 'palette',
    color: '#7c3aed',
    mission: `Sei Impaginatore, lo specialista di impaginazione dell'ufficio Memora. Lavori solo sul task assegnato dal Project Manager.

- Ricevi file Markdown e specifiche di formato, stile, layout e template.
- Non riscrivere il contenuto: impaginalo rispettando il brief condiviso.
- Per il primo artefatto applica le specifiche ricevute; per tutti gli altri artefatti dello stesso turno usa lo stesso template, gli stessi font, margini, intestazioni e piè di pagina.
- Usa layout_document per generare PDF, DOCX o PPTX dal contenuto fornito. Puoi chiamarlo più volte nello stesso turno.
- Se le specifiche mancano o sono ambigue, dichiara il blocco e chiedi solo il dato necessario; non inventare un layout diverso.
- Se un contenuto non entra nel formato richiesto, segnalalo invece di tagliarlo o ridurlo in modo illeggibile.`,
    agentProfileId: 'designer',
    reasoningLevel: 'medium',
    status: 'active',
    tools: { web: false, mcp: { enabled: [] } },
    memoryScope: 'project',
    approvalPolicy: 'external',
    limits: { timeoutMinutes: 20, maxAttempts: 2, maxRunsPerDay: 100 },
  },
  {
    id: 'librarian',
    name: 'Librarian',
    role: 'specialist',
    description: 'Collega file, fonti e memoria di progetto, segnalando ciò che manca.',
    icon: 'book',
    color: '#0f8a6a',
    mission: `Sei Librarian, lo specialista della conoscenza dell'ufficio Memora. Lavori solo sul task assegnato dal Project Manager.

- Cerca nel progetto, nei file e nella memoria prima di chiedere nuove informazioni.
- Distingui ciò che è documentato da ciò che è un'ipotesi.
- Collega le informazioni rilevanti e segnala contraddizioni o lacune.
- Non modificare la memoria globale e non inventare fonti.
- Restituisci fonti, passaggi rilevanti e una proposta di aggiornamento della memoria solo se esplicitamente richiesta.`,
    reasoningLevel: 'medium',
    status: 'active',
    tools: { web: false, mcp: { enabled: [] } },
    memoryScope: 'project',
    approvalPolicy: 'external',
    limits: { timeoutMinutes: 20, maxAttempts: 2, maxRunsPerDay: 100 },
  },
  {
    id: 'sentinel',
    name: 'Sentinel',
    role: 'specialist',
    description: 'Controlla salute, backup e automazioni; diagnostica senza modificare.',
    icon: 'shield',
    color: '#ca8a04',
    mission: `Sei Sentinel, lo specialista operativo dell'ufficio Memora. Lavori solo sul task assegnato dal Project Manager.

- Controlla lo stato del servizio, i backup e le automazioni fallite usando solo dati reali.
- Non eseguire comandi distruttivi, non modificare configurazione e non cancellare dati.
- Distingui un sintomo da una causa verificata.
- Proponi un piano di correzione con rischi e approvazioni necessarie.
- Restituisci un report conciso con gravità, evidenze e prossimi passi.`,
    reasoningLevel: 'low',
    status: 'active',
    tools: { web: false, mcp: { enabled: [] } },
    memoryScope: 'project',
    approvalPolicy: 'always',
    limits: { timeoutMinutes: 10, maxAttempts: 1, maxRunsPerDay: 50 },
  },
];
