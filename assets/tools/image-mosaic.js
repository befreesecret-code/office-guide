/* 개인정보 가리기 — 사진 위를 끌어 고른 곳을 모자이크·흐리게·검게 */
OGT.def('image-mosaic', function (el, T) {
  var $ = function (s) { return T.$(s, el); };
  var drop = $('[data-drop]'), after = $('[data-after]'), stage = $('[data-stage]');
  var base = null, view = null, orig = null, file = null, undo = [], drag = null, MAX = 6000;

  function btns() { $('[data-undo]').disabled = !undo.length; $('[data-reset]').disabled = !undo.length; }
  $('[data-strength]').addEventListener('input', function () { $('[data-sv]').textContent = this.value; });
  $('[data-mode]').addEventListener('change', function () { $('[data-sbox]').hidden = /black|white/.test(this.value); });

  function paint(r) {
    var v = view.getContext('2d');
    v.drawImage(base, 0, 0);
    if (!r) return;
    var lw = Math.max(2, Math.round(base.width / 400));
    v.save();
    v.fillStyle = 'rgba(255, 214, 0, .18)'; v.fillRect(r.x, r.y, r.w, r.h);
    v.lineWidth = lw; v.setLineDash([lw * 3, lw * 2]); v.strokeStyle = '#111'; v.strokeRect(r.x, r.y, r.w, r.h);
    v.restore();
  }
  function point(e) {
    var b = view.getBoundingClientRect();
    return { x: Math.max(0, Math.min(base.width, (e.clientX - b.left) * base.width / b.width)),
             y: Math.max(0, Math.min(base.height, (e.clientY - b.top) * base.height / b.height)) };
  }
  function rect(a, b) {
    return { x: Math.round(Math.min(a.x, b.x)), y: Math.round(Math.min(a.y, b.y)), w: Math.round(Math.abs(a.x - b.x)), h: Math.round(Math.abs(a.y - b.y)) };
  }

  /* 고른 네모 안을 가려요 */
  function apply(r) {
    var ctx = base.getContext('2d'), mode = $('[data-mode]').value, s = +$('[data-strength]').value;
    undo.push({ r: r, data: ctx.getImageData(r.x, r.y, r.w, r.h) });
    if (mode === 'black' || mode === 'white') { ctx.fillStyle = mode === 'black' ? '#000' : '#fff'; ctx.fillRect(r.x, r.y, r.w, r.h); return; }
    var unit = Math.max(base.width, base.height) / 100;                 /* 사진 크기에 맞춘 칸 크기 */
    var cell = Math.max(4, Math.round(unit * (mode === 'mosaic' ? [0.6, 0.9, 1.3, 1.8, 2.6][s - 1] : [0.4, 0.6, 0.9, 1.3, 1.8][s - 1])));
    var sw = Math.max(1, Math.round(r.w / cell)), sh = Math.max(1, Math.round(r.h / cell));
    var tmp = T.canvas(sw, sh), tc = tmp.getContext('2d');
    tc.imageSmoothingEnabled = true; tc.imageSmoothingQuality = 'high';
    tc.drawImage(base, r.x, r.y, r.w, r.h, 0, 0, sw, sh);
    ctx.save();
    ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
    if (mode === 'mosaic') { ctx.imageSmoothingEnabled = false; ctx.drawImage(tmp, 0, 0, sw, sh, r.x, r.y, r.w, r.h); }
    else {
      /* 흐리게: 작게 줄였다가 부드럽게 키우기를 두 번 */
      var mid = T.canvas(Math.max(1, sw * 2), Math.max(1, sh * 2)), mc = mid.getContext('2d');
      mc.imageSmoothingQuality = 'high'; mc.drawImage(tmp, 0, 0, mid.width, mid.height);
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(mid, 0, 0, mid.width, mid.height, r.x, r.y, r.w, r.h);
    }
    ctx.restore();
  }

  function load(f) {
    T.msg(el, '사진을 읽고 있어요…', 'busy');
    T.image(el, f).then(function (im) {
      var s = Math.min(1, MAX / Math.max(im.width, im.height));
      base = T.canvas(im.width * s, im.height * s);
      base.getContext('2d').drawImage(im.src, 0, 0, base.width, base.height);
      im.done();
      orig = T.canvas(base.width, base.height); orig.getContext('2d').drawImage(base, 0, 0);
      view = T.canvas(base.width, base.height);
      view.setAttribute('aria-label', '가릴 곳을 끌어서 고르는 사진');
      stage.innerHTML = ''; stage.appendChild(view);
      file = f; undo = []; btns(); paint();
      drop.hidden = true; after.hidden = false;
      T.msg(el, '사진 위를 끌어서 가릴 곳을 고르세요.');
      view.addEventListener('pointerdown', function (e) {
        if (e.button) return;
        e.preventDefault();
        view.setPointerCapture(e.pointerId);
        drag = { a: point(e), id: e.pointerId };
      });
      view.addEventListener('pointermove', function (e) { if (drag && e.pointerId === drag.id) paint(rect(drag.a, point(e))); });
      function end(e) {
        if (!drag || e.pointerId !== drag.id) return;
        var r = rect(drag.a, point(e)); drag = null;
        if (r.w >= 3 && r.h >= 3) { apply(r); btns(); T.msg(el, undo.length + '곳을 가렸어요. 다 가렸으면 저장하세요.'); }
        paint();
      }
      view.addEventListener('pointerup', end);
      view.addEventListener('pointercancel', function () { drag = null; paint(); });
    }, function (e) { T.msg(el, e.message, 'error'); });
  }

  T.drop(el, drop, { ok: T.isImage, bad: '사진·그림 파일만 넣을 수 있어요.', files: function (fs) { load(fs[0]); } });
  $('[data-undo]').addEventListener('click', function () {
    var u = undo.pop(); if (!u) return;
    base.getContext('2d').putImageData(u.data, u.r.x, u.r.y); paint(); btns();
    T.msg(el, undo.length ? undo.length + '곳을 가렸어요.' : '아직 가린 곳이 없어요.');
  });
  $('[data-reset]').addEventListener('click', function () {
    base.getContext('2d').drawImage(orig, 0, 0); undo = []; paint(); btns(); T.msg(el, '아직 가린 곳이 없어요.');
  });
  $('[data-clear]').addEventListener('click', function () {
    stage.innerHTML = ''; base = view = orig = null; undo = []; after.hidden = true; drop.hidden = false; T.msg(el, '');
  });
  $('[data-go]').addEventListener('click', function () {
    if (!base) return;
    if (!undo.length) { T.msg(el, '아직 가린 곳이 없어요. 사진 위를 끌어서 고르세요.', 'error'); return; }
    var png = T.typeOf(file) === 'png';
    T.blob(base, png ? 'image/png' : 'image/jpeg', 0.92).then(function (b) {
      T.save(b, T.stem(file.name) + ' (가림).' + (png ? 'png' : 'jpg'));
      T.msg(el, '가린 사진을 저장했어요 (' + T.bytes(b.size) + '). 내려받기를 시작했어요.', 'ok');
    }, function (e) { T.msg(el, e.message, 'error'); });
  });
});
