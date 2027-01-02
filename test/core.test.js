const test = require('node:test'), assert = require('node:assert'), C = require('../core.js');
const cat = require('../cards.json').cards;
const T = +new Date(2026, 11, 26, 14, 30);
const P = (s, app, ts) => C.parse(s, ts || T, app);
const cases = [
  ['신한', '[Web발신]\n신한카드(1234)승인 홍*동 12,000원(일시불)12/26 14:12 스타벅스강남점 누적1,234,000원', { issuer: 'shinhan', last4: '1234', amount: 12000, merchant: '스타벅스강남점', inst: 1, date: '2026-12-26', time: '14:12' }],
  ['KB', '[Web발신]\nKB국민카드1*3*승인\n홍*동\n45,600원 03개월\n12/25 09:05\n이마트성수점\n누적545,600원', { issuer: 'kb', last4: '1*3*', amount: 45600, inst: 3, merchant: '이마트성수점', date: '2026-12-25' }],
  ['삼성', '[Web발신]\n삼성1234승인 홍*동\n8,900원 일시불\n12/26 12:31 김밥천국\n누적88,900원', { issuer: 'samsung', last4: '1234', amount: 8900, merchant: '김밥천국' }],
  ['현대', '[Web발신]\n현대카드 M 승인\n홍*동\n30,000원 일시불\n12/26 11:00\nGS칼텍스 서초주유소\n누적1,030,000원', { issuer: 'hyundai', amount: 30000, merchant: 'GS칼텍스 서초주유소' }],
  ['롯데(가맹점 먼저)', '[Web발신]\n네이버페이\n19,900원 승인\n홍*동\n롯데카드 1*3*\n일시불, 12/26 10:10\n누적200,000원', { issuer: 'lotte', amount: 19900, merchant: '네이버페이' }],
  ['하나', '[Web발신]\n하나1*3*승인 홍*동 7,500원 일시불 12/26 08:20 CU역삼점 누적10,000원', { issuer: 'hana', last4: '1*3*', amount: 7500, merchant: 'CU역삼점' }],
  ['우리', '[Web발신]\n[우리카드] 승인\n1234승인\n홍*동님\n55,000원 일시불\n12/24 19:40\n한우갈비집\n누적855,000원', { issuer: 'woori', last4: '1234', amount: 55000, merchant: '한우갈비집' }],
  ['농협', '[Web발신]\nNH카드1*3*승인\n홍*동\n3,300원 일시불\n12/26 07:50\n서울약국\n총누적33,300원', { issuer: 'nh', amount: 3300, merchant: '서울약국' }],
  ['알림톡 이름표형', '신한카드\n카드승인 안내\n▶카드: 신한카드(1234)\n▶승인금액: 27,000원\n▶승인일시: 2026-12-26 13:01\n▶가맹점명: (주)교보문고', { issuer: 'shinhan', last4: '1234', amount: 27000, merchant: '교보문고', time: '13:01' }],
  ['카카오뱅크', '카카오뱅크\n체크카드결제 5,500원\n메가엠지씨커피 | 잔액 120,300원', { issuer: 'kakaobank', check: true, amount: 5500, merchant: '메가엠지씨커피' }],
  ['토스 앱', '토스뱅크\n4,200원 결제 | 세븐일레븐 역삼점', { issuer: 'toss', amount: 4200, merchant: '세븐일레븐 역삼점' }],
  ['취소', '[Web발신]\n신한카드(1234)승인취소 홍*동 12,000원(일시불)12/26 15:00 스타벅스강남점', { issuer: 'shinhan', cancel: true, amount: 12000, merchant: '스타벅스강남점' }],
  ['해외', '[Web발신]\n신한카드(1234)해외승인 홍*동 USD 20.00 12/26 03:11 OPENAI *CHATGPT', { issuer: 'shinhan', amount: 0, merchant: 'OPENAI *CHATGPT' }]
];
for (const [n, s, want] of cases) test('해석: ' + n, () => { const r = P(s); assert.ok(r, '해석 실패'); for (const k in want) assert.strictEqual(r[k], want[k], k + ' → ' + r[k]); });
for (const s of ['(광고)[신한카드] 5,000원 할인 쿠폰 이벤트', '신한카드 12월 이용대금 명세서 결제금액 532,000원 결제일 14일', '[신한카드] 인증번호 123456 결제 12,000원', '신한카드(1234)승인거절 홍*동 12,000원 한도초과', '오늘 점심 12,000원인데 어때?', '홍길동님이 50,000원 입금'])
  test('무시: ' + s.slice(0, 18), () => assert.strictEqual(P(s), null));
