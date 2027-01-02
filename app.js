(() => {
'use strict';
const C = Core, $ = s => document.querySelector(s), view = $('#view'), sheet = $('#sheet');
const REPO = 'https://github.com/todayplus/card-note';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const won = n => (n < 0 ? '-' : '') + Math.abs(Math.round(n)).toLocaleString('ko-KR') + '원';
const man = n => n % 10000 ? won(n) : (n / 10000).toLocaleString('ko-KR') + '만';
const num = s => +String(s || '').replace(/[^\d]/g, '') || 0;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const today = () => C.ymd(new Date()), thisYm = () => today().slice(0, 7);
const md = d => +d.slice(5, 7) + '월 ' + +d.slice(8) + '일', wd = d => '일월화수목금토'[new Date(d + 'T12:00').getDay()];
const COLORS = ['#1f3a5f', '#0f5c6e', '#1d7a4c', '#8a6d1a', '#a8481f', '#8c2f4b', '#55439a', '#3b4448'];
const demo = new URLSearchParams(location.search).has('demo');
const blank = () => ({ v: 1, cards: [], txs: [], learned: {}, perk: {}, seen: {}, logTs: 0, logOn: false, rates: {}, budget: 0, salary: 0, pair: '', theme: '', lastBackup: '' });
let S = blank(), tab = 'home', ym = thisYm(), filt = { q: '', card: '', cat: '', cal: false, day: '' }, pick = 'food', catalog = [], seed = {}, key = null, salt = null, locked = false, rev = 0, E = null, form = null;

/* ---------- 저장: 이 기기의 IndexedDB. 잠금을 켜면 AES-GCM 으로 암호화 ---------- */
let dbp;
const db = () => dbp || (dbp = new Promise((ok, no) => { const r = indexedDB.open('todayplus-card-note', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
const kv = async (mode, f) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('kv', mode), q = f(t.objectStore('kv')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); }); };
const b64 = u => { let s = ''; u = new Uint8Array(u); for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function derive(pw, slt) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: slt, iterations: 600000, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
async function seal(obj, k, slt) { const iv = crypto.getRandomValues(new Uint8Array(12)); return { app: 'card-note', enc: 1, salt: b64(slt), iv: b64(iv), data: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify(obj)))) }; }
async function unseal(box, k) { return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, k, unb64(box.data)))); }
let chain = Promise.resolve();
function save() {
  E = null; if (demo) return chain;
  const snap = JSON.stringify(S), k = key, slt = salt;
  chain = chain.then(async () => { const obj = JSON.parse(snap), body = k ? await seal(obj, k, slt) : obj; rev = Date.now(); const r = rev; await kv('readwrite', s => { s.put(r, 'rev'); return s.put(body, 'state'); }); }).catch(e => { console.error(e); toast('저장하지 못했습니다. 저장공간을 확인하고 백업해 두세요.'); });
  return chain;
}
const rates = () => Object.assign({}, seed, S.rates);
const fxStr = f => f.cur + ' ' + f.amt.toLocaleString('en-US', { minimumFractionDigits: f.amt % 1 ? 2 : 0 });
/** 같은 도메인의 환율계산기가 매일 받아 두는 수출입은행 환율을 읽어 날짜별로 쌓는다 */
async function loadRates() {
  try { seed = (await (await fetch('rates.json')).json()).rates || {}; } catch (e) { }
  try {
    const r = await fetch(new URL('../exchange-rate-calculator/data/kexim.json', location.origin + location.pathname)); if (!r.ok) return; const j = await r.json(), o = {};
    if (!/^\d{4}-\d\d-\d\d$/.test(j.date)) return;
    for (const [k, v] of Object.entries(j.rates || {})) if (v.tts > 0 && v.unit > 0) o[k === 'CNH' ? 'CNY' : k] = Math.round(v.tts / v.unit * 1e6) / 1e6;
    if (o.USD) seed[j.date] = o;
  } catch (e) { console.warn(e); }
}
function applyRates() { // 잠금이 풀린 뒤에만 부른다
  const have = Object.keys(S.rates || {}).length; S.rates = Object.assign({}, S.rates, seed);
  const n = C.fillFx(S, S.rates); if (n || Object.keys(S.rates).length !== have) save(); return n;
}
const engine = () => E || (E = C.engine(S));
const cardOf = id => S.cards.find(c => c.id === id);
const live = () => S.cards.filter(c => !c.closed);
const sumOf = l => l.reduce((a, t) => a + C.signed(t), 0);
const inYm = m => S.txs.filter(t => t.date.startsWith(m));

