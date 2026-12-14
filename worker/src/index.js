/**
 * Stock price proxy (Cloudflare Workers)
 *
 * Static hosting (GitHub Pages) cannot call Naver/Yahoo chart endpoints directly
 * because of CORS, so this worker fetches daily closes and returns them as JSON.
 *
 *   GET /?code=035720   KRX (6-char code, ETFs included)   -> Naver chart
 *   GET /?code=TSLA     US ticker                          -> Yahoo chart, Stooq as fallback
 *
 * Response: { code, name, market: 'KR' | 'US', currency, dates: string[], close: number[], source }
 *
 * Env:
 *   ALLOWED_ORIGIN  site origin allowed by CORS (e.g. https://<user>.github.io). Empty -> '*'.
 */

const DAYS = 1100;                 // ~3 years
const CACHE_SECONDS = 6 * 60 * 60; // edge cache TTL per symbol
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('Origin') || '';
    const allowed = (env && env.ALLOWED_ORIGIN) || '*';
    const cors = {
      'Access-Control-Allow-Origin': allowed === '*' ? '*' : (origin === allowed ? origin : allowed),
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Vary': 'Origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });

    const url = new URL(request.url);
    const raw = (url.searchParams.get('code') || '').trim().toUpperCase();
    const json = (obj, status = 200, extra = {}) =>
      new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors, ...extra } });

    if (!raw) return json({ error: 'code 파라미터가 필요해요. 예: ?code=035720 또는 ?code=TSLA' }, 400);
    const isKR = /^[0-9][0-9A-Z]{5}$/.test(raw);
    const isUS = /^[A-Z][A-Z0-9.\-]{0,9}$/.test(raw);
    if (!isKR && !isUS) return json({ error: '국내는 6자리 종목코드, 미국은 티커로 입력해주세요.' }, 400);

    // Serve from the edge cache when possible
    const cache = (typeof caches !== 'undefined') ? caches.default : null;
    const cacheKey = new Request(`https://price-cache.local/${raw}`);
    if (cache) {
      const hit = await cache.match(cacheKey);
      if (hit) return json(await hit.json(), 200, { 'X-Cache': 'HIT' });
    }

    try {
      const data = isKR ? await fetchKR(raw) : await fetchUS(raw);
      data.name = String(data.name || raw).replace(/[<>&"'`]/g, '').trim().slice(0, 40) || raw;   // 화면에 그대로 쓰이는 값
      if (!data.close.length) return json({ error: `${raw} 시세를 찾지 못했어요. 종목코드를 확인해주세요.` }, 404);
      if (cache) {
        const toStore = new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json', 'Cache-Control': `max-age=${CACHE_SECONDS}` } });
        ctx && ctx.waitUntil ? ctx.waitUntil(cache.put(cacheKey, toStore)) : await cache.put(cacheKey, toStore);
      }
      return json(data, 200, { 'Cache-Control': `public, max-age=${CACHE_SECONDS}` });
    } catch (e) {
      console.error(raw, e);
      return json({ error: `${raw} 시세를 받아오지 못했어요. 잠시 뒤 다시 시도해주세요.` }, 502);
    }
  },
};

/* ---------------- KRX: Naver chart (XML) ---------------- */
async function fetchKR(code) {
  const r = await fetch(`https://fchart.stock.naver.com/sise.nhn?symbol=${code}&timeframe=day&count=${Math.round(DAYS * 0.7)}&requestType=0`,
    { headers: { 'User-Agent': UA, 'Referer': 'https://finance.naver.com/' } });
  if (!r.ok) throw new Error(`naver ${r.status}`);
  const buf = await r.arrayBuffer();
  const ascii = new TextDecoder('utf-8').decode(buf);          // price fields are ASCII, so utf-8 is safe here
  const dates = [], close = [];
  for (const m of ascii.matchAll(/data="(\d{8})\|[^|]*\|[^|]*\|[^|]*\|([\d.]+)\|/g)) {
    dates.push(`${m[1].slice(0, 4)}-${m[1].slice(4, 6)}-${m[1].slice(6, 8)}`);
    close.push(+m[2]);
  }
  let name = await fetchKRName(code);
  if (!name) {                                                   // fall back to the name in the EUC-KR chart payload
    try {
      const t = new TextDecoder('euc-kr').decode(buf);
      const m = t.match(/name="([^"]+)"/); if (m) name = m[1];
    } catch (_) { /* euc-kr decoder unavailable: keep the code as name */ }
  }
  return { code, name: name || code, market: 'KR', currency: 'KRW', dates, close, source: 'naver' };
}
async function fetchKRName(code) {
  try {
    const r = await fetch(`https://m.stock.naver.com/api/stock/${code}/basic`, { headers: { 'User-Agent': UA } });
    if (!r.ok) return null;
    const j = await r.json();
    return j.stockName || j.itemName || null;
  } catch (_) { return null; }
}

/* ---------------- US: Yahoo chart, Stooq fallback ---------------- */
async function fetchUS(ticker) {
  try {
    const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?range=3y&interval=1d&includeAdjustedClose=true`,
      { headers: { 'User-Agent': UA } });
    if (!r.ok) throw new Error(`yahoo ${r.status}`);
    const j = await r.json();
    const res = j.chart && j.chart.result && j.chart.result[0];
    if (!res || !res.timestamp) throw new Error('yahoo empty');
    const adj = (res.indicators.adjclose && res.indicators.adjclose[0].adjclose) || [];
    const raw = (res.indicators.quote && res.indicators.quote[0].close) || [];
    const q = res.timestamp.map((_, i) => adj[i] != null ? adj[i] : raw[i]);
    const off = (res.meta && res.meta.gmtoffset) || 0;
    const dates = [], close = [];
    res.timestamp.forEach((t, i) => {
      if (q[i] == null) return;
      dates.push(new Date((t + off) * 1000).toISOString().slice(0, 10));
      close.push(Math.round(q[i] * 100) / 100);
    });
    const name = (res.meta && (res.meta.longName || res.meta.shortName)) || ticker;
    return { code: ticker, name, market: 'US', currency: 'USD', dates, close, source: 'yahoo' };
  } catch (e) {
    const r = await fetch(`https://stooq.com/q/d/l/?s=${ticker.toLowerCase()}.us&i=d`, { headers: { 'User-Agent': UA } });
    if (!r.ok) throw new Error(`stooq ${r.status} (yahoo: ${e.message})`);
    const lines = (await r.text()).trim().split('\n').slice(1);
    const since = new Date(Date.now() - DAYS * 864e5).toISOString().slice(0, 10);
    const dates = [], close = [];
    for (const l of lines) {
      const c = l.split(',');
      if (c.length < 5 || c[0] < since || isNaN(+c[4])) continue;
      dates.push(c[0]); close.push(+c[4]);
    }
    return { code: ticker, name: ticker, market: 'US', currency: 'USD', dates, close, source: 'stooq' };
  }
}
