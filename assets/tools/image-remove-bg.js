/* 사진 배경 지우기 — U²-Net(작은 모델)을 브라우저 안에서 돌려요 (ONNX Runtime Web). 사진은 밖으로 나가지 않아요. */
OGT.def('image-remove-bg', function (el, T) {
  var $ = function (s) { return T.$(s, el); };
  var drop = $('[data-drop]'), after = $('[data-after]'), stage = $('[data-stage]'), go = $('[data-go]');
  var SIZE = 320, MAX = 4000, run = 0;
  var src = null, mask = null, file = null, view = null, showOrig = false;

  /* 모델은 한 번만 불러서 다른 도구 화면을 다녀와도 다시 써요 */
  function session() {
    if (OGT._bgSession) return OGT._bgSession;
    var root = el.getAttribute('data-root'), v = '?v=' + el.getAttribute('data-v');
    OGT._bgSession = T.script(root + 'vendor/ort/ort.wasm.min.js' + v).then(function () {
      var ort = window.ort;
      if (!ort || typeof WebAssembly !== 'object') throw new Error('nowasm');
      ort.env.wasm.numThreads = 1;              /* 이 사이트는 여러 줄(스레드) 실행을 못 켜요 */
      ort.env.wasm.wasmPaths = { mjs: root + 'vendor/ort/ort-wasm-simd-threaded.js' + v, wasm: root + 'vendor/ort/ort-wasm-simd-threaded.wasm' + v };
      return fetch(root + 'vendor/models/u2netp.onnx' + v).then(function (r) {
        if (!r.ok) throw new Error('model ' + r.status);
        return r.arrayBuffer();
      }).then(function (buf) {
        return ort.InferenceSession.create(new Uint8Array(buf), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
      }).then(function (s) { return { ort: ort, s: s }; });
    });
    OGT._bgSession.then(null, function () { OGT._bgSession = null; });
    return OGT._bgSession;
  }

  /* 사진(캔버스) → 320×320 입력 → 배경일 확률 지도(0~1) */
  function predict(M, cv) {
    var t = T.canvas(SIZE, SIZE), tc = t.getContext('2d');
    tc.imageSmoothingQuality = 'high'; tc.drawImage(cv, 0, 0, SIZE, SIZE);
    var px = tc.getImageData(0, 0, SIZE, SIZE).data, n = SIZE * SIZE, mx = 0, i;
    for (i = 0; i < px.length; i += 4) { if (px[i] > mx) mx = px[i]; if (px[i + 1] > mx) mx = px[i + 1]; if (px[i + 2] > mx) mx = px[i + 2]; }
    mx = mx || 255;
    var mean = [0.485, 0.456, 0.406], std = [0.229, 0.224, 0.225], data = new Float32Array(3 * n);
    for (i = 0; i < n; i++) for (var c = 0; c < 3; c++) data[c * n + i] = (px[i * 4 + c] / mx - mean[c]) / std[c];
    var feeds = {}; feeds[M.s.inputNames[0]] = new M.ort.Tensor('float32', data, [1, 3, SIZE, SIZE]);
    return M.s.run(feeds).then(function (out) {
      var o = out[M.s.outputNames[0]].data, lo = Infinity, hi = -Infinity;
      for (i = 0; i < n; i++) { if (o[i] < lo) lo = o[i]; if (o[i] > hi) hi = o[i]; }
      var m = T.canvas(SIZE, SIZE), mc = m.getContext('2d'), id = mc.createImageData(SIZE, SIZE), r = hi - lo || 1;
      for (i = 0; i < n; i++) { var g = Math.round((o[i] - lo) / r * 255); id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = g; id.data[i * 4 + 3] = 255; }
      mc.putImageData(id, 0, 0);
      /* 사진 크기로 부드럽게 키워요 */
      var big = T.canvas(cv.width, cv.height), bc = big.getContext('2d');
      bc.imageSmoothingEnabled = true; bc.imageSmoothingQuality = 'high'; bc.drawImage(m, 0, 0, cv.width, cv.height);
      var bd = bc.getImageData(0, 0, cv.width, cv.height).data, a = new Uint8ClampedArray(cv.width * cv.height);
      for (i = 0; i < a.length; i++) a[i] = bd[i * 4];
      big.width = big.height = 1;
      return a;
    });
  }

  /* 가장자리 고르기: 확률(0~255)을 얼마나 또렷하게 자를지 */
  var EDGE = { soft: [0.04, 0.80], normal: [0.12, 0.70], hard: [0.35, 0.55] };
  function compose() {
    if (!src || !mask) return null;
    var w = src.width, h = src.height, out = T.canvas(w, h), oc = out.getContext('2d');
    oc.drawImage(src, 0, 0);
    var id = oc.getImageData(0, 0, w, h), d = id.data, e = EDGE[$('[data-edge]').value] || EDGE.normal, lo = e[0] * 255, span = (e[1] - e[0]) * 255;
    for (var i = 0, j = 3; i < mask.length; i++, j += 4) {
      var v = (mask[i] - lo) / span; d[j] = v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * v * (3 - 2 * v) * 255);
    }
    oc.putImageData(id, 0, 0);
    var bg = $('[data-bg]').value;
    if (bg === 'none') return out;
    var f = T.canvas(w, h), fc = f.getContext('2d');
    fc.fillStyle = bg === 'custom' ? $('[data-color]').value : bg; fc.fillRect(0, 0, w, h); fc.drawImage(out, 0, 0);
    out.width = out.height = 1;
    return f;
  }
  function draw() {
    var c = showOrig ? src : compose();
    if (!c) return;
    if (!view) { view = T.canvas(1, 1); stage.innerHTML = ''; stage.appendChild(view); }
    view.width = c.width; view.height = c.height;
    view.getContext('2d').drawImage(c, 0, 0);
    if (c !== src) c.width = c.height = 1;
    $('[data-orig]').textContent = showOrig ? '결과 보기' : '원본 보기';
  }

  function load(f) {
    var my = ++run; file = f; src = mask = null; showOrig = false;
    T.busy(go, true); T.msg(el, '사진을 읽고 있어요…', 'busy');
    var note = '';
    T.image(el, f).then(function (im) {
      var s = Math.min(1, MAX / Math.max(im.width, im.height));
      if (s < 1) note = ' 사진이 커서 긴 쪽을 ' + T.num(MAX) + '픽셀로 줄였어요.';
      var cv = T.canvas(im.width * s, im.height * s);
      cv.getContext('2d').drawImage(im.src, 0, 0, cv.width, cv.height); im.done();
      if (!OGT._bgReady) T.msg(el, 'AI 모델을 내려받고 있어요… (처음 한 번, 약 20MB)', 'busy');
      return session().then(function (M) {
        OGT._bgReady = true;
        if (my !== run) return;
        T.msg(el, '배경을 지우고 있어요…', 'busy');
        return T.frame().then(function () { return predict(M, cv); }).then(function (a) {
          if (my !== run) return;
          src = cv; mask = a;
          drop.hidden = true; after.hidden = false; view = null; draw();
          T.msg(el, '배경을 지웠어요. 바탕과 가장자리를 고른 뒤 저장하세요.' + note, 'ok');
        });
      });
    }).then(null, function (e) {
      if (my !== run) return;
      var m = String(e && e.message);
      T.msg(el, m === 'nowasm' ? '이 브라우저에서는 배경 지우기를 쓸 수 없어요. 크롬·엣지·사파리 최신 버전에서 써 주세요.'
        : /model|fetch|load|network/i.test(m) ? '모델을 내려받지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.'
        : (e && e.message && /[가-힣]/.test(e.message) ? e.message : '배경을 지우지 못했어요. 다른 사진으로 해 보세요.'), 'error');
    }).then(function () { T.busy(go, false); });
  }

  T.drop(el, drop, { ok: T.isImage, bad: '사진·그림 파일만 넣을 수 있어요.', files: function (fs) { load(fs[0]); } });
  $('[data-bg]').addEventListener('change', function () { $('[data-cbox]').hidden = this.value !== 'custom'; stage.classList.toggle('checker', this.value === 'none'); showOrig = false; draw(); });
  $('[data-color]').addEventListener('input', function () { showOrig = false; draw(); });
  $('[data-edge]').addEventListener('change', function () { showOrig = false; draw(); });
  $('[data-orig]').addEventListener('click', function () { showOrig = !showOrig; draw(); });
  $('[data-clear]').addEventListener('click', function () {
    run++; src = mask = view = null; stage.innerHTML = ''; after.hidden = true; drop.hidden = false; T.msg(el, '');
  });
  go.addEventListener('click', function () {
    var c = compose(); if (!c) return;
    var png = $('[data-bg]').value === 'none';
    T.busy(go, true);
    T.blob(c, png ? 'image/png' : 'image/jpeg', 0.92).then(function (b) {
      c.width = c.height = 1;
      T.save(b, T.stem(file.name) + ' (배경 지움).' + (png ? 'png' : 'jpg'));
      T.msg(el, '저장했어요 (' + T.bytes(b.size) + '). 내려받기를 시작했어요.', 'ok');
    }, function (e) { T.msg(el, e.message, 'error'); }).then(function () { T.busy(go, false); });
  });
  return function () { run++; };
});
