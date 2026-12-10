import dns from 'node:dns/promises';
import net from 'node:net';
import { JSDOM } from 'jsdom';

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_TOTAL_BYTES = 10 * 1024 * 1024;
const MAX_IMAGES = 8;
const MAX_REDIRECTS = 3;
const FETCH_TIMEOUT_MS = 8_000;
const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);

export interface RemoteImage {
  buffer: Buffer;
  mime: string;
}

function isPrivateIp(address: string): boolean {
  if (net.isIPv4(address)) {
    const parts = address.split('.').map(Number);
    const [first, second, third] = parts;
    return first === 10 ||
      first === 127 ||
      (first === 169 && second === 254) ||
      (first === 172 && second !== undefined && second >= 16 && second <= 31) ||
      (first === 192 && second === 168) ||
      first === 0 ||
      (first === 100 && second !== undefined && second >= 64 && second <= 127) ||
      (first === 198 && (second === 18 || second === 19)) ||
      (first === 198 && second === 51 && third === 100) ||
      (first === 203 && second === 0 && third === 113);
  }
  if (net.isIPv6(address)) {
    const normalized = address.toLowerCase();
    return normalized === '::1' || normalized === '::' || normalized.startsWith('fc') || normalized.startsWith('fd') ||
      normalized.startsWith('fe80:') || normalized.startsWith('::ffff:127.') || normalized.startsWith('::ffff:10.') ||
      normalized.startsWith('::ffff:192.168.');
  }
  return true;
}

async function assertPublicUrl(raw: string): Promise<URL> {
  let url: URL;
  try { url = new URL(raw); } catch { throw new Error('invalid_image_url'); }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('invalid_image_url');
  if (url.username || url.password) throw new Error('invalid_image_url');
  if (!url.hostname || url.hostname === 'localhost' || url.hostname.endsWith('.localhost')) throw new Error('private_image_url');
  const addresses = await dns.lookup(url.hostname, { all: true }).catch(() => []);
  if (addresses.length === 0 || addresses.some(item => isPrivateIp(item.address))) throw new Error('private_image_url');
  return url;
}

function imageMimeFromMagic(buffer: Buffer): string | undefined {
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.subarray(0, 6).toString() === 'GIF87a' || buffer.subarray(0, 6).toString() === 'GIF89a') return 'image/gif';
  if (buffer.subarray(0, 4).toString() === 'RIFF' && buffer.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  return undefined;
}

function imageMime(value: string | null, buffer: Buffer): string | undefined {
  const declared = value?.split(';')[0]?.trim().toLowerCase();
  if (declared && IMAGE_TYPES.has(declared)) return declared;
  return imageMimeFromMagic(buffer);
}

async function readLimited(response: Response, maxBytes: number): Promise<Buffer | undefined> {
  const declared = Number(response.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) return undefined;
  if (!response.body) return undefined;
  const reader = response.body.getReader();
  const chunks: Buffer[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      return undefined;
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}

/** Scarica un'immagine remota solo da URL pubblici HTTP(S), con limiti stretti. */
export async function fetchRemoteImage(raw: string): Promise<RemoteImage | undefined> {
  let current: URL;
  try { current = await assertPublicUrl(raw); } catch { return undefined; }
  for (let redirect = 0; redirect <= MAX_REDIRECTS; redirect++) {
    let response: Response;
    try {
      response = await fetch(current, {
        redirect: 'manual',
        headers: { Accept: 'image/*', 'User-Agent': 'Memora-PDF/1.0' },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
    } catch { return undefined; }
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) return undefined;
      try { current = await assertPublicUrl(new URL(location, current).href); } catch { return undefined; }
      continue;
    }
    if (!response.ok) return undefined;
    const buffer = await readLimited(response, MAX_IMAGE_BYTES).catch(() => undefined);
    if (!buffer || buffer.length === 0) return undefined;
    const mime = imageMime(response.headers.get('content-type'), buffer);
    if (!mime) return undefined;
    return { buffer, mime };
  }
  return undefined;
}

/**
 * Sostituisce le immagini HTTP(S) dell'HTML con data URI prima di passare il
 * documento a Chromium. Il browser non deve fare rete: l'intercettazione
 * continua a bloccare ogni richiesta.
 */
export async function inlineHtmlImages(input: string): Promise<string> {
  let dom: JSDOM;
  try { dom = new JSDOM(input); } catch { return input; }
  const images = [...dom.window.document.querySelectorAll('img')];
  let changed = false;
  let attempted = 0;
  let totalBytes = 0;
  for (const image of images) {
    const src = image.getAttribute('src') ?? image.getAttribute('data-src');
    if (!src || src.startsWith('data:') || !/^https?:\/\//i.test(src)) continue;
    if (attempted >= MAX_IMAGES || totalBytes >= MAX_TOTAL_BYTES) break;
    attempted++;
    const remote = await fetchRemoteImage(src);
    if (!remote || totalBytes + remote.buffer.length > MAX_TOTAL_BYTES) {
      image.setAttribute('alt', image.getAttribute('alt') || 'Immagine non disponibile');
      image.removeAttribute('src');
      image.removeAttribute('srcset');
      image.setAttribute('data-memora-image', 'unavailable');
      changed = true;
      continue;
    }
    image.setAttribute('src', `data:${remote.mime};base64,${remote.buffer.toString('base64')}`);
    image.removeAttribute('srcset');
    image.setAttribute('data-memora-image', 'embedded');
    totalBytes += remote.buffer.length;
    changed = true;
  }
  return changed ? dom.serialize() : input;
}
