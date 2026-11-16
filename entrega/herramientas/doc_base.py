"""Utilidades para construir el documento final: rutas, estilos, tablas, figuras e índice."""
import glob
import html
import json
import re
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
E = ROOT / "entrega"
EV = E / "evidencias"
CAP = EV / "capturas"
CON = EV / "consola"
BUILD = HERE / "build"
IMG = BUILD / "img"
IMG.mkdir(parents=True, exist_ok=True)

TOC = []  # (nivel, id, titulo)
_counter = {"fig": 0, "tab": 0}


def esc(text):
    return html.escape(str(text), quote=False)


def cell(value):
    """Texto plano escapado; si empieza por '<' se asume HTML ya preparado."""
    text = str(value)
    return text if text.lstrip().startswith("<") else esc(text).replace("\n", "<br>")


def slug(text):
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:60]


def h1(title):
    sid = "s-" + slug(title)
    TOC.append((1, sid, title))
    return f'<h1 id="{sid}">{esc(title)}</h1>'


def h2(title):
    sid = "s-" + slug(title)
    TOC.append((2, sid, title))
    return f'<h2 id="{sid}">{esc(title)}</h2>'


def h3(title):
    return f"<h3>{esc(title)}</h3>"


def p(text):
    return f"<p>{text}</p>"


def ul(items, ordered=False):
    tag = "ol" if ordered else "ul"
    return f"<{tag}>" + "".join(f"<li>{i}</li>" for i in items) + f"</{tag}>"


def badge(status):
    s = str(status).lower()
    cls = "ok" if s.startswith(("implementado", "cumple", "aprobada", "sí")) else "part" if s.startswith(("parcial", "pendiente de verif")) else "no"
    return f'<span class="badge {cls}">{esc(status)}</span>'


def table(headers, rows, widths=None, caption=None, small=False):
    _counter["tab"] += 1
    cols = ""
    if widths:
        cols = "<colgroup>" + "".join(f'<col style="width:{w}">' for w in widths) + "</colgroup>"
    head = "".join(f"<th>{esc(h)}</th>" for h in headers)
    body = "".join("<tr>" + "".join(f"<td>{cell(c)}</td>" for c in row) + "</tr>" for row in rows)
    cap = f'<div class="tabcap">Tabla {_counter["tab"]}. {esc(caption)}</div>' if caption else ""
    return f'{cap}<table class="{"small" if small else ""}">{cols}<thead><tr>{head}</tr></thead><tbody>{body}</tbody></table>'


def code(text, title=None):
    t = f'<div class="codetitle">{esc(title)}</div>' if title else ""
    return f'{t}<pre class="code">{esc(text)}</pre>'


def term(text, title=None, limit=None):
    text = text.rstrip()
    if limit:
        text = "\n".join(text.splitlines()[:limit])
    t = f'<div class="codetitle">{esc(title)}</div>' if title else ""
    return f'{t}<pre class="term">{esc(text)}</pre>'


def callout(text, kind="info"):
    return f'<div class="callout {kind}">{text}</div>'


def img(path, width=700, quality=84, crop_ratio=None):
    """Copia optimizada (JPEG) de una imagen para incrustarla en el PDF; devuelve la ruta relativa al HTML."""
    path = Path(path)
    out = IMG / (re.sub(r"[^A-Za-z0-9_.-]", "_", path.stem) + f"_{width}.jpg")
    if not out.exists():
        im = Image.open(path).convert("RGB")
        if crop_ratio:
            im = im.crop((0, 0, im.width, min(im.height, int(im.width * crop_ratio))))
        ratio = width / im.width
        if ratio < 1:
            im = im.resize((width, int(im.height * ratio)), Image.LANCZOS)
        im.save(out, "JPEG", quality=quality, optimize=True)
    return f"img/{out.name}"


def fig(src, caption, width=None, max_height=None):
    _counter["fig"] += 1
    style = ""
    if width:
        style += f"width:{width};"
    if max_height:
        style += f"max-height:{max_height};"
    return f'<figure><img src="{src}" style="{style}" alt="{esc(caption)}"><figcaption>Figura {_counter["fig"]}. {esc(caption)}</figcaption></figure>'


def svgfig(svg, caption):
    _counter["fig"] += 1
    return f'<figure class="svg">{svg}<figcaption>Figura {_counter["fig"]}. {esc(caption)}</figcaption></figure>'


def cap_path(name):
    """Captura por sufijo de nombre (el número de orden puede cambiar al regenerarlas)."""
    found = sorted(glob.glob(str(CAP / f"*-{name}.png")))
    if not found:
        raise FileNotFoundError(f"Falta la captura «{name}»")
    return Path(found[0])


def gallery(items, cols=3, width=420, tall_ratio=2.3):
    """items: (nombre_captura, pie) → rejilla de capturas de pantalla (recorta las muy largas)."""
    cells = []
    for name, caption in items:
        _counter["fig"] += 1
        path = cap_path(name)
        src = img(path, width=width, crop_ratio=tall_ratio)
        cells.append(f'<figure><img src="{src}" alt="{esc(caption)}"><figcaption>Figura {_counter["fig"]}. {esc(caption)}</figcaption></figure>')
    return f'<div class="gal" style="--cols:{cols}">' + "".join(cells) + "</div>"


