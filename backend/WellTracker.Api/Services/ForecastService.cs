using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using WellTracker.Api.Data;

namespace WellTracker.Api.Services;

public record DeclineFit(double Qi, double DailyDecline, double AnnualDecline, double RSquared, DateOnly StartDate);
public record ForecastPoint(DateOnly Month, double OilBbl, double AvgRateBblPerDay);
public record WellForecast(int WellId, DeclineFit Fit, List<ForecastPoint> Points);

// Üstel Arps azalımı: q(t) = qi * exp(-D t).
// İki tarafın ln'i alınınca doğru denklemi çıkar: ln q = ln qi - D t,
// bu yüzden (t, ln q) üzerinde en küçük kareler; kesişim a = ln qi ve eğim b = -D verir.
public class ForecastService(AppDbContext db, IMemoryCache cache)
{
    public static readonly TimeSpan CacheDuration = TimeSpan.FromMinutes(10);

    public static DeclineFit Fit(IReadOnlyList<(DateOnly Date, double Rate)> data)
    {
        var points = data.Where(p => p.Rate > 0).OrderBy(p => p.Date).ToList();
        if (points.Count < 2) throw new ArgumentException("En az iki pozitif debi değeri gerekli.");

        var start = points[0].Date;
        int n = points.Count;
        double[] x = points.Select(p => (double)(p.Date.DayNumber - start.DayNumber)).ToArray();
        double[] y = points.Select(p => Math.Log(p.Rate)).ToArray();

        double xMean = x.Average(), yMean = y.Average();
        double sxy = 0, sxx = 0;
        for (int i = 0; i < n; i++)
        {
            sxy += (x[i] - xMean) * (y[i] - yMean);
            sxx += (x[i] - xMean) * (x[i] - xMean);
        }
        if (sxx == 0) throw new ArgumentException("Tüm noktalar aynı güne ait.");

        double b = sxy / sxx;
        double a = yMean - b * xMean;

        double ssRes = 0, ssTot = 0;
        for (int i = 0; i < n; i++)
        {
            double pred = a + b * x[i];
            ssRes += (y[i] - pred) * (y[i] - pred);
            ssTot += (y[i] - yMean) * (y[i] - yMean);
        }
        double r2 = ssTot == 0 ? 1 : 1 - ssRes / ssTot;

        double d = -b;
        return new DeclineFit(Math.Exp(a), d, 1 - Math.Exp(-d * 365), r2, start);
    }

    // lastDate'ten sonraki her takvim ayı için oturtulan günlük debiyi toplar.
    public static List<ForecastPoint> Project(DeclineFit fit, DateOnly lastDate, int months)
    {
        var result = new List<ForecastPoint>();
        var monthStart = new DateOnly(lastDate.Year, lastDate.Month, 1).AddMonths(1);
        for (int m = 0; m < months; m++)
        {
            var month = monthStart.AddMonths(m);
            int days = DateTime.DaysInMonth(month.Year, month.Month);
            double total = 0;
            for (int dd = 0; dd < days; dd++)
            {
                double t = month.AddDays(dd).DayNumber - fit.StartDate.DayNumber;
                total += fit.Qi * Math.Exp(-fit.DailyDecline * t);
            }
            result.Add(new ForecastPoint(month, Math.Round(total, 1), Math.Round(total / days, 2)));
        }
        return result;
    }

    public static string CacheKey(int wellId) => $"forecast-fit:{wellId}";

    public void Invalidate(int wellId) => cache.Remove(CacheKey(wellId));

    // Pahalı kısım (~1000 satırı yükleyip eğri oturtmak) kuyu başına önbellekte tutulur;
    // oturtulan eğriden N ay ileriye tahmin ucuzdur ve her çağrıda hesaplanır.
    public async Task<WellForecast?> GetForecastAsync(int wellId, int months = 12)
    {
        if (!cache.TryGetValue(CacheKey(wellId), out (DeclineFit Fit, DateOnly LastDate) entry))
        {
            var data = await db.DailyProductions.AsNoTracking()
                .Where(p => p.WellId == wellId)
                .OrderBy(p => p.Date)
                .Select(p => new { p.Date, p.OilBbl })
                .ToListAsync();
            if (data.Count(p => p.OilBbl > 0) < 2) return null;

            entry = (Fit(data.Select(p => (p.Date, p.OilBbl)).ToList()), data[^1].Date);
            cache.Set(CacheKey(wellId), entry, CacheDuration);
        }
        return new WellForecast(wellId, entry.Fit, Project(entry.Fit, entry.LastDate, months));
    }
}
