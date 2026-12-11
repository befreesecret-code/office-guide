/* 부가세 계산 — 공급가액 ↔ 합계금액 (세율 10%) */
OGT.def('vat-calc', function (el, T) {
  var $ = function (s) { return T.$(s, el); };
  var val = $('[data-val]'), tbody = T.$('tbody', $('[data-out]')), mode = 'supply';
  var R = { floor: Math.floor, round: Math.round, ceil: Math.ceil };

  function row(k, n, strong) {
    var s = T.num(n) + '원';
    tbody.appendChild(T.h('tr', { class: strong ? 'on' : null }, [T.h('th', { scope: 'row', text: k }), T.h('td', {}, [s, T.h('button', { type: 'button', class: 'tool-copy', text: '복사', onclick: function () {
      if (navigator.clipboard) navigator.clipboard.writeText(String(n)).then(function () { T.msg(el, T.num(n) + ' 을(를) 복사했어요.', 'ok'); });
    } })])]));
  }
  function calc() {
    var raw = val.value.replace(/[,\s원₩]/g, ''), r = R[$('[data-round]').value];
    tbody.innerHTML = '';
    if (!raw) { T.msg(el, ''); return; }
    if (!/^\d{1,15}$/.test(raw)) { T.msg(el, '숫자만 적어 주세요. (쉼표는 있어도 돼요)', 'error'); return; }
    T.msg(el, '');
    var v = +raw, supply, vat;
    if (mode === 'supply') { supply = v; vat = r(v / 10); }
    else { vat = r(v / 11); supply = v - vat; }
    row('공급가액', supply, mode === 'supply'); row('부가세 (10%)', vat); row('합계 (공급가액 + 부가세)', supply + vat, mode === 'total');
    $('[data-note]').textContent = mode === 'supply'
      ? '부가세 = 공급가액 × 10% 예요.'
      : '부가세 = 합계 × 10/110 (= 합계 ÷ 11), 공급가액 = 합계 − 부가세 예요. 1원 미만은 고른 방식대로 처리했어요.';
  }
  T.$$('[data-mode]', el).forEach(function (b) {
    b.addEventListener('click', function () {
      mode = b.getAttribute('data-mode');
      T.$$('[data-mode]', el).forEach(function (x) { x.classList.toggle('on', x === b); });
      $('[data-label]').textContent = mode === 'supply' ? '공급가액 (부가세 빼고)' : '합계 금액 (부가세 포함)';
      calc();
    });
  });
  val.addEventListener('input', calc);
  $('[data-round]').addEventListener('change', calc);
  calc();
});