def read(name):
    return (CON / name).read_text(encoding="utf-8")


def load_json(name):
    return json.loads((CON / name).read_text(encoding="utf-8"))


CSS = """
@page { size: A4; margin: 17mm 15mm 19mm 15mm; }
* { box-sizing: border-box; }
body { font: 9.8pt/1.45 'DejaVu Sans','Liberation Sans',Arial,sans-serif; color:#1f2937; margin:0; }
h1 { font-size: 19pt; margin: 0 0 10px; padding-bottom: 6px; border-bottom: 3px solid #FFCE00; page-break-before: always; color:#111827; }
h2 { font-size: 13pt; margin: 18px 0 6px; color:#111827; page-break-after: avoid; }
h3 { font-size: 10.8pt; margin: 12px 0 4px; color:#374151; page-break-after: avoid; }
p { margin: 5px 0 7px; text-align: justify; hyphens: auto; }
ul, ol { margin: 4px 0 8px; padding-left: 20px; } li { margin: 2px 0; }
code, .mono { font-family: 'DejaVu Sans Mono', monospace; font-size: 8.4pt; background:#f3f4f6; padding: 0 3px; border-radius: 3px; }
table { border-collapse: collapse; width: 100%; font-size: 8.3pt; margin: 4px 0 12px; }
table.small { font-size: 7.6pt; }
th { background:#1f2937; color:#fff; text-align:left; padding: 4px 5px; font-weight:600; }
td { border: 1px solid #d1d5db; padding: 3px 5px; vertical-align: top; overflow-wrap: anywhere; }
tr { page-break-inside: avoid; } tbody tr:nth-child(even) td { background:#f9fafb; }
.tabcap { font-size: 8.3pt; color:#4b5563; margin: 8px 0 2px; font-weight:600; page-break-after: avoid; break-after: avoid; }
figure { margin: 8px 0; text-align:center; page-break-inside: avoid; }
figure img { max-width: 100%; border: 1px solid #d1d5db; border-radius: 4px; }
figure.svg { border: 1px solid #e5e7eb; border-radius: 6px; padding: 6px; }
figure.svg svg { max-height: 232mm; }
figcaption { font-size: 8pt; color:#4b5563; margin-top: 3px; }
.gal { display:grid; grid-template-columns: repeat(var(--cols,3), 1fr); gap: 8px 10px; align-items: start; }
.gal figure { margin: 2px 0; } .gal img { width: 100%; }
pre.code, pre.term { font: 7.4pt/1.38 'DejaVu Sans Mono', monospace; padding: 7px 9px; border-radius: 5px; white-space: pre-wrap; overflow-wrap: anywhere; margin: 2px 0 10px; }
pre.code { background:#f3f4f6; border:1px solid #e5e7eb; } pre.term { background:#0f172a; color:#e2e8f0; }
.codetitle { font-size: 8pt; font-weight: 700; color:#374151; margin-top: 6px; }
.callout { border-left: 4px solid #FFCE00; background:#fffbeb; padding: 6px 10px; margin: 8px 0; font-size: 9.2pt; border-radius: 0 5px 5px 0; }
.callout.warn { border-color:#dc2626; background:#fef2f2; } .callout.ok { border-color:#16a34a; background:#f0fdf4; }
.badge { display:inline-block; padding: 0 6px; border-radius: 9px; font-size: 7.6pt; font-weight: 700; white-space: nowrap; }
.badge.ok { background:#dcfce7; color:#166534; } .badge.part { background:#fef3c7; color:#92400e; } .badge.no { background:#fee2e2; color:#991b1b; }
.sw { display:inline-block; width: 11px; height: 11px; border: 1px solid #555; vertical-align: -1px; margin-right: 4px; }
.cover { height: 255mm; display:flex; flex-direction:column; justify-content:space-between; page-break-after: always; }
.cover .band { height: 14px; background: linear-gradient(90deg,#000 0 33.3%,#DD0000 33.3% 66.6%,#FFCE00 66.6%); }
.cover h1 { border: 0; page-break-before: avoid; font-size: 30pt; margin: 8px 0 4px; }
.cover .sub { font-size: 14pt; color:#4b5563; }
.cover table { font-size: 10pt; width: auto; } .cover td { border: 0; border-bottom: 1px solid #e5e7eb; padding: 6px 12px 6px 0; background: none !important; }
.toc { font-size: 9.4pt; } .toc div { display:flex; gap: 6px; padding: 1px 0; } .toc .l1 { font-weight: 700; margin-top: 5px; } .toc .l2 { padding-left: 16px; color:#374151; }
.toc .dots { flex:1; border-bottom: 1px dotted #9ca3af; transform: translateY(-4px); } .toc .pg { min-width: 22px; text-align:right; }
.two { display:grid; grid-template-columns: 1fr 1fr; gap: 12px; }
"""


def toc_html(pages):
    rows = []
    for level, sid, title in TOC:
        n = pages.get(sid, "")
        rows.append(f'<div class="l{level}"><span>{esc(title)}</span><span class="dots"></span><span class="pg">{n}</span></div>')
    return '<div class="toc">' + "".join(rows) + "</div>"
