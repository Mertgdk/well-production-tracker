using BenchmarkDotNet.Attributes;
using BenchmarkDotNet.Running;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Npgsql;
using WellTracker.Api.Data;
using WellTracker.Api.Services;

// docker-compose'daki örnek verili veritabanına (port 5433) karşı çalışır.
// dotnet run -c Release --project backend/WellTracker.Benchmarks
BenchmarkSwitcher.FromAssembly(typeof(Db).Assembly).Run(args);

public static class Db
{
    public static readonly string ConnectionString = Environment.GetEnvironmentVariable("WT_BENCH_DB")
        ?? "Host=localhost;Port=5433;Database=welltracker;Username=welltracker;Password=welltracker";

    public static AppDbContext Context() =>
        new(new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(ConnectionString).Options);

    public static int FirstWellId()
    {
        using var db = Context();
        return db.Wells.OrderBy(w => w.Id).Select(w => w.Id).First();
    }
}

// Bir kuyunun üretim listesi (~1095 satır).
// Önce: tüm satırlar izlenen (tracked) entity olarak yüklenir. Sonra: AsNoTracking, ardından AsNoTracking + 100'lük tek sayfa.
[MemoryDiagnoser]
[SimpleJob(warmupCount: 3, iterationCount: 15)]
public class ProductionListBenchmarks
{
    private int _wellId;

    [GlobalSetup] public void Setup() => _wellId = Db.FirstWellId();

    [Benchmark(Baseline = true, Description = "All rows, tracked")]
    public async Task<int> AllTracked()
    {
        await using var db = Db.Context();
        return (await db.DailyProductions.Where(p => p.WellId == _wellId).OrderBy(p => p.Date).ToListAsync()).Count;
    }

    [Benchmark(Description = "All rows, AsNoTracking")]
    public async Task<int> AllNoTracking()
    {
        await using var db = Db.Context();
        return (await db.DailyProductions.AsNoTracking().Where(p => p.WellId == _wellId).OrderBy(p => p.Date).ToListAsync()).Count;
    }

    [Benchmark(Description = "Page of 100, AsNoTracking")]
    public async Task<int> PagedNoTracking()
    {
        await using var db = Db.Context();
        return (await db.DailyProductions.AsNoTracking().Where(p => p.WellId == _wellId)
            .OrderBy(p => p.Date).Skip(500).Take(100).ToListAsync()).Count;
    }
}

// Aynı 90 günlük aralık sorgusu, gerçek tabloda ((WellId, Date) benzersiz indeksi var)
// ve tablonun indekssiz bir kopyasında (sıralı tarama) çalıştırılır.
[MemoryDiagnoser]
[SimpleJob(warmupCount: 3, iterationCount: 15)]
public class IndexBenchmarks
{
    private NpgsqlDataSource _ds = null!;
    private int _wellId;
    private DateOnly _from, _to;

    [GlobalSetup]
    public async Task Setup()
    {
        _ds = NpgsqlDataSource.Create(Db.ConnectionString);
        _wellId = Db.FirstWellId();
        await using (var db = Db.Context())
        {
            var last = await db.DailyProductions.MaxAsync(p => p.Date);
            (_from, _to) = (last.AddDays(-89), last);
        }
        await using var cmd = _ds.CreateCommand(
            """
            DROP TABLE IF EXISTS bench_no_index;
            CREATE TABLE bench_no_index AS SELECT * FROM "DailyProductions";
            ANALYZE bench_no_index;
            ANALYZE "DailyProductions";
            """);
        await cmd.ExecuteNonQueryAsync();
    }

    [GlobalCleanup]
    public async Task Cleanup()
    {
        await using var cmd = _ds.CreateCommand("DROP TABLE IF EXISTS bench_no_index;");
        await cmd.ExecuteNonQueryAsync();
        await _ds.DisposeAsync();
    }

    private async Task<int> Query(string table)
    {
        await using var cmd = _ds.CreateCommand(
            $"""SELECT "Date", "OilBbl" FROM {table} WHERE "WellId" = $1 AND "Date" BETWEEN $2 AND $3 ORDER BY "Date" """);
        cmd.Parameters.AddWithValue(_wellId);
        cmd.Parameters.AddWithValue(_from);
        cmd.Parameters.AddWithValue(_to);
        await using var reader = await cmd.ExecuteReaderAsync();
        int n = 0;
        while (await reader.ReadAsync()) n++;
        return n;
    }

    [Benchmark(Baseline = true, Description = "90-day range, no index")]
    public Task<int> NoIndex() => Query("bench_no_index");

    [Benchmark(Description = "90-day range, (WellId, Date) index")]
    public Task<int> WithIndex() => Query("\"DailyProductions\"");
}

// 12 aylık tahmin: her seferinde tam yükleme + en küçük kareler ile IMemoryCache isabeti karşılaştırılır.
[MemoryDiagnoser]
[SimpleJob(warmupCount: 3, iterationCount: 15)]
public class ForecastBenchmarks
{
    private readonly MemoryCache _cache = new(new MemoryCacheOptions());
    private int _wellId;

    [GlobalSetup]
    public async Task Setup()
    {
        _wellId = Db.FirstWellId();
        await using var db = Db.Context();
        await new ForecastService(db, _cache).GetForecastAsync(_wellId); // önbelleği ısıt
    }

    [Benchmark(Baseline = true, Description = "Forecast, no cache")]
    public async Task<int> NoCache()
    {
        await using var db = Db.Context();
        var f = await new ForecastService(db, new MemoryCache(new MemoryCacheOptions())).GetForecastAsync(_wellId);
        return f!.Points.Count;
    }

    [Benchmark(Description = "Forecast, IMemoryCache hit")]
    public async Task<int> Cached()
    {
        await using var db = Db.Context();
        var f = await new ForecastService(db, _cache).GetForecastAsync(_wellId);
        return f!.Points.Count;
    }
}