let tt; function toast(m) { const e = $('#toast'); e.textContent = m; clearTimeout(tt); if (e.showPopover) { if (e.matches(':popover-open')) e.hidePopover(); if (m) e.showPopover(); } e.classList.toggle('on', !!m); if (m) tt = setTimeout(() => toast(''), 3500); }
const ic = { home: '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/>', list: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>', cards: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 11h18"/>', stat: '<path d="M5 20v-7M12 20V5M19 20v-10"/>', more: '<path d="M5 7h14M5 12h14M5 17h14"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', l: '<path d="M15 5l-7 7 7 7"/>', r: '<path d="M9 5l7 7-7 7"/>' };
const svg = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ic[n]}</svg>`;
const dot = c => `<span class="dot" style="--c:${c ? esc(c.color) : '#8a979a'}" aria-hidden="true"></span>`;
const btn = (a, label, cls = '', v = '') => `<button type="button" class="${cls}" data-a="${a}" data-v="${esc(v)}">${label}</button>`;
const chip = (a, v, label, on) => `<button type="button" class="chip" data-a="${a}" data-v="${esc(v)}" aria-pressed="${!!on}">${esc(label)}</button>`;

/* ---------- 화면 ---------- */
function render() {
  document.documentElement.dataset.theme = S.theme || '';
  if (locked) { $('#nav').hidden = true; view.innerHTML = `<form class="lock" data-f="unlock"><h1>카드노트가 잠겨 있습니다</h1><label class="f">암호<input name="pw" type="password" autocomplete="current-password" autofocus required></label><button class="btn wide">열기</button><p class="sub">암호를 잊으면 기록을 되살릴 수 없습니다. 백업 파일이 있으면 브라우저 데이터를 지운 뒤 복원하세요.</p></form>`; return; }
  const nav = $('#nav'); nav.hidden = false;
  nav.innerHTML = '<div>' + [['home', '홈'], ['list', '내역'], ['cards', '카드'], ['stat', '분석'], ['more', '더보기']].map(([k, n]) => `<button type="button" data-a="tab" data-v="${k}" ${tab === k ? 'aria-current="page"' : ''}>${svg(k)}${n}</button>`).join('') + '</div>';
  view.innerHTML = (demo ? `<div class="alert" style="margin:0 0 16px"><span>예시 화면입니다. 저장되지 않습니다.</span>${btn('leaveDemo', '끝내기', 'link')}</div>` : '') + ({ home, list, cards: cardsView, stat, more })[tab]();
}
const txRow = t => { const c = cardOf(t.cardId); return `<button type="button" data-a="tx" data-v="${t.id}">${dot(c)}<span class="g" style="flex:1;min-width:0"><span class="${t.cancelled ? 'strike' : ''}">${esc(t.merchant)}</span><br><span class="sub">${t.fx ? esc(fxStr(t.fx)) : t.time} · ${esc(C.CATS[t.cat] || '기타')}${t.inst > 1 ? ' · ' + t.inst + '개월' : ''}${t.memo ? ' · ' + esc(t.memo) : ''}</span></span><span class="r num"><span class="${t.cancelled ? 'strike' : ''}">${t.fx && !t.amount ? esc(fxStr(t.fx)) : won(t.neg ? -t.amount : t.amount)}</span><br>${t.cancelled ? '<span class="tag">취소됨</span>' : t.review ? '<span class="tag">확인 필요</span>' : t.est ? '<span class="tag">예상 환산</span>' : t.biz ? '<span class="tag">회사경비</span>' : ''}</span></button>`; };

function gauge(v, tiers) {
  const max = tiers[tiers.length - 1], w = Math.min(100, v / max * 100);
  return `<div class="gauge" role="img" aria-label="실적 ${won(v)}, 구간 ${tiers.map(man).join(', ')}"><i class="${v >= max ? 'full' : ''}" style="width:${w}%"></i>${tiers.map(t => { const p = t / max * 100; return `${p < 100 ? `<b style="left:${p}%"></b>` : ''}<span class="${p === 100 ? 'end' : ''}" style="left:${p}%">${man(t)}</span>`; }).join('')}</div>`;
}
function perfBox(c, m) {
  const e = engine(), p = e.perf(c, m), ts = c.tiers || [], next = ts.find(t => p < t);
  const d = m === thisYm() ? C.lastDay(m) - +today().slice(8) : -1, nm = +C.addYm(m, 1).slice(5) + '월';
  const msg = !ts.length ? '실적 조건 없음' : next ? `<b class="warn">${won(next - p)}</b> 더 쓰면 ${nm} 혜택 ${man(next)} 구간${d >= 0 ? ` · ${d ? d + '일 남음' : '오늘까지'}` : ''}` : `<b class="ok">${nm} 혜택 조건 달성</b>`;
  return `<button type="button" class="box" style="display:block;width:100%" data-a="card" data-v="${c.id}"><div class="between"><span class="row" style="gap:8px">${dot(c)}<b>${esc(c.name)}</b></span><span class="num">${won(p)}</span></div>${ts.length ? gauge(p, ts) : '<div style="height:6px"></div>'}<p class="sub">${msg}</p></button>`;
}
function home() {
  const m = thisYm(), dd = +today().slice(8), l = inYm(m), s = sumOf(l), pm = C.addYm(m, -1), prev = sumOf(inYm(pm).filter(t => +t.date.slice(8) <= dd)), hasPrev = inYm(pm).length > 0;
  if (!S.cards.length && !S.txs.length) return `<h1 style="font-size:26px;line-height:1.35;margin-top:24px">카드 결제 알림을 모아<br>실적과 혜택을 챙깁니다</h1><p style="margin:12px 0 24px">카드를 먼저 등록하세요. 카드와 사용내역은 이 기기에만 저장되고 GitHub나 다른 서버로 보내지 않습니다.</p>${btn('addCard', '카드 등록', 'btn wide')}<div class="btns">${btn('restore', '백업 불러오기', 'btn line')}${btn('demo', '예시 보기', 'btn line')}</div>`;
  const rev = S.txs.filter(t => t.review && !t.cancelled), dbl = C.doubles(S.txs), bills = live().map(c => [c, C.nextBill(S, c, today())]).filter(x => x[1] && x[1].sum).sort((a, b) => a[1].date < b[1].date ? -1 : 1);
  const pv = live().map(c => { const b = engine().benefit(c, m); return b.total; }).reduce((a, b) => a + b, 0);
  return `<div class="between"><h1>${+m.slice(5)}월 사용</h1>${syncLink('link')}</div><p class="big num">${won(s)}</p><p class="sub">${hasPrev ? `지난달 ${dd}일까지보다 <b class="${s > prev ? 'bad' : 'ok'}">${won(Math.abs(s - prev))} ${s > prev ? '많음' : '적음'}</b>` : '지난달 기록이 쌓이면 비교해 드립니다'}${pv ? ` · 예상 혜택 <b>${won(pv)}</b>` : ''}</p>
  ${S.budget ? `<div class="gauge plain" role="img" aria-label="예산 사용"><i class="${s > S.budget ? '' : 'full'}" style="width:${Math.min(100, s / S.budget * 100)}%;${s > S.budget ? 'background:var(--bad)' : ''}"></i></div><p class="sub" style="margin-top:6px">${s > S.budget ? `예산 ${won(S.budget)}보다 ${won(s - S.budget)} 초과` : `예산 ${won(S.budget)} 중 ${won(S.budget - s)} 남음 · 하루 ${won((S.budget - s) / Math.max(1, C.lastDay(m) - dd + 1))}`}</p>` : ''}
  ${rev.length ? `<button type="button" class="alert" data-a="review"><span>확인이 필요한 결제 ${rev.length}건</span>${svg('r')}</button>` : ''}${dbl.length ? `<button type="button" class="alert" data-a="double"><span>중복 결제가 의심되는 내역 ${dbl.length}건</span>${svg('r')}</button>` : ''}
  <h2>이번 달 실적</h2>${live().map(c => perfBox(c, m)).join('') || btn('addCard', '카드 등록', 'btn wide')}
  ${bills.length ? `<h2>다가오는 카드값</h2><div class="list">${bills.map(([c, b]) => `<button type="button" data-a="bill" data-v="${c.id}">${dot(c)}<span class="g" style="flex:1">${esc(c.name)}<br><span class="sub">${md(b.date)} (${wd(b.date)})</span></span><b class="num">${won(b.sum)}</b></button>`).join('')}</div><p class="sub" style="margin-top:6px">기록된 내역으로 계산한 예상액입니다. 연회비, 할부 수수료, 할인은 빠져 있습니다.</p>` : ''}
  ${live().length > 1 ? `<h2>지금 어떤 카드를 쓸까</h2><div class="chips">${['food', 'cafe', 'conv', 'mart', 'online', 'delivery', 'taxi', 'transit', 'phone', 'util', 'medical', 'culture', 'shop', 'fuel'].map(k => chip('pick', k, C.CATS[k], pick === k)).join('')}</div>${advise()}` : ''}
  <h2>최근 내역</h2>${S.txs.length ? `<div class="list">${S.txs.slice().sort((a, b) => b.ts - a.ts).slice(0, 5).map(txRow).join('')}</div>` : '<p class="sub">아직 기록이 없습니다. 결제 문자를 붙여넣거나 자동감지를 연결하세요.</p>'}${btn('add', '결제 추가', 'btn fab')}`;
}
function advise() {
  const amt = num((form && form.adv) || 30000), now = new Date(), e = engine();
  const names = { food: '식당', cafe: '스타벅스', conv: '편의점', mart: '이마트', online: '쿠팡', delivery: '배달의민족', taxi: '택시', transit: '지하철', phone: '통신요금', util: '전기요금', medical: '약국', culture: '영화', shop: '올리브영', fuel: '주유소' };
  const r = live().map(c => { const x = { id: '_x', cardId: c.id, date: C.ymd(now), time: C.hm(now), ts: +now, amount: amt, cat: pick, merchant: names[pick] || '', inst: 1 }; const base = e.benefit(c, thisYm()), b = e.benefit(c, thisYm(), x), p = e.perf(c, thisYm()), nx = (c.tiers || []).find(t => p < t); return { c, v: b.total - base.total, why: (b.per._x || {}).name, need: nx ? nx - p : 0 }; }).sort((a, b) => b.v - a.v || (b.need > 0) - (a.need > 0) || a.need - b.need);
  return `<label class="f">쓸 금액<input class="num" data-i="adv" inputmode="numeric" value="${amt.toLocaleString()}"></label><div class="list" id="adv" style="margin-top:10px">${advRows(r)}</div>`;
}
const advRows = r => r.map(({ c, v, why, need }, i) => `<div>${dot(c)}<span class="g" style="flex:1">${i === 0 && v ? '<b>' + esc(c.name) + '</b>' : esc(c.name)}<br><span class="sub">${why ? esc(why) : '예상 혜택 없음'}${need ? ` · 실적 ${won(need)} 부족` : ''}</span></span><b class="num ${v ? 'ok' : 'sub'}">${v ? won(v) : '-'}</b></div>`).join('');
const monthNav = () => `<div class="between" style="align-items:center"><button type="button" class="x" data-a="ym" data-v="-1" aria-label="이전 달">${svg('l')}</button><h1 class="num">${ym.slice(0, 4)}년 ${+ym.slice(5)}월</h1><button type="button" class="x" data-a="ym" data-v="1" aria-label="다음 달" ${ym >= thisYm() ? 'style="visibility:hidden"' : ''}>${svg('r')}</button></div>`;
function listRows() {
  const q = filt.q.trim().toLowerCase();
  let l = (q ? S.txs : inYm(ym)).filter(t => (!q || (t.merchant + ' ' + (t.memo || '')).toLowerCase().includes(q)) && (!filt.card || t.cardId === filt.card || (filt.card === '-' && !t.cardId)) && (!filt.cat || t.cat === filt.cat)).sort((a, b) => b.ts - a.ts);
  let h = `<p class="sub" style="margin:12px 4px 0">${q ? '전체 기간 ' : ''}${l.length}건 · <b class="num">${won(sumOf(l))}</b></p>`;
  if (filt.cal && !q) {
    const by = {}; l.forEach(t => by[t.date] = (by[t.date] || 0) + C.signed(t));
    h += `<div class="cal" style="margin-top:12px">${[...'일월화수목금토'].map(x => `<span class="h">${x}</span>`).join('')}${'<span class="x"></span>'.repeat(new Date(ym + '-01T12:00').getDay())}${Array.from({ length: C.lastDay(ym) }, (_, i) => { const d = ym + '-' + String(i + 1).padStart(2, '0'); return `<button type="button" class="num ${filt.day === d ? 'on' : ''}" data-a="day" data-v="${d}"><b>${i + 1}</b>${by[d] ? (Math.round(by[d] / 1000) / 10).toLocaleString() + '만' : ''}</button>`; }).join('')}</div>`;
    if (filt.day) l = l.filter(t => t.date === filt.day);
  }
  let day = ''; const g = {}; l.forEach(t => g[t.date] = (g[t.date] || 0) + C.signed(t));
  l.slice(0, 400).forEach(t => { if (t.date !== day) { h += (day ? '</div>' : '') + `<div class="day"><span>${q ? t.date.slice(0, 4) + '년 ' : ''}${md(t.date)} (${wd(t.date)})</span><span class="num">${won(g[t.date])}</span></div><div class="list">`; day = t.date; } h += txRow(t); });
  return h + (day ? '</div>' : '<p class="sub" style="margin:28px 4px">해당하는 내역이 없습니다.</p>') + (l.length > 400 ? '<p class="sub">최근 400건만 보입니다. 검색으로 좁혀 보세요.</p>' : '');
}
const list = () => monthNav() + `<input class="in" type="search" data-i="q" placeholder="가맹점·메모 검색" aria-label="가맹점·메모 검색" value="${esc(filt.q)}"><div class="chips" style="margin-top:10px">${chip('cal', '', '달력', filt.cal)}${chip('fcard', '', '모든 카드', !filt.card)}${live().map(c => chip('fcard', c.id, c.name, filt.card === c.id)).join('')}${S.txs.some(t => !t.cardId) ? chip('fcard', '-', '카드 미지정', filt.card === '-') : ''}</div>${filt.cat ? `<div class="chips" style="margin-top:8px">${chip('fcat', '', C.CATS[filt.cat] + ' 분류만 보는 중 · 해제', true)}</div>` : ''}<div id="rows">${listRows()}</div>${btn('add', '결제 추가', 'btn fab')}`;

const cardsView = () => `<div class="between"><h1>내 카드</h1>${btn('addCard', '카드 추가', 'link')}</div><div style="height:8px"></div>${live().map(c => perfBox(c, thisYm())).join('') || '<p class="sub">등록한 카드가 없습니다.</p>'}${S.cards.some(c => c.closed) ? `<h2>쓰지 않는 카드</h2><div class="list">${S.cards.filter(c => c.closed).map(c => `<button type="button" data-a="card" data-v="${c.id}">${dot(c)}<span>${esc(c.name)}</span></button>`).join('')}</div>` : ''}`;

function stat() {
  const l = inYm(ym), g = {}, mg = {}; l.forEach(t => { const v = C.signed(t); g[t.cat] = (g[t.cat] || 0) + v; mg[t.merchant] = (mg[t.merchant] || 0) + v; });
  const cs = Object.entries(g).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]), mx = cs[0] ? cs[0][1] : 1, ms = Object.entries(mg).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const six = Array.from({ length: 6 }, (_, i) => C.addYm(ym, i - 5)).map(m => [m, sumOf(inYm(m))]), sm = Math.max(1, ...six.map(x => x[1]));
  const e = engine(), bs = live().map(c => [c, e.benefit(c, ym).total]).filter(x => x[1]), rc = C.recurring(S.txs, today()), biz = l.filter(t => t.biz && !t.cancelled), y = ym.slice(0, 4), dv = C.yearDeduct(S, y), th = S.salary * .25, tot = dv.credit + dv.check;
  return monthNav() + `<p class="big num" style="margin-top:8px">${won(sumOf(l))}</p>
  <h2>분류별</h2><div class="box">${cs.map(([k, v]) => `<button type="button" class="bar" data-a="gocat" data-v="${k}"><span>${C.CATS[k]}</span><span><i style="width:${Math.max(1, v / mx * 100)}%"></i></span><span class="num r">${won(v)}</span></button>`).join('') || '<p class="sub">이 달 기록이 없습니다.</p>'}</div>
  <h2>최근 6개월</h2><div class="box"><div class="cols">${six.map(([m, v]) => `<div class="${m === ym ? 'now' : ''}"><span class="num">${v ? Math.round(v / 1e4).toLocaleString() + '만' : ''}</span><i style="height:${v / sm * 100}px"></i><span>${+m.slice(5)}월</span></div>`).join('')}</div></div>
  ${ms.length ? `<h2>많이 쓴 곳</h2><div class="list">${ms.map(([k, v]) => `<button type="button" data-a="goq" data-v="${esc(k)}"><span class="g" style="flex:1">${esc(k)}</span><b class="num">${won(v)}</b></button>`).join('')}</div>` : ''}
  ${bs.length ? `<h2>예상 혜택</h2><div class="list">${bs.map(([c, v]) => `<button type="button" data-a="card" data-v="${c.id}">${dot(c)}<span class="g" style="flex:1">${esc(c.name)}</span><b class="num ok">${won(v)}</b></button>`).join('')}</div>` : ''}
  <h2>정기결제</h2>${rc.length ? `<div class="list">${rc.map(r => `<div><span class="g" style="flex:1">${esc(r.name)}<br><span class="sub">다음 예상 ${md(r.next)}</span></span><b class="num">${won(r.amount)}</b></div>`).join('')}</div><p class="sub" style="margin-top:6px">매달 합계 ${won(rc.reduce((a, r) => a + r.amount, 0))}</p>` : '<p class="sub">두 달 연속 비슷한 날짜와 금액으로 결제되면 여기에 모입니다.</p>'}
  <h2>회사경비</h2><div class="box between" style="align-items:center"><span>${biz.length}건 · <b class="num">${won(sumOf(biz))}</b></span>${biz.length ? btn('csvBiz', '엑셀용 파일', 'link') : '<span class="sub">내역에서 회사경비를 켜면 모입니다</span>'}</div>
  <h2>${y}년 카드 소득공제 문턱</h2><div class="box">${S.salary ? `<p>${tot >= th ? `<b class="ok">문턱을 ${won(tot - th)} 넘었습니다.</b> 넘은 금액은 신용 15%, 체크 30%로 공제됩니다.` : `<b>${won(th - tot)}</b> 더 쓰면 문턱(총급여의 25%, ${won(th)})을 넘습니다.`}</p><div class="gauge plain"><i class="${tot >= th ? 'full' : ''}" style="width:${Math.min(100, tot / th * 100)}%"></i></div>` : '<p>총급여를 넣으면 공제가 시작되는 금액까지 얼마 남았는지 보여 드립니다.</p>'}<p class="sub" style="margin-top:8px">신용 ${won(dv.credit)} · 체크 ${won(dv.check)}<br>앱에 기록된 금액만 셉니다. 세금, 공과금, 통신, 보험, 관리비, 상품권, 해외, 회사경비는 뺐습니다. 공제 한도와 추가공제는 홈택스에서 확인하세요.</p>${btn('salary', S.salary ? '총급여 바꾸기' : '총급여 입력', 'link')}</div>`;
}
const syncLink = cls => S.logOn ? btn('sync', '새 알림 가져오기', cls) : '';
const more = () => `<h1>더보기</h1><h2>결제 알림</h2><div class="list">${btn('auto', '<span class="g" style="flex:1">자동감지 연결<br><span class="sub">문자·카카오톡·카드 앱 알림</span></span><span class="sub">' + (S.logOn ? '연결됨' : '연결 안 됨') + '</span>')}${btn('paste', '문자·알림 붙여넣기')}${btn('fileText', '카카오톡 대화·문자 파일 가져오기')}</div>
<h2>안전</h2><div class="list">${btn('lock', `<span class="g" style="flex:1">암호 잠금<br><span class="sub">켜면 기록을 암호화해 저장합니다</span></span><span class="sub">${key ? '켜짐' : '꺼짐'}</span>`)}${btn('backup', `<span class="g" style="flex:1">백업 파일 만들기<br><span class="sub">${S.lastBackup ? '마지막 ' + S.lastBackup : '아직 백업하지 않았습니다'}</span></span>`)}${btn('restore', '백업 불러오기')}${btn('csvAll', '전체 내역 엑셀용(CSV) 저장')}</div>
<h2>설정</h2><div class="list">${btn('budget', `<span class="g" style="flex:1">월 예산</span><span class="sub num">${S.budget ? won(S.budget) : '없음'}</span>`)}${btn('salary', `<span class="g" style="flex:1">총급여(연)</span><span class="sub num">${S.salary ? won(S.salary) : '없음'}</span>`)}${btn('fxInfo', `<span class="g" style="flex:1">해외결제 환율</span><span class="sub num">${(r => r ? '달러 ' + r.rate.toLocaleString('ko-KR') + '원' : '없음')(C.rateOn(rates(), 'USD', today()))}</span>`)}${btn('theme', `<span class="g" style="flex:1">화면 색</span><span class="sub">${({ '': '기기 설정', light: '밝게', dark: '어둡게' })[S.theme || '']}</span>`)}${deferred ? btn('install', '홈 화면에 앱 설치') : ''}${btn('demo', '예시 보기')}${btn('wipe', '<span class="bad">모든 기록 지우기</span>')}</div>
<p class="sub" style="margin-top:16px">카드번호는 끝 4자리만 받습니다. 비밀번호, 유효기간, CVC는 저장하지 않습니다.</p>`;

/* ---------- 아래에서 올라오는 창 ---------- */
function open(title, body) { sheet.innerHTML = `<div class="sh"><header><h1>${title}</h1><button type="button" class="x" data-a="close" aria-label="닫기">${svg('x')}</button></header>${body}</div>`; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; }
const close = () => sheet.open && sheet.close();
const opts = (o, v) => o.map(([k, n]) => `<option value="${esc(k)}" ${String(k) === String(v) ? 'selected' : ''}>${esc(n)}</option>`).join('');
const cats = v => opts(Object.entries(C.CATS), v);
const CURS = ['USD', 'JPY', 'EUR', 'CNY', 'GBP', 'HKD', 'SGD', 'AUD', 'CAD', 'THB', 'CHF', 'VND', 'TWD'];
function fxNote(t) {
  const r = t.fx && C.rateOn(rates(), t.fx.cur, t.date), base = '비워 두면 결제일 환율로 계산합니다. 카드사 앱에 확정 금액이 나오면 그 금액으로 고치세요.';
  return t.est && r ? `${md(r.date)} 환율 ${r.rate.toLocaleString('ko-KR', { maximumFractionDigits: 2 })}원에 수수료 ${C.fxFee(cardOf(t.cardId))}%를 더한 예상액입니다. ${base}` : base;
}
function txSheet(t) {
  const isNew = !t; t = t || { id: '', merchant: '', amount: 0, date: today(), time: C.hm(new Date()), cardId: (live()[0] || {}).id || '', cat: 'etc', inst: 1 };
  const b = !isNew && t.cardId && !t.cancelled ? engine().benefit(cardOf(t.cardId), t.date.slice(0, 7)).per[t.id] : null;
  open(isNew ? '결제 직접 입력' : '결제 내역', `<form data-f="tx" data-id="${t.id}">${b ? `<p class="ok">${esc(b.name)} · 예상 ${won(b.v)}</p>` : ''}
  <div class="two"><label class="f">통화<select name="cur" data-i="cur">${opts([['', '원'], ['USD', '미국 달러'], ['JPY', '일본 엔'], ['EUR', '유로'], ['CNY', '중국 위안'], ['GBP', '영국 파운드'], ['HKD', '홍콩 달러'], ['SGD', '싱가포르 달러'], ['AUD', '호주 달러'], ['CAD', '캐나다 달러'], ['THB', '태국 바트'], ['CHF', '스위스 프랑'], ['VND', '베트남 동'], ['TWD', '대만 달러']].concat(t.fx && !CURS.includes(t.fx.cur) ? [[t.fx.cur, t.fx.cur]] : []), t.fx ? t.fx.cur : '')}</select></label><label class="f" data-fx ${t.fx ? '' : 'hidden'}>외화 금액<input name="famt" class="num" inputmode="decimal" value="${t.fx ? t.fx.amt : ''}"></label></div>
  <label class="f"><span data-wl>${t.fx ? '원화 금액' : '금액'}</span><input name="amount" class="num" inputmode="numeric" data-money value="${t.amount ? t.amount.toLocaleString() : ''}"></label><p class="sub" data-fx ${t.fx ? '' : 'hidden'} style="margin-top:6px">${fxNote(t)}</p><label class="f">가맹점<input name="merchant" required maxlength="40" value="${esc(t.merchant)}"></label>
  <label class="f">카드<select name="cardId"><option value="">미지정</option>${opts(S.cards.map(c => [c.id, C.issuerName(c.issuer) + ' ' + c.name]), t.cardId)}</select></label>
  ${!isNew && !t.cardId && /^\d{4}$/.test(t.last4 || '') ? `<label class="ck"><input type="checkbox" name="remember" checked>끝자리 ${t.last4} 결제는 앞으로 이 카드로</label>` : ''}
  <div class="two"><label class="f">날짜<input type="date" name="date" required value="${t.date}"></label><label class="f">시각<input type="time" name="time" required value="${t.time}"></label><label class="f">분류<select name="cat">${cats(t.cat)}</select></label><label class="f">할부<select name="inst">${opts([[1, '일시불'], ...Array.from({ length: 35 }, (_, i) => [i + 2, i + 2 + '개월'])], t.inst || 1)}</select></label></div>
  <label class="f">메모<input name="memo" maxlength="80" value="${esc(t.memo)}"></label>
  <label class="ck"><input type="checkbox" name="learn">이 가맹점은 앞으로 이 분류로</label><label class="ck"><input type="checkbox" name="free" ${t.free ? 'checked' : ''}>무이자 할부</label><label class="ck"><input type="checkbox" name="biz" ${t.biz ? 'checked' : ''}>회사경비</label><label class="ck"><input type="checkbox" name="noPerf" ${t.noPerf ? 'checked' : ''}>카드 실적에서 빼기</label>${isNew ? '' : `<label class="ck"><input type="checkbox" name="cancelled" ${t.cancelled ? 'checked' : ''}>취소된 결제</label>`}
  <div class="btns">${isNew ? '' : btn('delTx', '삭제', 'btn del', t.id)}<button class="btn">저장</button></div></form>${t.raw ? `<details style="margin-top:14px"><summary class="sub">받은 메시지</summary><p class="sub" style="white-space:pre-wrap">${esc(t.raw)}</p></details>` : ''}`);
}
const listSheet = (title, l, note = '') => open(title, (note ? `<p class="sub" style="margin-bottom:10px">${note}</p>` : '') + `<div class="list">${l.map(txRow).join('')}</div>`);

function cardSheet(c) {
  const e = engine(), m = thisYm(), b = e.benefit(c, m), pu = S.perk[c.id] || {};
  const pk = (c.perks || []).map((p, i) => { const u = pu[p.name] || [], um = u.filter(d => d.startsWith(m)).length, uy = u.filter(d => d.startsWith(m.slice(0, 4))).length; const full = (p.month && um >= p.month) || (p.year && uy >= p.year); return `<div><span class="g" style="flex:1">${esc(p.name)}<br><span class="sub">${p.month ? `이번 달 ${um}/${p.month}회 ` : ''}${p.year ? `올해 ${uy}/${p.year}회` : ''}${p.tip ? '<br>' + esc(p.tip) : ''}</span></span><span style="display:flex;gap:4px">${u.length ? btn('perkUndo', '취소', 'link', c.id + '|' + i) : ''}${full ? '<span class="sub">다 씀</span>' : btn('perk', '사용함', 'link', c.id + '|' + i)}</span></div>`; }).join('');
  open(esc(c.name), `<p class="sub">${esc(C.issuerName(c.issuer))} ${c.kind === 'check' ? '체크카드' : '신용카드'}${(c.nums || []).length ? ' · ' + c.nums.map(esc).join(', ') : ''}${c.fee ? ' · 연회비 ' + esc(c.fee) : ''}</p>${(c.nums || []).length ? '' : '<p class="warn" style="margin-top:8px">카드번호 끝 4자리를 넣으면 같은 카드사의 다른 카드와 섞이지 않습니다.</p>'}
  <h2>이번 달 혜택 <span class="sub">${(c.tiers || []).length ? (b.tier < 0 ? '지난달 실적 미달' : `지난달 실적 ${man(c.tiers[b.tier])} 구간`) : '실적 조건 없음'} (${won(e.perf(c, C.addYm(m, -1)))})</span></h2>
  <div class="list">${b.groups.map(g => `<div><span class="g" style="flex:1"><span class="${g.on ? '' : 'sub'}">${esc(g.r.name)}</span><br><span class="sub">${g.on ? (g.cap != null ? `한도 ${won(g.cap)} 중 ${won(g.cap - g.used)} 남음${g.r.group ? ' (통합)' : ''}` : '금액 한도 없음') + (g.r.perMonth ? ` · ${g.count}/${g.r.perMonth}회` : '') : '실적 조건을 채우면 적용'}</span></span><b class="num ${g.used ? 'ok' : 'sub'}">${won(g.used)}</b></div>`).join('') || '<p class="sub">등록한 혜택 규칙이 없습니다.</p>'}</div>
  ${pk ? `<h2>횟수 혜택</h2><div class="list">${pk}</div>` : ''}${(c.notes || []).length ? `<h2>확인할 점</h2><ul class="sub" style="padding-left:18px;margin:0">${c.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
  <p class="sub" style="margin-top:12px">혜택은 알림 내용으로 계산한 예상입니다.${/^https:\/\//.test(c.source || '') ? ` <a class="link" target="_blank" rel="noopener noreferrer" href="${esc(c.source)}">조건 출처</a> (${esc(c.checked || '')} 확인)` : ''}</p>
  <div class="btns">${btn('editCard', '카드·조건 수정', 'btn line', c.id)}${btn('goCard', '이 카드 내역', 'btn', c.id)}</div>`);
}
function catalogSheet() {
  open('카드 등록', `<p class="sub">조건을 미리 찾아 둔 카드입니다. 고르면 실적과 혜택이 채워지고, 등록 전에 고칠 수 있습니다.</p><div class="list" style="margin-top:12px">${catalog.map((c, i) => `<button type="button" data-a="fromCat" data-v="${i}"><span class="g" style="flex:1">${esc(c.name)}<br><span class="sub">${esc(C.issuerName(c.issuer))} · ${c.kind === 'check' ? '체크' : '신용'} · ${c.tiers.length ? '실적 ' + c.tiers.map(man).join('/') : '실적 조건 없음'}</span></span>${svg('r')}</button>`).join('')}</div><h2>목록에 없는 카드</h2><div class="list">${btn('ai', '<span>AI로 조건 찾아 넣기<br><span class="sub">질문을 복사해 Claude에 물어본 뒤 답을 붙여넣습니다</span></span>')}${btn('blankCard', '직접 입력')}</div>`);
}
const PROMPT = n => `「${n}」 카드의 현재 혜택과 전월실적 조건을 카드사 공식 페이지에서 찾아 아래 JSON 하나로만 답해 줘. 확인하지 못한 값은 지어내지 말고 notes에 적어 줘.
{"issuer":"${C.ISSUERS.map(i => i[0]).join('|')}","kind":"credit|check","name":"카드명","fee":"연회비","tiers":[전월실적 구간(원), 낮은 순],"perfNot":[실적 제외 분류],"perfNoFree":무이자할부 실적 제외면 true,"rules":[{"name":"혜택명","rate":할인·적립률(%),"cats":[분류],"min":건당 최소금액,"base":건당 할인 적용 최대 결제금액,"perTx":건당 최대 할인액,"perDay":일 횟수,"perMonth":월 횟수,"cap":[실적 구간별 월 한도(원)],"tier":0부터 센 필요 구간 번호,"free":실적과 무관하면 true,"perfOut":할인받은 결제가 실적에서 빠지는 비율(전액 1, 절반 0.5)}],"perks":[{"name":"횟수 혜택","month":월 횟수,"year":연 횟수,"tip":"이용 방법"}],"notes":["주의할 점"],"source":"공식 페이지 주소"}
분류는 다음 영문만 사용: ${Object.entries(C.CATS).map(([k, v]) => k + '=' + v).join(', ')}, *=전체. 해당 없는 항목은 빼 줘.`;
const aiSheet = () => open('AI로 조건 찾아 넣기', `<form data-f="ai"><label class="f">카드 이름<input name="n" data-i="ain" placeholder="예: 현대카드 ZERO Edition3"></label><div class="btns">${btn('copyAi', '질문 복사', 'btn line')}</div><label class="f">받은 답 붙여넣기<textarea name="j" required placeholder="{ ... }"></textarea></label><div class="btns"><button class="btn">조건 넣기</button></div></form><p class="sub" style="margin-top:12px">카드 이름만 물어봅니다. 카드번호나 사용내역은 질문에 들어가지 않습니다.</p>`);
/** 붙여넣은 조건에서 아는 항목만 형식에 맞게 받아들인다 */
function cleanCard(o) {
  const nn = v => Number.isFinite(+v) && +v > 0 ? +v : undefined, str = (v, n = 80) => String(v == null ? '' : v).slice(0, n), okCat = a => (Array.isArray(a) ? a : [a]).filter(k => k === '*' || C.CATS[k]);
  if (!o || typeof o !== 'object' || !o.name) throw 0;
  const tiers = (o.tiers || []).map(nn).filter(Boolean).sort((a, b) => a - b).slice(0, 6);
  const rule = r => { const x = { name: str(r.name, 40) || '혜택' }; for (const k of ['rate', 'min', 'base', 'perTx', 'perDay', 'perMonth', 'amount', 'tier', 'perfOut']) if (nn(r[k])) x[k] = nn(r[k]); if (x.perfOut > 1) x.perfOut = 1; if (x.tier) x.tier = Math.floor(x.tier); const cs = okCat(r.cats || []); x.cats = cs.length ? cs : ['etc']; if (r.not) x.not = okCat(r.not); if (Array.isArray(r.cap)) { const cp = r.cap.map(v => Math.max(0, +v || 0)); if (cp.length) x.cap = cp; } else if (nn(r.cap)) x.cap = nn(r.cap); for (const k of ['free', 'noFree', 'weekend', 'first']) if (r[k] === true) x[k] = true; if (['fixed', 'coin'].includes(r.type)) x.type = r.type; if (!x.type && !x.rate) return null; if (x.type === 'fixed' && !x.amount) return null; return x; };
  return { issuer: C.ISSUERS.some(i => i[0] === o.issuer) ? o.issuer : C.ISSUERS[0][0], kind: o.kind === 'check' ? 'check' : 'credit', name: str(o.name, 40), fee: str(o.fee), tiers, perfNot: okCat(o.perfNot || []).filter(k => k !== '*'), perfNoFree: o.perfNoFree === true, rules: (o.rules || []).slice(0, 30).map(rule).filter(Boolean), perks: (o.perks || []).slice(0, 20).map(p => ({ name: str(p.name, 40), month: nn(p.month), year: nn(p.year), tip: str(p.tip, 120) })).filter(p => p.name), notes: (o.notes || []).slice(0, 12).map(n => str(n, 200)), source: /^https:\/\//.test(o.source || '') ? str(o.source, 300) : '', checked: today() };
}
function cardForm(c) {
  form = { card: JSON.parse(JSON.stringify(c)) }; c = form.card; const p = c.pay || { day: 14, endPrev: true, end: 31 }, m = thisYm(), pm = C.addYm(m, -1), has = !!c.id;
  open(has ? '카드 수정' : '카드 등록', `<form data-f="card"><label class="f">카드 이름<input name="name" required maxlength="40" value="${esc(c.name)}"></label><div class="two"><label class="f">카드사<select name="issuer">${opts(C.ISSUERS.map(i => [i[0], i[1]]), c.issuer)}</select></label><label class="f">종류<select name="kind">${opts([['credit', '신용카드'], ['check', '체크카드']], c.kind)}</select></label></div>
  <label class="f">카드번호 끝 4자리 <span>(가족카드 등은 쉼표로)</span><input name="nums" inputmode="numeric" autocomplete="off" placeholder="1234" value="${esc((c.nums || []).join(', '))}"></label>
  <label class="f">해외 수수료율(%)<input name="fxfee" inputmode="decimal" value="${C.fxFee(c)}"></label>
  ${(c.choices || []).map((g, i) => `<label class="f">${esc(g.label)}<select name="ch${i}">${opts(g.options.map((o, k) => [k, o.name]), (c.picked || [])[i] || 0)}</select></label>`).join('')}
  <h2>결제일</h2><p class="sub">카드사 앱에서 결제일과 이용기간을 확인해 맞춰 주세요. 체크카드는 쓰지 않습니다.</p><div class="two"><label class="f">결제일<input name="pday" type="number" min="1" max="31" value="${p.day}"></label><label class="f">이용기간 마감<select name="pend">${opts([['1', '지난달'], ['0', '이번 달']], p.endPrev ? '1' : '0')}</select></label><label class="f">마감일(말일은 31)<input name="pe" type="number" min="1" max="31" value="${p.end}"></label></div>
  <h2>실적</h2><label class="f">전월실적 구간(만원, 쉼표로)<input name="tiers" inputmode="decimal" placeholder="없으면 비움. 예: 30, 60, 120" value="${(c.tiers || []).map(t => t / 1e4).join(', ')}"></label>
  <div class="two"><label class="f">${+pm.slice(5)}월 확정 실적(원)<input name="pset" class="num" inputmode="numeric" data-money placeholder="카드사 앱에서 확인" value="${(c.perfSet || {})[pm] != null ? c.perfSet[pm].toLocaleString() : ''}"></label><label class="f">${+m.slice(5)}월에 앱 쓰기 전 사용액<input name="padd" class="num" inputmode="numeric" data-money value="${(c.perfAdd || {})[m] ? c.perfAdd[m].toLocaleString() : ''}"></label></div>
  <label class="ck"><input type="checkbox" name="grace" ${c.grace && c.grace >= m ? 'checked' : ''}>새로 발급받아 다음 달까지 실적 면제</label><label class="ck"><input type="checkbox" name="nofree" ${c.perfNoFree ? 'checked' : ''}>무이자 할부는 실적 제외</label>
  <details><summary class="link">실적에서 빼는 분류</summary><div class="chips wrap">${Object.entries(C.CATS).map(([k, v]) => chip('perfNot', k, v, (c.perfNot || []).includes(k))).join('')}</div></details>
  <h2>자동 계산할 혜택</h2><div id="rules">${ruleRows()}</div>${btn('rule', '혜택 추가', 'btn line wide', 'new')}
  <h2>표시 색</h2><div class="chips wrap">${COLORS.map(k => `<label style="padding:8px"><input type="radio" name="color" value="${k}" ${(c.color || COLORS[0]) === k ? 'checked' : ''} aria-label="색 ${k}"> <span class="dot" style="--c:${k};display:inline-block;vertical-align:middle"></span></label>`).join('')}</div>
  ${has ? `<label class="ck"><input type="checkbox" name="closed" ${c.closed ? 'checked' : ''}>더 이상 쓰지 않는 카드</label>` : ''}<div class="btns">${has ? btn('delCard', '삭제', 'btn del', c.id) : ''}<button class="btn">저장</button></div></form>`);
}
const ruleRows = () => `<div class="list" style="margin-bottom:8px">${(form.card.rules || []).map((r, i) => btn('rule', `<span class="g" style="flex:1">${esc(r.name)}</span><span class="sub">${r.type === 'coin' ? '잔돈' : r.type === 'fixed' ? won(r.amount) : r.rate + '%'}</span>`, '', i)).join('')}</div>`;
function ruleBox(i) {
  const r = i === 'new' ? { name: '', cats: [], rate: '' } : form.card.rules[i]; form.rule = JSON.parse(JSON.stringify(r)); form.ri = i;
  const d = document.createElement('div'); d.className = 'box'; d.id = 'rbox';
  d.innerHTML = `<label class="f">혜택 이름<input id="r-name" value="${esc(r.name)}"></label><div class="two"><label class="f">${r.type === 'fixed' ? '정액(원)' : '할인·적립률(%)'}<input id="r-rate" inputmode="decimal" ${r.type === 'coin' ? 'disabled' : ''} value="${r.type === 'fixed' ? r.amount : r.rate || ''}"></label><label class="f">건당 최소금액<input id="r-min" inputmode="numeric" value="${r.min || ''}"></label></div><label class="f">월 한도(원, 실적 구간별로 쉼표)<input id="r-cap" inputmode="decimal" value="${[].concat(r.cap == null ? [] : r.cap).join(', ')}"></label><label class="ck"><input type="checkbox" id="r-free" ${r.free ? 'checked' : ''}>실적과 관계없이 적용</label><p class="sub">적용 분류</p><div class="chips wrap">${chip('rcat', '*', '모든 곳', r.cats.includes('*'))}${Object.entries(C.CATS).map(([k, v]) => chip('rcat', k, v, r.cats.includes(k))).join('')}</div><div class="btns">${i === 'new' ? '' : btn('ruleDel', '혜택 삭제', 'btn del')}${btn('ruleOk', '적용', 'btn')}</div>`;
  const old = $('#rbox'); if (old) old.remove(); $('#rules').after(d); d.scrollIntoView({ block: 'center' });
}
const field = (title, f, label, v, note = '') => open(title, `<form data-f="${f}"><label class="f">${label}<input name="v" class="num" inputmode="numeric" data-money value="${v ? v.toLocaleString() : ''}"></label>${note ? `<p class="sub" style="margin-top:8px">${note}</p>` : ''}<div class="btns"><button class="btn">저장</button></div></form>`);

/* ---------- 받은 알림 처리 ---------- */
let waiting = [];
function receive(items, src) {
  if (locked) { waiting.push([items, src]); return; }
  const n = { new: 0, dup: 0, cancel: 0, no: 0 }; let last = null;
  for (const it of items.slice().sort((a, b) => (a.ts || 0) - (b.ts || 0))) {
    const id = seenId(it);
    if (src === 'auto' && S.seen[id]) { n.dup++; continue; }
    const p = C.parse(it.t, it.ts || Date.now(), it.p || src);
    if (!p) { n.no++; if (src === 'auto') S.seen[id] = it.ts || Date.now(); continue; }
    const r = C.ingest(S, p, uid()); n[r]++; if (r === 'new') last = S.txs[S.txs.length - 1];
    if (src === 'auto') S.seen[id] = it.ts || Date.now();
  }
  applyRates();
  const old = Date.now() - 60 * 864e5; for (const k in S.seen) if (S.seen[k] < old) delete S.seen[k];
  save(); close(); render();
  const msg = [n.new && `새 결제 ${n.new}건`, n.cancel && `취소 ${n.cancel}건`, n.dup && src !== 'auto' && `이미 있는 결제 ${n.dup}건`, n.no && src !== 'auto' && `결제가 아닌 글 ${n.no}건`].filter(Boolean).join(', ');
  toast(msg || (src === 'auto' ? '새 알림이 없습니다' : '결제 내용을 찾지 못했습니다'));
  if (n.new === 1 && last.review && src !== 'auto') txSheet(last);
}
/** 연결한 기록 파일을 읽는다. ask 가 거짓이면 권한이 이미 있을 때만 조용히 읽는다. */
async function logText(ask) {
  try {
    const h = await kv('readonly', s => s.get('log')); if (!h) return null;
    let p = h.queryPermission ? await h.queryPermission({ mode: 'read' }) : 'granted';
    if (p !== 'granted' && ask) p = await h.requestPermission({ mode: 'read' });
    return p === 'granted' ? await (await h.getFile()).text() : null;
  } catch (e) { console.warn(e); return null; }
}
function readLog(text, loud) {
  const items = C.readLog(text, S.logTs ? S.logTs - 2 * 864e5 : 0);
  if (loud && !/@@\d{10}/.test(text)) return toast('카드노트용 알림 기록이 아닙니다. 매크로의 기록 내용을 확인하세요.');
  const fresh = items.filter(i => !S.seen[seenId(i)]);
  if (!loud && !fresh.length) return;
  S.logOn = true; if (items.length) S.logTs = Math.max(S.logTs || 0, ...items.map(i => i.ts));
  receive(fresh, 'auto');
}
const autoSync = async () => { if (!demo && !locked && S.logOn && !sheet.open) { const t = await logText(false); if (t != null && !locked) readLog(t, false); } };
const MONEY = String.raw`(\d ?(원|달러|엔|유로|USD|JPY|EUR)|(USD|JPY|EUR|CNY|GBP|\$|€) ?\d)`, ACT = '(승인|결제|취소|출금|사용)';
const RE_TEXT = `(?s).*(${MONEY}.*${ACT}|${ACT}.*${MONEY}).*`;
const copy = t => navigator.clipboard.writeText(t).then(() => toast('복사했습니다'), () => toast('복사하지 못했습니다'));
const seenId = it => C.hash(it.t + '|' + Math.floor((it.ts || 0) / 6e4));
let pending = null;
function takeHash() {
  const h = location.hash;
  if (h.startsWith('#in=')) {
    history.replaceState(null, '', location.pathname + location.search);
    let d; try { d = JSON.parse(new TextDecoder().decode(unb64(h.slice(4)))); } catch (e) { return toast('알림 묶음을 읽지 못했습니다'); }
    const items = (Array.isArray(d.i) ? d.i : []).filter(x => x && typeof x.t === 'string').slice(0, 500).map(x => ({ t: x.t.slice(0, 1000), ts: +x.s || 0, p: String(x.p || '').slice(0, 80) }));
    pending = { k: String(d.k || ''), items }; if (!locked) approve();
  } else if (h === '#shared') { history.replaceState(null, '', location.pathname); caches.open('card-note-share').then(async c => { const r = await c.match('share'); if (!r) return; const t = await r.text(); await c.delete('share'); receive(C.split(t), 'share'); }); }
}
function approve() { // 처음 보는 감지 앱이면 한 번 물어본다(다른 사이트가 가짜 내역을 밀어 넣지 못하게)
  if (!pending) return; const p = pending;
  if (p.k && p.k === S.pair) { pending = null; return receive(p.items, 'auto'); }
  open('감지 앱 연결', `<p>카드노트 알림 감지 앱이 보낸 알림 ${p.items.length}건이 도착했습니다. 직접 설치한 감지 앱이 맞으면 연결하세요. 다음부터는 묻지 않습니다.</p><div class="btns">${btn('close', '취소', 'btn line')}${btn('pair', '연결', 'btn')}</div>`);
}
function download(name, text, type) { const u = URL.createObjectURL(new Blob([text], { type })); const a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 3e4); }
function csv(l, name) { const q = v => { v = String(v == null ? '' : v); if (/^[=+\-@\t]/.test(v) && !/^-?\d+$/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }; const rows = [['날짜', '시각', '카드', '가맹점', '분류', '금액', '외화', '환산', '할부', '회사경비', '메모']].concat(l.filter(t => !t.cancelled).sort((a, b) => a.ts - b.ts).map(t => [t.date, t.time, (cardOf(t.cardId) || {}).name || '', t.merchant, C.CATS[t.cat], C.signed(t), t.fx ? fxStr(t.fx) : '', t.fx ? (t.est ? '예상' : '확정') : '', t.inst || 1, t.biz ? 'O' : '', t.memo || ''])); download(name, '\ufeff' + rows.map(r => r.map(q).join(',')).join('\r\n'), 'text/csv'); }
function pickFile(accept, cb) { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.onchange = () => i.files[0] && i.files[0].text().then(cb); i.click(); }
function validState(o) { if (!o || !Array.isArray(o.cards) || !Array.isArray(o.txs)) throw new Error('형식'); return Object.assign(blank(), o); }

/* ---------- 누르기 ---------- */
let deferred = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; if (tab === 'more') render(); });
let sure = '';
const twice = (k, el, label) => { if (sure === k) { sure = ''; return true; } sure = k; el.textContent = label; setTimeout(() => { sure = ''; }, 4000); return false; };
const A = {
  tab: v => { tab = v; ym = thisYm(); form = null; render(); scrollTo(0, 0); }, close, pick: v => { pick = v; const x = $('.chips').scrollLeft, y = scrollY; render(); document.querySelectorAll('.chips').forEach(c => c.scrollLeft = x); scrollTo(0, y); },
  ym: v => { ym = C.addYm(ym, +v); filt.day = ''; render(); }, cal: () => { filt.cal = !filt.cal; filt.day = ''; render(); }, day: v => { filt.day = filt.day === v ? '' : v; render(); }, fcard: v => { filt.card = v; render(); }, fcat: v => { filt.cat = v; render(); },
  gocat: v => { filt = { q: '', card: '', cat: v, cal: false, day: '' }; tab = 'list'; render(); scrollTo(0, 0); }, goq: v => { filt = { q: v, card: '', cat: '', cal: false, day: '' }; tab = 'list'; render(); scrollTo(0, 0); }, goCard: v => { close(); filt = { q: '', card: v, cat: '', cal: false, day: '' }; ym = thisYm(); tab = 'list'; render(); scrollTo(0, 0); },
  tx: v => txSheet(S.txs.find(t => t.id === v)), card: v => cardSheet(cardOf(v)), editCard: v => cardForm(cardOf(v)), addCard: catalogSheet, ai: aiSheet, blankCard: () => cardForm({ name: '', issuer: 'shinhan', kind: 'credit', tiers: [], rules: [], perfNot: [] }),
  fromCat: v => { const c = JSON.parse(JSON.stringify(catalog[v])); delete c.key; c.checked = catalog.checked; c.color = COLORS[S.cards.length % COLORS.length]; cardForm(c); },
  review: () => listSheet('확인이 필요한 결제', S.txs.filter(t => t.review && !t.cancelled), '카드나 금액을 알아내지 못한 결제입니다. 눌러서 고치고 저장하면 목록에서 빠집니다.'),
  double: () => { const d = C.doubles(S.txs); open('중복 결제 의심', '<p class="sub">같은 카드, 같은 곳, 같은 금액이 10분 안에 두 번 결제됐습니다.</p>' + d.map(([a, b]) => `<div class="list" style="margin-top:12px">${txRow(a)}${txRow(b)}</div>${btn('okDouble', '둘 다 맞는 결제입니다', 'link', b.id)}`).join('')); }, okDouble: v => { S.txs.find(t => t.id === v).okDouble = true; save(); render(); C.doubles(S.txs).length ? A.double() : close(); },
  bill: v => { const c = cardOf(v), b = C.nextBill(S, c, today()); open(`${md(b.date)} 결제예정`, `<p class="big num">${won(b.sum)}</p><div class="list" style="margin-top:12px">${b.items.sort((x, y) => y.t.ts - x.t.ts).map(x => `<button type="button" data-a="tx" data-v="${x.t.id}"><span class="g" style="flex:1">${esc(x.t.merchant)}<br><span class="sub">${md(x.t.date)}${x.n > 1 ? ` · 할부 ${x.k}/${x.n}회` : ''}</span></span><span class="num">${won(x.v)}</span></button>`).join('')}</div>`); },
  add: () => open('결제 추가', `<div class="list">${btn('paste', '<span>문자·알림 붙여넣기<br><span class="sub">여러 건도 한 번에 됩니다</span></span>')}${btn('manual', '직접 입력')}</div>`), manual: () => txSheet(null),
  paste: async () => { open('문자·알림 붙여넣기', `<form data-f="paste"><label class="f">결제 알림 내용<textarea name="t" required placeholder="[Web발신]&#10;신한카드(1234)승인 12,000원 ..."></textarea></label><div class="btns">${navigator.clipboard && navigator.clipboard.readText ? btn('clip', '복사한 글 넣기', 'btn line') : ''}<button class="btn">추가</button></div></form>`); },
  clip: async () => { try { sheet.querySelector('textarea').value = await navigator.clipboard.readText(); } catch (e) { toast('붙여넣기 권한이 없습니다. 입력칸을 길게 눌러 붙여넣으세요.'); } },
  fileText: () => pickFile('.txt,.csv,text/plain', t => receive(C.split(t), 'file')),
  auto: () => open('자동감지 연결', `<p>Play 스토어의 자동화 앱 MacroDroid가 결제 알림을 폰 안의 파일에 모으고, 카드노트가 그 파일을 읽습니다. 처음 한 번만 설정하면 됩니다.</p><ol class="steps">
<li><a class="link" target="_blank" rel="noopener noreferrer" href="https://play.google.com/store/apps/details?id=com.arlosoft.macrodroid">MacroDroid</a>를 설치하고 <b>매크로 추가</b>를 누릅니다.</li>
<li><b>트리거</b>: 알림(Notification) → 알림 받음 → 앱 선택에서 문자, 카카오톡, 카드 앱을 고릅니다. 알림 내용은 <b>일치(Matches)</b>로 두고 <b>정규식 사용</b>을 켠 뒤 아래 조건을 붙여넣습니다. 달러 결제도 포함된 조건입니다. 예전 조건을 쓰고 있으면 바꿔 넣으세요.<br>${btn('copyRe', '알림 조건 복사', 'btn line')}</li>
<li><b>동작</b>: 파일(Files) → 파일에 쓰기(Write to File) → 폴더는 내장 저장공간 Documents 안에 새 폴더 <b>CardNote</b>, 파일 이름은 <b>cardnote.txt</b>, <b>파일에 추가(Append)</b>를 고르고 아래 내용을 붙여넣습니다.<br>${btn('copyLog', '기록 내용 복사', 'btn line')}</li>
<li>매크로 이름을 적고 저장합니다. 결제 알림이 한 번 온 뒤 아래에서 파일을 고르면 끝입니다.</li></ol>
<div class="btns">${btn('pickLog', S.logOn ? '파일 다시 고르기' : 'cardnote.txt 고르기', 'btn')}</div>
<p class="sub" style="margin-top:14px">조건에 맞는 알림만 저장됩니다. 카카오톡은 알림에 메시지 내용이 보이도록 설정돼 있어야 합니다. 파일은 암호화되지 않으니 가끔 지워도 됩니다. 이미 가져온 내역은 그대로 남습니다.</p>${S.logOn ? `<div class="btns">${btn('logOff', '연결 끊기', 'btn del')}</div>` : ''}`),
  copyRe: () => copy(RE_TEXT), copyLog: () => copy('@@{system_time}@{not_app_name}@{not_title}@{notification}'),
  pickLog: async () => {
    if (demo) return toast('예시 화면에서는 연결할 수 없습니다');
    if (!window.showOpenFilePicker) return pickFile('.txt,text/plain', t => readLog(t, true));
    let h; try { [h] = await showOpenFilePicker({ types: [{ description: '알림 기록', accept: { 'text/plain': ['.txt'] } }] }); } catch (e) { if (e.name === 'AbortError') return; return pickFile('.txt,text/plain', t => readLog(t, true)); }
    try { await kv('readwrite', s => s.put(h, 'log')); } catch (e) { console.warn(e); }
    readLog(await (await h.getFile()).text(), true);
  },
  sync: async () => { const t = await logText(true); if (t == null) A.pickLog(); else readLog(t, true); },
  logOff: async () => { S.logOn = false; await kv('readwrite', s => s.delete('log')); save(); close(); render(); },
  pair: () => { S.pair = pending.k; const i = pending.items; pending = null; receive(i, 'auto'); }, unpair: () => { S.pair = ''; save(); close(); render(); },
  copyAi: () => { const n = sheet.querySelector('[name=n]').value.trim(); if (!n) return toast('카드 이름을 먼저 적어 주세요'); navigator.clipboard.writeText(PROMPT(n)).then(() => toast('복사했습니다. Claude에 붙여넣으세요.'), () => toast('복사하지 못했습니다')); },
  perfNot: (v, el) => { const a = form.card.perfNot = form.card.perfNot || [], i = a.indexOf(v); i < 0 ? a.push(v) : a.splice(i, 1); el.setAttribute('aria-pressed', i < 0); },
  rule: v => ruleBox(v === 'new' ? v : +v), rcat: (v, el) => { const a = form.rule.cats, i = a.indexOf(v); i < 0 ? a.push(v) : a.splice(i, 1); el.setAttribute('aria-pressed', i < 0); }, ruleDel: () => { form.card.rules.splice(form.ri, 1); $('#rbox').remove(); $('#rules').innerHTML = ruleRows(); },
  ruleOk: () => { const r = form.rule, v = parseFloat($('#r-rate').value) || 0; r.name = $('#r-name').value.trim() || '혜택'; if (r.type === 'fixed') r.amount = v; else if (r.type !== 'coin') r.rate = v; if (r.type !== 'coin' && !v) return toast('할인율이나 금액을 넣어 주세요'); if (!r.cats.length) return toast('적용 분류를 골라 주세요'); r.min = num($('#r-min').value) || undefined; const cp = $('#r-cap').value.split(',').map(num).filter((x, i, a) => a.length > 1 || x); r.cap = cp.length ? (cp.length > 1 ? cp : cp[0]) : undefined; r.free = $('#r-free').checked || undefined; if (form.ri === 'new') (form.card.rules = form.card.rules || []).push(r); else form.card.rules[form.ri] = r; $('#rbox').remove(); $('#rules').innerHTML = ruleRows(); },
  perk: v => { const [id, i] = v.split('|'), n = cardOf(id).perks[i].name; ((S.perk[id] = S.perk[id] || {})[n] = S.perk[id][n] || []).push(today()); save(); cardSheet(cardOf(id)); }, perkUndo: v => { const [id, i] = v.split('|'); S.perk[id][cardOf(id).perks[i].name].pop(); save(); cardSheet(cardOf(id)); },
  delTx: (v, el) => { if (!twice('t' + v, el, '한 번 더 누르면 삭제')) return; S.txs = S.txs.filter(t => t.id !== v); save(); close(); render(); toast('삭제했습니다'); },
  delCard: (v, el) => { if (!twice('c' + v, el, '한 번 더 누르면 삭제')) return; S.cards = S.cards.filter(c => c.id !== v); S.txs.forEach(t => { if (t.cardId === v) { t.cardId = ''; t.review = true; } }); delete S.perk[v]; save(); close(); render(); toast('카드를 삭제했습니다. 내역은 미지정으로 남아 있습니다.'); },
  budget: () => field('월 예산', 'budget', '한 달 예산(원)', S.budget, '비우면 예산 표시를 끕니다.'), salary: () => field('총급여', 'salary', '올해 총급여(원, 세전)', S.salary, '소득공제 문턱(25%) 계산에만 쓰고 이 기기에만 저장합니다.'),
  fxInfo: () => { const r = C.rateOn(rates(), 'USD', today()), l = S.txs.filter(t => t.fx && !t.cancelled).sort((a, b) => b.ts - a.ts); open('해외결제 환율', `<p>${r ? `${md(r.date)} 한국수출입은행 전신환매도율 1달러 <b class="num">${r.rate.toLocaleString('ko-KR')}원</b>` : '아직 환율을 받지 못했습니다.'}</p><p class="sub" style="margin-top:8px">외화 결제는 결제일 환율에 해외 수수료를 더해 예상 원화로 계산합니다. 카드사는 승인일이 아니라 전표가 접수된 날의 환율로 청구하므로 실제 금액과 조금 다릅니다. 수수료율은 카드 수정에서 바꿀 수 있습니다.</p>${l.length ? `<h2>해외 결제 ${l.length}건</h2><div class="list">${l.slice(0, 50).map(txRow).join('')}</div>` : ''}`); },
  theme: () => { S.theme = ({ '': 'light', light: 'dark', dark: '' })[S.theme || '']; save(); render(); }, install: async () => { deferred.prompt(); await deferred.userChoice; deferred = null; render(); },
  csvAll: () => csv(S.txs, `카드노트_${today()}.csv`), csvBiz: () => csv(inYm(ym).filter(t => t.biz), `회사경비_${ym}.csv`),
  lock: () => open(key ? '암호 잠금' : '암호 잠금 켜기', key ? `<p>잠금이 켜져 있고 기록은 암호화되어 있습니다.</p><div class="btns">${btn('unlockOff', '잠금 끄기', 'btn del')}${btn('lockNow', '지금 잠그기', 'btn')}</div>` : `<form data-f="lock"><p>앱을 열 때 암호를 묻고, 기록을 암호화해 저장합니다. 암호를 잊으면 되살릴 방법이 없으니 백업도 함께 만들어 두세요.</p><label class="f">암호(6자 이상)<input name="a" type="password" minlength="6" autocomplete="new-password" required></label><label class="f">한 번 더<input name="b" type="password" autocomplete="new-password" required></label><div class="btns"><button class="btn">잠금 켜기</button></div></form>`),
  lockNow: async () => { await chain; key = salt = null; S = blank(); E = null; locked = true; close(); render(); }, unlockOff: async () => { key = salt = null; await save(); close(); render(); toast('잠금을 껐습니다'); },
  backup: () => open('백업 파일 만들기', `<form data-f="backup"><p>카드와 내역을 암호화한 파일 하나로 저장합니다. 구글 드라이브 같은 곳에 보관하고, 새 기기에서 불러올 때 이 암호를 넣으세요.</p><label class="f">백업 암호(6자 이상)<input name="a" type="password" minlength="6" autocomplete="new-password" required></label><label class="f">한 번 더<input name="b" type="password" autocomplete="new-password" required></label><div class="btns"><button class="btn">파일 저장</button></div></form>`),
  restore: () => pickFile('.json,application/json', t => { try { const o = JSON.parse(t); if (o.app !== 'card-note' || !o.enc) throw 0; form = { box: o }; open('백업 불러오기', `<form data-f="restore">${S.txs.length ? `<p class="bad">지금 있는 내역 ${S.txs.length}건은 백업 내용으로 바뀝니다.</p>` : ''}<label class="f">백업 암호<input name="a" type="password" autocomplete="off" required></label><div class="btns"><button class="btn">불러오기</button></div></form>`); } catch (e) { toast('카드노트 백업 파일이 아닙니다'); } }),
  wipe: () => open('모든 기록 지우기', `<p>카드 ${S.cards.length}장과 내역 ${S.txs.length}건을 이 기기에서 지웁니다. 되돌릴 수 없습니다.</p><div class="btns">${btn('close', '취소', 'btn line')}${btn('wipeOk', '모두 지우기', 'btn del')}</div>`), wipeOk: async () => { S = blank(); key = salt = null; await save(); close(); tab = 'home'; render(); toast('모두 지웠습니다'); },
  demo: () => { location.href = '?demo'; }, leaveDemo: () => { location.href = location.pathname; }
};
document.addEventListener('click', e => { const el = e.target.closest('[data-a]'); if (el && A[el.dataset.a]) { e.preventDefault(); A[el.dataset.a](el.dataset.v, el); } else if (e.target === sheet) close(); });
document.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.money !== undefined || el.dataset.i === 'adv') { const n = num(el.value); el.value = n ? n.toLocaleString() : ''; }
  if (el.dataset.i === 'cur') { const on = !!el.value; sheet.querySelectorAll('[data-fx]').forEach(x => x.hidden = !on); sheet.querySelector('[data-wl]').textContent = on ? '원화 금액' : '금액'; }
  if (el.dataset.i === 'q') { filt.q = el.value; $('#rows').innerHTML = listRows(); }
  if (el.dataset.i === 'adv') { form = { adv: el.value }; const d = document.createElement('div'); d.innerHTML = advise(); $('#adv').innerHTML = d.querySelector('#adv').innerHTML; form = null; }
});
const F = {
  unlock: async f => { const box = await kv('readonly', s => s.get('state')); try { const slt = unb64(box.salt), k = await derive(f.pw.value, slt); S = validState(await unseal(box, k)); key = k; salt = slt; locked = false; E = null; toast(''); applyRates(); render(); approve(); waiting.splice(0).forEach(w => receive(...w)); autoSync(); } catch (e) { toast('암호가 맞지 않습니다'); f.pw.select(); } },
  tx: (f, id) => {
    let amount = num(f.amount.value), est, fx; const old = S.txs.find(x => x.id === id) || {};
    if (f.cur.value) {
      fx = { cur: f.cur.value, amt: parseFloat(f.famt.value.replace(/,/g, '')) || 0 }; if (!(fx.amt > 0)) return toast('외화 금액을 넣어 주세요');
      const same = old.est && amount === old.amount; // 예상액을 손대지 않았으면 바뀐 날짜·카드로 다시 계산
      if (!amount || same) { amount = C.toWon(rates(), fx, f.date.value, C.fxFee(cardOf(f.cardId.value))); est = true; if (!amount) return toast('이 통화는 환율이 없습니다. 원화 금액을 넣어 주세요.'); }
    }
    if (!amount) return toast('금액을 넣어 주세요');
    let t = S.txs.find(x => x.id === id); const m = C.normMerchant(f.merchant.value); if (!t) S.txs.push(t = { id: uid(), app: 'manual' }); else if (f.cat.value === t.cat && m !== t.merchant && t.cat === 'etc') f.cat.value = C.categorize(m, S.learned);
    if (f.remember && f.remember.checked && f.cardId.value) { const c = cardOf(f.cardId.value); if (!(c.nums = c.nums || []).includes(t.last4)) c.nums.push(t.last4); S.txs.forEach(x => { if (!x.cardId && x.last4 === t.last4 && x.issuer === t.issuer) { x.cardId = c.id; if (x.amount && !/미확인/.test(x.merchant)) x.review = undefined; } }); }
    if (fx && !old.fx && f.cat.value === 'etc') f.cat.value = 'overseas';
    Object.assign(t, { amount, fx, est, merchant: m, cardId: f.cardId.value, date: f.date.value, time: f.time.value, ts: +new Date(f.date.value + 'T' + f.time.value), cat: f.cat.value, inst: +f.inst.value, free: f.free.checked, biz: f.biz.checked || undefined, noPerf: f.noPerf.checked || undefined, memo: f.memo.value.trim(), review: undefined, cancelled: f.cancelled ? f.cancelled.checked || undefined : undefined });
    if (f.learn.checked) { S.learned[m] = t.cat; S.txs.forEach(x => { if (C.normMerchant(x.merchant) === m) x.cat = t.cat; }); }
    save(); close(); render(); toast('저장했습니다');
  },
  card: f => {
    const c = form.card, raw = f.nums.value.split(/[,\s]+/).filter(Boolean); if (raw.some(n => !/^\d{4}$/.test(n))) return toast('카드번호는 끝 4자리만 넣어 주세요');
    const m = thisYm(), pm = C.addYm(m, -1), cl = (v, d) => Math.min(31, Math.max(1, +v || d));
    Object.assign(c, { name: f.name.value.trim(), issuer: f.issuer.value, kind: f.kind.value, nums: raw, tiers: f.tiers.value.split(',').map(x => Math.round(parseFloat(x) * 1e4)).filter(x => x > 0).sort((a, b) => a - b), pay: { day: cl(f.pday.value, 14), endPrev: f.pend.value === '1', end: cl(f.pe.value, 31) }, perfNoFree: f.nofree.checked, color: f.color.value, closed: f.closed ? f.closed.checked : false });
    { const v = parseFloat(f.fxfee.value), d = C.fxFee({ issuer: c.issuer }); c.fxFee = v >= 0 && v <= 10 && v !== d ? v : undefined; }
    c.picked = (c.choices || []).map((_, i) => +f['ch' + i].value);
    c.perfSet = c.perfSet || {}; if (f.pset.value) c.perfSet[pm] = num(f.pset.value); else delete c.perfSet[pm];
    c.perfAdd = c.perfAdd || {}; if (num(f.padd.value)) c.perfAdd[m] = num(f.padd.value); else delete c.perfAdd[m];
    if (f.grace.checked) { if (!(c.grace >= m)) c.grace = C.addYm(m, 1); } else c.grace = '';
    if (c.id) S.cards[S.cards.findIndex(x => x.id === c.id)] = c; else { c.id = uid(); S.cards.push(c); }
    S.txs.forEach(t => { if (!t.cardId && !t.wallet) { const id = C.matchCard({ issuer: t.issuer, last4: t.last4, check: false }, S.cards); if (id && t.last4) { t.cardId = id; if (t.amount && !/미확인/.test(t.merchant)) t.review = undefined; } } });
    form = null; applyRates(); save(); if (navigator.storage && navigator.storage.persist && !demo) navigator.storage.persist(); close(); render(); toast('카드를 저장했습니다');
  },
  ai: f => { try { const s = f.j.value; cardForm(Object.assign(cleanCard(JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1))), { color: COLORS[S.cards.length % COLORS.length] })); toast('조건을 넣었습니다. 확인하고 저장하세요.'); } catch (e) { toast('읽을 수 없는 형식입니다. { 부터 } 까지 붙여넣어 주세요.'); } },
  paste: f => receive(C.split(f.t.value), 'paste'), budget: f => { S.budget = num(f.v.value); save(); close(); render(); }, salary: f => { S.salary = num(f.v.value); save(); close(); render(); },
  lock: async f => { if (f.a.value !== f.b.value) return toast('두 암호가 다릅니다'); salt = crypto.getRandomValues(new Uint8Array(16)); key = await derive(f.a.value, salt); await save(); close(); render(); toast('잠금을 켰습니다'); },
  backup: async f => { if (f.a.value !== f.b.value) return toast('두 암호가 다릅니다'); const s = crypto.getRandomValues(new Uint8Array(16)), prev = S.lastBackup; S.lastBackup = today(); try { download(`카드노트_백업_${today()}.json`, JSON.stringify(await seal(S, await derive(f.a.value, s), s)), 'application/json'); save(); close(); render(); toast('백업 파일을 저장했습니다'); } catch (e) { S.lastBackup = prev; toast('백업하지 못했습니다'); } },
  restore: async f => { try { const b = form.box; S = validState(await unseal(b, await derive(f.a.value, unb64(b.salt)))); await save(); close(); tab = 'home'; render(); toast(`내역 ${S.txs.length}건을 불러왔습니다`); } catch (e) { toast('암호가 맞지 않거나 파일이 손상됐습니다'); } }
};
document.addEventListener('submit', e => { e.preventDefault(); const f = e.target; if (F[f.dataset.f]) F[f.dataset.f](f, f.dataset.id); });

