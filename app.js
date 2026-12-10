'use strict';

/* =========================================================
   하루 루틴 — 습관 트래커 PWA
   데이터: IndexedDB 'routine' / store 'kv' / key 'state'
   state = {
     version, habits: Habit[],
     records: { 'YYYY-MM-DD': { habitId: true } },
     daily:   { 'YYYY-MM-DD': { mood: 1~10, motivation: 1~10 } }
   }
   ========================================================= */

const DAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'];
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // 월요일부터 표시
const TIMES = { morning: '아침', afternoon: '낮', evening: '저녁', anytime: '언제든' };
const SCORES = { mood: '기분', motivation: '의욕' };
const TAB_TITLES = { today: '오늘', tracker: '습관 트래커', money: '가계부', settings: '설정' };
const CATS = {
  food: ['🍚', '식비'], cafe: ['☕', '카페'], transport: ['🚌', '교통'], shopping: ['🛍️', '쇼핑'],
  living: ['🏠', '생활'], culture: ['🎬', '문화'], health: ['💊', '의료'], etc: ['📦', '기타'],
};
const NAVY = '#1f2a44';
const SAMPLE_HABITS = [
  { name: '6시 기상', icon: '⏰', timeOfDay: 'morning' },
  { name: '물 한 잔', icon: '💧', timeOfDay: 'morning' },
  { name: '운동 20분', icon: '🏃', timeOfDay: 'morning' },
  { name: '독서 10쪽', icon: '📖', timeOfDay: 'afternoon' },
  { name: '공부 1시간', icon: '✏️', timeOfDay: 'afternoon' },
  { name: '명상 5분', icon: '🧘', timeOfDay: 'evening' },
  { name: '일기 쓰기', icon: '📝', timeOfDay: 'evening' },
];

let state = emptyData();
let tab = 'today';
let trackerMonth = monthStart(new Date());
let editingId = null;
let scoreTarget = null; // { date, kind }
let lastRenderedDay = todayStr();
let moneyMode = 'week';          // 'week' | 'month'
let moneyAnchor = todayStr();    // 보고 있는 주/달 안의 아무 날짜
let pickedCat = 'food';

// expenses: [{ id, date: 'YYYY-MM-DD', amount: 원, cat, memo }], budget: 월 예산(원) 또는 0
function emptyData() { return { version: 3, habits: [], records: {}, daily: {}, expenses: [], budget: 0 }; }

