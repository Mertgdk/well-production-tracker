# 1. aşama: tam SDK ile paketleri indir ve yayınla (publish)
FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
WORKDIR /src
COPY WellTracker.Api/WellTracker.Api.csproj WellTracker.Api/
RUN dotnet restore WellTracker.Api/WellTracker.Api.csproj
COPY WellTracker.Api/ WellTracker.Api/
RUN dotnet publish WellTracker.Api/WellTracker.Api.csproj -c Release -o /app --no-restore

# 2. aşama: SDK içermeyen küçük çalışma imajı
FROM mcr.microsoft.com/dotnet/aspnet:9.0
WORKDIR /app
COPY --from=build /app .
EXPOSE 8080
ENTRYPOINT ["dotnet", "WellTracker.Api.dll"]
