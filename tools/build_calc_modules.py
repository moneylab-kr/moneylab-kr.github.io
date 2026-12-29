#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
세후지갑 계산기 — 브라우저용 JS 분할 모듈 빌드 스크립트
================================================================
`assets/calc-core.js`(전체 번들, Node/quickjs 테스트 원본)를 그대로 원본으로 두고,
문장(함수·상수) 단위 의존 그래프를 분석해 브라우저 페이지가 필요한 부분만 로드하도록
`assets/calc/` 아래에 모듈을 생성한다.

생성 파일
  - assets/calc/base.js        : 2개 이상 페이지가 쓰는 공통 유틸·세율 테이블 + 의존성
  - assets/calc/<page>.js      : 계산기 페이지 1개 전용 모듈 (base + 이 파일만 로드)

원칙
  - 계산 로직(문장 원문)은 바꾸지 않는다. 줄 앞뒤 공백·빈 줄·전체 줄 주석만 정리한다.
  - `assets/calc-core.js` 와 `tests/calc.test.js`·`tests/verify_site.py` 는 그대로 호환된다.
  - 페이지별로 실제로 쓰는 `Calc.*` API 와 그 의존성을 빠짐없이 포함한다.

사용
  python3 tools/build_calc_modules.py           # 생성(덮어쓰기)
  python3 tools/build_calc_modules.py --check   # 생성 파일이 최신 상태인지 확인(다르면 exit 1)
