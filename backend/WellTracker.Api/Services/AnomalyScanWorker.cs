namespace WellTracker.Api.Services;

// Anomali taramasını açılışta bir kez, sonra sabit aralıklarla çalıştırır; böylece bakım talepleri
// kimse butona basmadan otomatik açılır.
public class AnomalyScanWorker(IServiceScopeFactory scopes, IConfiguration config, ILogger<AnomalyScanWorker> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!config.GetValue("AnomalyScan:Enabled", true)) return;
        var interval = TimeSpan.FromHours(config.GetValue("AnomalyScan:IntervalHours", 24.0));
        using var timer = new PeriodicTimer(interval);

        do
        {
            try
            {
                using var scope = scopes.CreateScope();
                var service = scope.ServiceProvider.GetRequiredService<AnomalyService>();
                var created = await service.ScanAndCreateRequestsAsync();
                log.LogInformation("Anomaly scan finished, {Count} maintenance request(s) created", created.Count);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                log.LogError(ex, "Anomaly scan failed");
            }
        } while (await timer.WaitForNextTickAsync(stoppingToken));
    }
}
