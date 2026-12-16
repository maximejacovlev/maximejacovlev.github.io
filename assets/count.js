/* Numbers count up once, by themselves, the first time they come into view. */
(() => {
'use strict';
if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
const DUR = 1700, ease = x => 1 - (1 - x) ** 4, jobs = new Map();
document.querySelectorAll('.step h3, .h, .facts dd, #backtest h3, .big:not(.kpis), .kpi b').forEach(el => {
  const nums = [];
  [...el.childNodes].filter(n => n.nodeType === 3 && /\d/.test(n.data)).forEach(n => {
    const f = document.createDocumentFragment();
    n.data.split(/(\d[\d,]*(?:\.\d+)?)/).forEach((s, i) => {
      if (i % 2 === 0) return f.append(s);
      // the final number keeps its place (and is what screen readers get); the moving one sits on top
      const box = document.createElement('span'), end = document.createElement('span'), live = document.createElement('span');
      box.style.cssText = 'position:relative;display:inline-block';
      end.style.opacity = 0;
      live.style.cssText = 'position:absolute;left:0;top:0';
      live.setAttribute('aria-hidden', 'true');
      end.textContent = s; box.append(end, live); f.append(box);
      const dec = (s.split('.')[1] || '').length, v = parseFloat(s.replace(/,/g, ''));
      const fmt = x => x.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: s.includes(',') });
      live.textContent = fmt(0);
      nums.push({ live, end, v, fmt });
    });
    n.replaceWith(f);
  });
  if (nums.length) jobs.set(el, { nums, seen: false });
});
function start(el) {
  const j = jobs.get(el), step = el.closest('.step');
  if (!j || !j.seen || (step && !step.classList.contains('on'))) return;
  jobs.delete(el); io.unobserve(el);
  const t0 = performance.now() + (step ? 180 : 80);
  requestAnimationFrame(function tick(t) {
    const p = Math.min(1, Math.max(0, (t - t0) / DUR));
    for (const n of j.nums) {
      if (p < 1) n.live.textContent = n.fmt(n.v * ease(p));
      else n.end.parentNode.replaceWith(n.end.textContent);
    }
    if (p < 1) requestAnimationFrame(tick);
  });
}
const io = new IntersectionObserver(es => es.forEach(e => { const j = jobs.get(e.target); if (j) { j.seen = e.isIntersecting; start(e.target); } }), { threshold: .6, rootMargin: '0px 0px -8% 0px' });
const mo = new MutationObserver(ms => ms.forEach(m => m.target.querySelectorAll('h3').forEach(start)));
jobs.forEach((j, el) => { io.observe(el); const s = el.closest('.step'); if (s) mo.observe(s, { attributes: true, attributeFilter: ['class'] }); });
})();
