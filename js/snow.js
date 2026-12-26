// მთავარი გვერდის თოვა (სეზონური). გამოსართავად ამოიღე index.html-დან ამ ფაილის <script> ხაზი.
(() => {
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'ar-snow';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:999';
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, dpr = 1, flakes = [], raf = 0, last = 0;
  const count = () => Math.round(Math.min(110, Math.max(35, (w * h) / 16000)));
  const make = (top) => ({ x: Math.random() * w, y: top ? -10 : Math.random() * h, r: 0.8 + Math.random() * 2.4, vy: 18 + Math.random() * 42, sway: Math.random() * Math.PI * 2, vs: 0.4 + Math.random() * 0.9, a: 0.35 + Math.random() * 0.5 });
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = innerWidth; h = innerHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = count();
    while (flakes.length < n) flakes.push(make(false));
    flakes.length = n;
  }
  function frame(t) {
    const dt = Math.min(0.05, (t - (last || t)) / 1000); last = t;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#fff';
    for (const f of flakes) {
      f.sway += f.vs * dt;
      f.y += f.vy * dt;
      f.x += Math.sin(f.sway) * 12 * dt;
      if (f.y > h + 6) Object.assign(f, make(true));
      ctx.globalAlpha = f.a;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
    }
    raf = requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
    else if (!raf) { last = 0; raf = requestAnimationFrame(frame); }
  });
  addEventListener('resize', resize);
  resize();
  raf = requestAnimationFrame(frame);
})();
