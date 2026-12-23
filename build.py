#!/usr/bin/env python3
"""Inline the styles and scripts of index.html into dist/html_paint.html."""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "dist" / "html_paint.html"


def read(name):
    return (ROOT / name).read_text(encoding="utf-8").strip()


def style(match):
    return f"<style>\n{read(match[1])}\n</style>"


def script(match):
    code = read(match[1])
    # these sequences would end or alter the surrounding <script> element
    if re.search(r"</script|<!--", code, re.I):
        raise SystemExit(f"{match[1]}: contains '</script' or '<!--', cannot be inlined")
    return f"<script>\n{code}\n</script>"


html = read("index.html")
html = re.sub(r'<link rel="stylesheet" href="([^"]+)">', style, html)
html = re.sub(r'<script src="([^"]+)"></script>', script, html)
if re.search(r'<script src=|<link rel="stylesheet"', html):
    raise SystemExit("index.html: a style or script was not inlined")

OUT.parent.mkdir(exist_ok=True)
OUT.write_text(html + "\n", encoding="utf-8", newline="\n")
print(f"{OUT.relative_to(ROOT)}: {OUT.stat().st_size // 1024} KB")
