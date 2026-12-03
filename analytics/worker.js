// Cloudflare Worker: POST /collect stores a visit; GET /?key=SECRET shows a dashboard.
// Set the secret with: npx wrangler secret put VIEW_KEY
const s = (v, n = 300) => (typeof v === 'string' ? v.slice(0, n) : null);
const num = (v) => (Number.isFinite(v) ? v : null);
const bool = (v) => (v === true ? 1 : v === false ? 0 : null);

function browser(ua = '') {
  const m = ua.match(/(Edg|OPR|Firefox|Chrome|CriOS|FxiOS|Version)\/([\d]+)/);
  if (!m) return 'Other';
  const n = { Edg: 'Edge', OPR: 'Opera', CriOS: 'Chrome', FxiOS: 'Firefox', Version: /Safari/.test(ua) ? 'Safari' : 'Other' }[m[1]] || m[1];
  return `${n} ${m[2]}`;
}
const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const cors = { 'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'content-type' };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });

    if (req.method === 'POST' && (url.pathname === '/v' || url.pathname === '/collect')) {
      const origin = req.headers.get('origin');
      if (origin && origin !== env.ALLOWED_ORIGIN) return new Response(null, { status: 403 });
      let d; try { d = JSON.parse(await req.text()); } catch { return new Response(null, { status: 400, headers: cors }); }
      const ua = s(d.ua, 400) || '';
      if (/bot|crawl|spider|headless|preview|lighthouse/i.test(ua)) return new Response(null, { status: 204, headers: cors });
      const cf = req.cf || {};
      await env.DB.prepare(`INSERT INTO visits (type,visitor,session,is_returning,path,referrer,utm,ip,country,region,city,asn,org,lang,tz,screen,viewport,dpr,touch,dark,reduced_motion,platform,mobile,cores,memory,net,ua,browser,seconds,scroll)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(
        d.type === 'leave' ? 'leave' : 'view', s(d.visitor, 64), s(d.session, 64), bool(d.returning), s(d.path), s(d.referrer), s(d.utm, 80),
        req.headers.get('cf-connecting-ip'), cf.country ?? null, cf.region ?? null, cf.city ?? null, cf.asn ? String(cf.asn) : null, cf.asOrganization ?? null,
        s(d.lang, 20), s(d.tz, 60), s(d.screen, 20), s(d.viewport, 20), num(d.dpr), bool(d.touch), bool(d.dark), bool(d.reducedMotion),
        s(d.platform, 40), bool(d.mobile), num(d.cores), num(d.memory), s(d.net, 10), ua, browser(ua), num(d.seconds), num(d.scroll)).run();
      return new Response(null, { status: 204, headers: cors });
    }

    if (req.method === 'GET' && url.pathname === '/') {
      if (!env.VIEW_KEY || url.searchParams.get('key') !== env.VIEW_KEY) return new Response('Not found', { status: 404 });
      const q = (sql) => env.DB.prepare(sql).all().then((r) => r.results);
      const [totals, recent, countries, pages, refs] = await Promise.all([
        q(`SELECT COUNT(*) views, COUNT(DISTINCT visitor) visitors, ROUND(AVG(NULLIF(seconds,0))) avg_seconds FROM visits WHERE ts > datetime('now','-30 day')`),
        q(`SELECT ts,type,city,country,ip,browser,platform,screen,path,referrer,seconds,scroll,is_returning FROM visits ORDER BY id DESC LIMIT 100`),
        q(`SELECT country k, COUNT(DISTINCT visitor) n FROM visits GROUP BY 1 ORDER BY 2 DESC LIMIT 10`),
        q(`SELECT path k, COUNT(*) n FROM visits WHERE type='view' GROUP BY 1 ORDER BY 2 DESC LIMIT 10`),
        q(`SELECT COALESCE(referrer,'(direct)') k, COUNT(*) n FROM visits WHERE type='view' GROUP BY 1 ORDER BY 2 DESC LIMIT 10`),
      ]);
      const t = totals[0];
      const list = (title, rows) => `<h2>${title}</h2>` + rows.map((r) => `<div>${esc(r.k)} <b>${r.n}</b></div>`).join('');
      const html = `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Visits</title>
<style>body{font:14px system-ui;background:#0a0a09;color:#eee;margin:24px}h2{margin:24px 0 8px;color:#dbbf09}b{float:right;margin-left:16px}table{border-collapse:collapse;width:100%}td,th{padding:4px 8px;border-bottom:1px solid #333;text-align:left;white-space:nowrap}.g{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:24px}</style>
<h1>Last 30 days: ${t.views} events · ${t.visitors} visitors · avg ${t.avg_seconds ?? 0}s on page</h1>
<div class=g><div>${list('Countries', countries)}</div><div>${list('Pages', pages)}</div><div>${list('Referrers', refs)}</div></div>
<h2>Recent</h2><div style="overflow:auto"><table><tr><th>Time (UTC)<th>Type<th>Where<th>IP<th>Browser<th>OS<th>Screen<th>Page<th>From<th>Secs<th>Scroll%<th>Return
${recent.map((r) => `<tr><td>${esc(r.ts)}<td>${r.type}<td>${esc([r.city, r.country].filter(Boolean).join(', '))}<td>${esc(r.ip)}<td>${esc(r.browser)}<td>${esc(r.platform)}<td>${esc(r.screen)}<td>${esc(r.path)}<td>${esc(r.referrer)}<td>${r.seconds ?? ''}<td>${r.scroll ?? ''}<td>${r.is_returning ? 'yes' : ''}`).join('')}</table></div>`;
      return new Response(html, { headers: { 'content-type': 'text/html;charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
    }
    return new Response('Not found', { status: 404 });
  },
};
