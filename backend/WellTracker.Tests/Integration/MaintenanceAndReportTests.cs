using System.Net;
using System.Net.Http.Json;
using ClosedXML.Excel;
using WellTracker.Api.Models;
using WellTracker.Api.Services;

namespace WellTracker.Tests.Integration;

[Collection("api")]
public class MaintenanceAndReportTests(ApiFactory api)
{
    private record CreatedId(int Id);
    private record ScanResult(int Created, List<int> Ids);

    private static async Task<List<MaintenanceDto>> AllRequestsAsync(HttpClient client) =>
        (await client.GetAsync<PagedResult<MaintenanceDto>>("/api/maintenance?pageSize=200")).Items;

    private static async Task<int> WellIdAsync(HttpClient client, string name) =>
        (await client.GetAsync<List<WellDto>>("/api/wells")).Single(w => w.Name == name).Id;

    [Fact]
    public async Task List_IsSortedByPriority_AndFiltersByStatus()
    {
        var client = await api.TechnicianAsync();
        var all = await AllRequestsAsync(client);

        var order = new[] { "Critical", "High", "Medium", "Low" };
        var ranks = all.Select(r => Array.IndexOf(order, r.Priority)).ToList();
        Assert.Equal(ranks.Order(), ranks);

        var open = await client.GetAsync<PagedResult<MaintenanceDto>>("/api/maintenance?status=Open");
        Assert.All(open.Items, r => Assert.Equal("Open", r.Status));
    }

