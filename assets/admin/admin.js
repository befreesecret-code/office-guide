/* ─────────────────────────────────────────────
   직장인 생활백서 — 관리자 화면
   깃허브 API로 저장소의 파일을 읽고, 저장하면 커밋 1개로 올려요.
   깃허브 페이지가 1분 안팎으로 사이트를 다시 만들어 반영해요.
   ───────────────────────────────────────────── */
(function () {
  'use strict';

  var CFG = window.ADMIN_CONFIG;
  var TOKEN_KEY = 'officeGuide.admin.token';
  var API = 'https://api.github.com';
  var ID_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;
  var RESERVED = ['admin', 'assets', 'search', 'pages', 'about', 'privacy', 'contact', '404', 'sitemap',
    'robots', 'ads', 'feed', 'tag', 'tags', 'page', 'category', 'categories', 'posts', 'uploads', 'search.json'];
  var DEFAULT_SETTINGS = {
    title: '', subtitle: '', description: '', intro_title: '', intro_text: '', footer_text: '',
    contact_email: '', noindex: true, google_site_verification: '', naver_site_verification: '',
    ga_id: '', adsense_client: '', adsense_auto_ads: true
  };

  var app = document.getElementById('app');

  /* ═════════ 작은 도구들 ═════════ */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function bytesToB64(bytes) {
    var bin = '';
    for (var i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  function b64ToUtf8(b64) {
    var bin = atob(String(b64).replace(/\s/g, ''));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  function repo(p) { return '/repos/' + CFG.owner + '/' + CFG.repo + (p || ''); }
  function siteLink(path) { return CFG.baseurl + path; }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  /* ═════════ 글꼴·움직임 도우미 ═════════
     원칙(사이트와 같아요): 글자는 움직이거나 흐려지지 않아요.
     새 내용은 "막" 아래에서 그려 두고, 글꼴까지 준비된 다음에 막을 걷어서 보여 줘요.
     그래서 글자가 기본 글꼴로 잠깐 보였다가 바뀌며 흔들리는 일이 없어요. */
  var OG = window.OG || (window.OG = { sys: false, css: 0, ready: true, then: function (fn) { fn(); } });
  var root = document.documentElement;
  var cover = document.getElementById('cover');
  var EASE = 'cubic-bezier(.22, 1, .36, 1)';
  var mqStill = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  function still() { return !!(mqStill && mqStill.matches); }       /* "움직임 줄이기"를 켰는지 */
  function drop(el) { if (el && el.parentNode) el.parentNode.removeChild(el); }
  function noop() {}
  function jump(y) { if (OG.jump) OG.jump(y); else window.scrollTo(0, y); }
  var keys = new WeakMap(), keyN = 0;
  function keyOf(o) { if (!keys.has(o)) keys.set(o, 'k' + (++keyN)); return keys.get(o); }

  /* ── 글꼴 ──
     본문 글꼴(프리텐다드)은 글자 묶음 92조각으로 나뉘어 있고, 처음 보는 글자가 나올 때마다 브라우저가 조각을 새로 받아요.
     받는 동안 그 글자는 다른 글꼴로 보였다가 바뀌어요. 그래서 관리자 화면은 시작할 때 조각을 전부 받고,
     다 받은 다음에 화면을 보여 줘요. (한 번 받으면 브라우저에 저장돼서 다음부터는 바로 떠요)
     → 화면이 보이는 동안에는 본문 글꼴이 늦게 도착해서 글자가 바뀌는 일이 아예 없어요.
     제때 다 못 받으면 기기 글꼴로 보여 주고, 다 받은 뒤 다른 화면으로 넘어갈 때 덮개 아래에서 한 번에 바꿔요. */
  var warming = new Set();                           /* 받는 중인 본문 글꼴 조각 */
  var sansJob = null, sansDone = false;
  function loadSans() {
    if (sansJob) return sansJob;
    var f = document.fonts, c = navigator.connection, jobs = [];
    if (!OG.css || !f || !f.forEach) { sansDone = true; return (sansJob = Promise.resolve(true)); }   /* 웹 글꼴을 안 쓰는 화면: 기다릴 것이 없어요 */
    if (c && c.saveData) return (sansJob = Promise.resolve(false));                                   /* 데이터 아끼기를 켠 분: 기기 글꼴로 */
    try {
      f.forEach(function (face) {
        if (!/pretendard/i.test(face.family) || face.status === 'loaded') return;
        warming.add(face);
        jobs.push(face.load().then(function () { warming.delete(face); }, function (e) { warming.delete(face); throw e; }));
      });
    } catch (e) { return (sansJob = Promise.resolve(false)); }
    sansJob = Promise.all(jobs).then(function () { sansDone = true; return true; }, function () { return false; });
    return sansJob;
  }
  /* 본문 글꼴 조각을 다 받았나요? (길어도 limit 밀리초만 기다려요) */
  function sansBy(limit) {
    if (sansDone) return Promise.resolve(true);
    return Promise.race([loadSans(), sleep(limit).then(function () { return sansDone; })]);
  }
  /* 글꼴 목록이 도착하면 바로 받기 시작해요 (그동안 깃허브에서 글·메뉴도 같이 읽어 와요).
     페이지를 다 읽은 뒤(load)에 시작해요: 그 전에 시작하면 글꼴 서버가 느릴 때 브라우저 탭의 "불러오는 중" 표시가 계속 돌아요. */
  OG.then(function () {
    if (document.readyState === 'complete') loadSans();
    else window.addEventListener('load', function () { loadSans(); });
  });
  /* el 안에 있는 글자들 (겹치는 글자는 한 번만) */
  function lettersOf(el) {
    var s = el.textContent || '';
    $$('input, textarea', el).forEach(function (i) { s += (i.value || '') + (i.getAttribute('placeholder') || ''); });
    return Array.from(new Set(s + 'ㄴ')).join('');     /* 'ㄴ' 은 admin.css 가 그려 넣는 글자예요 (.tree-name::before) */
  }
  /* el 안의 글자에 필요한 글꼴 조각을 아직 받는 중인가요? */
  function pending(el) {
    var f = document.fonts;
    if (!f || !f.forEach || !OG.css || (OG.sys && !el.classList.contains('wf'))) return false;
    void el.offsetHeight;                              /* 자리를 잡아 봐야 브라우저가 이 글자에 필요한 조각을 받기 시작해요 */
    if (f.status !== 'loading') return false;
    var asked = false, ahead = false;
    f.forEach(function (face) {
      if (face.status !== 'loading') return;
      if (warming.has(face)) ahead = true; else asked = true;
    });
    if (asked) return true;                            /* 화면에 필요해서 받기 시작한 조각이 아직 오는 중 */
    if (!ahead) return false;
    /* 미리 받아 두는 조각만 남았어요. 그중에 이 글자에 필요한 것이 있을 때만 기다려요. */
    try { return !f.check('16px "Pretendard Variable"', lettersOf(el)); } catch (e) { return false; }
  }
  /* el 안의 글자에 필요한 글꼴이 모두 준비될 때까지 기다려요 (길어도 limit 밀리초). 준비됐으면 true, 시간이 다 됐으면 false. */
  function settled(limit, el) {
    el = el || app;
    if (!pending(el)) return Promise.resolve(true);
    var f = document.fonts;
    return new Promise(function (done) {
      var over = false;
      var t = setTimeout(function () { end(false); }, limit);
      function end(v) { if (over) return; over = true; clearTimeout(t); done(v); }
      (function wait() {
        var ps = [];
        f.forEach(function (face) { if (face.status === 'loading') ps.push(face.loaded.then(noop, noop)); });
        (ps.length ? Promise.race(ps) : sleep(30)).then(function () {   /* 조각이 하나 도착할 때마다 다시 확인 */
          if (over) return;
          if (pending(el)) wait(); else end(true);
        });
      })();
    });
  }
  /* 안 보이는 자리에 먼저 그려 보기 (그러면 브라우저가 그 글자에 필요한 글꼴을 받아요) */
  function stage(html) {
    var t = document.createElement('template'), st = document.createElement('div');
    t.innerHTML = html;                                /* template 안에서는 그림을 내려받지 않아요 */
    $$('img, picture, video, audio, iframe, script, style, link', t.content).forEach(drop);
    /* 진짜 화면의 것과 헷갈리지 않게 이름표를 떼요 (특히 name 이 같으면 "하나만 고르기" 단추가 풀려요) */
    $$('[id], [name], [for]', t.content).forEach(function (e) { e.removeAttribute('id'); e.removeAttribute('name'); e.removeAttribute('for'); });
    st.className = 'og-stage wf';
    st.setAttribute('aria-hidden', 'true');
    st.appendChild(t.content);
    document.body.appendChild(st);
    return st;
  }
  /* html 에 쓰인 글자의 글꼴이 준비되면 fn 을 불러요. 이미 준비돼 있으면 그 자리에서 바로 불러요. */
  function withFonts(html, fn, limit) {
    if (!document.fonts || !OG.css || OG.sys) { fn(); return; }
    var st = stage(html);
    if (!pending(st)) { drop(st); fn(); return; }
    settled(limit || 600, st).then(function () { drop(st); fn(); });
  }
  /* 나중에 나올 글자의 글꼴을 미리 받아 두는, 화면에 안 보이는 글 (serif=true 면 제목 글꼴) */
  function warm(text, serif) { return '<span class="warm' + (serif ? ' serif' : '') + '" aria-hidden="true">' + esc(text) + '</span>'; }

  /* ── 막 ── (admin.css 의 .view::after, .veil::after)
     화면이 바뀔 때: 막을 덮고 → 안쪽을 바꾸고 → 글꼴이 준비되면 막을 걷어요. */
  var VEIL_IN = 110;                                 /* admin.css 의 .v-on 시간과 같아요 */
  /* 막(pseudo='::after')이나 덮개가 다 덮일 때까지 기다려요.
     정해진 시간만큼이 아니라, 브라우저가 "다 덮었어요" 할 때까지 기다려요.
     (컴퓨터가 바쁘면 덮는 움직임이 늦게 시작해서, 시간만 믿으면 덜 덮인 채로 안쪽이 바뀌는 게 비쳐 보여요) */
  function opaque(el, pseudo) {
    if (still()) return Promise.resolve();
    var list = null, now = 0;
    try {
      now = +getComputedStyle(el, pseudo || null).opacity;       /* (이렇게 물어보면 덮는 움직임이 지금 시작돼요) */
      list = el.getAnimations(pseudo ? { subtree: true } : {}).filter(function (a) {
        var ef = a.effect;
        return ef && ef.target === el && (ef.pseudoElement || null) === (pseudo || null) && a.playState !== 'finished' && a.playState !== 'idle';
      });
    } catch (e) { list = null; }
    if (list && !list.length && now >= 0.99) return Promise.resolve();   /* 이미 다 덮여 있어요 */
    if (!list || !list.length) return sleep(VEIL_IN + 60);               /* 움직임을 알려 주지 않는 브라우저: 넉넉한 시간으로 */
    return Promise.race([
      Promise.all(list.map(function (a) { return a.finished.then(noop, noop); })),
      sleep(600)                                                 /* 화면이 가려져 있어 움직임이 멈춘 때를 대비 */
    ]);
  }
  function veilIn(el) {
    if (!el) return Promise.resolve();
    el.classList.remove('v-cut');
    el.classList.add('v-on');
    return opaque(el, '::after');
  }
  function veilOut(el) { if (el) el.classList.remove('v-on', 'v-cut'); }
  /* 그 자리에서 내용만 바뀔 때: 막을 한 번에 덮었다가 부드럽게 걷어요 */
  function flash(el) {
    if (!el || still() || el.classList.contains('v-on')) return;
    el.classList.add('v-on', 'v-cut');
    void el.offsetWidth;
    el.classList.remove('v-on', 'v-cut');
  }

  /* ── 덮개 ── 화면 전체를 가려요. 불러오는 동안(spin=true)에는 가운데 동그라미가 돌아요. */
  function coverOn(spin) {
    if (!cover) return Promise.resolve();
    if (spin) cover.classList.add('busy'); else cover.classList.remove('busy');
    cover.classList.remove('off');
    return opaque(cover);
  }
  function coverOff() { if (cover) { cover.classList.add('off'); cover.classList.remove('busy'); } }
  function covered() { return !!cover && !cover.classList.contains('off'); }
  /* 다 그린 화면을 보여 주기: 글꼴이 준비되면 덮개를 걷어요.
     글꼴이 너무 늦으면 기기 글꼴로 보여 줘요 (보는 도중에 글자가 바뀌지 않게). */
  var showSeq = 0;
  var FONT_BY = 3000;                                /* 화면을 연 지 3초까지는 글꼴을 기다려 줘요 (그동안 덮개에 동그라미가 돌아요) */
  function showApp() {
    var my = ++showSeq;
    OG.then(function () {
      var now = window.performance && performance.now ? performance.now() : FONT_BY;
      var limit = Math.max(1200, FONT_BY - now);
      Promise.all([settled(limit, app), OG.sys ? true : sansBy(limit)]).then(function (r) {
        if (my !== showSeq) return;
        if (!(r[0] && r[1]) && !OG.sys) { OG.sys = true; root.classList.add('sys'); }
        moveNav(true);
        coverOff();
      });
    });
  }
  /* 기기 글꼴로 보고 있었다면: 웹 글꼴이 그사이 다 준비됐는지 확인해요 (됐으면 다음 화면부터 웹 글꼴로 바꿔요) */
  function fontsArrived() {
    if (!OG.sys || !OG.css || !document.fonts || !sansDone) return false;
    var st = stage(app.innerHTML), ok = !pending(st);
    drop(st);
    return ok;
  }

  /* 목록 순서가 바뀌면 줄이 새 자리로 미끄러져 가요 (data-flip 이름표로 같은 줄을 찾아요).
     transform 이 아니라 top 으로 옮겨요: 글자가 한 픽셀씩 또렷하게 움직이고, 흐려지지 않아요.
     묶음 안의 줄은 묶음 기준 위치만 따져서, 묶음이 통째로 움직일 때 두 번 움직이지 않게 해요. */
  function flip(container, draw) {
    function group(el) { var a = el.parentElement && el.parentElement.closest('[data-flip]'); return a && container.contains(a) ? a : null; }
    function pos(el) { var g = group(el), t = el.getBoundingClientRect().top; return g ? t - g.getBoundingClientRect().top : t; }
    var before = new Map();
    if (container && !still() && Element.prototype.animate) $$('[data-flip]', container).forEach(function (el) { before.set(el.getAttribute('data-flip'), pos(el)); });
    draw();
    if (!before.size) return;
    $$('[data-flip]', container).forEach(function (el) {
      var k = el.getAttribute('data-flip');
      if (before.has(k)) {
        var dy = Math.round(before.get(k) - pos(el));
        if (Math.abs(dy) > 1) el.animate([{ top: dy + 'px' }, { top: '0px' }], { duration: 420, easing: EASE });
      } else if (el.classList.contains('tree-row')) {
        el.classList.add('fresh');                   /* 새로 생긴 줄: 바탕색이 잠깐 물들었다 돌아와요 */
      }
    });
  }

  function AppError(message, status, raw) { this.message = message; this.status = status; this.raw = raw; }
  AppError.prototype = Object.create(Error.prototype);

  function explain(status, msg) {
    msg = msg || '';
    if (status === 401) return '로그인 열쇠(토큰)가 맞지 않거나 기한이 지났어요. 다시 로그인해 주세요.';
    if (status === 403 && /rate limit/i.test(msg)) return '잠깐 사이에 너무 많이 요청했어요. 몇 분 뒤 다시 시도해 주세요.';
    if (status === 403) return '토큰에 권한이 부족해요. 토큰을 만들 때 Contents 권한을 "Read and write"로 골랐는지 확인해 주세요.';
    if (status === 404) return '저장소를 찾을 수 없어요. 토큰을 만들 때 office-guide 저장소를 골랐는지 확인해 주세요.';
    if (status === 409 || status === 422) return '다른 곳에서 동시에 수정되어 저장이 겹쳤어요. 잠시 뒤 다시 저장해 주세요.';
    return '문제가 생겼어요 (' + status + ') ' + msg;
  }

  /* ═════════ 깃허브 API ═════════ */
  var gh = {
    token: function () { try { return localStorage.getItem(TOKEN_KEY); } catch (e) { return null; } },
    req: async function (method, path, body) {
      var res;
      var headers = {
        'Authorization': 'Bearer ' + gh.token(),
        'Accept': 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28'
      };
      if (body) headers['Content-Type'] = 'application/json';
      try {
        res = await fetch(API + path, { method: method, headers: headers, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
      } catch (e) {
        throw new AppError('인터넷 연결을 확인해 주세요.', 0);
      }
      if (!res.ok) {
        var data = {};
        try { data = await res.json(); } catch (e) { /* 내용 없음 */ }
        throw new AppError(explain(res.status, data.message), res.status, data.message);
      }
      if (res.status === 204) return null;
      return res.json();
    }
  };

  /* 파일 내용 캐시: 같은 sha는 내용이 절대 바뀌지 않아서 저장해 두고 다시 써요 */
  var blobCache = new Map();
  async function readBlob(sha) {
    if (!sha) return null;
    if (blobCache.has(sha)) return blobCache.get(sha);
    var text = null;
    try { text = localStorage.getItem('og.blob.' + sha); } catch (e) { /* 무시 */ }
    if (text == null) {
      var r = await gh.req('GET', repo('/git/blobs/' + sha));
      text = b64ToUtf8(r.content);
      try { localStorage.setItem('og.blob.' + sha, text); } catch (e) { /* 저장 공간 부족은 무시 */ }
    }
    blobCache.set(sha, text);
    return text;
  }
  function pruneBlobCache() {
    try {
      var keep = new Set(Array.from(state.files.values()));
      for (var i = localStorage.length - 1; i >= 0; i--) {
        var k = localStorage.key(i);
        if (k && k.indexOf('og.blob.') === 0 && !keep.has(k.slice(8))) localStorage.removeItem(k);
      }
    } catch (e) { /* 무시 */ }
  }
  async function pool(items, n, fn) {
    var out = new Array(items.length), i = 0;
    var workers = [];
    for (var w = 0; w < Math.min(n, items.length); w++) {
      workers.push((async function () { while (i < items.length) { var k = i++; out[k] = await fn(items[k], k); } })());
    }
    await Promise.all(workers);
    return out;
  }

  /* ═════════ 사이트 데이터 ═════════ */
  var state = { head: null, files: new Map(), menu: [], settings: {}, posts: [], pages: [], dirty: false, ready: false };

  async function loadTree() {
    var ref = await gh.req('GET', repo('/git/ref/heads/' + CFG.branch));
    var commit = await gh.req('GET', repo('/git/commits/' + ref.object.sha));
    var tree = await gh.req('GET', repo('/git/trees/' + commit.tree.sha + '?recursive=1'));
    state.head = ref.object.sha;
    state.files = new Map(tree.tree.filter(function (t) { return t.type === 'blob'; }).map(function (t) { return [t.path, t.sha]; }));
  }

  async function loadAll() {
    await loadTree();
    var menuText = await readBlob(state.files.get('_data/menu.json'));
    state.menu = normalizeMenu(menuText ? JSON.parse(menuText) : []);
    var setText = await readBlob(state.files.get('_data/settings.json'));
    state.settings = Object.assign({}, DEFAULT_SETTINGS, setText ? JSON.parse(setText) : {});
    var paths = Array.from(state.files.keys());
    var postPaths = paths.filter(function (p) { return /^_posts\/[^/]+\.(md|markdown)$/.test(p); });
    var pagePaths = paths.filter(function (p) { return /^pages\/[^/]+\.md$/.test(p); });
    state.posts = await pool(postPaths, 6, async function (p) { return makeDoc(p, await readBlob(state.files.get(p))); });
    state.pages = await pool(pagePaths, 6, async function (p) { return makeDoc(p, await readBlob(state.files.get(p))); });
    sortPosts();
    pruneBlobCache();
  }

  function normalizeMenu(menu) {
    return (Array.isArray(menu) ? menu : []).map(function (m) {
      return {
        id: String(m.id || ''), name: String(m.name || ''), desc: String(m.desc || ''), visible: m.visible !== false,
        categories: (Array.isArray(m.categories) ? m.categories : []).map(function (c) {
          return { id: String(c.id || ''), name: String(c.name || ''), desc: String(c.desc || ''), visible: c.visible !== false };
        })
      };
    });
  }

  /* ── 글 파일 머리말(front matter) 읽고 쓰기 ── */
  function parseValue(v) {
    v = v.trim();
    if (v === '') return '';
    if (v === 'true') return true;
    if (v === 'false') return false;
    if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
    if (v.charAt(0) === '"') { try { return JSON.parse(v); } catch (e) { return v.slice(1, -1); } }
    if (v.charAt(0) === "'") return v.slice(1, -1).replace(/''/g, "'");
    if (v.charAt(0) === '[') {
      try { return JSON.parse(v); } catch (e) {
        return v.slice(1, -1).split(',').map(function (s) { return s.trim().replace(/^["']|["']$/g, ''); }).filter(Boolean);
      }
    }
    return v;
  }
  function makeDoc(path, text) {
    text = text || '';
    var m = text.match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*\r?\n?([\s\S]*)$/);
    var fm = {}, body = text;
    if (m) {
      m[1].split(/\r?\n/).forEach(function (line) {
        var mm = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
        if (mm) fm[mm[1]] = parseValue(mm[2]);
      });
      body = m[2].replace(/^\r?\n/, '');
    }
    return { path: path, sha: state.files.get(path), fm: fm, body: body };
  }
  var FM_ORDER = ['title', 'description', 'categories', 'date', 'last_modified_at', 'thumb_text', 'image',
    'featured', 'published', 'permalink', 'footer', 'order', 'show_contact'];
  function yamlValue(v) {
    if (typeof v === 'boolean' || typeof v === 'number') return String(v);
    if (Array.isArray(v)) return JSON.stringify(v);
    v = String(v);
    if (/^\d{4}-\d{2}-\d{2}( \d{2}:\d{2}(:\d{2})?( [+-]\d{4})?)?$/.test(v)) return v;
    return JSON.stringify(v);
  }
  function serializeDoc(fm, body) {
    var keys = FM_ORDER.filter(function (k) { return k in fm; })
      .concat(Object.keys(fm).filter(function (k) { return FM_ORDER.indexOf(k) === -1; }));
    var lines = keys.filter(function (k) { return fm[k] !== undefined && fm[k] !== null; })
      .map(function (k) { return k + ': ' + yamlValue(fm[k]); });
    return '---\n' + lines.join('\n') + '\n---\n\n' + String(body || '').replace(/\s+$/, '') + '\n';
  }

  /* ── 글 도우미 ── */
  function postCats(p) {
    var c = p.fm.categories;
    if (typeof c === 'string') c = c.split(/\s+/).filter(Boolean);
    return Array.isArray(c) ? c.map(String) : [];
  }
  function postSlug(path) {
    return path.replace(/^_posts\//, '').replace(/\.(md|markdown)$/, '').replace(/^\d{4}-\d{2}-\d{2}-/, '');
  }
  function postUrl(p) {
    var c = postCats(p);
    return siteLink('/' + c.concat([postSlug(p.path)]).join('/') + '/');
  }
  function isPublished(p) { return p.fm.published !== false; }
  function parseDate(v) {
    if (!v) return null;
    var m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?(?:\s*([+-]\d{2}):?(\d{2}))?/);
    if (!m) return null;
    if (m[7]) return new Date(m[1] + '-' + m[2] + '-' + m[3] + 'T' + (m[4] || '00') + ':' + (m[5] || '00') + ':' + (m[6] || '00') + m[7] + ':' + m[8]);
    return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
  }
  function postDate(p) { return parseDate(p.fm.date) || parseDate(p.path.replace(/^_posts\//, '').slice(0, 10)) || new Date(0); }
  function sortPosts() { state.posts.sort(function (a, b) { return postDate(b) - postDate(a); }); }
  function fmtDate(d) { return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate()); }
  function toJekyllDate(d) {
    var off = -d.getTimezoneOffset(), a = Math.abs(off);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' +
      pad(d.getMinutes()) + ':00 ' + (off >= 0 ? '+' : '-') + pad(Math.floor(a / 60)) + pad(a % 60);
  }
  function toLocalInput(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function ago(d) {
    var s = (Date.now() - d.getTime()) / 1000;
    if (s < 60) return '방금 전';
    if (s < 3600) return Math.floor(s / 60) + '분 전';
    if (s < 86400) return Math.floor(s / 3600) + '시간 전';
    if (s < 86400 * 7) return Math.floor(s / 86400) + '일 전';
    return fmtDate(d);
  }
  function findMain(id) { return state.menu.find(function (m) { return m.id === id; }); }
  function locLabel(p) {
    var c = postCats(p), m = findMain(c[0]);
    if (!m) return null;
    var cat = m.categories.find(function (x) { return x.id === c[1]; });
    return cat ? m.name + ' › ' + cat.name : null;
  }
  function countPosts(mainId, catId) {
    return state.posts.filter(function (p) {
      var c = postCats(p);
      return c[0] === mainId && (catId == null || c[1] === catId);
    }).length;
  }
  function locationOptions(selected) {
    return state.menu.map(function (m) {
      var opts = m.categories.length ? m.categories.map(function (c) {
        var v = m.id + '/' + c.id;
        return '<option value="' + esc(v) + '"' + (v === selected ? ' selected' : '') + '>' + esc(m.name) + ' › ' + esc(c.name) + (c.visible ? '' : ' (숨김)') + '</option>';
      }).join('') : '<option disabled>카테고리가 없어요</option>';
      return '<optgroup label="' + esc(m.name) + (m.visible ? '' : ' (숨김)') + '">' + opts + '</optgroup>';
    }).join('');
  }
  function normPermalink(v) {
    var s = String(v || '').trim().replace(/^\/+|\/+$/g, '');
    return s ? '/' + s + '/' : '/';
  }

  /* ═════════ 저장 (커밋 1개) ═════════ */
  async function commitChanges(message, changes) {
    for (var attempt = 0; attempt < 3; attempt++) {
      var ref = await gh.req('GET', repo('/git/ref/heads/' + CFG.branch));
      var head = ref.object.sha;
      var headCommit = await gh.req('GET', repo('/git/commits/' + head));
      var headTree = await gh.req('GET', repo('/git/trees/' + headCommit.tree.sha + '?recursive=1'));
      var existing = new Set(headTree.tree.filter(function (t) { return t.type === 'blob'; }).map(function (t) { return t.path; }));
      var tree = [];
      for (var i = 0; i < changes.length; i++) {
        var ch = changes[i];
        if (ch.remove) {
          if (existing.has(ch.path)) tree.push({ path: ch.path, mode: '100644', type: 'blob', sha: null });
        } else if (ch.base64 != null) {
          var blob = await gh.req('POST', repo('/git/blobs'), { content: ch.base64, encoding: 'base64' });
          tree.push({ path: ch.path, mode: '100644', type: 'blob', sha: blob.sha });
        } else {
          tree.push({ path: ch.path, mode: '100644', type: 'blob', content: ch.content });
        }
      }
      if (!tree.length) return null;
      var newTree = await gh.req('POST', repo('/git/trees'), { base_tree: headCommit.tree.sha, tree: tree });
      var commit = await gh.req('POST', repo('/git/commits'), { message: message, tree: newTree.sha, parents: [head] });
      try {
        await gh.req('PATCH', repo('/git/refs/heads/' + CFG.branch), { sha: commit.sha, force: false });
      } catch (e) {
        if ((e.status === 422 || e.status === 409) && attempt < 2) { await sleep(800); continue; }
        throw e;
      }
      await loadTree();
      changes.forEach(function (c) {
        if (c.content != null && state.files.has(c.path)) blobCache.set(state.files.get(c.path), c.content);
      });
      watchDeploy(commit.sha);
      return commit;
    }
  }

  /* ── 사이트 반영 상태 지켜보기 ── */
  var deployTimer = null, deployKick = null, deploySeq = 0;
  function setDeploy(kind, text, extra) {
    if (!$('#deploy')) return;
    var my = ++deploySeq;
    withFonts('<span>' + text + '</span>' + (extra || ''), function () {
      var el = $('#deploy');
      if (!el || my !== deploySeq) return;
      if (!el.hidden && el.getAttribute('data-kind') === kind && $('.deploy-text', el)) {
        /* 같은 상태에서 글자(초)만 바뀔 때는 글자만 바꿔요. 통째로 다시 그리면 도는 동그라미가 5초마다 툭 끊겨요. */
        $('.deploy-text', el).innerHTML = text;
        return;
      }
      el.hidden = false;
      el.setAttribute('data-kind', kind);
      el.className = 'deploy' + (kind === 'ok' ? ' ok' : kind === 'err' ? ' err' : '');
      el.innerHTML = (kind === 'wait' ? '<div class="spinner sm"></div>' : '') + '<span class="deploy-text">' + text + '</span>' + (extra || '') +
        '<button class="x" type="button" aria-label="닫기" data-close-deploy>×</button>';
      $('[data-close-deploy]', el).onclick = function () { deploySeq++; clearInterval(deployTimer); clearTimeout(deployKick); el.hidden = true; };
    });
  }
  function watchDeploy(sha) {
    var started = Date.now();
    clearInterval(deployTimer);
    clearTimeout(deployKick);
    setDeploy('wait', '저장 완료! 사이트에 반영하는 중이에요…');
    async function tick() {
      var secs = Math.round((Date.now() - started) / 1000);
      var b = null;
      try {
        b = await gh.req('GET', repo('/pages/builds/latest'));
      } catch (e) {
        if (e.status === 403 || e.status === 404) {
          clearInterval(deployTimer);
          setDeploy('ok', '저장 완료! 1~2분 뒤 사이트에서 새로고침하면 보여요.', ' <a href="' + esc(siteLink('/')) + '" target="_blank">사이트 보기</a>');
          return;
        }
      }
      if (b && b.commit === sha && b.status === 'built') {
        clearInterval(deployTimer);
        setDeploy('ok', '사이트 반영 완료! 새로고침하면 보여요.', ' <a href="' + esc(siteLink('/')) + '" target="_blank">사이트 보기</a>');
        return;
      }
      if (b && b.commit === sha && b.status === 'errored') {
        clearInterval(deployTimer);
        setDeploy('err', '사이트를 만드는 중에 문제가 생겼어요. 저장한 내용을 확인하거나 Claude에게 알려 주세요.');
        return;
      }
      if (secs > 300) {
        clearInterval(deployTimer);
        setDeploy('ok', '반영이 조금 늦어지고 있어요. 잠시 뒤 사이트에서 새로고침해 보세요.');
        return;
      }
      setDeploy('wait', '저장 완료! 사이트에 반영하는 중이에요… (' + secs + '초)');
    }
    deployTimer = setInterval(tick, 5000);
    deployKick = setTimeout(tick, 1500);
  }

  var toastSeq = 0, toastTimer = null;
  function toast(msg, isErr) {
    if (!$('#toast')) { alert(msg); return; }
    var my = ++toastSeq;
    withFonts(esc(msg), function () {
      var el = $('#toast');
      if (!el || my !== toastSeq) return;
      el.textContent = msg;
      el.className = 'toast' + (isErr ? ' err' : '');
      el.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { el.hidden = true; }, isErr ? 6000 : 2600);
    });
  }
  /* 일하는 동안 버튼을 잠그고 도는 동그라미를 보여 줘요. 버튼 크기는 그대로 둬요 (옆에 있는 것들이 밀리지 않게). */
  async function busy(btn, label, fn) {
    var old, oldWidth, oldLabel;
    if (btn) {
      old = btn.innerHTML; oldWidth = btn.style.width; oldLabel = btn.getAttribute('aria-label');
      btn.style.width = btn.getBoundingClientRect().width + 'px';
      btn.disabled = true;
      btn.setAttribute('aria-label', label);
      btn.innerHTML = '<span class="spinner sm"></span> ' + esc(label);
      if (btn.scrollWidth > btn.clientWidth) btn.innerHTML = '<span class="spinner sm"></span>';   /* 글자까지 넣기엔 좁으면 동그라미만 */
    }
    try { return await fn(); }
    catch (e) { toast(e.message || String(e), true); console.error(e); }
    finally {
      if (btn) {
        btn.disabled = false; btn.innerHTML = old; btn.style.width = oldWidth;
        if (oldLabel == null) btn.removeAttribute('aria-label'); else btn.setAttribute('aria-label', oldLabel);
      }
    }
  }
  function setDirty(v) {
    state.dirty = !!v;
    var d = $('#dirty-dot');
    if (d) d.hidden = !state.dirty;
  }
  window.addEventListener('beforeunload', function (e) {
    if (state.flushDraft) state.flushDraft();
    if (state.dirty) { e.preventDefault(); e.returnValue = ''; }
  });

  /* ═════════ 로그인 ═════════ */
  var loggingIn = false;
  function viewLogin(errMsg) {
    var tokenUrl = 'https://github.com/settings/personal-access-tokens/new';
    state.ready = false;
    loggingIn = false;
    app.innerHTML =
      '<main class="login"><div class="login-card">' +
      '<p class="kicker">ADMIN</p>' +
      '<h1 class="serif">' + esc(CFG.siteTitle) + '<br>관리자 화면</h1>' +
      '<p class="muted">글과 메뉴를 바꾸면 깃허브에 바로 저장돼요. 처음 한 번만 깃허브 <b>토큰</b>(열쇠)을 넣어 주세요.</p>' +
      (errMsg ? '<p class="alert alert-error">' + esc(errMsg) + '</p>' : '') +
      '<form id="login-form">' +
      '<label class="field"><span class="label">깃허브 토큰</span>' +
      '<input class="input" type="password" id="token" placeholder="github_pat_ 로 시작하는 긴 글자" autocomplete="off" required></label>' +
      '<button class="btn btn-primary btn-block" type="submit">로그인</button></form>' +
      '<details class="howto"' + (errMsg ? '' : ' open') + '><summary>토큰은 어떻게 만드나요?</summary><ol>' +
      '<li><a href="' + tokenUrl + '" target="_blank" rel="noopener">토큰 만들기 화면 열기 ↗</a></li>' +
      '<li><b>Token name</b>: <code>office-guide-admin</code></li>' +
      '<li><b>Expiration</b>: 가장 긴 기간 (끝나면 같은 방법으로 다시 만들어요)</li>' +
      '<li><b>Repository access</b>: <b>Only select repositories</b> → <code>' + esc(CFG.repo) + '</code></li>' +
      '<li><b>Permissions</b>: <b>Contents</b> → <b>Read and write</b>, <b>Pages</b> → <b>Read-only</b></li>' +
      '<li>맨 아래 초록 버튼 <b>Generate token</b> → 나온 글자를 복사해서 위 칸에 붙여 넣기</li>' +
      '</ol></details>' +
      '<p class="fine">토큰은 이 컴퓨터의 브라우저에만 저장돼요. 여러 사람이 쓰는 컴퓨터라면 다 쓴 뒤 꼭 로그아웃하세요.</p>' +
      '</div></main>';
    $('#login-form').onsubmit = async function (e) {
      e.preventDefault();
      var t = $('#token').value.trim();
      if (!t || loggingIn) return;
      loggingIn = true;
      try { localStorage.setItem(TOKEN_KEY, t); } catch (err) { /* 무시 */ }
      /* 확인하는 동안은 덮개(도는 동그라미)로 가려요. 맞으면 그대로 관리자 화면이 열리고, 틀리면 안내와 함께 다시 보여요. */
      await coverOn(true);
      try {
        await gh.req('GET', repo(''));
      } catch (err) {
        try { localStorage.removeItem(TOKEN_KEY); } catch (err2) { /* 무시 */ }
        viewLogin(err.message);
        return;
      }
      loggingIn = false;
      boot();
    };
    showApp();
  }

  /* ═════════ 전체 틀 + 화면 이동 ═════════ */
  var NAV = [
    ['/', '대시보드'], ['/posts', '글 관리'], ['/posts/new', '새 글 쓰기'], ['sep'],
    ['/menus', '메뉴·카테고리'], ['/pages', '고정 페이지'], ['sep'],
    ['/settings', '사이트 설정'], ['/seo', '검색·광고 설정'], ['/history', '변경 기록']
  ];
  function renderShell() {
    app.innerHTML =
      '<div class="shell">' +
      '<aside class="nav">' +
      '<a class="nav-brand" href="#/"><span class="nav-title">' + esc(state.settings.title || CFG.siteTitle) + '</span><span class="nav-sub">ADMIN</span></a>' +
      '<nav class="nav-links" aria-label="관리자 메뉴"><span class="nav-ind" id="nav-ind" aria-hidden="true"></span>' + NAV.map(function (n) {
        /* data-t: 좁은 화면에서 메뉴 너비를 미리 잡아 두는 데 써요 (고른 메뉴가 굵어져도 옆 메뉴가 밀리지 않게, admin.css) */
        return n[0] === 'sep' ? '<div class="nav-sep"></div>' : '<a href="#' + n[0] + '" data-nav="' + n[0] + '" data-t="' + esc(n[1]) + '">' + n[1] + '</a>';
      }).join('') + '</nav>' +
      '<div class="nav-foot"><a href="' + esc(siteLink('/')) + '" target="_blank">내 사이트 보기 ↗</a>' +
      '<button class="btn-link" type="button" id="logout">로그아웃</button></div>' +
      '</aside>' +
      '<main class="view" id="view"></main></div>' +
      '<div class="deploy" id="deploy" role="status" hidden></div><div class="toast" id="toast" role="status" hidden></div>';
    navAt = '';
    /* 글꼴이 늦게 들어오거나 화면 크기가 바뀌면 선택 표시도 따라가요 */
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(function () { moveNav(true); });
      $$('.nav-links, .nav-links a').forEach(function (e) { ro.observe(e); });
    }
    $('#logout').onclick = async function () {
      if (state.dirty && !confirm('저장하지 않은 내용이 있어요. 그래도 로그아웃할까요?')) return;
      setDirty(false);
      try { localStorage.removeItem(TOKEN_KEY); } catch (e) { /* 무시 */ }
      state.ready = false;
      await coverOn(false);
      location.hash = '';
      viewLogin();
    };
  }

  /* 고른 메뉴 표시(검은 막대)를 지금 고른 메뉴 자리로 옮겨요.
     막대의 진짜 자리(left·top·크기)는 한 번에 바꾸고, 예전 자리에서 미끄러져 오는 것처럼 보이게만 해요.
     막대에는 글자가 없어서 이렇게 움직여도 글자가 흐려지지 않아요. instant=true 면 움직임 없이 바로 옮겨요. */
  var navAnim = null, navAt = '';
  function moveNav(instant) {
    var ind = $('#nav-ind'), a = $('.nav-links a.on');
    if (!ind) return;
    if (!a) {
      if (navAnim) navAnim.cancel();
      ind.style.width = ind.style.height = '0px';
      navAt = '';
      return;
    }
    var box = ind.parentNode, r = a.getBoundingClientRect(), pr = box.getBoundingClientRect();
    var x = r.left - pr.left - box.clientLeft + box.scrollLeft, y = r.top - pr.top - box.clientTop + box.scrollTop;
    var row = getComputedStyle(box).display === 'flex';       /* 휴대폰: 메뉴가 가로 한 줄이라, 막대를 글자 아래 밑줄로 */
    var to = row ? [x, y + r.height - 2, r.width, 2] : [0, y, 2, r.height];
    var at = (row ? 'r' : 'c') + to.map(function (n) { return n.toFixed(2); }).join(',');
    if (at === navAt) return;
    /* 지금 화면에 보이는 막대 자리 (움직이는 중이면 그 중간 자리) */
    var from = navAt && navAt.charAt(0) === at.charAt(0) && !instant && !still() && ind.animate ? ind.getBoundingClientRect() : null;
    if (navAnim) navAnim.cancel();
    ind.style.left = to[0] + 'px'; ind.style.top = to[1] + 'px'; ind.style.width = to[2] + 'px'; ind.style.height = to[3] + 'px';
    navAt = at;
    if (row && OG.show) OG.show(box, a, !!from);
    if (!from) return;
    var now = ind.getBoundingClientRect();
    if (!(now.width > 0 && now.height > 0 && from.width > 0 && from.height > 0)) return;
    var an = ind.animate([
      { transform: 'translate(' + (from.left - now.left) + 'px,' + (from.top - now.top) + 'px) scale(' + (from.width / now.width) + ',' + (from.height / now.height) + ')' },
      { transform: 'translate(0px,0px) scale(1,1)' }
    ], { duration: 360, easing: EASE });
    navAnim = an;
    an.onfinish = an.oncancel = function () { if (navAnim === an) navAnim = null; };
  }
  window.addEventListener('resize', debounce(function () { moveNav(true); }, 120));

  var ROUTES = {
    '/': viewDashboard,
    '/posts': viewPosts,
    '/posts/new': function (v, q) { return viewEditor(v, 'post', null, q); },
    '/posts/edit': function (v, q) { return viewEditor(v, 'post', q.get('path'), q); },
    '/menus': viewMenus,
    '/pages': viewPages,
    '/pages/new': function (v, q) { return viewEditor(v, 'page', null, q); },
    '/pages/edit': function (v, q) { return viewEditor(v, 'page', q.get('path'), q); },
    '/settings': viewSettings,
    '/seo': viewSeo,
    '/history': viewHistory
  };
  var currentHash = null, skipNextHash = false;
  var routeSeq = 0;
  /* 왼쪽 메뉴에서 지금 화면에 해당하는 것을 골라 표시해요 (예: /posts/edit → "글 관리") */
  function markNav(path) {
    var keys = NAV.filter(function (n) { return n[0] !== 'sep'; }).map(function (n) { return n[0]; });
    var active = keys.indexOf(path) !== -1 ? path : keys.filter(function (k) { return k !== '/' && path.indexOf(k + '/') === 0; }).sort(function (a, b) { return b.length - a.length; })[0];
    $$('[data-nav]').forEach(function (a) {
      var on = a.getAttribute('data-nav') === active;
      a.classList.toggle('on', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }
  /* 화면 바꾸기: 막을 덮고 → 새 화면을 그리고 → 글꼴이 준비되면 막을 걷어요.
     메뉴의 선택 표시는 누른 즉시 움직이고, 새 화면은 누른 지 0.15초쯤 뒤부터 보여요. */
  async function route() {
    if (!state.ready) return;
    if (skipNextHash) { skipNextHash = false; return; }
    var hash = location.hash.replace(/^#/, '') || '/';
    if (state.dirty && ('#' + hash) !== currentHash) {
      if (!confirm('저장하지 않은 내용이 있어요. 이 화면을 떠날까요?')) {
        skipNextHash = true;
        location.hash = currentHash;
        return;
      }
    }
    setDirty(false);
    currentHash = '#' + hash;
    var parts = hash.split('?');
    var path = parts[0], q = new URLSearchParams(parts[1] || '');
    var view = $('#view');
    var mySeq = ++routeSeq;
    var first = covered();                      /* 덮개 아래에서 그리는 첫 화면 (막이 필요 없어요) */
    markNav(path);
    moveNav(first);
    window.onkeydown = null;
    state.flushDraft = null;
    view.onclick = view.oninput = view.onchange = null;

    /* 기기 글꼴로 보고 있었는데 웹 글꼴이 다 도착했으면, 이번에 화면 전체를 가리고 한 번에 바꿔요 */
    var upgrade = !first && fontsArrived();
    if (upgrade) await coverOn(false);
    else if (!first) await veilIn(view);
    if (mySeq !== routeSeq) return;             /* 기다리는 사이에 다른 화면으로 또 옮겼어요 */
    if (upgrade) { OG.sys = false; root.classList.remove('sys'); }
    jump(0);
    draw(view, path, q, mySeq);
    if (first || upgrade) { veilOut(view); showApp(); return; }
    await settled(700, view);
    if (mySeq !== routeSeq) return;
    veilOut(view);
  }
  function draw(view, path, q, mySeq) {
    function fail(e) {
      console.error(e);
      if (routeSeq === mySeq) view.innerHTML = '<p class="alert alert-error">' + esc(e.message || String(e)) + '</p>';
    }
    var fn = ROUTES[path];
    if (!fn) { view.innerHTML = '<div class="empty-box">없는 화면이에요. <a href="#/">대시보드로</a></div>'; return; }
    try {
      var p = fn(view, q);                      /* 화면을 바로 그려요. 깃허브에 더 물어봐야 하는 부분은 답이 오면 채워져요. */
      if (p && p.then) p.then(null, fail);
    } catch (e) { fail(e); }
  }
  function go(hash) { setDirty(false); location.hash = hash; }
  /* 화면을 바꾸다가 생각지 못한 문제가 생겨도 화면이 가려진 채로 멈추지 않게 */
  function routeSafe() {
    return route().then(null, function (e) {
      console.error(e);
      veilOut($('#view'));
      if (covered()) showApp();
    });
  }

  async function boot() {
    if (!gh.token()) { viewLogin(); return; }
    coverOn(true);
    try {
      await loadAll();
    } catch (e) {
      if (e.status === 401 || e.status === 404) { try { localStorage.removeItem(TOKEN_KEY); } catch (e2) { /* 무시 */ } viewLogin(e.message); return; }
      app.innerHTML = '<div class="boot"><p class="alert alert-error">' + esc(e.message || String(e)) + '</p><button class="btn" type="button" onclick="location.reload()">다시 시도</button></div>';
      showApp();
      return;
    }
    state.ready = true;
    renderShell();
    currentHash = null;
    routeSafe();
  }
  window.addEventListener('hashchange', routeSafe);

  function pageHead(title, desc, actions, showDirty) {
    return '<div class="page-head"><div><h1>' + esc(title) +
      (showDirty ? '<span class="dirty-dot" id="dirty-dot" hidden>● 저장 안 됨</span>' : '') + '</h1>' +
      (desc ? '<p>' + desc + '</p>' : '') + '</div>' + (actions ? '<div class="actions">' + actions + '</div>' : '') + '</div>';
  }

  /* ═════════ 대시보드 ═════════ */
  async function viewDashboard(view) {
    var s = state.settings;
    var pub = state.posts.filter(isPublished).length;
    var priv = state.posts.length - pub;
    var catCount = state.menu.reduce(function (n, m) { return n + m.categories.length; }, 0);
    function hasPage(slug) { return state.pages.some(function (p) { return normPermalink(p.fm.permalink) === '/' + slug + '/'; }); }
    var checks = [
      [pub >= 20, '쓸모 있는 공개 글 20개 이상 (지금 ' + pub + '개)', '애드센스는 글 수 기준을 공개하지 않아요. 보통 알찬 글이 충분히 쌓인 뒤 신청하길 권해요.', '#/posts/new', '글쓰기'],
      [hasPage('about'), '소개 페이지', '사이트가 어떤 곳인지 알려 주는 페이지', '#/pages', '보기'],
      [hasPage('privacy'), '개인정보처리방침 페이지', '광고 쿠키 안내가 들어 있어야 해요 (이미 넣어 두었어요).', '#/pages', '보기'],
      [hasPage('contact') && !!s.contact_email, '문의 페이지 + 문의 이메일', '사이트 설정에서 문의 이메일을 입력해 주세요.', '#/settings', '설정'],
      [!s.noindex, '검색엔진에 사이트 보이기', '지금은 테스트 중이라 꺼 두었어요. 정식 배포 때 켜요.', '#/seo', '설정'],
      [CFG.baseurl === '', '나만의 도메인 연결', '정식 배포 단계에서 Claude와 함께 해요.', null, ''],
      [!!s.google_site_verification, '구글 서치 콘솔 등록', '구글 검색에 사이트를 알리는 단계', '#/seo', '설정'],
      [!!s.naver_site_verification, '네이버 서치어드바이저 등록', '네이버 검색에 사이트를 알리는 단계', '#/seo', '설정'],
      [!!s.adsense_client, '애드센스 코드 연결', '애드센스에 가입하면 받는 게시자 ID를 넣어요.', '#/seo', '설정']
    ];
    var done = checks.filter(function (c) { return c[0]; }).length;
    view.innerHTML = pageHead('대시보드', '사이트를 한눈에 보고, 자주 쓰는 일을 바로 시작해요.',
      '<a class="btn" href="' + esc(siteLink('/')) + '" target="_blank">사이트 보기 ↗</a><a class="btn btn-primary" href="#/posts/new">＋ 새 글 쓰기</a>') +
      '<div class="stats">' +
      stat(pub, '공개 글') + stat(priv, '비공개 글') + stat(state.menu.length, '메인 메뉴') + stat(catCount, '카테고리') +
      '</div>' +
      '<div class="dash"><div>' +
      '<div class="card"><p class="card-title">애드센스 준비 체크리스트 · ' + done + '/' + checks.length + '</p><ul class="checklist">' +
      checks.map(function (c) {
        return '<li><span class="mark' + (c[0] ? ' done' : '') + '">' + (c[0] ? '✓' : '') + '</span><div>' + esc(c[1]) + '<small>' + esc(c[2]) + '</small></div>' +
          (c[3] && !c[0] ? '<a href="' + c[3] + '">' + c[4] + ' →</a>' : '<span></span>') + '</li>';
      }).join('') + '</ul></div>' +
      '</div><div>' +
      '<div class="card"><p class="card-title">사이트 반영 상태</p><div class="deploy-line veil" id="dash-deploy"><span class="spinner sm late" role="status" aria-label="확인하는 중"></span></div></div>' +
      '<div class="card"><p class="card-title">최근 글</p>' +
      (state.posts.length ? '<ul class="mini-list">' + state.posts.slice(0, 6).map(function (p) {
        return '<li><a href="#/posts/edit?path=' + encodeURIComponent(p.path) + '">' + esc(p.fm.title || postSlug(p.path)) + '</a><span>' + (isPublished(p) ? '' : '비공개 · ') + fmtDate(postDate(p)) + '</span></li>';
      }).join('') + '</ul>' : '<p class="muted">아직 글이 없어요.</p>') + '</div>' +
      '<div class="card"><p class="card-title">바로 가기</p><div class="quick">' +
      '<a class="btn btn-sm" href="#/menus">메뉴·카테고리</a><a class="btn btn-sm" href="#/pages">고정 페이지</a>' +
      '<a class="btn btn-sm" href="#/settings">사이트 설정</a><a class="btn btn-sm" href="#/seo">검색·광고</a></div></div>' +
      '</div></div>';
    function stat(n, label) { return '<div class="stat"><div class="stat-num">' + n + '</div><div class="stat-label">' + label + '</div></div>'; }
    /* 반영 상태는 깃허브에 물어본 답이 오면 그 줄에 부드럽게 나타나요 */
    var mySeq = routeSeq, line;
    try {
      var b = await gh.req('GET', repo('/pages/builds/latest'));
      var when = b.updated_at || b.created_at;
      var map = { built: '✓ 최신 내용이 사이트에 반영되어 있어요', building: '사이트를 만드는 중이에요…', queued: '곧 사이트를 만들기 시작해요…', errored: '마지막 반영에 실패했어요' };
      line = (b.status === 'building' || b.status === 'queued' ? '<span class="spinner sm"></span> ' : '') +
        esc(map[b.status] || b.status) + (when ? ' <span class="muted">· ' + ago(new Date(when)) + '</span>' : '');
    } catch (e) {
      line = '<span class="muted">반영 상태를 볼 수 없어요. (토큰에 Pages 읽기 권한을 주면 보여요)</span>';
    }
    if (mySeq !== routeSeq) return;
    withFonts(line, function () {
      var el = $('#dash-deploy');
      if (mySeq !== routeSeq || !el) return;
      el.innerHTML = line;
      flash(el);
    });
  }

  /* ═════════ 글 관리 ═════════ */
  var postFilter = { loc: '', status: '', q: '' };
  function viewPosts(view) {
    var selected = new Set();
    function filtered() {
      var q = postFilter.q.trim().toLowerCase();
      return state.posts.filter(function (p) {
        var c = postCats(p);
        if (postFilter.loc) {
          var parts = postFilter.loc.split('/');
          if (c[0] !== parts[0]) return false;
          if (parts[1] && c[1] !== parts[1]) return false;
        }
        if (postFilter.status === 'pub' && !isPublished(p)) return false;
        if (postFilter.status === 'priv' && isPublished(p)) return false;
        if (q && (String(p.fm.title || '') + ' ' + String(p.fm.description || '') + ' ' + p.body).toLowerCase().indexOf(q) === -1) return false;
        return true;
      });
    }
    function locFilterOptions() {
      return '<option value="">전체 메뉴</option>' + state.menu.map(function (m) {
        return '<option value="' + esc(m.id) + '"' + (postFilter.loc === m.id ? ' selected' : '') + '>' + esc(m.name) + ' (전체)</option>' +
          m.categories.map(function (c) {
            var v = m.id + '/' + c.id;
            return '<option value="' + esc(v) + '"' + (postFilter.loc === v ? ' selected' : '') + '>　' + esc(m.name) + ' › ' + esc(c.name) + '</option>';
          }).join('');
      }).join('');
    }
    /* 화면 전체 그리기 (처음 열 때, 글을 옮기거나 지운 뒤) */
    function render() {
      view.innerHTML = pageHead('글 관리', '전체 ' + state.posts.length + '개 · 글을 고치거나, 지우거나, 다른 카테고리로 옮길 수 있어요.',
        '<a class="btn btn-primary" href="#/posts/new">＋ 새 글 쓰기</a>') +
        /* 거르기 줄과 "고른 글" 줄은 같은 자리에 겹쳐 있어요. 글을 고르면 그 자리에서 서로 바뀌어서 아래 목록이 밀리지 않아요. */
        '<div class="tools" id="tools">' +
        '<div class="toolbar">' +
        '<select class="select" id="f-loc" aria-label="메뉴로 거르기">' + locFilterOptions() + '</select>' +
        '<select class="select" id="f-status" aria-label="공개 여부로 거르기"><option value="">공개·비공개 모두</option><option value="pub"' + (postFilter.status === 'pub' ? ' selected' : '') + '>공개만</option><option value="priv"' + (postFilter.status === 'priv' ? ' selected' : '') + '>비공개만</option></select>' +
        '<input class="input" id="f-q" placeholder="제목·내용 검색" aria-label="제목·내용 검색" value="' + esc(postFilter.q) + '">' +
        '</div>' +
        '<div class="bulk" id="bulk"><b id="bulk-n"></b>' +
        '<select class="select" id="bulk-loc" aria-label="옮길 곳"><option value="">옮길 곳 고르기</option>' + locationOptions('') + '</select>' +
        '<button class="btn btn-sm" type="button" data-act="bulk-move">카테고리 옮기기</button>' +
        '<button class="btn btn-sm btn-danger" type="button" data-act="bulk-delete">지우기</button>' +
        '<button class="btn btn-sm bulk-clear" type="button" data-act="bulk-clear">선택 풀기</button></div>' +
        '</div>' +
        '<div id="post-list"></div>';
      $('#f-loc').onchange = function () { postFilter.loc = this.value; selected.clear(); renderList(); };
      $('#f-status').onchange = function () { postFilter.status = this.value; selected.clear(); renderList(); };
      $('#f-q').oninput = debounce(function () { var f = $('#f-q'); if (!f) return; postFilter.q = f.value; selected.clear(); renderList(); }, 250);
      renderList();
    }
    /* 목록만 다시 그리기 (거르기·검색을 바꿀 때: 거르기 줄은 그대로라 치던 글자와 고른 칸이 유지돼요) */
    function renderList() {
      var list = filtered(), box = $('#post-list');
      if (!box) return;
      /* 칸 너비는 admin.css 의 .table-posts 가 정해요 (거르거나 검색해서 줄이 바뀌어도 칸이 좌우로 움직이지 않게) */
      box.innerHTML = list.length ? '<table class="table table-posts"><thead><tr><th class="c-check"><input type="checkbox" id="check-all" aria-label="모두 선택"></th><th>제목</th><th class="hide-m c-loc">위치</th><th class="c-state">상태</th><th class="hide-m c-date">날짜</th><th class="c-act"></th></tr></thead><tbody>' +
          list.map(function (p) {
            var loc = locLabel(p);
            return '<tr><td><input type="checkbox" data-sel="' + esc(p.path) + '" aria-label="' + esc(p.fm.title || postSlug(p.path)) + ' 선택"' + (selected.has(p.path) ? ' checked' : '') + '></td>' +
              '<td class="t-title"><a href="#/posts/edit?path=' + encodeURIComponent(p.path) + '">' + esc(p.fm.title || '(제목 없음)') + '</a><small>' + esc(postSlug(p.path)) + '</small></td>' +
              '<td class="hide-m">' + (loc ? esc(loc) : '<span class="badge badge-warn">메뉴에 없음</span>') + '</td>' +
              '<td>' + (isPublished(p) ? '<span class="badge badge-ok">공개</span>' : '<span class="badge">비공개</span>') + (p.fm.featured ? ' <span class="badge badge-dark">추천</span>' : '') + '</td>' +
              '<td class="hide-m">' + fmtDate(postDate(p)) + '</td>' +
              '<td class="t-actions">' + (isPublished(p) && loc ? '<a class="btn btn-sm" href="' + esc(postUrl(p)) + '" target="_blank">보기</a>' : '') +
              '<a class="btn btn-sm" href="#/posts/edit?path=' + encodeURIComponent(p.path) + '">수정</a></td></tr>';
          }).join('') + '</tbody></table>'
          : '<div class="empty-box">' + (state.posts.length ? '조건에 맞는 글이 없어요.' : '아직 글이 없어요. <a href="#/posts/new">첫 글을 써 보세요 →</a>') + '</div>';
      var all = $('#check-all');
      if (all) all.onchange = function () { list.forEach(function (p) { if (all.checked) selected.add(p.path); else selected.delete(p.path); }); $$('[data-sel]').forEach(function (c) { c.checked = all.checked; }); updateBulk(); };
      updateBulk();
    }
    function updateBulk() {
      var tools = $('#tools');
      if (!tools) return;
      tools.classList.toggle('sel', selected.size > 0);
      if (selected.size) $('#bulk-n').textContent = selected.size + '개 선택됨';
    }
    view.onchange = function (e) {
      var p = e.target.getAttribute && e.target.getAttribute('data-sel');
      if (p) { if (e.target.checked) selected.add(p); else selected.delete(p); updateBulk(); }
    };
    view.onclick = async function (e) {
      var btn = e.target.closest('[data-act]');
      if (!btn) return;
      if (btn.getAttribute('data-act') === 'bulk-clear') {
        selected.clear();
        $$('[data-sel], #check-all').forEach(function (c) { c.checked = false; });
        updateBulk();
        return;
      }
      var docs = state.posts.filter(function (p) { return selected.has(p.path); });
      if (!docs.length) return;
      if (btn.getAttribute('data-act') === 'bulk-move') {
        var loc = $('#bulk-loc').value;
        if (!loc) { toast('옮길 곳을 먼저 골라 주세요.', true); return; }
        var label = $('#bulk-loc').selectedOptions[0].textContent;
        if (!confirm('글 ' + docs.length + '개를 "' + label + '"(으)로 옮길까요?\n옮기면 글 주소도 바뀌어요.')) return;
        await busy(btn, '옮기는 중', async function () {
          var cats = loc.split('/');
          var changes = docs.map(function (d) {
            var fm = Object.assign({}, d.fm, { categories: cats });
            return { path: d.path, content: serializeDoc(fm, d.body), doc: d, fm: fm };
          });
          await commitChanges('글 ' + docs.length + '개 카테고리 이동 → ' + label, changes);
          changes.forEach(function (c) { c.doc.fm = c.fm; c.doc.sha = state.files.get(c.doc.path); });
          selected.clear();
          toast('글을 옮겼어요.');
          if (view.isConnected && $('#post-list')) render();
        });
      } else if (btn.getAttribute('data-act') === 'bulk-delete') {
        if (!confirm('글 ' + docs.length + '개를 지울까요?\n지운 글은 되살리기 어려워요. 숨기기만 하려면 글을 "비공개"로 바꾸세요.')) return;
        await busy(btn, '지우는 중', async function () {
          await commitChanges('글 ' + docs.length + '개 삭제', docs.map(function (d) { return { path: d.path, remove: true }; }));
          state.posts = state.posts.filter(function (p) { return !selected.has(p.path); });
          selected.clear();
          toast('글을 지웠어요.');
          if (view.isConnected && $('#post-list')) render();
        });
      }
    };
    render();
  }

  function debounce(fn, ms) { var t; return function () { var a = arguments, self = this; clearTimeout(t); t = setTimeout(function () { fn.apply(self, a); }, ms); }; }

  /* ═════════ 글쓰기·고치기 (글 + 고정 페이지 같이 씀) ═════════ */
  async function viewEditor(view, kind, path, q) {
    var isPost = kind === 'post';
    var list = isPost ? state.posts : state.pages;
    var doc = path ? list.find(function (d) { return d.path === path; }) : null;
    if (path && !doc) { view.innerHTML = '<div class="empty-box">글을 찾을 수 없어요. <a href="#/' + (isPost ? 'posts' : 'pages') + '">목록으로</a></div>'; return; }
    var isNew = !doc;
    var now = new Date();
    var firstLoc = '';
    state.menu.some(function (m) { if (m.categories.length) { firstLoc = m.id + '/' + m.categories[0].id; return true; } return false; });
    var startLoc = q && q.get('main') ? q.get('main') + '/' + (q.get('cat') || ((findMain(q.get('main')) || { categories: [{}] }).categories[0] || {}).id || '') : firstLoc;

    var fm = doc ? clone(doc.fm) : (isPost
      ? { title: '', description: '', categories: startLoc.split('/'), date: toJekyllDate(now), thumb_text: '', image: '', featured: false, published: true }
      : { title: '', description: '', permalink: '', footer: true, order: state.pages.length + 1 });
    var body = doc ? doc.body : '';
    var slug = doc ? (isPost ? postSlug(doc.path) : normPermalink(doc.fm.permalink).replace(/\//g, '')) : '';
    if (isNew && isPost) slug = 'post-' + now.getFullYear() + pad(now.getMonth() + 1) + pad(now.getDate()) + '-' + pad(now.getHours()) + pad(now.getMinutes());
    var pendingImages = new Map(); // '/assets/uploads/..' -> { base64, url }
    var draftKey = 'og.draft.' + kind + '.' + (path || 'new');
    var tab = 'write';
    var seq = routeSeq, saving = false;         /* seq: 이 화면이 아직 떠 있는지 확인하는 번호 */

    var locNow = postCats({ fm: fm }).join('/');
    view.innerHTML = pageHead(isNew ? (isPost ? '새 글 쓰기' : '새 고정 페이지') : (isPost ? '글 고치기' : '고정 페이지 고치기'),
      isPost ? '쓰기 칸에 글을 쓰고, 위치와 요약 설명을 정한 뒤 <b>저장하기</b>를 눌러요.' : '소개·개인정보처리방침·문의처럼 메뉴와 상관없는 페이지예요.',
      '<a class="btn" href="#/' + (isPost ? 'posts' : 'pages') + '">목록으로</a>', true) +
      '<div id="draft-slot"></div>' +
      '<div class="editor"><div>' +
      '<input class="title-input" id="e-title" placeholder="제목을 입력하세요" value="' + esc(fm.title || '') + '">' +
      '<div class="tabs"><button type="button" data-tab="write" class="on" aria-pressed="true">쓰기</button><button type="button" data-tab="preview" aria-pressed="false">미리보기</button></div>' +
      '<div id="write-pane" class="veil">' +
      '<div class="md-tools">' +
      '<button type="button" data-md="h2" title="큰 소제목">소제목</button><button type="button" data-md="h3" title="작은 소제목">작은 제목</button><span class="sep"></span>' +
      '<button type="button" data-md="bold" title="굵게"><b>굵게</b></button><button type="button" data-md="ul">• 목록</button><button type="button" data-md="ol">1. 목록</button>' +
      '<button type="button" data-md="quote">❝ 강조 상자</button><button type="button" data-md="table">표</button><button type="button" data-md="tbox" title="제목이 붙은 표 상자">표 상자</button><button type="button" data-md="je" title="회계 분개표 (계정·차변·대변·적요)">분개표</button><span class="sep"></span>' +
      '<button type="button" data-md="link">링크</button><button type="button" data-md="image">사진 넣기</button><button type="button" data-md="hr">구분선</button>' +
      '</div>' +
      '<textarea class="body-input" id="e-body" spellcheck="false" placeholder="여기에 글을 써요.\n\n## 소제목은 이렇게\n\n**굵은 글씨**는 별 두 개로 감싸요.\n\n- 목록은 빼기(-)로 시작해요">' + esc(body) + '</textarea>' +
      '</div><div class="preview veil" id="preview-pane" hidden></div>' +
      '</div>' +
      '<div class="side-panel">' +
      '<div class="card save-card">' +
      (isPost ? '<div class="field"><span class="label">공개 설정</span><div class="radio-row">' +
        '<label class="check"><input type="radio" name="pub" value="1"' + (fm.published !== false ? ' checked' : '') + '> 공개</label>' +
        '<label class="check"><input type="radio" name="pub" value="0"' + (fm.published === false ? ' checked' : '') + '> 비공개 (임시저장)</label></div></div>' : '') +
      '<button class="btn btn-primary" type="button" id="e-save">저장하기</button>' +
      '<div class="save-meta"><span>Ctrl + S 로도 저장돼요</span>' +
      '<a id="e-view" target="_blank" rel="noopener" hidden>사이트에서 보기 ↗</a>' +
      '</div></div>' +
      (isPost ?
        '<div class="card">' +
        '<label class="field"><span class="label">위치 (메뉴 › 카테고리)</span><select class="select" id="e-loc">' + locationOptions(locNow) + '</select>' +
        (locNow && !locLabel({ fm: fm }) ? '<span class="help" style="color:#b26a00">지금 위치(' + esc(locNow) + ')가 메뉴에 없어요. 다시 골라 주세요.</span>' : '') + '</label>' +
        '<label class="field"><span class="label">요약 설명 <span class="count" id="c-desc"></span></span><textarea class="textarea" id="e-desc" rows="3" placeholder="목록과 검색 결과에 보이는 한두 문장">' + esc(fm.description || '') + '</textarea><span class="help">80~160자를 권해요. 구글 검색 결과에 보여요.</span></label>' +
        '<label class="field"><span class="label">대표 그림 글자</span><input class="input" id="e-thumb" maxlength="14" placeholder="예: VLOOKUP" value="' + esc(fm.thumb_text || '') + '"><span class="help">대표 사진이 없을 때 목록 그림 칸에 보이는 짧은 낱말</span></label>' +
        '<div class="field"><span class="label">대표 사진</span><div class="cover-box">' +
        '<img class="cover-preview" id="cover-img" alt=""' + (fm.image ? '' : ' hidden') + '>' +
        '<div class="cover-btns"><button class="btn btn-sm" type="button" id="cover-pick">사진 올리기</button><button class="btn btn-sm" type="button" id="cover-clear"' + (fm.image ? '' : ' hidden') + '>지우기</button></div>' +
        '<span class="help">목록과 SNS 공유에 보여요. 없어도 괜찮아요.</span></div></div>' +
        '<label class="field"><span class="label">글 날짜</span><input class="input" type="datetime-local" id="e-date" value="' + toLocalInput(parseDate(fm.date) || now) + '"></label>' +
        '<label class="field"><span class="label">주소 이름 (영어)</span><input class="input" id="e-slug" value="' + esc(slug) + '" placeholder="예: vlookup-guide"><span class="help" id="slug-help"></span></label>' +
        '<div class="field"><label class="check"><input type="checkbox" id="e-featured"' + (fm.featured ? ' checked' : '') + '> 추천 글로 표시 <span class="muted">(왼쪽 메뉴 아래 "추천 글")</span></label></div>' +
        '</div>' +
        '<div class="card"><p class="card-title">글 점검</p><ul class="quality" id="quality"></ul><p class="help" style="margin:4px 0 14px">검색과 애드센스 심사에 좋은 글의 기준이에요. 꼭 다 맞출 필요는 없어요.</p></div>'
        :
        '<div class="card">' +
        '<label class="field"><span class="label">주소 (영어)</span><input class="input" id="e-slug" value="' + esc(slug) + '" placeholder="예: about"><span class="help" id="slug-help"></span></label>' +
        '<label class="field"><span class="label">요약 설명</span><textarea class="textarea" id="e-desc" rows="3">' + esc(fm.description || '') + '</textarea></label>' +
        '<div class="field"><label class="check"><input type="checkbox" id="e-footer"' + (fm.footer ? ' checked' : '') + '> 사이트 맨 아래(바닥글)에 링크 보이기</label></div>' +
        '<label class="field"><span class="label">바닥글 순서</span><input class="input" type="number" id="e-order" min="1" value="' + esc(fm.order || 1) + '"></label>' +
        (fm.show_contact ? '<p class="help" style="margin-bottom:16px">이 페이지 아래에는 <b>사이트 설정의 문의 이메일</b>이 자동으로 보여요.</p>' : '') +
        '</div>') +
      '<button class="btn btn-danger" type="button" id="e-delete" hidden>이 ' + (isPost ? '글' : '페이지') + ' 지우기</button>' +
      '</div></div>' +
      warm('새 글 쓰기 글 고치기 새 고정 페이지 고치기', true);   /* 저장하면 바뀌는 화면 제목의 글꼴을 미리 받아 둬요 */

    var elTitle = $('#e-title'), elBody = $('#e-body');

    /* ── 미리보기 ── */
    function previewHtml() {
      var t = document.createElement('template');   /* template 안에서 주소를 먼저 고쳐요 (고치기 전 주소로 그림을 받지 않게) */
      t.innerHTML = '<h1 class="serif" style="font-size:30px;margin:0 0 24px;color:#111">' + esc(elTitle.value || '(제목 없음)') + '</h1>' +
        (window.marked ? window.marked.parse((elBody.value || '').replace(/^(#{1,6}[ \t].*?)[ \t]*\{#[\w-]+\}[ \t]*$/gm, '$1')) : '<pre>' + esc(elBody.value) + '</pre>');
      $$('img', t.content).forEach(function (img) {
        var src = img.getAttribute('src') || '';
        if (pendingImages.has(src)) img.setAttribute('src', pendingImages.get(src).url);
        else if (src.charAt(0) === '/' && src.charAt(1) !== '/') img.setAttribute('src', siteLink(src));
      });
      $$('source[srcset]', t.content).forEach(function (s) {   /* 휴대폰용 그림 주소도 고쳐요 */
        var v = s.getAttribute('srcset') || '';
        if (v.charAt(0) === '/' && v.charAt(1) !== '/') s.setAttribute('srcset', siteLink(v));
      });
      $$('a', t.content).forEach(function (a) {
        var href = a.getAttribute('href') || '';
        if (href.charAt(0) === '/' && href.charAt(1) !== '/') a.setAttribute('href', siteLink(href));
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener');
      });
      return t.innerHTML;
    }
    var paneWrite = $('#write-pane'), panePreview = $('#preview-pane');
    $$('[data-tab]', view).forEach(function (b) {
      b.onclick = function () {
        var name = b.getAttribute('data-tab');
        if (name === tab) return;
        tab = name;
        $$('[data-tab]', view).forEach(function (x) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        if (name === 'write') {
          panePreview.hidden = true; paneWrite.hidden = false;
          flash(paneWrite);
          return;
        }
        /* 미리보기의 제목 글꼴까지 준비된 다음에 바꿔 보여 줘요 (보통은 바로예요) */
        var html = previewHtml();
        withFonts('<div class="preview">' + html + '</div>', function () {
          if (tab !== 'preview' || !panePreview.isConnected) return;
          panePreview.innerHTML = html;
          paneWrite.hidden = true; panePreview.hidden = false;
          flash(panePreview);
        });
      };
    });

    /* ── 글쓰기 도구 ── */
    function insertAround(before, after, placeholder) {
      var s = elBody.selectionStart, e = elBody.selectionEnd;
      var sel = elBody.value.slice(s, e) || placeholder || '';
      elBody.setRangeText(before + sel + after, s, e, 'end');
      if (!elBody.value.slice(s, e).length && placeholder) {
        elBody.setSelectionRange(s + before.length, s + before.length + sel.length);
      }
      elBody.focus();
      elBody.dispatchEvent(new Event('input', { bubbles: true }));
    }
    function prefixLines(prefix, numbered) {
      var v = elBody.value, s = elBody.selectionStart, e = elBody.selectionEnd;
      var ls = v.lastIndexOf('\n', s - 1) + 1;
      var le = v.indexOf('\n', e); if (le === -1) le = v.length;
      var lines = v.slice(ls, le).split('\n');
      var out = lines.map(function (l, i) { return (numbered ? (i + 1) + '. ' : prefix) + l.replace(/^(#{1,6}\s|>\s?|-\s|\d+\.\s)/, ''); }).join('\n');
      elBody.setRangeText(out, ls, le, 'end');
      elBody.focus();
      elBody.dispatchEvent(new Event('input', { bubbles: true }));
    }
    function insertBlock(text) {
      var s = elBody.selectionStart, v = elBody.value;
      var pre = s > 0 && v.charAt(s - 1) !== '\n' ? '\n\n' : (s > 1 && v.charAt(s - 2) !== '\n' ? '\n' : '');
      elBody.setRangeText(pre + text + '\n', s, elBody.selectionEnd, 'end');
      elBody.focus();
      elBody.dispatchEvent(new Event('input', { bubbles: true }));
    }
    $('.md-tools', view).onclick = async function (e) {
      var b = e.target.closest('[data-md]');
      if (!b) return;
      var t = b.getAttribute('data-md');
      if (t === 'h2') prefixLines('## ');
      else if (t === 'h3') prefixLines('### ');
      else if (t === 'bold') insertAround('**', '**', '굵게 할 글자');
      else if (t === 'ul') prefixLines('- ');
      else if (t === 'ol') prefixLines('', true);
      else if (t === 'quote') prefixLines('> ');
      else if (t === 'table') insertBlock('| 항목 | 내용 |\n|---|---|\n| 예시 | 설명 |\n| 예시 | 설명 |');
      else if (t === 'tbox') insertBlock('<div class="tbox" markdown="1">\n\n<p class="tbox-title">표 제목</p>\n\n| 항목 | 내용 |\n|:--|:--|\n| 예시 | 설명 |\n| 예시 | 설명 |\n\n</div>');
      else if (t === 'je') insertBlock('<div class="je" markdown="1">\n\n**Q.** 거래 내용을 적어 주세요\n\n| 계정 | 차변금액 | 대변금액 | 적요 |\n|:--|--:|--:|--:|\n| 계정 이름 | 10,000 |   |   |\n| 계정 이름 |   | 10,000 |   |\n| **합계** | **10,000** | **10,000** |   |\n\n- 계정 이름은 자산계정. 자산의 증가는 차변에 기록\n- 계정 이름은 자산계정. 자산의 감소는 대변에 기록\n\n</div>');
      else if (t === 'hr') insertBlock('---');
      else if (t === 'link') {
        var url = prompt('연결할 주소를 넣어 주세요 (예: https://www.moel.go.kr)', 'https://');
        if (url && url !== 'https://') insertAround('[', '](' + url.trim() + ')', '링크 글자');
      } else if (t === 'image') {
        var file = await pickFile();
        if (!file) return;
        await busy(b, '사진 준비 중', async function () {
          var p = await prepareImage(file, pendingImages);
          var alt = file.name.replace(/\.[^.]+$/, '').replace(/[\[\]]/g, '');
          insertBlock('![' + alt + '](' + p + ')');
          toast('사진을 넣었어요. 저장하면 함께 올라가요.');
        });
      }
    };

    /* ── 대표 사진 ── */
    function showCover() {
      var img = $('#cover-img');
      if (!img) return;
      var src = fm.image || '';
      img.hidden = !src;
      $('#cover-clear').hidden = !src;
      if (src) img.src = pendingImages.has(src) ? pendingImages.get(src).url : siteLink(src);
    }
    if (isPost) {
      showCover();
      $('#cover-pick').onclick = async function () {
        var file = await pickFile();
        if (!file) return;
        await busy($('#cover-pick'), '준비 중', async function () {
          fm.image = await prepareImage(file, pendingImages);
          showCover(); changed();
        });
      };
      $('#cover-clear').onclick = function () { fm.image = ''; showCover(); changed(); };
    }

    /* ── 글 점검 + 글자 수 ── */
    function quality() {
      var c = $('#c-desc');
      var desc = ($('#e-desc') || { value: '' }).value.trim();
      if (c) c.textContent = desc.length + '자';
      var ql = $('#quality');
      if (!ql) return;
      var title = elTitle.value.trim(), b = elBody.value;
      var plain = b.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/[#>*`|\-\[\]()_~]/g, '').replace(/\s+/g, '');
      var items = [
        [title.length >= 10 && title.length <= 60, '제목 10~60자 (지금 ' + title.length + '자)'],
        [desc.length >= 50 && desc.length <= 160, '요약 설명 50~160자 (지금 ' + desc.length + '자)'],
        [plain.length >= 1500, '본문 1,500자 이상 (지금 ' + plain.length.toLocaleString() + '자)'],
        [(b.match(/^##\s/gm) || []).length >= 2, '소제목(##) 2개 이상'],
        [/!\[[^\]]*\]\(|^\|.*\|\s*$/m.test(b), '표나 사진 1개 이상'],
        [/\]\(https?:\/\//.test(b) || /출처|근거|법\s?제?\d+조/.test(b), '근거(법 조항·출처) 표시']
      ];
      ql.innerHTML = items.map(function (it) { return '<li><span class="' + (it[0] ? 'q-ok">✓' : 'q-no">○') + '</span>' + esc(it[1]) + '</li>'; }).join('');
    }

    function slugHelp() {
      var h = $('#slug-help');
      if (!h) return;
      var v = $('#e-slug').value.trim();
      var ok = ID_RE.test(v);
      if (isPost) {
        var loc = $('#e-loc').value;
        h.innerHTML = ok ? '글 주소: ' + esc(CFG.siteUrl + '/' + loc + '/' + v + '/') + (!isNew && v !== postSlug(doc.path) ? '<br><b style="color:#b26a00">주소를 바꾸면 예전 주소로는 들어올 수 없어요.</b>' : '')
          : '<span style="color:#c0262d">영어 소문자, 숫자, 빼기(-)만 쓸 수 있어요.</span>';
      } else {
        h.innerHTML = ok ? '페이지 주소: ' + esc(CFG.siteUrl + '/' + v + '/') : '<span style="color:#c0262d">영어 소문자, 숫자, 빼기(-)만 쓸 수 있어요.</span>';
      }
    }

    /* ── 바뀐 내용 표시 + 자동 보관 ── */
    function writeDraft() {
      if (!state.dirty) return;
      try { localStorage.setItem(draftKey, JSON.stringify({ title: elTitle.value, body: elBody.value, at: Date.now() })); } catch (e) { /* 무시 */ }
    }
    var saveDraft = debounce(writeDraft, 500);
    state.flushDraft = writeDraft;
    function changed() { setDirty(true); quality(); saveDraft(); }
    view.oninput = function (e) { if (e.target.id === 'e-slug' || e.target.id === 'e-loc') slugHelp(); changed(); };
    view.onchange = function (e) { if (e.target.id === 'e-loc') slugHelp(); changed(); };

    /* 저장하지 않고 닫았던 내용이 있으면 되살리기 */
    try {
      var dr = JSON.parse(localStorage.getItem(draftKey) || 'null');
      if (dr && (dr.title !== (fm.title || '') || dr.body !== body) && (dr.title || dr.body)) {
        $('#draft-slot').innerHTML = '<div class="alert alert-warn draft-banner"><span>저장하지 않은 작성 내용이 있어요 (' + ago(new Date(dr.at)) + '). 불러올까요?</span>' +
          '<span><button class="btn btn-sm" type="button" id="draft-load">불러오기</button> <button class="btn btn-sm" type="button" id="draft-drop">버리기</button></span></div>';
        $('#draft-load').onclick = function () { elTitle.value = dr.title; elBody.value = dr.body; $('#draft-slot').innerHTML = ''; changed(); };
        $('#draft-drop').onclick = function () { localStorage.removeItem(draftKey); $('#draft-slot').innerHTML = ''; };
      }
    } catch (e) { /* 무시 */ }

    /* ── 저장 ── */
    async function save() {
      var title = elTitle.value.trim();
      var newSlug = $('#e-slug').value.trim();
      if (!title) { toast('제목을 입력해 주세요.', true); elTitle.focus(); return; }
      if (!ID_RE.test(newSlug)) { toast('주소 이름은 영어 소문자, 숫자, 빼기(-)만 쓸 수 있어요.', true); $('#e-slug').focus(); return; }
      var out = Object.assign({}, fm);
      out.title = title;
      out.description = $('#e-desc').value.trim();
      var changes = [], newPath, message;
      if (isPost) {
        var loc = $('#e-loc').value;
        if (!loc) { toast('위치(메뉴 › 카테고리)를 골라 주세요.', true); return; }
        var cats = loc.split('/');
        var d = $('#e-date').value ? new Date($('#e-date').value) : new Date();
        out.categories = cats;
        out.date = toJekyllDate(d);
        out.thumb_text = $('#e-thumb').value.trim();
        out.image = fm.image || '';
        out.featured = $('#e-featured').checked;
        out.published = !!($('input[name=pub]:checked') || {}).value && $('input[name=pub]:checked').value === '1';
        if (!isNew) out.last_modified_at = toJekyllDate(new Date());
        if (!out.thumb_text) delete out.thumb_text;
        if (!out.image) delete out.image;
        if (!out.featured) delete out.featured;
        if (out.published) delete out.published;
        if (!out.description) delete out.description;
        newPath = isNew
          ? '_posts/' + d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + '-' + newSlug + '.md'
          : (newSlug === postSlug(doc.path) ? doc.path : doc.path.replace(/^(_posts\/\d{4}-\d{2}-\d{2}-).*$/, '$1' + newSlug + '.md'));
        var clash = state.posts.find(function (p) {
          return p !== doc && (p.path === newPath || (postSlug(p.path) === newSlug && postCats(p).join('/') === loc));
        });
        if (clash) { toast('같은 주소 이름의 글이 이미 있어요. 주소 이름을 바꿔 주세요.', true); return; }
        message = (isNew ? '새 글: ' : '글 수정: ') + title;
      } else {
        var reserved = RESERVED.filter(function (r) { return ['about', 'privacy', 'contact'].indexOf(r) === -1; });
        var menuIds = state.menu.map(function (m) { return m.id; });
        if (reserved.indexOf(newSlug) !== -1 || menuIds.indexOf(newSlug) !== -1) { toast('이 주소는 메뉴나 사이트에서 이미 쓰고 있어요. 다른 이름을 써 주세요.', true); return; }
        var clashP = state.pages.find(function (p) { return p !== doc && normPermalink(p.fm.permalink) === '/' + newSlug + '/'; });
        if (clashP) { toast('같은 주소의 페이지가 이미 있어요.', true); return; }
        out.permalink = '/' + newSlug + '/';
        out.footer = $('#e-footer').checked;
        out.order = Number($('#e-order').value) || 1;
        if (!out.description) delete out.description;
        newPath = isNew ? 'pages/' + newSlug + '.md' : doc.path;
        if (isNew && state.files.has(newPath)) { toast('같은 이름의 페이지 파일이 이미 있어요.', true); return; }
        message = (isNew ? '새 페이지: ' : '페이지 수정: ') + title;
      }
      var text = serializeDoc(out, elBody.value);
      changes.push({ path: newPath, content: text });
      if (!isNew && newPath !== doc.path) changes.push({ path: doc.path, remove: true });
      var sent = [];
      pendingImages.forEach(function (img, p) {
        if (img.saved) return;                    /* 이미 올린 사진은 다시 올리지 않아요 */
        if (elBody.value.indexOf(p) !== -1 || out.image === p) { changes.push({ path: p.replace(/^\//, ''), base64: img.base64 }); sent.push(img); }
      });
      if (saving) return;                         /* 저장하는 중에 또 누른 것은 넘겨요 (Ctrl+S 를 연달아 눌렀을 때) */
      saving = true;
      var bodyText = elBody.value, before = snapshot();
      try {
        await busy($('#e-save'), '저장 중', async function () {
          await commitChanges(message, changes);
          var wasNew = isNew, oldKey = draftKey;
          var saved = { path: newPath, sha: state.files.get(newPath), fm: out, body: bodyText };
          if (isPost) {
            state.posts = state.posts.filter(function (p) { return p !== doc; }).concat([saved]);
            sortPosts();
          } else {
            state.pages = state.pages.filter(function (p) { return p !== doc; }).concat([saved]);
          }
          sent.forEach(function (img) { img.saved = true; });
          /* 화면을 다시 그리지 않고, 이 화면이 "방금 저장한 글"을 고치는 화면이 되게 안쪽 정보만 바꿔요.
             (다시 그리면 쓰던 자리와 커서를 잃고, 저장하는 사이에 더 쓴 글자가 사라져요) */
          doc = saved; isNew = false; body = bodyText;
          fm = Object.assign(clone(out), { image: fm.image });
          draftKey = 'og.draft.' + kind + '.' + newPath;
          try { localStorage.removeItem(oldKey); localStorage.removeItem(draftKey); } catch (e) { /* 무시 */ }
          toast(wasNew ? '저장했어요!' : '고친 내용을 저장했어요!');
          if (seq !== routeSeq) return;             /* 저장하는 사이에 다른 화면으로 옮겼으면 그 화면을 건드리지 않아요 */
          var more = snapshot() !== before;         /* 저장하는 사이에 더 고친 것이 있으면 "저장 안 됨" 표시를 그대로 둬요 */
          setDirty(more);
          if (more) writeDraft();
          var hash = '#/' + (isPost ? 'posts' : 'pages') + '/edit?path=' + encodeURIComponent(newPath);
          if (location.hash !== hash) {
            /* 주소만 "이 글 고치기"로 바꿔요 (새로고침해도 이 글이 다시 열리게). 화면은 그대로예요. */
            try { history.replaceState(history.state, '', hash); currentHash = location.hash; } catch (e) { /* 무시 */ }
            markNav('/' + (isPost ? 'posts' : 'pages') + '/edit');
            moveNav();
          }
          refresh();
        });
      } finally { saving = false; }
    }
    $('#e-save').onclick = save;
    window.onkeydown = function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
    };

    $('#e-delete').onclick = async function () {
      var target = doc;
      if (!target || saving) return;
      if (!confirm('"' + (target.fm.title || '') + '"을(를) 지울까요?\n지운 뒤에는 되살리기 어려워요.' + (isPost ? ' 잠깐 숨기려면 "비공개"로 저장하세요.' : ''))) return;
      await busy($('#e-delete'), '지우는 중', async function () {
        await commitChanges((isPost ? '글 삭제: ' : '페이지 삭제: ') + (target.fm.title || target.path), [{ path: target.path, remove: true }]);
        if (isPost) state.posts = state.posts.filter(function (p) { return p !== target; });
        else state.pages = state.pages.filter(function (p) { return p !== target; });
        try { localStorage.removeItem(draftKey); } catch (e) { /* 무시 */ }
        toast('지웠어요.');
        if (seq === routeSeq) go('#/' + (isPost ? 'posts' : 'pages'));
      });
    };

    /* 지금 값들을 한 줄로 (저장하는 사이에 더 고쳤는지 견줘 보는 데 써요) */
    function snapshot() {
      return JSON.stringify($$('input, textarea, select', view).map(function (el) { return el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.value; })) + (fm.image || '');
    }
    /* 저장했는지에 따라 달라지는 것들: 화면 제목, "사이트에서 보기", "지우기" 단추, 주소 안내 */
    function refresh() {
      var h = $('.page-head h1', view);
      if (h && h.firstChild) h.firstChild.nodeValue = isNew ? (isPost ? '새 글 쓰기' : '새 고정 페이지') : (isPost ? '글 고치기' : '고정 페이지 고치기');
      var can = !isNew && (isPost ? isPublished(doc) && !!locLabel(doc) : true);
      var link = $('#e-view');
      link.hidden = !can;
      if (can) link.href = isPost ? postUrl(doc) : siteLink(normPermalink(doc.fm.permalink)); else link.removeAttribute('href');
      $('#e-delete').hidden = isNew;
      slugHelp();
    }

    refresh();
    quality();
    if (isNew) elTitle.focus();
  }

  function pickFile() {
    return new Promise(function (resolve) {
      var inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'image/*';
      inp.onchange = function () { resolve(inp.files[0] || null); };
      inp.click();
    });
  }
  function loadImg(url) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('이 사진은 열 수 없어요. JPG나 PNG 사진으로 바꿔서 올려 주세요.')); };
      img.src = url;
    });
  }
  /* 사진을 가로 1600px 이하로 줄이고 저장할 준비를 해요 (저장할 때 글과 함께 올라가요) */
  async function prepareImage(file, pending) {
    if (file.size > 20 * 1024 * 1024) throw new Error('사진이 너무 커요. 20MB 이하만 올릴 수 있어요.');
    var out = file, ext = 'jpg';
    if (file.type === 'image/gif') {
      ext = 'gif';
    } else {
      var img = await loadImg(URL.createObjectURL(file));
      var scale = Math.min(1, 1600 / img.naturalWidth);
      var w = Math.max(1, Math.round(img.naturalWidth * scale)), h = Math.max(1, Math.round(img.naturalHeight * scale));
      var keepPng = file.type === 'image/png' && scale === 1 && file.size < 500 * 1024;
      if (keepPng) { ext = 'png'; }
      else {
        var canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        out = await new Promise(function (r) { canvas.toBlob(r, 'image/jpeg', 0.85); });
      }
    }
    var bytes = new Uint8Array(await out.arrayBuffer());
    var d = new Date();
    var p = '/assets/uploads/' + d.getFullYear() + '/' + pad(d.getMonth() + 1) + '/' + d.getTime().toString(36) + Math.random().toString(36).slice(2, 6) + '.' + ext;
    pending.set(p, { base64: bytesToB64(bytes), url: URL.createObjectURL(out) });
    return p;
  }

  /* ═════════ 메뉴·카테고리 ═════════ */
  function viewMenus(view) {
    var draft = clone(state.menu);
    var savedMain = new Set(state.menu.map(function (m) { return m.id; }));
    var savedCat = new Set();
    state.menu.forEach(function (m) { m.categories.forEach(function (c) { savedCat.add(m.id + '/' + c.id); }); });
    var sel = draft.length ? { m: 0, c: null } : null;
    var seq = routeSeq;                         /* 이 화면이 아직 떠 있는지 확인하는 번호 */
    var NONAME = '(이름 없음)';

    /* 메뉴 이름은 고르면 오른쪽 칸에 제목 글꼴로 크게 보여요. 그 글자들의 글꼴을 미리 받아 둬요 (눌렀을 때 글자가 늦게 뜨지 않게). */
    var names = [NONAME, '새 메뉴', '새 카테고리'];
    state.menu.forEach(function (m) { names.push(m.name); m.categories.forEach(function (c) { names.push(c.name); }); });

    view.innerHTML = pageHead('메뉴·카테고리',
      '위쪽 메뉴(메인 메뉴)와 왼쪽 메뉴(카테고리)를 만들고, 이름과 순서를 바꿔요. 다 바꾼 뒤 <b>변경사항 저장</b>을 눌러야 사이트에 반영돼요.',
      '<button class="btn" type="button" id="m-revert">처음으로 되돌리기</button><button class="btn btn-primary" type="button" id="m-save">변경사항 저장</button>', true) +
      '<div class="menu-editor"><div class="tree veil" id="tree"></div><div class="panel veil" id="panel"></div></div>' +
      warm(names.join(' '), true);

    function item() {
      if (!sel) return null;
      var m = draft[sel.m];
      return sel.c == null ? m : m.categories[sel.c];
    }
    function isSaved() {
      if (!sel) return false;
      var m = draft[sel.m];
      return sel.c == null ? savedMain.has(m.id) : savedCat.has(m.id + '/' + m.categories[sel.c].id);
    }
    function postsOf() {
      if (!sel) return 0;
      var m = draft[sel.m];
      if (!savedMain.has(m.id)) return 0;
      if (sel.c == null) return countPosts(m.id);
      var c = m.categories[sel.c];
      return savedCat.has(m.id + '/' + c.id) ? countPosts(m.id, c.id) : 0;
    }
    function mark() { setDirty(JSON.stringify(draft) !== JSON.stringify(state.menu)); }
    var panelKey = null, nameSeq = 0;
    /* plain=true: 줄이 미끄러지는 움직임 없이 통째로 다시 그려요 (처음으로 되돌릴 때) */
    function renderTree(plain) {
      var tree = $('#tree');
      if (!tree) return;
      if (plain) { tree.innerHTML = treeHtml(); flash(tree); }
      else flip(tree, function () { tree.innerHTML = treeHtml(); });
    }
    function treeHtml() {
      return draft.map(function (m, mi) {
        var mainSel = sel && sel.m === mi && sel.c == null;
        return '<div class="tree-main" data-flip="g' + keyOf(m) + '">' +
          '<div class="tree-row tree-row-main' + (mainSel ? ' sel' : '') + (m.visible ? '' : ' is-hidden') + '" data-pick="' + mi + '" data-flip="' + keyOf(m) + '">' +
          '<span class="tree-name">' + esc(m.name || NONAME) + '</span>' + (m.visible ? '' : '<span class="badge">숨김</span>') +
          '<span class="tree-count" title="글 수">' + (savedMain.has(m.id) ? countPosts(m.id) : '새') + '</span>' +
          '<span class="tree-tools"><button type="button" data-move="up" data-m="' + mi + '" title="위로" aria-label="위로"' + (mi === 0 ? ' disabled' : '') + '>▲</button>' +
          '<button type="button" data-move="down" data-m="' + mi + '" title="아래로" aria-label="아래로"' + (mi === draft.length - 1 ? ' disabled' : '') + '>▼</button></span></div>' +
          m.categories.map(function (c, ci) {
            var cSel = sel && sel.m === mi && sel.c === ci;
            var key = m.id + '/' + c.id;
            return '<div class="tree-row tree-row-cat' + (cSel ? ' sel' : '') + (c.visible ? '' : ' is-hidden') + '" data-pick="' + mi + ':' + ci + '" data-flip="' + keyOf(c) + '">' +
              '<span class="tree-name">' + esc(c.name || NONAME) + '</span>' + (c.visible ? '' : '<span class="badge">숨김</span>') +
              '<span class="tree-count" title="글 수">' + (savedCat.has(key) ? countPosts(m.id, c.id) : '새') + '</span>' +
              '<span class="tree-tools"><button type="button" data-move="up" data-m="' + mi + '" data-c="' + ci + '" title="위로" aria-label="위로"' + (ci === 0 ? ' disabled' : '') + '>▲</button>' +
              '<button type="button" data-move="down" data-m="' + mi + '" data-c="' + ci + '" title="아래로" aria-label="아래로"' + (ci === m.categories.length - 1 ? ' disabled' : '') + '>▼</button></span></div>';
          }).join('') +
          '<button class="tree-add" type="button" data-add-cat="' + mi + '" data-flip="' + keyOf(m) + '-add">＋ 카테고리 추가</button></div>';
      }).join('') + '<button class="tree-add tree-add-main" type="button" id="add-main" data-flip="add-main">＋ 메인 메뉴 추가</button>';
    }
    function renderPanel() {
      var it = item();
      var panel = $('#panel');
      if (!panel) return;
      var k = it ? keyOf(it) : null;
      var changed = k !== panelKey && panelKey !== null;
      panelKey = k;
      nameSeq++;                                /* 다른 것을 골랐으면, 기다리던 이름 반영은 버려요 */
      if (!it) { panel.innerHTML = '<p class="muted">왼쪽에서 메뉴를 고르거나 새로 추가하세요.</p>'; if (changed) flash(panel); return; }
      var isMain = sel.c == null, m = draft[sel.m], saved = isSaved(), n = postsOf();
      var url = CFG.siteUrl + '/' + m.id + '/' + (isMain ? '' : it.id + '/');
      panel.innerHTML =
        '<p class="panel-kind">' + (isMain ? '메인 메뉴 (위쪽 메뉴)' : esc(m.name) + ' › 카테고리 (왼쪽 메뉴)') + '</p>' +
        '<p class="panel-title">' + esc(it.name || NONAME) + '</p>' +
        '<label class="field"><span class="label">이름</span><input class="input" id="p-name" value="' + esc(it.name) + '" maxlength="20"></label>' +
        '<label class="field"><span class="label">설명</span><input class="input" id="p-desc" value="' + esc(it.desc) + '" maxlength="60"><span class="help">' + (isMain ? '왼쪽 메뉴 맨 위와 홈 화면에 보여요.' : '카테고리 화면 제목 아래에 보여요.') + '</span></label>' +
        '<label class="field"><span class="label">주소 이름 (영어)</span><input class="input" id="p-id" value="' + esc(it.id) + '"' + (saved ? ' readonly' : '') + '>' +
        '<span class="help">' + (saved ? '이미 저장된 메뉴는 주소 이름을 바꿀 수 없어요. (글 주소가 깨지지 않게)' : '영어 소문자·숫자·빼기(-)만 써요. 저장한 뒤에는 바꿀 수 없어요.') + '</span>' +
        '<span class="panel-url">' + esc(url) + '</span></label>' +
        '<div class="field"><label class="check"><input type="checkbox" id="p-visible"' + (it.visible ? ' checked' : '') + '> 사이트 메뉴에 보이기</label>' +
        '<span class="help">끄면 메뉴에서만 숨겨져요. 글은 주소로 계속 볼 수 있어요. 글을 숨기려면 글을 "비공개"로 바꾸세요.</span></div>' +
        '<div class="panel-foot"><span>글 ' + n + '개' + (isMain ? ' · 카테고리 ' + it.categories.length + '개' : '') + '</span>' +
        '<button class="btn btn-sm btn-danger" type="button" id="p-delete">' + (isMain ? '메뉴' : '카테고리') + ' 지우기</button></div>';
      if (changed) flash(panel);
      /* 이름을 치면 왼쪽 목록과 위 제목에도 바로 따라 적혀요. 제목 글꼴에 아직 없는 글자면 그 글자를 받은 다음에 적어요. */
      $('#p-name').oninput = function () {
        it.name = this.value;
        mark();
        var my = ++nameSeq, text = it.name || NONAME;
        withFonts(warm(text, true), function () {
          if (my !== nameSeq || seq !== routeSeq || item() !== it) return;
          var t = $('.panel-title', panel);
          if (t) t.textContent = text;
          renderTree();
        });
      };
      $('#p-desc').oninput = function () { it.desc = this.value; mark(); };
      $('#p-id').oninput = function () { if (!saved) { it.id = this.value.trim().toLowerCase(); this.value = it.id; $('.panel-url', panel).textContent = CFG.siteUrl + '/' + m.id + '/' + (isMain ? '' : it.id + '/'); mark(); } };
      $('#p-visible').onchange = function () { it.visible = this.checked; touched(); };
      $('#p-delete').onclick = function () {
        if (n > 0) { alert('이 ' + (isMain ? '메뉴' : '카테고리') + '에 글이 ' + n + '개 있어요.\n\n글 관리에서 글을 다른 카테고리로 옮기거나 지운 다음에 지울 수 있어요.\n(잠깐 안 보이게 하려면 "사이트 메뉴에 보이기"를 끄세요.)'); return; }
        if (!confirm('"' + (it.name || '') + '"' + (isMain && it.categories.length ? '와(과) 그 안의 카테고리 ' + it.categories.length + '개' : '') + '를 지울까요?')) return;
        if (isMain) { draft.splice(sel.m, 1); sel = draft.length ? { m: Math.max(0, sel.m - 1), c: null } : null; }
        else { m.categories.splice(sel.c, 1); sel = { m: sel.m, c: m.categories.length ? Math.max(0, sel.c - 1) : null }; }
        touched(true);
      };
    }
    function touched(full) {
      mark();
      renderTree();
      if (full) renderPanel();
    }
    function uniqueId(prefix, list) {
      for (var i = 1; ; i++) { var id = prefix + i; if (!list.some(function (x) { return x.id === id; })) return id; }
    }

    view.onclick = function (e) {
      var t = e.target;
      var mv = t.closest('[data-move]');
      if (mv) {
        var dir = mv.getAttribute('data-move') === 'up' ? -1 : 1;
        var mi = +mv.getAttribute('data-m'), ci = mv.getAttribute('data-c');
        if (ci == null) {
          var to = mi + dir;
          if (to < 0 || to >= draft.length) return;
          var x = draft.splice(mi, 1)[0]; draft.splice(to, 0, x);
          if (sel && sel.m === mi) sel.m = to; else if (sel && sel.m === to) sel.m = mi;
        } else {
          ci = +ci;
          var cats = draft[mi].categories, toC = ci + dir;
          if (toC < 0 || toC >= cats.length) return;
          var y = cats.splice(ci, 1)[0]; cats.splice(toC, 0, y);
          if (sel && sel.m === mi && sel.c === ci) sel.c = toC; else if (sel && sel.m === mi && sel.c === toC) sel.c = ci;
        }
        touched(true);
        /* 줄을 다시 그려서 누른 단추가 새것으로 바뀌었어요. 글쇠(키보드)로 계속 옮길 수 있게 같은 단추를 다시 잡아 줘요. */
        var again = $('#tree [data-move="' + mv.getAttribute('data-move') + '"][data-m="' + (ci == null ? mi + dir : mi) + '"]' + (ci == null ? ':not([data-c])' : '[data-c="' + (ci + dir) + '"]'));
        if (again && !again.disabled) again.focus({ preventScroll: true });
        return;
      }
      var pick = t.closest('[data-pick]');
      if (pick) {
        var v = pick.getAttribute('data-pick').split(':');
        var next = { m: +v[0], c: v[1] == null ? null : +v[1] };
        if (sel && sel.m === next.m && sel.c === next.c) return;
        sel = next;
        renderTree(); renderPanel();
        return;
      }
      var addCat = t.closest('[data-add-cat]');
      if (addCat) {
        var m = draft[+addCat.getAttribute('data-add-cat')];
        m.categories.push({ id: uniqueId('cat', m.categories), name: '새 카테고리', desc: '', visible: true });
        sel = { m: +addCat.getAttribute('data-add-cat'), c: m.categories.length - 1 };
        touched(true);
        $('#p-name').select();
        return;
      }
      if (t.closest('#add-main')) {
        draft.push({ id: uniqueId('menu', draft), name: '새 메뉴', desc: '', visible: true, categories: [] });
        sel = { m: draft.length - 1, c: null };
        touched(true);
        $('#p-name').select();
      }
    };
    $('#m-revert').onclick = function () {
      if (state.dirty && !confirm('바꾼 내용을 모두 버리고 처음으로 되돌릴까요?')) return;
      draft = clone(state.menu); sel = draft.length ? { m: 0, c: null } : null;
      setDirty(false); renderTree(true); renderPanel();
    };
    $('#m-save').onclick = async function () {
      var err = validateMenu(draft);
      if (err) { toast(err, true); return; }
      if (!state.dirty) { toast('바뀐 내용이 없어요.'); return; }
      await busy($('#m-save'), '저장 중', async function () {
        var changes = [{ path: '_data/menu.json', content: JSON.stringify(draft, null, 2) + '\n' }];
        var want = new Set();
        draft.forEach(function (m) {
          var mp = m.id + '/index.html';
          want.add(mp);
          if (!state.files.has(mp)) changes.push({ path: mp, content: '---\nlayout: section\nmain: "' + m.id + '"\n---\n' });
          m.categories.forEach(function (c) {
            var cp = m.id + '/' + c.id + '/index.html';
            want.add(cp);
            if (!state.files.has(cp)) changes.push({ path: cp, content: '---\nlayout: section\nmain: "' + m.id + '"\ncategory: "' + c.id + '"\n---\n' });
          });
        });
        state.menu.forEach(function (m) {
          [m.id + '/index.html'].concat(m.categories.map(function (c) { return m.id + '/' + c.id + '/index.html'; })).forEach(function (p) {
            if (!want.has(p) && state.files.has(p)) changes.push({ path: p, remove: true });
          });
        });
        await commitChanges('메뉴·카테고리 수정', changes);
        state.menu = normalizeMenu(clone(draft));
        savedMain = new Set(state.menu.map(function (m) { return m.id; }));
        savedCat = new Set();
        state.menu.forEach(function (m) { m.categories.forEach(function (c) { savedCat.add(m.id + '/' + c.id); }); });
        toast('메뉴를 저장했어요!');
        if (seq !== routeSeq) return;             /* 저장하는 사이에 다른 화면으로 옮겼으면 그 화면을 건드리지 않아요 */
        setDirty(false);
        renderTree(); renderPanel();
      });
    };
    renderTree(); renderPanel();
  }

  function validateMenu(draft) {
    var seen = {};
    var pageSlugs = state.pages.map(function (p) { return normPermalink(p.fm.permalink).replace(/\//g, ''); });
    for (var i = 0; i < draft.length; i++) {
      var m = draft[i];
      m.name = m.name.trim(); m.desc = m.desc.trim();
      if (!m.name) return (i + 1) + '번째 메인 메뉴의 이름을 넣어 주세요.';
      if (!ID_RE.test(m.id)) return '"' + m.name + '"의 주소 이름은 영어 소문자, 숫자, 빼기(-)만 쓸 수 있어요.';
      if (RESERVED.indexOf(m.id) !== -1 || pageSlugs.indexOf(m.id) !== -1) return '"' + m.name + '"의 주소 이름(' + m.id + ')은 사이트에서 이미 쓰고 있어요. 다른 이름을 써 주세요.';
      if (seen[m.id]) return '메인 메뉴 주소 이름 "' + m.id + '"이(가) 겹쳐요.';
      seen[m.id] = true;
      var seenC = {};
      for (var j = 0; j < m.categories.length; j++) {
        var c = m.categories[j];
        c.name = c.name.trim(); c.desc = c.desc.trim();
        if (!c.name) return '"' + m.name + '" 안 ' + (j + 1) + '번째 카테고리의 이름을 넣어 주세요.';
        if (!ID_RE.test(c.id)) return '"' + c.name + '"의 주소 이름은 영어 소문자, 숫자, 빼기(-)만 쓸 수 있어요.';
        if (seenC[c.id]) return '"' + m.name + '" 안에서 카테고리 주소 이름 "' + c.id + '"이(가) 겹쳐요.';
        seenC[c.id] = true;
      }
    }
    return null;
  }

  /* ═════════ 고정 페이지 ═════════ */
  function viewPages(view) {
    var pages = state.pages.slice().sort(function (a, b) { return (a.fm.order || 99) - (b.fm.order || 99); });
    view.innerHTML = pageHead('고정 페이지', '소개, 개인정보처리방침, 문의하기처럼 메뉴와 상관없는 페이지예요. 애드센스 심사에 꼭 필요해요.',
      '<a class="btn btn-primary" href="#/pages/new">＋ 새 페이지</a>') +
      (pages.length ? '<table class="table"><thead><tr><th>제목</th><th class="hide-m">주소</th><th>바닥글</th><th></th></tr></thead><tbody>' +
        pages.map(function (p) {
          var link = normPermalink(p.fm.permalink);
          return '<tr><td class="t-title"><a href="#/pages/edit?path=' + encodeURIComponent(p.path) + '">' + esc(p.fm.title || p.path) + '</a></td>' +
            '<td class="hide-m">' + esc(link) + '</td><td>' + (p.fm.footer ? '<span class="badge badge-ok">보임 · ' + esc(p.fm.order || '') + '번째</span>' : '<span class="badge">숨김</span>') + '</td>' +
            '<td class="t-actions"><a class="btn btn-sm" href="' + esc(siteLink(link)) + '" target="_blank">보기</a><a class="btn btn-sm" href="#/pages/edit?path=' + encodeURIComponent(p.path) + '">수정</a></td></tr>';
        }).join('') + '</tbody></table>' : '<div class="empty-box">페이지가 없어요.</div>');
  }

  /* ═════════ 사이트 설정 ═════════ */
  function settingsForm(view, title, desc, fields, after) {
    var s = clone(state.settings);
    var seq = routeSeq;                         /* 이 화면이 아직 떠 있는지 확인하는 번호 */
    view.innerHTML = pageHead(title, desc, '<button class="btn btn-primary" type="button" id="s-save">저장하기</button>', true) +
      '<div class="form-narrow">' + fields(s) + '</div>';
    view.oninput = view.onchange = function () { setDirty(true); };
    $('#s-save').onclick = async function () {
      var next = Object.assign({}, state.settings);
      $$('[data-key]', view).forEach(function (el) {
        var k = el.getAttribute('data-key');
        next[k] = el.type === 'checkbox' ? (el.hasAttribute('data-invert') ? !el.checked : el.checked) : el.value.trim();
      });
      var err = after ? after(next) : null;
      if (err) { toast(err, true); return; }
      await busy($('#s-save'), '저장 중', async function () {
        await commitChanges(title + ' 변경', [{ path: '_data/settings.json', content: JSON.stringify(next, null, 2) + '\n' }]);
        state.settings = next;
        /* 왼쪽 위 사이트 이름: 제목 글꼴에 아직 없는 글자면 그 글자를 받은 다음에 바꿔 적어요 */
        var name = next.title || CFG.siteTitle;
        withFonts(warm(name, true), function () { var t = $('.nav-title'); if (t) t.textContent = name; });
        toast('설정을 저장했어요!');
        if (seq !== routeSeq) return;             /* 저장하는 사이에 다른 화면으로 옮겼으면 그 화면을 건드리지 않아요 */
        setDirty(false);
        settingsForm(view, title, desc, fields, after);
      });
    };
  }
  function txt(key, label, s, help, attrs) {
    return '<label class="field"><span class="label">' + label + '</span><input class="input" data-key="' + key + '" value="' + esc(s[key]) + '"' + (attrs || '') + '>' + (help ? '<span class="help">' + help + '</span>' : '') + '</label>';
  }
  function area(key, label, s, help, rows) {
    return '<label class="field"><span class="label">' + label + '</span><textarea class="textarea" rows="' + (rows || 3) + '" data-key="' + key + '">' + esc(s[key]) + '</textarea>' + (help ? '<span class="help">' + help + '</span>' : '') + '</label>';
  }
  function viewSettings(view) {
    settingsForm(view, '사이트 설정', '사이트 이름, 소개 문구, 문의 이메일처럼 사이트 전체에 보이는 정보예요.', function (s) {
      return '<p class="section-title">기본 정보</p>' +
        txt('title', '사이트 이름', s, '맨 위 큰 제목, 브라우저 탭, 검색 결과에 보여요.', ' maxlength="30"') +
        txt('subtitle', '영문 부제', s, '사이트 이름 아래 작은 영어 글자 (예: OFFICE LIFE GUIDE). 비우면 안 보여요.', ' maxlength="40"') +
        area('description', '사이트 설명', s, '검색 결과와 SNS 공유에 보이는 사이트 소개 (80~160자 권장)') +
        '<p class="section-title">홈 화면</p>' +
        area('intro_title', '홈 화면 큰 제목', s, '줄을 바꾸면 홈 화면에서도 그대로 줄이 바뀌어요.', 2) +
        area('intro_text', '홈 화면 소개 문구', s, '', 3) +
        '<p class="section-title">바닥글·문의</p>' +
        area('footer_text', '바닥글 안내 문구', s, '모든 페이지 맨 아래에 작게 보여요.', 2) +
        txt('contact_email', '문의 이메일', s, '문의하기 페이지에 보여요. 애드센스 심사 전에 꼭 넣어 주세요.', ' type="email" placeholder="예: hello@example.com"');
    }, function (n) {
      if (!n.title) return '사이트 이름을 넣어 주세요.';
      if (n.contact_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(n.contact_email)) return '문의 이메일 모양이 올바르지 않아요.';
      return null;
    });
  }
  function viewSeo(view) {
    settingsForm(view, '검색·광고 설정', '구글·네이버 검색에 사이트를 알리고, 방문 통계와 애드센스 광고를 연결해요.', function (s) {
      return '<p class="section-title">검색엔진 노출</p>' +
        '<div class="field"><label class="check"><input type="checkbox" data-key="noindex" data-invert' + (s.noindex ? '' : ' checked') + '> 구글·네이버 검색에 내 사이트 보이기</label>' +
        '<span class="help">지금은 <b>테스트 기간</b>이라 꺼 두었어요. 글이 어느 정도 쌓이고 정식 배포할 때 켜요.</span></div>' +
        '<div class="alert alert-info">사이트맵 주소 (검색엔진에 등록할 때 써요): <b>' + esc(CFG.siteUrl + '/sitemap.xml') + '</b></div>' +
        '<p class="section-title">검색엔진 소유 확인</p>' +
        txt('google_site_verification', '구글 서치 콘솔 인증 코드', s, '서치 콘솔에서 <b>HTML 태그</b> 방식을 고르면 나오는 코드를 통째로 붙여 넣어도 돼요. 필요한 부분만 자동으로 골라요.', ' placeholder="예: abcd1234..."') +
        txt('naver_site_verification', '네이버 서치어드바이저 인증 코드', s, '네이버 서치어드바이저에서 <b>HTML 태그</b> 방식을 고르면 나오는 코드를 붙여 넣으세요.', ' placeholder="예: 1a2b3c..."') +
        '<p class="section-title">방문 통계</p>' +
        txt('ga_id', '구글 애널리틱스 측정 ID', s, 'G- 로 시작하는 글자예요. 몇 명이 어떤 글을 봤는지 알 수 있어요.', ' placeholder="G-XXXXXXXXXX"') +
        '<p class="section-title">구글 애드센스</p>' +
        txt('adsense_client', '애드센스 게시자 ID', s, 'ca-pub- 로 시작하는 숫자예요. 넣으면 애드센스 심사용 코드가 모든 페이지에 들어가고, ads.txt 파일도 자동으로 만들어져요.', ' placeholder="ca-pub-0000000000000000"') +
        '<div class="field"><label class="check"><input type="checkbox" data-key="adsense_auto_ads"' + (s.adsense_auto_ads ? ' checked' : '') + '> 자동 광고 켜기 (구글이 알맞은 자리에 광고를 넣어요)</label></div>' +
        (CFG.baseurl ? '<div class="alert alert-warn">ads.txt는 사이트 주소 맨 앞(도메인 바로 아래)에 있어야 제대로 쓰여요. 나만의 도메인을 연결하면 자동으로 맞춰져요.</div>' : '');
    }, function (n) {
      function metaContent(v) { var m = String(v).match(/content=["']([^"']+)["']/); return m ? m[1] : v; }
      n.google_site_verification = metaContent(n.google_site_verification);
      n.naver_site_verification = metaContent(n.naver_site_verification);
      n.ga_id = n.ga_id.toUpperCase();
      if (n.ga_id && !/^G-[A-Z0-9]+$/.test(n.ga_id)) return '구글 애널리틱스 측정 ID는 G- 로 시작해야 해요.';
      var a = n.adsense_client.replace(/\s/g, '');
      var pm = a.match(/(?:ca-)?pub-(\d{10,20})/);
      if (a && !pm) return '애드센스 게시자 ID는 ca-pub-숫자 모양이에요.';
      n.adsense_client = pm ? 'ca-pub-' + pm[1] : '';
      return null;
    });
  }

  /* ═════════ 변경 기록 ═════════ */
  async function viewHistory(view) {
    view.innerHTML = pageHead('변경 기록', '관리자 화면이나 Claude가 저장한 내용이 순서대로 남아요. 깃허브에 모두 보관되어 있어 필요하면 되돌릴 수 있어요.') +
      '<div class="card veil" id="h-card"><div class="wait"><div class="spinner late" role="status" aria-label="불러오는 중"></div></div></div>';
    var mySeq = routeSeq;
    var list = await gh.req('GET', repo('/commits?sha=' + encodeURIComponent(CFG.branch) + '&per_page=40'));
    if (mySeq !== routeSeq) return;
    var html = list.length ? '<ul class="history">' + list.map(function (c) {
      var d = new Date(c.commit.author.date);
      return '<li><div><div class="h-msg">' + esc(c.commit.message.split('\n')[0]) + '</div><div class="h-meta">' + esc(ago(d)) + ' · ' + esc(d.toLocaleString('ko-KR')) + '</div></div>' +
        '<a href="' + esc(c.html_url) + '" target="_blank" rel="noopener">자세히 ↗</a></li>';
    }).join('') + '</ul>' : '<p class="muted">아직 기록이 없어요.</p>';
    withFonts(html, function () {
      var card = $('#h-card');
      if (mySeq !== routeSeq || !card) return;
      card.innerHTML = html;
      flash(card);
    });
  }

  boot();
})();
