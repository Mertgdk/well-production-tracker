using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using WellTracker.Api.Data;
using WellTracker.Api.Models;

namespace WellTracker.Api.Controllers;

// Arayüzün açılır listeler ve genel bakış ekranı için kullandığı küçük, salt okunur uçlar.
[ApiController]
[Authorize]
[Route("api")]
public class LookupController(AppDbContext db) : ControllerBase
{
    [HttpGet("fields")]
    public async Task<List<FieldDto>> Fields() =>
        await db.Fields.AsNoTracking().OrderBy(f => f.Name)
            .Select(f => new FieldDto(f.Id, f.Name, f.Region, f.Wells.Count)).ToListAsync();

    [HttpGet("users")]
    [Authorize(Roles = Roles.AdminOrEngineer)]
    public async Task<List<UserDto>> Users([FromQuery] UserRole? role) =>
        await db.Users.AsNoTracking()
            .Where(u => role == null || u.Role == role)
            .OrderBy(u => u.Username)
            .Select(u => new UserDto(u.Id, u.Username, u.Role.ToString())).ToListAsync();

    [HttpGet("dashboard")]
    public async Task<DashboardDto> Dashboard()
    {
        var latest = await db.DailyProductions.MaxAsync(p => (DateOnly?)p.Date);
        double oil = 0, gas = 0, water = 0;
        double? change = null;
        if (latest is not null)
        {
            var day = await db.DailyProductions.Where(p => p.Date == latest)
                .GroupBy(_ => 1)
                .Select(g => new { Oil = g.Sum(p => p.OilBbl), Gas = g.Sum(p => p.GasMcf), Water = g.Sum(p => p.WaterBbl) })
                .SingleAsync();
            (oil, gas, water) = (day.Oil, day.Gas, day.Water);

            // Son günü, ondan önceki 30 günün ortalama günlük toplamıyla karşılaştır.
            var from = latest.Value.AddDays(-30);
            var prev = await db.DailyProductions.Where(p => p.Date >= from && p.Date < latest)
                .GroupBy(p => p.Date).Select(g => g.Sum(p => p.OilBbl)).ToListAsync();
            if (prev.Count > 0 && prev.Average() > 0)
                change = Math.Round((oil - prev.Average()) / prev.Average() * 100, 1);
        }

        var open = db.MaintenanceRequests.Where(r => r.Status != MaintenanceStatus.Done);
        return new DashboardDto(
            latest, Math.Round(oil, 1), Math.Round(gas, 1), Math.Round(water, 1), change,
            await db.Wells.CountAsync(),
            await db.Wells.CountAsync(w => w.Status == WellStatus.Active),
            await open.CountAsync(),
            await open.CountAsync(r => r.Priority == MaintenancePriority.Critical),
            await open.CountAsync(r => r.Source == MaintenanceSource.Anomaly));
    }
}
