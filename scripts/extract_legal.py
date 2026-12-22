#!/usr/bin/env python3
"""Переносит тексты политик из публичного снимка в shared/legal.js без изменения смысла.

Запуск (нужен lxml; в этой среде — через bundled Python):
    <bundled-python> scripts/extract_legal.py
"""
from __future__ import annotations

import json
import re
from pathlib import Path

from lxml import html

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "upstream" / "site"
OUT = ROOT / "shared" / "legal.js"

DOCUMENTS = [
    {
        "key": "privacy",
        "slug": "privacy-policy",
        "sourceDir": "privacy-policy",
        "title": "Политика обработки персональных данных",
        "shortTitle": "Политика обработки данных",
        "description": "Политика обработки персональных данных ООО «ПРЕОРА»: категории данных, цели и основания обработки, сроки хранения, права субъектов и контакты оператора.",
    },
    {
        "key": "confidentiality",
        "slug": "confidentiality",
        "sourceDir": "confidentiality",
        "title": "Политика конфиденциальности",
        "shortTitle": "Политика конфиденциальности",
        "description": "Политика конфиденциальности сайта preora.com: какая информация собирается, как используется и защищается, кому может передаваться и как реализовать права пользователя.",
    },
]


def norm(value: str | None) -> str:
    return re.sub(r"\s+", " ", value or "").strip()


def extract(source_dir: str) -> dict:
    raw = (SITE / source_dir / "index.html").read_text(encoding="utf-8", errors="replace")
    doc = html.fromstring(raw)
    content = doc.xpath("//div[contains(@class,'policy__content')]")[0]
    intro = [norm(p.text_content()) for p in content.xpath("./p[contains(@class,'policy__intro')]") if norm(p.text_content())]
    sections = []
    updated = ""
    for node in content.xpath("./div[contains(@class,'policy__section')]"):
        headings = node.xpath("./h2")
        heading = norm(headings[0].text_content()) if headings else ""
        blocks = []
        for child in node:
            tag = child.tag.lower() if isinstance(child.tag, str) else ""
            if tag == "h2":
                continue
            classes = child.get("class", "")
            if "policy__updated" in classes:
                updated = norm(child.text_content())
                continue
            if tag == "p":
                text = norm(child.text_content())
                if text:
                    blocks.append({"type": "p", "text": text})
            elif tag in {"ul", "ol"}:
                items = [norm(li.text_content()) for li in child.xpath("./li")]
                items = [item for item in items if item]
                if items:
                    blocks.append({"type": "list", "ordered": tag == "ol", "items": items})
            elif tag == "div":
                text = norm(child.text_content())
                if "policy__updated" in classes:
                    updated = text
                elif text:
                    blocks.append({"type": "p", "text": text})
        if heading or blocks:
            sections.append({"heading": heading, "blocks": blocks})
    if not updated:
        updated = "Дата последнего обновления: 23.12.2026"
    return {"intro": intro, "sections": sections, "updated": updated}


def main() -> None:
    documents = {}
    for meta in DOCUMENTS:
        extracted = extract(meta["sourceDir"])
        documents[meta["key"]] = {
            "slug": meta["slug"],
            "path": f"/{meta['slug']}",
            "title": meta["title"],
            "shortTitle": meta["shortTitle"],
            "description": meta["description"],
            "sourceUrl": f"https://www.preora.com/{meta['slug']}/",
            **extracted,
        }
    banner = (
        "/**\n"
        " * Юридические тексты перенесены из публичного снимка preora.com (upstream/site).\n"
        " * Текст не редактировался; перед публикацией его должно подтвердить юридическое лицо.\n"
        " * Файл генерируется scripts/extract_legal.py — правки вносить в источник и перегенерировать.\n"
        " */\n\n"
    )
    body = (
        "export const LEGAL_DOCUMENTS = "
        + json.dumps(documents, ensure_ascii=False, indent=2)
        + ";\n\nexport const getLegalDocument = (slug) => Object.values(LEGAL_DOCUMENTS).find((doc) => doc.slug === slug);\n"
    )
    OUT.write_text(banner + body, encoding="utf-8")
    print(f"Legal documents written: {', '.join(d['slug'] for d in documents.values())}")
    for key, value in documents.items():
        print(f"  {key}: sections={len(value['sections'])}, intro={len(value['intro'])}, updated={value['updated']}")


if __name__ == "__main__":
    main()
