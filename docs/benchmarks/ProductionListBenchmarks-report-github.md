```

BenchmarkDotNet v0.15.8, Windows 11 (10.0.26300.10253)
11th Gen Intel Core i7-11800H 2.30GHz, 1 CPU, 16 logical and 8 physical cores
.NET SDK 9.0.308
  [Host]     : .NET 9.0.11 (9.0.11, 9.0.1125.51716), X64 RyuJIT x86-64-v4
  Job-AGBPQC : .NET 9.0.11 (9.0.11, 9.0.1125.51716), X64 RyuJIT x86-64-v4

IterationCount=15  WarmupCount=3  

```
| Method                      | Mean       | Error    | StdDev   | Ratio | RatioSD | Gen0    | Gen1    | Allocated  | Alloc Ratio |
|---------------------------- |-----------:|---------:|---------:|------:|--------:|--------:|--------:|-----------:|------------:|
| &#39;All rows, tracked&#39;         | 1,835.3 μs | 91.60 μs | 81.20 μs |  1.00 |    0.06 | 85.9375 | 23.4375 | 1080.63 KB |        1.00 |
| &#39;All rows, AsNoTracking&#39;    | 1,366.0 μs | 30.19 μs | 28.24 μs |  0.75 |    0.03 | 29.2969 |  5.8594 |  369.42 KB |        0.34 |
| &#39;Page of 100, AsNoTracking&#39; |   733.8 μs | 32.79 μs | 29.07 μs |  0.40 |    0.02 |  5.8594 |       - |   92.77 KB |        0.09 |
