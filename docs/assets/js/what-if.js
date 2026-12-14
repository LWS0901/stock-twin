/**
 * "만약에 대신 샀다면": 매수일·금액 기준으로 대안 종목의 현재 평가금액 비교 (원화 환산)
 */
(function () {
  const D = window.COMPARE_DATA; if (!D) return;
  const dates = D.dates, N = dates.length, MK = D.market || {};
  const FONT = '"Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  const UP = '#D2362B', DOWN = '#1F4FB8', RULE = '#E4E7EF', cfg = { displayModeBar: false, responsive: true };
  const ffill = a => { const o = a.slice(); let l = null; for (let i = 0; i < o.length; i++) { if (o[i] == null) o[i] = l; else l = o[i]; } const f = o.find(v => v != null); for (let i = 0; i < o.length && o[i] == null; i++) o[i] = f; return o; };
  const fx = D.fx ? ffill(D.fx) : null;
  const cache = {};
  const KOSPI = '코스피 지수', SPX = 'S&P 500 (원화)';
  function krw(n) {                       // 원화 기준 가격 경로
    if (cache[n]) return cache[n];
    let a;
    if (n === KOSPI) a = ffill(D.kospi);
    else if (n === SPX) a = ffill(D.spy).map((v, i) => v * (fx ? fx[i] : 1));
    else a = ffill(D.stocks[n]).map((v, i) => MK[n] === 'US' && fx ? v * fx[i] : v);
    return (cache[n] = a);
  }
  const names = () => Object.keys(D.stocks).sort((a, b) => a.localeCompare(b, 'ko'));
  const dateEl = document.getElementById('wiDate'), amtEl = document.getElementById('wiAmt'), altEl = document.getElementById('wiAlt');
  dateEl.min = dates[0]; dateEl.max = dates[N - 2];
  dateEl.value = dates[Math.max(0, N - 1 - 250)];          // 기본값: 약 1년 전
  const st = { alt: SPX };
  const won = v => Math.round(v).toLocaleString('ko-KR') + '원';
  const man = a => a.map(v => v / 1e4);   // 차트 축은 만 원 단위
  const pct = v => (v > 0 ? '+' : '') + (v * 100).toFixed(1) + '%';
  const cls = v => v > 0 ? 'pos' : v < 0 ? 'neg' : '';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const listEl = document.getElementById('wiAltList'), chipsEl = document.getElementById('wiChips'), msgEl = document.getElementById('wiMsg');
  const ALIAS = { '코스피': KOSPI, 'KOSPI': KOSPI, '코스피지수': KOSPI, 'S&P500': SPX, 'S&P 500': SPX, 'SPX': SPX, 'SPY': SPX, '에스앤피': SPX };

  // 자동완성 목록과 빠른 선택 버튼 (시장 지수 + 요즘 닮은 종목 상위 3개)
  function fillAlt() {
    const T = window.getTarget(), top = (window.currentRanking || []).slice(0, 3);
    listEl.innerHTML = [KOSPI, SPX, ...names().filter(n => n !== T)].map(n => `<option value="${esc(n)}"></option>`).join('');
    if (st.alt === T || !(st.alt === KOSPI || st.alt === SPX || D.stocks[st.alt])) st.alt = SPX;
    chipsEl.innerHTML = '<span class="lab">빠른 선택</span>' + [KOSPI, SPX, ...top]
      .map(n => `<button type="button" data-alt="${esc(n)}" aria-pressed="${n === st.alt}">${esc(n)}</button>`).join('');
    altEl.value = st.alt;
  }
  function setAlt(n) { st.alt = n; msgEl.textContent = ''; fillAlt(); render(); }

  async function pickAlt(q) {
    q = q.trim(); if (!q) return;
    const alias = ALIAS[q.toUpperCase()] || ALIAS[q.replace(/\s+/g, '')] || (q === KOSPI || q === SPX ? q : null);
    if (alias) return setAlt(alias);
    msgEl.textContent = '찾는 중이에요…';
    try {
      const n = await window.findStock(q);
      if (n === window.getTarget()) { msgEl.textContent = '지금 비교 중인 종목과 같아요. 다른 종목을 넣어주세요.'; return; }
      setAlt(n);
    } catch (e) { msgEl.textContent = e.message; }
  }
  function render() {
    const T = window.getTarget();
    let i0 = dates.findIndex(d => d >= dateEl.value); if (i0 < 0 || i0 > N - 2) i0 = N - 2;
    const amt = Math.max(0, +amtEl.value || 0);
    const value = n => { const p = krw(n); return p.slice(i0).map(v => amt * v / p[i0]); };
    const cands = [...new Set([T, KOSPI, SPX, ...(window.currentRanking || []).slice(0, 5), st.alt])];
    const fin = Object.fromEntries(cands.map(n => { const p = krw(n); return [n, amt * p[N - 1] / p[i0]]; }));
    const order = cands.slice().sort((a, b) => fin[a] - fin[b]);
    Plotly.react('wiBars', [{
      type: 'bar', orientation: 'h', y: order, x: order.map(n => fin[n] / 1e4), customdata: order.map(n => fin[n]),
      marker: { color: order.map(n => n === T ? '#000' : n === st.alt ? '#60CDFF' : fin[n] >= amt ? 'rgba(210,54,43,.75)' : 'rgba(31,79,184,.75)') },
      text: order.map(n => pct(fin[n] / amt - 1)), textposition: 'outside', cliponaxis: false,
      hovertemplate: '%{y}<br>%{customdata:,.0f}원<extra></extra>',
    }], { font: { family: FONT, size: 12 }, paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)', margin: { l: 110, r: 60, t: 8, b: 36 },
      xaxis: { gridcolor: RULE, tickformat: ',.0f', ticksuffix: '만', nticks: IS_NARROW() ? 4 : 7, zeroline: false }, yaxis: { automargin: true },
      shapes: [{ type: 'line', x0: amt / 1e4, x1: amt / 1e4, yref: 'paper', y0: 0, y1: 1, line: { color: '#929496', dash: 'dot' } }],
      hoverlabel: { font: { family: FONT }, bgcolor: '#fff' } }, cfg);
    const x = dates.slice(i0);
    Plotly.react('wiLine', [
      { x, y: man(value(KOSPI)), customdata: value(KOSPI), name: KOSPI, line: { color: '#929496', dash: 'dot', width: 1.4 }, hovertemplate: KOSPI + ' %{customdata:,.0f}원<extra></extra>' },
      { x, y: man(value(st.alt)), customdata: value(st.alt), name: st.alt, line: { color: '#1C8FD8', width: 2.4 }, hovertemplate: esc(st.alt) + ' %{customdata:,.0f}원<extra></extra>' },
      { x, y: man(value(T)), customdata: value(T), name: T, line: { color: '#000', width: 3 }, hovertemplate: esc(T) + ' %{customdata:,.0f}원<extra></extra>' },
    ], { font: { family: FONT, size: 12 }, paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)', margin: { l: 56, r: 16, t: 12, b: 36 },
      hovermode: 'x unified', legend: { orientation: 'h', y: 1.12, x: 0 },
      xaxis: { gridcolor: RULE, zeroline: false }, yaxis: { gridcolor: RULE, tickformat: ',.0f', ticksuffix: '만', zeroline: false },
      shapes: [{ type: 'line', xref: 'paper', x0: 0, x1: 1, y0: amt / 1e4, y1: amt / 1e4, line: { color: '#CCCCCC', dash: 'dot' } }],
      hoverlabel: { font: { family: FONT }, bgcolor: '#fff' } }, cfg);
    document.getElementById('wiLineNote').textContent = `${dates[i0]}에 ${won(amt)}을 넣은 뒤의 평가금액이에요. 점선이 처음 넣은 금액이에요.`;
    const a = fin[T], b = fin[st.alt], d = b - a;
    document.getElementById('wiText').innerHTML =
      `${dates[i0]}에 <b>${esc(T)}</b>에 ${won(amt)}을 넣었다면 ${window.AS_OF ? window.AS_OF.label + ' 종가 기준' : '지금'} <b class="${cls(a - amt)}">${won(a)}</b>(${pct(a / amt - 1)})예요. ` +
      `대신 <b>${esc(st.alt)}</b>에 넣었다면 <b class="${cls(b - amt)}">${won(b)}</b>(${pct(b / amt - 1)})로, ` +
      (Math.abs(d) < amt * 0.002 ? '거의 같았을 거예요.' : d > 0 ? `<b class="pos">${won(d)} 더 많았을</b> 거예요.` : `<b class="neg">${won(-d)} 적었을</b> 거예요.`);
  }
  dateEl.addEventListener('change', render); amtEl.addEventListener('change', render);
  document.getElementById('wiAltForm').addEventListener('submit', e => { e.preventDefault(); pickAlt(altEl.value); });
  chipsEl.addEventListener('click', e => { const b = e.target.closest('[data-alt]'); if (b) setAlt(b.dataset.alt); });
  window.addEventListener('target-change', () => { fillAlt(); render(); });
  window.addEventListener('stock-added', () => { fillAlt(); });
  window.addEventListener('ranking-updated', fillAlt);
  fillAlt(); render();
  document.getElementById('wiBars').on('plotly_click', ev => {
    const n = ev.points[0].y; if (n === window.getTarget()) return;
    setAlt(n);
  });
})();