"""
import gzip
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CORE = os.path.join(ROOT, "assets", "calc-core.js")
OUT_DIR = os.path.join(ROOT, "assets", "calc")
SHARED_SCRIPTS = {"ui", "card", "share", "share-card", "compare-box", "qr-share", "nav", "calc-core", "retention", "theme", "result-reco"}
MIN_PAGES = 8  # 이 수 이상의 페이지가 쓰면 공통(base) 모듈로 (나머지는 페이지별 모듈에 포함)


def read(rel):
    with open(os.path.join(ROOT, rel), "r", encoding="utf-8") as f:
        return f.read()


# ---------------------------------------------------------------
# 1) calc-core.js 를 최상위 문장 단위로 자른다 (주석·문자열·정규식 인식)
# ---------------------------------------------------------------
def scan_top_level(src, start):
    n = len(src)
    i = start
    stmts = []
    stmt_start = None
    depth = 0
    prev_sig = None  # None | 'lit' | 'id' | 'expr' | 'punct' | 'op' | 'kw'
    while i < n:
        c = src[i]
        if c in " \t\r\n":
            i += 1
            continue
        if src.startswith("//", i):
            j = src.find("\n", i)
            i = n if j < 0 else j + 1
            continue
        if src.startswith("/*", i):
            j = src.find("*/", i + 2)
            if j < 0:
                raise ValueError("unterminated block comment at %d" % i)
            i = j + 2
            continue
        if stmt_start is None:
            stmt_start = i
        if c in "\"'`":
            q = c
            i += 1
            while i < n:
                if src[i] == "\\":
                    i += 2
                    continue
                if src[i] == q:
                    i += 1
                    break
                i += 1
            prev_sig = "lit"
            continue
        if c == "/" and prev_sig in (None, "op", "punct", "kw"):
            j = i + 1
            in_class = False
            while j < n:
                ch = src[j]
                if ch == "\\":
                    j += 2
                    continue
                if ch == "[":
                    in_class = True
                elif ch == "]":
                    in_class = False
                elif ch == "/" and not in_class:
                    j += 1
                    break
                elif ch == "\n":
                    raise ValueError("newline in regex at %d" % j)
                j += 1
            while j < n and src[j].isalpha():
                j += 1
            i = j
            prev_sig = "lit"
            continue
        if c in "({[":
            depth += 1
            i += 1
            prev_sig = "punct"
            continue
        if c in ")}]":
            depth -= 1
            i += 1
            prev_sig = "expr"
            if depth == 0 and c == "}":
                k = i
                while k < n and src[k] in " \t\r\n":
                    k += 1
                if k < n and src[k] == ";":
                    continue
                head = src[stmt_start:i]
                if re.match(r"^(async\s+)?function\b", head):
                    stmts.append((stmt_start, i))
                    stmt_start = None
            continue
        if c == ";" and depth == 0:
            stmts.append((stmt_start, i + 1))
            stmt_start = None
            i += 1
            prev_sig = "punct"
            continue
        if c.isalpha() or c in "_$":
            j = i + 1
            while j < n and (src[j].isalnum() or src[j] in "_$"):
                j += 1
            word = src[i:j]
            prev_sig = "kw" if word in (
                "return", "typeof", "instanceof", "in", "of", "new", "delete", "void",
                "throw", "case", "do", "else", "yield", "await") else "id"
            i = j
            continue
        if c.isdigit():
            j = i + 1
            while j < n and (src[j].isalnum() or src[j] in "._"):
                j += 1
            i = j
            prev_sig = "lit"
            continue
        prev_sig = "op" if c in "=+-*%<>!&|?:~^" else "punct"
        i += 1
    if stmt_start is not None and src[stmt_start:].strip():
        stmts.append((stmt_start, n))
    return stmts


def strip_comments_only(text):
    """주석만 제거(문자열 유지). 조각 사이 공백 검사용."""
    out = []
    i = 0
    n = len(text)
    while i < n:
        c = text[i]
        if text.startswith("//", i):
            j = text.find("\n", i)
            i = n if j < 0 else j
            continue
        if text.startswith("/*", i):
            j = text.find("*/", i + 2)
            i = (j + 2) if j >= 0 else n
            continue
        if c in "\"'`":
            q = c
            i += 1
            while i < n:
                if text[i] == "\\":
                    i += 2
                    continue
                if text[i] == q:
                    i += 1
                    break
                i += 1
            out.append(" ")
            continue
        out.append(c)
        i += 1
    return "".join(out)


def code_tokens(text):
    """문자열·주석을 뺀 식별자 토큰 집합."""
    return set(re.findall(r"[A-Za-z_$][\w$]*", strip_comments_only(text)))


def parse_core():
    src = open(CORE, "r", encoding="utf-8").read()
    m = re.search(r"'use strict';\s*", src)
    body_start = m.end()
    exp = re.search(r"/\* ---------- 내보내기 ---------- \*/", src)
    end_body = exp.start()
    raw_stmts = scan_top_level(src, body_start)
    stmts = []
    for a, b in raw_stmts:
        if b > end_body:
            continue
        t = src[a:b]
        m1 = re.match(r"^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)", t)
        m2 = re.match(r"^var\s+([A-Za-z_$][\w$]*)\s*=", t)
        if not m1 and not m2:
            raise ValueError("알 수 없는 최상위 문장: %r" % t[:120])
        name = m1.group(1) if m1 else m2.group(1)
        kind = "fn" if m1 else "var"
        stmts.append({"name": name, "kind": kind, "src": t, "start": a, "end": b})
    names = [s["name"] for s in stmts]
    if len(set(names)) != len(names):
        dup = sorted({n for n in names if names.count(n) > 1})
        raise ValueError("중복 선언: %s" % dup)

    # 문장 사이(앞·중간·뒤)에는 주석·공백만 있어야 한다 (잘린 코드가 없는지 확인)
    cursor = body_start
    for s in stmts:
        gap = strip_comments_only(src[cursor:s["start"]]).strip()
        if gap:
            raise ValueError("문장 사이에 알 수 없는 코드: %r" % gap[:80])
        cursor = s["end"]
    tail = strip_comments_only(src[cursor:end_body]).strip()
    if tail:
        raise ValueError("본문 끝에 알 수 없는 코드: %r" % tail[:80])

    # 내보내기 표
    em = re.search(r"var Calc = \{\s*(.*?)\n  \};", src, re.S)
    if not em:
        raise ValueError("var Calc = { ... }; 내보내기 표를 찾지 못했습니다")
    exports = []
    for line in em.group(1).split("\n"):
        t = line.strip()
        if not t or t.startswith("//"):
            continue
        mm = re.match(r"^([A-Za-z_$][\w$]*)\s*:\s*(.+?),?\s*$", t)
        if not mm:
            raise ValueError("내보내기 줄 파싱 실패: %r" % t)
        exports.append((mm.group(1), mm.group(2)))

    return src, stmts, exports


# ---------------------------------------------------------------
# 2) 페이지별 필요 API·의존성 계산
# ---------------------------------------------------------------
def detect_calc_pages():
    """계산기 페이지 66개와 페이지 스크립트 파일을 HTML에서 찾는다."""
    pages = {}
    for fn in sorted(os.listdir(ROOT)):
        if not fn.endswith(".html") or fn.startswith("google"):
            continue
        html = read(fn)
        if "assets/ui.js" not in html:
            continue
        scripts = re.findall(r'<script src="assets/([a-z0-9-]+)\.js(?:\?v=\d+)?" defer></script>', html)
        own = [s for s in scripts if s not in SHARED_SCRIPTS]
        if len(own) != 1:
            raise ValueError("%s: 페이지 스크립트를 하나로 특정하지 못함 %s" % (fn, own))
        pages[fn] = "assets/%s.js" % own[0]
    if len(pages) != 66:
        raise ValueError("계산기 페이지가 65개가 아님: %d" % len(pages))
    return pages


def build_model():
    src, stmts, exports = parse_core()
    names = [s["name"] for s in stmts]
    name_set = set(names)
    stmt_by_name = {s["name"]: s for s in stmts}
    for forbidden in ("root", "S", "Calc"):
        if forbidden in name_set:
            raise ValueError("모듈 래퍼 이름과 충돌하는 선언: %s" % forbidden)

    deps = {n: sorted(code_tokens(stmt_by_name[n]["src"]) & name_set - {n}) for n in names}

    def closure(syms):
        seen = set()
        stack = list(syms)
        while stack:
            x = stack.pop()
            if x in seen:
                continue
            seen.add(x)
            stack.extend(deps[x])
        return seen

    export_expr = dict(exports)
    export_syms = {}
    for k, v in exports:
        syms = code_tokens(v) & name_set
        export_syms[k] = syms

    pages = detect_calc_pages()
    page_req = {}
    page_exports = {}
    for page, script in pages.items():
        js = read(script)
        used = sorted(set(re.findall(r"Calc\.([A-Za-z_$][\w$]*)", js)))
        if not used:
            raise ValueError("%s: Calc.* 사용 없음" % page)
        missing = [u for u in used if u not in export_expr]
        if missing:
            raise ValueError("%s: Calc 에 없는 API %s" % (page, missing))
        syms = set()
        for u in used:
            expr_syms = export_syms[u]
            if not expr_syms:
                raise ValueError("%s: %s 는 리터럴 내보내기라 모듈에 담을 수 없음" % (page, u))
            syms |= expr_syms
        page_req[page] = syms
        page_exports[page] = used

    page_closures = {p: closure(syms) for p, syms in page_req.items()}
    usage = {n: sum(1 for p in pages if n in page_closures[p]) for n in names}
    base_syms = closure({n for n in names if usage[n] >= MIN_PAGES})
    page_syms = {p: (page_closures[p] - base_syms) for p in pages}

    return {
        "src": src, "stmts": stmts, "names": names, "stmt_by_name": stmt_by_name,
        "exports": exports, "export_expr": export_expr, "export_syms": export_syms,
        "pages": pages, "page_exports": page_exports, "page_closures": page_closures,
        "usage": usage, "base_syms": base_syms, "page_syms": page_syms,
    }


# ---------------------------------------------------------------
# 3) 안전 축약(줄 앞뒤 공백·빈 줄·전체 줄 주석만 제거)
# ---------------------------------------------------------------
def compact(src):
    out = []
    in_block = False
    for line in src.split("\n"):
        t = line.strip()
        if in_block:
            if "*/" in t:
                in_block = False
                rest = t.split("*/", 1)[1].strip()
                if rest:
                    out.append(rest)
            continue
        if not t:
            continue
        if t.startswith("//"):
            continue
        if t.startswith("/*"):
            if "*/" in t:
                rest = t.split("*/", 1)[1].strip()
                if rest:
                    out.append(rest)
            else:
                in_block = True
            continue
        out.append(t)
    return "\n".join(out)


HEADER = "/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */\n"
WRAP_OPEN = "(function (root) {\n'use strict';\nvar S = root.__ML_CALC__ || (root.__ML_CALC__ = {});\nvar Calc = root.Calc || (root.Calc = {});\n"
WRAP_CLOSE = "})(typeof globalThis !== 'undefined' ? globalThis : this);\n"


def generate():
    model = build_model()
    stmts = model["stmts"]
    names = model["names"]
    stmt_by_name = model["stmt_by_name"]
    exports = model["exports"]
    export_syms = model["export_syms"]
    base_syms = model["base_syms"]
    page_syms = model["page_syms"]
    pages = model["pages"]
    order = {n: i for i, n in enumerate(names)}

    files = {}

    # --- base.js ---
    base_names = sorted(base_syms, key=lambda n: order[n])
    base_code = [compact(stmt_by_name[n]["src"]) for n in base_names]
    base_scope = ["S.%s = %s;" % (n, n) for n in base_names]
    base_export = []
    for k, expr in exports:
        syms = export_syms[k]
        if not syms:
            if k == "version":
                base_export.append("Calc.version = %s;" % expr)
            continue
        if syms <= base_syms:
            base_export.append("Calc.%s = %s;" % (k, expr))
    base_src = (HEADER + WRAP_OPEN + "\n".join(base_code) + "\n" + "\n".join(base_scope)
                + "\n" + "\n".join(base_export) + "\n" + WRAP_CLOSE)
    files["base.js"] = base_src

    # --- 페이지별 모듈 ---
    for page in sorted(pages):
        own = page_syms[page]
        own_names = sorted(own, key=lambda n: order[n])
        own_code = [compact(stmt_by_name[n]["src"]) for n in own_names]
        own_tokens = set()
        for n in own_names:
            own_tokens |= code_tokens(stmt_by_name[n]["src"])
        # 내보내기 식에서 참조하는 base 기호도 별칭 필요
        exp_lines = []
        for k, expr in exports:
            syms = export_syms[k]
            if not syms:
                continue
            if syms <= (base_syms | own) and not (syms <= base_syms):
                exp_lines.append("Calc.%s = %s;" % (k, expr))
                own_tokens |= code_tokens(expr)
        alias_names = sorted((own_tokens & base_syms), key=lambda n: order[n])
        alias_line = "var " + ", ".join("%s = S.%s" % (n, n) for n in alias_names) + ";" if alias_names else ""
        parts = [HEADER, WRAP_OPEN]
        if alias_line:
            parts.append(alias_line + "\n")
        parts.append("\n".join(own_code) + "\n")
        if exp_lines:
            parts.append("\n".join(exp_lines) + "\n")
        parts.append(WRAP_CLOSE)
        files[page[:-5] + ".js"] = "".join(parts)

    return model, files


def main():
    check_only = "--check" in sys.argv[1:]
    model, files = generate()
    os.makedirs(OUT_DIR, exist_ok=True)
    changed = []
    if check_only:
        existing = sorted(f for f in os.listdir(OUT_DIR) if f.endswith(".js"))
        if sorted(files) != existing:
            print("assets/calc 파일 목록이 다릅니다: expected %d, actual %d" % (len(files), len(existing)))
            sys.exit(1)
    for fn, content in sorted(files.items()):
        path = os.path.join(OUT_DIR, fn)
        data = content.encode("utf-8")
        old = None
        if os.path.exists(path):
            with open(path, "rb") as f:
                old = f.read()
        if old != data:
            changed.append(fn)
            if not check_only:
                with open(path, "wb") as f:
                    f.write(data)
    if check_only:
        if changed:
            print("최신이 아닌 모듈 %d개: %s" % (len(changed), ", ".join(changed[:10])))
            sys.exit(1)
        print("assets/calc 모듈 %d개가 calc-core.js 와 최신 상태입니다." % len(files))
        return

    print("generated %d files in assets/calc (changed %d)" % (len(files), len(changed)))
    base_raw = len(files["base.js"].encode("utf-8"))
    print("base.js: %d bytes (gzip %d)" % (base_raw, len(gzip.compress(files["base.js"].encode("utf-8"), 9))))
    rows = []
    for page in sorted(model["pages"]):
        fn = page[:-5] + ".js"
        own_raw = len(files[fn].encode("utf-8"))
        own_gz = len(gzip.compress(files[fn].encode("utf-8"), 9))
        total = base_raw + own_raw
        rows.append((page, own_raw, own_gz, total))
    avg = sum(r[3] for r in rows) // len(rows)
    print("page module raw: min %d · avg-total(base+page) %d · max %d bytes"
          % (min(r[1] for r in rows), avg, max(r[3] for r in rows)))
    for page, own_raw, own_gz, total in sorted(rows, key=lambda r: -r[3])[:8]:
        print("  %-24s own %6d B (gz %5d) · base+own %6d B" % (page, own_raw, own_gz, total))


if __name__ == "__main__":
    main()
