/* 견적서·거래명세서 만들기 (도구 id: quote)

   - 우리 회사 정보·도장·거래처·품목·보관함은 이 기기(localStorage 'officeGuide.tool.quote.v1')에만 저장해요.
   - 양식(doc.tpl): 견적서 9가지 · 거래명세서 6가지 (아래 TPLS). 화면 모양은 _includes/tools/quote.html.
     양식마다 품목 칸이 달라요(mode): goods = 수량 × 단가 / svc(용역) = 인원 × 기간 × 단가 /
     build(공사) = 수량 × (재료비 + 노무비 + 경비). 칸은 품목마다 따로 저장돼서 양식을 바꿔도 지워지지 않아요.
   - 금액 계산: 줄 금액 = 수량 × 단가(원 미만 반올림). 세액은 줄마다 계산해서 더해요(세금계산서와 같은 방식).
     부가세 별도: 세액 = 금액 ÷ 10 / 포함: 세액 = 금액 ÷ 11, 공급가액 = 금액 − 세액 / 면세: 세액 0.
     원 미만은 버림(기본) 또는 반올림. 음수(할인 줄)도 같은 방식(0 쪽으로 버림).
     공사 양식만 문서 전체로 계산해요: 직접공사비 → 일반관리비·이윤(직접공사비 × %, 원 미만 버림) → 끝수 정리 → 부가세.
     영문 양식은 외화도 돼요: 금액을 가장 작은 단위(센트)로 계산해서 더해요.
   - PDF 는 paper.js(나눔고딕), 엑셀은 ExcelJS(수식 포함: 수량·단가를 고치면 금액·합계가 다시 계산돼요).
   - 양식 그림(assets/tools/thumbs/<양식>.png)은 예시 내용으로 만든 PDF 첫 쪽이에요. 모양을 바꾸면 다시 찍어요. */
