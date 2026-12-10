#!/usr/bin/env python3
"""The Calendar Converter's independent references: each calendar read by a library that has nothing to do with ICU.

  python3 -m venv V && V/bin/pip install convertdate==2.4.0 hijridate==2.6.0 pyluach==2.3.0 lunardate==0.3.1 sxtwl==2.0.7 \
      korean_lunar_calendar==0.4.0 jdatetime==6.1.1
  V/bin/python -I scripts/make-calendar-reference.py tests/fixtures/calendars/reference.json

Every calendar is written as its years: the day (days since 1 January 1970) its first year begins, then each year's length, its
leap years or its months' lengths — so that every day of those years is fixed. tests/unit/calendars.test.mjs holds the tab's
engine (the browser's Intl, ICU) to them.
- Hebrew 5000 – 6499 AM (1239 – 2739 CE): pyluach (the year lengths; the months follow from them)
- Hijri, tabular: 1 – 9600 AH: convertdate.islamic (the civil, Friday-epoch reckoning)
- Hijri, Umm al-Qura: 1343 – 1500 AH (1924 – 2077): hijridate (Saudi Arabia's published tables), every month's length (its last
  digit: the tables of 1343 – 1364 AH have months of 28 and 31 days)
- Persian: 1 – 1502 SH by jdatetime (the 33-year rule) and 1277 – 1699 SH by convertdate.persian (the March equinox at Tehran)
- Indian National: 1 – 9920 Saka, convertdate.indian_civil; Coptic: 1 – 9715 AM, convertdate.coptic
- Chinese: 1901 – 2099, lunardate (the Hong Kong Observatory's tables), and 1901 – 2100 by sxtwl 2.0.7 (寿星天文历, astronomical);
  Korean (Dangi): 1901 – 2049, korean_lunar_calendar (KASI's data)
- Julian calendar and Julian Day Numbers: convertdate.julian, convertdate.julianday on 2,000 random days; ISO weeks: Python's date
"""
import datetime as dt
from importlib.metadata import version
import json
import random
import sys

import convertdate
from convertdate import coptic, indian_civil, islamic, julian, julianday, persian
import hijridate
import jdatetime
from korean_lunar_calendar import KoreanLunarCalendar
from lunardate import LunarDate
import sxtwl
from pyluach import dates as heb

EPOCH = dt.date(1970, 1, 1)


def day(d):
    return (d - EPOCH).days


def gday(t):
    return day(dt.date(*t))


def starts_to(first, last, start_of):
    """the first year's first day and each year's length"""
    s = [start_of(y) for y in range(first, last + 2)]
    return {'first': first, 'start': s[0], 'lengths': [b - a for a, b in zip(s, s[1:])]}


def leaps(first, last, start_of, common):
    """the first day and a string of 0 / 1: each year a leap year (longer than `common` days) or not"""
    r = starts_to(first, last, start_of)
    assert all(n in (common, common + 1) for n in r['lengths']), set(r['lengths'])
    return {'first': first, 'start': r['start'], 'leap': ''.join('1' if n > common else '0' for n in r['lengths'])}


ref = {'versions': {p: version(p) for p in ('convertdate', 'hijridate', 'pyluach', 'lunardate', 'sxtwl', 'korean_lunar_calendar', 'jdatetime')}}

ref['hebrew'] = starts_to(5000, 6499, lambda y: day(heb.HebrewDate(y, 7, 1).to_pydate()))
ref['islamic-civil'] = leaps(1, 9600, lambda y: gday(islamic.to_gregorian(y, 1, 1)), 354)

uq = {'first': 1343, 'start': day(hijridate.Hijri(1343, 1, 1).to_gregorian()), 'months': ''}
for y in range(1343, 1501):
    for m in range(1, 13):
        n = hijridate.Hijri(y, m, 1).month_length()
        # the tables of the 1340s and 1350s AH (1924 – 1945) have months of 28 and 31 days: the last digit of each length
        assert n in (28, 29, 30, 31)
        uq['months'] += str(n % 10)
ref['islamic-umalqura'] = uq

ref['persian33'] = leaps(1, 1502, lambda y: day(jdatetime.date(y, 1, 1).togregorian()), 365)
ref['persianAstro'] = leaps(1277, 1699, lambda y: gday(persian.to_gregorian(y, 1, 1)), 365)
ref['indian'] = leaps(1, 9920, lambda y: gday(indian_civil.to_gregorian(y, 1, 1)), 365)
ref['coptic'] = leaps(1, 9715, lambda y: gday(coptic.to_gregorian(y, 1, 1)), 365)


def chinese_year(y):
    leap = LunarDate.leap_month_for_year(y) or 0
    months = []
    for m in range(1, 13):
        months.append((m, False))
        if m == leap:
            months.append((m, True))
    starts = [day(LunarDate(y, m, 1, lp).to_solar_date()) for m, lp in months] + [day(LunarDate(y + 1, 1, 1).to_solar_date())]
    return [leap, ''.join('1' if b - a == 30 else '0' for a, b in zip(starts, starts[1:]))]


ref['chinese'] = {'first': 1901, 'start': day(LunarDate(1901, 1, 1).to_solar_date()), 'years': [chinese_year(y) for y in range(1901, 2099)]}


def sx_year(y):
    leap = sxtwl.getRunMonth(y)
    months = []
    for m in range(1, 13):
        months.append((m, False))
        if m == leap:
            months.append((m, True))
    return [leap, ''.join('1' if sxtwl.getLunarMonthNum(y, m, lp) == 30 else '0' for m, lp in months)]


d = sxtwl.fromLunar(1901, 1, 1, False)
ref['chineseSxtwl'] = {'first': 1901, 'start': day(dt.date(d.getSolarYear(), d.getSolarMonth(), d.getSolarDay())),
                       'years': [sx_year(y) for y in range(1901, 2101)]}


def korean_start(y, m, leap):
    c = KoreanLunarCalendar()
    if not c.setLunarDate(y, m, 1, leap):
        return None
    return day(dt.date.fromisoformat(c.SolarIsoFormat()))


def dangi_year(y):
    months, leap = [], 0
    for m in range(1, 13):
        months.append(korean_start(y, m, False))
        s = korean_start(y, m, True)
        if s is not None and s != months[-1]:
            months.append(s)
            leap = m
    starts = months + [korean_start(y + 1, 1, False)]
    return [leap, ''.join('1' if b - a == 30 else '0' for a, b in zip(starts, starts[1:]))]


ref['dangi'] = {'first': 1901, 'start': korean_start(1901, 1, False), 'years': [dangi_year(y) for y in range(1901, 2049)]}

rng = random.Random(34)
lo, hi = day(dt.date(1, 1, 3)), day(dt.date(9999, 12, 31))
days = sorted(rng.randrange(lo, hi + 1) for _ in range(2000))
ref['julian'] = []
for e in days:
    g = EPOCH + dt.timedelta(days=e)
    jy, jm, jd = julian.from_gregorian(g.year, g.month, g.day)
    jdn = int(julianday.from_gregorian(g.year, g.month, g.day) + 0.5)
    ref['julian'].append([e, jy, jm, jd, jdn])

first_iso = day(dt.date.fromisocalendar(1, 1, 1))
ref['iso'] = {'first': 1, 'start': first_iso,
              'long': ''.join('1' if dt.date(y, 12, 28).isocalendar()[1] == 53 else '0' for y in range(1, 9999))}

json.dump(ref, open(sys.argv[1], 'w'), separators=(',', ':'))
print('written', sys.argv[1])
