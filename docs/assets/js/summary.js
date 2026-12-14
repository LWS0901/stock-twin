/**
 * 검색 결과 요약 카드, 시장 지도에서 선택 종목 강조, 접힌 차트 리사이즈
 */
(function () {
  const ans = document.getElementById('answer');
  function renderAnswer() {
    const T = window.getTarget && window.getTarget(), rank = window.currentRanking, sim = window.currentSim;
    if (!T || !rank || !sim) return;
    const [a, b, c] = rank, W = window.currentW || 60;
    ans.innerHTML = `<div class="card-a"><p class="lab">최근 ${W}거래일, 시장 영향을 뺀 기준</p>
      <p class="top"><b>${a}</b><span>${josaWa(T)} 가장 닮은 종목, 닮은 정도 ${sim[a].toFixed(2)}</span></p>
      <div class="rest"><span class="muted">다음으로 닮은 종목</span>${[b, c].filter(Boolean).map((n, i) => `<button type="button" data-peer="${n}">${i + 2}위 ${n} ${sim[n].toFixed(2)}</button>`).join('')}</div>
      <a class="lnk go" href="#reveal">애니메이션으로 확인하기 →</a>
      ${T === (window.COMPARE_DATA || {}).target ? `<p class="aside">첫 화면이 ${T}인 이유요? 제가 물렸거든요.</p>` : ''}</div>`;
  }
  ans.addEventListener('click', e => {
    const p = e.target.closest('[data-peer]'); if (!p) return;
    window.dispatchEvent(new CustomEvent('peer-select', { detail: { k: p.dataset.peer } }));
  });
  window.addEventListener('ranking-updated', renderAnswer);
  renderAnswer();

  // 시장 지도: 선택 종목 강조
  const C = window.CLUSTER_DATA, note = document.getElementById('mapNote');
  let base = null;
  function highlight() {
    const gd = document.getElementById('clusterMap'); if (!C || !gd || !gd.data) return;
    if (base === null) base = gd.data.length;
    if (gd.data.length > base) Plotly.deleteTraces(gd, [...Array(gd.data.length - base).keys()].map(i => base + i));
    const T = window.getTarget(), p = C.points.find(q => q.name === T);
    if (!p) { note.textContent = `${josaEun(T)} 이 지도(코스피 시가총액 상위 ${C.n_stocks}개)에 없어요.`; return; }
    const label = (C.cluster_names && C.cluster_names[p.cluster]) || `군집 ${+p.cluster + 1}`;
    const mates = C.points.filter(q => q.cluster === p.cluster && q.name !== T).map(q => q.name);
    note.textContent = `${josaEun(T)} ${label}에 속해요. 같은 군집: ${mates.slice(0, 8).join(', ')}${mates.length > 8 ? ` 외 ${mates.length - 8}개` : ''}`;
    Plotly.addTraces(gd, { x: [p.x], y: [p.y], text: [T], mode: 'markers+text', textposition: 'top center', showlegend: false, hoverinfo: 'skip',
      textfont: { size: 15, color: '#000' }, marker: { size: 24, color: 'rgba(0,0,0,0)', line: { color: '#000', width: 3 } } });
  }
  // 군집 목록: 선택 종목이 속한 군집만 펼쳐 보여주고 나머지는 버튼으로
  const list = document.getElementById('clusterList'), more = document.getElementById('clusterMore');
  let showAll = false;
  function collapseClusters() {
    if (!C || !list) return;
    const p = C.points.find(q => q.name === window.getTarget());
    const items = [...list.querySelectorAll('.cluster')];
    items.forEach((el, i) => el.classList.toggle('is-target', p ? el.dataset.cluster === String(p.cluster) : i < 3));
    list.classList.toggle('collapsed', !showAll);
    more.textContent = showAll ? '접기' : `모든 군집 보기 (${items.length}개)`;
  }
  more.addEventListener('click', () => { showAll = !showAll; collapseClusters(); });
  window.addEventListener('target-change', collapseClusters);
  collapseClusters();

  window.addEventListener('target-change', highlight);
  highlight();

  // <details> 안의 차트는 펼칠 때 리사이즈
  document.getElementById('notesBox').addEventListener('toggle', e => {
    if (e.target.open) e.target.querySelectorAll('.js-plotly-plot').forEach(g => Plotly.Plots.resize(g));
  });
})();
