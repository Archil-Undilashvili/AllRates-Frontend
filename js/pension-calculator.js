// საპენსიო კალკულატორი — დაგროვებითი + სახელმწიფო პენსია
const LIFE = {
  m: [[50,24.4],[55,20.64],[60,17.16],[65,13.93],[70,11.06],[75,8.37],[80,5.88],[85,3.78],[90,2.6],[95,1.9],[100,1.4],[110,1.0]],
  f: [[50,31.0],[55,26.54],[60,22.16],[65,17.95],[70,13.97],[75,10.33],[80,7.11],[85,4.54],[90,3.0],[95,2.1],[100,1.5],[110,1.0]]
};
const AVG_WAGE_2026 = { m: 2836.0, f: 1901.8 };
const STATE_PENSION = { under70: 415, over70: 555 };
const PORT = { cons: 'კონსერვატიული', bal: 'დაბალანსებული', dyn: 'დინამიკური' };
const NOW_YEAR = new Date().getFullYear();
let sex = 'm', port = 'bal';
const $ = id => document.getElementById(id);

function lifeExp(sx, age) {
  const t = LIFE[sx];
  if (age <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) if (age <= t[i][0]) { const [a0, e0] = t[i-1], [a1, e1] = t[i]; return e0 + (e1 - e0) * (age - a0) / (a1 - a0); }
  return t[t.length-1][1];
}
function num(id) { const v = parseFloat($(id).value); return isFinite(v) ? v : 0; }
function fmt(v) { return Math.round(v).toLocaleString('en-US').replace(/,/g, ' ') + ' ₾'; }
function pct(v) { return (v * 100).toFixed(0) + '%'; }

function readInputs() {
  return { sex, age: Math.round(num('age')), retAge: Math.round(num('retAge')), self: $('empType').value === 'self',
    salary: num('salary'), g: num('growth') / 100, balance: num('balance'),
    r: { cons: num('rCons') / 100, bal: num('rBal') / 100, dyn: num('rDyn') / 100 },
    rPay: num('rPay') / 100, infl: num('infl') / 100, incState: $('incState').checked, mountain: $('mountain').checked };
}
function stateShare(ytdBefore, m) {
  let s = 0; const from = ytdBefore, to = ytdBefore + m;
  const part = (lo, hi, rate) => { const a = Math.max(from, lo), b = Math.min(to, hi); if (b > a) s += (b - a) * rate; };
  part(0, 24000, 0.02); part(24000, 60000, 0.01); return s;
}
function accumulate(inp, rAnnual, retAge) {
  const months = Math.max(0, (retAge - inp.age) * 12), rm = Math.pow(1 + rAnnual, 1/12) - 1;
  let PA = inp.balance, own = 0, emp = 0, st = 0, ownR = 0, empR = 0, stR = 0, monthly = inp.salary, ytd = 0;
  const years = [{ age: inp.age, PA, contrib: 0, salary: monthly }];
  for (let k = 0; k < months; k++) {
    if (k > 0 && k % 12 === 0) { monthly *= (1 + inp.g); ytd = 0; }
    const cOwn = monthly * (inp.self ? 0.04 : 0.02), cEmp = inp.self ? 0 : monthly * 0.02, cSt = stateShare(ytd, monthly);
    ytd += monthly;
    PA = PA * (1 + rm) + cOwn + cEmp + cSt;
    own += cOwn; emp += cEmp; st += cSt;
    const d = Math.pow(1 + inp.infl, (k + 1) / 12); ownR += cOwn / d; empR += cEmp / d; stR += cSt / d;
    if ((k + 1) % 12 === 0) years.push({ age: inp.age + (k + 1) / 12, PA, contrib: own + emp + st, salary: monthly });
  }
  const PAR = PA / Math.pow(1 + inp.infl, months / 12);
  return { PA, PAR, own, emp, st, ownR, empR, stR, income: PA - inp.balance - own - emp - st,
           incomeR: PAR - inp.balance - ownR - empR - stR, lastSalary: monthly, years, months };
}
function payout(inp, PA, retAge) {
  const rm = Math.pow(1 + inp.rPay, 1/12) - 1, rows = []; let bal = PA;
  for (let a = retAge; a <= 100 && bal > 1; a++) {
    const mp = bal / (lifeExp(inp.sex, a) * 12); rows.push({ age: a, mp, bal });
    for (let k = 0; k < 12; k++) bal = (bal - mp) * (1 + rm);
  }
  return rows;
}
const realOf = (inp, v, y) => v / Math.pow(1 + inp.infl, y);
function stateNominal(inp, age, y) {
  if (!inp.incState) return 0;
  if (age < (inp.sex === 'm' ? 65 : 60)) return 0;
  let base = age >= 70 ? STATE_PENSION.over70 : STATE_PENSION.under70;
  if (inp.mountain) base *= 1.2;
  return base * Math.pow(1 + inp.infl, y);
}
function scenario(inp, key, retAge) {
  const acc = accumulate(inp, inp.r[key], retAge), yrs = retAge - inp.age, pay = payout(inp, acc.PA, retAge);
  const funded0 = pay.length ? pay[0].mp : 0, st0 = stateNominal(inp, retAge, yrs);
  const avgWage = AVG_WAGE_2026[inp.sex] * Math.pow(1 + inp.g, Math.max(0, yrs + 1));
  return { key, acc, pay, yrs, funded0, st0, total0: funded0 + st0, lastSal: acc.lastSalary, lumpOK: funded0 <= 0.1 * avgWage, lumpLimit: 0.1 * avgWage };
}
const cell = (inp, v, y) => `${fmt(v)}<span class="sub">${fmt(realOf(inp, v, y))}</span>`;
const foot = (n) => `<tfoot><tr><td colspan="${n}">ზემოთ — რამდენს აიღებ იმ დროს; ქვემოთ — დღევანდელი ღირებულებით</td></tr></tfoot>`;

