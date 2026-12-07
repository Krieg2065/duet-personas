/**
 * Duet Personas — Content Script Entrypoint
 * Keeps Claude Duet's native top navigation bar, native account selector footer,
 * and chat feed untouched. Personifies:
 *  1. Sidebar channel list (middle scroll pane, hides cleanly when Claude hides sidebar)
 *  2. Top-left active channel icon in the chat header (tracks sidebar collapse too)
 *  3. Native "New channel" dialog -> instant, double-click-proof "Create new Bot" flow
 */
(function initDuetPersonasApp(globalScope) {
  'use strict';

  if (globalScope.__DUET_PERSONAS_LOADED__) return;
  globalScope.__DUET_PERSONAS_LOADED__ = true;

  const Engine = globalScope.DuetPersonasEngine;
  const Storage = globalScope.DuetPersonasStorage;
  const Bridge = globalScope.DuetPersonasBridge;
  const UIShell = globalScope.DuetPersonasUIShell;

  let state = Storage.normalizeState(Storage.DEFAULT_STATE);
  let channels = [];
  let groupActions = {};
  let actions = {};
  let isWorking = false;
  let lastPath = '';

  // Leading-edge RAF coalescing (zero debounce starvation, <16ms response)
  let renderRafId = null;
  let geoRafId = null;

  let observer = null;
  let resizeObserver = null;
  let observedScroll = null;
  let observedNavParent = null;
  let markedScrollEl = null;
  let markedHeaderIconEl = null;

  // Native "New channel" interception + double-submit / cancel-reopen guard + optimistic creation
  let interceptedCreate = null;
  let pendingCreatedBot = null;
  const handledCreateDialogs = new WeakSet();

  function normalizeChannelSlug(name) {
    return String(name || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .trim();
  }

  function clearCreateInterception(keepHidden) {
    if (interceptedCreate) {
      if (!keepHidden) {
        if (interceptedCreate.dialog) interceptedCreate.dialog.removeAttribute('data-dp-intercepted-create');
        if (interceptedCreate.backdrop) interceptedCreate.backdrop.removeAttribute('data-dp-intercepted-create');
      }
      interceptedCreate = null;
    }
  }

  function clearScrollMarker() {
    if (markedScrollEl) {
      markedScrollEl.removeAttribute('data-dp-hidden-scroll');
      markedScrollEl = null;
    }
  }

  function clearHeaderIconMarker() {
    if (markedHeaderIconEl) {
      markedHeaderIconEl.removeAttribute('data-dp-header-icon-hidden');
      markedHeaderIconEl = null;
    }
  }

  async function savePersonaForChannel(channelId, draft) {
    const cleanEntry = {
      name: (draft.name || '').trim() || 'Agent',
      role: (draft.role || '').trim(),
      style: draft.style || 'grokbot',
      variant: draft.variant || 'aura',
      shape: Engine.normalizeShape(draft.shape || 'hexagon'),
      expression: draft.expression || 'calm',
      color: draft.color || 'clay',
      emblem: (draft.emblem || '').trim().slice(0, 2),
      imageUrl: (draft.imageUrl || '').trim(),
      pinned: Boolean(draft.pinned),
      updatedAt: Date.now()
    };
    state = await Storage.saveState({
      ...state,
      personas: {
        ...state.personas,
        [channelId]: cleanEntry
      }
    });
    requestRender();
    if (state.cloudSync.enabled && state.cloudSync.endpoint) {
      Storage.syncWithCloud(state).then((res) => {
        if (res && res.state) {
          state = res.state;
          requestRender();
        }
      });
    }
  }

  const shell = new UIShell({
    onSelectChannel: (channelId) => {
      if (channelId && channelId.startsWith('__dp_pending_')) return;
      const target = channels.find((c) => c.id === channelId);
      if (target) {
        Bridge.clickNativeChannel(target);
        requestRender();
        setTimeout(requestRender, 120);
      }
    },
    onOpenNativeChannelMenu: (channelId) => {
      const target = channels.find((c) => c.id === channelId);
      if (target && target.moreButton && typeof target.moreButton.click === 'function') {
        target.moreButton.click();
      }
    },
    onNewInGroup: (groupName) => {
      const ga = groupActions[groupName];
      if (ga && ga.addButton && typeof ga.addButton.click === 'function') {
        ga.addButton.click();
        requestRender();
      }
    },
    onSavePersona: (channelId, draft) => savePersonaForChannel(channelId, draft),
    onSubmitCreateBot: (draft) => {
      const nativeCreate = interceptedCreate || Bridge.findNativeNewChannelDialog(document);
      if (!nativeCreate) return;
      if (handledCreateDialogs.has(nativeCreate.dialog)) return;

      // Mark this native dialog as handled so observer NEVER re-opens Create new Bot
      handledCreateDialogs.add(nativeCreate.dialog);
      // Keep native dialog visually hidden while Claude finishes its quick API round-trip
      nativeCreate.dialog.setAttribute('data-dp-intercepted-create', 'true');
      if (nativeCreate.backdrop) nativeCreate.backdrop.setAttribute('data-dp-intercepted-create', 'true');

      const existingIds = new Set(channels.map((c) => c.id));
      const tempId = `__dp_pending_${Date.now()}`;
      pendingCreatedBot = {
        tempId,
        draft: { ...draft },
        slug: normalizeChannelSlug(draft.name),
        existingIds,
        createdAt: Date.now()
      };

      // Instant optimistic render in sidebar (0ms UI feedback!)
      clearCreateInterception(true);
      requestRender();

      // Immediately populate Claude's React input and submit on the very next frame
      Bridge.setReactInputValue(nativeCreate.input, draft.name);
      requestAnimationFrame(() => {
        const fresh = Bridge.findNativeNewChannelDialog(document) || nativeCreate;
        if (!fresh) return;
        if (fresh.submitBtn && !fresh.submitBtn.disabled) {
          fresh.submitBtn.click();
        } else if (fresh.dialog) {
          const form = fresh.dialog.querySelector('form');
          if (form) form.requestSubmit();
        }
        // Fallback retry in case React flushed enablement on the following frame
        setTimeout(() => {
          if (fresh.dialog && document.contains(fresh.dialog) && fresh.submitBtn && !fresh.submitBtn.disabled) {
            fresh.submitBtn.click();
          }
        }, 40);
      });
    },
    onCancelCreateBot: () => {
      const nativeCreate = interceptedCreate || Bridge.findNativeNewChannelDialog(document);
      if (nativeCreate && nativeCreate.dialog) {
        // Mark as handled & keep hidden during Radix exit animation so it never flashes or re-opens
        handledCreateDialogs.add(nativeCreate.dialog);
        nativeCreate.dialog.setAttribute('data-dp-intercepted-create', 'true');
        if (nativeCreate.backdrop) nativeCreate.backdrop.setAttribute('data-dp-intercepted-create', 'true');
      }
      clearCreateInterception(true);
      if (nativeCreate && nativeCreate.cancelBtn && typeof nativeCreate.cancelBtn.click === 'function') {
        nativeCreate.cancelBtn.click();
      }
    },
    onResetPersona: async (channelId) => {
      const nextPersonas = { ...state.personas };
      delete nextPersonas[channelId];
      state = await Storage.saveState({ ...state, personas: nextPersonas });
      requestRender();
    },
    onToggleEnabled: async (nextEnabled) => {
      state = await Storage.saveState({ ...state, enabled: Boolean(nextEnabled) });
      if (!state.enabled) {
        clearCreateInterception(false);
        clearHeaderIconMarker();
      }
      renderAll();
    },
    onUpdatePrefs: async (patch) => {
      state = await Storage.saveState({ ...state, ...patch });
      renderAll();
    },
    onUpdateCloudSync: async (cloudPatch) => {
      state = await Storage.saveState({
        ...state,
        cloudSync: { ...state.cloudSync, ...cloudPatch, lastError: '' }
      });
      renderAll();
    },
    onSyncNow: async () => {
      const res = await Storage.syncWithCloud(state);
      if (res && res.state) {
        state = res.state;
        renderAll();
      }
      return res;
    },
    onTriggerNative: (actionKey) => {
      const freshActions = Bridge.discoverSidebarActions(document);
      const el = freshActions[actionKey];
      if (el && typeof el.click === 'function') {
        el.click();
        requestRender();
      }
    }
  });

  function deactivate() {
    clearScrollMarker();
    clearHeaderIconMarker();
    clearCreateInterception(false);
    document.documentElement.classList.remove('dp-active', 'dp-theme-dark', 'dp-theme-light');
    shell.unmount();
  }

  function reconcilePendingCreatedBot() {
    if (!pendingCreatedBot) return;
    if (Date.now() - pendingCreatedBot.createdAt > 15000) {
      pendingCreatedBot = null;
      return;
    }

    const match =
      channels.find((c) => !c.isPrimary && !pendingCreatedBot.existingIds.has(c.id)) ||
      channels.find((c) => !c.isPrimary && normalizeChannelSlug(c.rawName) === pendingCreatedBot.slug);

    if (match) {
      const chosen = pendingCreatedBot.draft;
      pendingCreatedBot = null;
      savePersonaForChannel(match.id, chosen);
    }
  }

  function checkNativeCreateChannelDialog() {
    if (!state.enabled || !Bridge.isDuetRoute()) {
      clearCreateInterception(false);
      return;
    }

    const found = Bridge.findNativeNewChannelDialog(document);
    if (found) {
      // Never re-open if we already submitted or canceled this native dialog!
      if (handledCreateDialogs.has(found.dialog)) {
        found.dialog.setAttribute('data-dp-intercepted-create', 'true');
        if (found.backdrop) found.backdrop.setAttribute('data-dp-intercepted-create', 'true');
        return;
      }
      if (interceptedCreate && interceptedCreate.dialog === found.dialog && shell.botModalMode === 'create') {
        return;
      }
      clearCreateInterception(false);
      interceptedCreate = found;
      found.dialog.setAttribute('data-dp-intercepted-create', 'true');
      if (found.backdrop) found.backdrop.setAttribute('data-dp-intercepted-create', 'true');
      shell.openCreateBotModal(found.input ? found.input.value : '');
    } else if (interceptedCreate) {
      clearCreateInterception(false);
      if (shell.botModalMode === 'create') {
        shell.closeBotModal(false);
      }
    }
  }

  function syncGeometry() {
    if (!state.enabled || !Bridge.isDuetRoute()) return;
    const rect = Bridge.getScrollPaneRect(document);
    shell.updatePaneGeometry(rect);

    const headerTarget = Bridge.findChatHeaderIconTarget(document);
    if (headerTarget && headerTarget.iconEl) {
      if (markedHeaderIconEl && markedHeaderIconEl !== headerTarget.iconEl) {
        markedHeaderIconEl.removeAttribute('data-dp-header-icon-hidden');
      }
      headerTarget.iconEl.setAttribute('data-dp-header-icon-hidden', 'true');
      markedHeaderIconEl = headerTarget.iconEl;

      const activeChannel = channels.find((c) => c.isActive) || channels[0];
      const activePersona = activeChannel
        ? Engine.mergePersona(activeChannel, state.personas[activeChannel.id])
        : null;
      shell.updateHeaderBotIcon(headerTarget.rect, activePersona, isWorking);
    } else {
      clearHeaderIconMarker();
      shell.updateHeaderBotIcon(null, null, false);
    }
  }

  function requestGeometry() {
    if (geoRafId != null) return;
    geoRafId = requestAnimationFrame(() => {
      geoRafId = null;
      syncGeometry();
    });
  }

  function requestRender() {
    if (renderRafId != null) return;
    renderRafId = requestAnimationFrame(() => {
      renderRafId = null;
      renderAll();
    });
  }

  function renderAll() {
    if (!Bridge.isDuetRoute()) {
      deactivate();
      return;
    }

    const discovered = Bridge.discoverChannels(document);
    channels = discovered.channels;
    groupActions = discovered.groupActions;
    actions = Bridge.discoverSidebarActions(document);

    reconcilePendingCreatedBot();

    // Inject optimistic channel row immediately after clicking Create so UX feels 0ms instant
    let displayChannels = channels;
    let effectivePersonas = state.personas;
    if (pendingCreatedBot) {
      const pending = pendingCreatedBot;
      const optChannel = {
        id: pending.tempId,
        href: '',
        rawName: pending.draft.name,
        group: null,
        isPrimary: false,
        isActive: false,
        trustedOnly: false,
        hasUnread: false,
        nativeColor: null,
        element: null,
        moreButton: null
      };
      const primaryIdx = channels.findIndex((c) => c.isPrimary);
      displayChannels = channels.slice();
      displayChannels.splice(primaryIdx >= 0 ? primaryIdx + 1 : 0, 0, optChannel);
      effectivePersonas = {
        ...state.personas,
        [pending.tempId]: {
          ...pending.draft,
          role: 'Creating…'
        }
      };
    }

    const scrollEl = Bridge.findScrollContainer(document);
    if (state.enabled && scrollEl) {
      if (markedScrollEl && markedScrollEl !== scrollEl) {
        markedScrollEl.removeAttribute('data-dp-hidden-scroll');
      }
      scrollEl.setAttribute('data-dp-hidden-scroll', 'true');
      markedScrollEl = scrollEl;
    } else {
      clearScrollMarker();
    }

    const activeChannel = channels.find((c) => c.isActive) || channels[0] || {
      id: Bridge.getActiveChannelIdFromLocation(),
      rawName: 'Everything',
      isPrimary: true,
      isActive: true
    };
    const activePersona = Engine.mergePersona(activeChannel, state.personas[activeChannel.id]);
    const paneRect = Bridge.getScrollPaneRect(document);
    const resolvedTheme = state.theme === 'auto' ? Bridge.detectNativeColorScheme() : state.theme;

    const headerTarget = state.enabled ? Bridge.findChatHeaderIconTarget(document) : null;
    if (state.enabled && headerTarget && headerTarget.iconEl) {
      if (markedHeaderIconEl && markedHeaderIconEl !== headerTarget.iconEl) {
        markedHeaderIconEl.removeAttribute('data-dp-header-icon-hidden');
      }
      headerTarget.iconEl.setAttribute('data-dp-header-icon-hidden', 'true');
      markedHeaderIconEl = headerTarget.iconEl;
    } else {
      clearHeaderIconMarker();
    }

    const rootEl = document.documentElement;
    rootEl.classList.toggle('dp-active', Boolean(state.enabled));
    rootEl.classList.toggle('dp-theme-dark', resolvedTheme === 'dark');
    rootEl.classList.toggle('dp-theme-light', resolvedTheme === 'light');

    shell.render({
      state: effectivePersonas === state.personas ? state : { ...state, personas: effectivePersonas },
      channels: displayChannels,
      groupActions,
      actions,
      activeChannel,
      activePersona,
      paneRect,
      headerIconRect: headerTarget ? headerTarget.rect : null,
      isWorking
    });

    checkNativeCreateChannelDialog();
    attachScrollResizeObserver(scrollEl);
  }

  function onSidebarTransition() {
    syncGeometry();
    requestAnimationFrame(syncGeometry);
  }

  function attachScrollResizeObserver(scrollEl) {
    const nav = Bridge.findSidebarNav(document);
    const navParent = nav ? nav.parentElement : null;

    if (navParent && navParent !== observedNavParent) {
      if (observedNavParent) {
        observedNavParent.removeEventListener('transitionstart', onSidebarTransition);
        observedNavParent.removeEventListener('transitionend', onSidebarTransition);
      }
      observedNavParent = navParent;
      navParent.addEventListener('transitionstart', onSidebarTransition);
      navParent.addEventListener('transitionend', onSidebarTransition);
    }

    if (typeof ResizeObserver === 'undefined') return;
    if (!scrollEl || scrollEl === observedScroll) return;
    if (resizeObserver) resizeObserver.disconnect();
    observedScroll = scrollEl;
    resizeObserver = new ResizeObserver(() => requestGeometry());
    resizeObserver.observe(scrollEl);
    if (nav) resizeObserver.observe(nav);
    if (navParent) resizeObserver.observe(navParent);
  }

  function startObservers() {
    if (observer) observer.disconnect();
    observer = new MutationObserver((mutations) => {
      if (!Bridge.isDuetRoute()) {
        if (document.documentElement.classList.contains('dp-active')) deactivate();
        return;
      }

      const nav = Bridge.findSidebarNav(document);
      const navParent = nav ? nav.parentElement : null;

      let sawDialogMutation = false;
      let sawSidebarVisibilityToggle = false;
      let sawNavOrHeaderChange = false;

      for (const m of mutations) {
        const target = m.target;
        if (!target || !target.closest) continue;
        if (target.closest('#dp-shell-root, #dp-floating-restore')) continue;

        if (target === navParent || target === nav || (navParent && target === navParent.parentElement)) {
          sawSidebarVisibilityToggle = true;
        }
        if (target.closest('[role="dialog"]')) {
          sawDialogMutation = true;
        }
        if (m.addedNodes && m.addedNodes.length) {
          for (const node of m.addedNodes) {
            if (node.nodeType === 1 && (node.getAttribute('role') === 'dialog' || (node.querySelector && node.querySelector('[role="dialog"]')))) {
              sawDialogMutation = true;
            }
          }
        }
        if (m.removedNodes && m.removedNodes.length) {
          for (const node of m.removedNodes) {
            if (node.nodeType === 1 && (node.getAttribute('role') === 'dialog' || (node.querySelector && node.querySelector('[role="dialog"]')))) {
              sawDialogMutation = true;
            }
          }
        }
        if (target.closest('nav[aria-label="Channels"]') || target === document.body) {
          sawNavOrHeaderChange = true;
        }
      }

      if (sawSidebarVisibilityToggle) {
        syncGeometry();
        requestGeometry();
      }
      if (sawDialogMutation) {
        checkNativeCreateChannelDialog();
      }
      if (sawNavOrHeaderChange) {
        requestRender();
      }
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-current', 'aria-label', 'style', 'class', 'inert', 'aria-hidden']
    });

    const onWindowResize = () => requestGeometry();
    window.addEventListener('resize', onWindowResize);

    // Instant sidebar Hide/Show click hook so hiding is 0ms lag even before transition completes
    const onDocumentClick = (e) => {
      const btn = e.target && e.target.closest && e.target.closest('button[aria-label*="sidebar" i]');
      if (btn) {
        requestAnimationFrame(() => {
          syncGeometry();
          setTimeout(syncGeometry, 60);
          setTimeout(syncGeometry, 240);
        });
      }
    };
    document.addEventListener('click', onDocumentClick, true);

    const onMessage = (event) => {
      if (event.source !== window || !event.data || event.data.source !== 'duet-personas:page-hook') return;
      if (event.data.eventType === 'route') {
        lastPath = window.location.pathname;
        requestRender();
        setTimeout(requestRender, 160);
      } else if (event.data.eventType === 'activity') {
        const nextWorking = Boolean(event.data.detail && event.data.detail.active);
        if (nextWorking !== isWorking) {
          isWorking = nextWorking;
          requestRender();
        }
      }
    };
    window.addEventListener('message', onMessage);

    const onKeydown = (e) => {
      if (!Bridge.isDuetRoute()) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && state.enabled) {
        e.preventDefault();
        e.stopPropagation();
        if (shell.quickSwitcherOpen) shell.closeModals();
        else shell.openQuickSwitcher();
      } else if (e.altKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        Storage.saveState({ ...state, enabled: !state.enabled }).then((saved) => {
          state = saved;
          if (!state.enabled) {
            clearCreateInterception(false);
            clearHeaderIconMarker();
          }
          renderAll();
        });
      } else if (e.key === 'Escape') {
        if (shell.botModalMode) {
          e.preventDefault();
          e.stopPropagation();
          shell.closeBotModal(true);
        }
        if (shell.settingsOpen || shell.quickSwitcherOpen) shell.closeModals();
      }
    };
    window.addEventListener('keydown', onKeydown, true);

    const pollId = setInterval(() => {
      if (window.location.pathname !== lastPath) {
        lastPath = window.location.pathname;
        requestRender();
      } else {
        syncGeometry();
        if (state.enabled) checkNativeCreateChannelDialog();
      }
    }, 500);

    globalScope.__DUET_PERSONAS_CLEANUP__ = () => {
      if (observer) observer.disconnect();
      if (resizeObserver) resizeObserver.disconnect();
      if (renderRafId != null) cancelAnimationFrame(renderRafId);
      if (geoRafId != null) cancelAnimationFrame(geoRafId);
      if (observedNavParent) {
        observedNavParent.removeEventListener('transitionstart', onSidebarTransition);
        observedNavParent.removeEventListener('transitionend', onSidebarTransition);
      }
      clearInterval(pollId);
      window.removeEventListener('resize', onWindowResize);
      document.removeEventListener('click', onDocumentClick, true);
      window.removeEventListener('message', onMessage);
      window.removeEventListener('keydown', onKeydown, true);
      deactivate();
      globalScope.__DUET_PERSONAS_LOADED__ = false;
    };
  }

  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (!msg || !msg.type) return;
      if (msg.type === 'DUET_TOGGLE_UI') {
        const next = typeof msg.enabled === 'boolean' ? msg.enabled : !state.enabled;
        Storage.saveState({ ...state, enabled: next }).then((saved) => {
          state = saved;
          if (!state.enabled) {
            clearCreateInterception(false);
            clearHeaderIconMarker();
          }
          renderAll();
          sendResponse({ ok: true, enabled: state.enabled });
        });
        return true;
      }
      if (msg.type === 'DUET_GET_STATUS') {
        const activeCh = channels.find((c) => c.isActive) || channels[0] || null;
        const activePersona = activeCh ? Engine.mergePersona(activeCh, state.personas[activeCh.id]) : null;
        sendResponse({
          isDuet: Bridge.isDuetRoute(),
          enabled: state.enabled,
          theme: state.theme,
          channelCount: channels.length,
          activePersona,
          cloudSyncEnabled: state.cloudSync.enabled
        });
        return false;
      }
      if (msg.type === 'DUET_OPEN_SETTINGS') {
        if (state.enabled && Bridge.isDuetRoute()) {
          shell.openSettings();
        }
        sendResponse({ ok: true });
        return false;
      }
    });
  }

  async function boot() {
    state = await Storage.loadState();
    lastPath = window.location.pathname;

    Storage.onExternalChange((updated) => {
      state = updated;
      requestRender();
    });

    startObservers();
    renderAll();

    if (state.cloudSync.enabled && state.cloudSync.endpoint) {
      Storage.syncWithCloud(state).then((res) => {
        if (res && res.ok && res.state) {
          state = res.state;
          requestRender();
        }
      });
    }
  }

  globalScope.__DUET_PERSONAS_DEBUG__ = {
    refresh: () => renderAll(),
    getState: () => state,
    getChannels: () => channels
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(typeof window !== 'undefined' ? window : globalThis);
