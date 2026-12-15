using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using WellTracker.Api.Data;
using WellTracker.Api.Models;
using WellTracker.Api.Services;

namespace WellTracker.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/wells")]
public class WellsController(AppDbContext db, ForecastService forecasts, AnomalyService anomalies) : ControllerBase
{
    [HttpGet]
    public async Task<List<WellDto>> GetAll() =>
        await db.Wells.AsNoTracking().OrderBy(w => w.Name)
            .Select(w => new WellDto(w.Id, w.Name, w.FieldId, w.Field!.Name, w.Latitude, w.Longitude, w.SpudDate, w.Status.ToString()))
            .ToListAsync();

    [HttpGet("{id:int}")]
    public async Task<ActionResult<WellDto>> Get(int id)
    {
        var well = await db.Wells.AsNoTracking().Where(w => w.Id == id)
            .Select(w => new WellDto(w.Id, w.Name, w.FieldId, w.Field!.Name, w.Latitude, w.Longitude, w.SpudDate, w.Status.ToString()))
            .SingleOrDefaultAsync();
        return well is null ? NotFound() : well;
    }

    [HttpPost]
    [Authorize(Roles = Roles.AdminOrEngineer)]
    public async Task<ActionResult<WellDto>> Create(WellUpsert dto)
    {
        if (!await db.Fields.AnyAsync(f => f.Id == dto.FieldId)) return Problem("Saha bulunamadı.", statusCode: 400);
        if (await db.Wells.AnyAsync(w => w.Name == dto.Name)) return Problem("Bu isimde bir kuyu zaten var.", statusCode: 409);
        var well = new Well { Name = dto.Name, FieldId = dto.FieldId, Latitude = dto.Latitude, Longitude = dto.Longitude, SpudDate = dto.SpudDate, Status = dto.Status };
        db.Wells.Add(well);
        await db.SaveChangesAsync();
        return CreatedAtAction(nameof(Get), new { id = well.Id }, (await Get(well.Id)).Value);
    }

    [HttpPut("{id:int}")]
    [Authorize(Roles = Roles.AdminOrEngineer)]
    public async Task<IActionResult> Update(int id, WellUpsert dto)
    {
        var well = await db.Wells.FindAsync(id);
        if (well is null) return NotFound();
        if (!await db.Fields.AnyAsync(f => f.Id == dto.FieldId)) return Problem("Saha bulunamadı.", statusCode: 400);
        if (await db.Wells.AnyAsync(w => w.Name == dto.Name && w.Id != id)) return Problem("Bu isimde bir kuyu zaten var.", statusCode: 409);
        (well.Name, well.FieldId, well.Latitude, well.Longitude, well.SpudDate, well.Status) =
            (dto.Name, dto.FieldId, dto.Latitude, dto.Longitude, dto.SpudDate, dto.Status);
        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpDelete("{id:int}")]
    [Authorize(Roles = Roles.Admin)]
    public async Task<IActionResult> Delete(int id)
    {
        var deleted = await db.Wells.Where(w => w.Id == id).ExecuteDeleteAsync();
        if (deleted == 0) return NotFound();
        forecasts.Invalidate(id);
        return NoContent();
    }

    [HttpGet("{id:int}/equipment")]
    public async Task<List<EquipmentDto>> Equipment(int id) =>
        await db.Equipment.AsNoTracking().Where(e => e.WellId == id).OrderBy(e => e.Type)
            .Select(e => new EquipmentDto(e.Id, e.Type, e.SerialNo, e.InstalledAt)).ToListAsync();

    [HttpGet("{id:int}/forecast")]
    public async Task<ActionResult<WellForecast>> Forecast(int id, [FromQuery] int months = 12)
    {
        var result = await forecasts.GetForecastAsync(id, Math.Clamp(months, 1, 60));
        return result is null ? NotFound() : result;
    }

    [HttpGet("{id:int}/anomalies")]
    public async Task<List<Anomaly>> Anomalies(int id, [FromQuery] int lookbackDays = 365) =>
        await anomalies.GetForWellAsync(id, Math.Clamp(lookbackDays, 1, 3650));
}
