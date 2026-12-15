# Projeyi anlatma rehberi (mülakat hazırlığı)

Bu belge projeyi baştan sona, mülakatta anlatacağın sırayla açıklar. Her bölümün sonunda o konuda gelebilecek sorular ve kısa cevapları var. README teknik özettir; bu belge "neden böyle yaptım" sorusunun cevabıdır.

---

## 1. İki dakikalık anlatım

> "Petrol sahasındaki kuyuların günlük üretimini izleyen bir web uygulaması yaptım. Backend ASP.NET Core 9 Web API, veritabanı PostgreSQL, ön yüz React ve TypeScript. Üç mühendislik algoritması var: Arps azalım eğrisini en küçük kareler yöntemiyle verilere oturtup 12 aylık üretim tahmini yapıyorum; üretimdeki ani düşüşleri 30 günlük hareketli ortalama ve z-skoru ile yakalayıp otomatik bakım talebi açıyorum; bakım bekleyen kuyular arasında Dijkstra ve öncelik kuyruğuyla teknisyen rotası çıkarıyorum. JWT ile giriş ve üç rol var: Yönetici, Mühendis, Teknisyen. Sayfalama, indeks ve önbellek ekleyip önce/sonra farkını BenchmarkDotNet ile ölçtüm; örneğin indeks aralık sorgusunu 3,2 kat hızlandırdı, önbellek tahmini yaklaşık 95 kat. Sistem Docker Compose ile tek komutla ayağa kalkıyor, GitHub Actions her push'ta 83 testi çalıştırıyor. Aylık üretim raporu Excel olarak da indirilebiliyor."

Bu paragrafı ezberleme, ama sırası iyi: **ne, hangi teknoloji, algoritmalar, güvenlik, performans, DevOps, ekstra.**

---

## 2. Mimari: bir istek nasıl akıyor?

Örnek: kullanıcı kuyu detay sayfasını açtı, tarayıcı `GET /api/wells/4/forecast` istedi.

1. **Tarayıcı** isteği `/api/...` göreli adresine atar. Docker'da **nginx**, geliştirmede **Vite**, bu isteği API'ye yönlendirir (reverse proxy). Tarayıcı tek bir kaynakla konuştuğu için CORS sorunu yaşanmaz.
2. **ASP.NET Core** pipeline'ı sırayla çalışır: `UseExceptionHandler` -> `UseAuthentication` (JWT'yi doğrular, kullanıcıyı ve rolünü `HttpContext.User`'a koyar) -> `UseAuthorization` (`[Authorize]` ve `[Authorize(Roles = ...)]` kurallarını uygular) -> controller.
3. **Controller** (`WellsController.Forecast`) yalnızca HTTP ile ilgilenir: parametreyi alır, sınırlar (`Math.Clamp(months, 1, 60)`), servisi çağırır, 200 ya da 404 döner.
4. **Servis** (`ForecastService`) önce `IMemoryCache`'e bakar. Yoksa EF Core ile veriyi çeker, eğriyi oturtur, önbelleğe koyar.
5. **EF Core** LINQ sorgusunu SQL'e çevirir, Npgsql sürücüsüyle PostgreSQL'e gönderir.

**Dependency Injection (DI):** Servisler `Program.cs`'te kaydedilir. `AppDbContext` ve servisler **Scoped** (her HTTP isteği için bir tane, istek bitince atılır). `TokenService` ve `JwtOptions` **Singleton** (uygulama boyunca tek). `IMemoryCache` singleton'dır, bu yüzden önbellek istekler arasında yaşar.

**Neden bu kadar sade?** Controller / Service / Data katmanları bu boyutta yeterli. Clean Architecture'ın dört projesi her parçayı anlatmayı zorlaştırırdı. Algoritmaları `static` saf fonksiyon olarak yazdım (`Fit`, `Detect`, `Dijkstra`); veritabanı olmadan test edilebiliyorlar.

**Olası sorular**