OGT.def('quote', function (el, T) {
  'use strict';
  var w = window;
  var $ = function (s, b) { return T.$(s, b || el); };
  var $$ = function (s, b) { return T.$$(s, b || el); };
  var store = T.store('quote.v1');
  var TODAY = T.today();
  var db = store.get({}) || {};
  ['clients', 'products', 'docs'].forEach(function (k) { if (!Array.isArray(db[k])) db[k] = []; });
  if (!db.me || typeof db.me !== 'object') db.me = {};
  if (!db.tpl || typeof db.tpl !== 'object') db.tpl = {};

  var CL_KEYS = ['name', 'honor', 'person', 'bizno', 'ceo', 'addr', 'type', 'item', 'tel', 'email'];
  var KIND = { quote: '견적서', stmt: '거래명세서' };
  var VALID_KO = '견적일로부터 30일', VALID_EN = '30 days from the date of quotation';

  /* ───── 양식 ─────
     lay: 그리는 모양 / mode: 품목 칸 / th: 색 / copies: 거래명세서 [보관용 이름, 색] / land: 가로 / lang: en = 영문 */
  var TPLS = [
    { id: 'q-basic', kind: 'quote', name: '기본', lay: 'classic', th: 'mono' },
    { id: 'q-blue', kind: 'quote', name: '파랑', lay: 'classic', th: 'blue' },
    { id: 'q-green', kind: 'quote', name: '초록', lay: 'classic', th: 'green' },
    { id: 'q-modern', kind: 'quote', name: '모던', lay: 'modern' },
    { id: 'q-letter', kind: 'quote', name: '공문형', lay: 'letter' },
    { id: 'q-simple', kind: 'quote', name: '간단', lay: 'simple' },
    { id: 'q-build', kind: 'quote', name: '공사·인테리어', lay: 'build', mode: 'build', land: true },
    { id: 'q-service', kind: 'quote', name: '용역·인건비', lay: 'classic', th: 'navy', mode: 'svc' },
    { id: 'q-en', kind: 'quote', name: '영문', lay: 'en', lang: 'en' },
    { id: 's-pair', kind: 'stmt', name: '2부 컬러', lay: 'stmt', copies: [['공급자 보관용', 'red'], ['공급받는자 보관용', 'navy']] },
    { id: 's-pair-mono', kind: 'stmt', name: '2부 흑백', lay: 'stmt', copies: [['공급자 보관용', 'gray'], ['공급받는자 보관용', 'gray']] },
    { id: 's-single', kind: 'stmt', name: '1부 컬러', lay: 'stmt', copies: [['공급받는자 보관용', 'navy']] },
    { id: 's-single-mono', kind: 'stmt', name: '1부 흑백', lay: 'stmt', copies: [['공급받는자 보관용', 'gray']] },
    { id: 's-month', kind: 'stmt', name: '월합계', lay: 'month', copies: [['공급받는자 보관용', 'gray']] },
    { id: 's-simple', kind: 'stmt', name: '간이형', lay: 'mini' }
  ];
  var TPL = {};
  TPLS.forEach(function (t) { TPL[t.id] = t; });
  /* 색: ink 제목·바깥선 / box 사업자 칸 / line 표 선 / fill 칸 바탕 / sub 작은 이름 */
  var TH = {
    mono: { ink: '#111111', box: '#333333', line: '#555555', fill: '#f2f2ef', sub: '#666666' },
    blue: { ink: '#16396e', box: '#2a5296', line: '#7f9bc9', fill: '#ecf1fa', sub: '#56698d' },
    green: { ink: '#184a2f', box: '#2e6a47', line: '#88ad97', fill: '#eaf4ee', sub: '#577262' },
    navy: { ink: '#1f3f78', box: '#1f4fa0', line: '#8aa2cd', fill: '#edf2fb', sub: '#56698d' },
    red: { ink: '#c0392b', box: '#c0392b', line: '#c0392b', fill: '#fbeeee', sub: '#c0392b' },
    gray: { ink: '#222222', box: '#333333', line: '#333333', fill: '#f2f2ef', sub: '#444444' }
  };
  var CUR = {
    KRW: { dec: 0, sym: '₩', en: 'KOREAN WON' },
    USD: { dec: 2, sym: 'US$', en: 'US DOLLARS' },
    EUR: { dec: 2, sym: '€', en: 'EUROS' },
    JPY: { dec: 0, sym: '¥', en: 'JAPANESE YEN' },
    CNY: { dec: 2, sym: 'CNY ', en: 'CHINESE YUAN' }
  };
  /* 품목 칸이 표 모양이 되는 도구 칸 폭(px). 좁으면 카드 모양 (style.css 의 칸 너비 합) */
  var WIDE = { goods: 790, stmt: 810, svc: 820, build: 830 };

  function tplOf(d) {
    var t = TPL[d.tpl];
    if (t && t.kind === d.kind) return t;
    return TPL[d.kind === 'stmt' ? (d.copies === 'one' ? 's-single' : 's-pair') : 'q-basic'];
  }
  function modeOf(d) { return tplOf(d).mode || 'goods'; }
  function isEn(d) { return tplOf(d).lang === 'en'; }
  function curOf(d) { return isEn(d) ? (CUR[d.cur] || CUR.KRW) : CUR.KRW; }
  function raw(v) { return String(v == null ? '' : v).trim(); }
  function has(v) { return raw(v) !== ''; }

  function blankItem() { return { date: '', name: '', spec: '', unit: '', qty: '', qty2: '', unit2: '', price: '', mat: '', lab: '', exp: '', note: '' }; }
  function nextNo(kind, date) {
    var pre = (kind === 'stmt' ? 'T' : 'Q') + '-' + String(date || TODAY).replace(/-/g, '') + '-', max = 0;
    db.docs.forEach(function (d) {
      if (d.no && d.no.indexOf(pre) === 0) { var n = parseInt(d.no.slice(pre.length), 10); if (n > max) max = n; }
    });
    return pre + (max + 1 < 10 ? '0' : '') + (max + 1);
  }
  function defTpl(kind) {
    var id = db.tpl[kind];
    return TPL[id] && TPL[id].kind === kind ? id : (kind === 'stmt' ? 's-pair' : 'q-basic');
  }
  function blank(kind, tpl) {
    var id = TPL[tpl] && TPL[tpl].kind === kind ? tpl : defTpl(kind);
    return {
      kind: kind, tpl: id, no: nextNo(kind, TODAY), date: TODAY, title: '', site: '', valid: TPL[id].lang === 'en' ? VALID_EN : VALID_KO, due: '', pay: '',
      period: '', prev: '', paid: '', recv: 'bill', cur: 'KRW', rate1: '', rate2: '', cut: '0',
      client: { honor: '귀중' }, items: [blankItem(), blankItem(), blankItem()], vat: 'add', round: 'floor', notes: '', stamp: true, blank: true
    };
  }
  /* 예전에 저장한 문서(양식 없음)도 열 수 있게 */
  function fixDoc(d) {
    if (!d.client || typeof d.client !== 'object') d.client = { honor: '귀중' };
    if (!Array.isArray(d.items) || !d.items.length) d.items = [blankItem()];
    if (d.kind !== 'stmt') d.kind = 'quote';
    d.tpl = tplOf(d).id;
    delete d.copies;
    ['title', 'site', 'valid', 'due', 'pay', 'period', 'prev', 'paid', 'rate1', 'rate2', 'notes'].forEach(function (k) { if (d[k] == null) d[k] = ''; });
    if (!d.recv) d.recv = 'bill';
    if (!CUR[d.cur]) d.cur = 'KRW';
    if (d.cut == null) d.cut = '0';
    if (!d.vat) d.vat = 'add';
    if (!d.round) d.round = 'floor';
    return d;
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  var doc = fixDoc(db.draft && db.draft.items ? db.draft : blank('quote'));

  var saveTimer = 0;
  function persist(now) {
    clearTimeout(saveTimer);
    var run = function () {
      db.draft = doc;
      if (!store.set(db)) T.msg(el, '이 브라우저에 저장하지 못했어요(저장 공간이 꽉 찼거나 사생활 보호 모드). 문서는 PDF·엑셀로 받아 두세요.', 'error');
    };
    if (now) run(); else saveTimer = setTimeout(run, 400);
  }

  /* ───── 계산 ───── */
  function rnd(v, mode) { return mode === 'round' ? (v < 0 ? -Math.round(-v) : Math.round(v)) : Math.trunc(v); }
  function snap(v) { return Math.round(v * 1e6) / 1e6; }     /* 4.3 × 1000000 = 4299999.9999… 같은 소수 오차 없애기 */
  function lineOf(it, d, mode, sc) {
    var name = raw(it.name), q = raw(it.qty);
    var keys = mode === 'build' ? ['mat', 'lab', 'exp'] : mode === 'svc' ? ['qty2', 'price'] : ['price'];
    var on = !!(name || q || keys.some(function (k) { return has(it[k]); }));
    var z = { on: on, qty: 0, price: 0, supply: 0, tax: 0, amt: 0, sm: 0, tm: 0 };
    if (!on) return z;
    var qty = q === '' ? 1 : T.parseNum(q), v = {}, bad = isNaN(qty);
    keys.forEach(function (k) {
      var r = raw(it[k]);
      v[k] = r === '' ? (k === 'qty2' ? 1 : 0) : T.parseNum(r);
      if (isNaN(v[k])) bad = true;
    });
    if (bad) { z.bad = true; return z; }
    z.qty = qty; z.qtyText = q === '' ? '1' : q;
    var am;
    if (mode === 'build') {
      z.mat = v.mat; z.lab = v.lab; z.exp = v.exp; z.price = v.mat + v.lab + v.exp;
      z.matA = Math.round(snap(qty * v.mat)); z.labA = Math.round(snap(qty * v.lab)); z.expA = Math.round(snap(qty * v.exp));
      am = z.matA + z.labA + z.expA;
      z.sm = am; z.supply = am; z.amt = am;
      return z;
    }
    if (mode === 'svc') { z.qty2 = v.qty2; z.qty2Text = has(it.qty2) ? raw(it.qty2) : '1'; am = Math.round(snap(qty * v.qty2 * v.price * sc)); }
    else am = Math.round(snap(qty * v.price * sc));
    z.price = v.price;
    var s, t;
    if (d.vat === 'incl') { t = rnd(am / 11, d.round); s = am - t; }
    else if (d.vat === 'none') { s = am; t = 0; }
    else { s = am; t = rnd(am / 10, d.round); }
    z.sm = s; z.tm = t; z.supply = s / sc; z.tax = t / sc; z.amt = am / sc;
    return z;
  }
  function rate(v) { var r = raw(v).replace(/%$/, ''); if (!r) return 0; var n = T.parseNum(r); return isNaN(n) ? NaN : n; }
  function calc(d) {
    var mode = modeOf(d), sc = Math.pow(10, curOf(d).dec);
    var S = 0, X = 0, bad = 0, mat = 0, lab = 0, exp = 0;
    var lines = d.items.map(function (it) {
      var l = lineOf(it, d, mode, sc);
      S += l.sm; X += l.tm; if (l.bad) bad++;
      if (mode === 'build' && l.on && !l.bad) { mat += l.matA; lab += l.labA; exp += l.expA; }
      return l;
    });
    var r = { lines: lines, bad: bad, mode: mode };
    if (mode !== 'build') { r.supply = S / sc; r.tax = X / sc; r.total = (S + X) / sc; return r; }
    var r1 = rate(d.rate1), r2 = rate(d.rate2);
    if (isNaN(r1) || isNaN(r2)) { r.badRate = true; if (isNaN(r1)) r1 = 0; if (isNaN(r2)) r2 = 0; }
    var direct = S, ga = Math.trunc(snap(direct * r1 / 100)), pr = Math.trunc(snap(direct * r2 / 100)), sub = direct + ga + pr;
    var cut = +d.cut || 0, cutAmt = cut > 0 && sub > 0 ? sub % cut : 0, base = sub - cutAmt;
    var tax = d.vat === 'none' ? 0 : rnd(base / (d.vat === 'incl' ? 11 : 10), d.round);
    var supply = d.vat === 'incl' ? base - tax : base;
    return Object.assign(r, { mat: mat, lab: lab, exp: exp, direct: direct, r1: r1, r2: r2, ga: ga, pr: pr, sub: sub, cut: cut, cutAmt: cutAmt, base: base, supply: supply, tax: tax, total: supply + tax });
  }
  function balance(d, c) {
    var p = T.parseNum(raw(d.prev)), q = T.parseNum(raw(d.paid));
    if (isNaN(p)) p = 0;
    if (isNaN(q)) q = 0;
    return { prev: p, paid: q, bal: p + c.total - q };
  }

  /* ───── 글자 모양 ───── */
  function korTotal(n) { return '일금 ' + (n < 0 ? '마이너스 ' : '') + T.hangulMoney(n) + '원정'; }
  function money(v, d) {
    var c = curOf(d);
    if (!c.dec) return T.won(v);
    return (v < 0 ? '-' : '') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: c.dec, maximumFractionDigits: c.dec });
  }
  function priceFmt(v, d) {
    var c = curOf(d), n = Number(v) || 0;
    return (n < 0 ? '-' : '') + Math.abs(n).toLocaleString(c.dec ? 'en-US' : 'ko-KR', { minimumFractionDigits: c.dec, maximumFractionDigits: c.dec ? 4 : 2 });
  }
  function amountText(d, c) { return isEn(d) && d.cur !== 'KRW' ? curOf(d).sym + money(c.total, d) : T.won(c.total) + '원'; }
  var ONES = ['', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'ELEVEN', 'TWELVE', 'THIRTEEN', 'FOURTEEN', 'FIFTEEN', 'SIXTEEN', 'SEVENTEEN', 'EIGHTEEN', 'NINETEEN'];
  var TENS = ['', '', 'TWENTY', 'THIRTY', 'FORTY', 'FIFTY', 'SIXTY', 'SEVENTY', 'EIGHTY', 'NINETY'];
  function enWords(n) {
    function h(x) {
      var s = [];
      if (x >= 100) { s.push(ONES[Math.floor(x / 100)] + ' HUNDRED'); x %= 100; }
      if (x >= 20) s.push(TENS[Math.floor(x / 10)] + (x % 10 ? '-' + ONES[x % 10] : ''));
      else if (x > 0) s.push(ONES[x]);
      return s.join(' ');
    }
    if (!n) return 'ZERO';
    var sc = ['', ' THOUSAND', ' MILLION', ' BILLION', ' TRILLION'], out = [], i = 0;
    while (n > 0 && i < sc.length) { var p = n % 1000; if (p) out.unshift(h(p) + sc[i]); n = Math.floor(n / 1000); i++; }
    return out.join(' ');
  }
  function enSay(v, d) {
    var c = curOf(d), a = Math.abs(v), m = Math.round(a * Math.pow(10, c.dec)), u = Math.pow(10, c.dec);
    var whole = Math.floor(m / u), frac = m % u;
    var s = 'SAY: ' + c.en + ' ' + (v < 0 ? 'MINUS ' : '') + enWords(whole);
    if (frac) s += ' AND ' + (frac < 10 ? '0' : '') + frac + '/100';
    return s + ' ONLY';
  }
  function fmtBiz(s) {
    var dg = String(s || '').replace(/\D/g, '');
    return dg.length === 10 ? dg.slice(0, 3) + '-' + dg.slice(3, 5) + '-' + dg.slice(5) : String(s || '');
  }
  function fmtQty(v) {
    var n = T.parseNum(v);
    if (isNaN(n)) return String(v);
    return n.toLocaleString('ko-KR', { maximumFractionDigits: 4 });
  }
  function fmtNum(n) { return n.toLocaleString('ko-KR', { maximumFractionDigits: 2 }); }
  function dateKo(s) {
    var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? m[1] + '년 ' + (+m[2]) + '월 ' + (+m[3]) + '일' : String(s || '');
  }
  function dateDot(s) {
    var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? m[1] + '. ' + (+m[2]) + '. ' + (+m[3]) + '.' : String(s || '');
  }
  var MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function dateEn(s) {
    var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? MON[+m[2] - 1] + ' ' + (+m[3]) + ', ' + m[1] : String(s || '');
  }
  function pct(n) { return fmtNum(n) + '%'; }
  function vatNote(d) { return d.vat === 'incl' ? '(부가세 포함)' : d.vat === 'none' ? '(면세)' : '(공급가액+세액)'; }

  /* ───── 화면 채우기 ───── */
  function getPath(o, path) { return path.split('.').reduce(function (a, k) { return a == null ? a : a[k]; }, o); }
  function setPath(o, path, v) {
    var ks = path.split('.'), last = ks.pop();
    var t = ks.reduce(function (a, k) { if (a[k] == null || typeof a[k] !== 'object') a[k] = {}; return a[k]; }, o);
    t[last] = v;
  }
  function fieldVal(inp) { return inp.type === 'checkbox' ? inp.checked : inp.value; }
  var PH = {
    title: { goods: '예: 사무실 복합기 임대', build: '예: 101동 1203호 거실·주방 인테리어', svc: '예: 홈페이지 유지보수 용역', en: '예: LED Lighting Products' },
    due: { goods: '예: 발주 후 7일 이내', build: '예: 2027년 1월 4일 ~ 1월 22일', svc: '예: 2027년 1월 ~ 12월 (12개월)', en: '예: Within 30 days after order' },
    pay: { goods: '예: 납품 후 30일 이내 현금', build: '예: 계약 30% · 중도 40% · 완료 30%', svc: '예: 매월 말 세금계산서 발행 후 다음 달 10일', en: '예: T/T 30% in advance, balance before shipment' }
  };
  /* 양식에 맞는 칸만 보이기: data-show="quote mode-build lay-month lang-en tpl-q-basic …" 중 하나라도 맞으면 보여요 */
  function applyShow() {
    var t = tplOf(doc), mode = t.mode || 'goods', on = {};
    [doc.kind, 'mode-' + mode, 'lay-' + t.lay, 'lang-' + (t.lang || 'ko'), 'tpl-' + t.id].forEach(function (f) { on[f] = true; });
    $$('[data-show]').forEach(function (n) {
      n.hidden = !n.getAttribute('data-show').split(/\s+/).some(function (f) { return on[f]; });
    });
    var q = $('[data-qt]');
    q.classList.toggle('is-stmt', doc.kind === 'stmt');
    ['goods', 'svc', 'build'].forEach(function (m) { q.classList.toggle('m-' + m, m === mode); });
    $$('[data-kind]').forEach(function (b) {
      var sel = b.getAttribute('data-kind') === doc.kind;
      b.classList.toggle('on', sel); b.setAttribute('aria-selected', sel ? 'true' : 'false');
    });
    $$('[data-tpl]').forEach(function (b) {
      var sel = b.getAttribute('data-tpl') === t.id;
      b.classList.toggle('on', sel); b.setAttribute('aria-checked', sel ? 'true' : 'false');
    });
    var pk = t.lang === 'en' ? 'en' : mode;
    Object.keys(PH).forEach(function (k) { var i = $('[data-f="' + k + '"]'); if (i) i.placeholder = PH[k][pk]; });
    layoutRows();
  }
  function fill() {
    applyShow();
    $$('[data-f]').forEach(function (inp) {
      var v = getPath(doc, inp.getAttribute('data-f'));
      if (inp.type === 'checkbox') inp.checked = v !== false;
      else inp.value = v == null ? '' : v;
    });
    $$('[data-m]').forEach(function (inp) { inp.value = db.me[inp.getAttribute('data-m')] || ''; });
    renderRows(); totals(); meSummary(); stampView(); lists();
  }

  /* 품목 줄 */
  var rowsBox = $('[data-rows]'), itemsBox = $('[data-items]');
  var NUMK = { qty: 1, qty2: 1, price: 1, mat: 1, lab: 1, exp: 1 };
  function layoutRows() {
    var wd = $('[data-qt]').clientWidth, need = doc.kind === 'stmt' ? WIDE.stmt : WIDE[modeOf(doc)];
    if (itemsBox.classList.contains('is-table') !== wd >= need) itemsBox.classList.toggle('is-table', wd >= need);
  }
  function rowHtml(it, i) {
    var mode = modeOf(doc), r = T.h('div', { class: 'qt-row', 'data-i': i });
    function f(k, cap, ph, extra) {
      var a = { class: 'tin', 'data-k': k, placeholder: ph || cap, autocomplete: 'off', 'aria-label': cap };
      if (NUMK[k]) a.inputmode = k === 'qty' || k === 'qty2' || isEn(doc) ? 'decimal' : 'numeric';
      Object.assign(a, extra || {});
      var x = T.h('input', a); x.value = it[k] == null ? '' : it[k];
      return T.h('label', { class: 'qt-f qt-c-' + k + (NUMK[k] ? ' qt-num' : '') }, [T.h('span', { class: 'qt-cap', text: cap }), x]);
    }
    r.appendChild(T.h('span', { class: 'qt-no', text: String(i + 1) }));
    if (doc.kind === 'stmt') r.appendChild(f('date', '월/일', '예: 12/11'));
    if (mode === 'svc') {
      r.appendChild(f('name', '구분', '예: 유지보수', { list: 'qt-products' }));
      r.appendChild(f('spec', '내용', '하는 일'));
      r.appendChild(f('qty', '인원', '인원'));
      r.appendChild(f('qty2', '기간', '기간'));
      r.appendChild(f('unit2', '기간 단위', '개월'));
      r.appendChild(f('price', '단가', '1인 단가'));
    } else if (mode === 'build') {
      r.appendChild(f('name', '품명', '예: 강마루 시공', { list: 'qt-products' }));
      r.appendChild(f('spec', '규격', '규격'));
      r.appendChild(f('unit', '단위', '단위'));
      r.appendChild(f('qty', '수량', '수량'));
      r.appendChild(f('mat', '재료비 단가', '재료비'));
      r.appendChild(f('lab', '노무비 단가', '노무비'));
      r.appendChild(f('exp', '경비 단가', '경비'));
    } else {
      r.appendChild(f('name', '품목', '품목 이름', { list: 'qt-products' }));
      r.appendChild(f('spec', '규격', '규격'));
      r.appendChild(f('unit', '단위', '단위'));
      r.appendChild(f('qty', '수량', '수량'));
      r.appendChild(f('price', '단가', '단가'));
    }
    r.appendChild(T.h('span', { class: 'qt-c-amt' }, [T.h('b', { 'data-amt': '' }), T.h('small', { 'data-tax': '' })]));
    r.appendChild(f('note', '비고', '비고'));
    r.appendChild(T.h('span', { class: 'qt-c-ctl tl-ctl' }, [
      T.h('button', { type: 'button', class: 'tl-btn', 'data-act': 'star', title: '품목 목록에 저장', 'aria-label': '품목 목록에 저장', text: '☆' }),
      T.h('button', { type: 'button', class: 'tl-btn', 'data-act': 'up', title: '위로', 'aria-label': '위로', text: '↑', disabled: i === 0 }),
      T.h('button', { type: 'button', class: 'tl-btn', 'data-act': 'down', title: '아래로', 'aria-label': '아래로', text: '↓', disabled: i === doc.items.length - 1 }),
      T.h('button', { type: 'button', class: 'tl-btn tl-del', 'data-act': 'del', title: '빼기', 'aria-label': '빼기', text: '✕' })
    ]));
    return r;
  }
  function renderRows() {
    rowsBox.innerHTML = '';
    doc.items.forEach(function (it, i) { rowsBox.appendChild(rowHtml(it, i)); });
    rowAmounts();
  }
  function rowAmounts() {
    var c = calc(doc);
    $$('.qt-row', rowsBox).forEach(function (r, i) {
      var l = c.lines[i];
      $('[data-amt]', r).textContent = l && l.on ? (l.bad ? '숫자 확인' : money(l.supply, doc)) : '';
      $('[data-tax]', r).textContent = l && l.on && !l.bad && c.mode !== 'build' ? (doc.vat === 'none' ? '면세' : '세액 ' + money(l.tax, doc)) : '';
      r.classList.toggle('is-bad', !!(l && l.bad));
      $('[data-act=star]', r).textContent = findProduct(doc.items[i].name) ? '★' : '☆';
    });
    return c;
  }
  function totals() {
    var c = rowAmounts(), d = doc;
    $('[data-t=supply]').textContent = money(c.supply, d);
    $('[data-t=tax]').textContent = d.vat === 'none' ? '0 (면세)' : money(c.tax, d);
    $('[data-t=total]').textContent = money(c.total, d);
    $('[data-t=kor]').textContent = isEn(d) ? enSay(c.total, d) + ' (' + curOf(d).sym + money(c.total, d) + ')' : korTotal(c.total) + ' (₩' + T.won(c.total) + ')';
    if (c.mode === 'build') {
      $('[data-t=direct]').textContent = T.won(c.direct);
      $('[data-t=extra]').textContent = T.won(c.ga + c.pr);
      $('[data-t=cut]').textContent = c.cutAmt ? '-' + T.won(c.cutAmt) : '0';
    }
    if (tplOf(d).lay === 'month') {
      var b = balance(d, c);
      $('[data-t=bal]').textContent = '잔액 ' + T.won(b.bal) + '원 = 전월 미수 ' + T.won(b.prev) + ' + 이번 달 ' + T.won(c.total) + ' − 입금 ' + T.won(b.paid);
    }
    return c;
  }

  rowsBox.addEventListener('input', function (e) {
    var t = e.target, r = t.closest('.qt-row');
    if (!r || !t.hasAttribute('data-k')) return;
    doc.items[+r.getAttribute('data-i')][t.getAttribute('data-k')] = t.value;
    totals(); persist();
  });
  rowsBox.addEventListener('change', function (e) {
    var t = e.target, r = t.closest('.qt-row');
    if (!r || !t.hasAttribute('data-k')) return;
    var i = +r.getAttribute('data-i'), k = t.getAttribute('data-k'), it = doc.items[i];
    if (k === 'name') {                       /* 저장한 품목 이름을 고르면 규격·단위·단가를 채워요 */
      var p = findProduct(t.value);
      if (p) { applyProduct(it, p, false); renderRows(); totals(); persist(); }
    }
    if (NUMK[k]) {                            /* 쉼표를 넣어 보기 좋게 */
      var n = T.parseNum(t.value);
      if (t.value.trim() !== '' && !isNaN(n)) {
        t.value = k === 'qty' || k === 'qty2' ? fmtQty(n) : n.toLocaleString('ko-KR', { maximumFractionDigits: isEn(doc) ? 4 : 2 });
        it[k] = t.value; persist();
      }
    }
  });
  rowsBox.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'), r = e.target.closest('.qt-row');
    if (!b || !r) return;
    var i = +r.getAttribute('data-i'), act = b.getAttribute('data-act'), it = doc.items[i];
    if (act === 'del') {
      doc.items.splice(i, 1);
      if (!doc.items.length) doc.items.push(blankItem());
    } else if (act === 'up' && i > 0) {
      doc.items.splice(i - 1, 0, doc.items.splice(i, 1)[0]);
    } else if (act === 'down' && i < doc.items.length - 1) {
      doc.items.splice(i + 1, 0, doc.items.splice(i, 1)[0]);
    } else if (act === 'star') {
      var name = raw(it.name);
      if (!name) { T.msg(el, '품목 이름을 먼저 적어 주세요.', 'error'); return; }
      var p = findProduct(name), rec = { name: name };
      ['spec', 'unit', 'note'].forEach(function (k) { rec[k] = it[k] || ''; });
      var mode = modeOf(doc);
      if (mode === 'build') ['mat', 'lab', 'exp'].forEach(function (k) { rec[k] = it[k] || ''; });
      else rec.price = it.price || '';
      if (mode === 'svc') rec.unit2 = it.unit2 || '';
      if (p) Object.assign(p, rec); else db.products.push(rec);
      persist(true); lists();
      T.msg(el, '"' + name + '" 품목을 저장했어요.', 'ok');
    }
    renderRows(); totals(); persist();
  });
  $('[data-add]').addEventListener('click', function () {
    doc.items.push(blankItem()); renderRows(); persist();
    var last = $$('.qt-row', rowsBox).pop();
    if (last) $('[data-k=name]', last).focus();
  });

  /* 일반 칸 */
  var CALCF = /^(vat|round|rate1|rate2|cut|cur|prev|paid)$/;
  el.addEventListener('input', function (e) {
    var t = e.target;
    if (t.hasAttribute('data-f')) {
      setPath(doc, t.getAttribute('data-f'), fieldVal(t));
      if (CALCF.test(t.getAttribute('data-f'))) totals();
      persist();
    } else if (t.hasAttribute('data-m')) {
      db.me[t.getAttribute('data-m')] = t.value;
      meSummary(); persist();
    }
  });
  el.addEventListener('change', function (e) {
    var t = e.target;
    if (t.hasAttribute('data-f')) {
      var f = t.getAttribute('data-f');
      setPath(doc, f, fieldVal(t));
      if (f === 'cur') { renderRows(); totals(); }
      else if (CALCF.test(f)) totals();
      if ((f === 'prev' || f === 'paid') && has(t.value) && !isNaN(T.parseNum(t.value))) { t.value = fmtNum(T.parseNum(t.value)); doc[f] = t.value; }
      if (f === 'date' && isAutoNo()) { doc.no = nextNo(doc.kind, doc.date); $('[data-f=no]').value = doc.no; }
      if (f === 'client.bizno') { t.value = fmtBiz(t.value); doc.client.bizno = t.value; }
      persist();
    } else if (t.getAttribute('data-m') === 'bizno') {
      t.value = fmtBiz(t.value); db.me.bizno = t.value; persist();
    }
  });
  function isAutoNo() { return /^[QT]-\d{8}-\d+$/.test(doc.no || '') && !db.docs.some(function (d) { return d.no === doc.no && d.kind === doc.kind; }); }

  /* ───── 양식 고르기 ───── */
  /* 품목 칸이 다른 양식으로 바꾸면, 비어 있는 단가 칸에만 옮겨 적어요(원래 칸은 그대로) */
  function carry(from, to) {
    if (from === to) return 0;
    var n = 0;
    doc.items.forEach(function (it) {
      if (to === 'build' && !has(it.mat) && !has(it.lab) && !has(it.exp) && has(it.price)) { it.mat = it.price; n++; }
      else if (from === 'build' && !has(it.price) && (has(it.mat) || has(it.lab) || has(it.exp))) {
        var s = ['mat', 'lab', 'exp'].reduce(function (a, k) { var v = T.parseNum(raw(it[k])); return a + (isNaN(v) ? 0 : v); }, 0);
        it.price = fmtNum(s); n++;
      }
    });
    return n;
  }
  function setTpl(id) {
    var t = TPL[id];
    if (!t) return;
    var from = modeOf(doc), was = tplOf(doc).id;
    if (t.kind !== doc.kind) {
      var auto = isAutoNo();
      doc.kind = t.kind;
      if (auto) doc.no = nextNo(t.kind, doc.date);
    }
    doc.tpl = id;
    db.tpl[t.kind] = id;
    if (t.lang === 'en' && raw(doc.valid) === VALID_KO) doc.valid = VALID_EN;
    if (t.lang !== 'en' && raw(doc.valid) === VALID_EN) doc.valid = VALID_KO;
    var moved = carry(from, t.mode || 'goods');
    fill(); persist(); hidePreview();
    if (moved) T.msg(el, '"' + t.name + '" 양식은 단가 칸이 달라서 금액을 옮겨 적었어요. 품목 금액을 한 번 확인해 주세요.', 'ok');
    else if (was !== id) T.msg(el, '"' + t.name + '" 양식으로 바꿨어요.', 'ok');
  }
  $$('[data-tpl]').forEach(function (b) { b.addEventListener('click', function () { setTpl(b.getAttribute('data-tpl')); }); });
  $$('[data-kind]').forEach(function (b) {
    b.addEventListener('click', function () {
      var k = b.getAttribute('data-kind');
      if (k !== doc.kind) setTpl(defTpl(k));
    });
  });

  /* 예시 내용 (양식 그림도 이 내용으로 찍었어요) */
  function items(rows, keys) {
    return rows.map(function (r) { var it = blankItem(); keys.forEach(function (k, i) { if (r[i] != null) it[k] = r[i]; }); return it; });
  }
  function sampleDoc(t) {
    var d = blank(t.kind, t.id), mode = t.mode || 'goods';
    var G = ['name', 'spec', 'unit', 'qty', 'price', 'note'];
    d.client = { name: '(주)한빛상사', honor: '귀중', person: '구매팀 김민수 과장', bizno: '987-65-43210', ceo: '이한빛', addr: '서울특별시 중구 세종대로 110', type: '도소매', item: '사무용품', tel: '02-123-4567', email: 'buy@hanbit.example.com' };
    var office = [
      ['A4 복사용지', '80g 500매×5권', '박스', '10', '28,000'],
      ['레이저 토너 (검정)', 'TN-2480 호환', '개', '4', '45,000'],
      ['사무용 메쉬 의자', '팔걸이 포함', '개', '3', '129,000', '조립 포함'],
      ['문서 세단기', 'A4 · 10매', '대', '1', '238,000'],
      ['배송·설치비', '', '식', '1', '50,000']
    ];
    if (t.lang === 'en') {
      d.client = { name: 'ABC Trading Co., Ltd.', honor: '', person: 'Mr. John Smith, Purchasing Manager', addr: '1200 Market Street, San Francisco, CA 94102, USA', tel: '+1-415-555-0100', email: 'john@abc.example.com' };
      d.title = 'LED Lighting Products'; d.cur = 'USD'; d.vat = 'none';
      d.due = 'Within 30 days after receipt of order'; d.pay = 'T/T 30% in advance, balance before shipment';
      d.notes = 'Price basis: FOB Busan, Korea.\nWarranty: 2 years from the date of shipment.';
      d.items = items([
        ['LED Panel Light', '600x600mm, 40W, 4000K', 'PCS', '200', '18.50'],
        ['LED Downlight', '6 inch, 15W', 'PCS', '300', '6.80'],
        ['LED Driver', 'Constant current 40W', 'PCS', '200', '4.20'],
        ['Export Packing', 'Carton with pallet', 'LOT', '1', '150.00']
      ], G);
    } else if (mode === 'build') {
      d.client = { name: '김하늘', honor: '귀하', person: '', addr: '서울특별시 마포구 월드컵북로 400', tel: '010-1234-5678' };
      d.title = '101동 1203호 거실·주방 인테리어'; d.site = '서울특별시 마포구 월드컵북로 400, 101동 1203호';
      d.due = '2027년 1월 4일 ~ 1월 22일 (3주)'; d.pay = '계약 30% · 중도 40% · 완료 30%';
      d.rate1 = '5'; d.rate2 = '10'; d.cut = '10000';
      d.notes = '가구·가전 이동은 집주인께서 해 주세요.\n추가 공사는 따로 견적해 드려요.';
      d.items = items([
        ['기존 바닥재 철거', '거실·주방', 'm²', '42', '', '9,000', '2,000'],
        ['강마루 시공', '7.5T 오크', 'm²', '42', '38,000', '14,000', ''],
        ['벽지 시공', '실크 · 친환경', '롤', '28', '24,000', '11,000', ''],
        ['주방 상부장 교체', 'PET 무광 2,400mm', '식', '1', '1,850,000', '450,000', ''],
        ['조명 교체', 'LED 방등·매입등', '개', '14', '38,000', '18,000', ''],
        ['폐기물 처리', '1톤 차량', '대', '1', '', '', '380,000']
      ], ['name', 'spec', 'unit', 'qty', 'mat', 'lab', 'exp']);
    } else if (mode === 'svc') {
      d.title = '홈페이지 유지보수 용역'; d.due = '2027년 1월 1일 ~ 12월 31일 (12개월)'; d.pay = '매월 말 세금계산서 발행 후 다음 달 10일 지급';
      d.notes = '긴급 장애는 24시간 안에 처리해요.\n새 기능 개발은 따로 견적해 드려요.';
      d.items = items([
        ['유지보수', '콘텐츠 수정·게시판 관리', '1', '12', '개월', '800,000'],
        ['서버 관리', '백업·보안 점검', '1', '12', '개월', '300,000'],
        ['기획·디자인', '시즌 이벤트 페이지', '2', '10', '일', '250,000']
      ], ['name', 'spec', 'qty', 'qty2', 'unit2', 'price']);
    } else if (t.lay === 'month') {
      d.period = '2026년 12월 1일 ~ 12월 31일'; d.prev = '350,000'; d.paid = '350,000';
      d.items = items([
        ['12/01', 'A4 복사용지', '80g 500매×5권', '박스', '5', '28,000'],
        ['12/03', '레이저 토너 (검정)', 'TN-2480 호환', '개', '2', '45,000'],
        ['12/05', '볼펜 (0.5mm 검정)', '12자루', '다스', '3', '6,000'],
        ['12/08', 'A4 복사용지', '80g 500매×5권', '박스', '5', '28,000'],
        ['12/10', '클리어 파일', '20매', '개', '10', '2,500'],
        ['12/15', '점착 메모지', '76×76mm', '패드', '20', '1,200'],
        ['12/17', 'A4 복사용지', '80g 500매×5권', '박스', '5', '28,000'],
        ['12/22', '레이저 토너 (컬러)', 'TN-2480 호환', '개', '1', '68,000'],
        ['12/26', '생수', '2L×6', '묶음', '10', '4,800'],
        ['12/29', 'A4 복사용지', '80g 500매×5권', '박스', '5', '28,000']
      ], ['date', 'name', 'spec', 'unit', 'qty', 'price']);
    } else if (t.lay === 'mini') {
      d.client = { name: '카페 오늘', honor: '귀하', bizno: '', addr: '', tel: '' };
      d.vat = 'incl'; d.recv = 'recv';
      d.items = items([
        ['12/11', '원두 (하우스 블렌드)', '1kg', '봉', '3', '32,000'],
        ['12/11', '종이컵 (8온스)', '1,000개', '박스', '2', '35,000'],
        ['12/11', '컵 홀더', '500개', '박스', '1', '18,000']
      ], ['date', 'name', 'spec', 'unit', 'qty', 'price']);
    } else if (t.kind === 'stmt') {
      d.notes = '받으신 물건을 확인해 주세요.';
      d.items = items(office.map(function (r, i) { return [['12/02', '12/02', '12/05', '12/09', '12/09'][i]].concat(r); }), ['date'].concat(G));
    } else {
      d.title = '사무용품 납품'; d.due = '발주 후 5일 이내'; d.pay = '납품 후 30일 이내 현금';
      d.notes = '재고 사정에 따라 납기가 바뀔 수 있어요.';
      d.items = items(office, G);
    }
    return d;
  }
  $('[data-sample]').addEventListener('click', function () {
    var c = calc(doc);
    if ((has(doc.client.name) || c.lines.some(function (l) { return l.on; })) && !confirm('지금 적은 내용을 예시로 바꿀까요? 보관함에 저장하지 않은 내용은 사라져요.')) return;
    var keep = { stamp: doc.stamp, blank: doc.blank };
    doc = Object.assign(sampleDoc(tplOf(doc)), keep);
    fill(); persist(); hidePreview();
    T.msg(el, '예시로 채웠어요. "미리보기"를 누르면 모양을 볼 수 있어요.', 'ok');
  });

  /* ───── 우리 회사·도장 ───── */
  function meSummary() {
    var m = db.me;
    $('[data-me-sum]').textContent = m.name ? m.name + (m.stamp ? ' · 도장 있음' : '') : '아직 적지 않았어요';
  }
  function stampView() {
    var v = $('[data-stamp-view]');
    v.innerHTML = '';
    if (db.me.stamp) v.appendChild(T.h('img', { src: db.me.stamp, alt: '도장' }));
    else v.appendChild(T.h('span', { text: '도장 없음' }));
  }
  $('[data-stamp-file]').addEventListener('change', function () {
    var f = this.files && this.files[0];
    this.value = '';
    if (!f) return;
    T.msg(el, '도장 그림을 다듬고 있어요…', 'busy');
    T.image(el, f).then(function (im) {
      var s = Math.min(1, 360 / Math.max(im.width, im.height));
      var c = T.canvas(im.width * s, im.height * s), x = c.getContext('2d');
      x.drawImage(im.src, 0, 0, c.width, c.height); im.done();
      var data = x.getImageData(0, 0, c.width, c.height), p = data.data, W = c.width, H = c.height;
      /* 바탕색 = 테두리 픽셀의 평균. 바탕색과 가까운 곳을 투명하게. */
      var br = 0, bg = 0, bb = 0, n = 0;
      function add(ix) { br += p[ix]; bg += p[ix + 1]; bb += p[ix + 2]; n++; }
      for (var xx = 0; xx < W; xx++) { add(xx * 4); add(((H - 1) * W + xx) * 4); }
      for (var yy = 0; yy < H; yy++) { add(yy * W * 4); add((yy * W + W - 1) * 4); }
      br /= n; bg /= n; bb /= n;
      for (var i = 0; i < p.length; i += 4) {
        var dd = Math.abs(p[i] - br) + Math.abs(p[i + 1] - bg) + Math.abs(p[i + 2] - bb);
        if (dd < 70) p[i + 3] = 0;
        else if (dd < 150) p[i + 3] = Math.round(p[i + 3] * (dd - 70) / 80);
      }
      x.putImageData(data, 0, 0);
      db.me.stamp = c.toDataURL('image/png');
      persist(true); stampView(); meSummary();
      T.msg(el, '도장을 넣었어요. 흰 바탕을 지웠어요.', 'ok');
    }).catch(function (e) { T.msg(el, e.message || '도장 그림을 열지 못했어요.', 'error'); });
  });
  $('[data-stamp-del]').addEventListener('click', function () {
    delete db.me.stamp; persist(true); stampView(); meSummary();
  });

  /* ───── 거래처·품목 ───── */
  function norm(s) { return String(s || '').replace(/\s+/g, '').toLowerCase(); }
  function findProduct(name) { var k = norm(name); return k ? db.products.filter(function (p) { return norm(p.name) === k; })[0] : null; }
  function findClient(name) { var k = norm(name); return k ? db.clients.filter(function (p) { return norm(p.name) === k; })[0] : null; }
  function lists() {
    var pc = $('[data-pick-client]'), pp = $('[data-pick-product]'), dl = T.$('#qt-products');
    pc.innerHTML = ''; pp.innerHTML = '';
    pc.appendChild(T.h('option', { value: '', text: db.clients.length ? '저장한 거래처 고르기 (' + db.clients.length + ')' : '저장한 거래처 없음' }));
    pp.appendChild(T.h('option', { value: '', text: db.products.length ? '저장한 품목 넣기 (' + db.products.length + ')' : '저장한 품목 없음' }));
    db.clients.forEach(function (c, i) { pc.appendChild(T.h('option', { value: String(i), text: c.name + (c.bizno ? ' · ' + c.bizno : '') })); });
    db.products.forEach(function (p, i) { pp.appendChild(T.h('option', { value: String(i), text: p.name + (p.spec ? ' · ' + p.spec : '') + (p.price ? ' · ' + p.price + '원' : '') })); });
    if (dl) { dl.innerHTML = ''; db.products.forEach(function (p) { dl.appendChild(T.h('option', { value: p.name })); }); }
    $('[data-lists-sum]').textContent = '거래처 ' + db.clients.length + ' · 품목 ' + db.products.length;
    var cb = $('[data-clients]'), pb = $('[data-products]');
    cb.innerHTML = ''; pb.innerHTML = '';
    db.clients.forEach(function (c, i) {
      cb.appendChild(listRow(c.name, [c.bizno, c.ceo, c.tel].filter(Boolean).join(' · '), [
        ['불러오기', function () { useClient(c); }],
        ['삭제', function () { db.clients.splice(i, 1); persist(true); lists(); }]
      ]));
    });
    db.products.forEach(function (p, i) {
      var cost = [p.mat, p.lab, p.exp].some(has) ? '재 ' + (p.mat || 0) + ' · 노 ' + (p.lab || 0) + ' · 경 ' + (p.exp || 0) : '';
      pb.appendChild(listRow(p.name, [p.spec, p.unit, p.price ? p.price + '원' : '', cost].filter(Boolean).join(' · '), [
        ['넣기', function () { addProduct(p); }],
        ['삭제', function () { db.products.splice(i, 1); persist(true); lists(); totals(); }]
      ]));
    });
    docsList();
  }
  function listRow(name, meta, acts) {
    return T.h('div', { class: 'to-row' }, [
      T.h('span', { class: 'to-name', text: name || '(이름 없음)', title: name }),
      T.h('span', { class: 'to-meta', text: meta || '' })
    ].concat(acts.map(function (a) { return T.h('button', { type: 'button', class: 'btn line sm', text: a[0], onclick: a[1] }); })));
  }
  function useClient(c) {
    CL_KEYS.forEach(function (k) { doc.client[k] = c[k] == null ? (k === 'honor' ? '귀중' : '') : c[k]; });
    fill(); persist();
    T.msg(el, '"' + c.name + '" 거래처를 불러왔어요.', 'ok');
  }
  /* 저장한 품목을 줄에 채우기. 공사 양식이면 재료비·노무비·경비, 아니면 단가 (없으면 서로 바꿔 채워요) */
  function applyProduct(it, p, all) {
    function put(k, v) { if ((all || !has(it[k])) && has(v)) it[k] = String(v); }
    put('name', p.name); put('spec', p.spec); put('unit', p.unit); put('note', p.note); put('unit2', p.unit2);
    var mode = modeOf(doc), costs = [p.mat, p.lab, p.exp].some(has);
    if (mode === 'build') {
      if (costs) { put('mat', p.mat); put('lab', p.lab); put('exp', p.exp); } else put('mat', p.price);
    } else if (has(p.price)) put('price', p.price);
    else if (costs) put('price', fmtNum([p.mat, p.lab, p.exp].reduce(function (a, v) { var n = T.parseNum(raw(v)); return a + (isNaN(n) ? 0 : n); }, 0)));
  }
  function addProduct(p) {
    var it = blankItem();
    applyProduct(it, p, true);
    var empty = doc.items.filter(function (x) { return !has(x.name) && !has(x.price) && !has(x.qty) && !has(x.mat) && !has(x.lab) && !has(x.exp); })[0];
    if (empty) doc.items[doc.items.indexOf(empty)] = it; else doc.items.push(it);
    renderRows(); totals(); persist();
  }
  $('[data-pick-client]').addEventListener('change', function () {
    var c = db.clients[+this.value];
    this.value = '';
    if (c) useClient(c);
  });
  $('[data-pick-product]').addEventListener('change', function () {
    var p = db.products[+this.value];
    this.value = '';
    if (p) addProduct(p);
  });
  $('[data-save-client]').addEventListener('click', function () {
    var c = doc.client, name = raw(c.name);
    if (!name) { T.msg(el, '받는 곳 상호를 먼저 적어 주세요.', 'error'); return; }
    var old = findClient(name), rec = {};
    CL_KEYS.forEach(function (k) { rec[k] = c[k] || ''; });
    if (old) Object.assign(old, rec); else db.clients.push(rec);
    persist(true); lists();
    T.msg(el, '"' + name + '" 거래처를 저장했어요.', 'ok');
  });

  /* 엑셀로 내보내기·불러오기 */
  var CL_COLS = [['name', '상호'], ['ceo', '대표자'], ['bizno', '사업자등록번호'], ['addr', '주소'], ['type', '업태'], ['item', '종목'], ['tel', '전화'], ['email', '이메일'], ['person', '담당자'], ['honor', '호칭']];
  var PR_COLS = [['name', '품목'], ['spec', '규격'], ['unit', '단위'], ['price', '단가'], ['mat', '재료비'], ['lab', '노무비'], ['exp', '경비'], ['note', '비고']];
  var MONEYK = { price: 1, mat: 1, lab: 1, exp: 1 };
  var CL_ALIAS = { name: /^(상호|거래처|거래처명|업체|업체명|회사|회사명|상호명|이름)$/, ceo: /^(대표|대표자|대표자명|성명)$/, bizno: /(사업자|등록번호)/, addr: /주소/, type: /^업태$/, item: /^종목$/, tel: /(전화|연락처|휴대폰)/, email: /(이메일|메일|e-?mail)/i, person: /담당/, honor: /호칭/ };
  var PR_ALIAS = { name: /^(품목|품명|품목명|상품|상품명|제품|제품명|이름)$/, spec: /(규격|사양)/, unit: /^단위$/, price: /^(단가|가격|판매가|판매단가|금액)$/, mat: /재료/, lab: /(노무|인건)/, exp: /경비/, note: /(비고|메모)/ };
  function sheetOut(cols, rows, name) {
    return T.exceljs(el).then(function (X) {
      var wb = new X.Workbook(), ws = wb.addWorksheet(name);
      ws.columns = cols.map(function (c) { return { header: c[1], key: c[0], width: c[0] === 'addr' ? 40 : c[0] === 'name' ? 24 : 16 }; });
      rows.forEach(function (r) {
        var o = {};
        cols.forEach(function (c) {
          var v = r[c[0]];
          o[c[0]] = MONEYK[c[0]] && has(v) && !isNaN(T.parseNum(v)) ? T.parseNum(v) : (v || '');
        });
        ws.addRow(o);
      });
      ws.getRow(1).font = { bold: true };
      ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F2EF' } };
      if (name === '품목') ['price', 'mat', 'lab', 'exp'].forEach(function (k) { ws.getColumn(k).numFmt = '#,##0'; });
      return wb.xlsx.writeBuffer();
    }).then(function (buf) {
      T.save(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), name + ' 목록.xlsx');
    });
  }
  function sheetIn(file, alias, keyName) {
    return Promise.all([T.sheetjs(el), T.readBytes(file)]).then(function (r) {
      var X = r[0], wb = readBook(X, r[1], file.name);
      var ws = wb.Sheets[wb.SheetNames[0]];
      var aoa = X.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' });
      var hi = -1, map = {};
      for (var i = 0; i < Math.min(aoa.length, 10) && hi < 0; i++) {
        var m = {};
        aoa[i].forEach(function (h, j) {
          var s = String(h).replace(/\s+/g, '');
          Object.keys(alias).forEach(function (k) { if (m[k] == null && alias[k].test(s)) m[k] = j; });
        });
        if (m[keyName] != null) { hi = i; map = m; }
      }
      if (hi < 0) throw new Error('첫 줄에서 "' + (alias === PR_ALIAS ? '품목' : '상호') + '" 칸을 찾지 못했어요. "엑셀로 내려받기"로 받은 모양에 맞춰 주세요.');
      var out = [];
      aoa.slice(hi + 1).forEach(function (row) {
        var o = {}, any = false;
        Object.keys(map).forEach(function (k) { o[k] = raw(row[map[k]]); if (o[k]) any = true; });
        if (any && o[keyName]) out.push(o);
      });
      return out;
    });
  }
  function readBook(X, buf, name) {
    var u = new Uint8Array(buf);
    if (/\.csv$/i.test(name) || /\.txt$/i.test(name)) {
      var text;
      try { text = new TextDecoder('utf-8', { fatal: true }).decode(u); }
      catch (e) { text = new TextDecoder('euc-kr').decode(u); }
      return X.read(text.replace(/^﻿/, ''), { type: 'string' });
    }
    return X.read(u, { type: 'array' });
  }
  $('[data-clients-out]').addEventListener('click', function () {
    sheetOut(CL_COLS, db.clients.length ? db.clients : [{ name: '(주)한빛상사', ceo: '김한빛', bizno: '123-45-67890', addr: '서울특별시 중구 세종대로 110', type: '도소매', item: '사무용품', tel: '02-123-4567', email: 'buy@example.com', person: '구매팀 김민수 과장', honor: '귀중' }], '거래처')
      .catch(function () { T.msg(el, '엑셀을 만들지 못했어요. 잠시 뒤 다시 해 주세요.', 'error'); });
  });
  $('[data-products-out]').addEventListener('click', function () {
    sheetOut(PR_COLS, db.products.length ? db.products : [{ name: 'A4 복사용지', spec: '80g 500매', unit: '박스', price: '28000', note: '' }, { name: '강마루 시공', spec: '7.5T', unit: 'm²', mat: '38000', lab: '14000', exp: '' }], '품목')
      .catch(function () { T.msg(el, '엑셀을 만들지 못했어요. 잠시 뒤 다시 해 주세요.', 'error'); });
  });
  function importInto(input, alias, list, label) {
    input.addEventListener('change', function () {
      var f = input.files && input.files[0];
      input.value = '';
      if (!f) return;
      sheetIn(f, alias, 'name').then(function (rows) {
        var add = 0, upd = 0;
        rows.forEach(function (r) {
          var k = norm(r.name), old = list.filter(function (x) { return norm(x.name) === k; })[0];
          if (r.bizno) r.bizno = fmtBiz(r.bizno);
          if (old) { Object.assign(old, r); upd++; } else { list.push(r); add++; }
        });
        persist(true); lists(); totals();
        T.msg(el, label + ' ' + add + '개를 새로 넣고 ' + upd + '개를 고쳤어요.', 'ok');
      }).catch(function (e) { T.msg(el, e.message || '엑셀을 읽지 못했어요.', 'error'); });
    });
  }
  importInto($('[data-clients-in]'), CL_ALIAS, db.clients, '거래처');
  importInto($('[data-products-in]'), PR_ALIAS, db.products, '품목');

  /* 백업 */
  $('[data-backup]').addEventListener('click', function () {
    var data = { app: 'officeGuide.quote', v: 1, savedAt: new Date().toISOString(), me: db.me, clients: db.clients, products: db.products, docs: db.docs };
    T.save(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }), '견적서 도구 백업 ' + TODAY + '.json');
  });
  $('[data-restore]').addEventListener('change', function () {
    var f = this.files && this.files[0];
    this.value = '';
    if (!f) return;
    f.text().then(function (s) {
      var d = JSON.parse(s);
      if (!d || d.app !== 'officeGuide.quote') throw new Error('이 파일은 이 도구의 백업 파일이 아니에요.');
      if (!confirm('백업 파일로 우리 회사 정보·거래처·품목·보관함을 바꿀까요? 지금 이 기기에 있는 목록은 백업 파일 내용으로 덮어써요.')) return;
      db.me = d.me || {}; db.clients = d.clients || []; db.products = d.products || []; db.docs = d.docs || [];
      persist(true); fill();
      T.msg(el, '백업 파일을 불러왔어요.', 'ok');
    }).catch(function (e) { T.msg(el, e && e.message && /백업/.test(e.message) ? e.message : '백업 파일을 읽지 못했어요.', 'error'); });
  });

  /* ───── 보관함 ───── */
  function docsList() {
    var box = $('[data-docs]');
    box.innerHTML = '';
    $('[data-docs-sum]').textContent = db.docs.length + '건';
    db.docs.slice().sort(function (a, b) { return (b.date || '').localeCompare(a.date || '') || (b.no || '').localeCompare(a.no || ''); }).forEach(function (d) {
      var c = calc(d), t = tplOf(d);
      box.appendChild(listRow(KIND[d.kind] + ' ' + d.no, [dateDot(d.date), d.client && d.client.name, amountText(d, c), t.name].filter(Boolean).join(' · '), [
        ['열기', function () { doc = fixDoc(clone(d)); fill(); persist(); hidePreview(); T.msg(el, d.no + ' 문서를 열었어요.', 'ok'); el.scrollIntoView({ behavior: 'smooth' }); }],
        ['복사', function () { doc = fixDoc(clone(d)); doc.date = TODAY; doc.no = nextNo(doc.kind, TODAY); fill(); persist(); hidePreview(); T.msg(el, '복사해서 새 번호(' + doc.no + ')로 만들었어요.', 'ok'); el.scrollIntoView({ behavior: 'smooth' }); }],
        ['삭제', function () { if (!confirm(d.no + ' 문서를 보관함에서 지울까요?')) return; db.docs.splice(db.docs.indexOf(d), 1); persist(true); docsList(); }]
      ]));
    });
  }
  function keepDoc() {
    var old = db.docs.filter(function (d) { return d.no === doc.no && d.kind === doc.kind; })[0];
    var copy = clone(doc); copy.savedAt = new Date().toISOString();
    if (old) db.docs[db.docs.indexOf(old)] = copy; else db.docs.push(copy);
    persist(true); docsList();
    return !!old;
  }
  $('[data-keep]').addEventListener('click', function () {
    if (!check(true)) return;
    var old = keepDoc();
    T.msg(el, old ? '보관함의 ' + doc.no + ' 문서를 고쳐서 저장했어요.' : '보관함에 저장했어요 (' + doc.no + ').', 'ok');
  });
  $('[data-new]').addEventListener('click', function () {
    var c = calc(doc);
    if ((c.total || doc.client.name) && !confirm('지금 문서를 비우고 새로 만들까요? 보관함에 저장하지 않은 내용은 사라져요.')) return;
    var keep = { vat: doc.vat, round: doc.round, stamp: doc.stamp, blank: doc.blank, cur: doc.cur, rate1: doc.rate1, rate2: doc.rate2, cut: doc.cut, recv: doc.recv };
    doc = Object.assign(blank(doc.kind, doc.tpl), keep);
    fill(); persist(); hidePreview();
  });
  /* 견적서 → 거래명세서: 공사·용역 양식은 거래명세서 칸(수량 × 단가)에 맞게 바꿔요. 합계는 그대로예요. */
  function toGoods(d, c) {
    var mode = modeOf(d), out = [];
    d.items.forEach(function (it, i) {
      var l = c.lines[i], n = clone(it);
      if (!l.on) return;
      if (mode === 'build') n.price = fmtNum(l.price);
      if (mode === 'svc') {
        n.spec = [it.spec, fmtQty(l.qtyText) + '명 × ' + fmtQty(l.qty2Text) + (it.unit2 || '')].filter(Boolean).join(' · ');
        n.qty = fmtQty(snap(l.qty * l.qty2)); n.unit = '';
      }
      out.push(n);
    });
    if (mode === 'build') {
      function adj(name, spec, v) { if (v) { var x = blankItem(); x.name = name; x.spec = spec; x.qty = '1'; x.unit = '식'; x.price = fmtNum(v); out.push(x); } }
      adj('일반관리비', '직접공사비 × ' + pct(c.r1), c.ga);
      adj('이윤', '직접공사비 × ' + pct(c.r2), c.pr);
      adj('끝수 정리', '', -c.cutAmt);
    }
    return out.length ? out : [blankItem()];
  }
  $('[data-convert]').addEventListener('click', function () {
    var k = doc.kind === 'quote' ? 'stmt' : 'quote';
    if (isEn(doc) && doc.cur !== 'KRW') { T.msg(el, '외화로 쓴 영문 견적서는 거래명세서로 바꿀 수 없어요. 통화를 원화(KRW)로 바꾸면 돼요.', 'error'); return; }
    var c = calc(doc), d = clone(doc);
    if (k === 'stmt') { d.items = toGoods(doc, c); if (c.mode === 'build' && d.vat === 'incl') d.vat = 'add'; }
    d.kind = k; d.tpl = defTpl(k);
    if (k === 'quote' && (TPL[d.tpl].mode || TPL[d.tpl].lang)) d.tpl = 'q-basic';
    if (d.valid === VALID_EN) d.valid = VALID_KO;
    d.date = TODAY; d.no = nextNo(k, TODAY);
    doc = fixDoc(d);
    fill(); persist(); hidePreview();
    T.msg(el, '같은 내용으로 ' + KIND[k] + '를 만들었어요 (' + doc.no + '). 확인하고 저장해 주세요.', 'ok');
    el.scrollIntoView({ behavior: 'smooth' });
  });
  $('[data-docs-xlsx]').addEventListener('click', function () {
    if (!db.docs.length) { T.msg(el, '보관함에 저장한 문서가 없어요.', 'error'); return; }
    T.exceljs(el).then(function (X) {
      var wb = new X.Workbook(), ws = wb.addWorksheet('문서 목록');
      ws.columns = [
        { header: '종류', key: 'k', width: 11 }, { header: '양식', key: 'f', width: 13 }, { header: '문서번호', key: 'no', width: 16 }, { header: '날짜', key: 'd', width: 12 },
        { header: '거래처', key: 'c', width: 24 }, { header: '건명', key: 't', width: 28 }, { header: '품목 수', key: 'n', width: 8 }, { header: '통화', key: 'u', width: 7 },
        { header: '공급가액', key: 's', width: 14 }, { header: '세액', key: 'x', width: 12 }, { header: '합계', key: 'g', width: 14 }
      ];
      db.docs.slice().sort(function (a, b) { return (a.date || '').localeCompare(b.date || ''); }).forEach(function (d) {
        var c = calc(d);
        ws.addRow({ k: KIND[d.kind], f: tplOf(d).name, no: d.no, d: d.date, c: d.client && d.client.name || '', t: d.title || '', n: c.lines.filter(function (l) { return l.on; }).length, u: isEn(d) ? d.cur : 'KRW', s: c.supply, x: c.tax, g: c.total });
      });
      var last = ws.rowCount;
      ws.addRow({ k: '합계 (원화)', s: { formula: 'SUMIF(H2:H' + last + ',"KRW",I2:I' + last + ')' }, x: { formula: 'SUMIF(H2:H' + last + ',"KRW",J2:J' + last + ')' }, g: { formula: 'SUMIF(H2:H' + last + ',"KRW",K2:K' + last + ')' } }).font = { bold: true };
      ['s', 'x', 'g'].forEach(function (k) { ws.getColumn(k).numFmt = '#,##0.##'; });
      ws.getRow(1).font = { bold: true };
      ws.views = [{ state: 'frozen', ySplit: 1 }];
      return wb.xlsx.writeBuffer();
    }).then(function (buf) {
      T.save(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), '견적·거래 대장 ' + TODAY + '.xlsx');
    }).catch(function () { T.msg(el, '엑셀을 만들지 못했어요.', 'error'); });
  });

  /* ───── 확인 ───── */
  function check(quiet) {
    var c = calc(doc);
    if (!raw(doc.client.name)) { T.msg(el, '받는 곳 상호를 적어 주세요.', 'error'); $('[data-f="client.name"]').focus(); return null; }
    if (!c.lines.some(function (l) { return l.on; })) { T.msg(el, '품목을 하나 이상 적어 주세요.', 'error'); var n = $('[data-k=name]', rowsBox); if (n) n.focus(); return null; }
    if (c.bad) { T.msg(el, '수량이나 단가에 숫자가 아닌 글자가 있어요. 빨간 줄을 확인해 주세요.', 'error'); return null; }
    if (c.badRate) { T.msg(el, '일반관리비·이윤 칸에는 숫자만 적어 주세요 (예: 5).', 'error'); return null; }
    if (!quiet && !raw(db.me.name)) {
      $('[data-me-box]').open = true;
      T.msg(el, '우리 회사 상호를 적어 주세요 ("보내는 곳" 칸).', 'error');
      $('[data-m=name]').focus();
      return null;
    }
    return c;
  }
  function docTitle(d) { return isEn(d) ? 'Quotation' : KIND[d.kind]; }
  function fileName(ext) {
    var who = String(doc.client.name || '').replace(/[\\/:*?"<>|]+/g, '').trim();
    return docTitle(doc) + '_' + doc.no + (who ? '_' + who : '') + '.' + ext;
  }

  /* ───── PDF: 함께 쓰는 조각 ───── */
  function dataBytes(url) {
    var b = atob(url.split(',')[1]), u = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    return u;
  }
  function contact(p, en) {
    return [p.tel && (en ? 'Tel ' : '전화 ') + p.tel, p.fax && (en ? 'Fax ' : '팩스 ') + p.fax, p.email].filter(Boolean).join('  ·  ');
  }
  function itemsOf(d, c) {
    var out = [];
    d.items.forEach(function (it, i) { var l = c.lines[i]; if (l.on) out.push({ it: it, l: l, k: out.length }); });
    return out;
  }
  /* 쪽 나누기: capOf(쪽 번호, 마지막 쪽인가) = 그 쪽에 들어가는 줄 수 */
  function paginate(n, capOf) {
    var pages = [], i = 0;
    for (var p = 0; p < 300; p++) {
      var left = n - i;
      if (left <= capOf(p, true)) { pages.push({ from: i, to: n, last: true }); return pages; }
      var take = Math.max(0, Math.min(capOf(p, false), left - 1));
      if (!take && p > 0) take = 1;
      pages.push({ from: i, to: i + take, last: false });
      i += take;
    }
    pages.push({ from: i, to: n, last: true });
    return pages;
  }
  function cellOf(key, x, d) {
    var it = x.it, l = x.l;
    switch (key) {
      case 'no': return String(x.k + 1);
      case 'date': return it.date || '';
      case 'name': return it.name || '';
      case 'spec': return it.spec || '';
      case 'note': return it.note || '';
      case 'unit': return it.unit || '';
      case 'namenote': return [it.name, it.note && '(' + it.note + ')'].filter(Boolean).join(' ');
      case 'namespec': return [it.name, it.spec && '(' + it.spec + ')'].filter(Boolean).join(' ');
      case 'specnote': return [it.spec, it.note].filter(Boolean).join(' · ');
      case 'qty': return fmtQty(l.qtyText);
      case 'qtyu': return fmtQty(l.qtyText) + (it.unit ? ' ' + it.unit : '');
      case 'period': return fmtQty(l.qty2Text) + (it.unit2 ? ' ' + it.unit2 : '');
      case 'price': return priceFmt(l.price, d);
      case 'supply': return money(l.supply, d);
      case 'tax': return d.vat === 'none' ? '' : money(l.tax, d);
      case 'amt': return money(l.amt, d);
      case 'mat': case 'lab': case 'exp': return l[key] ? priceFmt(l[key], d) : '';
      case 'matA': case 'labA': case 'expA': return l[key] ? T.won(l[key]) : '';
      case 'sum': return T.won(l.amt);
    }
    return '';
  }
  function rowsOf(cols, items, P, d) {
    var rows = [];
    for (var k = P.from; k < P.to; k++) rows.push(cols.map(function (cl) { return cellOf(cl.key, items[k], d); }));
    return rows;
  }
  function padRows(rows, n, cols) { while (rows.length < n) rows.push(cols.map(function () { return ''; })); return rows; }
  function noteLinesOf(D, d, wd, size, max) {
    var s = raw(d.notes), ls = s ? D.wrap(s, wd, size) : [];
    if (ls.length > max) { ls = ls.slice(0, max); ls[max - 1] = ls[max - 1] + ' …'; }
    return ls;
  }
  function stampAt(pg, img, cx, cy, s) {
    var r = img.width / img.height, sw = r >= 1 ? s : s * r, sh = r >= 1 ? s / r : s;
    pg.image(img, cx - sw / 2, cy - sh / 2, sw, sh, { opacity: 0.92 });
  }
  function clientName(pg, D, d, x, y, wd, size, line, color) {
    var nm = D.safe(d.client.name || ''), hon = d.client.honor || '', hs = Math.min(11, size * 0.75), nsz = size;
    var hw = function () { return hon ? D.width(' ' + hon, hs) : 0; };
    while (nsz > 9 && D.width(nm, nsz, true) + hw() > wd) nsz -= 0.5;
    while (nm.length > 1 && D.width(nm, nsz, true) + hw() > wd) nm = Array.from(nm).slice(0, -2).join('') + '…';
    var nw = pg.text(nm, x, y, { size: nsz, bold: true, color: color });
    if (hon) pg.text(' ' + hon, x + nw, y, { size: hs, color: color });
    if (line) pg.line(x, y + 2.2, x + wd, y + 2.2, { lw: 0.35, color: color || '#111111' });
  }
  function condsOf(d, me) {
    var m = modeOf(d);
    return [['유효기간', d.valid], [m === 'build' ? '공사 기간' : m === 'svc' ? '용역 기간' : '납기', d.due], ['결제 조건', d.pay], ['입금 계좌', me.bank]].filter(function (x) { return has(x[1]); });
  }
  function contHeader(pg, d, L, R, title, color) {
    pg.text(title + ' (계속)', L, 20, { size: 13, bold: true, color: color });
    pg.text(d.no + ' · ' + (d.client.name || '') + ' ' + (d.client.honor || ''), R, 20, { size: 8.5, color: '#666666', align: 'right' });
    pg.line(L, 23, R, 23, { lw: 0.4, color: color || '#111111' });
  }
  function pageNo(pg, i, n, x, y) { if (n > 1) pg.text((i + 1) + ' / ' + n, x, y, { size: 8, color: '#888888', align: 'center' }); }
  function sumW(cols, a, b) { var s = 0; for (var i = a; i < b; i++) s += cols[i].w; return s; }
  function keyIndex(cols, k) { for (var i = 0; i < cols.length; i++) if (cols[i].key === k) return i; return -1; }

  /* 공급자·공급받는자 칸 */
  function partyBox(pg, x, y, w, rh, title, p, o) {
    var col = o.color, fl = o.fill, rows = o.rows, h = rh * rows;
    var vw = 7, lw = 14, rest = w - vw, half = (rest - lw * 2) / 2, x1 = x + vw;
    pg.rect(x, y, vw, h, { fill: fl, stroke: col, lw: 0.2 });
    var chars = Array.from(title), step = Math.min(h / (chars.length + 0.6), 5.2), sy = y + (h - step * chars.length) / 2;
    chars.forEach(function (ch, i) { pg.cell(x, sy + i * step, vw, step, ch, { size: 8.5, bold: true, align: 'center', color: col, pad: 0 }); });
    function L(xx, yy, t) { pg.cell(xx, yy, lw, rh, t, { size: 7.8, align: 'center', fill: fl, stroke: col, lw: 0.2, color: col, pad: 0.4 }); }
    function V(xx, yy, ww, t, oo) { pg.cell(xx, yy, ww, rh, t, Object.assign({ size: 8.8, stroke: col, lw: 0.2, lines: 2, minSize: 6.2, pad: 1.3 }, oo || {})); }
    var yy = y;
    L(x1, yy, '등록번호'); V(x1 + lw, yy, rest - lw, fmtBiz(p.bizno), { bold: true, size: 10, align: 'center', spacing: 0.6 }); yy += rh;
    L(x1, yy, '상호'); V(x1 + lw, yy, half, p.name, { bold: true });
    L(x1 + lw + half, yy, '성명');
    var cx = x1 + lw * 2 + half;
    V(cx, yy, half, p.ceo, { pad: 1.3 });
    if (o.seal) {
      pg.text('(인)', cx + half - 1.2, pg.midBase(yy, rh, 7.5), { size: 7.5, color: col, align: 'right' });
      if (o.stamp) {
        var s = Math.min(rh * 1.7, 15), d = o.stamp, ratio = d.width / d.height, sw = ratio >= 1 ? s : s * ratio, sh = ratio >= 1 ? s / ratio : s;
        pg.image(d, cx + half - 0.3 - s / 2 - sw / 2, yy + rh / 2 - sh / 2, sw, sh, { opacity: 0.92 });
      }
    }
    yy += rh;
    L(x1, yy, '주소'); V(x1 + lw, yy, rest - lw, p.addr, { size: 8.2 }); yy += rh;
    L(x1, yy, '업태'); V(x1 + lw, yy, half, p.type, { size: 8.2 });
    L(x1 + lw + half, yy, '종목'); V(x1 + lw * 2 + half, yy, half, p.item, { size: 8.2 }); yy += rh;
    if (rows >= 5) { L(x1, yy, '연락처'); V(x1 + lw, yy, rest - lw, contact(p), { size: 8.2 }); }
    pg.rect(x, y, w, h, { stroke: col, lw: 0.45 });
  }
  /* 합계금액 띠: [합계금액] 일금 ○○원정 (₩○○) */
  function totalBar(pg, D, d, c, x, y, wd, h, th) {
    pg.cell(x, y, 34, h, '', { fill: th.fill, stroke: th.box, lw: 0.25 });
    pg.text('합계금액', x + 17, y + h / 2 - 0.9, { size: 10, bold: true, align: 'center', color: th.ink });
    pg.text(vatNote(d), x + 17, y + h / 2 + 3.1, { size: 7, color: '#555555', align: 'center' });
    pg.rect(x + 34, y, wd - 34, h, { stroke: th.box, lw: 0.25 });
    var kor = korTotal(c.total), num = '(₩' + T.won(c.total) + ')', ksz = 13;
    while (ksz > 9 && D.width(kor, ksz, true) + D.width(num, 11.5, true) + 12 > wd - 34) ksz -= 0.5;
    pg.text(kor, x + 38, pg.midBase(y, h, ksz), { size: ksz, bold: true, color: th.ink });
    pg.text(num, x + wd - 4, pg.midBase(y, h, 11.5), { size: 11.5, bold: true, align: 'right', color: th.ink });
    pg.rect(x, y, wd, h, { stroke: th.ink, lw: 0.45 });
  }
  /* 가로선만 있는 표 (모던·간단 양식) */
  function lineTable(pg, x, y, cols, rows, o) {
    var W = sumW(cols, 0, cols.length), cx = x, cy;
    if (o.headFill) pg.rect(x, y, W, o.headH, { fill: o.headFill });
    pg.line(x, y, x + W, y, { lw: 0.5, color: o.ink });
    cols.forEach(function (c) { pg.cell(cx, y, c.w, o.headH, c.label, { size: o.headSize || 8.3, bold: true, align: c.align || 'left', color: o.ink, pad: 1.4 }); cx += c.w; });
    cy = y + o.headH;
    pg.line(x, cy, x + W, cy, { lw: 0.3, color: o.ink });
    rows.forEach(function (r, ri) {
      cx = x;
      if (o.zebra && ri % 2 === 1) pg.rect(x, cy, W, o.rh, { fill: o.zebra });
      cols.forEach(function (c, i) { pg.cell(cx, cy, c.w, o.rh, r[i], { size: o.size, align: c.align || 'left', minSize: o.minSize || 6.5, pad: 1.4 }); cx += c.w; });
      cy += o.rh;
      if (ri < rows.length - 1) pg.line(x, cy, x + W, cy, { lw: 0.15, color: o.rule });
    });
    pg.line(x, cy, x + W, cy, { lw: 0.5, color: o.ink });
    return cy;
  }

  /* ───── 견적서: 기본·파랑·초록·용역 ───── */
  function colsFor(d) {
    if (modeOf(d) === 'svc') return [
      { w: 8, label: 'No', align: 'center', key: 'no' }, { w: 31, label: '구분', key: 'name' }, { w: 43, label: '내용', key: 'specnote' },
      { w: 12, label: '인원', align: 'right', key: 'qty' }, { w: 18, label: '기간', align: 'right', key: 'period' },
      { w: 22, label: '단가', align: 'right', key: 'price' }, { w: 25, label: '공급가액', align: 'right', key: 'supply' }, { w: 21, label: '세액', align: 'right', key: 'tax' }
    ];
    return [
      { w: 8, label: 'No', align: 'center', key: 'no' }, { w: 47, label: '품목', key: 'name' }, { w: 22, label: '규격', align: 'center', key: 'spec' },
      { w: 16, label: '수량', align: 'right', key: 'qtyu' }, { w: 22, label: '단가', align: 'right', key: 'price' }, { w: 26, label: '공급가액', align: 'right', key: 'supply' },
      { w: 22, label: '세액', align: 'right', key: 'tax' }, { w: 17, label: '비고', align: 'center', key: 'note' }
    ];
  }
  function drawClassic(D, d, c, stamp, t, me) {
    var th = TH[t.th] || TH.mono, L = 15, W = 180, R = L + W, svc = modeOf(d) === 'svc';
    var cols = colsFor(d), iS = keyIndex(cols, 'supply');
    var rowH = 7.4, headH = 8, BOTTOM = 284;
    var items = itemsOf(d, c), conds = condsOf(d, me);
    var noteLines = noteLinesOf(D, d, W - 30 - 3.2, 9, 14);
    var notesH = noteLines.length ? Math.max(12, noteLines.length * 4.6 + 4) : 0;
    var footH = rowH + (conds.length ? 4 + conds.length * 7 : 0) + (notesH ? 3 + notesH : 0);
    var pages = paginate(items.length, function (p, last) { return Math.floor((BOTTOM - (p ? 32 : 106) - headH - (last ? footH : 0)) / rowH + 1e-6); });
    pages.forEach(function (P, pi) {
      var pg = D.page(), top = pi ? 32 : 106;
      if (pi === 0) {
        var tw = pg.text('견 적 서', 105, 25, { size: 26, bold: true, align: 'center', spacing: 5, color: th.ink });
        pg.line(105 - tw / 2 - 3, 28.6, 105 + tw / 2 + 3, 28.6, { lw: 0.55, color: th.ink });
        pg.line(105 - tw / 2 - 3, 29.7, 105 + tw / 2 + 3, 29.7, { lw: 0.25, color: th.ink });
        /* 왼쪽: 문서 정보·받는 곳 */
        var ly = 42;
        pg.text('문서번호', L, ly, { size: 8.5, color: th.sub }); pg.text(d.no, L + 18, ly, { size: 9.5 }); ly += 6;
        pg.text('견적일자', L, ly, { size: 8.5, color: th.sub }); pg.text(dateKo(d.date), L + 18, ly, { size: 9.5 }); ly += 11;
        clientName(pg, D, d, L, ly, 85, 15, true);
        ly += 8.5;
        if (d.client.person) { pg.text('참조', L, ly, { size: 8.5, color: th.sub }); pg.cell(L + 16, ly - 4.2, 70, 5.6, d.client.person, { size: 9.5, pad: 0, minSize: 7 }); ly += 6; }
        if (d.title) { pg.text(svc ? '용역명' : '건명', L, ly, { size: 8.5, color: th.sub }); pg.cell(L + 16, ly - 4.2, 70, 5.6, d.title, { size: 9.5, pad: 0, bold: true, minSize: 7 }); ly += 6; }
        pg.text('아래와 같이 견적합니다.', L, Math.max(ly + 3, 86), { size: 9.5 });
        /* 오른쪽: 공급자 */
        partyBox(pg, 103, 36, 92, 9.4, '공급자', me, { color: th.box, fill: th.fill, rows: 5, seal: true, stamp: stamp });
        totalBar(pg, D, d, c, L, 92, W, 11, th);
      } else contHeader(pg, d, L, R, '견적서', th.ink);
      /* 품목 표 */
      var rows = rowsOf(cols, items, P, d);
      if (d.blank !== false) {
        var used = top + headH + rows.length * rowH, room = P.last ? BOTTOM - footH - used : BOTTOM - used;
        var extra = Math.max(0, Math.floor(room / rowH + 0.001));
        if (P.last && extra > 14) extra = 14;
        padRows(rows, rows.length + extra, cols);
      }
      var y = pg.table(L, top, cols, rows, { rh: rowH, size: 8.8, stroke: th.line, lw: 0.2, headFill: th.fill, headColor: th.ink, minSize: 6.5 });
      if (P.last) {
        /* 합계 줄 */
        var w5 = sumW(cols, 0, iS);
        pg.cell(L, y, w5, rowH, '합        계', { size: 9.5, bold: true, align: 'center', fill: th.fill, stroke: th.line, lw: 0.2, color: th.ink });
        var cx = L + w5;
        cols.slice(iS).forEach(function (cl) {
          var v = cl.key === 'supply' ? money(c.supply, d) : cl.key === 'tax' ? (d.vat === 'none' ? '면세' : money(c.tax, d)) : '';
          pg.cell(cx, y, cl.w, rowH, v, { size: 9, bold: true, align: 'right', fill: th.fill, stroke: th.line, lw: 0.2 });
          cx += cl.w;
        });
        pg.rect(L, top, W, y + rowH - top, { stroke: th.ink, lw: 0.45 });
        y += rowH + 4;
        conds.forEach(function (cd) {
          pg.cell(L, y, 30, 7, cd[0], { size: 8.5, bold: true, align: 'center', fill: th.fill, stroke: th.line, lw: 0.2, color: th.ink });
          pg.cell(L + 30, y, W - 30, 7, cd[1], { size: 9, stroke: th.line, lw: 0.2, minSize: 6.5 });
          y += 7;
        });
        if (conds.length) y += 3;
        if (notesH) {
          pg.cell(L, y, 30, notesH, '비고', { size: 8.5, bold: true, align: 'center', fill: th.fill, stroke: th.line, lw: 0.2, color: th.ink });
          pg.rect(L + 30, y, W - 30, notesH, { stroke: th.line, lw: 0.2 });
          noteLines.forEach(function (ln, i) { pg.text(ln, L + 31.6, y + 5.6 + i * 4.6, { size: 9 }); });
        }
      } else {
        pg.rect(L, top, W, y - top, { stroke: th.ink, lw: 0.45 });
      }
      pageNo(pg, pi, pages.length, 105, 291);
    });
  }

  /* ───── 견적서: 모던 ───── */
  function drawModern(D, d, c, stamp, t, me) {
    var L = 18, W = 174, R = L + W, INK = '#111111', MUTE = '#888888';
    var cols = [
      { w: 8, label: 'No', align: 'center', key: 'no' }, { w: 58, label: '품목', key: 'namenote' }, { w: 24, label: '규격', key: 'spec' },
      { w: 18, label: '수량', align: 'right', key: 'qtyu' }, { w: 22, label: '단가', align: 'right', key: 'price' },
      { w: 24, label: '공급가액', align: 'right', key: 'supply' }, { w: 20, label: '세액', align: 'right', key: 'tax' }
    ];
    var rowH = 7.6, headH = 8, BOTTOM = 280;
    var items = itemsOf(d, c), conds = condsOf(d, me), condH = conds.length * 6;
    var noteLines = noteLinesOf(D, d, W, 8.8, 12), notesH = noteLines.length ? 7 + noteLines.length * 4.4 : 0;
    var footH = 5 + Math.max(25, condH) + (notesH ? 5 + notesH : 0);
    var pages = paginate(items.length, function (p, last) { return Math.floor((BOTTOM - (p ? 30 : 110) - headH - (last ? footH : 0)) / rowH + 1e-6); });
    pages.forEach(function (P, pi) {
      var pg = D.page(), top = pi ? 30 : 110;
      if (pi === 0) {
        pg.text('QUOTATION', L, 21, { size: 8, color: MUTE, spacing: 2.4 });
        pg.text('견적서', L, 33.5, { size: 27, bold: true });
        pg.text('No. ' + d.no, R, 25, { size: 9, align: 'right', color: '#444444' });
        pg.text(dateKo(d.date), R, 31.5, { size: 9, align: 'right', color: '#444444' });
        pg.rect(L, 38, W, 0.9, { fill: INK });
        /* 받는 분 */
        pg.text('받는 분', L, 47.5, { size: 7.5, color: MUTE });
        clientName(pg, D, d, L, 55.5, 82, 15, false);
        var ly = 62;
        if (d.client.person) { pg.cell(L, ly - 4, 82, 5.4, '참조  ' + d.client.person, { size: 8.8, pad: 0, minSize: 7, color: '#333333' }); ly += 5.6; }
        if (d.title) pg.cell(L, ly - 4, 82, 5.4, '건명  ' + d.title, { size: 8.8, pad: 0, minSize: 7, bold: true });
        /* 보내는 분 */
        var rx = L + 94, rw = W - 94, ry = 62.5;
        pg.text('보내는 분', rx, 47.5, { size: 7.5, color: MUTE });
        pg.cell(rx, 50.6, rw, 6.6, me.name, { size: 12.5, bold: true, pad: 0, minSize: 9 });
        if (me.ceo || stamp) {
          var cw = pg.text('대표  ' + (me.ceo || ''), rx, ry, { size: 8.8, color: '#333333' }), sx = rx + cw + 2.5;
          pg.text('(인)', sx, ry, { size: 7.5, color: '#777777' });
          if (stamp) stampAt(pg, stamp, sx + D.width('(인)', 7.5) / 2, ry - 1.4, 11);
          ry += stamp ? 6.6 : 5.3;
        }
        [me.bizno && '사업자등록번호  ' + fmtBiz(me.bizno), me.addr, contact(me)].filter(Boolean).forEach(function (s) {
          pg.cell(rx, ry - 4, rw, 5.2, s, { size: 8.3, pad: 0, minSize: 6.5, color: '#333333' }); ry += 5.3;
        });
        /* 합계 띠 */
        pg.rect(L, 86, W, 17, { fill: INK });
        pg.text('합계금액', L + 5, 92.6, { size: 9.5, bold: true, color: '#ffffff' });
        pg.text(vatNote(d), L + 6.5 + D.width('합계금액', 9.5, true), 92.6, { size: 7.5, color: '#bbbbbb' });
        pg.cell(L + 5, 95, 100, 5.4, korTotal(c.total), { size: 8.5, color: '#dddddd', pad: 0, minSize: 6.5 });
        pg.text('₩' + T.won(c.total), R - 5, pg.midBase(86, 17, 19), { size: 19, bold: true, color: '#ffffff', align: 'right' });
      } else contHeader(pg, d, L, R, '견적서', INK);
      var rows = rowsOf(cols, items, P, d);
      if (d.blank !== false) {
        var room = (P.last ? BOTTOM - footH : BOTTOM) - top - headH - rows.length * rowH;
        padRows(rows, rows.length + Math.min(P.last ? 10 : 99, Math.max(0, Math.floor(room / rowH + 0.001))), cols);
      }
      var y = lineTable(pg, L, top, cols, rows, { rh: rowH, headH: headH, size: 8.8, ink: INK, rule: '#d6d6d2' });
      if (P.last) {
        y += 5;
        var bx = R - 72;
        [['공급가액', money(c.supply, d)], ['세액', d.vat === 'none' ? '면세' : money(c.tax, d)]].forEach(function (r, i) {
          pg.text(r[0], bx + 2, y + 5 + i * 7, { size: 8.8, color: '#555555' });
          pg.text(r[1], R - 2, y + 5 + i * 7, { size: 9.5, align: 'right' });
        });
        var gy = y + 15.5;
        pg.line(bx, gy, R, gy, { lw: 0.5 });
        pg.text('합계', bx + 2, gy + 6.4, { size: 10, bold: true });
        pg.text('₩' + T.won(c.total), R - 2, gy + 6.4, { size: 11.5, bold: true, align: 'right' });
        var cy = y + 5;
        conds.forEach(function (cd) {
          pg.text(cd[0], L, cy, { size: 8.3, color: '#777777' });
          pg.cell(L + 19, cy - 4, W - 72 - 25, 5.4, cd[1], { size: 8.8, pad: 0, minSize: 6.5 });
          cy += 6;
        });
        if (noteLines.length) {
          var ny = y + Math.max(25, condH) + 5;
          pg.text('비고', L, ny, { size: 8.3, color: '#777777' });
          noteLines.forEach(function (ln, i) { pg.text(ln, L, ny + 5.5 + i * 4.4, { size: 8.8 }); });
        }
      }
      pageNo(pg, pi, pages.length, 105, 290);
    });
  }

  /* ───── 견적서: 공문형 ───── */
  function drawLetter(D, d, c, stamp, t, me) {
    var L = 20, W = 170, R = L + W, MM = D.K.MM;
    var cols = [
      { w: 8, label: 'No', align: 'center', key: 'no' }, { w: 44, label: '품목', key: 'name' }, { w: 20, label: '규격', align: 'center', key: 'spec' },
      { w: 16, label: '수량', align: 'right', key: 'qtyu' }, { w: 21, label: '단가', align: 'right', key: 'price' }, { w: 24, label: '공급가액', align: 'right', key: 'supply' },
      { w: 21, label: '세액', align: 'right', key: 'tax' }, { w: 16, label: '비고', align: 'center', key: 'note' }
    ];
    var rowH = 7, headH = 7.5, BOTTOM = 282, SIGN = 246;
    var items = itemsOf(d, c), conds = condsOf(d, me);
    var kv = [['문서번호', d.no], ['시행일자', dateKo(d.date)], ['수신', (d.client.name || '') + ' ' + (d.client.honor || '')]];
    if (d.client.person) kv.push(['참조', d.client.person]);
    kv.push(['제목', (d.title ? d.title + ' ' : '') + '견적서 제출']);
    var body = '귀사에서 요청하신 ' + (d.title ? '「' + d.title + '」에 대하여 ' : '건에 대하여 ') + '아래와 같이 견적서를 제출하오니 검토하여 주시기 바랍니다.';
    var bl = D.wrap(body, W - 6, 10);
    var y0 = 42, lineY = y0 + (kv.length - 1) * 6.6 + 4.5, by = lineY + 9.5, by2 = by + 7, ay = by2 + (bl.length - 1) * 5.6 + 10;
    var amtY = ay + 9.5, tblY = amtY + 8, tableTop = tblY + 3;
    var noteLines = noteLinesOf(D, d, W - 8, 9.5, 10);
    var footH = rowH + 5 + (conds.length ? 7 + conds.length * 5.8 : 0) + (noteLines.length ? 7 + noteLines.length * 5.2 : 0) + 8;
    var pages = paginate(items.length, function (p, last) { return Math.floor(((last ? SIGN - footH : BOTTOM) - (p ? 30 : tableTop) - headH) / rowH + 1e-6); });
    var w4 = D.width('문서번호', 9.5);
    pages.forEach(function (P, pi) {
      var pg = D.page(), top = pi ? 30 : tableTop;
      if (pi === 0) {
        /* 회사 머리 */
        pg.text(me.name || '', 105, 22, { size: 17, bold: true, align: 'center', spacing: 1.5 });
        pg.cell(L, 25, W, 5, [me.addr, me.tel && '전화 ' + me.tel, me.fax && '팩스 ' + me.fax, me.email].filter(Boolean).join('  ·  '), { size: 8, align: 'center', color: '#555555', pad: 0, minSize: 6.5 });
        pg.line(L, 32, R, 32, { lw: 0.7 }); pg.line(L, 33.1, R, 33.1, { lw: 0.2 });
        kv.forEach(function (r, i) {
          var y = y0 + i * 6.6, sp = Array.from(r[0]).length === 2 ? (w4 - D.width(r[0], 9.5)) * MM : 0;
          pg.text(r[0], L, y, { size: 9.5, spacing: sp });
          pg.text(':', L + w4 + 2, y, { size: 9.5 });
          pg.cell(L + w4 + 5, y - 4.3, W - w4 - 5, 5.8, r[1], { size: 9.5, pad: 0, minSize: 7.5, bold: r[0] === '수신' || r[0] === '제목' });
        });
        pg.line(L, lineY, R, lineY, { lw: 0.3 });
        pg.text('1. 귀사의 무궁한 발전을 기원합니다.', L, by, { size: 10 });
        pg.text('2.', L, by2, { size: 10 });
        bl.forEach(function (ln, i) { pg.text(ln, L + 6, by2 + i * 5.6, { size: 10 }); });
        pg.text('- 아      래 -', 105, ay, { size: 10, align: 'center' });
        pg.cell(L, amtY - 4.6, W, 6.4, '가.  견적금액 :  ' + korTotal(c.total) + ' (₩' + T.won(c.total) + ', ' + (d.vat === 'none' ? '면세' : '부가세 포함') + ')', { size: 10, bold: true, pad: 0, minSize: 8 });
        pg.text('나.  견적내역', L, tblY, { size: 10 });
      } else contHeader(pg, d, L, R, '견적서', '#111111');
      var rows = rowsOf(cols, items, P, d);
      var y = pg.table(L, top, cols, rows, { rh: rowH, size: 8.6, stroke: '#555555', lw: 0.2, headFill: '#f2f2ef', minSize: 6.3 });
      if (P.last) {
        var w5 = sumW(cols, 0, 5);
        pg.cell(L, y, w5, rowH, '합        계', { size: 9, bold: true, align: 'center', fill: '#f2f2ef', stroke: '#555555', lw: 0.2 });
        pg.cell(L + w5, y, cols[5].w, rowH, money(c.supply, d), { size: 8.8, bold: true, align: 'right', fill: '#f2f2ef', stroke: '#555555', lw: 0.2 });
        pg.cell(L + w5 + cols[5].w, y, cols[6].w, rowH, d.vat === 'none' ? '면세' : money(c.tax, d), { size: 8.8, bold: true, align: 'right', fill: '#f2f2ef', stroke: '#555555', lw: 0.2 });
        pg.cell(L + w5 + cols[5].w + cols[6].w, y, cols[7].w, rowH, '', { fill: '#f2f2ef', stroke: '#555555', lw: 0.2 });
        pg.rect(L, top, W, y + rowH - top, { stroke: '#111111', lw: 0.45 });
        y += rowH + 8;
        var mk = ['다', '라', '마'], mi = 0;
        if (conds.length) {
          pg.text(mk[mi++] + '.  견적조건', L, y, { size: 10 }); y += 6.6;
          conds.forEach(function (cd) { pg.cell(L + 4, y - 4.2, W - 4, 5.8, '- ' + cd[0] + ' : ' + cd[1], { size: 9.5, pad: 0, minSize: 7 }); y += 5.8; });
          y += 1.6;
        }
        if (noteLines.length) {
          pg.text(mk[mi++] + '.  비고', L, y, { size: 10 }); y += 6.6;
          noteLines.forEach(function (ln) { pg.text(ln, L + 4, y, { size: 9.5 }); y += 5.2; });
          y += 1.6;
        }
        pg.text('끝.', L, y + 1, { size: 10 });
        /* 서명 */
        var sy = 262;
        pg.text(me.name || '', 105, sy, { size: 15, bold: true, align: 'center', spacing: 1.5 });
        var ceoT = '대표  ' + (me.ceo || ''), cw = D.width(ceoT, 12, true), sw = D.width('(인)', 9), x0 = 105 - (cw + 3 + sw) / 2;
        pg.text(ceoT, x0, sy + 9.5, { size: 12, bold: true });
        pg.text('(인)', x0 + cw + 3, sy + 9.5, { size: 9, color: '#666666' });
        if (stamp) stampAt(pg, stamp, x0 + cw + 3 + sw / 2, sy + 8, 17);
      } else pg.rect(L, top, W, y - top, { stroke: '#111111', lw: 0.45 });
      pageNo(pg, pi, pages.length, 105, 291);
    });
  }

  /* ───── 견적서: 간단 ───── */
  function drawSimple(D, d, c, stamp, t, me) {
    var L = 18, W = 174, R = L + W;
    var cols = [
      { w: 9, label: 'No', align: 'center', key: 'no' }, { w: 75, label: '품목', key: 'namespec' },
      { w: 18, label: '수량', align: 'right', key: 'qtyu' }, { w: 24, label: '단가', align: 'right', key: 'price' },
      { w: 28, label: '금액', align: 'right', key: 'amt' }, { w: 20, label: '비고', align: 'center', key: 'note' }
    ];
    var rowH = 7.4, headH = 8, BOTTOM = 284, SIGN = 244;
    var items = itemsOf(d, c), conds = condsOf(d, me), condH = conds.length * 6;
    var noteLines = noteLinesOf(D, d, W, 8.8, 8), notesH = noteLines.length ? 6 + noteLines.length * 4.4 : 0;
    var footH = 6 + Math.max(24, condH) + (notesH ? 6 + notesH : 0);
    var pages = paginate(items.length, function (p, last) { return Math.floor(((last ? SIGN - footH : BOTTOM) - (p ? 30 : 76) - headH) / rowH + 1e-6); });
    pages.forEach(function (P, pi) {
      var pg = D.page(), top = pi ? 30 : 76;
      if (pi === 0) {
        pg.text('견 적 서', 105, 27, { size: 22, bold: true, align: 'center', spacing: 4 });
        clientName(pg, D, d, L, 44, 100, 14, true);
        pg.text(dateDot(d.date), R, 38, { size: 9, align: 'right' });
        pg.text('No. ' + d.no, R, 44, { size: 8, align: 'right', color: '#777777' });
        if (d.title) pg.cell(L, 47.5, 120, 5.6, '건명  ' + d.title, { size: 9, pad: 0, minSize: 7 });
        pg.rect(L, 56, W, 13, { fill: '#f2f2ef' });
        pg.text('견적금액', L + 4, pg.midBase(56, 13, 9.5), { size: 9.5, bold: true });
        var aw = pg.text('₩' + T.won(c.total), L + 23, pg.midBase(56, 13, 15), { size: 15, bold: true });
        pg.text(d.vat === 'none' ? '(면세)' : '(부가세 포함)', L + 25 + aw, pg.midBase(56, 13, 8), { size: 8, color: '#666666' });
        pg.cell(R - 70, 56, 66, 13, korTotal(c.total), { size: 8.3, color: '#555555', align: 'right', pad: 0, minSize: 6.5 });
      } else contHeader(pg, d, L, R, '견적서', '#111111');
      var rows = rowsOf(cols, items, P, d);
      if (d.blank !== false) {
        var room = (P.last ? SIGN - footH : BOTTOM) - top - headH - rows.length * rowH;
        padRows(rows, rows.length + Math.min(P.last ? 6 : 99, Math.max(0, Math.floor(room / rowH + 0.001))), cols);
      }
      var y = lineTable(pg, L, top, cols, rows, { rh: rowH, headH: headH, size: 8.8, ink: '#111111', rule: '#dcdcd8', headFill: '#f2f2ef', zebra: '#fafaf8' });
      if (P.last) {
        y += 6;
        var bx = R - 70;
        [['공급가액', money(c.supply, d)], ['부가세', d.vat === 'none' ? '면세' : money(c.tax, d)], ['합계', '₩' + T.won(c.total)]].forEach(function (r, i) {
          var yy = y + i * 7.4;
          if (i === 2) pg.rect(bx, yy, 70, 7.4, { fill: '#f2f2ef' });
          pg.text(r[0], bx + 3, pg.midBase(yy, 7.4, 9), { size: 9, bold: i === 2, color: i === 2 ? '#111111' : '#555555' });
          pg.text(r[1], R - 3, pg.midBase(yy, 7.4, i === 2 ? 10.5 : 9.3), { size: i === 2 ? 10.5 : 9.3, bold: i === 2, align: 'right' });
        });
        pg.line(bx, y + 14.8, R, y + 14.8, { lw: 0.4 });
        var cy = y + 4.6;
        conds.forEach(function (cd) {
          pg.text(cd[0], L, cy, { size: 8.3, color: '#777777' });
          pg.cell(L + 19, cy - 4, W - 70 - 24, 5.4, cd[1], { size: 8.8, pad: 0, minSize: 6.5 });
          cy += 6;
        });
        if (noteLines.length) {
          var ny = y + Math.max(24, condH) + 6;
          pg.text('비고', L, ny, { size: 8.3, color: '#777777' });
          noteLines.forEach(function (ln, i) { pg.text(ln, L, ny + 5 + i * 4.4, { size: 8.8 }); });
        }
        /* 아래: 공급자 */
        pg.text('위와 같이 견적합니다.', 105, 252, { size: 10, align: 'center' });
        var sx = 104, sw2 = R - sx, sy = 258, rh = 5.6;
        var sr = [['상호', me.name], ['대표자', me.ceo], ['등록번호', fmtBiz(me.bizno)], ['주소', me.addr], ['연락처', contact(me)]].filter(function (x, i) { return i < 2 || has(x[1]); });
        sr.forEach(function (r, i) {
          var yy = sy + i * rh;
          pg.text(r[0], sx, pg.midBase(yy, rh, 8), { size: 8, color: '#777777' });
          pg.cell(sx + 16, yy, sw2 - 16, rh, r[1], { size: i === 0 ? 10 : 8.6, bold: i === 0, pad: 0, minSize: 6.5 });
        });
        var nw = D.width(me.name || '', 10, true), px = Math.min(sx + 16 + nw + 3, R - 8);
        pg.text('(인)', px, pg.midBase(sy, rh, 8), { size: 8, color: '#777777' });
        if (stamp) stampAt(pg, stamp, px + D.width('(인)', 8) / 2, sy + rh / 2, 14);
      }
      pageNo(pg, pi, pages.length, 105, 291);
    });
  }

  /* ───── 견적서: 영문 (QUOTATION) ───── */
  function drawEn(D, d, c, stamp, t, me) {
    var L = 18, W = 174, R = L + W, cur = curOf(d), sym = cur.sym;
    var cols = [
      { w: 10, label: 'No.', align: 'center', key: 'no' }, { w: 56, label: 'Description', key: 'name' }, { w: 32, label: 'Specification', key: 'specnote' },
      { w: 20, label: "Q'ty", align: 'right', key: 'qtyu' }, { w: 26, label: 'Unit Price', align: 'right', key: 'price' }, { w: 30, label: 'Amount', align: 'right', key: 'amt' }
    ];
    var rowH = 7.2, headH = 8, BOTTOM = 284, SIGN = 244;
    var items = itemsOf(d, c);
    var terms = [['Validity', d.valid], ['Delivery', d.due], ['Payment', d.pay], ['Bank', me.bank]].filter(function (x) { return has(x[1]); });
    var noteLines = noteLinesOf(D, d, W - 22, 8.6, 6);
    var tot = d.vat === 'none' ? [['TOTAL', c.total]] : [[d.vat === 'incl' ? 'Net Amount' : 'Subtotal', c.supply], ['VAT (10%)', c.tax], ['TOTAL', c.total]];
    var footH = tot.length * 7 + 12 + (terms.length || noteLines.length ? 9 + terms.length * 5.6 + (noteLines.length ? 2 + noteLines.length * 4.4 : 0) : 0);
    var pages = paginate(items.length, function (p, last) { return Math.floor(((last ? SIGN - footH : BOTTOM) - (p ? 30 : 88) - headH) / rowH + 1e-6); });
    pages.forEach(function (P, pi) {
      var pg = D.page(), top = pi ? 30 : 88;
      if (pi === 0) {
        pg.cell(L, 11.5, W, 7, me.name || '', { size: 12.5, bold: true, pad: 0, minSize: 9 });
        pg.cell(L, 18.5, W, 4.6, [me.addr, contact(me, true)].filter(Boolean).join('  |  '), { size: 7.5, color: '#555555', pad: 0, minSize: 6 });
        pg.line(L, 25, R, 25, { lw: 0.6 });
        pg.text('QUOTATION', 105, 38, { size: 22, bold: true, align: 'center', spacing: 4 });
        /* To */
        pg.text('To', L, 49, { size: 7.5, color: '#777777' });
        pg.cell(L, 50.5, 94, 6.6, d.client.name || '', { size: 12, bold: true, pad: 0, minSize: 8.5 });
        var ty = 61;
        if (d.client.person) { pg.cell(L, ty - 4, 94, 5.2, 'Attn: ' + d.client.person, { size: 8.6, pad: 0, minSize: 6.5 }); ty += 5; }
        if (d.client.addr) {
          var an = Math.min(2, D.wrap(d.client.addr, 94, 8.3).length);
          pg.cell(L, ty - 4, 94, an * 4.4 + 1, d.client.addr, { size: 8.3, pad: 0, minSize: 6.5, lines: an, valign: 'top', color: '#333333' });
          ty += an * 4.4 + 0.6;
        }
        var cc = [d.client.tel && 'Tel ' + d.client.tel, d.client.email].filter(Boolean).join('  ·  ');
        if (cc) pg.cell(L, ty - 4, 94, 5.2, cc, { size: 8.3, pad: 0, minSize: 6.5, color: '#333333' });
        /* 오른쪽 정보 */
        var ix = R - 70, iy = 44.5;
        [['Quotation No.', d.no], ['Date', dateEn(d.date)], ['Currency', d.cur || 'KRW'], ['Subject', d.title]].filter(function (x) { return has(x[1]); }).forEach(function (r) {
          pg.text(r[0], ix, iy + 4.4, { size: 8, color: '#666666' });
          pg.cell(ix + 26, iy, 44, 6.4, r[1], { size: 8.8, align: 'right', pad: 0, minSize: 6.5, bold: r[0] === 'Quotation No.' });
          iy += 6.4;
          pg.line(ix, iy, R, iy, { lw: 0.15, color: '#bbbbbb' });
        });
        pg.text('We are pleased to submit our quotation as follows.', L, 83.5, { size: 9.3 });
      } else {
        pg.text('QUOTATION (continued)', L, 20, { size: 12, bold: true });
        pg.text(d.no + ' · ' + (d.client.name || ''), R, 20, { size: 8.5, color: '#666666', align: 'right' });
        pg.line(L, 23, R, 23, { lw: 0.4 });
      }
      var rows = rowsOf(cols, items, P, d);
      if (d.blank !== false) {
        var room = (P.last ? SIGN - footH : BOTTOM) - top - headH - rows.length * rowH;
        padRows(rows, rows.length + Math.min(P.last ? 8 : 99, Math.max(0, Math.floor(room / rowH + 0.001))), cols);
      }
      var y = pg.table(L, top, cols, rows, { rh: rowH, size: 8.6, stroke: '#666666', lw: 0.2, headFill: '#f2f2ef', minSize: 6.3 });
      pg.rect(L, top, W, y - top, { stroke: '#111111', lw: 0.45 });
      if (P.last) {
        var tx = R - 56;
        tot.forEach(function (r, i) {
          var last = i === tot.length - 1;
          pg.cell(tx, y, 26, 7, r[0], { size: 8.6, bold: last, fill: '#f2f2ef', stroke: '#666666', lw: 0.2 });
          pg.cell(tx + 26, y, 30, 7, (last ? sym : '') + money(r[1], d), { size: last ? 9.6 : 8.8, bold: last, align: 'right', stroke: '#666666', lw: 0.2 });
          y += 7;
        });
        pg.rect(tx, y - tot.length * 7, 56, tot.length * 7, { stroke: '#111111', lw: 0.45 });
        pg.cell(L, y + 1.2, W, 8, enSay(c.total, d), { size: 8.6, bold: true, pad: 0, minSize: 6.5, lines: 2 });
        y += 12;
        if (terms.length || noteLines.length) {
          pg.text('TERMS AND CONDITIONS', L, y + 5, { size: 9, bold: true });
          y += 9;
          terms.forEach(function (r, i) {
            pg.text((i + 1) + '. ' + r[0], L, y + 1, { size: 8.6 });
            pg.cell(L + 22, y - 3.4, W - 22, 5.4, ': ' + r[1], { size: 8.6, pad: 0, minSize: 6.3 });
            y += 5.6;
          });
          if (noteLines.length) {
            pg.text('Remarks', L, y + 2.4, { size: 8.6 });
            noteLines.forEach(function (ln, i) { pg.text((i ? '  ' : ': ') + ln, L + 22, y + 2.4 + i * 4.4, { size: 8.6 }); });
          }
        }
        /* 서명 */
        var sx = R - 74;
        pg.text('Sincerely yours,', sx, 254, { size: 9 });
        pg.cell(sx, 257, 74, 6, me.name || '', { size: 10.5, bold: true, pad: 0, minSize: 7.5 });
        if (stamp) stampAt(pg, stamp, sx + 52, 268.5, 15);
        pg.line(sx, 273, R, 273, { lw: 0.35 });
        pg.text('Authorized Signature', sx, 277.5, { size: 7.8, color: '#666666' });
        if (me.ceo) pg.text(me.ceo + ' / CEO', R, 277.5, { size: 8.3, align: 'right' });
      }
      pageNo(pg, pi, pages.length, 105, 291);
    });
  }

  /* ───── 견적서: 공사·인테리어 (가로 A4, 1쪽 견적 요약 + 다음 쪽부터 내역서) ───── */
  var BUILD_COLS = [
    { w: 8, label: 'No', align: 'center', key: 'no' }, { w: 44, label: '품명', key: 'name' }, { w: 24, label: '규격', align: 'center', key: 'spec' },
    { w: 12, label: '단위', align: 'center', key: 'unit' }, { w: 14, label: '수량', align: 'right', key: 'qty' },
    { w: 20, label: '단가', align: 'right', key: 'mat' }, { w: 23, label: '금액', align: 'right', key: 'matA' },
    { w: 20, label: '단가', align: 'right', key: 'lab' }, { w: 23, label: '금액', align: 'right', key: 'labA' },
    { w: 18, label: '단가', align: 'right', key: 'exp' }, { w: 21, label: '금액', align: 'right', key: 'expA' },
    { w: 26, label: '합계 금액', align: 'right', key: 'sum' }, { w: 20, label: '비고', align: 'center', key: 'note' }
  ];
  function buildHead(pg, x, y, cols, th) {
    var hh = 6, cx = x, o = { size: 8, bold: true, align: 'center', fill: th.fill, stroke: th.line, lw: 0.2, pad: 0.6 };
    ['No', '품명', '규격', '단위', '수량'].forEach(function (s, i) { pg.cell(cx, y, cols[i].w, hh * 2, s, o); cx += cols[i].w; });
    [['재료비', 5], ['노무비', 7], ['경비', 9]].forEach(function (g) {
      var a = cols[g[1]].w, b = cols[g[1] + 1].w;
      pg.cell(cx, y, a + b, hh, g[0], o);
      pg.cell(cx, y + hh, a, hh, '단가', o);
      pg.cell(cx + a, y + hh, b, hh, '금액', o);
      cx += a + b;
    });
    pg.cell(cx, y, cols[11].w, hh * 2, '합계 금액', o); cx += cols[11].w;
    pg.cell(cx, y, cols[12].w, hh * 2, '비고', o);
  }
  function drawBuild(D, d, c, stamp, t, me) {
    var th = TH.mono, PW = 297, PH = 210, items = itemsOf(d, c);
    var L2 = 12, W2 = 273, R2 = L2 + W2, rowH = 6.4, hh = 12, top = 25, BOT = 198;
    var pages = paginate(items.length, function (p, last) { return Math.floor((BOT - top - hh - (last ? rowH : 0)) / rowH + 1e-6); });
    var all = pages.length + 1;
    /* 1쪽: 견적 요약 */
    var pg = D.page([PW, PH]), L = 14, W = 269, R = L + W;
    var tw = pg.text('공 사 견 적 서', PW / 2, 22, { size: 22, bold: true, align: 'center', spacing: 4 });
    pg.line(PW / 2 - tw / 2 - 3, 25.4, PW / 2 + tw / 2 + 3, 25.4, { lw: 0.55 });
    pg.line(PW / 2 - tw / 2 - 3, 26.5, PW / 2 + tw / 2 + 3, 26.5, { lw: 0.25 });
    pg.text('문서번호', L, 38, { size: 8.5, color: th.sub }); pg.text(d.no, L + 18, 38, { size: 9.5 });
    pg.text('견적일자', L + 66, 38, { size: 8.5, color: th.sub }); pg.text(dateKo(d.date), L + 84, 38, { size: 9.5 });
    clientName(pg, D, d, L, 50, 128, 15, true);
    var ly = 59.5;
    [['공 사 명', d.title], ['공사 장소', d.site], ['공사 기간', d.due], ['유효기간', d.valid], ['결제 조건', d.pay]].filter(function (x) { return has(x[1]); }).forEach(function (r) {
      pg.text(r[0], L, ly, { size: 8.5, color: th.sub });
      pg.cell(L + 18, ly - 4.2, 110, 5.6, r[1], { size: 9.5, pad: 0, minSize: 7, bold: r[0] === '공 사 명' });
      ly += 6;
    });
    partyBox(pg, R - 128, 32, 128, 9, '공급자', me, { color: th.box, fill: th.fill, rows: 5, seal: true, stamp: stamp });
    pg.text('아래와 같이 견적합니다.', L, 91.5, { size: 9.5 });
    totalBar(pg, D, d, c, L, 95, W, 12, th);
    var sc = [{ w: 46, label: '구분' }, { w: 42, label: '금액', align: 'right' }, { w: 66, label: '산출 근거' }];
    var sr = [['재료비', T.won(c.mat), ''], ['노무비', T.won(c.lab), ''], ['경비', T.won(c.exp), ''],
      { cells: ['직접공사비', T.won(c.direct), '재료비 + 노무비 + 경비'], fill: th.fill, bold: true }];
    if (c.r1 || c.ga) sr.push(['일반관리비', T.won(c.ga), '직접공사비 × ' + pct(c.r1)]);
    if (c.r2 || c.pr) sr.push(['이윤', T.won(c.pr), '직접공사비 × ' + pct(c.r2)]);
    if (c.cutAmt) sr.push(['끝수 정리', '-' + T.won(c.cutAmt), T.won(c.cut) + '원 미만 버림']);
    sr.push({ cells: ['공급가액', T.won(c.supply), d.vat === 'incl' ? '합계 − 부가가치세' : ''], bold: true });
    sr.push(['부가가치세', d.vat === 'none' ? '면세' : T.won(c.tax), d.vat === 'none' ? '' : d.vat === 'incl' ? '합계 ÷ 11' : '공급가액 × 10%']);
    sr.push({ cells: ['합계', T.won(c.total), ''], fill: th.fill, bold: true });
    var sy = 113, ey = pg.table(L, sy, sc, sr, { rh: 6.6, size: 8.8, stroke: th.line, lw: 0.2, headFill: th.fill, minSize: 6.5 });
    pg.rect(L, sy, 154, ey - sy, { stroke: th.ink, lw: 0.45 });
    var nx = L + 162, nw = W - 162, ny = sy;
    if (has(me.bank)) {
      pg.cell(nx, ny, 22, 8, '입금 계좌', { size: 8.5, bold: true, align: 'center', fill: th.fill, stroke: th.line, lw: 0.2 });
      pg.cell(nx + 22, ny, nw - 22, 8, me.bank, { size: 8.8, stroke: th.line, lw: 0.2, minSize: 6.5 });
      ny += 11;
    }
    var nh = Math.max(16, ey - ny), nl = noteLinesOf(D, d, nw - 22 - 3, 8.8, Math.max(1, Math.floor((nh - 3) / 4.4)));
    pg.cell(nx, ny, 22, nh, '비고', { size: 8.5, bold: true, align: 'center', fill: th.fill, stroke: th.line, lw: 0.2 });
    pg.rect(nx + 22, ny, nw - 22, nh, { stroke: th.line, lw: 0.2 });
    nl.forEach(function (ln, i) { pg.text(ln, nx + 23.6, ny + 5.2 + i * 4.4, { size: 8.8 }); });
    pg.text('※ 세부 내역은 다음 쪽 내역서 참조', L, 199, { size: 8, color: '#666666' });
    pageNo(pg, 0, all, PW / 2, 204);
    /* 2쪽부터: 내역서 */
    pages.forEach(function (P, pi) {
      var p2 = D.page([PW, PH]);
      p2.text('내 역 서', L2, 17, { size: 14, bold: true, spacing: 3 });
      p2.text([d.no, has(d.client.name) && d.client.name + ' ' + (d.client.honor || ''), d.title].filter(Boolean).join('  ·  '), R2, 17, { size: 8.5, color: '#666666', align: 'right' });
      p2.line(L2, 20, R2, 20, { lw: 0.4 });
      buildHead(p2, L2, top, BUILD_COLS, th);
      var rows = rowsOf(BUILD_COLS, items, P, d);
      if (d.blank !== false) padRows(rows, Math.floor((BOT - top - hh - (P.last ? rowH : 0)) / rowH + 1e-6), BUILD_COLS);
      var y = p2.table(L2, top + hh, BUILD_COLS, rows, { head: false, rh: rowH, size: 8, stroke: th.line, lw: 0.2, minSize: 5.8 });
      if (P.last) {
        var cells = ['합      계', '', T.won(c.mat), '', T.won(c.lab), '', T.won(c.exp), T.won(c.direct), ''];
        var ws = [sumW(BUILD_COLS, 0, 5)].concat(BUILD_COLS.slice(5).map(function (x) { return x.w; })), cx = L2;
        cells.forEach(function (s, i) {
          p2.cell(cx, y, ws[i], rowH, s, { size: i ? 8.2 : 8.8, bold: true, align: i ? 'right' : 'center', fill: th.fill, stroke: th.line, lw: 0.2, minSize: 6 });
          cx += ws[i];
        });
        y += rowH;
      }
      p2.rect(L2, top, W2, y - top, { stroke: th.ink, lw: 0.45 });
      pageNo(p2, pi + 1, all, PW / 2, 204);
    });
  }

  /* ───── 거래명세서: 2부·1부·월합계 ───── */
  function drawStmt(D, d, c, stamp, t, me) {
    var L = 12, W = 186, month = t.lay === 'month';
    var cols = [
      { w: 12, label: '월일', align: 'center', key: 'date' }, { w: 52, label: '품목', key: 'name' }, { w: 24, label: '규격', align: 'center', key: 'spec' },
      { w: 16, label: '수량', align: 'right', key: 'qtyu' }, { w: 22, label: '단가', align: 'right', key: 'price' }, { w: 26, label: '공급가액', align: 'right', key: 'supply' },
      { w: 21, label: '세액', align: 'right', key: 'tax' }, { w: 13, label: '비고', align: 'center', key: 'note' }
    ];
    var items = itemsOf(d, c);
    var rowH = month ? 5.4 : 6, headH = month ? 6 : 6.4, botH = 8, balH = month ? 8 : 0;
    var note = raw(d.notes).replace(/\s*\n\s*/g, ' / ');
    function capacity(H, last) { return Math.floor((H - 6 - 62 - headH - (last ? botH + balH + (note ? 6 : 0) : 0)) / rowH + 1e-6); }
    var copies = t.copies, two = copies.length === 2 && items.length <= capacity(148.5, true);
    function copy(pg, y0, H, label, thk, from, to, last, pn, pa) {
      var th = TH[thk] || TH.gray, col = th.box, fl = th.fill, R = L + W;
      pg.text('거 래 명 세 서', 105, y0 + 15, { size: 18, bold: true, align: 'center', spacing: 3, color: col });
      pg.text('(' + label + (month ? ' · 월 합계' : '') + ')', R, y0 + 15, { size: 8, align: 'right', color: col });
      pg.text('No. ' + d.no + (pa > 1 ? '   (' + pn + '/' + pa + ')' : ''), L, y0 + 15, { size: 8, color: '#444444' });
      partyBox(pg, L, y0 + 20, 92, 7.2, '공급자', me, { color: col, fill: fl, rows: 4, seal: true, stamp: stamp });
      partyBox(pg, L + 94, y0 + 20, 92, 7.2, '공급받는자', d.client, { color: col, fill: fl, rows: 4, seal: false });
      var sy = y0 + 20 + 7.2 * 4 + 2.2, dw = month ? 50 : 36;
      pg.cell(L, sy, 20, 8, month ? '거래기간' : '거래일자', { size: 8, align: 'center', fill: fl, stroke: col, lw: 0.2, color: col });
      pg.cell(L + 20, sy, dw, 8, month && has(d.period) ? d.period : dateKo(d.date), { size: 9, align: 'center', stroke: col, lw: 0.2, minSize: 6.5 });
      var tx = L + 20 + dw;
      pg.cell(tx, sy, 20, 8, '합계금액', { size: 8, align: 'center', fill: fl, stroke: col, lw: 0.2, color: col });
      pg.rect(tx + 20, sy, R - tx - 20, 8, { stroke: col, lw: 0.2 });
      var kor = korTotal(c.total), num = '(₩' + T.won(c.total) + ')', ksz = 10.5, room = R - tx - 20;
      while (ksz > 7 && D.width(kor, ksz, true) + D.width(num, 10, true) + 8 > room) ksz -= 0.5;
      pg.text(kor, tx + 23, pg.midBase(sy, 8, ksz), { size: ksz, bold: true });
      pg.text(num, R - 2.5, pg.midBase(sy, 8, 10), { size: 10, bold: true, align: 'right' });
      pg.rect(L, sy, W, 8, { stroke: col, lw: 0.45 });
      var ty = sy + 10;
      var rows = rowsOf(cols, items, { from: from, to: to }, d);
      if (d.blank !== false) padRows(rows, capacity(H, last), cols);
      var y = pg.table(L, ty, cols, rows, { rh: rowH, size: month ? 7.8 : 8.2, stroke: col, lw: 0.2, headFill: fl, headColor: col, minSize: 6 });
      if (last) {
        var cw = [18, 28, 14, 24, 18, 30, 16, 38], labels = ['공급가액', T.won(c.supply), '세액', d.vat === 'none' ? '면세' : T.won(c.tax), '합계', T.won(c.total), '인수자', ''];
        var cx = L;
        labels.forEach(function (s, i) {
          var isL = i % 2 === 0;
          pg.cell(cx, y, cw[i], botH, s, { size: isL ? 8 : 9, bold: !isL, align: isL ? 'center' : 'right', fill: isL ? fl : null, stroke: col, lw: 0.2, color: isL ? col : '#111111' });
          cx += cw[i];
        });
        pg.text('(인)', L + W - 2, pg.midBase(y, botH, 7.5), { size: 7.5, color: col, align: 'right' });
        y += botH;
        if (month) {
          var b = balance(d, c), bw = [20, 26, 22, 26, 18, 26, 16, 32], bl = ['전월 미수', T.won(b.prev), '이번 달 합계', T.won(c.total), '입금액', T.won(b.paid), '잔액', T.won(b.bal)];
          cx = L;
          bl.forEach(function (s, i) {
            var isL = i % 2 === 0;
            pg.cell(cx, y, bw[i], balH, s, { size: isL ? 8 : 9, bold: !isL || i === 6, align: isL ? 'center' : 'right', fill: isL ? fl : null, stroke: col, lw: 0.2, color: isL ? col : '#111111' });
            cx += bw[i];
          });
          y += balH;
        }
        pg.rect(L, ty, W, y - ty, { stroke: col, lw: 0.45 });
        if (note) pg.cell(L, y + 1, W, 5.5, '비고: ' + note, { size: 8, pad: 0.5, minSize: 6, lines: 1 });
      } else {
        pg.rect(L, ty, W, y - ty, { stroke: col, lw: 0.45 });
      }
    }
    if (two) {
      var pg = D.page();
      copy(pg, 0, 148.5, copies[0][0], copies[0][1], 0, items.length, true, 1, 1);
      pg.line(6, 148.5, 204, 148.5, { lw: 0.25, color: '#999999', dash: [1.5, 1.5] });
      copy(pg, 148.5, 148.5, copies[1][0], copies[1][1], 0, items.length, true, 1, 1);
      return;
    }
    copies.forEach(function (cp) {
      var parts = paginate(items.length, function (p, last) { return capacity(297, last); });
      parts.forEach(function (pt, pi) { copy(D.page(), 0, 297, cp[0], cp[1], pt.from, pt.to, pt.last, pi + 1, parts.length); });
    });
  }

  /* ───── 거래명세서: 간이형 (영수증 겸용, 한 장에 2부) ───── */
  function drawMini(D, d, c, stamp, t, me) {
    var L = 14, W = 182, R = L + W, items = itemsOf(d, c);
    var cols = [
      { w: 8, label: 'No', align: 'center', key: 'no' }, { w: 16, label: '월일', align: 'center', key: 'date' }, { w: 62, label: '품목', key: 'namespec' },
      { w: 20, label: '수량', align: 'right', key: 'qtyu' }, { w: 26, label: '단가', align: 'right', key: 'price' }, { w: 30, label: '금액', align: 'right', key: 'amt' },
      { w: 20, label: '비고', align: 'center', key: 'note' }
    ];
    var rowH = 6.2, headH = 6.6, FOOT = 30;
    function cap(H, last) { return Math.floor((H - 44 - headH - (last ? FOOT : 8)) / rowH + 1e-6); }
    var two = items.length <= cap(148.5, true);
    function copy(pg, y0, H, label, from, to, last, pn, pa) {
      pg.text('거 래 명 세 서', 105, y0 + 14, { size: 16, bold: true, align: 'center', spacing: 3 });
      pg.text('(' + label + ')', R, y0 + 14, { size: 7.5, align: 'right', color: '#555555' });
      pg.text('No. ' + d.no + (pa > 1 ? '  (' + pn + '/' + pa + ')' : ''), L, y0 + 14, { size: 7.5, color: '#555555' });
      clientName(pg, D, d, L, y0 + 24.5, 100, 12, true);
      pg.text('거래일  ' + dateDot(d.date), R, y0 + 24.5, { size: 8.6, align: 'right' });
      var s1 = '공급자  ' + (me.name || '') + (me.ceo ? '   ·   대표 ' + me.ceo : '');
      var w1 = pg.text(s1, L, y0 + 33, { size: 8.8, bold: true });
      pg.text('(인)', L + w1 + 2, y0 + 33, { size: 7.5, color: '#666666' });
      if (stamp) stampAt(pg, stamp, L + w1 + 2 + D.width('(인)', 7.5) / 2, y0 + 31.6, 12);
      pg.cell(L, y0 + 35, W, 5, [me.bizno && '등록번호 ' + fmtBiz(me.bizno), me.addr, me.tel && '전화 ' + me.tel].filter(Boolean).join('  ·  '), { size: 7.6, color: '#555555', pad: 0, minSize: 6 });
      var ty = y0 + 44;
      var rows = rowsOf(cols, items, { from: from, to: to }, d);
      if (d.blank !== false) padRows(rows, cap(H, last), cols);
      var y = pg.table(L, ty, cols, rows, { rh: rowH, size: 8.2, stroke: '#555555', lw: 0.2, headFill: '#f2f2ef', minSize: 6 });
      pg.rect(L, ty, W, y - ty, { stroke: '#111111', lw: 0.45 });
      if (last) {
        y += 2;
        pg.cell(L, y, 28, 9, '합계금액', { size: 9, bold: true, align: 'center', fill: '#f2f2ef', stroke: '#333333', lw: 0.25 });
        pg.rect(L + 28, y, W - 28, 9, { stroke: '#333333', lw: 0.25 });
        var num = '₩' + T.won(c.total), kor = korTotal(c.total);
        pg.cell(L + 31, y, W - 28 - 6 - D.width(num, 11, true) - 4, 9, kor, { size: 9.5, bold: true, pad: 0, minSize: 7 });
        pg.text(num, R - 3, pg.midBase(y, 9, 11), { size: 11, bold: true, align: 'right' });
        pg.rect(L, y, W, 9, { stroke: '#111111', lw: 0.45 });
        var vt = d.vat === 'none' ? '면세' : '공급가액 ' + T.won(c.supply) + '  +  세액 ' + T.won(c.tax) + (d.vat === 'incl' ? '  (부가세 포함 금액)' : '');
        pg.text(vt, R, y + 14, { size: 8, color: '#555555', align: 'right' });
        if (raw(d.notes)) pg.cell(L, y + 10.5, W - 90, 5, '비고: ' + raw(d.notes).replace(/\s*\n\s*/g, ' / '), { size: 7.8, pad: 0, minSize: 6, lines: 1 });
        pg.text('위 금액을 정히 ' + (d.recv === 'recv' ? '영수' : '청구') + '함.', 105, y + 22, { size: 10.5, bold: true, align: 'center', spacing: 1 });
      }
    }
    if (two) {
      var pg = D.page();
      copy(pg, 0, 148.5, '공급자 보관용', 0, items.length, true, 1, 1);
      pg.line(6, 148.5, 204, 148.5, { lw: 0.25, color: '#999999', dash: [1.5, 1.5] });
      copy(pg, 148.5, 148.5, '공급받는자 보관용', 0, items.length, true, 1, 1);
      return;
    }
    ['공급자 보관용', '공급받는자 보관용'].forEach(function (lb) {
      var parts = paginate(items.length, function (p, last) { return cap(297, last); });
      parts.forEach(function (pt, pi) { copy(D.page(), 0, 297, lb, pt.from, pt.to, pt.last, pi + 1, parts.length); });
    });
  }

  var DRAW = { classic: drawClassic, modern: drawModern, letter: drawLetter, simple: drawSimple, en: drawEn, build: drawBuild, stmt: drawStmt, month: drawStmt, mini: drawMini };
  /* preview: 미리보기는 우리 회사 상호가 없어도 그려요 (자리에 "(우리 회사 상호)") */
  function buildPdf(preview) {
    var c = check(!!preview);
    if (!c) return Promise.resolve(null);
    var d = clone(doc), t = tplOf(d), me = raw(db.me.name) ? db.me : Object.assign({}, db.me, { name: '(우리 회사 상호)' });
    return T.paper(el).then(function (K) {
      return K.create({ title: docTitle(d) + ' ' + d.no, author: me.name || '', subject: (d.client.name || '') + ' ' + docTitle(d) });
    }).then(function (D) {
      var st = d.stamp !== false && db.me.stamp ? D.pdf.embedPng(dataBytes(db.me.stamp)) : Promise.resolve(null);
      return st.then(function (stamp) {
        DRAW[t.lay](D, d, c, stamp, t, me);
        return D.save();
      });
    });
  }

  /* ───── 엑셀 ───── */
  function colL(i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  function xCols(d) {
    var m = modeOf(d), en = isEn(d), stmt = d.kind === 'stmt', dec = curOf(d).dec;
    var nf = dec ? '#,##0.00' : '#,##0', pf = dec ? '#,##0.00##' : '#,##0.##', RN = d.round === 'round' ? 'ROUND' : 'TRUNC';
    if (m === 'build') {
      var A = function (k, u) { return function (C, r) { return 'ROUND(' + C.qty + r + '*' + C[u] + r + ',0)'; }; };
      return [
        { k: 'no', h: 'No', w: 5, al: 'center' }, { k: 'name', h: '품명', w: 22 }, { k: 'spec', h: '규격', w: 13, al: 'center' }, { k: 'unit', h: '단위', w: 6, al: 'center' },
        { k: 'qty', h: '수량', w: 7, al: 'right', fmt: '#,##0.####' },
        { k: 'mat', h: '재료비 단가', w: 11, al: 'right', fmt: '#,##0' }, { k: 'matA', h: '재료비 금액', w: 12, al: 'right', fmt: '#,##0', f: A('matA', 'mat'), sum: 1 },
        { k: 'lab', h: '노무비 단가', w: 11, al: 'right', fmt: '#,##0' }, { k: 'labA', h: '노무비 금액', w: 12, al: 'right', fmt: '#,##0', f: A('labA', 'lab'), sum: 1 },
        { k: 'exp', h: '경비 단가', w: 10, al: 'right', fmt: '#,##0' }, { k: 'expA', h: '경비 금액', w: 11, al: 'right', fmt: '#,##0', f: A('expA', 'exp'), sum: 1 },
        { k: 'sum', h: '합계 금액', w: 13, al: 'right', fmt: '#,##0', f: function (C, r) { return C.matA + r + '+' + C.labA + r + '+' + C.expA + r; }, v: 'amt', sum: 1 },
        { k: 'note', h: '비고', w: 10, al: 'center' }
      ];
    }
    var amt = m === 'svc' ? function (C, r) { return 'ROUND(' + C.qty + r + '*' + C.qty2 + r + '*' + C.price + r + ',' + dec + ')'; } : function (C, r) { return 'ROUND(' + C.qty + r + '*' + C.price + r + ',' + dec + ')'; };
    var sup = { k: 'supply', h: en ? 'Amount' : '공급가액', w: 14, al: 'right', fmt: nf, v: 'supply', sum: 1, f: function (C, r) { return d.vat === 'incl' ? amt(C, r) + '-' + C.tax + r : amt(C, r); } };
    var tax = { k: 'tax', h: en ? 'VAT' : '세액', w: 12, al: 'right', fmt: nf, v: 'tax', sum: 1, f: function (C, r) {
      if (d.vat === 'none') return null;
      return d.vat === 'incl' ? RN + '(' + amt(C, r) + '/11,' + dec + ')' : RN + '(' + C.supply + r + '/10,' + dec + ')';
    } };
    if (m === 'svc') return [
      { k: 'no', h: 'No', w: 5, al: 'center' }, { k: 'name', h: '구분', w: 15 }, { k: 'spec', h: '내용', w: 24 },
      { k: 'qty', h: '인원', w: 7, al: 'right', fmt: '#,##0.##' }, { k: 'qty2', h: '기간', w: 7, al: 'right', fmt: '#,##0.##' }, { k: 'unit2', h: '단위', w: 6, al: 'center' },
      { k: 'price', h: '단가', w: 13, al: 'right', fmt: pf }, sup, tax, { k: 'note', h: '비고', w: 11, al: 'center' }
    ];
    return [
      { k: 'no', h: stmt ? '월일' : en ? 'No.' : 'No', w: 7, al: 'center' }, { k: 'name', h: en ? 'Description' : '품목', w: 26 },
      { k: 'spec', h: en ? 'Specification' : '규격', w: 13, al: 'center' }, { k: 'qty', h: en ? "Q'ty" : '수량', w: 8, al: 'right', fmt: '#,##0.####' },
      { k: 'unit', h: en ? 'Unit' : '단위', w: 7, al: 'center' }, { k: 'price', h: en ? 'Unit Price' : '단가', w: 13, al: 'right', fmt: pf }, sup, tax,
      { k: 'note', h: en ? 'Remarks' : '비고', w: 13, al: 'center' }
    ];
  }
  function buildXlsx() {
    var c = check();
    if (!c) return Promise.resolve(null);
    var d = clone(doc), me = db.me, t = tplOf(d), m = modeOf(d), en = isEn(d), cur = curOf(d), dec = cur.dec, stmt = d.kind === 'stmt';
    var thk = t.th || (t.copies ? t.copies[t.copies.length - 1][1] : 'mono'), th = TH[thk] || TH.mono;
    var FILL = 'FF' + th.fill.slice(1).toUpperCase(), INK = 'FF' + th.ink.slice(1).toUpperCase();
    var nf = dec ? '#,##0.00' : '#,##0';
    return T.exceljs(el).then(function (X) {
      var wb = new X.Workbook();
      wb.creator = '직장인 생활백서'; wb.created = new Date();
      var ws = wb.addWorksheet(en ? 'Quotation' : KIND[d.kind], {
        pageSetup: { paperSize: 9, orientation: m === 'build' ? 'landscape' : 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true,
          margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 } },
        views: [{ showGridLines: false }]
      });
      var F = en ? 'Arial' : '맑은 고딕';
      var thin = { style: 'thin', color: { argb: 'FF666666' } };
      var box = { top: thin, left: thin, bottom: thin, right: thin };
      var grey = { type: 'pattern', pattern: 'solid', fgColor: { argb: FILL } };
      function cell(ref, v, o) {
        o = o || {};
        var cl = ws.getCell(ref);
        cl.value = v;
        cl.font = { name: F, size: o.size || 10, bold: !!o.bold, color: o.color ? { argb: o.color } : undefined };
        cl.alignment = { horizontal: o.align || 'left', vertical: 'middle', wrapText: !!o.wrap, shrinkToFit: !!o.shrink };
        if (o.fill) cl.fill = grey;
        if (o.fmt) cl.numFmt = o.fmt;
        return cl;
      }
      function merge(a, b, v, o) {
        if (a !== b) ws.mergeCells(a + ':' + b);
        var cl = cell(a, v, o);
        if (o && o.border) {
          var r1 = ws.getCell(a), r2 = ws.getCell(b);
          for (var r = r1.row; r <= r2.row; r++) for (var cc = r1.col; cc <= r2.col; cc++) {
            var x = ws.getCell(r, cc); x.border = box; if (o.fill) x.fill = grey;
          }
        }
        return cl;
      }
      var cols = xCols(d), n = cols.length, C = {}, LAST = colL(n - 1), mid = Math.floor(n / 2);
      cols.forEach(function (cl, i) { C[cl.k] = colL(i); });
      ws.columns = cols.map(function (cl) { return { width: cl.w }; });
      var title = en ? 'QUOTATION' : stmt ? '거 래 명 세 서' : m === 'build' ? '공 사 견 적 서' : '견 적 서';
      merge('A1', LAST + '2', title, { size: 22, bold: true, align: 'center', color: INK });
      ws.getRow(1).height = 22; ws.getRow(2).height = 22;
      for (var ci = 0; ci < n; ci++) ws.getCell(colL(ci) + '2').border = { bottom: { style: 'double', color: { argb: INK } } };
      var r0 = 4;
      /* 사업자 칸: 세로 제목 열 V, 항목 열 K, 값 열 A~B */
      function party(V, K, A, B, lab, p, seal, rowStart, rows) {
        merge(V + rowStart, V + (rowStart + rows - 1), lab.split('').join('\n'), { size: 9.5, bold: true, align: 'center', wrap: true, fill: true, border: true, color: INK });
        var defs = [['등록번호', fmtBiz(p.bizno)], ['상호', p.name], ['주소', p.addr], ['업태·종목', [p.type, p.item].filter(Boolean).join(' / ')], ['연락처', contact(p)]].slice(0, rows);
        defs.forEach(function (df, i) {
          var r = rowStart + i;
          cell(K + r, df[0], { size: 9, align: 'center', fill: true }).border = box;
          var v = df[1] || '';
          if (df[0] === '상호' && (p.ceo || seal)) v = v + '   (대표 ' + (p.ceo || '') + ')' + (seal ? '  (인)' : '');
          merge(A + r, B + r, v, { size: df[0] === '상호' ? 10 : 9, bold: df[0] === '상호' || df[0] === '등록번호', shrink: true, border: true });
          ws.getRow(r).height = 21;
        });
      }
      function enParty(V, K, A, B, lab, p, rowStart) {
        merge(V + rowStart, V + (rowStart + 4), lab, { size: 9.5, bold: true, align: 'center', fill: true, border: true });
        [['Company', p.name], ['Attn.', p.person || p.ceo], ['Address', p.addr], ['Tel / Fax', [p.tel, p.fax].filter(Boolean).join(' / ')], ['E-mail', p.email]].forEach(function (df, i) {
          var r = rowStart + i;
          cell(K + r, df[0], { size: 9, align: 'center', fill: true }).border = box;
          merge(A + r, B + r, df[1] || '', { size: i ? 9 : 10, bold: !i, shrink: true, border: true });
          ws.getRow(r).height = 21;
        });
      }
      var L1 = colL(1), Lm1 = colL(mid - 1), M = colL(mid), M1 = colL(mid + 1), M2 = colL(mid + 2), rowsN = 5;
      if (stmt) {
        party('A', L1, colL(2), Lm1, '공급자', me, true, r0, 4);
        party(M, M1, M2, LAST, '공급받는자', d.client, false, r0, 4);
        rowsN = 4;
      } else if (en) {
        enParty('A', L1, colL(2), Lm1, 'TO', d.client, r0);
        enParty(M, M1, M2, LAST, 'FROM', Object.assign({}, me, { person: me.ceo ? me.ceo + ' (CEO)' : '' }), r0);
        rowsN = 5;
      } else {
        cell('A' + r0, '문서번호', { size: 9, color: 'FF666666' }); merge(L1 + r0, Lm1 + r0, d.no, { size: 10 });
        cell('A' + (r0 + 1), '견적일자', { size: 9, color: 'FF666666' }); merge(L1 + (r0 + 1), Lm1 + (r0 + 1), dateKo(d.date), { size: 10 });
        merge('A' + (r0 + 2), Lm1 + (r0 + 2), (d.client.name || '') + '  ' + (d.client.honor || ''), { size: 14, bold: true });
        for (var li = 0; li < mid; li++) ws.getCell(colL(li) + (r0 + 2)).border = { bottom: thin };
        merge('A' + (r0 + 3), Lm1 + (r0 + 3), m === 'build' ? (d.site ? '공사 장소: ' + d.site : '') : d.client.person ? '참조: ' + d.client.person : '', { size: 10, shrink: true });
        merge('A' + (r0 + 4), Lm1 + (r0 + 4), (d.title ? (m === 'build' ? '공사명: ' : m === 'svc' ? '용역명: ' : '건명: ') + d.title + '   ' : '') + '아래와 같이 견적합니다.', { size: 10, shrink: true });
        party(M, M1, M2, LAST, '공급자', me, true, r0, 5);
      }
      var tr = r0 + rowsN + 1;
      merge('A' + tr, L1 + tr, en ? 'TOTAL AMOUNT' : '합계금액 ' + vatNote(d), { size: 10, bold: true, align: 'center', fill: true, border: true, shrink: true });
      ws.getRow(tr).height = 26;
      /* 품목 표 */
      var hr = tr + 2;
      cols.forEach(function (cl, i) { cell(colL(i) + hr, cl.h, { size: 9.5, bold: true, align: 'center', fill: true, wrap: true }).border = box; });
      ws.getRow(hr).height = m === 'build' ? 30 : 20;
      var items = itemsOf(d, c), fr = hr + 1;
      items.forEach(function (x, i) {
        var r = fr + i, it = x.it, l = x.l;
        cols.forEach(function (cl) {
          var ref = cl.k, v;
          if (cl.f) { var fx = cl.f(C, r); v = fx == null ? 0 : { formula: fx, result: l[cl.v || cl.k] }; }
          else if (ref === 'no') v = stmt ? (it.date || '') : i + 1;
          else if (ref === 'qty') v = l.qty;
          else if (ref === 'qty2') v = l.qty2;
          else if (ref === 'price') v = l.price;
          else if (ref === 'mat' || ref === 'lab' || ref === 'exp') v = l[ref] || null;
          else v = it[ref] || '';
          cell(C[cl.k] + r, v, { size: cl.k === 'name' ? 9.5 : 9, align: cl.al, fmt: cl.fmt, shrink: !cl.fmt && cl.k !== 'no' }).border = box;
        });
        ws.getRow(r).height = 19;
      });
      var blanks = d.blank !== false ? Math.max(0, 12 - items.length) : 0;
      for (var b = 0; b < blanks; b++) {
        var rr = fr + items.length + b;
        for (var bi = 0; bi < n; bi++) ws.getCell(colL(bi) + rr).border = box;
        ws.getRow(rr).height = 19;
      }
      var lr = fr + items.length + blanks - 1, sr = lr + 1;
      var first = 0;
      while (first < n && !cols[first].sum) first++;
      merge('A' + sr, colL(first - 1) + sr, en ? 'TOTAL' : m === 'build' ? '직접공사비 계' : '합        계', { size: 10, bold: true, align: 'center', fill: true, border: true });
      for (var si = first; si < n; si++) {
        var cl2 = cols[si], ref2 = colL(si) + sr;
        if (cl2.sum) cell(ref2, { formula: 'SUM(' + colL(si) + fr + ':' + colL(si) + lr + ')', result: cl2.k === 'supply' ? c.supply : cl2.k === 'tax' ? c.tax : cl2.k === 'sum' ? c.direct : c[cl2.k.slice(0, 3)] }, { size: 10, bold: true, align: 'right', fmt: cl2.fmt, fill: true }).border = box;
        else cell(ref2, '', { fill: true }).border = box;
      }
      ws.getRow(sr).height = 21;
      var totRef;
      var y = sr + 1;
      if (m === 'build') {
        /* 요약: 일반관리비·이윤(요율 칸을 고치면 다시 계산), 끝수 정리, 공급가액, 부가세, 합계 */
        var iS = cols.length - 2, S = colL(iS), K2 = colL(iS - 1), labTo = colL(iS - 2), Dref = S + sr;
        var RN = d.round === 'round' ? 'ROUND' : 'TRUNC';
        var line = function (label, rateVal, rateFmt, formula, result, bold) {
          merge('A' + y, labTo + y, label, { size: 9.5, bold: bold, align: 'right', fill: true, border: true });
          cell(K2 + y, rateVal, { size: 9.5, align: 'center', fmt: rateFmt }).border = box;
          cell(S + y, { formula: formula, result: result }, { size: 10, bold: bold, align: 'right', fmt: '#,##0' }).border = box;
          cell(colL(iS + 1) + y, '', {}).border = box;
          ws.getRow(y).height = 20;
          return S + (y++);
        };
        var gaR = line('일반관리비 (직접공사비 × 요율)', c.r1 / 100, '0.##%', 'TRUNC(ROUND(' + Dref + '*' + K2 + y + ',6),0)', c.ga);
        var prR = line('이윤 (직접공사비 × 요율)', c.r2 / 100, '0.##%', 'TRUNC(ROUND(' + Dref + '*' + K2 + y + ',6),0)', c.pr);
        var subE = Dref + '+' + gaR + '+' + prR;
        var cutR = line('끝수 정리 (단위 미만 버림)', c.cut || 0, '#,##0"원"', 'IF(' + K2 + y + '>0,-MOD(' + subE + ',' + K2 + y + '),0)', -c.cutAmt);
        var baseE = '(' + subE + '+' + cutR + ')';
        var supR, taxR;
        if (d.vat === 'incl') {
          taxR = S + (y + 1);
          supR = line('공급가액', '', null, baseE + '-' + taxR, c.supply, true);
          line('부가가치세', '', null, RN + '(' + baseE + '/11,0)', c.tax);
        } else {
          supR = line('공급가액', '', null, baseE, c.supply, true);
          taxR = line('부가가치세', '', null, d.vat === 'none' ? '0' : RN + '(' + supR + '/10,0)', c.tax);
        }
        totRef = line('합계', '', null, supR + '+' + taxR, c.total, true);
      } else totRef = C.supply + sr + '+' + C.tax + sr;
      /* 합계금액 칸: 한글 금액(한국어 엑셀의 NUMBERSTRING, 없으면 숫자) + 숫자 */
      var kTo = colL(n - 3), nFrom = colL(n - 2);
      if (en) merge(colL(2) + tr, kTo + tr, enSay(c.total, d), { size: 10, bold: true, border: true, shrink: true });
      else merge(colL(2) + tr, kTo + tr, { formula: 'IFERROR("일금 "&NUMBERSTRING(' + totRef + ',1)&"원정","일금 "&TEXT(' + totRef + ',"#,##0")&"원정")', result: korTotal(c.total) }, { size: 13, bold: true, border: true, shrink: true });
      merge(nFrom + tr, LAST + tr, { formula: totRef, result: c.total }, { size: 12, bold: true, align: 'right', fmt: en ? '"' + cur.sym.trim() + ' "' + nf : '"(₩"#,##0")"', border: true });
      /* 아래 조건·비고 */
      y++;
      var vTo = colL(1), vFrom = colL(2);
      var conds = stmt ? [['입금 계좌', me.bank]] : en ? [['Validity', d.valid], ['Delivery', d.due], ['Payment', d.pay], ['Bank', me.bank]] : condsOf(d, me);
      conds.filter(function (x) { return has(x[1]); }).forEach(function (cd) {
        merge('A' + y, vTo + y, cd[0], { size: 9.5, bold: true, align: 'center', fill: true, border: true });
        merge(vFrom + y, LAST + y, cd[1], { size: 9.5, border: true, shrink: true });
        ws.getRow(y).height = 20; y++;
      });
      if (stmt && tplOf(d).lay === 'month') {
        var bb = balance(d, c);
        [['거래기간', d.period || dateKo(d.date)], ['전월 미수', bb.prev], ['입금액', bb.paid], ['잔액', { formula: vFrom + (y + 1) + '+(' + totRef + ')-' + vFrom + (y + 2), result: bb.bal }]].forEach(function (cd, i) {
          merge('A' + y, vTo + y, cd[0], { size: 9.5, bold: true, align: 'center', fill: true, border: true });
          merge(vFrom + y, LAST + y, cd[1], { size: 9.5, bold: i === 3, border: true, align: i ? 'left' : 'left', fmt: i ? '#,##0' : undefined });
          ws.getRow(y).height = 20; y++;
        });
      }
      if (raw(d.notes)) {
        var nl = String(d.notes).split('\n').length;
        merge('A' + y, vTo + (y + Math.max(1, nl) - 1), en ? 'Remarks' : '비고', { size: 9.5, bold: true, align: 'center', fill: true, border: true });
        merge(vFrom + y, LAST + (y + Math.max(1, nl) - 1), d.notes, { size: 9.5, wrap: true, border: true });
        y += nl;
      }
      if (stmt) {
        y++;
        if (tplOf(d).lay === 'mini') { merge('A' + y, LAST + y, '위 금액을 정히 ' + (d.recv === 'recv' ? '영수' : '청구') + '함.', { size: 11, bold: true, align: 'center' }); y++; }
        merge(colL(n - 4) + y, colL(n - 3) + y, '인수자', { size: 9.5, align: 'center', fill: true, border: true });
        merge(nFrom + y, LAST + y, '(인)', { size: 9.5, align: 'right', border: true });
        ws.getRow(y).height = 24;
      }
      /* 도장: 공급자 상호 줄의 "(인)" 자리에 걸치게 */
      if (d.stamp !== false && me.stamp) {
        var id = wb.addImage({ base64: me.stamp, extension: 'png' });
        ws.addImage(id, { tl: { col: stmt ? mid - 1.45 : n - 0.7, row: r0 - 0.55 }, ext: { width: 56, height: 56 } });
      }
      ws.pageSetup.printArea = 'A1:' + LAST + Math.max(y, sr);
      return wb.xlsx.writeBuffer();
    });
  }

  /* ───── 단추 ───── */
  var busy = false;
  function run(btn, label, fn) {
    if (busy) return;
    busy = true; T.busy(btn, true, label);
    T.msg(el, label, 'busy');
    return Promise.resolve().then(fn).then(function (r) {
      return r;
    }, function (e) {
      if (w.console) console.error(e);
      T.msg(el, (e && e.known) ? e.message : '만들지 못했어요. 페이지를 새로고침한 뒤 다시 해 주세요.', 'error');
    }).then(function (r) { busy = false; T.busy(btn, false); return r; });
  }
  $('[data-pdf]').addEventListener('click', function () {
    var btn = this;
    run(btn, 'PDF를 만들고 있어요…', function () {
      return buildPdf().then(function (bytes) {
        if (!bytes) return;
        T.save(new Blob([bytes], { type: 'application/pdf' }), fileName('pdf'));
        T.msg(el, 'PDF를 저장했어요: ' + fileName('pdf'), 'ok');
        keepDoc();
      });
    });
  });
  $('[data-xlsx]').addEventListener('click', function () {
    var btn = this;
    run(btn, '엑셀을 만들고 있어요…', function () {
      return buildXlsx().then(function (buf) {
        if (!buf) return;
        T.save(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), fileName('xlsx'));
        T.msg(el, '엑셀을 저장했어요: ' + fileName('xlsx'), 'ok');
        keepDoc();
      });
    });
  });
  $('[data-print]').addEventListener('click', function () {
    var btn = this, win = null;
    if (!check()) return;
    try { win = w.open('', '_blank'); } catch (e) { win = null; }
    if (win) { try { win.document.title = '인쇄 준비 중'; win.document.body.innerHTML = '<p style="font:16px sans-serif;padding:24px">인쇄할 PDF를 만들고 있어요…</p>'; } catch (e) {} }
    run(btn, 'PDF를 만들고 있어요…', function () {
      return buildPdf().then(function (bytes) {
        if (!bytes) { if (win) win.close(); return; }
        var url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
        if (win) { win.location.href = url; T.msg(el, '새 창에 PDF를 열었어요. 그 창에서 인쇄 단추를 눌러 주세요.', 'ok'); }
        else { T.save(new Blob([bytes], { type: 'application/pdf' }), fileName('pdf')); T.msg(el, '팝업이 막혀 있어서 PDF를 내려받았어요. 받은 파일을 열어 인쇄해 주세요.', 'ok'); }
        setTimeout(function () { URL.revokeObjectURL(url); }, 120000);
        keepDoc();
      });
    });
  });
  var pv = $('[data-preview]');
  function hidePreview() { pv.hidden = true; pv.innerHTML = ''; }
  $('[data-view]').addEventListener('click', function () {
    var btn = this;
    run(btn, '미리보기를 그리고 있어요…', function () {
      return buildPdf(true).then(function (bytes) {
        if (!bytes) return;
        return T.pdfjs(el).then(function (pj) { return pj.open(bytes); }).then(function (pdf) {
          pv.innerHTML = ''; pv.hidden = false;
          var chain = Promise.resolve();
          for (var i = 1; i <= pdf.numPages; i++) {
            (function (n) {
              chain = chain.then(function () { return pdf.getPage(n); }).then(function (page) {
                return T.renderPage(page, 2, 0, 2000);
              }).then(function (cv) {
                cv.className = 'qt-page'; pv.appendChild(cv);
              });
            })(i);
          }
          return chain.then(function () {
            T.closePdf(pdf);
            T.msg(el, '미리보기예요 (' + pv.children.length + '쪽). 마음에 들면 "PDF 저장"을 눌러 주세요.' + (raw(db.me.name) ? '' : ' 우리 회사 정보는 "보내는 곳" 칸에 적어 주세요.'), 'ok');
            pv.scrollIntoView({ behavior: 'smooth', block: 'start' });
          });
        });
      });
    });
  });

  fill();
  if (!db.me.name) $('[data-me-box]').open = true;
  /* 폭이 바뀌면 품목 칸 모양 다시 정하기. 높이가 안 바뀌는 맨 위 탭 줄을 지켜봐요(품목 칸 모양이 바뀌어도 다시 불리지 않게) */
  var ro = w.ResizeObserver ? new w.ResizeObserver(function () { layoutRows(); }) : null;
  if (ro) ro.observe($('[data-qt-top]')); else w.addEventListener('resize', layoutRows);
  /* 글꼴·라이브러리를 미리 받아 두면 첫 PDF 가 빨라요 */
  var warm = setTimeout(function () { T.paper(el).catch(function () {}); }, 1500);

  return function () {
    clearTimeout(warm); clearTimeout(saveTimer); persist(true);
    if (ro) ro.disconnect(); else w.removeEventListener('resize', layoutRows);
  };
});