test('1월에 받은 12월 결제는 작년', () => assert.strictEqual(P('신한카드(1234)승인 1,000원 12/31 23:50 CU', '', +new Date(2027, 0, 1, 0, 5)).date, '2026-12-31'));

const card = (key, o) => Object.assign({ id: key, nums: ['1234'], pay: { day: 14, endPrev: true, end: 31 } }, JSON.parse(JSON.stringify(cat.find(c => c.key === key))), o);
const S = (cards, txs) => ({ cards, txs: txs || [], learned: {} });
let n = 0; const tx = (cardId, date, amount, c, o) => Object.assign({ id: 't' + (++n), cardId, date, time: '12:00', ts: +new Date(date + 'T12:00'), amount, cat: c, merchant: '가게' + n, inst: 1 }, o);

test('문자·카톡·앱 중복은 한 건, 페이 알림은 카드사 알림에 합침', () => {
  const s = S([card('shinhan-simple-platinum')]);
  const sms = '[Web발신]\n신한카드(1234)승인 홍*동 12,000원(일시불)12/26 14:12 스타벅스강남점 누적1원';
  assert.strictEqual(C.ingest(s, P('카카오페이\n12,000원 결제 완료\n스타벅스', 'kakaopay'), '0'), 'new');
  assert.strictEqual(s.txs[0].review, true);
  assert.strictEqual(C.ingest(s, C.parse(sms, T, 'sms'), 'a'), 'new', '18분 차이는 별건');
  s.txs.shift();
  assert.strictEqual(C.ingest(s, C.parse(sms, T, 'sms'), 'b'), 'dup');
  assert.strictEqual(C.ingest(s, C.parse('신한카드\n신한카드(1234)승인 12,000원 12/26 14:13 스타벅스강남점', T, 'talk'), 'c'), 'dup');
  assert.strictEqual(C.ingest(s, C.parse('카카오페이\n12,000원 결제 12/26 14:12 스타벅스', T, 'kakaopay'), 'd'), 'dup');
  assert.strictEqual(s.txs.length, 1); assert.strictEqual(s.txs[0].cardId, 'shinhan-simple-platinum'); assert.ok(!s.txs[0].review);
  assert.strictEqual(C.ingest(s, C.parse('신한카드(1234)승인취소 12,000원 12/26 15:00 스타벅스강남점', T + 36e5, 'sms'), 'e'), 'cancel');
  assert.strictEqual(C.signed(s.txs[0]), 0);
});
test('카드번호가 다른 카드에는 붙이지 않음', () => assert.strictEqual(C.matchCard({ issuer: 'shinhan', last4: '9999' }, [card('shinhan-simple-platinum')]), ''));
test('Simple: 1%, 1.7%, Coin-Save, 실적 미달이어도 캐시백', () => {
  const id = 'shinhan-simple-platinum';
  const s = S([card(id)], [tx(id, '2026-12-01', 100000, 'food'), tx(id, '2026-12-02', 100000, 'mart'), tx(id, '2026-12-03', 21900, 'conv'), tx(id, '2026-12-04', 100000, 'tax'), tx(id, '2026-12-05', 90000, 'shop', { inst: 3, free: true })]);
  const e = C.engine(s), b = e.benefit(s.cards[0], '2026-12');
  assert.strictEqual(b.tier, -1); assert.strictEqual(b.total, 1000 + 1700 + 900);
  assert.strictEqual(e.perf(s.cards[0], '2026-12'), 411900);
});
test('Mr.Life: 구간별 한도와 밤·주말 조건', () => {
  const id = 'shinhan-mrlife', mk = add => S([card(id, { perfAdd: { '2026-11': add } })], [
    tx(id, '2026-12-01', 80000, 'util'), tx(id, '2026-12-05', 60000, 'mart'), tx(id, '2026-12-07', 60000, 'mart'),
    tx(id, '2026-12-08', 20000, 'food', { time: '22:10' }), tx(id, '2026-12-09', 20000, 'food', { time: '12:10' })]);
  const t = a => { const s = mk(a); return C.engine(s).benefit(s.cards[0], '2026-12').total; };
  assert.strictEqual(t(299999), 0); assert.strictEqual(t(300000), 3000 + 3000 + 1000); assert.strictEqual(t(500000), 5000 + 5000 + 1000);
});
test('My WE:SH: 할인받은 결제는 실적 제외', () => {
  const id = 'kb-mywesh', s = S([card(id, { perfAdd: { '2026-10': 400000 } })], [tx(id, '2026-11-01', 20000, 'food'), tx(id, '2026-11-02', 300000, 'shop')]);
  assert.strictEqual(C.engine(s).perf(s.cards[0], '2026-11'), 300000);
});
test('결제예정: 전월 1일~말일 → 14일 결제, 할부 나눔', () => {
  const id = 'shinhan-simple-platinum', s = S([card(id)], [tx(id, '2026-12-01', 50000, 'food'), tx(id, '2026-12-31', 100000, 'shop', { inst: 3 }), tx(id, '2026-11-30', 7000, 'food')]);
  const b = C.nextBill(s, s.cards[0], '2026-12-26');
  assert.strictEqual(b.date, '2027-01-14'); assert.strictEqual(b.sum, 50000 + 33334);
  assert.strictEqual(C.bill(s, s.cards[0], '2027-02').sum, 33333); assert.strictEqual(C.bill(s, s.cards[0], '2026-12').sum, 7000);
});
test('결제예정: 당월 마감형', () => { const c = { pay: { day: 25, endPrev: false, end: 12 } }; assert.strictEqual(C.billYm(c, '2026-12-12'), '2026-12'); assert.strictEqual(C.billYm(c, '2026-12-13'), '2027-01'); });
test('정기결제·중복결제 찾기', () => {
  const l = [tx('a', '2026-11-05', 17000, 'sub', { merchant: '넷플릭스' }), tx('a', '2026-12-05', 17000, 'sub', { merchant: '넷플릭스' }), tx('a', '2026-12-06', 9000, 'food', { merchant: '식당' }), tx('a', '2026-12-06', 9000, 'food', { merchant: '식당' })];
  assert.strictEqual(C.recurring(l, '2026-12-26')[0].next, '2027-01-05'); assert.strictEqual(C.doubles(l).length, 1);
});
test('여러 건 나누기', () => {
  assert.strictEqual(C.split('[Web발신]\n신한카드(1234)승인 1,000원 12/26 CU\n[Web발신]\n신한카드(1234)승인 2,000원 12/26 GS25').length, 2);
  const k = C.split('2026년 12월 20일 토요일\n2026. 12. 20. 오후 2:12, 신한카드 : 신한카드(1234)승인\n3,000원 12/20 14:12 CU');
  assert.strictEqual(k.length, 1); assert.strictEqual(new Date(k[0].ts).getHours(), 14);
});
test('카드 자료: 분류 이름과 구간 수가 맞음', () => { for (const c of cat) { assert.ok(C.ISSUERS.some(i => i[0] === c.issuer)); const rs = c.rules.concat(...(c.choices || []).map(g => g.options.flatMap(o => o.rules))); for (const r of rs) { for (const k of r.cats) assert.ok(k === '*' || C.CATS[k], c.key + k); if (Array.isArray(r.cap)) assert.strictEqual(r.cap.length, c.tiers.length, c.key + r.name); } } });
test('분류: 지점 이름의 시청은 세금이 아님', () => { assert.strictEqual(C.categorize('스타벅스 시청점'), 'cafe'); assert.strictEqual(C.categorize('서울특별시 중구청'), 'tax'); });
test('설치 식별자는 이 앱 주소여야 함(같은 도메인의 다른 앱과 겹치지 않게)', () => {
  const m = JSON.parse(require('fs').readFileSync(__dirname + '/../manifest.webmanifest', 'utf8')), o = 'https://todayplus.github.io';
  assert.strictEqual(new URL(m.id, o).href, o + '/card-note/'); assert.strictEqual(new URL(m.scope, o + '/card-note/').href, o + '/card-note/');
});
test('알림 기록 파일: 줄바꿈이 있든 없든 건별로 읽고, 지난 것은 건너뜀', () => {
  const a = '@@1798262640@메시지@1544-7000@[Web발신]\n신한카드(1234)승인 12,000원 12/26 14:12 스타벅스', b = '@@1798262700@카카오톡@신한카드@신한카드(1234)승인 9,000원 12/26 14:13 a@b 식당';
  for (const sep of ['', '\n']) { const r = C.readLog(a + sep + b); assert.strictEqual(r.length, 2); assert.strictEqual(r[0].ts, 1798262640000); assert.ok(!r[0].t.startsWith('1544')); assert.ok(r[1].t.startsWith('신한카드\n')); assert.ok(r[1].t.endsWith('a@b 식당')); }
  assert.strictEqual(C.readLog(a + b, 1798262640000).length, 1); assert.strictEqual(C.readLog('일반 글').length, 0);
});
test('MacroDroid 알림 조건: 결제만 통과', () => {
  const src = require('fs').readFileSync(__dirname + '/../app.js', 'utf8'), g = n => src.match(n)[1];
  const M = g(/MONEY = String\.raw`([^`]+)`/), A = g(/ACT = '([^']+)'/), re = new RegExp(`^.*(${M}.*${A}|${A}.*${M}).*$`, 's');
  for (const s of ['신한카드 해외승인 USD 20.00', '$20.00 결제', '20.00달러 승인', 'US$ 9.99 승인취소']) assert.ok(re.test(s), s);
  for (const c of cases) if (!/토스|카카오뱅크/.test(c[0])) assert.ok(re.test(c[1]), c[0]);
  assert.ok(re.test('4,200원 결제 | 세븐일레븐')); assert.ok(!re.test('오늘 저녁 뭐 먹어?')); assert.ok(!re.test('인증번호 123456'));
});
const USD = { '2026-12-24': { USD: 1450 }, '2026-12-29': { USD: 1460, JPY: 9.3 } };
test('외화 표기', () => {
  for (const [s, cur, amt, won, m] of [
    ['신한카드(1234)해외승인 홍*동 USD 20.00 12/26 03:11 OPENAI', 'USD', 20, 0, 'OPENAI'], ['신한카드(1234)해외승인 US$1,234.56 12/26 03:11 AMAZON', 'USD', 1234.56, 0, 'AMAZON'],
    ['[Web발신]\n현대카드 해외승인\n홍*동\n$9.99\n12/26 03:11\nNETFLIX.COM', 'USD', 9.99, 0, 'NETFLIX.COM'], ['삼성카드\n해외 승인 20.00달러\n12/26 03:11\nGITHUB', 'USD', 20, 0, 'GITHUB'],
    ['KB국민카드1*3*승인 홍*동 12.30 USD 12/26 03:11 STEAM', 'USD', 12.3, 0, 'STEAM'], ['신한카드(1234)해외승인 JPY 1,500 12/26 13:11 LAWSON', 'JPY', 1500, 0, 'LAWSON'],
    ['토스뱅크\n$20.00 (29,300원) 결제\nOPENAI', 'USD', 20, 29300, 'OPENAI']]) {
    const r = P(s); assert.ok(r, s); assert.deepStrictEqual(r.fx, { cur, amt }, s); assert.strictEqual(r.amount, won, s); assert.strictEqual(r.merchant, m, s); assert.strictEqual(r.date, '2026-12-26', s);
  }
  assert.strictEqual(P('신한카드(1234)승인 12,000원 12/26 14:12 엔제리너스').fx, null);
});
test('외화 환산: 결제일 환율 + 수수료, 확정액은 유지, 중복·취소는 외화로 판단', () => {
  const s = S([card('shinhan-simple-platinum')]), a = '신한카드(1234)해외승인 USD 20.00 12/26 03:11 OPENAI';
  assert.strictEqual(C.ingest(s, P(a, 'sms'), '1'), 'new'); assert.strictEqual(s.txs[0].review, true);
  assert.strictEqual(C.fillFx(s, USD), 1); assert.strictEqual(s.txs[0].amount, Math.round(20 * 1450 * 1.0118)); assert.ok(s.txs[0].est && !s.txs[0].review);
  assert.strictEqual(C.ingest(s, P('신한카드\n' + a, 'talk'), '2'), 'dup');
  s.txs[0].amount = 29999; s.txs[0].est = undefined; assert.strictEqual(C.fillFx(s, USD), 0); assert.strictEqual(s.txs[0].amount, 29999);
  assert.strictEqual(C.ingest(s, P(a.replace('승인', '승인취소').replace('03:11', '09:00'), 'sms'), '3'), 'cancel');
  assert.strictEqual(C.toWon(USD, { cur: 'VND', amt: 1000 }, '2026-12-26', 1), 0); assert.strictEqual(C.rateOn(USD, 'USD', '2026-12-01').date, '2026-12-24');
});