let chartState = null;
function niceStep(max, n) { const raw = max / n, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; }
function shortMoney(v) { if (v >= 1e6) return (v / 1e6).toFixed(v >= 1e7 ? 0 : 1).replace('.0', '') + ' მლნ'; if (v >= 10000) return Math.round(v / 1000) + ' ათ.'; return Math.round(v).toLocaleString('en-US').replace(/,/g, ' '); }
function round10(v) { return v >= 1000 ? Math.round(v / 10) * 10 : Math.round(v); }
const fmtR = v => round10(v).toLocaleString('en-US').replace(/,/g, ' ') + ' ₾';

function buildChartData(inp, sc) {
  const d = sc.acc.years, pts = [];
  let cumR = inp.balance;
  d.forEach((y, i) => {
    if (i > 0) cumR += (d[i].contrib - d[i-1].contrib) / Math.pow(1 + inp.infl, y.age - inp.age - 0.5);
    const yy = y.age - inp.age;
    pts.push({ age: Math.round(y.age), balN: y.PA, balR: realOf(inp, y.PA, yy), conR: i === 0 ? inp.balance : cumR, conN: inp.balance + y.contrib, mpN: null, mpR: null });
  });
  const last = pts[pts.length - 1];
  sc.pay.forEach((p, i) => {
    const yy = p.age - inp.age, st = stateNominal(inp, p.age, yy);
    const row = { age: p.age, balN: p.bal, balR: realOf(inp, p.bal, yy), conR: null, conN: null, mpN: p.mp + st, mpR: realOf(inp, p.mp + st, yy), fundN: p.mp };
    if (i === 0 && last && last.age === p.age) Object.assign(last, { mpN: row.mpN, mpR: row.mpR, fundN: row.fundN }); else pts.push(row);
  });
  return pts;
}

