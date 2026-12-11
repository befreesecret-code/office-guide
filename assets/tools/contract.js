/* 근로계약서 만들기 (도구 id: contract)

   - 우리 회사 정보·도장·보관함은 이 기기(localStorage 'officeGuide.tool.contract.v1')에만 저장해요.
     견적서 도구(quote.v1)에 적어 둔 우리 회사 정보가 있으면 한 번에 불러올 수 있어요.
   - 양식 10가지(TPLS). 고용노동부 표준근로계약서 5가지(기간 없음·기간 있음·단시간·연소·건설일용)의 순서와 문구를 따르고,
     일용직·연봉제·수습·촉탁·한영 병기는 같은 틀에 필요한 조항을 더했어요. 모양은 글 모양(std)·표 모양(box) 두 가지.
   - 계약서 내용은 model() 이 한 번 만들고, PDF(paper.js)와 워드(.docx, JSZip)가 같은 내용을 그려요.
     칸을 비워 두면 그 자리를 빈칸으로 남겨요(종이에 손으로 적을 수 있게).
   - 법 기준 점검(checks): 최저임금(2026년 10,320원 · 2027년 10,700원), 근로시간·쉬는 시간, 주휴일, 연소근로자, 기간제 2년,
     수습 감액, 고정연장근로수당. 상시 5명 미만이면 적용되지 않는 규정(근로기준법 시행령 별표 1, 기간제법 시행령 별표 1)은 빼고 봐요.
   - "서명하러 가기": 만든 PDF 를 sessionStorage('officeGuide.handoff.sign')에 넣고 PDF 서명 도구로 옮겨요. 서명 도구가 열면서 지워요.
   - 양식 그림(assets/tools/thumbs/<양식>.png)은 예시 내용으로 만든 PDF 첫 쪽이에요. 모양을 바꾸면 다시 찍어요. */
