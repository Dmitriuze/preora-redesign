#!/usr/bin/env python3
"""Генерирует оптимизированные WebP-варианты публичных изображений.

Оригиналы остаются в public/brand как источник и фолбэк для соцсетей.
Запуск (нужен Pillow; в этой среде — через bundled Python):
    <bundled-python> scripts/optimize_images.py
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
BRAND = ROOT / "public" / "brand"
EXCLUDE = {"og-preora.jpg", "logo-dark.png"}


def convert(src: Path) -> None:
    image = Image.open(src)
    if image.mode not in {"RGB", "RGBA"}:
        image = image.convert("RGBA")
    out = src.with_suffix(".webp")
    if src.name == "hero-data-center.jpg":
        width = 1600
        image = image.resize((width, round(image.height * width / image.width)), Image.Resampling.LANCZOS)
        image.save(out, format="WEBP", method=6, quality=76)
    elif "products" in src.parts:
        image.save(out, format="WEBP", method=6, quality=84, alpha_quality=90)
    else:
        image.save(out, format="WEBP", method=6, quality=80, alpha_quality=90)
    print(f"{src.relative_to(BRAND)}: {src.stat().st_size // 1024}K -> {out.name}: {out.stat().st_size // 1024}K")


def main() -> None:
    for src in sorted(BRAND.rglob("*")):
        if src.suffix.lower() not in {".jpg", ".jpeg", ".png"} or src.name in EXCLUDE:
            continue
        convert(src)


if __name__ == "__main__":
    main()