/* ---------- 예시 ---------- */
function demoState() {
  const s = blank(), mk = (k, n, o) => Object.assign(JSON.parse(JSON.stringify(catalog.find(c => c.key === k))), { id: k, nums: [n], pay: { day: 14, endPrev: true, end: 31 }, checked: catalog.checked }, o);
  s.cards = [mk('shinhan-simple-platinum', '1234', { color: COLORS[0] }), mk('shinhan-mrlife', '5678', { color: COLORS[4] }), mk('toss-check', '4321', { color: COLORS[2] })]; s.budget = 1500000; s.salary = 60000000;
  const M = [['스타벅스 시청점', 6300, 0], ['이마트 성수점', 83400, 1], ['GS25 서초점', 5200, 1], ['김밥천국', 9500, 0], ['쿠팡', 34900, 0], ['한국전력 전기요금', 48200, 1], ['SK텔레콤 통신요금', 59000, 1], ['넷플릭스', 17000, 0], ['서울약국', 7800, 1], ['카카오T 택시', 14300, 1], ['교보문고', 27000, 0], ['CU 역삼점', 3400, 2], ['한우갈비집', 96000, 0], ['파리바게뜨', 12800, 2], ['올리브영', 41200, 0], ['CGV 온라인', 28000, 0]];
  for (let k = 5; k >= 0; k--) M.forEach(([m, a, c], i) => { const y = C.addYm(thisYm(), -k), d = Math.min(1 + (i * 7 + 3) % 27, 28), date = y + '-' + String(d).padStart(2, '0'); if (date > today()) return; const amt = /넷플릭스|통신/.test(m) ? a : Math.round(a * (0.8 + ((i * 13 + k * 7) % 10) / 20) / 100) * 100, time = (/갈비|택시/.test(m) ? '21:' : '12:') + String(10 + i * 3).slice(0, 2); s.txs.push({ id: 'd' + k + '-' + i, cardId: s.cards[c].id, issuer: s.cards[c].issuer, last4: s.cards[c].nums[0], amount: amt, inst: /올리브영/.test(m) ? 3 : 1, free: true, date, time, ts: +new Date(date + 'T' + time), merchant: m, cat: C.categorize(m), biz: /교보/.test(m) || undefined }); });
  for (let k = 2; k >= 0; k--) { const date = C.addYm(thisYm(), -k) + '-02'; if (date <= today()) s.txs.push({ id: 'f' + k, cardId: s.cards[0].id, issuer: 'shinhan', last4: '1234', amount: 0, fx: { cur: 'USD', amt: 20 }, inst: 1, date, time: '03:11', ts: +new Date(date + 'T03:11'), merchant: 'OPENAI *CHATGPT', cat: 'overseas' }); }
  return s;
}
/* ---------- 시작 ---------- */
(async () => {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  const rated = loadRates();
  try { const j = await (await fetch('cards.json')).json(); catalog = j.cards; catalog.checked = j.checked; } catch (e) { }
  if (demo) { S = demoState(); await rated; applyRates(); return render(); }
  try { const [r, b] = [await kv('readonly', s => s.get('rev')), await kv('readonly', s => s.get('state'))]; rev = r || 0; if (b && b.enc) locked = true; else if (b) S = validState(b); } catch (e) { toast('저장된 기록을 열지 못했습니다'); console.error(e); }
  render(); takeHash(); autoSync();
  await rated; if (!locked && applyRates() && !sheet.open) render();
})();
addEventListener('hashchange', takeHash);
document.addEventListener('visibilitychange', async () => { // 다른 창에서 바뀐 기록을 덮어쓰지 않게 다시 읽는다
  if (document.hidden || demo || locked || sheet.open) return; await chain; const r = await kv('readonly', s => s.get('rev')); if (!r || r === rev) return autoSync();
  const b = await kv('readonly', s => s.get('state')); rev = r; try { if (b.enc) { if (!key || b64(salt) !== b.salt) { key = null; S = blank(); locked = true; } else S = validState(await unseal(b, key)); } else S = validState(b); E = null; render(); autoSync(); } catch (e) { console.error(e); }
});
})();
