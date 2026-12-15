```

BenchmarkDotNet v0.15.8, Windows 11 (10.0.26300.10253)
11th Gen Intel Core i7-11800H 2.30GHz, 1 CPU, 16 logical and 8 physical cores
.NET SDK 9.0.308
  [Host]     : .NET 9.0.11 (9.0.11, 9.0.1125.51716), X64 RyuJIT x86-64-v4
  Job-AGBPQC : .NET 9.0.11 (9.0.11, 9.0.1125.51716), X64 RyuJIT x86-64-v4

IterationCount=15  WarmupCount=3  

```
| Method                               | Mean       | Error    | StdDev   | Ratio | RatioSD | Allocated | Alloc Ratio |
|------------------------------------- |-----------:|---------:|---------:|------:|--------:|----------:|------------:|
| &#39;90-day range, no index&#39;             | 1,586.1 μs | 54.43 μs | 50.92 μs |  1.00 |    0.04 |   2.87 KB |        1.00 |
| &#39;90-day range, (WellId, Date) index&#39; |   502.8 μs | 51.69 μs | 48.36 μs |  0.32 |    0.03 |   2.85 KB |        0.99 |
