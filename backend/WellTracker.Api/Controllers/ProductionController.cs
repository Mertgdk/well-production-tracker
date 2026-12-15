using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using WellTracker.Api.Data;
using WellTracker.Api.Models;

namespace WellTracker.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/production")]
public class ProductionController(AppDbContext db) : ControllerBase
{
    public const int MaxPageSize = 1000;

    // Bir kuyunun sayfalı günlük üretimi. (WellId, Date) indeksini kullanır.
    [HttpGet]
    public async Task<PagedResult<ProductionDto>> Get(
        [FromQuery] int wellId, [FromQuery] DateOnly? from, [FromQuery] DateOnly? to,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 100, [FromQuery] bool desc = false)
    {
        page = Math.Max(page, 1);
        pageSize = Math.Clamp(pageSize, 1, MaxPageSize);

        var q = db.DailyProductions.AsNoTracking().Where(p => p.WellId == wellId);
        if (from is not null) q = q.Where(p => p.Date >= from);
        if (to is not null) q = q.Where(p => p.Date <= to);

        int total = await q.CountAsync();
        var items = await (desc ? q.OrderByDescending(p => p.Date) : q.OrderBy(p => p.Date))
            .Skip((page - 1) * pageSize).Take(pageSize)
            .Select(p => new ProductionDto(p.Date, p.OilBbl, p.GasMcf, p.WaterBbl))
            .ToListAsync();
        return new PagedResult<ProductionDto>(items, page, pageSize, total);
    }

    // Genel bakış grafiği için kuyuların günlük ya da aylık toplamları. Toplama SQL'de yapılır (GROUP BY).
    [HttpGet("totals")]
    public async Task<ActionResult<List<ProductionDto>>> Totals(
        [FromQuery] DateOnly? from, [FromQuery] DateOnly? to, [FromQuery] int? fieldId, [FromQuery] string granularity = "day")
    {
        var q = db.DailyProductions.AsNoTracking();
        if (from is not null) q = q.Where(p => p.Date >= from);
        if (to is not null) q = q.Where(p => p.Date <= to);
        if (fieldId is not null) q = q.Where(p => p.Well!.FieldId == fieldId);

        // Toplamlar C# tarafında yuvarlanır: PostgreSQL'in round(x, n) fonksiyonu double precision kabul etmez.
        static ProductionDto Rounded(DateOnly d, double oil, double gas, double water) =>
            new(d, Math.Round(oil, 1), Math.Round(gas, 1), Math.Round(water, 1));

        if (granularity == "day")
        {
            var rows = await q.GroupBy(p => p.Date)
                .OrderBy(g => g.Key)
                .Select(g => new { g.Key, Oil = g.Sum(p => p.OilBbl), Gas = g.Sum(p => p.GasMcf), Water = g.Sum(p => p.WaterBbl) })
                .ToListAsync();
            return rows.Select(r => Rounded(r.Key, r.Oil, r.Gas, r.Water)).ToList();
        }

        if (granularity == "month")
        {
            var rows = await q.GroupBy(p => new { p.Date.Year, p.Date.Month })
                .OrderBy(g => g.Key.Year).ThenBy(g => g.Key.Month)
                .Select(g => new { g.Key.Year, g.Key.Month, Oil = g.Sum(p => p.OilBbl), Gas = g.Sum(p => p.GasMcf), Water = g.Sum(p => p.WaterBbl) })
                .ToListAsync();
            return rows.Select(r => Rounded(new DateOnly(r.Year, r.Month, 1), r.Oil, r.Gas, r.Water)).ToList();
        }

        return Problem("granularity yalnızca 'day' ya da 'month' olabilir.", statusCode: 400);
    }
}
