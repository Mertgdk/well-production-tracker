namespace WellTracker.Api.Models;

public enum UserRole { Admin, Engineer, Technician }
public enum WellStatus { Active, ShutIn }
public enum MaintenanceStatus { Open, InProgress, Done }
public enum MaintenancePriority { Low = 1, Medium = 2, High = 3, Critical = 4 }
public enum MaintenanceSource { Manual, Anomaly }

public class Field
{
    public int Id { get; set; }
    public required string Name { get; set; }
    public required string Region { get; set; }
    public List<Well> Wells { get; set; } = [];
}

public class Well
{
    public int Id { get; set; }
    public required string Name { get; set; }
    public int FieldId { get; set; }
    public Field? Field { get; set; }
    public double Latitude { get; set; }
    public double Longitude { get; set; }
    public DateOnly SpudDate { get; set; }
    public WellStatus Status { get; set; } = WellStatus.Active;
    public List<DailyProduction> Productions { get; set; } = [];
    public List<Equipment> Equipment { get; set; } = [];
    public List<MaintenanceRequest> MaintenanceRequests { get; set; } = [];
}

public class DailyProduction
{
    public long Id { get; set; }
    public int WellId { get; set; }
    public Well? Well { get; set; }
    public DateOnly Date { get; set; }
    public double OilBbl { get; set; }
    public double GasMcf { get; set; }
    public double WaterBbl { get; set; }
}

public class Equipment
{
    public int Id { get; set; }
    public int WellId { get; set; }
    public Well? Well { get; set; }
    public required string Type { get; set; }
    public required string SerialNo { get; set; }
    public DateOnly InstalledAt { get; set; }
}

public class MaintenanceRequest
{
    public int Id { get; set; }
    public int WellId { get; set; }
    public Well? Well { get; set; }
    public int? EquipmentId { get; set; }
    public Equipment? Equipment { get; set; }
    public required string Title { get; set; }
    public string? Description { get; set; }
    public MaintenanceStatus Status { get; set; } = MaintenanceStatus.Open;
    public MaintenancePriority Priority { get; set; } = MaintenancePriority.Medium;
    public MaintenanceSource Source { get; set; } = MaintenanceSource.Manual;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? CompletedAt { get; set; }
    public int? AssignedToUserId { get; set; }
    public User? AssignedTo { get; set; }
}

public class User
{
    public int Id { get; set; }
    public required string Username { get; set; }
    public required string PasswordHash { get; set; }
    public UserRole Role { get; set; }
}
