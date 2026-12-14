import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';

const ORIGIN = 'https://me.github.io';
const env = { ALLOWED_ORIGIN: ORIGIN };
let yahooDown = false;

// Upstream stubs: Naver chart XML, Naver name API, Yahoo chart JSON, Stooq CSV
globalThis.fetch = async (url) => {
  url = String(url);
  if (url.includes('fchart.stock.naver.com')) {
    const rows = ['20261210|31400|31900|31050|32000|1', '20261211|31500|31600|30200|30350|1'];
    return new Response(`<chartdata symbol="035720">${rows.map(r => `<item data="${r}" />`).join('')}</chartdata>`);
  }
  if (url.includes('m.stock.naver.com')) return Response.json({ stockName: '카카오' });
  if (url.includes('yahoo')) {
    if (yahooDown) return new Response('', { status: 429 });
    return Response.json({ chart: { result: [{ meta: { longName: 'Tesla, Inc.', gmtoffset: -18000 },
      timestamp: [1765375800, 1765462200], indicators: { quote: [{ close: [440.1, 445.5] }], adjclose: [{ adjclose: [440.1, null] }] } }] } });
  }
  if (url.includes('stooq')) return new Response('Date,Open,High,Low,Close,Volume\n2026-12-10,1,1,1,440.1,1\n2026-12-11,1,1,1,445.5,1\n');
  return new Response('', { status: 404 });
};

const call = async (query, { origin = ORIGIN, method = 'GET', e = env } = {}) => {
  const res = await worker.fetch(new Request(`https://w.dev/${query}`, { method, headers: { Origin: origin } }), e, {});
  return { res, body: method === 'OPTIONS' ? null : await res.json() };
};

beforeEach(() => { yahooDown = false; });

test('KRX code returns closes and Korean name', async () => {
  const { res, body } = await call('?code=035720');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), ORIGIN);
  assert.deepEqual(body.close, [32000, 30350]);
  assert.equal(body.name, '카카오');
  assert.equal(body.market, 'KR');
});

test('US ticker uses adjusted close and falls back to raw close', async () => {
  const { body } = await call('?code=tsla');
  assert.equal(body.source, 'yahoo');
  assert.deepEqual(body.close, [440.1, 445.5]);
});

test('falls back to Stooq when Yahoo fails', async () => {
  yahooDown = true;
  const { body } = await call('?code=TSLA');
  assert.equal(body.source, 'stooq');
  assert.equal(body.close.length, 2);
});

test('rejects invalid input', async () => {
  assert.equal((await call('?code=카카오')).res.status, 400);
  assert.equal((await call('')).res.status, 400);
});

test('handles CORS preflight and open origin', async () => {
  assert.equal((await call('?code=TSLA', { method: 'OPTIONS' })).res.status, 200);
  const { res } = await call('?code=TSLA', { origin: 'https://x.dev', e: {} });
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
});
