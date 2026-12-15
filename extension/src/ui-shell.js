/**
 * Duet Personas — Minimal, Flat, Claude-Native Persona List + Visual Bot Customizer
 *
 * Features:
 *  - Preserves Claude Duet's native top navigation bar, native account selector footer,
 *    and chat feed untouched.
 *  - Replaces the top-left active channel icon in the chat header with the active Bot icon.
 *  - Visual mini-preview Bot picker (13 geometric bot shapes + living dots, zero text chips)
 *    with Claude's exact 10 flat circular colors — used for BOTH customizing existing bots
 *    AND creating new channels ("Create new Bot").
 */
(function initDuetUIShell(globalScope) {
  'use strict';

  const Engine = globalScope.DuetPersonasEngine;
  const Bridge = globalScope.DuetPersonasBridge;

  const ICONS = {
    plus: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`,
    sliders: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M2 14h4M10 8h4M18 16h4"/></svg>`,
    cloud: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 1 1 0 9Z"/></svg>`,
    pin: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16h14v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6a2 2 0 0 1 2-2H7a2 2 0 0 1 2 2Z"/></svg>`,
    close: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>`,
    eye: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`,
    chevron: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>`,
    lock: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`,
    more: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/></svg>`,
    search: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`
  };

  class DuetUIShell {
    constructor(callbacks) {
      this.callbacks = callbacks || {};
      this.root = null;
      this.floatingToggle = null;
      this.collapsedGroups = new Set();

      // Unified visual bot modal state: mode = 'edit' | 'create' | null
      this.botModalMode = null;
      this.botChannelId = null;
      this.botDraft = null;
      this.botError = '';

      this.settingsOpen = false;
      this.quickSwitcherOpen = false;
      this.quickQuery = '';
      this.quickIndex = 0;
      this.lastData = null;
      this.lastRosterSig = '';
      this.lastHeaderIconSig = '';
      this.syncBusy = false;
      this.syncMessage = '';
    }

    ensureMounted() {
      if (!this.root || !document.body.contains(this.root)) {
        this.root = document.createElement('div');
        this.root.id = 'dp-shell-root';
        this.root.setAttribute('data-dp-ui', 'true');
        this.root.innerHTML = `
          <div class="dp-header-bot-icon" data-slot="header-bot-icon" aria-hidden="true" hidden></div>

          <div class="dp-modal-backdrop" data-slot="bot-backdrop" hidden></div>
          <div class="dp-bot-modal" data-slot="bot-modal" role="dialog" aria-modal="true" hidden></div>

          <div class="dp-modal-backdrop" data-slot="modal-backdrop" hidden></div>
          <div class="dp-modal" data-slot="modal-content" role="dialog" aria-modal="true" hidden></div>
        `;
        document.body.appendChild(this.root);
        this.bindEvents();
      }

      if (!this.floatingToggle || !document.body.contains(this.floatingToggle)) {
        this.floatingToggle = document.createElement('button');
        this.floatingToggle.type = 'button';
        this.floatingToggle.id = 'dp-floating-restore';
        this.floatingToggle.title = 'Show Agent Personas (Alt+P)';
        this.floatingToggle.innerHTML = `<span class="dp-restore-dot"></span><span>Personas</span>`;
        this.floatingToggle.addEventListener('click', () => {
          this.callbacks.onToggleEnabled && this.callbacks.onToggleEnabled(true);
        });
        document.body.appendChild(this.floatingToggle);
      }

      if (!this._inlinePointerHandler) {
        this._inlinePointerHandler = (e) => {
          const btn = e.target && e.target.closest && e.target.closest('[data-dp-inline-action]');
          if (btn) {
            // Prevent Claude's native drag-and-drop from hijacking clicks on our inline buttons
            e.stopPropagation();
          }
        };
        document.addEventListener('pointerdown', this._inlinePointerHandler, true);
        document.addEventListener('mousedown', this._inlinePointerHandler, true);
      }

      if (!this._inlineClickHandler) {
        this._inlineClickHandler = (e) => {
          const btn = e.target && e.target.closest && e.target.closest('[data-dp-inline-action]');
          if (!btn) return;
          e.preventDefault();
          e.stopPropagation();
          const action = btn.getAttribute('data-dp-inline-action');
          const channelId = btn.getAttribute('data-channel-id');
          if (action === 'edit-persona' && channelId) {
            this.openEditBotModal(channelId);
          } else if (action === 'open-settings') {
            this.openSettings();
          } else if (action === 'toggle-enabled') {
            this.callbacks.onToggleEnabled && this.callbacks.onToggleEnabled(false);
          } else if (action === 'restore-enabled') {
            this.callbacks.onToggleEnabled && this.callbacks.onToggleEnabled(true);
          }
        };
        document.addEventListener('click', this._inlineClickHandler, true);
      }
    }

    unmount() {
      this.cleanupNativeSidebar(true);
      if (this._inlinePointerHandler) {
        document.removeEventListener('pointerdown', this._inlinePointerHandler, true);
        document.removeEventListener('mousedown', this._inlinePointerHandler, true);
        this._inlinePointerHandler = null;
      }
      if (this._inlineClickHandler) {
        document.removeEventListener('click', this._inlineClickHandler, true);
        this._inlineClickHandler = null;
      }
      if (this.root && this.root.parentNode) this.root.remove();
      if (this.floatingToggle && this.floatingToggle.parentNode) this.floatingToggle.remove();
      this.root = null;
      this.floatingToggle = null;
      this.lastRosterSig = '';
      this.lastHeaderIconSig = '';
      this.botModalMode = null;
      this.botChannelId = null;
      this.botDraft = null;
    }

    cleanupNativeSidebar(removeRestore) {
      const injected = document.querySelectorAll('[data-dp-injected="true"]');
      for (const node of injected) {
        if (!removeRestore && node.classList.contains('dp-inline-restore')) continue;
        node.remove();
      }
      const attrs = ['data-dp-native-hidden', 'data-dp-enhanced-row', 'data-dp-enhanced-link', 'data-dp-channel-id'];
      for (const attr of attrs) {
        const els = document.querySelectorAll(`[${attr}]`);
        for (const el of els) el.removeAttribute(attr);
      }
    }

    mountInlineRestoreButton() {
      const nav = Bridge ? Bridge.findSidebarNav(document) : document.querySelector('nav[aria-label="Claude Duet"], nav[aria-label="Channels"]');
      const headerLine = (nav || document).querySelector('[data-part="rail-channels-line"]');
      if (!headerLine) {
        if (this.floatingToggle) this.floatingToggle.hidden = false;
        return;
      }
      if (this.floatingToggle) this.floatingToggle.hidden = true;
      if (!headerLine.querySelector('.dp-inline-restore')) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'dp-inline-restore';
        btn.setAttribute('data-dp-injected', 'true');
        btn.setAttribute('data-dp-inline-action', 'restore-enabled');
        btn.title = 'Turn Duet Personas back on (Alt+P)';
        btn.innerHTML = `<span class="dp-restore-dot"></span><span>Personas</span>`;
        headerLine.appendChild(btn);
      }
    }

    updateHeaderBotIcon(targetRect, persona, isWorking) {
      if (!this.root) return;
      const slot = this.root.querySelector('[data-slot="header-bot-icon"]');
      if (!slot) return;
      if (!targetRect || !persona) {
        slot.hidden = true;
        return;
      }
      const iconSize = 20;
      const left = Math.round(targetRect.left + targetRect.width / 2 - iconSize / 2);
      const top = Math.round(targetRect.top + targetRect.height / 2 - iconSize / 2);
      slot.style.left = `${left}px`;
      slot.style.top = `${top}px`;
      slot.hidden = false;

      const sig = JSON.stringify([
        persona.id,
        persona.style,
        persona.shape,
        persona.variant,
        persona.expression,
        persona.color,
        persona.emblem,
        persona.imageUrl,
        Boolean(isWorking)
      ]);
      if (sig !== this.lastHeaderIconSig) {
        this.lastHeaderIconSig = sig;
        slot.innerHTML = Engine.renderAvatarHtml(persona, {
          size: iconSize,
          status: isWorking ? 'working' : 'idle'
        });
      }
    }

    bindEvents() {
      const root = this.root;

      root.addEventListener('click', (e) => {
        const target = e.target.closest('[data-action]');
        if (!target) return;
        const action = target.getAttribute('data-action');
        const channelId = target.getAttribute('data-channel-id');

        if (action === 'select-channel' && channelId) {
          this.callbacks.onSelectChannel && this.callbacks.onSelectChannel(channelId);
          return;
        }
        if (action === 'edit-persona' && channelId) {
          e.stopPropagation();
          this.openEditBotModal(channelId);
          return;
        }
        if (action === 'native-channel-more' && channelId) {
          e.stopPropagation();
          this.callbacks.onOpenNativeChannelMenu && this.callbacks.onOpenNativeChannelMenu(channelId);
          return;
        }
        if (action === 'toggle-group') {
          const gName = target.getAttribute('data-group');
          if (this.collapsedGroups.has(gName)) this.collapsedGroups.delete(gName);
          else this.collapsedGroups.add(gName);
          if (this.lastData) this.renderRoster(this.lastData);
          return;
        }
        if (action === 'new-in-group') {
          e.stopPropagation();
          const gName = target.getAttribute('data-group');
          this.callbacks.onNewInGroup && this.callbacks.onNewInGroup(gName);
          return;
        }
        if (action === 'new-agent') {
          e.stopPropagation();
          this.callbacks.onTriggerNative && this.callbacks.onTriggerNative('newChannel');
          return;
        }
        if (action === 'toggle-enabled') {
          e.stopPropagation();
          this.callbacks.onToggleEnabled && this.callbacks.onToggleEnabled(false);
          return;
        }
        if (action === 'open-settings') {
          e.stopPropagation();
          this.openSettings();
          return;
        }
        if (action === 'close-bot-modal') {
          this.closeBotModal(true);
          return;
        }
        if (action === 'close-modal') {
          this.closeModals();
          return;
        }
        if (action === 'bot-pick-preset') {
          const style = target.getAttribute('data-style') || 'grokbot';
          const shape = target.getAttribute('data-shape') || 'hexagon';
          const variant = target.getAttribute('data-variant') || 'aura';
          this.updateBotDraft({ style, shape, variant });
          return;
        }
        if (action === 'bot-pick-color') {
          this.updateBotDraft({ color: target.getAttribute('data-value') });
          return;
        }
        if (action === 'bot-toggle-pin') {
          if (this.botDraft) this.updateBotDraft({ pinned: !this.botDraft.pinned });
          return;
        }
        if (action === 'bot-reset') {
          if (this.botChannelId && this.callbacks.onResetPersona) {
            this.callbacks.onResetPersona(this.botChannelId);
            this.closeBotModal(false);
          }
          return;
        }
        if (action === 'bot-submit') {
          this.submitBotModal();
          return;
        }
        if (action === 'quick-select' && channelId) {
          this.closeModals();
          this.callbacks.onSelectChannel && this.callbacks.onSelectChannel(channelId);
          return;
        }
        if (action === 'settings-theme') {
          const val = target.getAttribute('data-value');
          this.callbacks.onUpdatePrefs && this.callbacks.onUpdatePrefs({ theme: val });
          return;
        }
        if (action === 'settings-save-cloud') {
          const modal = root.querySelector('[data-slot="modal-content"]');
          const enabled = Boolean(modal.querySelector('#dp-cloud-enabled')?.checked);
          const endpoint = (modal.querySelector('#dp-cloud-endpoint')?.value || '').trim();
          const token = (modal.querySelector('#dp-cloud-token')?.value || '').trim();
          this.callbacks.onUpdateCloudSync && this.callbacks.onUpdateCloudSync({ enabled, endpoint, token });
          return;
        }
        if (action === 'settings-sync-now') {
          this.syncBusy = true;
          this.syncMessage = 'Syncing with cloud…';
          this.renderSettingsModal();
          Promise.resolve(this.callbacks.onSyncNow && this.callbacks.onSyncNow()).then((res) => {
            this.syncBusy = false;
            this.syncMessage = res && res.ok ? 'Synced cleanly just now.' : `Sync failed: ${(res && res.error) || 'Check endpoint/token'}`;
            this.renderSettingsModal();
          });
          return;
        }
        if (action === 'settings-export') {
          if (!this.lastData) return;
          const blob = new Blob([JSON.stringify(this.lastData.state.personas, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'duet-personas-backup.json';
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          return;
        }
      });

      root.querySelector('[data-slot="bot-backdrop"]').addEventListener('click', () => this.closeBotModal(true));
      root.querySelector('[data-slot="modal-backdrop"]').addEventListener('click', () => this.closeModals());

      root.addEventListener('input', (e) => {
        const el = e.target;
        if (el.id === 'dp-bot-name' && this.botDraft) {
          this.botDraft.name = el.value;
          this.botError = '';
          this.syncBotSubmitButton();
        } else if (el.id === 'dp-bot-role' && this.botDraft) {
          this.botDraft.role = el.value;
        } else if (el.id === 'dp-quick-input') {
          this.quickQuery = el.value || '';
          this.quickIndex = 0;
          this.renderQuickSwitcherList();
        }
      });

      root.addEventListener('keydown', (e) => {
        if (this.botModalMode && e.key === 'Enter' && (e.target.id === 'dp-bot-name' || e.target.id === 'dp-bot-role')) {
          e.preventDefault();
          this.submitBotModal();
          return;
        }
        if (!this.quickSwitcherOpen) return;
        const items = this.getQuickSwitcherMatches();
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          this.quickIndex = (this.quickIndex + 1) % Math.max(1, items.length);
          this.renderQuickSwitcherList();
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          this.quickIndex = (this.quickIndex - 1 + Math.max(1, items.length)) % Math.max(1, items.length);
          this.renderQuickSwitcherList();
        } else if (e.key === 'Enter' && items[this.quickIndex]) {
          e.preventDefault();
          const chosen = items[this.quickIndex];
          this.closeModals();
          this.callbacks.onSelectChannel && this.callbacks.onSelectChannel(chosen.id);
        }
      });
    }

    render(data) {
      this.ensureMounted();
      this.lastData = data;

      const enabled = Boolean(data.state && data.state.enabled);
      if (!enabled) {
        this.root.hidden = true;
        this.cleanupNativeSidebar(false);
        this.mountInlineRestoreButton();
        return;
      }

      // Remove inline restore pill if present
      const restoreBtn = document.querySelector('.dp-inline-restore[data-dp-injected="true"]');
      if (restoreBtn) restoreBtn.remove();

      this.root.hidden = false;
      this.floatingToggle.hidden = true;

      this.updateHeaderBotIcon(data.headerIconRect, data.activePersona, data.isWorking);
      this.enhanceNativeSidebar(data);

      if (this.settingsOpen) this.renderSettingsModal();
    }

    enhanceNativeSidebar(data) {
      const nav = Bridge
        ? Bridge.findSidebarNav(document)
        : document.querySelector('nav[aria-label="Claude Duet"], nav[aria-label="Channels"]');
      if (!nav) return;

      // 1. Enhance the "Channels" section header line (keep native Search, +, Filter intact!)
      const headerLine = nav.querySelector('[data-part="rail-channels-line"]');
      if (headerLine) {
        const nativeHeading = Array.from(headerLine.children).find(
          (c) =>
            (c.tagName === 'H3' || c.tagName === 'H2' || c.tagName === 'SPAN') &&
            c.getAttribute('data-dp-injected') !== 'true' &&
            !c.querySelector('button')
        );
        if (nativeHeading && nativeHeading.getAttribute('data-dp-native-hidden') !== 'true') {
          nativeHeading.setAttribute('data-dp-native-hidden', 'true');
        }
        if (!headerLine.querySelector('.dp-inline-heading')) {
          const heading = document.createElement('span');
          heading.className = 'dp-inline-heading';
          heading.setAttribute('data-dp-injected', 'true');
          heading.textContent = 'Agents';
          headerLine.appendChild(heading);
        }
        if (!headerLine.querySelector('.dp-inline-tools')) {
          const tools = document.createElement('span');
          tools.className = 'dp-inline-tools';
          tools.setAttribute('data-dp-injected', 'true');
          tools.innerHTML = `
            <button type="button" class="dp-inline-tool-btn" data-dp-inline-action="open-settings" title="Settings & Cloud Sync">${ICONS.cloud}</button>
            <button type="button" class="dp-inline-tool-btn" data-dp-inline-action="toggle-enabled" title="Switch to native icons (Alt+P)">${ICONS.eye}</button>
          `;
          headerLine.appendChild(tools);
        }
      }

      // 2. Enhance each real native channel / orchestrator row in-place (preserving drag-and-drop, blue unread dots & Sessions!)
      for (const channel of data.channels) {
        if (!channel.element || !document.contains(channel.element)) continue;
        if (channel.id && channel.id.startsWith('__dp_pending_')) continue;

        const persona = Engine.mergePersona(channel, data.state.personas[channel.id]);
        const status = channel.isActive && data.isWorking ? 'working' : 'idle';
        const link = channel.element;
        const li = link.closest('li');
        const kind = channel.isPrimary ? 'primary' : 'agent';

        if (li) {
          if (li.getAttribute('data-dp-enhanced-row') !== kind) {
            li.setAttribute('data-dp-enhanced-row', kind);
          }
          if (li.getAttribute('data-dp-channel-id') !== channel.id) {
            li.setAttribute('data-dp-channel-id', channel.id);
          }
        }
        if (link.getAttribute('data-dp-enhanced-link') !== kind) {
          link.setAttribute('data-dp-enhanced-link', kind);
        }

        // 2a. Swap icon inside native [data-part="channel-token"] (React-safe appendChild)
        const tokenEl = link.querySelector('[data-part="channel-token"]');
        if (tokenEl) {
          let avatarSlot = tokenEl.querySelector('.dp-inline-avatar[data-dp-injected="true"]');
          if (!avatarSlot) {
            avatarSlot = document.createElement('span');
            avatarSlot.className = `dp-inline-avatar${channel.isPrimary ? ' dp-inline-avatar--primary' : ''}`;
            avatarSlot.setAttribute('data-dp-injected', 'true');
            avatarSlot.setAttribute('aria-hidden', 'true');
            tokenEl.appendChild(avatarSlot);
          }
          const avatarSig = JSON.stringify([
            persona.id,
            persona.style,
            persona.shape,
            persona.variant,
            persona.expression,
            persona.color,
            persona.emblem,
            persona.imageUrl,
            status,
            channel.isPrimary
          ]);
          if (avatarSlot.getAttribute('data-dp-sig') !== avatarSig) {
            avatarSlot.setAttribute('data-dp-sig', avatarSig);
            avatarSlot.innerHTML = Engine.renderAvatarHtml(persona, {
              size: channel.isPrimary ? 28 : 24,
              status
            });
          }
        }

        // 2b. Replace text visually via React-safe appendChild + CSS order (keeps native lock + blue unread dot intact!)
        const tooltipEl = link.querySelector('[data-cds="OverflowTooltip"]');
        let nativeLabelWrap = null;
        if (tooltipEl) {
          let cur = tooltipEl;
          while (cur && cur.parentElement && cur.parentElement !== link) {
            cur = cur.parentElement;
          }
          if (cur && cur.parentElement === link && cur.getAttribute('data-dp-injected') !== 'true') {
            nativeLabelWrap = cur;
          }
        }
        if (nativeLabelWrap && nativeLabelWrap.getAttribute('data-dp-native-hidden') !== 'true') {
          nativeLabelWrap.setAttribute('data-dp-native-hidden', 'true');
        }

        let copySlot = link.querySelector('.dp-inline-copy[data-dp-injected="true"]');
        if (!copySlot) {
          copySlot = document.createElement('span');
          copySlot.className = `dp-inline-copy${channel.isPrimary ? ' dp-inline-copy--primary' : ''}`;
          copySlot.setAttribute('data-dp-injected', 'true');
          link.appendChild(copySlot);
        }
        const copySig = JSON.stringify([persona.name, persona.role || '', Boolean(!channel.isPrimary && persona.pinned), channel.isPrimary]);
        if (copySlot.getAttribute('data-dp-sig') !== copySig) {
          copySlot.setAttribute('data-dp-sig', copySig);
          copySlot.innerHTML = `
            <span class="dp-inline-title-line">
              <span class="dp-inline-name">${Engine.escapeHtml(persona.name)}</span>
              ${!channel.isPrimary && persona.pinned ? `<span class="dp-inline-pin" aria-hidden="true">${ICONS.pin}</span>` : ''}
            </span>
            ${persona.role ? `<span class="dp-inline-sub">${Engine.escapeHtml(persona.role)}</span>` : ''}
          `;
        }

        // 2c. Append hover Customize Bot button inside <li> beside Claude's native "..." button
        if (li) {
          let editBtn = li.querySelector('.dp-inline-edit-btn[data-dp-injected="true"]');
          if (!editBtn) {
            editBtn = document.createElement('button');
            editBtn.type = 'button';
            editBtn.className = `dp-inline-edit-btn${channel.isPrimary ? ' dp-inline-edit-btn--primary' : ''}`;
            editBtn.setAttribute('data-dp-injected', 'true');
            editBtn.setAttribute('data-dp-inline-action', 'edit-persona');
            editBtn.innerHTML = ICONS.sliders;
            li.appendChild(editBtn);
          }
          if (editBtn.getAttribute('data-channel-id') !== channel.id) {
            editBtn.setAttribute('data-channel-id', channel.id);
          }
          const titleText = `Customize ${persona.name}`;
          if (editBtn.title !== titleText) {
            editBtn.title = titleText;
            editBtn.setAttribute('aria-label', titleText);
          }
        }
      }

      // 3. Optimistic "Creating..." row while a brand-new Bot is finishing creation
      this.syncPendingBotRow(nav, data.pendingBot);
    }

    syncPendingBotRow(nav, pendingBot) {
      const existing = nav.querySelector('.dp-pending-row[data-dp-injected="true"]');
      if (!pendingBot) {
        if (existing) existing.remove();
        return;
      }
      const list = nav.querySelector('ul[role="list"][aria-label="Channels"]') || nav.querySelector('[data-part="rail-rooms"] ul');
      if (!list) return;

      const persona = {
        id: pendingBot.tempId,
        name: pendingBot.draft.name || 'New Bot',
        role: 'Creating…',
        style: pendingBot.draft.style || 'grokbot',
        shape: Engine.normalizeShape(pendingBot.draft.shape || 'hexagon'),
        variant: pendingBot.draft.variant || 'aura',
        expression: 'calm',
        color: pendingBot.draft.color || 'amber'
      };
      const sig = JSON.stringify(persona);
      let row = existing;
      if (!row || !list.contains(row)) {
        if (row) row.remove();
        row = document.createElement('li');
        row.className = 'dp-pending-row';
        row.setAttribute('data-dp-injected', 'true');
        list.appendChild(row);
      }
      if (row.getAttribute('data-dp-sig') !== sig) {
        row.setAttribute('data-dp-sig', sig);
        row.innerHTML = `
          <div class="dp-pending-inner">
            <span class="dp-inline-avatar">${Engine.renderAvatarHtml(persona, { size: 24, status: 'working' })}</span>
            <span class="dp-inline-copy">
              <span class="dp-inline-title-line"><span class="dp-inline-name">${Engine.escapeHtml(persona.name)}</span></span>
              <span class="dp-inline-sub">Creating…</span>
            </span>
          </div>
        `;
      }
    }

    /* ---------- Unified Visual "Create new Bot" / "Customize Bot" Modal ---------- */

    openEditBotModal(channelId) {
      if (!this.lastData) return;
      const ch = this.lastData.channels.find((c) => c.id === channelId) || this.lastData.activeChannel;
      if (!ch) return;
      this.botModalMode = 'edit';
      this.botChannelId = ch.id;
      this.botError = '';
      this.botSubmitting = false;
      this.botDraft = { ...Engine.mergePersona(ch, this.lastData.state.personas[ch.id]) };
      this.renderBotModal(true);
    }

    openCreateBotModal(initialName) {
      this.ensureMounted();
      this.botModalMode = 'create';
      this.botChannelId = null;
      this.botError = '';
      this.botSubmitting = false;
      this.botDraft = {
        name: initialName || '',
        role: '',
        style: 'grokbot',
        shape: 'hexagon',
        variant: 'aura',
        expression: 'calm',
        color: 'amber',
        pinned: false
      };
      this.renderBotModal(true);
    }

    closeBotModal(notifyCancel) {
      const wasCreate = this.botModalMode === 'create';
      this.botModalMode = null;
      this.botChannelId = null;
      this.botDraft = null;
      this.botError = '';
      this.botSubmitting = false;
      if (this.root) {
        this.root.querySelector('[data-slot="bot-backdrop"]').hidden = true;
        this.root.querySelector('[data-slot="bot-modal"]').hidden = true;
      }
      if (notifyCancel && wasCreate && this.callbacks.onCancelCreateBot) {
        this.callbacks.onCancelCreateBot();
      }
    }

    updateBotDraft(patch) {
      if (!this.botDraft || this.botSubmitting) return;
      this.botDraft = { ...this.botDraft, ...patch };
      this.renderBotModal(false);
    }

    syncBotSubmitButton() {
      if (!this.root || !this.botDraft) return;
      const btn = this.root.querySelector('[data-action="bot-submit"]');
      if (!btn) return;
      const trimmed = (this.botDraft.name || '').trim();
      const valid = !this.botSubmitting && (this.botModalMode === 'create'
        ? trimmed.length > 0 && trimmed.length <= 40 && /^[A-Za-z0-9 _-]+$/.test(trimmed)
        : trimmed.length > 0);
      btn.disabled = !valid;
      btn.classList.toggle('dp-bot-submit--ready', valid);

      const errEl = this.root.querySelector('[data-slot="bot-error"]');
      if (errEl) {
        if (this.botModalMode === 'create' && trimmed.length > 0 && !/^[A-Za-z0-9 _-]+$/.test(trimmed)) {
          errEl.textContent = 'Use letters, numbers, spaces, hyphens, or underscores (max 40 chars).';
          errEl.hidden = false;
        } else if (this.botError) {
          errEl.textContent = this.botError;
          errEl.hidden = false;
        } else {
          errEl.hidden = true;
        }
      }
    }

    submitBotModal() {
      if (!this.botDraft || this.botSubmitting) return;
      const trimmedName = (this.botDraft.name || '').trim();
      if (!trimmedName) return;

      if (this.botModalMode === 'create') {
        if (trimmedName.length > 40 || !/^[A-Za-z0-9 _-]+$/.test(trimmedName)) {
          this.botError = 'Use letters, numbers, spaces, hyphens, or underscores (max 40 chars).';
          this.syncBotSubmitButton();
          return;
        }
        this.botSubmitting = true;
        const draftCopy = { ...this.botDraft, name: trimmedName };
        this.closeBotModal(false);
        this.callbacks.onSubmitCreateBot && this.callbacks.onSubmitCreateBot(draftCopy);
        return;
      }

      if (this.botModalMode === 'edit' && this.botChannelId && this.callbacks.onSavePersona) {
        this.botSubmitting = true;
        const draftCopy = { ...this.botDraft, name: trimmedName };
        const id = this.botChannelId;
        this.closeBotModal(false);
        this.callbacks.onSavePersona(id, draftCopy);
      }
    }

    renderBotModal(shouldFocusInput) {
      if (!this.root || !this.botDraft) return;
      const backdrop = this.root.querySelector('[data-slot="bot-backdrop"]');
      const modal = this.root.querySelector('[data-slot="bot-modal"]');
      const draft = this.botDraft;
      const isCreate = this.botModalMode === 'create';

      const isPresetActive = (preset) => {
        if (preset.style === 'dot') {
          return draft.style === 'dot' && (draft.variant || 'aura') === preset.variant;
        }
        return draft.style !== 'dot' && Engine.normalizeShape(draft.shape) === preset.shape;
      };

      const presetsHtml = Engine.VISUAL_AVATAR_PRESETS.map((preset) => {
        const active = isPresetActive(preset);
        const previewPersona = {
          name: preset.label,
          style: preset.style,
          shape: preset.shape || 'hexagon',
          variant: preset.variant || 'aura',
          expression: 'calm',
          color: draft.color
        };
        const tiltStyle = preset.tilt ? ` style="transform:rotate(${preset.tilt}deg)"` : '';
        return `
          <button type="button"
                  class="dp-shape-tile ${active ? 'dp-shape-tile--active' : ''}"
                  data-action="bot-pick-preset"
                  data-style="${preset.style}"
                  data-shape="${preset.shape || ''}"
                  data-variant="${preset.variant || ''}"
                  title="${preset.label}"
                  aria-label="${preset.label}"
                  aria-pressed="${active ? 'true' : 'false'}">
            <span class="dp-shape-tile-inner"${tiltStyle}>
              ${Engine.renderAvatarHtml(previewPersona, { size: 36, static: true })}
            </span>
          </button>`;
      }).join('');

      const swatchesHtml = Engine.PALETTES.map(
        (p) => `
          <button type="button"
                  class="dp-swatch ${draft.color === p.id ? 'dp-swatch--active' : ''}"
                  data-action="bot-pick-color"
                  data-value="${p.id}"
                  title="${p.name}"
                  aria-label="${p.name}"
                  aria-pressed="${draft.color === p.id ? 'true' : 'false'}"
                  style="background:${p.hex};">
          </button>`
      ).join('');

      modal.innerHTML = `
        <div class="dp-bot-top">
          <button type="button" class="dp-circle-close" data-action="close-bot-modal" aria-label="Close">
            ${ICONS.close}
          </button>
          <div class="dp-bot-heading">${isCreate ? 'Create new Bot' : 'Customize Bot'}</div>
          ${
            isCreate
              ? `<span class="dp-bot-top-spacer"></span>`
              : `<button type="button" class="dp-bot-pin-btn ${draft.pinned ? 'dp-bot-pin-btn--active' : ''}" data-action="bot-toggle-pin" title="${draft.pinned ? 'Unpin' : 'Pin to top'}">${ICONS.pin}</button>`
          }
        </div>

        <div class="dp-bot-hero">
          ${Engine.renderAvatarHtml(draft, { size: 96, status: 'idle', hero: true })}
        </div>

        <div class="dp-bot-inputs">
          <input id="dp-bot-name"
                 class="dp-bot-name-input"
                 maxlength="40"
                 autocomplete="off"
                 value="${Engine.escapeHtml(draft.name || '')}"
                 placeholder="Name your Bot" />
          <div class="dp-bot-error" data-slot="bot-error" hidden></div>
          ${
            isCreate
              ? ''
              : `<input id="dp-bot-role"
                        class="dp-bot-role-input"
                        maxlength="48"
                        autocomplete="off"
                        value="${Engine.escapeHtml(draft.role || '')}"
                        placeholder="Role or specialty (optional)" />`
          }
        </div>

        <div class="dp-shape-grid" role="group" aria-label="Choose bot shape">
          ${presetsHtml}
        </div>

        <div class="dp-swatches dp-swatches--bot" role="group" aria-label="Choose bot color">
          ${swatchesHtml}
        </div>

        <div class="dp-bot-footer">
          <button type="button" class="dp-bot-submit" data-action="bot-submit">
            ${isCreate ? 'Create' : 'Save'}
          </button>
          ${
            isCreate
              ? ''
              : `<button type="button" class="dp-bot-reset-link" data-action="bot-reset">Reset to default</button>`
          }
        </div>
      `;

      backdrop.hidden = false;
      modal.hidden = false;
      this.syncBotSubmitButton();

      if (shouldFocusInput) {
        requestAnimationFrame(() => {
          const inp = modal.querySelector('#dp-bot-name');
          if (inp) {
            inp.focus();
            if (!isCreate) inp.select();
          }
        });
      }
    }

    /* ---------- Quick Switcher (⌘K) ---------- */

    openQuickSwitcher() {
      this.settingsOpen = false;
      this.quickSwitcherOpen = true;
      this.quickQuery = '';
      this.quickIndex = 0;

      const backdrop = this.root.querySelector('[data-slot="modal-backdrop"]');
      const modal = this.root.querySelector('[data-slot="modal-content"]');
      modal.className = 'dp-modal dp-modal--quick';
      modal.innerHTML = `
        <div class="dp-quick-header">
          ${ICONS.search}
          <input id="dp-quick-input" class="dp-quick-input" placeholder="Switch agent…" autocomplete="off" />
          <kbd class="dp-kbd">ESC</kbd>
        </div>
        <div class="dp-quick-list" data-slot="quick-list"></div>
      `;

      backdrop.hidden = false;
      modal.hidden = false;
      this.renderQuickSwitcherList();
      setTimeout(() => modal.querySelector('#dp-quick-input')?.focus(), 10);
    }

    getQuickSwitcherMatches() {
      if (!this.lastData) return [];
      const q = this.quickQuery.trim().toLowerCase();
      return this.lastData.channels
        .map((ch) => ({
          id: ch.id,
          channel: ch,
          persona: Engine.mergePersona(ch, this.lastData.state.personas[ch.id])
        }))
        .filter(({ channel, persona }) => {
          if (!q) return true;
          return (
            persona.name.toLowerCase().includes(q) ||
            persona.role.toLowerCase().includes(q) ||
            channel.rawName.toLowerCase().includes(q)
          );
        });
    }

    renderQuickSwitcherList() {
      const listEl = this.root.querySelector('[data-slot="quick-list"]');
      if (!listEl) return;
      const matches = this.getQuickSwitcherMatches();
      if (!matches.length) {
        listEl.innerHTML = `<div class="dp-empty">No matching agents</div>`;
        return;
      }
      listEl.innerHTML = matches
        .map(({ id, channel, persona }, idx) => `
          <button type="button"
                  class="dp-quick-item ${idx === this.quickIndex ? 'dp-quick-item--selected' : ''}"
                  data-action="quick-select"
                  data-channel-id="${Engine.escapeHtml(id)}">
            ${Engine.renderAvatarHtml(persona, { size: 28 })}
            <div class="dp-quick-copy">
              <span class="dp-quick-name">${Engine.escapeHtml(persona.name)}</span>
              <span class="dp-quick-sub">${Engine.escapeHtml(persona.role)}</span>
            </div>
            ${channel.isActive ? `<span class="dp-quick-current">Active</span>` : ''}
          </button>`)
        .join('');
    }

    /* ---------- Settings & Cloud Sync ---------- */

    openSettings() {
      this.quickSwitcherOpen = false;
      this.settingsOpen = true;
      this.syncMessage = '';
      this.renderSettingsModal();
    }

    renderSettingsModal() {
      if (!this.lastData || !this.root) return;
      const { state } = this.lastData;
      const backdrop = this.root.querySelector('[data-slot="modal-backdrop"]');
      const modal = this.root.querySelector('[data-slot="modal-content"]');
      modal.className = 'dp-modal dp-modal--settings';

      const lastSynced = state.cloudSync.lastSyncedAt
        ? new Date(state.cloudSync.lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : 'Never';

      modal.innerHTML = `
        <div class="dp-studio-header">
          <div>
            <div class="dp-studio-title">Duet Personas</div>
            <div class="dp-studio-sub">Theme & optional cloud sync</div>
          </div>
          <button type="button" class="dp-tiny-btn" data-action="close-modal" aria-label="Close">${ICONS.close}</button>
        </div>

        <div class="dp-settings-body">
          <div class="dp-field">
            <label class="dp-label">Theme</label>
            <div class="dp-seg-control">
              ${['auto', 'dark', 'light']
                .map(
                  (t) => `<button type="button" class="dp-seg-btn ${state.theme === t ? 'dp-seg-btn--active' : ''}" data-action="settings-theme" data-value="${t}">${t[0].toUpperCase() + t.slice(1)}</button>`
                )
                .join('')}
            </div>
          </div>

          <div class="dp-cloud-box">
            <div class="dp-cloud-head">
              <div>
                <div class="dp-toggle-title">Cloud Sync (Cloudflare Worker)</div>
                <div class="dp-toggle-desc">Optional cross-browser persona sync. Browser sync is always active.</div>
              </div>
              <input id="dp-cloud-enabled" type="checkbox" ${state.cloudSync.enabled ? 'checked' : ''} />
            </div>

            <div class="dp-field">
              <label class="dp-label" for="dp-cloud-endpoint">Sync Endpoint URL</label>
              <input id="dp-cloud-endpoint" class="dp-input" value="${Engine.escapeHtml(state.cloudSync.endpoint)}" placeholder="https://duet-personas-sync.yourname.workers.dev" />
            </div>

            <div class="dp-field">
              <label class="dp-label" for="dp-cloud-token">Bearer Token (local only)</label>
              <input id="dp-cloud-token" class="dp-input" type="password" value="${Engine.escapeHtml(state.cloudSync.token)}" placeholder="Your private sync secret" />
            </div>

            <div class="dp-cloud-actions">
              <button type="button" class="dp-btn dp-btn--ghost" data-action="settings-save-cloud">Save</button>
              <button type="button" class="dp-btn dp-btn--primary" data-action="settings-sync-now" ${this.syncBusy ? 'disabled' : ''}>
                ${this.syncBusy ? 'Syncing…' : 'Sync Now'}
              </button>
              <button type="button" class="dp-btn dp-btn--ghost" data-action="settings-export">Export JSON</button>
            </div>
            <div class="dp-cloud-status">
              ${Engine.escapeHtml(this.syncMessage || state.cloudSync.lastError || `Last sync: ${lastSynced}`)}
            </div>
          </div>
        </div>
      `;

      backdrop.hidden = false;
      modal.hidden = false;
    }

    closeModals() {
      this.settingsOpen = false;
      this.quickSwitcherOpen = false;
      if (!this.root) return;
      this.root.querySelector('[data-slot="modal-backdrop"]').hidden = true;
      this.root.querySelector('[data-slot="modal-content"]').hidden = true;
    }
  }

  globalScope.DuetPersonasUIShell = DuetUIShell;
})(typeof window !== 'undefined' ? window : globalThis);