- *Scoped ile Transient farkı?* Scoped istek başına bir örnek, Transient her istendiğinde yeni örnek. DbContext thread-safe değildir; scoped olması aynı istekte tutarlı bir iş birimi (unit of work) sağlar.
- *BackgroundService scoped servisi nasıl kullanıyor?* Singleton olduğu için DbContext'i doğrudan alamaz; `IServiceScopeFactory` ile her taramada yeni bir scope açıyor (`AnomalyScanWorker.cs`).
- *Hatalar nasıl dönüyor?* `AddProblemDetails` + `UseExceptionHandler`: beklenmeyen hata 500 ProblemDetails olur, iç detay sızmaz. Doğrulama hataları `[ApiController]` sayesinde otomatik 400 döner.

---

## 3. Veritabanı tasarımı

Altı tablo: `Field` (saha) -> `Well` (kuyu) -> `DailyProduction` (günlük üretim), `Equipment` (ekipman), `MaintenanceRequest` (bakım talebi), `User` (kullanıcı). ER diyagramı README'de.

**En önemli kararlar ve gerekçeleri:**

| Soru | Cevap |
| --- | --- |
| Neden `(WellId, Date)` benzersiz indeks? | İş kuralı: bir kuyu için aynı güne iki ölçüm olamaz; bunu uygulama değil veritabanı garanti eder. Aynı indeks "kuyu 4'ün şu tarih aralığı" sorgusunu da hızlandırır. Bileşik indekste sıra önemlidir: önce eşitlik kolonu (WellId), sonra aralık kolonu (Date). |
| Neden ayrıca `Date` indeksi? | Genel bakış ekranı tüm kuyuları tarihe göre toplar (`GROUP BY Date`); orada WellId filtresi yoktur, bileşik indeksin ilk kolonu işe yaramaz. |
| Neden `MaintenanceRequest (Status, Priority)`? | Liste ve rota hep "bitmemiş işleri önceliğe göre" ister. |
| Priority neden int? | String saklansaydı `ORDER BY` alfabetik sıralardı: Critical, High, Low, Medium. Int (1-4) önem sırasını verir. Durum ve kaynak string, çünkü veritabanına bakan biri için okunabilirlik daha değerli. |
| Neden `DateOnly`? | Günlük üretimin saati yok. `DateTime` kullansaydım saat dilimi yüzünden bir gün kayabilirdi. PostgreSQL'de `date` tipine eşlenir. |
| Silme davranışları? | Kuyu silinirse üretimi, ekipmanı ve talepleri **cascade** silinir (sahipsiz kayıt anlamsız). Saha, kuyusu varken **restrict** ile silinemez (yanlışlıkla 7 kuyu silinmesin). Ekipman ya da kullanıcı silinirse talepteki alan **set null** olur (talep geçmişi kalsın). |
| `DailyProduction.Id` neden `long`? | En hızlı büyüyen tablo: 20 kuyu × 365 gün × yıllar. int (2,1 milyar) yeter ama gerçek sahada yüzlerce kuyu ve saatlik veriyle long güvenli tarafta kalır. |
| Şifre nasıl saklanıyor? | BCrypt hash. BCrypt yavaş (work factor) ve tuzlu (salt) bir algoritmadır; kaba kuvvet ve rainbow table saldırılarını zorlaştırır. |

**Migration:** `dotnet ef migrations add Init` model sınıflarından şemayı üretti (`Migrations/` klasörü). Uygulama açılışta `MigrateAsync()` ile uygular. Model değişince yeni migration eklenir; veritabanı elle değiştirilmez.

**Seed:** `DbSeeder` sabit tohumlu `Random(42)` kullanır; her çalıştırmada aynı veri çıkar, testler buna güvenebilir. Üretim Arps eğrisiyle, üzerine %4 Gauss gürültüsü (Box-Muller dönüşümüyle) eklenerek üretilir. W-04, W-10 ve W-16'da son 20 günde üretim %55 düşürülür.

**Olası sorular**

- *N+1 problemi var mı?* Listelerde `Select` ile DTO projeksiyonu yapıyorum; EF Core gerekli JOIN'i tek SQL'de yazıyor (ör. `w.Field!.Name`). Döngü içinde sorgu yok.
- *Normalizasyon?* Saha adı kuyuda tekrar edilmiyor, FieldId ile bağlı (3NF). Rapor ve dashboard toplamları saklanmıyor, sorguda hesaplanıyor; veri büyürse materialized view ya da özet tablosu düşünülebilir.
- *Neden PostgreSQL?* Açık kaynak, Docker'da kolay, EF Core desteği (Npgsql) olgun; konum verisi büyürse PostGIS eklentisiyle mekânsal sorgular yapılabilir.

