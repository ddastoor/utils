// A third reading of the lunisolar calendars for the Calendar Converter's unit suite: .NET's own UmAlQuraCalendar (1318 – 1500 AH),
// ChineseLunisolarCalendar (1901 – 2100) and KoreanLunisolarCalendar (1901 – 2050) — tables of Microsoft's, independent of ICU and of
// the Python libraries the other references come from.
//   dotnet run -c Release --project scripts/calendar-net -- tests/fixtures/calendars/dotnet.json      (apt install dotnet-sdk-10.0)
// Each year: its first day (days since 1 January 1970), its leap month as .NET counts it (the month's place: 7 for a leap month
// after the 6th; 0 for none) and its months' lengths.
using System.Globalization;
using System.Text;

static long Day(DateTime d) => (long)(d - new DateTime(1970, 1, 1)).TotalDays;
var sb = new StringBuilder("{");
void Years(string name, Calendar c, int y0, int y1) {
  sb.Append($"\"{name}\":{{");
  for (int y = y0; y <= y1; y++) {
    int n = c.GetMonthsInYear(y), leap = c is EastAsianLunisolarCalendar e ? e.GetLeapMonth(y) : 0;
    var lens = new List<int>();
    for (int m = 1; m <= n; m++) lens.Add(c.GetDaysInMonth(y, m));
    if (y > y0) sb.Append(',');
    sb.Append($"\"{y}\":[{Day(c.ToDateTime(y, 1, 1, 0, 0, 0, 0))},{leap},[{string.Join(",", lens)}]]");
  }
  sb.Append('}');
}
Years("umalqura", new UmAlQuraCalendar(), 1318, 1500); sb.Append(',');
Years("chinese", new ChineseLunisolarCalendar(), 1901, 2100); sb.Append(',');
Years("korean", new KoreanLunisolarCalendar(), 1901, 2050);
sb.Append('}');
File.WriteAllText(args[0], sb.ToString());
Console.WriteLine("written " + args[0]);
