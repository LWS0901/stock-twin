/**
 * 유사 종목 애니메이션: 전체 종목 선을 그린 뒤 유사도가 낮은 순서로 지우고 상위 N개만 남김 (SVG)
 */
(function () {
  const root = document.getElementById('reveal');
  const D = window.COMPARE_DATA;
  if (!D) { document.getElementById('revealStatus').textContent = 'data/universe.js를 불러오지 못했어요.'; return; }
  if (D.sample) markSample();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- 데이터 준비 ---------- */
  let T = window.getTarget(); const MK = D.market || {}, dates = D.dates;
  const ffill = a => { const o = a.slice(); let last = null; for (let i = 0; i < o.length; i++) { if (o[i] == null) o[i] = last; else last = o[i]; } const f = o.find(v => v != null); for (let i = 0; i < o.length && o[i] == null; i++) o[i] = f; return o; };
  const close = {}; for (const k in D.stocks) close[k] = ffill(D.stocks[k]);
  const toRet = a => a.slice(1).map((v, i) => a[i] ? v / a[i] - 1 : 0);
  const ret = {}; for (const k in close) ret[k] = toRet(close[k]);
  const mret = toRet(ffill(D.kospi)), sret = D.spy ? toRet(ffill(D.spy)) : mret;
  const R = mret.length, isUS = k => MK[k] === 'US', mOf = k => isUS(k) ? sret : mret;
  let peers = Object.keys(ret).filter(k => k !== T);
  const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
  const corr = (a, b) => { const ma = mean(a), mb = mean(b); let ab = 0, aa = 0, bb = 0; for (let i = 0; i < a.length; i++) { const x = a[i] - ma, y = b[i] - mb; ab += x * y; aa += x * x; bb += y * y; } return aa && bb ? ab / Math.sqrt(aa * bb) : 0; };
  const resid = (r, m) => { const mr = mean(r), mm = mean(m); let c = 0, v = 0; for (let i = 0; i < r.length; i++) { c += (r[i] - mr) * (m[i] - mm); v += (m[i] - mm) ** 2; } const b = v ? c / v : 0, a = mr - b * mm; return r.map((x, i) => x - a - b * m[i]); };
  function sim(W) { const s = R - W, t = resid(ret[T].slice(s), mOf(T).slice(s)), o = {}; for (const k of peers) o[k] = corr(t, resid(ret[k].slice(s), mOf(k).slice(s))); return o; }

  /* ---------- 상태 (URL 파라미터 반영) ---------- */
  const qs = new URLSearchParams(location.search);
  const st = { W: Math.min(+qs.get('w') || D.recent || 60, R), mk: qs.get('mk') || 'all', keep: 5 };
  root.querySelectorAll('[data-w]').forEach(b => { if (+b.dataset.w > R) b.dataset.w = R; });

  /* ---------- 그리기 ---------- */
  const svg = document.getElementById('revealSvg'), tip = document.getElementById('tip'), stage = document.getElementById('stage');
  const NS = 'http://www.w3.org/2000/svg';
  let VW = 1200, VH = 560, M = { l: 54, r: 190, t: 28, b: 40 };
  const el = (n, a = {}, p = svg) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); p.appendChild(e); return e; };
  const PAL = ['#D2362B', '#2457A8', '#2E8B6E', '#C97A00', '#7A4FB0', '#1C8FB8', '#B5487A', '#5E7A2A', '#8A5A3C', '#4A5568'];
  let timers = [], run = 0;
  const later = (fn, ms) => timers.push(setTimeout(fn, reduce ? 0 : ms));
  const status = h => document.getElementById('revealStatus').innerHTML = h;

  function play() {
    timers.forEach(clearTimeout); timers = []; run++;
    svg.innerHTML = ''; tip.style.opacity = 0;
    const narrow = stage.clientWidth < 640;
    [VW, VH, M] = narrow ? [440, 500, { l: 32, r: 112, t: 18, b: 32 }] : [1200, 560, { l: 54, r: 190, t: 28, b: 40 }];
    svg.setAttribute('viewBox', `0 0 ${VW} ${VH}`); svg.classList.toggle('narrow', narrow);
    const W = st.W, i0 = dates.length - 1 - W;           // 비교 구간 시작 인덱스 (가격 기준)
    const s = sim(W);
    const pool = peers.filter(k => st.mk === 'all' || (st.mk === 'US') === isUS(k));
    const order = pool.slice().sort((a, b) => s[a] - s[b]);  // 유사도 낮은 순
    const keepN = Math.min(st.keep, pool.length);
    const kept = order.slice(-keepN).reverse();               // 유사도 높은 순

    // 축 범위: 극단값(상·하위 2%)은 잘라내되 대상·잔존 종목은 항상 포함
    const series = k => close[k].slice(i0).map(v => v / close[k][i0] * 100);
    const all = [T, ...pool].map(k => [k, series(k)]);
    const vals = all.flatMap(([, a]) => a).sort((a, b) => a - b);
    const tv = series(T), must = [T, ...kept].flatMap(k => series(k));
    let lo = Math.min(vals[Math.floor(vals.length * .02)], ...must), hi = Math.max(vals[Math.floor(vals.length * .98)], ...must);
    const pad = (hi - lo) * .06; lo -= pad; hi += pad;
    const n = W + 1, X = i => M.l + i / (n - 1) * (VW - M.l - M.r), Y = v => M.t + (hi - v) / (hi - lo) * (VH - M.t - M.b);
    const path = a => a.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1)).join('');

    el('defs').innerHTML = `<clipPath id="clip"><rect x="${M.l}" y="${M.t - 4}" width="${VW - M.l - M.r + 2}" height="${VH - M.t - M.b + 8}"/></clipPath>`;
    const g = el('g', { class: 'grid' });
    const step = (hi - lo) > 60 ? 20 : (hi - lo) > 25 ? 10 : 5;
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) {
      el('line', { x1: M.l, x2: VW - M.r, y1: Y(v), y2: Y(v), class: v === 100 ? 'base100' : '' }, g);
      el('text', { x: M.l - 6, y: Y(v) + 4, 'text-anchor': 'end' }, g).textContent = v;
    }
    const d0 = dates[i0], d1 = dates[dates.length - 1];
    el('text', { x: M.l, y: VH - 14, class: 'xlab' }).textContent = d0;
    el('text', { x: VW - M.r, y: VH - 14, class: 'xlab', 'text-anchor': 'end' }).textContent = d1;

    const plot = el('g', { 'clip-path': 'url(#clip)' });
    const peerG = el('g', {}, plot), hitG = el('g', {}, plot), kG = el('g', {}, plot);
    const lines = {};
    for (const [k, a] of all) {
      if (k === T) continue;
      const d = path(a);
      const p = el('path', { d, class: 'peer', stroke: isUS(k) ? '#8FB0E3' : '#AEB6C1', 'stroke-width': 1.3, opacity: 0 }, peerG);
      const h = el('path', { d, class: 'hit off' }, hitG);
      h.dataset.k = k; lines[k] = { p, h };
    }
    const kd = path(tv);
    const glow = el('path', { d: kd, class: 'target-glow' }, kG);
    const kl = el('path', { d: kd, class: 'target-line' }, kG);
    const klbl = el('text', { x: VW - M.r + 8, y: Y(tv[tv.length - 1]) + 5, class: 'klbl', opacity: 0 });
    klbl.textContent = T;

    // stroke-dashoffset으로 선을 그려 나가는 효과
    const drawIn = (e, ms, delay = 0) => {
      const L = e.getTotalLength(); e.style.strokeDasharray = L; e.style.strokeDashoffset = reduce ? 0 : L;
      if (!reduce) later(() => { e.style.transition = `stroke-dashoffset ${ms}ms cubic-bezier(.4,0,.2,1)`; e.style.strokeDashoffset = 0; }, delay + 20);
    };

    // 1) 대상 종목을 먼저 굵게
    const myRun = run;
    status(`<b>${T}</b>의 최근 ${W}거래일 주가예요.`);
    drawIn(glow, 1100); drawIn(kl, 1100);
    later(() => klbl.setAttribute('opacity', 1), 900);

    // 2) 비교 종목 전체를 동시에
    later(() => {
      for (const k of pool) { const { p } = lines[k]; p.setAttribute('opacity', .55); drawIn(p, 1300); }
      const nUS = pool.filter(isUS).length;
      status(`비교할 종목 <b>${pool.length}개</b>를 한꺼번에 그렸어요.` + (st.mk === 'all' ? ` 국내 ${pool.length - nUS}개, 미국 ${nUS}개예요.` : ''));
    }, 1300);

    // 3) 유사도 낮은 종목부터 순서대로 제거
    const fadeStart = 3400, fadeSpan = Math.min(3600, 90 * order.length), toFade = order.slice(0, order.length - keepN);
    later(() => status(`${josaWa(T)} 덜 닮은 종목부터 지워요.`), fadeStart - 200);
    toFade.forEach((k, i) => later(() => {
      if (myRun !== run) return;
      lines[k].p.setAttribute('opacity', 0);
      const left = order.length - i - 1;
      status(`남은 종목 <b>${left}개</b><span style="margin-left:1rem">방금 지운 종목</span> ${k} (${s[k].toFixed(2)})`);
    }, fadeStart + i * fadeSpan / Math.max(1, toFade.length)));

    // 4) 상위 N개 강조 + 라벨
    later(() => {
      const ys = [];
      kept.forEach((k, i) => {
        const { p, h } = lines[k];
        p.setAttribute('stroke', PAL[i % PAL.length]); p.setAttribute('stroke-width', 2.6); p.setAttribute('opacity', 1);
        h.classList.remove('off');
        const a = series(k); ys.push({ k, i, y: Y(Math.max(lo, Math.min(hi, a[a.length - 1]))) });
      });
      // 오른쪽 라벨: 겹치지 않도록 최소 간격 유지
      const ky = Y(tv[tv.length - 1]); ys.push({ k: T, y: ky, fixed: true });
      ys.sort((a, b) => a.y - b.y);
      const gap = VW < 600 ? 14 : 18;
      for (let j = 1; j < ys.length; j++) if (ys[j].y - ys[j - 1].y < gap) ys[j].y = ys[j - 1].y + gap;
      klbl.setAttribute('y', ys.find(o => o.k === T).y + 5);
      ys.filter(o => o.k !== T).forEach(o => {
        const t = el('text', { x: VW - M.r + 8, y: o.y + 5, class: 'lbl', fill: PAL[o.i % PAL.length] });
        const nm = VW < 600 && o.k.length > 6 ? o.k.slice(0, 6) + '…' : o.k;
        t.innerHTML = `${o.i + 1}. ${nm.replace(/&/g, '&amp;').replace(/</g, '&lt;')} <tspan class="v">${s[o.k].toFixed(2)}</tspan>`;
        t.dataset.k = o.k; t.addEventListener('click', () => go(o.k));
        later(() => t.classList.add('on'), 60 + o.i * 120);
      });
      const top = kept[0];
      status((keepN === 1 ? `${josaWa(T)} 가장 닮은 종목만 남았어요.` : `${josaWa(T)} 가장 닮은 <b>${keepN}개</b>만 남았어요.`)
        + ` 1위 <b>${top}</b>${isUS(top) ? ' (미국)' : ''}, 닮은 정도 ${s[top].toFixed(2)}`);
    }, fadeStart + fadeSpan + 300);

    // 남은 선: 호버 툴팁, 클릭 시 상세 비교로 이동
    hitG.onmousemove = e => {
      const h = e.target.closest('.hit'); if (!h) return;
      const k = h.dataset.k, r = stage.getBoundingClientRect();
      Object.values(lines).forEach(o => o.p.classList.toggle('dim', o.h.classList.contains('off') ? false : o.p !== lines[k].p));
      tip.innerHTML = `<b>${k}</b><small>${isUS(k) ? '미국' : '국내'} 종목, 닮은 정도 ${s[k].toFixed(2)}</small><br><small>클릭하면 아래에서 자세히 비교</small>`;
      tip.style.left = Math.min(e.clientX - r.left + 14, r.width - 220) + 'px'; tip.style.top = (e.clientY - r.top + 14) + 'px'; tip.style.opacity = 1;
    };
    hitG.onmouseleave = () => { tip.style.opacity = 0; Object.values(lines).forEach(o => o.p.classList.remove('dim')); };
    hitG.onclick = e => { const h = e.target.closest('.hit'); if (h) go(h.dataset.k); };
  }
  const go = k => { window.dispatchEvent(new CustomEvent('peer-select', { detail: { k, w: st.W } })); };

  /* ---------- 컨트롤 ---------- */
  const setPressed = (sel, b) => root.querySelectorAll(sel).forEach(x => x.setAttribute('aria-pressed', x === b));
  root.querySelectorAll('[data-w]').forEach(b => {
    if (+b.dataset.w === st.W) setPressed('[data-w]', b);
    b.addEventListener('click', () => { st.W = +b.dataset.w; setPressed('[data-w]', b); play(); });
  });
  root.querySelectorAll('[data-mk]').forEach(b => {
    if (b.dataset.mk === st.mk) setPressed('[data-mk]', b);
    b.addEventListener('click', () => { st.mk = b.dataset.mk; setPressed('[data-mk]', b); play(); });
  });
  const keep = document.getElementById('keep');
  keep.addEventListener('input', () => { st.keep = +keep.value; document.getElementById('keepOut').textContent = keep.value + '개'; });
  keep.addEventListener('change', play);
  document.getElementById('play').addEventListener('click', play);
  window.addEventListener('target-change', e => { T = e.detail.name; peers = Object.keys(ret).filter(k => k !== T); if (started) play(); });
  window.addEventListener('stock-added', e => {
    const k = e.detail.name; close[k] = ffill(D.stocks[k]); ret[k] = toRet(close[k]);
    peers = Object.keys(ret).filter(x => x !== T);
  });

  // 화면에 들어올 때 최초 재생
  let started = false;
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); started = true; play(); } }, { threshold: .3 });
  io.observe(stage);
})();
