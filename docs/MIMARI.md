# Umre Rehberim web sistemi: mimari

Mobil uygulamadan **ayrı depo**. Uygulama deposu: `C:\dev\umrerehberim` (Flutter). Bu depo yalnız web.
Alan adı henüz belli değil; her yerde `ALAN` yer tutucusu kullanılır (tek ayar: `site.config` / `.env`).

## 1. Genel resim

```
                    ┌──────────────────────────┐
  Ziyaretçi ───────▶│ www.ALAN  (statik site)  │  Astro + Tailwind, TR/EN/AR
                    │ /, /paketler, /rehber …  │  Plesk'e zip ile yüklenir
                    └─────┬──────────────┬─────┘
             form POST    │              │  Google girişi (yalnız hesap silme / web ödeme)
                          ▼              ▼
                    ┌──────────────┐  ┌──────────────────────┐
                    │ api.ALAN     │  │ Firebase Auth JS SDK │
                    │ PHP servis   │  └──────────────────────┘
                    │ (umre-api)   │──── servis hesabıyla ───▶ Firestore (umrerehberim-cc99e)
                    └──────┬───────┘                            leads, full_applications,
                           │ ödeme                               deletion_requests, entitlements
                           ▼
                    ┌──────────────┐
                    │ PayTR iFrame │── callback ──▶ api.ALAN/v1/paytr/callback
                    └──────────────┘
```

- Site **statik**: sunucuda çalışan kod yok, saldırı yüzeyi yok, hızlı, ucuz.
- Dinamik her şey (form, ödeme, silme talebi) **api.ALAN** üzerinden. Bu PHP servisi uygulama
  deposunda `server/umre-api` altında yazıldı (kimlik/PIN girişi). Web uç noktaları oraya eklenir;
  aynı sunucu, aynı servis hesabı, aynı hız sınırı ve denetim kaydı altyapısı.
- Tarayıcı **Firestore'a doğrudan yazmaz.** Tek istisna: `platform_settings/app` okuması
  (destek telefonları; kurallarda herkese açık). İstenirse bu da derleme anında çekilir.

## 2. Alt alanlar

| Alt alan | Ne | Teknoloji | Faz |
|---|---|---|---|
| `www` | Tanıtım sitesi, yasal sayfalar, rehber içerik | Astro (statik) | 1–2 |
| `api` | Kimlik + form + ödeme + silme talebi | PHP 8.1+ (umre-api) | 1 (form), 3 (ödeme) |
| `www/t/` | Aile Takibi izleyicisi (`/t/#<token>`; ayrı alt alan değil, `www` içinde) | Astro sayfası + `POST api/v1/track` | 4 |
| `www/acente-paneli/`, `www/isletme/` | Acente ve esnaf panelleri (`docs/PANEL_PLAN.md`) | Astro + TypeScript, yönetim paneliyle ortak kabuk | 4 |

Hepsi Plesk'te, Let's Encrypt SSL, http → https yönlendirme.

## 3. Klasör yapısı (bu depo)

```
umrerehberim-web/
├─ site/                    Astro projesi
│  ├─ src/
│  │  ├─ config.ts          ALAN, mağaza linkleri, api adresi (tek yer)
│  │  ├─ i18n/              tr.json, en.json, ar.json + yardımcılar
│  │  ├─ layouts/           Base.astro (dil, dir="rtl", SEO, altbilgi)
│  │  ├─ components/        Header, Footer, PaketKart, Form, StoreBadges …
│  │  ├─ content/           rehber (mekanlar, kapılar) — uygulama verisinden üretilir
│  │  │                     yasal metinler (markdown)
│  │  └─ pages/[lang]/      index, paketler, full-umre, acente, esnaf, rehber/…,
│  │                        destek, yasal/…, hesap-silme, hakkimizda
│  └─ public/               logo, favicon, ekran görüntüleri, robots.txt
├─ tool/
│  ├─ rehber_aktar.mjs      lib/features/info_screen/data/*.dart → content/rehber/*.json
│  └─ paketle.ps1           derle → dist/www.zip (Plesk'e yüklenecek)
└─ docs/                    bu belgeler
```

## 4. Diller

- TR varsayılan (`/`), EN `/en/`, AR `/ar/` (`dir="rtl"`, Arapça yazı tipi).
- Metinler `i18n/*.json`; anahtar adları mümkünse uygulamadaki l10n anahtarlarıyla aynı
  (örn. paket adları/fiyatları `lib/l10n/parts/paketler.json` ile birebir).
- `hreflang` etiketleri, dil başına sitemap.

## 5. Veri kaynakları (tek kaynak ilkesi)

| Veri | Kaynak | Web'e nasıl gelir |
|---|---|---|
| Paket adları, fiyatlar, içerik | `umrerehberim/lib/l10n/parts/paketler.json` | Derlemede kopyalanır (betik) |
| 40 gezilecek yer, Harem kapıları | `umrerehberim/lib/features/info_screen/data/*.dart` | `tool/rehber_aktar.mjs` |
| Destek telefon/e-posta/WhatsApp | Firestore `platform_settings/app` | Derlemede REST ile çekilir (canlı değişirse yeniden derle) |
| Yasal metinler | Bu depo `content/yasal/*.md` | Avukat onaylı; uygulama da bu URL'leri açar |

