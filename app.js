const KEY = 'steps-v2', AIKEY = 'steps-ai-pass';
const AI_URL = 'https://steps-ai.steps-ai.workers.dev';
const COLORS = ['#2E9E5B', '#2F7BD9', '#E0525E', '#E8871E', '#8A5CD6', '#1F9C9C', '#C9A100', '#7A746B'];
const TIMES = { morning: 'בוקר', day: 'במהלך היום', evening: 'ערב', any: 'בכל שעה' };
const tn = k => S.settings?.times?.[k] || TIMES[k];
const TIME_ORDER = ['morning', 'day', 'evening', 'any'];
const STATUS = { active: 'פעיל', mastered: 'הוטמע', later: 'לעתיד' };
const LETTERS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
const CHECK = '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
const ICON = d => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const PREV = ICON('m9 6 6 6-6 6'), NEXT = ICON('m15 6-6 6 6 6'), CLOSE = ICON('M6 6l12 12M18 6 6 18'), MORE = ICON('M5 12h.01M12 12h.01M19 12h.01'), UP = ICON('M12 19V5M6 11l6-6 6 6'), DOWN = ICON('M12 5v14M6 13l6 6 6-6');

let S = load();
let view = 'today', day = today(), draft = null, imp = null, popId = null;
let month = day.slice(0, 7), hMonth = month, statsId = null, noClick = 0, dragging = null;
let filt = { st: 'all', tm: 'all' }, filtOpen = false;

const $ = s => document.querySelector(s);
const main = $('#main'), veil = $('#veil'), sheet = $('#sheet');

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || { habits: [] }; } catch { return { habits: [] }; }
}
function save() { S.updatedAt = Date.now(); localStorage.setItem(KEY, JSON.stringify(S)); schedulePush(); }

