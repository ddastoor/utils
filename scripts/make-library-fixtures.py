#!/usr/bin/env python3
"""Test files for PDF Library Search (potentials #91) → tests/fixtures/library/, with truth.json.

  hyphens.pdf   four pages of justified prose (reportlab) whose lines end in words broken with a hyphen — "process-" /
                "ing" (a word: joined), "Ortiz-" / "León" (a name: the hyphen stays), "well-" / "known" (a compound the
                text also writes inside a line: the hyphen stays) —; page labels i, ii, then 1, 2 (pypdf), a bookmark a page
  talk.pptx     three slides (python-pptx) with words of their own, the author in its properties (MuPDF lays slides out
                one after another, as a Word file's pages: one page here)
  memo.docx     a Word memo (python-docx): a heading, paragraphs, a table, the title and author in its properties
  scan.pdf      a page that is only a picture (no text: a scan)
  locked.pdf    a page of text behind the password "library" (AES-256, pypdf)
  damaged.pdf   the start of a PDF, cut short

truth.json says on which page (0-based) each test word stands. Needs reportlab, pypdf, python-pptx, python-docx, Pillow.
"""
import io, json, sys
from pathlib import Path

from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_JUSTIFY
from reportlab.platypus import SimpleDocTemplate, Paragraph, PageBreak
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from pypdf import PdfReader, PdfWriter
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / 'tests' / 'fixtures' / 'library'
OUT.mkdir(parents=True, exist_ok=True)
FONT = Path(__file__).resolve().parent.parent / 'node_modules' / '@expo-google-fonts' / 'noto-sans' / '400Regular' / 'NotoSans_400Regular.ttf'
pdfmetrics.registerFont(TTFont('Noto', str(FONT)))
truth = {}

# ------------------------------------------------------------------ hyphens.pdf: lines broken by hand at known places
# Each page is lines set one by one (a Paragraph would break where it likes): the words that end a line with a hyphen
# are put there on purpose.
from reportlab.pdfgen import canvas
PAGES = [
    # page i (front matter)
    ['Preface to the harbour survey',
     'This survey of the old harbour records the tides, the moorings and the',
     'well-known lanterns of the north quay. Its first pages describe the process-',
     'ing of the ledgers kept by the harbour masters since the great flood.',
     'The kelpie ledgers were bound in calfskin and stored in the customs house.'],
    # page ii
    ['Acknowledgements',
     'The author thanks Dr. Lucía Ortiz-León of the maritime archive, whose',
     'notes on the ledgers made this survey possible, and the keepers of the',
     'lighthouse at Cormorant Point, Ortiz-',
     'León and her colleagues among them, who lent the quillwort diaries.'],
    # page 1
    ['Chapter 1. The tides',
     'The tides of the harbour follow the moon, as every keeper knows. The',
     'well-',
     'known pattern of the spring tides is set down in the ledgers, where each',
     'entry gives the height of the water at the zephyrine mark in fathoms.',
     'A résumé of the readings closes the chapter; the café on the quay is noted.'],
    # page 2
    ['Chapter 2. The moorings',
     'Moorings were let by the year. The harbour masters wrote each mooring',
     'into the ledger with the name of the vessel and the fee paid, a self-',
     'evident practice that nevertheless left many entries blank or torn.',
     'The quillwort diaries mention the moorings only twice.'],
]
c = canvas.Canvas(str(OUT / 'hyphens.pdf'), pagesize=A4, invariant=1)
c.setTitle('The Harbour Survey'); c.setAuthor('Mira Halden')
for p, lines in enumerate(PAGES):
    y = 760
    for k, line in enumerate(lines):
        c.setFont('Noto', 16 if k == 0 else 11)
        c.drawString(72, y, line)
        y -= 30 if k == 0 else 16
    c.bookmarkPage(f'p{p}'); c.addOutlineEntry(lines[0], f'p{p}', level=0)
    c.showPage()
c.save()
r = PdfReader(str(OUT / 'hyphens.pdf'))
w = PdfWriter(clone_from=r)
w.set_page_label(0, 1, style='/r')
w.set_page_label(2, 3, style='/D', start=1)
w.add_metadata({'/Title': 'The Harbour Survey', '/Author': 'Mira Halden'})
with open(OUT / 'hyphens.pdf', 'wb') as f:
    w.write(f)
