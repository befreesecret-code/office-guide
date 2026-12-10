/* 직장인 생활백서 — 사이트 공통 스크립트 (스크롤 모션, 검색) */

/* 화면 아래쪽에 있는 목록·카드는 스크롤해서 보일 때 차례로 떠올라요 */
(function () {
  'use strict';
  if (!('IntersectionObserver' in window)) return;
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var targets = document.querySelectorAll('.list > li, .menu-card, .related, .notice, .contact-box');
  if (!targets.length) return;
  var io = new IntersectionObserver(function (entries) {
    var k = 0;
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      e.target.style.transitionDelay = (k++ * 70) + 'ms';
      e.target.classList.add('rv-in');
      io.unobserve(e.target);
    });
  }, { rootMargin: '0px 0px -6% 0px' });
  var fold = window.innerHeight;
  Array.prototype.forEach.call(targets, function (el) {
    if (el.getBoundingClientRect().top > fold) { el.classList.add('rv'); io.observe(el); }
  });
})();

(function () {
  'use strict';

  var page = document.getElementById('search-page');
  if (!page) return;

  var input = document.getElementById('search-input');
  var status = document.getElementById('search-status');
  var results = document.getElementById('search-results');
  var params = new URLSearchParams(location.search);
  var q = (params.get('q') || '').trim();
  input.value = q;
  if (!q) { input.focus(); return; }

  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  status.textContent = '찾는 중…';
  fetch(page.getAttribute('data-index'))
    .then(function (r) { return r.json(); })
    .then(function (posts) {
      var words = q.toLowerCase().split(/\s+/).filter(Boolean);
      var hits = posts.map(function (p) {
        var title = (p.title || '').toLowerCase();
        var hay = [p.title, p.desc, p.where, p.text].join(' ').toLowerCase();
        var score = 0;
        for (var i = 0; i < words.length; i++) {
          if (hay.indexOf(words[i]) === -1) return null;
          if (title.indexOf(words[i]) !== -1) score += 3; else score += 1;
        }
        return { p: p, score: score };
      }).filter(Boolean).sort(function (a, b) { return b.score - a.score; });

      status.textContent = '"' + q + '" 검색 결과 ' + hits.length + '개';
      results.innerHTML = hits.map(function (h, i) {
        var p = h.p;
        return '<li class="rise" style="--i:' + Math.min(i, 12) + '"><a class="item" href="' + esc(p.url) + '"><div class="item-txt">' +
          '<span class="item-tag">' + esc(p.where) + '</span>' +
          '<h3 class="item-title"><span>' + esc(p.title) + '</span></h3>' +
          (p.desc ? '<p class="item-desc">' + esc(p.desc) + '</p>' : '') +
          '<span class="item-date">' + esc(p.date) + '</span></div></a></li>';
      }).join('');
      if (!hits.length) {
        results.innerHTML = '<li class="empty">검색 결과가 없어요. 다른 낱말로 찾아보세요.</li>';
      }
    })
    .catch(function () { status.textContent = '검색 목록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.'; });
})();
