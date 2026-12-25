'use strict';
// AllRates ადმინ პანელი. მონაცემები მოდის /api/admin/*-დან (მხოლოდ მფლობელი, მეილის კოდით).
(function () {
  const $ = id => document.getElementById(id);
  const isLocal = ['localhost', '127.0.0.1', ''].includes(location.hostname) || location.protocol === 'file:';
  const API = window.ALLRATES_API_ORIGIN || (isLocal ? 'http://localhost:3000' : 'https://allrates-backend.onrender.com');
  const token = () => localStorage.getItem('token') || sessionStorage.getItem('token') || '';

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = String(text); return e; };
  const MONTHS = ['იან', 'თებ', 'მარ', 'აპრ', 'მაი', 'ივნ', 'ივლ', 'აგვ', 'სექ', 'ოქტ', 'ნოე', 'დეკ'];
  const parts = v => {
    const d = new Date(v); if (!v || isNaN(d)) return null;
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tbilisi', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d).map(x => [x.type, x.value]));
    return { date: `${Number(p.day)} ${MONTHS[Number(p.month) - 1]} ${p.year}`, time: `${p.hour}:${p.minute}` };
  };
  const when = v => { const p = parts(v); return p ? `${p.date}, ${p.time}` : '—'; };
  const day = v => { const p = parts(v); return p ? p.date : '—'; };
  const ago = v => {
    if (!v) return '—';
    const s = (Date.now() - new Date(v).getTime()) / 1000;
    if (s < 60) return 'ახლახან'; if (s < 3600) return Math.floor(s / 60) + ' წთ წინ';
    if (s < 86400) return Math.floor(s / 3600) + ' სთ წინ'; if (s < 86400 * 30) return Math.floor(s / 86400) + ' დღის წინ';
    return day(v);
  };
  const TYPES = { company: 'კომპანია', official: 'ოფიციალური', market: 'საბაზრო', forex: 'Forex', crypto: 'კრიპტო', fuel: 'საწვავი', asset: 'აქტივი' };
  const SIDES = { buy: 'ყიდვა', sell: 'გაყიდვა', rate: 'კურსი' };
  function condition(a) {
    if (a.operator === 'pct') return `±${a.target}%` + (a.baseline != null ? ` (საწყისი ${a.baseline})` : '');
    return (a.operator === 'gt' ? '> ' : '< ') + a.target;
  }

  function toast(text) { const t = $('admToast'); t.textContent = text; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 3500); }

  async function api(path, body) {
    const r = await fetch(API + '/api/admin' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    let data = {}; try { data = await r.json(); } catch (_) { /* ignore */ }
    if (r.status === 403 && data.message === 'locked') { showGate(); throw new Error('შეიყვანე კოდი.'); }
    if (r.status === 404) { notAllowed(); throw new Error('Not found'); }
    if (!r.ok) throw new Error(data.message || 'მოთხოვნა ვერ შესრულდა.');
    return data;
  }

  function notAllowed() {
    document.querySelector('.adm').replaceChildren(el('div', 'adm-card adm-gate', 'გვერდი ვერ მოიძებნა.'));
  }

  async function start() {
    if (!token()) return notAllowed();
    const me = await api('/me');
    $('admWho').textContent = me.email; $('admGateEmail').textContent = me.email;
    if (me.unlocked) openPanel(); else showGate();
  }
  function showGate() { $('admGate').hidden = false; $('admTabs').hidden = true; $('admLock').hidden = true; document.querySelectorAll('.adm-view').forEach(v => { v.hidden = true; }); }
  function openPanel() { $('admGate').hidden = true; $('admTabs').hidden = false; $('admLock').hidden = false; tab('overview'); }

  $('admSend').onclick = async () => {
    $('admSend').disabled = true; $('admGateNote').textContent = '';
    try { await api('/code', {}); $('admCodeForm').hidden = false; $('admCode').focus(); $('admGateNote').textContent = 'კოდი გაიგზავნა. შეამოწმე მეილი.'; }
    catch (e) { $('admGateNote').textContent = e.message; }
    finally { $('admSend').disabled = false; }
  };
  $('admCodeForm').onsubmit = async e => {
    e.preventDefault();
    try { await api('/unlock', { code: $('admCode').value.trim() }); $('admCode').value = ''; openPanel(); }
    catch (err) { $('admGateNote').textContent = err.message; }
  };
  $('admLock').onclick = async () => { try { await api('/lock', {}); } catch (_) { /* ignore */ } showGate(); };

  const loaders = { overview: loadOverview, users: loadUsers, alerts: loadAlerts, audit: loadAudit };
  function tab(name) {
    document.querySelectorAll('#admTabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
    document.querySelectorAll('.adm-view').forEach(v => { v.hidden = v.dataset.view !== name; });
    loaders[name]().catch(e => toast(e.message));
  }
  document.querySelectorAll('#admTabs button').forEach(b => { b.onclick = () => tab(b.dataset.tab); });

  function stat(label, value, cls, sub) {
    const s = el('div', 'adm-stat ' + (cls || '')); s.append(el('span', null, label), el('b', null, value)); if (sub) s.append(el('small', null, sub)); return s;
  }
  async function loadOverview() {
    const o = await api('/overview');
    const box = $('admStats'); box.replaceChildren(
      stat('მომხმარებლები', o.users, 'blue', `ვერიფიცირებული ${o.verified}${o.blocked ? ' · დაბლოკილი ' + o.blocked : ''}`),
      stat('ახალი · 7 დღე', o.new7, 'green', `30 დღეში ${o.new30}`),
      stat('შესული · 7 დღე', o.login7, '', `30 დღეში ${o.login30}`),
      stat('აქტიური ალერტები', o.alertsActive, 'amber', `${o.alertUsers} მომხმარებელთან`),
      stat('ამოქმედებული ალერტები', o.alertsTriggered, '', `7 დღეში ${o.triggered7}`),
      stat('Watch List-ით', o.watchUsers, '', 'მომხმარებელი')
    );
    // რეგისტრაციები ბოლო 30 დღე
    const map = new Map((o.registrations || []).map(r => [r.day, r.n]));
    const days = []; for (let i = 29; i >= 0; i--) { const d = new Date(Date.now() - i * 864e5); days.push(d.toLocaleDateString('en-CA', { timeZone: 'Asia/Tbilisi' })); }
    const max = Math.max(1, ...days.map(d => map.get(d) || 0));
    $('admBars').replaceChildren(...days.map(d => { const n = map.get(d) || 0; const b = el('div'); b.style.height = (n / max * 100) + '%'; b.dataset.tip = `${d}: ${n}`; return b; }));
    $('admAxis').replaceChildren(el('span', null, day(days[0])), el('span', null, 'დღეს'));
    const types = o.alertsByType || []; const tmax = Math.max(1, ...types.map(t => t.n));
    $('admTypes').replaceChildren(...(types.length ? types.map(t => { const r = el('div'); const bar = el('i'); bar.style.width = (t.n / tmax * 140) + 'px'; r.append(el('span', null, TYPES[t.type] || t.type), bar, el('b', null, t.n)); return r; }) : [el('div', 'adm-empty', 'ალერტები ჯერ არ არის.')]));
  }

  let searchTimer = 0;
  $('admSearch').oninput = () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => loadUsers().catch(e => toast(e.message)), 300); };
  async function loadUsers() {
    const r = await api('/users?q=' + encodeURIComponent($('admSearch').value));
    $('admUserCount').textContent = r.users.length + ' მომხმარებელი';
    const body = $('admUserRows'); body.replaceChildren();
    for (const u of r.users) {
      const tr = el('tr', 'click'); tr.onclick = () => openUser(u.id);
      const who = el('td', 'user'); who.append(el('b', null, u.name || u.email));
      const sub = el('small', null, u.email);
      if (!u.verified) sub.append(el('span', 'adm-tag warn', 'დაუდასტურებელი'));
      if (u.status === 'blocked') sub.append(el('span', 'adm-tag bad', 'დაბლოკილი'));
      who.append(sub);
      const alerts = el('td', 'num');
      alerts.append(el('span', u.alertsActive ? 'adm-tag ok' : 'muted', u.alertsActive + ' აქტ.'));
      if (u.alertsTriggered) alerts.append(el('span', 'adm-tag blue', u.alertsTriggered + ' ამოქმ.'));
      tr.append(who, el('td', null, when(u.createdAt)), el('td', null, ago(u.lastLoginAt)), el('td', null, ago(u.lastActivity)), alerts, el('td', 'num', u.watchlist || '—'));
      body.append(tr);
    }
    if (!r.users.length) { const tr = el('tr'); const td = el('td', 'adm-empty', 'ვერაფერი მოიძებნა.'); td.colSpan = 6; tr.append(td); body.append(tr); }
  }

  async function loadAlerts() {
    const r = await api('/alerts'); const body = $('admAlertRows'); body.replaceChildren();
    for (const a of r.alerts) {
      const tr = el('tr', 'click'); tr.onclick = () => openUser(a.userId);
      const who = el('td', 'user'); who.append(el('b', null, a.userName || a.email), el('small', null, a.email));
      const st = a.status === 'active' ? el('span', 'adm-tag ok', 'აქტიური') : el('span', 'adm-tag blue', 'ამოქმედდა');
      const stTd = el('td'); stTd.append(st); if (a.triggeredAt) stTd.append(el('small', 'muted', ' ' + when(a.triggeredAt) + (a.triggeredRate != null ? ' · ' + a.triggeredRate : '')));
      tr.append(el('td', null, when(a.createdAt)), who, el('td', null, a.name), el('td', null, TYPES[a.type] || a.type), el('td', null, (SIDES[a.side] || a.side) + ' ' + condition(a)), stTd);
      body.append(tr);
    }
    if (!r.alerts.length) { const tr = el('tr'); const td = el('td', 'adm-empty', 'ალერტები ჯერ არ არის.'); td.colSpan = 6; tr.append(td); body.append(tr); }
  }

  const ACTIONS = { overview: 'მიმოხილვა', users: 'მომხმარებლები', user: 'მომხმარებლის ნახვა', alerts: 'ალერტები', 'code-sent': 'კოდი გაიგზავნა', 'code-wrong': 'არასწორი კოდი', unlocked: 'პანელი გაიხსნა', locked: 'პანელი ჩაიკეტა' };
  async function loadAudit() {
    const r = await api('/audit'); const body = $('admAuditRows'); body.replaceChildren();
    for (const e of r.entries) { const tr = el('tr'); tr.append(el('td', null, when(e.at)), el('td', null, e.admin), el('td', null, ACTIONS[e.action] || e.action), el('td', 'muted', e.target)); body.append(tr); }
  }

  function kv(pairs) { const box = el('div', 'adm-kv'); for (const [k, v] of pairs) { if (v == null || v === '') continue; box.append(el('span', null, k), el('div', null, v)); } return box; }
  async function openUser(id) {
    const d = await api('/users/' + encodeURIComponent(id)); const b = $('admDrawerBody'); b.replaceChildren();
    const a = d.account;
    $('admDrawerTitle').textContent = a.name || a.email;
    $('admDrawerSub').textContent = a.email + ' · დარეგისტრირდა ' + day(a.createdAt);
    b.append(el('h3', null, 'ანგარიში'), kv([['რეგისტრაცია', when(a.createdAt)], ['ბოლო შესვლა', when(a.lastLoginAt)], ['ელფოსტა', a.verified ? 'დადასტურებული' : 'დაუდასტურებელი'], ['სტატუსი', a.status === 'blocked' ? 'დაბლოკილი' : 'აქტიური'], ['Watch List განახლდა', d.dashboardUpdatedAt ? when(d.dashboardUpdatedAt) : '']]));
    b.append(el('h3', null, `ალერტები (${d.alerts.length})`));
    if (!d.alerts.length) b.append(el('div', 'adm-empty', 'ალერტები არ აქვს.'));
    for (const x of d.alerts) {
      const it = el('div', 'adm-item'); const left = el('div'); left.append(el('b', null, x.name), el('small', null, `${TYPES[x.type] || x.type} · ${SIDES[x.side] || x.side} ${condition(x)} · შეიქმნა ${when(x.createdAt)}`));
      const right = el('div', 'num'); right.append(x.status === 'active' ? el('span', 'adm-tag ok', 'აქტიური') : el('span', 'adm-tag blue', 'ამოქმედდა'));
      if (x.triggeredAt) right.append(el('small', null, when(x.triggeredAt) + (x.triggeredRate != null ? ' · ' + x.triggeredRate : '')));
      it.append(left, right); b.append(it);
    }
    b.append(el('h3', null, `Watch List (${d.watchlist.length})`));
    if (!d.watchlist.length) b.append(el('div', 'adm-empty', 'Watch List ცარიელია.'));
    for (const w of d.watchlist) { const it = el('div', 'adm-item'); const left = el('div'); left.append(el('b', null, w.title), el('small', null, [w.subtitle, w.category].filter(Boolean).join(' · '))); it.append(left, el('div', 'muted', w.value)); b.append(it); }
    $('admDrawer').hidden = false; $('admDrawer').scrollTop = 0;
  }
  $('admDrawerClose').onclick = () => { $('admDrawer').hidden = true; };
  document.addEventListener('keydown', e => { if (e.key === 'Escape') $('admDrawer').hidden = true; });

  start().catch(e => { if (e.message !== 'Not found') toast(e.message); });
})();