/* ---------------- date helpers (로컬 시간 기준) ---------------- */
function pad(n) { return String(n).padStart(2, '0'); }
function ymd(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function todayStr() { return ymd(new Date()); }
function parseYmd(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
function addDays(s, n) { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); }
function monthStart(d) { return new Date(d.getFullYear(), d.getMonth(), 1); }
function monthDates(m) {
  const n = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
  return Array.from({ length: n }, (_, i) => ymd(new Date(m.getFullYear(), m.getMonth(), i + 1)));
}

/* ---------------- storage ---------------- */
let dbPromise = null;
function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open('routine', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('kv');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}
function normalize(data) {
  data.records ||= {};
  data.daily ||= {};
  if (!Array.isArray(data.expenses)) data.expenses = [];
  data.budget = Number(data.budget) || 0;
  data.version = 3;
  return data;
}
async function loadState() {
  try {
    const db = await openDb();
    const value = await new Promise((resolve, reject) => {
      const req = db.transaction('kv').objectStore('kv').get('state');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    if (value && Array.isArray(value.habits)) state = normalize(value);
  } catch (e) {
    const raw = localStorage.getItem('routine-state'); // IndexedDB 불가 환경 대비
    if (raw) state = normalize(JSON.parse(raw));
  }
}
async function saveState() {
  try {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put(state, 'state');
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } catch (e) {
    localStorage.setItem('routine-state', JSON.stringify(state));
  }
}

/* ---------------- habit logic ---------------- */
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function activeHabits() { return state.habits.filter(h => !h.archived).sort((a, b) => a.order - b.order); }
function isScheduled(h, date) { return date >= h.created && h.days.includes(parseYmd(date).getDay()); }
function isDone(h, date) { return !!(state.records[date] && state.records[date][h.id]); }

function setDone(h, date, done) {
  if (done) {
    (state.records[date] ||= {})[h.id] = true;
    if (date < h.created) h.created = date; // 과거 날짜를 체크하면 시작일을 앞당김
  } else if (state.records[date]) {
    delete state.records[date][h.id];
    if (!Object.keys(state.records[date]).length) delete state.records[date];
  }
  saveState();
}
function getScore(date, kind) { return state.daily[date] ? state.daily[date][kind] : undefined; }
function setScore(date, kind, v) {
  if (v == null) {
    if (state.daily[date]) {
      delete state.daily[date][kind];
      if (!Object.keys(state.daily[date]).length) delete state.daily[date];
    }
  } else {
    (state.daily[date] ||= {})[kind] = v;
  }
  saveState();
}

// 현재 스트릭: 해야 하는 날 기준. 오늘 아직 안 했으면 어제까지로 계산.
function currentStreak(h) {
  const today = todayStr();
  let d = today;
  if (isScheduled(h, today) && !isDone(h, today)) d = addDays(today, -1);
  let count = 0;
  for (let i = 0; i < 3660 && d >= h.created; i++, d = addDays(d, -1)) {
    if (!isScheduled(h, d)) continue;
    if (isDone(h, d)) count++; else break;
  }
  return count;
}
function bestStreak(h) {
  const today = todayStr();
  let best = 0, run = 0;
  for (let d = h.created, i = 0; d <= today && i < 3660; d = addDays(d, 1), i++) {
    if (!isScheduled(h, d)) continue;
    if (isDone(h, d)) { run++; best = Math.max(best, run); }
    else if (d !== today) run = 0;
  }
  return best;
}
// 한 달 분석: 목표 = 그 달에 해야 하는 날 수, 실제 = 한 날 수
function monthStats(h, dates) {
  let goal = 0, actual = 0;
  for (const d of dates) {
    if (isScheduled(h, d)) goal++;
    if (isDone(h, d)) actual++;
  }
  return { goal, actual, left: Math.max(0, goal - actual), pct: goal ? Math.min(100, Math.round(actual / goal * 100)) : 0 };
}

/* ---------------- rendering ---------------- */
const $ = sel => document.querySelector(sel);
const view = $('#view');
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

function render() {
  lastRenderedDay = todayStr();
  $('#title').textContent = TAB_TITLES[tab];
  document.body.classList.toggle('wide', tab === 'tracker');
  document.querySelectorAll('.tabbar button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  ({ today: renderToday, tracker: renderTracker, money: renderMoney, settings: renderSettings })[tab]();
}

function emptyState() {
  return `<div class="empty">아직 습관이 없어요.<br>오른쪽 위 ＋ 버튼으로 추가하거나<br>예시 습관으로 시작해 보세요.<br>
    <button class="secondary" data-action="samples">예시 습관 넣기</button></div>`;
}

/* ----- 오늘 ----- */
function scoreButtons(date, kind) {
  const cur = getScore(date, kind);
  let b = '';
  for (let v = 1; v <= 10; v++) {
    b += `<button class="${cur === v ? 'sel' : ''}" data-action="todayScore" data-kind="${kind}" data-v="${v}">${v}</button>`;
  }
  return `<div class="score-row"><span>${SCORES[kind]}</span><div class="score-btns">${b}</div></div>`;
}

function renderToday() {
  if (!activeHabits().length) { view.innerHTML = emptyState(); return; }
  const today = todayStr();
  const list = activeHabits().filter(h => isScheduled(h, today));
  const done = list.filter(h => isDone(h, today)).length;
  const pct = list.length ? Math.round(done / list.length * 100) : 0;
  const d = new Date();

  let html = `<section class="panel">
    <div class="panel-h">${d.getMonth() + 1}월 ${d.getDate()}일 ${DAY_LABELS[d.getDay()]}요일</div>
    <div class="panel-b today-head">
      <div class="pct">${pct}%</div>
      <div class="grow"><div class="sub">${done} / ${list.length} 완료 · 남은 습관 ${list.length - done}개</div>
        <div class="mbar"><div style="width:${pct}%"></div></div></div>
    </div></section>`;

  if (!list.length) html += `<div class="empty">오늘은 예정된 습관이 없어요. 쉬는 날! 🌿</div>`;
  for (const key of Object.keys(TIMES)) {
    const group = list.filter(h => h.timeOfDay === key);
    if (!group.length) continue;
    html += `<section class="panel"><div class="panel-h">${TIMES[key]}</div>`;
    for (const h of group) {
      const on = isDone(h, today);
      const s = currentStreak(h);
      html += `<div class="t-row ${on ? 'done' : ''}" data-action="toggle" data-id="${h.id}" role="button" aria-pressed="${on}">
        <span class="box ${on ? 'on' : ''}"></span>
        <span class="name">${h.icon ? esc(h.icon) + ' ' : ''}${esc(h.name)}</span>
        <span class="streak">${s ? `🔥 ${s}일` : ''}</span></div>`;
    }
    html += `</section>`;
  }
  html += `<section class="panel"><div class="panel-h">오늘 컨디션 (1~10)</div>
    ${scoreButtons(today, 'mood')}${scoreButtons(today, 'motivation')}</section>`;
  view.innerHTML = html;
}

/* ----- 트래커 대시보드 ----- */
function donut(pct) {
  const r = 46, c = 2 * Math.PI * r;
  return `<svg class="donut" viewBox="0 0 120 120" role="img" aria-label="전체 달성률 ${pct}%">
    <circle cx="60" cy="60" r="${r}" fill="none" stroke="#e3e6ec" stroke-width="14"/>
    <circle cx="60" cy="60" r="${r}" fill="none" stroke="${NAVY}" stroke-width="14"
      stroke-dasharray="${(c * pct / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 60 60)"/>
    <text x="60" y="66" text-anchor="middle">${pct}%</text></svg>`;
}

function lineChart(dates, today) {
  const n = dates.length, W = (n - 1) * 10, H = 100;
  const paths = {};
  for (const kind of Object.keys(SCORES)) {
    let p = '', pen = false;
    dates.forEach((d, i) => {
      const v = d <= today ? getScore(d, kind) : undefined;
      if (v == null) { pen = false; return; }
      p += `${pen ? 'L' : 'M'}${i * 10} ${H - v * 10} `;
      pen = true;
    });
    // 점 하나만 있는 구간도 보이게 짧은 선 추가
    paths[kind] = p.replace(/M(\S+) (\S+) (?=M|$)/g, 'M$1 $2 l0.01 0 ');
  }
  return `<svg viewBox="-2 -4 ${W + 4} ${H + 8}" preserveAspectRatio="none" role="img" aria-label="기분·의욕 추이">
    <path d="${paths.mood}" fill="none" stroke="${NAVY}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    <path d="${paths.motivation}" fill="none" stroke="#8a93a8" stroke-width="2" stroke-dasharray="5 4" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
  </svg>`;
}

function axis(dates) {
  return `<div class="axis">${dates.map((d, i) => {
    const day = i + 1;
    return `<span>${day === 1 || day % 5 === 0 ? day : ''}</span>`;
  }).join('')}</div>`;
}

function renderTracker() {
  const habits = activeHabits();
  if (!habits.length) { view.innerHTML = emptyState(); return; }
  const m = trackerMonth, year = m.getFullYear(), month = m.getMonth();
  const dates = monthDates(m), n = dates.length;
  const today = todayStr();
  const stats = habits.map(h => monthStats(h, dates));

  // 전체 현황
  const goal = stats.reduce((a, s) => a + s.goal, 0);
  const completed = stats.reduce((a, s) => a + Math.min(s.actual, s.goal), 0);
  const overall = goal ? Math.min(100, Math.round(completed / goal * 100)) : 0;

  // 일별 달성률
  const daily = dates.map(d => {
    const sch = habits.filter(h => isScheduled(h, d));
    return sch.length ? Math.round(sch.filter(h => isDone(h, d)).length / sch.length * 100) : 0;
  });

  // 달력 설정 셀렉트
  const minYear = Math.min(year, new Date().getFullYear(), ...habits.map(h => Number(h.created.slice(0, 4)))) - 1;
  const maxYear = Math.max(year, new Date().getFullYear()) + 1;
  let yearOpts = '';
  for (let y = minYear; y <= maxYear; y++) yearOpts += `<option value="${y}" ${y === year ? 'selected' : ''}>${y}</option>`;
  let monthOpts = '';
  for (let i = 0; i < 12; i++) monthOpts += `<option value="${i}" ${i === month ? 'selected' : ''}>${i + 1}월</option>`;

  // 습관 표
  const weeks = [];
  for (let s = 0; s < n; s += 7) weeks.push(Math.min(7, n - s));
  const isWe = d => { const w = parseYmd(d).getDay(); return w === 0 || w === 6; };
  let t = `<table class="sheet"><tr>
      <th class="hname" rowspan="3">내 습관</th>
      ${weeks.map((len, i) => `<th class="week" colspan="${len}">${i + 1}주</th>`).join('')}
      <th class="gap" rowspan="3"></th>
      <th class="an-h" colspan="4">분석</th></tr>
    <tr>${dates.map(d => `<th class="d ${isWe(d) ? 'we' : ''} ${d === today ? 'today' : ''}">${DAY_LABELS[parseYmd(d).getDay()]}</th>`).join('')}
      <th class="an" rowspan="2">목표</th><th class="an" rowspan="2">실제</th><th class="an" rowspan="2">남음</th><th class="an" rowspan="2">진행률</th></tr>
    <tr>${dates.map((d, i) => `<th class="d ${isWe(d) ? 'we' : ''} ${d === today ? 'today' : ''}">${i + 1}</th>`).join('')}</tr>`;

  habits.forEach((h, k) => {
    const s = stats[k];
    t += `<tr><td class="name">${esc(h.name)}</td>`;
    for (const d of dates) {
      const on = isDone(h, d);
      const cls = ['c', isWe(d) ? 'we' : '', d === today ? 'today' : '', d > today ? 'future' : '', !on && !isScheduled(h, d) ? 'skip' : ''].join(' ');
      t += `<td class="${cls}" ${d <= today ? `data-action="grid" data-id="${h.id}" data-date="${d}"` : ''}><span class="box ${on ? 'on' : ''}"></span></td>`;
    }
    t += `<td class="gap"></td><td class="num">${s.goal}</td><td class="num">${s.actual}</td><td class="num">${s.left}</td>
      <td class="prog"><span class="mbar"><div style="width:${s.pct}%"></div></span>${s.pct}%</td></tr>`;
  });

  t += `<tr class="sec"><td>컨디션 (1~10)</td><td colspan="${n}"></td><td class="gap"></td><td colspan="4">월 평균</td></tr>`;
  for (const kind of Object.keys(SCORES)) {
    const vals = dates.map(d => getScore(d, kind)).filter(v => v != null);
    const avg = vals.length ? (vals.reduce((a, v) => a + v, 0) / vals.length).toFixed(1) : '-';
    t += `<tr><td class="name">${SCORES[kind]}</td>`;
    for (const d of dates) {
      const v = getScore(d, kind);
      t += `<td class="c sc ${isWe(d) ? 'we' : ''} ${d === today ? 'today' : ''} ${d > today ? 'future' : ''}"
        ${d <= today ? `data-action="score" data-kind="${kind}" data-date="${d}"` : ''}>${v ?? ''}</td>`;
    }
    t += `<td class="gap"></td><td class="num" colspan="4">${avg}</td></tr>`;
  }
  t += `</table>`;

  // TOP 10
  const ranked = habits.map((h, k) => ({ h, s: stats[k] }))
    .filter(x => x.s.goal)
    .sort((a, b) => b.s.pct - a.s.pct || b.s.actual - a.s.actual)
    .slice(0, 10);
  const top = ranked.length
    ? `<ol class="top">${ranked.map((x, i) => `<li><span class="r">${i + 1}</span><span class="n">${esc(x.h.name)}</span>
        <span class="mbar"><div style="width:${x.s.pct}%"></div></span><span class="p">${x.s.pct}%</span></li>`).join('')}</ol>`
    : `<div class="panel-b muted">이 달의 기록이 없어요.</div>`;

  view.innerHTML = `<div class="dash">
    <section class="panel a-set">
      <div class="brand">HABIT TRACKER<span>- ${year}년 ${month + 1}월 -</span></div>
      <div class="panel-h">달력 설정</div>
      <div class="set-body">
        <label for="selYear">연도</label><select id="selYear" data-change="year">${yearOpts}</select>
        <label for="selMonth">월</label><select id="selMonth" data-change="month">${monthOpts}</select>
        <div class="set-arrows">
          <button data-action="month" data-dir="-1">‹ 이전</button>
          <button data-action="thisMonth">이번 달</button>
          <button data-action="month" data-dir="1">다음 ›</button>
        </div>
      </div>
    </section>

    <section class="panel a-prog">
      <div class="panel-h">일별 달성률</div>
      <div class="bars">${daily.map((p, i) => `<div class="b ${dates[i] === today ? 'today' : ''}" title="${i + 1}일 ${p}%"><div style="height:${p}%"></div></div>`).join('')}</div>
      ${axis(dates)}
    </section>

    <section class="panel a-stats">
      <div class="panel-h">전체 현황</div>
      <div class="stats-body">
        <div class="kv-wrap">
          <div class="kv"><span>목표</span><b>${goal}</b></div>
          <div class="kv"><span>완료</span><b>${completed}</b></div>
          <div class="kv"><span>남음</span><b>${Math.max(0, goal - completed)}</b></div>
        </div>
        ${donut(overall)}
      </div>
    </section>

    <section class="panel a-grid">
      <div class="panel-h">내 습관 · 분석</div>
      <div class="grid-wrap">${t}</div>
      <div class="grid-hint">칸을 탭하면 기록을 고칠 수 있어요. 점선 칸은 쉬는 날(또는 시작 전), 컨디션 칸을 탭하면 점수를 입력해요.</div>
    </section>

    <section class="panel a-well">
      <div class="panel-h">컨디션 추이</div>
      <div class="well">${lineChart(dates, today)}</div>
      ${axis(dates)}
      <div class="legend"><span><i></i>기분</span><span><i class="dash"></i>의욕</span><span>세로 0~10</span></div>
    </section>

    <section class="panel a-top">
      <div class="panel-h">TOP 10 습관</div>
      ${top}
    </section>
  </div>`;

  // 표에서 오늘 날짜가 보이도록 가로 스크롤
  const th = view.querySelector('th.d.today'), wrap = view.querySelector('.grid-wrap');
  if (th && wrap && th.offsetLeft > wrap.clientWidth - 40) wrap.scrollLeft = th.offsetLeft - wrap.clientWidth / 2;
}

/* ----- 가계부 ----- */
function won(n) { return Math.round(n).toLocaleString('ko-KR') + '원'; }
function wonShort(n) { // 막대 위 짧은 표기: 12,000 → 1.2만
  if (n >= 10000) return (Math.round(n / 1000) / 10).toString() + '만';
  return n ? Math.round(n).toLocaleString('ko-KR') : '';
}
function mondayOf(s) { const w = parseYmd(s).getDay(); return addDays(s, -((w + 6) % 7)); }
function weekDates(s) { const mon = mondayOf(s); return Array.from({ length: 7 }, (_, i) => addDays(mon, i)); }
function md(s) { const d = parseYmd(s); return `${d.getMonth() + 1}/${d.getDate()}`; }
function sumRange(from, to) {
  let t = 0;
  for (const e of state.expenses) if (e.date >= from && e.date <= to) t += e.amount;
  return t;
}
function catOf(e) { return CATS[e.cat] || CATS.etc; }

function moneyBars(dates, byDate, labels) {
  const max = Math.max(1, ...dates.map(d => byDate[d] || 0));
  const today = todayStr();
  return `<div class="mbars ${dates.length > 7 ? 'dense' : ''}">${dates.map(d => {
    const v = byDate[d] || 0;
    return `<div class="mb ${d === today ? 'today' : ''}" title="${md(d)} ${won(v)}">
      <em>${dates.length <= 7 ? wonShort(v) : ''}</em><div style="height:${(v / max * 100).toFixed(1)}%"></div></div>`;
  }).join('')}</div>${labels}`;
}

function catBreakdown(items, total) {
  if (!items.length) return '';
  const by = {};
  for (const e of items) by[e.cat in CATS ? e.cat : 'etc'] = (by[e.cat in CATS ? e.cat : 'etc'] || 0) + e.amount;
  const rows = Object.entries(by).sort((a, b) => b[1] - a[1]);
  return `<div class="sub-h">카테고리별</div>${rows.map(([c, v]) => {
    const p = total ? Math.round(v / total * 100) : 0;
    return `<div class="cat-line"><span class="cn">${CATS[c][0]} ${CATS[c][1]}</span>
      <span class="mbar"><div style="width:${p}%"></div></span><span class="cp">${p}%</span><b>${won(v)}</b></div>`;
  }).join('')}`;
}

function renderMoney() {
  const today = todayStr();
  const thisWeek = weekDates(today);
  const thisMonth = monthDates(monthStart(parseYmd(today)));
  const todayTotal = sumRange(today, today);
  const weekTotal = sumRange(thisWeek[0], thisWeek[6]);
  const monthTotal = sumRange(thisMonth[0], thisMonth[thisMonth.length - 1]);

  // 보고 있는 기간
  const dates = moneyMode === 'week' ? weekDates(moneyAnchor) : monthDates(monthStart(parseYmd(moneyAnchor)));
  const from = dates[0], to = dates[dates.length - 1];
  const items = state.expenses.filter(e => e.date >= from && e.date <= to)
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const total = items.reduce((a, e) => a + e.amount, 0);
  const byDate = {};
  for (const e of items) byDate[e.date] = (byDate[e.date] || 0) + e.amount;

  // 지난 기간과 비교
  let prevTotal, label, prevName;
  if (moneyMode === 'week') {
    prevTotal = sumRange(addDays(from, -7), addDays(from, -1));
    label = `${md(from)}(월) ~ ${md(to)}(일)`;
    prevName = '지난주';
  } else {
    const m = monthStart(parseYmd(moneyAnchor));
    const pm = monthDates(new Date(m.getFullYear(), m.getMonth() - 1, 1));
    prevTotal = sumRange(pm[0], pm[pm.length - 1]);
    label = `${m.getFullYear()}년 ${m.getMonth() + 1}월`;
    prevName = '지난달';
  }
  const diff = total - prevTotal;
  const diffText = prevTotal || total
    ? `${prevName}보다 <b class="${diff > 0 ? 'up' : 'down'}">${diff === 0 ? '같아요' : won(Math.abs(diff)) + (diff > 0 ? ' 더 썼어요' : ' 덜 썼어요')}</b>`
    : '';
  const isCurrent = dates.includes(today);
  const days = isCurrent ? dates.filter(d => d <= today).length : dates.length;

  const labels = moneyMode === 'week'
    ? `<div class="axis week">${dates.map(d => `<span>${DAY_LABELS[parseYmd(d).getDay()]}</span>`).join('')}</div>`
    : axis(dates);

  // 월간: 주별 합계 (월요일 시작, 그 달 날짜만)
  let weekly = '';
  if (moneyMode === 'month') {
    const groups = [];
    for (const d of dates) {
      const k = mondayOf(d);
      if (!groups.length || groups[groups.length - 1].k !== k) groups.push({ k, ds: [] });
      groups[groups.length - 1].ds.push(d);
    }
    const sums = groups.map(g => g.ds.reduce((a, d) => a + (byDate[d] || 0), 0));
    const max = Math.max(1, ...sums);
    weekly = `<div class="sub-h">주별 합계</div>${groups.map((g, i) => `
      <div class="week-line ${g.ds.includes(today) ? 'cur' : ''}" data-action="openWeek" data-date="${g.ds[0]}">
        <span class="wn">${i + 1}주</span><span class="wr">${md(g.ds[0])}~${md(g.ds[g.ds.length - 1])}</span>
        <span class="mbar"><div style="width:${(sums[i] / max * 100).toFixed(1)}%"></div></span><b>${won(sums[i])}</b></div>`).join('')}`;
  }

  // 내역 (날짜별)
  let list = '';
  let lastDate = '';
  for (const e of items) {
    if (e.date !== lastDate) {
      lastDate = e.date;
      const d = parseYmd(e.date);
      list += `<div class="day-h"><span>${d.getMonth() + 1}월 ${d.getDate()}일 ${DAY_LABELS[d.getDay()]}</span><b>${won(byDate[e.date])}</b></div>`;
    }
    const [ic, cn] = catOf(e);
    list += `<div class="exp-row"><span class="ic">${ic}</span>
      <span class="et"><span>${esc(e.memo || cn)}</span>${e.memo ? `<small>${cn}</small>` : ''}</span>
      <b>${won(e.amount)}</b>
      <button data-action="delExp" data-id="${e.id}" aria-label="삭제">✕</button></div>`;
  }
  if (!list) list = `<div class="panel-b muted">이 기간에 쓴 돈이 없어요.</div>`;

  const budget = state.budget;
  const budgetLeft = budget - monthTotal;
  const budgetPct = budget ? Math.min(100, Math.round(monthTotal / budget * 100)) : 0;

  view.innerHTML = `
    <section class="panel">
      <div class="panel-h">지출 입력</div>
      <form id="expForm" class="exp-form" autocomplete="off">
        <div class="amt-row"><input name="amount" inputmode="numeric" placeholder="얼마 썼나요?" aria-label="금액"><span>원</span></div>
        <div class="cat-chips">${Object.entries(CATS).map(([k, [ic, n]]) =>
          `<button type="button" data-cat="${k}" class="${k === pickedCat ? 'sel' : ''}">${ic} ${n}</button>`).join('')}</div>
        <div class="exp-row2">
          <input type="date" name="date" value="${today}" max="${today}" aria-label="날짜">
          <input name="memo" maxlength="30" placeholder="메모 (선택)" aria-label="메모">
        </div>
        <button type="submit" class="primary">추가</button>
      </form>
    </section>

    <section class="panel">
      <div class="panel-h">요약</div>
      <div class="money-sum">
        <div><span>오늘</span><b>${won(todayTotal)}</b></div>
        <div><span>이번 주</span><b>${won(weekTotal)}</b></div>
        <div><span>이번 달</span><b>${won(monthTotal)}</b></div>
      </div>
      <div class="budget">
        ${budget ? `<div class="budget-t"><span>월 예산 ${won(budget)}</span>
            <b class="${budgetLeft < 0 ? 'up' : ''}">${budgetLeft < 0 ? won(-budgetLeft) + ' 초과' : won(budgetLeft) + ' 남음'}</b></div>
          <div class="mbar"><div style="width:${budgetPct}%;${budgetLeft < 0 ? 'background:var(--danger)' : ''}"></div></div>` : ''}
        <button class="link" data-action="budget">${budget ? '예산 바꾸기' : '월 예산 설정하기'}</button>
      </div>
    </section>

    <div class="seg">
      <button data-action="moneyMode" data-mode="week" class="${moneyMode === 'week' ? 'sel' : ''}">주간</button>
      <button data-action="moneyMode" data-mode="month" class="${moneyMode === 'month' ? 'sel' : ''}">월간</button>
    </div>

    <section class="panel">
      <div class="panel-h">${moneyMode === 'week' ? '주간 지출' : '월간 지출'}</div>
      <div class="period-nav">
        <button data-action="moneyMove" data-dir="-1" aria-label="이전">‹</button>
        <strong>${label}</strong>
        <button data-action="moneyMove" data-dir="1" aria-label="다음" ${isCurrent ? 'disabled' : ''}>›</button>
      </div>
      <div class="period-total">
        <b>${won(total)}</b>
        <span>하루 평균 ${won(days ? total / days : 0)}${diffText ? ' · ' + diffText : ''}</span>
      </div>
      ${moneyBars(dates, byDate, labels)}
      <div class="panel-b">${weekly}${catBreakdown(items, total)}</div>
    </section>

    <section class="panel">
      <div class="panel-h">내역</div>
      ${list}
    </section>`;
}

/* ----- 설정 ----- */
function renderSettings() {
  const habits = activeHabits();
  let list = habits.map((h, i) => `<div class="manage-row">
      <span>${esc(h.icon || '•')}</span>
      <span class="name">${esc(h.name)} <span class="muted">· ${TIMES[h.timeOfDay]}</span></span>
      <button data-action="move" data-id="${h.id}" data-dir="-1" ${i === 0 ? 'disabled' : ''} aria-label="위로">↑</button>
      <button data-action="move" data-id="${h.id}" data-dir="1" ${i === habits.length - 1 ? 'disabled' : ''} aria-label="아래로">↓</button>
      <button data-action="edit" data-id="${h.id}">편집</button>
      <button class="del" data-action="delete" data-id="${h.id}" aria-label="${esc(h.name)} 삭제">삭제</button></div>`).join('');
  if (!habits.length) list = '<div class="panel-b muted">습관이 없어요.</div>';

  view.innerHTML = `
    <section class="panel"><div class="panel-h">습관 관리</div>${list}</section>
    <section class="panel"><div class="panel-h">백업</div>
      <div class="panel-b">
        <div class="settings-btns">
          <button class="secondary" data-action="export">백업 내보내기</button>
          <button class="secondary" data-action="import">백업 가져오기</button>
        </div>
        <div class="settings-note">기록은 이 기기에만 저장돼요. 휴대폰을 바꾸거나 데이터가 지워질 때를 대비해 가끔 내보내기로 백업해 두세요.</div>
        <div class="settings-note" id="persistNote"></div>
      </div></section>
    <section class="panel"><div class="panel-h">기타</div>
      <div class="panel-b"><button class="danger" data-action="reset">모든 데이터 삭제</button></div></section>
    <div class="settings-note" style="text-align:center">하루 루틴 v1.2</div>`;
  updatePersistNote();
}

async function updatePersistNote() {
  const el = $('#persistNote');
  if (!el) return;
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  let persisted = false;
  try { persisted = navigator.storage && await navigator.storage.persisted(); } catch (e) { /* ignore */ }
  if (!standalone) el.textContent = '⚠️ 아직 홈 화면 앱이 아니에요. Safari 공유 버튼 → "홈 화면에 추가"로 설치해야 기록이 안전하게 유지돼요.';
  else el.textContent = persisted ? '✅ 저장소 보호 켜짐' : '홈 화면 앱으로 실행 중이에요.';
}

/* ---------------- habit dialog ---------------- */
const dialog = $('#habitDialog');
const form = $('#habitForm');
let pickedDays = [0, 1, 2, 3, 4, 5, 6];

function drawDayPicker() {
  $('#dayPicker').innerHTML = DAY_ORDER.map(d =>
    `<button type="button" data-day="${d}" class="${pickedDays.includes(d) ? 'sel' : ''}">${DAY_LABELS[d]}</button>`).join('');
}
function openHabitDialog(id = null) {
  editingId = id;
  const h = id ? state.habits.find(x => x.id === id) : null;
  $('#dialogTitle').textContent = h ? '습관 편집' : '습관 추가';
  form.name.value = h ? h.name : '';
  form.icon.value = h ? h.icon : '';
  form.timeOfDay.value = h ? h.timeOfDay : 'morning';
  pickedDays = h ? [...h.days] : [0, 1, 2, 3, 4, 5, 6];
  $('#deleteHabit').hidden = !h;
  drawDayPicker();
  dialog.showModal();
}
$('#dayPicker').addEventListener('click', e => {
  if (e.target.dataset.day === undefined) return;
  const d = Number(e.target.dataset.day);
  pickedDays = pickedDays.includes(d) ? pickedDays.filter(x => x !== d) : [...pickedDays, d];
  drawDayPicker();
});
form.addEventListener('submit', e => {
  e.preventDefault();
  const name = form.name.value.trim();
  if (!name) return;
  if (!pickedDays.length) { toast('반복 요일을 하나 이상 골라 주세요.'); return; }
  const data = { name, icon: form.icon.value.trim(), timeOfDay: form.timeOfDay.value, days: [...pickedDays].sort() };
  if (editingId) Object.assign(state.habits.find(h => h.id === editingId), data);
  else state.habits.push({ id: uid(), ...data, color: NAVY, order: Date.now(), created: todayStr(), archived: false });
  saveState();
  dialog.close();
  render();
});
$('#cancelHabit').addEventListener('click', () => dialog.close());
// 습관과 그 기록 삭제 (확인 후). 삭제했으면 true
function deleteHabit(id) {
  const h = state.habits.find(x => x.id === id);
  if (!h || !confirm(`'${h.name}' 습관과 지금까지의 기록을 삭제할까요? 되돌릴 수 없어요.`)) return false;
  state.habits = state.habits.filter(x => x.id !== h.id);
  for (const d of Object.keys(state.records)) {
    delete state.records[d][h.id];
    if (!Object.keys(state.records[d]).length) delete state.records[d];
  }
  saveState();
  toast(`'${h.name}' 삭제됨`);
  return true;
}
$('#deleteHabit').addEventListener('click', () => {
  if (!deleteHabit(editingId)) return;
  dialog.close();
  render();
});
dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });

/* ---------------- score dialog (트래커의 기분·의욕 칸) ---------------- */
const scoreDialog = $('#scoreDialog');
function openScoreDialog(date, kind) {
  scoreTarget = { date, kind };
  const d = parseYmd(date);
  $('#scoreTitle').textContent = `${d.getMonth() + 1}월 ${d.getDate()}일 ${SCORES[kind]}`;
  const cur = getScore(date, kind);
  $('#scorePicker').innerHTML = Array.from({ length: 10 }, (_, i) =>
    `<button type="button" data-score="${i + 1}" class="${cur === i + 1 ? 'sel' : ''}">${i + 1}</button>`).join('');
  scoreDialog.showModal();
}
scoreDialog.addEventListener('click', e => {
  if (e.target === scoreDialog) { scoreDialog.close(); return; }
  const v = e.target.dataset.score;
  if (!v) return;
  if (v !== 'close') setScore(scoreTarget.date, scoreTarget.kind, v === 'clear' ? null : Number(v));
  scoreDialog.close();
  render();
});

/* ---------------- backup ---------------- */
async function exportData() {
  const json = JSON.stringify(state, null, 2);
  const name = `routine-backup-${todayStr()}.json`;
  const file = new File([json], name, { type: 'application/json' });
  // iPhone은 공유 시트(파일에 저장, AirDrop 등)로 내보내기
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function importData() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json,.json';
  input.onchange = async () => {
    const f = input.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!Array.isArray(data.habits) || typeof data.records !== 'object') throw new Error('형식 오류');
      if (!confirm(`습관 ${data.habits.length}개가 든 백업이에요. 지금 데이터를 이 백업으로 바꿀까요?`)) return;
      state = normalize(data);
      await saveState();
      render();
      toast('백업을 불러왔어요.');
    } catch (e) { toast('백업 파일을 읽을 수 없어요.'); }
  };
  input.click();
}

