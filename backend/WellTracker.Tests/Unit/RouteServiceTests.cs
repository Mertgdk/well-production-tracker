using WellTracker.Api.Models;
using WellTracker.Api.Services;

namespace WellTracker.Tests;

public class RouteServiceTests
{
    //   1 --4-- 2
    //   |       |
    //   1       1
    //   |       |
    //   3 --1-- 4 --10-- 5
    private static Dictionary<int, List<Edge>> SampleGraph()
    {
        var g = Enumerable.Range(1, 5).ToDictionary(i => i, _ => new List<Edge>());
        void Add(int a, int b, double km) { g[a].Add(new Edge(b, km)); g[b].Add(new Edge(a, km)); }
        Add(1, 2, 4); Add(1, 3, 1); Add(3, 4, 1); Add(4, 2, 1); Add(4, 5, 10);
        return g;
    }

    [Fact]
    public void Dijkstra_FindsShortestPath_NotDirectEdge()
    {
        var (dist, prev) = RouteService.Dijkstra(SampleGraph(), 1);

        Assert.Equal(3, dist[2]); // 1-3-4-2 yolu, doğrudan 1-2 kenarından (4) kısadır
        Assert.Equal([1, 3, 4, 2], RouteService.PathTo(prev, 1, 2));
        Assert.Equal(12, dist[5]);
    }

    [Fact]
    public void Dijkstra_UnreachableNode_IsInfinity()
    {
        var g = SampleGraph();
        g[6] = [];

        var (dist, prev) = RouteService.Dijkstra(g, 1);

        Assert.True(double.IsPositiveInfinity(dist[6]));
        Assert.Empty(RouteService.PathTo(prev, 1, 6));
    }

    [Fact]
    public void Plan_VisitsHigherPriorityFirst_EvenIfFarther()
    {
        var jobs = new List<Job>
        {
            new(100, 3, MaintenancePriority.Low),
            new(200, 5, MaintenancePriority.Critical),
        };

        var plan = RouteService.Plan(SampleGraph(), 1, jobs);

        Assert.Equal([200, 100], plan.Stops.Select(s => s.RequestId));
        Assert.Equal(12 + 11, plan.TotalKm); // 1 -> 5 (12), sonra 5 -> 3 (11)
    }

    [Fact]
    public void Plan_SamePriority_PicksNearestFirst()
    {
        var jobs = new List<Job>
        {
            new(100, 2, MaintenancePriority.High),
            new(200, 3, MaintenancePriority.High),
        };

        var plan = RouteService.Plan(SampleGraph(), 1, jobs);

        Assert.Equal([200, 100], plan.Stops.Select(s => s.RequestId));
        Assert.Equal(1 + 2, plan.TotalKm);
    }

    [Fact]
    public void BuildGraph_IsConnected_EvenWithDistantClusters()
    {
        // Yaklaşık 250 km aralıklı iki küme; yalnızca k = 1 bunları kopuk bırakırdı.
        var nodes = new List<GeoNode>
        {
            new(1, 37.80, 41.10), new(2, 37.81, 41.11), new(3, 37.82, 41.12),
            new(4, 37.70, 38.30), new(5, 37.71, 38.31),
        };

        var g = RouteService.BuildGraph(nodes, k: 1);
        var (dist, _) = RouteService.Dijkstra(g, 1);

        Assert.All(dist.Values, d => Assert.False(double.IsPositiveInfinity(d)));
    }

    [Fact]
    public void Haversine_KnownDistance()
    {
        // Ankara - İstanbul kuş uçuşu yaklaşık 350 km.
        double km = RouteService.HaversineKm(39.93, 32.86, 41.01, 28.98);
        Assert.InRange(km, 340, 360);
    }
}
