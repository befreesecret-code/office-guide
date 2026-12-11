/* QR코드 만들기 — 주소·글을 QR코드 그림(PNG·SVG)으로 */
OGT.def('qr-code', function (el, T) {
  var $ = function (s) { return T.$(s, el); };
  var text = $('[data-text]'), after = $('[data-after]'), prev = $('[data-preview]'), qr = null, timer = 0, Q = null;

  function build() {
    var v = text.value;
    if (!v.trim()) { after.hidden = true; T.msg(el, ''); qr = null; return; }
    try {
      Q.stringToBytes = Q.stringToBytesFuncs['UTF-8'];
      qr = Q(0, $('[data-ec]').value);
      qr.addData(v, 'Byte'); qr.make();
    } catch (e) {
      qr = null; after.hidden = true;
      T.msg(el, '글이 너무 길어요. 줄여 주세요. (지금 ' + T.num(new Blob([v]).size) + '바이트)', 'error');
      return;
    }
    var c = draw(Math.min(+$('[data-size]').value, 600));
    c.style.width = c.style.height = '240px';
    prev.innerHTML = ''; prev.appendChild(c); after.hidden = false;
    T.msg(el, 'QR코드를 만들었어요. 휴대폰 카메라로 비춰서 확인해 보세요.', 'ok');
  }
  function draw(px) {
    var n = qr.getModuleCount(), q = 4, cell = Math.max(1, Math.floor(px / (n + q * 2))), size = cell * (n + q * 2);
    var c = T.canvas(size, size), ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, size, size); ctx.fillStyle = $('[data-color]').value;
    for (var r = 0; r < n; r++) for (var k = 0; k < n; k++) if (qr.isDark(r, k)) ctx.fillRect((k + q) * cell, (r + q) * cell, cell, cell);
    return c;
  }
  function svg() {
    var n = qr.getModuleCount(), q = 4, s = n + q * 2, d = '';
    for (var r = 0; r < n; r++) for (var k = 0; k < n; k++) if (qr.isDark(r, k)) d += 'M' + (k + q) + ' ' + (r + q) + 'h1v1h-1z';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + s + ' ' + s + '" shape-rendering="crispEdges">' +
      '<rect width="' + s + '" height="' + s + '" fill="#fff"/><path d="' + d + '" fill="' + $('[data-color]').value + '"/></svg>';
  }
  function soon() { clearTimeout(timer); timer = setTimeout(function () { if (Q) build(); }, 200); }

  T.vendor(el, 'qrcode.js', 'qrcode').then(function (q) { Q = q; build(); }, function () { T.msg(el, '도구를 불러오지 못했어요. 새로고침해 주세요.', 'error'); });
  text.addEventListener('input', soon);
  T.$$('select, input', el).forEach(function (x) { x.addEventListener('change', soon); });
  $('[data-png]').addEventListener('click', function () {
    if (!qr) return;
    T.blob(draw(+$('[data-size]').value), 'image/png').then(function (b) { T.save(b, 'QR코드.png'); });
  });
  $('[data-svg]').addEventListener('click', function () { if (qr) T.save(new Blob([svg()], { type: 'image/svg+xml' }), 'QR코드.svg'); });
  return function () { clearTimeout(timer); };
});
