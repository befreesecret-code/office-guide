/* 이미지 → PDF — 사진·그림 여러 장을 한 PDF로 (아이폰 HEIC 포함) */
OGT.def('jpg-to-pdf', function (el, T) {
  var $ = function (s) { return T.$(s, el); };
  var go = $('[data-go]'), after = $('[data-after]'), hint = $('[data-hint]');
  var SIZES = { a4: [595.28, 841.89], a4p: [595.28, 841.89], letter: [612, 792] };
  var list = T.list($('[data-list]'), { change: function () {
    after.hidden = hint.hidden = !list.items.length;
    go.disabled = !list.items.length;
  } });

  T.drop(el, $('[data-drop]'), {
    ok: T.isImage, bad: '그림 파일(JPG·PNG·WEBP·HEIC)만 넣을 수 있어요.',
    files: function (fs) {
      list.add(fs.map(function (f) { return { name: f.name, file: f, meta: T.bytes(f.size) }; }));
    }
  });
  $('[data-clear]').addEventListener('click', function () { list.clear(); T.msg(el, ''); });

  /* 그림 한 장 → PDF 에 넣을 바이트. 바로 세운(EXIF) 모양으로 다시 그려요. 투명한 PNG 는 PNG 로 */
  function prepare(f) {
    return T.image(el, f).then(function (im) {
      var c = T.canvas(im.width, im.height), ctx = c.getContext('2d');
      var png = /png|webp|gif/i.test(f.type) || /^(png|webp|gif)$/.test(T.ext(f.name));
      if (!png) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
      ctx.drawImage(im.src, 0, 0);
      im.done();
      return T.blob(c, png ? 'image/png' : 'image/jpeg', 0.92).then(function (b) {
        c.width = c.height = 1;
        return b.arrayBuffer().then(function (buf) { return { png: png, bytes: buf }; });
      });
    });
  }

  go.addEventListener('click', function () {
    if (!list.items.length) return;
    var size = $('[data-size]').value, margin = +$('[data-margin]').value, lib, doc;
    T.busy(go, true, 'PDF를 만들고 있어요…');
    T.pdflib(el).then(function (L) { lib = L; return L.PDFDocument.create(); }).then(function (d) {
      doc = d;
      return list.items.reduce(function (p, it, k) {
        return p.then(function () {
          T.msg(el, '그림을 넣고 있어요… ' + (k + 1) + ' / ' + list.items.length, 'busy');
          return prepare(it.file);
        }).then(function (r) {
          return r.png ? doc.embedPng(r.bytes) : doc.embedJpg(r.bytes);
        }).then(function (img) {
          var iw = img.width, ih = img.height, pw, ph;
          if (size === 'fit') { pw = iw * 0.75 + margin * 2; ph = ih * 0.75 + margin * 2; }
          else {
            pw = SIZES[size][0]; ph = SIZES[size][1];
            if (size === 'a4' && iw > ih) { var t = pw; pw = ph; ph = t; }
          }
          var aw = pw - margin * 2, ah = ph - margin * 2, s = Math.min(aw / iw, ah / ih);
          var dw = iw * s, dh = ih * s;
          var page = doc.addPage([pw, ph]);
          page.drawImage(img, { x: (pw - dw) / 2, y: (ph - dh) / 2, width: dw, height: dh });
        }, function (e) { throw new Error('"' + it.name + '" — ' + (e.message || '그림을 열 수 없어요.')); });
      }, T.frame());
    }).then(function () { return doc.save(); }).then(function (b) {
      var name = ($('[data-name]').value.trim() || '사진 모음').replace(/[\\\/:*?"<>|]+/g, ' ').replace(/\.pdf$/i, '') + '.pdf';
      T.save(new Blob([b], { type: 'application/pdf' }), name);
      T.msg(el, list.items.length + '장을 PDF로 만들었어요 (' + T.bytes(b.length) + '). 내려받기를 시작했어요.', 'ok');
    }).then(null, function (e) { T.msg(el, e.message || 'PDF를 만들지 못했어요.', 'error'); })
      .then(function () { T.busy(go, false); });
  });
});
