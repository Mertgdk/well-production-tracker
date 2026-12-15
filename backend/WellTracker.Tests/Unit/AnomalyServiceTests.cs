using WellTracker.Api.Services;

namespace WellTracker.Tests;

public class AnomalyServiceTests
{
    private static readonly DateOnly Start = new(2024, 1, 1);

    // 90/110 dönüşümlü seri, çift uzunluklu her pencerede ortalama 100 ve std 10 verir.
    private static List<(DateOnly, double)> Stable(int days, double low = 90, double high = 110) =>
        Enumerable.Range(0, days).Select(i => (Start.AddDays(i), i % 2 == 0 ? low : high)).ToList();

    [Fact]
    public void Detect_NoAnomalies_OnStableSeries() =>
        Assert.Empty(AnomalyService.Detect(Stable(100)));

    [Fact]
    public void Detect_FlagsSuddenDrop_WithCorrectZScore()
    {
        var series = Stable(60);
        series[40] = (series[40].Item1, 50); // (50 - 100) / 10 = -5 ve %50 düşüş

        var result = AnomalyService.Detect(series);

        var a = Assert.Single(result);
        Assert.Equal(Start.AddDays(40), a.Date);
        Assert.Equal(50, a.Value);
        Assert.Equal(100, a.Mean, 6);
        Assert.Equal(10, a.Std, 6);
        Assert.Equal(-5, a.Z, 6);
    }

    [Fact]
    public void Detect_IgnoresDropsAboveZThreshold()
    {
        var series = Stable(60);
        series[40] = (series[40].Item1, 75); // düşüş %25 olsa da z = -2,5

        Assert.Empty(AnomalyService.Detect(series));
    }

    [Fact]
    public void Detect_IgnoresSmallRelativeDrop_EvenWithLowZ()
    {
        // Çok kararlı kuyu: ortalama 100, std 2. 90'a düşüş z = -5 ama yalnızca %10 düşüş.
        var series = Stable(60, 98, 102);
        series[40] = (series[40].Item1, 90);

        Assert.Empty(AnomalyService.Detect(series));
        Assert.Single(AnomalyService.Detect(series, minRelativeDrop: 0));
    }

    [Fact]
    public void Detect_IgnoresSpikesUpward()
    {
        var series = Stable(60);
        series[40] = (series[40].Item1, 200);

        Assert.Empty(AnomalyService.Detect(series));
    }

    [Fact]
    public void Detect_UsesOnlyPreviousWindow_AsBaseline()
    {
        // İlk 30 gün yüksek (ortalama 1000), sonraki günler 100 civarında kararlı.
        // 70. gün 50'ye düşer: taban tüm geçmiş değil, son 30 gün (~100) olmalı.
        var series = Enumerable.Range(0, 80)
            .Select(i => (Start.AddDays(i), i < 30 ? 1000.0 : (i % 2 == 0 ? 90.0 : 110.0))).ToList();
        series[70] = (series[70].Item1, 50);

        var result = AnomalyService.Detect(series);

        Assert.Contains(result, a => a.Date == Start.AddDays(70) && Math.Abs(a.Mean - 100) < 1e-6);
    }

    [Fact]
    public void Detect_ReturnsEmpty_WhenSeriesShorterThanWindow() =>
        Assert.Empty(AnomalyService.Detect(Stable(20)));

    [Fact]
    public void Detect_SkipsZeroVariance()
    {
        var series = Enumerable.Range(0, 40).Select(i => (Start.AddDays(i), 100.0)).ToList();
        Assert.Empty(AnomalyService.Detect(series));
    }
}
