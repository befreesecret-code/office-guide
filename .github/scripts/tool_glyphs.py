#!/usr/bin/env python3
"""도구 화면의 '나중에 나오는 글자'(.tool-glyphs)를 다시 만들어요.

  python3 .github/scripts/tool_glyphs.py quote contract sign

assets/tools/<id>.js 의 따옴표 글('…')에 들어 있는 한글·기호를 모두 모아
_includes/tools/<id>.html 의 마지막 <span class="tool-glyphs" …>…</span> 안에 적어요.
글꼴(프리텐다드)이 그 글자 조각을 미리 받아 두어서, 알림 글이 나올 때 글자가 바뀌어 보이지 않아요 (CLAUDE.md "화면 이동·움직임").
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'


def glyphs(js: str) -> str:
    code = re.sub(r'/\*.*?\*/', '', js, flags=re.S)
    code = re.sub(r'(?m)^\s*//.*$', '', code)
    chars = set()
    for lit in re.findall(r"'((?:[^'\\\n]|\\.)*)'", code):
        chars.update(ch for ch in lit if ord(ch) > 127 and not ch.isspace())
    return BASE + ' ' + ''.join(sorted(chars))


def main(ids):
    for tid in ids:
        js = (ROOT / 'assets' / 'tools' / f'{tid}.js').read_text(encoding='utf-8')
        page = ROOT / '_includes' / 'tools' / f'{tid}.html'
        html = page.read_text(encoding='utf-8')
        pat = re.compile(r'(<span class="tool-glyphs" aria-hidden="true">)(.*?)(</span>)(?![\s\S]*tool-glyphs)', re.S)
        if not pat.search(html):
            sys.exit(f'{page}: <span class="tool-glyphs" aria-hidden="true"> 가 없어요')
        g = glyphs(js)
        html = pat.sub(lambda m: m.group(1) + g + m.group(3), html)
        page.write_text(html, encoding='utf-8')
        print(f'{tid}: {len(g)} 글자')


if __name__ == '__main__':
    main(sys.argv[1:] or ['quote'])
