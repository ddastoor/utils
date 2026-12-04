# What Qt's rich text — the engine Okular reads EPUBs with — makes of the pictures of one XHTML page of an EPUB: the size each
# picture's format is given (0 = none: the picture's own pixels), the picture's own size, and the default font's pixel size.
# The page is set up as Okular's EPUB generator sets it up: the stylesheets with its em → px hack (EpubDocument::checkCSS),
# the pictures handed over as images. Used by tests/unit/pdf2epub.test.mjs where QT_PYTHON names a Python with PySide6:
#   QT_PYTHON=/path/to/venv/bin/python   (pip install PySide6-Essentials)
#   python3 -I qtlayout.py BOOK.epub p0003.xhtml [pointsize]  → JSON on stdout
import json, os, posixpath, re, sys, zipfile

os.environ.setdefault('QT_QPA_PLATFORM', 'offscreen')
from PySide6.QtCore import QUrl
from PySide6.QtGui import QFont, QFontInfo, QGuiApplication, QImage, QTextDocument

app = QGuiApplication(sys.argv[:1])
book, page = sys.argv[1], sys.argv[2]
pt = int(sys.argv[3]) if len(sys.argv) > 3 else 10
z = zipfile.ZipFile(book)
name = next(n for n in z.namelist() if n.endswith('/' + page) or n == page)
base = posixpath.dirname(name)


def check_css(css):
    """Okular's EpubDocument::checkCSS: paragraph line-heights out, em and rem turned into px (one point a px)."""
    css = re.sub(r'line-height\s*:\s*[\w\.]*;', '', css)
    out = []
    for item in re.split(r'\s+', css):
        m = re.match(r'(([0-9]+)(\.[0-9]+)?)r?em(.*)', item)
        out.append(f'{float(m.group(1)) * pt:g}px{m.group(4)}' if m else item)
    return ' '.join(out)


doc = QTextDocument()
font = QFont('Noto Sans', pt)
doc.setDefaultFont(font)
natural = {}
for n in z.namelist():
    rel = posixpath.relpath(n, base) if base else n
    if n.endswith('.css'):
        doc.addResource(QTextDocument.ResourceType.StyleSheetResource, QUrl(rel), check_css(z.read(n).decode('utf-8')))
    elif re.search(r'\.(jpe?g|png)$', n):
        img = QImage.fromData(z.read(n))
        natural[rel] = [img.width(), img.height()]
        doc.addResource(QTextDocument.ResourceType.ImageResource, QUrl(rel), img)
doc.setHtml(z.read(name).decode('utf-8'))
doc.setTextWidth(640)
pictures = []
block = doc.begin()
while block.isValid():
    it = block.begin()
    while not it.atEnd():
        fmt = it.fragment().charFormat()
        if fmt.isImageFormat():
            f = fmt.toImageFormat()
            pictures.append({'name': f.name(), 'width': round(f.width(), 2), 'height': round(f.height(), 2), 'natural': natural.get(f.name(), [0, 0])})
        it += 1
    block = block.next()
print(json.dumps({'fontPx': QFontInfo(font).pixelSize(), 'pictures': pictures}))
