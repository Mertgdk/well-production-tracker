# Kuyu Üretim ve Bakım Takip Sistemi

Petrol sahasındaki kuyuların günlük üretimini izleyen, Arps azalım eğrisiyle 12 aylık üretim tahmini yapan, üretimdeki ani düşüşleri istatistiksel olarak yakalayıp **otomatik bakım talebi** açan ve teknisyen için **öncelik sıralı en kısa rotayı** (Dijkstra) hesaplayan bir web uygulaması.

**Teknolojiler:** ASP.NET Core 9 Web API · EF Core 9 · PostgreSQL 16 · JWT ve rol tabanlı yetkilendirme · React 19 + TypeScript (Vite, Mantine, Recharts, Leaflet) · ClosedXML · xUnit + Testcontainers · Vitest · BenchmarkDotNet · Docker Compose · GitHub Actions

![Genel bakış](docs/screenshots/02-dashboard.png)

> Projenin her parçasının "neden böyle" açıklaması ve mülakat soruları: [docs/ANLATIM.md](docs/ANLATIM.md)

## İçindekiler

- [Hızlı başlangıç](#hızlı-başlangıç)
- [Özellikler](#özellikler)
- [Mimari](#mimari)
- [Veritabanı tasarımı](#veritabanı-tasarımı)
- [Algoritmalar](#algoritmalar)
- [Performans](#performans)
- [API](#api)
- [Testler](#testler)
- [Ekran görüntüleri](#ekran-görüntüleri)
- [Geliştirme ortamı](#geliştirme-ortamı)
- [Tasarım kararları ve sınırlar](#tasarım-kararları-ve-sınırlar)

## Hızlı başlangıç

Gereken tek şey Docker. Gizli değerler (veritabanı şifresi, JWT anahtarı) repoda tutulmaz; önce örnek dosyadan `.env` oluşturun:

```bash
cp .env.example .env
docker compose up --build
```

| Adres | Ne |
| --- | --- |
| http://localhost:8080 | Web arayüzü (nginx) |
| http://localhost:8080/swagger | Swagger UI (nginx üzerinden API) |
| http://localhost:5000 | API (doğrudan) |
| localhost:5433 | PostgreSQL (kullanıcı/db: `welltracker`, şifre: `.env` içindeki `POSTGRES_PASSWORD`) |

İlk açılışta API migration'ları uygular ve örnek veriyi üretir: 3 saha, 20 kuyu, kuyu başına 3 yıllık günlük üretim (21.900 satır). Arka plan servisi hemen bir anomali taraması yapar ve bilerek düşüş eklenmiş 3 kuyu (W-04, W-10, W-16) için bakım talebi açar.

**Demo hesapları** (giriş ekranındaki butonlarla da girilebilir):

| Kullanıcı | Şifre | Rol | Yetki |
| --- | --- | --- | --- |
| `admin` | `Admin123!` | Yönetici | Her şey, kuyu silme dahil |
| `engineer` | `Engineer123!` | Mühendis | Kuyu ekleme/düzenleme, anomali taraması, teknisyen atama |
| `tech` | `Tech123!` | Teknisyen | Görüntüleme, talep açma, iş üstlenme ve durum güncelleme |

> Bunlar yalnız yerel demo içindir. Gizli değerler repoda değil, git'e girmeyen `.env` dosyasındadır (`JWT_KEY` en az 32 karakter, `POSTGRES_PASSWORD`). Yerel geliştirme anahtarı yalnız `appsettings.Development.json` içindedir; üretim ayarında anahtar boştur ve verilmezse API başlamaz.

## Özellikler

- **Genel bakış:** Son günün petrol/gaz/su toplamları, önceki 30 güne göre değişim, GOR, su kesri, açık ve kritik bakım sayıları; saha, metrik ve zaman aralığı filtreli üretim grafiği.
- **Kuyular:** Arama ve saha filtresi, tablo ve harita görünümü, rol bazlı ekleme/düzenleme/silme.
- **Kuyu detayı:** Gerçek üretim, oturtulan Arps eğrisi, 12 aylık tahmin ve anomali noktaları tek grafikte; qi, D, R² kartları; sayfalı günlük üretim tablosu; anomali listesi; ekipman ve bakım geçmişi.
- **Bakım talepleri:** Öncelik sıralı liste, durum filtresi, satır içinde durum değiştirme ve teknisyen atama, teknisyen için "Üstlen" butonu, ekipman seçimli talep formu.
- **Otomatik anomali tespiti:** `BackgroundService` her 24 saatte bir (ve açılışta) tüm kuyuları tarar; aynı kuyu için açık anomali talebi varsa yenisini açmaz.
- **Teknisyen rotası:** Başlangıç kuyusundan tüm açık işleri önceliğe göre dolaşan rota; harita üzerinde yol ve durak sırası.
- **Excel raporu:** Seçilen ay için kuyu bazında petrol, gaz, su, günlük ortalama ve su kesri (formüllerle) `.xlsx`.
- Açık/koyu tema, mobil uyumlu yerleşim, Türkçe arayüz, anlaşılır hata mesajları.

## Mimari

```mermaid
flowchart LR
    U[Tarayıcı<br/>React + TypeScript] -->|HTTP :8080| N[nginx<br/>statik dosyalar]
    N -->|/api, /swagger| A[ASP.NET Core 9 API]
    subgraph API
        A --> C[Controllers<br/>Auth, Wells, Production,<br/>Maintenance, Reports, Lookup]
        C --> S[Servisler<br/>Forecast, Anomaly, Route, Token]
        S --> M[(IMemoryCache)]
        W[AnomalyScanWorker<br/>BackgroundService] --> S
        C --> D[EF Core<br/>AppDbContext]
        S --> D
    end
    D -->|Npgsql| P[(PostgreSQL 16)]
```

Katmanlar bilerek sade tutuldu: **Controller** HTTP ve yetkiyi, **Servis** iş mantığını ve algoritmaları, **AppDbContext** veri erişimini taşır. Algoritmalar `static` saf fonksiyonlar olarak yazıldı (`ForecastService.Fit`, `AnomalyService.Detect`, `RouteService.Dijkstra`), böylece veritabanı olmadan birim testi yapılabiliyor. Veritabanına bağlı kısımlar ince birer sarmalayıcı.

Ön yüz her zaman göreli `/api` adresine istek atar. Geliştirmede Vite, Docker'da nginx bu yolu API'ye yönlendirir; tarayıcı tek bir kaynakla konuştuğu için CORS sorunu olmaz.

```
backend/
  WellTracker.Api/          Controllers, Services, Data (DbContext, seed), Models, Migrations
  WellTracker.Tests/        Unit (algoritmalar) + Integration (Testcontainers ile gerçek PostgreSQL)
  WellTracker.Benchmarks/   BenchmarkDotNet ölçümleri
frontend/                   React + TypeScript (Vite), nginx.conf, Dockerfile
scripts/screenshots.py      README ekran görüntülerini Playwright ile üretir
.github/workflows/ci.yml    build + test + docker build
```

## Veritabanı tasarımı

```mermaid
erDiagram
    Field ||--o{ Well : "içerir"
    Well ||--o{ DailyProduction : "üretir"
    Well ||--o{ Equipment : "sahip"
    Well ||--o{ MaintenanceRequest : "için"
    Equipment |o--o{ MaintenanceRequest : "ilgili"
    User |o--o{ MaintenanceRequest : "atanan"

    Field {
        int Id PK
        string Name UK
        string Region
    }
    Well {
        int Id PK
        string Name UK
        int FieldId FK
        double Latitude
        double Longitude
        date SpudDate
        string Status "Active | ShutIn"
    }
    DailyProduction {
        bigint Id PK
        int WellId FK
        date Date
        double OilBbl
        double GasMcf
        double WaterBbl
    }
    Equipment {
        int Id PK
        int WellId FK
        string Type
        string SerialNo UK
        date InstalledAt
    }
    MaintenanceRequest {
        int Id PK
        int WellId FK
        int EquipmentId FK "nullable"
        int AssignedToUserId FK "nullable"
        string Title
        string Status "Open | InProgress | Done"
        int Priority "1 Low .. 4 Critical"
        string Source "Manual | Anomaly"
        timestamptz CreatedAt
        timestamptz CompletedAt "nullable"
    }
    User {
        int Id PK
        string Username UK
        string PasswordHash "BCrypt"
        string Role "Admin | Engineer | Technician"
    }
```

| Karar | Neden |
| --- | --- |
| `DailyProduction (WellId, Date)` **benzersiz** indeks | Bir kuyuya aynı gün için iki ölçüm girilemez; aynı indeks "kuyu X, tarih aralığı Y" sorgularını da karşılar (bileşik indeksin ilk kolonu WellId). |
| `DailyProduction (Date)` indeksi | Dashboard'daki tüm kuyuların günlük toplamı tarihe göre gruplanır. |
| `MaintenanceRequest (Status, Priority)` indeksi | Liste ve rota hep "bitmemiş işler, önceliğe göre" diye sorgulanır. |
| `Priority` int, diğer enum'lar string | `ORDER BY Priority` önem sırasına göre çalışsın diye (string olsa alfabetik sıralanırdı). Durum ve kaynak string, çünkü veritabanında okunabilir olması daha değerli. |
| `Date` için `DateOnly` (`date`) | Günlük üretimin saati yok; saat dilimi kaymasını baştan önler. |
| Silme davranışı | Kuyu silinince üretimi, ekipmanı ve talepleri **cascade** silinir; saha silinmek istenirse kuyusu varken **restrict** ile engellenir; ekipman ya da kullanıcı silinirse talepteki referans **set null** olur. |
| Şifreler | BCrypt ile hash'lenir, düz metin hiçbir yerde tutulmaz. |

Migration: `backend/WellTracker.Api/Migrations/*_Init.cs`. Uygulama açılışta `Database.MigrateAsync()` ile şemayı günceller.

## Algoritmalar

### 1. Üretim tahmini: Arps üstel azalım + en küçük kareler

Üstel Arps modeli:

$$q(t) = q_i \, e^{-D t}$$

İki tarafın doğal logaritması alınınca doğrusal olur:

$$\ln q = \ln q_i - D\,t \quad\Longrightarrow\quad y = a + b\,x,\;\; y=\ln q,\; x=t,\; a=\ln q_i,\; b=-D$$

Sıradan en küçük kareler (OLS):

$$b = \frac{\sum (x_k-\bar x)(y_k-\bar y)}{\sum (x_k-\bar x)^2}, \qquad a = \bar y - b\,\bar x, \qquad q_i = e^{a}, \qquad D = -b$$

Uyum kalitesi ln-uzayında $R^2 = 1 - \frac{SS_{res}}{SS_{tot}}$. Yıllık azalım oranı $1 - e^{-365D}$. Tahmin, sonraki 12 takvim ayının her günü için $q(t)$ toplanarak aylık hacim (bbl) ve aylık ortalama debi olarak verilir. Sıfır debili günler ($\ln 0$ tanımsız) uyuma alınmaz.

Kod: [`ForecastService.cs`](backend/WellTracker.Api/Services/ForecastService.cs). Karmaşıklık O(n). Pahalı kısım (veriyi yükleyip uydurmak) kuyu başına 10 dakika `IMemoryCache`'te tutulur; kuyu silinince cache temizlenir.

### 2. Anomali tespiti: hareketli ortalama + z-skoru

Her gün $x_t$, kendinden önceki 30 günle karşılaştırılır:

$$\mu_t = \frac{1}{30}\sum_{k=t-30}^{t-1} x_k, \qquad \sigma_t = \sqrt{\frac{1}{30}\sum_{k=t-30}^{t-1} x_k^2 - \mu_t^2}, \qquad z_t = \frac{x_t - \mu_t}{\sigma_t}$$

Bir gün **anomali** sayılır, eğer:

1. $z_t < -3$ (istatistiksel olarak olağandışı düşüş) **ve**
2. $x_t \le 0{,}8\,\mu_t$ (en az %20 düşüş, yani pratikte de anlamlı).

İkinci kural, çok kararlı bir kuyuda ($\sigma$ küçük) %5'lik bir oynamanın bile $z<-3$ verip boşuna bakım talebi açmasını engeller. Toplam ve kareler toplamı pencere kayarken güncellendiği için algoritma O(n·30) değil **O(n)**. Yalnızca önceki günler kullanılır (gelecek bilgisi sızmaz). $\sigma=0$ olan pencereler atlanır.

Bir kuyuda anomali bulununca **en kötü güne göre** öncelikli bakım talebi açılır ($z<-6$ ise Kritik, değilse Yüksek). Aynı kuyuda bitmemiş bir anomali talebi varsa yenisi açılmaz, yani tarama idempotent.

Kod: [`AnomalyService.cs`](backend/WellTracker.Api/Services/AnomalyService.cs), zamanlayıcı: [`AnomalyScanWorker.cs`](backend/WellTracker.Api/Services/AnomalyScanWorker.cs).

### 3. Teknisyen rotası: graf + Dijkstra + öncelik kuyruğu

**Graf:** Düğümler kuyular, kenar ağırlıkları Haversine mesafesi (km):

$$d = 2R\,\arcsin\sqrt{\sin^2\tfrac{\Delta\varphi}{2} + \cos\varphi_1\cos\varphi_2\sin^2\tfrac{\Delta\lambda}{2}}, \quad R = 6371\text{ km}$$

Tam bağlı graf kullanılsaydı Dijkstra anlamsız olurdu (üçgen eşitsizliği yüzünden en kısa yol hep doğrudan kenar). Gerçek saha yollarına yaklaşmak için her kuyu yalnızca **en yakın 3 komşusuna** bağlanır. Sahalar birbirinden uzak olduğu için bu graf kopuk kalabilir; bu yüzden bir de **minimum yayılan ağaç** (Prim, O(V²)) kenarları eklenir, graf her zaman bağlı olur.

**Dijkstra:** `PriorityQueue<int, double>` (ikili yığın) ile O((V+E) log V). Kuyruktaki eski (daha uzun) kayıtlar `decrease-key` yerine atlanır (lazy deletion).

**Rota:** Bulunulan kuyudan Dijkstra çalıştırılır; kalan işler arasından **en yüksek öncelikli** olanlara bakılır, bunların içinden **en yakını** seçilir, oraya gidilir ve tekrarlanır. Sonuç: durak sırası, her bacağın km'si, ara kuyularla tam yol, toplam km. Bu açgözlü bir yaklaşımdır: önceliği her zaman mesafeden üstün tutar, ama aynı öncelik grubu içinde global en kısa turu (TSP) garanti etmez.

Kod: [`RouteService.cs`](backend/WellTracker.Api/Services/RouteService.cs).

## Performans

Ölçümler [BenchmarkDotNet](backend/WellTracker.Benchmarks/Program.cs) ile, Docker'daki seed'li PostgreSQL'e karşı yapıldı (i7-11800H, .NET 9, 15 iterasyon). Çalıştırmak için: `docker compose up -d postgres api` (seed için API bir kez açılmalı), sonra `dotnet run -c Release --project backend/WellTracker.Benchmarks -- --filter '*'`.

| Senaryo | Önce | Sonra | Kazanç |
| --- | --- | --- | --- |
| Bir kuyunun tüm üretimi (1.095 satır): izlenen entity ile `AsNoTracking` | 1,84 ms · 1.081 KB | 1,37 ms · 369 KB | %25 daha hızlı, %66 daha az bellek |
| Tüm satırlar yerine 100'lük **sayfa** (`AsNoTracking` + `Skip/Take`) | 1,84 ms · 1.081 KB | 0,73 ms · 93 KB | 2,5 kat hızlı, %91 daha az bellek |
| 90 günlük aralık sorgusu: indekssiz tablo ile `(WellId, Date)` **indeksi** | 1,59 ms | 0,50 ms | 3,2 kat hızlı |
| 12 aylık tahmin: her seferinde yükle ve uydur ile **IMemoryCache** isabeti | 1.196 µs · 418 KB | 12,6 µs · 16 KB | ~95 kat hızlı |

Notlar:

- İndeks karşılaştırması için benchmark, `DailyProductions` tablosunun indekssiz bir kopyasını (`CREATE TABLE ... AS SELECT`) oluşturup aynı sorguyu iki tabloda çalıştırır; PostgreSQL ilkinde sıralı tarama (Seq Scan), ikincisinde indeks taraması yapar. Tablo 21.900 satır; satır sayısı arttıkça fark büyür (sıralı tarama O(n), indeks O(log n + k)).
- `AsNoTracking` değişiklik izleme (change tracker) kaydı oluşturmadığı için özellikle belleği azaltır. Salt okunur tüm sorgular bu yüzden `AsNoTracking` ve DTO projeksiyonu (`Select`) kullanır.
- Sayfa boyutu API'de en fazla 1000 ile sınırlıdır (`ProductionController.MaxPageSize`).
- BenchmarkDotNet'in ham raporları: [docs/benchmarks/](docs/benchmarks/).

## API

Tüm uçlar `/api` altında ve `Authorization: Bearer <token>` ister (login ve `/health` hariç). Hatalar RFC 9457 **ProblemDetails** biçiminde döner.

| Metot ve yol | Rol | Açıklama |
| --- | --- | --- |
| `POST /auth/login` | herkes | JWT ve rol döner (8 saat geçerli) |
| `GET /dashboard` | giriş yapmış | Son gün toplamları, değişim, bakım sayıları |
| `GET /fields` | giriş yapmış | Sahalar ve kuyu sayıları |
| `GET /users?role=` | Admin, Engineer | Kullanıcılar (teknisyen atama için) |
| `GET /wells` · `GET /wells/{id}` | giriş yapmış | Kuyu listesi ve detayı |
| `POST /wells` · `PUT /wells/{id}` | Admin, Engineer | Ekle ve güncelle (aynı isim 409) |
| `DELETE /wells/{id}` | Admin | Kuyuyu ve bağlı kayıtları sil |
| `GET /wells/{id}/equipment` | giriş yapmış | Ekipman |
| `GET /wells/{id}/forecast?months=12` | giriş yapmış | Arps uyumu ve aylık tahmin |
| `GET /wells/{id}/anomalies?lookbackDays=365` | giriş yapmış | Anomali günleri |
| `GET /production?wellId&from&to&page&pageSize&desc` | giriş yapmış | Sayfalı günlük üretim (en fazla 1000 satır/sayfa) |
| `GET /production/totals?granularity=day\|month&from&to&fieldId` | giriş yapmış | SQL'de gruplanmış toplamlar |
| `GET /maintenance?status&wellId&page&pageSize` | giriş yapmış | Öncelik sıralı talepler |
| `POST /maintenance` | giriş yapmış | Manuel talep (ekipman kuyuya ait olmalı) |
| `PUT /maintenance/{id}/status` | giriş yapmış | Durum ve atama; `Done` olunca `CompletedAt` dolar |
| `POST /maintenance/scan-anomalies` | Admin, Engineer | Elle anomali taraması |
| `GET /maintenance/route?startWellId` | giriş yapmış | Teknisyen rotası |
| `GET /reports/monthly?year&month` | giriş yapmış | Aylık `.xlsx` |

## Testler

| Katman | Araç | Sayı | Kapsam |
| --- | --- | --- | --- |
| Algoritma birim testleri | xUnit | 18 | Arps parametrelerini kesin veriden geri bulma, sıfır debi, aylık projeksiyon; z-skoru değerleri, eşikler, yükselişlerin yok sayılması, pencerenin yalnız geçmişi kullanması, sıfır varyans; Dijkstra'nın doğrudan kenar yerine kısa yolu seçmesi, ulaşılamayan düğüm, öncelik ve mesafe sırası, uzak kümelerde bağlılık, Haversine |
| API entegrasyon testleri | xUnit + `WebApplicationFactory` + **Testcontainers** (gerçek PostgreSQL 16) | 39 | Her uç için başarı, doğrulama (400), yetkisiz (401), yasak (403), yok (404), çakışma (409); rol kuralları; sayfalama ve tarih filtresi; günlük ve aylık toplamların tutarlılığı; anomali taramasının idempotent olması; rota sırası ve yol sürekliliği; Excel dosyasının açılıp satırlarının doğrulanması |
| Ön yüz | Vitest + Testing Library | 26 | Biçimlendirme, hata mesajları, grafik verisi birleştirme, oturum/JWT, giriş formu, 401'de otomatik çıkış |

```bash
dotnet test                      # 57 test; Docker çalışıyor olmalı (Testcontainers)
cd frontend && npm test          # 26 test
```

## Ekran görüntüleri

| | |
| --- | --- |
| ![Giriş](docs/screenshots/01-login.png) | ![Kuyu detayı](docs/screenshots/03-well-detail.png) |
| Giriş ve demo hesapları | Kuyu detayı: gerçek üretim, Arps eğrisi, tahmin, anomaliler |
| ![Harita](docs/screenshots/04-wells-map.png) | ![Bakım](docs/screenshots/05-maintenance.png) |
| Kuyular, harita görünümü | Bakım talepleri |
| ![Rota](docs/screenshots/06-route.png) | ![Yeni talep](docs/screenshots/07-new-request.png) |
| Teknisyen rotası (Dijkstra) | Yeni bakım talebi |
| ![Koyu tema](docs/screenshots/08-dashboard-dark.png) | ![Mobil](docs/screenshots/09-mobile.png) |
| Koyu tema | Mobil |

Görüntüleri yeniden üretmek için: `python scripts/screenshots.py` (stack çalışırken).

## Geliştirme ortamı

Gereksinimler: .NET 9 SDK, Node 22, Docker.

```bash
docker compose up -d postgres                       # veritabanı (host portu 5433)
dotnet run --project backend/WellTracker.Api        # API: http://localhost:5256, Swagger: /swagger
cd frontend && npm install && npm run dev           # UI: http://localhost:5173 (/api -> 5256 proxy)
```

Şema değişikliği: `dotnet tool restore` ve `dotnet ef migrations add <Ad> -p backend/WellTracker.Api`.

CI ([`ci.yml`](.github/workflows/ci.yml)) her push ve pull request'te üç iş çalıştırır: .NET build ve tüm testler (entegrasyon testleri dahil), ön yüz lint/test/build ve `docker compose build`.

## Tasarım kararları ve sınırlar

- **Basit katmanlı mimari.** Clean Architecture gibi çok projeli bir yapı bu boyuttaki bir uygulamada her parçayı anlatmayı zorlaştırırdı. Algoritmaların saf fonksiyon olması test edilebilirliği zaten sağlıyor.
- **.NET 9.** Makinede kurulu SDK 9 olduğu için hedef `net9.0`. .NET 8 ve 9'un desteği Kasım 2026'da bitti; .NET 10 LTS'e geçiş `TargetFramework` ve paket sürümlerini değiştirmekten ibaret.
- **Üstel Arps.** Hiperbolik model ($b$ üssü) daha esnek ama doğrusal olmayan optimizasyon ister. Üstel model log dönüşümüyle kapalı formda çözülür ve anlatılması kolaydır. Uyum, anomali günlerini de içerir. Bunları dışlamak bir sonraki iyileştirme olabilir.
- **Rota açgözlüdür.** Öncelik sırası korunur, ama aynı öncelikteki işler için en kısa tur garanti edilmez (bu bir TSP problemi). Gerçek yol ağı yerine k-en-yakın-komşu + MST yaklaşımı kullanılır.
- **Örnek veri sentetiktir** (`Random(42)` ile tekrar üretilebilir): Arps eğrisi, %4 Gauss gürültüsü, zamanla artan su kesri, 3 kuyuda son 20 günde %55'lik düşüş.
- **Güvenlik.** JWT anahtarı ve demo şifreleri yalnız yerel kullanım içindir; refresh token, hız sınırlama ve HTTPS sonlandırma kapsam dışında bırakıldı.
- **Log notu.** Boş bir veritabanında ilk açılışta EF Core, migration geçmiş tablosu henüz olmadığı için bir `Failed executing DbCommand` satırı yazar. Bu bilinen ve zararsız bir davranıştır; ardından migration uygulanır.
