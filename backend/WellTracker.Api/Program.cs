using Microsoft.EntityFrameworkCore;
using WellTracker.Api.Data;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddDbContext<AppDbContext>(o =>
    o.UseNpgsql(builder.Configuration.GetConnectionString("Default")));
builder.Services.AddControllers();

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    await db.Database.MigrateAsync();
    await DbSeeder.SeedAsync(db, DateOnly.FromDateTime(DateTime.UtcNow).AddDays(-1));
}

app.MapControllers();
app.Run();

public partial class Program;
