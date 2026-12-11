/* 한글 PDF 만들기 도우미 (OGT.paper)

   - pdf-lib + fontkit + 나눔고딕(OFL, vendor/fonts). 쓴 글자만 골라 넣어서(서브셋) 파일이 작아요.
   - 좌표는 mm, 종이 왼쪽 위가 (0, 0) 이에요. 글자 크기만 pt.
   - fontkit 의 서브셋은 글자 모양 조각의 길이가 홀수이면 그 뒤 글자들이 깨져요(나눔고딕이 그래요).
     그래서 조각마다 4바이트 단위로 0 을 채워 넣어요(fixSubset). 이것을 지우면 PDF 글자가 군데군데 사라져요.
   - 글꼴에 없는 글자(㈜, ①, ㎡, 한자 등)는 비슷한 글자로 바꾸고, 그래도 없으면 '?' 로 적어요(safe). */
(function (w) {
  'use strict';
  var T = w.OGT;
  var MM = 72 / 25.4;
  var loading = null;

  function fetchBytes(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error('load ' + url);
      return r.arrayBuffer();
    }).then(function (b) { return new Uint8Array(b); });
  }

  /* 도구 칸(tool)에서 부르면 라이브러리와 글꼴을 한 번만 받아요 */
  T.paper = function (tool) {
    if (!loading) {
      var root = tool.getAttribute('data-root') + 'vendor/';
      loading = Promise.all([
        T.pdflib(tool),
        T.vendor(tool, 'fontkit.min.js', 'fontkit'),
        fetchBytes(root + 'fonts/NanumGothic-Regular.ttf?v=1'),
        fetchBytes(root + 'fonts/NanumGothic-Bold.ttf?v=1')
      ]).then(function (r) { return T.paperKit(r[0], r[1], r[2], r[3]); });
      loading.then(null, function () { loading = null; });
    }
    return loading;
  };

  /* 서브셋 고치기 (위 설명 참고) */
  function fixSubset(font) {
    var sub = font && font.embedder && font.embedder.subset;
    if (!sub || sub.ogFixed || typeof sub._addGlyph !== 'function') return;
    var orig = sub._addGlyph;
    sub._addGlyph = function (gid) {
      var r = orig.call(this, gid), i = this.glyf.length - 1, b = this.glyf[i];
      var pad = (4 - b.length % 4) % 4;
      if (pad) {
        var C = b.constructor;
        var nb = typeof C.alloc === 'function' ? C.alloc(b.length + pad) : new C(b.length + pad);
        nb.set(b);
        this.glyf[i] = nb;
        this.offset += pad;
      }
      return r;
    };
    sub.ogFixed = true;
  }

  /* 글꼴에 없는 글자 바꾸기 */
  var SWAP = {
    '㈜': '(주)', '㈔': '(사)', '㈕': '(유)', '㈖': '(재)', '㈗': '(합)', '㈘': '(명)',
    '㎡': 'm²', '㎥': 'm³', '㎠': 'cm²', '㎢': 'km²', '㎏': 'kg', '㎎': 'mg', '㎍': 'μg', '㎞': 'km', '㎝': 'cm', '㎜': 'mm',
    '㎖': 'mL', '㎗': 'dL', '㎘': 'kL', '㏊': 'ha', '㎾': 'kW', '㎿': 'MW', '㎸': 'kV', '㎃': 'mA', '㎈': 'cal', '㎉': 'kcal', '㏄': 'cc',
    '∼': '~', '〜': '~', '～': '~', ' ': ' ', ' ': ' ', ' ': ' ', ' ': ' ', '　': ' ', '\t': ' ',
    '‐': '-', '‑': '-', '‒': '-', '−': '-', '﹣': '-', '－': '-'
  };
  function swapFor(ch) {
    if (SWAP[ch] != null) return SWAP[ch];
    var c = ch.codePointAt(0);
    if (c >= 0x2460 && c <= 0x2473) return '(' + (c - 0x245f) + ')';          /* ①~⑳ */
    if (c >= 0x2474 && c <= 0x2487) return '(' + (c - 0x2473) + ')';          /* ⑴~⒇ */
    if (c >= 0x2488 && c <= 0x249b) return (c - 0x2487) + '.';                /* ⒈~⒛ */
    if (c >= 0x3260 && c <= 0x326d) return '(' + String.fromCharCode(0x3131 + [0, 2, 3, 6, 8, 9, 10, 12, 13, 15, 16, 17, 18, 19][c - 0x3260]) + ')'; /* ㉠~㉭ */
    if (c >= 0x326e && c <= 0x327b) return '(' + String.fromCharCode(0xac00 + [0, 2, 3, 6, 8, 9, 10, 12, 13, 15, 16, 17, 18, 19][c - 0x326e] * 588) + ')'; /* ㉮~㉻ */
    if (c >= 0xff01 && c <= 0xff5e) return String.fromCharCode(c - 0xfee0);   /* 전각 영문·숫자 */
    if (c < 0x20 || (c >= 0x7f && c < 0xa0) || (c >= 0x200b && c <= 0x200f) || c === 0xfeff || (c >= 0xfe00 && c <= 0xfe0f)) return '';
    return null;
  }

  /* 글꼴(fk = fontkit 글꼴)에 없는 글자를 바꾼 글. cache 에 글자별 결과를 모아 둬요. */
  function safeText(fk, cache, s) {
    s = String(s == null ? '' : s);
    if (s.normalize) s = s.normalize('NFC');
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.codePointAt(i), ch = String.fromCodePoint(c);
      if (c > 0xffff) i++;
      var r = cache[ch];
      if (r == null) {
        if (c === 10) r = '\n';
        else if (fk.hasGlyphForCodePoint(c) && !(c < 0x20)) r = ch;
        else {
          var sw = swapFor(ch);
          if (sw == null) r = '?';
          else {
            r = '';
            for (var j = 0; j < sw.length; j++) r += fk.hasGlyphForCodePoint(sw.charCodeAt(j)) || sw.charCodeAt(j) === 10 ? sw[j] : (sw[j] === '²' ? '2' : sw[j] === '³' ? '3' : '?');
          }
        }
        cache[ch] = r;
      }
      out += r;
    }
    return out;
  }

  T.paperKit = function (PDFLib, fontkit, regBytes, boldBytes) {
    var K = { PDFLib: PDFLib, MM: MM, fontBytes: [regBytes, boldBytes] };   /* fontBytes: 화면에서 같은 글꼴로 보여 줄 때 (FontFace) */

    K.create = function (meta) {
      meta = meta || {};
      return PDFLib.PDFDocument.create({ updateMetadata: false }).then(function (pdf) {
        pdf.registerFontkit(fontkit);
        return Promise.all([
          pdf.embedFont(regBytes, { subset: true }),
          pdf.embedFont(boldBytes, { subset: true })
        ]).then(function (f) {
          fixSubset(f[0]); fixSubset(f[1]);
          return new Doc(K, pdf, f[0], f[1], meta);
        });
      });
    };
    /* 글꼴에 없는 글자를 바꾼 글 (PDF 를 만들기 전에 화면에서 미리 맞춰 볼 때) */
    var fk0 = null, cache0 = {};
    K.safe = function (s) {
      if (!fk0) fk0 = fontkit.create(regBytes);
      return safeText(fk0, cache0, s);
    };
    /* 이미 있는 PDF(pdf-lib 문서)에 한글 글꼴을 붙여요. 문서 정보(제목·만든 날짜 등)는 그대로 둬요. */
    K.attach = function (pdf) {
      pdf.registerFontkit(fontkit);
      return Promise.all([
        pdf.embedFont(regBytes, { subset: true }),
        pdf.embedFont(boldBytes, { subset: true })
      ]).then(function (f) {
        fixSubset(f[0]); fixSubset(f[1]);
        return new Doc(K, pdf, f[0], f[1], null);
      });
    };
    return K;
  };

  /* ───── 문서 ───── */
  function Doc(K, pdf, reg, bold, meta) {
    this.K = K; this.pdf = pdf; this.fonts = [reg, bold];
    this.safeCache = {};
    var fk = reg.embedder.font;
    this.fk = fk;
    var upm = fk.unitsPerEm || 1000;
    /* 한글이 칸 가운데에 보이도록: '가' 글자 모양의 위아래 가운데를 기준으로 */
    var g = fk.glyphForCodePoint(0xAC00), bb = g && g.bbox;
    this.vmid = bb ? (bb.minY + bb.maxY) / 2 / upm : 0.36;
    this.asc = (fk.ascent || upm * 0.8) / upm;
    this.desc = (fk.descent || -upm * 0.2) / upm;
    if (!meta) return;                       /* attach: 있던 PDF 의 문서 정보는 건드리지 않아요 */
    if (meta.title) pdf.setTitle(meta.title, { showInWindowTitleBar: true });
    if (meta.author) pdf.setAuthor(meta.author);
    if (meta.subject) pdf.setSubject(meta.subject);
    pdf.setCreator('직장인 생활백서');
    pdf.setProducer('직장인 생활백서');
    pdf.setLanguage('ko-KR');
    var now = new Date();
    pdf.setCreationDate(now); pdf.setModificationDate(now);
  }
  Doc.prototype.font = function (bold) { return this.fonts[bold ? 1 : 0]; };

  /* 글꼴에 없는 글자를 바꾼 글 */
  Doc.prototype.safe = function (s) { return safeText(this.fk, this.safeCache, s); };

  /* 글자 폭 (mm) */
  Doc.prototype.width = function (s, size, bold) {
    s = this.safe(s);
    if (!s) return 0;
    return this.font(bold).widthOfTextAtSize(s, size) / MM;
  };

  /* 줄 나누기: 띄어쓰기 단위로 나누고, 한 낱말이 너무 길면 글자 단위로 나눠요. 줄바꿈(\n)도 지켜요. */
  Doc.prototype.wrap = function (s, maxW, size, bold) {
    var self = this, lines = [];
    this.safe(s).split('\n').forEach(function (para) {
      var words = para.split(/( +)/), line = '';
      words.forEach(function (wd) {
        if (!wd) return;
        var test = line + wd;
        if (self.width(test, size, bold) <= maxW || (!line && /^ +$/.test(wd))) { line = test; return; }
        if (/^ +$/.test(wd)) { lines.push(line.replace(/ +$/, '')); line = ''; return; }
        if (line) { lines.push(line.replace(/ +$/, '')); line = ''; }
        if (self.width(wd, size, bold) <= maxW) { line = wd; return; }
        /* 긴 낱말은 글자 단위로 */
        Array.from(wd).forEach(function (ch) {
          if (line && self.width(line + ch, size, bold) > maxW) { lines.push(line); line = ''; }
          line += ch;
        });
      });
      lines.push(line.replace(/ +$/, ''));
    });
    return lines;
  };

  Doc.prototype.page = function (size) {
    size = size || [210, 297];
    var p = this.pdf.addPage([size[0] * MM, size[1] * MM]);
    return new Page(this, p, size[0], size[1]);
  };
  Doc.prototype.save = function () { return this.pdf.save({ useObjectStreams: false }); };

  /* 그림 넣기: JPG·PNG 바이트 → pdf-lib 그림 */
  Doc.prototype.embedImage = function (bytes, type) {
    return /png/i.test(type) ? this.pdf.embedPng(bytes) : this.pdf.embedJpg(bytes);
  };

  /* ───── 쪽 ───── */
  function Page(doc, p, wd, ht) { this.doc = doc; this.p = p; this.w = wd; this.h = ht; }

  function color(PDFLib, c) {
    if (!c) return undefined;
    if (typeof c !== 'string') return c;
    var m = c.replace('#', '');
    if (m.length === 3) m = m[0] + m[0] + m[1] + m[1] + m[2] + m[2];
    var n = parseInt(m, 16);
    return PDFLib.rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
  }
  Page.prototype.c = function (c) { return color(this.doc.K.PDFLib, c); };

  /* 글 한 줄. y = 글자 바닥선(mm). o = { size, bold, color, align: left|center|right } (center 면 x 가 가운데, right 면 x 가 오른쪽 끝) */
  Page.prototype.text = function (s, x, y, o) {
    o = o || {};
    var size = o.size || 10, d = this.doc;
    s = d.safe(s).replace(/\n/g, ' ');
    if (!s) return 0;
    var n = Array.from(s).length, sp = o.spacing || 0;      /* 자간(pt): PDF 글자 간격(Tc)으로 넣어서 복사·검색해도 글이 그대로예요 */
    var wd = d.width(s, size, o.bold) + (sp ? sp / MM * (n - 1) : 0);
    if (o.align === 'center') x -= wd / 2;
    else if (o.align === 'right') x -= wd;
    var L = d.K.PDFLib;
    if (sp) this.p.pushOperators(L.setCharacterSpacing(sp));
    this.p.drawText(s, { x: x * MM, y: (this.h - y) * MM, size: size, font: d.font(o.bold), color: this.c(o.color || '#111111') });
    if (sp) this.p.pushOperators(L.setCharacterSpacing(0));
    return wd;
  };
  /* 칸 가운데 높이에 맞춘 글자 바닥선 */
  Page.prototype.midBase = function (top, h, size) { return top + h / 2 + this.doc.vmid * size / MM; };

  Page.prototype.rect = function (x, y, wd, ht, o) {
    o = o || {};
    var opt = { x: x * MM, y: (this.h - y - ht) * MM, width: wd * MM, height: ht * MM };
    if (o.fill) opt.color = this.c(o.fill);
    if (o.stroke) { opt.borderColor = this.c(o.stroke); opt.borderWidth = (o.lw || 0.25) * MM; }
    if (o.opacity != null) opt.opacity = o.opacity;
    if (!o.fill && !o.stroke) return;
    this.p.drawRectangle(opt);
  };
  Page.prototype.line = function (x1, y1, x2, y2, o) {
    o = o || {};
    var opt = { start: { x: x1 * MM, y: (this.h - y1) * MM }, end: { x: x2 * MM, y: (this.h - y2) * MM }, thickness: (o.lw || 0.25) * MM, color: this.c(o.color || '#111111') };
    if (o.dash) opt.dashArray = o.dash.map(function (v) { return v * MM; });
    this.p.drawLine(opt);
  };
  Page.prototype.image = function (img, x, y, wd, ht, o) {
    o = o || {};
    var opt = { x: x * MM, y: (this.h - y - ht) * MM, width: wd * MM, height: ht * MM };
    if (o.opacity != null) opt.opacity = o.opacity;
    this.p.drawImage(img, opt);
  };

  /* 칸 하나: 바탕·테두리 + 글. 글이 넘치면 작게 줄이고(최소 minSize), 그래도 넘치면 여러 줄로, 그래도 넘치면 … 로 줄여요.
     o = { size, minSize, bold, align, valign: middle|top, pad, fill, stroke, lw, color, lines(최대 줄 수), lead(줄 간격 배수) } */
  Page.prototype.cell = function (x, y, wd, ht, s, o) {
    o = o || {};
    if (o.fill || o.stroke) this.rect(x, y, wd, ht, o);
    var d = this.doc, pad = o.pad == null ? 1.6 : o.pad;
    s = d.safe(s);
    if (!s) return;
    var size = o.size || 9.5, min = o.minSize || Math.min(size, 7), avail = wd - pad * 2, lead = o.lead || 1.3;
    var one = s.indexOf('\n') < 0;
    while (one && size > min && d.width(s, size, o.bold) > avail) size = Math.max(min, size - 0.25);
    var lines = [s];
    if (!one || d.width(s, size, o.bold) > avail) {
      var maxLines = o.lines || Math.max(1, Math.floor((ht - 1) / (size * lead / MM)));
      lines = d.wrap(s, avail, size, o.bold);
      if (lines.length > maxLines) {
        lines = lines.slice(0, maxLines);
        var last = lines[maxLines - 1];
        while (last && d.width(last + '…', size, o.bold) > avail) last = Array.from(last).slice(0, -1).join('');
        lines[maxLines - 1] = last + '…';
      }
    }
    var lh = size * lead / MM, total = lh * lines.length;
    var top = o.valign === 'top' ? y + pad * 0.6 : y + (ht - total) / 2;
    var self = this;
    lines.forEach(function (ln, i) {
      var base = self.midBase(top + lh * i, lh, size);
      var tx = o.align === 'center' ? x + wd / 2 : o.align === 'right' ? x + wd - pad : x + pad;
      self.text(ln, tx, base, { size: size, bold: o.bold, color: o.color, align: o.align, spacing: o.spacing });
    });
  };

  /* 표 그리기: cols = [{ w, align, label }], rows = [[글, 글…]] → 위쪽 y 부터 줄 높이 rh 로.
     o = { head: true(머리줄), headFill, headColor, color, size, stroke, lw, fills: [i → 색] }. 끝난 y 를 돌려줘요. */
  Page.prototype.table = function (x, y, cols, rows, o) {
    o = o || {};
    var self = this, rh = o.rh || 7, size = o.size || 9;
    var cy = y;
    function row(cells, isHead, fill, bold) {
      var cx = x;
      cols.forEach(function (c, i) {
        self.cell(cx, cy, c.w, rh, cells[i], {
          size: size, align: isHead ? 'center' : (c.align || 'left'), bold: bold || isHead,
          fill: isHead ? (o.headFill || '#f2f2ef') : fill, stroke: o.stroke || '#555555', lw: o.lw || 0.2, minSize: o.minSize,
          color: isHead ? o.headColor : o.color
        });
        cx += c.w;
      });
      cy += rh;
    }
    if (o.head !== false) row(cols.map(function (c) { return c.label; }), true);
    rows.forEach(function (r, i) {
      if (Array.isArray(r)) r = { cells: r };      /* 배열의 r.fill 은 Array.prototype.fill 이라서 꼭 감싸요 */
      row(r.cells, false, r.fill || (o.fills && o.fills[i]), r.bold);
    });
    return cy;
  };

  T.paperMM = MM;
})(window);