function drawChart(inp, sc, hoverIdx) {
  const cv = $('pension-chart'), dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
  const pts = chartState ? chartState.pts : buildChartData(inp, sc);
  const pad = { l: 70, r: 64, t: 18, b: 30 };
  const maxBal = Math.max(...pts.map(p => p.balR), 1), stepL = niceStep(maxBal, 4), topL = Math.ceil(maxBal * 1.05 / stepL) * stepL;
  const maxMp = Math.max(...pts.map(p => p.mpR || 0), 1), stepR = niceStep(maxMp, 4), topR = Math.ceil(maxMp * 1.1 / stepR) * stepR;
  const minA = pts[0].age, maxA = pts[pts.length - 1].age;
  const X = a => pad.l + (a - minA) / Math.max(1, maxA - minA) * (w - pad.l - pad.r);
  const Y = v => h - pad.b - v / topL * (h - pad.t - pad.b), Y2 = v => h - pad.b - v / topR * (h - pad.t - pad.b);
  c.font = '11px "Noto Sans Georgian", Inter, sans-serif'; c.lineWidth = 1;
  for (let v = 0; v <= topL + 1e-6; v += stepL) {
    const y = Y(v); c.strokeStyle = 'rgba(148,163,184,0.12)'; c.beginPath(); c.moveTo(pad.l, y); c.lineTo(w - pad.r, y); c.stroke();
    c.fillStyle = '#7dd3fc'; c.textAlign = 'right'; c.fillText(shortMoney(v) + ' ₾', pad.l - 10, y + 4);
  }
  for (let v = 0; v <= topR + 1e-6; v += stepR) { c.fillStyle = '#6ee7b7'; c.textAlign = 'left'; c.fillText(shortMoney(v) + ' ₾', w - pad.r + 10, Y2(v) + 4); }
  c.fillStyle = '#94a3b8'; c.textAlign = 'center';
  for (let a = Math.ceil(minA / 5) * 5; a <= maxA; a += 5) c.fillText(a, X(a), h - 9);
  const rx = X(inp.retAge);
  c.fillStyle = 'rgba(52,211,153,0.05)'; c.fillRect(rx, pad.t, w - pad.r - rx, h - pad.t - pad.b);
  c.strokeStyle = 'rgba(226,232,240,0.35)'; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(rx, pad.t); c.lineTo(rx, h - pad.b); c.stroke(); c.setLineDash([]);
  c.fillStyle = '#cbd5e1'; c.textAlign = 'left'; c.fillText('პენსიაზე გასვლა', rx + 6, pad.t + 10);
  const path = (sel, yf) => { const ps = pts.filter(p => sel(p) != null); c.beginPath(); ps.forEach((p, i) => { const x = X(p.age), y = yf(sel(p)); i ? c.lineTo(x, y) : c.moveTo(x, y); }); return ps; };
  // balance area
  const g = c.createLinearGradient(0, pad.t, 0, h - pad.b); g.addColorStop(0, 'rgba(56,189,248,0.28)'); g.addColorStop(1, 'rgba(56,189,248,0.02)');
  const bps = path(p => p.balR, Y); c.lineTo(X(bps[bps.length-1].age), Y(0)); c.lineTo(X(bps[0].age), Y(0)); c.closePath(); c.fillStyle = g; c.fill();
  path(p => p.balR, Y); c.strokeStyle = '#38bdf8'; c.lineWidth = 2.5; c.stroke();
  path(p => p.conR, Y); c.strokeStyle = '#f59e0b'; c.lineWidth = 2; c.setLineDash([6, 4]); c.stroke(); c.setLineDash([]);
  path(p => p.mpR, Y2); c.strokeStyle = '#34d399'; c.lineWidth = 2.5; c.stroke();
  chartState = { pts, X, Y, Y2, pad, w, h, inp };
  if (hoverIdx != null && pts[hoverIdx]) {
    const p = pts[hoverIdx], x = X(p.age);
    c.strokeStyle = 'rgba(226,232,240,0.5)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, pad.t); c.lineTo(x, h - pad.b); c.stroke();
    const dot = (y, col) => { c.beginPath(); c.arc(x, y, 4.5, 0, Math.PI * 2); c.fillStyle = col; c.fill(); c.lineWidth = 2; c.strokeStyle = '#0f172a'; c.stroke(); };
    dot(Y(p.balR), '#38bdf8'); if (p.conR != null) dot(Y(p.conR), '#f59e0b'); if (p.mpR != null) dot(Y2(p.mpR), '#34d399');
  }
  if (sc) cv.setAttribute('aria-label', `ანგარიშზე პენსიაზე გასვლისას დღევანდელი ღირებულებით ${fmtR(sc.acc.PAR)}`);
}

