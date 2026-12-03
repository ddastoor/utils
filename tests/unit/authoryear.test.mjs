// Author–year citations (to-do #42i): the keys of bibliography entries as the common styles write them, the citations found in
// sentences, which entry each names, and the links written into a paragraph's HTML. The entries and sentences are written the way
// real papers print them (A&A, Econometrica, Chicago, APA, Vancouver, natbib's authoryear).
export default async (t, { load }) => {
  const A = await load('/src/lib/authoryear.ts');

  // ── entries ──
  const key = (s) => A.entryKey(s);
  const k1 = key('Audard, M., Ábrahám, P., Dunham, M. M., et al. 2014, in Protostars and Planets VI, ed. H. Beuther, 387–410');
  t.ok(k1 && k1.first === 'audard' && k1.year === '2014' && k1.suffix === '' && k1.etal, `A&A: Audard 2014 et al. (${JSON.stringify(k1)})`);
  const k2 = key('Aastveit, K. A., H. C. Bjørnland, and J. L. Cross (2023). Inflation expectations and the pass-through of oil prices.');
  t.ok(k2 && k2.first === 'aastveit' && k2.year === '2023' && k2.authors.includes('bjørnland') && k2.authors.includes('cross'), `Econometrica: Aastveit 2023, Bjørnland among the authors (${JSON.stringify(k2)})`);
  const k3 = key('Agrawal, Shipra, and Navin Goyal. 2013. “Further Optimal Regret Bounds for Thompson Sampling.” In Proceedings');
  t.ok(k3 && k3.first === 'agrawal' && k3.year === '2013' && k3.authors.includes('goyal'), `Chicago: Agrawal 2013 (${JSON.stringify(k3)})`);
  const k4 = key('1. Roze D, Barton NH. 2006 The Hill–Robertson effect and the evolution of recombination. Genetics 173, 1793–1811.');
  t.ok(k4 && k4.first === 'roze' && k4.year === '2006' && k4.authors.includes('barton'), `Vancouver with its label: Roze 2006 (${JSON.stringify(k4)})`);
  const k5 = key('ACER (2022, April). ACER’s final assessment of the EU wholesale electricity market design.');
  t.ok(k5 && k5.first === 'acer' && k5.year === '2022', `a body as the author: ACER 2022 (${JSON.stringify(k5)})`);
  const k6 = key('Gaia Collaboration, Vallenari, A., Brown, A. G. A., et al. 2023b, A&A, 674, A1');
  t.ok(k6 && k6.first === 'gaiacollaboration' && k6.year === '2023' && k6.suffix === 'b', `a collaboration with a letter after its year (${JSON.stringify(k6)})`);
  const k7 = key('van der Walt, S., Schönberger, J. L., Nunez-Iglesias, J., et al. 2014, PeerJ, 2, e453');
  t.ok(k7 && k7.first === 'vanderwalt' && k7.year === '2014', `a particle in the surname (${JSON.stringify(k7)})`);
  const k8 = key('Smith, J. A., & Jones, K. (2019). A title. Journal, 12(3), 45–67. https://doi.org/10.1016/j.x.2019.05.003');
  t.ok(k8 && k8.first === 'smith' && k8.year === '2019' && !k8.etal, `APA: Smith 2019, two authors (${JSON.stringify(k8)})`);
  const k9 = key('Ortiz-León, G. N., Loinard, L., Kounkel, M. A., et al. 2017, ApJ, 834, 141');
  t.ok(k9 && k9.first === 'ortizleon', `a hyphenated surname with an accent (${JSON.stringify(k9)})`);
  t.ok(A.entryKey('Some text without a year at all, just words.') === null, 'no year: no key');
  t.ok(A.entryKey('arXiv:2307.14282 [hep-th]') === null, 'an arXiv number is no year');
  const k11 = key('Orevaoghene Ahia, Sachin Kumar, Hila Gonen, Jungo Kasai, David Mortensen, Noah Smith, and Yulia Tsvetkov. 2023. Do all languages cost the same?');
  t.ok(k11 && k11.firsts.includes('ahia') && k11.etal && k11.year === '2023', `ACL: the given names first — the surname among the first author's names (${JSON.stringify(k11)})`);
  const k10 = key('J. Smith and K. Jones, Phys. Rev. Lett. 12, 345 (2020).');
  t.ok(k10 && k10.first === 'smith' && k10.year === '2020', `initials first: Smith 2020 (${JSON.stringify(k10)})`);

  // ── citations in a sentence ──
  const cites = (s) => A.findCites(s).map((c) => `${s.slice(c.a0, c.a1) || '·'}|${s.slice(c.y0, c.y1)}${c.etal ? '|etal' : ''}`);
  t.eq(cites('arises from several processes (Cody et al. 2014; Cody & Hillenbrand 2018; Fischer et al. 2023).'), ['Cody et al.|2014|etal', 'Cody & Hillenbrand|2018', 'Fischer et al.|2023|etal'], 'parenthetical, three citations');
  t.eq(cites('(e.g. Joy 1945; Herbst et al. 1994)'), ['Joy|1945', 'Herbst et al.|1994|etal'], '"e.g." is no name');
  t.eq(cites('Recently, Liu, Mei, and Shi (2015) have combined these'), ['Recently, Liu, Mei, and Shi|2015'], 'narrative with three authors (the sentence’s first word is dropped when the entry is resolved)');
  t.eq(cites('(Hunt & Reffert 2021, 2023, 2024)'), ['Hunt & Reffert|2021', '·|2023', '·|2024'], 'several years of the same authors');
  t.eq(cites('as found by Smith (2014a, b) and'), ['Smith|2014a', '·|b'], 'a letter going on from a year with a letter');
  t.eq(cites('Lorden’s (1971) procedure'), ['Lorden|1971'], 'a possessive');
  t.eq(cites('(Gaia Collaboration et al. 2023b)'), ['Gaia Collaboration et al.|2023b|etal'], 'a collaboration');
  t.eq(cites('In 2022, the market changed and since 1990 prices rose'), [], 'years that no name stands before are no citations');
  t.eq(cites('the 1990s and the period 2014–2016'), [], 'a decade, a range');
  t.eq(cites('see doi:10.1016/j.jfluidmech.2019.05.003 and arXiv:2307.14282'), [], 'identifiers');
  t.eq(cites('(Smith et al., 2019)'), ['Smith et al.|2019|etal'], 'APA: a comma before the year');
  t.eq(cites('as shown by van der Walt et al. (2014)'), ['van der Walt et al.|2014|etal'], 'a particle in a narrative citation');

  // ── which entry ──
  const entries = [
    'Cody, A. M., Stauffer, J., Baglin, A., et al. 2014, AJ, 147, 82',
    'Cody, A. M. & Hillenbrand, L. A. 2018, AJ, 156, 71',
    'Fischer, W. J., Hillenbrand, L. A., Herczeg, G. J., et al. 2023, in Protostars and Planets VII',
    'Hunt, E. L. & Reffert, S. 2021, A&A, 646, A104',
    'Hunt, E. L. & Reffert, S. 2023, A&A, 673, A114',
    'Smith, J. 2014a, ApJ, 1, 1',
    'Smith, J. 2014b, ApJ, 2, 2',
    'Liu, K., Mei, Y., and Shi, J. (2015). An adaptive sampling strategy.',
    'Bertanha, M. (2020): “Regression Discontinuity Design with Many Thresholds,”',
    'Bertanha, M., M. Luflade, and I. Mourifié (2026): “Causal Effects in Matching Mechanisms”',
  ].map(A.entryKey);
  const which = (s) => A.findCites(s).map((c) => { const r = A.resolveCite(c, entries); return r ? `${r.entry}@${s.slice(r.a0, c.a1)}` : 'none'; });
  {
    const acl = ['Orevaoghene Ahia, Sachin Kumar, Hila Gonen, Jungo Kasai, David Mortensen, Noah Smith, and Yulia Tsvetkov. 2023. Do all languages cost the same?',
      'Taku Kudo and John Richardson. 2018. SentencePiece: A simple and language independent subword tokenizer.', 'Aleksandar Petrov, Emanuele La Malfa, Philip Torr, and Adel Bibi. 2023. Language model tokenizers introduce unfairness.'].map(A.entryKey);
    const w2 = (s) => A.findCites(s).map((c) => A.resolveCite(c, acl)?.entry ?? 'none');
    t.eq(w2('far more tokens in other languages (Petrov et al., 2023; Ahia et al., 2023), as SentencePiece (Kudo and Richardson, 2018)'), [2, 0, 1], 'ACL: citations by surname find the entries that give the first names first');
  }
  t.eq(which('(Cody et al. 2014; Cody & Hillenbrand 2018; Fischer et al. 2023)'), ['0@Cody et al.', '1@Cody & Hillenbrand', '2@Fischer et al.'], 'each citation its entry');
  t.eq(which('(Hunt & Reffert 2021, 2023, 2024)'), ['3@Hunt & Reffert', '4@', 'none'], 'the next years: the same authors’ entries; a year without an entry: none');
  t.eq(which('Smith (2014a, b)'), ['5@Smith', '6@'], 'the letters tell the two entries apart');
  t.eq(which('as Smith (2014) showed'), ['none'], 'two entries of Smith 2014 and no letter: none (not a guess)');
  t.eq(which('Recently, Liu, Mei, and Shi (2015) have'), ['7@Liu, Mei, and Shi'], 'the author part starts at the first author');
  t.eq(which('Following Bertanha (2020), we'), ['8@Bertanha'], 'a word before the name at a sentence’s start is dropped');
  t.eq(which('as in Bertanha et al. (2026)'), ['9@Bertanha et al.'], 'the same first author in another year');
  t.eq(which('(Doe 2014)'), ['none'], 'a name of no entry');

  // ── links in HTML ──
  let n = 0;
  const link = (i) => `<a href="#ref-${i}" id="c${++n}">`;
  const run = (html) => { n = 0; return A.linkCitations(html, (c) => A.resolveCite(c, entries), link).html; };
  t.eq(run('<p>processes (Cody et al. 2014; Cody &amp; Hillenbrand 2018).</p>'), '<p>processes (<a href="#ref-0" id="c1">Cody et al. 2014</a>; <a href="#ref-1" id="c2">Cody &amp; Hillenbrand 2018</a>).</p>', 'parenthetical: one link each, the &amp; kept');
  t.eq(run('<p>Following Bertanha (2020), we</p>'), '<p>Following <a href="#ref-8" id="c1">Bertanha</a> (<a href="#ref-8" id="c2">2020</a>), we</p>', 'narrative: the name and the year, as natbib links them');
  t.eq(run('<p>as found by Fischer <i>et al.</i> 2023 and</p>'), '<p>as found by <a href="#ref-2" id="c1">Fischer <i>et al.</i> 2023</a> and</p>', 'a link round an italic “et al.”, well formed');
  t.eq(run('<p>(Hunt &amp; Reffert 2021, 2023)</p>'), '<p>(<a href="#ref-3" id="c1">Hunt &amp; Reffert 2021</a>, <a href="#ref-4" id="c2">2023</a>)</p>', 'the next year its own link');
  t.eq(run('<p>see <a href="x">Cody et al. 2014</a> and <sup>Smith 2014a</sup></p>'), '<p>see <a href="x">Cody et al. 2014</a> and <sup>Smith 2014a</sup></p>', 'nothing inside a link or a raised mark');
  t.eq(run('<p>Smith (2014) and Doe (2015)</p>'), '<p>Smith (2014) and Doe (2015)</p>', 'nothing that names no single entry');
  const tagCut = run('<p>by <b>Cody et</b> al. 2014</p>');
  t.ok(!/<a[^>]*><b>Cody et<\/b> al\. 2014<\/a>/.test(tagCut) && (tagCut.match(/<a /g) || []).length <= 2 && !/<a[^>]*>[^<]*<\/b>/.test(tagCut), `a link never cuts a tag in two (${tagCut})`);
};
