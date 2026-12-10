/* 직장인 생활백서 — 사이트 공통 스크립트 (검색) */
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
      results.innerHTML = hits.map(function (h) {
        var p = h.p;
        return '<li><a class="item" href="' + esc(p.url) + '"><div class="item-txt">' +
          '<span class="item-tag">' + esc(p.where) + '</span>' +
          '<h3 class="item-title">' + esc(p.title) + '</h3>' +
          (p.desc ? '<p class="item-desc">' + esc(p.desc) + '</p>' : '') +
          '<span class="item-date">' + esc(p.date) + '</span></div></a></li>';
      }).join('');
      if (!hits.length) {
        results.innerHTML = '<li class="empty">검색 결과가 없어요. 다른 낱말로 찾아보세요.</li>';
      }
    })
    .catch(function () { status.textContent = '검색 목록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.'; });
})();
