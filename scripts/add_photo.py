"""Gør et foto klar til media/: retter EXIF-rotation, nedskalerer til ≤1400 px, JPEG q80.

Brug:  python scripts/add_photo.py foto.jpg [flere.jpg ...] [--date 2026-12]
Udskriver den repo-relative sti (media/ÅÅÅÅ/MM/navn.jpg), der skal stå i content/.
"""
from __future__ import annotations

import argparse
import datetime as dt
import re
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
MAX_EDGE = 1400


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("files", nargs="+", type=Path)
    ap.add_argument("--date", default=dt.date.today().strftime("%Y-%m"), help="ÅÅÅÅ-MM (mappe i media/)")
    a = ap.parse_args()
    y, m = a.date.split("-")
    for f in a.files:
        name = re.sub(r"[^A-Za-z0-9_.-]+", "-", f.stem).strip("-") + ".jpg"
        dest = ROOT / "media" / y / m / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        im = ImageOps.exif_transpose(Image.open(f))
        im.thumbnail((MAX_EDGE, MAX_EDGE))
        im.convert("RGB").save(dest, "JPEG", quality=80, optimize=True, progressive=True)
        print(dest.relative_to(ROOT).as_posix())
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
