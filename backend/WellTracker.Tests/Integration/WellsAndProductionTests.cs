using System.Net;
using System.Net.Http.Json;
using WellTracker.Api.Data;
using WellTracker.Api.Models;
using WellTracker.Api.Services;

namespace WellTracker.Tests.Integration;

[Collection("api")]
public class WellsAndProductionTests(ApiFactory api)
{
    private static WellUpsert NewWell(string name, double lat = 37.9) =>
        new(name, 1, lat, 41.1, new DateOnly(2025, 1, 1), WellStatus.Active);

    private static async Task<int> WellIdAsync(HttpClient client, string name) =>
        (await client.GetAsync<List<WellDto>>("/api/wells")).Single(w => w.Name == name).Id;

    [Fact]
    public async Task Wells_ListContainsAllSeededWells_SortedByName()
    {
        var client = await api.TechnicianAsync();
        var wells = await client.GetAsync<List<WellDto>>("/api/wells");

        for (int i = 1; i <= 20; i++) Assert.Contains(wells, w => w.Name == $"W-{i:D2}");
        Assert.Equal(wells.Select(w => w.Name).Order(StringComparer.Ordinal), wells.Select(w => w.Name));
        Assert.All(wells, w => Assert.False(string.IsNullOrEmpty(w.FieldName)));
    }

    [Fact]
    public async Task Well_GetUnknown_Returns404()
    {
        var client = await api.TechnicianAsync();
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/wells/999999")).StatusCode);
    }

