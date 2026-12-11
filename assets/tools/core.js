/* 도구 메뉴 공통 스크립트 (OGT)

   - 화면 모양은 _includes/tools/<id>.html 에 미리 적혀 있고, 여기서는 움직임만 붙여요.
   - 각 도구의 움직임은 assets/tools/<id>.js 가 OGT.def('<id>', function (el, T) { … }) 로 알려 줘요.
   - 페이지를 "본문만 바꿔 끼우기"로 옮겨도 이 파일이 다시 실행되니(site.js 의 runScripts),
     두 번째부터는 새로 생긴 도구 칸만 찾아서 붙여요.
   - 파일은 인터넷으로 보내지 않아요. 모두 이 기기 안에서 처리해요. */
(function (w, d) {
  'use strict';
  var T = w.OGT;
  if (T && T.scan) { T.scan(); return; }

  T = w.OGT = { defs: {}, live: [] };
  var scripts = {}, mods = {};

  /* ───── 작은 도우미 ───── */
  function $(sel, box) { return (box || d).querySelector(sel); }
  function $$(sel, box) { return Array.prototype.slice.call((box || d).querySelectorAll(sel)); }
  T.$ = $; T.$$ = $$;

  T.h = function (tag, attrs, kids) {
    var el = d.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'class') el.className = v;
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c != null) el.appendChild(typeof c === 'string' ? d.createTextNode(c) : c); });
    return el;
  };

  T.bytes = function (n) {
    if (!(n >= 0)) return '';
    if (n < 1024) return n + ' 바이트';
    if (n < 1024 * 1024) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB';
    if (n < 1024 * 1024 * 1024) return (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB';
    return (n / 1073741824).toFixed(2) + ' GB';
  };
  T.stem = function (name) { return String(name || '파일').replace(/\.[^.\/\\]{1,6}$/, '') || '파일'; };
  T.ext = function (name) { var m = String(name || '').match(/\.([^.]{1,6})$/); return m ? m[1].toLowerCase() : ''; };
  T.num = function (n) { return Number(n).toLocaleString('ko-KR'); };
  T.later = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
  /* 화면이 한 번 그려질 틈을 줘요 (긴 작업 중에 "처리하고 있어요"가 보이게) */
  T.frame = function () { return new Promise(function (ok) { (w.requestAnimationFrame || setTimeout)(function () { setTimeout(ok, 0); }); }); };

  /* 안내 문구 (도구 칸 아래 한 줄) */
  T.msg = function (tool, text, kind) {
    var el = $('.tool-msg', tool);
    if (!el) return;
    el.className = 'tool-msg' + (kind ? ' is-' + kind : '');
    el.textContent = text || '';
  };
  /* 단추를 "처리 중"으로 */
  T.busy = function (btn, on, label) {
    if (!btn) return;
    if (on) {
      if (btn.ogLabel == null) btn.ogLabel = btn.textContent;
      btn.disabled = true;
      btn.classList.add('is-busy');
      btn.textContent = label || '처리하고 있어요…';
    } else {
      btn.classList.remove('is-busy');
      if (btn.ogLabel != null) btn.textContent = btn.ogLabel;
      btn.ogLabel = null;
      btn.disabled = false;
    }
  };

  /* ───── 스크립트·모듈 불러오기 (한 번만) ───── */
  T.url = function (tool, path) { return tool.getAttribute('data-root') + path + '?v=' + tool.getAttribute('data-v'); };
  T.script = function (src) {
    if (!scripts[src]) {
      scripts[src] = new Promise(function (ok, no) {
        var s = d.createElement('script');
        s.src = src; s.async = true;
        s.onload = function () { ok(); };
        s.onerror = function () { delete scripts[src]; no(new Error('load ' + src)); };
        d.head.appendChild(s);
      });
    }
    return scripts[src];
  };
  T.mod = function (src) {
    /* import() 를 글자 그대로 쓰면 아주 오래된 브라우저는 이 파일 전체를 못 읽어요. 그래서 이렇게 감싸요. */
    if (!mods[src]) {
      try { mods[src] = (new Function('u', 'return import(u)'))(src); }
      catch (e) { mods[src] = Promise.reject(e); }
      mods[src].then(null, function () { delete mods[src]; });
    }
    return mods[src];
  };
  T.vendor = function (tool, name, globalName) {
    return T.script(T.url(tool, 'vendor/' + name)).then(function () {
      if (globalName && !w[globalName]) throw new Error('no ' + globalName);
      return globalName ? w[globalName] : null;
    });
  };
  T.pdflib = function (tool) { return T.vendor(tool, 'pdf-lib.min.js', 'PDFLib'); };
  T.jszip = function (tool) { return T.vendor(tool, 'jszip.min.js', 'JSZip'); };

  /* PDF 그리기(pdf.js). 한글 글꼴 지도(cmaps)도 함께 알려 줘요. */
  T.pdfjs = function (tool) {
    var root = tool.getAttribute('data-root') + 'vendor/pdfjs/';
    return T.mod(T.url(tool, 'vendor/pdfjs/pdf.min.js')).then(function (lib) {
      lib.GlobalWorkerOptions.workerSrc = T.url(tool, 'vendor/pdfjs/pdf.worker.min.js');
      return {
        lib: lib,
        open: function (data) {
          return lib.getDocument({
            data: data,
            cMapUrl: root + 'cmaps/', cMapPacked: true,
            standardFontDataUrl: root + 'standard_fonts/',
            wasmUrl: root + 'wasm/',
            isEvalSupported: false
          }).promise;
        }
      };
    });
  };

  /* pdf.js 문서 닫기 (새 버전은 loadingTask 로 닫아요) */
  T.closePdf = function (d) {
    try { if (d) (d.destroy ? d.destroy() : d.loadingTask.destroy()); } catch (e) {}
  };

  /* pdf.js 쪽 하나를 캔버스에 그려요 (흰 바탕). rotation 은 원래 돌림에 더할 각도. maxPx 를 넘지 않게 줄여요. */
  T.renderPage = function (page, scale, rotation, maxPx) {
    var vp = page.getViewport({ scale: scale, rotation: ((page.rotate || 0) + (rotation || 0) + 360) % 360 });
    var big = Math.max(vp.width, vp.height);
    if (maxPx && big > maxPx) vp = page.getViewport({ scale: scale * maxPx / big, rotation: vp.rotation });
    var c = T.canvas(vp.width, vp.height), ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    return page.render({ canvasContext: ctx, viewport: vp }).promise.then(function () { return c; });
  };

  /* PDF 열기 (pdf-lib). 암호가 걸린 파일은 알아듣기 쉬운 말로 알려 줘요. */
  T.openPdf = function (PDFLib, bytes) {
    return PDFLib.PDFDocument.load(bytes, { updateMetadata: false }).then(null, function (e) {
      var m = String(e && e.message || e);
      if (/encrypt/i.test(m)) throw new Error('암호가 걸린 PDF예요. 암호를 푼 뒤 다시 넣어 주세요.');
      throw new Error('PDF를 열 수 없어요. 파일이 손상되었거나 PDF가 아닐 수 있어요.');
    });
  };

  /* ───── 내려받기 ───── */
  T.save = function (blob, name) {
    var url = URL.createObjectURL(blob);
    var a = d.createElement('a');
    a.href = url; a.download = name; a.rel = 'noopener'; a.style.display = 'none';
    d.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 60000);
  };
  /* 이름이 겹치면 (2), (3)… 을 붙여요 */
  T.uniq = function () {
    var seen = {};
    return function (name) {
      var n = name, k = 2, st = T.stem(name), ex = T.ext(name);
      while (seen[n.toLowerCase()]) n = st + ' (' + (k++) + ')' + (ex ? '.' + ex : '');
      seen[n.toLowerCase()] = 1;
      return n;
    };
  };
  T.zip = function (tool, files, zipName) {
    return T.jszip(tool).then(function (JSZip) {
      var z = new JSZip(), uniq = T.uniq();
      files.forEach(function (f) { z.file(uniq(f.name), f.blob); });
      return z.generateAsync({ type: 'blob', compression: 'STORE' });
    }).then(function (blob) { T.save(blob, zipName); return blob; });
  };

  /* ───── 파일 넣는 칸 (끌어다 놓기 + 파일 고르기) ─────
     box 안에 input[type=file] 이 있어요. opts.ok(file) 로 받을 파일을 고르고, opts.files(list) 로 넘겨요. */
  T.drop = function (tool, box, opts) {
    var input = $('input[type=file]', box);
    function take(list) {
      var all = Array.prototype.slice.call(list || []);
      if (!all.length) return;
      var good = all.filter(function (f) { return !opts.ok || opts.ok(f); });
      if (!good.length) { T.msg(tool, opts.bad || '이 도구에서 쓸 수 없는 파일이에요.', 'error'); return; }
      if (good.length < all.length) T.msg(tool, (all.length - good.length) + '개 파일은 쓸 수 없는 형식이라 뺐어요.', 'error');
      else T.msg(tool, '');
      opts.files(input && !input.multiple ? good.slice(0, 1) : good);
    }
    if (input) input.addEventListener('change', function () { take(input.files); input.value = ''; });
    var depth = 0;
    box.addEventListener('dragenter', function (e) { e.preventDefault(); depth++; box.classList.add('is-over'); });
    box.addEventListener('dragover', function (e) { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; });
    box.addEventListener('dragleave', function () { if (--depth <= 0) { depth = 0; box.classList.remove('is-over'); } });
    box.addEventListener('drop', function (e) {
      e.preventDefault(); depth = 0; box.classList.remove('is-over');
      take(e.dataTransfer && e.dataTransfer.files);
    });
    return { input: input, take: take };
  };

  T.isPdf = function (f) { return /pdf/i.test(f.type) || T.ext(f.name) === 'pdf'; };
  T.isHeic = function (f) { return /hei[cf]/i.test(f.type) || /^hei[cf]$/.test(T.ext(f.name)); };
  T.isImage = function (f) {
    return /^image\//i.test(f.type) || T.isHeic(f) || /^(jpe?g|png|webp|gif|bmp|avif|hei[cf])$/.test(T.ext(f.name));
  };

  /* ───── AI 도구 ─────
     data-ai 에 적힌 중계 서버로 글을 보내고 답을 받아요. 서버 주소가 비어 있으면 "준비 중". */
  T.aiReady = function (tool) { return !!tool.getAttribute('data-ai'); };
  T.ai = function (tool, payload) {
    var url = tool.getAttribute('data-ai');
    if (!url) return Promise.reject(new Error('AI 기능은 준비 중이에요. 곧 열어 드릴게요.'));
    var ctl = w.AbortController ? new AbortController() : null;
    var tm = setTimeout(function () { if (ctl) ctl.abort(); }, 75000);
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: ctl ? ctl.signal : undefined })
      .then(function (r) {
        return r.json().then(null, function () { return {}; }).then(function (j) {
          if (!r.ok || j.error) throw Object.assign(new Error(j.error || 'AI에게 묻지 못했어요. 잠시 뒤 다시 눌러 주세요.'), { known: true });
          return j;
        });
      })
      .then(function (j) { clearTimeout(tm); return j; }, function (e) {
        clearTimeout(tm);
        if (e && e.known) throw e;
        if (e && e.name === 'AbortError') throw new Error('답이 너무 늦어요. 글을 줄여서 다시 해 주세요.');
        throw new Error('AI 서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.');
      });
  };
  /* AI 도구 공통 틀: 글 칸·글자수·[실행]·[지우기]·준비 중 안내.
     o = { max, busy: '…하고 있어요', payload: function (text) {}, show: function (json) {} } */
  T.aiTool = function (el, o) {
    var $ = function (s) { return T.$(s, el); };
    var ta = $('[data-text]'), go = $('[data-go]'), after = $('[data-after]'), wait = $('[data-wait]');
    var count = T.counter(ta, $('[data-count]'), o.max), busy = false;
    if (!T.aiReady(el)) { wait.hidden = false; go.disabled = true; }
    function run() {
      if (busy || !T.aiReady(el)) return;
      var text = ta.value.trim(), n = count();
      if (!text) { T.msg(el, '글을 넣어 주세요.', 'error'); ta.focus(); return; }
      if (n > o.max) { T.msg(el, '글이 너무 길어요. ' + T.num(o.max) + '자까지 넣을 수 있어요 (지금 ' + T.num(n) + '자).', 'error'); return; }
      busy = true; T.busy(go, true, o.busy); T.msg(el, o.busy + ' 보통 5~20초 걸려요.', 'busy');
      T.ai(el, o.payload(text)).then(function (j) {
        after.hidden = false; o.show(j, text);
      }, function (e) { T.msg(el, e.message, 'error'); })
        .then(function () { busy = false; T.busy(go, false); });
    }
    go.addEventListener('click', run);
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); } });
    $('[data-clear]').addEventListener('click', function () { ta.value = ''; count(); after.hidden = true; T.msg(el, ''); ta.focus(); });
    return { run: run, ta: ta, count: count };
  };
  /* 글자수 세기 칸 (최대 글자수 넘으면 빨갛게) */
  T.counter = function (ta, box, max) {
    function upd() {
      var n = Array.from(ta.value).length;
      box.textContent = T.num(n) + ' / ' + T.num(max) + '자';
      box.classList.toggle('is-over', n > max);
      return n;
    }
    ta.addEventListener('input', upd); upd();
    return upd;
  };
  T.copy = function (tool, text, okMsg) {
    var done = function () { T.msg(tool, okMsg || '복사했어요.', 'ok'); };
    if (navigator.clipboard && w.isSecureContext) return navigator.clipboard.writeText(text).then(done, fallback);
    return fallback();
    function fallback() {
      var t = d.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
      d.body.appendChild(t); t.select();
      try { d.execCommand('copy'); done(); } catch (e) { T.msg(tool, '복사하지 못했어요. 직접 골라서 복사해 주세요.', 'error'); }
      d.body.removeChild(t);
    }
  };

  /* ───── 그림 읽기 ─────
     휴대폰 사진은 돌려 찍은 정보(EXIF)를 따라 바로 세워서 읽어요. 아이폰 HEIC 는 먼저 JPG 로 풀어요. */
  T.heicToBlob = function (tool, file, type, quality) {
    return T.vendor(tool, 'heic-to.js', 'HeicTo').then(function (H) {
      var fn = typeof H === 'function' ? H : H.heicTo;
      return fn({ blob: file, type: type || 'image/png', quality: quality == null ? 0.92 : quality });
    }).then(null, function (e) {
      if (e && /load /.test(e.message)) throw e;
      throw new Error('HEIC 사진을 풀지 못했어요. 파일이 손상되었을 수 있어요.');
    });
  };
  function imgFromBlob(blob) {
    return new Promise(function (ok, no) {
      var url = URL.createObjectURL(blob), im = new Image();
      im.onload = function () { ok({ src: im, width: im.naturalWidth, height: im.naturalHeight, done: function () { URL.revokeObjectURL(url); } }); };
      im.onerror = function () { URL.revokeObjectURL(url); no(new Error('그림을 열 수 없어요. 이 브라우저가 지원하지 않는 형식이거나 손상된 파일이에요.')); };
      im.src = url;
    });
  }
  T.image = function (tool, file) {
    var p = T.isHeic(file) ? T.heicToBlob(tool, file, 'image/png') : Promise.resolve(file);
    return p.then(function (blob) {
      if (w.createImageBitmap) {
        return w.createImageBitmap(blob, { imageOrientation: 'from-image' }).then(function (bm) {
          return { src: bm, width: bm.width, height: bm.height, done: function () { if (bm.close) bm.close(); } };
        }, function () { return imgFromBlob(blob); });
      }
      return imgFromBlob(blob);
    });
  };
  T.canvas = function (wd, ht) {
    var c = d.createElement('canvas');
    c.width = Math.max(1, Math.round(wd)); c.height = Math.max(1, Math.round(ht));
    return c;
  };
  T.blob = function (canvas, type, quality) {
    return new Promise(function (ok, no) {
      canvas.toBlob(function (b) {
        if (b) ok(b); else no(new Error('그림을 만들지 못했어요. 그림이 너무 크면 크기를 줄여서 다시 해 보세요.'));
      }, type, quality);
    });
  };
  /* 그림 한 장을 다른 형식·크기로. o = { type, quality, maxSide } → { blob, width, height, srcWidth, srcHeight } */
  T.convert = function (tool, file, o) {
    return T.image(tool, file).then(function (im) {
      var s = o.maxSide && Math.max(im.width, im.height) > o.maxSide ? o.maxSide / Math.max(im.width, im.height) : 1;
      var c = T.canvas(im.width * s, im.height * s), ctx = c.getContext('2d');
      if (o.type === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }   /* JPG 는 투명이 없어서 흰 바탕 */
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(im.src, 0, 0, c.width, c.height);
      var r = { width: c.width, height: c.height, srcWidth: im.width, srcHeight: im.height };
      im.done();
      return T.blob(c, o.type, o.quality).then(function (b) { c.width = c.height = 1; r.blob = b; return r; });
    });
  };
  T.TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
  T.typeOf = function (f) {
    var e = T.ext(f.name);
    if (/png/i.test(f.type) || e === 'png') return 'png';
    if (/webp/i.test(f.type) || e === 'webp') return 'webp';
    return 'jpg';
  };
  /* 결과 목록 한 줄 */
  T.resultRow = function (box, name, meta, blob) {
    var row = T.h('div', { class: 'to-row' }, [
      T.h('span', { class: 'to-name', text: name, title: name }),
      T.h('span', { class: 'to-meta', html: meta }),
      blob ? T.h('button', { type: 'button', class: 'btn line sm', text: '내려받기', onclick: function () { T.save(blob, name); } }) : null
    ]);
    box.appendChild(row);
    return row;
  };

  /* 이 브라우저가 그 형식으로 저장할 수 있는지 (사파리 옛 버전은 WEBP 저장이 안 돼요) */
  T.canEncode = function (type) {
    try { return T.canvas(1, 1).toDataURL(type).indexOf('data:' + type) === 0; } catch (e) { return false; }
  };

  /* ───── 순서를 바꿀 수 있는 파일 목록 ─────
     items: [{ name, meta, … }] · 끌어서 옮기기(컴퓨터) + ↑↓ 단추(휴대폰) + ✕ 빼기 */
  T.list = function (ul, opts) {
    var api = { items: [] }, dragFrom = -1;
    function move(from, to) {
      if (to < 0 || to >= api.items.length || from === to) return;
      var it = api.items.splice(from, 1)[0];
      api.items.splice(to, 0, it);
      render();
      if (opts.change) opts.change();
    }
    function render() {
      ul.innerHTML = '';
      api.items.forEach(function (it, i) {
        var li = T.h('li', { class: 'tl-row', draggable: 'true' }, [
          T.h('span', { class: 'tl-no', text: String(i + 1) }),
          T.h('span', { class: 'tl-name', text: it.name, title: it.name }),
          T.h('span', { class: 'tl-meta', text: it.meta || '' }),
          T.h('span', { class: 'tl-ctl' }, [
            T.h('button', { type: 'button', class: 'tl-btn', 'aria-label': '위로', title: '위로', text: '↑', disabled: i === 0, onclick: function () { move(i, i - 1); } }),
            T.h('button', { type: 'button', class: 'tl-btn', 'aria-label': '아래로', title: '아래로', text: '↓', disabled: i === api.items.length - 1, onclick: function () { move(i, i + 1); } }),
            T.h('button', { type: 'button', class: 'tl-btn tl-del', 'aria-label': '빼기', title: '빼기', text: '✕', onclick: function () {
              api.items.splice(i, 1); render(); if (opts.change) opts.change();
            } })
          ])
        ]);
        li.addEventListener('dragstart', function (e) {
          dragFrom = i; li.classList.add('is-drag');
          try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); } catch (x) {}
        });
        li.addEventListener('dragend', function () { li.classList.remove('is-drag'); dragFrom = -1; });
        li.addEventListener('dragover', function (e) { if (dragFrom >= 0) { e.preventDefault(); e.stopPropagation(); } });
        li.addEventListener('drop', function (e) {
          if (dragFrom < 0) return;
          e.preventDefault(); e.stopPropagation();
          move(dragFrom, i);
        });
        ul.appendChild(li);
      });
      ul.hidden = !api.items.length;
    }
    api.add = function (list) { api.items = api.items.concat(list); render(); if (opts.change) opts.change(); };
    api.clear = function () { api.items = []; render(); if (opts.change) opts.change(); };
    api.render = render;
    render();
    return api;
  };

  /* 쪽 범위 글자("1-3, 5, 8-") → [0,1,2,4,7,8,…] (0부터 센 번호). 틀리면 오류 문구를 던져요. */
  T.pages = function (text, total) {
    var out = [], s = String(text || '').replace(/\s+/g, '').replace(/[~∼〜]/g, '-');
    if (!s) throw new Error('쪽 번호를 적어 주세요. 예: 1-3, 5');
    s.split(/[,，]/).forEach(function (part) {
      if (!part) return;
      var m = part.match(/^(\d*)-(\d*)$/), a, b;
      if (m) { a = m[1] ? +m[1] : 1; b = m[2] ? +m[2] : total; }
      else if (/^\d+$/.test(part)) { a = b = +part; }
      else throw new Error('"' + part + '" 를 알아볼 수 없어요. 예: 1-3, 5, 8-10');
      if (a < 1 || b < 1 || a > total || b > total) throw new Error('이 PDF는 1~' + total + '쪽까지 있어요. "' + part + '" 를 고쳐 주세요.');
      if (a > b) { var t = a; a = b; b = t; }
      for (var k = a; k <= b; k++) out.push(k - 1);
    });
    if (!out.length) throw new Error('쪽 번호를 적어 주세요. 예: 1-3, 5');
    return out;
  };

  /* ───── 도구 붙이기 ───── */
  T.def = function (id, fn) { T.defs[id] = fn; T.scan(); };

  T.scan = function () {
    T.live = T.live.filter(function (x) {
      if (d.documentElement.contains(x.el)) return true;
      try { if (typeof x.off === 'function') x.off(); } catch (e) {}
      return false;
    });
    $$('.tool[data-tool]').forEach(function (el) {
      if (el.ogtState) return;
      var id = el.getAttribute('data-tool');
      var fn = T.defs[id];
      if (fn) {
        el.ogtState = 'on';
        var off;
        try { off = fn(el, T); }
        catch (e) { T.msg(el, '도구를 준비하지 못했어요. 페이지를 새로고침해 주세요.', 'error'); if (w.console) console.error(e); }
        el.classList.add('is-ready');
        T.live.push({ el: el, off: off });
        return;
      }
      el.ogtState = 'wait';
      T.script(T.url(el, id + '.js')).then(function () {
        el.ogtState = null;
        if (T.defs[id]) T.scan();
      }, function () {
        T.msg(el, '도구를 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.', 'error');
      });
    });
  };

  T.scan();
})(window, document);