truth['hyphens.pdf'] = {
    'pages': 4, 'labels': ['i', 'ii', '1', '2'], 'title': 'The Harbour Survey', 'author': 'Mira Halden',
    'contents': [l[0] for l in PAGES],
    # word → the pages it is on (whole words, as typed in a search)
    'find': {'processing': [0], 'process': [0], 'Ortiz-León': [1], 'OrtizLeón': [], 'León': [1], 'well-known': [0, 2],
             'self-evident': [3], 'selfevident': [3], 'evident': [3], 'kelpie': [0], 'quillwort': [1, 3], 'zephyrine': [2], 'resume': [2],
             'cafe': [2], 'moorings': [0, 3], 'Cormorant': [1]},
}

# ------------------------------------------------------------------ talk.pptx
from pptx import Presentation
from pptx.util import Inches, Pt
prs = Presentation()
SLIDES = [
    ('Gannet colonies of the west coast', 'A survey of nesting gannets on the Skellig rocks, counted from the boat in June.'),
    ('Counting method', 'Each photograph was divided into squares and the gannets in every square were counted twice.'),
    ('Results', 'The colony grew by a tenth since the last count; the puffins nearby did not.'),
]
for title, body in SLIDES:
    s = prs.slides.add_slide(prs.slide_layouts[1])
    s.shapes.title.text = title
    s.placeholders[1].text = body
prs.core_properties.title = 'Gannet survey talk'
prs.core_properties.author = 'Odile Brann'
prs.save(str(OUT / 'talk.pptx'))
truth['talk.pptx'] = {'find': {'Skellig': [0], 'squares': [0], 'puffins': [0], 'gannets': [0]}}   # MuPDF lays the slides out one after another

# ------------------------------------------------------------------ memo.docx
import docx
d = docx.Document()
d.core_properties.title = 'Budget memo'
d.core_properties.author = 'Priya Venkataraman'
d.add_heading('Budget memo for the reading room', 1)
d.add_paragraph('The reading room needs new shelving for the periodicals and a second scanner for the microfilm.')
d.add_paragraph('The estimate from the joinery came to forty thousand rupees; the scanner costs rather more.')
t = d.add_table(rows=2, cols=2)
t.cell(0, 0).text = 'Shelving'; t.cell(0, 1).text = '40,000'
t.cell(1, 0).text = 'Microfilm scanner'; t.cell(1, 1).text = '1,25,000'
d.save(str(OUT / 'memo.docx'))
truth['memo.docx'] = {'find': {'periodicals': [0], 'joinery': [0], 'microfilm': [0], 'shelving': [0]}}

# ------------------------------------------------------------------ scan.pdf: a picture only
img = Image.new('RGB', (850, 1100), 'white')
dr = ImageDraw.Draw(img)
for y in range(120, 1000, 30):
    dr.rectangle((80, y, 760, y + 12), fill=(40, 40, 40))
buf = io.BytesIO(); img.save(buf, 'PDF', resolution=100)
(OUT / 'scan.pdf').write_bytes(buf.getvalue())
truth['scan.pdf'] = {'scan': True}

# ------------------------------------------------------------------ locked.pdf
c = canvas.Canvas(str(OUT / 'locked-plain.pdf'), pagesize=A4, invariant=1)
c.setFont('Noto', 12); c.drawString(72, 760, 'The secret almanac of the lighthouse keepers lists every barnacle by name.')
c.showPage(); c.save()
r = PdfReader(str(OUT / 'locked-plain.pdf')); w = PdfWriter(clone_from=r)
w.encrypt('library', algorithm='AES-256')
with open(OUT / 'locked.pdf', 'wb') as f:
    w.write(f)
(OUT / 'locked-plain.pdf').unlink()
truth['locked.pdf'] = {'password': 'library', 'find': {'barnacle': [0]}}

# ------------------------------------------------------------------ damaged.pdf
(OUT / 'damaged.pdf').write_bytes((OUT / 'hyphens.pdf').read_bytes()[:900])
truth['damaged.pdf'] = {'damaged': True}

(OUT / 'truth.json').write_text(json.dumps(truth, ensure_ascii=False, indent=1) + '\n')
print('written', sorted(p.name for p in OUT.iterdir()))
