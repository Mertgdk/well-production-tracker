using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using WellTracker.Api.Data;
using WellTracker.Api.Models;
using WellTracker.Api.Services;

namespace WellTracker.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/maintenance")]
public class MaintenanceController(AppDbContext db, AnomalyService anomalies, RouteService routes) : ControllerBase
{
    [HttpGet]
    public async Task<PagedResult<MaintenanceDto>> GetAll(
        [FromQuery] MaintenanceStatus? status, [FromQuery] int? wellId,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 50)
    {
        page = Math.Max(page, 1);
        pageSize = Math.Clamp(pageSize, 1, 200);

        var q = db.MaintenanceRequests.AsNoTracking();
        if (status is not null) q = q.Where(r => r.Status == status);
        if (wellId is not null) q = q.Where(r => r.WellId == wellId);

        int total = await q.CountAsync();
        var items = await q.OrderByDescending(r => r.Priority).ThenByDescending(r => r.CreatedAt).ThenBy(r => r.Id)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .Select(r => new MaintenanceDto(r.Id, r.WellId, r.Well!.Name, r.Title, r.Description, r.Status.ToString(),
                r.Priority.ToString(), r.Source.ToString(), r.CreatedAt, r.CompletedAt,
                r.AssignedToUserId, r.AssignedTo == null ? null : r.AssignedTo.Username))
            .ToListAsync();
        return new PagedResult<MaintenanceDto>(items, page, pageSize, total);
    }

    [HttpPost]
    public async Task<IActionResult> Create(MaintenanceCreate dto)
    {
        if (!await db.Wells.AnyAsync(w => w.Id == dto.WellId)) return Problem("Kuyu bulunamadı.", statusCode: 400);
        if (dto.EquipmentId is not null && !await db.Equipment.AnyAsync(e => e.Id == dto.EquipmentId && e.WellId == dto.WellId))
            return Problem("Seçilen ekipman bu kuyuya ait değil.", statusCode: 400);

        var request = new MaintenanceRequest
        {
            WellId = dto.WellId, Title = dto.Title.Trim(), Description = dto.Description,
            Priority = dto.Priority, EquipmentId = dto.EquipmentId, Source = MaintenanceSource.Manual,
        };
        db.MaintenanceRequests.Add(request);
        await db.SaveChangesAsync();
        return Created($"/api/maintenance/{request.Id}", new { request.Id });
    }

    // Her rol işi Açık -> Devam ediyor -> Tamamlandı olarak ilerletebilir (saha işini teknisyen yapar).
    [HttpPut("{id:int}/status")]
    public async Task<IActionResult> UpdateStatus(int id, MaintenanceStatusUpdate dto)
    {
        var request = await db.MaintenanceRequests.FindAsync(id);
        if (request is null) return NotFound();
        if (dto.AssignedToUserId is not null && !await db.Users.AnyAsync(u => u.Id == dto.AssignedToUserId))
            return Problem("Kullanıcı bulunamadı.", statusCode: 400);

        request.Status = dto.Status;
        request.CompletedAt = dto.Status == MaintenanceStatus.Done ? request.CompletedAt ?? DateTime.UtcNow : null;
        if (dto.AssignedToUserId is not null) request.AssignedToUserId = dto.AssignedToUserId;
        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpPost("scan-anomalies")]
    [Authorize(Roles = Roles.AdminOrEngineer)]
    public async Task<IActionResult> ScanAnomalies([FromQuery] int lookbackDays = 60)
    {
        var created = await anomalies.ScanAndCreateRequestsAsync(Math.Clamp(lookbackDays, 1, 365));
        return Ok(new { Created = created.Count, Ids = created.Select(r => r.Id) });
    }

    [HttpGet("route")]
    public async Task<ActionResult<RoutePlan>> Route([FromQuery] int? startWellId)
    {
        var plan = await routes.PlanOpenRequestsAsync(startWellId);
        return plan is null ? NotFound() : plan;
    }
}
