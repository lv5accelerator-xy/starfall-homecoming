#!/usr/bin/env python3
"""重新生成居民来信用的楷体子集（霞鹜文楷 LXGW WenKai Regular，SIL OFL 1.1）。

用法：
  pip install fonttools brotli
  npm pack lxgw-wenkai-webfont && tar xzf lxgw-wenkai-webfont-*.tgz
  python3 scripts/build-letter-font.py package/

源字体来自 npm 包 lxgw-wenkai-webfont（上游 https://github.com/lxgw/LxgwWenKai ）。
包里的 Regular 被切成很多小块；脚本只挑出来信、闲谈、请求里真正出现的字
（scripts/letter-chars.cjs），从各块里裁出来合并成一个 woff2，
并把字表写进 v3/assets/fonts/lxgw-wenkai-letter.txt 供测试核对。
新增居民文案后重新运行即可；子集外的字会回退到系统楷体或宋体。
"""
import os, re, subprocess, sys, tempfile
from fontTools.ttLib import TTFont
from fontTools import subset
from fontTools.merge import Merger
import logging
logging.getLogger("fontTools").setLevel(logging.ERROR)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTS = os.path.join(ROOT, "v3", "assets", "fonts")
OUT = os.path.join(FONTS, "lxgw-wenkai-letter.woff2")
CHARS = os.path.join(FONTS, "lxgw-wenkai-letter.txt")

def ranges(spec):
    for part in spec.split(","):
        part = part.strip().lower().removeprefix("u+")
        a, _, b = part.partition("-")
        yield int(a, 16), int(b or a, 16)

def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    pkg = sys.argv[1]
    chars = subprocess.run(["node", os.path.join(ROOT, "scripts", "letter-chars.cjs")], check=True, capture_output=True, text=True).stdout
    need = {ord(c) for c in chars}
    css = open(os.path.join(pkg, "lxgwwenkai-regular.css"), encoding="utf-8").read()
    blocks = re.findall(r"src: url\('\./(files/[^']+)'\).*?unicode-range: ([^;\n}]+)", css, re.S)
    picked = []
    for path, spec in blocks:
        cover = {cp for a, b in ranges(spec) for cp in range(a, b + 1)} & need
        if cover:
            picked.append((path, cover))
    with tempfile.TemporaryDirectory() as tmp:
        parts = []
        for i, (path, cover) in enumerate(picked):
            font = TTFont(os.path.join(pkg, path))
            opts = subset.Options()
            opts.layout_features = ["kern", "palt", "vert"]
            opts.name_IDs = ["*"]
            opts.notdef_outline = True
            sub = subset.Subsetter(opts)
            sub.populate(unicodes=sorted(cover))
            sub.subset(font)
            font.flavor = None
            p = os.path.join(tmp, f"{i}.ttf")
            font.save(p)
            parts.append(p)
        merged = Merger().merge(parts)
        merged.flavor = "woff2"
        merged.save(OUT)
    got = set(TTFont(OUT).getBestCmap())
    missing = sorted(need - got)
    with open(CHARS, "w", encoding="utf-8") as f:
        f.write("".join(chr(c) for c in sorted(need & got)))
    print(OUT, os.path.getsize(OUT), "bytes;", len(need & got), "chars; missing", "".join(map(chr, missing)) or "none")

if __name__ == "__main__":
    main()
