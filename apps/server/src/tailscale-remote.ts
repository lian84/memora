import { execFile } from 'node:child_process';
import { userInfo } from 'node:os';
import { promisify } from 'node:util';
import type { TailscaleActivationResult, TailscaleRemoteStatus } from '@memora/shared';

const execFileAsync = promisify(execFile);

export type TailscaleRunner = (bin: string, args: string[]) => Promise<{ stdout: string; stderr?: string }>;

function missingCommand(error: unknown): boolean {
  return !!error && typeof error === 'object' && 'code' in error && (error as { code?: unknown }).code === 'ENOENT';
}

function parseJson<T>(value: string): T | undefined {
  try { return JSON.parse(value) as T; } catch { return undefined; }
}

function stripTrailingDot(value: string | undefined): string | undefined {
  return value ? value.replace(/\.$/, '') : undefined;
}

interface TailscaleStatusJson {
  BackendState?: string;
  CurrentTailnet?: { MagicDNSEnabled?: boolean };
  Self?: { DNSName?: string; Online?: boolean; Capabilities?: string[] };
}

interface ServeStatusJson {
  Web?: Record<string, { Handlers?: Record<string, { Proxy?: string }> }>;
}

export class TailscaleRemoteService {
  private readonly runner: TailscaleRunner;

  constructor(private readonly options: { bin: string; port: number; runner?: TailscaleRunner }) {
    this.runner = options.runner ?? (async (bin, args) => {
      const result = await execFileAsync(bin, args, { timeout: 15_000, maxBuffer: 1_000_000 });
      return { stdout: result.stdout, stderr: result.stderr };
    });
  }

  private command(): string {
    return `${this.options.bin} serve --bg --yes ${this.options.port}`;
  }

  private serviceUser(): string | undefined {
    try { return userInfo().username; } catch { return undefined; }
  }

  private emptyStatus(error?: string): TailscaleRemoteStatus {
    return {
      installed: false,
      magicDnsEnabled: false,
      httpsAvailable: false,
      serve: { enabled: false },
      port: this.options.port,
      command: this.command(),
      ...(this.serviceUser() ? { serviceUser: this.serviceUser() } : {}),
      ...(error ? { error } : {}),
    };
  }

  async status(): Promise<TailscaleRemoteStatus> {
    let version: string | undefined;
    try {
      const result = await this.runner(this.options.bin, ['version', '--json']);
      version = (parseJson<{ majorMinorPatch?: string; short?: string }>(result.stdout)?.majorMinorPatch
        ?? parseJson<{ majorMinorPatch?: string; short?: string }>(result.stdout)?.short);
    } catch (error) {
      if (missingCommand(error)) return this.emptyStatus('Tailscale non è installato o non è nel PATH.');
      return this.emptyStatus(error instanceof Error ? error.message : String(error));
    }

    let tailscaleStatus: TailscaleStatusJson | undefined;
    let serveStatus: ServeStatusJson | undefined;
    let error: string | undefined;
    try {
      tailscaleStatus = parseJson<TailscaleStatusJson>((await this.runner(this.options.bin, ['status', '--json'])).stdout);
    } catch (err) {
      error = err instanceof Error ? err.message : String(err);
    }
    try {
      serveStatus = parseJson<ServeStatusJson>((await this.runner(this.options.bin, ['serve', 'status', '--json'])).stdout) ?? {};
    } catch (err) {
      error ??= err instanceof Error ? err.message : String(err);
    }

    const target = `http://127.0.0.1:${this.options.port}`;
    let serve: TailscaleRemoteStatus['serve'] = { enabled: false };
    for (const [hostPort, config] of Object.entries(serveStatus?.Web ?? {})) {
      const proxy = Object.values(config.Handlers ?? {}).find(handler => handler.Proxy === target)?.Proxy;
      if (!proxy) continue;
      const urlHost = hostPort.endsWith(':443') ? hostPort.slice(0, -4) : hostPort;
      serve = { enabled: true, url: `https://${urlHost}`, target: proxy };
      break;
    }

    const capabilities = tailscaleStatus?.Self?.Capabilities ?? [];
    const dnsName = stripTrailingDot(tailscaleStatus?.Self?.DNSName);
    return {
      installed: true,
      ...(version ? { version } : {}),
      ...(tailscaleStatus?.BackendState ? { backendState: tailscaleStatus.BackendState } : {}),
      ...(dnsName ? { dnsName } : {}),
      magicDnsEnabled: tailscaleStatus?.CurrentTailnet?.MagicDNSEnabled === true,
      httpsAvailable: capabilities.includes('https'),
      serve,
      port: this.options.port,
      command: this.command(),
      ...(this.serviceUser() ? { serviceUser: this.serviceUser() } : {}),
      ...(error ? { error } : {}),
    };
  }

  async enable(): Promise<TailscaleActivationResult> {
    const before = await this.status();
    if (!before.installed) return { ok: false, status: before, message: before.error };
    try {
      await this.runner(this.options.bin, ['serve', '--bg', '--yes', String(this.options.port)]);
      const status = await this.status();
      return { ok: status.serve.enabled, status, ...(status.serve.enabled ? {} : { message: status.error ?? 'Tailscale Serve non risulta attivo dopo il comando.' }) };
    } catch (error) {
      const status = await this.status();
      return { ok: false, status, message: error instanceof Error ? error.message : String(error) };
    }
  }
}
