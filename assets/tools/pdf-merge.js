/* PDF 합치기 — 여러 PDF 를 순서대로 이어 붙여 하나로 */
OGT.def('pdf-merge', function (el, T) {
  var $ = function (s) { return T.$(s, el); };
  var go = $('[data-go]'), after = $('[data-after]'), hint = $('[data-hint]');
  var lib = null;

  var list = T.list($('[data-list]'), { change: update });
  function update() {
    var n = list.items.length;
    after.hidden = hint.hidden = !n;
    var pages = list.items.reduce(function (s, it) { return s + (it.pages || 0); }, 0);
    go.disabled = n < 2 || list.items.some(function (it) { return it.bad; });
    if (n === 1) T.msg(el, 'PDF를 2개 이상 넣어 주세요.');
    else if (n > 1 && !go.disabled) T.msg(el, n + '개 파일 · 총 ' + T.num(pages) + '쪽');
  }

  T.drop(el, $('[data-drop]'), {
    ok: T.isPdf, bad: 'PDF 파일만 넣을 수 있어요.',
    files: function (files) {
      T.msg(el, '파일을 읽고 있어요…', 'busy');
      T.pdflib(el).then(function (L) {
        lib = L;
        return Promise.all(files.map(function (f) {
          return f.arrayBuffer().then(function (buf) { return T.openPdf(L, buf); }).then(function (doc) {
            return { name: f.name, file: f, pages: doc.getPageCount(), meta: T.num(doc.getPageCount()) + '쪽 · ' + T.bytes(f.size) };
          }, function (e) {
            return { name: f.name, file: f, bad: true, meta: '열 수 없어요' , err: e.message };
          });
        }));
      }).then(function (items) {
        list.add(items);
        var bad = items.filter(function (it) { return it.bad; });
        if (bad.length) T.msg(el, '"' + bad[0].name + '" — ' + bad[0].err + ' ✕ 단추로 빼 주세요.', 'error');
      }, function () { T.msg(el, '도구를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.', 'error'); });
    }
  });

  $('[data-clear]').addEventListener('click', function () { list.clear(); T.msg(el, ''); });

  go.addEventListener('click', function () {
    if (go.disabled || !lib) return;
    T.busy(go, true, '합치고 있어요…');
    T.msg(el, '합치고 있어요… 파일이 크면 조금 걸려요.', 'busy');
    var out;
    T.frame().then(function () { return lib.PDFDocument.create(); }).then(function (doc) {
      out = doc;
      return list.items.reduce(function (p, it) {
        return p.then(function () { return it.file.arrayBuffer(); })
          .then(function (buf) { return T.openPdf(lib, buf); })
          .then(function (src) { return out.copyPages(src, src.getPageIndices()); })
          .then(function (pages) { pages.forEach(function (pg) { out.addPage(pg); }); });
      }, Promise.resolve());
    }).then(function () {
      return out.save();
    }).then(function (bytes) {
      var name = ($('[data-name]').value.trim() || '합친 문서').replace(/[\\\/:*?"<>|]+/g, ' ').replace(/\.pdf$/i, '') + '.pdf';
      T.save(new Blob([bytes], { type: 'application/pdf' }), name);
      T.msg(el, list.items.length + '개를 합쳤어요. 총 ' + T.num(out.getPageCount()) + '쪽 · ' + T.bytes(bytes.length) + ' — 내려받기를 시작했어요.', 'ok');
    }).then(null, function (e) {
      T.msg(el, e.message || '합치지 못했어요.', 'error');
    }).then(function () { T.busy(go, false); });
  });
  update();
});