    [Fact]
    public async Task Create_Validates_AndStatusFlowSetsCompletedAt()
    {
        var tech = await api.TechnicianAsync();
        var eng = await api.EngineerAsync();
        int wellId = await WellIdAsync(tech, "W-03");

        Assert.Equal(HttpStatusCode.BadRequest,
            (await tech.PostAsJsonAsync("/api/maintenance", new { wellId, title = "x" })).StatusCode); // öncelik yok
        Assert.Equal(HttpStatusCode.BadRequest,
            (await tech.PostAsJsonAsync("/api/maintenance", new { wellId = 999999, title = "x", priority = "Low" })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest,
            (await tech.PostAsJsonAsync("/api/maintenance", new { wellId, title = "", priority = "Low" })).StatusCode);

        var otherWellEquipment = (await tech.GetAsync<List<EquipmentDto>>($"/api/wells/{await WellIdAsync(tech, "W-01")}/equipment"))[0].Id;
        Assert.Equal(HttpStatusCode.BadRequest,
            (await tech.PostAsJsonAsync("/api/maintenance", new { wellId, title = "x", priority = "Low", equipmentId = otherWellEquipment })).StatusCode);

        var ownEquipment = (await tech.GetAsync<List<EquipmentDto>>($"/api/wells/{wellId}/equipment"))[0].Id;
        var res = await tech.PostAsJsonAsync("/api/maintenance", new { wellId, title = "  IT pump noise  ", priority = "High", equipmentId = ownEquipment });
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        int id = (await res.ReadAsync<CreatedId>()).Id;

        var created = (await AllRequestsAsync(tech)).Single(r => r.Id == id);
        Assert.Equal(("IT pump noise", "Open", "High", "Manual"), (created.Title, created.Status, created.Priority, created.Source));

        var techUser = (await eng.GetAsync<List<UserDto>>("/api/users?role=Technician")).Single();
        Assert.Equal(HttpStatusCode.NoContent,
            (await tech.PutAsJsonAsync($"/api/maintenance/{id}/status", new { status = "InProgress", assignedToUserId = techUser.Id })).StatusCode);
        var inProgress = (await AllRequestsAsync(tech)).Single(r => r.Id == id);
        Assert.Equal(("InProgress", "tech"), (inProgress.Status, inProgress.AssignedTo));
        Assert.Null(inProgress.CompletedAt);

        await tech.PutAsJsonAsync($"/api/maintenance/{id}/status", new { status = "Done" });
        var done = (await AllRequestsAsync(tech)).Single(r => r.Id == id);
        Assert.NotNull(done.CompletedAt);
        Assert.Equal("tech", done.AssignedTo); // atama gönderilmezse eskisi korunur

        await tech.PutAsJsonAsync($"/api/maintenance/{id}/status", new { status = "Open" });
        Assert.Null((await AllRequestsAsync(tech)).Single(r => r.Id == id).CompletedAt);

        Assert.Equal(HttpStatusCode.BadRequest,
            (await tech.PutAsJsonAsync($"/api/maintenance/{id}/status", new { status = "Open", assignedToUserId = 999999 })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound,
            (await tech.PutAsJsonAsync("/api/maintenance/999999/status", new { status = "Done" })).StatusCode);
    }

    [Fact]
    public async Task AnomalyScan_OpensOneRequestPerAffectedWell_AndIsIdempotent()
    {
        var tech = await api.TechnicianAsync();
        Assert.Equal(HttpStatusCode.Forbidden, (await tech.PostAsync("/api/maintenance/scan-anomalies", null)).StatusCode);

        var eng = await api.EngineerAsync();
        (await eng.PostAsync("/api/maintenance/scan-anomalies", null)).EnsureSuccessStatusCode();
        var second = await (await eng.PostAsync("/api/maintenance/scan-anomalies", null)).ReadAsync<ScanResult>();
        Assert.Equal(0, second.Created);

        var anomalyWells = (await AllRequestsAsync(eng))
            .Where(r => r.Source == "Anomaly" && r.Status != "Done")
            .Select(r => r.WellName).Order().ToList();
        Assert.Equal(["W-04", "W-10", "W-16"], anomalyWells);
        Assert.All((await AllRequestsAsync(eng)).Where(r => r.Source == "Anomaly"),
            r => Assert.Contains(r.Priority, new[] { "High", "Critical" }));
    }

    [Fact]
    public async Task Route_VisitsEveryOpenRequest_InPriorityOrder()
    {
        var client = await api.TechnicianAsync();
        int start = await WellIdAsync(client, "W-01");

        var plan = await client.GetAsync<RoutePlan>($"/api/maintenance/route?startWellId={start}");
        var openIds = (await AllRequestsAsync(client)).Where(r => r.Status != "Done").Select(r => r.Id).Order();

        Assert.Equal(openIds, plan.Stops.Select(s => s.RequestId).Concat(plan.UnreachableRequestIds).Order());
        Assert.Empty(plan.UnreachableRequestIds);
        var priorities = plan.Stops.Select(s => (int)s.Priority).ToList();
        Assert.Equal(priorities.OrderDescending(), priorities);
        Assert.Equal(plan.Stops.Sum(s => s.LegKm), plan.TotalKm, tolerance: 0.05);

        int current = start;
        foreach (var stop in plan.Stops)
        {
            Assert.Equal(current, stop.Path[0]);
            Assert.Equal(stop.WellId, stop.Path[^1]);
            current = stop.WellId;
        }

        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/maintenance/route?startWellId=999999")).StatusCode);
    }

    [Fact]
    public async Task MonthlyReport_IsValidXlsx_WithOneRowPerWell()
    {
        var client = await api.TechnicianAsync();
        var d = await client.GetAsync<DashboardDto>("/api/dashboard");
        var month = d.LatestDate!.Value.AddMonths(-1);

        var res = await client.GetAsync($"/api/reports/monthly?year={month.Year}&month={month.Month}");

        res.EnsureSuccessStatusCode();
        Assert.Equal("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", res.Content.Headers.ContentType?.MediaType);
        Assert.Equal($"production-{month.Year}-{month.Month:D2}.xlsx", res.Content.Headers.ContentDisposition?.FileNameStar ?? res.Content.Headers.ContentDisposition?.FileName);

        using var wb = new XLWorkbook(await res.Content.ReadAsStreamAsync());
        var ws = wb.Worksheet(1);
        Assert.Equal("Field", ws.Cell(1, 1).GetString());
        var wellRows = ws.RowsUsed().Skip(1).Where(r => r.Cell(1).GetString() != "TOTAL").ToList();
        Assert.True(wellRows.Count >= 20);
        int daysInMonth = DateTime.DaysInMonth(month.Year, month.Month);
        Assert.All(wellRows, r => Assert.Equal(daysInMonth, r.Cell(3).GetValue<int>()));
        Assert.Equal("TOTAL", ws.LastRowUsed()!.Cell(1).GetString());
    }

    [Theory]
    [InlineData(2025, 13)]
    [InlineData(2025, 0)]
    [InlineData(1800, 5)]
    public async Task MonthlyReport_InvalidMonth_Returns400(int year, int month)
    {
        var client = await api.TechnicianAsync();
        var res = await client.GetAsync($"/api/reports/monthly?year={year}&month={month}");
        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
    }
}