/* ---------------- events ---------------- */
let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
}

document.querySelector('.tabbar').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  tab = b.dataset.tab;
  if (tab === 'tracker') trackerMonth = monthStart(new Date());
  if (tab === 'money') moneyAnchor = todayStr();
  render();
  window.scrollTo(0, 0);
});
$('#addBtn').addEventListener('click', () => {
  if (tab === 'money') { // 가계부 탭에서는 금액 입력칸으로
    const amt = view.querySelector('#expForm [name=amount]');
    window.scrollTo(0, 0);
    if (amt) amt.focus();
    return;
  }
  openHabitDialog();
});

view.addEventListener('change', e => {
  const k = e.target.dataset.change; if (!k) return;
  const y = k === 'year' ? Number(e.target.value) : trackerMonth.getFullYear();
  const mo = k === 'month' ? Number(e.target.value) : trackerMonth.getMonth();
  trackerMonth = new Date(y, mo, 1);
  renderTracker();
});

// 가계부: 금액 입력 시 천 단위 쉼표
view.addEventListener('input', e => {
  if (e.target.name !== 'amount') return;
  const digits = e.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 10);
  e.target.value = digits ? Number(digits).toLocaleString('ko-KR') : '';
});
// 가계부: 지출 추가
view.addEventListener('submit', e => {
  if (e.target.id !== 'expForm') return;
  e.preventDefault();
  const f = e.target;
  const amount = Number(f.amount.value.replace(/\D/g, ''));
  if (!amount) { toast('금액을 입력해 주세요.'); f.amount.focus(); return; }
  const date = /^\d{4}-\d{2}-\d{2}$/.test(f.date.value) ? f.date.value : todayStr();
  state.expenses.push({ id: uid(), date, amount, cat: pickedCat, memo: f.memo.value.trim() });
  saveState();
  // 추가한 날짜가 보이는 기간으로 이동
  const shown = moneyMode === 'week' ? weekDates(moneyAnchor) : monthDates(monthStart(parseYmd(moneyAnchor)));
  if (!shown.includes(date)) moneyAnchor = date;
  renderMoney();
  toast(`${CATS[pickedCat][1]} ${won(amount)} 추가됨`);
});