function showTip(ev) {
  if (!chartState) return;
  const { pts, X, w, inp } = chartState, cv = $('pension-chart'), rect = cv.getBoundingClientRect(), mx = ev.clientX - rect.left;
  let best = 0, bd = Infinity; pts.forEach((p, i) => { const d = Math.abs(X(p.age) - mx); if (d < bd) { bd = d; best = i; } });
  const p = pts[best], tip = $('pension-tip');
  const row = (col, label, v, sub, subLabel) => `<div class="r"><span><i style="background:${col}"></i>${label}</span><b>${fmtR(v)}</b></div>` + (sub != null ? `<div class="r"><span style="padding-left:14px">${subLabel}</span><b style="color:#94a3b8;font-weight:600">${fmtR(sub)}</b></div>` : '');
  tip.innerHTML = `<div class="t">${p.age} წელი · ${NOW_YEAR + p.age - inp.age}</div>` +
    row('#38bdf8', 'ანგარიშზე', p.balR, p.balN, 'იმ დროის ლარით') +
    (p.conR != null ? row('#f59e0b', 'შენატანები', p.conR, null) : '') +
    (p.mpR != null ? row('#34d399', 'პენსია / თვე', p.mpR, p.mpN, 'ხელზე აიღებ') : '') +
    `<div class="n">თანხები დღევანდელი ღირებულებით</div>`;
  tip.hidden = false;
  const tw = tip.offsetWidth, x = X(p.age);
  tip.style.left = (x + 14 + tw > w ? x - tw - 14 : x + 14) + 'px';
  drawChart(inp, null, best);
}

