#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
세후지갑 계산기 — RSS 2.0 피드(rss.xml) 생성 스크립트
================================================================
sitemap.xml 의 모든 URL(계산기 71 + 홈 + guide·about·privacy)을 읽어
각 HTML 파일의 <title>·<meta name="description">·sitemap <lastmod> 로 rss.xml 을 만든다.
  - 최신 글이 앞에 오도록 lastmod 내림차순(같은 날은 sitemap 순서 유지)
  - pubDate·lastBuildDate 는 lastmod 날짜의 09:00:00 +0900 (KST)
  - HTML 엔티티(&amp; 등)는 원래 글자로 되돌린 뒤 XML 규칙대로 다시 이스케이프한다

사용
  python3 tools/build_rss.py           # rss.xml 생성(덮어쓰기)
  python3 tools/build_rss.py --check   # rss.xml 이 최신 상태인지 확인(다르면 exit 1)
"""
import datetime
import email.utils
import html
import os
import re
import sys
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "https://moneylab-kr.github.io/"
SITEMAP = os.path.join(ROOT, "sitemap.xml")
OUT = os.path.join(ROOT, "rss.xml")
KST = datetime.timezone(datetime.timedelta(hours=9))
SM = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
ATOM = "{http://www.w3.org/2005/Atom}"


def read(rel):
    with open(os.path.join(ROOT, rel), "r", encoding="utf-8") as f:
        return f.read()


def page_meta(loc):
    """URL → (로컬 파일, 제목, 설명)"""
    path = loc[len(SITE):] if loc.startswith(SITE) else ""
    rel = path or "index.html"
    text = read(rel)
    m = re.search(r"<title>(.*?)</title>", text, re.S)
    d = re.search(r'<meta name="description" content="([^"]*)"', text)
    if not m or not d:
        raise SystemExit("%s: <title> 또는 meta description 이 없습니다" % rel)
    clean = lambda s: re.sub(r"\s+", " ", html.unescape(s)).strip()
    return rel, clean(m.group(1)), clean(d.group(1))


def rfc822(day):
    dt = datetime.datetime.strptime(day, "%Y-%m-%d").replace(hour=9, tzinfo=KST)
    return email.utils.format_datetime(dt)


def build():
    root = ET.parse(SITEMAP).getroot()
    entries = []
    for order, u in enumerate(root.findall(SM + "url")):
        loc = u.find(SM + "loc").text.strip()
        lm = u.find(SM + "lastmod").text.strip()
        rel, title, desc = page_meta(loc)
        entries.append({"order": order, "loc": loc, "lastmod": lm, "title": title, "desc": desc})
    entries.sort(key=lambda e: (-datetime.date.fromisoformat(e["lastmod"]).toordinal(), e["order"]))

    site_title = "세후지갑 계산기"
    site_desc = next(e["desc"] for e in entries if e["loc"] == SITE)
    latest = max(e["lastmod"] for e in entries)

    ET.register_namespace("atom", ATOM[1:-1])
    rss = ET.Element("rss", {"version": "2.0"})
    ch = ET.SubElement(rss, "channel")
    ET.SubElement(ch, "title").text = site_title
    ET.SubElement(ch, "link").text = SITE
    ET.SubElement(ch, "description").text = site_desc
    ET.SubElement(ch, "language").text = "ko"
    ET.SubElement(ch, "lastBuildDate").text = rfc822(latest)
    ET.SubElement(ch, "generator").text = "moneylab build_rss.py"
    ET.SubElement(ch, ATOM + "link", {
        "rel": "self", "type": "application/rss+xml", "href": SITE + "rss.xml",
    })
    for e in entries:
        it = ET.SubElement(ch, "item")
        ET.SubElement(it, "title").text = e["title"]
        ET.SubElement(it, "link").text = e["loc"]
        ET.SubElement(it, "guid", {"isPermaLink": "true"}).text = e["loc"]
        ET.SubElement(it, "pubDate").text = rfc822(e["lastmod"])
        ET.SubElement(it, "description").text = e["desc"]

    ET.indent(rss, space="  ")
    body = ET.tostring(rss, encoding="unicode")
    return '<?xml version="1.0" encoding="UTF-8"?>\n' + body + "\n", len(entries)


def main():
    xml, n = build()
    ET.fromstring(xml.encode("utf-8"))  # 문법 자체 검증
    if "--check" in sys.argv[1:]:
        cur = read("rss.xml") if os.path.exists(OUT) else ""
        if cur != xml:
            print("rss.xml 이 최신이 아닙니다. python3 tools/build_rss.py 로 다시 만드세요.")
            return 1
        print("rss.xml 최신 상태 · 아이템 %d개" % n)
        return 0
    with open(OUT, "w", encoding="utf-8", newline="\n") as f:
        f.write(xml)
    print("rss.xml 생성 · 아이템 %d개 · %d bytes" % (n, len(xml.encode("utf-8"))))
    return 0


if __name__ == "__main__":
    sys.exit(main())