---

## 4. Algoritma 1: Arps üretim tahmini

**Fikir:** Kuyunun üretimi zamanla azalır. Arps'ın üstel modeli: $q(t) = q_i e^{-Dt}$. $q_i$ başlangıç debisi, $D$ azalım hızı.

**Neden log alıyoruz?** Model üstel, yani doğrusal değil. İki tarafın ln'ini alınca $\ln q = \ln q_i - D t$ olur: bu bir **doğru denklemi** ($y = a + bx$). Doğruyu verilere en küçük kareler yöntemiyle oturtmak kapalı formüllerle yapılır; iterasyon ya da optimizasyon kütüphanesi gerekmez.

**En küçük kareler adımları (kodda `ForecastService.Fit`):**

1. Her ölçüm için $x = $ başlangıçtan bu yana gün, $y = \ln(\text{debi})$. Debisi 0 olan günler atlanır ($\ln 0$ tanımsız).
2. Ortalamalar $\bar x$, $\bar y$.
3. Eğim $b = \frac{\sum (x-\bar x)(y-\bar y)}{\sum (x-\bar x)^2}$, kesişim $a = \bar y - b \bar x$.
4. $q_i = e^a$, $D = -b$.
5. $R^2 = 1 - SS_{res}/SS_{tot}$: modelin varyansın ne kadarını açıkladığı (1 mükemmel).
6. Yıllık azalım $= 1 - e^{-365D}$. Örnek: $D = 0{,}00092$/gün ise yılda yaklaşık %28,6.

**Tahmin (`Project`):** Sonraki 12 takvim ayının her günü için $q(t)$ hesaplanıp ay toplamı (bbl) ve günlük ortalaması döndürülür.

**Önbellek:** Bir kuyu için ~1.000 satır yükleyip uydurmak ~1,2 ms; önbellekten okumak ~12,6 µs. Uyum sonucu kuyu başına 10 dakika `IMemoryCache`'te tutulur. Kuyu silinince ilgili kayıt silinir (`Invalidate`).

**Olası sorular**

- *Hiperbolik Arps neden yok?* $q = q_i/(1+bD_it)^{1/b}$ daha esnek ama log dönüşümüyle doğrusallaşmaz; Levenberg-Marquardt gibi doğrusal olmayan optimizasyon ister. Üstel model daha sade ve açıklanabilir. Geliştirme olarak eklenebilir.
- *Log uzayında uydurmanın yan etkisi?* Hatalar oransal olarak minimize edilir (düşük debili günler göreceli olarak daha ağır basar). Üstel model için standart yaklaşımdır.
- *Anomali günleri uyumu bozmaz mı?* Bozar, biraz aşağı çeker. Anomali günlerini uyumdan çıkarmak bir sonraki iyileştirme olurdu; README'de sınır olarak yazdım.
- *Karmaşıklık?* O(n), tek geçiş.

---

## 5. Algoritma 2: anomali tespiti

**Fikir:** Bugünün üretimi, son 30 günün "normalinden" çok mu düşük?

$$z = \frac{x - \mu}{\sigma}$$

$\mu$ ve $\sigma$, **bugünden önceki** 30 günün ortalaması ve standart sapması. $z = -3$, "normalden 3 standart sapma aşağıda" demektir; normal dağılımda bunun rastlantıyla olma olasılığı yaklaşık binde 1,3'tür.

**İki koşul birlikte aranıyor:**

1. $z < -3$: istatistiksel olarak olağandışı.
2. Değer ortalamanın en az %20 altında: pratikte anlamlı.

**İkinci koşul neden var?** Çok kararlı bir kuyuda $\sigma$ çok küçüktür. Örneğin ortalama 100, $\sigma = 2$ ise 94'lük bir gün $z = -3$ verir, ama %6'lık düşüş için ekip sahaya gönderilmez. Bu kural sahte alarmları keser. Gürültüsü %4 olan örnek veride, yalnızca z kuralıyla 60 günde birkaç sahte talep açılıyordu.

