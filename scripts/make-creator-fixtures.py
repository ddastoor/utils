#!/usr/bin/env python3
"""The PDF / EPUB Creator's paste fixtures (tests/fixtures/creator/), for tests/unit/creator.test.mjs:

  libreoffice.html  a document made with python-docx — a title, headings, bold, italic, underline, lists of two levels, a numbered list, a
                    table with a merged cell, a picture, a centred line — saved as HTML by LibreOffice Writer (the export LibreOffice also
                    puts on the clipboard), its picture inside as a data: URL (EmbedImages)

The other three are written by hand in the shape their programs put on the clipboard (no Word or Google account here): word.html (Word 365:
MsoNormal paragraphs, mso-list paragraphs with their markers in mso-list: Ignore spans, conditional comments, VML, file:/// pictures),
gdocs.html (Google Docs: a <b style="font-weight:normal"> round everything, every format in a span's style, nested lists beside their item,
a picture on googleusercontent.com), web.html (a page of a web site as Chrome copies a selection of it).

Needs python-docx and LibreOffice (soffice). Run: python3 scripts/make-creator-fixtures.py
"""
import base64, io, os, shutil, subprocess, sys, tempfile
from docx import Document
from docx.shared import Pt, Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'tests', 'fixtures', 'creator')

def main():
    d = Document()
    d.add_heading('Garden report', 0)
    d.add_heading('Introduction', 1)
    p = d.add_paragraph('This quarter the ')
    p.add_run('garden').bold = True
    p.add_run(' grew ')
    p.add_run('quickly').italic = True
    p.add_run('; the ')
    r = p.add_run('roses'); r.bold = True; r.italic = True
    p.add_run(' did best, ')
    p.add_run('as expected').underline = True
    p.add_run('.')
    d.add_heading('Plants', 2)
    d.add_paragraph('Roses', style='List Bullet')
    d.add_paragraph('Red ones', style='List Bullet 2')
    d.add_paragraph('Tulips', style='List Bullet')
    d.add_paragraph('Water', style='List Number')
    d.add_paragraph('Prune', style='List Number')
    t = d.add_table(rows=3, cols=2)
    t.style = 'Table Grid'
    t.cell(0, 0).text = 'Plant'; t.cell(0, 1).text = 'Count'
    t.cell(1, 0).text = 'Rose'; t.cell(1, 1).text = '12'
    m = t.cell(2, 0).merge(t.cell(2, 1)); m.text = 'All of them: 42'
    # a picture: 40 × 20 px, blue
    from PIL import Image
    buf = io.BytesIO(); Image.new('RGB', (40, 20), (30, 60, 220)).save(buf, 'PNG')
    d.add_picture(io.BytesIO(buf.getvalue()), width=Cm(4))
    c = d.add_paragraph('Centred line'); c.alignment = WD_ALIGN_PARAGRAPH.CENTER
    with tempfile.TemporaryDirectory() as tmp:
        src = os.path.join(tmp, 'garden.docx'); d.save(src)
        subprocess.run(['soffice', '--headless', '--convert-to', 'html:HTML (StarWriter):EmbedImages', '--outdir', tmp, src], check=True, capture_output=True)
        shutil.copy(os.path.join(tmp, 'garden.html'), os.path.join(OUT, 'libreoffice.html'))
    print('wrote', os.path.join(OUT, 'libreoffice.html'))

if __name__ == '__main__':
    main()
