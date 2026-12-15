/**
 * Duet Personas — MAIN-world passive observer
 * Runs at document_start solely to notify the isolated content script about:
 *   1. Client-side SPA route changes (pushState / replaceState / popstate)
 *   2. Passive streaming / background task activity hints (never modifies requests!)
 */
(function initDuetPageHook() {
  'use strict';

  if (window.__DUET_PERSONAS_HOOKED__) return;
  window.__DUET_PERSONAS_HOOKED__ = true;

  const CHANNEL = 'duet-personas:page-hook';

  function notify(eventType, detail) {
    try {
      window.postMessage(
        {
          source: CHANNEL,
          eventType,
          detail: detail || {},
          href: window.location.href,
          pathname: window.location.pathname
        },
        window.location.origin
      );
    } catch (_) {
      // Non-fatal
    }
  }

  // Wrap History API for instant SPA route detection
  const origPush = history.pushState;
  const origReplace = history.replaceState;

  history.pushState = function patchedPushState() {
    const res = origPush.apply(this, arguments);
    notify('route', { method: 'pushState' });
    return res;
  };

  history.replaceState = function patchedReplaceState() {
    const res = origReplace.apply(this, arguments);
    notify('route', { method: 'replaceState' });
    return res;
  };

  window.addEventListener('popstate', () => notify('route', { method: 'popstate' }));

  // Passive read-only fetch activity monitor (detects when Duet is actively streaming/working)
  const origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = function patchedFetch(input, init) {
      let urlStr = '';
      try {
        urlStr = typeof input === 'string' ? input : (input && input.url) || '';
      } catch (_) {}

      const isDuetActivity =
        (window.location.pathname.startsWith('/duet') || window.location.pathname.startsWith('/messages')) &&
        /\/(duet|chan_|channels?|messages?|completion|stream|tasks?)/i.test(urlStr) &&
        init &&
        init.method &&
        String(init.method).toUpperCase() !== 'GET';

      if (isDuetActivity) {
        notify('activity', { active: true, url: urlStr.slice(0, 120) });
      }

      const promise = origFetch.apply(this, arguments);
      if (isDuetActivity && promise && typeof promise.finally === 'function') {
        promise.finally(() => {
          setTimeout(() => notify('activity', { active: false }), 1200);
        });
      }
      return promise;
    };
  }
})();
