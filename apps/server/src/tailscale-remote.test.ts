import { describe, expect, it, vi } from 'vitest';
import { TailscaleRemoteService, type TailscaleRunner } from './tailscale-remote.js';

const version = JSON.stringify({ majorMinorPatch: '1.2.3', short: '1.2.3' });
const status = JSON.stringify({
  BackendState: 'Running',
  CurrentTailnet: { MagicDNSEnabled: true },
  Self: { DNSName: 'memora.example.ts.net.', Capabilities: ['https'], Online: true },
});
const serve = JSON.stringify({
  Web: {
    'memora.example.ts.net:443': { Handlers: { '/': { Proxy: 'http://127.0.0.1:3000' } } },
  },
});

function runner(overrides: Partial<Record<string, string>> = {}): TailscaleRunner {
  return vi.fn(async (_bin, args) => {
    const key = args.join(' ');
    const value = overrides[key] ?? (key === 'version --json' ? version : key === 'status --json' ? status : key === 'serve status --json' ? serve : '');
    return { stdout: value };
  });
}

describe('TailscaleRemoteService', () => {
  it('legge stato, nodo e Serve senza esporre output grezzo', async () => {
    const service = new TailscaleRemoteService({ bin: 'tailscale', port: 3000, runner: runner() });
    const result = await service.status();
    expect(result).toMatchObject({
      installed: true,
      version: '1.2.3',
      backendState: 'Running',
      dnsName: 'memora.example.ts.net',
      magicDnsEnabled: true,
      httpsAvailable: true,
      serve: { enabled: true, url: 'https://memora.example.ts.net', target: 'http://127.0.0.1:3000' },
      port: 3000,
    });
  });

  it('attiva Serve con il comando non interattivo e verifica il risultato', async () => {
    let activated = false;
    const run: TailscaleRunner = vi.fn(async (_bin, args) => {
      const key = args.join(' ');
      if (key === 'serve --bg --yes 3000') { activated = true; return { stdout: '' }; }
      if (key === 'serve status --json') return { stdout: activated ? serve : '{}' };
      if (key === 'version --json') return { stdout: version };
      if (key === 'status --json') return { stdout: status };
      return { stdout: '' };
    });
    const service = new TailscaleRemoteService({ bin: 'tailscale', port: 3000, runner: run });
    const result = await service.enable();
    expect(result.ok).toBe(true);
    expect(result.status.serve).toMatchObject({ enabled: true, url: 'https://memora.example.ts.net' });
    expect(run).toHaveBeenCalledWith('tailscale', ['serve', '--bg', '--yes', '3000']);
  });

  it('segnala Tailscale non installato senza eseguire comandi di attivazione', async () => {
    const missing = Object.assign(new Error('not found'), { code: 'ENOENT' });
    const run: TailscaleRunner = vi.fn(async () => { throw missing; });
    const service = new TailscaleRemoteService({ bin: 'tailscale', port: 3000, runner: run });
    const result = await service.enable();
    expect(result.ok).toBe(false);
    expect(result.status.installed).toBe(false);
    expect(result.status.serve.enabled).toBe(false);
  });
});