**O(n) nasıl?** Her gün için 30 değeri yeniden toplamak O(n·30) olurdu. Bunun yerine **kayan pencere** tutuluyor: pencereye giren değer toplama eklenir, çıkan çıkarılır. Varyans $E[x^2] - E[x]^2$ formülüyle aynı kayan toplamlardan hesaplanır.

**Neden yalnızca önceki günler?** Bugünü de pencereye katarsan, düşüş kendi ortalamasını aşağı çeker ve kendini gizler. Ayrıca bu, gerçek zamanlı çalışabilen bir yöntemdir: geleceği bilmeden karar verir.

**Talep açma (`ScanAndCreateRequestsAsync`):**

- Her kuyunun son 60 günü (ve baseline için 30 gün öncesi) taranır.
- Anomali bulunan kuyu için **tek** talep açılır; en kötü güne göre $z < -6$ ise Kritik, değilse Yüksek.
- Kuyuda bitmemiş bir anomali talebi zaten varsa yenisi açılmaz: tarama **idempotent**. Aynı taramayı iki kez çalıştırmak ikinci kez talep açmaz (entegrasyon testi bunu doğruluyor).
- `AnomalyScanWorker` (BackgroundService) bunu açılışta ve her 24 saatte bir çalıştırır. Mühendis isterse elle de tetikler.

**Olası sorular**

- *Düşüş 20 gün sürerse 20 talep mi açılır?* Hayır, kuyu başına bir talep. Ayrıca birkaç gün sonra düşük değerler pencereye girer ve yeni normal olur; bu yüzden anomali listesinde genelde ilk 2-3 gün görünür. Bu bilinçli bir davranış: alarm, değişimin başladığı anı yakalamak içindir.
- *Mevsimsellik ya da planlı kapatma?* Bu yöntem bunları ayırt etmez. Planlı kapatmalar `Well.Status = ShutIn` ile dışlanabilir, mevsimsellik için STL ayrıştırması gibi yöntemler kullanılabilir.
- *Neden 30 gün, neden -3?* Yaygın varsayılanlar; sabit olarak tanımlı (`Window`, `Threshold`, `MinRelativeDrop`) ve parametre olarak değiştirilebilir.

---

## 6. Algoritma 3: teknisyen rotası (Dijkstra)

