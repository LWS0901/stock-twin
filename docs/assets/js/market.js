/**
 * 프로젝트 노트·시장 지도: 이상 거래 탐지(anomaly.js), 군집화·분산 포트폴리오(cluster.js) 시각화
 */
(function () {
  const A = window.ANOMALY_DATA, C = window.CLUSTER_DATA;
  const css = getComputedStyle(document.documentElement);
  const UP = css.getPropertyValue('--up').trim(), DOWN = css.getPropertyValue('--down').trim();
  const INK = '#000000', MUTED = '#5B6676', RULE = '#E3E7EC';
  const FONT = '"Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  const PALETTE = ['#2457A8', '#D2362B', '#2E8B6E', '#C98A12', '#7A4FB0', '#1C8FB8', '#B5487A', '#5E7A2A', '#8A5A3C', '#4A5568', '#D06A2E', '#3B6EDB'];
  const config = { displayModeBar: false, responsive: true };
  const base = (extra) => Object.assign({
    font: { family: FONT, color: INK, size: 13 },
    paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)',
    margin: { l: 56, r: 20, t: 16, b: 44 },
    hoverlabel: { font: { family: FONT }, bgcolor: '#fff', bordercolor: RULE },
    xaxis: { gridcolor: RULE, zeroline: false, linecolor: RULE },
    yaxis: { gridcolor: RULE, zeroline: false, linecolor: RULE },
  }, extra || {});
  const pct = (v, d = 1) => (v > 0 ? '+' : '') + (v * 100).toFixed(d) + '%';
  const sign = (v) => v > 0 ? 'pos' : v < 0 ? 'neg' : '';
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  if ((A && A.sample) || (C && C.sample)) markSample();

  /* ---------- 이상 거래 탐지 ---------- */
  if (A) {
    document.getElementById('factPeriod').textContent = `${A.start} ~ ${A.end}`;
    const n = A.anomalies.length;
    document.getElementById('heroCaption').textContent =
      `${A.name} 종가 위 빨간 점이 모델이 찾은 이상 거래일이에요. ${A.n_days.toLocaleString()}거래일 중 ${n}일이에요.`;
    document.getElementById('anomalySummary').textContent =
      `${A.name}의 ${A.n_days.toLocaleString()}거래일 중 ${n}일이 이상 거래일로 분류됐어요. 이상치 비율은 ${(A.contamination * 100).toFixed(0)}%로 정했어요.`;

    const ad = A.anomalies.slice().sort((a, b) => a.date.localeCompare(b.date));
    Plotly.newPlot('heroChart', [
      { x: A.dates, y: A.close, type: 'scatter', mode: 'lines', line: { color: INK, width: 1.6 },
        hovertemplate: '%{x}<br>종가 %{y:,.0f}<extra></extra>', name: '종가' },
      { x: ad.map(d => d.date), y: ad.map(d => d.close), type: 'scatter', mode: 'markers', name: '이상 거래일',
        marker: { color: UP, size: 11, line: { color: '#FFFFFF', width: 2 } },
        customdata: ad.map(d => [pct(d.ret, 2), pct(d.excess, 2), d.volx.toFixed(1)]),
        hovertemplate: '<b>%{x}</b><br>수익률 %{customdata[0]}<br>코스피 대비 %{customdata[1]}<br>거래량 평소의 %{customdata[2]}배<extra></extra>' },
    ], base({ showlegend: false, margin: { l: 56, r: 8, t: 8, b: 36 }, hovermode: 'closest',
              yaxis: { gridcolor: RULE, zeroline: false, tickformat: ',.0f' }, xaxis: { showgrid: false, linecolor: RULE } }), config);

    // 산점도: 거래량 비율(직전 20일 평균 대비)과 수익률을 종가·거래량에서 다시 계산
    const close = A.close, vol = A.volume;
    const xs = [], ys = [], ds = [], isA = [];
    for (let i = 20; i < close.length; i++) {
      let m = 0; for (let j = i - 20; j < i; j++) m += vol[j]; m /= 20;
      xs.push(Math.log(vol[i] / m)); ys.push(close[i] / close[i - 1] - 1); ds.push(A.dates[i]); isA.push(A.anomaly[i]);
    }
    const pick = (flag) => { const o = { x: [], y: [], t: [] }; xs.forEach((x, i) => { if (isA[i] === flag) { o.x.push(Math.exp(x)); o.y.push(ys[i]); o.t.push(ds[i]); } }); return o; };
    const nrm = pick(0), anm = pick(1);
    Plotly.newPlot('anomalyScatter', [
      { x: nrm.x, y: nrm.y, text: nrm.t, mode: 'markers', type: 'scatter', name: '정상',
        marker: { color: '#AEB6C1', size: 6, opacity: .7 }, hovertemplate: '%{text}<br>거래량 %{x:.1f}배<br>수익률 %{y:.2%}<extra></extra>' },
      { x: anm.x, y: anm.y, text: anm.t, mode: 'markers', type: 'scatter', name: '이상 거래일',
        marker: { color: UP, size: 11, line: { color: '#fff', width: 1.5 } }, hovertemplate: '<b>%{text}</b><br>거래량 %{x:.1f}배<br>수익률 %{y:.2%}<extra></extra>' },
    ], base({ legend: { orientation: 'h', y: 1.08, x: 0 }, margin: { l: 60, r: 20, t: 36, b: 50 },
              xaxis: { type: 'log', title: { text: '거래량 (직전 20일 평균 대비, 배)' }, gridcolor: RULE, zeroline: false },
              yaxis: { title: { text: '일간 수익률' }, tickformat: '.0%', gridcolor: RULE, zeroline: true, zerolinecolor: '#C4CBD4' } }), config);

    const rows = A.anomalies.map(d => `<tr>
        <td>${esc(d.date)}</td>
        <td class="${sign(d.ret)}">${pct(d.ret, 2)}</td>
        <td class="${sign(d.excess)}">${pct(d.excess, 2)}</td>
        <td>${d.volx.toFixed(1)}배</td>
      </tr>`);
    const tbody = document.getElementById('anomalyRows'), more = document.getElementById('moreRows');
    const LIMIT = 10;
    tbody.innerHTML = rows.slice(0, LIMIT).join('');
    if (rows.length > LIMIT) {
      more.hidden = false; more.textContent = `전체 ${rows.length}일 보기`;
      more.addEventListener('click', () => {
        const open = tbody.children.length > LIMIT;
        tbody.innerHTML = (open ? rows.slice(0, LIMIT) : rows).join('');
        more.textContent = open ? `전체 ${rows.length}일 보기` : '상위 10일만 보기';
      });
    }
  }

  /* ---------- 군집화 ---------- */
  if (C) {
    if (!A) document.getElementById('factPeriod').textContent = `${C.start} ~ ${C.end}`;
    document.getElementById('clusterIntro').textContent =
      `코스피 시가총액 상위 ${C.n_stocks}개 종목의 ${C.n_days}거래일 수익률로 종목 간 상관관계를 구하고, PCA로 핵심 움직임 패턴을 뽑은 뒤 K-means로 ${C.k}개 군집으로 나눴어요. 업종 정보는 모델에 주지 않았어요.`;

    const ids = [...new Set(C.points.map(p => p.cluster))].sort((a, b) => +a - +b);
    const label = (id) => (C.cluster_names && C.cluster_names[id]) || `군집 ${+id + 1}`;
    const color = (id) => PALETTE[ids.indexOf(id) % PALETTE.length];

    Plotly.newPlot('clusterMap', ids.map(id => {
      const pts = C.points.filter(p => p.cluster === id);
      return { x: pts.map(p => p.x), y: pts.map(p => p.y), text: pts.map(p => p.name), name: label(id),
        type: 'scatter', mode: C.points.length <= 40 ? 'markers+text' : 'markers', textposition: 'top center', textfont: { size: 10, color: MUTED },
        marker: { color: color(id), size: 10, line: { color: '#fff', width: 1 } },
        hovertemplate: '<b>%{text}</b><br>' + esc(label(id)) + '<extra></extra>' };
    }), base({ showlegend: !IS_NARROW(), legend: { orientation: 'h', y: -0.04, x: 0 }, margin: { l: 10, r: 10, t: 10, b: 10 }, hovermode: 'closest',
               xaxis: { visible: false }, yaxis: { visible: false } }), config);

    document.getElementById('clusterList').innerHTML = ids.map(id => {
      const pts = C.points.filter(p => p.cluster === id);
      return `<div class="cluster" data-cluster="${esc(id)}"><h4><i style="background:${color(id)}"></i>${esc(label(id))}<small>${pts.length}개</small></h4>
        <p>${pts.map(p => esc(p.name)).join(', ')}</p></div>`;
    }).join('');

    if (C.ari != null) {
      document.getElementById('ariText').textContent =
        `실제 업종 분류와 비교한 일치도(조정 랜드 지수)는 ${C.ari.toFixed(2)}예요. 0이면 무작위로 나눈 수준이고 1이면 업종과 완전히 같아요.`;
    }

    const L = C.corr.labels;
    Plotly.newPlot('corrHeatmap', [{
      z: C.corr.z, x: L, y: L, type: 'heatmap', zmin: -1, zmax: 1,
      colorscale: [[0, DOWN], [0.5, '#FFFFFF'], [1, UP]],
      colorbar: { thickness: 10, len: .6, outlinewidth: 0, tickfont: { size: 11 } },
      hovertemplate: '%{y} × %{x}<br>상관계수 %{z:.2f}<extra></extra>',
    }], base({ margin: { l: 90, r: 10, t: 10, b: 90 },
               xaxis: { tickfont: { size: 8 }, showgrid: false }, yaxis: { tickfont: { size: 8 }, showgrid: false, autorange: 'reversed' } }), config);

    const S = C.portfolio.series, names = Object.keys(S);
    const lineColor = (n, i) => n === '군집 분산' ? UP : n === '코스피' ? INK : '#8C96A3';
    Plotly.newPlot('portfolioChart', names.map((n, i) => ({
      x: C.portfolio.dates, y: S[n], name: n, type: 'scatter', mode: 'lines',
      line: { color: lineColor(n, i), width: n === '군집 분산' ? 2.4 : 1.6, dash: n === '코스피' ? 'dot' : 'solid' },
      hovertemplate: n + ' %{y:.2f}<extra></extra>' })),
      base({ legend: { orientation: 'h', y: 1.1, x: 0 }, margin: { l: 50, r: 20, t: 40, b: 36 }, hovermode: 'x unified',
             yaxis: { title: { text: '누적 (시작 = 1)' }, gridcolor: RULE, zeroline: false } }), config);

    document.getElementById('statsRows').innerHTML = C.stats.map(s => `<tr>
      <td>${esc(s.name)}</td><td class="${sign(s['연수익률'])}">${pct(s['연수익률'])}</td>
      <td>${(s['연변동성'] * 100).toFixed(1)}%</td><td class="neg">${(s['최대낙폭'] * 100).toFixed(1)}%</td>
      <td>${s['샤프(무위험0)'].toFixed(2)}</td></tr>`).join('');
    document.getElementById('picksText').textContent = '군집 분산 포트폴리오 종목: ' + C.picks.join(', ');
  }
})();
