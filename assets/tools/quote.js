/* 견적서·거래명세서 만들기 (도구 id: quote)

   - 우리 회사 정보·도장·거래처·품목·보관함은 이 기기(localStorage 'officeGuide.tool.quote.v1')에만 저장해요.
   - 금액 계산: 공급가액 = 수량 × 단가(원 미만 반올림). 세액은 줄마다 계산해서 더해요(세금계산서와 같은 방식).
     부가세 별도: 세액 = 공급가액 ÷ 10 / 포함: 세액 = 금액 ÷ 11, 공급가액 = 금액 − 세액 / 면세: 세액 0.
     원 미만은 버림(기본) 또는 반올림. 음수(할인 줄)도 같은 방식(0 쪽으로 버림).
   - PDF 는 paper.js(나눔고딕), 엑셀은 ExcelJS(수식 포함: 수량·단가를 고치면 금액·합계가 다시 계산돼요). */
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

  var ME_KEYS = ['name', 'ceo', 'bizno', 'addr', 'type', 'item', 'tel', 'fax', 'email', 'person', 'bank'];
  var CL_KEYS = ['name', 'honor', 'person', 'bizno', 'ceo', 'addr', 'type', 'item', 'tel', 'email'];
  var KIND = { quote: '견적서', stmt: '거래명세서' };

  function blankItem() { return { date: '', name: '', spec: '', unit: '', qty: '', price: '', note: '' }; }
  function nextNo(kind, date) {
    var pre = (kind === 'stmt' ? 'T' : 'Q') + '-' + String(date || TODAY).replace(/-/g, '') + '-', max = 0;
    db.docs.forEach(function (d) {
      if (d.no && d.no.indexOf(pre) === 0) { var n = parseInt(d.no.slice(pre.length), 10); if (n > max) max = n; }
    });
    return pre + (max + 1 < 10 ? '0' : '') + (max + 1);
  }
  function blank(kind) {
    return {
      kind: kind, no: nextNo(kind, TODAY), date: TODAY, title: '', valid: '견적일로부터 30일', due: '', pay: '', copies: 'two',
      client: { honor: '귀중' }, items: [blankItem(), blankItem(), blankItem()], vat: 'add', round: 'floor', notes: '', stamp: true, blank: true
    };
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  var doc = db.draft && db.draft.items ? db.draft : blank('quote');
  if (!doc.client) doc.client = { honor: '귀중' };
  if (!doc.items || !doc.items.length) doc.items = [blankItem()];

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
  function lineOf(it, d) {
    var name = String(it.name || '').trim();
    var qRaw = String(it.qty == null ? '' : it.qty).trim(), pRaw = String(it.price == null ? '' : it.price).trim();
    var on = !!(name || qRaw || pRaw);
    var qty = qRaw === '' ? (on ? 1 : 0) : T.parseNum(qRaw), price = T.parseNum(pRaw);
    if (!on) return { on: false, qty: 0, price: 0, supply: 0, tax: 0 };
    if (isNaN(qty) || isNaN(price)) return { on: true, bad: true, qty: 0, price: 0, supply: 0, tax: 0 };
    var amt = Math.round(qty * price), s, t;
    if (d.vat === 'incl') { t = rnd(amt / 11, d.round); s = amt - t; }
    else if (d.vat === 'none') { s = amt; t = 0; }
    else { s = amt; t = rnd(amt / 10, d.round); }
    return { on: true, qty: qty, price: price, supply: s, tax: t, qtyText: qRaw === '' ? '1' : qRaw };
  }
  function calc(d) {
    var supply = 0, tax = 0, bad = 0;
    var lines = d.items.map(function (it) {
      var l = lineOf(it, d);
      supply += l.supply; tax += l.tax; if (l.bad) bad++;
      return l;
    });
    return { lines: lines, supply: supply, tax: tax, total: supply + tax, bad: bad };
  }
  function korTotal(n) { return '일금 ' + (n < 0 ? '마이너스 ' : '') + T.hangulMoney(n) + '원정'; }
  function fmtBiz(s) {
    var dg = String(s || '').replace(/\D/g, '');
    return dg.length === 10 ? dg.slice(0, 3) + '-' + dg.slice(3, 5) + '-' + dg.slice(5) : String(s || '');
  }
  function fmtQty(v) {
    var n = T.parseNum(v);
    if (isNaN(n)) return String(v);
    return n.toLocaleString('ko-KR', { maximumFractionDigits: 4 });
  }
  function dateKo(s) {
    var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? m[1] + '년 ' + (+m[2]) + '월 ' + (+m[3]) + '일' : String(s || '');
  }
  function dateDot(s) {
    var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? m[1] + '. ' + (+m[2]) + '. ' + (+m[3]) + '.' : String(s || '');
  }

  /* ───── 화면 채우기 ───── */
  function getPath(o, path) { return path.split('.').reduce(function (a, k) { return a == null ? a : a[k]; }, o); }
  function setPath(o, path, v) {
    var ks = path.split('.'), last = ks.pop();
    var t = ks.reduce(function (a, k) { if (a[k] == null || typeof a[k] !== 'object') a[k] = {}; return a[k]; }, o);
    t[last] = v;
  }
  function fieldVal(inp) { return inp.type === 'checkbox' ? inp.checked : inp.value; }
  function showKind() {
    $('[data-qt]').classList.toggle('is-stmt', doc.kind === 'stmt');
    $$('[data-kind]').forEach(function (b) {
      var on = b.getAttribute('data-kind') === doc.kind;
      b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $$('[data-only]').forEach(function (n) { n.hidden = n.getAttribute('data-only') !== doc.kind; });
  }
  function fill() {
    showKind();
    $$('[data-f]').forEach(function (inp) {
      var v = getPath(doc, inp.getAttribute('data-f'));
      if (inp.type === 'checkbox') inp.checked = v !== false;
      else inp.value = v == null ? '' : v;
    });
    $$('[data-m]').forEach(function (inp) { inp.value = db.me[inp.getAttribute('data-m')] || ''; });
    renderRows(); totals(); meSummary(); stampView(); lists();
  }

  /* 품목 줄 */
  var rowsBox = $('[data-rows]');
  function rowHtml(it, i) {
    var r = T.h('div', { class: 'qt-row', 'data-i': i });
    function inp(k, cls, ph, extra) {
      var a = { class: 'tin qt-c-' + cls, 'data-k': k, placeholder: ph, autocomplete: 'off', 'aria-label': ph };
      Object.assign(a, extra || {});
      var x = T.h('input', a); x.value = it[k] == null ? '' : it[k];
      return x;
    }
    r.appendChild(T.h('span', { class: 'qt-no', text: String(i + 1) }));
    r.appendChild(inp('date', 'date', '월/일'));
    r.appendChild(inp('name', 'name', '품목 이름', { list: 'qt-products' }));
    r.appendChild(inp('spec', 'spec', '규격'));
    r.appendChild(inp('unit', 'unit', '단위'));
    r.appendChild(inp('qty', 'qty', '수량', { inputmode: 'decimal' }));
    r.appendChild(inp('price', 'price', '단가', { inputmode: 'numeric' }));
    r.appendChild(T.h('span', { class: 'qt-c-amt' }, [T.h('b', { 'data-amt': '' }), T.h('small', { 'data-tax': '' })]));
    r.appendChild(inp('note', 'note', '비고'));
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
      $('[data-amt]', r).textContent = l && l.on ? (l.bad ? '숫자 확인' : T.won(l.supply)) : '';
      $('[data-tax]', r).textContent = l && l.on && !l.bad ? (doc.vat === 'none' ? '면세' : '세액 ' + T.won(l.tax)) : '';
      r.classList.toggle('is-bad', !!(l && l.bad));
      var star = $('[data-act=star]', r), known = findProduct(doc.items[i].name);
      star.textContent = known ? '★' : '☆';
    });
    return c;
  }
  function totals() {
    var c = rowAmounts();
    $('[data-t=supply]').textContent = T.won(c.supply);
    $('[data-t=tax]').textContent = doc.vat === 'none' ? '0 (면세)' : T.won(c.tax);
    $('[data-t=total]').textContent = T.won(c.total);
    $('[data-t=kor]').textContent = korTotal(c.total) + ' (₩' + T.won(c.total) + ')';
  }

  rowsBox.addEventListener('input', function (e) {
    var t = e.target, r = t.closest('.qt-row');
    if (!r || !t.hasAttribute('data-k')) return;
    var i = +r.getAttribute('data-i');
    doc.items[i][t.getAttribute('data-k')] = t.value;
    totals(); persist();
  });
  rowsBox.addEventListener('change', function (e) {
    var t = e.target, r = t.closest('.qt-row');
    if (!r) return;
    var i = +r.getAttribute('data-i'), k = t.getAttribute('data-k'), it = doc.items[i];
    if (k === 'name') {                       /* 저장한 품목 이름을 고르면 규격·단위·단가를 채워요 */
      var p = findProduct(t.value);
      if (p) {
        ['spec', 'unit', 'price', 'note'].forEach(function (f) { if (!String(it[f] || '').trim() && p[f] != null && p[f] !== '') it[f] = String(p[f]); });
        renderRows(); totals(); persist();
      }
    }
    if (k === 'price' || k === 'qty') {        /* 쉼표를 넣어 보기 좋게 */
      var n = T.parseNum(t.value);
      if (t.value.trim() !== '' && !isNaN(n)) {
        t.value = k === 'price' ? n.toLocaleString('ko-KR', { maximumFractionDigits: 2 }) : fmtQty(n);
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
      var name = String(it.name || '').trim();
      if (!name) { T.msg(el, '품목 이름을 먼저 적어 주세요.', 'error'); return; }
      var p = findProduct(name), rec = { name: name, spec: it.spec || '', unit: it.unit || '', price: it.price || '', note: it.note || '' };
      if (p) Object.assign(p, rec); else db.products.push(rec);
      persist(true); lists();
      T.msg(el, '"' + name + '" 품목을 저장했어요.', 'ok');
    }
    renderRows(); totals(); persist();
  });
  $('[data-add]').addEventListener('click', function () {
    doc.items.push(blankItem()); renderRows(); persist();
    var last = $$('.qt-row', rowsBox).pop();
    if (last) $('.qt-c-name', last).focus();
  });

  /* 일반 칸 */
  el.addEventListener('input', function (e) {
    var t = e.target;
    if (t.hasAttribute('data-f')) {
      setPath(doc, t.getAttribute('data-f'), fieldVal(t));
      if (/^(vat|round)$/.test(t.getAttribute('data-f'))) totals();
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
      if (f === 'vat' || f === 'round') totals();
      if (f === 'date' && isAutoNo()) { doc.no = nextNo(doc.kind, doc.date); $('[data-f=no]').value = doc.no; }
      if (f === 'client.bizno') { t.value = fmtBiz(t.value); doc.client.bizno = t.value; }
      persist();
    } else if (t.getAttribute('data-m') === 'bizno') {
      t.value = fmtBiz(t.value); db.me.bizno = t.value; persist();
    }
  });
  function isAutoNo() { return /^[QT]-\d{8}-\d+$/.test(doc.no || '') && !db.docs.some(function (d) { return d.no === doc.no && d.kind === doc.kind; }); }

  /* 문서 종류 */
  $$('[data-kind]').forEach(function (b) {
    b.addEventListener('click', function () {
      var k = b.getAttribute('data-kind');
      if (k === doc.kind) return;
      var auto = isAutoNo();
      doc.kind = k;
      if (auto) doc.no = nextNo(k, doc.date);
      fill(); persist();
    });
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
      pb.appendChild(listRow(p.name, [p.spec, p.unit, p.price ? p.price + '원' : ''].filter(Boolean).join(' · '), [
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
  function addProduct(p) {
    var it = blankItem();
    it.name = p.name || ''; it.spec = p.spec || ''; it.unit = p.unit || ''; it.price = p.price || ''; it.note = p.note || '';
    var empty = doc.items.filter(function (x) { return !String(x.name || '').trim() && !String(x.price || '').trim() && !String(x.qty || '').trim(); })[0];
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
    var c = doc.client, name = String(c.name || '').trim();
    if (!name) { T.msg(el, '받는 곳 상호를 먼저 적어 주세요.', 'error'); return; }
    var old = findClient(name), rec = {};
    CL_KEYS.forEach(function (k) { rec[k] = c[k] || ''; });
    if (old) Object.assign(old, rec); else db.clients.push(rec);
    persist(true); lists();
    T.msg(el, '"' + name + '" 거래처를 저장했어요.', 'ok');
  });

  /* 엑셀로 내보내기·불러오기 */
  var CL_COLS = [['name', '상호'], ['ceo', '대표자'], ['bizno', '사업자등록번호'], ['addr', '주소'], ['type', '업태'], ['item', '종목'], ['tel', '전화'], ['email', '이메일'], ['person', '담당자'], ['honor', '호칭']];
  var PR_COLS = [['name', '품목'], ['spec', '규격'], ['unit', '단위'], ['price', '단가'], ['note', '비고']];
  var CL_ALIAS = { name: /^(상호|거래처|거래처명|업체|업체명|회사|회사명|상호명|이름)$/, ceo: /^(대표|대표자|대표자명|성명)$/, bizno: /(사업자|등록번호)/, addr: /주소/, type: /^업태$/, item: /^종목$/, tel: /(전화|연락처|휴대폰)/, email: /(이메일|메일|e-?mail)/i, person: /담당/, honor: /호칭/ };
  var PR_ALIAS = { name: /^(품목|품명|품목명|상품|상품명|제품|제품명|이름)$/, spec: /(규격|사양)/, unit: /^단위$/, price: /(단가|가격|판매가|금액)/, note: /(비고|메모)/ };
  function sheetOut(cols, rows, name) {
    return T.exceljs(el).then(function (X) {
      var wb = new X.Workbook(), ws = wb.addWorksheet(name);
      ws.columns = cols.map(function (c) { return { header: c[1], key: c[0], width: c[0] === 'addr' ? 40 : c[0] === 'name' ? 24 : 16 }; });
      rows.forEach(function (r) {
        var o = {};
        cols.forEach(function (c) { o[c[0]] = c[0] === 'price' ? (isNaN(T.parseNum(r.price)) || r.price === '' ? r.price : T.parseNum(r.price)) : (r[c[0]] || ''); });
        ws.addRow(o);
      });
      ws.getRow(1).font = { bold: true };
      ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F2EF' } };
      if (name === '품목') ws.getColumn('price').numFmt = '#,##0';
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
      if (hi < 0) throw new Error('첫 줄에서 "' + (keyName === 'name' && alias === PR_ALIAS ? '품목' : '상호') + '" 칸을 찾지 못했어요. "엑셀로 내려받기"로 받은 모양에 맞춰 주세요.');
      var out = [];
      aoa.slice(hi + 1).forEach(function (row) {
        var o = {}, any = false;
        Object.keys(map).forEach(function (k) { o[k] = String(row[map[k]] == null ? '' : row[map[k]]).trim(); if (o[k]) any = true; });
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
    sheetOut(PR_COLS, db.products.length ? db.products : [{ name: 'A4 복사용지', spec: '80g 500매', unit: '박스', price: '28000', note: '' }], '품목')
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
      var c = calc(d);
      box.appendChild(listRow(KIND[d.kind] + ' ' + d.no, [dateDot(d.date), d.client && d.client.name, T.won(c.total) + '원'].filter(Boolean).join(' · '), [
        ['열기', function () { doc = clone(d); fill(); persist(); T.msg(el, d.no + ' 문서를 열었어요.', 'ok'); el.scrollIntoView({ behavior: 'smooth' }); }],
        ['복사', function () { doc = clone(d); doc.date = TODAY; doc.no = nextNo(doc.kind, TODAY); fill(); persist(); T.msg(el, '복사해서 새 번호(' + doc.no + ')로 만들었어요.', 'ok'); el.scrollIntoView({ behavior: 'smooth' }); }],
        ['삭제', function () { if (!confirm(d.no + ' 문서를 보관함에서 지울까요?')) return; db.docs.splice(db.docs.indexOf(d), 1); persist(true); docsList(); }]
      ]));
    });
  }
  $('[data-keep]').addEventListener('click', function () {
    if (!check(true)) return;
    var old = db.docs.filter(function (d) { return d.no === doc.no && d.kind === doc.kind; })[0];
    var copy = clone(doc); copy.savedAt = new Date().toISOString();
    if (old) db.docs[db.docs.indexOf(old)] = copy; else db.docs.push(copy);
    persist(true); docsList();
    T.msg(el, old ? '보관함의 ' + doc.no + ' 문서를 고쳐서 저장했어요.' : '보관함에 저장했어요 (' + doc.no + ').', 'ok');
  });
  $('[data-new]').addEventListener('click', function () {
    var c = calc(doc);
    if ((c.total || doc.client.name) && !confirm('지금 문서를 비우고 새로 만들까요? 보관함에 저장하지 않은 내용은 사라져요.')) return;
    var kind = doc.kind, keep = { vat: doc.vat, round: doc.round, stamp: doc.stamp, blank: doc.blank, copies: doc.copies };
    doc = Object.assign(blank(kind), keep);
    fill(); persist(); hidePreview();
  });
  $('[data-convert]').addEventListener('click', function () {
    var k = doc.kind === 'quote' ? 'stmt' : 'quote';
    doc = clone(doc); doc.kind = k; doc.date = TODAY; doc.no = nextNo(k, TODAY);
    fill(); persist(); hidePreview();
    T.msg(el, '같은 내용으로 ' + KIND[k] + '를 만들었어요 (' + doc.no + '). 확인하고 저장해 주세요.', 'ok');
    el.scrollIntoView({ behavior: 'smooth' });
  });
  $('[data-docs-xlsx]').addEventListener('click', function () {
    if (!db.docs.length) { T.msg(el, '보관함에 저장한 문서가 없어요.', 'error'); return; }
    T.exceljs(el).then(function (X) {
      var wb = new X.Workbook(), ws = wb.addWorksheet('문서 목록');
      ws.columns = [
        { header: '종류', key: 'k', width: 11 }, { header: '문서번호', key: 'no', width: 16 }, { header: '날짜', key: 'd', width: 12 },
        { header: '거래처', key: 'c', width: 24 }, { header: '건명', key: 't', width: 28 }, { header: '품목 수', key: 'n', width: 8 },
        { header: '공급가액', key: 's', width: 14 }, { header: '세액', key: 'x', width: 12 }, { header: '합계', key: 'g', width: 14 }
      ];
      db.docs.slice().sort(function (a, b) { return (a.date || '').localeCompare(b.date || ''); }).forEach(function (d) {
        var c = calc(d);
        ws.addRow({ k: KIND[d.kind], no: d.no, d: d.date, c: d.client && d.client.name || '', t: d.title || '', n: c.lines.filter(function (l) { return l.on; }).length, s: c.supply, x: c.tax, g: c.total });
      });
      var last = ws.rowCount;
      ws.addRow({ k: '합계', s: { formula: 'SUM(G2:G' + last + ')' }, x: { formula: 'SUM(H2:H' + last + ')' }, g: { formula: 'SUM(I2:I' + last + ')' } }).font = { bold: true };
      ['s', 'x', 'g'].forEach(function (k) { ws.getColumn(k).numFmt = '#,##0'; });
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
    if (!String(doc.client.name || '').trim()) { T.msg(el, '받는 곳 상호를 적어 주세요.', 'error'); $('[data-f="client.name"]').focus(); return null; }
    if (!c.lines.some(function (l) { return l.on; })) { T.msg(el, '품목을 하나 이상 적어 주세요.', 'error'); var n = $('.qt-c-name', rowsBox); if (n) n.focus(); return null; }
    if (c.bad) { T.msg(el, '수량이나 단가에 숫자가 아닌 글자가 있어요. 빨간 줄을 확인해 주세요.', 'error'); return null; }
    if (!quiet && !String(db.me.name || '').trim()) {
      $('[data-me-box]').open = true;
      T.msg(el, '우리 회사 상호를 적어 주세요 ("보내는 곳" 칸).', 'error');
      $('[data-m=name]').focus();
      return null;
    }
    return c;
  }
  function fileName(ext) {
    var who = String(doc.client.name || '').replace(/[\\/:*?"<>|]+/g, '').trim();
    return KIND[doc.kind] + '_' + doc.no + (who ? '_' + who : '') + '.' + ext;
  }

  /* ───── PDF ───── */
  function dataBytes(url) {
    var b = atob(url.split(',')[1]), u = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    return u;
  }
  function contact(p) {
    return [p.tel && '전화 ' + p.tel, p.fax && '팩스 ' + p.fax, p.email].filter(Boolean).join('  ·  ');
  }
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

  function drawQuote(D, d, c, stamp) {
    var me = db.me, L = 15, W = 180, R = L + W;
    var cols = [
      { w: 8, label: 'No', align: 'center' }, { w: 47, label: '품목', align: 'left' }, { w: 22, label: '규격', align: 'center' },
      { w: 16, label: '수량', align: 'right' }, { w: 22, label: '단가', align: 'right' }, { w: 26, label: '공급가액', align: 'right' },
      { w: 22, label: '세액', align: 'right' }, { w: 17, label: '비고', align: 'center' }
    ];
    var rowH = 7.4, headH = 8, BOTTOM = 284;
    var items = d.items.map(function (it, i) { return { it: it, l: c.lines[i] }; }).filter(function (x) { return x.l.on; });
    /* 아래쪽 칸(합계 줄 + 조건 + 비고)의 높이 */
    var conds = [['유효기간', d.valid], ['납기', d.due], ['결제 조건', d.pay], ['입금 계좌', me.bank]].filter(function (x) { return String(x[1] || '').trim(); });
    var noteLines = String(d.notes || '').trim() ? D.wrap(d.notes, W - 30 - 3.2, 9) : [];
    var notesH = noteLines.length ? Math.max(12, noteLines.length * 4.6 + 4) : 0;
    var footH = rowH + (conds.length ? 4 + conds.length * 7 : 0) + (notesH ? 3 + notesH : 0);
    var pages = [], idx = 0, first = true;
    while (true) {
      var top = first ? 106 : 32, cap = Math.floor((BOTTOM - top - headH) / rowH), left = items.length - idx;
      if (left * rowH + footH <= BOTTOM - top - headH) { pages.push({ top: top, from: idx, to: items.length, last: true }); break; }
      var take = left > cap ? cap : Math.max(0, left - 1);
      if (take === 0 && !first && left > 0) take = 1;
      pages.push({ top: top, from: idx, to: idx + take, last: false });
      idx += take; first = false;
      if (pages.length > 60) break;
    }
    var total = pages.length;
    pages.forEach(function (P, pi) {
      var pg = D.page();
      if (pi === 0) {
        pg.text('견 적 서', 105, 25, { size: 26, bold: true, align: 'center', spacing: 5 });
        var tw = D.width('견 적 서', 26, true) + 5 * 4 / D.K.MM;
        pg.line(105 - tw / 2 - 3, 28.6, 105 + tw / 2 + 3, 28.6, { lw: 0.55 });
        pg.line(105 - tw / 2 - 3, 29.7, 105 + tw / 2 + 3, 29.7, { lw: 0.25 });
        /* 왼쪽: 문서 정보·받는 곳 */
        var ly = 42;
        pg.text('문서번호', L, ly, { size: 8.5, color: '#666666' }); pg.text(d.no, L + 18, ly, { size: 9.5 }); ly += 6;
        pg.text('견적일자', L, ly, { size: 8.5, color: '#666666' }); pg.text(dateKo(d.date), L + 18, ly, { size: 9.5 }); ly += 11;
        var nm = d.client.name || '', hon = d.client.honor || '귀중', nsz = 15;
        while (nsz > 10 && D.width(nm, nsz, true) + D.width(' ' + hon, 11) > 85) nsz -= 0.5;
        var nw = pg.text(nm, L, ly, { size: nsz, bold: true });
        pg.text(' ' + hon, L + nw, ly, { size: 11 });
        pg.line(L, ly + 2.2, L + 85, ly + 2.2, { lw: 0.35 });
        ly += 8.5;
        if (d.client.person) { pg.text('참조', L, ly, { size: 8.5, color: '#666666' }); pg.cell(L + 16, ly - 4.2, 70, 5.6, d.client.person, { size: 9.5, pad: 0, minSize: 7 }); ly += 6; }
        if (d.title) { pg.text('건명', L, ly, { size: 8.5, color: '#666666' }); pg.cell(L + 16, ly - 4.2, 70, 5.6, d.title, { size: 9.5, pad: 0, bold: true, minSize: 7 }); ly += 6; }
        pg.text('아래와 같이 견적합니다.', L, Math.max(ly + 3, 86), { size: 9.5 });
        /* 오른쪽: 공급자 */
        partyBox(pg, 103, 36, 92, 9.4, '공급자', me, { color: '#333333', fill: '#f2f2ef', rows: 5, seal: true, stamp: d.stamp !== false ? stamp : null });
        /* 합계금액 */
        pg.cell(L, 92, 34, 11, '', { fill: '#f2f2ef', stroke: '#333333', lw: 0.25 });
        pg.text('합계금액', L + 17, 96.6, { size: 10, bold: true, align: 'center' });
        pg.text(d.vat === 'incl' ? '(부가세 포함)' : d.vat === 'none' ? '(면세)' : '(공급가액+세액)', L + 17, 100.6, { size: 7, color: '#555555', align: 'center' });
        pg.rect(L + 34, 92, W - 34, 11, { stroke: '#333333', lw: 0.25 });
        var kor = korTotal(c.total), num = '(₩' + T.won(c.total) + ')', ksz = 13;
        while (ksz > 9 && D.width(kor, ksz, true) + D.width(num, 11.5, true) + 12 > W - 34) ksz -= 0.5;
        pg.text(kor, L + 38, pg.midBase(92, 11, ksz), { size: ksz, bold: true });
        pg.text(num, R - 4, pg.midBase(92, 11, 11.5), { size: 11.5, bold: true, align: 'right' });
        pg.rect(L, 92, W, 11, { stroke: '#111111', lw: 0.45 });
      } else {
        pg.text('견적서 (계속)', L, 20, { size: 13, bold: true });
        pg.text(d.no + ' · ' + (d.client.name || '') + ' ' + (d.client.honor || ''), R, 20, { size: 8.5, color: '#666666', align: 'right' });
        pg.line(L, 23, R, 23, { lw: 0.4 });
      }
      /* 품목 표 */
      var rows = [];
      for (var k = P.from; k < P.to; k++) {
        var x = items[k], it = x.it, l = x.l;
        rows.push([String(k + 1), it.name, it.spec, fmtQty(l.qtyText) + (it.unit ? ' ' + it.unit : ''), T.won(l.price), T.won(l.supply), d.vat === 'none' ? '' : T.won(l.tax), it.note]);
      }
      var used = P.top + headH + rows.length * rowH;
      if (d.blank !== false) {
        var room = P.last ? BOTTOM - footH - used : BOTTOM - used;
        var extra = Math.max(0, Math.floor(room / rowH + 0.001));
        if (P.last && extra > 14) extra = 14;
        for (var e = 0; e < extra; e++) rows.push(['', '', '', '', '', '', '', '']);
      }
      var y = pg.table(L, P.top, cols, rows, { rh: rowH, size: 8.8, stroke: '#555555', lw: 0.2, headFill: '#f2f2ef', minSize: 6.5 });
      if (P.last) {
        /* 합계 줄 */
        var w5 = cols[0].w + cols[1].w + cols[2].w + cols[3].w + cols[4].w;
        pg.cell(L, y, w5, rowH, '합        계', { size: 9.5, bold: true, align: 'center', fill: '#f2f2ef', stroke: '#555555', lw: 0.2 });
        pg.cell(L + w5, y, cols[5].w, rowH, T.won(c.supply), { size: 9, bold: true, align: 'right', fill: '#f2f2ef', stroke: '#555555', lw: 0.2 });
        pg.cell(L + w5 + cols[5].w, y, cols[6].w, rowH, d.vat === 'none' ? '면세' : T.won(c.tax), { size: 9, bold: true, align: 'right', fill: '#f2f2ef', stroke: '#555555', lw: 0.2 });
        pg.cell(L + w5 + cols[5].w + cols[6].w, y, cols[7].w, rowH, '', { fill: '#f2f2ef', stroke: '#555555', lw: 0.2 });
        pg.rect(L, P.top, W, y + rowH - P.top, { stroke: '#111111', lw: 0.45 });
        y += rowH + 4;
        conds.forEach(function (cd) {
          pg.cell(L, y, 30, 7, cd[0], { size: 8.5, bold: true, align: 'center', fill: '#f2f2ef', stroke: '#555555', lw: 0.2 });
          pg.cell(L + 30, y, W - 30, 7, cd[1], { size: 9, stroke: '#555555', lw: 0.2, minSize: 6.5 });
          y += 7;
        });
        if (conds.length) y += 3;
        if (notesH) {
          pg.cell(L, y, 30, notesH, '비고', { size: 8.5, bold: true, align: 'center', fill: '#f2f2ef', stroke: '#555555', lw: 0.2 });
          pg.rect(L + 30, y, W - 30, notesH, { stroke: '#555555', lw: 0.2 });
          noteLines.forEach(function (ln, i) { pg.text(ln, L + 31.6, y + 5.6 + i * 4.6, { size: 9 }); });
        }
      } else {
        pg.rect(L, P.top, W, y - P.top, { stroke: '#111111', lw: 0.45 });
      }
      if (total > 1) pg.text((pi + 1) + ' / ' + total, 105, 291, { size: 8, color: '#888888', align: 'center' });
    });
  }

  function drawStmt(D, d, c, stamp) {
    var me = db.me, L = 12, W = 186;
    var cols = [
      { w: 12, label: '월일', align: 'center' }, { w: 52, label: '품목', align: 'left' }, { w: 24, label: '규격', align: 'center' },
      { w: 16, label: '수량', align: 'right' }, { w: 22, label: '단가', align: 'right' }, { w: 26, label: '공급가액', align: 'right' },
      { w: 21, label: '세액', align: 'right' }, { w: 13, label: '비고', align: 'center' }
    ];
    var items = d.items.map(function (it, i) { return { it: it, l: c.lines[i] }; }).filter(function (x) { return x.l.on; });
    var rowH = 6, headH = 6.4, botH = 8;
    var note = String(d.notes || '').replace(/\s*\n\s*/g, ' / ').trim();
    function capacity(H, last) { return Math.floor((H - 6 - 62 - headH - (last ? botH + (note ? 6 : 0) : 0)) / rowH); }
    var two = d.copies !== 'one' && items.length <= capacity(148.5, true);
    var copies = d.copies === 'one' ? [['공급받는자 보관용', '#1f4fa0']] : [['공급자 보관용', '#c0392b'], ['공급받는자 보관용', '#1f4fa0']];
    function copy(pg, y0, H, label, col, from, to, last, pageNo, pageAll) {
      var R = L + W, fl = col === '#c0392b' ? '#fbeeee' : col === '#1f4fa0' ? '#edf2fb' : '#f2f2ef';
      pg.text('거 래 명 세 서', 105, y0 + 15, { size: 18, bold: true, align: 'center', spacing: 3, color: col });
      pg.text('(' + label + ')', R, y0 + 15, { size: 8, align: 'right', color: col });
      pg.text('No. ' + d.no + (pageAll > 1 ? '   (' + pageNo + '/' + pageAll + ')' : ''), L, y0 + 15, { size: 8, color: '#444444' });
      partyBox(pg, L, y0 + 20, 92, 7.2, '공급자', me, { color: col, fill: fl, rows: 4, seal: true, stamp: d.stamp !== false ? stamp : null });
      partyBox(pg, L + 94, y0 + 20, 92, 7.2, '공급받는자', d.client, { color: col, fill: fl, rows: 4, seal: false });
      var sy = y0 + 20 + 7.2 * 4 + 2.2;
      pg.cell(L, sy, 20, 8, '거래일자', { size: 8, align: 'center', fill: fl, stroke: col, lw: 0.2, color: col });
      pg.cell(L + 20, sy, 36, 8, dateKo(d.date), { size: 9, align: 'center', stroke: col, lw: 0.2 });
      pg.cell(L + 56, sy, 20, 8, '합계금액', { size: 8, align: 'center', fill: fl, stroke: col, lw: 0.2, color: col });
      pg.rect(L + 76, sy, W - 76, 8, { stroke: col, lw: 0.2 });
      var kor = korTotal(c.total), num = '(₩' + T.won(c.total) + ')', ksz = 10.5;
      while (ksz > 7.5 && D.width(kor, ksz, true) + D.width(num, 10, true) + 8 > W - 76) ksz -= 0.5;
      pg.text(kor, L + 79, pg.midBase(sy, 8, ksz), { size: ksz, bold: true });
      pg.text(num, R - 2.5, pg.midBase(sy, 8, 10), { size: 10, bold: true, align: 'right' });
      pg.rect(L, sy, W, 8, { stroke: col, lw: 0.45 });
      var ty = sy + 10;
      var rows = [];
      for (var k = from; k < to; k++) {
        var x = items[k], it = x.it, l = x.l;
        rows.push([it.date || '', it.name, it.spec, fmtQty(l.qtyText) + (it.unit ? ' ' + it.unit : ''), T.won(l.price), T.won(l.supply), d.vat === 'none' ? '' : T.won(l.tax), it.note]);
      }
      if (d.blank !== false) {
        var cap = capacity(H, last);
        while (rows.length < cap) rows.push(['', '', '', '', '', '', '', '']);
      }
      var y = pg.table(L, ty, cols, rows, { rh: rowH, size: 8.2, stroke: col, lw: 0.2, headFill: fl, minSize: 6 });
      if (last) {
        var cw = [18, 28, 14, 24, 18, 30, 16, 38], labels = ['공급가액', T.won(c.supply), '세액', d.vat === 'none' ? '면세' : T.won(c.tax), '합계', T.won(c.total), '인수자', ''];
        var cx = L;
        labels.forEach(function (t, i) {
          var isL = i % 2 === 0;
          pg.cell(cx, y, cw[i], botH, t, { size: isL ? 8 : 9, bold: !isL, align: isL ? 'center' : 'right', fill: isL ? fl : null, stroke: col, lw: 0.2, color: isL ? col : '#111111' });
          cx += cw[i];
        });
        pg.text('(인)', L + W - 2, pg.midBase(y, botH, 7.5), { size: 7.5, color: col, align: 'right' });
        pg.rect(L, ty, W, y + botH - ty, { stroke: col, lw: 0.45 });
        if (note) pg.cell(L, y + botH + 1, W, 5.5, '비고: ' + note, { size: 8, pad: 0.5, minSize: 6, lines: 1 });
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
      var parts = [], i = 0;
      while (true) {
        var capLast = capacity(297, true), capMid = capacity(297, false), left = items.length - i;
        if (left <= capLast) { parts.push([i, items.length, true]); break; }
        var take = Math.min(capMid, left - 1);
        parts.push([i, i + take, false]); i += take;
      }
      parts.forEach(function (pt, pi) { copy(D.page(), 0, 297, cp[0], cp[1], pt[0], pt[1], pt[2], pi + 1, parts.length); });
    });
  }

  function buildPdf() {
    var c = check();
    if (!c) return Promise.resolve(null);
    var d = clone(doc);
    return T.paper(el).then(function (K) {
      return K.create({ title: KIND[d.kind] + ' ' + d.no, author: db.me.name || '', subject: (d.client.name || '') + ' ' + KIND[d.kind] });
    }).then(function (D) {
      var st = d.stamp !== false && db.me.stamp ? D.pdf.embedPng(dataBytes(db.me.stamp)) : Promise.resolve(null);
      return st.then(function (stamp) {
        if (d.kind === 'stmt') drawStmt(D, d, c, stamp); else drawQuote(D, d, c, stamp);
        return D.save();
      });
    });
  }

  /* ───── 엑셀 ───── */
  function buildXlsx() {
    var c = check();
    if (!c) return Promise.resolve(null);
    var d = clone(doc), me = db.me;
    return T.exceljs(el).then(function (X) {
      var wb = new X.Workbook();
      wb.creator = '직장인 생활백서'; wb.created = new Date();
      var ws = wb.addWorksheet(KIND[d.kind], {
        pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true,
          margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 } },
        views: [{ showGridLines: false }]
      });
      var F = '맑은 고딕';
      var thin = { style: 'thin', color: { argb: 'FF666666' } }, med = { style: 'medium', color: { argb: 'FF111111' } };
      var box = { top: thin, left: thin, bottom: thin, right: thin };
      var grey = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F2EF' } };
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
      /* 열: A No·월일 | B 품목 | C 규격 | D 수량 | E 단위 | F 단가 | G 공급가액 | H 세액 | I 비고 */
      ws.columns = [{ width: 7 }, { width: 26 }, { width: 13 }, { width: 8 }, { width: 7 }, { width: 13 }, { width: 14 }, { width: 12 }, { width: 13 }];
      var title = d.kind === 'stmt' ? '거 래 명 세 서' : '견 적 서';
      merge('A1', 'I2', title, { size: 22, bold: true, align: 'center' });
      ws.getRow(1).height = 22; ws.getRow(2).height = 22;
      ['A2', 'B2', 'C2', 'D2', 'E2', 'F2', 'G2', 'H2', 'I2'].forEach(function (r) { ws.getCell(r).border = { bottom: { style: 'double', color: { argb: 'FF111111' } } }; });
      var r0 = 4;
      /* 공급자 칸 (E~I), 받는 쪽 (A~D) */
      /* 사업자 칸: 세로 제목 열 V, 항목 열 K, 값 열 A~B (합쳐요) */
      function party(V, K, A, B, lab, p, seal, rowStart, rows) {
        merge(V + rowStart, V + (rowStart + rows - 1), lab.split('').join('\n'), { size: 9.5, bold: true, align: 'center', wrap: true, fill: true, border: true });
        var defs = [['등록번호', fmtBiz(p.bizno)], ['상호', p.name], ['주소', p.addr], ['업태·종목', [p.type, p.item].filter(Boolean).join(' / ')], ['연락처', contact(p)]].slice(0, rows);
        defs.forEach(function (df, i) {
          var r = rowStart + i;
          cell(K + r, df[0], { size: 9, align: 'center', fill: true }).border = box;
          var v = df[1] || '';
          if (df[0] === '상호' && p.ceo) v = v + '   (대표 ' + p.ceo + ')' + (seal ? '  (인)' : '');
          merge(A + r, B + r, v, { size: df[0] === '상호' ? 10 : 9, bold: df[0] === '상호' || df[0] === '등록번호', shrink: true, border: true });
          ws.getRow(r).height = 21;
        });
      }
      var rows5 = 5;
      if (d.kind === 'stmt') {
        party('A', 'B', 'C', 'D', '공급자', me, true, r0, 4);
        party('E', 'F', 'G', 'I', '공급받는자', d.client, false, r0, 4);
        rows5 = 4;
      } else {
        cell('A' + r0, '문서번호', { size: 9, color: 'FF666666' }); merge('B' + r0, 'D' + r0, d.no, { size: 10 });
        cell('A' + (r0 + 1), '견적일자', { size: 9, color: 'FF666666' }); merge('B' + (r0 + 1), 'D' + (r0 + 1), dateKo(d.date), { size: 10 });
        merge('A' + (r0 + 2), 'D' + (r0 + 2), (d.client.name || '') + '  ' + (d.client.honor || '귀중'), { size: 14, bold: true });
        ['A', 'B', 'C', 'D'].forEach(function (l) { ws.getCell(l + (r0 + 2)).border = { bottom: thin }; });
        merge('A' + (r0 + 3), 'D' + (r0 + 3), d.client.person ? '참조: ' + d.client.person : '', { size: 10 });
        merge('A' + (r0 + 4), 'D' + (r0 + 4), (d.title ? '건명: ' + d.title + '   ' : '') + '아래와 같이 견적합니다.', { size: 10, shrink: true });
        party('E', 'F', 'G', 'I', '공급자', me, true, r0, 5);
      }
      var tr = r0 + rows5 + 1;
      /* 합계금액 */
      merge('A' + tr, 'B' + tr, '합계금액 ' + (d.vat === 'incl' ? '(부가세 포함)' : d.vat === 'none' ? '(면세)' : '(공급가액+세액)'), { size: 10, bold: true, align: 'center', fill: true, border: true, shrink: true });
      ws.getRow(tr).height = 26;
      /* 품목 표 */
      var hr = tr + 2;
      var heads = [d.kind === 'stmt' ? '월일' : 'No', '품목', '규격', '수량', '단위', '단가', '공급가액', '세액', '비고'];
      heads.forEach(function (h, i) { cell('ABCDEFGHI'[i] + hr, h, { size: 9.5, bold: true, align: 'center', fill: true }).border = box; });
      var items = d.items.map(function (it, i) { return { it: it, l: c.lines[i] }; }).filter(function (x) { return x.l.on; });
      var fr = hr + 1, vf = d.vat === 'none' ? 0 : 1;
      var rnd2 = d.round === 'round' ? 'ROUND' : 'TRUNC';
      items.forEach(function (x, i) {
        var r = fr + i, it = x.it, l = x.l;
        cell('A' + r, d.kind === 'stmt' ? (it.date || '') : i + 1, { size: 9.5, align: 'center' });
        cell('B' + r, it.name || '', { size: 9.5, shrink: true });
        cell('C' + r, it.spec || '', { size: 9, align: 'center', shrink: true });
        cell('D' + r, l.qty, { size: 9.5, align: 'right', fmt: '#,##0.####' });
        cell('E' + r, it.unit || '', { size: 9, align: 'center' });
        cell('F' + r, l.price, { size: 9.5, align: 'right', fmt: '#,##0' });
        var amt = 'ROUND(D' + r + '*F' + r + ',0)';
        if (d.vat === 'incl') {
          cell('H' + r, { formula: rnd2 + '(' + amt + '/11,0)', result: l.tax }, { size: 9.5, align: 'right', fmt: '#,##0' });
          cell('G' + r, { formula: amt + '-H' + r, result: l.supply }, { size: 9.5, align: 'right', fmt: '#,##0' });
        } else {
          cell('G' + r, { formula: amt, result: l.supply }, { size: 9.5, align: 'right', fmt: '#,##0' });
          cell('H' + r, vf ? { formula: rnd2 + '(G' + r + '/10,0)', result: l.tax } : 0, { size: 9.5, align: 'right', fmt: '#,##0' });
        }
        cell('I' + r, it.note || '', { size: 9, align: 'center', shrink: true });
        'ABCDEFGHI'.split('').forEach(function (L) { ws.getCell(L + r).border = box; });
        ws.getRow(r).height = 19;
      });
      var blanks = d.blank !== false ? Math.max(0, 12 - items.length) : 0;
      for (var b = 0; b < blanks; b++) {
        var rr = fr + items.length + b;
        'ABCDEFGHI'.split('').forEach(function (L) { ws.getCell(L + rr).border = box; });
        ws.getRow(rr).height = 19;
      }
      var lr = fr + items.length + blanks - 1, sr = lr + 1;
      merge('A' + sr, 'F' + sr, '합        계', { size: 10, bold: true, align: 'center', fill: true, border: true });
      cell('G' + sr, { formula: 'SUM(G' + fr + ':G' + lr + ')', result: c.supply }, { size: 10, bold: true, align: 'right', fmt: '#,##0', fill: true }).border = box;
      cell('H' + sr, { formula: 'SUM(H' + fr + ':H' + lr + ')', result: c.tax }, { size: 10, bold: true, align: 'right', fmt: '#,##0', fill: true }).border = box;
      cell('I' + sr, '', { fill: true }).border = box;
      ws.getRow(sr).height = 21;
      /* 합계금액 칸: 한글 금액(한국어 엑셀의 NUMBERSTRING, 없으면 숫자) + 숫자 */
      var tot = 'G' + sr + '+H' + sr;
      merge('C' + tr, 'G' + tr, { formula: 'IFERROR("일금 "&NUMBERSTRING(' + tot + ',1)&"원정","일금 "&TEXT(' + tot + ',"#,##0")&"원정")', result: korTotal(c.total) }, { size: 13, bold: true, border: true, shrink: true });
      merge('H' + tr, 'I' + tr, { formula: tot, result: c.total }, { size: 12, bold: true, align: 'right', fmt: '"(₩"#,##0")"', border: true });
      /* 아래 조건·비고 */
      var y = sr + 2;
      var conds = d.kind === 'stmt' ? [['입금 계좌', me.bank]] : [['유효기간', d.valid], ['납기', d.due], ['결제 조건', d.pay], ['입금 계좌', me.bank]];
      conds.filter(function (x) { return String(x[1] || '').trim(); }).forEach(function (cd) {
        merge('A' + y, 'B' + y, cd[0], { size: 9.5, bold: true, align: 'center', fill: true, border: true });
        merge('C' + y, 'I' + y, cd[1], { size: 9.5, border: true, shrink: true });
        ws.getRow(y).height = 20; y++;
      });
      if (String(d.notes || '').trim()) {
        var n = String(d.notes).split('\n').length;
        merge('A' + y, 'B' + (y + Math.max(1, n) - 1), '비고', { size: 9.5, bold: true, align: 'center', fill: true, border: true });
        merge('C' + y, 'I' + (y + Math.max(1, n) - 1), d.notes, { size: 9.5, wrap: true, border: true });
        y += n;
      }
      if (d.kind === 'stmt') {
        y++;
        merge('F' + y, 'G' + y, '인수자', { size: 9.5, align: 'center', fill: true, border: true });
        merge('H' + y, 'I' + y, '(인)', { size: 9.5, align: 'right', border: true });
        ws.getRow(y).height = 24;
      }
      /* 도장 */
      if (d.stamp !== false && me.stamp) {
        var id = wb.addImage({ base64: me.stamp, extension: 'png' });
        /* 상호 줄(엑셀 r0+1 행 = 0부터 세면 r0)의 "(인)" 자리에 걸치게 */
        if (d.kind === 'stmt') ws.addImage(id, { tl: { col: 2.55, row: r0 - 0.55 }, ext: { width: 56, height: 56 } });
        else ws.addImage(id, { tl: { col: 8.3, row: r0 - 0.55 }, ext: { width: 56, height: 56 } });
      }
      ws.pageSetup.printArea = 'A1:I' + Math.max(y, sr);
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
        autoKeep();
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
        autoKeep();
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
        autoKeep();
      });
    });
  });
  var pv = $('[data-preview]');
  function hidePreview() { pv.hidden = true; pv.innerHTML = ''; }
  $('[data-view]').addEventListener('click', function () {
    var btn = this;
    run(btn, '미리보기를 그리고 있어요…', function () {
      return buildPdf().then(function (bytes) {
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
            T.msg(el, '미리보기예요 (' + pv.children.length + '쪽). 마음에 들면 "PDF 저장"을 눌러 주세요.', 'ok');
            pv.scrollIntoView({ behavior: 'smooth', block: 'start' });
          });
        });
      });
    });
  });
  /* PDF·엑셀을 받으면 보관함에도 자동으로 넣어 둬요 (같은 번호는 고쳐 저장) */
  function autoKeep() {
    var old = db.docs.filter(function (d) { return d.no === doc.no && d.kind === doc.kind; })[0];
    var copy = clone(doc); copy.savedAt = new Date().toISOString();
    if (old) db.docs[db.docs.indexOf(old)] = copy; else db.docs.push(copy);
    persist(true); docsList();
  }

  fill();
  if (!db.me.name) $('[data-me-box]').open = true;
  /* 글꼴·라이브러리를 미리 받아 두면 첫 PDF 가 빨라요 */
  var warm = setTimeout(function () { T.paper(el).catch(function () {}); }, 1500);

  return function () { clearTimeout(warm); clearTimeout(saveTimer); persist(true); };
});