**Graf nasıl kuruldu?** Düğümler kuyular, kenar ağırlıkları iki kuyu arasındaki Haversine mesafesi (Dünya'nın eğriliğini hesaba katan kuş uçuşu mesafe).

**Neden tam bağlı graf değil?** Her kuyu her kuyuya bağlı olsaydı, üçgen eşitsizliği yüzünden en kısa yol hep doğrudan kenar olurdu ve Dijkstra'ya gerek kalmazdı. Gerçekte her kuyudan her kuyuya yol yoktur. Bu yüzden:

1. Her kuyu **en yakın 3 komşusuna** bağlanır (yerel yol ağı yaklaşımı).
2. Sahalar birbirinden 100-250 km uzakta olduğu için bu graf kopuk kalabilir. Bunu önlemek için **minimum yayılan ağaç** (Prim algoritması) kenarları da eklenir. MST tanımı gereği tüm düğümleri birbirine bağlar, bu yüzden graf her zaman bağlıdır. Bunu bir birim testi doğruluyor (k=1 ile bile kümeler birbirine bağlanıyor).

**Dijkstra (`RouteService.Dijkstra`):**

1. Başlangıcın mesafesi 0, diğerleri sonsuz.
2. Öncelik kuyruğundan (`PriorityQueue<int, double>`, ikili yığın) en küçük mesafeli düğümü al.
3. Komşularına bak: daha kısa bir yol bulduysan mesafeyi güncelle ve kuyruğa ekle (`prev` ile nereden geldiğini kaydet).
4. Kuyruk boşalana kadar tekrarla.

**"Lazy deletion" nedir?** .NET'in `PriorityQueue`'sunda "decrease-key" yoktur. Bir düğümün mesafesi kısalınca yeni kaydı da kuyruğa ekliyorum. Eski kayıt çıktığında `if (d > dist[u]) continue;` ile atlanıyor. Karmaşıklık yine O((V+E) log V).

**Yol (`PathTo`):** `prev` sözlüğünde hedeften geriye doğru gidilip liste ters çevrilir.

**Rota kuralı (`Plan`):** Bulunduğun kuyudan Dijkstra çalıştır -> kalan işlerden **en yüksek öncelikli** olanlara bak -> bunların içinden **en yakınına** git -> tekrarla. Kritik işler, uzakta olsalar bile düşük öncelikli yakın işlerden önce yapılır (bunu da bir test doğruluyor).

**Olası sorular**

- *Bu en kısa tur mu?* Hayır. Tüm durakları en kısa yoldan dolaşmak Gezgin Satıcı Problemi'dir (TSP, NP-zor). Benim yaklaşımım açgözlü (greedy): önceliği garanti eder ama aynı öncelik grubu içinde optimum turu garanti etmez. Geliştirme için 2-opt yerel iyileştirme eklenebilir.
- *Neden A\* değil?* A\* tek bir hedef için hızlıdır. Burada her adımda birden çok aday hedefe olan mesafeyi karşılaştırıyorum; Dijkstra tek çalıştırmada hepsini verir.
- *Negatif ağırlık?* Mesafeler negatif olamaz; Dijkstra'nın şartı sağlanıyor (negatif kenar olsaydı Bellman-Ford gerekirdi).
- *Karmaşıklık?* Graf kurulumu O(V² log V) (mesafe matrisi ve sıralama, V = 20 için önemsiz), her durak için bir Dijkstra: O(S · (V+E) log V).

---

## 7. Kimlik doğrulama ve yetkilendirme

1. `POST /api/auth/login`: kullanıcı adı bulunur, şifre `BCrypt.Verify` ile kontrol edilir. Yanlışsa 401 (kullanıcı adı mı şifre mi yanlış, söylenmez; kullanıcı adı tahminini zorlaştırır).
2. Doğruysa **JWT** üretilir: içinde `sub` (kullanıcı id), `name`, `role` claim'leri var; HMAC-SHA256 ile imzalanır, 8 saat geçerlidir.
3. Ön yüz token'ı saklar ve her isteğe `Authorization: Bearer <token>` ekler (axios).
4. API her istekte imzayı, süreyi, issuer ve audience'ı doğrular. Token durumsuzdur (stateless); sunucu oturum tutmaz.
5. Yetki: `[Authorize]` giriş ister; `[Authorize(Roles = "Admin,Engineer")]` rol ister. Yetkisi olmayan 403 alır.

| İşlem | Yönetici | Mühendis | Teknisyen |
| --- | --- | --- | --- |
| Görüntüleme, talep açma, durum güncelleme, rota, Excel | Evet | Evet | Evet |
| Kuyu ekleme/düzenleme, anomali taraması, teknisyen listesi | Evet | Evet | Hayır |
| Kuyu silme | Evet | Hayır | Hayır |

Ön yüzde de butonlar role göre gizlenir; ama **asıl güvenlik backend'dedir**. Ön yüzdeki kontrol yalnız kullanıcı deneyimi içindir (entegrasyon testleri her kuralı API seviyesinde doğruluyor).

**401 gelince ne oluyor?** Axios interceptor'ı 401 yakalarsa oturumu siler ve giriş sayfasına yönlendirir (test: `App.test.tsx`).

**Olası sorular**

- *Token localStorage'da, XSS riski?* Evet, XSS olursa token çalınabilir. Alternatif HttpOnly cookie'dir (JavaScript okuyamaz) ama CSRF koruması gerekir. Demo için localStorage'ı seçtim; gerçek sistemde HttpOnly cookie + kısa ömürlü access token + refresh token düşünülür.
- *Token iptal (logout) nasıl?* JWT durumsuz olduğu için süre dolana kadar geçerlidir. Gerçek sistemde kısa ömür + refresh token ya da sunucu tarafı engelleme listesi kullanılır.
- *JWT anahtarı?* Repoda gerçek anahtar yok. Yerel geliştirme anahtarı yalnız `appsettings.Development.json` içinde; Docker'da anahtar ve veritabanı şifresi git'e girmeyen `.env` dosyasından (`JWT_KEY`, `POSTGRES_PASSWORD`) gelir, örneği `.env.example`. Program 32 karakterden kısa anahtarla başlamaz (HS256 için en az 256 bit).

---

## 8. Performans iyileştirmeleri

| Ne yaptım | Neden işe yarıyor | Ölçüm |
| --- | --- | --- |
| `AsNoTracking` | EF Core normalde okuduğu her entity'nin bir kopyasını değişiklik takibi için tutar. Salt okunur sorguda buna gerek yok. | %25 hızlı, %66 az bellek |
| Sayfalama (`Skip/Take`, en fazla 1000) | Ağdan ve bellekten yalnız gereken satırlar geçer. | 2,5 kat hızlı, %91 az bellek |
| İndeks | Sıralı tarama tüm tabloyu okur (O(n)); B-tree indeks doğrudan ilgili satırlara gider (O(log n + k)). | 3,2 kat hızlı |
| `IMemoryCache` | Değişmeyen hesap tekrar yapılmaz. | ~95 kat hızlı |
| DTO projeksiyonu (`Select`) | Yalnız gereken kolonlar SELECT edilir. | |
| Toplamlar SQL'de (`GroupBy` -> `GROUP BY`) | 21.900 satır yerine 1.095 satır döner. | |
| Ön yüzde tembel yükleme (`lazy`) | Giriş ekranı grafik ve harita kütüphanelerini indirmez. | |

**Nasıl ölçtüm?** BenchmarkDotNet; her senaryoyu ısınma turlarından sonra 15 kez çalıştırıp ortalama, hata payı ve bellek tahsisini raporluyor. Stopwatch ile tek ölçüm güvenilmezdir (JIT, GC, önbellek etkileri). Ham raporlar: `docs/benchmarks/`.

**Olası sorular**

- *Offset sayfalamanın sorunu?* `Skip(100000)` büyük sayfalarda yavaşlar, çünkü veritabanı atlanan satırları yine okur. Çözüm keyset (cursor) sayfalama: `WHERE Date > son_tarih ORDER BY Date LIMIT 100`.
- *Önbellek tutarsızlığı?* Tahmin 10 dakika eskiyebilir; üretim verisi günlük geldiği için kabul edilebilir. Kuyu silinince önbellek kaydı hemen silinir. Birden çok API sunucusu olursa `IMemoryCache` yerine Redis (dağıtık önbellek) gerekir.

---

## 9. Ön yüz (React)

- **Vite + React 19 + TypeScript.** Tipler (`api/types.ts`) backend DTO'larıyla birebir; yanlış alan adı derlemede yakalanır.
- **Mantine** bileşen kütüphanesi: tablo, form, modal, bildirim, açık/koyu tema hazır geliyor; erişilebilirlik (klavye, ARIA) dahil.
- **Recharts** grafikler, **Leaflet** harita (OpenStreetMap).
- **React Router** sayfa yönlendirme; `RequireAuth` girişsiz kullanıcıyı `/login`'e atar ve giriş sonrası geldiği sayfaya döndürür.
- **AuthContext:** oturum durumu uygulama genelinde; `hasRole(...)` ile rol kontrolü.
- **`useAsync` hook'u:** her sayfadaki "yükleniyor / hata / veri" mantığını tek yerde topluyor. Bağımlılık değişince eski isteğin sonucu yok sayılır (yarış durumu önlenir), yeniden yüklerken eski veri ekranda kalır (titreme olmaz).
- **Grafik verisi:** Kuyu detayındaki grafik, gerçek üretim + Arps eğrisi + tahmin + anomali noktalarını tek zaman ekseninde gösteriyor. Bunları birleştiren `buildWellChartRows` saf bir fonksiyon ve test edildi.
- **Hata mesajları:** API ProblemDetails döner; `getErrorMessage` bunu, ağ hatasını ve yetki hatasını Türkçe tek satıra çevirir.

---

## 10. Testler

Toplam **83 test**:

- **18 algoritma birim testi:** Arps için bilinen $q_i = 500$, $D = 0{,}001$ ile kusursuz üstel veri üretip parametrelerin geri bulunduğunu doğruluyorum. Anomali için ortalaması ve sapması elle hesaplanabilen seriler kullanıyorum (90/110 dönüşümlü seri: ortalama 100, std 10). Dijkstra için doğrudan kenarın en kısa yol **olmadığı** küçük bir graf çizdim.
- **39 API entegrasyon testi:** `WebApplicationFactory` gerçek API'yi bellekte başlatır, **Testcontainers** gerçek bir PostgreSQL konteyneri açar. InMemory veritabanı yerine gerçek PostgreSQL kullanmamın nedeni: indeksler, benzersizlik kısıtları, cascade ve SQL çevirisi ancak gerçek veritabanında test edilir.
- **26 ön yüz testi:** Vitest + Testing Library ile biçimlendirme, hata mesajları, grafik verisi, oturum ve giriş formu.

**Olası sorular**

- *Unit ile integration farkı?* Unit tek bir fonksiyonu dış bağımlılık olmadan test eder, milisaniyeler sürer. Integration birden çok parçanın (HTTP, yetki, EF Core, PostgreSQL) birlikte çalışmasını test eder, daha yavaştır ama gerçeğe yakındır.
- *Testler birbirini etkiliyor mu?* Entegrasyon testleri tek veritabanını paylaşıyor, bu yüzden sıraya bağlı olmayacak şekilde yazıldı: sayı yerine durum doğrulanıyor (ör. "W-04, W-10, W-16 için birer açık anomali talebi var"), oluşturulan kayıtlar benzersiz isimle açılıyor.

---

## 11. DevOps

- **Docker çok aşamalı build:** 1. aşama SDK imajında derler, 2. aşama yalnızca çalışma zamanı imajına derlenmiş dosyaları kopyalar. Sonuç: daha küçük ve daha güvenli imaj (derleyici yok).
- **docker-compose:** `postgres` (healthcheck ile), `api` (Postgres sağlıklı olunca başlar), `web` (nginx). `docker compose up --build` tek komut.
- **nginx:** statik dosyaları sunar, `/api` isteklerini API konteynerine yönlendirir, SPA için bilinmeyen yollarda `index.html` döner (yenilemede 404 olmasın), hash'li dosyaları uzun süre önbelleğe alır.
- **GitHub Actions (`ci.yml`):** her push ve pull request'te üç iş: backend build + tüm testler (Testcontainers için runner'daki Docker kullanılır), ön yüz lint + test + build, son olarak `docker compose build`.

