/* 날짜 계산 — D-day, 두 날짜 사이, 날짜 더하기·빼기, 만 나이 */
OGT.def('date-calc', function (el, T) {
  var $ = function (s) { return T.$(s, el); };
  var out = $('[data-out]'), note = $('[data-note]'), tab = 'dday', DAY = 864e5;
  var WD = ['일', '월', '화', '수', '목', '금', '토'];

  function iso(t) { var d = new Date(t); return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0'); }
  function today() { var n = new Date(); return Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()); }
  function read(inp) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(inp.value);
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : null;
  }
  function kdate(t) { var d = new Date(t); return d.getUTCFullYear() + '년 ' + (d.getUTCMonth() + 1) + '월 ' + d.getUTCDate() + '일 (' + WD[d.getUTCDay()] + ')'; }
  function cell(k, v, unit, big) {
    return T.h('div', { class: 'ts' + (big ? ' big' : '') }, [T.h('p', { class: 'ts-k', text: k }), T.h('p', { class: 'ts-v' }, [String(v), unit ? T.h('small', { text: unit }) : null])]);
  }
  function show(cells, n) { out.innerHTML = ''; cells.forEach(function (c) { out.appendChild(c); }); note.textContent = n || ''; }
  /* 달을 더할 때 그 달에 없는 날(31일 등)은 그 달 마지막 날로 */
  function addMonths(t, m) {
    var d = new Date(t), y = d.getUTCFullYear(), mo = d.getUTCMonth() + m, day = d.getUTCDate();
    var last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
    return Date.UTC(y, mo, Math.min(day, last));
  }
  /* a 부터 b 까지 몇 년 몇 개월 며칠 */
  function ymd(a, b) {
    var y = 0, m = 0;
    while (addMonths(a, (y * 12) + 12) <= b) y++;
    while (addMonths(a, y * 12 + m + 1) <= b) m++;
    return [y, m, Math.round((b - addMonths(a, y * 12 + m)) / DAY)];
  }
  function weekdays(a, b) {      /* a~b (양쪽 포함) 중 월~금 */
    var n = Math.round((b - a) / DAY) + 1, full = Math.floor(n / 7), c = full * 5, s = new Date(a).getUTCDay();
    for (var i = 0; i < n % 7; i++) { var wd = (s + full * 7 + i) % 7; if (wd && wd < 6) c++; }
    return c;
  }

  var calc = {
    dday: function () {
      var to = read($('[data-dd-to]')), from = read($('[data-dd-from]'));
      if (to == null || from == null) return T.msg(el, '날짜를 골라 주세요.');
      var n = Math.round((to - from) / DAY), one = $('[data-dd-one]').checked;
      if (one) {
        var k = n + 1;
        show([cell(kdate(to) + '은', k > 0 ? k + '일째' : n === 0 ? '1일째' : '기준일보다 ' + (-n) + '일 전', '', true)],
          '기준 날짜를 1일째로 세면 100일째는 기준일 + 99일이에요. (기념일·출산일 계산에서 쓰는 방식)');
        return;
      }
      var big = n > 0 ? 'D-' + T.num(n) : n === 0 ? 'D-Day' : 'D+' + T.num(-n);
      show([cell(kdate(to), big, '', true), cell(n >= 0 ? '남은 날' : '지난 날', T.num(Math.abs(n)), '일'), cell('남은 주', Math.floor(Math.abs(n) / 7) + '주 ' + (Math.abs(n) % 7), '일')],
        n > 0 ? '목표 날짜까지 ' + T.num(n) + '일 남았어요.' : n === 0 ? '오늘이에요!' : '목표 날짜가 ' + T.num(-n) + '일 지났어요.');
    },
    between: function () {
      var a = read($('[data-bt-a]')), b = read($('[data-bt-b]'));
      if (a == null || b == null) return T.msg(el, '날짜를 골라 주세요.');
      var swap = a > b; if (swap) { var t = a; a = b; b = t; }
      var n = Math.round((b - a) / DAY), p = ymd(a, b);
      show([cell('차이 (끝 날짜 − 시작 날짜)', T.num(n), '일', true), cell('시작일도 포함하면', T.num(n + 1), '일'),
        cell('주로 보면', Math.floor(n / 7) + '주 ' + (n % 7), '일'), cell('년·개월로 보면', (p[0] ? p[0] + '년 ' : '') + p[1] + '개월 ' + p[2], '일'),
        cell('평일 (월~금, 양쪽 포함)', T.num(weekdays(a, b)), '일')],
        (swap ? '앞뒤 날짜를 바꿔서 계산했어요. ' : '') + '평일 수에서 공휴일·대체공휴일은 빼지 않았어요. 정확한 근무일은 달력에서 공휴일을 빼 주세요.');
    },
    add: function () {
      var a = read($('[data-ad-from]')), n = Math.trunc(+$('[data-ad-n]').value), u = $('[data-ad-unit]').value;
      if (a == null) return T.msg(el, '날짜를 골라 주세요.');
      if (!isFinite(n)) return T.msg(el, '숫자를 적어 주세요.', 'error');
      var r = u === 'd' ? a + n * DAY : u === 'w' ? a + n * 7 * DAY : addMonths(a, u === 'm' ? n : n * 12);
      show([cell('결과 날짜', kdate(r), '', true), cell('기준 날짜와 차이', T.num(Math.round((r - a) / DAY)), '일')],
        u === 'm' || u === 'y' ? '그 달에 없는 날(예: 2월 30일)이 되면 그 달의 마지막 날로 맞춰요.' : '');
    },
    age: function () {
      var b = read($('[data-ag-birth]')), on = read($('[data-ag-on]'));
      if (b == null || on == null) return T.msg(el, '날짜를 골라 주세요.');
      if (b > on) return T.msg(el, '생년월일이 기준 날짜보다 늦어요.', 'error');
      var bd = new Date(b), by = bd.getUTCFullYear(), oy = new Date(on).getUTCFullYear();
      /* 그해 생일. 2월 29일생은 평년에 3월 1일로 (Date.UTC 가 알아서 넘겨요) */
      var bday = function (y) { return Date.UTC(y, bd.getUTCMonth(), bd.getUTCDate()); };
      var age = oy - by - (on < bday(oy) ? 1 : 0);
      var next = bday(oy) > on ? bday(oy) : bday(oy + 1);
      show([cell('만 나이', age, '세', true), cell('연 나이 (올해 − 태어난 해)', oy - by, '세'),
        cell('다음 생일까지', T.num(Math.round((next - on) / DAY)), '일'), cell('태어난 지', T.num(Math.round((on - b) / DAY) + 1), '일째')],
        '2023년 6월 28일부터 법령·계약·공문서의 나이는 특별한 규정이 없으면 만 나이로 따져요. 병역·청소년 관련 일부 법은 연 나이를 써요.');
    }
  };
  function run() { T.msg(el, ''); calc[tab](); }

  T.$$('[data-tab]', el).forEach(function (b) {
    b.addEventListener('click', function () {
      tab = b.getAttribute('data-tab');
      T.$$('[data-tab]', el).forEach(function (x) { x.classList.toggle('on', x === b); });
      T.$$('[data-panel]', el).forEach(function (p) { p.hidden = p.getAttribute('data-panel') !== tab; });
      run();
    });
  });
  var t0 = today();
  ['[data-dd-from]', '[data-bt-b]', '[data-ad-from]', '[data-ag-on]'].forEach(function (s) { $(s).value = iso(t0); });
  $('[data-dd-to]').value = iso(t0 + 100 * DAY);
  $('[data-bt-a]').value = iso(Date.UTC(new Date(t0).getUTCFullYear(), 0, 1));
  T.$$('input, select', el).forEach(function (x) { x.addEventListener('input', run); x.addEventListener('change', run); });
  run();
});
