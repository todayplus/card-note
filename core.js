/* 카드노트 계산 모듈: 메시지 해석 · 분류 · 실적 · 혜택 · 결제예정. 화면 코드와 분리되어 node 로 테스트한다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Core = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- 분류 ---------- */
  const CATS = {
    food: '음식점', cafe: '카페·베이커리', conv: '편의점', mart: '마트·슈퍼', online: '온라인쇼핑',
    shop: '쇼핑·백화점', delivery: '배달앱', transit: '대중교통', taxi: '택시', fuel: '주유',
    car: '주차·자동차', phone: '통신', util: '전기·가스·수도', apt: '아파트관리비', sub: '구독',
    medical: '병원·약국', edu: '학원·교육', insurance: '보험', culture: '여가·운동', travel: '여행·숙박',
    life: '세탁·미용', tax: '세금·공공', gift: '상품권·충전', overseas: '해외', etc: '기타'
  };
  const CAT_RULES = [
    ['apt', /관리비|아파트아이/],
    ['gift', /상품권|기프트|선불카드|머니충전|페이충전|자동충전/],
    ['tax', /국세|지방세|위택스|이택스|홈택스|관세|(?:구청|시청|군청)(?!점|역|앞|사거리)|과태료|범칙금|특허로|지식재산처|특허청|법원|등기/],
    ['delivery', /배달의\s?민족|배민|우아한형제|요기요|쿠팡\s?이츠|땡겨요/],
    ['sub', /넷플릭스|NETFLIX|유튜브|YOUTUBE|GOOGLE|구글|APPLE|애플|디즈니|티빙|웨이브|왓챠|멜론(?!티켓)|지니뮤직|와우\s?멤버십|플러스\s?멤버십|OPENAI|CHATGPT|ANTHROPIC|CLAUDE|ADOBE|MICROSOFT|스포티파이|SPOTIFY/i],
    ['conv', /(^|[^A-Z])CU([^A-Z]|$)|씨유|GS\s?25|지에스\s?25|세븐일레븐|코리아세븐|이마트\s?24|미니스톱|편의점/i],
    ['travel', /KTX|SRT|코레일|한국철도|고속버스|시외버스|항공|호텔|모텔|여기어때|야놀자|에어비앤비|AIRBNB|AGODA|아고다|BOOKING|리조트|펜션|면세/i],
    ['taxi', /택시|카카오\s?T|카카오모빌|우버|UBER|타다/i],
    ['fuel', /주유|오일뱅크|칼텍스|SK에너지|S-?OIL|에쓰오일|충전소/i],
    ['transit', /후불교통|교통카드|대중교통|티머니|캐시비|지하철|시내버스|마을버스|버스/],
    ['car', /주차|파킹|하이패스|도로공사|세차|정비|타이어|카센터/],
    ['phone', /SK\s?텔레콤|SKT|KT(?!X|&G)|LG\s?U\+?|유플러스|통신요금|알뜰폰|모바일요금/i],
    ['util', /전기요금|한국전력|한전|도시가스|가스요금|예스코|삼천리|수도요금|상하수도/],
    ['mart', /이마트|홈플러스|롯데마트|코스트코|트레이더스|하나로마트|노브랜드|마트|슈퍼|수퍼/],
    ['cafe', /스타벅스|투썸|이디야|메가엠지씨|메가커피|컴포즈|빽다방|커피|카페|폴\s?바셋|할리스|엔제리너스|블루보틀|파리바게|파리크라상|뚜레쥬르|던킨|베이커리|제과|배스킨|설빙/],
    ['medical', /병원|의원|치과|한의원|약국|안과|내과|외과|피부과|이비인후과|클리닉/],
    ['insurance', /보험|생명|화재|손해/],
    ['edu', /학원|교육|눈높이|구몬|대교|독서실|대학교|인강|웅진/],
    ['culture', /CGV|메가박스|시네마|영화|티켓|인터파크|랜드|골프|공연|헬스|피트니스|휘트니스|필라테스|스포츠|노래|PC방/i],
    ['life', /세탁|크린토피아|미용|헤어|네일|사우나|이발|목욕/],
    ['shop', /백화점|아울렛|올리브영|다이소|유니클로|하이마트|무인양품|안경|화장품|스타필드|ZARA/i],
    ['online', /쿠팡|네이버|11번가|G마켓|지마켓|옥션|SSG|컬리|무신사|카카오페이|카카오선물|토스페이|KCP|이니시스|나이스페이|오늘의집|AMAZON|알리|테무|롯데온|홈쇼핑|예스24|알라딘|교보문고/i],
    ['food', /식당|식품|김밥|국밥|치킨|피자|버거|맥도날드|맘스터치|롯데리아|분식|고기|갈비|삼겹|횟집|초밥|스시|반점|짬뽕|국수|냉면|순대|족발|곱창|찌개|해장|한우|탕|주막|호프|포차|푸드|돈까스|떡볶이|도시락|샐러드|서브웨이|KFC|파스타|레스토랑|면옥|가든|밥|정육/i]
  ];
  const normMerchant = s => String(s || '').replace(/\(주\)|㈜|주식회사/g, '').replace(/\s+/g, ' ').trim();
  function categorize(merchant, learned) {
    const m = normMerchant(merchant);
    if (learned && learned[m]) return learned[m];
    for (const [c, re] of CAT_RULES) if (re.test(m)) return c;
    return 'etc';
  }

  /* ---------- 카드사 ---------- */
  const ISSUERS = [
    ['shinhan', '신한카드', /신한\s?(?:체크|법인)?\s?카드/, /신한/],
    ['kb', 'KB국민카드', /KB\s?국민\s?(?:체크)?\s?카드|국민\s?(?:체크)?카드|KB카드/i, /KB|국민/i],
    ['samsung', '삼성카드', /삼성\s?(?:체크|법인)?\s?카드/, /삼성(?=\s?\(?[\d*]{4}\)?\s?(?:승인|취소))/],
    ['hyundai', '현대카드', /현대\s?카드/, /현대(?=\s?\(?[\d*]{4})/],
    ['lotte', '롯데카드', /롯데\s?(?:체크)?\s?카드/, /디지로카|롯데(?=\s?\(?[\d*]{4})/],
    ['hana', '하나카드', /하나\s?(?:체크|외환)?\s?카드/, /하나(?=\s?(?:체크)?\s?\(?[\d*]{4})/],
    ['woori', '우리카드', /우리\s?(?:체크)?\s?카드/, /우리(?=\s?(?:체크)?\s?\(?[\d*]{4})/],
    ['nh', 'NH농협카드', /(?:NH|농협)\s?(?:농협)?\s?(?:체크)?\s?카드/i, /NH(?=\s?\(?[\d*]{4})/i],
    ['bc', 'BC카드', /BC\s?카드|비씨\s?카드/i, /페이북/],
    ['ibk', 'IBK기업은행', /IBK\s?카드|기업은행\s?카드/i, /IBK/i],
    ['kakaobank', '카카오뱅크', /카카오뱅크/, /카뱅/],
    ['toss', '토스뱅크', /토스뱅크/, /토스(?!페이)/],
    ['kbank', '케이뱅크', /케이뱅크/, /K뱅크/i]
  ];
  const WALLETS = [['naverpay', '네이버페이', /네이버\s?페이|N\s?Pay/i], ['kakaopay', '카카오페이', /카카오\s?페이/], ['samsungpay', '삼성월렛', /삼성\s?페이|삼성\s?월렛/], ['tosspay', '토스페이', /토스\s?페이/]];
  const issuerName = id => (ISSUERS.find(i => i[0] === id) || WALLETS.find(w => w[0] === id) || [])[1] || '카드사 미확인';

  function findIssuer(t) {
    for (const col of [2, 3]) {
      let best = null;
      for (const it of ISSUERS) {
        const i = t.search(it[col]);
        if (i >= 0 && (!best || i < best.i)) best = { i, id: it[0] };
      }
      if (best) return { id: best.id, wallet: false };
    }
    for (const w of WALLETS) if (w[2].test(t)) return { id: w[0], wallet: true };
    return { id: '', wallet: false };
  }

  /* ---------- 메시지 해석 ---------- */
  const FX = 'USD|JPY|EUR|CNY|GBP|VND|THB|TWD|HKD|SGD|AUD|CAD|PHP|IDR|MYR';
  const FX_ALIAS = { 'US$': 'USD', '$': 'USD', '€': 'EUR', '£': 'GBP', '달러': 'USD', '미달러': 'USD', '불': 'USD', '엔': 'JPY', '유로': 'EUR', '위안': 'CNY', 'CNH': 'CNY', 'RMB': 'CNY' };
  const FX_PRE = '(?<![A-Za-z])(' + FX + '|CHF|NZD|CNH|RMB|US\\s?\\$|\\$|€|£)', FX_NUM = '((?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?)';
  const FX_RE = new RegExp(FX_PRE + '\\s?' + FX_NUM + '|' + FX_NUM + '\\s?(' + FX + '|CHF|NZD|CNH|RMB|US\\s?\\$|미달러|달러|불(?![가-힣])|엔(?![가-힣])|유로(?![가-힣])|위안)', 'i');
  const FX_BOTH = new RegExp(FX_PRE + '\\s?' + FX_NUM + '|' + FX_NUM + '\\s?(' + FX + '|US\\s?\\$|달러)(?![A-Za-z])', 'i');
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const hm = d => pad(d.getHours()) + ':' + pad(d.getMinutes());

  function hash(s) { let h1 = 0xdeadbeef, h2 = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); } return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36); }

  /** 결제 메시지 한 건을 해석한다. 결제 메시지가 아니면 null. */
  function parse(raw, ts, app) {
    const recv = new Date(ts || Date.now());
    const text = String(raw || '').replace(/\r/g, '').replace(/[\u200b\u00a0]/g, ' ').trim();
    const flat = text.replace(/\[(?:Web|국제)발신\]/g, '').trim();
    if (!flat) return null;
    if (/\(광고\)|인증번호|승인번호를 입력|본인확인/.test(flat)) return null;
    if (/거절|승인\s?불가|한도\s?초과|잔액\s?부족|결제\s?실패|실패하/.test(flat)) return null;
    const strong = /승인|취소/.test(flat);
    if (!strong && !/결제|사용|출금|이용/.test(flat)) return null;
    if (!strong && /명세서|결제\s?예정|청구|결제일|이벤트|쿠폰|납부하실|입금/.test(flat)) return null;

    const iss = findIssuer(flat);

    // 금액: 누적·잔액·한도·할인 금액은 거른다
    let amount = null, fx = null, m;
    const won = /(누적|잔액|총액|총누적|한도|할인|적립|캐시백|포인트)?[^\d\n원]{0,8}?(\d{1,3}(?:,\d{3})+|\d+)\s*원/g;
    while ((m = won.exec(flat))) { if (m[1]) continue; amount = +m[2].replace(/,/g, ''); break; }
    const fm = flat.match(amount == null ? FX_RE : FX_BOTH); // 원화가 함께 적힌 글에서는 통화 기호가 분명할 때만 외화로 본다
    if (fm) {
      const cur = (fm[1] || fm[4]).toUpperCase().replace(/\s/g, '');
      fx = { cur: FX_ALIAS[cur] || cur, amt: +(fm[2] || fm[3]).replace(/,/g, '') };
      if (!fx.amt) fx = null;
    }
    if (amount == null) { if (!fx) return null; amount = 0; }
    if (!amount && !fx) return null;

    const cancel = /취소/.test(flat);
    m = flat.match(/(\d{1,2})\s?개월/); let inst = m ? Math.max(1, +m[1]) : 1;

    // 날짜·시각 (외화 금액의 소수점을 날짜로 읽지 않게 먼저 뺀다)
    const dt = fm ? flat.replace(fm[0], ' ') : flat;
    let y = recv.getFullYear(), mo, d, full = false;
    if ((m = dt.match(/(20\d{2})[.\/\-년]\s?(\d{1,2})[.\/\-월]\s?(\d{1,2})/))) { y = +m[1]; mo = +m[2]; d = +m[3]; full = true; }
    else if ((m = dt.match(/(?:^|[^\d])(\d{1,2})\/(\d{1,2})(?!\d)/)) || (m = dt.match(/(\d{1,2})월\s?(\d{1,2})일/)) || (m = dt.match(/(?:^|[^\d.])(\d{2})[.\-](\d{2})\s+\d{1,2}:\d{2}/))) { mo = +m[1]; d = +m[2]; }
    const tm = dt.match(/(오전|오후)?\s?(\d{1,2}):(\d{2})/);
    let H = recv.getHours(), M = recv.getMinutes();
    if (tm) { H = +tm[2]; M = +tm[3]; if (tm[1] === '오후' && H < 12) H += 12; if (tm[1] === '오전' && H === 12) H = 0; }
    if (!(mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) { mo = recv.getMonth() + 1; d = recv.getDate(); y = recv.getFullYear(); }
    let when = new Date(y, mo - 1, d, H, M);
    if (!full && when - recv > 2 * 864e5) when = new Date(y - 1, mo - 1, d, H, M); // 1월에 받은 12월 결제

    // 카드번호 끝자리(가려진 자리는 *)
    let last4 = '';
    for (const re of [/카드\s?\(?([\d*]{4})\)?(?![\d,\-원])/, /(?:신한|KB|국민|삼성|현대|롯데|하나|우리|NH|농협)[^\d*\n]{0,6}\(?([\d*]{4})\)?(?![\d,\-원])/, /(?:^|[\s(\[])([\d*]{4})\)?\]?\s?(?:승인|취소|님)/, /\(([\d*]{4})\)/]) {
      m = flat.match(re); if (m && /\d/.test(m[1])) { last4 = m[1]; break; }
    }

    return {
      cancel, issuer: iss.id, wallet: iss.wallet, last4, amount, fx, inst,
      check: /체크|출금/.test(flat) || ['kakaobank', 'toss', 'kbank'].includes(iss.id),
      date: ymd(when), time: hm(when), merchant: merchantOf(flat, iss.id), raw: text, app: app || '', ts: +when
    };
  }

  function merchantOf(flat, issuer) {
    const lab = flat.match(/(?:이용\s?가맹점|사용\s?가맹점|가맹점\s?명|가맹점|사용처|이용처|결제처|사용장소|이용장소)\s*[:：\-]?\s*([^\n|]+)/);
    if (lab && lab[1].trim()) return normMerchant(lab[1]).slice(0, 40);
    let s = flat;
    const cut = (re) => { s = s.replace(re, '\n'); };
    cut(/https?:\/\/\S+/g);
    cut(/(?:총\s?)?누적\s?(?:금액|이용금액)?\s*[:：]?\s*[\d,]+\s*원?/g);
    cut(/(?:통장\s?|사용\s?가능\s?|가용\s?)?(?:잔액|잔여한도|한도)\s*[:：]?\s*[\d,]+\s*원?/g);
    cut(new RegExp(FX_RE.source, 'gi'));
    cut(/미화|원화\s?(?:환산|금액)?|환산\s?금액|약(?=\s*\n)|≒|\(\s*\)/g);
    cut(/[\d,]+\s*원(?:을|이)?/g);
    cut(/\(?(?:일시불|\d{1,2}\s?개월(?:\s?할부)?|할부)\)?/g);
    cut(/20\d{2}[.\/\-년]\s?\d{1,2}[.\/\-월]\s?\d{1,2}일?/g);
    cut(/\d{1,2}\/\d{1,2}|\d{1,2}월\s?\d{1,2}일/g);
    cut(/\d{2}[.\-]\d{2}(?=\s+\d{1,2}:\d{2})/g);
    cut(/(?:오전|오후)?\s?\d{1,2}:\d{2}(?::\d{2})?/g);
    cut(/[가-힣]\*+[가-힣]?\s?(?:고객)?님?(?:\s?\([\d*]{4}\))?/g);
    cut(/1\d{3}-\d{4}/g);
    const it = ISSUERS.find(i => i[0] === issuer) || WALLETS.find(w => w[0] === issuer);
    if (it) { // 카드사 머리말은 첫 한 번만 지운다(가맹점 이름에 같은 글자가 있을 수 있음)
      const head = s.match(it[2]) ? it[2] : it[3];
      if (head) s = s.replace(new RegExp('\\[?' + head.source + '(?:카드|은행)?\\]?\\s?[A-Z]?(?=[\\s\\d*(\\[\\n]|승인|취소|체크|해외|결제|사용|$)', head.flags), '\n');
    }
    cut(/\(?(?:\d[\d*]{3}|\*{1,3}\d[\d*]*)\)?\s?(?=승인|취소|\n|$|님)/g);
    cut(/(?:해외|국내|체크카드|체크|신용|법인|자동이체)?\s?(?:승인취소|결제취소|취소완료|부분취소|카드승인|승인완료|결제완료|승인|취소|결제|출금|사용|이용)(?:내역|안내|금액|일시|되었습니다|됐습니다|됐어요|했어요|하셨습니다|완료|알림)*\.?/g);
    const parts = s.split(/[\n|]+/).map(x => x.replace(/^[\s\-–:：▶■·,./()\[\]]+|[\s\-–:：,/(\[]+$/g, '').trim())
      .filter(x => x && !/^[\d\s*,.\-()]+$/.test(x) && !/^(고객님?|님|에서|에|금액|일시|안내|카드|체크카드|신용카드|알림|내역|본인|가족|메시지)$/.test(x));
    if (!parts.length) return '가맹점 미확인';
    const best = parts.map((p, i) => [p, (/[가-힣A-Za-z]/.test(p) ? 10 : 0) + Math.min(p.length, 12) / 12 + i * .5]).sort((a, b) => b[1] - a[1])[0][0];
    return normMerchant(best.replace(/에서$/, '')).slice(0, 40);
  }

  /** 여러 건이 섞인 글(복사한 문자들, 카카오톡 내보내기 파일)을 건별로 나눈다. */
  function split(text) {
    const lines = String(text || '').replace(/\r/g, '').split('\n');
    const out = []; let cur = null, day = null;
    const push = () => { if (cur && cur.t.trim()) out.push({ t: cur.t.trim(), ts: cur.ts }); cur = null; };
    const at = (h, mi, ap) => { if (!day) return 0; h = +h; if (ap === '오후' && h < 12) h += 12; if (ap === '오전' && h === 12) h = 0; return +new Date(day[0], day[1] - 1, day[2], h, +mi); };
    for (const ln of lines) {
      let m;
      if ((m = ln.match(/^-*\s*(20\d{2})년 (\d{1,2})월 (\d{1,2})일 [가-힣]요일\s*-*$/))) { push(); day = [+m[1], +m[2], +m[3]]; continue; }
      if ((m = ln.match(/^\[(.+?)\] \[(오전|오후) (\d{1,2}):(\d{2})\] ?(.*)$/))) { push(); cur = { t: m[1] + '\n' + m[5], ts: at(m[3], m[4], m[2]) }; continue; }
      if ((m = ln.match(/^(20\d{2})[년.] ?(\d{1,2})[월.] ?(\d{1,2})[일.]? (오전|오후)? ?(\d{1,2}):(\d{2}), (.+?) : (.*)$/))) { push(); day = [+m[1], +m[2], +m[3]]; cur = { t: m[7] + '\n' + m[8], ts: at(m[5], m[6], m[4]) }; continue; }
      if (/^\[(Web|국제)발신\]/.test(ln)) { push(); cur = { t: ln, ts: 0 }; continue; }
      if (!ln.trim()) { if (cur && /원|USD|JPY|EUR/.test(cur.t) && /승인|취소|결제|출금|사용/.test(cur.t)) push(); continue; }
      if (cur) cur.t += '\n' + ln; else cur = { t: ln, ts: 0 };
    }
    push();
    return out;
  }

  /** 자동화 앱이 쌓은 기록: @@유닉스초@앱 이름@알림 제목@알림 내용 (줄바꿈 유무와 관계없이 읽는다) */
  function readLog(text, after) {
    const out = [], re = /@@(\d{10})\d*@([^@\n]*)@([\s\S]*?)(?=@@\d{10}\d*@|$)/g; let m;
    while ((m = re.exec(String(text || '')))) {
      const ts = +m[1] * 1000; if (after && ts <= after) continue;
      const i = m[3].indexOf('@'), title = i < 0 ? '' : m[3].slice(0, i).trim(), body = (i < 0 ? m[3] : m[3].slice(i + 1)).trim();
      if (body) out.push({ t: (/^[\d\-+ ]*$/.test(title) ? '' : title + '\n') + body.slice(0, 1000), ts, p: m[2].trim() });
    }
    return out;
  }

  /* ---------- 카드 짝짓기 · 중복 · 취소 ---------- */
  const digitsMatch = (mask, last4) => mask && last4 && mask.length === last4.length && [...mask].every((c, i) => c === '*' || last4[i] === '*' || c === last4[i]);
  function matchCard(p, cards) {
    const live = cards.filter(c => !c.closed);
    const same = live.filter(c => c.issuer === p.issuer);
    if (p.last4) {
      const hit = same.filter(c => (c.nums || []).some(n => digitsMatch(p.last4, n)));
      if (hit.length === 1) return hit[0].id;
      if (hit.length > 1) return '';
      const blank = same.filter(c => !(c.nums || []).length);   // 번호를 안 적은 카드가 한 장뿐이면 그 카드
      return same.length === 1 && blank.length === 1 ? blank[0].id : '';
    }
    if (same.length === 1) return same[0].id;
    const t = same.filter(c => (c.kind === 'check') === p.check);
    return t.length === 1 ? t[0].id : '';
  }

  /** 해석 결과를 거래목록에 반영한다. 반환값: 'new' | 'dup' | 'cancel' */
  function ingest(state, p, id) {
    const near = (t, min) => Math.abs(t.ts - p.ts) <= min * 6e4;
    const cardId = p.wallet ? '' : matchCard(p, state.cards);
    const sameText = s => String(s || '').replace(/\s/g, '');
    if (!p.cancel) {
      const dup = state.txs.find(t => !t.neg && sameAmt(t, p) && near(t, 3) &&
        (sameText(t.raw) === sameText(p.raw) || t.wallet || p.wallet || (t.issuer === p.issuer && digitsOk(t.last4, p.last4) && t.app !== p.app)));
      if (dup) { // 문자·카톡·앱 알림이 같은 결제를 알린 경우: 정보가 더 많은 쪽으로 채운다
        if (dup.wallet && !p.wallet) { dup.wallet = false; dup.issuer = p.issuer; dup.last4 = p.last4; dup.cardId = cardId; dup.app = p.app; dup.review = !cardId; }
        if (/미확인/.test(dup.merchant) && !/미확인/.test(p.merchant)) { dup.merchant = p.merchant; dup.cat = categorize(p.merchant, state.learned); }
        return 'dup';
      }
    } else {
      if (state.txs.some(t => t.cancelRaw && t.cancelRaw === sameText(p.raw))) return 'dup';
      const cand = state.txs.filter(t => !t.neg && !t.cancelled && sameAmt(t, p) && t.ts <= p.ts + 864e5 && p.ts - t.ts < 120 * 864e5 && (p.wallet || t.issuer === p.issuer))
        .sort((a, b) => (sim(b.merchant, p.merchant) - sim(a.merchant, p.merchant)) || b.ts - a.ts)[0];
      if (cand && (sim(cand.merchant, p.merchant) || /미확인/.test(p.merchant))) { cand.cancelled = true; cand.cancelRaw = sameText(p.raw); return 'cancel'; }
      if (state.txs.some(t => t.neg && sameText(t.raw) === sameText(p.raw))) return 'dup';
    }
    state.txs.push({
      id, cardId, issuer: p.issuer, last4: p.last4, wallet: p.wallet || undefined, amount: p.amount, fx: p.fx || undefined,
      inst: p.inst, free: p.inst > 1, date: p.date, time: p.time, ts: p.ts, merchant: p.merchant,
      cat: p.fx ? 'overseas' : categorize(p.merchant, state.learned), neg: p.cancel || undefined,
      raw: p.raw, app: p.app, review: !cardId || (p.fx && !p.amount) || /미확인/.test(p.merchant) || undefined
    });
    return 'new';
  }
  // 외화 결제는 원화 환산액이 아니라 외화 금액으로 같은 결제인지 가린다
  const sameAmt = (t, p) => t.fx || p.fx ? !!(t.fx && p.fx && t.fx.cur === p.fx.cur && t.fx.amt === p.fx.amt) : t.amount === p.amount;
  const digitsOk = (a, b) => !a || !b || digitsMatch(a, b);
  function sim(a, b) { a = normMerchant(a).replace(/\s/g, ''); b = normMerchant(b).replace(/\s/g, ''); return a === b ? 2 : (a.length > 1 && b.length > 1 && (a.startsWith(b.slice(0, 4)) || b.startsWith(a.slice(0, 4)))) ? 1 : 0; }

  /* ---------- 해외 결제 원화 환산 ---------- */
  const FX_FEE = { shinhan: 1.18, kb: 1.25 };                // 국제브랜드 수수료 1% + 해외서비스 수수료
  const fxFee = card => card && card.fxFee != null ? card.fxFee : FX_FEE[card && card.issuer] || 1.2;
  /** 결제일(없으면 직전 고시일, 그것도 없으면 가장 이른 날)의 전신환매도율. rates = { 날짜: { 통화: 1단위 원화 } } */
  function rateOn(rates, cur, date) {
    const ds = Object.keys(rates || {}).filter(d => rates[d][cur]).sort(); if (!ds.length) return null;
    const d = ds.filter(x => x <= date).pop() || ds[0]; return { date: d, rate: rates[d][cur] };
  }
  function toWon(rates, fx, date, fee) { const r = rateOn(rates, fx.cur, date); return r ? Math.round(fx.amt * r.rate * (1 + fee / 100)) : 0; }
  /** 원화가 없거나 예상액인 해외 결제를 다시 계산한다. 직접 적은 확정액은 건드리지 않는다. */
  function fillFx(state, rates) {
    let n = 0;
    for (const t of state.txs) {
      if (!t.fx || (t.amount && !t.est)) continue;
      const v = toWon(rates, t.fx, t.date, fxFee(state.cards.find(c => c.id === t.cardId))); if (!v || (v === t.amount && t.est)) continue;
      t.amount = v; t.est = true; n++;
      if (t.cardId && !/미확인/.test(t.merchant)) t.review = undefined;
    }
    return n;
  }

  /* ---------- 월 계산 ---------- */
  const addYm = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
  const signed = t => t.cancelled ? 0 : (t.neg ? -t.amount : t.amount);
  const lastDay = ym => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };

  /* ---------- 혜택 규칙 ---------- */
  function rulesOf(card) {
    const rs = (card.rules || []).slice();
    (card.choices || []).forEach((g, i) => { const c = g.options[(card.picked || [])[i] || 0]; if (c) rs.push(...(c.rules || [])); });
    return rs;
  }
  function hits(r, t) {
    if (t.fx || t.cat === 'overseas') { if (!r.overseas) return false; } else if (r.overseas === 'only') return false;
    const cats = r.cats || ['*'];
    if (!cats.includes('*') && !cats.includes(t.cat)) return false;
    if (r.not && r.not.includes(t.cat)) return false;
    if (r.match && !new RegExp(r.match, 'i').test(t.merchant)) return false;
    if (r.min && t.amount < r.min) return false;
    if (r.noFree && t.inst > 1 && t.free) return false;
    const h = +t.time.slice(0, 2);
    if (r.hours && !(r.hours[0] > r.hours[1] ? h >= r.hours[0] || h < r.hours[1] : h >= r.hours[0] && h < r.hours[1])) return false;
    if (r.weekend) { const w = new Date(t.date + 'T12:00').getDay(); if (w !== 0 && w !== 6) return false; }
    return true;
  }
  function rawValue(r, amt) {
    if (r.type === 'coin') return amt % 1000;
    if (r.type === 'fixed') return Math.min(r.amount, amt);
    let v = Math.min(amt, r.base || Infinity) * r.rate / 100;
    if (r.perTx) v = Math.min(v, r.perTx);
    return Math.floor(v + 1e-6);
  }

  /** 카드 계산기: 실적과 혜택은 서로 지난달 결과에 물려 있어 한 번에 메모한다. */
  function engine(state) {
    const by = {}; const firstYm = {};
    for (const t of state.txs) {
      if (!t.cardId || t.cancelled) continue;
      const ym = t.date.slice(0, 7); ((by[t.cardId] = by[t.cardId] || {})[ym] = by[t.cardId][ym] || []).push(t);
      if (!firstYm[t.cardId] || ym < firstYm[t.cardId]) firstYm[t.cardId] = ym;
    }
    const memoB = {}, memoP = {};
    const cardOf = id => state.cards.find(c => c.id === id);
    function tier(card, ym) { // ym 에 적용되는 구간(지난달 실적 기준). 구간이 없는 카드는 0
      const ts = card.tiers || [];
      if (!ts.length) return 0;
      const p = perf(card, addYm(ym, -1)); let i = -1;
      ts.forEach((v, k) => { if (p >= v) i = k; });
      return i < 0 && card.grace && ym <= card.grace ? 0 : i;
    }
    function benefit(card, ym, extra) {
      const key = card.id + ym; if (!extra && memoB[key]) return memoB[key];
      const lv = tier(card, ym), rs = rulesOf(card), used = {}, cnt = {}, per = {}; let total = 0;
      const list = ((by[card.id] || {})[ym] || []).filter(t => !t.neg).concat(extra ? [extra] : []).sort((a, b) => a.ts - b.ts);
      for (const t of list) {
        let best = null;
        rs.forEach((r, i) => {
          if (best && best.r.first) return;
          if ((r.tier || 0) > 0 ? lv < r.tier : (!r.free && lv < 0)) return;
          if (!hits(r, t)) return;
          const g = r.group || 'r' + i, c = cnt[i] || { m: 0, d: {} };
          if (r.perMonth && c.m >= r.perMonth) return;
          if (r.perDay && (c.d[t.date] || 0) >= r.perDay) return;
          let v = rawValue(r, t.amount);
          const cap = Array.isArray(r.cap) ? r.cap[Math.max(0, Math.min(lv, r.cap.length - 1))] : r.cap;
          if (cap != null) v = Math.min(v, cap - (used[g] || 0));
          if (v <= 0) return;
          if (!best || r.first || v > best.v) best = { r, i, g, v };
        });
        if (!best) continue;
        used[best.g] = (used[best.g] || 0) + best.v; total += best.v;
        const c = cnt[best.i] = cnt[best.i] || { m: 0, d: {} }; c.m++; c.d[t.date] = (c.d[t.date] || 0) + 1;
        per[t.id] = { v: best.v, name: best.r.name, out: best.r.perfOut || 0 };
      }
      const groups = rs.map((r, i) => { const cap = Array.isArray(r.cap) ? r.cap[Math.max(0, Math.min(lv, r.cap.length - 1))] : r.cap; return { r, used: used[r.group || 'r' + i] || 0, cap, count: (cnt[i] || {}).m || 0, on: (r.tier || 0) > 0 ? lv >= r.tier : (!!r.free || lv >= 0) }; });
      const res = { tier: lv, total, per, groups };
      if (!extra) memoB[key] = res; return res;
    }
    function perf(card, ym) {
      const key = card.id + ym; if (key in memoP) return memoP[key];
      const o = (card.perfSet || {})[ym]; if (o != null) return memoP[key] = o;      // 직접 적은 확정 실적
      let sum = (card.perfAdd || {})[ym] || 0;                                       // 앱 쓰기 전에 이미 쓴 금액
      if (!firstYm[card.id] || ym < firstYm[card.id]) return memoP[key] = sum;
      const ex = card.perfNot || [];
      const need = rulesOf(card).some(r => r.perfOut), b = need ? benefit(card, ym) : null;
      for (const t of (by[card.id] || {})[ym] || []) {
        if (t.noPerf || (t.noPerf !== false && (ex.includes(t.cat) || (card.perfNoFree && t.inst > 1 && t.free) || (card.perfDomestic && (t.fx || t.cat === 'overseas'))))) continue;
        const out = b && b.per[t.id] ? b.per[t.id].out : 0;
        sum += signed(t) * (1 - out);
      }
      return memoP[key] = Math.max(0, Math.round(sum));
    }
    return { tier, benefit, perf, cardOf, list: (id, ym) => (by[id] || {})[ym] || [] };
  }

  /* ---------- 결제예정금액 ---------- */
  // card.pay = { day: 결제일, endPrev: 이용마감이 전월인지, end: 마감일(31이면 말일) }
  function billYm(card, date) { // 이 날짜 사용분이 청구되는 달
    const p = card.pay; let ym = date.slice(0, 7); const d = +date.slice(8);
    const over = d > Math.min(p.end, lastDay(ym)) ? 1 : 0;
    return addYm(ym, (p.endPrev ? 1 : 0) + over);
  }
  function bill(state, card, ym) {
    if (card.kind === 'check' || !card.pay) return null;
    let sum = 0; const items = [];
    for (const t of state.txs) {
      if (t.cardId !== card.id || t.cancelled) continue;
      const first = billYm(card, t.date), n = t.neg ? 1 : Math.max(1, t.inst || 1);
      const k = (+ym.slice(0, 4) - +first.slice(0, 4)) * 12 + (+ym.slice(5) - +first.slice(5));
      if (k < 0 || k >= n) continue;
      const each = Math.floor(t.amount / n), v = (k === 0 ? t.amount - each * (n - 1) : each) * (t.neg ? -1 : 1);
      sum += v; items.push({ t, v, k: k + 1, n });
    }
    return { sum, items, date: ym + '-' + pad(Math.min(card.pay.day, lastDay(ym))) };
  }
  function nextBill(state, card, today) {
    if (card.kind === 'check' || !card.pay) return null;
    let ym = today.slice(0, 7); if (+today.slice(8) > Math.min(card.pay.day, lastDay(ym))) ym = addYm(ym, 1);
    return bill(state, card, ym);
  }

  /* ---------- 분석 ---------- */
  function recurring(txs, today) {
    const g = {};
    for (const t of txs) { if (t.cancelled || t.neg || !t.amount) continue; const k = normMerchant(t.merchant); (g[k] = g[k] || []).push(t); }
    const out = [];
    for (const [name, l] of Object.entries(g)) {
      const months = {}; l.forEach(t => (months[t.date.slice(0, 7)] = months[t.date.slice(0, 7)] || []).push(t));
      const yms = Object.keys(months).sort(); if (yms.length < 2 || Object.values(months).some(a => a.length > 1)) continue;
      const tail = yms.slice(-2); if (addYm(tail[0], 1) !== tail[1] || tail[1] < addYm(today.slice(0, 7), -1)) continue;
      const a = months[tail[0]][0], b = months[tail[1]][0];
      if (Math.abs(a.amount - b.amount) > Math.max(a.amount, b.amount) * .1 || Math.abs(+a.date.slice(8) - +b.date.slice(8)) > 4) continue;
      const nym = addYm(tail[1], 1);
      out.push({ name, amount: b.amount, cardId: b.cardId, cat: b.cat, next: nym + '-' + pad(Math.min(+b.date.slice(8), lastDay(nym))), count: yms.length });
    }
    return out.sort((a, b) => a.next < b.next ? -1 : 1);
  }
  function doubles(txs) { // 같은 카드·가맹점·금액이 10분 안에 두 번
    const l = txs.filter(t => !t.cancelled && !t.neg && !t.okDouble && t.amount).sort((a, b) => a.ts - b.ts), out = [];
    for (let i = 1; i < l.length; i++) for (let j = i - 1; j >= 0 && l[i].ts - l[j].ts <= 6e5; j--)
      if (sameAmt(l[i], l[j]) && l[i].cardId === l[j].cardId && normMerchant(l[i].merchant) === normMerchant(l[j].merchant)) { out.push([l[j], l[i]]); break; }
    return out;
  }
  const DEDUCT_NOT = ['tax', 'util', 'apt', 'phone', 'insurance', 'gift', 'overseas'];
  function yearDeduct(state, year) {
    let credit = 0, check = 0;
    for (const t of state.txs) {
      if (!t.date.startsWith(year) || t.fx || DEDUCT_NOT.includes(t.cat) || t.biz) continue;
      const c = state.cards.find(c => c.id === t.cardId); if (c && c.kind === 'check') check += signed(t); else credit += signed(t);
    }
    return { credit, check };
  }

  return { fxFee, rateOn, toWon, fillFx, CATS, ISSUERS, WALLETS, issuerName, parse, split, readLog, ingest, matchCard, digitsMatch, categorize, normMerchant, hash, addYm, lastDay, signed, engine, rulesOf, billYm, bill, nextBill, recurring, doubles, yearDeduct, ymd, hm };
});
