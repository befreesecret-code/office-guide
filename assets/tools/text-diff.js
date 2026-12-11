/* 문서 비교 — 두 글에서 바뀐 곳 찾기 */
OGT.def('text-diff', function (el, T) {
  var $ = function (s) { return T.$(s, el); };
  var a = $('[data-a]'), b = $('[data-b]'), out = $('[data-out]'), after = $('[data-after]'), D = null;
  var go = $('[data-go]');
  go.disabled = true;
  T.vendor(el, 'diff.min.js', 'Diff').then(function (x) { D = x; go.disabled = false; }, function () { T.msg(el, '도구를 불러오지 못했어요. 새로고침해 주세요.', 'error'); });

  function run() {
    if (!D) return;
    var x = a.value.replace(/\r\n?/g, '\n'), y = b.value.replace(/\r\n?/g, '\n');
    if (!x && !y) { T.msg(el, '두 칸에 글을 넣어 주세요.', 'error'); after.hidden = true; return; }
    var unit = $('[data-unit]').value;
    var parts = unit === 'lines' ? D.diffLines(x, y) : unit === 'words' ? D.diffWordsWithSpace(x, y) : D.diffChars(x, y);
    if (unit !== 'lines') parts = tidy(parts);
    var add = 0, del = 0, spots = 0, prev = null;
    out.innerHTML = '';
    parts.forEach(function (p) {
      var len = Array.from(p.value).length;
      if (p.added) add += len; if (p.removed) del += len;
      var changed = p.added || p.removed;
      if (changed && !prev) spots++;
      prev = changed;
      out.appendChild(p.added ? T.h('ins', { text: p.value }) : p.removed ? T.h('del', { text: p.value }) : d.createTextNode(p.value));
    });
    after.hidden = false;
    var same = !add && !del;
    $('[data-sum]').textContent = same ? '두 글이 똑같아요.' : '바뀐 곳 ' + T.num(spots) + '군데 · 넣은 글자 ' + T.num(add) + '자 · 지운 글자 ' + T.num(del) + '자';
    T.msg(el, '');
  }
  /* 바뀐 곳 사이에 낀 아주 짧은 같은 글자(2자 이하)는 묶어서 '지운 것 → 넣은 것' 한 덩어리로 보여 줘요.
     예: 1,000,000 → 1,500,000 을 "000 지움, 500 넣음" 으로 (글자 단위 비교는 조각조각 나뉘어 읽기 어려워요) */
  function tidy(parts) {
    var res = [], i = 0;
    while (i < parts.length) {
      if (!parts[i].added && !parts[i].removed) { res.push(parts[i]); i++; continue; }
      var j = i, rm = '', ad = '';
      while (j < parts.length) {
        var p = parts[j];
        if (p.added) ad += p.value;
        else if (p.removed) rm += p.value;
        else if (Array.from(p.value).length <= 2 && !/\n/.test(p.value) && j + 1 < parts.length) { rm += p.value; ad += p.value; }
        else break;
        j++;
      }
      /* 끝에 붙은 같은 글자는 다시 떼어 내요 */
      var tail = '', ra = Array.from(rm), aa = Array.from(ad);
      while (ra.length && aa.length && ra[ra.length - 1] === aa[aa.length - 1]) { tail = ra.pop() + tail; aa.pop(); }
      rm = ra.join(''); ad = aa.join('');
      if (rm) res.push({ removed: true, value: rm });
      if (ad) res.push({ added: true, value: ad });
      if (tail) res.push({ value: tail });
      i = j;
    }
    return res;
  }
  var d = document;
  go.addEventListener('click', run);
  $('[data-unit]').addEventListener('change', function () { if (!after.hidden) run(); });
  $('[data-swap]').addEventListener('click', function () { var t = a.value; a.value = b.value; b.value = t; if (!after.hidden) run(); });
  $('[data-clear]').addEventListener('click', function () { a.value = b.value = ''; after.hidden = true; T.msg(el, ''); });
});
