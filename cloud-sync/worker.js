/**
 * Duet Personas — Optional Personal Cloud Sync Worker (Cloudflare Workers + KV)
 * Syncs only your persona customization metadata (names, avatars, colors, pins).
 * Never touches Claude credentials, cookies, or chat contents!
 *
 * Endpoints:
 *   GET  /health    -> { ok: true, service: "duet-personas-sync" }
 *   GET  /personas  -> returns stored JSON payload
 *   PUT  /personas  -> merges & stores JSON payload (LWW by updatedAt)
 */

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type'
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS }
  });
}

function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function mergePayloads(existing, incoming) {
  const base = existing && typeof existing === 'object' ? { ...existing, personas: { ...(existing.personas || {}) } } : { version: 1, personas: {}, updatedAt: 0 };
  if (!incoming || typeof incoming !== 'object') return base;

  for (const [id, entry] of Object.entries(incoming.personas || {})) {
    if (!entry || typeof entry !== 'object') continue;
    const prev = base.personas[id];
    if (!prev || Number(entry.updatedAt || 0) >= Number(prev.updatedAt || 0)) {
      base.personas[id] = entry;
    }
  }

  if (Number(incoming.updatedAt || 0) >= Number(base.updatedAt || 0)) {
    if (incoming.theme) base.theme = incoming.theme;
    if (typeof incoming.tintMessages === 'boolean') base.tintMessages = incoming.tintMessages;
    if (typeof incoming.ambientTimeTint === 'boolean') base.ambientTimeTint = incoming.ambientTimeTint;
    base.updatedAt = Number(incoming.updatedAt || Date.now());
  }

  return base;
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    if (url.pathname === '/health') {
      return json({ ok: true, service: 'duet-personas-sync' });
    }

    // Require Bearer token matching wrangler secret SYNC_TOKEN
    const expected = env.SYNC_TOKEN || '';
    const authHeader = request.headers.get('Authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!expected || !timingSafeEqual(token, expected)) {
      return json({ error: 'Unauthorized' }, 401);
    }

    if (url.pathname !== '/personas') {
      return json({ error: 'Not found' }, 404);
    }

    const kvKey = 'personas_v1';

    if (request.method === 'GET') {
      const raw = await env.PERSONAS_KV.get(kvKey);
      const data = raw ? JSON.parse(raw) : { version: 1, personas: {}, updatedAt: 0 };
      return json(data);
    }

    if (request.method === 'PUT') {
      let incoming;
      try {
        incoming = await request.json();
      } catch (_) {
        return json({ error: 'Invalid JSON body' }, 400);
      }
      const existingRaw = await env.PERSONAS_KV.get(kvKey);
      const existing = existingRaw ? JSON.parse(existingRaw) : null;
      const merged = mergePayloads(existing, incoming);
      await env.PERSONAS_KV.put(kvKey, JSON.stringify(merged));
      return json({ ok: true, updatedAt: merged.updatedAt, count: Object.keys(merged.personas).length });
    }

    return json({ error: 'Method not allowed' }, 405);
  }
};
