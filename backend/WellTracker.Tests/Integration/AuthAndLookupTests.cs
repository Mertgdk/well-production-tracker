using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using WellTracker.Api.Data;
using WellTracker.Api.Models;

namespace WellTracker.Tests.Integration;

[Collection("api")]
public class AuthAndLookupTests(ApiFactory api)
{
    [Fact]
    public void App_UsesTheTestContainerDatabase()
    {
        using var scope = api.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        Assert.Equal(api.ConnectionString, db.Database.GetConnectionString());
    }

    [Theory]
    [InlineData("admin", "Admin123!", "Admin")]
    [InlineData("engineer", "Engineer123!", "Engineer")]
    [InlineData("tech", "Tech123!", "Technician")]
    public async Task Login_ReturnsTokenAndRole(string user, string pass, string role)
    {
        var res = await api.CreateClient().PostAsJsonAsync("/api/auth/login", new LoginRequest(user, pass));

        res.EnsureSuccessStatusCode();
        var body = await res.ReadAsync<LoginResponse>();
        Assert.False(string.IsNullOrEmpty(body.Token));
        Assert.Equal(role, body.Role);
        Assert.True(body.ExpiresAt > DateTime.UtcNow);
    }

    [Theory]
    [InlineData("engineer", "wrong")]
    [InlineData("nobody", "Admin123!")]
    public async Task Login_WithBadCredentials_Returns401(string user, string pass)
    {
        var res = await api.CreateClient().PostAsJsonAsync("/api/auth/login", new LoginRequest(user, pass));
        Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
    }

    [Fact]
    public async Task Login_WithMissingFields_Returns400()
    {
        var res = await api.CreateClient().PostAsJsonAsync("/api/auth/login", new { username = "admin" });
        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
    }

    [Theory]
    [InlineData("/api/wells")]
    [InlineData("/api/dashboard")]
    [InlineData("/api/production?wellId=1")]
    [InlineData("/api/maintenance")]
    [InlineData("/api/reports/monthly?year=2025&month=1")]
    public async Task ProtectedEndpoints_WithoutToken_Return401(string url)
    {
        var res = await api.CreateClient().GetAsync(url);
        Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
    }

    [Fact]
    public async Task InvalidToken_Returns401()
    {
        var client = api.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", "not-a-jwt");
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/wells")).StatusCode);
    }

    [Fact]
    public async Task Fields_ReturnsThreeSeededFieldsWithWellCounts()
    {
        var client = await api.TechnicianAsync();
        var fields = await client.GetAsync<List<FieldDto>>("/api/fields");

        Assert.Equal(3, fields.Count);
        Assert.True(fields.Sum(f => f.WellCount) >= 20);
    }

    [Fact]
    public async Task Users_ForbiddenForTechnician_AllowedForEngineer()
    {
        var tech = await api.TechnicianAsync();
        Assert.Equal(HttpStatusCode.Forbidden, (await tech.GetAsync("/api/users")).StatusCode);

        var eng = await api.EngineerAsync();
        var techs = await eng.GetAsync<List<UserDto>>("/api/users?role=Technician");
        Assert.All(techs, u => Assert.Equal("Technician", u.Role));
        Assert.Contains(techs, u => u.Username == "tech");
    }

    [Fact]
    public async Task Dashboard_ReturnsLatestDayTotals()
    {
        var client = await api.TechnicianAsync();
        var d = await client.GetAsync<DashboardDto>("/api/dashboard");

        Assert.NotNull(d.LatestDate);
        Assert.True(d.OilBbl > 0 && d.GasMcf > 0 && d.WaterBbl > 0);
        Assert.True(d.WellCount >= 20);
        Assert.InRange(d.ActiveWellCount, 0, d.WellCount);
        Assert.InRange(d.CriticalRequests, 0, d.OpenRequests);
    }

    [Fact]
    public async Task Health_IsAnonymous()
    {
        var res = await api.CreateClient().GetAsync("/health");
        res.EnsureSuccessStatusCode();
    }
}
