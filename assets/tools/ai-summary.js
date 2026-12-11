/* 문서 요약 (AI) */
OGT.def('ai-summary', function (el, T) {
  var $ = function (s) { return T.$(s, el); };
  var out = $('[data-out]');
  T.aiTool(el, {
    max: 8000, busy: '요약하고 있어요…',
    payload: function (text) { return { tool: 'ai-summary', text: text, opts: { style: $('[data-style]').value } }; },
    show: function (j) {
      out.textContent = String(j.result || '');
      T.msg(el, j.cut ? '답이 길어서 중간에 끊겼어요. 글을 나눠서 다시 해 보세요.' : '요약했어요.', j.cut ? 'error' : 'ok');
    }
  });
  $('[data-copy]').addEventListener('click', function () { T.copy(el, out.textContent, '요약을 복사했어요.'); });
});
