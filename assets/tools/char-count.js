/* 글자수 세기 — 공백 포함·제외, 낱말, 줄, 바이트, 원고지 */
OGT.def('char-count', function (el, T) {
  var $ = function (s) { return T.$(s, el); };
  var text = $('[data-text]'), cells = {}, timer = 0;
  T.$$('[data-k]', el).forEach(function (s) { cells[s.getAttribute('data-k')] = s; });
  var enc = window.TextEncoder ? new window.TextEncoder() : null;

  function count() {
    var v = text.value.replace(/\r\n?/g, '\n');
    var chars = Array.from ? Array.from(v) : v.split('');
    var r = {
      all: chars.length,                                              /* 줄바꿈도 공백 1자로 세요 */
      nospace: chars.filter(function (c) { return !/\s/.test(c); }).length,
      words: (v.match(/\S+/g) || []).length,
      lines: v.split('\n').filter(function (l) { return l.trim(); }).length,
      b2: chars.reduce(function (s, c) { return s + (c.charCodeAt(0) < 128 ? 1 : 2); }, 0),
      b3: enc ? enc.encode(v).length : unescape(encodeURIComponent(v)).length,
      paper: Math.ceil(chars.length / 200)
    };
    Object.keys(r).forEach(function (k) { cells[k].textContent = T.num(r[k]); });
    var goal = Math.floor(+$('[data-goal]').value);
    if (goal > 0) {
      var n = r[$('[data-basis]').value], diff = goal - n;
      T.msg(el, diff > 0 ? '목표까지 ' + T.num(diff) + '자 남았어요. (' + Math.floor(n / goal * 100) + '%)' : diff < 0 ? '목표보다 ' + T.num(-diff) + '자 넘었어요.' : '목표 글자수에 딱 맞아요!', diff < 0 ? 'error' : diff === 0 ? 'ok' : '');
    } else T.msg(el, '');
  }
  function soon() { clearTimeout(timer); timer = setTimeout(count, text.value.length > 20000 ? 150 : 0); }
  text.addEventListener('input', soon);
  $('[data-goal]').addEventListener('input', count);
  $('[data-basis]').addEventListener('change', count);
  $('[data-trim]').addEventListener('click', function () {
    text.value = text.value.replace(/\r\n?/g, '\n').split('\n').map(function (l) { return l.replace(/[ \t 　]+/g, ' ').trim(); }).join('\n').replace(/\n{3,}/g, '\n\n').trim();
    count(); T.msg(el, '앞뒤 공백과 겹친 공백, 빈 줄을 정리했어요.', 'ok');
  });
  $('[data-copy]').addEventListener('click', function () {
    var done = function () { T.msg(el, '글을 복사했어요.', 'ok'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text.value).then(done, function () { text.select(); document.execCommand('copy'); done(); });
    else { text.select(); document.execCommand('copy'); done(); }
  });
  $('[data-clear]').addEventListener('click', function () { text.value = ''; count(); text.focus(); });
  count();
  return function () { clearTimeout(timer); };
});
