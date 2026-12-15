import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const extDir = path.join(rootDir, 'extension');

let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

function loadScriptInSandbox(relPath, sandbox) {
  const code = fs.readFileSync(path.join(extDir, relPath), 'utf8');
  vm.runInContext(code, sandbox, { filename: relPath });
}

console.log('Running Duet Personas test suite...\n');

await test('manifest.json is valid MV3 and all referenced files exist', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(extDir, 'manifest.json'), 'utf8'));
  assert.equal(manifest.manifest_version, 3);
  assert.ok(manifest.background && manifest.background.service_worker);
  assert.ok(fs.existsSync(path.join(extDir, manifest.background.service_worker)));
  assert.ok(fs.existsSync(path.join(extDir, manifest.action.default_popup)));

  for (const iconPath of Object.values(manifest.icons)) {
    const abs = path.join(extDir, iconPath);
    assert.ok(fs.existsSync(abs), `Missing icon ${iconPath}`);
    const header = fs.readFileSync(abs).subarray(0, 8);
    assert.deepEqual([...header], [137, 80, 78, 71, 13, 10, 26, 10], `Invalid PNG header for ${iconPath}`);
  }

  for (const cs of manifest.content_scripts) {
    for (const f of [...(cs.js || []), ...(cs.css || [])]) {
      assert.ok(fs.existsSync(path.join(extDir, f)), `Missing content script file ${f}`);
    }
  }
});

const sandbox = vm.createContext({
  window: {},
  globalThis: {},
  localStorage: {
    _map: new Map(),
    getItem(k) { return this._map.get(k) ?? null; },
    setItem(k, v) { this._map.set(k, String(v)); }
  },
  Date,
  Math,
  JSON,
  Object,
  Array,
  String,
  Number,
  Boolean,
  RegExp,
  Map,
  Set,
  Promise,
  URL
});
sandbox.window = sandbox;
sandbox.globalThis = sandbox;

loadScriptInSandbox('src/personas.js', sandbox);
loadScriptInSandbox('src/storage.js', sandbox);
loadScriptInSandbox('src/duet-bridge.js', sandbox);

const Engine = sandbox.DuetPersonasEngine;
const Storage = sandbox.DuetPersonasStorage;
const Bridge = sandbox.DuetPersonasBridge;

await test('persona engine uses Claude native 10-color palette and honors native channel icon colors', () => {
  assert.equal(Engine.PALETTES.length, 10);
  assert.equal(Engine.getPalette('clay').hex, '#D87756');

  const orch = Engine.inferDefaultPersona({ id: 'everything', rawName: 'Everything', isPrimary: true });
  assert.equal(orch.name, 'Orchestrator');
  assert.equal(orch.role, 'Primary Orchestrator');
  assert.equal(orch.style, 'dot');
  assert.equal(orch.color, 'clay');

  const koda = Engine.inferDefaultPersona({ id: 'chan_1', rawName: 'working-companion', nativeColor: 'rgb(43, 198, 165)' });
  assert.equal(koda.name, 'Koda');
  assert.equal(koda.role, 'Working Companion');
  assert.equal(koda.color, 'eucalyptus');

  const webby = Engine.inferDefaultPersona({ id: 'chan_2', rawName: 'acme-corp-website-manager' });
  assert.equal(webby.name, 'Webby');
  assert.equal(webby.color, 'lavender');

  const reel = Engine.inferDefaultPersona({ id: 'chan_3', rawName: 'videoeditor-creative-studio', nativeColor: 'rgb(228, 156, 6)' });
  assert.equal(reel.name, 'Reel');
  assert.equal(reel.color, 'amber');

  const videoGen = Engine.inferDefaultPersona({ id: 'chan_demo_video', rawName: 'video-gen', nativeColor: 'rgb(235, 201, 183)' });
  assert.equal(videoGen.name, 'Video Gen');
  assert.equal(videoGen.color, 'peach');

  // Determinism check
  const a1 = Engine.inferDefaultPersona({ id: 'chan_custom_xyz', rawName: 'design-ops' });
  const a2 = Engine.inferDefaultPersona({ id: 'chan_custom_xyz', rawName: 'design-ops' });
  assert.deepEqual(a1, a2);
});

