#!/usr/bin/env bash
# The maths test papers of PDF → EPUB (to-do #42): scripts/maths-paper.tex → tests/fixtures/pdf/maths-paper.pdf (Computer Modern
# and Latin Modern) and scripts/maths-times.tex → tests/fixtures/pdf/maths-times.pdf (mathptmx: Times, as the owner's thesis).
# scripts/notes-paper.tex → tests/fixtures/pdf/notes-paper.pdf: footnotes (to-do #42h). scripts/cites-paper.tex →
# tests/fixtures/pdf/cites-paper.pdf (natbib's author–year citations, hyperref's links) and cites-paper-nolinks.pdf (the same without
# links), scripts/cites-numbered.tex → tests/fixtures/pdf/cites-numbered.pdf (references numbered "1."): to-do #42i.
# scripts/maths-tx.tex → tests/fixtures/pdf/maths-tx.pdf (txfonts; its extension font then described as newtx's txexs by
# scripts/txexs-like.mjs — a box 4.4 em tall for every glyph, integrals and sums named: to-do #42g).
# scripts/maths-sans.tex → tests/fixtures/pdf/maths-sans.pdf (the text in Computer Modern Sans, as arXiv 2612.01941: every digit and
# bracket of a formula a maths font's — sentences full of symbols: to-do #42g). scripts/maths-lm.tex → tests/fixtures/pdf/maths-lm.pdf
# (Latin Modern, as arXiv 2612.01876: TeX's \text in a formula, big brackets, \operatorname — to-do #42g).
# Needs pdflatex (apt install texlive-latex-base texlive-latex-recommended texlive-fonts-recommended lmodern — Latin Modern for the
# caption set as the owner's WGC paper was). The PDFs are committed, so the suites need no TeX; run this again only after changing
# a .tex. SOURCE_DATE_EPOCH keeps the files the same from run to run.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; root="$(dirname "$here")"
work="$(mktemp -d)"; trap 'rm -rf "$work"' EXIT
export SOURCE_DATE_EPOCH=1795996800 FORCE_SOURCE_DATE=1
for name in maths-paper maths-times notes-paper cites-paper cites-numbered maths-tx maths-sans maths-lm; do
  cp "$here/$name.tex" "$work/"
  (cd "$work" && for _ in 1 2; do pdflatex -interaction=nonstopmode -halt-on-error "$name.tex" > /dev/null; done)
  cp "$work/$name.pdf" "$root/tests/fixtures/pdf/$name.pdf"
  echo "wrote tests/fixtures/pdf/$name.pdf"
done
# the author–year paper without hyperref's links (\nolinks defined before the file is read)
(cd "$work" && for _ in 1 2; do pdflatex -interaction=nonstopmode -halt-on-error -jobname=cites-paper-nolinks '\def\nolinks{}\input{cites-paper.tex}' > /dev/null; done)
cp "$work/cites-paper-nolinks.pdf" "$root/tests/fixtures/pdf/cites-paper-nolinks.pdf"
echo "wrote tests/fixtures/pdf/cites-paper-nolinks.pdf"
node "$here/txexs-like.mjs" "$root/tests/fixtures/pdf/maths-tx.pdf"
