'use strict';

const toggleEl = document.getElementById('toggle-enabled');
const statusDot = document.getElementById('status-dot');
const statusText = document.getElementById('status-text');
const statusMeta = document.getElementById('status-meta');
const openBtn = document.getElementById('btn-open-duet');
const settingsBtn = document.getElementById('btn-settings');

let activeTab = null;

async function refreshPopup() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  activeTab = tab || null;

  if (!tab || !tab.url || !(tab.url.startsWith('https://claude.ai/duet') || tab.url.startsWith('https://claude.ai/messages'))) {
    statusDot.classList.remove('pop-dot--on');
    statusText.textContent = 'Not on a Claude Duet tab';
    statusMeta.textContent = 'Open claude.ai/duet to see your personified agent roster.';
    const stored = await new Promise((r) => chrome.storage.sync.get(['duetPersonasState_v1'], r));
    const st = stored && stored.duetPersonasState_v1;
    toggleEl.checked = st ? st.enabled !== false : true;
    return;
  }

  chrome.tabs.sendMessage(tab.id, { type: 'DUET_GET_STATUS' }, (res) => {
    if (chrome.runtime.lastError || !res) {
      statusDot.classList.remove('pop-dot--on');
      statusText.textContent = 'Reload Claude Duet tab';
      statusMeta.textContent = 'Refresh once after installing the extension.';
      return;
    }
    toggleEl.checked = Boolean(res.enabled);
    statusDot.classList.toggle('pop-dot--on', Boolean(res.enabled));
    statusText.textContent = res.enabled
      ? `Active · ${res.activePersona ? res.activePersona.name : 'Claude Duet'}`
      : 'Paused (Native Slack UI)';
    statusMeta.textContent = `${res.channelCount || 0} agents detected · ${res.cloudSyncEnabled ? 'Cloud sync on' : 'Browser sync'}`;
  });
}

toggleEl.addEventListener('change', async () => {
  const enabled = toggleEl.checked;
  if (activeTab && activeTab.url && (activeTab.url.startsWith('https://claude.ai/duet') || activeTab.url.startsWith('https://claude.ai/messages'))) {
    chrome.tabs.sendMessage(activeTab.id, { type: 'DUET_TOGGLE_UI', enabled }, () => refreshPopup());
  } else {
    const stored = await new Promise((r) => chrome.storage.sync.get(['duetPersonasState_v1'], r));
    const prev = (stored && stored.duetPersonasState_v1) || {};
    chrome.storage.sync.set({ duetPersonasState_v1: { ...prev, enabled } }, () => refreshPopup());
  }
});

openBtn.addEventListener('click', () => {
  chrome.tabs.create({ url: 'https://claude.ai/duet' });
});

settingsBtn.addEventListener('click', () => {
  if (activeTab && activeTab.url && (activeTab.url.startsWith('https://claude.ai/duet') || activeTab.url.startsWith('https://claude.ai/messages'))) {
    chrome.tabs.sendMessage(activeTab.id, { type: 'DUET_OPEN_SETTINGS' });
    window.close();
  } else {
    chrome.tabs.create({ url: 'https://claude.ai/duet' });
  }
});

refreshPopup();