---

## 12. Git akışı

Her blok ayrı bir branch'te geliştirildi ve `main`'e `--no-ff` merge ile birleştirildi; geçmişte hangi özelliğin hangi branch'ten geldiği görünüyor:

`feature/db` -> `feature/algorithms` -> `feature/api` -> `feature/integration-tests` -> `feature/performance` -> `feature/frontend` -> `feature/docker-ci` -> `docs/readme`

Commit mesajları Conventional Commits biçiminde: `feat:`, `test:`, `perf:`, `docs:`, `ci:`, `chore:`.

Görmek için: `git log --oneline --graph --all`

---

## 13. Bilinen sınırlar ve "neyi geliştirirdin?" sorusu

Bu sorunun iyi bir cevabı olmak, projeyi gerçekten anladığını gösterir:

1. Hiperbolik Arps ve anomali günlerini uyumdan çıkarmak.
2. Rotada 2-opt iyileştirmesi; gerçek yol ağı (OSRM) kullanmak.
3. Güvenlik: refresh token, HttpOnly cookie, hız sınırlama (rate limiting), HTTPS.
4. Ölçek: Redis önbellek, keyset sayfalama, üretim tablosunu tarihe göre bölümlemek (partitioning) ya da TimescaleDB.
5. Gerçek veri girişi: SCADA ya da CSV içe aktarma uç noktası; veri gelince ilgili kuyunun tahmin önbelleğini temizlemek.
6. .NET 10 LTS'e geçiş (.NET 8 ve 9'un desteği Kasım 2026'da bitti).
7. Gözlemlenebilirlik: yapılandırılmış log, OpenTelemetry, sağlık kontrolüne veritabanı kontrolü eklemek.
