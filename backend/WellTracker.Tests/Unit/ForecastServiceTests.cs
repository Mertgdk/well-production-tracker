using WellTracker.Api.Services;

namespace WellTracker.Tests;

public class ForecastServiceTests
{
    private static readonly DateOnly Start = new(2024, 1, 1);

    private static List<(DateOnly, double)> Exponential(double qi, double d, int days) =>
        Enumerable.Range(0, days).Select(t => (Start.AddDays(t), qi * Math.Exp(-d * t))).ToList();

    [Fact]
    public void Fit_RecoversParameters_FromExactExponentialData()
    {
        var fit = ForecastService.Fit(Exponential(500, 0.001, 365));

        Assert.Equal(500, fit.Qi, 6);
        Assert.Equal(0.001, fit.DailyDecline, 9);
        Assert.Equal(1.0, fit.RSquared, 9);
    }

    [Fact]
    public void Fit_IgnoresZeroRates()
    {
        var data = Exponential(400, 0.002, 100);
        data[50] = (data[50].Item1, 0);

        var fit = ForecastService.Fit(data);

        Assert.Equal(400, fit.Qi, 6);
    }

    [Fact]
    public void Fit_ThrowsOnTooFewPoints() =>
        Assert.Throws<ArgumentException>(() => ForecastService.Fit([(Start, 100.0)]));

    [Fact]
    public void Project_ReturnsDecliningMonthlyVolumes()
    {
        var fit = ForecastService.Fit(Exponential(500, 0.001, 365));

        var points = ForecastService.Project(fit, Start.AddDays(364), 12);

        Assert.Equal(12, points.Count);
        Assert.Equal(new DateOnly(2025, 1, 1), points[0].Month);
        for (int i = 1; i < points.Count; i++)
            Assert.True(points[i].AvgRateBblPerDay < points[i - 1].AvgRateBblPerDay);
        // Ocak 2025, t = 366'da başlar: oradaki günlük debi 500 * e^-0,366.
        Assert.InRange(points[0].AvgRateBblPerDay, 500 * Math.Exp(-0.396), 500 * Math.Exp(-0.366));
    }
}
