import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { lookup } = vi.hoisted(() => ({ lookup: vi.fn() }));
vi.mock('node:dns/promises', () => ({ default: { lookup } }));

import { fetchRemoteImage, inlineHtmlImages } from './remote-images.js';

const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);

describe('remote PDF images', () => {
  beforeEach(() => {
    lookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('downloads a public image and exposes its MIME type', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(png, { status: 200, headers: { 'content-type': 'image/png' } })));
    await expect(fetchRemoteImage('https://example.com/a.png')).resolves.toMatchObject({ mime: 'image/png', buffer: png });
  });

  it('rejects private hosts and private redirects', async () => {
    lookup.mockResolvedValueOnce([{ address: '127.0.0.1', family: 4 }]);
    await expect(fetchRemoteImage('https://localhost.test/a.png')).resolves.toBeUndefined();

    lookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 302, headers: { location: 'https://private.test/a.png' } })));
    lookup.mockResolvedValueOnce([{ address: '10.0.0.2', family: 4 }]);
    await expect(fetchRemoteImage('https://example.com/a.png')).resolves.toBeUndefined();
  });

  it('inlines public images as data URIs and marks failed ones', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(new Response(png, { status: 200, headers: { 'content-type': 'image/png' } }))
      .mockResolvedValueOnce(new Response(null, { status: 404 })));
    const html = '<html><body><img src="https://example.com/a.png" alt="A"><img src="https://example.com/b.png" alt="B"></body></html>';
    const result = await inlineHtmlImages(html);
    expect(result).toContain('data:image/png;base64,');
    expect(result).toContain('data-memora-image="embedded"');
    expect(result).toContain('data-memora-image="unavailable"');
    expect(result).toContain('alt="A"');
  });
});
