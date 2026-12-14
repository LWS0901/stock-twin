/**
 * 공통 초기화: 샘플 데이터 표시, 상단 메뉴 스크롤 위치 표시
 */
window.markSample = function () {
  document.getElementById('sampleBadge').hidden = false;
  document.getElementById('sampleNote').hidden = false;
};
/* Plotly 공통 설정: 드래그 확대·스크롤 확대를 꺼서 모바일에서 차트 위로도 페이지가 스크롤되게 */
window.IS_NARROW = () => window.matchMedia('(max-width: 600px)').matches;
(function () {
  if (!window.Plotly) return;
  const wrap = fn => (gd, data, layout = {}, config = {}) =>
    fn(gd, data, Object.assign({ dragmode: false }, layout), Object.assign({ scrollZoom: false, displayModeBar: false, responsive: true }, config));
  Plotly.newPlot = wrap(Plotly.newPlot.bind(Plotly));
  Plotly.react = wrap(Plotly.react.bind(Plotly));
})();

/* 상단 메뉴: 현재 보이는 섹션 표시 (scroll-spy) */
(function () {
  const links = [...document.querySelectorAll('#partNav a')];
  const io = new IntersectionObserver(es => {
    es.forEach(e => { if (e.isIntersecting) links.forEach(a => a.setAttribute('aria-current', a.dataset.part === e.target.id)); });
  }, { rootMargin: '-45% 0px -50% 0px' });
  document.querySelectorAll('[data-section]').forEach(s => io.observe(s));
})();

/* 데이터 기준일: 마지막 거래일 종가와 데이터 생성 시각 표시 */
(function () {
  const D = window.COMPARE_DATA; if (!D || !D.dates) return;
  const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
  const fmt = iso => { const d = new Date(iso + 'T00:00:00'); return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일(${WEEK[d.getDay()]})`; };
  const last = D.dates[D.dates.length - 1];
  const ageDays = Math.floor((Date.now() - new Date(last + 'T00:00:00')) / 864e5);
  window.AS_OF = { last, label: fmt(last), updatedAt: D.updated_at || null };
  const top = document.getElementById('asOf'), foot = document.getElementById('asOfFooter');
  if (top) top.innerHTML = `<b>${fmt(last)} 종가 기준</b><span>매주 토요일 아침 업데이트</span>` +
    (ageDays > 9 ? '<span class="late">업데이트가 늦어지고 있어요</span>' : '');
  if (foot) foot.textContent = `시세 기준일 ${last}` + (D.updated_at ? `, 마지막 업데이트 ${D.updated_at} (KST)` : '');
})();