await test('avatar renderer produces flat zero-gradient SVGs across all 13 bot shapes and escapes untrusted strings', () => {
  assert.equal(Engine.GROKBOT_SHAPES.length, 13);
  assert.equal(Engine.VISUAL_AVATAR_PRESETS.length, 15);
  assert.equal(Engine.normalizeShape('squircle'), 'square');

  for (const shape of Engine.GROKBOT_SHAPES) {
    const html = Engine.renderAvatarHtml({ name: 'Bot', style: 'grokbot', shape, color: 'amber' }, { size: 36 });
    assert.ok(html.includes('dp-avatar--grokbot'), `Expected grokbot class for ${shape}`);
    assert.ok(html.includes('dp-eye-group'), `Expected eyes for ${shape}`);
    assert.ok(!html.includes('Gradient'), `Must not use SVG gradients for ${shape}`);
  }

  const dotHtml = Engine.renderAvatarHtml({ name: 'Orchestrator', style: 'dot', variant: 'aura', color: 'clay' }, { size: 32 });
  assert.ok(dotHtml.includes('dp-avatar--dot'));
  assert.ok(dotHtml.includes('dp-dot-halo'));
  assert.ok(!dotHtml.includes('Gradient'), 'Must not use SVG gradients');

  const xssHtml = Engine.renderAvatarHtml({ name: '<script>alert(1)</script>', style: 'emblem', emblem: '<>', color: 'berry' });
  assert.ok(!xssHtml.includes('<script>'));
  assert.ok(xssHtml.includes('&lt;&gt;'));

  const badImgHtml = Engine.renderAvatarHtml({ name: 'Safe', style: 'image', imageUrl: 'javascript:alert(1)', color: 'sage' });
  assert.ok(!badImgHtml.includes('javascript:'), 'Must reject non-http(s) image URLs');
});

await test('storage LWW merge preserves newer entries per channel and strips bearer token from sync payload', () => {
  const local = Storage.normalizeState({
    theme: 'dark',
    updatedAt: 100,
    cloudSync: { enabled: true, endpoint: 'https://sync.example.workers.dev', token: 'super-secret' },
    personas: {
      chan_a: { name: 'LocalNewer', updatedAt: 300 },
      chan_b: { name: 'LocalOlder', updatedAt: 100 }
    }
  });
  const remote = {
    theme: 'light',
    updatedAt: 200,
    personas: {
      chan_a: { name: 'RemoteOlder', updatedAt: 150 },
      chan_b: { name: 'RemoteNewer', updatedAt: 250 },
      chan_c: { name: 'RemoteOnly', updatedAt: 220 }
    }
  };
  const merged = Storage.mergeRemotePersonas(local, remote);
  assert.equal(merged.personas.chan_a.name, 'LocalNewer');
  assert.equal(merged.personas.chan_b.name, 'RemoteNewer');
  assert.equal(merged.personas.chan_c.name, 'RemoteOnly');
  assert.equal(merged.theme, 'light');

  const payload = Storage.buildSyncPayload(merged);
  assert.equal('cloudSync' in payload, false);
  assert.equal(JSON.stringify(payload).includes('super-secret'), false);
});

await test('Cloudflare Worker handles health, auth rejection, PUT merge, and GET round-trip', async () => {
  const workerMod = await import(path.join(rootDir, 'cloud-sync', 'worker.js'));
  const kvStore = new Map();
  const env = {
    SYNC_TOKEN: 'test-token-123',
    PERSONAS_KV: {
      async get(k) { return kvStore.get(k) ?? null; },
      async put(k, v) { kvStore.set(k, v); }
    }
  };

  const healthRes = await workerMod.default.fetch(new Request('https://sync.local/health'), env);
  assert.equal(healthRes.status, 200);
  assert.equal((await healthRes.json()).ok, true);

  const unauthRes = await workerMod.default.fetch(new Request('https://sync.local/personas'), env);
  assert.equal(unauthRes.status, 401);

  const putRes = await workerMod.default.fetch(
    new Request('https://sync.local/personas', {
      method: 'PUT',
      headers: { Authorization: 'Bearer test-token-123', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        version: 1,
        updatedAt: 1000,
        personas: { chan_demo_video: { name: 'Cinema', color: 'blush', updatedAt: 1000 } }
      })
    }),
    env
  );
  assert.equal(putRes.status, 200);

  const getRes = await workerMod.default.fetch(
    new Request('https://sync.local/personas', {
      headers: { Authorization: 'Bearer test-token-123' }
    }),
    env
  );
  assert.equal(getRes.status, 200);
  const saved = await getRes.json();
  assert.equal(saved.personas.chan_demo_video.name, 'Cinema');
});

await test('DOM bridge handles /duet and /messages routes and filters out Tasks/Make pane links', () => {
  assert.equal(Bridge.isDuetRoute('/duet'), true);
  assert.equal(Bridge.isDuetRoute('/duet/chan_abc123'), true);
  assert.equal(Bridge.isDuetRoute('/messages'), true);
  assert.equal(Bridge.isDuetRoute('/messages/chan_abc123'), true);
  assert.equal(Bridge.isDuetRoute('/messages/get-the-app'), false);
  assert.equal(Bridge.isDuetRoute('/chats'), false);

  assert.equal(Bridge.extractChannelIdFromHref('/duet'), 'everything');
  assert.equal(Bridge.extractChannelIdFromHref('/messages'), 'everything');
  assert.equal(Bridge.extractChannelIdFromHref('/duet/chan_demo123'), 'chan_demo123');
  assert.equal(Bridge.extractChannelIdFromHref('/messages/chan_demo123'), 'chan_demo123');
  assert.equal(Bridge.extractChannelIdFromHref('/duet?pane=tasks&full=on'), null);
  assert.equal(Bridge.extractChannelIdFromHref('/duet?pane=pages&full=on'), null);
});

console.log(`\nAll ${passed} tests passed!`);
