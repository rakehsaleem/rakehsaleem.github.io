#!/usr/bin/env python3
"""Fetch the latest Substack posts into assets/blog.json.

Runs daily via GitHub Actions (.github/workflows/blog.yml) and from
scripts/local_scholar_update.ps1. Uses only the Python standard library.
If the feed can't be read, the script exits non-zero and the previous
blog.json is kept. The file only changes when the posts do.
"""
import html
import json
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime

SITE = "https://rakeh.substack.com"
OUT = "assets/blog.json"
MAX_POSTS = 6
WORDS_PER_MINUTE = 240
CONTENT = "{http://purl.org/rss/1.0/modules/content/}encoded"

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/124.0 Safari/537.36"
    ),
    "Accept": "application/rss+xml, application/xml;q=0.9, */*;q=0.8",
}


def plain(text):
    text = html.unescape(re.sub(r"<[^>]+>", " ", text or ""))
    return re.sub(r"\s+", " ", text).strip()


def cover(url):
    """Ask Substack's image CDN for a card-sized copy of the cover."""
    m = re.search(r"/(https%3A%2F%2F.+)$", url or "")
    if not m:
        return url if (url or "").startswith("https://") else None
    return "https://substackcdn.com/image/fetch/w_848,c_limit,f_auto,q_auto:good/" + m.group(1)


def main() -> int:
    req = urllib.request.Request(SITE + "/feed", headers=HEADERS)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            root = ET.fromstring(resp.read())
    except Exception as exc:  # noqa: BLE001
        print(f"could not read the Substack feed: {exc}", file=sys.stderr)
        return 1

    posts = []
    for item in root.iter("item"):
        title, link = plain(item.findtext("title")), (item.findtext("link") or "").strip()
        if not title or not link.startswith("https://"):
            continue
        enclosure = item.find("enclosure")
        words = len(plain(item.findtext(CONTENT)).split())
        posts.append(
            {
                "title": title,
                "url": link,
                "excerpt": plain(item.findtext("description")),
                "date": parsedate_to_datetime(item.findtext("pubDate")).strftime("%Y-%m-%d"),
                "minutes": max(1, round(words / WORDS_PER_MINUTE)),
                "image": cover(enclosure.get("url")) if enclosure is not None else None,
            }
        )
    if not posts:
        print("the feed had no posts; keeping the previous file", file=sys.stderr)
        return 1

    posts.sort(key=lambda p: p["date"], reverse=True)
    with open(OUT, "w", encoding="utf-8", newline="\n") as fh:
        json.dump({"posts": posts[:MAX_POSTS]}, fh, indent=2, ensure_ascii=False)
        fh.write("\n")
    print(f"wrote {OUT}: {len(posts[:MAX_POSTS])} post(s), latest: {posts[0]['title']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
