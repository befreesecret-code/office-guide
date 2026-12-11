/* PDF 서명·도장 찍기 + PDF 합치기 (도구 id: sign)

   - 서명·도장 목록은 이 기기(localStorage 'officeGuide.tool.sign.v1')에만 저장해요. 파일은 어디로도 보내지 않아요.
   - 화면: pdf.js 로 쪽을 그리고, 그 위에 찍은 것(서명·도장 그림, 글자, 체크·엑스·동그라미)을 올려요.
     찍은 것의 자리·크기는 "화면에 보이는 쪽"(쪽 돌림을 적용한 뒤) 기준 pt 단위예요. 왼쪽 위가 (0, 0).
   - 저장: pdf-lib 로 원본 PDF 를 다시 열어서 쪽마다 그려 넣어요. 쪽이 돌려져 있으면(/Rotate) 거꾸로 계산해서
     화면에서 본 자리·방향 그대로 찍혀요(toUser). 글자는 나눔고딕(paper.js)으로 넣어서 복사·검색이 돼요.
     원본 쪽의 내용은 pdf-lib 가 q/Q 로 감싸서(autoNormalizeCTM) 원본이 좌표를 바꿔 놓아도 자리가 틀어지지 않아요.
   - 합치기: PDF 는 쪽을 그대로 옮기고(copyPages), 사진은 한 장을 한 쪽으로 넣어요.
     JPG·PNG 는 다시 압축하지 않고 그대로 넣어요. 돌려 찍은 사진(EXIF)·HEIC·WEBP 등만 바로 세워서 JPG 로 다시 만들어요. */
