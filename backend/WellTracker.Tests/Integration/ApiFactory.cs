using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Testcontainers.PostgreSql;
using WellTracker.Api.Models;

namespace WellTracker.Tests.Integration;

// Geçici bir PostgreSQL konteyneri başlatır ve gerçek API'yi (migration + örnek veri) ona karşı çalıştırır.
// "api" koleksiyonu sayesinde tüm entegrasyon test sınıfları bunu paylaşır.
public sealed class ApiFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    private readonly PostgreSqlContainer _db = new PostgreSqlBuilder("postgres:16-alpine").Build();

    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };

    public string ConnectionString => _db.GetConnectionString();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseSetting("ConnectionStrings:Default", _db.GetConnectionString());
        builder.UseSetting("AnomalyScan:Enabled", "false");
    }

    public async Task<HttpClient> ClientAsAsync(string username, string password)
    {
        var client = CreateClient();
        var res = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(username, password));
        res.EnsureSuccessStatusCode();
        var login = (await res.Content.ReadFromJsonAsync<LoginResponse>(Json))!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", login.Token);
        return client;
    }

    public Task<HttpClient> AdminAsync() => ClientAsAsync("admin", "Admin123!");
    public Task<HttpClient> EngineerAsync() => ClientAsAsync("engineer", "Engineer123!");
    public Task<HttpClient> TechnicianAsync() => ClientAsAsync("tech", "Tech123!");

    public async Task InitializeAsync()
    {
        await _db.StartAsync();
        _ = Server; // uygulamayı başlatır: migration ve örnek veri burada, bir kez çalışır
    }

    public new async Task DisposeAsync()
    {
        await base.DisposeAsync();
        await _db.DisposeAsync();
    }
}

[CollectionDefinition("api")]
public class ApiCollection : ICollectionFixture<ApiFactory>;

public static class HttpExtensions
{
    public static async Task<T> ReadAsync<T>(this HttpResponseMessage res) =>
        (await res.Content.ReadFromJsonAsync<T>(ApiFactory.Json))!;

    public static async Task<T> GetAsync<T>(this HttpClient client, string url)
    {
        var res = await client.GetAsync(url);
        res.EnsureSuccessStatusCode();
        return await res.ReadAsync<T>();
    }
}
