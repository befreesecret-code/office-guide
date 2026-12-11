/* 금액 한글 변환 — 1234500 → 금 일백이십삼만사천오백원정 / 백이십삼만 사천오백 원 / 金 壹百貳拾參萬肆千伍百원整 */
OGT.def('money-korean', function (el, T) {
  var $ = function (s) { return T.$(s, el); };
  var val = $('[data-val]'), tbody = T.$('tbody', $('[data-out]'));
  var KD = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'], KU = ['', '십', '백', '천'], KB = ['', '만', '억', '조', '경'];
  var HD = ['', '壹', '貳', '參', '肆', '伍', '陸', '柒', '捌', '玖'], HU = ['', '拾', '百', '千'], HB = ['', '萬', '億', '兆', '京'];

  /* 숫자 글자를 뒤에서부터 네 자리씩 → [일의 자리 묶음, 만 묶음, 억 묶음 …] */
  function groups(s) { var g = []; for (var i = s.length; i > 0; i -= 4) g.push(s.slice(Math.max(0, i - 4), i)); return g; }
  /* 네 자리 묶음 하나를 글자로. formal: 십·백·천 앞의 '일'도 적어요 */
  function four(g, D, Uu, formal) {
    var out = '', n = g.length;
    for (var i = 0; i < n; i++) {
      var dgt = +g[i], pos = n - 1 - i;
      if (!dgt) continue;
      out += (dgt === 1 && pos > 0 && !formal ? '' : D[dgt]) + Uu[pos];
    }
    return out;
  }
  function words(s, D, Uu, B, formal, space) {
    var gs = groups(s), parts = [];
    for (var i = gs.length - 1; i >= 0; i--) {
      var w = four(gs[i], D, Uu, formal);
      if (!w) continue;
      if (!formal && i === 1 && +gs[i] === 1 && i === gs.length - 1) w = '';   /* 10,000 → "만" (일만 대신) */
      parts.push(w + B[i]);
    }
    return parts.join(space ? ' ' : '');
  }
  function mixed(s) {      /* 123만 4,500원 */
    var gs = groups(s), parts = [];
    for (var i = gs.length - 1; i >= 0; i--) { var n = +gs[i]; if (n) parts.push(T.num(n) + KB[i]); }
    return parts.join(' ');
  }
  function row(k, v) {
    tbody.appendChild(T.h('tr', {}, [T.h('th', { scope: 'row', text: k }), T.h('td', {}, [v, T.h('button', { type: 'button', class: 'tool-copy', text: '복사', onclick: function () {
      if (navigator.clipboard) navigator.clipboard.writeText(v).then(function () { T.msg(el, '복사했어요: ' + v, 'ok'); });
    } })])]));
  }
  function calc() {
    var s = val.value.replace(/[,\s원₩]/g, '');
    tbody.innerHTML = '';
    if (!s) { T.msg(el, ''); return; }
    if (!/^\d+$/.test(s)) { T.msg(el, '숫자만 적어 주세요. (쉼표는 있어도 돼요)', 'error'); return; }
    s = s.replace(/^0+(?=\d)/, '');
    if (s.length > 20) { T.msg(el, '너무 큰 금액이에요. 경(京) 단위까지만 바꿀 수 있어요.', 'error'); return; }
    T.msg(el, '');
    var comma = s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    if (/^0$/.test(s)) { row('금액 표기', '금 영원정'); row('숫자', '0원'); return; }
    row('금액 표기 (계약서·영수증)', '금 ' + words(s, KD, KU, KB, true) + '원정');
    row('금액 표기 + 숫자', '금 ' + words(s, KD, KU, KB, true) + '원정 (₩' + comma + ')');
    row('읽는 법 (띄어쓰기)', words(s, KD, KU, KB, false, true) + ' 원');
    row('숫자·단위 섞어 쓰기', mixed(s) + '원');
    row('숫자', comma + '원');
    row('한자 (갖은자)', '金 ' + words(s, HD, HU, HB, true) + '원整');
  }
  val.addEventListener('input', calc);
  calc();
});