function render() {
  const inp = readInputs(), pensionAge = inp.sex === 'm' ? 65 : 60;
  $('retNote').textContent = `საპენსიო ასაკი: ${pensionAge} წელი`;
  if (inp.retAge < pensionAge) inp.retAge = pensionAge;
  if (inp.retAge <= inp.age) inp.retAge = Math.max(inp.age + 1, pensionAge);
  const sc = scenario(inp, port, inp.retAge), retYear = NOW_YEAR + sc.yrs, idx = Math.pow(1 + inp.infl, sc.yrs);

  $('portName').textContent = `— ${PORT[port]} პორტფელი`;
  $('kTotal').textContent = fmt(sc.total0);
  $('kTotalReal').textContent = `დღევანდელი ღირებულებით: ${fmt(realOf(inp, sc.total0, sc.yrs))}`;
  $('kFunded').textContent = fmt(sc.funded0); $('kFundedReal').textContent = `დღევანდელი ღირებ. ${fmt(realOf(inp, sc.funded0, sc.yrs))}`;
  $('kState').textContent = inp.incState ? fmt(sc.st0) : '—'; $('kStateReal').textContent = inp.incState ? `დღევანდელი ღირებ. ${fmt(realOf(inp, sc.st0, sc.yrs))}` : 'გამორთულია';
  $('explain').innerHTML = `პენსიაზე გახვალ <b>${retYear} წელს</b>. თეთრი ციფრი — რამდენს აიღებ ხელზე, <span class="today-c">მწვანე</span> — <span class="today-c">დღევანდელი ღირებულებით</span> (რამდენის ყიდვა შეიძლებოდა დღეს ამ თანხით). ${retYear} წელს დღევანდელი 100 ₾-ის ნივთი დაახლოებით ${Math.round(100 * idx)} ₾ ეღირება.`;
  $('kRepl').innerHTML = sc.lastSal > 0 ? `პენსია შეადგენს ბოლო ხელფასის <b>${pct(sc.total0 / sc.lastSal)}</b>-ს (ბოლო ხელფასი ${fmt(sc.lastSal)}, დღევანდელი ღირებულებით ${fmt(realOf(inp, sc.lastSal, sc.yrs))}).` : '';
  const ln = $('lumpNote'); ln.className = 'pension-note' + (sc.lumpOK ? ' ok' : '');
  ln.textContent = sc.lumpOK
    ? `თვიური დაგროვებითი პენსია საშუალო ხელფასის 10%-ზე (${fmt(sc.lumpLimit)}) ნაკლებია — შეგეძლება მთლიანი თანხის ერთიანად აღება.`
    : `ერთიანად აღება შეიძლება მხოლოდ თუ თვიური დაგროვებითი პენსია ≤ ${fmt(sc.lumpLimit)} (${retYear} წლის საშუალო ხელფასის 10%), ან სქემაში საპენსიო ასაკამდე ≤5 წლით ადრე გაწევრიანდი. ალტერნატივა: სადაზღვევო ანუიტეტი.`;

  const a = sc.acc;
  const items = [['შენი შენატანები', a.own, a.ownR, '#38bdf8'], ...(inp.self ? [] : [['დამსაქმებელი', a.emp, a.empR, '#a78bfa']]),
    ['სახელმწიფო', a.st, a.stR, '#34d399'], ['ინვესტიციის შემოსავალი', a.income, a.incomeR, '#fbbf24'],
    ...(inp.balance > 0 ? [['უკვე დაგროვებული', inp.balance, inp.balance, '#64748b']] : [])];
  $('kAcc').innerHTML = items.map(i => `<article><span><i style="background:${i[3]}"></i>${i[0]}</span><strong>${fmt(i[1])}</strong><em>დღევანდელი ღირებ. ${fmt(i[2])}</em></article>`).join('') +
    `<article class="total"><span>სულ დაგროვდება ${retYear} წლისთვის</span><strong>${fmt(a.PA)}</strong><em>დღევანდელი ღირებ. ${fmt(a.PAR)}</em></article>`;

  const m = inp.salary, own = m * (inp.self ? 0.04 : 0.02), emp = inp.self ? 0 : m * 0.02, stM = stateShare(0, m * 12) / 12, netLoss = inp.self ? own : own * 0.8;
  $('costRow').innerHTML = `<article><span>შენი შენატანი (${inp.self ? '4%' : '2%'})</span><strong>${fmt(own)}</strong></article>` +
    (inp.self ? '' : `<article><span>დამსაქმებლის შენატანი (2%)</span><strong>${fmt(emp)}</strong></article>`) +
    `<article><span>სახელმწიფოს შენატანი</span><strong>${fmt(stM)}</strong></article>` +
    `<article class="hl"><span>ანგარიშზე ირიცხება სულ</span><strong>${fmt(own + emp + stM)}</strong></article>`;
  $('costNote').textContent = inp.self ? `თვითდასაქმებული შენატანს (4%) თავად იხდის; სახელმწიფო დამატებით 2%-ს რიცხავს.`
    : `შენი შენატანი ${fmt(own)}-ია, მაგრამ ეს თანხა საშემოსავლო გადასახადით (20%) არ იბეგრება. ამიტომ ხელზე ასაღები ხელფასი მხოლოდ ${fmt(netLoss)}-ით გიმცირდება, ანგარიშზე კი ყოველთვიურად ${fmt(own + emp + stM)} ირიცხება.`;

  const scs = ['cons', 'bal', 'dyn'].map(k => scenario(inp, k, inp.retAge));
  $('portTable').innerHTML = `<thead><tr><th>პორტფელი</th><th>ამონაგები</th><th>დაგროვდება</th><th>პენსია/თვე</th></tr></thead><tbody>` +
    scs.map(s => `<tr class="${s.key === port ? 'is-selected' : ''}"><td>${PORT[s.key]}</td><td>${(inp.r[s.key]*100).toFixed(1)}%</td><td>${cell(inp, s.acc.PA, s.yrs)}</td><td>${cell(inp, s.total0, s.yrs)}</td></tr>`).join('') + '</tbody>';

  const ages = [...new Set([pensionAge, inp.retAge, inp.retAge + 2, inp.retAge + 5, 70].filter(x => x > inp.age && x >= pensionAge && x <= 75))].sort((x, y) => x - y);
  $('ageTable').innerHTML = `<thead><tr><th>ასაკი (წელი)</th><th>დაგროვდება</th><th>პენსია/თვე</th></tr></thead><tbody>` +
    ages.map(x => { const s = scenario(inp, port, x); return `<tr class="${x === inp.retAge ? 'is-selected' : ''}"><td>${x} (${NOW_YEAR + s.yrs})</td><td>${cell(inp, s.acc.PA, s.yrs)}</td><td>${cell(inp, s.total0, s.yrs)}</td></tr>`; }).join('') + '</tbody>';

  const show = sc.pay.filter(p => p.age === inp.retAge || p.age % 5 === 0).slice(0, 8);
  $('payTable').innerHTML = `<thead><tr><th>ასაკი (წელი)</th><th>დარჩენილი სიცოცხლე</th><th>დაგროვებითი / თვე</th><th>სახელმწიფო / თვე</th><th>ჯამი / თვე</th></tr></thead><tbody>` +
    show.map(p => { const y = p.age - inp.age, st = stateNominal(inp, p.age, y);
      return `<tr><td>${p.age} (${NOW_YEAR + y})</td><td>${lifeExp(inp.sex, p.age).toFixed(1)} წ.</td><td>${cell(inp, p.mp, y)}</td><td>${inp.incState ? cell(inp, st, y) : '—'}</td><td>${cell(inp, p.mp + st, y)}</td></tr>`; }).join('') + '</tbody>';

  $('yearTable').innerHTML = `<thead><tr><th>ასაკი (წელი)</th><th>თვიური ხელფასი</th><th>შენატანები (ჯამი)</th><th>ანგარიშზე</th></tr></thead><tbody>` +
    sc.acc.years.slice(1).map(y => { const yy = Math.round(y.age - inp.age); return `<tr><td>${Math.round(y.age)} (${NOW_YEAR + yy})</td><td>${cell(inp, y.salary, yy)}</td><td>${fmt(y.contrib)}</td><td>${cell(inp, y.PA, yy)}</td></tr>`; }).join('') + '</tbody>';

  chartState = null; $('pension-tip').hidden = true;
  drawChart(inp, sc);
}

function bindSeg(id, set) {
  document.querySelectorAll(`#${id} button`).forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll(`#${id} button`).forEach(x => x.classList.remove('active')); b.classList.add('active'); set(b.dataset.v); render();
  }));
}
bindSeg('sexSeg', v => { sex = v; $('retAge').value = v === 'm' ? 65 : 60; });
bindSeg('portSeg', v => { port = v; });
document.querySelectorAll('#pension-form input, #pension-form select').forEach(el => el.addEventListener('input', render));
window.addEventListener('resize', render);
$('pension-chart').addEventListener('mousemove', showTip);
$('pension-chart').addEventListener('mouseleave', () => { $('pension-tip').hidden = true; if (chartState) drawChart(chartState.inp, null, null); });
render();
