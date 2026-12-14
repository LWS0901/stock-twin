/**
 * 종목 선택: 검색·빠른 선택·URL 파라미터 처리, 목록에 없는 종목은 시세 프록시(Worker)로 조회해 데이터에 추가.
 * 이벤트: target-change(대상 종목 변경), stock-added(종목 추가)
 */
window.PRICE_API = (window.APP_CONFIG && window.APP_CONFIG.priceApi) || '';

window.josaWa = function (s) {
  const c = s.charCodeAt(s.length - 1);
  if (c >= 0xAC00 && c <= 0xD7A3) return s + ((c - 0xAC00) % 28 ? '과' : '와');
  return s + (/[013678]$/.test(s) ? '과' : '와');
};
window.josaEun = function (s) {
  const c = s.charCodeAt(s.length - 1);
  if (c >= 0xAC00 && c <= 0xD7A3) return s + ((c - 0xAC00) % 28 ? '은' : '는');
  return s + (/[013678]$/.test(s) ? '은' : '는');
};
(function () {
  const D = window.COMPARE_DATA; if (!D) return;
  D.codes = D.codes || {}; D.market = D.market || {}; D.custom = D.custom || {};
  const names = () => Object.keys(D.stocks);
  const byCode = () => Object.fromEntries(names().map(n => [String(D.codes[n] || '').toUpperCase(), n]));
  const isCode = q => /^[0-9][0-9A-Z]{5}$/.test(q) || /^[A-Z][A-Z0-9.\-]{0,9}$/.test(q);
  const input = document.getElementById('stockInput'), msg = document.getElementById('searchMsg');
  let T = names().includes(D.target) ? D.target : names()[0];
  window.getTarget = () => T;

  function fillList() {
    document.getElementById('stockList').innerHTML = names().sort((a, b) => a.localeCompare(b, 'ko'))
      .map(n => `<option value="${n.replace(/"/g, '&quot;')}">${D.codes[n] || ''} ${D.market[n] === 'US' ? '미국' : '국내'}</option>`).join('');
    const base = names().filter(n => !D.custom[n]), nUS = base.filter(n => D.market[n] === 'US').length, nAdd = Object.keys(D.custom).length;
    document.getElementById('universeNote').textContent =
      `미리 담아둔 국내 ${base.length - nUS}개, 미국 ${nUS}개 종목` + (nAdd ? `과 직접 추가한 ${nAdd}개` : '') +
      ` 중에서 비교해요. 목록에 없는 종목도 종목코드(국내 6자리, 미국 티커)로 넣으면 불러와요.`;
  }

  // 프록시에서 받은 시세를 universe 거래일에 정렬 (forward fill)
  function align(r) {
    const out = []; let j = 0;
    for (const d of D.dates) {
      while (j < r.dates.length && (r.market === 'US' ? r.dates[j] < d : r.dates[j] <= d)) j++;   // 미국: t-1 종가
      out.push(j > 0 ? r.close[j - 1] : null);
    }
    return out;
  }
  const loading = {};
  async function addStock(code, asPeer) {
    code = code.trim().toUpperCase();
    if (!/^[0-9][0-9A-Z]{5}$|^[A-Z][A-Z0-9.\-]{0,9}$/.test(code)) throw new Error('국내는 6자리 종목코드, 미국은 티커로 입력해주세요.');
    const known = byCode()[code]; if (known) return known;
    if (!window.PRICE_API) throw new Error('목록에 없는 종목이에요. 실시간 조회가 아직 설정되지 않아서, 미리 담아둔 종목만 고를 수 있어요.');
    if (loading[code]) return loading[code];
    return (loading[code] = (async () => {
      const r = await fetch(`${window.PRICE_API.replace(/\/$/, '')}/?code=${encodeURIComponent(code)}`);
      const j = await r.json().catch(() => ({}));
      if (!r.ok || j.error) throw new Error(j.error || `${code} 시세를 받아오지 못했어요.`);
      const a = align(j), valid = a.filter(v => v != null).length;
      if (valid < 60) throw new Error(`${j.name || code}은(는) 비교할 수 있는 거래일이 ${valid}일뿐이에요. 상장한 지 얼마 안 된 종목은 비교가 어려워요.`);
      // 외부 시세 API가 준 이름이라 화면에 넣기 전에 HTML 특수문자를 지운다.
      let name = String(j.name || code).replace(/[<>&"'`]/g, '').trim().slice(0, 40) || code; if (D.stocks[name] && D.codes[name] !== code) name = `${name} (${code})`;
      D.stocks[name] = a; D.market[name] = j.market; D.codes[name] = code; D.custom[name] = true;
      window.dispatchEvent(new CustomEvent('stock-added', { detail: { name } }));
      fillList(); updateUrl();
      return name;
    })().finally(() => { delete loading[code]; }));
  }
  window.addStock = addStock;

  function updateUrl() {
    const u = new URL(location.href);
    u.searchParams.set('s', D.codes[T] || T);
    const extra = Object.keys(D.custom).filter(n => n !== T).map(n => D.codes[n]);
    if (extra.length) u.searchParams.set('add', extra.join(',')); else u.searchParams.delete('add');
    history.replaceState(null, '', u);
  }
  const picks = [D.target, 'NAVER', '삼성전자', 'SK하이닉스', '테슬라', '엔비디아'].filter((n, i, a) => names().includes(n) && a.indexOf(n) === i);
  const chips = document.getElementById('quickPicks');
  chips.innerHTML = picks.map(n => `<button type="button" data-pick="${n}">${n}</button>`).join('');
  function paint() {
    document.querySelectorAll('[data-t]').forEach(e => { e.textContent = e.dataset.t === 'wa' ? josaWa(T) : T; });
    chips.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.pick === T));
    input.value = T;
  }
  function setTarget(n, scroll) {
    T = n; paint(); msg.textContent = ''; updateUrl();
    window.dispatchEvent(new CustomEvent('target-change', { detail: { name: n } }));
    if (scroll) document.getElementById('part-compare').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  function resolve(q) {
    q = q.trim(); if (!q) return null;
    if (names().includes(q)) return q;
    const bc = byCode(); if (bc[q.toUpperCase()]) return bc[q.toUpperCase()];
    const low = q.toLowerCase(), hits = names().filter(n => n.toLowerCase().includes(low));
    if (hits.length === 1) return hits[0];
    const exact = hits.find(n => n.toLowerCase() === low); if (exact) return exact;
    if (isCode(q.toUpperCase())) return { code: q.toUpperCase() };
    return hits.length ? hits : null;
  }
  async function go(q, scroll) {
    const r = resolve(q);
    if (!r) { msg.textContent = `'${q}'은(는) 목록에 없어요. 종목코드(국내 6자리, 미국 티커)로 넣어보세요.`; return; }
    if (Array.isArray(r)) { msg.textContent = `여러 종목이 찾아졌어요: ${r.slice(0, 6).join(', ')}${r.length > 6 ? ' 등' : ''}. 하나를 골라주세요.`; return; }
    if (typeof r === 'string') return setTarget(r, scroll);
    msg.textContent = `${r.code} 시세를 불러오는 중이에요…`;
    try { setTarget(await addStock(r.code, false), scroll); }
    catch (e) { msg.textContent = e.message; }
  }
  // 다른 모듈에서 쓰는 종목 조회: 이름·코드 → 종목명 (목록에 없으면 프록시로 조회해 추가)
  window.findStock = async function (q) {
    const r = resolve(q);
    if (!r) throw new Error(`'${q}'은(는) 목록에 없어요. 종목코드(국내 6자리, 미국 티커)로 넣어보세요.`);
    if (Array.isArray(r)) throw new Error(`여러 종목이 찾아졌어요: ${r.slice(0, 6).join(', ')}${r.length > 6 ? ' 등' : ''}. 하나를 골라주세요.`);
    return typeof r === 'string' ? r : addStock(r.code, true);
  };

  document.getElementById('searchForm').addEventListener('submit', e => { e.preventDefault(); go(input.value, true); });
  chips.addEventListener('click', e => { const b = e.target.closest('[data-pick]'); if (b) setTarget(b.dataset.pick, true); });
  window.addEventListener('stock-added', fillList);
  fillList(); paint();

  // 공유 링크: ?s=<이름|코드>&add=<코드,코드>
  const qs = new URLSearchParams(location.search);
  window.addEventListener('load', async () => {
    for (const c of (qs.get('add') || '').split(',').filter(Boolean)) { try { await addStock(c, true); } catch (e) { msg.textContent = e.message; } }
    if (qs.get('s') && qs.get('s') !== T) await go(qs.get('s'), false);
  });
})();
