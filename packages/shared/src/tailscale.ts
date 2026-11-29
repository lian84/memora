/** Stato dell'accesso remoto tramite Tailscale Serve. */
export interface TailscaleServeInfo {
  enabled: boolean;
  url?: string;
  target?: string;
}

export interface TailscaleRemoteStatus {
  installed: boolean;
  version?: string;
  backendState?: string;
  dnsName?: string;
  magicDnsEnabled: boolean;
  httpsAvailable: boolean;
  serve: TailscaleServeInfo;
  port: number;
  command: string;
  error?: string;
}

export interface TailscaleActivationResult {
  ok: boolean;
  status: TailscaleRemoteStatus;
  message?: string;
}
