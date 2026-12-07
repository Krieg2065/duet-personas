/**
 * Duet Personas — Manifest V3 Background Service Worker
 * Handles:
 *   1. Keyboard command (Alt+P) relay to the active Claude Duet tab
 *   2. Optional Cloud Sync HTTP requests (avoids page CSP / CORS issues)
 */
'use strict';

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-persona-ui') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab && tab.id && tab.url && tab.url.startsWith('https://claude.ai/')) {
    chrome.tabs.sendMessage(tab.id, { type: 'DUET_TOGGLE_UI' }).catch(() => {});
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.type !== 'DUET_CLOUD_SYNC') return;

  (async () => {
    try {
      const endpoint = String(msg.endpoint || '').replace(/\/+$/, '');
      if (!/^https?:\/\//i.test(endpoint)) {
        sendResponse({ ok: false, error: 'Invalid sync endpoint URL' });
        return;
      }

      const url = msg.action === 'health' ? `${endpoint}/health` : `${endpoint}/personas`;
      const method = msg.action === 'push' ? 'PUT' : 'GET';
      const headers = { 'Content-Type': 'application/json' };
      if (msg.token) headers.Authorization = `Bearer ${msg.token}`;

      const res = await fetch(url, {
        method,
        headers,
        body: msg.action === 'push' ? JSON.stringify(msg.payload || {}) : undefined
      });

      const text = await res.text();
      let data = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch (_) {
        data = { raw: text };
      }

      if (!res.ok) {
        sendResponse({ ok: false, error: data.error || `HTTP ${res.status}` });
        return;
      }
      sendResponse({ ok: true, data });
    } catch (err) {
      sendResponse({ ok: false, error: err && err.message ? err.message : 'Network error' });
    }
  })();

  return true;
});
