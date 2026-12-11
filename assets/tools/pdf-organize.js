/* PDF 페이지 정리 — 쪽 순서 바꾸기, 돌리기, 지우기 */
OGT.def('pdf-organize', function (el, T) {
  var $ = function (s) { return T.$(s, el); };
  var drop = $('[data-drop]'), after = $('[data-after]'), box = $('[data-thumbs]'), go = $('[data-go]');
  var lib = null, pdfjs = null, jsDoc = null, bytes = null, file = null, pages = [], dragFrom = -1, run = 0;

  function info() {
    var keep = pages.filter(function (p) { return !p.off; }).length;
    $('[data-info]').textContent = file ? file.name + ' · ' + T.num(pages.length) + '쪽 중 ' + T.num(keep) + '쪽 남김' : '';
    go.disabled = !keep;
  }

  function draw(p) {
    var my = p.ver = (p.ver || 0) + 1;
    return jsDoc.getPage(p.index + 1).then(function (pg) { return T.renderPage(pg, 0.5, p.rot, 260); }).then(function (c) {
      if (p.ver !== my) return;
      var holder = T.$('.thumb-img', p.card);
      holder.innerHTML = ''; holder.appendChild(c);
    }).then(null, function () { T.$('.thumb-img', p.card).textContent = '그림 없음'; });
  }

  function card(p) {
    var b = function (label, txt, fn, cls) { return T.h('button', { type: 'button', class: 'tl-btn' + (cls ? ' ' + cls : ''), title: label, 'aria-label': label, text: txt, onclick: fn }); };
    p.card = T.h('div', { class: 'thumb', draggable: 'true' }, [
      T.h('div', { class: 'thumb-img' }),
      T.h('div', { class: 'thumb-foot' }, [
        T.h('span', { class: 'thumb-no', text: String(p.index + 1) }),
        T.h('span', { class: 'tl-ctl' }, [
          b('앞으로', '←', function () { move(pages.indexOf(p), pages.indexOf(p) - 1); }, 'mv'),
          b('왼쪽으로 돌리기', '⟲', function () { turn(p, -90); }),
          b('오른쪽으로 돌리기', '⟳', function () { turn(p, 90); }),
          b('빼기', '✕', function () { p.off = !p.off; p.card.classList.toggle('is-off', p.off); this.setAttribute('aria-label', p.off ? '되살리기' : '빼기'); info(); }, 'tl-del'),
          b('뒤로', '→', function () { move(pages.indexOf(p), pages.indexOf(p) + 1); }, 'mv')
        ])
      ])
    ]);
    p.card.addEventListener('dragstart', function (e) {
      dragFrom = pages.indexOf(p); p.card.classList.add('is-drag');
      try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'p'); } catch (x) {}
    });
    p.card.addEventListener('dragend', function () { p.card.classList.remove('is-drag'); dragFrom = -1; });
    p.card.addEventListener('dragover', function (e) { if (dragFrom >= 0) e.preventDefault(); });
    p.card.addEventListener('drop', function (e) { if (dragFrom < 0) return; e.preventDefault(); move(dragFrom, pages.indexOf(p)); });
    return p.card;
  }
  function layout() {
    pages.forEach(function (p, i) {
      box.appendChild(p.card);
      var mv = T.$$('.mv', p.card);
      mv[0].disabled = i === 0; mv[1].disabled = i === pages.length - 1;
    });
  }
  function move(from, to) {
    if (from < 0 || to < 0 || to >= pages.length || from === to) return;
    pages.splice(to, 0, pages.splice(from, 1)[0]);
    layout();
  }
  function turn(p, deg) { p.rot = ((p.rot + deg) % 360 + 360) % 360; draw(p); }

  function load(f) {
    var my = ++run;
    T.msg(el, '파일을 읽고 있어요…', 'busy');
    Promise.all([T.pdflib(el), T.pdfjs(el), f.arrayBuffer()]).then(function (r) {
      lib = r[0]; pdfjs = r[1]; bytes = r[2];
      return T.openPdf(lib, bytes.slice(0)).then(function () { return pdfjs.open(new Uint8Array(bytes.slice(0))); });
    }).then(function (doc) {
      if (my !== run) return;
      T.closePdf(jsDoc);
      jsDoc = doc; file = f; box.innerHTML = '';
      pages = [];
      for (var i = 0; i < doc.numPages; i++) pages.push({ index: i, rot: 0, off: false });
      pages.forEach(card); layout();
      drop.hidden = true; after.hidden = false; info();
      T.msg(el, '쪽 그림을 그리고 있어요…', 'busy');
      return pages.reduce(function (pr, p) { return pr.then(function () { if (my === run) return draw(p); }); }, Promise.resolve())
        .then(function () { if (my === run) T.msg(el, ''); });
    }).then(null, function (e) { if (my === run) T.msg(el, e.message || 'PDF를 열 수 없어요.', 'error'); });
  }

  T.drop(el, drop, { ok: T.isPdf, bad: 'PDF 파일만 넣을 수 있어요.', files: function (fs) { load(fs[0]); } });

  T.$$('[data-all]', el).forEach(function (bt) {
    bt.addEventListener('click', function () { var d = +bt.getAttribute('data-all'); pages.forEach(function (p) { turn(p, d); }); });
  });
  $('[data-reset]').addEventListener('click', function () {
    pages.sort(function (a, b) { return a.index - b.index; });
    pages.forEach(function (p) { var r = p.rot; p.rot = 0; p.off = false; p.card.classList.remove('is-off'); if (r) draw(p); });
    layout(); info();
  });
  $('[data-clear]').addEventListener('click', function () {
    run++; T.closePdf(jsDoc); jsDoc = null; pages = []; file = null; box.innerHTML = '';
    after.hidden = true; drop.hidden = false; T.msg(el, '');
  });

  go.addEventListener('click', function () {
    var keep = pages.filter(function (p) { return !p.off; });
    if (!keep.length) { T.msg(el, '남은 쪽이 없어요.', 'error'); return; }
    T.busy(go, true, '저장하고 있어요…');
    var src;
    T.frame().then(function () { return T.openPdf(lib, bytes.slice(0)); }).then(function (s) {
      src = s; return lib.PDFDocument.create();
    }).then(function (out) {
      return out.copyPages(src, keep.map(function (p) { return p.index; })).then(function (cp) {
        cp.forEach(function (pg, i) {
          if (keep[i].rot) pg.setRotation(lib.degrees(((pg.getRotation().angle || 0) + keep[i].rot) % 360));
          out.addPage(pg);
        });
        return out.save();
      });
    }).then(function (b) {
      T.save(new Blob([b], { type: 'application/pdf' }), T.stem(file.name) + ' (정리).pdf');
      T.msg(el, T.num(keep.length) + '쪽을 저장했어요 (' + T.bytes(b.length) + '). 내려받기를 시작했어요.', 'ok');
    }).then(null, function (e) { T.msg(el, e.message || '저장하지 못했어요.', 'error'); })
      .then(function () { T.busy(go, false); info(); });
  });

  return function () { run++; T.closePdf(jsDoc); };
});
