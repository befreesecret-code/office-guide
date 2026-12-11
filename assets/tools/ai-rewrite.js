/* 문장 다듬기 (AI) */
OGT.def('ai-rewrite', function (el, T) {
  var $ = function (s) { return T.$(s, el); };
  var out = $('[data-out]');
  var ui = T.aiTool(el, {
    max: 2000, busy: '다듬고 있어요…',
    payload: function (text) { return { tool: 'ai-rewrite', text: text, opts: { style: $('[data-style]').value } }; },
    show: function (j) {
      out.textContent = String(j.result || '');
      T.msg(el, j.cut ? '답이 길어서 중간에 끊겼어요. 글을 나눠서 다시 해 보세요.' : '다듬었어요.', j.cut ? 'error' : 'ok');
    }
  });
  $('[data-copy]').addEventListener('click', function () { T.copy(el, out.textContent, '다듬은 글을 복사했어요.'); });
  $('[data-again]').addEventListener('click', function () { ui.run(); });
});
