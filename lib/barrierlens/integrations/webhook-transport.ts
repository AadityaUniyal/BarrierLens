import { lookup } from 'node:dns/promises';
import { request } from 'node:https';
import { isIP } from 'node:net';

function publicAddress(address: string): boolean {
  const kind = isIP(address);
  if (kind === 4) {
    const [a, b, c] = address.split('.').map(Number);
    return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
      (a === 192 && b === 0 && c === 0) || (a === 192 && b === 88 && c === 99) ||
      (a === 198 && (b === 18 || b === 19)) ||
      (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113));
  }
  if (kind === 6) {
    const lower = address.toLowerCase();
    if (lower.startsWith('::ffff:')) {
      const mapped = lower.slice(7);
      if (isIP(mapped) === 4) return publicAddress(mapped);
      const groups = mapped.split(':');
      if (groups.length === 2 && groups.every((group) => /^[0-9a-f]{1,4}$/.test(group))) {
        const high = Number.parseInt(groups[0], 16);
        const low = Number.parseInt(groups[1], 16);
        return publicAddress(`${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`);
      }
      return false;
    }
    const first = Number.parseInt(lower.split(':')[0], 16);
    const second = Number.parseInt(lower.split(':')[1] || '0', 16);
    return Number.isFinite(first) && first >= 0x2000 && first <= 0x3fff &&
      !(first === 0x2001 && (second === 0 || second === 0x0db8)) &&
      !lower.startsWith('2002:') && !lower.startsWith('3fff:');
  }
  return false;
}

export function parseWebhookUrl(raw: string): URL {
  if (raw.includes('\\') || /[\u0000-\u001f\u007f]/.test(raw)) throw new Error('Invalid webhook URL');
  const url = new URL(raw);
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !url.hostname || url.hash)
    throw new Error('Webhook URL must be a public HTTPS URL on port 443');
  return url;
}

export async function validateWebhookDestination(rawUrl: string) {
  const url = parseWebhookUrl(rawUrl);
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const addresses = isIP(host) ? [{ address: host, family: isIP(host) }] : await lookup(host, { all: true });
  if (!addresses.length || addresses.some((entry) => !publicAddress(entry.address)))
    throw new Error('Webhook target resolves to a private or reserved address');
  return { url, pinned: addresses[0] };
}

export async function postWebhook(rawUrl: string, body: string, headers: Record<string, string>): Promise<{ status: number; statusText: string; ok: boolean }> {
  const { url, pinned } = await validateWebhookDestination(rawUrl);
  return new Promise((resolve, reject) => {
    const req = request(url, {
      method: 'POST',
      headers: { ...headers, 'Content-Length': Buffer.byteLength(body) },
      timeout: 4500,
      lookup: (_hostname, _options, callback) => callback(null, pinned.address, pinned.family),
    }, (res) => {
      res.resume();
      resolve({ status: res.statusCode || 0, statusText: res.statusMessage || '', ok: (res.statusCode || 0) >= 200 && (res.statusCode || 0) < 300 });
    });
    req.on('timeout', () => req.destroy(new Error('Webhook request timed out')));
    req.on('error', reject);
    req.end(body);
  });
}
