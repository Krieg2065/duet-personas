/**
 * Duet Personas — Semantic DOM Bridge for https://claude.ai/duet/*
 *
 * Scoped to:
 *  1. Middle scrollable channel list inside nav[aria-label="Channels"]
 *  2. Top-left active channel icon in the chat header (icon swap only)
 *  3. Native Claude "New channel" dialog detection so creating a channel
 *     uses the personified "Create new Bot" flow when Personas is enabled.
 */
(function initDuetBridge(globalScope) {
  'use strict';

  const Engine = globalScope.DuetPersonasEngine;

  function stripPua(text) {
    return Engine ? Engine.stripPrivateIconChars(text) : String(text || '').replace(/[\uE000-\uF8FF]/g, '').trim();
  }

  function isDuetRoute(pathname) {
    const path = pathname != null ? pathname : (globalScope.location && globalScope.location.pathname) || '';
    if (path === '/duet' || path.startsWith('/duet/')) return true;
    if (path === '/messages' || path === '/messages/' || path.startsWith('/messages/chan_')) return true;
    return false;
  }

  function extractChannelIdFromHref(href) {
    if (!href) return null;
    try {
      const url = new URL(href, 'https://claude.ai');
      if (url.searchParams.has('pane')) return null;
      const path = url.pathname;
      if (
        path === '/duet' ||
        path === '/duet/' ||
        path === '/duet/everything' ||
        path === '/messages' ||
        path === '/messages/'
      ) {
        return 'everything';
      }
      const match = path.match(/\/(?:duet|messages)\/(chan_[A-Za-z0-9_-]+)/);
      return match ? match[1] : null;
    } catch (_) {
      return null;
    }
  }

  function getActiveChannelIdFromLocation() {
    const path = (globalScope.location && globalScope.location.pathname) || '';
    return extractChannelIdFromHref(path) || 'everything';
  }

  function findSidebarNav(doc) {
    const root = doc || document;
    return (
      root.querySelector('nav[aria-label="Claude Duet"]') ||
      root.querySelector('nav[aria-label="Channels"]') ||
      root.querySelector('nav[aria-label*="Duet" i]') ||
      root.querySelector('nav[aria-label*="Channel" i]') ||
      (() => {
        const sample =
          root.querySelector('[data-part="rail-channels-line"]') ||
          root.querySelector('a[data-part="room-row"], a[data-part="agent-row"]') ||
          root.querySelector('a[href^="/duet/chan_"], a[href^="/messages/chan_"]');
        return sample ? sample.closest('nav, aside') : null;
      })()
    );
  }

  function findScrollContainer(doc) {
    const nav = findSidebarNav(doc);
    if (!nav) return null;

    for (const child of Array.from(nav.children)) {
      if (
        child.querySelector('a[data-part="room-row"], a[data-part="agent-row"]') ||
        child.querySelector('a[href^="/duet/chan_"], a[href^="/messages/chan_"]') ||
        child.querySelector('li a[href="/duet"], li a[href="/messages"]')
      ) {
        return child;
      }
    }
    return nav.querySelector('.scroll-fade-y') || null;
  }

  /**
   * Walks up to document.body to detect when Claude hides the sidebar
   * via parent `inert`, `opacity: 0`, `pointer-events: none`, `display: none`, or `visibility: hidden`.
   */
  function isElementActuallyVisible(el) {
    let cur = el;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      if (cur.inert === true) return false;
      const cs = getComputedStyle(cur);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.pointerEvents === 'none') {
        return false;
      }
      const op = parseFloat(cs.opacity);
      if (!Number.isNaN(op) && op < 0.05) return false;
      cur = cur.parentElement;
    }
    return true;
  }

  function getScrollPaneRect(doc) {
    const scrollEl = findScrollContainer(doc);
    const nav = findSidebarNav(doc);
    if (!scrollEl || !nav || !document.contains(scrollEl)) {
      return { visible: false, top: 51, left: 0, width: 288, height: 0 };
    }
    if (!isElementActuallyVisible(nav)) {
      return { visible: false, top: 51, left: 0, width: 0, height: 0 };
    }
    const navRect = nav.getBoundingClientRect();
    const rect = scrollEl.getBoundingClientRect();
    const visible =
      navRect.width >= 80 &&
      navRect.right > 40 &&
      rect.width >= 80 &&
      rect.height >= 40 &&
      rect.right > 40;
    return {
      visible,
      top: Math.round(rect.top),
      left: Math.round(rect.left),
      width: Math.round(rect.width),
      height: Math.round(rect.height)
    };
  }

  /**
   * Finds the top-left active channel icon inside the chat header button
   * (e.g. "[globe-icon] my-channel v") whether the sidebar is expanded or hidden.
   */
  function findChatHeaderIconTarget(doc) {
    const root = doc || document;
    const nav = findSidebarNav(root);
    const navVisible = nav ? isElementActuallyVisible(nav) : false;
    const navRight = nav && navVisible ? nav.getBoundingClientRect().right : 0;

    // 1. Direct semantic selector introduced in Claude Duet UI (button[data-details-door="door"])
    const doorBtn = Array.from(root.querySelectorAll('button[data-details-door="door"]')).find(
      (el) => (!nav || !nav.contains(el)) && !el.closest('#dp-shell-root') && isElementActuallyVisible(el)
    );
    if (doorBtn) {
      const iconWrap =
        doorBtn.querySelector('[data-details-door="icon"] [data-part="channel-token"]') ||
        doorBtn.querySelector('[data-details-door="icon"]') ||
        doorBtn.querySelector('svg[data-part="channel-pictogram"]') ||
        doorBtn.querySelector('svg');
      if (iconWrap) {
        const rect = iconWrap.getBoundingClientRect();
        if (rect.width >= 8 && rect.height >= 8) {
          return {
            button: doorBtn,
            iconEl: iconWrap,
            rect: { top: rect.top, left: rect.left, width: rect.width, height: rect.height }
          };
        }
      }
    }

    // 2. Fallback positional scan for top-left active channel header button
    const buttons = Array.from(root.querySelectorAll('button')).filter((el) => {
      if ((nav && nav.contains(el)) || el.closest('#dp-shell-root')) return false;
      const aria = (el.getAttribute('aria-label') || '').toLowerCase();
      if (aria.includes('sidebar') || aria.includes('close') || aria.includes('search') || aria.includes('more')) return false;
      const r = el.getBoundingClientRect();
      if (r.width < 28 || r.height < 18 || r.top < 0 || r.top > 72) return false;
      if (r.left < navRight - 4 || r.left > navRight + 240) return false;
      const text = stripPua(el.textContent || '');
      return text.length > 0 && Boolean(el.querySelector('svg'));
    });

    buttons.sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
    const btn = buttons[0];
    if (!btn) return null;

    const svg = btn.querySelector('svg[data-part="channel-pictogram"]') || btn.querySelector('svg');
    if (!svg) return null;
    const iconWrap = svg.closest('[data-part="channel-token"]') || svg.closest('span') || svg;
    const rect = iconWrap.getBoundingClientRect();
    if (rect.width < 8 || rect.height < 8) return null;

    return {
      button: btn,
      iconEl: iconWrap,
      rect: {
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height
      }
    };
  }

  /**
   * Detects Claude Duet's native "New channel" creation modal when open.
   */
  function findNativeNewChannelDialog(doc) {
    const root = doc || document;
    const dialogs = Array.from(root.querySelectorAll('[role="dialog"]')).filter(
      (d) => !d.closest('#dp-shell-root')
    );

    for (const dlg of dialogs) {
      const heading = dlg.querySelector('h1, h2, h3, [role="heading"]');
      const title = stripPua(heading ? heading.textContent : '');
      if (!/^new channel$/i.test(title)) continue;

      const input = dlg.querySelector('input[type="text"], input:not([type])');
      const submitBtn =
        dlg.querySelector('button[type="submit"]') ||
        Array.from(dlg.querySelectorAll('button')).find((b) => /^create$/i.test(stripPua(b.textContent)));
      const cancelBtn =
        Array.from(dlg.querySelectorAll('button')).find((b) => /^cancel$/i.test(stripPua(b.textContent))) ||
        dlg.querySelector('button[aria-label="Close"]');

      if (input && submitBtn) {
        // Find backdrop/portal wrapper so hiding doesn't leave a double dark backdrop
        const backdrop =
          dlg.parentElement && dlg.parentElement !== document.body
            ? dlg.parentElement.querySelector('.cds-dialog-backdrop, [data-backdrop], [role="presentation"], [aria-hidden="true"]')
            : null;
        return {
          dialog: dlg,
          backdrop,
          input,
          submitBtn,
          cancelBtn
        };
      }
    }
    return null;
  }

  /**
   * Sets an input's value cleanly in React controlled inputs so React enables Submit.
   */
  function setReactInputValue(input, value) {
    if (!input) return;
    const proto = Object.getPrototypeOf(input);
    const descriptor =
      Object.getOwnPropertyDescriptor(proto, 'value') ||
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    if (descriptor && descriptor.set) {
      descriptor.set.call(input, value);
    } else {
      input.value = value;
    }
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function extractNativeChannelColor(linkEl) {
    if (!linkEl) return null;
    try {
      const svg =
        linkEl.querySelector('svg[data-part="channel-pictogram"]') ||
        Array.from(linkEl.querySelectorAll('svg')).find((s) => !s.closest('[data-dp-injected="true"]'));
      if (!svg) return linkEl.getAttribute('data-dp-native-color') || null;
      const strokeShape = svg.querySelector('g[stroke] path, path[stroke], g[stroke]');
      const shape = strokeShape || svg.querySelector('path, circle, rect, polygon, line') || svg;
      const cs = getComputedStyle(shape);
      let color = null;
      if (cs.stroke && cs.stroke !== 'none' && cs.stroke !== 'rgba(0, 0, 0, 0)') color = cs.stroke;
      else if (cs.fill && cs.fill !== 'none' && cs.fill !== 'rgba(0, 0, 0, 0)') color = cs.fill;
      else color = getComputedStyle(svg).color || null;
      if (color) linkEl.setAttribute('data-dp-native-color', color);
      return color || linkEl.getAttribute('data-dp-native-color') || null;
    } catch (_) {
      return linkEl.getAttribute('data-dp-native-color') || null;
    }
  }

  function getNativeAnchorText(el) {
    if (!el) return '';
    const parts = [];
    for (const child of Array.from(el.childNodes)) {
      if (child.nodeType === 1 && child.getAttribute('data-dp-injected') === 'true') continue;
      parts.push(child.textContent || '');
    }
    return stripPua(parts.join(' '));
  }

  function discoverChannels(doc) {
    const root = doc || document;
    const scope = findScrollContainer(root) || findSidebarNav(root);
    const activeFromUrl = getActiveChannelIdFromLocation();

    const channels = [];
    const groupActions = {};
    const seen = new Set();
    let currentGroup = null;

    if (scope) {
      const nodes = scope.querySelectorAll('h3, h4, a[href^="/duet"], a[href^="/messages"]');
      for (const el of nodes) {
        if (el.closest('[data-dp-injected="true"]')) continue;
        if (el.tagName === 'H3' || el.tagName === 'H4') {
          if (el.closest('[data-part="rail-channels-line"]')) continue;
          const groupBtn = el.querySelector('[data-part="room-group-heading"]');
          const rawGroupLabel = (groupBtn && groupBtn.getAttribute('aria-label')) || el.textContent || '';
          const groupTitle = stripPua(rawGroupLabel).replace(/,\s*\d+\s*channels?$/i, '').trim();
          if (groupTitle && !/^(sessions|channels|cookie settings)$/i.test(groupTitle)) {
            currentGroup = groupTitle;
            const headerRow = el.parentElement;
            if (headerRow) {
              const addBtn = headerRow.querySelector('button[aria-label^="New channel in"]');
              const moreBtn = headerRow.querySelector('button[aria-label^="More for the"]');
              groupActions[groupTitle] = {
                addButton: addBtn || null,
                moreButton: moreBtn || null
              };
            }
          }
          continue;
        }

        if (el.closest('h2')) continue;
        if (el.getAttribute('data-part') === 'page-row') continue;

        const href = el.getAttribute('href') || '';
        const id = extractChannelIdFromHref(href);
        if (!id || seen.has(id)) continue;

        const ariaLabel = stripPua(el.getAttribute('aria-label') || '');
        const tooltipEl = el.querySelector('[data-cds="OverflowTooltip"]');
        const rawText = getNativeAnchorText(el);
        const isPrimary = id === 'everything';

        let rawName = '';
        if (ariaLabel) {
          rawName = ariaLabel
            .replace(/,\s*unread$/i, '')
            .replace(/\s+channel$/i, '')
            .trim();
        }
        if (!rawName && tooltipEl) {
          rawName = stripPua(tooltipEl.textContent || '');
        }
        if (!rawName) {
          rawName = rawText.replace(/Trusted devices only/i, '').trim();
        }
        if (isPrimary && !rawName) rawName = 'Everything';

        const trustedOnly = /trusted devices only/i.test(rawText);
        const hasUnread =
          Boolean(el.querySelector('[data-part="new-dot"], [data-unread="true"], [aria-label*="unread" i]')) ||
          /\bunread\b/i.test(ariaLabel);
        const isActive = el.getAttribute('aria-current') === 'page' || id === activeFromUrl;
        const nativeColor = extractNativeChannelColor(el);
        const rowEl = el.closest('li');
        const moreButton = rowEl ? rowEl.querySelector('button[aria-label^="More for"]') : null;

        seen.add(id);
        channels.push({
          id,
          href,
          rawName,
          group: isPrimary ? null : currentGroup,
          isPrimary,
          isActive,
          trustedOnly,
          hasUnread,
          nativeColor,
          element: el,
          moreButton: moreButton || null
        });
      }
    }

    if (!seen.has(activeFromUrl)) {
      channels.unshift({
        id: activeFromUrl,
        href: activeFromUrl === 'everything' ? '/duet' : `/duet/${activeFromUrl}`,
        rawName: activeFromUrl === 'everything' ? 'Everything' : activeFromUrl,
        group: null,
        isPrimary: activeFromUrl === 'everything',
        isActive: true,
        trustedOnly: false,
        hasUnread: false,
        nativeColor: null,
        element: null,
        moreButton: null
      });
    }

    return { channels, groupActions };
  }

  function discoverSidebarActions(doc) {
    const root = doc || document;
    const nav = findSidebarNav(root);
    const scope = nav || root;

    const newChannel =
      scope.querySelector('button[aria-label="New channel or group"]') ||
      scope.querySelector('button[aria-label*="New channel" i]');
    const filter = scope.querySelector('button[aria-label="Filter"]');

    return {
      newChannel: newChannel || null,
      filter: filter || null
    };
  }

  function clickNativeChannel(channel) {
    if (channel && channel.element && document.contains(channel.element)) {
      channel.element.click();
      return true;
    }
    if (channel && channel.href) {
      const nav = findSidebarNav(document);
      const fresh = (nav || document).querySelector(`a[href="${CSS.escape(channel.href)}"]`);
      if (fresh) {
        fresh.click();
        return true;
      }
      window.location.assign(channel.href);
      return true;
    }
    return false;
  }

  function detectNativeColorScheme() {
    try {
      const cs = getComputedStyle(document.documentElement).colorScheme;
      if (cs && cs.includes('dark') && !cs.includes('light')) return 'dark';
      if (cs && cs.includes('light') && !cs.includes('dark')) return 'light';
      const bg = getComputedStyle(document.body).backgroundColor;
      const m = bg && bg.match(/\d+/g);
      if (m && m.length >= 3) {
        const lum = 0.299 * Number(m[0]) + 0.587 * Number(m[1]) + 0.114 * Number(m[2]);
        return lum < 128 ? 'dark' : 'light';
      }
    } catch (_) {}
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  globalScope.DuetPersonasBridge = {
    isDuetRoute,
    extractChannelIdFromHref,
    getActiveChannelIdFromLocation,
    findSidebarNav,
    findScrollContainer,
    getScrollPaneRect,
    findChatHeaderIconTarget,
    findNativeNewChannelDialog,
    setReactInputValue,
    discoverChannels,
    discoverSidebarActions,
    clickNativeChannel,
    detectNativeColorScheme
  };
})(typeof window !== 'undefined' ? window : globalThis);
