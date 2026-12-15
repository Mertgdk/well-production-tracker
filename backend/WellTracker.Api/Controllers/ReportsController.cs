using ClosedXML.Excel;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using WellTracker.Api.Data;

namespace WellTracker.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/reports")]
public class ReportsController(AppDbContext db) : ControllerBase
{
    // Kuyu bazında aylık üretim (.xlsx): her kuyu için bir satır, toplamlar ve günlük ortalamalar.
    [HttpGet("monthly")]
    public async Task<IActionResult> Monthly([FromQuery] int year, [FromQuery] int month)
    {
        if (month is < 1 or > 12 || year is < 1900 or > 2100) return Problem("Geçersiz yıl ya da ay.", statusCode: 400);
        var from = new DateOnly(year, month, 1);
        var to = from.AddMonths(1).AddDays(-1);

        var rows = await db.DailyProductions.AsNoTracking()
            .Where(p => p.Date >= from && p.Date <= to)
            .GroupBy(p => new { p.WellId, WellName = p.Well!.Name, FieldName = p.Well.Field!.Name })
            .Select(g => new
            {
                g.Key.FieldName, g.Key.WellName,
                Days = g.Count(),
                Oil = g.Sum(p => p.OilBbl), Gas = g.Sum(p => p.GasMcf), Water = g.Sum(p => p.WaterBbl),
            })
            .OrderBy(r => r.FieldName).ThenBy(r => r.WellName)
            .ToListAsync();

        using var wb = new XLWorkbook();
        var ws = wb.Worksheets.Add($"{year}-{month:D2}");
        string[] headers = ["Field", "Well", "Days", "Oil (bbl)", "Gas (Mcf)", "Water (bbl)", "Avg Oil (bbl/d)", "Water Cut"];
        for (int c = 0; c < headers.Length; c++) ws.Cell(1, c + 1).Value = headers[c];
        ws.Row(1).Style.Font.Bold = true;

        int r = 2;
        foreach (var x in rows)
        {
            ws.Cell(r, 1).Value = x.FieldName;
            ws.Cell(r, 2).Value = x.WellName;
            ws.Cell(r, 3).Value = x.Days;
            ws.Cell(r, 4).Value = Math.Round(x.Oil, 1);
            ws.Cell(r, 5).Value = Math.Round(x.Gas, 1);
            ws.Cell(r, 6).Value = Math.Round(x.Water, 1);
            ws.Cell(r, 7).FormulaA1 = $"D{r}/C{r}";
            ws.Cell(r, 8).FormulaA1 = $"F{r}/(D{r}+F{r})";
            r++;
        }
        if (rows.Count > 0)
        {
            ws.Cell(r, 1).Value = "TOTAL";
            ws.Cell(r, 4).FormulaA1 = $"SUM(D2:D{r - 1})";
            ws.Cell(r, 5).FormulaA1 = $"SUM(E2:E{r - 1})";
            ws.Cell(r, 6).FormulaA1 = $"SUM(F2:F{r - 1})";
            ws.Row(r).Style.Font.Bold = true;
        }
        ws.Range(2, 4, r, 7).Style.NumberFormat.Format = "#,##0.0";
        ws.Range(2, 8, r, 8).Style.NumberFormat.Format = "0.0%";
        ws.Columns().AdjustToContents();

        var stream = new MemoryStream();
        wb.SaveAs(stream);
        stream.Position = 0;
        return File(stream, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", $"production-{year}-{month:D2}.xlsx");
    }
}