## 6. API uç noktaları (umre-api'ye eklenecek)

| Uç nokta | Ne yapar | Yazdığı yer |
|---|---|---|
| `POST /v1/web/lead` | Acente / esnaf / iletişim formu | `leads/{id}` + e-posta |
| `POST /v1/web/full-application` | Full Umre Paketi başvurusu | `full_applications/{id}` → süper admin "Paket Onayları" |
| `POST /v1/web/deletion-request` | Google ile doğrulanmış hesap silme talebi | `deletion_requests/{uid}` |
| `POST /v1/paytr/token` | Onaylı başvuru için PayTR iFrame jetonu | — |
| `POST /v1/paytr/callback` | PayTR bildirimi; hash doğrulanır | `payments/{id}`, `entitlements/{uid}` |

Form koruması: honeypot alanı, en az 3 sn doldurma süresi, IP başına hız sınırı (mevcut
`RateLimiter`), gerekirse Cloudflare Turnstile, KVKK onay kutusu zorunlu, CORS yalnız `https://www.ALAN`.

Firestore kuralları: bu üç koleksiyona istemci yazamaz (yalnız servis hesabı); okuma yalnız süper admin.
Kurallar uygulama deposundaki `firestore.rules` içinde; değişiklik orada yapılır ve testlenir.

## 7. Ödeme ayrımı

- **Full Umre Paketi (1.500 $, fiziksel hizmet):** PayTR. Başvuru → yönetici onayı ve tarih →
  e-postayla PayTR ödeme bağlantısı → callback → `entitlements/{uid}` sunucu yazar.
- **Umre (349,99 TL) ve Aile/Arkadaş (799,99 TL), dijital:** uygulama içinde Google Play / App Store
  ödemesi. Web'den PayTR ile de satılabilir (Google ile giriş → aynı uid). Uygulamada web ödemesine
  yönlendiren düğme konmaz (mağaza kuralı).
- PayTR canlıya alınınca Kontrol Merkezi > Platform Ayarları'nda **Demo ödeme kapatılır.**
- PayTR mağaza no / anahtar / tuz yalnız Plesk'teki gizli klasörde. Git'e, siteye, sohbete girmez.

## 8. Tasarım

Uygulamanın dili birebir: emerald `#235347`, koyu `#163832`, en koyu `#0B2B26`, sage `#8EB69B`,
mint `#DAF1DE`, zemin `#F3F8F4`. Yuvarlak köşeli kartlar, profil başlığındaki yeşil degrade.
Yeni bir marka dili icat edilmez. Ekran görüntüleri gerçek uygulamadan. Harem görselleri yalnız
lisanslı veya kendi çekimimiz.

## 9. Güvenlik ve gizlilik

- Statik site: sunucu tarafı kod yok. Güvenlik başlıkları `.htaccess` ile (CSP, HSTS, X-Frame-Options,
  Referrer-Policy).
- Çerezsiz analitik (Umami/Plausible). Google Analytics yok → çerez bannerı gerekmez (yalnız bilgi notu).
- Formlarda kişisel veri yalnız POST gövdesinde; URL'de asla.
- Gizli değer (servis hesabı, PayTR, SMTP) bu depoya girmez; `.gitignore` + paketleme betiği taraması.

## 9b. Aile Takibi (`/t/`)

Sözleşme (tek kaynak): uygulama deposunda `docs/plan/AILE_TAKIBI_SOZLESME.md`.
- Sayfa: `site/src/pages/[...dil]/t.astro` (TR `/t/`, EN `/en/t/`, AR `/ar/t/`), mantık `site/src/lib/takip.ts`,
  metinler `site/src/i18n/sayfa/takip.ts`. Kendi kabuğu var (Base.astro üst/alt bilgisi yok).
- Token yalnız `location.hash`'te; API'ye `POST {API_URL}/v1/track` gövdesiyle gider (`API_URL` = `config.ts`).
  URL'ye, loga, konsola yazılmaz. `noindex`, `<meta name="referrer" content="no-referrer">`.
- Harita: Leaflet (npm) + OSM karoları (atıf üstte görünür). Karolar için CSP `img-src`'e
  `https://tile.openstreetmap.org` eklendi; karo isteği yalnız köken Referer'ı gönderir (OSM karo politikası).
