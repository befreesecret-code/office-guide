/* PDF 나누기 — 원하는 쪽만 뽑기 / 한 쪽씩 / 몇 쪽씩 */
OGT.def('pdf-split', function (el, T) {
  var $ = function (s) { return T.$(s, el); };
  var go = $('[data-go]'), after = $('[data-after]'), drop = $('[data-drop]');
  var lib = null, src = null, file = null, mode = 'pick';
  var list = T.list($('[data-list]'), { change: function () { if (!list.items.length) reset(); } });

  function reset() { src = file = null; after.hidden = true; drop.hidden = false; T.msg(el, ''); }

  T.$$('[data-mode]', el).forEach(function (b) {
    b.addEventListener('click', function () {
      mode = b.getAttribute('data-mode');
      T.$$('[data-mode]', el).forEach(function (x) { x.classList.toggle('on', x === b); });
      T.$$('[data-panel]', el).forEach(function (p) { p.hidden = p.getAttribute('data-panel') !== mode; });
      T.msg(el, '');
    });
  });

  T.drop(el, drop, {
    ok: T.isPdf, bad: 'PDF 파일만 넣을 수 있어요.',
    files: function (files) {
      var f = files[0];
      T.msg(el, '파일을 읽고 있어요…', 'busy');
      T.pdflib(el).then(function (L) { lib = L; return f.arrayBuffer(); })
        .then(function (buf) { return T.openPdf(lib, buf); })
        .then(function (doc) {
          src = doc; file = f;
          list.items = []; list.add([{ name: f.name, meta: T.num(doc.getPageCount()) + '쪽 · ' + T.bytes(f.size) }]);
          drop.hidden = true; after.hidden = false;
          $('[data-range]').placeholder = '예: 1-' + Math.min(3, doc.getPageCount()) + (doc.getPageCount() > 4 ? ', 5' : '');
          T.msg(el, T.num(doc.getPageCount()) + '쪽짜리 PDF예요. 나누는 방법을 고르세요.');
        }, function (e) { T.msg(el, e.message, 'error'); });
    }
  });
  $('[data-clear]').addEventListener('click', function () { list.clear(); });

  function part(indices) {
    return lib.PDFDocument.create().then(function (doc) {
      return doc.copyPages(src, indices).then(function (pages) {
        pages.forEach(function (p) { doc.addPage(p); });
        return doc.save();
      });
    }).then(function (bytes) { return new Blob([bytes], { type: 'application/pdf' }); });
  }

  go.addEventListener('click', function () {
    if (!src) return;
    var total = src.getPageCount(), stem = T.stem(file.name), groups = [];
    try {
      if (mode === 'pick') groups = [{ idx: T.pages($('[data-range]').value, total), name: stem + ' (' + $('[data-range]').value.replace(/\s+/g, '') + '쪽).pdf' }];
      else {
        var n = mode === 'each' ? 1 : Math.floor(+$('[data-every]').value);
        if (!(n >= 1)) throw new Error('나눌 쪽 수를 1 이상으로 적어 주세요.');
        for (var a = 0; a < total; a += n) {
          var idx = [];
          for (var k = a; k < Math.min(total, a + n); k++) idx.push(k);
          groups.push({ idx: idx, name: stem + ' (' + (idx.length > 1 ? (a + 1) + '-' + (a + idx.length) : (a + 1)) + '쪽).pdf' });
        }
      }
    } catch (e) { T.msg(el, e.message, 'error'); return; }

    T.busy(go, true, '나누고 있어요…');
    T.msg(el, '나누고 있어요…', 'busy');
    var outs = [];
    groups.reduce(function (p, g, i) {
      return p.then(function () { return part(g.idx); }).then(function (b) {
        outs.push({ name: g.name, blob: b });
        if (groups.length > 4 && i % 5 === 4) { T.msg(el, '나누고 있어요… ' + (i + 1) + ' / ' + groups.length, 'busy'); return T.frame(); }
      });
    }, T.frame()).then(function () {
      if (outs.length === 1) {
        T.save(outs[0].blob, outs[0].name);
        T.msg(el, groups[0].idx.length + '쪽만 뽑았어요 (' + T.bytes(outs[0].blob.size) + '). 내려받기를 시작했어요.', 'ok');
        return;
      }
      return T.zip(el, outs, stem + ' 나눈 파일.zip').then(function (z) {
        T.msg(el, outs.length + '개 파일로 나눴어요. ZIP 묶음(' + T.bytes(z.size) + ')으로 내려받기를 시작했어요.', 'ok');
      });
    }).then(null, function (e) { T.msg(el, e.message || '나누지 못했어요.', 'error'); })
      .then(function () { T.busy(go, false); });
  });
});
