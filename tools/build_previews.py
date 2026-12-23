#!/usr/bin/env python3
"""Build the on-site previews for a project.

For projects/<id>/ this:
  1. Makes a PDF of the presentation (from the .pptx) if there isn't one already.
  2. Renders each PDF page to projects/<id>/slides/slide-NN.webp for the slide viewer.
  3. Converts the Excel model to projects/<id>/model.json for the model viewer.
  4. Writes projects/<id>/preview.json, which the site reads.

Needs LibreOffice (soffice), poppler (pdftoppm), Pillow, beautifulsoup4 and openpyxl.

Usage:  python3 tools/build_previews.py wallix
"""
import glob
import json
import os
import shutil
import subprocess
import sys
import tempfile

import openpyxl
from urllib.parse import unquote

from bs4 import BeautifulSoup
from openpyxl.utils import get_column_letter
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SLIDE_WIDTH = 1600


def soffice_convert(src, fmt, outdir):
    subprocess.run(
        ["soffice", "--headless", "--convert-to", fmt, "--outdir", outdir, src],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=300,
    )
    base = os.path.splitext(os.path.basename(src))[0]
    return os.path.join(outdir, f"{base}.{fmt}")


def build_slides(pdir, pdf):
    out = os.path.join(pdir, "slides")
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out)
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(["pdftoppm", "-r", "200", "-png", pdf, os.path.join(tmp, "p")], check=True)
        pages = sorted(glob.glob(os.path.join(tmp, "p-*.png")))
        paths = []
        for i, page in enumerate(pages, 1):
            im = Image.open(page).convert("RGB")
            h = round(im.height * SLIDE_WIDTH / im.width)
            im = im.resize((SLIDE_WIDTH, h), Image.LANCZOS)
            name = f"slide-{i:02d}.webp"
            im.save(os.path.join(out, name), "WEBP", quality=88, method=6)
            paths.append(f"slides/{name}")
        ratio = h / SLIDE_WIDTH if pages else 0.5625
    return paths, ratio


def cell_style(td):
    """Pull the display text and the few styles worth keeping from a LibreOffice HTML cell."""
    text = td.get_text().replace("\xa0", " ").strip()
    c = {"t": text} if text else {}
    if td.find("b"):
        c["b"] = 1
    if td.find("i"):
        c["i"] = 1
    font = td.find("font")
    color = (font.get("color") if font else None) or ""
    if color and color.upper() not in ("#000000",):
        c["c"] = color
    if td.get("bgcolor"):
        c["bg"] = td["bgcolor"]
    align = td.get("align")
    if align in ("right", "center"):
        c["a"] = align[0]
    style = td.get("style", "")
    if "border-top" in style:
        c["bt"] = 2 if "double" in style.split("border-top")[1].split(";")[0] else 1
    if "border-bottom" in style:
        c["bb"] = 2 if "double" in style.split("border-bottom")[1].split(";")[0] else 1
    if td.get("colspan"):
        c["cs"] = int(td["colspan"])
    if td.get("rowspan"):
        c["rs"] = int(td["rowspan"])
    return c


def build_model(pdir, xlsx):
    formulas = openpyxl.load_workbook(xlsx, data_only=False)
    img_dir = os.path.join(pdir, "model-images")
    shutil.rmtree(img_dir, ignore_errors=True)
    tmp = tempfile.mkdtemp()
    html_path = soffice_convert(xlsx, "html", tmp)
    with open(html_path, encoding="utf-8") as f:
        soup = BeautifulSoup(f.read(), "lxml")

    values = openpyxl.load_workbook(xlsx, data_only=True)
    sheets = []
    for ws, vs, table in zip(formulas.worksheets, values.worksheets, soup.find_all("table")):
        widths = []
        for cg in table.find_all("colgroup"):
            widths += [int(cg.get("width", 64))] * int(cg.get("span", 1))
        grid = []
        covered = set()  # (row, col) slots taken by a cell above that spans down
        for r, tr in enumerate(table.find_all("tr")):
            row, col = [], 0
            for td in tr.find_all("td"):
                while (r, col) in covered:
                    col += 1
                c = cell_style(td)
                img = td.find("img")
                if img and img.get("src"):
                    os.makedirs(img_dir, exist_ok=True)
                    name = f"sheet{len(sheets) + 1}-{len(os.listdir(img_dir)) + 1}.png"
                    shutil.copy(os.path.join(tmp, unquote(img["src"])), os.path.join(img_dir, name))
                    c["img"] = f"model-images/{name}"
                    if img.get("width"):
                        c["iw"] = int(img["width"])
                for dr_ in range(c.get("rs", 1)):
                    for dc_ in range(c.get("cs", 1)):
                        if dr_:
                            covered.add((r + dr_, col + dc_))
                row.append((col, c))
                col += c.get("cs", 1)
            grid.append(row)

        # LibreOffice can drop leading empty rows/columns, so find the offset that lines
        # its text cells up with the worksheet's own string cells.
        def score(dr, dc):
            hits = 0
            for r, row in enumerate(grid[:60]):
                for col, c in row:
                    v = vs.cell(row=r + 1 + dr, column=col + 1 + dc).value
                    if isinstance(v, str) and c.get("t") == v.strip():
                        hits += 1
            return hits

        dr, dc = max(((r, c) for r in range(4) for c in range(4)), key=lambda o: score(*o))

        rows = []
        for r, row in enumerate(grid):
            out = []
            for col, c in row:
                ref_r, ref_c = r + 1 + dr, col + 1 + dc
                value = ws.cell(row=ref_r, column=ref_c).value
                if isinstance(value, str) and value.startswith("="):
                    c["f"] = value
                c["ref"] = f"{get_column_letter(ref_c)}{ref_r}"
                out.append(c)
            rows.append(out)

        # Trim blank rows and columns from the edges so the viewer isn't padded with empty grid.
        def has_content(cell):
            return any(k in cell for k in ("t", "bg", "img"))

        while rows and not any(has_content(c) for c in rows[-1]):
            rows.pop()
        while rows and not any(has_content(c) for c in rows[0]):
            rows.pop(0)
        sheets.append({"name": ws.title, "cols": widths, "rows": rows})

    shutil.rmtree(tmp, ignore_errors=True)
    with open(os.path.join(pdir, "model.json"), "w", encoding="utf-8") as f:
        json.dump({"sheets": sheets}, f, ensure_ascii=False, separators=(",", ":"))
    return "model.json"


def main(project_id):
    pdir = os.path.join(ROOT, "projects", project_id)
    pptx = glob.glob(os.path.join(pdir, "*.pptx"))
    pdfs = glob.glob(os.path.join(pdir, "*.pdf"))
    xlsx = [p for p in glob.glob(os.path.join(pdir, "*.xls*")) if not os.path.basename(p).startswith("~$")]

    preview = {}
    if not pdfs and pptx:
        pdfs = [soffice_convert(pptx[0], "pdf", pdir)]
        print("Made PDF:", os.path.relpath(pdfs[0], ROOT))
    if pdfs:
        preview["slides"], preview["ratio"] = build_slides(pdir, pdfs[0])
        print(f"Rendered {len(preview['slides'])} slides")
    if xlsx:
        preview["model"] = build_model(pdir, xlsx[0])
        print("Built model.json")

    with open(os.path.join(pdir, "preview.json"), "w", encoding="utf-8") as f:
        json.dump(preview, f, indent=2)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