view.addEventListener('click', e => {
  const chip = e.target.closest('[data-cat]');
  if (chip) {
    pickedCat = chip.dataset.cat;
    view.querySelectorAll('.cat-chips button').forEach(b => b.classList.toggle('sel', b === chip));
    return;
  }
  const el = e.target.closest('[data-action]'); if (!el) return;
  const h = el.dataset.id && state.habits.find(x => x.id === el.dataset.id);
  switch (el.dataset.action) {
    case 'toggle': {
      const today = todayStr();
      setDone(h, today, !isDone(h, today));
      const y = window.scrollY;
      renderToday();
      window.scrollTo(0, y);
      const list = activeHabits().filter(x => isScheduled(x, today));
      if (list.length && list.every(x => isDone(x, today)) && isDone(h, today)) toast('오늘 루틴 모두 완료! 🎉');
      break;
    }
    case 'todayScore': {
      const today = todayStr(), v = Number(el.dataset.v);
      setScore(today, el.dataset.kind, getScore(today, el.dataset.kind) === v ? null : v);
      const y = window.scrollY;
      renderToday();
      window.scrollTo(0, y);
      break;
    }
    case 'grid': {
      const wrap = view.querySelector('.grid-wrap'), x = wrap.scrollLeft;
      setDone(h, el.dataset.date, !isDone(h, el.dataset.date));
      const y = window.scrollY;
      renderTracker();
      view.querySelector('.grid-wrap').scrollLeft = x;
      window.scrollTo(0, y);
      break;
    }
    case 'score': openScoreDialog(el.dataset.date, el.dataset.kind); break;
    case 'month':
      trackerMonth = new Date(trackerMonth.getFullYear(), trackerMonth.getMonth() + Number(el.dataset.dir), 1);
      renderTracker();
      break;
    case 'thisMonth': trackerMonth = monthStart(new Date()); renderTracker(); break;
    case 'move': {
      const list = activeHabits();
      const i = list.indexOf(h), j = i + Number(el.dataset.dir);
      if (j < 0 || j >= list.length) break;
      [list[i].order, list[j].order] = [list[j].order, list[i].order];
      saveState(); renderSettings();
      break;
    }
    case 'edit': openHabitDialog(h.id); break;
    case 'delete': if (deleteHabit(h.id)) renderSettings(); break;
    case 'moneyMode': moneyMode = el.dataset.mode; moneyAnchor = todayStr(); renderMoney(); break;
    case 'moneyMove': {
      const dir = Number(el.dataset.dir);
      if (moneyMode === 'week') moneyAnchor = addDays(mondayOf(moneyAnchor), 7 * dir);
      else { const m = monthStart(parseYmd(moneyAnchor)); moneyAnchor = ymd(new Date(m.getFullYear(), m.getMonth() + dir, 1)); }
      if (moneyAnchor > todayStr()) moneyAnchor = todayStr();
      renderMoney();
      break;
    }
    case 'openWeek': moneyMode = 'week'; moneyAnchor = el.dataset.date; renderMoney(); break;
    case 'delExp': {
      const x = state.expenses.find(v => v.id === el.dataset.id);
      if (!x || !confirm(`${x.memo || catOf(x)[1]} ${won(x.amount)} 내역을 삭제할까요?`)) break;
      state.expenses = state.expenses.filter(v => v.id !== x.id);
      saveState();
      const y = window.scrollY;
      renderMoney();
      window.scrollTo(0, y);
      break;
    }
    case 'budget': {
      const v = prompt('한 달 예산을 입력하세요 (원). 0을 넣으면 예산을 꺼요.', state.budget || '');
      if (v === null) break;
      const n = Number(String(v).replace(/\D/g, ''));
      state.budget = n || 0;
      saveState();
      renderMoney();
      break;
    }
    case 'samples':
      SAMPLE_HABITS.forEach((s, i) => state.habits.push({
        id: uid(), ...s, color: NAVY, days: [0, 1, 2, 3, 4, 5, 6], order: Date.now() + i, created: todayStr(), archived: false,
      }));
      saveState(); render();
      break;
    case 'export': exportData(); break;
    case 'import': importData(); break;
    case 'reset':
      if (confirm('모든 습관과 기록을 삭제할까요? 되돌릴 수 없어요.')) {
        state = emptyData();
        saveState(); render();
      }
      break;
  }
});

// 자정이 지나거나 앱으로 돌아오면 날짜 갱신
function refreshIfNewDay() { if (todayStr() !== lastRenderedDay) render(); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshIfNewDay(); });
setInterval(refreshIfNewDay, 60 * 1000);

/* ---------------- start ---------------- */
(async function init() {
  await loadState();
  render();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