    [Fact]
    public async Task Well_Crud_RespectsRoles()
    {
        var tech = await api.TechnicianAsync();
        var eng = await api.EngineerAsync();
        var admin = await api.AdminAsync();

        Assert.Equal(HttpStatusCode.Forbidden, (await tech.PostAsJsonAsync("/api/wells", NewWell("IT-CRUD"), ApiFactory.Json)).StatusCode);

        var created = await eng.PostAsJsonAsync("/api/wells", NewWell("IT-CRUD"), ApiFactory.Json);
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var well = await created.ReadAsync<WellDto>();
        Assert.Equal("IT-CRUD", well.Name);
        Assert.NotNull(created.Headers.Location);

        var update = await eng.PutAsJsonAsync($"/api/wells/{well.Id}", NewWell("IT-CRUD-2") with { Status = WellStatus.ShutIn }, ApiFactory.Json);
        Assert.Equal(HttpStatusCode.NoContent, update.StatusCode);
        var updated = await eng.GetAsync<WellDto>($"/api/wells/{well.Id}");
        Assert.Equal(("IT-CRUD-2", "ShutIn"), (updated.Name, updated.Status));

        Assert.Equal(HttpStatusCode.Forbidden, (await eng.DeleteAsync($"/api/wells/{well.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync($"/api/wells/{well.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await admin.GetAsync($"/api/wells/{well.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await admin.DeleteAsync($"/api/wells/{well.Id}")).StatusCode);
    }

    [Fact]
    public async Task Well_Create_ValidatesInput()
    {
        var eng = await api.EngineerAsync();

        Assert.Equal(HttpStatusCode.Conflict, (await eng.PostAsJsonAsync("/api/wells", NewWell("W-01"), ApiFactory.Json)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await eng.PostAsJsonAsync("/api/wells", NewWell("IT-BAD", lat: 95), ApiFactory.Json)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await eng.PostAsJsonAsync("/api/wells", NewWell("IT-BAD") with { FieldId = 999 }, ApiFactory.Json)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await eng.PostAsJsonAsync("/api/wells", NewWell(""), ApiFactory.Json)).StatusCode);
    }

    [Fact]
    public async Task Equipment_ReturnsSeededEquipmentForWell()
    {
        var client = await api.TechnicianAsync();
        int id = await WellIdAsync(client, "W-01");

        var eq = await client.GetAsync<List<EquipmentDto>>($"/api/wells/{id}/equipment");

        Assert.Equal(["ESP Pump", "Wellhead"], eq.Select(e => e.Type));
    }

    [Fact]
    public async Task Production_IsPaged_AndFiltered()
    {
        var client = await api.TechnicianAsync();
        int id = await WellIdAsync(client, "W-02");

        var page1 = await client.GetAsync<PagedResult<ProductionDto>>($"/api/production?wellId={id}&page=1&pageSize=10");
        var page2 = await client.GetAsync<PagedResult<ProductionDto>>($"/api/production?wellId={id}&page=2&pageSize=10");

        Assert.Equal(DbSeeder.DaysOfHistory, page1.TotalCount);
        Assert.Equal(10, page1.Items.Count);
        Assert.Equal(page1.Items[^1].Date.AddDays(1), page2.Items[0].Date);

        var desc = await client.GetAsync<PagedResult<ProductionDto>>($"/api/production?wellId={id}&pageSize=5&desc=true");
        Assert.True(desc.Items[0].Date > desc.Items[1].Date);

        var from = page1.Items[0].Date.AddDays(5);
        var to = from.AddDays(9);
        var ranged = await client.GetAsync<PagedResult<ProductionDto>>($"/api/production?wellId={id}&from={from:yyyy-MM-dd}&to={to:yyyy-MM-dd}");
        Assert.Equal(10, ranged.TotalCount);
        Assert.All(ranged.Items, p => Assert.InRange(p.Date, from, to));

        var clamped = await client.GetAsync<PagedResult<ProductionDto>>($"/api/production?wellId={id}&pageSize=50000");
        Assert.Equal(ProductionController_MaxPageSize, clamped.PageSize);
    }

    private const int ProductionController_MaxPageSize = WellTracker.Api.Controllers.ProductionController.MaxPageSize;

    [Fact]
    public async Task ProductionTotals_DayAndMonth_AreConsistent()
    {
        var client = await api.TechnicianAsync();
        var days = await client.GetAsync<List<ProductionDto>>("/api/production/totals?granularity=day");
        var months = await client.GetAsync<List<ProductionDto>>("/api/production/totals?granularity=month");

        Assert.Equal(DbSeeder.DaysOfHistory, days.Count);
        Assert.All(months, m => Assert.Equal(1, m.Date.Day));
        Assert.Equal(days.Sum(d => d.OilBbl), months.Sum(m => m.OilBbl), tolerance: 5.0);

        var bad = await client.GetAsync("/api/production/totals?granularity=week");
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);
    }

    [Fact]
    public async Task ProductionTotals_FilterByField_IsSubsetOfAll()
    {
        var client = await api.TechnicianAsync();
        var all = await client.GetAsync<List<ProductionDto>>("/api/production/totals?granularity=month");
        var field = await client.GetAsync<List<ProductionDto>>("/api/production/totals?granularity=month&fieldId=1");

        Assert.True(field.Sum(m => m.OilBbl) < all.Sum(m => m.OilBbl));
    }

    [Fact]
    public async Task Forecast_Returns12DecliningMonths_AndUnknownWellIs404()
    {
        var client = await api.TechnicianAsync();
        int id = await WellIdAsync(client, "W-01");

        var f = await client.GetAsync<WellForecast>($"/api/wells/{id}/forecast");

        Assert.Equal(12, f.Points.Count);
        Assert.InRange(f.Fit.AnnualDecline, 0.10, 0.50); // örnek veri yılda %15-45 azalım kullanır
        Assert.True(f.Fit.RSquared > 0.8);
        Assert.True(f.Points[0].AvgRateBblPerDay > f.Points[^1].AvgRateBblPerDay);

        var three = await client.GetAsync<WellForecast>($"/api/wells/{id}/forecast?months=3");
        Assert.Equal(3, three.Points.Count);
        Assert.Equal(f.Points[0], three.Points[0]); // aynı önbellekteki eğri

        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/wells/999999/forecast")).StatusCode);
    }

    [Theory]
    [InlineData("W-04", true)]
    [InlineData("W-10", true)]
    [InlineData("W-16", true)]
    [InlineData("W-01", false)]
    [InlineData("W-02", false)]
    public async Task Anomalies_FoundOnlyOnWellsWithInjectedDrop(string well, bool expected)
    {
        var client = await api.TechnicianAsync();
        int id = await WellIdAsync(client, well);

        var anomalies = await client.GetAsync<List<Anomaly>>($"/api/wells/{id}/anomalies?lookbackDays=1000");

        Assert.Equal(expected, anomalies.Count > 0);
        Assert.All(anomalies, a => Assert.True(a.Z < AnomalyService.Threshold));
    }
}