// ---------- cloud sync ----------
let pushTimer = null, cloud = 'off';
const cloudOn = () => !!(AI_URL && localStorage.getItem(AIKEY));
async function api(path, opts = {}) {
  const r = await fetch(AI_URL + path, { ...opts, headers: { 'content-type': 'application/json', 'x-app-pass': localStorage.getItem(AIKEY) } });
  if (!r.ok) throw new Error(r.status);
  return r.json();
}
function setCloud(s) { cloud = s; if (view === 'settings') render(); }
function schedulePush() { if (!cloudOn()) return; clearTimeout(pushTimer); pushTimer = setTimeout(push, 1200); }
async function push() {
  try { await api('/data', { method: 'PUT', body: JSON.stringify({ data: S, updatedAt: S.updatedAt || Date.now() }) }); setCloud('ok'); }
  catch (e) { setCloud(e.message === '401' ? 'auth' : 'error'); }
}
async function pull() {
  if (!cloudOn()) return setCloud('off');
  try {
    const r = await api('/data');
    if (r.data && r.updatedAt > (S.updatedAt || 0)) { S = r.data; localStorage.setItem(KEY, JSON.stringify(S)); render(); setCloud('ok'); }
    else if (S.habits.length && (S.updatedAt || 0) > r.updatedAt || !r.data && S.habits.length) await push();
    else setCloud('ok');
  } catch (e) { setCloud(e.message === '401' ? 'auth' : 'error'); }
}
function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function dayStart() { return S.settings?.dayStart || 0; }
function today() { return iso(new Date(Date.now() - dayStart() * 36e5)); }
const addMonths = (ym, n) => iso(new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1)).slice(0, 7);
const monthName = ym => `${MONTHS[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;
function monthCells(ym) {
  const last = iso(new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0)), end = addDays(weekStart(last), 6), out = [];
  for (let d = weekStart(ym + '-01'); d <= end; d = addDays(d, 1)) out.push(d);
  return out;
}
function D(s) { return new Date(s + 'T12:00'); }
function addDays(s, n) { const d = D(s); d.setDate(d.getDate() + n); return iso(d); }
function dow(s) { return D(s).getDay(); }
function weekStart(s) { return addDays(s, -dow(s)); }
function between(a, b) { return Math.round((D(b) - D(a)) / 864e5); }
function fmt(s) { if (!s) return ''; const [y, m, d] = s.split('-'); return `${+d}.${+m}.${y.slice(2)}`; }
function longDate(s) { const d = D(s); return `יום ${DAYS[d.getDay()]}, ${d.getDate()} ב${MONTHS[d.getMonth()]}`; }
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const byId = id => S.habits.find(h => h.id === id);

function newHabit(f) {
  return {
    id: uid(), name: f.name, emoji: f.emoji || '🌱', color: f.color ?? S.habits.length % COLORS.length,
    freq: f.freq || { type: 'daily', times: 7 }, time: f.time || 'any', status: f.status || 'active',
    until: f.until || null, note: f.note || '', target: f.target || null, unit: f.unit || '', remind: f.remind || null,
    log: {}, created: today()
  };
}

function freqText(f) {
  if (f.type === 'daily') return 'כל יום';
  if (f.type === 'days') return f.days.length === 7 ? 'כל יום' : 'ימים ' + [...f.days].sort().map(i => LETTERS[i]).join(' ');
  return f.times === 1 ? 'פעם בשבוע' : `${f.times} פעמים בשבוע`;
}
// ---------- features (each can be switched off in "עוד") ----------
const FEATURES = {
  reminders: ['תזכורות', 'התראה בשעה שבחרת לכל הרגל, וסיכום ערב'],
  quantity: ['יעד כמותי', 'למשל 8 כוסות מים או 20 עמודים, לחיצה מוסיפה 1'],
  skip: ['דילוג', 'על הרגל אחד (החלקה הצידה) או על יום שלם. מחלה או חופשה לא פוגעים באחוזים וברצף'],
  streaks: ['רצפים 🔥', 'כמה ימים ברצף עמדת בהרגל'],
  sink: ['מה שבוצע יורד למטה', 'ההרגלים שנשארו לעשות תמיד בראש הרשימה'],
  trail: ['שבוע אחרון בכרטיס', 'שבע נקודות קטנות שמראות איך הלך בימים האחרונים'],
  nudge: ['לא מפספסים פעמיים', 'תזכורת עדינה בכרטיס אחרי יום אחד שהתפספס'],
  celebrate: ['חגיגה בסיום', 'קונפטי כשכל ההרגלים של היום הושלמו, וציון דרך כשהרגל מגיע ל-10, 25, 50, 100 פעמים']
};
const F = k => (S.settings?.features?.[k]) ?? (k !== 'streaks' && k !== 'sink');
function setFeature(k, on) { S.settings = S.settings || {}; S.settings.features = { ...(S.settings.features || {}), [k]: on }; save(); }

// log[d]: true = done, number = amount toward a target, 's' = skipped
const tgt = h => F('quantity') && h.target > 1 ? h.target : 1;
const amount = (h, d) => { const v = h.log[d]; return v === true ? tgt(h) : typeof v === 'number' ? v : 0; };
const isDone = (h, d) => amount(h, d) >= tgt(h);
// A rest day (e.g. every Saturday, from settings) counts like a day off; S.on[d] counts one anyway.
const isRest = d => (S.settings?.rest || []).includes(dow(d)) && !S.on?.[d];
const isOff = d => (F('skip') && !!S.off?.[d]) || isRest(d);
const scheduled = (h, d) => h.freq.type !== 'days' || h.freq.days.includes(dow(d));
const isSkip = (h, d) => (F('skip') && h.log[d] === 's') || isOff(d) || !scheduled(h, d);

function weekCount(h, d) {
  const s = weekStart(d); let c = 0;
  for (let i = 0; i < 7; i++) if (isDone(h, addDays(s, i))) c++;
  return c;
}
function activeOn(h, d) { return h.status === 'active' && (!h.until || d <= h.until); }
function metForWeek(h, d) { return h.freq.type === 'weekly' && !isDone(h, d) && weekCount(h, d) >= h.freq.times; }

function dayStats(d) {
  const items = S.habits.filter(h => activeOn(h, d) && d >= h.created && !metForWeek(h, d) && !isSkip(h, d));
  return { n: items.length, c: items.filter(h => isDone(h, d)).length };
}
function dayRatio(d) { const s = dayStats(d); return s.n ? Math.round(100 * s.c / s.n) : 0; }

function perfectStreak() {
  let n = 0, d = today();
  const s0 = dayStats(d); if (!(s0.n && s0.c === s0.n)) d = addDays(d, -1);
  for (let i = 0; i < 1000; i++, d = addDays(d, -1)) {
    if (isOff(d)) continue;
    const s = dayStats(d); if (!s.n || s.c < s.n) break; n++;
  }
  return n;
}

function streakCount(h) {
  const t = today();
  if (h.freq.type === 'weekly') {
    let n = 0, w = weekCount(h, t) >= h.freq.times ? t : addDays(t, -7);
    while (n < 200 && weekCount(h, w) >= h.freq.times) { n++; w = addDays(w, -7); }
    return n;
  }
  let n = 0, d = isDone(h, t) || isSkip(h, t) ? t : addDays(t, -1);
  for (let i = 0; i < 1000 && (isDone(h, d) || isSkip(h, d)); i++) { if (isDone(h, d)) n++; d = addDays(d, -1); }
  return n;
}
function streak(h) { const n = streakCount(h); return n < 2 ? '' : h.freq.type === 'weekly' ? `🔥 ${n} שבועות` : `🔥 ${n}`; }

function habitStats(h) {
  const t = today(), first = Object.keys(h.log).sort()[0], start = first && first < h.created ? first : h.created;
  let total = 0, best = 0, run = 0;
  for (const k in h.log) if (k <= t && isDone(h, k)) total++;
  if (h.freq.type === 'weekly') {
    for (let w = weekStart(start); w <= t; w = addDays(w, 7)) {
      if (weekCount(h, w) >= h.freq.times) best = Math.max(best, ++run); else if (w !== weekStart(t)) run = 0;
    }
  } else {
    for (let d = start; d <= t; d = addDays(d, 1)) {
      if (isDone(h, d)) best = Math.max(best, ++run); else if (!isSkip(h, d) && d !== t) run = 0;
    }
  }
  return { total, best };
}

function consistency(h) {
  const end = today();
  const start = h.created > addDays(end, -27) ? h.created : addDays(end, -27);
  const days = between(start, end) + 1;
  if (h.freq.type !== 'weekly') {
    let c = 0, n = 0;
    for (let i = 0; i < days; i++) { const d = addDays(start, i); if (isSkip(h, d) || (d === end && !isDone(h, d))) continue; n++; if (isDone(h, d)) c++; }
    return { pct: n ? Math.round(100 * c / n) : 0, days };
  }
  const weeks = Math.max(1, Math.ceil(days / 7)); let got = 0;
  for (let w = 0; w < weeks; w++) got += Math.min(h.freq.times, weekCount(h, addDays(end, -7 * w)));
  return { pct: Math.round(100 * got / (weeks * h.freq.times)), days };
}

// One missed day right after a done one: worth a gentle word before it becomes two.
function slipped(h) {
  if (h.freq.type === 'weekly' || isDone(h, today()) || isSkip(h, today())) return false;
  const prev = [];
  for (let d = addDays(today(), -1), i = 0; i < 21 && prev.length < 2; i++, d = addDays(d, -1)) if (!isSkip(h, d)) prev.push(d);
  return prev.length === 2 && prev[0] >= h.created && !isDone(h, prev[0]) && isDone(h, prev[1]);
}
const MILESTONES = [10, 25, 50, 100, 150, 200, 300, 365, 500, 750, 1000];

function toast(msg, undo) {
  const t = $('#toast'); t.textContent = msg;
  if (undo) {
    const b = document.createElement('button'); b.textContent = 'בטל';
    b.onclick = () => { t.classList.remove('show'); undo(); }; t.append(b);
  }
  t.classList.add('show');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), undo ? 4000 : 1700);
}

// iPhone Safari has no navigator.vibrate; toggling a hidden iOS switch gives a light haptic tap.
const haptic = (() => {
  let l;
  return () => {
    if (navigator.vibrate) return navigator.vibrate(10);
    if (!l) { l = document.createElement('label'); l.hidden = true; l.setAttribute('aria-hidden', 'true'); l.innerHTML = '<input type="checkbox" switch>'; document.body.append(l); }
    l.click();
  };
})();

// ---------- views ----------
const THEMES = { auto: 'כמו במכשיר', light: 'בהיר', dark: 'כהה' };
function applyTheme() {
  const t = S.settings?.theme || 'auto', root = document.documentElement;
  if (t === 'auto') delete root.dataset.theme; else root.dataset.theme = t;
  document.querySelectorAll('meta[name=theme-color]').forEach(m => { m.content = (t === 'auto' ? m.media.includes('dark') : t === 'dark') ? '#0f1110' : '#f5f4f1'; });
}

function render() {
  document.querySelectorAll('.tabbar [data-go]').forEach(b => {
    b.classList.toggle('on', b.dataset.go === view);
    if (b.dataset.go === view) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  applyTheme();
  const was = {};
  main.querySelectorAll('[data-k]').forEach(el => was[el.dataset.k] = [el.className, el.getAttribute('style')]);
  main.innerHTML = view === 'today' ? viewToday() : view === 'progress' ? viewProgress() : viewSettings();
  const moved = [];
  main.querySelectorAll('[data-k]').forEach(el => {
    const w = was[el.dataset.k], now = [el.className, el.getAttribute('style')];
    if (!w || (w[0] === now[0] && w[1] === now[1])) return;
    el.className = w[0]; el.setAttribute('style', w[1] || ''); moved.push([el, now]);
  });
  if (moved.length) { main.offsetWidth; moved.forEach(([el, [c, st]]) => { el.className = c; el.setAttribute('style', st || ''); }); }
  const yr = main.querySelector('.year'); if (yr) yr.scrollLeft = -yr.scrollWidth;
  centerPagers(main);
  if (view !== render.v) {
    render.v = view;
    if (!still()) main.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: EASE });
  }
  if (popId) { main.querySelector(`.card[data-id="${popId}"]`)?.classList.add('pop'); popId = null; }
}

function emptyState() {
  return `<div class="empty"><div class="big">🌱</div><h1 style="font-size:26px">בוא נתחיל</h1>
    <p>הוסף הרגל ראשון, או הדבק פתק הרגלים קיים ונסדר אותו בשבילך.</p>
    <button class="btn" data-act="quick">הוסף הרגל</button>
    <button class="btn soft" data-act="import">ייבוא מפתק</button></div>`;
}

// ---------- pagers: weeks and months slide with the phone's own scroll physics ----------
// Each pager holds [older, current, newer]. Native scroll-snap does the drag, momentum and snap;
// once it settles on a neighbour we move the state one step and re-center, which looks identical.
const EASE = 'cubic-bezier(.23,1,.32,1)';
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const rtl = () => getComputedStyle(document.documentElement).direction === 'rtl';
const pager = (k, pages) => `<div class="pager" data-pager="${k}">${pages.filter(Boolean).map(p => `<div class="pg">${p}</div>`).join('')}</div>`;
function centerPagers(root) { root.querySelectorAll('.pager').forEach(p => { p.scrollLeft = (rtl() ? -1 : 1) * p.clientWidth; }); }
function stepPager(k, dir) {
  const p = document.querySelector(`[data-pager="${k}"]`);
  if (p) p.scrollBy({ left: (rtl() ? -dir : dir) * p.clientWidth, behavior: still() ? 'auto' : 'smooth' });
}
function settlePager(p) {
  const w = p.clientWidth, x = Math.abs(p.scrollLeft), i = Math.round(x / w);
  if (!w || touching || i === 1 || Math.abs(x - i * w) > 2) return;
  const dir = i === 0 ? -1 : 1, k = p.dataset.pager, t = today();
  if (k === 'wk') { day = addDays(day, 7 * dir); if (day > t) day = t; render(); }
  else if (k === 'mo') { month = addMonths(month, dir); render(); }
  else if (k === 'hmo') { hMonth = addMonths(hMonth, dir); renderStats(); }
}
let touching = false, settleT = null;
document.addEventListener('scroll', e => {
  const p = e.target.dataset?.pager && e.target; if (!p) return;
  clearTimeout(settleT); settleT = setTimeout(() => settlePager(p), 'onscrollend' in window ? 300 : 90);
}, true);
document.addEventListener('scrollend', e => { if (e.target.dataset?.pager) { clearTimeout(settleT); settlePager(e.target); } }, true);
document.addEventListener('touchstart', () => { touching = true; }, { passive: true, capture: true });
const untouch = e => {
  touching = e.touches.length > 0;
  if (!touching) setTimeout(() => document.querySelectorAll('.pager').forEach(settlePager), 120);
};
document.addEventListener('touchend', untouch, { capture: true });
document.addEventListener('touchcancel', untouch, { capture: true });

const weekEnd = d => addDays(today(), -7 * Math.floor(between(d, today()) / 7));
function weekPage(end) {
  const t = today();
  let html = '<div class="days">';
  for (let i = 6; i >= 0; i--) {
    const d = addDays(end, -i);
    html += `<button class="d ${d === day ? 'sel' : ''} ${d === t ? 'today' : ''} ${isOff(d) ? 'off' : ''}" data-act="day" data-d="${d}" data-k="d${d}" ${d > t ? 'disabled' : ''}>
      <span class="l">${LETTERS[dow(d)]}</span><span class="r" data-k="w${d}" style="--p:${d > t ? 0 : dayRatio(d)}"><span>${D(d).getDate()}</span></span></button>`;
  }
  return html + '</div>';
}
function weekStrip() {
  const t = today(), end = weekEnd(day);
  return `<div class="week"><button class="nav" data-act="wk" data-n="-1" aria-label="שבוע קודם">${PREV}</button>
    ${pager('wk', [weekPage(addDays(end, -7)), weekPage(end), end < t && weekPage(addDays(end, 7))])}
    <button class="nav" data-act="wk" data-n="1" aria-label="שבוע הבא" ${end >= t ? 'disabled' : ''}>${NEXT}</button></div>`;
}

const dayClass = (h, d) => d > today() ? 'fu' : isDone(h, d) ? 'on' : d < h.created && !h.log[d] ? 'pre' : isSkip(h, d) ? 'sk' : amount(h, d) ? 'pa' : '';

function habitCard(h) {
  const done = isDone(h, day), met = metForWeek(h, day), skip = isSkip(h, day), T = tgt(h), a = amount(h, day);
  const parts = [];
  if (skip) parts.push(isOff(day) ? 'יום חופש' : 'דילוג');
  else if (T > 1) parts.push(`${a}/${T}${h.unit ? ' ' + esc(h.unit) : ''}`);
  if (!skip && h.freq.type === 'weekly') parts.push(met ? 'הושלם לשבוע 🎉' : `${weekCount(h, day)}/${h.freq.times} השבוע`);
  if (h.until && !skip) parts.push(`עד ${fmt(h.until)}`);
  if (F('streaks')) { const s = streak(h); if (s) parts.push(s); }
  if (F('reminders') && h.remind && !done) parts.push(`⏰ ${h.remind}`);
  const slip = F('nudge') && day === today() && slipped(h);
  let trail = '';
  if (F('trail')) for (let i = 6; i >= 0; i--) { const d = addDays(day, -i); trail += `<i class="${dayClass(h, d)}"></i>`; }
  const fill = T > 1 && !done ? Math.round(100 * a / T) : 0;
  return `<div class="card ${done ? 'done' : ''} ${met ? 'met' : ''} ${skip ? 'skip' : ''}" data-id="${h.id}" data-k="c${h.id}" ${F('skip') && !isOff(day) ? 'data-swipe="card"' : ''} style="--c:${COLORS[h.color]};--f:${fill}%">
    <button class="emo" data-act="stats" data-id="${h.id}" aria-label="פרטי ההרגל ${esc(h.name)}">${esc(h.emoji)}</button>
    <div class="t" data-act="stats" data-id="${h.id}"><div class="n">${esc(h.name)}</div>
      ${parts.length || trail ? `<div class="meta">${parts.length ? `<span>${parts.join(' · ')}</span>` : ''}${trail ? `<span class="trail" aria-hidden="true">${trail}</span>` : ''}</div>` : ''}
      ${slip ? '<div class="slip">פספוס אחד לא נורא, היום חוזרים</div>' : ''}</div>
    <button class="tick ${T > 1 && !done ? 'plus' : ''}" data-act="tick" data-id="${h.id}" aria-label="סימון ${esc(h.name)}" aria-pressed="${done}">${T > 1 && !done ? '<span dir="ltr">+1</span>' : CHECK}</button></div>`;
}

function viewToday() {
  if (!S.habits.length) return emptyState();
  const t = today();
  const title = day === t ? 'היום' : day === addDays(t, -1) ? 'אתמול' : `יום ${DAYS[dow(day)]}`;
  const off = isOff(day);
  const list = S.habits.filter(h => activeOn(h, day) && scheduled(h, day));
  const open = list.filter(h => !metForWeek(h, day)), met = list.filter(h => metForWeek(h, day));
  const counted = open.filter(h => !isSkip(h, day)), done = counted.filter(h => isDone(h, day)).length, all = counted.length && done === counted.length;
  let html = `<div class="top today"><div class="t"><div class="date">${longDate(day)}</div><h1>${title}</h1></div>
    ${day !== t ? `<button class="back pill" data-act="day" data-d="${t}">חזרה להיום</button>` : ''}
    <button class="icon" data-act="daymenu" aria-label="אפשרויות ליום הזה">${MORE}</button>
    ${!off && counted.length ? `<div class="ring ${all ? 'all' : ''}" data-k="ring" style="--p:${100 * done / counted.length}" role="img" aria-label="${done} מתוך ${counted.length} בוצעו">
      <span>${all ? CHECK : `<b>${done}</b><small>מתוך ${counted.length}</small>`}</span></div>` : ''}</div>`;
  html += weekStrip();
  if (filtShown()) html += filterBar();
  if (off) html += isRest(day) && !S.off?.[day]
    ? `<div class="offbar"><span>יום מנוחה קבוע. ההרגלים לא נספרים והרצף נשמר.</span><button class="btn sm soft" data-act="onday">לספור בכל זאת</button></div>`
    : `<div class="offbar"><span>🏖 יום חופש. ההרגלים לא נספרים והרצף נשמר.</span><button class="btn sm soft" data-act="unoff">ביטול</button></div>`;
  if (!list.length) return html + `<div class="empty"><p>אין הרגלים פעילים ליום הזה.</p></div>`;
  const closed = h => isDone(h, day) || isSkip(h, day);
  const pass = h => (filt.st === 'all' || (filt.st === 'done') === closed(h)) && (filt.tm === 'all' || h.time === filt.tm);
  let shown = 0;
  for (const tm of TIME_ORDER) {
    const g = open.filter(h => h.time === tm && pass(h)); if (!g.length) continue;
    if (F('sink')) g.sort((a, b) => closed(a) - closed(b));
    const gc = g.filter(h => !isSkip(h, day)), gd = gc.filter(h => isDone(h, day)).length;
    html += `<h2>${tn(tm)}${gc.length ? `<span class="${gd === gc.length ? 'ok' : ''}">${gd}/${gc.length}</span>` : ''}</h2>` + g.map(habitCard).join(''); shown += g.length;
  }
  const mf = met.filter(pass);
  if (mf.length) html += `<h2>הושלמו לשבוע</h2>` + mf.map(habitCard).join('');
  if (!shown && !mf.length) html += `<div class="empty"><p>${filt.st === 'open' ? 'הכל בוצע 🎉' : 'אין הרגלים בסינון הזה.'}</p></div>`;
  return html;
}

function openDayMenu() {
  const off = isOff(day), row = (act, icon, t, s) => `<button data-act="${act}" class="mi">${icon}<span><div>${t}</div><div class="s">${s}</div></span></button>`;
  openSheet(`<h3>${longDate(day)}</h3><div class="group" style="margin-top:14px">
    ${F('skip') && !off ? row('offsheet', ICON('M5 5l8 7-8 7zM18 5v14'), 'דילוג על היום הזה', 'או על כמה ימים. האחוזים והרצף לא נפגעים') : ''}
    ${row('filtopen', ICON('M4 7h16M7 12h10M10 17h4'), 'סינון הרשימה', 'מה נשאר, מה בוצע, לפי שעה. אפשר גם למשוך את המסך למטה')}
    ${row('order', ICON('M8 5v14M4 9l4-4 4 4M16 19V5M12 15l4 4 4-4'), 'סידור ההרגלים', 'אפשר גם ללחוץ לחיצה ארוכה על הרגל ולגרור')}</div>`);
}

const filtShown = () => filtOpen || filt.st !== 'all' || filt.tm !== 'all';
function filterBar() {
  const chip = (k, v, l) => `<button class="chip ${filt[k] === v ? 'on' : ''}" data-act="filt" data-k="${k}" data-v="${v}">${l}</button>`;
  const times = TIME_ORDER.filter(t => S.habits.some(h => activeOn(h, day) && h.time === t));
  return `<div class="filt">${chip('st', 'all', 'הכל')}${chip('st', 'open', 'נשאר לעשות')}${chip('st', 'done', 'בוצע')}
    ${times.length > 1 ? `<span class="sep"></span>${chip('tm', 'all', 'כל השעות')}${times.map(t => chip('tm', t, tn(t))).join('')}` : ''}
    <span class="sep"></span><button class="chip" data-act="filtx" aria-label="סגירת הסינון">${CLOSE}</button></div>`;
}

function dotGrid(h) {
  const t = today(), start = addDays(weekStart(t), -7 * 25);
  let cells = '';
  for (let i = 0; i < 26 * 7; i++) {
    const d = addDays(start, i);
    cells += `<i class="${dayClass(h, d)}"></i>`;
  }
  return `<div class="grid">${cells}</div>`;
}

function viewProgress() {
  if (!S.habits.length) return emptyState();
  const nm = S.habits.filter(h => h.status === 'mastered').length, nl = S.habits.filter(h => h.status === 'later').length;
  let html = `<div class="top"><h1>התקדמות</h1>${nm || nl ? `<div class="acts">
    ${nm ? `<button class="back muted" data-act="shelf" data-v="mastered">הוטמעו · ${nm}</button>` : ''}
    ${nl ? `<button class="back muted" data-act="shelf" data-v="later">לעתיד · ${nl}</button>` : ''}</div>` : ''}</div>` + monthCard() + insights() + yearCard();
  const act = S.habits.filter(h => h.status === 'active');
  if (act.length) html += `<h2>לפי הרגל · לחיצה לפרטים</h2>`;
  for (const h of act) {
    const c = consistency(h);
    const ready = c.pct >= 85 && c.days >= 21;
    html += `<div class="pcard" data-act="stats" data-id="${h.id}" style="--c:${COLORS[h.color]}">
      <div class="head"><div class="emo">${esc(h.emoji)}</div><div class="t"><div class="n">${esc(h.name)}</div>
      <div class="meta">${[freqText(h.freq), tn(h.time), F('streaks') && streak(h)].filter(Boolean).join(' · ')}</div></div><div class="pct">${c.pct}%</div></div>
      ${dotGrid(h)}
      ${ready ? `<div class="hint"><span>${c.pct}% ב-4 השבועות האחרונים. נראה שזה כבר הוטמע.</span>
        <button class="btn sm" data-act="master" data-id="${h.id}">הוטמע ✓</button></div>` : ''}</div>`;
  }
  return html;
}

// Mastered and future habits live one tap away from the top of Progress, in a sheet.
let shelf = null;
function openShelf(st) {
  const list = S.habits.filter(h => h.status === st);
  if (!list.length) return closeSheet();
  shelf = st;
  const top = sheet.scrollTop, open = veil.classList.contains('open');
  openSheet(`<h3>${st === 'mastered' ? 'הוטמעו' : 'לעתיד'}</h3>
    <p class="sub">${st === 'mastered' ? 'הרגלים שכבר נהיו חלק ממך. לא נספרים במעקב היומי.' : 'הרגלים שתרצה להתחיל בהמשך. לחיצה על "להתחיל" מוסיפה אותם למעקב.'}</p>
    ${list.map(h => miniRow(h, `<button class="btn sm soft" data-act="activate" data-id="${h.id}">${st === 'mastered' ? 'חזרה למעקב' : 'להתחיל'}</button>`)).join('')}
    <div class="btns"><button class="btn" data-act="close">סיום</button></div>`);
  if (open) sheet.scrollTop = top;
}

function miniRow(h, extra) {
  return `<div class="row" style="--c:${COLORS[h.color]}"><div class="emo" style="width:36px;height:36px;font-size:18px">${esc(h.emoji)}</div>
    <div class="t" data-act="edit" data-id="${h.id}"><div class="n">${esc(h.name)}</div></div>${extra}</div>`;
}

const calHead = () => LETTERS.map(l => `<span class="h">${l}</span>`).join('');
const monthNav = (act, ym) => `<div class="mh"><button class="nav" data-act="${act}" data-n="-1" aria-label="חודש קודם">${PREV}</button>
  <b>${monthName(ym)}</b><button class="nav" data-act="${act}" data-n="1" aria-label="חודש הבא" ${ym >= today().slice(0, 7) ? 'disabled' : ''}>${NEXT}</button></div>`;

function monthPage(ym) {
  const t = today();
  let g = calHead();
  for (const d of monthCells(ym)) {
    if (d.slice(0, 7) !== ym) { g += '<span></span>'; continue; }
    const fu = d > t, off = isOff(d), s = fu || off ? { n: 0, c: 0 } : dayStats(d);
    g += `<button class="cd ${d === t ? 'today' : ''} ${off ? 'off' : ''}" data-act="goday" data-d="${d}" ${fu ? 'disabled' : ''}>
      <span class="r" data-k="m${d}" style="--p:${s.n ? Math.round(100 * s.c / s.n) : 0}"><span>${+d.slice(8)}</span></span></button>`;
  }
  return monthNav('mo', ym) + `<div class="cal">${g}</div>`;
}
function monthCard() {
  const t = today();
  const sum = (ym, upto) => {
    const r = { done: 0, total: 0, perfect: 0 };
    for (const d of monthCells(ym)) {
      if (d.slice(0, 7) !== ym || d > t || +d.slice(8) > upto || isOff(d)) continue;
      const s = dayStats(d); r.done += s.c; r.total += s.n; if (s.n && s.c === s.n) r.perfect++;
    }
    r.pct = r.total ? Math.round(100 * r.done / r.total) : 0;
    return r;
  };
  // Compare like with like: this month so far against the same days of the previous one.
  const { done, total, perfect, pct } = sum(month, 31), before = sum(addMonths(month, -1), month === t.slice(0, 7) ? +t.slice(8) : 31);
  const diff = total && before.total ? pct - before.pct : null;
  const cur = month >= t.slice(0, 7);
  return `<div class="panel">${pager('mo', [monthPage(addMonths(month, -1)), monthPage(month), !cur && monthPage(addMonths(month, 1))])}</div>
    <div class="stats">
      <div class="stat"><b>${pct}%</b><span>ביצוע בחודש</span>${diff === null ? '' : `<span class="diff ${diff > 0 ? 'up' : ''}">${diff ? `<bdi dir="ltr">${diff > 0 ? '+' : '−'}${Math.abs(diff)}%</bdi> מהחודש הקודם` : 'כמו החודש הקודם'}</span>`}</div>
      <div class="stat"><b>${perfect}</b><span>ימים מושלמים בחודש</span></div>
      <div class="stat"><b>${done}</b><span>סימונים בחודש</span></div>
      <div class="stat"><b>${perfectStreak()}</b><span>ימים מושלמים ברצף, עכשיו</span></div></div>`;
}

function insights() {
  const t = today(), wd = LETTERS.map(() => [0, 0]);
  let seen = 0;
  for (let i = 1; i <= 56; i++) {
    const d = addDays(t, -i), s = isOff(d) ? { n: 0 } : dayStats(d);
    if (s.n) { seen++; wd[dow(d)][0] += s.c; wd[dow(d)][1] += s.n; }
  }
  if (seen < 14) return '';
  const days = wd.map(([c, n], i) => ({ i, p: n ? Math.round(100 * c / n) : -1 })).filter(x => x.p >= 0).sort((a, b) => b.p - a.p);
  const hs = S.habits.filter(h => h.status === 'active').map(h => ({ h, c: consistency(h) })).filter(x => x.c.days >= 14).sort((a, b) => b.c.pct - a.c.pct);
  const row = (icon, l, v, p, h) => `<${h ? `button data-act="stats" data-id="${h.id}"` : 'div'} class="mi">${icon}<span><div class="s">${l}</div><div>${v}</div></span><b>${p}%</b></${h ? 'button' : 'div'}>`;
  const top = hs[0], low = hs[hs.length - 1];
  let out = days.length > 1 && days[0].p > days[days.length - 1].p ? row(ICON('M5 4h14v16H5zM5 9h14M9 2v4M15 2v4'), 'היום החזק שלך', `יום ${DAYS[days[0].i]}`, days[0].p) : '';
  if (hs.length > 1 && top.c.pct > low.c.pct) out += row(ICON('M4 17l6-6 4 4 6-8M15 7h5v5'), 'ההרגל הכי יציב', esc(top.h.name), top.c.pct, top.h) + row(ICON('M12 20V10M12 10c0-4 3-6 7-6 0 4-3 6-7 6zM12 14c0-3-2-5-6-5 0 3 2 5 6 5z'), 'כדאי לתת לו תשומת לב', esc(low.h.name), low.c.pct, low.h);
  return out ? `<h2>מה רואים בחודשיים האחרונים</h2><div class="group ins">${out}</div>` : '';
}

function yearCard() {
  const t = today(), end = addDays(weekStart(t), 6);
  let cells = '';
  for (let d = addDays(weekStart(t), -7 * 52); d <= end; d = addDays(d, 1)) {
    if (d > t) { cells += '<i class="fu"></i>'; continue; }
    if (isOff(d)) { cells += '<i class="off"></i>'; continue; }
    const s = dayStats(d);
    cells += s.n ? `<i style="--h:${Math.round(100 * s.c / s.n)}%" title="${fmt(d)}"></i>` : '<i></i>';
  }
  return `<h2>השנה האחרונה</h2><div class="panel" style="margin-top:0"><div class="year">${cells}</div>
    <div class="legend"><span>פחות</span><i style="--h:0%"></i><i style="--h:35%"></i><i style="--h:70%"></i><i style="--h:100%"></i><span>יותר</span></div></div>`;
}

function openStats(id) { if (view !== 'today') day = today(); shelf = null; statsId = id; hMonth = today().slice(0, 7); renderStats(true); }
function renderStats(first) {
  const h = byId(statsId); if (!h) return closeSheet();
  if (first) { openSheet(statsHtml(h)); return centerPagers(sheet); }
  const top = sheet.scrollTop; sheet.innerHTML = `<div class="grab"></div>` + statsHtml(h); sheet.scrollTop = top; centerPagers(sheet);
}
// What you can do with this habit on the day you are looking at.
function dayActions(h) {
  if (!activeOn(h, day) || isOff(day) || !scheduled(h, day)) return '';
  const T = tgt(h), sk = isSkip(h, day), dn = isDone(h, day);
  const skip = F('skip') ? `<button class="btn soft" data-act="skip" data-id="${h.id}">${sk ? 'ביטול הדילוג' : 'דילוג'}</button>` : '';
  if (sk) return `<div class="btns">${skip}</div>`;
  if (T > 1) return `<div class="qty">
      <button class="btn soft" data-act="qty" data-n="-1" aria-label="פחות">${MINUS}</button>
      <span><input type="number" id="fqty" aria-label="כמות" inputmode="numeric" min="0" max="999" value="${amount(h, day)}"> / ${T}${h.unit ? ' ' + esc(h.unit) : ''}</span>
      <button class="btn soft" data-act="qty" data-n="1" aria-label="עוד">${PLUS}</button></div><div class="btns" style="margin-top:10px">${skip}</div>`;
  return `<div class="btns"><button class="btn ${dn ? 'soft' : 'hab'}" data-act="tick" data-id="${h.id}">${dn ? 'ביטול הסימון' : `בוצע ${dayLabel(day)}`}</button>${skip}</div>`;
}

function statsHtml(h) {
  const t = today(), c = consistency(h), st = habitStats(h), cur = streakCount(h), unit = h.freq.type === 'weekly' ? 'שבועות' : 'ימים';
  const page = ym => {
    let g = calHead();
    for (const d of monthCells(ym)) {
      if (d.slice(0, 7) !== ym) { g += '<span></span>'; continue; }
      const cls = dayClass(h, d);
      g += `<button class="hc ${cls} ${d === t ? 'today' : ''}" data-act="hday" data-d="${d}" ${d > t ? 'disabled' : ''}>${+d.slice(8)}</button>`;
    }
    return monthNav('hmo', ym) + `<div class="cal">${g}</div>`;
  };
  const wd = LETTERS.map(() => [0, 0]);
  for (let i = 0; i < 84; i++) {
    const d = addDays(t, -i); if (d < h.created) break;
    if (isSkip(h, d)) continue; wd[dow(d)][1]++; if (isDone(h, d)) wd[dow(d)][0]++;
  }
  const bars = wd.map(([a, n], i) => { const p = n ? Math.round(100 * a / n) : 0;
    return `<div><div class="b"><small>${n ? p + '%' : ''}</small><i style="height:${Math.max(3, p)}%"></i></div><span>${LETTERS[i]}</span></div>`; }).join('');
  return `<div style="--c:${COLORS[h.color]}">
    <div class="sh"><div class="emo">${esc(h.emoji)}</div><div class="t"><h3>${esc(h.name)}</h3><div class="meta">${freqText(h.freq)} · ${tn(h.time)}</div></div>
      <button class="btn sm soft" data-act="edit" data-id="${h.id}">עריכה</button></div>${dayActions(h)}${h.note ? `<p class="note" style="margin-top:10px">${esc(h.note)}</p>` : ''}
    <div class="stats" style="margin-top:16px">
      <div class="stat"><b>${c.pct}%</b><span>ביצוע ב-4 השבועות האחרונים</span></div>
      <div class="stat"><b>${cur}</b><span>רצף נוכחי (${unit})</span></div>
      <div class="stat"><b>${st.best}</b><span>שיא רצף (${unit})</span></div>
      <div class="stat"><b>${st.total}</b><span>פעמים בסך הכול</span></div></div>
    <div class="panel">${pager('hmo', [page(addMonths(hMonth, -1)), page(hMonth), hMonth < t.slice(0, 7) && page(addMonths(hMonth, 1))])}
      <p class="note" style="text-align:center">לחיצה על יום מסמנת או מבטלת אותו</p></div>
    <h2>לפי ימים בשבוע (12 שבועות אחרונים)</h2><div class="panel" style="margin-top:0"><div class="wd">${bars}</div></div>
    <div class="btns"><button class="btn soft" data-act="close">סגירה</button></div></div>`;
}

function openOff() {
  openSheet(`<h3>דילוג על יום שלם</h3><p class="sub">מחלה, חופשה או יום עמוס. ההרגלים בימים האלה לא נספרים, והאחוזים והרצפים לא נפגעים.</p>
    <button class="btn full" data-act="offgo" data-from="${day}" data-to="${day}">דילוג על ${dayLabel(day)}</button>
    <label>או כמה ימים ברצף (חופשה)</label>
    <div class="namerow"><input type="date" id="offfrom" value="${day}"><input type="date" id="offto" value="${addDays(day, 6)}"></div>
    <div class="btns"><button class="btn soft" data-act="offrange">דילוג על כל הטווח</button></div>`);
}
function setOff(from, to) {
  if (!from || !to || to < from) return toast('טווח לא תקין');
  if (between(from, to) > 90) return toast('אפשר עד 90 יום');
  S.off = S.off || {};
  for (let d = from; d <= to; d = addDays(d, 1)) S.off[d] = 1;
  save(); closeSheet(); render(); toast(from === to ? 'סומן כיום חופש 🏖' : `${between(from, to) + 1} ימי חופש סומנו 🏖`);
}
function toggleSkip(id) {
  const h = byId(id), d = day, prev = h.log[d];
  if (prev === 's') delete h.log[d]; else h.log[d] = 's';
  save(); render();
  if (prev === 's') return toast('הדילוג בוטל');
  toast(`דילגת על "${h.name}"`, () => { if (prev === undefined) delete h.log[d]; else h.log[d] = prev; save(); render(); });
}
function celebrate() {
  const box = document.createElement('div'); box.className = 'confetti';
  box.innerHTML = Array.from({ length: 40 }, (_, i) => `<i style="--x:${(Math.random() * 100).toFixed(1)}vw;--d:${(0.9 + Math.random() * 0.7).toFixed(2)}s;--r:${Math.round(Math.random() * 720 - 360)}deg;background:${COLORS[i % COLORS.length]};animation-delay:${(Math.random() * 0.25).toFixed(2)}s"></i>`).join('');
  document.body.appendChild(box); setTimeout(() => box.remove(), 2200);
  toast('כל ההרגלים של היום הושלמו 🎉');
}

function viewSettings() {
  const hasKey = !!localStorage.getItem(AIKEY);
  return `<div class="top"><h1>עוד</h1></div>
  ${F('reminders') ? remindersSection() : ''}
  <h2>הרגלים</h2><div class="group">
    <button data-act="order"><div>סידור ההרגלים</div><div class="s">שינוי הסדר שבו ההרגלים מופיעים</div></button>
    <div><div>ימי מנוחה קבועים</div><div class="s">למשל שבת. ההרגלים לא נספרים בימים האלה, והאחוזים והרצף לא נפגעים. ימים להרגל מסוים בוחרים במסך העריכה שלו</div>
      <div class="chips w7" style="margin-top:10px">${LETTERS.map((l, i) => `<button class="chip ${(S.settings?.rest || []).includes(i) ? 'on' : ''}" data-act="rest" data-v="${i}">${l}</button>`).join('')}</div></div>
    <div><div>שמות חלקי היום</div><div class="s">הכותרות של הקבוצות במסך היום. "בכל שעה" הוא להרגלים בלי שעה קבועה</div>
      ${TIME_ORDER.map(k => `<input type="text" data-time="${k}" value="${esc(tn(k))}" placeholder="${TIMES[k]}" style="margin-top:8px" enterkeyhint="done">`).join('')}</div>
    <div><div>היום מתחלף בשעה</div><div class="s">סימון אחרי חצות ועד השעה הזו נספר ליום הקודם</div>
      <div class="chips" style="margin-top:10px">${[0, 1, 2, 3, 4].map(v => `<button class="chip ${dayStart() === v ? 'on' : ''}" data-act="daystart" data-v="${v}">0${v}:00</button>`).join('')}</div></div></div>
  <h2>תכונות</h2><div class="group">
    ${Object.entries(FEATURES).map(([k, [t, s]]) => `<label class="sw-row"><span><div>${t}</div><div class="s">${s}</div></span>
      <input type="checkbox" class="switch" data-feat="${k}" ${F(k) ? 'checked' : ''}></label>`).join('')}</div>
  <h2>תצוגה</h2><div class="group"><div><div class="chips">${Object.entries(THEMES).map(([k, l]) => `<button class="chip ${(S.settings?.theme || 'auto') === k ? 'on' : ''}" data-act="theme" data-v="${k}">${l}</button>`).join('')}</div></div></div>
  <h2>ענן</h2><div class="group"><div>
    <div class="cl"><span>${{ ok: 'מסונכרן לענן ✓', off: hasKey ? 'מתחבר לענן...' : 'לא מחובר לענן', auth: 'קוד הגישה שגוי', error: 'אין חיבור כרגע, ינסה שוב אוטומטית' }[cloud]}</span>${hasKey ? '<button class="btn sm soft" data-act="delkey">התנתק</button>' : ''}</div>
    ${hasKey && cloud !== 'auth' ? '' : `<div class="namerow" style="margin-top:10px"><input type="password" id="aikey" placeholder="קוד גישה" aria-label="קוד גישה" autocomplete="off"><button class="btn" data-act="savekey">שמור</button></div>`}</div></div>
  ${hasKey ? '' : '<p class="note">קוד הגישה מחבר את המכשיר לשרת הפרטי שלך: ההרגלים נשמרים בענן ומסתנכרנים בין מכשירים, והייבוא החכם עובד דרך Claude. בלי קוד, הכל נשמר רק במכשיר.</p>'}
  <h2>ייבוא וגיבוי</h2><div class="group">
    <button data-act="import"><div>ייבוא חכם מפתק</div><div class="s">מדביקים פתק מבולגן, ה-AI מסדר אותו להרגלים ברורים</div></button>
    <button data-act="export"><div>שמירת גיבוי</div><div class="s">קובץ עם כל ההרגלים וההיסטוריה</div></button>
    <button data-act="restore"><div>שחזור מגיבוי</div><div class="s">מחליף את הנתונים הנוכחיים</div></button>
    <button data-act="astext"><div>העתקה כטקסט</div><div class="s">רשימה מסודרת להדבקה בפתקים</div></button></div>
  <input type="file" id="rfile" accept=".json,application/json" hidden>`;
}

// ---------- push reminders ----------
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const pushState = () => !('Notification' in window) || !('PushManager' in window) ? 'unsupported' : Notification.permission;

function remindersSection() {
  const sum = S.settings?.summary || {};
  const st = pushState(), on = st === 'granted' && localStorage.getItem('steps-push') === '1';
  let status;
  if (!cloudOn()) status = 'כדי לקבל התראות צריך להתחבר לענן (קוד גישה בהמשך המסך).';
  else if (!standalone() && /iPhone|iPad/.test(navigator.userAgent)) status = 'באייפון ההתראות עובדות רק מהאפליקציה שבמסך הבית.';
  else if (st === 'unsupported') status = 'הדפדפן הזה לא תומך בהתראות.';
  else if (st === 'denied') status = 'ההתראות חסומות. אפשר להפעיל ב: הגדרות ← צעדים ← עדכונים.';
  return `<h2>תזכורות</h2><div class="group">
    ${status ? `<div class="s" style="font-size:14px">${status}</div>` : on
      ? `<div>ההתראות פעילות במכשיר הזה ✓<div class="btns" style="margin-top:10px"><button class="btn sm soft" data-act="testpush">שלח בדיקה</button><button class="btn sm soft" data-act="pushoff">כבה במכשיר הזה</button></div></div>`
      : `<button data-act="pushon"><div style="color:var(--accent);font-weight:600">הפעלת התראות במכשיר הזה</div><div class="s">שעת תזכורת לכל הרגל בוחרים במסך העריכה שלו</div></button>`}
    <label class="sw-row"><span><div>סיכום ערב</div><div class="s">התראה אחת עם מה שנשאר פתוח היום</div></span>
      <input type="checkbox" class="switch" data-sum="on" ${sum.on ? 'checked' : ''}></label>
    ${sum.on ? `<div class="sw-row"><span>שעה</span><input type="time" id="sumtime" value="${sum.time || '21:00'}"></div>` : ''}</div>`;
}

async function pushOn() {
  try {
    if (await Notification.requestPermission() !== 'granted') { render(); return; }
    const { key } = await api('/push-key');
    if (!key) return toast('השרת עוד לא הוגדר להתראות');
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    await api('/subscribe', { method: 'POST', body: JSON.stringify({ subscription: sub.toJSON(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone }) });
    localStorage.setItem('steps-push', '1'); render(); toast('ההתראות הופעלו ✓');
  } catch { toast('לא הצלחתי להפעיל התראות'); }
}
async function pushOff() {
  try {
    const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
    if (sub) { await api('/unsubscribe', { method: 'POST', body: JSON.stringify({ endpoint: sub.endpoint }) }); await sub.unsubscribe(); }
  } catch {}
  localStorage.removeItem('steps-push'); render(); toast('ההתראות כובו במכשיר הזה');
}

// ---------- sheets ----------
function openSheet(html, head) {
  sheet.innerHTML = (head ? '' : `<div class="grab"></div>`) + html; sheet.scrollTop = 0; veil.classList.add('open');
}
function closeSheet() { commitEdit(); veil.classList.remove('open'); draft = null; imp = null; shelf = null; statsId = null; }
// Write the open edit form straight into the habit (no save button).
function commitEdit() {
  clearTimeout(commitEdit.t);
  const h = draft?.id && byId(draft.id); if (!h || !$('#fname')) return;
  readForm(); if (!draft.name) draft.name = h.name;
  const { log, ...rest } = draft; Object.assign(h, rest); save(); render();
}

function chipRow(group, items, cur) {
  return `<div class="chips">${items.map(([v, l]) => `<button class="chip ${String(v) === String(cur) ? 'on' : ''}" data-act="chip" data-g="${group}" data-v="${v}">${l}</button>`).join('')}</div>`;
}
const FREQS = [['d', 'כל יום'], ['s', 'ימים קבועים'], ['w', 'פעמים בשבוע']];
const freqKey = f => f.type === 'daily' ? 'd' : f.type === 'days' ? 's' : 'w';
const IDEAS = [['💧', 'לשתות מים', 'any', 8, 'כוסות'], ['📖', 'לקרוא', 'evening', 10, 'עמודים'], ['🚶', 'הליכה', 'day', 20, 'דקות'], ['🏋️', 'אימון', 'day', null, '', 3], ['🧘', 'מדיטציה', 'morning'],
  ['😴', 'לישון בזמן', 'evening'], ['📵', 'בלי טלפון במיטה', 'evening'], ['✍️', 'לכתוב שלושה דברים טובים', 'evening'], ['🥗', 'לאכול ירקות', 'day'], ['🧹', 'לסדר עשר דקות', 'evening']];
const EMOJIS = ['🌱', '💧', '📖', '🏃', '🏋️', '🧘', '😴', '🥗', '🍎', '🚭', '📵', '✍️', '🙏', '🎯', '🧹', '💊', '🦷', '☀️', '🎸', '💰'];
const MINUS = ICON('M5 12h14'), PLUS = ICON('M12 5v14M5 12h14');

function habitForm(isNew) {
  const d = draft;
  // Editing saves every change as it happens; only a new habit needs an explicit "add".
  let html = isNew
    ? `<div class="shead"><div class="grab"></div><button class="btn link" data-act="close">ביטול</button><h3>הרגל חדש</h3><button class="btn sm" data-act="add">הוסף</button></div>`
    : `<div class="shead"><div class="grab"></div><span style="min-width:72px"></span><h3>עריכה</h3><button class="btn sm soft" data-act="close">סיום</button></div>`;
  const days = d.freq.type === 'days' ? d.freq.days : [];
  html += `
    <div class="namerow" style="margin-top:12px"><input type="text" class="emoji-in" id="femoji" value="${esc(d.emoji)}" maxlength="4">
    <input type="text" id="fname" value="${esc(d.name)}" placeholder="מה ההרגל?" enterkeyhint="done" autocomplete="off"></div>
    <div class="emos">${EMOJIS.map(e => `<button data-act="emo" data-v="${e}" class="${e === d.emoji ? 'on' : ''}">${e}</button>`).join('')}</div>
    ${isNew ? `<label>רעיונות להתחלה</label><div class="filt ideas">${IDEAS.map((x, i) => S.habits.some(h => h.name === x[1]) ? '' : `<button class="chip ${d.name === x[1] ? 'on' : ''}" data-act="idea" data-v="${i}">${x[0]} ${x[1]}</button>`).join('')}</div>` : ''}
    <label>כמה פעמים</label>${chipRow('freq', FREQS, freqKey(d.freq))}
    <div id="fdays" ${d.freq.type === 'days' ? '' : 'hidden'} style="margin-top:8px"><div class="chips w7">${LETTERS.map((l, i) => `<button class="chip ${days.includes(i) ? 'on' : ''}" data-act="wday" data-v="${i}">${l}</button>`).join('')}</div></div>
    <div id="ftimes" ${d.freq.type === 'weekly' ? '' : 'hidden'} style="margin-top:8px"><div class="chips w7">${[1, 2, 3, 4, 5, 6, 7].map(n => `<button class="chip ${d.freq.type === 'weekly' && d.freq.times === n ? 'on' : ''}" data-act="chip" data-g="times" data-v="${n}" aria-label="${n} בשבוע">${n}</button>`).join('')}</div></div>
    <label>מתי</label>${chipRow('time', TIME_ORDER.map(t => [t, tn(t)]), d.time)}`;
  let extra = '';
  if (F('quantity')) extra += `<label>יעד ליום (לא חובה)</label><div class="namerow">
      <input type="number" id="ftarget" inputmode="numeric" min="1" max="999" value="${d.target > 1 ? d.target : ''}" placeholder="למשל 8" style="width:110px;flex:none">
      <input type="text" id="funit" value="${esc(d.unit || '')}" placeholder="יחידה: כוסות, עמודים, דקות"></div>`;
  if (F('reminders')) extra += `<label>תזכורת (לא חובה)</label><div class="namerow"><input type="time" id="fremind" value="${d.remind || ''}">
      ${d.remind ? '<button class="btn sm soft" data-act="clearremind">בלי תזכורת</button>' : ''}</div>`;
  if (!isNew) {
    html += extra + `<label>מצב</label>${chipRow('status', Object.entries(STATUS), d.status)}
      <label>צבע</label><div class="swatches">${COLORS.map((c, i) => `<button class="sw ${i === d.color ? 'on' : ''}" style="background:${c}" data-act="chip" data-g="color" data-v="${i}"></button>`).join('')}</div>
      <label>עד תאריך (לא חובה)</label><input type="date" id="funtil" value="${d.until || ''}">
      <label>הערה</label><textarea id="fnote" placeholder="למה זה חשוב לי, איך עושים את זה...">${esc(d.note)}</textarea>`;
  } else if (extra) html += `<details class="more" ${d.target ? 'open' : ''}><summary>אפשרויות נוספות</summary>${extra}</details>`;
  if (isNew) html += `<button class="btn link full" style="margin-top:14px" data-act="import">יש לך רשימה או פתק? ייבוא חכם</button>`;
  else html += `<button class="btn danger full" style="margin-top:18px" data-act="del">מחיקת ההרגל</button>`;
  return html;
}

function openQuick() {
  draft = { emoji: '🌱', name: '', freq: { type: 'daily', times: 7 }, time: 'any', color: S.habits.length % COLORS.length };
  openSheet(habitForm(true), true);
}
const dayLabel = d => d === today() ? 'היום' : d === addDays(today(), -1) ? 'אתמול' : `יום ${DAYS[dow(d)]}`;

function openOrder() {
  const list = S.habits.filter(h => h.status !== 'later');
  openSheet(`<h3>סידור ההרגלים</h3><p class="sub">החיצים מזיזים הרגל למעלה או למטה. אפשר גם ללחוץ לחיצה ארוכה על הרגל במסך היום ולגרור אותו.</p>
    ${list.map((h, i) => `<div class="ii" style="--c:${COLORS[h.color]}"><div class="emo">${esc(h.emoji)}</div><div class="t"><div class="n">${esc(h.name)}</div></div>
      <button class="btn sm soft" data-act="mv" data-id="${h.id}" data-n="-1" ${i ? '' : 'disabled'} aria-label="למעלה">${UP}</button>
      <button class="btn sm soft" data-act="mv" data-id="${h.id}" data-n="1" ${i < list.length - 1 ? '' : 'disabled'} aria-label="למטה">${DOWN}</button></div>`).join('')}
    <div class="btns"><button class="btn" data-act="close">סיום</button></div>`);
}
function move(id, n) {
  const list = S.habits.filter(h => h.status !== 'later'), i = list.findIndex(h => h.id === id), other = list[i + n];
  if (!other) return;
  const a = S.habits.indexOf(list[i]), b = S.habits.indexOf(other);
  [S.habits[a], S.habits[b]] = [S.habits[b], S.habits[a]];
  save(); const top = sheet.scrollTop; openOrder(); sheet.scrollTop = top;
}
function openEdit(id) {
  const h = byId(id); if (!h) return;
  statsId = null; shelf = null;
  draft = { ...h, freq: { ...h.freq, ...(h.freq.days && { days: [...h.freq.days] }) } };
  openSheet(habitForm(false), true);
}
function readForm() {
  draft.name = $('#fname').value.trim();
  draft.emoji = $('#femoji').value.trim() || '🌱';
  if ($('#funtil')) draft.until = $('#funtil').value || null;
  if ($('#fnote')) draft.note = $('#fnote').value;
  if ($('#ftarget')) { const t = parseInt($('#ftarget').value, 10); draft.target = t > 1 ? Math.min(t, 999) : null; draft.unit = $('#funit').value.trim(); }
  if ($('#fremind')) draft.remind = $('#fremind').value || null;
  return draft.name;
}

// ---------- import ----------
async function aiParse(text) {
  const r = await fetch(AI_URL + '/import', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-app-pass': localStorage.getItem(AIKEY) },
    body: JSON.stringify({ note: text, today: today() })
  });
  const d = await r.json();
  if (!r.ok) throw new Error(r.status === 401 ? 'קוד הגישה שגוי' : (d.error?.message || 'שגיאה ' + r.status));
  if (d.stop_reason === 'refusal') throw new Error('הבקשה נדחתה');
  if (d.stop_reason === 'max_tokens') throw new Error('הפתק ארוך מדי, נסה לחלק אותו');
  const out = JSON.parse(d.content.filter(b => b.type === 'text').map(b => b.text).join(''));
  return {
    summary: out.summary,
    questions: out.questions.filter(q => out.habits[q.habit_index]),
    items: out.habits.map(h => ({
      name: h.name, emoji: h.emoji, note: h.note, time: h.time_of_day, status: h.status,
      freq: h.frequency === 'weekly' ? { type: 'weekly', times: Math.min(7, Math.max(1, h.times_per_week)) } : { type: 'daily', times: 7 },
      until: /^\d{4}-\d{2}-\d{2}$/.test(h.until) ? h.until : null, include: true
    }))
  };
}

// Offline fallback: headings + simple cues
function basicParse(text) {
  const items = []; let status = 'active', stop = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim(); if (!line || stop) continue;
    const head = line.slice(0, 30);
    if (/^שיפורים בעצמי|^בדיקת סטטוס/.test(line)) { stop = /^שיפורים/.test(line); status = 'skip'; continue; }
    if (/^הרגל/.test(line)) { status = /קיימים|מיושמים/.test(head) ? 'mastered' : /נחשקים|לעתיד/.test(head) ? 'later' : 'active'; continue; }
    if (status === 'skip' || /^(הערה|הטמעת הרגלים|בדיקה אחרונה)/.test(line)) continue;
    const name = line.replace(/\s*\([^)]*(%|\d+\.\d+\.\d+)[^)]*\)\s*\.?$/, '').replace(/\s+\d{1,3}\s*%\s*$/, '').replace(/[\s\-–:]+$/, '');
    const um = line.match(/עד (\d{1,2})\.(\d{1,2})\.(\d{2,4})/);
    const wk = line.match(/(\d)\s*\S*\s*בשבוע/);
    items.push({
      name: name || line, emoji: '🌱', note: '', status, include: true,
      freq: wk ? { type: 'weekly', times: +wk[1] } : /פעם בשבוע/.test(line) ? { type: 'weekly', times: 1 } : /מדי יומיים/.test(line) ? { type: 'weekly', times: 3 } : { type: 'daily', times: 7 },
      time: /בבוקר|לקום/.test(line) ? 'morning' : /שינה|לישון|בלילה|ערב|19:00/.test(line) ? 'evening' : 'any',
      until: um ? `${um[3].length === 2 ? '20' + um[3] : um[3]}-${um[2].padStart(2, '0')}-${um[1].padStart(2, '0')}` : null
    });
  }
  const norm = s => s.replace(/[^\p{L}\p{N}]/gu, '');
  const seen = new Set();
  return { summary: `נמצאו ${items.length} שורות. לסידור חכם יותר, הוסף קוד גישה במסך "עוד".`, questions: [], items: items.filter(i => !seen.has(norm(i.name)) && seen.add(norm(i.name))) };
}

function openImport() {
  const ai = !!(AI_URL && localStorage.getItem(AIKEY));
  openSheet(`<h3>ייבוא מפתק</h3>
    <p class="sub">${ai ? 'הדבק את הפתק כמו שהוא, גם אם הוא מבולגן. נסדר אותו להרגלים ברורים ונשאל רק מה שלא ברור.' : 'הדבק את הפתק. במצב בסיסי הסידור פשוט יותר; לסידור חכם הוסף קוד גישה במסך "עוד".'}</p>
    <textarea id="itext" style="min-height:220px" placeholder="הדבק כאן..."></textarea>
    <div class="btns"><button class="btn" data-act="iparse">${ai ? 'סדר לי ✨' : 'המשך'}</button><button class="btn soft" data-act="close">ביטול</button></div>`);
}

function metaOf(it) { return [freqText(it.freq), tn(it.time), it.status !== 'active' ? STATUS[it.status] : ''].filter(Boolean).join(' · '); }

function renderImport() {
  const n = imp.items.filter(i => i.include).length;
  const open = imp.questions.filter(q => !q.answered).length;
  let html = `<h3>${n} הרגלים מוכנים</h3><p class="sub">${esc(imp.summary)}</p>`;
  if (imp.questions.length) {
    html += `<label>${open ? `כמה שאלות קצרות (${open})` : 'השאלות נענו ✓'}</label>`;
    imp.questions.forEach((q, qi) => {
      html += `<div class="q ${q.answered ? 'answered' : ''}"><div class="of">${esc(imp.items[q.habit_index].name)}</div><div class="qt">${esc(q.question)}</div>
        <div class="chips">${q.options.map((o, oi) => `<button class="chip ${q.answered === oi + 1 ? 'on' : ''}" data-act="answer" data-q="${qi}" data-o="${oi}">${esc(o.label)}</button>`).join('')}</div></div>`;
    });
  }
  for (const st of ['active', 'mastered', 'later']) {
    const list = imp.items.map((it, i) => [it, i]).filter(([it]) => it.status === st);
    if (!list.length) continue;
    html += `<label>${st === 'active' ? 'למעקב' : st === 'mastered' ? 'כבר הוטמעו' : 'לעתיד'}</label>`;
    for (const [it, i] of list) {
      html += `<div class="ii ${it.include ? '' : 'off'}" style="--c:${COLORS[i % COLORS.length]}"><div class="emo">${esc(it.emoji)}</div>
        <div class="t"><input type="text" data-in="${i}" value="${esc(it.name)}"><div class="meta">${metaOf(it)}</div></div>
        <input type="checkbox" class="chk" data-inc="${i}" ${it.include ? 'checked' : ''}></div>`;
    }
  }
  html += `<div class="btns"><button class="btn" data-act="igo" ${n ? '' : 'disabled'}>ייבוא ${n} הרגלים</button><button class="btn soft" data-act="close">ביטול</button></div>`;
  const top = sheet.scrollTop; sheet.innerHTML = `<div class="grab"></div>` + html; sheet.scrollTop = top;
}

function answer(qi, oi) {
  const q = imp.questions[qi], o = q.options[oi], it = imp.items[q.habit_index];
  if (o.field === 'frequency') it.freq = o.value.startsWith('weekly') ? { type: 'weekly', times: +(o.value.split(':')[1] || 1) } : { type: 'daily', times: 7 };
  if (o.field === 'time_of_day' && TIMES[o.value]) it.time = o.value;
  if (o.field === 'status' && STATUS[o.value]) it.status = o.value;
  if (o.field === 'name' && o.value) it.name = o.value;
  if (o.field === 'drop') it.include = false;
  q.answered = oi + 1;
  renderImport();
}

function doImport() {
  let n = 0;
  imp.items.forEach((it, i) => {
    if (!it.include || !it.name.trim()) return;
    S.habits.push(newHabit({ ...it, color: (S.habits.length + i) % COLORS.length })); n++;
  });
  save(); closeSheet(); view = 'today'; day = today(); render(); toast(`נוספו ${n} הרגלים`);
}

// ---------- backup ----------
async function exportJson() {
  const blob = new Blob([JSON.stringify(S)], { type: 'application/json' });
  const file = new File([blob], `steps-backup-${today()}.json`, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
}
function restoreJson(file) {
  const r = new FileReader();
  r.onload = () => {
    try {
      const d = JSON.parse(r.result); if (!Array.isArray(d.habits)) throw 0;
      if (!confirm(`לשחזר ${d.habits.length} הרגלים? הנתונים הנוכחיים יוחלפו.`)) return;
      S = d; save(); render(); toast('שוחזר');
    } catch { toast('קובץ לא תקין'); }
  };
  r.readAsText(file);
}
function asText() {
  const out = [];
  for (const st of ['active', 'mastered', 'later']) {
    const list = S.habits.filter(h => h.status === st); if (!list.length) continue;
    out.push(st === 'active' ? 'בתהליך' : st === 'mastered' ? 'הוטמעו' : 'לעתיד');
    for (const h of list) out.push(`${h.emoji} ${h.name} · ${freqText(h.freq)}${st === 'active' ? ` · ${consistency(h).pct}%` : ''}`);
    out.push('');
  }
  return out.join('\n');
}

// ---------- events ----------
document.addEventListener('click', async e => {
  if (Date.now() - noClick < 400) return;
  const go = e.target.closest('[data-go]');
  if (go) { view = go.dataset.go; if (view === 'today') day = today(); render(); window.scrollTo(0, 0); return; }
  const el = e.target.closest('[data-act]');
  if (!el) { if (e.target === veil) closeSheet(); return; }
  const id = el.dataset.id;
  switch (el.dataset.act) {
    case 'quick': openQuick(); break;
    case 'close': closeSheet(); break;
    case 'day': day = el.dataset.d; render(); break;
    case 'wk': case 'mo': case 'hmo': stepPager(el.dataset.act, +el.dataset.n); break;
    case 'goday': {
      day = el.dataset.d; view = 'today'; render(); window.scrollTo(0, 0); break;
    }
    case 'stats': openStats(id); break;
    case 'hday': {
      const h = byId(statsId), d = el.dataset.d;
      if (isDone(h, d)) delete h.log[d]; else h.log[d] = tgt(h) > 1 ? tgt(h) : true;
      save(); render(); renderStats(); break;
    }
    case 'daymenu': openDayMenu(); break;
    case 'theme': S.settings = { ...(S.settings || {}), theme: el.dataset.v }; save(); render(); break;
    case 'idea': {
      const [emoji, name, time, target, unit, times] = IDEAS[+el.dataset.v], left = el.parentElement.scrollLeft;
      Object.assign(draft, { emoji, name, time, target: F('quantity') && target || null, unit: F('quantity') && unit || '', freq: times ? { type: 'weekly', times } : { type: 'daily', times: 7 } });
      const top = sheet.scrollTop; sheet.innerHTML = habitForm(true); sheet.scrollTop = top; sheet.querySelector('.ideas').scrollLeft = left; break;
    }
    case 'filtopen': closeSheet(); filtOpen = true; render(); window.scrollTo(0, 0); break;
    case 'filtx': filtOpen = false; filt = { st: 'all', tm: 'all' }; render(); break;
    case 'filt': filt[el.dataset.k] = el.dataset.v; render(); break;
    case 'offsheet': openOff(); break;
    case 'offgo': setOff(el.dataset.from, el.dataset.to); break;
    case 'offrange': setOff($('#offfrom').value, $('#offto').value); break;
    case 'unoff': delete S.off[day]; save(); render(); toast('יום החופש בוטל'); break;
    case 'daystart': {
      S.settings = S.settings || {}; S.settings.dayStart = +el.dataset.v;
      save(); day = today(); render(); toast('נשמר'); break;
    }
    case 'tick': {
      const h = byId(id), T = tgt(h), s0 = dayStats(day);
      if (T > 1) {
        const next = isDone(h, day) ? 0 : amount(h, day) + 1;
        if (next) h.log[day] = next; else delete h.log[day];
        if (next >= T) popId = id;
      } else if (isDone(h, day)) delete h.log[day];
      else { h.log[day] = true; popId = id; }
      if (popId) haptic();
      const hit = popId === id;
      save(); render(); if (statsId) renderStats();
      const s1 = dayStats(day);
      if (F('celebrate') && s1.n && s1.c === s1.n && s0.c < s0.n) celebrate();
      else if (F('celebrate') && hit) { const n = habitStats(h).total; if (MILESTONES.includes(n)) toast(`${h.emoji} ${n} פעמים של "${h.name}"!`); }
      break;
    }
    case 'skip': closeSheet(); toggleSkip(id); break;
    case 'clearremind': $('#fremind').value = ''; el.remove(); commitEdit(); break;
    case 'order': openOrder(); break;
    case 'mv': move(id, +el.dataset.n); break;
    case 'pushon': pushOn(); break;
    case 'pushoff': pushOff(); break;
    case 'testpush': api('/test-push', { method: 'POST' }).then(r => toast(r.sent ? 'נשלחה התראת בדיקה' : 'לא נמצא מכשיר רשום'), () => toast('השליחה נכשלה')); break;
    case 'edit': openEdit(id); break;
    case 'chip': {
      const g = el.dataset.g, v = el.dataset.v;
      if (g === 'freq') {
        const keep = draft.freq.days || byId(draft.id)?.freq.days;
        draft.freq = v === 'd' ? { type: 'daily', times: 7 } : v === 's' ? { type: 'days', times: 7, days: keep || [0, 1, 2, 3, 4] } : { type: 'weekly', times: 3 };
        $('#fdays').hidden = v !== 's'; $('#ftimes').hidden = v !== 'w';
        $('#ftimes').querySelectorAll('.chip').forEach(c => c.classList.toggle('on', +c.dataset.v === draft.freq.times));
        $('#fdays').querySelectorAll('.chip').forEach(c => c.classList.toggle('on', draft.freq.days?.includes(+c.dataset.v)));
      }
      else if (g === 'times') draft.freq = { type: 'weekly', times: +v };
      else if (g === 'color') draft.color = +v;
      else draft[g] = v;
      el.parentElement.querySelectorAll('.chip,.sw').forEach(c => c.classList.toggle('on', c === el));
      commitEdit();
      break;
    }
    case 'wday': {
      const ds = draft.freq.days, i = +el.dataset.v, at = ds.indexOf(i);
      if (at >= 0) { if (ds.length === 1) return toast('צריך לפחות יום אחד'); ds.splice(at, 1); } else ds.push(i);
      el.classList.toggle('on', at < 0); commitEdit(); break;
    }
    case 'emo':
      $('#femoji').value = draft.emoji = el.dataset.v;
      el.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === el));
      commitEdit(); break;
    case 'qty': {
      const h = byId(statsId), next = Math.max(0, Math.min(999, amount(h, day) + +el.dataset.n));
      if (next) h.log[day] = next; else delete h.log[day];
      save(); render(); renderStats(); if (next === tgt(h) && el.dataset.n > 0) haptic();
      break;
    }
    case 'onday': S.on = { ...(S.on || {}), [day]: 1 }; save(); render(); break;
    case 'rest': {
      S.settings = S.settings || {};
      const r = new Set(S.settings.rest || []), i = +el.dataset.v;
      r.has(i) ? r.delete(i) : r.add(i);
      S.settings.rest = [...r].sort(); save(); render(); break;
    }
    case 'add':
      if (!readForm()) { toast('צריך לתת להרגל שם'); return; }
      S.habits.push(newHabit(draft)); save(); closeSheet(); render(); toast('נוסף ✓');
      break;
    case 'del': {
      const h = byId(draft.id), i = S.habits.indexOf(h);
      S.habits.splice(i, 1); save(); closeSheet(); render();
      toast('ההרגל נמחק', () => { S.habits.splice(i, 0, h); save(); render(); });
      break;
    }
    case 'master': e.stopPropagation(); byId(id).status = 'mastered'; save(); render(); toast('כל הכבוד! הועבר להוטמעו'); break;
    case 'activate': byId(id).status = 'active'; save(); render(); toast('נוסף למעקב היומי'); if (shelf) openShelf(shelf); break;
    case 'shelf': openShelf(el.dataset.v); break;
    case 'import': openImport(); break;
    case 'iparse': {
      const text = $('#itext').value; if (!text.trim()) return;
      if (!AI_URL || !localStorage.getItem(AIKEY)) { imp = basicParse(text); renderImport(); break; }
      sheet.innerHTML = `<div class="grab"></div><div class="spin"></div><p class="sub" style="text-align:center">מסדר את הפתק...<br>זה לוקח בערך חצי דקה</p>`;
      try { imp = await aiParse(text); renderImport(); }
      catch (err) { imp = basicParse(text); imp.summary = `הסידור החכם נכשל (${err.message}), אז סידרתי במצב בסיסי.`; renderImport(); }
      break;
    }
    case 'answer': answer(+el.dataset.q, +el.dataset.o); break;
    case 'igo': doImport(); break;
    case 'savekey': {
      const v = $('#aikey').value.trim(); if (!v) return;
      localStorage.setItem(AIKEY, v); render(); toast('קוד הגישה נשמר'); pull(); break;
    }
    case 'delkey': localStorage.removeItem(AIKEY); cloud = 'off'; render(); toast('המכשיר נותק מהענן'); break;
    case 'export': exportJson(); break;
    case 'restore': $('#rfile').click(); break;
    case 'astext': navigator.clipboard.writeText(asText()).then(() => toast('הועתק'), () => toast('ההעתקה נכשלה')); break;
  }
});

document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.in != null && imp) imp.items[t.dataset.in].name = t.value;
  if (draft?.id && /^(fname|femoji|fnote|ftarget|funit)$/.test(t.id)) { clearTimeout(commitEdit.t); commitEdit.t = setTimeout(commitEdit, 500); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'rfile' && t.files[0]) restoreJson(t.files[0]);
  if (t.dataset.inc != null && imp) { imp.items[t.dataset.inc].include = t.checked; renderImport(); }
  if (t.dataset.feat) { setFeature(t.dataset.feat, t.checked); render(); }
  if (t.dataset.sum) { S.settings = S.settings || {}; S.settings.summary = { time: '21:00', ...(S.settings.summary || {}), on: t.checked }; save(); render(); }
  if (t.id === 'sumtime' && t.value) { S.settings.summary.time = t.value; save(); toast('נשמר'); }
  if (draft?.id && (t.id === 'funtil' || t.id === 'fremind')) commitEdit();
  if (t.id === 'fqty') {
    const h = byId(statsId), n = Math.max(0, Math.min(999, parseInt(t.value, 10) || 0));
    if (n) h.log[day] = n; else delete h.log[day];
    save(); render(); renderStats();
  }
  if (t.dataset.time) {
    S.settings = S.settings || {}; S.settings.times = { ...(S.settings.times || {}) };
    const v = t.value.trim(); if (v && v !== TIMES[t.dataset.time]) S.settings.times[t.dataset.time] = v; else { delete S.settings.times[t.dataset.time]; t.value = TIMES[t.dataset.time]; }
    save(); toast('נשמר');
  }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && veil.classList.contains('open')) closeSheet();
  if (e.key === 'Enter' && (e.target.id === 'fname' || e.target.dataset.time)) { e.preventDefault(); e.target.blur(); }
});

// Swipe the sheet down to close it, like native iOS sheets.
(() => {
  let y0 = null, dy = 0, ly = 0, lt = 0, v = 0;
  sheet.addEventListener('touchstart', e => {
    if (sheet.scrollTop <= 0 && !e.target.closest('input,textarea,[data-swipe],[data-pager]')) { y0 = ly = e.touches[0].clientY; lt = e.timeStamp; dy = v = 0; }
  }, { passive: true });
  sheet.addEventListener('touchmove', e => {
    if (y0 == null) return;
    const y = e.touches[0].clientY;
    if (e.timeStamp > lt) { v = (y - ly) / (e.timeStamp - lt); ly = y; lt = e.timeStamp; }
    dy = Math.max(0, y - y0);
    if (dy > 0) { sheet.style.transition = 'none'; sheet.style.transform = `translateY(${dy}px)`; }
  }, { passive: true });
  sheet.addEventListener('touchend', () => {
    if (y0 == null) return;
    sheet.style.transition = ''; sheet.style.transform = '';
    if (dy > 110 || (dy > 24 && v > 0.5)) closeSheet();
    y0 = null;
  });
})();

// Swipe a habit card sideways to skip it: 1:1 with the finger, resistance past the threshold.
(() => {
  let s = null;
  const SKIP = 80;
  document.addEventListener('touchstart', e => {
    const el = e.target.closest('[data-swipe]');
    s = el && e.touches.length === 1 ? { el, x0: e.touches[0].clientX, y0: e.touches[0].clientY, x: 0, lock: null } : null;
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!s || dragging) return;
    if (e.touches.length > 1) { s.el.style.transform = ''; s.under?.remove(); s = null; return; }
    const dx = e.touches[0].clientX - s.x0, dy = e.touches[0].clientY - s.y0;
    if (!s.lock && Math.hypot(dx, dy) > 8) s.lock = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    if (s.lock !== 'x') return;
    e.preventDefault();
    const a = Math.abs(dx);
    s.x = Math.sign(dx) * (a < SKIP ? a : SKIP + (a - SKIP) * 0.3);
    if (!s.under) {
      const b = s.under = document.createElement('div'), on = byId(s.el.dataset.id)?.log[day] === 's';
      b.className = 'under'; b.style.cssText = `top:${s.el.offsetTop}px;height:${s.el.offsetHeight}px`;
      b.innerHTML = `<span>${on ? 'ביטול דילוג' : 'דילוג'}</span><span>${on ? 'ביטול דילוג' : 'דילוג'}</span>`; main.prepend(b);
    }
    s.under.classList.toggle('go', a >= SKIP);
    s.el.style.transition = 'none';
    s.el.style.transform = `translateX(${s.x}px)`;
  }, { passive: false });
  const end = () => {
    if (!s) return;
    const { el, x, lock, under } = s; s = null;
    if (lock !== 'x') return;
    noClick = Date.now();
    if (Math.abs(x) >= SKIP) {
      haptic(); toggleSkip(el.dataset.id);
      main.querySelector(`.card[data-id="${el.dataset.id}"]`)?.animate([{ transform: `translateX(${x}px)` }, { transform: 'none' }], { duration: 420, easing: EASE });
    } else {
      el.style.transition = `transform .4s ${EASE}`; el.style.transform = ''; setTimeout(() => under?.remove(), 400);
    }
  };
  document.addEventListener('touchend', end);
  document.addEventListener('touchcancel', end);
})();

// Pull down at the top of "today" to open the filter.
(() => {
  let y0 = null;
  document.addEventListener('touchstart', e => {
    y0 = view === 'today' && !filtShown() && window.scrollY <= 0 && e.touches.length === 1 && !e.target.closest('.veil,.tabbar') ? e.touches[0].clientY : null;
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (y0 == null || dragging || e.touches[0].clientY - y0 < 80) return;
    y0 = null; filtOpen = true; render();
  }, { passive: true });
})();

// Long-press a habit, then drag it up or down to reorder within its group.
(() => {
  let lp = null;
  document.addEventListener('touchstart', e => {
    const card = view === 'today' && e.touches.length === 1 && e.target.closest('.card');
    if (!card) return;
    const x = e.touches[0].clientX, y = e.touches[0].clientY;
    lp = { x, y, timer: setTimeout(() => { lp = null; startDrag(card, y); }, 450) };
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (dragging) { e.preventDefault(); moveDrag(e.touches[0].clientY); return; }
    if (lp && Math.hypot(e.touches[0].clientX - lp.x, e.touches[0].clientY - lp.y) > 8) { clearTimeout(lp.timer); lp = null; }
  }, { passive: false });
  const end = () => { if (lp) { clearTimeout(lp.timer); lp = null; } if (dragging) endDrag(); };
  document.addEventListener('touchend', end);
  document.addEventListener('touchcancel', end);
})();
function startDrag(card, y) {
  const list = [card];
  for (let p = card.previousElementSibling; p?.classList.contains('card'); p = p.previousElementSibling) list.unshift(p);
  for (let n = card.nextElementSibling; n?.classList.contains('card'); n = n.nextElementSibling) list.push(n);
  if (list.length < 2) return;
  const from = list.indexOf(card);
  dragging = { card, y0: y, list, from, to: from, step: card.offsetHeight + 8 };
  card.classList.add('lift'); navigator.vibrate?.(15); noClick = Date.now() + 1e6;
}
function moveDrag(y) {
  const g = dragging, dy = y - g.y0;
  g.card.style.transform = `translateY(${dy}px) scale(1.03)`;
  g.to = Math.max(0, Math.min(g.list.length - 1, g.from + Math.round(dy / g.step)));
  g.list.forEach((c, i) => {
    if (c === g.card) return;
    const sh = g.from < g.to && i > g.from && i <= g.to ? -g.step : g.from > g.to && i < g.from && i >= g.to ? g.step : 0;
    c.style.transform = sh ? `translateY(${sh}px)` : '';
  });
}
function endDrag() {
  const g = dragging; dragging = null; noClick = Date.now();
  if (g.to !== g.from) {
    const a = byId(g.card.dataset.id), b = byId(g.list[g.to].dataset.id);
    S.habits.splice(S.habits.indexOf(a), 1);
    S.habits.splice(S.habits.indexOf(b) + (g.to > g.from ? 1 : 0), 0, a);
    save(); toast('הסדר עודכן');
  }
  render();
}

// No pinch or double-tap zoom, like a native app.
document.addEventListener('gesturestart', e => e.preventDefault());
document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });

if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
document.addEventListener('visibilitychange', () => { if (!document.hidden) pull(); });
window.addEventListener('online', pull);
render();
pull();