- `.htaccess`: `/t/` yolları için `Cache-Control: no-store`, `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex`.
- **Ara mod (PHP'siz):** `config.ts` `TAKIP_KAYNAK = 'firebase'` (varsayılan) iken sayfa token'ın SHA-256 hex'ini
  tarayıcıda hesaplar ve `GET {RTDB_URL}/tracking_public/<hash>.json` okur; `status`/`place` (Harem 20 km, haversine)
  tarayıcıda türetilir, "kim baktı" ve `plan_ended` yok. `'api'` yapılırsa PHP yolu (yukarıdaki) kullanılır.
  CSP `connect-src`'e RTDB adresi eklendi. Sözleşme: "ARA MOD" bölümü.
- İzleyici yalnız gerçek paylaşım tokenlarını kabul eder; örnek kişi/konum üretilmez.

## 9c. Yönetim paneli (`/yonetim/`)

Sözleşme (tek kaynak): [YONETIM_SOZLESME.md](YONETIM_SOZLESME.md). Kod: `site/src/yonetim/`, sayfa `site/src/pages/yonetim/`.
- Giriş: uygulamadaki personel hesabı (Kullanıcı ID + şifre; şimdilik Firebase e-posta/şifre, PHP kurulunca custom token).
  Rol `users/{uid}.user_type`: süper admin, yönetici, destek, muhasebe; bölümler role göre açılır.
- Okuma ve yazma Firestore'a doğrudan, kurallar korur. E-posta gönderimi (`email_outbox` → `bin/mail_gonder.php`),
  yayın tetiği (`/v1/admin/site/publish` → GitHub `repository_dispatch: icerik-guncellendi`) ve başvuru dosyası
  PHP servisinde. PHP yokken: e-posta kuyrukta bekler (tek alıcıda `mailto:`). Yayın otomatik: `main` dalındaki
  `.github/workflows/site-zamanli.yml` (kaynağı `tool/main-dali/`) 10 dakikada bir `web` dalındaki `site-yayin.yml`'yi
  çağırır; panel verisinin (site_icerik, paketler, platform_settings/app) imzası yayındaki `yayin.json` ile aynıysa
  derlemez. Hemen yayın: aynı iş akışında "Run workflow". Panel "Son yayın"ı `yayin.json`'dan okur.
- Site içeriği ve paketler: panel `site_icerik/{sayfa}` ve `paketler/{id}` yazar → derlemede `tool/firestore_aktar.mjs`
  → `site/src/data/uzak.json` → `cevirmen()` / `sayfaMetni()` / `paket*()` depo varsayılanının üstüne uygular.
- Bakım modu (sahip kararı 2026-12-12, anında): `components/BakimKontrol.astro` `platform_settings/app`'ten yalnız
  `web_bakim*` alanlarını Firestore REST ile okur (oturumda 2 dk önbellek, çerezsiz); okunamazsa derlemedeki
  `public/bakim.json`'a düşer. Panele giriş yapmış personel siteyi görür, üstte "bakım modunda" şeridi çıkar.
- Panel yalnız canlı Firebase personel girişiyle çalışır; demo kipi yoktur.
- (SAHİP) Firebase konsolunda Web uygulaması kaydı ve alan adına kısıtlı API anahtarı → `config.ts` `FIREBASE_WEB`.

## 9d. Yerel metin paneli (geliştirici aracı)

`site/` içinde `npm run admin` → `http://localhost:4400` (kod: `tool/admin/`). Yalnız 127.0.0.1'de çalışır,
şifre/anahtar tutmaz; yazma istekleri `x-panel` başlığı ve yerel Host ister (yabancı site yazamaz).
- **Ayarlar:** `site/src/data/ayarlar.json` (ALAN, mağaza, şirket, destek yedek, yasal tarih); `config.ts` buradan okur.
- **Genel metinler:** `i18n/{tr,en,ar}.json` · **Sayfa metinleri:** `i18n/sayfa/*.ts` (yalnız tırnaklı metin
  değerleri değişir, `tool/admin/sayfa-ts.mjs`) · **Yasal:** `content/yasal/{tr,en}/*.md`.
- EN/AR hücresi boşsa anahtar silinir → sitede TR görünür. Paketler/rehber uygulama deposundan, panelde yok.
- **Önizleme:** `astro dev` (4321). **Yayınla:** yalnız yukarıdaki yolları commit + push eder → GitHub Actions.

## 10. Yayın

Yerelde `npm run build` → `tool/paketle.ps1` → `dist/www.zip` → Plesk Dosya Yöneticisi'nde
`www.ALAN` klasörüne yükle, aç. (umre-api'deki `paketle.ps1` ile aynı mantık.)

## Gerçek veri aktarımı (11 Aralık 2026)

- `tool/acente_aktar.mjs`: Firebase CLI oturumuyla salt okunur `agencies` aktarımı. Yalnız `is_active === true` ve `demo_seed !== true`; izin verilen alanlar id, name, description, address, phone, email. Hata olursa mevcut kopya korunur; derleme sürer.
- `site/src/data/acenteler.json` boşsa anlaşmalı acenteler bölümü gösterilmez; aktarım hem `veri` hem `prebuild` adımında çalışır.
- PHP kurulumu durduruldu; `API_HAZIR = false`. Alan adı değişikliği PHP uçlarını açmaz.
