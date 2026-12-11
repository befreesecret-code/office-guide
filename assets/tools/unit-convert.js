/* 단위 변환 — 넓이(평)·길이·무게·부피·온도·데이터·속도. 값 하나를 넣으면 모든 단위로 한꺼번에 보여 줘요. */
OGT.def('unit-convert', function (el, T) {
  var $ = function (s) { return T.$(s, el); };
  /* [이름, 기준 단위로 바꾸는 곱셈 값] — 기준: 넓이 ㎡, 길이 m, 무게 kg, 부피 L, 데이터 B, 속도 m/s */
  var U = {
    area: { def: 'py', note: '1평 = 400/121 ㎡ ≈ 3.3058㎡ 이에요. 1단보 = 300평, 1정보 = 3,000평으로 계산했어요.', list: [
      ['py', '평 (坪)', 400 / 121], ['m2', '제곱미터 (㎡)', 1], ['km2', '제곱킬로미터 (㎢)', 1e6], ['ha', '헥타르 (ha)', 1e4], ['a', '아르 (a)', 100],
      ['ft2', '제곱피트 (ft²)', 0.09290304], ['ac', '에이커 (acre)', 4046.8564224], ['dan', '단보 (300평)', 120000 / 121], ['jeong', '정보 (3,000평)', 1200000 / 121]] },
    length: { def: 'cm', note: '1인치 = 2.54cm, 1피트 = 30.48cm, 1마일 = 1,609.344m 예요. 1자(尺)는 10/33m(약 30.3cm)로 계산했어요.', list: [
      ['mm', '밀리미터 (mm)', 0.001], ['cm', '센티미터 (cm)', 0.01], ['m', '미터 (m)', 1], ['km', '킬로미터 (km)', 1000],
      ['in', '인치 (inch)', 0.0254], ['ft', '피트 (ft)', 0.3048], ['yd', '야드 (yd)', 0.9144], ['mi', '마일 (mile)', 1609.344], ['ja', '자 (尺)', 10 / 33]] },
    weight: { def: 'kg', note: '1파운드 = 453.59237g, 1온스 = 28.349523125g 이에요. 근은 고기 기준 600g, 관은 3.75kg, 돈은 3.75g(금 1돈)으로 계산했어요. 채소·과일 1근은 375g으로 쓰기도 해요.', list: [
      ['mg', '밀리그램 (mg)', 1e-6], ['g', '그램 (g)', 0.001], ['kg', '킬로그램 (kg)', 1], ['t', '톤 (t)', 1000],
      ['oz', '온스 (oz)', 0.028349523125], ['lb', '파운드 (lb)', 0.45359237], ['geun', '근 (600g)', 0.6], ['gwan', '관 (3.75kg)', 3.75], ['don', '돈 (3.75g)', 0.00375]] },
    volume: { def: 'L', note: '갤런과 액량 온스는 미국 단위예요 (1갤런 = 3.785411784L). 1cc = 1mL 예요.', list: [
      ['mL', '밀리리터 (mL)', 0.001], ['L', '리터 (L)', 1], ['m3', '세제곱미터 (㎥)', 1000], ['cc', '시시 (cc)', 0.001],
      ['gal', '갤런 (미국 gal)', 3.785411784], ['floz', '액량 온스 (미국 fl oz)', 0.0295735295625]] },
    temp: { def: 'C', note: '화씨 = 섭씨 × 9/5 + 32, 켈빈 = 섭씨 + 273.15 예요.', list: [['C', '섭씨 (℃)'], ['F', '화씨 (℉)'], ['K', '켈빈 (K)']] },
    data: { def: 'GB', note: '1KB = 1,024바이트로 계산했어요(컴퓨터·윈도우 방식). 하드디스크·USB 상자에 적힌 용량은 1KB = 1,000바이트 기준이라 조금 다르게 보여요.', list: [
      ['B', '바이트 (B)', 1], ['KB', '킬로바이트 (KB)', 1024], ['MB', '메가바이트 (MB)', Math.pow(1024, 2)], ['GB', '기가바이트 (GB)', Math.pow(1024, 3)],
      ['TB', '테라바이트 (TB)', Math.pow(1024, 4)], ['PB', '페타바이트 (PB)', Math.pow(1024, 5)]] },
    speed: { def: 'kmh', note: '1노트 = 시속 1.852km, 1마일 = 1.609344km 예요.', list: [
      ['kmh', '시속 킬로미터 (km/h)', 1 / 3.6], ['ms', '초속 미터 (m/s)', 1], ['mph', '마일 시속 (mph)', 0.44704], ['kn', '노트 (knot)', 1852 / 3600]] }
  };
  var cat = 'area', val = $('[data-val]'), sel = $('[data-unit]'), tbody = T.$('tbody', $('[data-out]'));

  function fmt(x) {
    if (!isFinite(x)) return '—';
    var a = Math.abs(x);
    if (a !== 0 && (a >= 1e15 || a < 1e-6)) return x.toExponential(6).replace(/\.?0+e/, 'e').replace('e', ' × 10^');
    return Number(x.toPrecision(12)).toLocaleString('ko-KR', { maximumFractionDigits: 10 });
  }
  function temp(v, from, to) {
    var c = from === 'C' ? v : from === 'F' ? (v - 32) * 5 / 9 : v - 273.15;
    return to === 'C' ? c : to === 'F' ? c * 9 / 5 + 32 : c + 273.15;
  }
  function units() {
    sel.innerHTML = '';
    U[cat].list.forEach(function (u) { sel.appendChild(T.h('option', { value: u[0], text: u[1] })); });
    sel.value = U[cat].def;
    $('[data-note]').textContent = U[cat].note;
  }
  function calc() {
    var raw = val.value.replace(/[,\s]/g, ''), v = Number(raw);
    tbody.innerHTML = '';
    if (raw === '' || !isFinite(v)) { T.msg(el, raw === '' ? '' : '숫자를 적어 주세요.', raw === '' ? '' : 'error'); return; }
    T.msg(el, '');
    var c = U[cat], from = sel.value, fu = c.list.filter(function (u) { return u[0] === from; })[0];
    c.list.forEach(function (u) {
      var r = cat === 'temp' ? temp(v, from, u[0]) : v * fu[2] / u[2], s = fmt(r);
      var tr = T.h('tr', { class: u[0] === from ? 'on' : null }, [
        T.h('th', { scope: 'row', text: u[1] }),
        T.h('td', {}, [s, T.h('button', { type: 'button', class: 'tool-copy', text: '복사', onclick: function () {
          var t = s.indexOf('×') < 0 ? s.replace(/,/g, '') : String(r);
          if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { T.msg(el, t + ' 을(를) 복사했어요.', 'ok'); });
        } })])
      ]);
      tbody.appendChild(tr);
    });
  }
  T.$$('[data-cat]', el).forEach(function (b) {
    b.addEventListener('click', function () {
      cat = b.getAttribute('data-cat');
      T.$$('[data-cat]', el).forEach(function (x) { x.classList.toggle('on', x === b); });
      units(); calc();
    });
  });
  val.addEventListener('input', calc);
  sel.addEventListener('change', calc);
  units(); calc();
});
