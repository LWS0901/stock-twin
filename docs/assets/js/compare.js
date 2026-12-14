/**
 * 상세 비교: 기간·계산 방식별 유사도 순위, 주가 비교, 이동 상관, 동시 급등락일, 비교 종목 추가
 */
(function () {
  const root = document.getElementById('detail');
  const D = window.COMPARE_DATA;
  if (!D) { root.querySelector('.wrap').innerHTML = '<p>data/universe.js를 불러오지 못했어요.</p>'; return; }
  if (D.sample) markSample();

  const UP = '#D2362B', DOWN = '#2457A8', INK = '#000000', MUTED = '#5B6676', RULE = '#E3E7EC', KAKAO = '#3BB5F0';
  const FONT = '"Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  const cfg = { displayModeBar: false, responsive: true };
  let T = window.getTarget();
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pct = v => (v > 0 ? '+' : '') + (v * 100).toFixed(2) + '%';
  const cls = v => v > 0 ? 'pos' : v < 0 ? 'neg' : '';

  /* ---------- 데이터 준비 ---------- */
  const dates = D.dates, N = dates.length;
  const ffill = a => { const o = a.slice(); let last = null; for (let i = 0; i < o.length; i++) { if (o[i] == null) o[i] = last; else last = o[i]; } let f = o.find(v => v != null); for (let i = 0; i < o.length && o[i] == null; i++) o[i] = f; return o; };
  const close = {}; for (const k in D.stocks) close[k] = ffill(D.stocks[k]);
  const kospi = ffill(D.kospi);
  const MK = D.market || {};
  const spy = D.spy ? ffill(D.spy) : kospi;
  const toRet = a => a.slice(1).map((v, i) => a[i] ? v / a[i] - 1 : 0);
  const rd = dates.slice(1), R = rd.length;
  const ret = {}; for (const k in close) ret[k] = toRet(close[k]);
  const mret = toRet(kospi), sret = toRet(spy);
  const isUS = k => MK[k] === 'US';
  const mOf = k => isUS(k) ? sret : mret;
  let peers = Object.keys(ret).filter(k => k !== T);
  const EV = () => ((D.events && !Array.isArray(D.events) && D.events[T]) || []);
  let evMap = Object.fromEntries(EV().map(e => [e.date, e.label]));

  const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
  // 피어슨 상관계수
  function corr(a, b) {
    const ma = mean(a), mb = mean(b); let sab = 0, saa = 0, sbb = 0;
    for (let i = 0; i < a.length; i++) { const x = a[i] - ma, y = b[i] - mb; sab += x * y; saa += x * x; sbb += y * y; }
    return saa && sbb ? sab / Math.sqrt(saa * sbb) : 0;
  }
  // 시장 수익률 m에 대한 단순회귀 잔차: r - (α + β·m)
  function resid(r, m) {
    const mr = mean(r), mm = mean(m); let c = 0, v = 0;
    for (let i = 0; i < r.length; i++) { c += (r[i] - mr) * (m[i] - mm); v += (m[i] - mm) ** 2; }
    const b = v ? c / v : 0, a = mr - b * mm;
    return r.map((x, i) => x - a - b * m[i]);
  }
  const sd = a => { const m = mean(a); return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1)); };
  const residFull = {}, sdFull = {};
  for (const k in ret) { residFull[k] = resid(ret[k], mOf(k)); sdFull[k] = sd(residFull[k]); }
  const z = (k, i) => residFull[k][i] / sdFull[k];

  // 최근 W거래일 유사도. mode='resid'면 시장 영향 제거 후 상관계수
  function simAt(W, mode) {
    const s = R - W, out = {};
    const t = mode === 'resid' ? resid(ret[T].slice(s), mOf(T).slice(s)) : ret[T].slice(s);
    for (const k of peers) { const p = mode === 'resid' ? resid(ret[k].slice(s), mOf(k).slice(s)) : ret[k].slice(s); out[k] = corr(t, p); }
    return out;
  }
  let fullSim = { resid: simAt(R, 'resid'), raw: simAt(R, 'raw') };

  /* ---------- 상태 ---------- */
  const st = { W: Math.min(D.recent || 60, R), mode: 'resid', sel: null, q: '', mk: 'all', ranking: [] };
  const winEl = document.getElementById('win');
  const qs = new URLSearchParams(location.search);
  if (+qs.get('w')) st.W = Math.max(20, Math.min(+qs.get('w'), R));
  if (qs.get('sel') && peers.includes(qs.get('sel'))) st.sel = qs.get('sel');
  winEl.max = Math.min(250, R); winEl.value = st.W;

  const base = extra => Object.assign({
    font: { family: FONT, color: INK, size: 12 }, paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)',
    margin: { l: 48, r: 16, t: 12, b: 36 }, hoverlabel: { font: { family: FONT }, bgcolor: '#fff', bordercolor: RULE },
    xaxis: { gridcolor: RULE, zeroline: false }, yaxis: { gridcolor: RULE, zeroline: false },
    legend: { orientation: 'h', y: 1.1, x: 0 },
  }, extra || {});
  const eventShapes = (x0, x1) => EV().filter(e => e.date >= x0 && e.date <= x1).map(e => ({
    type: 'line', xref: 'x', yref: 'paper', x0: e.date, x1: e.date, y0: 0, y1: 1, line: { color: KAKAO, width: 2 } }));
  // 일정 라벨: 오른쪽 끝 근처는 선 왼쪽에 붙이고, 글자 너비로 계산해 다른 라벨과 겹치면 한 줄 아래로 내린다.
  const labelW = t => [...t].reduce((a, c) => a + (/[\u3131-\uD79D]/.test(c) ? 11.5 : 7), 0) + 8;
  const eventNotes = (x0, x1) => {
    const gd = document.getElementById('priceChart'), sz = gd._fullLayout && gd._fullLayout._size;
    const W = sz ? sz.w : (gd.clientWidth || 700) - 70;
    const t0 = Date.parse(x0), span = Date.parse(x1) - t0, rows = [];
    return EV().filter(e => e.date >= x0 && e.date <= x1).map(e => {
      const f = (Date.parse(e.date) - t0) / span, x = f * W, w = labelW(e.label);
      const right = x + w > W;
      const box = right ? [x - w, x] : [x, x + w];
      let r = 0;
      while ((rows[r] || []).some(([a, c]) => box[0] < c + 4 && box[1] > a - 4)) r++;
      (rows[r] = rows[r] || []).push(box);
      return { x: e.date, y: 1 - r * .085, xref: 'x', yref: 'paper', text: e.label, showarrow: false, yanchor: 'top',
        xanchor: right ? 'right' : 'left', font: { size: 11, color: '#001C64' }, bgcolor: 'rgba(219,242,255,.95)', borderpad: 2 };
    });
  };

  /* ---------- 렌더링 ---------- */
  function renderRanking() {
    const s = simAt(st.W, st.mode), f = fullSim[st.mode];
    st.cur = s;
    st.ranking = peers.slice().sort((a, b) => s[b] - s[a]); window.currentRanking = st.ranking.slice(); window.currentSim = s; window.currentW = st.W; window.dispatchEvent(new Event('ranking-updated'));
    if (!st.sel || !st.ranking.includes(st.sel)) st.sel = st.ranking[0];
    const list = st.ranking.map((k, i) => ({ k, i })).filter(o => (!st.q || o.k.includes(st.q)) && (st.mk === 'all' || (st.mk === 'US') === isUS(o.k)));
    document.getElementById('rankList').innerHTML = list.map(({ k, i }) => {
      const v = s[k], fv = f[k], isNew = v - fv >= 0.15;
      return `<li><button type="button" data-k="${esc(k)}" aria-pressed="${k === st.sel}">
        <span class="no">${i + 1}</span>
        <span class="mid"><span class="nm"><span class="tag ${isUS(k) ? 'us' : 'kr'}">${isUS(k) ? '미국' : '국내'}</span>${D.custom && D.custom[k] ? '<span class="tag add">추가</span>' : ''}<span class="tx" title="${esc(k)}">${esc(k)}</span></span>
          <span class="sub"><span class="bar"><i style="width:${Math.max(0, v) * 100}%"></i><b style="left:${Math.max(0, Math.min(1, fv)) * 100}%"></b></span><span class="new"${isNew ? ' title="최근 기간에 전체 기간보다 0.15 이상 더 닮음">요즘 닮아짐' : ' aria-hidden="true">'}</span></span></span>
        <span class="val">${v.toFixed(2)}</span></button></li>`;
    }).join('') || '<li style="padding:.6rem 1rem;color:#5B6676">찾는 종목이 목록에 없어요.</li>';
    const nUS = peers.filter(isUS).length;
    document.getElementById('rankTitle').textContent = `닮은 종목 순위 (국내 ${peers.length - nUS}개, 미국 ${nUS}개)`;
    const s0 = rd[R - st.W];
    document.getElementById('winOut').textContent = `${st.W}거래일`;
    document.getElementById('winDates').textContent = `${s0} ~ ${rd[R - 1]}`;
  }

  function renderPair() {
    const k = st.sel, s = R - st.W, i0 = s; // 수익률 인덱스 기준 시작점
    const v = st.cur[k], fv = fullSim[st.mode][k], rank = st.ranking.indexOf(k) + 1;
    document.getElementById('pairTitle').innerHTML = `<span class="k">${esc(T)}</span> 그리고 ${esc(k)}`;
    const diff = v - fv;
    document.getElementById('pairSub').innerHTML =
      `선택한 기간의 닮은 정도는 <strong>${v.toFixed(2)}</strong>로 ${rank}위예요. 전체 기간(${fv.toFixed(2)})보다 ` +
      (Math.abs(diff) < 0.05 ? '거의 같아요.' : diff > 0 ? `<strong class="pos">${diff.toFixed(2)} 높아서</strong> 요즘 더 닮아졌어요.` : `<strong class="neg">${(-diff).toFixed(2)} 낮아서</strong> 요즘은 덜 닮았어요.`) +
      (isUS(k) !== isUS(T) ? ' 한국과 미국은 장 시간이 달라서, 미국 종목은 전날 종가로 맞춰 비교했어요.' : '');
    document.getElementById('peerHead').textContent = k;

    // 주가 비교 (시작일 = 100)
    const px = dates.slice(i0), b = (a) => { const s0 = a[i0]; return a.slice(i0).map(x => x / s0 * 100); };
    const x0 = px[0], x1 = px[px.length - 1];
    Plotly.react('priceChart', [
      { x: px, y: b(kospi), name: '코스피', line: { color: '#8C96A3', dash: 'dot', width: 1.4 }, hovertemplate: '코스피 %{y:.1f}<extra></extra>' },
      { x: px, y: b(close[k]), name: isUS(k) ? k + ' (전날 미국 종가)' : k, line: { color: DOWN, width: 2 }, hovertemplate: esc(k) + ' %{y:.1f}<extra></extra>' },
      { x: px, y: b(close[T]), name: T, line: { color: INK, width: 3 }, hovertemplate: esc(T) + ' %{y:.1f}<extra></extra>' },
    ], base({ hovermode: 'x unified', xaxis: { range: [x0, x1], gridcolor: RULE, zeroline: false }, shapes: eventShapes(x0, x1), annotations: innerWidth > 640 ? eventNotes(x0, x1) : [] }), cfg);

    // 이동 상관계수 (전체 기간)
    const Wr = Math.max(20, Math.min(st.W, 120));
    const a = st.mode === 'resid' ? residFull[T] : ret[T], c = st.mode === 'resid' ? residFull[k] : ret[k];
    const rx = [], ry = [];
    for (let i = Wr; i <= R; i++) { rx.push(rd[i - 1]); ry.push(corr(a.slice(i - Wr, i), c.slice(i - Wr, i))); }
    document.getElementById('rollNote').textContent = `${Wr}거래일씩 밀어가며 계산했어요. 회색 영역이 지금 선택한 기간이에요.`;
    Plotly.react('rollChart', [{ x: rx, y: ry, line: { color: UP, width: 2 }, hovertemplate: '%{x}<br>%{y:.2f}<extra></extra>', showlegend: false }],
      base({ yaxis: { range: [-1.1, 1.1], tickvals: [-1, -0.5, 0, 0.5, 1], gridcolor: RULE, zeroline: true, zerolinecolor: '#C4CBD4' },
        shapes: [{ type: 'rect', xref: 'x', yref: 'paper', x0: rd[s], x1: rd[R - 1], y0: 0, y1: 1, fillcolor: 'rgba(23,32,46,.06)', line: { width: 0 } },
                 ...eventShapes(rx[0], rx[rx.length - 1])] }), cfg);

    // 동시 급등락일: 잔차 z-score가 둘 다 1.5 이상, 같은 방향
    const rows = [];
    for (let i = R - 1; i >= s; i--) {
      const zt = z(T, i), zk = z(k, i);
      if (Math.abs(zt) >= 1.5 && Math.abs(zk) >= 1.5 && Math.sign(zt) === Math.sign(zk)) rows.push(i);
    }
    document.getElementById('coRows').innerHTML = rows.length ? rows.map(i => {
      const d = rd[i];
      return `<tr><td>${d}${evMap[d] ? `<span class="ev">${esc(evMap[d])}</span>` : ''}</td>
        <td class="${cls(ret[T][i])}">${pct(ret[T][i])}</td><td class="${cls(ret[k][i])}">${pct(ret[k][i])}</td>
        <td class="${cls(mret[i])}">${pct(mret[i])}</td></tr>`;
    }).join('') : `<tr class="empty-row"><td colspan="4">이 기간에는 두 종목이 같이 크게 움직인 날이 없어요. 비교 기간을 늘려보세요.</td></tr>`;

    root.querySelectorAll('#rankList button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k));
  }

  // 라벨 위치: 이름이 서로 겹치지 않게 위/아래/오른쪽/왼쪽 중 빈 자리를 고른다.
  // 플롯 크기는 직전 렌더의 _fullLayout을 쓰고, 첫 렌더에서는 요소 크기로 추정한다.
  const POS = ['top center', 'bottom center', 'middle right', 'middle left'];
  function labelPositions(xs, ys, order, lo, hi) {
    const el = document.getElementById('scatter'), sz = el._fullLayout && el._fullLayout._size;
    const W = sz ? sz.w : (el.clientWidth || 600) - 140, H = sz ? sz.h : (el.clientHeight || 420) - 80;
    const px = x => (x - lo) / (hi - lo) * W, py = y => (hi - y) / (hi - lo) * H;
    const textW = t => [...t].reduce((a, c) => a + (/[\u3131-\uD79D]/.test(c) ? 11 : 6.5), 0);
    const hit = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
    const dots = xs.map((x, i) => ({ x0: px(x) - 6, x1: px(x) + 6, y0: py(ys[i]) - 6, y1: py(ys[i]) + 6 }));
    const placed = [], out = xs.map(() => 'top center');
    order.forEach(({ i, label }) => {
      const x = px(xs[i]), y = py(ys[i]), w = textW(label), h = 14, g = 9;
      const boxes = [
        { x0: x - w / 2, x1: x + w / 2, y0: y - g - h, y1: y - g },
        { x0: x - w / 2, x1: x + w / 2, y0: y + g, y1: y + g + h },
        { x0: x + g, x1: x + g + w, y0: y - h / 2, y1: y + h / 2 },
        { x0: x - g - w, x1: x - g, y0: y - h / 2, y1: y + h / 2 },
      ];
      let best = 0, bestScore = Infinity;
      boxes.forEach((b, k) => {
        const outside = Math.max(0, -b.x0) + Math.max(0, b.x1 - W) + Math.max(0, -b.y0) + Math.max(0, b.y1 - H);
        const score = placed.reduce((a, p) => a + hit(b, p) * 10, 0)
          + dots.reduce((a, d, j) => a + (j === i ? 0 : hit(b, d)), 0) + outside * 200 + k;
        if (score < bestScore) { bestScore = score; best = k; }
      });
      placed.push(boxes[best]); out[i] = POS[best];
    });
    return out;
  }

  function renderScatter() {
    const f = fullSim[st.mode], s = st.cur;
    const xs = peers.map(k => f[k]), ys = peers.map(k => s[k]);
    const lo = Math.min(...xs, ...ys) - .05, hi = Math.max(...xs, ...ys) + .1;
    const n = IS_NARROW() ? 0 : 6, top = st.ranking.slice(0, n);
    const shown = [...new Set([st.sel, ...top].filter(k => k && peers.includes(k)))];
    const labels = peers.map(k => shown.includes(k) ? k : '');
    const order = shown.map(k => ({ i: peers.indexOf(k), label: k }));
    Plotly.react('scatter', [{
      x: xs, y: ys, text: peers, mode: 'markers+text', type: 'scatter', cliponaxis: false,
      texttemplate: labels, textposition: labelPositions(xs, ys, order, lo, hi),
      textfont: { size: 11, color: peers.map(k => k === st.sel ? INK : MUTED) },
      marker: { size: peers.map(k => k === st.sel ? 16 : 10), symbol: peers.map(k => isUS(k) ? 'diamond' : 'circle'), color: ys.map((y, i) => y - xs[i]),
        colorscale: [[0, DOWN], [0.5, '#D9DEE5'], [1, UP]], cmid: 0, line: { color: peers.map(k => k === st.sel ? INK : '#fff'), width: peers.map(k => k === st.sel ? 2 : 1) },
        showscale: !IS_NARROW(), colorbar: { title: { text: '요즘 더 닮음', side: 'right', font: { size: 11 } }, thickness: 10, len: .6, outlinewidth: 0 } },
      hovertemplate: '<b>%{text}</b><br>전체 기간 %{x:.2f}<br>선택 기간 %{y:.2f}<extra></extra>',
    }], base({ margin: { l: 56, r: 16, t: 24, b: 50 }, hovermode: 'closest',
      xaxis: { title: { text: '전체 기간 닮은 정도' }, range: [lo, hi], gridcolor: RULE, zeroline: false },
      yaxis: { title: { text: `최근 ${st.W}거래일 닮은 정도` }, range: [lo, hi], gridcolor: RULE, zeroline: false },
      shapes: [{ type: 'line', x0: lo, y0: lo, x1: hi, y1: hi, line: { color: '#AEB6C1', dash: 'dot' } }] }), cfg);
  }

  // 단독 급등락일: 대상 종목은 평소 변동(잔차 표준편차)의 2배 이상, 닮은 종목 상위 5개는 평균 1배 미만.
  // 조건을 만족하는 날이 없으면 기준을 1.5배로 낮춰 상위 5일을 보여준다.
  function renderSolo() {
    const look = Math.min(R - 1, Math.max(st.W, 120)), s = R - look, top5 = st.ranking.slice(0, 5);
    const days = [];
    for (let i = s; i < R; i++) {
      const zt = Math.abs(z(T, i)), zp = mean(top5.map(k => Math.abs(z(k, i))));
      days.push({ i, zt, zp, score: zt - zp });
    }
    let rows = days.filter(d => d.zt >= 2 && d.zp < 1), relaxed = false;
    if (!rows.length) { rows = days.filter(d => d.zt >= 1.5 && d.zp < d.zt / 2); relaxed = true; }
    rows = rows.sort((a, b) => b.score - a.score).slice(0, relaxed ? 5 : 8).sort((a, b) => b.i - a.i);
    document.getElementById('soloNote').textContent = rows.length
      ? `최근 ${look}거래일 중 ${T}만 평소 움직임의 ${relaxed ? '1.5' : '2'}배 넘게 움직이고, 닮은 종목 5개는 대체로 조용했던 날이에요.` +
        (relaxed ? ' 2배 기준을 만족하는 날이 없어서 기준을 조금 낮췄어요.' : '')
      : '닮은 종목들은 조용했는데 이 종목만 크게 움직인 날을 찾아요.';
    document.getElementById('soloRows').innerHTML = rows.length ? rows.map(({ i, zt }) => {
      const d = rd[i], avg = mean(top5.map(k => ret[k][i]));
      return `<tr><td>${d}${evMap[d] ? `<span class="ev">${esc(evMap[d])}</span>` : ''}</td>
        <td class="${cls(ret[T][i])}">${pct(ret[T][i])}</td><td>${zt.toFixed(1)}배</td><td class="${cls(avg)}">${pct(avg)}</td><td class="${cls(mret[i])} hide-sm">${pct(mret[i])}</td></tr>`;
    }).join('') : `<tr class="empty-row"><td colspan="5">최근 ${look}거래일 동안 ${T}만 따로 크게 움직인 날은 없었어요. 닮은 종목과 거의 같이 움직였다는 뜻이에요.</td></tr>`;
  }



  const all = () => { renderRanking(); renderPair(); renderScatter(); renderSolo(); };

  /* ---------- 이벤트 ---------- */
  let t;
  winEl.addEventListener('input', () => {
    st.W = +winEl.value;
    document.getElementById('winOut').textContent = `${st.W}거래일`;
    clearTimeout(t); t = setTimeout(all, 60);
  });
  root.querySelectorAll('.seg button[data-mode]').forEach(b => b.addEventListener('click', () => {
    st.mode = b.dataset.mode;
    root.querySelectorAll('.seg button[data-mode]').forEach(x => x.setAttribute('aria-pressed', x === b));
    all();
  }));
  root.querySelectorAll('.seg button[data-mk]').forEach(b => b.addEventListener('click', () => {
    st.mk = b.dataset.mk;
    root.querySelectorAll('.seg button[data-mk]').forEach(x => x.setAttribute('aria-pressed', x === b));
    renderRanking(); renderPair();
  }));
  document.getElementById('rankList').addEventListener('click', e => {
    const b = e.target.closest('button[data-k]'); if (!b) return;
    st.sel = b.dataset.k; renderPair(); renderScatter();
  });
  document.getElementById('q').addEventListener('input', e => { st.q = e.target.value.trim(); renderRanking(); renderPair(); });
  window.addEventListener('stock-added', e => {
    const k = e.detail.name; close[k] = ffill(D.stocks[k]); ret[k] = toRet(close[k]);
    residFull[k] = resid(ret[k], mOf(k)); sdFull[k] = sd(residFull[k]);
    peers = Object.keys(ret).filter(x => x !== T);
    fullSim = { resid: simAt(R, 'resid'), raw: simAt(R, 'raw') };
    all();
  });
  const addForm = document.getElementById('peerAdd'), addMsg = document.getElementById('peerMsg');
  addForm.addEventListener('submit', async e => {
    e.preventDefault();
    const inp = document.getElementById('peerCode'), code = inp.value.trim();
    if (!code) return;
    addMsg.textContent = '불러오는 중이에요…';
    try {
      const n = await window.addStock(code, true);
      st.sel = n; st.mk = 'all'; st.q = ''; document.getElementById('q').value = ''; inp.value = '';
      root.querySelectorAll('.seg button[data-mk]').forEach(x => x.setAttribute('aria-pressed', x.dataset.mk === 'all'));
      all(); addMsg.textContent = `비교 상대에 추가했어요: ${n} (순위 ${st.ranking.indexOf(n) + 1}위)`;
    } catch (err) { addMsg.textContent = err.message; }
  });
  window.addEventListener('target-change', e => {
    T = e.detail.name; peers = Object.keys(ret).filter(x => x !== T);
    fullSim = { resid: simAt(R, 'resid'), raw: simAt(R, 'raw') };
    evMap = Object.fromEntries(EV().map(x => [x.date, x.label]));
    st.sel = null; st.q = ''; document.getElementById('q').value = '';
    document.getElementById('eventNote').textContent = EV().length ? `하늘색 세로선은 ${T} 주요 일정이에요. 점선은 코스피예요.` : '점선은 코스피예요.';
    all();
  });
  document.getElementById('eventNote').textContent = EV().length ? `하늘색 세로선은 ${T} 주요 일정이에요. 점선은 코스피예요.` : '점선은 코스피예요.';
  window.addEventListener('peer-select', e => {
    const { k: pick, w } = e.detail;
    if (w) { st.W = Math.max(20, Math.min(w, R)); winEl.value = st.W; }
    st.mk = 'all'; st.q = ''; document.getElementById('q').value = '';
    root.querySelectorAll('.seg button[data-mk]').forEach(x => x.setAttribute('aria-pressed', x.dataset.mk === 'all'));
    if (peers.includes(pick)) st.sel = pick;
    all();
    document.getElementById('pairTitle').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  });
  all();
  document.getElementById('scatter').on('plotly_click', ev => {
    const k = ev.points[0].text; if (!k) return;
    st.sel = k; renderPair(); renderScatter();
    document.getElementById('pairTitle').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  });
})();
