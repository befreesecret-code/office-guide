/* PDF → JPG/PNG — 각 쪽을 그림 파일로 */
OGT.def('pdf-to-jpg', function (el, T) {
  var $ = function (s) { return T.$(s, el); };
  var drop = $('[data-drop]'), after = $('[data-after]'), go = $('[data-go]'), out = $('[data-out]');
  var pdfjs = null, doc = null, file = null, results = [], run = 0;
  var list = T.list($('[data-list]'), { change: function () { if (!list.items.length) clear(); } });

  function clear() {
    run++; T.closePdf(doc); doc = file = null; results = [];
    out.innerHTML = ''; after.hidden = true; drop.hidden = false; T.msg(el, '');
  }
  $('[data-clear]').addEventListener('click', function () { list.clear(); });

  T.drop(el, drop, {
    ok: T.isPdf, bad: 'PDF 파일만 넣을 수 있어요.',
    files: function (fs) {
      var f = fs[0], my = ++run;
      T.msg(el, '파일을 읽고 있어요…', 'busy');
      T.pdfjs(el).then(function (P) { pdfjs = P; return f.arrayBuffer(); })
        .then(function (buf) { return pdfjs.open(new Uint8Array(buf)); })
        .then(function (d) {
          if (my !== run) { T.closePdf(d); return; }
          doc = d; file = f;
          list.items = []; list.add([{ name: f.name, meta: T.num(d.numPages) + '쪽 · ' + T.bytes(f.size) }]);
          drop.hidden = true; after.hidden = false; out.innerHTML = '';
          T.msg(el, T.num(d.numPages) + '쪽짜리 PDF예요.');
        }, function (e) {
          var m = String(e && (e.name + e.message));
          T.msg(el, /Password/i.test(m) ? '암호가 걸린 PDF예요. 암호를 푼 뒤 다시 넣어 주세요.' : 'PDF를 열 수 없어요. 파일이 손상되었거나 PDF가 아닐 수 있어요.', 'error');
        });
    }
  });

  go.addEventListener('click', function () {
    if (!doc) return;
    var idx, my = run;
    try {
      idx = $('[data-range]').value.trim() ? T.pages($('[data-range]').value, doc.numPages)
        : Array.apply(null, Array(doc.numPages)).map(function (_, i) { return i; });
    } catch (e) { T.msg(el, e.message, 'error'); return; }
    var fmt = $('[data-fmt]').value, type = fmt === 'png' ? 'image/png' : 'image/jpeg';
    var scale = (+$('[data-dpi]').value) / 72, stem = T.stem(file.name), pad = String(doc.numPages).length;
    results = []; out.innerHTML = '';
    T.busy(go, true, '바꾸고 있어요…');
    idx.reduce(function (p, i, k) {
      return p.then(function () {
        if (my !== run) throw new Error('stop');
        T.msg(el, '바꾸고 있어요… ' + (k + 1) + ' / ' + idx.length + '쪽', 'busy');
        return doc.getPage(i + 1);
      }).then(function (pg) { return T.renderPage(pg, scale, 0, 8000); })
        .then(function (c) { return T.blob(c, type, 0.9).then(function (b) { c.width = c.height = 1; return b; }); })
        .then(function (b) {
          var name = stem + '-' + String(i + 1).padStart(pad, '0') + '.' + fmt;
          results.push({ name: name, blob: b });
          out.appendChild(T.h('div', { class: 'to-row' }, [
            T.h('span', { class: 'to-name', text: name }),
            T.h('span', { class: 'to-meta', text: T.bytes(b.size) }),
            T.h('button', { type: 'button', class: 'btn line sm', text: '내려받기', onclick: function () { T.save(b, name); } })
          ]));
        });
    }, T.frame()).then(function () {
      if (results.length === 1) { T.save(results[0].blob, results[0].name); T.msg(el, '1쪽을 그림으로 바꿨어요. 내려받기를 시작했어요.', 'ok'); return; }
      return T.zip(el, results, stem + ' 그림.zip').then(function (z) {
        T.msg(el, T.num(results.length) + '쪽을 그림으로 바꿨어요. ZIP 묶음(' + T.bytes(z.size) + ')으로 내려받기를 시작했어요. 한 장씩 받으려면 아래 목록을 쓰세요.', 'ok');
      });
    }).then(null, function (e) { if (e.message !== 'stop') T.msg(el, e.message || '바꾸지 못했어요.', 'error'); })
      .then(function () { T.busy(go, false); });
  });
  return function () { run++; T.closePdf(doc); };
});
