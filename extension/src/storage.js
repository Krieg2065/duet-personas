/**
 * Duet Personas — Storage & Optional Cloud Sync Client
 * - Primary persistence: chrome.storage.sync (auto-synced across Chrome profiles)
 *   with transparent localStorage fallback for standalone sandbox testing.
 * - Optional Cloud Sync: connects to your self-hosted Cloudflare Worker endpoint
 *   (via background service worker to avoid CORS issues) with LWW timestamp merge.
 */
(function initDuetStorage(globalScope) {
  'use strict';

  const STORAGE_KEY = 'duetPersonasState_v1';

  const DEFAULT_STATE = {
    enabled: true,
    theme: 'auto', // 'auto' | 'dark' | 'light'
    showNativeSidebar: false,
    tintMessages: true,
    ambientTimeTint: true,
    sidebarCollapsed: false,
    personas: {}, // { [channelId]: { name, role, style, variant, shape, expression, color, emblem, imageUrl, pinned, hidden, updatedAt } }
    cloudSync: {
      enabled: false,
      endpoint: '',
      token: '',
      lastSyncedAt: 0,
      lastError: ''
    },
    updatedAt: 0
  };

  function hasChromeStorage() {
    return typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync;
  }

  function hasChromeRuntime() {
    return typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.sendMessage === 'function';
  }

  function cloneState(state) {
    return JSON.parse(JSON.stringify(state));
  }

  function normalizeState(raw) {
    const merged = {
      ...DEFAULT_STATE,
      ...(raw || {}),
      personas: { ...(raw && raw.personas ? raw.personas : {}) },
      cloudSync: {
        ...DEFAULT_STATE.cloudSync,
        ...(raw && raw.cloudSync ? raw.cloudSync : {})
      }
    };
    return merged;
  }

  /**
   * Last-write-wins merge per persona entry so multi-device edits never clobber each other.
   */
  function mergeRemotePersonas(localState, remotePayload) {
    const next = cloneState(normalizeState(localState));
    if (!remotePayload || typeof remotePayload !== 'object') return next;

    const remotePersonas = remotePayload.personas || {};
    for (const [channelId, remoteEntry] of Object.entries(remotePersonas)) {
      if (!remoteEntry || typeof remoteEntry !== 'object') continue;
      const localEntry = next.personas[channelId];
      const remoteTs = Number(remoteEntry.updatedAt || 0);
      const localTs = Number((localEntry && localEntry.updatedAt) || 0);
      if (!localEntry || remoteTs >= localTs) {
        next.personas[channelId] = { ...remoteEntry };
      }
    }

    // Merge non-secret UI preferences if remote is newer
    if (Number(remotePayload.updatedAt || 0) > Number(next.updatedAt || 0)) {
      if (remotePayload.theme) next.theme = remotePayload.theme;
      if (typeof remotePayload.tintMessages === 'boolean') next.tintMessages = remotePayload.tintMessages;
      if (typeof remotePayload.ambientTimeTint === 'boolean') next.ambientTimeTint = remotePayload.ambientTimeTint;
      next.updatedAt = Number(remotePayload.updatedAt);
    }

    return next;
  }

  function buildSyncPayload(state) {
    return {
      version: 1,
      theme: state.theme,
      tintMessages: state.tintMessages,
      ambientTimeTint: state.ambientTimeTint,
      personas: state.personas,
      updatedAt: state.updatedAt || Date.now()
    };
  }

  async function loadState() {
    if (hasChromeStorage()) {
      const [syncData, localData] = await Promise.all([
        new Promise((resolve) => chrome.storage.sync.get([STORAGE_KEY], (res) => resolve(res || {}))),
        new Promise((resolve) => chrome.storage.local.get([STORAGE_KEY + '_cloud'], (res) => resolve(res || {})))
      ]);
      const base = normalizeState(syncData[STORAGE_KEY]);
      // Keep cloud sync token in local storage (not Chrome sync) for extra security
      if (localData[STORAGE_KEY + '_cloud']) {
        base.cloudSync = { ...base.cloudSync, ...localData[STORAGE_KEY + '_cloud'] };
      }
      return base;
    }

    try {
      const raw = globalScope.localStorage && globalScope.localStorage.getItem(STORAGE_KEY);
      return normalizeState(raw ? JSON.parse(raw) : null);
    } catch (_) {
      return cloneState(DEFAULT_STATE);
    }
  }

  async function saveState(nextState) {
    const normalized = normalizeState(nextState);
    normalized.updatedAt = Date.now();

    if (hasChromeStorage()) {
      const syncCopy = cloneState(normalized);
      const cloudSecret = cloneState(normalized.cloudSync);
      // Do not upload bearer token into chrome.storage.sync; keep token in local storage
      syncCopy.cloudSync = {
        enabled: cloudSecret.enabled,
        endpoint: cloudSecret.endpoint,
        token: '',
        lastSyncedAt: cloudSecret.lastSyncedAt,
        lastError: ''
      };
      await Promise.all([
        new Promise((resolve) => chrome.storage.sync.set({ [STORAGE_KEY]: syncCopy }, resolve)),
        new Promise((resolve) => chrome.storage.local.set({ [STORAGE_KEY + '_cloud']: cloudSecret }, resolve))
      ]);
      return normalized;
    }

    try {
      if (globalScope.localStorage) {
        globalScope.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
      }
    } catch (_) {
      // Ignore quota errors in sandbox
    }
    return normalized;
  }

  async function requestCloudSync(action, cloudConfig, payload) {
    if (!cloudConfig || !cloudConfig.endpoint) {
      return { ok: false, error: 'Missing cloud sync endpoint URL' };
    }
    const cleanEndpoint = cloudConfig.endpoint.replace(/\/+$/, '');

    if (hasChromeRuntime()) {
      return new Promise((resolve) => {
        chrome.runtime.sendMessage(
          {
            type: 'DUET_CLOUD_SYNC',
            action,
            endpoint: cleanEndpoint,
            token: cloudConfig.token || '',
            payload
          },
          (response) => {
            if (chrome.runtime.lastError) {
              resolve({ ok: false, error: chrome.runtime.lastError.message });
            } else {
              resolve(response || { ok: false, error: 'No response from background worker' });
            }
          }
        );
      });
    }

    // Fallback direct fetch (for sandbox or tests)
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (cloudConfig.token) headers.Authorization = `Bearer ${cloudConfig.token}`;
      const url = action === 'health' ? `${cleanEndpoint}/health` : `${cleanEndpoint}/personas`;
      const method = action === 'push' ? 'PUT' : 'GET';
      const res = await fetch(url, {
        method,
        headers,
        body: action === 'push' ? JSON.stringify(payload) : undefined
      });
      if (!res.ok) {
        return { ok: false, error: `HTTP ${res.status}` };
      }
      const data = await res.json().catch(() => ({}));
      return { ok: true, data };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : 'Network error' };
    }
  }

  async function syncWithCloud(currentState) {
    const state = normalizeState(currentState);
    if (!state.cloudSync.enabled || !state.cloudSync.endpoint) {
      return { ok: false, state, error: 'Cloud sync not configured' };
    }

    const pullRes = await requestCloudSync('pull', state.cloudSync);
    if (!pullRes.ok) {
      state.cloudSync.lastError = pullRes.error || 'Pull failed';
      await saveState(state);
      return { ok: false, state, error: state.cloudSync.lastError };
    }

    const merged = mergeRemotePersonas(state, pullRes.data);
    const pushRes = await requestCloudSync('push', merged.cloudSync, buildSyncPayload(merged));
    if (!pushRes.ok) {
      merged.cloudSync.lastError = pushRes.error || 'Push failed';
      await saveState(merged);
      return { ok: false, state: merged, error: merged.cloudSync.lastError };
    }

    merged.cloudSync.lastSyncedAt = Date.now();
    merged.cloudSync.lastError = '';
    const saved = await saveState(merged);
    return { ok: true, state: saved };
  }

  function onExternalChange(callback) {
    if (!hasChromeStorage() || !chrome.storage.onChanged) return () => {};
    const handler = (changes, area) => {
      if ((area === 'sync' && changes[STORAGE_KEY]) || (area === 'local' && changes[STORAGE_KEY + '_cloud'])) {
        loadState().then(callback);
      }
    };
    chrome.storage.onChanged.addListener(handler);
    return () => chrome.storage.onChanged.removeListener(handler);
  }

  globalScope.DuetPersonasStorage = {
    STORAGE_KEY,
    DEFAULT_STATE,
    normalizeState,
    mergeRemotePersonas,
    buildSyncPayload,
    loadState,
    saveState,
    requestCloudSync,
    syncWithCloud,
    onExternalChange
  };
})(typeof window !== 'undefined' ? window : globalThis);
