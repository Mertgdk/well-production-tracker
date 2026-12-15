```

BenchmarkDotNet v0.15.8, Windows 11 (10.0.26300.10253)
11th Gen Intel Core i7-11800H 2.30GHz, 1 CPU, 16 logical and 8 physical cores
.NET SDK 9.0.308
  [Host]     : .NET 9.0.11 (9.0.11, 9.0.1125.51716), X64 RyuJIT x86-64-v4
  Job-AGBPQC : .NET 9.0.11 (9.0.11, 9.0.1125.51716), X64 RyuJIT x86-64-v4

IterationCount=15  WarmupCount=3  

```
| Method                       | Mean        | Error      | StdDev     | Ratio | RatioSD | Gen0    | Gen1   | Allocated | Alloc Ratio |
|----------------------------- |------------:|-----------:|-----------:|------:|--------:|--------:|-------:|----------:|------------:|
| &#39;Forecast, no cache&#39;         | 1,196.11 μs | 122.433 μs | 114.524 μs |  1.01 |    0.13 | 31.2500 | 7.8125 | 418.29 KB |        1.00 |
| &#39;Forecast, IMemoryCache hit&#39; |    12.64 μs |   0.294 μs |   0.275 μs |  0.01 |    0.00 |  1.2970 |      - |  16.02 KB |        0.04 |
