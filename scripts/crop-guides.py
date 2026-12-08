#!/usr/bin/env python3
"""Recadre les planches de public/guides/<id>/ sur le dessin.

Le cadre est le même pour toutes les étapes d'un modèle (union des zones dessinées),
pour que le dessin ne saute pas d'une étape à l'autre. Une marge blanche est conservée.
Sans effet sur des planches déjà recadrées.

  python3 scripts/crop-guides.py            # tous les modèles
  python3 scripts/crop-guides.py corps-femme-face
"""
import sys
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent / "public" / "guides"
MARGIN = 0.08  # marge autour du dessin, en part de la plus grande dimension du cadre
THRESHOLD = 40  # écart au blanc à partir duquel un pixel compte comme dessiné


def drawn_box(img: Image.Image):
    ink = ImageOps.invert(img.convert("L")).point(lambda v: 255 if v > THRESHOLD else 0)
    return ink.getbbox()


def crop_guide(folder: Path) -> None:
    files = sorted(folder.glob("*.jpg"))
    if not files:
        return
    images = [Image.open(f) for f in files]
    w, h = images[0].size
    boxes = [b for b in (drawn_box(im) for im in images) if b]
    if not boxes:
        return
    l = min(b[0] for b in boxes)
    t = min(b[1] for b in boxes)
    r = max(b[2] for b in boxes)
    b = max(b[3] for b in boxes)
    m = round(max(r - l, b - t) * MARGIN)
    box = (max(0, l - m), max(0, t - m), min(w, r + m), min(h, b + m))
    if box[2] - box[0] >= w - 8 and box[3] - box[1] >= h - 8:
        print(f"{folder.name}: déjà cadré")
        return
    for f, im in zip(files, images):
        if im.size != (w, h):
            print(f"  {f.name}: taille différente, ignorée")
            continue
        im.convert("RGB").crop(box).save(f, quality=90, optimize=True)
    print(f"{folder.name}: {w}x{h} → {box[2] - box[0]}x{box[3] - box[1]}")


if __name__ == "__main__":
    names = sys.argv[1:]
    folders = [ROOT / n for n in names] if names else sorted(p for p in ROOT.iterdir() if p.is_dir())
    for d in folders:
        crop_guide(d)
