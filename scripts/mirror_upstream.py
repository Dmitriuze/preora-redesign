#!/usr/bin/env python3
"""Create a read-only static snapshot of the public Preora site for audit purposes.

This script only performs anonymous GET requests. It does not submit forms, call
admin endpoints, or modify the live site. All data stays inside the workspace.
"""
from __future__ import annotations

import hashlib
import json
import re
import sys
import time
from collections import deque
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urldefrag, urljoin, urlparse
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "upstream" / "site"
ORIGIN = "https://www.preora.com"
HOSTS = {"www.preora.com", "preora.com"}
USER_AGENT = "PreoraRedesignAudit/1.0 (static snapshot; contact: workspace owner)"
MAX_PAGES = 60
MAX_ASSETS = 500

session = __import__("urllib.request", fromlist=["build_opener"]).build_opener()
opener = __import__("urllib.request", fromlist=["build_opener"]).build_opener()
session.addheaders = [("User-Agent", USER_AGENT)]


class PageParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.links: list[str] = []
        self.assets: list[str] = []
        self.title = ""
        self._in_title = False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        values = dict(attrs)
        if tag == "title":
            self._in_title = True
        if tag == "a" and values.get("href"):
            self.links.append(values["href"] or "")
        if tag in {"img", "script", "source", "video", "audio"}:
            for key in ("src", "poster", "data-src"):
                if values.get(key):
                    self.assets.append(values[key] or "")
            if values.get("srcset"):
                for part in values["srcset"].split(","):
                    self.assets.append(part.strip().split(" ")[0])
        if tag == "link" and values.get("href"):
            rel = (values.get("rel") or "").lower()
            if any(word in rel for word in ("stylesheet", "icon", "preload", "font", "manifest")):
                self.assets.append(values["href"] or "")

    def handle_endtag(self, tag: str) -> None:
        if tag == "title":
            self._in_title = False

    def handle_data(self, data: str) -> None:
        if self._in_title:
            self.title += data


def local_path(url: str) -> Path:
    parsed = urlparse(url)
    rel = parsed.path.lstrip("/")
    if not rel:
        rel = "index.html"
    elif rel.endswith("/"):
        rel += "index.html"
    elif "." not in Path(rel).name:
        rel += "/index.html"
    target = (SITE / rel).resolve()
    if SITE.resolve() not in target.parents and target != SITE.resolve():
        raise ValueError(f"Refusing path outside mirror: {url}")
    return target


def normalize(url: str, base: str = ORIGIN) -> str | None:
    if not url:
        return None
    absolute, _ = urldefrag(urljoin(base, url.strip()))
    parsed = urlparse(absolute)
    if parsed.scheme not in {"http", "https"}:
        return None
    if parsed.netloc.lower() not in HOSTS:
        return None
    cleaned = parsed._replace(query="", fragment="", netloc="www.preora.com")
    return cleaned.geturl()


def fetch(url: str) -> bytes:
    req = Request(url, headers={"User-Agent": USER_AGENT, "Accept": "*/*"})
    with opener.open(req, timeout=30) as response:
        return response.read()


def main() -> int:
    SITE.mkdir(parents=True, exist_ok=True)
    queue: deque[tuple[str, int]] = deque([(ORIGIN + "/", 0)])
    queued = {ORIGIN + "/"}
    visited: set[str] = set()
    assets: dict[str, str] = {}
    pages_manifest: list[dict[str, object]] = []
    errors: list[dict[str, str]] = []
    started = datetime.now(timezone.utc).isoformat()

    while queue and len(visited) < MAX_PAGES:
        url, depth = queue.popleft()
        if url in visited:
            continue
        visited.add(url)
        try:
            raw = fetch(url)
        except (HTTPError, URLError, TimeoutError) as exc:
            errors.append({"url": url, "error": str(exc)})
            continue
        target = local_path(url)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(raw)
        pages_manifest.append(
            {
                "url": url,
                "file": str(target.relative_to(ROOT)),
                "bytes": len(raw),
                "sha256": hashlib.sha256(raw).hexdigest(),
                "depth": depth,
            }
        )
        html = raw.decode("utf-8", errors="replace")
        parser = PageParser()
        parser.feed(html)
        for href in parser.links:
            nxt = normalize(href, url)
            if nxt and nxt not in queued and depth < 2:
                parsed = urlparse(nxt)
                path = parsed.path.lower()
                if any(path.endswith(ext) for ext in (".pdf", ".doc", ".docx", ".xls", ".xlsx", ".zip", ".jpg", ".png", ".svg")):
                    continue
                if path.startswith(("/bitrix/", "/local/", "/upload/", "/ajax/", "/search/")):
                    continue
                queued.add(nxt)
                queue.append((nxt, depth + 1))
        for asset in parser.assets:
            nxt = normalize(asset, url)
            if nxt:
                assets.setdefault(nxt, url)
        time.sleep(0.08)

    # Fetch stylesheets first so their fonts and background images can be queued too.
    pending = deque(sorted(assets.keys()))
    processed: set[str] = set()
    while pending and len(processed) < MAX_ASSETS:
        url = pending.popleft()
        if url in processed:
            continue
        processed.add(url)
        target = local_path(url)
        if target.exists():
            continue
        try:
            raw = fetch(url)
        except (HTTPError, URLError, TimeoutError) as exc:
            errors.append({"url": url, "error": str(exc)})
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(raw)
        if urlparse(url).path.lower().endswith(".css"):
            css = raw.decode("utf-8", errors="replace")
            for match in re.findall(r"url\(\s*['\"]?([^'\")]+)['\"]?\s*\)", css):
                nxt = normalize(match, url)
                if nxt and nxt not in processed and nxt not in pending:
                    pending.append(nxt)
        time.sleep(0.02)

    manifest = {
        "source": ORIGIN,
        "startedAt": started,
        "finishedAt": datetime.now(timezone.utc).isoformat(),
        "pages": pages_manifest,
        "assetCount": len(processed),
        "errors": errors,
    }
    (ROOT / "upstream" / "snapshot.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(f"pages={len(pages_manifest)} assets={len(processed)} errors={len(errors)}")
    for page in pages_manifest:
        print(f"  {page['url']}")
    return 0 if pages_manifest else 1


if __name__ == "__main__":
    sys.exit(main())
