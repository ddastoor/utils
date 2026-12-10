#!/usr/bin/env python3
"""The places of the DIGIPIN & Plus Codes tab (src/lib/plusplaces.json), from GeoNames:

    python3 -m venv /tmp/gn && /tmp/gn/bin/pip install geonamescache==3.0.2
    /tmp/gn/bin/python -I scripts/make-plus-places.py

A short Plus Code ("J675+HJ") names a place only beside a town ("J675+HJ New Delhi"): the tab finds the town typed after a
short code, and names the nearest town to make a code short. GeoNames (geonames.org, CC BY 4.0 — the tab says so) as
geonamescache 3.0.2 carries it: India's places of 1,000 people and more (cities1000 — towns and large villages), the rest of the
world's of 50,000 and more (cities15000). Names as the World Clock writes them (scripts/make-worldclock-cities.py: RENAME, the
marks of a scholar's transliteration dropped — PLAIN —, its ALIAS list of other names), largest first.

One line a place: "name|lat|lon|country|thousands|aliases" — latitude and longitude to four decimals (about 10 m), the
population in thousands (at least 1: only the largest of one name is told apart by it), aliases separated by ",".
"countries": each country's code and English name; "countryAliases": what else people call some of them (the World Clock's
COUNTRY_ALIAS).
"""
import importlib.util, json, unicodedata
from pathlib import Path

import geonamescache

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'src/lib/plusplaces.json'
spec = importlib.util.spec_from_file_location('wc', ROOT / 'scripts/make-worldclock-cities.py')
wc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(wc)
DATA = Path(geonamescache.__file__).parent / 'data'
WORLD_MIN = 50_000


def shown(c):
    n = wc.RENAME.get((c['name'], c['countrycode'], c.get('admin1code'))) or wc.RENAME.get((c['name'], c['countrycode'])) or c['name']
    drop = wc.PLAIN.get(c['countrycode'])
    if drop:
        n = unicodedata.normalize('NFC', ''.join(ch for ch in unicodedata.normalize('NFD', n) if ch not in drop))
    return n.replace('|', ' ')


def deg(v):
    s = f'{v:.4f}'.rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


def main():
    india = [c for c in json.loads((DATA / 'cities1000.json').read_text()).values() if c['countrycode'] == 'IN']
    world = [c for c in json.loads((DATA / 'cities15000.json').read_text()).values() if c['countrycode'] != 'IN' and c['population'] >= WORLD_MIN]
    chosen = sorted(india + world, key=lambda c: (-c['population'], c['geonameid']))
    alias = {(k[0], k[1]): v for k, v in wc.ALIAS.items()}
    lines, seen = [], set()
    for c in chosen:
        name = shown(c)
        if ',' in name:  # an address GeoNames lists as a place ("Harsiddhi Society, Ram Talavadi, Mission Road, Nadiad")
            continue
        key = (name.lower(), c['countrycode'], round(c['latitude'], 2), round(c['longitude'], 2))
        if key in seen:  # the same place twice (GeoNames lists a few twice)
            continue
        seen.add(key)
        lines.append('|'.join([name, deg(c['latitude']), deg(c['longitude']), c['countrycode'], str(max(1, round(c['population'] / 1000))),
                               alias.get((name, c['countrycode']), '')]))
    gc = geonamescache.GeonamesCache()
    used = sorted({l.split('|')[3] for l in lines})
    countries = {cc: gc.get_countries()[cc]['name'] for cc in used}
    OUT.write_text(json.dumps({
        'source': 'GeoNames (geonames.org, CC BY 4.0) via geonamescache 3.0.2: India’s places of 1,000 people and more, the world’s of 50,000 and more',
        'countries': countries, 'countryAliases': {cc: a for cc, a in sorted(wc.COUNTRY_ALIAS.items()) if cc in countries},
        'places': '\n'.join(lines),
    }, ensure_ascii=False, separators=(',', ':')) + '\n')
    n_in = sum(1 for l in lines if l.split('|')[3] == 'IN')
    print(f'{len(lines)} places ({n_in} in India) in {len(countries)} countries → {OUT.relative_to(ROOT)} ({OUT.stat().st_size:,} bytes)')


if __name__ == '__main__':
    main()