OGT.def('contract', function (el, T) {
  'use strict';
  var w = window;
  var $ = function (s, b) { return T.$(s, b || el); };
  var $$ = function (s, b) { return T.$$(s, b || el); };
  var store = T.store('contract.v1');
  var TODAY = T.today();
  var db = store.get({}) || {};
  if (!Array.isArray(db.docs)) db.docs = [];
  if (!db.me || typeof db.me !== 'object') db.me = {};
  if (db.me.size !== '4') db.me.size = '5';

  var DAYS = ['월', '화', '수', '목', '금', '토', '일'];
  var DAYS_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  var DAYS_FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  var MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  /* 최저임금 (시간급, 원) — 고용노동부 고시. 2027년 값은 2026년 8월 5일 고시 */
  var MINW = { 2024: 9860, 2025: 10030, 2026: 10320, 2027: 10700 };
  var MINW_LAST = 2027;
  var OT_NAME = /연장|야간|휴일|시간외|초과|OT|연차/i;      /* 최저임금·통상임금 계산에서 빼는 수당 */
  var ON = '■', OFF = '□';

  /* ───── 양식 ─────
     end: no(끝나는 날 없음) · req(꼭 적기) · opt(적어도 되고 안 적어도 됨) / week: 요일별 시간표 / prob: opt(켜고 끄기) · on(늘 켜짐)
     annual: 연봉 구성표 / build: 건설 수당 / daily: 주휴일 "해당자에 한함" / youth: 연소근로자 / senior: 촉탁 / en: 한영 병기 */
  var TPLS = [
    { id: 'c-regular', name: '정규직', title: '근로계약서', sub: '(기간의 정함이 없는 경우)', end: 'no', prob: 'opt' },
    { id: 'c-fixed', name: '계약직', title: '근로계약서', sub: '(기간의 정함이 있는 경우)', end: 'req', prob: 'opt' },
    { id: 'c-part', name: '단시간·알바', title: '단시간근로자 근로계약서', end: 'opt', week: true },
    { id: 'c-youth', name: '연소근로자', title: '연소근로자(18세 미만인 자) 근로계약서', end: 'opt', youth: true },
    { id: 'c-build', name: '건설일용', title: '건설일용근로자 근로계약서', end: 'opt', build: true, daily: true },
    { id: 'c-daily', name: '일용직', title: '일용근로자 근로계약서', end: 'opt', daily: true },
    { id: 'c-annual', name: '연봉제', title: '연봉근로계약서', end: 'no', annual: true, prob: 'opt' },
    { id: 'c-prob', name: '수습 포함', title: '근로계약서', sub: '(수습기간 포함)', end: 'no', prob: 'on' },
    { id: 'c-senior', name: '촉탁직', title: '촉탁직 근로계약서', sub: '(정년 후 재고용)', end: 'req', senior: true },
    { id: 'c-en', name: '한영 병기', title: '근로계약서', sub: 'Employment Contract', end: 'opt', prob: 'opt', en: true }
  ];
  var TPL = {};
  TPLS.forEach(function (t) { TPL[t.id] = t; });
  function tplOf(d) { return TPL[d.tpl] || TPL['c-regular']; }
  function probOn(d) { var t = tplOf(d); return t.prob === 'on' || (t.prob === 'opt' && d.prob === true); }
  function raw(v) { return String(v == null ? '' : v).trim(); }
  function has(v) { return raw(v) !== ''; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* ───── 문서 ───── */
  function blankWeek() { var a = []; for (var i = 0; i < 7; i++) a.push({ on: false, s: '', e: '', b1: '', b2: '' }); return a; }
  function defComp() {
    return [
      { name: '기본급', amt: '', note: '월 소정근로시간 209시간 기준(주휴 포함)' },
      { name: '고정연장근로수당', amt: '', note: '월 10시간분 (통상시급 × 1.5)' },
      { name: '식대', amt: '', note: '' }
    ];
  }
  function newId() { return 'c' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36); }
  function blank(tpl) {
    var t = TPL[tpl] || TPL[db.tpl] || TPL['c-regular'];
    var d = {
      id: newId(), tpl: t.id, look: db.look === 'box' ? 'box' : 'std', date: TODAY,
      emp: { name: '', birth: '', addr: '', tel: '' }, start: '', end: '', yr1: '', yr2: '', place: '', job: '',
      t1: '09:00', t2: '18:00', b1: '12:00', b2: '13:00',
      days: [true, true, true, true, true, false, false], hol: '6', week: blankWeek(),
      payType: t.week ? 'hour' : t.daily ? 'day' : 'month', pay: '', allow: [], comp: defComp(), otH: '',
      bld: { ot: '', otH: '', nt: '', ntH: '', hd: '', hdH: '' },
      bonus: 'no', bonusText: '', otRate: '50', cycle: 'month', payDay: '10일', method: 'bank',
      prob: t.prob === 'on', probM: '3', probRate: '100',
      famCert: 'yes', consent: 'yes', g: { name: '', rel: '', birth: '', tel: '', addr: '' }, gPage: true,
      ins: { emp: true, acc: true, pen: true, hea: true },
      ex: { secret: false, privacy: false, remote: false, notice: false, deduct: false }, exText: '',
      copies: '2', stamp: true
    };
    if (t.daily) d.ins = { emp: true, acc: true, pen: false, hea: false };
    return d;
  }
  /* 예전에 저장한 문서도 열 수 있게: 빠진 칸은 기본값으로 */
  function fixDoc(d) {
    var b = blank(d && d.tpl);
    if (!d || typeof d !== 'object') return b;
    Object.keys(b).forEach(function (k) {
      if (d[k] == null) d[k] = b[k];
      else if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k])) {
        if (typeof d[k] !== 'object' || Array.isArray(d[k])) d[k] = b[k];
        else Object.keys(b[k]).forEach(function (kk) { if (d[k][kk] == null) d[k][kk] = b[k][kk]; });
      }
    });
    if (!TPL[d.tpl]) d.tpl = 'c-regular';
    if (!Array.isArray(d.days) || d.days.length !== 7) d.days = b.days;
    d.days = d.days.map(function (x) { return x === true; });
    if (!Array.isArray(d.week) || d.week.length !== 7) d.week = blankWeek();
    d.week = d.week.map(function (x) { x = x && typeof x === 'object' ? x : {}; return { on: x.on === true, s: x.s || '', e: x.e || '', b1: x.b1 || '', b2: x.b2 || '' }; });
    ['allow', 'comp'].forEach(function (k) {
      if (!Array.isArray(d[k])) d[k] = b[k];
      d[k] = d[k].filter(function (r) { return r && typeof r === 'object'; });
    });
    if (d.look !== 'box') d.look = 'std';
    if (d.copies !== '1') d.copies = '2';
    if (!d.id) d.id = newId();
    return d;
  }
  var doc = fixDoc(db.draft && db.draft.emp ? db.draft : blank(db.tpl));

  var saveTimer = 0;
  function persist(now) {
    clearTimeout(saveTimer);
    var go = function () {
      db.draft = doc;
      if (!store.set(db)) T.msg(el, '이 브라우저에 저장하지 못했어요(저장 공간이 꽉 찼거나 사생활 보호 모드). 계약서는 PDF·워드로 받아 두세요.', 'error');
    };
    if (now) go(); else saveTimer = setTimeout(go, 400);
  }

  /* ───── 날짜·시간·돈 글자 ───── */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? [+m[1], +m[2], +m[3]] : null; }
  function dK(s, blank) { var p = ymd(s); return p ? p[0] + '년 ' + p[1] + '월 ' + p[2] + '일' : (blank != null ? blank : '        년      월      일'); }
  function dE(s) { var p = ymd(s); return p ? MON[p[1] - 1] + ' ' + p[2] + ', ' + p[0] : '______________'; }
  function dDot(s) { var p = ymd(s); return p ? p[0] + '.' + pad2(p[1]) + '.' + pad2(p[2]) : ''; }
  function mins(s) { var m = /^(\d{1,2}):(\d{2})/.exec(s || ''); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : NaN; }
  function tK(s) { var v = mins(s); return isNaN(v) ? '      시      분' : pad2(Math.floor(v / 60)) + '시 ' + pad2(v % 60) + '분'; }
  function tE(s) { var v = mins(s); return isNaN(v) ? '__:__' : pad2(Math.floor(v / 60)) + ':' + pad2(v % 60); }
  function hm(m) { var h = Math.floor(m / 60), r = Math.round(m - h * 60); return r ? (h ? h + '시간 ' : '') + r + '분' : h + '시간'; }
  function hmE(m) { var h = Math.round(m / 60 * 100) / 100; return h + (h === 1 ? ' hour' : ' hours'); }
  function fmtNum(n) { return n.toLocaleString('ko-KR', { maximumFractionDigits: 2 }); }
  function num(v) { var n = T.parseNum(v); return has(v) && !isNaN(n) ? n : NaN; }
  function wonK(v) { var n = num(v); return isNaN(n) ? '                    원' : T.won(n) + '원'; }
  function wonE(v) { var n = num(v); return isNaN(n) ? 'KRW ____________' : 'KRW ' + T.won(n); }
  function numK(v) { var n = num(v); return isNaN(n) ? '      ' : fmtNum(n); }
  function addMonths(s, m, dd) {
    var p = ymd(s);
    if (!p) return '';
    var mo = p[1] - 1 + m, y = p[0] + Math.floor(mo / 12);
    mo = ((mo % 12) + 12) % 12;
    var last = new Date(y, mo + 1, 0).getDate();
    return T.today(new Date(y, mo, Math.min(p[2], last) + (dd || 0)));
  }
  function ageAt(b, ref) {
    var p = ymd(b), q = ymd(ref);
    if (!p || !q) return null;
    var a = q[0] - p[0];
    if (q[1] < p[1] || (q[1] === p[1] && q[2] < p[2])) a--;
    return a;
  }
  function ordinal(n) { var s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'; return n + s; }
  /* 받침에 맞는 조사: 받침 있으면 a(과·은·이), 없으면 b(와·는·가). (주)는 "주식회사"로 읽어요 */
  function josa(s, a, b) {
    s = raw(s).replace(/[\s.,·]+$/, '');
    if (/(\(주\)|㈜|주식회사)$/.test(s)) return b;
    s = s.replace(/\s*\([^()]*\)$/, '');
    var ch = s.slice(-1), c = ch.charCodeAt(0);
    if (c >= 0xac00 && c <= 0xd7a3) return (c - 0xac00) % 28 ? a : b;
    if (/[0-9]/.test(ch)) return '013678'.indexOf(ch) >= 0 ? a : b;
    return a + '(' + b + ')';
  }
  /* 요일 묶기: [0,1,2,3,4] → 월~금, [0,2,4] → 월·수·금 */
  function dayList(idx, names, sep, dash) {
    var out = [], i = 0;
    while (i < idx.length) {
      var j = i;
      while (j + 1 < idx.length && idx[j + 1] === idx[j] + 1) j++;
      if (j - i >= 2) out.push(names[idx[i]] + dash + names[idx[j]]);
      else for (var k = i; k <= j; k++) out.push(names[idx[k]]);
      i = j + 1;
    }
    return out.join(sep);
  }
  function fmtBiz(s) {
    var n = String(s || '').replace(/\D/g, '');
    return n.length === 10 ? n.slice(0, 3) + '-' + n.slice(3, 5) + '-' + n.slice(5) : String(s || '');
  }

  /* ───── 근로시간 계산 ─────
     하루: 끝이 시작보다 이르면 다음 날까지(밤샘). 쉬는 시간은 일하는 도중이어야 해요(근로기준법 제54조).
     야간: 22:00 ~ 다음 날 06:00 (제56조 제3항) */
  function dayCalc(s, e, b1, b2) {
    var a = mins(s), b = mins(e);
    if (isNaN(a) || isNaN(b) || a === b) return null;
    var tot = b > a ? b - a : b + 1440 - a;
    var x = mins(b1), y = mins(b2), br = 0, bs = -1;
    if (!isNaN(x) && !isNaN(y) && x !== y) { br = y > x ? y - x : y + 1440 - x; bs = (x - a + 1440) % 1440; }
    var work = 0, night = 0;
    for (var m = 0; m < tot; m++) {
      if (bs >= 0 && m >= bs && m < bs + br) continue;
      work++;
      var c = (a + m) % 1440;
      if (c >= 1320 || c < 360) night++;
    }
    if (!work) return null;
    return { tot: tot, br: tot - work, brSet: bs >= 0, inside: bs < 0 || (bs > 0 && bs + br < tot), work: work, night: night };
  }
  function sched(d) {
    var t = tplOf(d), days = [], bad = [], idx = [], one = null;
    if (t.week) {
      d.week.forEach(function (x, i) {
        if (!x.on) return;
        idx.push(i);
        var c = dayCalc(x.s, x.e, x.b1, x.b2);
        if (c) days.push({ i: i, c: c }); else bad.push(i);
      });
    } else {
      one = dayCalc(d.t1, d.t2, d.b1, d.b2);
      d.days.forEach(function (on, i) { if (on) { idx.push(i); if (one) days.push({ i: i, c: one }); else bad.push(i); } });
    }
    var wk = 0, max = 0, night = 0;
    days.forEach(function (x) { wk += x.c.work; max = Math.max(max, x.c.work); night += x.c.night; });
    var ok = days.length > 0 && !bad.length;
    return { days: days, bad: bad, idx: idx, n: idx.length, ok: ok, week: ok ? wk : NaN, max: ok ? max : NaN, avg: ok ? wk / days.length : NaN, night: night, one: one };
  }
  /* 월 소정근로시간 = (1주 소정근로시간 + 주휴시간) × 365 ÷ 7 ÷ 12 (주 40시간이면 209시간). 주휴시간 = 1주 시간 ÷ 40 × 8 (15시간 이상일 때, 8시간까지) */
  function monthHours(S) {
    if (!S.ok) return NaN;
    var wk = S.week / 60, jh = wk >= 15 ? Math.min(8, wk / 40 * 8) : 0;
    return Math.ceil((wk + jh) * 365 / 7 / 12 - 1e-9);
  }
  function annualOf(d) {
    var month = 0, base = 0, ot = 0, rows = [];
    d.comp.forEach(function (r) {
      if (!has(r.name) && !has(r.amt) && !has(r.note)) return;
      var v = num(r.amt);
      if (isNaN(v)) v = 0;
      month += v;
      if (OT_NAME.test(r.name || '')) ot += v; else base += v;
      rows.push({ name: raw(r.name), amt: v, set: has(r.amt), note: raw(r.note) });
    });
    return { rows: rows, month: month, year: month * 12, base: base, ot: ot };
  }
  function allowRows(d) { return d.allow.filter(function (a) { return has(a.name) || has(a.amt); }); }
  function allowBase(d) {
    return allowRows(d).reduce(function (s, a) { var v = num(a.amt); return s + (!isNaN(v) && !OT_NAME.test(a.name || '') ? v : 0); }, 0);
  }

  /* 최저임금 비교용 시간당 임금 */
  function wage(d, S) {
    var t = tplOf(d), ref = has(d.start) ? d.start : has(d.date) ? d.date : TODAY, yr = +ref.slice(0, 4);
    var minY = MINW[yr] ? yr : yr > MINW_LAST ? MINW_LAST : 0;
    if (!minY) return null;
    var r = { yr: yr, minY: minY, min: MINW[minY], mh: monthHours(S), hourly: NaN, how: '', need: '' };
    if (t.annual) {
      var A = annualOf(d);
      if (!A.base || !(r.mh > 0)) return null;
      r.hourly = A.base / r.mh;
      r.how = '연장근로수당을 뺀 월 ' + T.won(A.base) + '원, 월 ' + r.mh + '시간 기준';
      r.kind = 'month'; r.base = A.base;
      return r;
    }
    var p = num(d.pay);
    if (isNaN(p)) return has(d.pay) ? { bad: true } : null;
    if (p <= 0) return null;
    r.kind = d.payType;
    if (d.payType === 'hour') { r.hourly = p; r.how = '시급'; }
    else if (d.payType === 'day') {
      if (!(S.avg > 0)) return null;
      r.hourly = p / (S.avg / 60); r.dayH = S.avg;
      r.how = '일급 ' + T.won(p) + '원, 하루 ' + hm(S.avg) + ' 기준';
    } else {
      if (!(r.mh > 0)) return null;
      var inc = allowBase(d);
      r.base = p + inc;
      r.hourly = r.base / r.mh;
      r.how = '월급 ' + T.won(p) + '원' + (inc ? ' + 매달 주는 수당 ' + T.won(inc) + '원' : '') + ', 월 ' + r.mh + '시간 기준';
    }
    return r;
  }
  function needText(r, min) {
    if (r.kind === 'month') return '월 ' + r.mh + '시간 기준 한 달 ' + T.won(Math.ceil(min * r.mh)) + '원 이상';
    if (r.kind === 'day') return '하루 ' + hm(r.dayH) + ' 기준 일급 ' + T.won(Math.ceil(min * r.dayH / 60)) + '원 이상';
    return '시급 ' + T.won(min) + '원 이상';
  }

  /* ───── 법 기준 점검 ───── */
  var LV = { bad: '꼭 고치기', warn: '주의', ok: '확인', info: '참고' };
  function checks(d) {
    var t = tplOf(d), out = [], S = sched(d), five = db.me.size !== '4';
    function add(lv, s) { out.push({ lv: lv, s: s }); }
    var ref = has(d.start) ? d.start : has(d.date) ? d.date : TODAY;
    var age = ageAt(d.emp.birth, ref);

    var miss = [];
    if (!raw(db.me.name)) miss.push('사업체명');
    if (!raw(d.emp.name)) miss.push('근로자 성명');
    if (!has(d.start)) miss.push('근로개시일');
    if (!raw(d.place)) miss.push('근무 장소');
    if (!raw(d.job)) miss.push('업무 내용');
    if (t.annual ? !annualOf(d).month : !has(d.pay)) miss.push('임금');
    if (miss.length) add('info', '비어 있는 칸은 빈칸으로 인쇄돼요: ' + miss.join(', ') + '. 임금·근로시간·휴일·연차휴가는 꼭 적어서 근로자에게 줘야 하고, 근무 장소·업무도 밝혀야 해요 (근로기준법 제17조).');

    /* 계약 기간 */
    if (t.end === 'req' && !has(d.end)) add('bad', '계약이 끝나는 날을 적어 주세요. 기간이 있는 계약은 계약 기간을 서면으로 정해야 해요 (기간제법 제17조).');
    if (t.end !== 'no' && has(d.start) && has(d.end)) {
      if (d.end < d.start) add('bad', '계약이 끝나는 날이 시작하는 날보다 빨라요.');
      else if (addMonths(d.start, 24, -1) < d.end) {
        if (t.senior) {
          if (age != null && age < 55) add('warn', '만 55세 미만은 2년을 넘겨 계약하면 기간 없는 근로자로 봐요. 2년 예외는 55세 이상 고령자만 돼요 (기간제법 제4조).');
          else add('ok', '55세 이상 고령자는 2년을 넘겨 계약해도 기간 없는 근로자로 보지 않아요 (기간제법 제4조 제1항 제4호).');
        } else if (five) add('warn', '계약 기간이 2년을 넘어요. 5명 이상 사업장에서 기간제 근로자를 2년 넘게 쓰면 기간의 정함이 없는 근로자로 봐요 (기간제법 제4조).');
      }
    }
    if (t.annual && has(d.yr1) && has(d.yr2) && d.yr2 < d.yr1) add('bad', '연봉 적용 기간의 끝나는 날이 시작일보다 빨라요.');

    /* 근로시간·쉬는 시간 */
    if (!S.n) add('warn', '일하는 요일을 골라 주세요.');
    else if (S.bad.length) add('warn', DAYS.filter(function (n, i) { return S.bad.indexOf(i) >= 0; }).join('·') + '요일의 일 시작·끝 시간을 적어 주세요. 근로일마다 근로시간을 정해 줘야 해요.');
    var brBad = [], brShort = [], brOut = [];
    S.days.forEach(function (x) {
      var c = x.c;
      if (!c.inside) brOut.push(x.i);
      if ((c.work >= 480 && c.br < 60) || (c.work >= 240 && c.br < 30)) (c.work >= 480 ? brBad : brShort).push(x.i);
    });
    function dn(list) { return t.week ? DAYS.filter(function (n, i) { return list.indexOf(i) >= 0; }).join('·') + '요일: ' : ''; }
    if (brBad.length) add('bad', dn(brBad) + '8시간 이상 일하면 쉬는 시간이 1시간 이상 있어야 해요 (근로기준법 제54조).');
    if (brShort.length) add('bad', dn(brShort) + '4시간 이상 일하면 쉬는 시간이 30분 이상 있어야 해요 (근로기준법 제54조).');
    if (brOut.length) add('warn', dn(brOut) + '쉬는 시간이 일하는 시간 밖에 있어요. 쉬는 시간은 일하는 도중에 줘야 해요 (근로기준법 제54조).');
    if (S.ok) {
      var lim = t.youth ? { d: 420, w: 2100 } : { d: 480, w: 2400 };
      if (t.youth) {
        if (S.max > lim.d) add('bad', '18세 미만은 하루 7시간까지예요. 합의하면 하루 1시간까지 더 일할 수 있지만, 계약서의 소정근로시간은 7시간 안으로 정해요 (근로기준법 제69조).');
        if (S.week > lim.w) add('bad', '18세 미만은 1주 35시간까지예요. 합의하면 1주 5시간까지 더 일할 수 있어요 (근로기준법 제69조).');
        if (S.night) add('bad', '18세 미만이 밤 10시~아침 6시에 일하려면 본인 동의와 고용노동부 장관의 인가가 있어야 해요 (근로기준법 제70조).');
      } else if (five) {
        if (S.max > lim.d) add('bad', '하루 소정근로시간은 8시간을 넘을 수 없어요 (근로기준법 제50조). 넘는 시간은 근로자와 합의한 연장근로(1주 12시간까지, 50% 가산)예요.');
        if (S.week > lim.w) add('bad', '1주 소정근로시간이 ' + hm(S.week) + '이에요. 40시간을 넘을 수 없어요 (근로기준법 제50조). 넘는 시간은 연장근로(1주 12시간까지)예요.');
        if (S.night) add('info', '밤 10시~아침 6시에 일하는 시간이 있어요. 이 시간에는 통상임금의 50%를 더 줘야 해요 (근로기준법 제56조).');
      } else if (S.max > lim.d || S.week > lim.w) add('info', '하루 8시간이나 1주 40시간을 넘어요. 5명 미만 사업장은 법정근로시간(근로기준법 제50조)이 적용되지 않지만, 쉬는 시간과 주휴일은 꼭 줘야 해요.');
      if (!(S.max > lim.d) && !(S.week > lim.w)) add('ok', '근로시간: ' + (t.week ? '' : '하루 ' + hm(S.max) + ', ') + '1주 ' + hm(S.week) + '.');
    }

    /* 주휴일 */
    var hol = +d.hol;
    if (S.idx.indexOf(hol) >= 0) add('bad', '주휴일(' + DAYS[hol] + '요일)이 일하는 요일과 겹쳐요. 1주에 하루는 쉬는 날이어야 해요 (근로기준법 제55조).');
    else if (S.ok && S.week < 900) add('info', '1주 15시간 미만이라 주휴일(유급)·연차휴가·퇴직금이 적용되지 않아요 (근로기준법 제18조 제3항, 퇴직급여법 제4조).');
    else if (S.ok) add('ok', '주휴일(매주 ' + DAYS[hol] + '요일)은 유급이에요' + (S.week < 2400 ? '. 주휴수당 = 1주 근로시간 ÷ 40 × 8시간 × 시급' : '') + '.');

    /* 최저임금 */
    var r = wage(d, S);
    if (r && r.bad) add('bad', '임금 칸에 숫자가 아닌 글자가 있어요.');
    else if (r) {
      var hr = r.kind === 'hour' ? '시급 ' + fmtNum(r.hourly) + '원' : '시간당 약 ' + T.won(Math.floor(r.hourly)) + '원(' + r.how + ')';
      if (r.hourly + 0.5 >= r.min) add('ok', '최저임금 이상이에요. ' + hr + '이고, ' + r.minY + '년 최저임금은 시간당 ' + T.won(r.min) + '원이에요.');
      else add('bad', '최저임금보다 적어요. ' + hr + '인데, ' + r.minY + '년 최저임금은 시간당 ' + T.won(r.min) + '원이에요. ' + needText(r, r.min) + '이어야 해요 (최저임금법 제6조).');
      var ny = r.yr + 1;
      if (MINW[ny] && (!has(d.end) || t.end === 'no' || d.end >= ny + '-01-01') && r.hourly + 0.5 < MINW[ny] && r.hourly + 0.5 >= r.min) {
        add('warn', ny + '년 1월 1일부터는 최저임금이 시간당 ' + T.won(MINW[ny]) + '원이에요. 그때부터 ' + needText(r, MINW[ny]) + '으로 올려야 해요.');
      }
      if (r.yr > MINW_LAST) add('info', r.yr + '년 최저임금은 아직 정해지지 않아 ' + MINW_LAST + '년 기준으로 봤어요.');
      if (r.kind === 'month' && !t.annual && allowRows(d).some(function (a) { return OT_NAME.test(a.name || ''); })) add('info', '연장·야간·휴일 수당은 최저임금 계산에서 뺐어요.');

      /* 수습 */
      if (probOn(d)) {
        var rt = num(d.probRate);
        if (!has(d.probRate)) rt = 100;
        if (isNaN(rt) || rt <= 0 || rt > 100) add('bad', '수습 중 임금은 1~100 사이 숫자(%)로 적어 주세요.');
        else if (rt < 100) {
          var ph = r.hourly * rt / 100, oneYear = t.end === 'no' || !has(d.end) || (has(d.start) && addMonths(d.start, 12, -1) <= d.end);
          if (ph + 0.5 >= r.min) add('ok', '수습 중(' + rt + '%)에도 시간당 약 ' + T.won(Math.floor(ph)) + '원이라 최저임금 이상이에요.');
          else if (!oneYear) add('bad', '계약 기간이 1년이 안 되면 수습이라도 최저임금보다 적게 줄 수 없어요 (최저임금법 제5조 제2항).');
          else if (ph + 0.5 < r.min * 0.9) add('bad', '수습 중 시간당 약 ' + T.won(Math.floor(ph)) + '원이에요. 수습이라도 최저임금의 90%(' + T.won(Math.ceil(r.min * 0.9)) + '원)보다 적게 줄 수 없어요 (최저임금법 제5조 제2항).');
          else {
            add('warn', '수습 중 시간당 약 ' + T.won(Math.floor(ph)) + '원으로 최저임금보다 적어요. 1년 이상 계약한 경우에 수습 시작 후 3개월까지만, 최저임금의 90%까지 이렇게 줄 수 있어요. 단순노무 업무(청소·경비·배달 등)는 안 돼요.');
            if (+d.probM > 3) add('bad', '최저임금보다 적게 줄 수 있는 건 수습 시작 후 3개월까지예요. 4개월째부터는 최저임금 이상을 줘야 해요.');
          }
        }
      }
    }

    /* 연봉: 고정연장근로수당 */
    if (t.annual) {
      var A = annualOf(d), oh = num(d.otH), mh = monthHours(S) || 209;
      if (A.ot && isNaN(oh)) add('warn', '고정연장근로수당이 한 달에 몇 시간분인지 적어 주세요. 시간을 정해 두지 않으면 나중에 다툼이 생기기 쉬워요.');
      else if (A.ot && oh > 0 && A.base) {
        var ord = A.base / mh, needOt = Math.ceil(ord * (five ? 1.5 : 1) * oh);
        if (A.ot + 1 < needOt) add('warn', '고정연장근로수당이 월 ' + fmtNum(oh) + '시간분(통상시급 약 ' + T.won(Math.floor(ord)) + '원 × ' + (five ? '1.5 × ' : '') + fmtNum(oh) + '시간 = ' + T.won(needOt) + '원)보다 적어요 (근로기준법 제56조). 모자라면 차액을 더 줘야 해요.');
        else add('ok', '고정연장근로수당이 월 ' + fmtNum(oh) + '시간분 이상이에요 (필요한 금액 약 ' + T.won(needOt) + '원).');
        if (five && oh > 52) add('warn', '연장근로는 1주 12시간(한 달 약 52시간)을 넘을 수 없어요 (근로기준법 제53조).');
      }
      if (A.month) add('info', '연봉 ' + T.won(A.year) + '원 = 월 ' + T.won(A.month) + '원 × 12개월' + (d.bonus === 'yes' ? ' (상여금 별도)' : '') + '.');
    }

    /* 연소근로자 */
    if (t.youth) {
      if (age != null) {
        if (age >= 18) add('info', '근로개시일 기준 만 ' + age + '세예요. 18세 이상이면 연소근로자 양식이 아니어도 돼요.');
        else if (age < 15) add('warn', '만 15세 미만은 고용노동부에서 취직인허증을 받아야 일할 수 있어요 (근로기준법 제64조).');
        else add('ok', '만 ' + age + '세 연소근로자예요.');
      }
      if (d.famCert === 'no' || d.consent === 'no') add('warn', '가족관계증명서와 친권자(후견인) 동의서를 받아 사업장에 갖춰 둬야 해요 (근로기준법 제66조).');
      add('info', '근로계약은 연소근로자 본인과 직접 맺어요. 친권자가 대신 맺을 수 없어요 (근로기준법 제67조).');
    }
    if (t.senior && age != null && age < 55) add('info', '근로자가 만 ' + age + '세예요. 촉탁직은 보통 정년(만 60세 이상) 뒤에 다시 고용할 때 써요.');
    if (!five) add('info', '상시 근로자 5명 미만으로 점검했어요. 가산수당·연차휴가·법정근로시간·기간제 2년 규정은 빼고 봤어요.');

    var order = { bad: 0, warn: 1, ok: 2, info: 3 };
    return out.map(function (x, i) { x.k = i; return x; }).sort(function (a, b) { return order[a.lv] - order[b.lv] || a.k - b.k; });
  }

  /* 사회보험 도움말 */
  function insHint(d) {
    var t = tplOf(d), S = sched(d), age = ageAt(d.emp.birth, has(d.start) ? d.start : TODAY), s = [];
    s.push('산재보험은 하루만 일해도 모든 근로자에게 적용돼요.');
    if (t.daily) s.push('일용직도 고용보험이 적용돼요. 1개월 이상 계속 일하면서 한 달에 8일 이상 일하면 국민연금·건강보험도 적용될 수 있어요.');
    else if (S.ok && S.week < 900) s.push('1주 15시간 미만(한 달 60시간 미만)이면 고용보험은 3개월 이상 계속 일할 때 적용되고, 국민연금·건강보험은 일하는 날수·기간에 따라 달라져요.');
    else s.push('1주 15시간 이상이면 보통 4대보험이 모두 적용돼요.');
    if (age != null && age >= 60) s.push('만 60세 이상은 국민연금 의무 가입 대상이 아니에요.');
    if (age != null && age < 18) s.push('18세 미만은 본인이 원하지 않으면 국민연금에 가입하지 않을 수 있어요.');
    if (age != null && age >= 65) s.push('65세 이후에 새로 고용되면 고용보험 중 실업급여는 적용되지 않아요.');
    return s.join(' ');
  }

  /* ───── 계약서 내용 (PDF·워드가 함께 써요) ─────
     clause = { label, en, inline, inlineEn, parts: [ {k: item|line|sub|plain|note|table, …} ] } */
  function box(on) { return on ? ON : OFF; }
  function payDayK(d) {
    var v = raw(d.payDay);
    if (d.cycle === 'day') return '매일 (그날 근로를 마친 뒤 지급)';
    if (d.cycle === 'week') return '매주 ' + (v ? (/^[월화수목금토일]$/.test(v) ? v + '요일' : v) : '      요일') + '(휴일의 경우는 전일 지급)';
    return '매월 ' + (v ? (/^\d{1,2}$/.test(v) ? v + '일' : v) : '      일') + '(휴일의 경우는 전일 지급)';
  }
  function payDayE(d) {
    var v = raw(d.payDay), m;
    if (d.cycle === 'day') return 'Every working day (paid at the end of the day)';
    if (d.cycle === 'week') {
      m = /^([월화수목금토일])(요일)?$/.exec(v);
      return 'Every ' + (m ? DAYS_FULL[DAYS.indexOf(m[1])] : v || '________') + ' (paid on the previous day if it falls on a holiday)';
    }
    m = /^(\d{1,2})\s*일?$/.exec(v);
    if (m) return 'The ' + ordinal(+m[1]) + ' of every month (paid on the previous day if it falls on a holiday)';
    if (/말일/.test(v)) return 'The last day of every month (paid on the previous day if it falls on a holiday)';
    return 'Every month: ' + (v || '________') + ' (paid on the previous day if it falls on a holiday)';
  }
  var EXTRA = [
    ['secret', '근로자는 재직 중은 물론 퇴직 후에도 업무상 알게 된 회사의 영업비밀을 다른 사람에게 알리거나 부정하게 사용하지 아니함',
      'The Employee shall not disclose to others or misuse the Employer\'s trade secrets learned in the course of work, both during and after employment.'],
    ['privacy', '사업주는 임금 지급, 4대보험 신고 등 근로계약의 이행에 필요한 범위에서 근로자의 개인정보를 처리하며, 관련 법령에 따라 안전하게 관리함',
      'The Employer processes the Employee\'s personal information only as necessary to perform this contract, such as paying wages and reporting social insurance, and keeps it secure as required by law.'],
    ['remote', '근로자는 사업주와 합의한 날에 자택 등 사업주가 정한 장소에서 재택근무를 할 수 있으며, 재택근무일의 근로시간은 이 계약에서 정한 바에 따름',
      'The Employee may work from home or another place designated by the Employer on days agreed with the Employer; working hours on such days follow this contract.'],
    ['notice', '근로자가 퇴직하려는 경우에는 원활한 업무 인수인계를 위하여 퇴직 예정일 30일 전까지 사업주에게 알리도록 노력함',
      'When resigning, the Employee shall endeavor to notify the Employer at least 30 days before the intended date for a smooth handover.'],
    ['deduct', '임금은 근로소득세, 4대보험료 등 법령에서 정한 금액을 공제한 뒤 지급함',
      'Wages are paid after deducting amounts required by law, such as income tax and social insurance contributions.']
  ];

  function model(d) {
    var t = tplOf(d), en = !!t.en, me = db.me, S = sched(d), five = me.size !== '4';
    var co = raw(me.name), emp = raw(d.emp.name);
    var M = { t: t, en: en, look: d.look, title: t.title, sub: t.sub || '', clauses: [] };
    var BLANK = '                    ';
    M.intro = (co || BLANK) + '(이하 "사업주"라 함)' + (co ? josa(co, '과', '와') : '과(와)') + ' ' + (emp || BLANK) + '(이하 "근로자"라 함)' + (emp ? josa(emp, '은', '는') : '은') + ' 다음과 같이 근로계약을 체결한다.';
    if (en) M.introEn = (co || '____________') + ' (hereinafter "Employer") and ' + (emp || '____________') + ' (hereinafter "Employee") enter into the following employment contract.';
    var C = M.clauses;
    function add(label, labelEn, inline, inlineEn, parts) { C.push({ label: label, en: en ? labelEn : null, inline: inline, inlineEn: en ? inlineEn : null, parts: parts || [] }); }
    function item(label, v, e) { return { k: 'item', label: label, v: v, en: en ? e : null }; }
    function line(v, e) { return { k: 'line', v: v, en: en ? e : null }; }
    function plain(v, e) { return { k: 'plain', v: v, en: en ? e : null }; }
    function sub(v, e) { return { k: 'sub', v: v, en: en ? e : null }; }
    function note(v, e) { return { k: 'note', v: v, en: en ? e : null }; }

    /* 1. 기간 */
    var hasS = has(d.start), hasE = t.end !== 'no' && has(d.end);
    if (t.end === 'req' || hasE || (t.daily && !hasS)) {
      add('근로계약기간', 'Contract Period', dK(d.start) + '부터 ' + dK(d.end) + '까지', 'From ' + dE(d.start) + ' to ' + dE(d.end),
        t.daily && !hasS && !hasE ? [note('※ 근로계약기간을 정하지 않는 경우에는 "근로개시일"만 기재')] : []);
    } else {
      add('근로개시일', 'Start Date of Employment', dK(d.start) + '부터', 'From ' + dE(d.start),
        t.end === 'opt' && !hasS ? [note('※ 근로계약기간을 정하는 경우에는 "     년    월    일부터     년    월    일까지" 등으로 기재', 'If the contract has a fixed term, write "From (date) to (date)".')] : []);
    }
    /* 2·3 */
    add('근무장소', 'Place of Work', raw(d.place));
    add(t.build ? '업무의 내용(직종)' : '업무의 내용', 'Job Description', raw(d.job));

    /* 4·5 근로시간·휴일 */
    var hol = +d.hol || 0;
    if (t.week) {
      var anyOn = d.week.some(function (x) { return x.on; });
      var rows = [['근로시간'], ['시업'], ['종업'], ['휴게 시간']];
      d.week.forEach(function (x) {
        var c = x.on ? dayCalc(x.s, x.e, x.b1, x.b2) : null, on = x.on || !anyOn;
        rows[0].push(on ? (c ? hm(c.work) : '      시간') : '');
        rows[1].push(on ? (isNaN(mins(x.s)) ? '    시    분' : tK(x.s)) : '');
        rows[2].push(on ? (isNaN(mins(x.e)) ? '    시    분' : tK(x.e)) : '');
        rows[3].push(on ? (has(x.b1) && has(x.b2) ? tE(x.b1) + '~' + tE(x.b2) : c ? '없음' : '') : '');
      });
      var wp = [{ k: 'table', cols: [{ l: '구분', w: 1.35 }].concat(DAYS.map(function (n) { return { l: n + '요일', w: 1, a: 'center' }; })), rows: rows, firstFill: true }];
      if (S.ok) wp.push(plain('○ 1주 소정근로시간 : ' + hm(S.week) + ' (' + S.n + '일)'));
      wp.push(plain('○ 주휴일 : 매주 ' + DAYS[hol] + '요일'));
      add('근로일 및 근로일별 근로시간', 'Working Days and Hours', null, null, wp);
    } else {
      var brK = has(d.b1) && has(d.b2) ? tK(d.b1) + ' ~ ' + tK(d.b2) : S.one ? '없음' : tK('') + ' ~ ' + tK('');
      var brE = has(d.b1) && has(d.b2) ? tE(d.b1) + ' - ' + tE(d.b2) : S.one ? 'none' : '__:__ - __:__';
      var hp = [];
      if (S.one) hp.push(line('1일 ' + hm(S.one.work) + (S.ok ? ', 1주 ' + hm(S.week) : ''), hmE(S.one.work) + ' a day' + (S.ok ? ', ' + hmE(S.week) + ' a week' : '')));
      add('소정근로시간', 'Working Hours', tK(d.t1) + '부터 ' + tK(d.t2) + '까지 (휴게시간 : ' + brK + ')', 'From ' + tE(d.t1) + ' to ' + tE(d.t2) + ' (Break: ' + brE + ')', hp);
      var dk = S.n ? '매주 ' + S.n + '일 근무(' + dayList(S.idx, DAYS, '·', '~') + ')' : '매주      일(또는 매일단위) 근무';
      var de = S.n ? S.n + (S.n === 1 ? ' day' : ' days') + ' a week (' + dayList(S.idx, DAYS_EN, ', ', '–') + ')' : '___ days a week';
      add('근무일/휴일', 'Working Days / Holidays', dk + ', 주휴일 매주 ' + DAYS[hol] + '요일' + (t.daily ? '(해당자에 한함)' : ''),
        de + '; weekly paid holiday: every ' + DAYS_FULL[hol],
        t.daily ? [note('※ 주휴일은 1주간 소정근로일을 모두 근로한 경우에 주당 1일을 유급으로 부여')] : []);
    }

    /* 6. 임금 */
    var W = [];
    if (t.annual) {
      var A = annualOf(d);
      W.push(item('연봉 적용기간', dK(d.yr1) + '부터 ' + dK(d.yr2) + '까지', 'Salary period: from ' + dE(d.yr1) + ' to ' + dE(d.yr2)));
      W.push(item('연봉 총액', A.month ? T.won(A.year) + '원 (월 ' + T.won(A.month) + '원 × 12개월' + (d.bonus === 'yes' ? ', 상여금 별도' : '') + ')' : '                    원',
        'Annual salary: ' + (A.month ? 'KRW ' + T.won(A.year) + ' (KRW ' + T.won(A.month) + ' × 12 months)' : 'KRW ____________')));
      var cr = A.rows.map(function (x) { return [x.name, x.set ? T.won(x.amt) + '원' : '', x.note]; });
      while (cr.length < 3) cr.push(['', '', '']);
      cr.push(['합계 (월)', A.month ? T.won(A.month) + '원' : '', '']);
      W.push({ k: 'table', cols: [{ l: '항목', w: 3 }, { l: '월 금액', w: 2.3, a: 'right' }, { l: '산정 기준·비고', w: 4.4 }], rows: cr, boldLast: true });
      var oh = num(d.otH);
      if (A.ot || !isNaN(oh)) W.push(line('고정연장근로수당은 월 ' + numK(d.otH) + '시간분의 연장근로에 대한 수당이며, 실제 연장·야간·휴일근로수당이 이보다 많으면 그 차액을 추가로 지급함'));
      W.push(line('연봉은 매년 근로자와 협의하여 정하며, 새 연봉을 정할 때까지는 이 계약의 연봉을 적용함'));
    } else {
      var PL = { month: ['월급', 'Monthly wage'], day: ['일급', 'Daily wage'], hour: ['시간급', 'Hourly wage'] }[d.payType] || ['월급', 'Monthly wage'];
      W.push(item(PL[0], wonK(d.pay), PL[1] + ': ' + wonE(d.pay)));
    }
    var bt = raw(d.bonusText);
    W.push(item('상여금', d.bonus === 'yes' ? ON + ' 있음 (' + (bt || '                ') + ')   ' + OFF + ' 없음' : OFF + ' 있음   ' + ON + ' 없음',
      'Bonus: ' + (d.bonus === 'yes' ? ON + ' Yes (' + (bt || '________') + ')   ' + OFF + ' No' : OFF + ' Yes   ' + ON + ' No')));
    if (t.build) {
      var b = d.bld, sum = ['ot', 'nt', 'hd'].reduce(function (s, k) { var v = num(b[k]); return s + (isNaN(v) ? 0 : v); }, 0);
      W.push(item('기타 제수당(시간외·야간·휴일근로수당 등)', (sum ? T.won(sum) + '원' : '                원') + '(내역별 기재)'));
      W.push(sub('시간외 근로수당 : ' + wonK(b.ot) + '(월 ' + numK(b.otH) + '시간분)'));
      W.push(sub('야 간 근로수당 : ' + wonK(b.nt) + '(월 ' + numK(b.ntH) + '시간분)'));
      W.push(sub('휴 일 근로수당 : ' + wonK(b.hd) + '(월 ' + numK(b.hdH) + '시간분)'));
    } else if (!t.annual) {
      var al = allowRows(d);
      W.push(item('기타급여(제수당 등)', al.length ? ON + ' 있음   ' + OFF + ' 없음' : OFF + ' 있음   ' + ON + ' 없음', 'Other allowances: ' + (al.length ? ON + ' Yes   ' + OFF + ' No' : OFF + ' Yes   ' + ON + ' No')));
      for (var i = 0; i < al.length; i += 2) {
        var pair = al.slice(i, i + 2).map(function (a) { return (raw(a.name) || '수당') + ' ' + wonK(a.amt); });
        var pairE = al.slice(i, i + 2).map(function (a) { return (raw(a.name) || 'Allowance') + ' ' + wonE(a.amt); });
        W.push(sub(pair.join(', '), pairE.join(', ')));
      }
    }
    if (t.week) {
      W.push(item('초과근로에 대한 가산임금률', (raw(d.otRate) || '      ') + '%'));
      if (five) W.push(note('※ 단시간근로자와 사용자 사이에 근로하기로 정한 시간을 초과하여 근로하면 법정 근로시간 내라도 통상임금의 100분의 50% 이상의 가산임금 지급(\'14.9.19. 시행)'));
    }
    W.push(item('임금지급일', payDayK(d), 'Payment date: ' + payDayE(d)));
    var bank = d.method !== 'direct';
    W.push(item('지급방법', box(!bank) + ' 근로자에게 직접지급   ' + box(bank) + ' 근로자 명의 예금통장에 입금',
      'Payment method: ' + box(!bank) + ' Direct payment to the Employee   ' + box(bank) + ' Deposit into the Employee\'s bank account'));
    add('임금', 'Wages', null, null, W);

    /* 수습 */
    if (probOn(d)) {
      var pm = +d.probM || 3, pe = has(d.start) ? addMonths(d.start, pm, -1) : '', rt = num(d.probRate);
      if (!has(d.probRate) || isNaN(rt)) rt = 100;
      add('수습기간', 'Probation Period', '근로개시일부터 ' + pm + '개월' + (hasS ? ' (' + dK(d.start) + ' ~ ' + dK(pe) + ')' : ''),
        pm + (pm === 1 ? ' month' : ' months') + ' from the start date' + (hasS ? ' (' + dE(d.start) + ' – ' + dE(pe) + ')' : ''), [
          item('수습기간 중 임금', rt >= 100 ? '위 임금과 같음' : '위 임금의 ' + fmtNum(rt) + '%', 'Wages during probation: ' + (rt >= 100 ? 'same as above' : fmtNum(rt) + '% of the above wages')),
          line('수습기간이 끝나면 업무 적격성을 평가하여 정식 채용 여부를 정하며, 정식 채용하지 아니하는 경우에는 그 사유를 서면으로 알림',
            'At the end of the probation period, the Employer evaluates the Employee\'s suitability to decide on regular employment and gives the reasons in writing if the Employee is not employed regularly.')
        ]);
    }

    /* 연차 */
    add('연차유급휴가', 'Annual Paid Leave', null, null, [t.week
      ? line('통상근로자의 근로시간에 비례하여 연차유급휴가 부여')
      : line('연차유급휴가는 근로기준법에서 정하는 바에 따라 부여함', 'Annual paid leave is granted in accordance with the Labor Standards Act.')]);

    /* 연소근로자 */
    if (t.youth) {
      add('가족관계증명서 및 동의서', null, null, null, [
        item('가족관계기록사항에 관한 증명서 제출 여부', d.famCert === 'no' ? OFF + ' 제출   ' + ON + ' 미제출' : ON + ' 제출   ' + OFF + ' 미제출'),
        item('친권자 또는 후견인의 동의서 구비 여부', d.consent === 'no' ? OFF + ' 구비   ' + ON + ' 미구비' : ON + ' 구비   ' + OFF + ' 미구비')
      ]);
    }

    /* 사회보험 */
    var I = d.ins;
    add('사회보험 적용여부', 'Social Insurance', null, null, [plain(box(I.emp) + ' 고용보험   ' + box(I.acc) + ' 산재보험   ' + box(I.pen) + ' 국민연금   ' + box(I.hea) + ' 건강보험',
      box(I.emp) + ' Employment Insurance   ' + box(I.acc) + ' Industrial Accident Insurance   ' + box(I.pen) + ' National Pension   ' + box(I.hea) + ' Health Insurance')]);

    add('근로계약서 교부', 'Delivery of the Contract', null, null, [line('사업주는 근로계약을 체결함과 동시에 본 계약서를 사본하여 근로자의 교부요구와 관계없이 근로자에게 교부함(근로기준법 제17조 이행)',
      'Upon signing, the Employer shall give a copy of this contract to the Employee regardless of the Employee\'s request (Article 17 of the Labor Standards Act).')]);
    add('근로계약, 취업규칙 등의 성실한 이행의무', 'Duty of Good Faith', null, null, [line('사업주와 근로자는 각자가 근로계약, 취업규칙, 단체협약을 지키고 성실하게 이행하여야 함',
      'The Employer and the Employee shall each comply with and faithfully perform the employment contract, the rules of employment and the collective agreement.')]);

    /* 특약 */
    var SP = [];
    if (t.senior) {
      SP.push(line('이 계약은 정년퇴직 후 다시 고용하는 촉탁 근로계약임'));
      SP.push(line('계약기간이 끝나면 근로관계는 종료되며, 다시 계약할지는 사업주와 근로자가 합의하여 정함'));
    }
    EXTRA.forEach(function (x) { if (d.ex[x[0]]) SP.push(line(x[1], x[2])); });
    String(d.exText || '').split('\n').forEach(function (s) { s = raw(s).replace(/^[-·•*]\s*/, ''); if (s) SP.push(line(s)); });
    if (SP.length) add('특약 사항', 'Special Terms', null, null, SP);

    /* 기타 */
    var O = [];
    if (t.youth) O.push(line('13세 이상 15세 미만인 자에 대해서는 고용노동부장관으로부터 취직인허증을 교부받아야 하며, 이 계약에 정함이 없는 사항은 근로기준법령에 의함'));
    else O.push(line('이 계약에 정함이 없는 사항은 근로기준법령에 의함', 'Matters not specified in this contract are governed by the Labor Standards Act and related laws.'));
    if (en) O.push(line('이 계약서는 한국어와 영어로 작성하며, 두 언어의 내용이 다를 경우 한국어를 기준으로 함', 'This contract is written in Korean and English. In case of any discrepancy, the Korean version prevails.'));
    add('기타', 'Others', null, null, O);

    M.date = dK(d.date);
    M.dateEn = en ? dE(d.date) : '';
    M.sign = {
      er: { co: co, tel: raw(me.tel), addr: raw(me.addr), ceo: raw(me.ceo), bizno: fmtBiz(raw(me.bizno)) },
      ee: { name: emp, addr: raw(d.emp.addr), tel: raw(d.emp.tel), birth: dK(d.emp.birth, '') }
    };
    if (t.youth && d.gPage) {
      var age = ageAt(d.emp.birth, has(d.date) ? d.date : TODAY);
      M.consent = {
        sec: [
          ['친권자(후견인) 인적사항', [['성명', raw(d.g.name)], ['생년월일', dK(d.g.birth, '')], ['주소', raw(d.g.addr)], ['연락처', raw(d.g.tel)], ['연소근로자와의 관계', raw(d.g.rel)]]],
          ['연소근로자 인적사항', [['성명', (emp || '                ') + '   (만 ' + (age != null ? age : '    ') + '세)'], ['생년월일', dK(d.emp.birth, '')], ['주소', raw(d.emp.addr)], ['연락처', raw(d.emp.tel)]]],
          ['사업장 개요', [['회사명', co], ['회사주소', raw(me.addr)], ['대표자', raw(me.ceo)], ['회사전화', raw(me.tel)]]]
        ],
        text: '본인은 위 연소근로자 ' + (emp || '              ') + (emp ? josa(emp, '이', '가') : '가') + ' 위 사업장에서 근로를 하는 것에 대하여 동의합니다.',
        date: dK(d.date), who: raw(d.g.name)
      };
    }
    return M;
  }

  /* ───── PDF 그리기 ───── */
  var MM = 72 / 25.4;
  var PG = { L: 20, R: 190, T: 20, B: 282 };
  var SZ = 10, LEAD = 1.5, EN_SZ = 8.3, NOTE_SZ = 8.4, GRAY = '#555555', LINE = '#444444', FILL = '#f2f2ef';
  /* 줄 간격 배수: 한 부가 한 쪽을 조금 넘으면 0.93 → 0.87 로 좁혀 한 쪽에 맞춰요 (buildPdf) */
  var DEN = 1;

  /* 여러 글씨(굵기·색)가 섞인 글을 줄로 나눠요: 띄어쓰기 단위로, 너무 긴 낱말은 글자 단위로 */
  function wrapRuns(D, runs, w1, w2, size) {
    var toks = [];
    runs.forEach(function (r) {
      if (r.t == null || r.t === '') return;
      D.safe(String(r.t)).split(/( +)/).forEach(function (s) { if (s) toks.push({ t: s, b: !!r.b, c: r.c }); });
    });
    var lines = [], cur = [], cw = 0, maxW = w1;
    function push() {
      while (cur.length && /^ +$/.test(cur[cur.length - 1].t)) cur.pop();
      var merged = [];
      cur.forEach(function (s) {
        var m = merged[merged.length - 1];
        if (m && m.b === s.b && m.c === s.c) { m.t += s.t; m.w += s.w; } else merged.push({ t: s.t, b: s.b, c: s.c, w: s.w });
      });
      lines.push(merged); cur = []; cw = 0; maxW = w2;
    }
    toks.forEach(function (tk) {
      var sp = /^ +$/.test(tk.t), tw = D.width(tk.t, size, tk.b);
      if (sp && !cur.length && lines.length) return;
      if (cw + tw <= maxW + 0.01) { cur.push({ t: tk.t, b: tk.b, c: tk.c, w: tw }); cw += tw; return; }
      if (sp) { push(); return; }
      if (cur.length) push();
      if (tw <= maxW + 0.01) { cur.push({ t: tk.t, b: tk.b, c: tk.c, w: tw }); cw = tw; return; }
      var part = '';
      Array.from(tk.t).forEach(function (ch) {
        if (part && D.width(part + ch, size, tk.b) > maxW) { cur.push({ t: part, b: tk.b, c: tk.c, w: D.width(part, size, tk.b) }); push(); part = ''; }
        part += ch;
      });
      if (part) { var pw = D.width(part, size, tk.b); cur.push({ t: part, b: tk.b, c: tk.c, w: pw }); cw = pw; }
    });
    if (cur.length || !lines.length) push();
    return lines;
  }
  /* 글 → 줄 조각(units). 첫 줄은 x1·w1, 다음 줄은 x2·w2 (내어쓰기) */
  function textUnits(D, runs, x1, w1, x2, w2, size, lead, align) {
    var lh = size * (lead || LEAD) * DEN / MM;
    return wrapRuns(D, runs, w1, w2, size).map(function (ln, k) {
      var lx = k ? x2 : x1, lw = k ? w2 : w1;
      return {
        h: lh, draw: function (pg, top) {
          var base = pg.midBase(top, lh, size), tw = ln.reduce(function (s, x) { return s + x.w; }, 0);
          var cx = align === 'center' ? lx + (lw - tw) / 2 : align === 'right' ? lx + lw - tw : lx;
          ln.forEach(function (s) { if (/\S/.test(s.t)) pg.text(s.t, cx, base, { size: size, bold: s.b, color: s.c }); cx += s.w; });
        }
      };
    });
  }
  function sumH(us) { return us.reduce(function (s, u) { return s + u.h; }, 0); }
  /* 여러 줄을 한 덩어리로 (쪽이 바뀌어도 한국어 줄과 영어 줄이 떨어지지 않게). 너무 길면 그대로 */
  function group(us) {
    var h = sumH(us);
    if (us.length < 2 || h > (PG.B - PG.T) * 0.4) return us;
    return [{ h: h, draw: function (pg, top) { us.forEach(function (u) { u.draw(pg, top); top += u.h; }); } }];
  }

  /* 쪽 만들기. dry 면 그리지 않고 몇 쪽이 되는지만 세요 */
  var NOOP = function () { return 0; };
  var DRY_PG = { text: NOOP, cell: NOOP, line: NOOP, rect: NOOP, image: NOOP, midBase: function (top, h) { return top + h / 2; } };
  function Comp(D, label, dry) { this.D = D; this.label = label; this.dry = !!dry; this.pages = []; this.pg = null; this.y = PG.T; }
  Comp.prototype.page = function () {
    if (this.dry) { this.pages.push(DRY_PG); this.pg = DRY_PG; this.y = PG.T; return DRY_PG; }
    var pg = this.D.page([210, 297]);
    this.pages.push(pg); this.pg = pg; this.y = PG.T;
    if (this.label) {
      var lw = this.D.width(this.label, 8.4) + 6;
      pg.cell(PG.R - lw, 10, lw, 6.4, this.label, { size: 8.4, align: 'center', stroke: LINE, lw: 0.25, color: '#333333', pad: 1 });
    }
    return pg;
  };
  Comp.prototype.fits = function (h) { return !!this.pg && this.y + h <= PG.B; };
  Comp.prototype.need = function (h) { if (!this.fits(h)) this.page(); };
  Comp.prototype.put = function (u) { this.need(u.h); if (!this.dry) u.draw(this.pg, this.y); this.y += u.h; };
  Comp.prototype.puts = function (us) { var self = this; us.forEach(function (u) { self.put(u); }); };
  Comp.prototype.gap = function (h) { this.y += h; };
  Comp.prototype.finish = function () {
    var n = this.pages.length;
    if (n > 1) this.pages.forEach(function (pg, i) { pg.text((i + 1) + ' / ' + n, 105, 290, { size: 8, color: '#888888', align: 'center' }); });
  };

  function head(P, M) {
    var D = P.D, W = PG.R - PG.L, n = Array.from(M.title).length, size = n > 14 ? 16 : 19, sp = n <= 5 ? 6 : n <= 9 ? 2.4 : 0.4;
    P.put({ h: 12, draw: function (pg, y) { pg.text(M.title, 105, y + 8.6, { size: size, bold: true, align: 'center', spacing: sp }); } });
    if (M.sub) P.put({ h: 6.5, draw: function (pg, y) { pg.text(M.sub, 105, y + 4.6, { size: 11, align: 'center', color: M.en ? GRAY : '#222222' }); } });
    if (M.look === 'box') P.put({ h: 4, draw: function (pg, y) { pg.line(PG.L, y + 2.2, PG.R, y + 2.2, { lw: 0.7, color: '#111111' }); } });
    P.gap((M.look === 'box' ? 3 : 4.5) * DEN);
    P.puts(textUnits(D, [{ t: M.intro }], PG.L, W, PG.L, W, SZ));
    if (M.introEn) P.puts(textUnits(D, [{ t: M.introEn, c: GRAY }], PG.L, W, PG.L, W, EN_SZ, 1.5));
    P.gap((M.look === 'box' ? 4 : 3.5) * DEN);
  }

  /* 조항 안의 줄들 (bullet: 글 모양 "- ", 표 모양 "· ") */
  function partUnits(D, p, x, W, bullet) {
    var us = [], ind = 1.2;
    function en(xx, ww) { if (p.en) us = us.concat(textUnits(D, [{ t: p.en, c: GRAY }], xx, ww, xx, ww, EN_SZ, 1.45)); }
    if (p.k === 'item' || p.k === 'line') {
      var bw = D.width(bullet, SZ), runs = [{ t: bullet }];
      if (p.k === 'item') runs.push({ t: p.label + ' : ' });
      runs.push({ t: p.v });
      us = textUnits(D, runs, x + ind, W - ind, x + ind + bw, W - ind - bw, SZ);
      en(x + ind + bw, W - ind - bw);
    } else if (p.k === 'sub') {
      var sb = bullet === '- ' ? '· ' : '- ', sw = D.width(sb, SZ), sx = x + ind + 4;
      us = textUnits(D, [{ t: sb }, { t: p.v }], sx, W - (sx - x), sx + sw, W - (sx - x) - sw, SZ);
      en(sx + sw, W - (sx - x) - sw);
    } else if (p.k === 'plain') {
      us = textUnits(D, [{ t: p.v }], x + ind, W - ind, x + ind, W - ind, SZ);
      en(x + ind, W - ind);
    } else if (p.k === 'note') {
      us = textUnits(D, [{ t: p.v, c: '#444444' }], x + ind, W - ind, x + ind + 3, W - ind - 3, NOTE_SZ, 1.45);
      en(x + ind + 3, W - ind - 3);
    } else if (p.k === 'table') us = [tableUnit(D, p, x + ind, W - ind)];
    return us;
  }
  function tableUnit(D, p, x, W) {
    var tot = p.cols.reduce(function (s, c) { return s + c.w; }, 0), ws = p.cols.map(function (c) { return c.w / tot * W; });
    var rh = 6.8 * Math.max(DEN, 0.9), n = p.rows.length + 1;
    return {
      h: rh * n + 2.4, draw: function (pg, y) {
        var cy = y + 1, cx = x;
        p.cols.forEach(function (c, i) { pg.cell(cx, cy, ws[i], rh, c.l, { size: 8.6, bold: true, align: 'center', fill: FILL, stroke: LINE, lw: 0.2, minSize: 6, pad: 1 }); cx += ws[i]; });
        cy += rh;
        p.rows.forEach(function (r, ri) {
          var last = p.boldLast && ri === p.rows.length - 1;
          cx = x;
          r.forEach(function (v, i) {
            pg.cell(cx, cy, ws[i], rh, v, {
              size: 8.6, minSize: 5.8, pad: 1.2, bold: last || (i === 0 && p.firstFill), align: p.cols[i].a || (i === 0 ? 'center' : 'left'),
              stroke: LINE, lw: 0.2, fill: (i === 0 && p.firstFill) || last ? '#f7f7f4' : null, lines: 1
            });
            cx += ws[i];
          });
          cy += rh;
        });
      }
    };
  }
  function stdBody(P, M) {
    var D = P.D, L = PG.L, W = PG.R - PG.L;
    M.clauses.forEach(function (c, i) {
      var num = (i + 1) + '. ', nw = D.width(num, SZ, true), x1 = L + nw;
      var runs = [{ t: num, b: true }, { t: c.label, b: true }];
      if (c.en) runs.push({ t: ' (' + c.en + ')', c: GRAY });
      if (c.inline != null) { runs.push({ t: ' : ' }); runs.push({ t: c.inline }); }
      var hd = textUnits(D, runs, L, W, x1, W - nw, SZ);
      if (c.inlineEn) hd = hd.concat(textUnits(D, [{ t: c.inlineEn, c: GRAY }], x1, W - nw, x1, W - nw, EN_SZ, 1.45));
      var gs = [group(hd)];
      c.parts.forEach(function (p) { gs.push(group(partUnits(D, p, x1, W - nw, '- '))); });
      P.need(sumH(gs[0]) + (gs[1] ? gs[1][0].h : 0));          /* 조항 제목은 다음 줄과 같은 쪽에 */
      gs.forEach(function (g) { P.puts(g); });
      P.gap(1.3 * DEN);
    });
  }
  function boxBody(P, M) {
    var D = P.D, L = PG.L, R = PG.R, LW = M.en ? 38 : 31, pad = 2.2, X = L + LW + pad, CW = R - L - LW - pad * 2;
    var first = true;
    function bottom() { P.pg.line(L, P.y, R, P.y, { lw: 0.6, color: '#111111' }); }
    M.clauses.forEach(function (c) {
      var us = [];
      if (c.inline != null) us = textUnits(D, [{ t: c.inline || ' ' }], X, CW, X, CW, SZ);
      if (c.inlineEn) us = us.concat(textUnits(D, [{ t: c.inlineEn, c: GRAY }], X, CW, X, CW, EN_SZ, 1.45));
      c.parts.forEach(function (p) { us = us.concat(partUnits(D, p, X - 1.2, CW + 1.2, '· ')); });
      var lk = D.wrap(c.label, LW - 4, 9.4, true), le = c.en ? D.wrap(c.en, LW - 4, 7.4) : [];
      var hk = 9.4 * 1.38 / MM, he = 7.4 * 1.32 / MM, lh = lk.length * hk + le.length * he;
      var ch = sumH(us), h = Math.max(ch, lh, 5) + pad * 2;
      if (!P.fits(h)) { if (!first) bottom(); P.page(); first = true; }
      var pg = P.pg, y = P.y;
      pg.rect(L, y, LW, h, { fill: FILL });
      pg.line(L, y, R, y, { lw: first ? 0.6 : 0.2, color: first ? '#111111' : LINE });
      pg.line(L + LW, y, L + LW, y + h, { lw: 0.2, color: LINE });
      var ly = y + (h - lh) / 2;
      lk.forEach(function (s) { pg.text(s, L + LW / 2, pg.midBase(ly, hk, 9.4), { size: 9.4, bold: true, align: 'center' }); ly += hk; });
      le.forEach(function (s) { pg.text(s, L + LW / 2, pg.midBase(ly, he, 7.4), { size: 7.4, align: 'center', color: GRAY }); ly += he; });
      var cy = y + (h - ch) / 2;
      us.forEach(function (u) { u.draw(pg, cy); cy += u.h; });
      P.y = y + h; first = false;
    });
    bottom();
  }

  function stampAt(pg, img, cx, cy, s) {
    var r = img.width / img.height, sw = r >= 1 ? s : s * r, sh = r >= 1 ? s / r : s;
    pg.image(img, cx - sw / 2, cy - sh / 2, sw, sh, { opacity: 0.92 });
  }
  /* 날짜 + 서명 칸 (한 쪽 안에 같이 있게) */
  function signPart(P, M, stamp) {
    var D = P.D, u = M.look === 'box' ? signBox(D, M, stamp) : signStd(D, M, stamp);
    var dh = M.en ? 12 : 8;
    P.need((4 + 4) * DEN + dh + u.h);
    P.gap(4 * DEN);
    P.put({ h: dh, draw: function (pg, y) {
      pg.text(M.date, 105, y + 5.6, { size: 11, align: 'center' });
      if (M.dateEn) pg.text(M.dateEn, 105, y + 10.4, { size: 8.6, align: 'center', color: GRAY });
    } });
    P.gap(4 * DEN);
    P.put(u);
  }
  function signStd(D, M, stamp) {
    var S = M.sign, en = M.en, rows;
    var BL = '                            ';
    if (en) {
      rows = [
        { g: '사업주 (Employer)' },
        { l: '사업체명 Company', v: S.er.co },
        { l: '전화 Tel', v: S.er.tel },
        { l: '주소 Address', v: S.er.addr },
        { l: '대표자 Representative', v: S.er.ceo, r: '(서명 Signature)', stamp: true },
        { gap: 3 },
        { g: '근로자 (Employee)' },
        { l: '주소 Address', v: S.ee.addr },
        { l: '연락처 Phone', v: S.ee.tel },
        { l: '성명 Name', v: S.ee.name, r: '(서명 Signature)' }
      ];
    } else {
      rows = [
        { g: '(사업주)', l: '사업체명', v: S.er.co, r: '(전화 : ' + (S.er.tel || '               ') + ')' },
        { l: '주소', v: S.er.addr },
        { l: '대표자', v: S.er.ceo, r: '(서명)', stamp: true },
        { gap: 3 },
        { g: '(근로자)', l: '주소', v: S.ee.addr },
        { l: '연락처', v: S.ee.tel },
        { l: '성명', v: S.ee.name, r: '(서명)' }
      ];
    }
    var x0 = PG.L + (en ? 6 : 10), xR = PG.R - 4, size = 10, lh = size * 1.62 * DEN / MM;
    var gw = en ? 0 : D.width('(사업주)', size, true) + 4;
    var lw = 0;
    rows.forEach(function (r) { if (r.l) lw = Math.max(lw, D.width(r.l, size)); });
    var xL = x0 + gw + (en ? 4 : 0), xV = xL + lw + 5;
    var items = [], total = 0;
    rows.forEach(function (r) {
      if (r.gap) { items.push({ gap: r.gap }); total += r.gap; return; }
      if (!r.l) { items.push({ g: r.g, h: lh }); total += lh; return; }
      var rw = r.r ? D.width(r.r, size) : 0, vw = (r.r ? xR - rw - 5 : xR) - xV;
      var vl = D.wrap(r.v || BL, vw, size);
      var h = Math.max(1, vl.length) * lh;
      items.push({ r: r, vl: vl, rw: rw, h: h }); total += h;
    });
    return {
      h: total, draw: function (pg, top) {
        var y = top;
        items.forEach(function (it) {
          if (it.gap) { y += it.gap; return; }
          if (it.g && !it.r) { pg.text(it.g, x0, pg.midBase(y, lh, size), { size: size, bold: true }); y += it.h; return; }
          var r = it.r, base = pg.midBase(y, lh, size);
          if (r.g) pg.text(r.g, x0, base, { size: size, bold: true });
          var n = Array.from(r.l).length, extra = lw - D.width(r.l, size);
          pg.text(r.l, xL, base, { size: size, spacing: !en && n > 1 && extra > 0.1 ? extra / (n - 1) * MM : 0 });
          pg.text(':', xL + lw + 1.5, base, { size: size });
          it.vl.forEach(function (s, k) { pg.text(s, xV, base + k * lh, { size: size }); });
          if (r.r) {
            pg.text(r.r, xR, base, { size: size, align: 'right', color: '#333333' });
            if (r.stamp && stamp) stampAt(pg, stamp, xR - it.rw / 2, base - 1.3, 16);
          }
          y += it.h;
        });
      }
    };
  }
  function signBox(D, M, stamp) {
    var S = M.sign, en = M.en, L = PG.L, W = PG.R - PG.L, half = W / 2, lw = en ? 27 : 21, vw = half - lw, rh = (en ? 10 : 9) * Math.max(DEN, 0.9), hh = 7.4;
    var sg = en ? '(서명 Signature)' : '(서명)';
    var er = [[en ? '사업체명\nCompany' : '사업체명', S.er.co], [en ? '대표자\nRepresentative' : '대표자', S.er.ceo, true], [en ? '주소\nAddress' : '주소', S.er.addr], [en ? '전화\nTel' : '전화', S.er.tel]];
    var ee = [[en ? '성명\nName' : '성명', S.ee.name, true], [en ? '생년월일\nDate of Birth' : '생년월일', S.ee.birth], [en ? '주소\nAddress' : '주소', S.ee.addr], [en ? '연락처\nPhone' : '연락처', S.ee.tel]];
    return {
      h: hh + rh * 4 + 1, draw: function (pg, y) {
        pg.cell(L, y, half, hh, en ? '사업주 (Employer)' : '사업주', { size: 9.4, bold: true, align: 'center', fill: FILL, stroke: LINE, lw: 0.25 });
        pg.cell(L + half, y, half, hh, en ? '근로자 (Employee)' : '근로자', { size: 9.4, bold: true, align: 'center', fill: FILL, stroke: LINE, lw: 0.25 });
        function side(x, rows) {
          rows.forEach(function (r, i) {
            var cy = y + hh + rh * i;
            pg.cell(x, cy, lw, rh, r[0], { size: en ? 7.6 : 8.8, align: 'center', fill: '#f7f7f4', stroke: LINE, lw: 0.2, lines: 2, minSize: 6, pad: 1 });
            pg.rect(x + lw, cy, vw, rh, { stroke: LINE, lw: 0.2 });
            var sw = r[2] ? D.width(sg, 8.6) + 3 : 0;
            pg.cell(x + lw, cy, vw - sw, rh, r[1] || '', { size: 9, minSize: 6.5, lines: 2, pad: 1.8 });
            if (r[2]) {
              var base = pg.midBase(cy, rh, 8.6);
              pg.text(sg, x + lw + vw - 1.6, base, { size: 8.6, align: 'right', color: '#333333' });
              if (stamp && x === L) stampAt(pg, stamp, x + lw + vw - 1.6 - (sw - 3) / 2, base - 1.2, 14);
            }
          });
        }
        side(L, er); side(L + half, ee);
        pg.rect(L, y, W, hh + rh * 4, { stroke: '#111111', lw: 0.45 });
      }
    };
  }
  function consentPage(P, M) {
    var D = P.D, C = M.consent, W = PG.R - PG.L, size = 10.5, lh = size * 1.8 / MM;
    P.gap(6);
    P.put({ h: 14, draw: function (pg, y) { pg.text('친권자(후견인) 동의서', 105, y + 9.5, { size: 19, bold: true, align: 'center', spacing: 2 }); } });
    P.gap(10);
    var lw = 0;
    C.sec.forEach(function (s) { s[1].forEach(function (r) { lw = Math.max(lw, D.width(r[0], size)); }); });
    C.sec.forEach(function (s) {
      P.put({ h: lh, draw: function (pg, y) { pg.text('○ ' + s[0], PG.L, pg.midBase(y, lh, size), { size: size, bold: true }); } });
      s[1].forEach(function (r) {
        var xL = PG.L + 7, xV = xL + lw + 6, vl = D.wrap(r[1] || ' ', PG.R - xV, size);
        P.put({ h: lh * vl.length, draw: function (pg, y) {
          var base = pg.midBase(y, lh, size);
          pg.text(r[0], xL, base, { size: size });
          pg.text(':', xL + lw + 2, base, { size: size });
          vl.forEach(function (v, k) { pg.text(v, xV, base + k * lh, { size: size }); });
        } });
      });
      P.gap(6);
    });
    P.gap(4);
    P.puts(textUnits(D, [{ t: C.text }], PG.L, W, PG.L, W, 11, 1.8));
    P.gap(16);
    P.put({ h: 8, draw: function (pg, y) { pg.text(C.date, 105, y + 6, { size: 11, align: 'center' }); } });
    P.gap(14);
    P.put({ h: 8, draw: function (pg, y) {
      var base = y + 6;
      pg.text('(인)', PG.R - 6, base, { size: 11, align: 'right' });
      pg.text('친권자(후견인)  ' + (C.who || '                    '), PG.R - 24, base, { size: 11, align: 'right' });
    } });
    P.gap(22);
    P.put({ h: 8, draw: function (pg, y) { pg.text('첨 부 : 가족관계증명서 1부', PG.L, y + 6, { size: 10.5 }); } });
  }

  /* 한 부(제목 → 조항 → 날짜·서명)를 그려요. dry 면 쪽 수만 세요 */
  function layoutCopy(D, M, label, stamp, dry) {
    var P = new Comp(D, label, dry);
    P.page();
    head(P, M);
    if (M.look === 'box') boxBody(P, M); else stdBody(P, M);
    signPart(P, M, stamp);
    if (!dry) P.finish();
    return P.pages.length;
  }
  function copyLabels(d, en) {
    if (d.copies === '1') return [''];
    return en ? ['사업주 보관용 (Employer\'s copy)', '근로자 보관용 (Employee\'s copy)'] : ['사업주 보관용', '근로자 보관용'];
  }
  function dataBytes(url) {
    var b = atob(url.split(',')[1]), u = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    return u;
  }
  function buildPdf() {
    var d = clone(doc), M = model(d), co = raw(db.me.name);
    return T.paper(el).then(function (K) {
      return K.create({ title: M.title + (d.emp.name ? ' - ' + raw(d.emp.name) : ''), author: co, subject: tplOf(d).name + ' 근로계약서' });
    }).then(function (D) {
      var st = d.stamp !== false && db.me.stamp ? D.pdf.embedPng(dataBytes(db.me.stamp)) : Promise.resolve(null);
      return st.then(function (stamp) {
        var labels = copyLabels(d, M.en);
        /* 한 부가 한 쪽을 조금 넘으면 줄 간격을 좁혀 한 쪽에 맞춰요. 그래도 넘치면 보통 간격으로 여러 쪽 */
        DEN = 1;
        if (layoutCopy(D, M, labels[0], stamp, true) > 1) {
          var fit = 0;
          [0.93, 0.87].some(function (k) { DEN = k; if (layoutCopy(D, M, labels[0], stamp, true) === 1) { fit = k; return true; } return false; });
          DEN = fit || 1;
        }
        try {
          labels.forEach(function (label) { layoutCopy(D, M, label, stamp, false); });
        } finally { DEN = 1; }
        if (M.consent) { var Q = new Comp(D, ''); Q.page(); consentPage(Q, M); }
        return D.save();
      });
    });
  }

  /* ───── 워드(.docx) ─────
     JSZip 으로 최소한의 Word 파일을 만들어요(document·styles·settings). 글꼴은 맑은 고딕. 도장 그림은 넣지 않아요. */
  var TW = 1440 / 25.4;
  function tw(mm) { return Math.round(mm * TW); }
  function xe(s) { return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function xR(t, o) {
    o = o || {};
    var pr = (o.b ? '<w:b/><w:bCs/>' : '') + (o.c ? '<w:color w:val="' + o.c.replace('#', '') + '"/>' : '') + (o.sp ? '<w:spacing w:val="' + Math.round(o.sp * 20) + '"/>' : '') + (o.sz ? '<w:sz w:val="' + Math.round(o.sz * 2) + '"/><w:szCs w:val="' + Math.round(o.sz * 2) + '"/>' : '');
    return String(t).split('\n').map(function (s, i) {
      return '<w:r>' + (pr ? '<w:rPr>' + pr + '</w:rPr>' : '') + (i ? '<w:br/>' : '') + '<w:t xml:space="preserve">' + xe(s) + '</w:t></w:r>';
    }).join('');
  }
  function xP(runs, o) {
    o = o || {};
    var pr = (o.keep ? '<w:keepNext/>' : '') + (o.pb ? '<w:pageBreakBefore/>' : '') +
      (o.before != null || o.after != null ? '<w:spacing w:before="' + (o.before || 0) + '" w:after="' + (o.after || 0) + '"/>' : '') +
      (o.left != null ? '<w:ind w:left="' + o.left + '"' + (o.hang ? ' w:hanging="' + o.hang + '"' : '') + '/>' : '') +
      (o.jc ? '<w:jc w:val="' + o.jc + '"/>' : '');
    return '<w:p>' + (pr ? '<w:pPr>' + pr + '</w:pPr>' : '') + (Array.isArray(runs) ? runs.join('') : runs || '') + '</w:p>';
  }
  /* 표: widths(mm), rows = [[{ c: xml, fill, span, jc }]], o = { border, ind } */
  function xT(widths, rows, o) {
    o = o || {};
    var bd = o.border === false ? 'nil' : 'single', b = function (n) { return '<w:' + n + ' w:val="' + bd + '" w:sz="4" w:space="0" w:color="444444"/>'; };
    var out = '<w:tbl><w:tblPr><w:tblW w:w="' + tw(widths.reduce(function (s, x) { return s + x; }, 0)) + '" w:type="dxa"/>' +
      (o.ind ? '<w:tblInd w:w="' + tw(o.ind) + '" w:type="dxa"/>' : '') +
      '<w:tblBorders>' + b('top') + b('left') + b('bottom') + b('right') + b('insideH') + b('insideV') + '</w:tblBorders>' +
      '<w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="90" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>' +
      widths.map(function (x) { return '<w:gridCol w:w="' + tw(x) + '"/>'; }).join('') + '</w:tblGrid>';
    rows.forEach(function (r) {
      out += '<w:tr><w:trPr><w:cantSplit/></w:trPr>';
      var ci = 0;
      r.forEach(function (c) {
        var span = c.span || 1, wd = 0;
        for (var k = 0; k < span; k++) wd += widths[ci + k];
        ci += span;
        out += '<w:tc><w:tcPr><w:tcW w:w="' + tw(wd) + '" w:type="dxa"/>' + (span > 1 ? '<w:gridSpan w:val="' + span + '"/>' : '') +
          (c.fill ? '<w:shd w:val="clear" w:color="auto" w:fill="' + c.fill.replace('#', '') + '"/>' : '') + '<w:vAlign w:val="' + (c.va || 'center') + '"/></w:tcPr>' +
          (c.c && /<\/w:p>$/.test(c.c) ? c.c : (c.c || '') + '<w:p/>') + '</w:tc>';
      });
      out += '</w:tr>';
    });
    return out + '</w:tbl>';
  }
  var XG = '666666';
  function docxPart(p, left, bullet) {
    var out = '', hang = 220;
    function en(l) { if (p.en) out += xP([xR(p.en, { c: XG, sz: 8.5 })], { left: l }); }
    if (p.k === 'item' || p.k === 'line') {
      out += xP([xR(bullet + (p.k === 'item' ? p.label + ' : ' : '') + p.v)], { left: left + hang, hang: hang });
      en(left + hang);
    } else if (p.k === 'sub') {
      out += xP([xR((bullet === '- ' ? '· ' : '- ') + p.v)], { left: left + 260 + hang, hang: hang });
      en(left + 260 + hang);
    } else if (p.k === 'plain') {
      out += xP([xR(p.v)], { left: left + 60 });
      en(left + 60);
    } else if (p.k === 'note') {
      out += xP([xR(p.v, { sz: 8.5, c: '444444' })], { left: left + 60 + 180, hang: 180 });
      en(left + 240);
    } else if (p.k === 'table') {
      var tot = p.cols.reduce(function (s, c) { return s + c.w; }, 0), avail = (p.avail || 150), ws = p.cols.map(function (c) { return c.w / tot * avail; });
      var rows = [p.cols.map(function (c) { return { c: xP([xR(c.l, { b: true, sz: 8.5 })], { jc: 'center' }), fill: 'F2F2EF' }; })];
      p.rows.forEach(function (r, ri) {
        var last = p.boldLast && ri === p.rows.length - 1;
        rows.push(r.map(function (v, i) {
          var a = p.cols[i].a || (i === 0 ? 'center' : 'left');
          return { c: xP([xR(String(v).replace(/^(\d\d:\d\d)~(\d\d:\d\d)$/, '$1~\n$2'), { b: last || (i === 0 && p.firstFill), sz: 8.5 })], { jc: a === 'right' ? 'right' : a === 'center' ? 'center' : null }), fill: (i === 0 && p.firstFill) || last ? 'F7F7F4' : null };
        }));
      });
      out += xT(ws, rows, { ind: (left + 60) / TW });
      out += xP('', { before: 40 });
    }
    return out;
  }
  function docxBody(M, label, first) {
    var out = '', W = 170, NUM = 340;
    if (label) out += xP([xR(label, { sz: 8.5, c: '333333' })], { jc: 'right', pb: !first, after: 120 });
    var n = Array.from(M.title).length;
    out += xP([xR(M.title, { b: true, sz: n > 14 ? 16 : 19, sp: n <= 5 ? 6 : n <= 9 ? 2.4 : 0 })], { jc: 'center', pb: !first && !label, after: M.sub ? 40 : 240 });
    if (M.sub) out += xP([xR(M.sub, { sz: 11, c: M.en ? XG : null })], { jc: 'center', after: 240 });
    out += xP([xR(M.intro)], { after: M.introEn ? 20 : 200 });
    if (M.introEn) out += xP([xR(M.introEn, { c: XG, sz: 8.5 })], { after: 200 });
    if (M.look === 'box') {
      var LW = M.en ? 38 : 31, rows = [];
      M.clauses.forEach(function (c) {
        var cell = '';
        if (c.inline != null) cell += xP([xR(c.inline || ' ')]);
        if (c.inlineEn) cell += xP([xR(c.inlineEn, { c: XG, sz: 8.5 })]);
        c.parts.forEach(function (p) { if (p.k === 'table') p = Object.assign({}, p, { avail: W - LW - 6 }); cell += docxPart(p, 0, '· '); });
        rows.push([
          { c: xP([xR(c.label, { b: true, sz: 9.5 })].concat(c.en ? [xR('\n' + c.en, { c: XG, sz: 7.5 })] : []), { jc: 'center' }), fill: 'F2F2EF' },
          { c: cell }
        ]);
      });
      out += xT([LW, W - LW], rows);
    } else {
      M.clauses.forEach(function (c, i) {
        var runs = [xR((i + 1) + '. ' + c.label, { b: true })];
        if (c.en) runs.push(xR(' (' + c.en + ')', { c: XG, sz: 9 }));
        if (c.inline != null) runs.push(xR(' : ' + c.inline));
        out += xP(runs, { left: NUM, hang: NUM, before: 70, keep: true });
        if (c.inlineEn) out += xP([xR(c.inlineEn, { c: XG, sz: 8.5 })], { left: NUM });
        c.parts.forEach(function (p) { if (p.k === 'table') p = Object.assign({}, p, { avail: W - 10 }); out += docxPart(p, NUM, '- '); });
      });
    }
    out += xP([xR(M.date, { sz: 11 })], { jc: 'center', before: 280, after: M.dateEn ? 0 : 200, keep: true });
    if (M.dateEn) out += xP([xR(M.dateEn, { c: XG, sz: 8.5 })], { jc: 'center', after: 200, keep: true });
    var S = M.sign, en = M.en, sg = en ? '(서명 Signature)' : '(서명)';
    if (M.look === 'box') {
      var half = W / 2, lw = en ? 27 : 21;
      var er = [[en ? '사업체명\nCompany' : '사업체명', S.er.co], [en ? '대표자\nRepresentative' : '대표자', S.er.ceo + '    ' + sg], [en ? '주소\nAddress' : '주소', S.er.addr], [en ? '전화\nTel' : '전화', S.er.tel]];
      var ee = [[en ? '성명\nName' : '성명', S.ee.name + '    ' + sg], [en ? '생년월일\nDate of Birth' : '생년월일', S.ee.birth], [en ? '주소\nAddress' : '주소', S.ee.addr], [en ? '연락처\nPhone' : '연락처', S.ee.tel]];
      var rr = [[{ c: xP([xR(en ? '사업주 (Employer)' : '사업주', { b: true })], { jc: 'center' }), fill: 'F2F2EF', span: 2 }, { c: xP([xR(en ? '근로자 (Employee)' : '근로자', { b: true })], { jc: 'center' }), fill: 'F2F2EF', span: 2 }]];
      for (var i = 0; i < 4; i++) {
        rr.push([
          { c: xP([xR(er[i][0], { sz: en ? 7.5 : 9 })], { jc: 'center' }), fill: 'F7F7F4' }, { c: xP([xR(er[i][1], { sz: 9 })]) },
          { c: xP([xR(ee[i][0], { sz: en ? 7.5 : 9 })], { jc: 'center' }), fill: 'F7F7F4' }, { c: xP([xR(ee[i][1], { sz: 9 })]) }
        ]);
      }
      out += xT([lw, half - lw, lw, half - lw], rr);
    } else {
      var srows = en ? [
        ['사업주 (Employer)', '', '', ''], ['', '사업체명 Company', S.er.co, ''], ['', '전화 Tel', S.er.tel, ''], ['', '주소 Address', S.er.addr, ''], ['', '대표자 Representative', S.er.ceo, sg],
        ['근로자 (Employee)', '', '', ''], ['', '주소 Address', S.ee.addr, ''], ['', '연락처 Phone', S.ee.tel, ''], ['', '성명 Name', S.ee.name, sg]
      ] : [
        ['(사업주)', '사업체명 :', S.er.co, '(전화 : ' + (S.er.tel || '            ') + ')'], ['', '주    소 :', S.er.addr, ''], ['', '대 표 자 :', S.er.ceo, sg],
        ['(근로자)', '주    소 :', S.ee.addr, ''], ['', '연 락 처 :', S.ee.tel, ''], ['', '성    명 :', S.ee.name, sg]
      ];
      var sw = en ? [30, 36, 68, 36] : [20, 22, 78, 50];
      out += xT(sw, srows.map(function (r) {
        return r.map(function (v, k) { return { c: xP([xR(v, { b: k === 0 })], { jc: k === 3 ? 'right' : null, before: 40, after: 40 }) }; });
      }), { border: false, ind: en ? 0 : 4 });
    }
    return out;
  }
  function docxConsent(M) {
    var C = M.consent, out = '';
    out += xP([xR('친권자(후견인) 동의서', { b: true, sz: 19, sp: 2 })], { jc: 'center', pb: true, before: 240, after: 480 });
    C.sec.forEach(function (s) {
      out += xP([xR('○ ' + s[0], { b: true, sz: 10.5 })], { before: 120, after: 60 });
      out += xT([44, 120], s[1].map(function (r) { return [{ c: xP([xR(r[0] + ' :', { sz: 10.5 })]) }, { c: xP([xR(r[1], { sz: 10.5 })]) }]; }), { border: false, ind: 6 });
    });
    out += xP([xR(C.text, { sz: 11 })], { before: 360, after: 480 });
    out += xP([xR(C.date, { sz: 11 })], { jc: 'center', after: 480 });
    out += xP([xR('친권자(후견인)  ' + (C.who || '                    ') + '        (인)', { sz: 11 })], { jc: 'right', after: 600 });
    out += xP([xR('첨 부 : 가족관계증명서 1부', { sz: 10.5 })]);
    return out;
  }
  function buildDocx() {
    var d = clone(doc), M = model(d), body = '';
    copyLabels(d, M.en).forEach(function (label, i) { body += docxBody(M, label, i === 0); });
    if (M.consent) body += docxConsent(M);
    var NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
    var HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
    var docXml = HEAD + '<w:document ' + NS + '><w:body>' + body +
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1021" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>';
    var styles = HEAD + '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr>' +
      '<w:rFonts w:ascii="Malgun Gothic" w:eastAsia="맑은 고딕" w:hAnsi="Malgun Gothic" w:cs="Malgun Gothic"/><w:sz w:val="20"/><w:szCs w:val="20"/><w:lang w:val="ko-KR" w:eastAsia="ko-KR"/>' +
      '</w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
      '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:unhideWhenUsed/>' +
      '<w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style></w:styles>';
    var settings = HEAD + '<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:defaultTabStop w:val="800"/><w:characterSpacingControl w:val="doNotCompress"/>' +
      '<w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>';
    var now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    var core = HEAD + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      '<dc:title>' + xe(M.title + (d.emp.name ? ' - ' + raw(d.emp.name) : '')) + '</dc:title><dc:creator>' + xe(raw(db.me.name) || '직장인 생활백서') + '</dc:creator>' +
      '<dcterms:created xsi:type="dcterms:W3CDTF">' + now + '</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">' + now + '</dcterms:modified></cp:coreProperties>';
    var app = HEAD + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>직장인 생활백서</Application></Properties>';
    var types = HEAD + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
      '<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>' +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
      '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>';
    var rels = HEAD + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
      '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>';
    var docRels = HEAD + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/></Relationships>';
    return T.jszip(el).then(function (JSZip) {
      var z = new JSZip();
      z.file('[Content_Types].xml', types);
      z.file('_rels/.rels', rels);
      z.file('docProps/core.xml', core);
      z.file('docProps/app.xml', app);
      z.file('word/document.xml', docXml);
      z.file('word/styles.xml', styles);
      z.file('word/settings.xml', settings);
      z.file('word/_rels/document.xml.rels', docRels);
      return z.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', compression: 'DEFLATE' });
    });
  }

  /* ───── 화면 ───── */
  function getPath(o, path) { return path.split('.').reduce(function (a, k) { return a == null ? a : a[k]; }, o); }
  function setPath(o, path, v) {
    var ks = path.split('.'), last = ks.pop();
    var t = ks.reduce(function (a, k) { if (a[k] == null || typeof a[k] !== 'object') a[k] = {}; return a[k]; }, o);
    t[last] = v;
  }
  function flags(d) {
    var t = tplOf(d), f = ['tpl-' + t.id, t.week ? 'f-week' : 'f-day', t.annual ? 'f-annual' : 'f-pay', t.build ? 'f-build' : 'f-nobuild', 'f-cycle-' + d.cycle, t.en ? 'f-en' : 'f-ko'];
    if (!t.annual && !t.build) f.push('f-allow');
    if (t.end !== 'no') f.push('f-end');
    if (t.end === 'opt') f.push('f-endopt');
    if (t.prob) f.push('f-prob');
    if (t.prob === 'opt') f.push('f-probopt');
    if (probOn(d)) f.push('f-probon');
    if (t.youth) f.push('f-youth');
    if (d.bonus === 'yes') f.push('f-bonus');
    return f;
  }
  var PH = {
    place: { def: '예: 본사 사무실 (서울시 강남구 테헤란로 123)', build: '예: ○○아파트 신축공사 현장 (경기도 화성시 동탄대로 100)', en: '예: Head office (123 Teheran-ro, Gangnam-gu, Seoul)' },
    job: { def: '예: 회계·총무 사무', build: '예: 철근공', part: '예: 음료 제조·매장 관리', en: '예: Machine operation (production line)' }
  };
  function applyShow() {
    var on = {}, t = tplOf(doc);
    flags(doc).forEach(function (f) { on[f] = true; });
    $$('[data-show]').forEach(function (n) {
      n.hidden = !n.getAttribute('data-show').split(/\s+/).some(function (f) { return on[f]; });
    });
    $$('[data-tpl]').forEach(function (b) {
      var sel = b.getAttribute('data-tpl') === t.id;
      b.classList.toggle('on', sel); b.setAttribute('aria-checked', sel ? 'true' : 'false');
    });
    var pk = t.en ? 'en' : t.build ? 'build' : t.week ? 'part' : 'def';
    Object.keys(PH).forEach(function (k) { var i = $('[data-f="' + k + '"]'); if (i) i.placeholder = PH[k][pk] || PH[k].def; });
  }
  function fill() {
    applyShow();
    $$('[data-f]').forEach(function (inp) {
      var v = getPath(doc, inp.getAttribute('data-f'));
      if (inp.type === 'radio') inp.checked = inp.value === String(v);
      else if (inp.type === 'checkbox') inp.checked = v === true;
      else inp.value = v == null ? '' : v;
    });
    $$('[data-m]').forEach(function (inp) { inp.value = db.me[inp.getAttribute('data-m')] || (inp.tagName === 'SELECT' ? inp.options[0].value : ''); });
    renderRows('allow'); renderRows('comp');
    meSummary(); stampView(); docsList(); refresh();
  }

  /* 기타 수당·연봉 구성 줄 */
  function renderRows(kind) {
    var boxEl = $('[data-rows="' + kind + '"]');
    boxEl.innerHTML = '';
    doc[kind].forEach(function (r, i) {
      function f(k, cap, ph, money) {
        return T.h('label', { class: 'ct-rf ct-rf-' + k }, [
          T.h('span', { class: 'qt-cap', text: cap }),
          T.h('input', { class: 'tin' + (money ? ' ct-num' : ''), 'data-r': kind, 'data-i': i, 'data-k': k, value: r[k] || '', placeholder: ph, autocomplete: 'off', inputmode: money ? 'numeric' : null })
        ]);
      }
      var kids = kind === 'comp'
        ? [f('name', '항목', '예: 기본급'), f('amt', '월 금액 (원)', '예: 3,000,000', true), f('note', '산정 기준·비고', '예: 월 209시간 기준')]
        : [f('name', '수당 이름', '예: 식대'), f('amt', '매달 금액 (원)', '예: 200,000', true)];
      kids.push(T.h('button', { type: 'button', class: 'tl-btn ct-del', 'data-del': kind, 'data-i': i, title: '빼기', 'aria-label': (i + 1) + '번째 줄 빼기', text: '✕' }));
      boxEl.appendChild(T.h('div', { class: 'ct-row' + (kind === 'comp' ? ' is-comp' : '') }, kids));
    });
  }
  $$('[data-add]').forEach(function (b) {
    b.addEventListener('click', function () {
      var k = b.getAttribute('data-add');
      if (doc[k].length >= 12) { T.msg(el, '줄은 12개까지 넣을 수 있어요.', 'error'); return; }
      doc[k].push(k === 'comp' ? { name: '', amt: '', note: '' } : { name: '', amt: '' });
      renderRows(k); refresh(); persist();
      var ins = $$('[data-rows="' + k + '"] [data-k=name]');
      if (ins.length) ins[ins.length - 1].focus();
    });
  });
  el.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-del]') : null;
    if (!b || !el.contains(b)) return;
    var k = b.getAttribute('data-del'), i = +b.getAttribute('data-i');
    doc[k].splice(i, 1);
    renderRows(k); refresh(); persist();
  });

  /* 요약 글자·점검 다시 그리기 */
  function refresh() {
    var t = tplOf(doc), S = sched(doc), sum = $('[data-t=hours]');
    if (t.week) {
      doc.week.forEach(function (x, i) {
        var c = x.on ? dayCalc(x.s, x.e, x.b1, x.b2) : null, cell = $('[data-wh="' + i + '"]'), row = $('[data-wr="' + i + '"]');
        cell.textContent = !x.on ? '쉬는 날' : c ? hm(c.work) : '시간을 적어 주세요';
        row.classList.toggle('is-off', !x.on);
      });
      sum.textContent = S.ok ? '1주 ' + hm(S.week) + ' · ' + S.n + '일 근무 (' + dayList(S.idx, DAYS, '·', '~') + ')' : S.n ? '근무 요일의 일 시작·끝 시간을 적으면 1주 근로시간을 계산해요.' : '일하는 요일을 골라 시간을 적어 주세요.';
    } else {
      var c = S.one;
      sum.textContent = !c ? '일 시작·끝 시간을 적으면 근로시간을 계산해요.' : '하루 ' + hm(c.work) + (S.ok ? ' · 1주 ' + hm(S.week) + ' (' + S.n + '일)' : ' · 일하는 요일을 골라 주세요') + (c.br ? ' · 쉬는 시간 ' + hm(c.br) : ' · 쉬는 시간 없음');
    }
    if (t.annual) {
      var A = annualOf(doc);
      $('[data-t=annual]').textContent = '연봉 ' + T.won(A.year) + '원 (월 ' + T.won(A.month) + '원 × 12개월)' + (doc.bonus === 'yes' ? ' · 상여금 별도' : '');
    }
    $('[data-t=ins]').textContent = insHint(doc);
    var list = checks(doc), ul = $('[data-checks]'), nb = 0, nw = 0;
    ul.innerHTML = '';
    list.forEach(function (c) {
      if (c.lv === 'bad') nb++;
      if (c.lv === 'warn') nw++;
      ul.appendChild(T.h('li', { class: 'is-' + c.lv }, [T.h('b', { text: LV[c.lv] }), T.h('span', { text: c.s })]));
    });
    $('[data-check-n]').textContent = nb || nw ? '(꼭 고치기 ' + nb + ' · 주의 ' + nw + ')' : '(문제 없음)';
  }

  var MONEY = /^(pay|bld\.(ot|nt|hd))$/;
  function onField(e) {
    var t = e.target, ch = e.type === 'change';
    if (t.hasAttribute('data-f')) {
      var f = t.getAttribute('data-f');
      if (t.type === 'radio') { if (!t.checked) return; setPath(doc, f, t.value); }
      else setPath(doc, f, t.type === 'checkbox' ? t.checked : t.value);
      if (ch) {
        if (MONEY.test(f) && has(t.value) && !isNaN(num(t.value))) { t.value = fmtNum(num(t.value)); setPath(doc, f, t.value); }
        if (f === 'start' && tplOf(doc).annual && has(doc.start) && !has(doc.yr1)) {
          doc.yr1 = doc.start; doc.yr2 = addMonths(doc.start, 12, -1);
          $('[data-f=yr1]').value = doc.yr1; $('[data-f=yr2]').value = doc.yr2;
        }
        if (f === 'look') { db.look = doc.look; hidePreview(); }
        applyShow();
      } else if (/^(bonus|cycle|prob)$/.test(f) || t.type === 'checkbox' || t.tagName === 'SELECT') applyShow();
      refresh(); persist();
    } else if (t.hasAttribute('data-r')) {
      var k = t.getAttribute('data-r'), i = +t.getAttribute('data-i'), kk = t.getAttribute('data-k');
      if (!doc[k][i]) return;
      doc[k][i][kk] = t.value;
      if (ch && kk === 'amt' && has(t.value) && !isNaN(num(t.value))) { t.value = fmtNum(num(t.value)); doc[k][i][kk] = t.value; }
      refresh(); persist();
    } else if (t.hasAttribute('data-m')) {
      var m = t.getAttribute('data-m');
      db.me[m] = t.value;
      if (ch && m === 'bizno') { t.value = fmtBiz(t.value); db.me.bizno = t.value; }
      meSummary(); refresh(); persist();
    }
  }
  el.addEventListener('input', onField);
  el.addEventListener('change', onField);

  $('[data-week-copy]').addEventListener('click', function () {
    var src = null;
    doc.week.forEach(function (x) { if (!src && x.on && has(x.s) && has(x.e)) src = x; });
    if (!src) { T.msg(el, '먼저 일하는 요일 하나에 시작·끝 시간을 적어 주세요.', 'error'); return; }
    var n = 0;
    doc.week.forEach(function (x) { if (x.on && x !== src) { x.s = src.s; x.e = src.e; x.b1 = src.b1; x.b2 = src.b2; n++; } });
    fill(); persist();
    T.msg(el, n ? '다른 근무 요일 ' + n + '곳에 같은 시간을 넣었어요.' : '시간을 넣을 다른 근무 요일이 없어요. 요일 앞 칸을 먼저 체크해 주세요.', n ? 'ok' : 'error');
  });

  /* ───── 양식 고르기 ───── */
  function setTpl(id) {
    var t = TPL[id];
    if (!t || t.id === doc.tpl) return;
    var was = tplOf(doc);
    doc.tpl = id; db.tpl = id;
    /* 요일별 시간표가 비어 있으면 지금 시간으로 채워요 */
    if (t.week && !doc.week.some(function (x) { return x.on; })) {
      doc.week = doc.days.map(function (on) { return { on: on, s: on ? doc.t1 : '', e: on ? doc.t2 : '', b1: on ? doc.b1 : '', b2: on ? doc.b2 : '' }; });
    }
    if (!has(doc.pay)) doc.payType = t.week ? 'hour' : t.daily ? 'day' : 'month';
    if (t.prob === 'on') doc.prob = true;
    else if (was.prob === 'on' && t.prob === 'opt') doc.prob = false;
    if (t.annual && has(doc.start) && !has(doc.yr1)) { doc.yr1 = doc.start; doc.yr2 = addMonths(doc.start, 12, -1); }
    fill(); persist(); hidePreview();
    T.msg(el, '"' + t.name + '" 양식으로 바꿨어요. 적어 둔 내용은 그대로예요.', 'ok');
  }
  $$('[data-tpl]').forEach(function (b) { b.addEventListener('click', function () { setTpl(b.getAttribute('data-tpl')); }); });

  /* ───── 예시 (양식 그림도 이 내용으로 찍었어요) ───── */
  var SAMPLE_ME = { name: '생활백서상사', ceo: '홍길동', bizno: '123-45-67890', addr: '서울특별시 강남구 테헤란로 123, 4층', tel: '02-555-1234', size: '5' };
  function wk(list) {
    var a = blankWeek();
    list.forEach(function (x) { a[x[0]] = { on: true, s: x[1], e: x[2], b1: x[3] || '', b2: x[4] || '' }; });
    return a;
  }
  function sampleDoc(t) {
    var d = blank(t.id);
    d.look = doc.look; d.date = '2026-12-28';
    d.emp = { name: '김하나', birth: '1995-03-14', addr: '서울특별시 마포구 월드컵로 45, 101동 1203호', tel: '010-1234-5678' };
    d.start = '2027-01-04'; d.place = '본사 사무실 (서울특별시 강남구 테헤란로 123, 4층)'; d.job = '회계·총무 사무';
    d.payType = 'month'; d.pay = '2,800,000'; d.allow = [{ name: '식대', amt: '200,000' }];
    switch (t.id) {
      case 'c-fixed':
        d.emp = { name: '이준호', birth: '1992-08-23', addr: '경기도 이천시 중리천로 11, 202호', tel: '010-2345-6789' };
        d.end = '2027-12-31'; d.place = '이천 물류센터 (경기도 이천시 마장면 물류로 77)'; d.job = '물류센터 입출고 관리';
        d.pay = '2,600,000'; d.ex.secret = true;
        break;
      case 'c-part':
        d.emp = { name: '박서연', birth: '2004-06-02', addr: '서울특별시 강남구 역삼로 25, 3층', tel: '010-3456-7890' };
        d.start = '2027-01-05'; d.end = '2027-06-30'; d.place = '생활백서 카페 강남점 (서울특별시 강남구 강남대로 400)'; d.job = '음료 제조·매장 관리';
        d.week = wk([[0, '10:00', '15:00', '12:30', '13:00'], [2, '10:00', '15:00', '12:30', '13:00'], [4, '10:00', '15:00', '12:30', '13:00'], [5, '10:00', '13:30']]);
        d.payType = 'hour'; d.pay = '11,000'; d.allow = []; d.hol = '6';
        break;
      case 'c-youth':
        d.emp = { name: '최민준', birth: '2010-05-20', addr: '서울특별시 송파구 올림픽로 300, 5동 801호', tel: '010-4567-8901' };
        d.start = '2027-01-08'; d.end = '2027-02-28'; d.place = '생활백서 베이커리 잠실점 (서울특별시 송파구 올림픽로 240)'; d.job = '빵 포장·진열';
        d.days = [false, false, false, false, true, true, true]; d.t1 = '10:00'; d.t2 = '16:00'; d.b1 = '12:00'; d.b2 = '13:00'; d.hol = '0';
        d.payType = 'hour'; d.pay = '10,700'; d.allow = [];
        d.ins = { emp: true, acc: true, pen: false, hea: true };
        d.g = { name: '최영수', rel: '부', birth: '1978-08-02', tel: '010-2345-0000', addr: '서울특별시 송파구 올림픽로 300, 5동 801호' };
        break;
      case 'c-build':
        d.emp = { name: '정대호', birth: '1975-11-03', addr: '경기도 화성시 동탄순환대로 20, 1101호', tel: '010-5678-9012' };
        d.start = '2027-01-11'; d.end = '2027-03-31'; d.place = '○○아파트 신축공사 현장 (경기도 화성시 동탄대로 100)'; d.job = '철근공';
        d.t1 = '07:00'; d.t2 = '16:00';
        d.payType = 'day'; d.pay = '230,000'; d.allow = []; d.bld = { ot: '86,250', otH: '2', nt: '', ntH: '', hd: '', hdH: '' };
        d.ins = { emp: true, acc: true, pen: true, hea: true };
        break;
      case 'c-daily':
        d.emp = { name: '한지우', birth: '1999-12-12', addr: '경기도 고양시 일산동구 중앙로 1200, 702호', tel: '010-6789-0123' };
        d.start = '2027-01-15'; d.end = '2027-01-15'; d.place = '킨텍스 제2전시장 (경기도 고양시 일산서구 킨텍스로 217-59)'; d.job = '전시회 행사 안내·물품 정리';
        d.days = [false, false, false, false, true, false, false];
        d.payType = 'day'; d.pay = '110,000'; d.allow = []; d.cycle = 'day'; d.payDay = '';
        break;
      case 'c-annual':
        d.emp = { name: '오세진', birth: '1990-07-21', addr: '서울특별시 성동구 왕십리로 50, 1502호', tel: '010-7890-1234' };
        d.yr1 = '2027-01-04'; d.yr2 = '2028-01-03'; d.job = '마케팅 기획';
        d.comp = [
          { name: '기본급', amt: '3,000,000', note: '월 소정근로시간 209시간 기준(주휴 포함)' },
          { name: '고정연장근로수당', amt: '230,000', note: '월 10시간분 (통상시급 × 1.5)' },
          { name: '식대', amt: '200,000', note: '비과세' }
        ];
        d.otH = '10'; d.bonus = 'yes'; d.bonusText = '설·추석 각 기본급의 50%'; d.allow = [];
        d.ex.secret = true; d.ex.privacy = true;
        break;
      case 'c-prob':
        d.emp = { name: '윤가은', birth: '1998-01-30', addr: '서울특별시 구로구 디지털로 300, 804호', tel: '010-8901-2345' };
        d.place = '고객센터 (서울특별시 구로구 디지털로 26)'; d.job = '고객 상담 (전화·채팅)';
        d.pay = '2,500,000'; d.prob = true; d.probM = '3'; d.probRate = '90';
        break;
      case 'c-senior':
        d.emp = { name: '강명수', birth: '1966-12-01', addr: '인천광역시 남동구 구월로 99, 603호', tel: '010-9012-3456' };
        d.end = '2028-12-31'; d.place = '본사 공장 (인천광역시 남동구 남동대로 215)'; d.job = '생산 품질 검사 (촉탁)';
        d.pay = '2,600,000';
        d.ins = { emp: true, acc: true, pen: false, hea: true };
        break;
      case 'c-en':
        d.emp = { name: 'NGUYEN VAN AN', birth: '1996-09-09', addr: '12, Saemal-ro, Guro-gu, Seoul', tel: '010-9876-5432' };
        d.start = '2027-02-01'; d.end = '2028-01-31'; d.place = 'Factory (77, Mullyu-ro, Icheon-si, Gyeonggi-do)'; d.job = 'Machine operation (production line)';
        d.t1 = '08:30'; d.t2 = '17:30'; d.pay = '2,400,000'; d.allow = [{ name: '식대 Meal allowance', amt: '200,000' }];
        d.ex.privacy = true;
        break;
      default:
        d.ex.privacy = true;
    }
    if (t.prob === 'on') d.prob = true;
    return d;
  }
  $('[data-sample]').addEventListener('click', function () {
    if ((raw(doc.emp.name) || has(doc.pay)) && !w.confirm('지금 적은 내용을 예시로 바꿀까요? 보관함에 저장하지 않은 내용은 사라져요.')) return;
    if (!raw(db.me.name)) Object.keys(SAMPLE_ME).forEach(function (k) { if (!raw(db.me[k]) || k === 'size') db.me[k] = SAMPLE_ME[k]; });
    var keep = { stamp: doc.stamp, copies: doc.copies };
    doc = Object.assign(sampleDoc(tplOf(doc)), keep);
    fill(); persist(); hidePreview();
    T.msg(el, '예시로 채웠어요. "미리보기"를 누르면 모양을 볼 수 있어요.', 'ok');
  });

  /* ───── 우리 회사·도장 ───── */
  function meSummary() {
    var m = db.me;
    $('[data-me-sum]').textContent = m.name ? m.name + (m.size === '4' ? ' · 5명 미만' : ' · 5명 이상') + (m.stamp ? ' · 도장 있음' : '') : '아직 적지 않았어요';
    var q = T.store('quote.v1').get({}) || {}, qm = q.me || {};
    $('[data-me-import]').hidden = !(qm.name && !raw(m.name));
  }
  $('[data-me-copy]').addEventListener('click', function () {
    var qm = (T.store('quote.v1').get({}) || {}).me || {};
    ['name', 'ceo', 'bizno', 'addr', 'tel', 'stamp'].forEach(function (k) { if (qm[k]) db.me[k] = qm[k]; });
    fill(); persist(true);
    T.msg(el, '견적서 도구에 적은 우리 회사 정보를 불러왔어요.', 'ok');
  });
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
      var data = x.getImageData(0, 0, c.width, c.height), p = data.data, Wd = c.width, H = c.height;
      /* 바탕색 = 테두리 픽셀의 평균. 바탕색과 가까운 곳을 투명하게 */
      var br = 0, bg = 0, bb = 0, n = 0;
      function addPx(ix) { br += p[ix]; bg += p[ix + 1]; bb += p[ix + 2]; n++; }
      for (var xx = 0; xx < Wd; xx++) { addPx(xx * 4); addPx(((H - 1) * Wd + xx) * 4); }
      for (var yy = 0; yy < H; yy++) { addPx(yy * Wd * 4); addPx((yy * Wd + Wd - 1) * 4); }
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

  /* ───── 보관함 ───── */
  function payText(d) {
    var t = tplOf(d);
    if (t.annual) { var A = annualOf(d); return A.month ? '연봉 ' + T.won(A.year) + '원' : ''; }
    var n = num(d.pay);
    return isNaN(n) ? '' : ({ month: '월급 ', day: '일급 ', hour: '시급 ' }[d.payType] || '') + T.won(n) + '원';
  }
  function listRow(name, meta, acts) {
    return T.h('div', { class: 'to-row' }, [
      T.h('span', { class: 'to-name', text: name, title: name }),
      T.h('span', { class: 'to-meta', text: meta || '' })
    ].concat(acts.map(function (a) { return T.h('button', { type: 'button', class: 'btn line sm', text: a[0], onclick: a[1] }); })));
  }
  function docsList() {
    var boxEl = $('[data-docs]');
    boxEl.innerHTML = '';
    $('[data-docs-sum]').textContent = db.docs.length + '건';
    db.docs.slice().sort(function (a, b) { return (b.savedAt || '').localeCompare(a.savedAt || ''); }).forEach(function (d) {
      boxEl.appendChild(listRow((raw(d.emp && d.emp.name) || '(이름 없음)') + ' · ' + tplOf(d).name, [d.start ? dDot(d.start) + ' 시작' : '', payText(d)].filter(Boolean).join(' · '), [
        ['열기', function () { doc = fixDoc(clone(d)); fill(); persist(); hidePreview(); T.msg(el, '보관함의 계약서를 열었어요.', 'ok'); el.scrollIntoView({ behavior: 'smooth' }); }],
        ['복사', function () { doc = fixDoc(clone(d)); doc.id = newId(); doc.date = TODAY; delete doc.savedAt; fill(); persist(); hidePreview(); T.msg(el, '복사해서 새 계약서로 만들었어요. 이름·기간 등을 고쳐 쓰세요.', 'ok'); el.scrollIntoView({ behavior: 'smooth' }); }],
        ['삭제', function () { if (!w.confirm('이 계약서를 보관함에서 지울까요?')) return; db.docs.splice(db.docs.indexOf(d), 1); persist(true); docsList(); }]
      ]));
    });
  }
  function keepDoc() {
    var old = db.docs.filter(function (d) { return d.id === doc.id; })[0];
    var copy = clone(doc);
    copy.savedAt = new Date().toISOString();
    if (old) db.docs[db.docs.indexOf(old)] = copy; else db.docs.push(copy);
    persist(true); docsList();
    return !!old;
  }
  $('[data-keep]').addEventListener('click', function () {
    var old = keepDoc();
    T.msg(el, old ? '보관함의 계약서를 고쳐서 저장했어요.' : '보관함에 저장했어요.', 'ok');
  });
  $('[data-new]').addEventListener('click', function () {
    if ((raw(doc.emp.name) || has(doc.pay)) && !w.confirm('지금 계약서를 비우고 새로 만들까요? 보관함에 저장하지 않은 내용은 사라져요.')) return;
    var keep = { look: doc.look, copies: doc.copies, stamp: doc.stamp, cycle: doc.cycle, payDay: doc.payDay, method: doc.method };
    doc = Object.assign(blank(doc.tpl), keep);
    fill(); persist(); hidePreview();
    T.msg(el, '새 계약서를 시작해요.', 'ok');
  });

  /* ───── 단추 ───── */
  function fileName(ext) {
    var who = raw(doc.emp.name).replace(/[\\/:*?"<>|]+/g, '').trim();
    return '근로계약서_' + (who || '이름없음') + '_' + tplOf(doc).name.replace(/[\\/:*?"<>|]+/g, '') + '.' + ext;
  }
  var busy = false;
  function run(btn, label, fn) {
    if (busy) return;
    busy = true; T.busy(btn, true, label);
    T.msg(el, label, 'busy');
    return Promise.resolve().then(fn).then(function (r) { return r; }, function (e) {
      if (w.console) console.error(e);
      T.msg(el, (e && e.known) ? e.message : '만들지 못했어요. 페이지를 새로고침한 뒤 다시 해 주세요.', 'error');
    }).then(function (r) { busy = false; T.busy(btn, false); return r; });
  }
  function badCount() { return checks(doc).filter(function (c) { return c.lv === 'bad'; }).length; }
  function doneMsg(what) {
    var n = badCount();
    return what + (n ? ' 법 기준 점검에 "꼭 고치기"가 ' + n + '개 있어요. 아래 목록을 확인해 주세요.' : '');
  }
  $('[data-pdf]').addEventListener('click', function () {
    var btn = this;
    run(btn, 'PDF를 만들고 있어요…', function () {
      return buildPdf().then(function (bytes) {
        T.save(new Blob([bytes], { type: 'application/pdf' }), fileName('pdf'));
        keepDoc();
        T.msg(el, doneMsg('PDF를 저장했어요: ' + fileName('pdf') + '.'), badCount() ? 'error' : 'ok');
      });
    });
  });
  $('[data-docx]').addEventListener('click', function () {
    var btn = this;
    run(btn, '워드 파일을 만들고 있어요…', function () {
      return buildDocx().then(function (blob) {
        T.save(blob, fileName('docx'));
        keepDoc();
        T.msg(el, doneMsg('워드 파일을 저장했어요: ' + fileName('docx') + '.'), badCount() ? 'error' : 'ok');
      });
    });
  });
  $('[data-print]').addEventListener('click', function () {
    var btn = this, win = null;
    if (busy) return;
    try { win = w.open('', '_blank'); } catch (e) { win = null; }
    if (win) { try { win.document.title = '인쇄 준비 중'; win.document.body.innerHTML = '<p style="font:16px sans-serif;padding:24px">인쇄할 PDF를 만들고 있어요…</p>'; } catch (e) {} }
    run(btn, 'PDF를 만들고 있어요…', function () {
      return buildPdf().then(function (bytes) {
        var url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
        if (win) { win.location.href = url; T.msg(el, '새 창에 PDF를 열었어요. 그 창에서 인쇄 단추를 눌러 주세요.', 'ok'); }
        else { T.save(new Blob([bytes], { type: 'application/pdf' }), fileName('pdf')); T.msg(el, '팝업이 막혀 있어서 PDF를 내려받았어요. 받은 파일을 열어 인쇄해 주세요.', 'ok'); }
        setTimeout(function () { URL.revokeObjectURL(url); }, 120000);
        keepDoc();
      }, function (e) { if (win) win.close(); throw e; });
    });
  });
  var pv = $('[data-preview]');
  function hidePreview() { pv.hidden = true; pv.innerHTML = ''; }
  $('[data-view]').addEventListener('click', function () {
    var btn = this;
    run(btn, '미리보기를 그리고 있어요…', function () {
      return buildPdf().then(function (bytes) {
        return T.pdfjs(el).then(function (pj) { return pj.open(bytes); }).then(function (pdf) {
          pv.innerHTML = ''; pv.hidden = false;
          var chain = Promise.resolve();
          for (var i = 1; i <= pdf.numPages; i++) {
            (function (n) {
              chain = chain.then(function () { return pdf.getPage(n); }).then(function (page) {
                return T.renderPage(page, 2, 0, 2000);
              }).then(function (cv) { cv.className = 'qt-page'; pv.appendChild(cv); });
            })(i);
          }
          return chain.then(function () {
            T.closePdf(pdf);
            T.msg(el, doneMsg('미리보기예요 (' + pv.children.length + '쪽). 마음에 들면 "PDF 저장"을 눌러 주세요.'), badCount() ? 'error' : 'ok');
            pv.scrollIntoView({ behavior: 'smooth', block: 'start' });
          });
        });
      });
    });
  });
  function b64(bytes) {
    var s = '', CH = 0x8000;
    for (var i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    return w.btoa(s);
  }
  $('[data-to-sign]').addEventListener('click', function () {
    var btn = this;
    run(btn, 'PDF를 만들고 있어요…', function () {
      return buildPdf().then(function (bytes) {
        var name = fileName('pdf'), ok = false;
        try { w.sessionStorage.setItem('officeGuide.handoff.sign', JSON.stringify({ name: name, b64: b64(bytes), t: Date.now() })); ok = true; } catch (e) {}
        keepDoc();
        if (!ok) {
          T.save(new Blob([bytes], { type: 'application/pdf' }), name);
          T.msg(el, 'PDF를 내려받았어요. PDF 서명 도구에서 이 파일을 열어 서명해 주세요.', 'ok');
          return;
        }
        T.msg(el, 'PDF 서명 도구로 옮겨요…', 'busy');
        setTimeout(function () { $('[data-sign-link]').click(); }, 0);
      });
    });
  });

  fill();
  if (!raw(db.me.name)) $('[data-me-box]').open = true;
  /* 글꼴·라이브러리를 미리 받아 두면 첫 PDF 가 빨라요 */
  var warm = setTimeout(function () { T.paper(el).catch(function () {}); }, 1500);

  return function () {
    clearTimeout(warm); clearTimeout(saveTimer); persist(true);
  };
});
