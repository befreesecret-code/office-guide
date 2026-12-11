/* 이미지 형식 변환 — HEIC·PNG·WEBP·GIF·BMP → JPG·PNG·WEBP */
OGT.def('image-convert', function (el, T) {
  var $ = function (s) { return T.$(s, el); };
  var go = $('[data-go]'), after = $('[data-after]'), out = $('[data-out]'), zipBtn = $('[data-zip]'), fmtSel = $('[data-fmt]');
  var results = [];
  var list = T.list($('[data-list]'), { change: function () { after.hidden = !list.items.length; go.disabled = !list.items.length; } });
  if (!T.canEncode('image/webp')) { var o = T.$('option[value=webp]', el); o.disabled = true; o.textContent += ' (이 브라우저는 지원 안 함)'; }

  function qShow() { $('[data-qbox]').hidden = fmtSel.value === 'png'; }
  fmtSel.addEventListener('change', qShow); qShow();
  $('[data-q]').addEventListener('input', function () { $('[data-qv]').textContent = this.value; });
  T.drop(el, $('[data-drop]'), {
    ok: T.isImage, bad: '그림 파일만 넣을 수 있어요.',
    files: function (fs) { list.add(fs.map(function (f) { return { name: f.name, file: f, meta: T.bytes(f.size) }; })); }
  });
  $('[data-clear]').addEventListener('click', function () { list.clear(); out.innerHTML = ''; results = []; zipBtn.hidden = true; T.msg(el, ''); });
  zipBtn.addEventListener('click', function () { T.zip(el, results, '바꾼 그림.zip'); });

  go.addEventListener('click', function () {
    var fmt = fmtSel.value, q = +$('[data-q]').value / 100;
    out.innerHTML = ''; results = []; zipBtn.hidden = true;
    T.busy(go, true, '바꾸고 있어요…');
    list.items.reduce(function (p, it, k) {
      return p.then(function () {
        T.msg(el, (T.isHeic(it.file) ? 'HEIC 사진을 풀고 있어요… ' : '바꾸고 있어요… ') + (k + 1) + ' / ' + list.items.length, 'busy');
        return T.convert(el, it.file, { type: T.TYPES[fmt], quality: fmt === 'png' ? undefined : q });
      }).then(function (r) {
        var name = T.stem(it.file.name) + '.' + fmt;
        results.push({ name: name, blob: r.blob });
        T.resultRow(out, name, T.bytes(it.file.size) + ' → <b>' + T.bytes(r.blob.size) + '</b> · ' + r.width + '×' + r.height, r.blob);
      }, function (e) { T.resultRow(out, it.file.name, '<span style="color:#b3261e">' + (e.message || '열 수 없어요') + '</span>'); });
    }, T.frame()).then(function () {
      zipBtn.hidden = results.length < 2;
      if (results.length === 1) T.save(results[0].blob, results[0].name);
      if (results.length) T.msg(el, results.length + '장을 ' + fmt.toUpperCase() + '로 바꿨어요.' + (results.length > 1 ? ' 한 장씩 받거나 ZIP으로 모두 받으세요.' : ' 내려받기를 시작했어요.'), 'ok');
    }).then(function () { T.busy(go, false); });
  });
});