OGT.def('sign', function (el, T) {
  'use strict';
  var w = window, d = document;
  var $ = function (s, b) { return T.$(s, b || el); };
  var $$ = function (s, b) { return T.$$(s, b || el); };
  var MM = 72 / 25.4;
  var store = T.store('sign.v1');
  var db = store.get({}) || {};
  if (!Array.isArray(db.lib)) db.lib = [];
  if (!Array.isArray(db.recent)) db.recent = [];
  var RED = '#d0242c';
  var SERIF = '"Noto Serif KR", "Nanum Myeongjo", NanumMyeongjo, AppleMyungjo, Batang, "바탕", serif';
  var TB = 0.88, TH = 1.1;              /* 글자 칸: 높이 = 크기 × 1.1, 바닥선 = 칸 위에서 크기 × 0.88 */
  var KIND = { sign: '서명', seal: '도장', stamp: '도장' };
  var MARK = { check: '체크 표시', cross: '엑스 표시', circle: '동그라미' };
  var cleanups = [];

  function persist() {
    if (store.set(db)) return true;
    T.msg(el, '이 기기에 저장할 자리가 모자라서 목록에 저장하지 못했어요. 쓰지 않는 서명·도장을 지워 주세요. (지금 찍은 것은 그대로 쓸 수 있어요)', 'error');
    return false;
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function f2(v) { return String(Math.round(v * 100) / 100); }
  function dataBytes(url) {
    var b = atob(url.split(',')[1]), u = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    return u;
  }
  function svgEl(tag, attrs) {
    var n = d.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    return n;
  }
  function segOn(sel, attr, val) {
    $$(sel).forEach(function (b) {
      var on = b.getAttribute(attr) === String(val);
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  function fail(e, def) { T.msg(el, (e && e.message) || def, 'error'); if (w.console && e && !/[가-힣]/.test(e.message || '')) console.error(e); }

  /* ───── 탭 ───── */
  var tabs = $$('[data-tab]'), panes = $$('[data-pane]');
  function showTab(name) {
    tabs.forEach(function (b) {
      var on = b.getAttribute('data-tab') === name;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    panes.forEach(function (p) { p.hidden = p.getAttribute('data-pane') !== name; });
    T.msg(el, '');
    if (name === 'sign' && doc) { fit(); renderPage(); }
  }
  tabs.forEach(function (b) { b.addEventListener('click', function () { showTab(b.getAttribute('data-tab')); }); });

  /* ═════ 서명·도장 목록 ═════ */
  var libBox = $('[data-lib]'), libEmpty = $('[data-lib-empty]');
  var imgs = {};              /* 찍은 그림: key → { src, w, h } (목록에서 지워도 이미 찍은 것은 남아요) */
  function renderLib() {
    $$('.sg-li', libBox).forEach(function (n) { n.remove(); });
    db.lib.forEach(function (it) {
      var name = KIND[it.kind] || '도장';
      libBox.appendChild(T.h('div', { class: 'sg-li' }, [
        T.h('button', { type: 'button', class: 'sg-li-pick', title: name + ' 찍기', 'aria-label': name + ' 찍기', onclick: function () { placeImage(it); } }, [
          T.h('img', { src: it.src, alt: '', width: '88', height: '56' }),
          T.h('span', { text: name })
        ]),
        T.h('button', { type: 'button', class: 'sg-li-del', title: '목록에서 지우기', 'aria-label': name + ' 목록에서 지우기', text: '✕', onclick: function () {
          if (!w.confirm('이 ' + name + '을 목록에서 지울까요? (이미 찍은 것은 그대로 있어요)')) return;
          db.lib = db.lib.filter(function (x) { return x !== it; });
          persist(); renderLib();
        } })
      ]));
    });
    libEmpty.hidden = db.lib.length > 0;
  }
  function addLib(o) {
    o.id = uid();
    db.lib.unshift(o);
    if (db.lib.length > 16) db.lib.length = 16;
    persist(); renderLib();
    return o;
  }
  renderLib();

  /* ═════ 만들기 칸 (서명 그리기·이름 도장·글자) ═════ */
  var makers = $$('[data-maker]'), makeBtns = $$('[data-make]'), openName = null;
  function openMaker(name) {
    openName = name;
    makers.forEach(function (m) { m.hidden = m.getAttribute('data-maker') !== name; });
    makeBtns.forEach(function (b) {
      var on = b.getAttribute('data-make') === name;
      b.classList.toggle('on', on);
      b.setAttribute('aria-expanded', on ? 'true' : 'false');
    });
    if (name === 'draw') padFit();
    else if (name === 'seal') sealDraw();
    else if (name === 'text') textInit();
  }
  makeBtns.forEach(function (b) {
    b.addEventListener('click', function () { var n = b.getAttribute('data-make'); openMaker(openName === n ? null : n); });
  });
  $$('[data-close]').forEach(function (b) { b.addEventListener('click', function () { openMaker(null); }); });

  /* ───── 서명 그리기 ─────
     획마다 점(x, y, 시각)을 모아 두고, 빠르게 그은 곳은 가늘게 그려요(붓펜 느낌). 저장할 때 3배 크기로 다시 그려요. */
  var pad = $('[data-pad]'), padC = $('[data-pad-canvas]'), padHint = $('[data-pad-hint]');
  var pen = { color: db.penColor || '#111111', width: +db.penWidth || 2.6 };
  var strokes = [], stroke = null, padW = 0, padH = 0, padDpr = 1;
  function padFit() {
    var wd = pad.clientWidth, ht = pad.clientHeight;
    if (!wd || !ht) return;
    padW = wd; padH = ht; padDpr = Math.min(3, w.devicePixelRatio || 1);
    padC.width = Math.round(wd * padDpr); padC.height = Math.round(ht * padDpr);
    padDraw();
    segOn('[data-pen-color]', 'data-pen-color', pen.color);
    segOn('[data-pen-width]', 'data-pen-width', pen.width);
  }
  function widthsOf(s) {
    var p = s.pts, out = [], cw = s.width;
    for (var i = 0; i < p.length; i++) {
      if (i) {
        var dx = p[i][0] - p[i - 1][0], dy = p[i][1] - p[i - 1][1], dt = Math.max(4, p[i][2] - p[i - 1][2]);
        var v = Math.sqrt(dx * dx + dy * dy) / dt;                 /* 빠르기 (px/ms) */
        cw = cw * 0.6 + s.width * clamp(1.3 - v * 0.45, 0.6, 1.3) * 0.4;
      }
      out.push(cw);
    }
    return out;
  }
  function drawStroke(x, s) {
    var p = s.pts, W = widthsOf(s);
    x.strokeStyle = x.fillStyle = s.color; x.lineCap = 'round'; x.lineJoin = 'round';
    if (p.length === 1) { x.beginPath(); x.arc(p[0][0], p[0][1], W[0] * 0.6, 0, Math.PI * 2); x.fill(); return; }
    var mx = p[0][0], my = p[0][1];
    for (var i = 1; i < p.length; i++) {
      var last = i === p.length - 1;
      var nx = last ? p[i][0] : (p[i][0] + p[i + 1][0]) / 2, ny = last ? p[i][1] : (p[i][1] + p[i + 1][1]) / 2;
      x.beginPath(); x.moveTo(mx, my);
      x.quadraticCurveTo(p[i][0], p[i][1], nx, ny);
      x.lineWidth = W[i]; x.stroke();
      mx = nx; my = ny;
    }
  }
  function padDraw() {
    var x = padC.getContext('2d');
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, padC.width, padC.height);
    x.setTransform(padDpr, 0, 0, padDpr, 0, 0);
    strokes.forEach(function (s) { drawStroke(x, s); });
    if (stroke) drawStroke(x, stroke);
    padHint.hidden = strokes.length > 0 || !!stroke;
  }
  function padPt(e) { var r = padC.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top, e.timeStamp || Date.now()]; }
  padC.addEventListener('pointerdown', function (e) {
    if (e.button > 0) return;
    e.preventDefault();
    if (!padW || pad.clientWidth !== padW) padFit();
    try { padC.setPointerCapture(e.pointerId); } catch (x) {}
    stroke = { color: pen.color, width: pen.width, pts: [padPt(e)] };
    padDraw();
  });
  padC.addEventListener('pointermove', function (e) {
    if (!stroke) return;
    var list = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
    if (!list || !list.length) list = [e];
    list.forEach(function (ev) {
      var p = padPt(ev), last = stroke.pts[stroke.pts.length - 1];
      if (Math.abs(p[0] - last[0]) + Math.abs(p[1] - last[1]) < 0.7) return;
      stroke.pts.push(p);
    });
    padDraw();
  });
  function padEnd() { if (!stroke) return; strokes.push(stroke); stroke = null; padDraw(); }
  padC.addEventListener('pointerup', padEnd);
  padC.addEventListener('pointercancel', padEnd);
  $$('[data-pen-color]').forEach(function (b) {
    b.addEventListener('click', function () { pen.color = db.penColor = b.getAttribute('data-pen-color'); store.set(db); segOn('[data-pen-color]', 'data-pen-color', pen.color); });
  });
  $$('[data-pen-width]').forEach(function (b) {
    b.addEventListener('click', function () { pen.width = +b.getAttribute('data-pen-width'); db.penWidth = pen.width; store.set(db); segOn('[data-pen-width]', 'data-pen-width', pen.width); });
  });
  $('[data-pad-undo]').addEventListener('click', function () { strokes.pop(); padDraw(); });
  $('[data-pad-clear]').addEventListener('click', function () { strokes = []; padDraw(); });
  $('[data-pad-save]').addEventListener('click', function () {
    if (!strokes.length) { T.msg(el, '서명을 먼저 그려 주세요.', 'error'); return; }
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, mw = 0;
    strokes.forEach(function (s) {
      mw = Math.max(mw, s.width * 1.3);
      s.pts.forEach(function (p) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); });
    });
    var m = mw + 2; x0 -= m; y0 -= m; x1 += m; y1 += m;
    var bw = x1 - x0, bh = y1 - y0, k3 = Math.max(1, Math.min(3, 1500 / bw, 800 / bh));
    var c = T.canvas(bw * k3, bh * k3), x = c.getContext('2d');
    x.setTransform(k3, 0, 0, k3, -x0 * k3, -y0 * k3);
    strokes.forEach(function (s) { drawStroke(x, s); });
    var it = addLib({ kind: 'sign', src: c.toDataURL('image/png'), w: c.width, h: c.height });
    c.width = c.height = 1;
    strokes = []; padDraw(); openMaker(null);
    placeImage(it);
    T.msg(el, '서명을 저장하고 지금 쪽에 찍었어요. 끌어서 자리를 잡아 주세요.', 'ok');
  });

  /* ───── 이름 도장 만들기 ─────
     빨간 도장 그림(480×480 PNG)을 만들어요. 글자는 명조(사이트 제목 글꼴)로, 칸을 꽉 채우게 가로·세로를 늘려요.
     여러 글자는 옛 도장처럼 오른쪽 줄부터 위에서 아래로 읽어요. */
  var sealC = $('[data-seal-canvas]'), sealIn = $('[data-seal-text]'), sealMid = $('[data-seal-mid]');
  var sealShape = /^(round|square|corp)$/.test(db.sealShape) ? db.sealShape : 'round', sealSeq = 0;
  if (db.sealText) sealIn.value = db.sealText;
  function serifReady(text) {
    if (!d.fonts || !d.fonts.load) return Promise.resolve();
    return Promise.race([d.fonts.load('700 64px "Noto Serif KR"', text || '국').then(null, function () {}), T.later(1500)]);
  }
  function chars(s) { return Array.from(String(s || '').replace(/\s+/g, '')); }
  function inkBox(x, ch) {
    var m = x.measureText(ch);
    if (m.actualBoundingBoxAscent == null) return { cx: m.width / 2, cy: -35, w: m.width || 100, h: 90 };
    var l = m.actualBoundingBoxLeft, r = m.actualBoundingBoxRight, a = m.actualBoundingBoxAscent, b = m.actualBoundingBoxDescent;
    return { cx: (r - l) / 2, cy: (b - a) / 2, w: Math.max(1, l + r), h: Math.max(1, a + b) };
  }
  /* (cx, cy) 가 가운데인 cw × chh 칸에 한 글자. 늘리는 비율은 '국' 글자 기준이라 글자마다 굵기가 같아요. */
  function glyph(x, ch, cx, cy, cw, chh) {
    x.font = '700 100px ' + SERIF;
    var ref = inkBox(x, '국'), g = inkBox(x, ch);
    x.save();
    x.translate(cx, cy);
    x.scale(cw / ref.w, chh / ref.h);
    x.fillText(ch, -g.cx, -g.cy);
    x.restore();
  }
  function grid(x, cs, ax, ay, aw, ah, rows, cols, gap) {
    var cw = aw / cols, chh = ah / rows;
    cs.forEach(function (ch, i) {
      var col = Math.floor(i / rows), row = i % rows;
      var inCol = Math.min(rows, cs.length - col * rows);                  /* 마지막 줄은 글자가 적으면 가운데로 */
      var oy = (rows - inCol) * chh / 2;
      glyph(x, ch, ax + aw - cw * (col + 0.5), ay + oy + chh * (row + 0.5), cw * (1 - gap), chh * (1 - gap));
    });
  }
  function layoutIn(n, ri, square) {
    /* 둥근 칸(반지름 ri) 또는 네모 칸(한 변 ri)에 n 글자를 놓는 줄·칸 수와 크기 */
    if (square) {
      if (n <= 3) return { rows: Math.max(1, n), cols: 1, aw: ri, ah: ri };
      var r0 = Math.ceil(Math.sqrt(n));
      return { rows: r0, cols: Math.ceil(n / r0), aw: ri, ah: ri };
    }
    if (n <= 1) return { rows: 1, cols: 1, aw: ri * 1.25, ah: ri * 1.25 };
    if (n === 2) return { rows: 2, cols: 1, aw: ri * 1.0, ah: ri * 1.5 };
    if (n === 3) return { rows: 3, cols: 1, aw: ri * 0.86, ah: ri * 1.66 };
    if (n === 4) return { rows: 2, cols: 2, aw: ri * 1.34, ah: ri * 1.34 };
    if (n <= 6) return { rows: 3, cols: 2, aw: ri * 1.1, ah: ri * 1.52 };
    var r1 = Math.ceil(Math.sqrt(n));
    return { rows: r1, cols: Math.ceil(n / r1), aw: ri * 1.34, ah: ri * 1.34 };
  }
  function paintSeal(c, shape, cs, mid, color) {
    var x = c.getContext('2d'), S = c.width, ctr = S / 2, L, lw, R;
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, S, S);
    x.strokeStyle = x.fillStyle = color; x.textBaseline = 'alphabetic'; x.textAlign = 'left';
    if (shape === 'square') {
      lw = S * 0.05; var m = S * 0.03 + lw / 2;
      x.lineWidth = lw; x.strokeRect(m, m, S - 2 * m, S - 2 * m);
      var inner = S - 2 * m - lw - S * 0.07, a = (S - inner) / 2;
      L = layoutIn(cs.length, inner, true);
      grid(x, cs, a, a, L.aw, L.ah, L.rows, L.cols, 0.08);
      return;
    }
    lw = S * (shape === 'corp' ? 0.04 : 0.045); R = S / 2 - lw / 2 - S * 0.012;
    x.lineWidth = lw; x.beginPath(); x.arc(ctr, ctr, R, 0, Math.PI * 2); x.stroke();
    if (shape !== 'corp') {
      L = layoutIn(cs.length, R - lw / 2 - S * 0.035);
      grid(x, cs, ctr - L.aw / 2, ctr - L.ah / 2, L.aw, L.ah, L.rows, L.cols, 0.06);
      return;
    }
    /* 법인 도장: 바깥 고리에 회사 이름, 안쪽 동그라미에 "대표이사인" */
    var r2 = R * 0.56, lw2 = S * 0.016;
    x.lineWidth = lw2; x.beginPath(); x.arc(ctr, ctr, r2, 0, Math.PI * 2); x.stroke();
    var rin = r2 + lw2 / 2, rout = R - lw / 2, rm = (rin + rout) / 2, gh = (rout - rin) * 0.72, n = cs.length;
    if (n) {
      var step = Math.min(Math.PI * 2 * 0.9 / n, gh * 1.3 / rm);
      var gw = Math.min(gh * 1.05, step * rm * 0.9), a0 = -Math.PI / 2 - step * (n - 1) / 2;
      cs.forEach(function (ch, i) {
        var an = a0 + step * i;
        x.save();
        x.translate(ctr + rm * Math.cos(an), ctr + rm * Math.sin(an));
        x.rotate(an + Math.PI / 2);
        glyph(x, ch, 0, 0, gw, gh);
        x.restore();
      });
    }
    var mc = chars(mid);
    if (mc.length) {
      L = layoutIn(mc.length, r2 - lw2 / 2 - S * 0.03);
      grid(x, mc, ctr - L.aw / 2, ctr - L.ah / 2, L.aw, L.ah, L.rows, L.cols, 0.08);
    }
  }
  var SEAL_SAMPLE = { round: '홍길동', square: '홍길동인', corp: '주식회사생활백서' };
  var SEAL_PH = { round: '예: 홍길동', square: '예: 홍길동인', corp: '예: 주식회사 생활백서' };
  function sealDraw() {
    var txt = sealIn.value.trim(), t = txt || SEAL_SAMPLE[sealShape], mid = sealMid.value.trim();
    $$('[data-seal-for]').forEach(function (n) { n.hidden = n.getAttribute('data-seal-for') !== sealShape; });
    segOn('[data-seal-shape]', 'data-seal-shape', sealShape);
    sealIn.placeholder = SEAL_PH[sealShape];
    var seq = ++sealSeq;
    serifReady(t + mid + '국').then(function () {
      if (seq === sealSeq) paintSeal(sealC, sealShape, chars(t), mid, txt ? RED : '#e9b2b5');
    });
  }
  $$('[data-seal-shape]').forEach(function (b) {
    b.addEventListener('click', function () { sealShape = db.sealShape = b.getAttribute('data-seal-shape'); store.set(db); sealDraw(); });
  });
  sealIn.addEventListener('input', sealDraw);
  sealMid.addEventListener('input', sealDraw);
  $('[data-seal-save]').addEventListener('click', function () {
    var txt = sealIn.value.trim(), shape = sealShape, mid = sealMid.value.trim();
    if (!txt) { T.msg(el, '도장에 새길 글자를 적어 주세요.', 'error'); sealIn.focus(); return; }
    serifReady(txt + mid + '국').then(function () {
      var c = T.canvas(480, 480);
      paintSeal(c, shape, chars(txt), shape === 'corp' ? mid : '', RED);
      db.sealText = txt;
      var it = addLib({ kind: 'seal', src: c.toDataURL('image/png'), w: 480, h: 480, mm: shape === 'corp' ? 24 : shape === 'square' ? 18 : 15 });
      openMaker(null);
      placeImage(it);
      T.msg(el, '도장을 저장하고 지금 쪽에 찍었어요. 끌어서 자리를 잡아 주세요.', 'ok');
    });
  });

  /* ───── 도장·서명 사진 올리기 ─────
     바탕색(테두리 픽셀의 평균)과 가까운 곳을 투명하게 하고, 빈 곳을 잘라내요. 이미 바탕이 투명한 PNG 는 그대로 써요. */
  function cleanStamp(c) {
    var x = c.getContext('2d'), W = c.width, H = c.height, data = x.getImageData(0, 0, W, H), p = data.data, i;
    var edge = [];
    for (i = 0; i < W; i++) edge.push(i * 4, ((H - 1) * W + i) * 4);
    for (i = 0; i < H; i++) edge.push(i * W * 4, (i * W + W - 1) * 4);
    var clear = edge.filter(function (ix) { return p[ix + 3] < 200; }).length;
    if (clear < edge.length * 0.5) {
      var br = 0, bg = 0, bb = 0, md = 0;
      edge.forEach(function (ix) { br += p[ix]; bg += p[ix + 1]; bb += p[ix + 2]; });
      br /= edge.length; bg /= edge.length; bb /= edge.length;
      edge.forEach(function (ix) { md += Math.abs(p[ix] - br) + Math.abs(p[ix + 1] - bg) + Math.abs(p[ix + 2] - bb); });
      md /= edge.length;
      var t0 = clamp(md * 2.2 + 36, 54, 130), t1 = t0 + 80;         /* 바탕이 고르지 않으면 더 넉넉하게 지워요 */
      for (i = 0; i < p.length; i += 4) {
        var dd = Math.abs(p[i] - br) + Math.abs(p[i + 1] - bg) + Math.abs(p[i + 2] - bb);
        if (dd < t0) p[i + 3] = 0;
        else if (dd < t1) p[i + 3] = Math.round(p[i + 3] * (dd - t0) / (t1 - t0));
      }
      x.putImageData(data, 0, 0);
    }
    var minX = W, minY = H, maxX = -1, maxY = -1;
    for (var yy = 0; yy < H; yy++) {
      for (var xx = 0; xx < W; xx++) {
        if (p[(yy * W + xx) * 4 + 3] > 40) {
          if (xx < minX) minX = xx;
          if (xx > maxX) maxX = xx;
          if (yy < minY) minY = yy;
          if (yy > maxY) maxY = yy;
        }
      }
    }
    if (maxX - minX < 4 || maxY - minY < 4) return null;
    var pd = Math.round(Math.max(maxX - minX, maxY - minY) * 0.03) + 1;
    minX = Math.max(0, minX - pd); minY = Math.max(0, minY - pd); maxX = Math.min(W - 1, maxX + pd); maxY = Math.min(H - 1, maxY + pd);
    var out = T.canvas(maxX - minX + 1, maxY - minY + 1);
    out.getContext('2d').drawImage(c, minX, minY, out.width, out.height, 0, 0, out.width, out.height);
    return out;
  }
  $('[data-upload]').addEventListener('change', function () {
    var f = this.files && this.files[0];
    this.value = '';
    if (!f) return;
    if (!T.isImage(f)) { T.msg(el, '그림 파일(JPG·PNG·HEIC)을 골라 주세요.', 'error'); return; }
    T.msg(el, '그림을 다듬고 있어요…');
    T.image(el, f).then(function (im) {
      var s = Math.min(1, 900 / Math.max(im.width, im.height));
      var c = T.canvas(im.width * s, im.height * s), x = c.getContext('2d');
      x.drawImage(im.src, 0, 0, c.width, c.height); im.done();
      var out = cleanStamp(c);
      c.width = c.height = 1;
      if (!out) throw new Error('그림에서 도장·서명을 찾지 못했어요. 흰 종이에 찍은 도장을 가까이서 찍은 사진을 넣어 주세요.');
      /* 목록에 둘 그림은 600px 안쪽으로 줄여요(이 기기 저장 공간이 작아서) */
      var z = Math.min(1, 600 / Math.max(out.width, out.height));
      if (z < 1) { var o2 = T.canvas(out.width * z, out.height * z), x2 = o2.getContext('2d'); x2.imageSmoothingQuality = 'high'; x2.drawImage(out, 0, 0, o2.width, o2.height); out = o2; }
      var r = out.width / out.height, kind = r > 0.66 && r < 1.5 ? 'stamp' : 'sign';
      var it = addLib({ kind: kind, src: out.toDataURL('image/png'), w: out.width, h: out.height, mm: kind === 'stamp' ? 18 : 0 });
      placeImage(it);
      T.msg(el, '바탕을 지워서 목록에 저장하고, 지금 쪽에 찍었어요. 끌어서 자리를 잡아 주세요.', 'ok');
    }).catch(function (e) { fail(e, '그림을 열지 못했어요.'); });
  });

  /* ───── 글자·날짜 ─────
     PDF 에 넣을 글꼴(나눔고딕)을 화면에도 똑같이 써서, 보이는 대로 저장돼요. */
  var textIn = $('[data-text-in]'), textSize = $('[data-text-size]'), textColor = $('[data-text-color]'), textBold = $('[data-text-bold]');
  var chipsBox = $('[data-chips]'), nanumP = null, mctx = null;
  function nanum() {
    if (!nanumP) {
      nanumP = T.paper(el).then(function (K) {
        if (T.ogNanum || !w.FontFace || !d.fonts) return K;
        var faces = [new FontFace('OGNanum', K.fontBytes[0], { weight: '400' }), new FontFace('OGNanum', K.fontBytes[1], { weight: '700' })];
        faces.forEach(function (f) { d.fonts.add(f); });
        T.ogNanum = true;
        return Promise.all(faces.map(function (f) { return f.load(); })).then(function () { return K; }, function () { return K; });
      });
      nanumP.then(null, function () { nanumP = null; });
    }
    return nanumP;
  }
  function textW(s, size, bold) {
    if (!mctx) mctx = T.canvas(4, 4).getContext('2d');
    mctx.font = (bold ? '700' : '400') + ' 100px OGNanum, sans-serif';
    return mctx.measureText(s).width / 100 * size;
  }
  function dates() {
    var t = new Date(), y = t.getFullYear(), m = t.getMonth() + 1, dd = t.getDate();
    return [y + '. ' + m + '. ' + dd + '.', y + '년 ' + m + '월 ' + dd + '일', T.today(t)];
  }
  function textInit() {
    var ds = dates();
    ['d1', 'd2', 'd3'].forEach(function (k, i) { $('[data-chip="' + k + '"]', chipsBox).textContent = ds[i]; });
    $$('.is-recent', chipsBox).forEach(function (n) { n.remove(); });
    db.recent.forEach(function (s) { chipsBox.appendChild(T.h('button', { type: 'button', class: 'sg-chip is-recent', text: s })); });
    if (db.textSize) textSize.value = db.textSize;
    if (db.textColor) textColor.value = db.textColor;
    textBold.checked = !!db.textBold;
    nanum().then(null, function () {});                 /* 글꼴을 미리 받아 둬요 */
    try { textIn.focus({ preventScroll: true }); } catch (e) { textIn.focus(); }
  }
  chipsBox.addEventListener('click', function (e) {
    var b = e.target.closest('.sg-chip');
    if (!b) return;
    textIn.value = b.textContent;
    textIn.focus();
  });
  var textBtn = $('[data-text-add]');
  function addText() {
    var s = textIn.value.replace(/\s+/g, ' ').trim();
    if (!s) { T.msg(el, '넣을 글자를 적어 주세요.', 'error'); textIn.focus(); return; }
    if (!doc) return;
    T.busy(textBtn, true, '글꼴을 준비하고 있어요…');
    nanum().then(function (K) {
      var safe = K.safe(s);
      db.textSize = textSize.value; db.textColor = textColor.value; db.textBold = textBold.checked;
      if (!/^\d/.test(s)) db.recent = [s].concat(db.recent.filter(function (x) { return x !== s; })).slice(0, 4);
      store.set(db);
      placeText(safe, +textSize.value || 12, textColor.value, textBold.checked);
      textIn.value = '';
      openMaker(null);
      T.msg(el, safe === s ? '글자를 찍었어요. 끌어서 자리를 잡아 주세요.' : '글자를 찍었어요. PDF 글꼴에 없는 글자는 비슷한 글자나 ? 로 바뀌었어요.', 'ok');
    }).catch(function (e) { fail(e, '글꼴을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.'); })
      .then(function () { T.busy(textBtn, false); });
  }
  textBtn.addEventListener('click', addText);
  textIn.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addText(); } });

  /* 체크·엑스·동그라미 */
  $$('[data-mark]').forEach(function (b) {
    b.addEventListener('click', function () {
      var m = b.getAttribute('data-mark');
      addItem(m === 'circle' ? { kind: 'mark', mark: m, color: '#111111', w: 46, h: 24 } : { kind: 'mark', mark: m, color: '#111111', w: 15, h: 15 });
    });
  });

  /* ═════ PDF 열기 ═════ */
  var openBox = $('[data-open-box]'), ed = $('[data-ed]');
  var doc = null;            /* { name, bytes, pdf(pdf.js), pg: [쪽], pages: [{ w, h, view, rot }] } */
  var items = [], cur = 0, sel = null, undos = [], opening = false;
  var stage = $('[data-stage]'), pageBox = $('[data-page]'), canvas = $('[data-canvas]'), layer = $('[data-layer]');
  var thumbsBox = $('[data-thumbs]'), pgNo = $('[data-pg-no]'), pgTotal = $('[data-pg-total]');
  var prevBtn = $('[data-prev]'), nextBtn = $('[data-next]'), undoBtn = $('[data-undo]'), saveBtn = $('[data-save]');
  var k = 1, renderTask = null, renderSeq = 0, io = null, tq = [], tBusy = false;

  function isDoc(f) { return T.isPdf(f) || T.isImage(f); }
  T.drop(el, $('[data-drop]', openBox), {
    ok: isDoc, bad: 'PDF나 그림 파일(JPG·PNG·HEIC)을 넣어 주세요.',
    files: function (fs) { openFile(fs[0]); }
  });
  $('[data-reopen]').addEventListener('change', function () {
    var f = this.files && this.files[0];
    this.value = '';
    if (!f) return;
    if (!isDoc(f)) { T.msg(el, 'PDF나 그림 파일(JPG·PNG·HEIC)을 넣어 주세요.', 'error'); return; }
    if (items.length && !w.confirm('찍어 둔 서명·도장이 모두 빠져요. 다른 파일을 열까요?')) return;
    openFile(f);
  });

  function openFile(f) {
    if (opening) return;
    opening = true;
    T.msg(el, '파일을 여는 중이에요…');
    var p = T.isPdf(f)
      ? T.readBytes(f).then(function (b) { return new Uint8Array(b); })
      : imageToPdf(f);
    p.then(function (bytes) { return openBytes(bytes, T.isPdf(f) ? f.name : T.stem(f.name) + '.pdf', f.size); })
      .catch(function (e) { fail(e, '파일을 열지 못했어요.'); })
      .then(function () { opening = false; });
  }
  function openBytes(bytes, name, size) {
    return T.pdflib(el).then(function (L) { return T.openPdf(L, bytes); })     /* 암호·손상 확인 (저장할 때 pdf-lib 로 다시 열어요) */
      .then(function () { return T.pdfjs(el); })
      .then(function (P) { return P.open(bytes.slice()); })                      /* pdf.js 는 받은 바이트를 가져가서 복사본을 줘요 */
      .then(function (pdf) {
        var n = pdf.numPages, list = [];
        for (var i = 1; i <= n; i++) list.push(pdf.getPage(i));
        return Promise.all(list).then(function (pg) {
          if (doc) T.closePdf(doc.pdf);
          doc = {
            name: name, bytes: bytes, pdf: pdf, pg: pg,
            pages: pg.map(function (p) {
              var v = p.view, r = ((p.rotate || 0) % 360 + 360) % 360, vw = v[2] - v[0], vh = v[3] - v[1];
              return { view: [v[0], v[1], v[2], v[3]], rot: r, w: r % 180 ? vh : vw, h: r % 180 ? vw : vh };
            })
          };
          items = []; undos = []; sel = null; cur = -1;
          undoBtn.disabled = true;
          openBox.hidden = true; ed.hidden = false;
          $('[data-file-name]').textContent = name;
          $('[data-file-meta]').textContent = n + '쪽 · ' + T.bytes(size || bytes.length);
          pgTotal.textContent = n;
          canvas.style.visibility = 'hidden';
          buildThumbs();
          go(0);
          selPanel(); counts();
          T.msg(el, db.lib.length ? '파일을 열었어요. 위 목록에서 서명·도장을 눌러 찍으세요.' : '파일을 열었어요. "서명 그리기"나 "이름 도장 만들기"로 서명·도장을 먼저 만들어 보세요.', 'ok');
        });
      });
  }

  /* ───── 쪽 그림 ───── */
  function fit() {
    if (!doc || ed.hidden || cur < 0) return;
    lastW = stage.clientWidth;
    var P = doc.pages[cur], cs = w.getComputedStyle(stage);
    var avail = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    if (avail <= 0) return;
    var wpx = Math.max(120, Math.floor(Math.min(avail, 820)));
    k = wpx / P.w;
    pageBox.style.width = wpx + 'px';
    pageBox.style.height = f2(P.h * k) + 'px';
    renderItems();
  }
  function renderPage() {
    if (!doc || ed.hidden || cur < 0) return;
    var seq = ++renderSeq, page = doc.pg[cur];
    if (renderTask) { try { renderTask.cancel(); } catch (e) {} renderTask = null; }
    var sc = k * Math.min(2.5, w.devicePixelRatio || 1);
    var vp = page.getViewport({ scale: sc, rotation: page.rotate });
    var big = Math.max(vp.width, vp.height);
    if (big > 4000) vp = page.getViewport({ scale: sc * 4000 / big, rotation: page.rotate });
    var c = T.canvas(vp.width, vp.height), x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    var task = renderTask = page.render({ canvasContext: x, viewport: vp });
    task.promise.then(function () {
      if (seq !== renderSeq) return;
      renderTask = null;
      c.setAttribute('data-canvas', '');
      pageBox.replaceChild(c, canvas);
      canvas.width = canvas.height = 1;
      canvas = c;
    }, function (e) {
      if (seq !== renderSeq || (e && /cancel/i.test(e.name + ' ' + e.message))) return;
      renderTask = null;
      canvas.style.visibility = '';
      T.msg(el, '이 쪽 그림을 그리지 못했어요. 파일이 조금 손상되었을 수 있어요. (서명은 그대로 찍을 수 있어요)', 'error');
    });
  }
  function buildThumbs() {
    thumbsBox.innerHTML = '';
    tq = [];
    if (io) io.disconnect();
    io = w.IntersectionObserver ? new IntersectionObserver(function (ents) {
      ents.forEach(function (en) {
        if (!en.isIntersecting) return;
        io.unobserve(en.target);
        tq.push(+en.target.getAttribute('data-i'));
        pump();
      });
    }, { root: thumbsBox, rootMargin: '300px' }) : null;
    doc.pages.forEach(function (P, i) {
      var tw = 80, th = Math.round(tw * P.h / P.w);
      if (th > 112) { th = 112; tw = Math.round(th * P.w / P.h); }
      var b = T.h('button', { type: 'button', class: 'sg-th', 'data-i': String(i), 'aria-label': (i + 1) + '쪽 보기', onclick: function () { go(i); } }, [
        T.h('span', { class: 'sg-th-img', style: 'width:' + tw + 'px;height:' + th + 'px' }),
        T.h('span', { class: 'sg-th-no', text: String(i + 1) }),
        T.h('span', { class: 'sg-th-n', hidden: true })
      ]);
      thumbsBox.appendChild(b);
      if (io) io.observe(b); else tq.push(i);
    });
    pump();
  }
  function pump() {
    if (tBusy || !tq.length || !doc) return;
    tBusy = true;
    var i = tq.shift(), my = doc, b = thumbsBox.children[i], box = b && b.firstChild, P = doc.pages[i];
    if (!box) { tBusy = false; pump(); return; }
    var sc = parseFloat(box.style.width) * Math.min(2, w.devicePixelRatio || 1) / P.w;
    T.renderPage(doc.pg[i], sc, 0).then(function (c) {
      if (my === doc && !box.firstChild) box.appendChild(c);
    }, function () {}).then(function () { tBusy = false; pump(); });
  }
  function showThumb(i) {
    var b = thumbsBox.children[i];
    if (!b) return;
    thumbsBox.scrollTop = Math.max(0, b.offsetTop - (thumbsBox.clientHeight - b.offsetHeight) / 2);
    thumbsBox.scrollLeft = Math.max(0, b.offsetLeft - (thumbsBox.clientWidth - b.offsetWidth) / 2);
  }
  function go(i) {
    if (!doc) return;
    i = clamp(i, 0, doc.pages.length - 1);
    if (i !== cur) {
      canvas.style.visibility = 'hidden';
      var s = find(sel);
      if (s && s.page !== i) sel = null;
    }
    cur = i;
    $$('.sg-th', thumbsBox).forEach(function (b, j) {
      b.classList.toggle('on', j === i);
      if (j === i) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    showThumb(i);
    pgNo.textContent = i + 1;
    prevBtn.disabled = i === 0;
    nextBtn.disabled = i === doc.pages.length - 1;
    fit(); renderPage(); selPanel();
  }
  prevBtn.addEventListener('click', function () { go(cur - 1); });
  nextBtn.addEventListener('click', function () { go(cur + 1); });

  /* 창 크기가 바뀌면 쪽 크기를 다시 맞춰요 (글자 자리는 바로, 쪽 그림은 조금 뒤에) */
  var lastW = -1, roT = 0;
  function onResize() {
    if (doc && !ed.hidden && stage.clientWidth !== lastW) {
      lastW = stage.clientWidth; fit();
      clearTimeout(roT); roT = setTimeout(renderPage, 160);
    }
    if (openName === 'draw' && pad.clientWidth && pad.clientWidth !== padW) padFit();
  }
  var ro = w.ResizeObserver ? new ResizeObserver(onResize) : null;
  if (ro) { ro.observe(stage); ro.observe(pad); }
  else { w.addEventListener('resize', onResize); cleanups.push(function () { w.removeEventListener('resize', onResize); }); }

  /* ═════ 찍은 것 ═════
     it = { id, page, kind: img|text|mark, x, y, w, h (pt), img(그림 key), label, text, size, bold, color, mark, group } */
  function find(id) { for (var i = 0; i < items.length; i++) if (items[i].id === id) return items[i]; return null; }
  function nameOf(it) { return it.kind === 'img' ? it.label : it.kind === 'text' ? '글자' : MARK[it.mark]; }
  function snapshot() { return JSON.stringify(items); }
  function pushUndo(s) {
    undos.push(s == null ? snapshot() : s);
    if (undos.length > 80) undos.shift();
    undoBtn.disabled = false;
  }
  undoBtn.addEventListener('click', function () {
    var s = undos.pop();
    if (s == null) return;
    items = JSON.parse(s);
    if (!find(sel)) sel = null;
    undoBtn.disabled = !undos.length;
    renderItems(); selPanel();
  });

  function visibleMid() {
    var P = doc.pages[cur], r = pageBox.getBoundingClientRect(), vh = w.innerHeight || d.documentElement.clientHeight;
    var top = Math.max(r.top, 0), bot = Math.min(r.bottom, vh);
    var y = bot - top > 40 ? ((top + bot) / 2 - r.top) / k : P.h / 2;
    return [P.w / 2, clamp(y, 0, P.h)];
  }
  function addItem(it) {
    if (!doc) return null;
    var P = doc.pages[cur];
    pushUndo();
    it.id = uid(); it.page = cur;
    var c = visibleMid();
    it.x = clamp(c[0] - it.w / 2, 0, Math.max(0, P.w - it.w));
    it.y = clamp(c[1] - it.h / 2, 0, Math.max(0, P.h - it.h));
    for (var n = 0; n < 8 && items.some(function (o) { return o.page === cur && Math.abs(o.x - it.x) < 2 && Math.abs(o.y - it.y) < 2; }); n++) {
      it.x = clamp(it.x + 14, 0, Math.max(0, P.w - it.w));
      it.y = clamp(it.y + 14, 0, Math.max(0, P.h - it.h));
    }
    items.push(it);
    sel = it.id;
    renderItems(); selPanel();
    var node = layer.querySelector('[data-id="' + it.id + '"]');
    if (node) {
      var r = node.getBoundingClientRect(), vh = w.innerHeight || 800;
      if (r.top < 0 || r.bottom > vh) node.scrollIntoView({ block: 'center' });
      try { node.focus({ preventScroll: true }); } catch (e) {}
    }
    return it;
  }
  function placeImage(o) {
    if (!doc) return;
    imgs[o.id] = { src: o.src, w: o.w, h: o.h };
    var P = doc.pages[cur], r = o.w / o.h, wd, ht;
    if (o.mm) { var L = o.mm * MM; if (r >= 1) { wd = L; ht = L / r; } else { ht = L; wd = L * r; } }
    else { ht = 16 * MM; wd = ht * r; if (wd > 60 * MM) { wd = 60 * MM; ht = wd / r; } }
    var z = Math.min(1, P.w * 0.8 / wd, P.h * 0.8 / ht);
    addItem({ kind: 'img', img: o.id, label: KIND[o.kind] || '도장', w: wd * z, h: ht * z });
  }
  function textBox(it) {
    it.w = Math.max(it.size * 0.5, textW(it.text, it.size, it.bold) + 0.5);
    it.h = it.size * TH;
  }
  function placeText(text, size, color, bold) {
    var it = { kind: 'text', text: text, size: size, color: color, bold: !!bold };
    textBox(it);
    var P = doc.pages[cur];
    if (it.w > P.w) { it.size = Math.max(4, it.size * P.w / it.w * 0.95); textBox(it); }
    addItem(it);
  }

  /* 화면에 그리기 */
  function markStroke(it) {
    return it.mark === 'circle' ? clamp(Math.min(it.w, it.h) * 0.06, 1, 2.2) : Math.max(0.8, Math.min(it.w, it.h) * 0.12);
  }
  function markPath(it) {
    var W = it.w, H = it.h;
    if (it.mark === 'check') return 'M' + f2(W * 0.14) + ' ' + f2(H * 0.55) + ' L' + f2(W * 0.4) + ' ' + f2(H * 0.8) + ' L' + f2(W * 0.88) + ' ' + f2(H * 0.18);
    if (it.mark === 'cross') return 'M' + f2(W * 0.2) + ' ' + f2(H * 0.2) + ' L' + f2(W * 0.8) + ' ' + f2(H * 0.8) + ' M' + f2(W * 0.8) + ' ' + f2(H * 0.2) + ' L' + f2(W * 0.2) + ' ' + f2(H * 0.8);
    var m = markStroke(it) / 2 + 0.3, rx = W / 2 - m, ry = H / 2 - m;
    return 'M' + f2(m) + ' ' + f2(H / 2) + ' A' + f2(rx) + ' ' + f2(ry) + ' 0 1 0 ' + f2(W - m) + ' ' + f2(H / 2) +
      ' A' + f2(rx) + ' ' + f2(ry) + ' 0 1 0 ' + f2(m) + ' ' + f2(H / 2) + ' Z';
  }
  function contentOf(it) {
    if (it.kind === 'img') {
      var im = imgs[it.img];
      return T.h('img', { src: im ? im.src : '', alt: '', draggable: 'false' });
    }
    var s = svgEl('svg', { viewBox: '0 0 ' + f2(it.w) + ' ' + f2(it.h), preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false' });
    if (it.kind === 'text') {
      var t = svgEl('text', { x: '0', y: f2(it.size * TB), 'font-size': f2(it.size), 'font-family': 'OGNanum, sans-serif', 'font-weight': it.bold ? '700' : '400', fill: it.color });
      t.textContent = it.text;
      s.appendChild(t);
    } else {
      s.appendChild(svgEl('path', { d: markPath(it), fill: 'none', stroke: it.color, 'stroke-width': f2(markStroke(it)), 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    }
    return s;
  }
  function pos(n, it) {
    var top = it.y * k, wd = it.w * k, ht = it.h * k;
    n.style.left = f2(it.x * k) + 'px'; n.style.top = f2(top) + 'px';
    n.style.width = f2(wd) + 'px'; n.style.height = f2(ht) + 'px';
    n.classList.toggle('is-small', wd < 40 || ht < 40);   /* 작으면 크기 네모를 바깥으로 */
    n.classList.toggle('x-down', top < 36);               /* 위에 자리가 없으면 ✕ 를 아래로 */
  }
  function renderItems() {
    layer.innerHTML = '';
    if (!doc) return;
    items.forEach(function (it) {
      if (it.page !== cur) return;
      var n = T.h('div', { class: 'sg-it sg-k-' + it.kind + (it.id === sel ? ' on' : ''), tabindex: '0', role: 'button', 'data-id': it.id,
        'aria-label': nameOf(it) + ' — 끌어서 옮기기, 화살표 키로 조금씩 옮기기, Delete 키로 지우기' }, [
        contentOf(it),
        T.h('span', { class: 'sg-h', 'aria-hidden': 'true' }),
        T.h('button', { type: 'button', class: 'sg-x', title: '지우기', 'aria-label': nameOf(it) + ' 지우기', text: '✕' })
      ]);
      pos(n, it);
      bindItem(n, it);
      layer.appendChild(n);
    });
    counts();
  }
  function refresh(it) {
    var n = layer.querySelector('[data-id="' + it.id + '"]');
    if (!n) return;
    n.replaceChild(contentOf(it), n.firstChild);
    pos(n, it);
  }
  function counts() {
    $('[data-count]').textContent = '찍은 것 ' + items.length + '개';
    if (!doc) return;
    var per = {};
    items.forEach(function (it) { per[it.page] = (per[it.page] || 0) + 1; });
    $$('.sg-th', thumbsBox).forEach(function (b, i) {
      var badge = b.lastChild;
      badge.hidden = !per[i];
      badge.textContent = per[i] ? String(per[i]) : '';
    });
  }

  /* 고르기·옮기기·크기 */
  function select(id) {
    sel = id;
    $$('.sg-it', layer).forEach(function (n) { n.classList.toggle('on', n.getAttribute('data-id') === id); });
    selPanel();
  }
  stage.addEventListener('pointerdown', function (e) { if (!e.target.closest('.sg-it')) select(null); });

  function resizeTo(it, nw, nh) {
    var P = doc.pages[it.page];
    if (it.kind === 'mark' && it.mark === 'circle') {
      it.w = clamp(nw, 8, Math.max(8, P.w - it.x));
      it.h = clamp(nh, 8, Math.max(8, P.h - it.y));
      return;
    }
    var r = it.w / it.h, minW = it.kind === 'text' ? 4 * TH * r : 8;
    var wd = clamp(Math.max(nw, nh * r), minW, Math.max(minW, Math.min(P.w - it.x, (P.h - it.y) * r)));
    if (it.kind === 'text') {
      it.size = clamp(it.size * wd / it.w, 4, 96);
      textBox(it);
    } else { it.w = wd; it.h = wd / r; }
  }
  function moveTo(it, x, y) {
    var P = doc.pages[it.page];
    it.x = clamp(x, 0, Math.max(0, P.w - it.w));
    it.y = clamp(y, 0, Math.max(0, P.h - it.h));
  }
  function bindItem(n, it) {
    var mode = null, sx = 0, sy = 0, ox = 0, oy = 0, ow = 0, oh = 0, osz = 0, moved = false, pid = null, before = null;
    n.addEventListener('pointerdown', function (e) {
      if (e.button > 0 || e.target.closest('.sg-x')) return;
      e.preventDefault();
      e.stopPropagation();
      if (sel !== it.id) select(it.id);
      try { n.focus({ preventScroll: true }); } catch (x) {}
      mode = e.target.classList.contains('sg-h') ? 'size' : 'move';
      sx = e.clientX; sy = e.clientY; ox = it.x; oy = it.y; ow = it.w; oh = it.h; osz = it.size; moved = false; pid = e.pointerId;
      before = snapshot();
      try { n.setPointerCapture(pid); } catch (x) {}
    });
    n.addEventListener('pointermove', function (e) {
      if (!mode || e.pointerId !== pid) return;
      var dx = (e.clientX - sx) / k, dy = (e.clientY - sy) / k;
      if (!moved && Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) < 3) return;
      moved = true;
      if (mode === 'move') moveTo(it, ox + dx, oy + dy);
      else {
        it.w = ow; it.h = oh; it.size = osz;            /* 끌기 시작할 때 크기에서 다시 계산 */
        resizeTo(it, ow + dx, oh + dy);
        if (it.kind !== 'img') n.replaceChild(contentOf(it), n.firstChild);
      }
      pos(n, it);
    });
    function end(e) {
      if (!mode || (e && e.pointerId !== pid)) return;
      mode = null;
      try { n.releasePointerCapture(pid); } catch (x) {}
      if (moved) { pushUndo(before); selPanel(); }
    }
    n.addEventListener('pointerup', end);
    n.addEventListener('pointercancel', end);
    n.addEventListener('lostpointercapture', function () { if (mode) end(); });
    n.querySelector('.sg-x').addEventListener('click', function (e) { e.stopPropagation(); removeItems([it.id]); });
    n.addEventListener('keydown', function (e) {
      var step = e.shiftKey ? 10 : 1, dx = 0, dy = 0;
      if (e.key === 'ArrowLeft') dx = -step; else if (e.key === 'ArrowRight') dx = step;
      else if (e.key === 'ArrowUp') dy = -step; else if (e.key === 'ArrowDown') dy = step;
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeItems([it.id]); return; }
      else if (e.key === '+' || e.key === '=') { e.preventDefault(); scaleItem(it, 1.1); return; }
      else if (e.key === '-' || e.key === '_') { e.preventDefault(); scaleItem(it, 1 / 1.1); return; }
      else if (e.key === 'Escape') { select(null); n.blur(); return; }
      else return;
      e.preventDefault();
      var now = Date.now();
      if (!n.ogKeyAt || now - n.ogKeyAt > 900) pushUndo();
      n.ogKeyAt = now;
      if (sel !== it.id) select(it.id);
      moveTo(it, it.x + dx, it.y + dy);
      pos(n, it);
    });
  }
  function removeItems(ids) {
    if (!ids.length) return;
    pushUndo();
    items = items.filter(function (x) { return ids.indexOf(x.id) < 0; });
    if (ids.indexOf(sel) >= 0) sel = null;
    renderItems(); selPanel();
  }
  function scaleItem(it, f) {
    pushUndo();
    var cx = it.x + it.w / 2, cy = it.y + it.h / 2, P = doc.pages[it.page];
    if (it.kind === 'text') { it.size = clamp(it.size * f, 4, 96); textBox(it); }
    else {
      var nw = it.w * f, nh = it.h * f, z = Math.min(1, P.w / nw, P.h / nh);
      nw *= z; nh *= z;
      if (Math.min(nw, nh) < 6) return;
      it.w = nw; it.h = nh;
    }
    moveTo(it, cx - it.w / 2, cy - it.h / 2);
    refresh(it); selPanel();
  }

  /* ───── 고른 것 칸 (아래에 붙어 따라와요) ───── */
  var selBox = $('[data-sel]'), selText = $('[data-sel-text]'), selSize = $('[data-sel-size]'), selBold = $('[data-sel-bold]'), selColor = $('[data-sel-color]');
  function groupOf(it) { return it.group ? items.filter(function (x) { return x.group === it.group; }) : [it]; }
  function selPanel() {
    var it = find(sel);
    selBox.hidden = !it || it.page !== cur;
    if (selBox.hidden) return;
    var g = groupOf(it);
    $('[data-sel-name]').textContent = nameOf(it);
    $('[data-sel-where]').textContent = (it.page + 1) + '쪽' + (g.length > 1 ? ' · 같은 것이 ' + g.length + '쪽에 있어요' : '');
    $('[data-sel-textbox]').hidden = it.kind !== 'text';
    if (it.kind === 'text') {
      if (d.activeElement !== selText) selText.value = it.text;
      var opt = String(Math.round(it.size));
      if (!selSize.querySelector('option[value="' + opt + '"]')) selSize.appendChild(T.h('option', { value: opt, text: opt, 'data-auto': '' }));
      selSize.value = opt;
      selBold.checked = !!it.bold;
    }
    selColor.hidden = it.kind === 'img';
    if (it.kind !== 'img') selColor.value = it.color;
    $('[data-sel-all]').hidden = g.length > 1;
    $('[data-sel-all]').disabled = doc.pages.length < 2;
    $('[data-sel-delall]').hidden = g.length < 2;
  }
  var textEdit = null;
  selText.addEventListener('focus', function () { textEdit = snapshot(); });
  selText.addEventListener('input', function () {
    var it = find(sel);
    if (!it || it.kind !== 'text') return;
    var s = selText.value.replace(/\s+/g, ' ');
    if (!s.trim()) return;
    nanum().then(function (K) {
      if (textEdit != null) { pushUndo(textEdit); textEdit = null; }
      it.text = K.safe(s.trim()); textBox(it); moveTo(it, it.x, it.y); refresh(it);
    });
  });
  selText.addEventListener('blur', function () { textEdit = null; });
  selSize.addEventListener('change', function () {
    var it = find(sel);
    if (!it || it.kind !== 'text') return;
    pushUndo(); it.size = +selSize.value; textBox(it); moveTo(it, it.x, it.y); refresh(it);
  });
  selBold.addEventListener('change', function () {
    var it = find(sel);
    if (!it || it.kind !== 'text') return;
    pushUndo(); it.bold = selBold.checked; textBox(it); moveTo(it, it.x, it.y); refresh(it);
  });
  selColor.addEventListener('change', function () {
    var it = find(sel);
    if (!it || it.kind === 'img') return;
    pushUndo(); it.color = selColor.value; refresh(it);
  });
  $('[data-sel-smaller]').addEventListener('click', function () { var it = find(sel); if (it) scaleItem(it, 1 / 1.15); });
  $('[data-sel-bigger]').addEventListener('click', function () { var it = find(sel); if (it) scaleItem(it, 1.15); });
  $('[data-sel-del]').addEventListener('click', function () { if (sel) removeItems([sel]); });
  $('[data-sel-delall]').addEventListener('click', function () {
    var it = find(sel);
    if (it) removeItems(groupOf(it).map(function (x) { return x.id; }));
  });
  $('[data-sel-all]').addEventListener('click', function () {
    var it = find(sel);
    if (!it || doc.pages.length < 2) return;
    pushUndo();
    it.group = it.group || uid();
    var src = doc.pages[it.page];
    doc.pages.forEach(function (P, i) {
      if (i === it.page) return;
      var c = JSON.parse(JSON.stringify(it));
      c.id = uid(); c.page = i;
      if (P.w !== src.w || P.h !== src.h) {      /* 쪽 크기가 다르면 쪽 안에서 같은 비율 자리 */
        c.x = (it.x + it.w / 2) / src.w * P.w - c.w / 2;
        c.y = (it.y + it.h / 2) / src.h * P.h - c.h / 2;
      }
      moveTo(c, c.x, c.y);
      items.push(c);
    });
    renderItems(); selPanel();
    T.msg(el, '모든 쪽(' + doc.pages.length + '쪽)의 같은 자리에 찍었어요. 쪽마다 따로 옮길 수도 있어요.', 'ok');
  });

  /* ═════ 저장 ═════ */
  function toUser(P, X, Y) {
    /* 화면 좌표(돌림 적용 뒤, 왼쪽 위 0,0, pt) → PDF 쪽 좌표 (pdf.js PageViewport 의 거꾸로) */
    var v = P.view;
    if (P.rot === 90) return [v[0] + Y, v[1] + X];
    if (P.rot === 180) return [v[2] - X, v[1] + Y];
    if (P.rot === 270) return [v[2] - Y, v[3] - X];
    return [v[0] + X, v[3] - Y];
  }
  function rgbOf(L, hex) {
    var n = parseInt(String(hex || '#111111').replace('#', ''), 16);
    return L.rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
  }
  function stampAll(L, pdf, D) {
    var pages = pdf.getPages(), cache = {}, chain = Promise.resolve();
    items.forEach(function (it) {
      chain = chain.then(function () {
        var pg = pages[it.page], P = doc.pages[it.page];
        if (!pg || !P) return;
        var rot = L.degrees(P.rot), a;
        if (it.kind === 'img') {
          var im = imgs[it.img];
          if (!im) return;
          if (!cache[it.img]) cache[it.img] = pdf.embedPng(dataBytes(im.src));
          return cache[it.img].then(function (img) {
            a = toUser(P, it.x, it.y + it.h);
            pg.drawImage(img, { x: a[0], y: a[1], width: it.w, height: it.h, rotate: rot });
          });
        }
        if (it.kind === 'text') {
          a = toUser(P, it.x, it.y + it.size * TB);
          pg.drawText(D.safe(it.text), { x: a[0], y: a[1], size: it.size, font: D.font(it.bold), color: rgbOf(L, it.color), rotate: rot });
          return;
        }
        a = toUser(P, it.x, it.y);
        pg.pushOperators(L.pushGraphicsState(), L.setLineJoin(L.LineJoinStyle.Round));
        pg.drawSvgPath(markPath(it), { x: a[0], y: a[1], rotate: rot, borderColor: rgbOf(L, it.color), borderWidth: markStroke(it), borderLineCap: L.LineCapStyle.Round });
        pg.pushOperators(L.popGraphicsState());
      });
    });
    return chain;
  }
  saveBtn.addEventListener('click', function () {
    if (!doc) return;
    if (!items.length) { T.msg(el, '아직 찍은 것이 없어요. 위에서 서명·도장을 골라 쪽 위에 찍어 주세요.', 'error'); return; }
    var my = doc, needText = items.some(function (it) { return it.kind === 'text'; });
    T.busy(saveBtn, true, 'PDF를 만들고 있어요…');
    T.msg(el, '');
    Promise.all([T.pdflib(el), needText ? T.paper(el) : null]).then(function (r) {
      var L = r[0], K = r[1];
      return T.openPdf(L, my.bytes).then(function (pdf) {
        return (K ? K.attach(pdf) : Promise.resolve(null))
          .then(function (D) { return stampAll(L, pdf, D); })
          .then(function () { return pdf.save({ useObjectStreams: false }); });
      });
    }).then(function (out) {
      var name = T.stem(my.name) + '_서명.pdf';
      T.save(new Blob([out], { type: 'application/pdf' }), name);
      T.msg(el, '다 됐어요! 서명한 PDF를 내려받았어요: ' + name + ' (' + T.bytes(out.length) + ')', 'ok');
    }).catch(function (e) { fail(e, 'PDF를 만들지 못했어요.'); })
      .then(function () { T.busy(saveBtn, false); });
  });

  /* ═════ 사진 → PDF 쪽 ═════ */
  function jpegInfo(u) {
    /* JPG 의 가로·세로·색 성분 수·돌림(EXIF Orientation) */
    if (u[0] !== 0xFF || u[1] !== 0xD8) return null;
    var i = 2, info = { o: 1 };
    while (i + 9 < u.length) {
      if (u[i] !== 0xFF) { i++; continue; }
      var m = u[i + 1];
      if (m === 0xFF) { i++; continue; }
      if (m === 0x01 || (m >= 0xD0 && m <= 0xD8)) { i += 2; continue; }
      var len = (u[i + 2] << 8) | u[i + 3];
      if (m === 0xE1 && u[i + 4] === 0x45 && u[i + 5] === 0x78 && u[i + 6] === 0x69 && u[i + 7] === 0x66) info.o = exifOrient(u, i + 10, i + 2 + len);
      if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) {
        info.h = (u[i + 5] << 8) | u[i + 6]; info.w = (u[i + 7] << 8) | u[i + 8]; info.comps = u[i + 9];
        return info.w && info.h ? info : null;
      }
      if (m === 0xDA) break;
      i += 2 + len;
    }
    return null;
  }
  function exifOrient(u, s, end) {
    if (s + 8 > end) return 1;
    var le = u[s] === 0x49;
    function r16(p) { return le ? u[p] | (u[p + 1] << 8) : (u[p] << 8) | u[p + 1]; }
    function r32(p) { return le ? (u[p] | (u[p + 1] << 8) | (u[p + 2] << 16) | (u[p + 3] << 24)) >>> 0 : ((u[p] << 24) | (u[p + 1] << 16) | (u[p + 2] << 8) | u[p + 3]) >>> 0; }
    var ifd = s + r32(s + 4);
    if (ifd + 2 > end) return 1;
    var n = r16(ifd);
    for (var j = 0; j < n; j++) {
      var e = ifd + 2 + j * 12;
      if (e + 12 > end) break;
      if (r16(e) === 0x0112) return r16(e + 8) || 1;
    }
    return 1;
  }
  function pngInfo(u) {
    if (u[0] !== 0x89 || u[1] !== 0x50 || u[2] !== 0x4E || u[3] !== 0x47) return null;
    var wd = ((u[16] << 24) | (u[17] << 16) | (u[18] << 8) | u[19]) >>> 0, ht = ((u[20] << 24) | (u[21] << 16) | (u[22] << 8) | u[23]) >>> 0;
    return wd && ht ? { w: wd, h: ht } : null;
  }
  function reencode(file) {
    return T.convert(el, file, { type: 'image/jpeg', quality: 0.92, maxSide: 6000 }).then(function (r) {
      return T.readBytes(r.blob).then(function (b) { return { bytes: new Uint8Array(b), png: false, w: r.width, h: r.height }; });
    });
  }
  function photo(file) {
    if (T.isHeic(file)) return reencode(file);
    return T.readBytes(file).then(function (b) {
      var u = new Uint8Array(b), j = jpegInfo(u), p = j ? null : pngInfo(u);
      if (j && j.o === 1 && j.comps !== 4) return { bytes: u, png: false, w: j.w, h: j.h };
      if (p) return { bytes: u, png: true, w: p.w, h: p.h };
      return reencode(file);
    });
  }
  function addPhotoPage(out, file, mode) {
    var im;
    return photo(file).then(function (q) {
      im = q;
      return (q.png ? out.embedPng(q.bytes) : out.embedJpg(q.bytes)).then(null, function () {
        return reencode(file).then(function (q2) { im = q2; return out.embedJpg(q2.bytes); });
      });
    }).then(function (img) {
      var pw, ph, dw, dh, x, y, s;
      if (mode === 'img') {
        dw = im.w * 0.75; dh = im.h * 0.75;                  /* 화면 1px = 0.75pt (96dpi) */
        s = Math.min(1, 14000 / Math.max(dw, dh));            /* PDF 쪽은 200인치(14,400pt)까지 */
        dw *= s; dh *= s; pw = dw; ph = dh; x = 0; y = 0;
      } else {
        var land = im.w > im.h, m = 10 * MM;
        pw = (land ? 297 : 210) * MM; ph = (land ? 210 : 297) * MM;
        s = Math.min((pw - 2 * m) / im.w, (ph - 2 * m) / im.h);
        dw = im.w * s; dh = im.h * s; x = (pw - dw) / 2; y = (ph - dh) / 2;
      }
      out.addPage([pw, ph]).drawImage(img, { x: x, y: y, width: dw, height: dh });
    });
  }
  function imageToPdf(file) {
    return T.pdflib(el).then(function (L) {
      return L.PDFDocument.create().then(function (out) {
        return addPhotoPage(out, file, 'a4').then(function () {
          out.setTitle(T.stem(file.name)); out.setCreator('직장인 생활백서'); out.setProducer('직장인 생활백서');
          return out.save({ useObjectStreams: false });
        });
      });
    });
  }

  /* ═════ PDF 합치기 ═════ */
  var mPane = $('[data-pane="merge"]'), mBox = $('[data-mbox]'), mName = $('[data-mname]'), mFit = $('[data-mfit]');
  var mBtn = $('[data-merge]'), mSignBtn = $('[data-merge-sign]'), merged = null, nameEdited = false;
  var mDrop = $('[data-drop]', mPane), mDropBtn = $('label.btn', mDrop);
  var mList = T.list($('[data-mlist]'), { change: mChanged, extra: mExtra });
  function mExtra(it) {
    if (it.kind !== 'pdf' || it.n < 2) return null;
    var inp = T.h('input', { class: 'tin', value: it.range || '', placeholder: '전체 ' + it.n + '쪽 (예: 1-3, 5)', 'aria-label': it.name + ' 에서 넣을 쪽', autocomplete: 'off' });
    inp.addEventListener('input', function () { it.range = inp.value; mSummary(); merged = null; mSignBtn.hidden = true; });
    inp.addEventListener('focus', function () { var li = inp.closest('li'); if (li) li.draggable = false; });
    inp.addEventListener('blur', function () { var li = inp.closest('li'); if (li) li.draggable = true; });
    return T.h('label', { class: 'tl-extra sg-pick' }, [T.h('span', { text: '넣을 쪽' }), inp]);
  }
  function mDefaultName() {
    var l = mList.items;
    if (!l.length) return '';
    return T.stem(l[0].name) + (l.length > 1 ? ' 외 ' + (l.length - 1) + '개' : '') + '.pdf';
  }
  function mPages(it) {
    if (it.kind !== 'pdf') return 1;
    if (!String(it.range || '').trim()) return it.n;
    try { return T.pages(it.range, it.n).length; } catch (e) { return -1; }
  }
  function mSummary() {
    var l = mList.items, total = 0, bad = false;
    l.forEach(function (it) { var n = mPages(it); if (n < 0) bad = true; else total += n; });
    $('[data-msum]').textContent = '파일 ' + l.length + '개 · 모두 ' + total + '쪽' + (bad ? ' (쪽 번호를 알아볼 수 없는 칸이 있어요)' : '') + ' · 순서는 끌어서 옮기거나 ↑↓ 단추로 바꿔요.';
  }
  function mChanged() {
    var has = mList.items.length > 0;
    mBox.hidden = !has;
    mDrop.classList.toggle('is-slim', has);                /* 파일을 넣은 뒤에는 넣는 칸을 얇게 */
    mDropBtn.classList.toggle('line', has); mDropBtn.classList.toggle('sm', has);
    merged = null; mSignBtn.hidden = true;
    if (!has) nameEdited = false;                          /* 다 빼면 고쳐 쓴 이름도 처음으로 */
    if (!nameEdited || !mName.value.trim()) { mName.value = mDefaultName(); nameEdited = false; }
    if (has) mSummary();
  }
  mName.addEventListener('input', function () { nameEdited = true; });
  T.drop(el, mDrop, {
    ok: isDoc, bad: 'PDF나 사진 파일(JPG·PNG·HEIC)만 넣을 수 있어요.',
    files: function (files) {
      T.msg(el, '파일을 읽고 있어요…');
      Promise.all(files.map(function (f) {
        if (!T.isPdf(f)) return { file: f, name: f.name, kind: 'img', n: 1, meta: '사진 · ' + T.bytes(f.size) };
        return T.readBytes(f).then(function (b) {
          var u = new Uint8Array(b);
          return T.pdflib(el).then(function (L) { return T.openPdf(L, u); }).then(function (pdf) {
            var n = pdf.getPageCount();
            if (!n) throw new Error('쪽이 없는 PDF예요.');
            return { file: f, name: f.name, kind: 'pdf', bytes: u, n: n, range: '', meta: 'PDF · ' + n + '쪽 · ' + T.bytes(f.size) };
          });
        }).catch(function (e) { return { error: f.name + ' — ' + ((e && e.message) || '열 수 없어요.') }; });
      })).then(function (rs) {
        var good = rs.filter(function (r) { return !r.error; }), bad = rs.filter(function (r) { return r.error; });
        if (good.length) mList.add(good);
        if (bad.length) T.msg(el, bad.map(function (r) { return r.error; }).join(' / '), 'error');
        else T.msg(el, good.length + '개 파일을 넣었어요. 순서를 맞춘 뒤 "PDF 합치기"를 누르세요.', 'ok');
      });
    }
  });
  $('[data-mclear]').addEventListener('click', function () { mList.clear(); T.msg(el, ''); });
  mBtn.addEventListener('click', function () {
    var l = mList.items.slice();
    if (!l.length) return;
    for (var i = 0; i < l.length; i++) {
      var it = l[i];
      it.idx = null;
      if (it.kind === 'pdf' && String(it.range || '').trim()) {
        try { it.idx = T.pages(it.range, it.n); }
        catch (e) { T.msg(el, (i + 1) + '번 ' + it.name + ': ' + e.message, 'error'); return; }
      }
    }
    var name = mName.value.trim() || mDefaultName();
    if (!/\.pdf$/i.test(name)) name += '.pdf';
    name = name.replace(/[\\\/:*?"<>|]+/g, '_');
    var fit = mFit.value;
    T.busy(mBtn, true, '합치고 있어요…');
    T.msg(el, '');
    T.pdflib(el).then(function (L) {
      return L.PDFDocument.create().then(function (out) {
        var chain = Promise.resolve();
        l.forEach(function (it, n) {
          chain = chain.then(function () {
            T.busy(mBtn, true, '합치고 있어요… (' + (n + 1) + '/' + l.length + ')');
            if (it.kind === 'img') {
              return addPhotoPage(out, it.file, fit).then(null, function (e) { throw new Error((n + 1) + '번 ' + it.name + ': ' + ((e && e.message) || '사진을 넣지 못했어요.')); });
            }
            return T.openPdf(L, it.bytes).then(function (src) {
              return out.copyPages(src, it.idx || src.getPageIndices());
            }).then(function (pgs) { pgs.forEach(function (p) { out.addPage(p); }); });
          });
        });
        return chain.then(function () {
          out.setTitle(T.stem(name)); out.setCreator('직장인 생활백서'); out.setProducer('직장인 생활백서');
          return out.save({ useObjectStreams: false }).then(function (bytes) { return { bytes: bytes, n: out.getPageCount() }; });
        });
      });
    }).then(function (r) {
      T.save(new Blob([r.bytes], { type: 'application/pdf' }), name);
      merged = { bytes: r.bytes, name: name };
      mSignBtn.hidden = false;
      T.msg(el, '다 됐어요! ' + r.n + '쪽짜리 PDF를 내려받았어요: ' + name + ' (' + T.bytes(r.bytes.length) + ')', 'ok');
    }).catch(function (e) { fail(e, 'PDF를 합치지 못했어요.'); })
      .then(function () { T.busy(mBtn, false); });
  });
  mSignBtn.addEventListener('click', function () {
    if (!merged) return;
    if (doc && items.length && !w.confirm('서명 칸에 찍어 둔 서명·도장이 모두 빠져요. 합친 PDF를 열까요?')) return;
    var m = merged;
    showTab('sign');
    if (opening) return;
    opening = true;
    T.msg(el, '합친 PDF를 여는 중이에요…');
    openBytes(new Uint8Array(m.bytes), m.name, m.bytes.length)
      .catch(function (e) { fail(e, '파일을 열지 못했어요.'); })
      .then(function () { opening = false; });
  });

  /* 다른 도구(근로계약서의 "서명하러 가기")가 넘겨준 PDF 를 바로 열어요.
     sessionStorage 'officeGuide.handoff.sign' = { name, b64, t }. 한 번 읽으면 지우고, 10분이 지난 것은 열지 않아요. */
  (function () {
    var K = 'officeGuide.handoff.sign', s = null, h = null;
    try { s = w.sessionStorage.getItem(K); if (s != null) w.sessionStorage.removeItem(K); } catch (e) { s = null; }
    if (!s) return;
    try { h = JSON.parse(s); } catch (e) { h = null; }
    if (!h || typeof h.b64 !== 'string' || !(Date.now() - (+h.t || 0) < 600000)) return;
    var bin;
    try { bin = w.atob(h.b64); } catch (e) { return; }
    var u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    showTab('sign');
    opening = true;
    T.msg(el, '넘겨받은 PDF를 여는 중이에요…');
    openBytes(u, String(h.name || '계약서.pdf'), u.length)
      .catch(function (e) { fail(e, '넘겨받은 PDF를 열지 못했어요.'); })
      .then(function () { opening = false; });
  })();

  return function () {
    if (ro) ro.disconnect();
    if (io) io.disconnect();
    clearTimeout(roT);
    if (renderTask) { try { renderTask.cancel(); } catch (e) {} }
    if (doc) T.closePdf(doc.pdf);
    doc = null;
    cleanups.forEach(function (f) { f(); });
  };
});
