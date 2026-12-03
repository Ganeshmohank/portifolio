// First-party visit tracker. Sends basic browser facts to the collector Worker
// (see /analytics). No cookies, no permission prompts. IP and rough location
// are added server-side. Does nothing until ENDPOINT is set.
const ENDPOINT = 'https://portfolio-analytics.ganeshmohank.workers.dev/collect';

(function () {
  if (!ENDPOINT || navigator.doNotTrack === '1' || navigator.webdriver) return;
  if (['localhost', '127.0.0.1'].includes(location.hostname)) return;

  const id = (k, store) => {
    try {
      let v = store.getItem(k);
      if (!v) { v = crypto.randomUUID(); store.setItem(k, v); }
      return v;
    } catch { return null; }
  };
  const visitor = id('v', localStorage);
  const session = id('s', sessionStorage);
  const returning = (() => { try { const r = localStorage.getItem('seen') === '1'; localStorage.setItem('seen', '1'); return r; } catch { return false; } })();
  const c = navigator.connection || {};
  const t0 = performance.now();
  const base = {
    visitor, session, returning,
    path: location.pathname,
    referrer: document.referrer || null,
    utm: new URLSearchParams(location.search).get('utm_source'),
    lang: navigator.language,
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    screen: `${screen.width}x${screen.height}`,
    viewport: `${innerWidth}x${innerHeight}`,
    dpr: devicePixelRatio,
    touch: navigator.maxTouchPoints > 0,
    dark: matchMedia('(prefers-color-scheme: dark)').matches,
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    platform: navigator.userAgentData?.platform || navigator.platform || null,
    mobile: navigator.userAgentData?.mobile ?? null,
    cores: navigator.hardwareConcurrency || null,
    memory: navigator.deviceMemory || null,
    net: c.effectiveType || null,
    ua: navigator.userAgent,
  };
  const send = (type, extra) => {
    const body = JSON.stringify({ type, ...base, ...extra });
    if (!(navigator.sendBeacon && navigator.sendBeacon(ENDPOINT, new Blob([body], { type: 'text/plain' })))) {
      fetch(ENDPOINT, { method: 'POST', body, keepalive: true, mode: 'cors' }).catch(() => {});
    }
  };

  send('view');
  let maxScroll = 0;
  addEventListener('scroll', () => {
    const h = document.documentElement;
    maxScroll = Math.max(maxScroll, Math.round(((scrollY + innerHeight) / h.scrollHeight) * 100));
  }, { passive: true });
  let sent = false;
  const leave = () => { if (sent) return; sent = true; send('leave', { seconds: Math.round((performance.now() - t0) / 1000), scroll: maxScroll }); };
  addEventListener('pagehide', leave);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { leave(); sent = false; } });
})();
