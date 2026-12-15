using Microsoft.EntityFrameworkCore;
using WellTracker.Api.Models;

namespace WellTracker.Api.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<Field> Fields => Set<Field>();
    public DbSet<Well> Wells => Set<Well>();
    public DbSet<DailyProduction> DailyProductions => Set<DailyProduction>();
    public DbSet<Equipment> Equipment => Set<Equipment>();
    public DbSet<MaintenanceRequest> MaintenanceRequests => Set<MaintenanceRequest>();
    public DbSet<User> Users => Set<User>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<Field>(e =>
        {
            e.Property(x => x.Name).HasMaxLength(100);
            e.Property(x => x.Region).HasMaxLength(100);
            e.HasIndex(x => x.Name).IsUnique();
        });

        b.Entity<Well>(e =>
        {
            e.Property(x => x.Name).HasMaxLength(50);
            e.HasIndex(x => x.Name).IsUnique();
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
            e.HasOne(x => x.Field).WithMany(f => f.Wells).HasForeignKey(x => x.FieldId).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<DailyProduction>(e =>
        {
            // Kuyu başına günde tek ölçüm; aynı indeks WHERE WellId = ? AND Date BETWEEN ? sorgularına da hizmet eder.
            e.HasIndex(x => new { x.WellId, x.Date }).IsUnique();
            // Genel bakış ekranı tüm kuyuları tarihe göre toplar.
            e.HasIndex(x => x.Date);
            e.HasOne(x => x.Well).WithMany(w => w.Productions).HasForeignKey(x => x.WellId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<Equipment>(e =>
        {
            e.Property(x => x.Type).HasMaxLength(50);
            e.Property(x => x.SerialNo).HasMaxLength(50);
            e.HasIndex(x => x.SerialNo).IsUnique();
            e.HasOne(x => x.Well).WithMany(w => w.Equipment).HasForeignKey(x => x.WellId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<MaintenanceRequest>(e =>
        {
            e.Property(x => x.Title).HasMaxLength(200);
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
            // Priority int (1-4) olarak kalır; böylece ORDER BY Priority alfabetik değil önem sırasına göre sıralar.
            e.Property(x => x.Source).HasConversion<string>().HasMaxLength(20);
            e.HasIndex(x => new { x.Status, x.Priority });
            e.HasOne(x => x.Well).WithMany(w => w.MaintenanceRequests).HasForeignKey(x => x.WellId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Equipment).WithMany().HasForeignKey(x => x.EquipmentId).OnDelete(DeleteBehavior.SetNull);
            e.HasOne(x => x.AssignedTo).WithMany().HasForeignKey(x => x.AssignedToUserId).OnDelete(DeleteBehavior.SetNull);
        });

        b.Entity<User>(e =>
        {
            e.Property(x => x.Username).HasMaxLength(50);
            e.HasIndex(x => x.Username).IsUnique();
            e.Property(x => x.Role).HasConversion<string>().HasMaxLength(20);
        });
    }
}
