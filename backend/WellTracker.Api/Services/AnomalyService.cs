using Microsoft.EntityFrameworkCore;
using WellTracker.Api.Data;
using WellTracker.Api.Models;

namespace WellTracker.Api.Services;

public record Anomaly(DateOnly Date, double Value, double Mean, double Std, double Z);

// Her günün değerini, önceki `window` günün ortalaması ve standart sapmasıyla karşılaştırır:
//   z = (x - ortalama) / std
// Bir gün şu iki koşul birlikte sağlanırsa anomalidir: z < eşik (istatistiksel olarak olağandışı, varsayılan -3)
// VE x ortalamanın en az minRelativeDrop kadar altında (pratikte anlamlı, varsayılan %20).
// İkinci kural, çok kararlı kuyuların küçük oynamalarda alarm vermesini engeller.
public class AnomalyService(AppDbContext db)
{
    public const int Window = 30;
    public const double Threshold = -3.0;
    public const double MinRelativeDrop = 0.20;
    private static readonly System.Globalization.CultureInfo Tr = System.Globalization.CultureInfo.GetCultureInfo("tr-TR");

    public static List<Anomaly> Detect(IReadOnlyList<(DateOnly Date, double Value)> series,
        int window = Window, double threshold = Threshold, double minRelativeDrop = MinRelativeDrop)
    {
        var result = new List<Anomaly>();
        if (series.Count <= window) return result;

        // Önceki `window` değer için kayan toplamlar tutulur; böylece karmaşıklık O(n * window) yerine O(n) olur.
        double sum = 0, sumSq = 0;
        for (int i = 0; i < window; i++)
        {
            sum += series[i].Value;
            sumSq += series[i].Value * series[i].Value;
        }

        for (int i = window; i < series.Count; i++)
        {
            double mean = sum / window;
            double variance = Math.Max(sumSq / window - mean * mean, 0);
            double std = Math.Sqrt(variance);
            double x = series[i].Value;

            if (std > 1e-9)
            {
                double z = (x - mean) / std;
                if (z < threshold && x <= mean * (1 - minRelativeDrop)) result.Add(new Anomaly(series[i].Date, x, Math.Round(mean, 2), Math.Round(std, 2), Math.Round(z, 2)));
            }

            double old = series[i - window].Value;
            sum += x - old;
            sumSq += x * x - old * old;
        }
        return result;
    }

    public async Task<List<Anomaly>> GetForWellAsync(int wellId, int lookbackDays)
    {
        var series = await LoadSeriesAsync(wellId, lookbackDays);
        return Detect(series);
    }

    // Her kuyunun son verisini tarar ve etkilenen her kuyu için bir Anomali bakım talebi açar;
    // o kuyuda bitmemiş bir anomali talebi zaten varsa yenisini açmaz.
    public async Task<List<MaintenanceRequest>> ScanAndCreateRequestsAsync(int lookbackDays = 60)
    {
        var created = new List<MaintenanceRequest>();
        var wellIds = await db.Wells.AsNoTracking().Select(w => w.Id).ToListAsync();
        var alreadyOpen = await db.MaintenanceRequests.AsNoTracking()
            .Where(r => r.Source == MaintenanceSource.Anomaly && r.Status != MaintenanceStatus.Done)
            .Select(r => r.WellId).ToListAsync();

        foreach (var wellId in wellIds.Except(alreadyOpen))
        {
            var anomalies = Detect(await LoadSeriesAsync(wellId, lookbackDays));
            if (anomalies.Count == 0) continue;

            var worst = anomalies.MinBy(a => a.Z)!;
            var request = new MaintenanceRequest
            {
                WellId = wellId,
                Title = string.Create(Tr, $"Üretim düşüşü tespit edildi ({worst.Date:dd.MM.yyyy})"),
                Description = string.Create(Tr,
                    $"Petrol {worst.Value:F1} bbl/gün, önceki 30 günün ortalaması {worst.Mean:F1} (z = {worst.Z:F1}). Anormal gün sayısı: {anomalies.Count}."),
                Priority = worst.Z < -6 ? MaintenancePriority.Critical : MaintenancePriority.High,
                Source = MaintenanceSource.Anomaly,
            };
            db.MaintenanceRequests.Add(request);
            created.Add(request);
        }
        await db.SaveChangesAsync();
        return created;
    }

    // lookbackDays'e ek olarak bir pencere kadar geçmiş yüklenir; böylece aralığın ilk gününün de tam bir karşılaştırma tabanı olur.
    private async Task<List<(DateOnly Date, double Value)>> LoadSeriesAsync(int wellId, int lookbackDays)
    {
        var last = await db.DailyProductions.Where(p => p.WellId == wellId).MaxAsync(p => (DateOnly?)p.Date);
        if (last is null) return [];
        var from = last.Value.AddDays(-(lookbackDays + Window) + 1);
        var rows = await db.DailyProductions.AsNoTracking()
            .Where(p => p.WellId == wellId && p.Date >= from)
            .OrderBy(p => p.Date)
            .Select(p => new { p.Date, p.OilBbl })
            .ToListAsync();
        return rows.Select(r => (r.Date, r.OilBbl)).ToList();
    }
}
