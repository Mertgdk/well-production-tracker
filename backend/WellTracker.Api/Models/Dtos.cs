using System.ComponentModel.DataAnnotations;

namespace WellTracker.Api.Models;

public static class Roles
{
    public const string Admin = nameof(UserRole.Admin);
    public const string Engineer = nameof(UserRole.Engineer);
    public const string Technician = nameof(UserRole.Technician);
    public const string AdminOrEngineer = Admin + "," + Engineer;
}

public record LoginRequest([Required] string Username, [Required] string Password);
public record LoginResponse(string Token, DateTime ExpiresAt, string Username, string Role);
public record UserDto(int Id, string Username, string Role);

public record PagedResult<T>(List<T> Items, int Page, int PageSize, int TotalCount);

public record FieldDto(int Id, string Name, string Region, int WellCount);
public record WellDto(int Id, string Name, int FieldId, string FieldName, double Latitude, double Longitude, DateOnly SpudDate, string Status);
public record WellUpsert(
    [Required, MaxLength(50)] string Name,
    [Range(1, int.MaxValue)] int FieldId,
    [Range(-90, 90)] double Latitude,
    [Range(-180, 180)] double Longitude,
    DateOnly SpudDate,
    [EnumDataType(typeof(WellStatus))] WellStatus Status);
public record EquipmentDto(int Id, string Type, string SerialNo, DateOnly InstalledAt);

public record ProductionDto(DateOnly Date, double OilBbl, double GasMcf, double WaterBbl);

public record DashboardDto(
    DateOnly? LatestDate, double OilBbl, double GasMcf, double WaterBbl, double? OilChangePct,
    int WellCount, int ActiveWellCount, int OpenRequests, int CriticalRequests, int AnomalyRequests);

public record MaintenanceDto(int Id, int WellId, string WellName, string Title, string? Description, string Status,
    string Priority, string Source, DateTime CreatedAt, DateTime? CompletedAt, int? AssignedToUserId, string? AssignedTo);
public record MaintenanceCreate(
    [Range(1, int.MaxValue)] int WellId,
    [Required, MaxLength(200)] string Title,
    [MaxLength(2000)] string? Description,
    [EnumDataType(typeof(MaintenancePriority))] MaintenancePriority Priority,
    int? EquipmentId);
public record MaintenanceStatusUpdate([EnumDataType(typeof(MaintenanceStatus))] MaintenanceStatus Status, int? AssignedToUserId);
