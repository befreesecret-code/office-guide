/* 이미지 용량 줄이기 · 크기 조절 */
OGT.def('image-compress', function (el, T) {
  var $ = function (s) { return T.$(s, el); };
  var go = $('[data-go]'), after = $('[data-after]'), out = $('[data-out]'), zipBtn = $('[data-zip]');
  var results = [];
  var list = T.list($('[data-list]'), { change: function () { after.hidden = !list.items.length; go.disabled = !list.items.length; } });
  if (!T.canEncode('image/webp')) { var o = T.$('option[value=webp]', el); o.disabled = true; o.textContent += ' — 이 브라우저는 지원 안 함'; }

  $('[data-q]').addEventListener('input', function () { $('[data-qv]').textContent = this.value; });
  $('[data-max]').addEventListener('change', function () { $('[data-custom]').hidden = this.value !== 'custom'; });
  T.drop(el, $('[data-drop]'), {
    ok: T.isImage, bad: '사진·그림 파일만 넣을 수 있어요.',
    files: function (fs) { list.add(fs.map(function (f) { return { name: f.name, file: f, meta: T.bytes(f.size) }; })); }
  });
  $('[data-clear]').addEventListener('click', function () { list.clear(); out.innerHTML = ''; results = []; zipBtn.hidden = true; T.msg(el, ''); });
  zipBtn.addEventListener('click', function () { T.zip(el, results, '줄인 사진.zip'); });

  go.addEventListener('click', function () {
    var mx = $('[data-max]').value, max = mx === 'custom' ? Math.max(16, Math.floor(+$('[data-px]').value) || 0) : +mx;
    var fmt = $('[data-fmt]').value, q = +$('[data-q]').value / 100, before = 0, after_ = 0;
    out.innerHTML = ''; results = []; zipBtn.hidden = true;
    T.busy(go, true, '줄이고 있어요…');
    list.items.reduce(function (p, it, k) {
      return p.then(function () {
        T.msg(el, '줄이고 있어요… ' + (k + 1) + ' / ' + list.items.length, 'busy');
        var f = it.file, kind = fmt === 'same' ? (T.isHeic(f) ? 'jpg' : T.typeOf(f)) : fmt;
        return T.convert(el, f, { type: T.TYPES[kind], quality: q, maxSide: max }).then(function (r) {
          var keep = !T.isHeic(f) && r.blob.size >= f.size && r.width === r.srcWidth && kind === T.typeOf(f);
          var blob = keep ? f : r.blob, name = T.stem(f.name) + '.' + kind;
          before += f.size; after_ += blob.size;
          results.push({ name: name, blob: blob });
          var pct = Math.round((1 - blob.size / f.size) * 100);
          T.resultRow(out, name, keep ? '더 줄일 수 없어 원본을 그대로 뒀어요' :
            T.bytes(f.size) + ' → <b>' + T.bytes(blob.size) + '</b> (' + (pct >= 0 ? pct + '% 줄었어요' : (-pct) + '% 늘었어요') + ') · ' + r.width + '×' + r.height, blob);
        }, function (e) { T.resultRow(out, f.name, '<span style="color:#b3261e">' + (e.message || '열 수 없어요') + '</span>'); });
      });
    }, T.frame()).then(function () {
      zipBtn.hidden = results.length < 2;
      if (results.length === 1) T.save(results[0].blob, results[0].name);
      if (results.length) T.msg(el, results.length + '장 줄였어요. 합계 ' + T.bytes(before) + ' → ' + T.bytes(after_) + ' (' + Math.max(0, Math.round((1 - after_ / before) * 100)) + '% 줄었어요)' + (results.length > 1 ? ' — 한 장씩 받거나 ZIP으로 모두 받으세요.' : ' — 내려받기를 시작했어요.'), 'ok');
    }).then(function () { T.busy(go, false); });
  });
});
