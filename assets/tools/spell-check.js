/* 맞춤법 검사 (AI) — 고친 곳을 지운 글자·넣은 글자로 보여 주고, 까닭을 표로 */
OGT.def('spell-check', function (el, T) {
  var $ = function (s) { return T.$(s, el); };
  var out = $('[data-out]'), table = $('[data-table]'), corrected = '';
  var ui = T.aiTool(el, {
    max: 3000, busy: '맞춤법을 검사하고 있어요…',
    payload: function (text) { return { tool: 'spell-check', text: text }; },
    show: function (j, text) {
      var r = j.result || {}, ch = r.changes || [];
      corrected = String(r.corrected || text);
      return T.vendor(el, 'diff.min.js', 'Diff').then(function (D) {
        out.innerHTML = '';
        var parts = D.diffWordsWithSpace(text, corrected), n = 0;
        parts.forEach(function (p) {
          if (p.added || p.removed) n++;
          out.appendChild(p.added ? T.h('ins', { text: p.value }) : p.removed ? T.h('del', { text: p.value }) : document.createTextNode(p.value));
        });
        var tb = table.tBodies[0]; tb.innerHTML = '';
        ch.forEach(function (c) {
          tb.appendChild(T.h('tr', {}, [T.h('td', {}, [T.h('del', { text: c.before })]), T.h('td', {}, [T.h('ins', { text: c.after })]), T.h('td', { text: c.reason })]));
        });
        table.hidden = !ch.length;
        var same = corrected === text;
        $('[data-sum]').textContent = same ? '고칠 곳을 찾지 못했어요.' : T.num(ch.length || n) + '군데를 고쳤어요. 빨간 줄은 지운 글자, 초록 줄은 넣은 글자예요.';
        $('[data-copy]').disabled = $('[data-use]').disabled = same;
        T.msg(el, '');
      });
    }
  });
  $('[data-copy]').addEventListener('click', function () { T.copy(el, corrected, '고친 글을 복사했어요.'); });
  $('[data-use]').addEventListener('click', function () { ui.ta.value = corrected; ui.count(); T.msg(el, '고친 글로 바꿨어요.', 'ok'); });
});
