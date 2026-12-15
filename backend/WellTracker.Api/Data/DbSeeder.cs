using Microsoft.EntityFrameworkCore;
using WellTracker.Api.Models;

namespace WellTracker.Api.Data;

// Her çalıştırmada aynı çıkan örnek veri üretir: 3 saha, 20 kuyu, 3 yıllık günlük üretim.
// Üretim, çarpımsal gürültülü üstel Arps azalımını izler: q(t) = qi * exp(-D t).
// Anomali dedektörünün bulacağı bir şey olsun diye birkaç kuyuya sona doğru ani düşüş eklenir.
public static class DbSeeder
{
    public const int DaysOfHistory = 3 * 365;
    public static readonly int[] AnomalyWellIndexes = [3, 9, 15];

    public static async Task SeedAsync(AppDbContext db, DateOnly endDate)
    {
        if (await db.Users.AnyAsync()) return;

        db.Users.AddRange(
            new User { Username = "admin", PasswordHash = BCrypt.Net.BCrypt.HashPassword("Admin123!"), Role = UserRole.Admin },
            new User { Username = "engineer", PasswordHash = BCrypt.Net.BCrypt.HashPassword("Engineer123!"), Role = UserRole.Engineer },
            new User { Username = "tech", PasswordHash = BCrypt.Net.BCrypt.HashPassword("Tech123!"), Role = UserRole.Technician });

        var rng = new Random(42);
        var fields = new[]
        {
            new Field { Name = "Kuzey Sahası", Region = "Batman" },
            new Field { Name = "Doğu Sahası", Region = "Diyarbakır" },
            new Field { Name = "Batı Sahası", Region = "Adıyaman" },
        };
        var centers = new[] { (37.88, 41.13), (37.91, 40.24), (37.76, 38.28) };
        db.Fields.AddRange(fields);

        var startDate = endDate.AddDays(-DaysOfHistory + 1);
        var wells = new List<Well>();
        for (int i = 0; i < 20; i++)
        {
            int f = i % 3;
            var well = new Well
            {
                Name = $"W-{i + 1:D2}",
                Field = fields[f],
                Latitude = centers[f].Item1 + (rng.NextDouble() - 0.5) * 0.15,
                Longitude = centers[f].Item2 + (rng.NextDouble() - 0.5) * 0.15,
                SpudDate = startDate.AddDays(-rng.Next(30, 400)),
            };
            well.Equipment.Add(new Equipment { Type = "ESP Pump", SerialNo = $"ESP-{i + 1:D3}", InstalledAt = well.SpudDate });
            well.Equipment.Add(new Equipment { Type = "Wellhead", SerialNo = $"WH-{i + 1:D3}", InstalledAt = well.SpudDate });

            double qi = 300 + rng.NextDouble() * 600;            // başlangıç debisi, bbl/gün
            double dYear = 0.15 + rng.NextDouble() * 0.30;       // yıllık nominal azalım
            double dDay = dYear / 365.0;
            double gor = 0.8 + rng.NextDouble() * 0.7;           // varil petrol başına Mcf gaz (GOR)
            double cut0 = 0.10 + rng.NextDouble() * 0.20;        // başlangıç su kesri
            bool anomaly = AnomalyWellIndexes.Contains(i);

            for (int t = 0; t < DaysOfHistory; t++)
            {
                double oil = qi * Math.Exp(-dDay * t) * (1 + 0.04 * NextGaussian(rng));
                if (anomaly && t >= DaysOfHistory - 20) oil *= 0.45;
                oil = Math.Max(oil, 0);
                double cut = Math.Min(cut0 + 0.15 * t / DaysOfHistory, 0.9);
                well.Productions.Add(new DailyProduction
                {
                    Date = startDate.AddDays(t),
                    OilBbl = Math.Round(oil, 2),
                    GasMcf = Math.Round(oil * gor * (1 + 0.03 * NextGaussian(rng)), 2),
                    WaterBbl = Math.Round(oil * cut / (1 - cut), 2),
                });
            }
            wells.Add(well);
        }
        db.Wells.AddRange(wells);

        db.MaintenanceRequests.AddRange(
            new MaintenanceRequest { Well = wells[0], Title = "Kuyu başı basınç kontrolü", Priority = MaintenancePriority.Low },
            new MaintenanceRequest { Well = wells[5], Title = "ESP pompasında titreşim", Priority = MaintenancePriority.High },
            new MaintenanceRequest { Well = wells[12], Title = "Akış hattında sızıntı", Priority = MaintenancePriority.Critical });

        await db.SaveChangesAsync();
    }

    // Box-Muller dönüşümü: iki düzgün dağılımlı örnekten bir standart normal örnek üretir.
    private static double NextGaussian(Random rng)
    {
        double u1 = 1.0 - rng.NextDouble();
        double u2 = rng.NextDouble();
        return Math.Sqrt(-2.0 * Math.Log(u1)) * Math.Cos(2 * Math.PI * u2);
    }
}
