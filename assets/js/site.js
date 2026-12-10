/* 직장인 생활백서 — 사이트 공통 스크립트

   ① 페이지 이동 : 위쪽 메뉴와 바닥글은 그대로 두고, 가운데 본문(#page)만 바꿔 끼워요.
                   새 내용은 글꼴까지 준비된 다음에 보여 줘서, 글자가 바뀌며 흔들리지 않아요.
   ② 스크롤 모션 : 아래쪽 목록이 화면에 들어올 때 차례로 나타나요.
   ③ 검색

   무슨 문제가 생기든(연결 끊김, 사이트가 새로 고쳐짐, 오래된 브라우저 …) 그때는
   "보통의 페이지 이동"으로 넘어가요. 그래서 링크는 언제나 열려요. */
(function (w, d) {
  'use strict';

  var root = d.documentElement;
  var OG = w.OG || (w.OG = { sys: false, css: 0, ready: true, then: function (fn) { fn(); } });
  if (!OG.jump) OG.jump = function (y) { w.scrollTo(0, y); };
  if (!OG.hold) OG.hold = function () {};
  if (!OG.show) OG.show = function () {};

  var BASE = String(w.SITE_BASE || '').replace(/\/+$/, '');
  var VER = root.getAttribute('data-v') || '';
  var page = d.getElementById('page');
  var EASE = 'cubic-bezier(.22, 1, .36, 1)';
  var mq = w.matchMedia ? w.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var hoverable = !!(w.matchMedia && w.matchMedia('(hover: hover) and (pointer: fine)').matches);

  function still() { return !!(mq && mq.matches); }                 /* "움직임 줄이기"를 켰는지 */
  function $(sel, box) { return (box || d).querySelector(sel); }
  function $$(sel, box) { return Array.prototype.slice.call((box || d).querySelectorAll(sel)); }
  function later(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  function idle(fn) { if (w.requestIdleCallback) w.requestIdleCallback(fn, { timeout: 1500 }); else setTimeout(fn, 150); }
  function drop(el) { if (el && el.parentNode) el.parentNode.removeChild(el); }
  function fill(to, from) {                                         /* to 안쪽을 from 안쪽 내용으로 바꿔요 */
    while (to.firstChild) to.removeChild(to.firstChild);
    while (from.firstChild) to.appendChild(from.firstChild);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ═══════════════ 글꼴 ═══════════════
     새 내용을 "안 보이는 자리"에 먼저 놓으면 브라우저가 그 글자에 필요한 글꼴 파일을 받아요.
     다 받은 뒤에 화면에 내놓으면, 기본 글꼴로 잠깐 보였다 바뀌는 일이 없어요. */
  var slow = false;        /* 지난번에 글꼴이 끝내 안 왔으면, 다음에는 오래 기다리지 않아요 */

  function settled(limit) {
    var f = d.fonts;
    if (!f || !f.ready || !f.ready.then) return Promise.resolve(true);
    return new Promise(function (done) {
      var over = false;
      var t = setTimeout(function () { over = true; slow = true; done(false); }, limit);
      function end(v) { if (over) return; over = true; clearTimeout(t); if (v) slow = false; done(v); }
      (function wait() {
        f.ready.then(function () {
          if (over) return;
          void root.offsetHeight;                    /* 방금 받은 글꼴로 다시 배치해 보고, 더 필요한 게 있는지 확인 */
          if (f.status === 'loaded') end(true); else wait();
        }, function () { end(true); });
      })();
    });
  }

  /* 그림은 크기를 알아야 그 아래 글이 밀리지 않아요.
     곧 화면에 보일 자리(위에서 upto 까지)에 있는 그림만, 크기를 알 때까지 잠깐 기다려요. */
  function pictures(box, upto, limit) {
    var top = box.getBoundingClientRect().top;
    var list = $$('img', box).filter(function (im) {
      if (im.complete || im.naturalWidth) return false;
      if (im.getAttribute('loading') === 'lazy') return false;
      if (im.hasAttribute('width') && im.hasAttribute('height')) return false;
      if (im.closest('.item-thumb')) return false;                 /* 자리 크기가 정해져 있는 그림 */
      return im.getBoundingClientRect().top - top < upto;
    });
    if (!list.length) return Promise.resolve(true);
    return new Promise(function (done) {
      var over = false, t = setTimeout(function () { end(false); }, limit), iv = setInterval(look, 30);
      function end(v) { if (over) return; over = true; clearTimeout(t); clearInterval(iv); done(v); }
      function look() {
        for (var i = 0; i < list.length; i++) if (!list[i].complete && !list[i].naturalWidth) return;
        end(true);
      }
      list.forEach(function (im) { im.addEventListener('load', look); im.addEventListener('error', look); });
      look();
    });
  }

  function stage(node, shell) {
    var st = d.createElement('div');
    st.className = 'og-stage wf';
    st.setAttribute('aria-hidden', 'true');
    if (shell) {                                     /* 기기 글꼴로 보던 중이면, 위쪽 메뉴·바닥글 글자에 필요한 글꼴도 함께 준비 */
      $$('.hd, .ft').forEach(function (el) { st.appendChild(el.cloneNode(true)); });
    }
    st.appendChild(node);
    d.body.appendChild(st);
    void st.offsetHeight;
    return st;
  }

  /* ═══════════════ 메뉴 선택 표시 ═══════════════
     위쪽 메뉴 밑줄(.gnb-bar)과 왼쪽 메뉴 표시(.lnb-mark)는 메뉴마다 하나씩 있고,
     선택된 메뉴(.on)의 것만 보여요. 옮길 때는 앞의 표시가 있던 자리에서 미끄러져 와요. */
  var gnb = $('.gnb');

  function parts(pathname) { return pathname.slice(BASE.length).split('/').filter(Boolean); }
  function linkTo(box, pathname) {
    var as = box ? $$('a[href]', box) : [];
    for (var i = 0; i < as.length; i++) if (as[i].pathname === pathname) return as[i];
    return null;
  }
  function linkByHref(box, href) {
    var as = box && href != null ? $$('a[href]', box) : [];
    for (var i = 0; i < as.length; i++) if (as[i].getAttribute('href') === href) return as[i];
    return null;
  }
  function holder(a) { return a.parentNode && a.parentNode.nodeName === 'LI' ? a.parentNode : a; }
  function current(nav) { return nav ? nav.querySelector('a.on, li.on > a') : null; }
  function markOf(a) { return a ? a.querySelector('.gnb-bar, .lnb-mark') : null; }
  function floats(el) { return !!el && w.getComputedStyle(el).position === 'absolute'; }
  function stop(el) { if (el && el.getAnimations) el.getAnimations().forEach(function (x) { x.cancel(); }); }

  function activate(nav, a, slide) {
    if (!nav) return;
    var cur = current(nav);
    if (cur === a) return;
    var from = markOf(cur), to = markOf(a), r0 = null, r1;
    var move = slide && !still() && !d.hidden && !!root.animate;
    if (move && floats(from)) r0 = from.getBoundingClientRect();      /* 지금 보이는 자리 (움직이는 중이면 그 중간 자리) */
    stop(from); stop(to);
    if (cur) holder(cur).classList.remove('on');
    if (a) holder(a).classList.add('on');
    if (!move) return;
    if (floats(to)) {
      r1 = to.getBoundingClientRect();
      if (r0 && r0.width > 0 && r1.width > 0) {
        to.animate([
          { transform: 'translate(' + (r0.left - r1.left) + 'px,' + (r0.top - r1.top) + 'px) scaleX(' + (r0.width / r1.width) + ')' },
          { transform: 'none' }
        ], { duration: 460, easing: EASE });
        return;
      }
      to.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: 'ease-out' });
    }
    if (floats(from) && r0) from.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease-out' });
  }
  function settle(nav) { if (nav) $$('.gnb-bar, .lnb-mark', nav).forEach(stop); }

  /* 지금 화면의 메뉴 상태 (취소했을 때 되돌리려고 기억해 둬요) */
  function menuState() {
    var g = current(gnb), l = current($('.lnb', page));
    return { g: g ? g.getAttribute('href') : null, l: l ? l.getAttribute('href') : null };
  }
  function applyMenu(state, slide) {
    var lnb = $('.lnb', page), g = linkByHref(gnb, state.g), l = linkByHref(lnb, state.l);
    activate(gnb, g, slide);
    if (g) OG.show(gnb, g, slide);
    if (lnb && (l || state.l == null)) {
      activate(lnb, l, slide);
      if (l) OG.show(lnb, holder(l), slide);
    }
  }
  /* 누르는 순간: 주소만 보고 먼저 옮겨 둬요 (/메인메뉴/카테고리/글/) */
  function optimistic(u, slide) {
    var seg = parts(u.pathname), lnb = $('.lnb', page);
    var g = seg[0] ? linkTo(gnb, BASE + '/' + seg[0] + '/') : null;
    activate(gnb, g, slide);
    if (g) OG.show(gnb, g, slide);
    if (!lnb || !seg[0] || !linkTo(lnb, BASE + '/' + seg[0] + '/')) return;   /* 다른 메인메뉴로 가면 왼쪽 메뉴는 통째로 바뀌어요 */
    var l = linkTo(lnb, BASE + '/' + seg.slice(0, 2).join('/') + '/');
    if (l) { activate(lnb, l, slide); OG.show(lnb, holder(l), slide); }
  }
  /* 새 페이지가 왔을 때: 그 페이지에 적힌 대로 정확히 맞춰요 */
  function syncNav(live, fresh, slide) {
    if (!live || !fresh) return;
    var on = current(fresh), a = on ? linkByHref(live, on.getAttribute('href')) : null;
    activate(live, a, slide);
    if (a) OG.show(live, holder(a), slide);
    var x = $$('a[href]', live), y = $$('a[href]', fresh);
    for (var i = 0; i < x.length && i < y.length; i++) {
      if (y[i].hasAttribute('aria-current')) x[i].setAttribute('aria-current', y[i].getAttribute('aria-current'));
      else x[i].removeAttribute('aria-current');
      var e0 = x[i].querySelector('em'), e1 = y[i].querySelector('em');
      if (e0 && e1 && e0.textContent !== e1.textContent) e0.textContent = e1.textContent;
    }
  }
  /* 왼쪽 메뉴가 같은 메뉴인지 (같으면 그대로 두고 본문만 바꿔요) */
  function sameSide(a, b) {
    if (!a || !b) return false;
    var x = $$('.lnb a[href]', a), y = $$('.lnb a[href]', b);
    if (!x.length || x.length !== y.length) return false;
    for (var i = 0; i < x.length; i++) if (x[i].getAttribute('href') !== y[i].getAttribute('href')) return false;
    return true;
  }

  /* ═══════════════ 흰 막 ═══════════════ */
  var veiled = [];
  var VEIL_IN = 110;                                 /* style.css 의 .v-on 시간과 같아요 */

  /* 막이 다 덮일 때까지 기다려요. 정해진 시간만큼이 아니라, 브라우저가 "다 덮었어요" 할 때까지요.
     (컴퓨터가 바쁘면 덮는 움직임이 늦게 시작해서, 시간만 믿으면 덜 덮인 채로 안쪽이 바뀌는 게 비쳐 보여요) */
  function opaque(el) {
    var list = null, now = 0;
    try {
      now = +w.getComputedStyle(el, '::after').opacity;            /* (이렇게 물어보면 덮는 움직임이 지금 시작돼요) */
      list = el.getAnimations({ subtree: true }).filter(function (a) {
        var ef = a.effect;
        return ef && ef.target === el && ef.pseudoElement === '::after' && a.playState !== 'finished' && a.playState !== 'idle';
      });
    } catch (e) { list = null; }
    if (list && !list.length && now >= 0.99) return Promise.resolve();   /* 이미 다 덮여 있어요 */
    if (!list || !list.length) return later(VEIL_IN + 60);               /* 움직임을 알려 주지 않는 브라우저: 넉넉한 시간으로 */
    return Promise.race([
      Promise.all(list.map(function (a) { return a.finished.then(nothing, nothing); })),
      later(600)                                                         /* 다른 탭을 보고 있어 움직임이 멈춘 때를 대비 */
    ]);
  }
  function nothing() {}
  function veilIn(els) {
    veiled.forEach(function (el) { if (els.indexOf(el) < 0) el.classList.remove('v-on'); });
    els.forEach(function (el) { el.classList.add('v-on'); });
    veiled = els.slice();
    return Promise.all(els.map(opaque));
  }
  function veilOut() {
    veiled.forEach(function (el) { el.classList.remove('v-on'); });
    veiled = [];
  }
  function setClass(el, cls) {
    el.className = cls || '';
    if (veiled.indexOf(el) >= 0) el.classList.add('v-on');
  }
  /* 막을 한 번에 덮었다가 부드럽게 걷기 (검색 결과처럼 그 자리에서 내용이 바뀔 때) */
  function flash(el) {
    if (still() || !el) return;
    el.classList.add('v-on', 'v-cut');
    void el.offsetWidth;
    el.classList.remove('v-on', 'v-cut');
  }

  var waitTimer = 0;
  function waitOn() { clearTimeout(waitTimer); waitTimer = setTimeout(function () { root.classList.add('og-wait'); }, 220); }
  function waitOff() { clearTimeout(waitTimer); root.classList.remove('og-wait'); }

  /* ═══════════════ 스크롤 위치 기억 ═══════════════
     뒤로·앞으로 갔을 때, 새로고침했을 때 보던 자리로 돌아가요. */
  var S = {};
  try { S = JSON.parse(w.sessionStorage.getItem('og.scroll') || '{}') || {}; } catch (e) { S = {}; }
  var uidN = 0;
  function uid() { return 'p' + Date.now().toString(36) + (uidN++).toString(36) + Math.random().toString(36).slice(2, 5); }
  function entryId() {
    var s = null;
    try { s = w.history.state; } catch (e) {}
    if (s && s.og) return s.og;
    var id = uid();
    try { w.history.replaceState({ og: id }, '', location.href); } catch (e) {}
    return id;
  }
  function persist() {
    try {
      var keys = Object.keys(S);
      for (var i = 0; i < keys.length - 60; i++) delete S[keys[i]];
      w.sessionStorage.setItem('og.scroll', JSON.stringify(S));
    } catch (e) {}
  }

  /* ═══════════════ 페이지 불러오기 ═══════════════ */
  var cache = {};
  var TTL = 5 * 60 * 1000;

  function get(pathname) {
    var rec = cache[pathname], now = Date.now();
    if (rec && (rec.wait || now - rec.t < TTL)) return rec.wait || Promise.resolve(rec);
    rec = cache[pathname] = { t: now, text: '', path: pathname, wait: null, warm: false };
    rec.wait = w.fetch(pathname, { credentials: 'same-origin', cache: 'no-cache' }).then(function (res) {
      var type = res.headers.get('content-type') || '';
      if (!res.ok || type.indexOf('text/html') < 0) throw new Error('not a page');
      try { rec.path = new URL(res.url).pathname || pathname; } catch (e) {}
      return res.text();
    }).then(function (text) {
      rec.text = text; rec.t = Date.now(); rec.wait = null;
      var keys = Object.keys(cache);
      for (var i = 0; i < keys.length - 40; i++) if (!cache[keys[i]].wait) delete cache[keys[i]];
      return rec;
    }, function (err) {
      if (cache[pathname] === rec) delete cache[pathname];
      throw err;
    });
    return rec.wait;
  }
  function parse(text) { return new w.DOMParser().parseFromString(text, 'text/html'); }

  /* 미리 받아 둔 페이지의 글꼴도 미리 준비해 둬요 (화면에는 전혀 보이지 않아요) */
  function prewarm(rec) {
    if (rec.warm || !d.fonts || !OG.css) return;
    rec.warm = true;
    idle(function () {
      if (busy) { rec.warm = false; return; }
      try {
        var doc = parse(rec.text), np = doc.getElementById('page');
        if (!np || doc.documentElement.getAttribute('data-v') !== VER) return;
        $$('img, picture, source, video, audio, iframe, object, embed, script', np).forEach(drop);
        np = d.adoptNode(np);
        np.removeAttribute('id');
        drop(stage(np, OG.sys));
      } catch (e) {}
    });
  }
  function warm(pathname) {
    return get(pathname).then(function (rec) { prewarm(rec); }, function () {});
  }

  /* 이 링크를 "본문만 바꾸기"로 열 수 있는지. 열 수 없으면 null (브라우저가 평소대로 열어요) */
  function route(a) {
    if (!a || typeof a.href !== 'string') return null;
    if ((a.target && a.target !== '_self') || a.hasAttribute('download')) return null;
    var u;
    try { u = new URL(a.href, location.href); } catch (e) { return null; }
    if (u.origin !== location.origin) return null;
    var p = u.pathname;
    if (p !== BASE + '/' && p.indexOf(BASE + '/') !== 0) return null;                    /* 사이트 밖 */
    var rest = p.slice(BASE.length);
    if (/^\/(admin|assets)(\/|$)/.test(rest)) return null;                               /* 관리자 화면, 파일 */
    if (/\.[a-z0-9]{1,5}$/i.test(rest) && !/\.html?$/i.test(rest)) return null;          /* 그림·PDF 같은 파일 */
    return u;
  }

  /* ═══════════════ 페이지 이동 ═══════════════ */
  var seq = 0;             /* 가장 마지막에 누른 것만 끝까지 가요 */
  var busy = null;         /* 지금 가고 있는 곳 */
  var leaving = false;
  var swapping = false;
  var cur = { id: '', path: location.pathname, search: location.search, menu: { g: null, l: null } };

  function hard(u, pop) {
    leaving = true;
    setTimeout(function () { leaving = false; busy = null; waitOff(); veilOut(); }, 8000);
    if (pop) location.reload(); else location.assign(u.href);
  }

  function navigate(u, opt) {
    opt = opt || {};
    var my = ++seq;
    busy = u.pathname + u.search;
    return run(u, opt, my).then(null, function () {
      if (my === seq) hard(u, opt.pop);
    }).then(function () {
      if (my !== seq || leaving) return;
      busy = null;
      waitOff();
      veilOut();
    });
  }

  function cancel() {
    seq++;
    busy = null;
    waitOff();
    veilOut();
    applyMenu(cur.menu, w.pageYOffset <= 2);
  }

  function footMoves(np, y1) {
    var hd = $('.hd'), ft = $('.ft');
    if (!hd || !ft) return false;
    var hh = hd.getBoundingClientRect().height, fr = ft.getBoundingClientRect();
    var minH = parseFloat(w.getComputedStyle(d.body).minHeight) || w.innerHeight;
    var newH = Math.max(np.getBoundingClientRect().height, minH - hh - fr.height);
    if (Math.abs(newH - page.getBoundingClientRect().height) < 1) return false;
    return fr.top < w.innerHeight || hh + newH - y1 < w.innerHeight;
  }

  var HEAD = 'meta[name="description"], link[rel="canonical"], meta[property^="og:"], meta[name^="twitter:"], script[type="application/ld+json"]';
  function syncHead(doc) {
    $$(HEAD, d.head).forEach(drop);
    $$(HEAD, doc.head).forEach(function (n) { d.head.appendChild(d.importNode(n, true)); });
  }
  /* 글 안에 들어 있는 스크립트는 새로 만들어 넣어야 실행돼요 */
  function runScripts(box) {
    $$('script', box).forEach(function (old) {
      var type = (old.getAttribute('type') || '').toLowerCase();
      if (type && type !== 'module' && type.indexOf('javascript') < 0) return;
      var s = d.createElement('script');
      for (var i = 0; i < old.attributes.length; i++) s.setAttribute(old.attributes[i].name, old.attributes[i].value);
      s.textContent = old.textContent;
      if (old.src) s.async = false;
      old.parentNode.replaceChild(s, old);
    });
  }
  function hashTarget(hash) {
    if (!hash || hash.length < 2) return null;
    var id = hash.slice(1);
    try { id = decodeURIComponent(id); } catch (e) {}
    return d.getElementById(id);
  }

  async function run(u, opt, my) {
    var pop = !!opt.pop;

    /* 같은 페이지 안에서 주소만 바뀌는 경우 (검색어) */
    if (u.pathname === cur.path) {
      if (pop) cur.id = opt.id;
      else {
        S[cur.id] = w.pageYOffset;
        var nid = uid();
        w.history.pushState({ og: nid }, '', u.href);
        cur.id = nid;
      }
      cur.search = u.search;
      if (pop && S[cur.id] != null) OG.jump(S[cur.id]);
      onUrl();
      return;
    }

    if (!pop) optimistic(u, w.pageYOffset <= 2);
    waitOn();

    var rec = await get(u.pathname);
    if (my !== seq) return;

    var doc = parse(rec.text), np = doc.getElementById('page');
    /* 사이트가 그사이 새로 고쳐졌으면(버전이 다르면) 통째로 새로 열어요 */
    if (!np || doc.documentElement.getAttribute('data-v') !== VER) throw new Error('reload');
    np = d.adoptNode(np);
    var to = new URL(u.href);
    if (rec.path && rec.path !== u.pathname) to.pathname = rec.path;

    /* 안 보이는 자리에 놓고 글꼴이 준비되기를 기다려요 */
    var upgrade = OG.sys && OG.css > 0;
    var st = stage(np, upgrade);
    var y1 = pop ? (S[opt.id] || 0) : 0;
    var got = await Promise.all([
      settled(upgrade || slow ? 250 : 1200),
      pictures(np, y1 + w.innerHeight, pop ? 900 : 500)
    ]);
    if (my !== seq) { drop(st); return; }
    upgrade = upgrade && got[0];

    var y0 = w.pageYOffset;
    var keep = !upgrade && sameSide($('.side', page), $('.side', np)) && !!$('.main', page) && !!$('.main', np);
    var full = upgrade || y0 > 2 || y1 > 2 || (!pop && !!to.hash);      /* 화면 위치가 바뀌면 화면 전체를, 아니면 본문만 */
    var fade = (!pop || upgrade) && !still() && !d.hidden;

    if (fade) {
      var els = full ? [d.body] : [keep ? $('.main', page) : page];
      if (!full && footMoves(np, y1)) els.push($('.ft'));
      await veilIn(els);
      if (my !== seq) { drop(st); return; }
    }

    swapping = true;
    try {
      commit(to, doc, np, { pop: pop, id: opt.id, keep: keep, y: y1, upgrade: upgrade, slide: !full });
    } finally {
      swapping = false;
      drop(st);
    }
  }

  function commit(u, doc, np, o) {
    var id = o.pop ? o.id : uid();
    S[cur.id] = w.pageYOffset;
    if (!o.pop) w.history.pushState({ og: id }, '', u.href);
    cur.id = id; cur.path = u.pathname; cur.search = u.search;
    d.title = doc.title;
    syncHead(doc);
    if (o.upgrade) { root.classList.remove('sys'); OG.sys = false; }

    var m0 = $('.main', page), m1 = $('.main', np), box = page;
    if (o.keep && m0 && m1) {
      syncNav($('.lnb', page), $('.lnb', np), o.slide);
      fill(m0, m1);
      setClass(m0, m1.className);
      box = m0;
    } else {
      fill(page, np);
    }
    setClass(page, np.className);
    syncNav(gnb, $('.gnb', doc), o.slide);
    if (!o.slide) { settle(gnb); settle($('.lnb', page)); }
    cur.menu = menuState();
    runScripts(box);

    var y = o.y, t = o.pop ? null : hashTarget(u.hash);
    if (t) y = Math.max(0, t.getBoundingClientRect().top + w.pageYOffset);
    OG.jump(y);
    OG.hold(o.pop ? y : 0);
    S[id] = y;
    persist();

    /* 글자판·화면읽기 프로그램이 새 내용부터 이어 가도록 */
    try { page.focus({ preventScroll: true }); } catch (e) {}
    if (Math.abs(w.pageYOffset - y) > 1) OG.jump(y);
    announce(d.title);

    initPage();
    clearTimeout(warmTimer);
    warmTimer = setTimeout(warmMenus, 900);
  }

  var live = null;
  function announce(text) {
    if (!live) {
      live = d.createElement('div');
      live.className = 'og-live';
      live.setAttribute('role', 'status');
      live.setAttribute('aria-live', 'polite');
      d.body.appendChild(live);
    }
    live.textContent = '';
    setTimeout(function () { live.textContent = text; }, 80);
  }

  function toTop() {
    try { w.scrollTo({ top: 0, behavior: still() ? 'auto' : 'smooth' }); } catch (e) { w.scrollTo(0, 0); }
  }

  /* ═══════════════ ② 스크롤 모션 ═══════════════ */
  var io = null;
  function initReveal() {
    if (io) { io.disconnect(); io = null; }
    if (!('IntersectionObserver' in w) || still() || !page) return;
    var items = $$('.list > li, .menu-card, .notice, .contact-box', page);
    if (!items.length) return;
    var fold = w.innerHeight;
    io = new w.IntersectionObserver(function (entries) {
      var k = 0;
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        en.target.style.setProperty('--d', (k++ * 60) + 'ms');
        en.target.classList.add('rv-in');
        io.unobserve(en.target);
      });
    }, { rootMargin: '0px 0px -6% 0px' });
    items.forEach(function (el) {
      if (el.getBoundingClientRect().top > fold) { el.classList.add('rv'); io.observe(el); }
    });
  }

  /* ═══════════════ ③ 검색 ═══════════════ */
  var searchSeq = 0, searchIndex = null;
  function loadIndex(url) {
    if (!searchIndex) {
      searchIndex = w.fetch(url).then(function (r) { if (!r.ok) throw new Error('index'); return r.json(); });
      searchIndex.then(null, function () { searchIndex = null; });
    }
    return searchIndex;
  }
  function initSearch() {
    var box = d.getElementById('search-page');
    if (!box) return;
    var input = d.getElementById('search-input');
    var status = d.getElementById('search-status');
    var results = d.getElementById('search-results');
    var form = $('form', box);
    if (!input || !status || !results) return;

    if (form && !form.ogBound) {
      form.ogBound = true;
      form.addEventListener('submit', function (e) {
        if (!smooth) return;                         /* 본문만 바꾸기를 못 쓰면 평소처럼 페이지를 새로 열어요 */
        e.preventDefault();
        var q = input.value.trim(), u = new URL(location.href);
        u.search = q ? '?q=' + encodeURIComponent(q) : '';
        u.hash = '';
        if (u.search === cur.search) show();
        else navigate(u);
      });
    }

    function show() {
      var my = ++searchSeq;
      var q = (new URLSearchParams(location.search).get('q') || '').trim();
      if (input.value.trim() !== q) input.value = q;
      if (!q) {
        status.textContent = '';
        results.innerHTML = '';
        if (d.activeElement === d.body || d.activeElement === page) { try { input.focus({ preventScroll: true }); } catch (e) {} }
        return;
      }
      var slowT = setTimeout(function () { if (my === searchSeq) status.textContent = '찾는 중…'; }, 400);
      loadIndex(box.getAttribute('data-index')).then(function (posts) {
        clearTimeout(slowT);
        if (my !== searchSeq) return;
        var words = q.toLowerCase().split(/\s+/).filter(Boolean);
        var hits = posts.map(function (p) {
          var title = (p.title || '').toLowerCase();
          var hay = [p.title, p.desc, p.where, p.text].join(' ').toLowerCase();
          var score = 0;
          for (var i = 0; i < words.length; i++) {
            if (hay.indexOf(words[i]) === -1) return null;
            score += title.indexOf(words[i]) !== -1 ? 3 : 1;
          }
          return { p: p, score: score };
        }).filter(Boolean).sort(function (a, b) { return b.score - a.score; });

        var text = '"' + q + '" 검색 결과 ' + hits.length + '개';
        var html = hits.map(function (h) {
          var p = h.p;
          return '<li><a class="item" href="' + esc(p.url) + '"><div class="item-txt">' +
            '<span class="item-tag">' + esc(p.where) + '</span>' +
            '<h2 class="item-title"><span>' + esc(p.title) + '</span></h2>' +
            (p.desc ? '<p class="item-desc">' + esc(p.desc) + '</p>' : '') +
            '<span class="item-date">' + esc(p.date) + '</span></div></a></li>';
        }).join('') || '<li class="empty">검색 결과가 없어요. 다른 낱말로 찾아보세요.</li>';

        /* 결과 글자에 필요한 글꼴을 먼저 준비한 다음 보여 줘요 */
        var tmp = d.createElement('div');
        tmp.innerHTML = '<p class="search-status"></p><ul class="list">' + html + '</ul>';
        tmp.firstChild.textContent = text;
        var st = stage(tmp, false);
        settled(600).then(function () {
          drop(st);
          if (my !== searchSeq) return;
          status.textContent = text;
          results.innerHTML = html;
          flash(results);
        });
      }).then(null, function () {
        clearTimeout(slowT);
        if (my === searchSeq) status.textContent = '검색 목록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';
      });
    }
    box.ogShow = show;
    show();
  }
  /* 페이지는 그대로인데 주소(검색어)만 바뀌었을 때 */
  function onUrl() {
    var box = d.getElementById('search-page');
    if (box && box.ogShow) box.ogShow();
  }

  function initPage() {
    try { initReveal(); } catch (e) {}
    try { initSearch(); } catch (e) {}
  }

  /* ═══════════════ 시작 ═══════════════ */
  var smooth = !!(page && w.history && w.history.pushState && w.fetch && w.DOMParser && w.Promise && w.URL &&
                  root.getAttribute('data-nav') !== 'off');
  var warmTimer = 0;

  function warmMenus() {
    var c = w.navigator.connection;
    if (!smooth || !hoverable || (c && (c.saveData || /2g/.test(c.effectiveType || '')))) return;
    var list = [], seen = {};
    $$('.gnb a[href], .lnb a[href]').forEach(function (a) {
      var u = route(a);
      if (u && u.pathname !== cur.path && !seen[u.pathname]) { seen[u.pathname] = 1; list.push(u.pathname); }
    });
    (function next() {
      if (!list.length) return;
      var p = list.shift();
      idle(function () { warm(p).then(next); });
    })();
  }

  if (!smooth) {
    OG.then(initPage);
    return;
  }

  cur.id = entryId();
  cur.menu = menuState();
  try { w.history.scrollRestoration = 'manual'; } catch (e) {}

  /* 링크 누르기 */
  d.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    var u = route(a);
    if (!u) return;
    var here = u.pathname === cur.path && u.search === cur.search;
    if (here && u.hash) {                            /* 같은 글 안의 다른 위치: 브라우저가 알아서 옮겨요 */
      hashFrom = { id: cur.id, y: w.pageYOffset };   /* (뒤로 왔을 때 돌아올 자리만 적어 둬요) */
      return;
    }
    e.preventDefault();
    if (here) { if (busy) cancel(); else toTop(); return; }       /* 지금 보는 메뉴를 또 누르면 맨 위로 */
    if (busy === u.pathname + u.search) return;                   /* 같은 링크를 연달아 눌렀을 때 */
    navigate(u);
  });

  /* 글 안의 목차 링크(#…)를 눌러 생긴 새 방문 기록에 이름표 붙이기 */
  var hashFrom = null;
  function tagEntry() {
    if (hashFrom && hashFrom.id === cur.id) S[cur.id] = hashFrom.y;
    hashFrom = null;
    cur.id = entryId();
  }
  w.addEventListener('hashchange', function () {
    var s = null;
    try { s = w.history.state; } catch (e) {}
    if (!(s && s.og) && location.pathname === cur.path) tagEntry();
  });

  /* 뒤로·앞으로 */
  w.addEventListener('popstate', function () {
    var had = false;
    try { had = !!(w.history.state && w.history.state.og); } catch (e) {}
    var u = new URL(location.href);
    if (u.pathname === cur.path) {
      /* 같은 페이지 안에서의 이동 (글 안의 목차 링크, 검색어) */
      if (busy) cancel();
      var changed = u.search !== cur.search;
      if (had) { hashFrom = null; cur.id = entryId(); } else tagEntry();
      var id = cur.id;
      cur.search = u.search;
      if (had && S[id] != null) OG.jump(S[id]);
      if (changed) onUrl();
      return;
    }
    hashFrom = null;
    navigate(u, { pop: true, id: entryId() });
  });

  /* 스크롤 위치 기억 */
  var scrollTick = 0;
  w.addEventListener('scroll', function () {
    if (scrollTick) return;
    scrollTick = w.requestAnimationFrame(function () { scrollTick = 0; if (!swapping) S[cur.id] = w.pageYOffset; });
  }, { passive: true });
  w.addEventListener('pagehide', function () { if (!swapping) S[cur.id] = w.pageYOffset; persist(); });
  d.addEventListener('visibilitychange', function () { if (d.hidden) persist(); });
  w.addEventListener('pageshow', function (e) {
    if (!e.persisted) return;                        /* 다른 사이트에 갔다가 뒤로 돌아왔을 때 흔적 지우기 */
    leaving = false; busy = null; waitOff(); veilOut();
  });

  /* 마우스를 올리거나 손가락을 댄 링크는 미리 받아 둬요 (누르면 바로 열리게) */
  var hoverTimer = 0;
  function near(e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    var u = route(a);
    return u && u.pathname !== cur.path ? u.pathname : null;
  }
  d.addEventListener('mouseover', function (e) {
    var p = near(e);
    clearTimeout(hoverTimer);
    if (p) hoverTimer = setTimeout(function () { warm(p); }, 65);
  }, { passive: true });
  d.addEventListener('touchstart', function (e) { var p = near(e); if (p) warm(p); }, { passive: true });
  d.addEventListener('focusin', function (e) { var p = near(e); if (p) warm(p); });

  OG.then(function () {
    initPage();
    warmTimer = setTimeout(warmMenus, 1200);
  });
})(window, document);
