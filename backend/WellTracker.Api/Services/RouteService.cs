using Microsoft.EntityFrameworkCore;
using WellTracker.Api.Data;
using WellTracker.Api.Models;

namespace WellTracker.Api.Services;

public record GeoNode(int Id, double Lat, double Lon);
public record Edge(int To, double Km);
public record Job(int RequestId, int WellId, MaintenancePriority Priority);
public record RouteStop(int RequestId, int WellId, MaintenancePriority Priority, double LegKm, List<int> Path);
public record RoutePlan(int StartWellId, List<RouteStop> Stops, double TotalKm, List<int> UnreachableRequestIds);

// Kuyular düğümdür; yollar, her kuyuyu en yakın k komşusuna bağlayarak ve buna
// minimum yayılan ağacın kenarlarını ekleyerek modellenir (böylece graf her zaman bağlıdır).
// Rota: bulunulan kuyudan en yüksek öncelikli açık işe gidilir; aynı öncelikteki işler arasından
// Dijkstra mesafesi en kısa olan seçilir. Tüm işler ziyaret edilene kadar tekrarlanır.
public class RouteService(AppDbContext db)
{
    public static double HaversineKm(double lat1, double lon1, double lat2, double lon2)
    {
        const double R = 6371.0;
        double dLat = (lat2 - lat1) * Math.PI / 180;
        double dLon = (lon2 - lon1) * Math.PI / 180;
        double h = Math.Sin(dLat / 2) * Math.Sin(dLat / 2) +
                   Math.Cos(lat1 * Math.PI / 180) * Math.Cos(lat2 * Math.PI / 180) * Math.Sin(dLon / 2) * Math.Sin(dLon / 2);
        return 2 * R * Math.Asin(Math.Sqrt(h));
    }

    public static Dictionary<int, List<Edge>> BuildGraph(IReadOnlyList<GeoNode> nodes, int k = 3)
    {
        var graph = nodes.ToDictionary(n => n.Id, _ => new List<Edge>());
        int n = nodes.Count;
        var dist = new double[n, n];
        for (int i = 0; i < n; i++)
            for (int j = 0; j < n; j++)
                dist[i, j] = HaversineKm(nodes[i].Lat, nodes[i].Lon, nodes[j].Lat, nodes[j].Lon);

        void AddUndirected(int i, int j)
        {
            if (graph[nodes[i].Id].Any(e => e.To == nodes[j].Id)) return;
            graph[nodes[i].Id].Add(new Edge(nodes[j].Id, dist[i, j]));
            graph[nodes[j].Id].Add(new Edge(nodes[i].Id, dist[i, j]));
        }

        for (int i = 0; i < n; i++)
            foreach (int j in Enumerable.Range(0, n).Where(j => j != i).OrderBy(j => dist[i, j]).Take(k))
                AddUndirected(i, j);

        // Prim ile minimum yayılan ağaç, O(n^2): birbirinden uzak kümeler (sahalar) arasında bağlantıyı garanti eder.
        if (n > 1)
        {
            var inTree = new bool[n];
            var best = Enumerable.Repeat(double.MaxValue, n).ToArray();
            var parent = new int[n];
            best[0] = 0;
            parent[0] = -1;
            for (int step = 0; step < n; step++)
            {
                int u = -1;
                for (int v = 0; v < n; v++)
                    if (!inTree[v] && (u == -1 || best[v] < best[u])) u = v;
                inTree[u] = true;
                if (parent[u] >= 0) AddUndirected(u, parent[u]);
                for (int v = 0; v < n; v++)
                    if (!inTree[v] && dist[u, v] < best[v]) { best[v] = dist[u, v]; parent[v] = u; }
            }
        }
        return graph;
    }

    // İkili yığın (binary heap) öncelik kuyruğuyla klasik Dijkstra: O((V + E) log V).
    // Kuyruktaki eskimiş kayıtlar (daha önce eklenmiş daha uzun mesafeler) azaltılmak yerine atlanır.
    public static (Dictionary<int, double> Dist, Dictionary<int, int> Prev) Dijkstra(Dictionary<int, List<Edge>> graph, int source)
    {
        var dist = graph.Keys.ToDictionary(k => k, _ => double.PositiveInfinity);
        var prev = new Dictionary<int, int>();
        var pq = new PriorityQueue<int, double>();
        dist[source] = 0;
        pq.Enqueue(source, 0);

        while (pq.TryDequeue(out int u, out double d))
        {
            if (d > dist[u]) continue;
            foreach (var e in graph[u])
            {
                double nd = d + e.Km;
                if (nd < dist[e.To])
                {
                    dist[e.To] = nd;
                    prev[e.To] = u;
                    pq.Enqueue(e.To, nd);
                }
            }
        }
        return (dist, prev);
    }

    public static List<int> PathTo(Dictionary<int, int> prev, int source, int target)
    {
        var path = new List<int> { target };
        while (path[^1] != source)
        {
            if (!prev.TryGetValue(path[^1], out int p)) return [];
            path.Add(p);
        }
        path.Reverse();
        return path;
    }

    public static RoutePlan Plan(Dictionary<int, List<Edge>> graph, int startWellId, IReadOnlyList<Job> jobs)
    {
        var remaining = jobs.ToList();
        var stops = new List<RouteStop>();
        var unreachable = new List<int>();
        int current = startWellId;
        double total = 0;

        while (remaining.Count > 0)
        {
            var (dist, prev) = Dijkstra(graph, current);
            var top = remaining.Max(j => j.Priority);
            var next = remaining
                .Where(j => j.Priority == top)
                .OrderBy(j => dist.GetValueOrDefault(j.WellId, double.PositiveInfinity))
                .First();
            remaining.Remove(next);

            double leg = dist.GetValueOrDefault(next.WellId, double.PositiveInfinity);
            if (double.IsPositiveInfinity(leg)) { unreachable.Add(next.RequestId); continue; }

            stops.Add(new RouteStop(next.RequestId, next.WellId, next.Priority, Math.Round(leg, 2), PathTo(prev, current, next.WellId)));
            total += leg;
            current = next.WellId;
        }
        return new RoutePlan(startWellId, stops, Math.Round(total, 2), unreachable);
    }

    public async Task<RoutePlan?> PlanOpenRequestsAsync(int? startWellId)
    {
        var nodes = await db.Wells.AsNoTracking().OrderBy(w => w.Id)
            .Select(w => new GeoNode(w.Id, w.Latitude, w.Longitude)).ToListAsync();
        if (nodes.Count == 0) return null;
        int start = startWellId ?? nodes[0].Id;
        if (nodes.All(n => n.Id != start)) return null;

        var jobs = await db.MaintenanceRequests.AsNoTracking()
            .Where(r => r.Status != MaintenanceStatus.Done)
            .Select(r => new Job(r.Id, r.WellId, r.Priority)).ToListAsync();

        return Plan(BuildGraph(nodes), start, jobs);
    }
}
