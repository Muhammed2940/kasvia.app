# Web sitesi: yapılacaklar

Mimari: [MIMARI.md](MIMARI.md). İşaretler: `[ ]` yapılacak, `[x]` bitti, `(SAHİP)` = sahibinin
sağlaması gereken bilgi/karar.

## Faz 0: Kurulum (alan adı beklemeden)
- [x] `site/` içine Astro + Tailwind projesi kur; `config.ts` içinde `ALAN` yer tutucusu
- [x] Tasarım belirteçleri: uygulama renkleri, yazı tipleri (Latin + Arapça), kart/köşe ölçüleri
- [x] `Base.astro`: dil seçimi, `dir="rtl"`, SEO etiketleri, Open Graph, hreflang
- [x] Header (logo, menü, dil seçici, "Uygulamayı indir"), Footer (şirket bilgisi, yasal linkler,
      "Fetva yerine geçmez" notu)
- [x] i18n altyapısı: `tr.json`, `en.json`, `ar.json`
- [x] `.htaccess`: https yönlendirme, güvenlik başlıkları, 404
- [x] `tool/paketle.ps1`: derle → `dist/www.zip`, gizli dosya taraması
- [x] Git deposu (özel) ve ilk commit

## Yönetim paneli (`/yonetim/`, sözleşme `YONETIM_SOZLESME.md`)
- [x] Yerel metin paneli (`npm run admin`, geliştirici aracı): depo varsayılan metinleri, yasal metinler
- [x] Panel: giriş (personel), rollere göre menü, genel bakış, başvurular (tür/durum/arama, notlar, atama, toplu
      e-posta, CSV), hesap silme, paketler, gelir ve ödemeler (grafik + tablo, hak edişler), site içeriği (TR/EN/AR),
      destek bilgileri + bakım modu, e-posta kuyruğu, yayın; yalnız canlı Firebase girişi
- [x] Panelde mobil uygulamanın acente ve kişi kayıtlarını canlı göster. Acente ekle/düzenle, acente hesabı aç, kişiyi ata ve acente hesabının profilini kaldır.
- [x] Panel tasarımı D "Ferah iş kuyruğu" (2026-12-12): üst çubuk + Ctrl K arama, durum sayaçları, bekleyen
      başvuru kuyruğu (Üzerime al / Aç), son işlemler, tür × durum tablosu; başvurularda durum şeridi, sıralama,
      sayfalama, sabit sağ ayrıntı paneli ve klavye (↑ ↓ Enter E N Esc). `tasarim/yonetim-secenekler/INCELEME.md`
      bulgularının 20'si de ele alındı (5. maddede panel arayüz dili seçimi yok; kullanıcı metinleri `bdi` ile yalıtıldı).
      Tasarım denetimi: `npm run dev` → `/yonetim/?demo` (uydurma veri, yalnız geliştirmede; `?demo=hata` hata görünümü)
- [ ] Tek panelden yönetim akışlarını canlı ortamda doğrula.
- [x] Site: `firestore_aktar.mjs` (içerik + paketler), bakım ekranı, CSP, iş akışına `icerik-guncellendi`
- [x] Firestore kuralları + 219 test (uygulama deposu; commit ve deploy bekliyor)
- [ ] PHP: `/v1/web/lead`, `/v1/web/deletion-request`, `/v1/admin/site/publish`, `/v1/admin/lead-file`, `bin/mail_gonder.php`
      (yazıldı, testler/belgeler tamamlanıyor; PHP yerelde yok → testler Plesk'te ya da PHP kurulunca)
- [ ] Kuralları Firebase'e yükle (SAHİP onayı) → panel canlı veriyle çalışır
- [ ] Uygulama paketleri `paketler/{id}`'den okusun (uygulama oturumuna bildirildi)
- [ ] Full Umre başvuru formu (`/full-umre`), tur `full_umre`
- (SAHİP) Firebase Web uygulaması + alan adına kısıtlı API anahtarı; SMTP; GitHub dispatch token'ı (Plesk gizli klasörü)

## Faz 1: Mağaza için zorunlu sayfalar (~1 hafta)
Play Store / App Store başvurusu bunları ister.
- [x] Tek sayfa tanıtım (ana sayfa taslağı): başlık, 3–4 özellik, ekran görüntüleri, mağaza rozetleri
- [x] `/yasal/gizlilik`: gizlilik politikası (konum, kamera, mikrofon/telsiz, bildirim, Google girişi)
- [x] `/yasal/kvkk`: KVKK aydınlatma metni
- [x] `/yasal/acik-riza`: konum ve sağlık (adımsayar) açık rızası
- [x] `/yasal/kullanim-kosullari`
- [x] `/hesap-silme`: uygulama içinden silme adımları + erişemeyenler için talep yolu (şimdilik e-posta;
      Google doğrulamalı form Faz 2'de `deletion-request` ile)
- [x] `/destek`: telefon, WhatsApp, e-posta (`platform_settings/app`'ten derlemede çekilir;
      belge şu an REST'te 404 veriyor → yedek değerler `config.ts`'ten)
- [ ] Uygulamadaki yasal linkleri bu URL'lere bağla (uygulama deposunda ayrı iş)
- (SAHİP) Şirket unvanı, adres, vergi no, MERSİS, KVKK irtibat e-postası
- (SAHİP) Avukat incelemesi; taslakları biz yazarız (TR+EN taslak hazır; AR sayfası EN gövdeyi gösteriyor)
- [ ] Yasal metinlerin Arapça çevirisi

## Faz 2: Pazarlama sitesi (2–3 hafta)
- [ ] Ana sayfa: üç kapı (Hacı / Acente / Esnaf), özellikler, güven şeridi, SSS — tasarım uygulandı (01 + 12 referans); güven şeridi ve SSS bekliyor
- [x] `/paketler`: Ücretsiz · Umre 349,99 TL (30 gün) · Aile/Arkadaş 799,99 TL (6 kişi, 30 gün) ·
      Full Umre 1.500 $ (10 gün; uçak, vize, otel, yemek, ulaşım, eSIM). Sıra ve metin uygulamayla aynı;
      `paketler.json`'dan otomatik
- [ ] `/full-umre`: ayrıntı + başvuru formu (ad, telefon, e-posta, kişi sayısı, tercih edilen ay, not, KVKK)
- [x] `/acente`: faydalar (canlı konum, telsiz, duyuru, esnaf ağı, raporlar), "teklif alın", demo formu (arayüz hazır; form uç noktası bekliyor)
- [x] `/esnaf`: QR indirim ve puan anlatımı, başvuru formu (arayüz hazır; form uç noktası bekliyor)
- [x] `/rehber`: 40 gezilecek yer, Harem kapıları, ulaşım, adım adım umre, dualar
      (`tool/rehber_aktar.mjs` ile uygulama verisinden; her mekana ayrı SEO sayfası)
- [x] `/hakkimizda` · [ ] `/yatirimci`
- [ ] EN ve AR çeviriler, RTL kontrolü
- [x] `/ozellikler`, `/rehber/basvuru` (rehber başvuru formu; dosya yükleme sunucu tarafı bekliyor), yasal sayfa şablonu yenilendi
- [ ] Form uç noktaları (umre-api): tur = acente, esnaf, rehber, destek; silme → deletion-request
- [ ] sitemap.xml, robots.txt, yapılandırılmış veri (Organization, FAQ)
- [ ] Çerezsiz analitik
- (SAHİP) Logo SVG, gerçek ekran görüntüleri, acente fiyatları gösterilsin mi / "teklif alın" mı
- (SAHİP) SMTP bilgileri (form e-postaları için)

### Faz 2 sunucu tarafı (umre-api deposunda, uygulama reposu `server/umre-api`)
- [ ] `POST /v1/web/lead`, `POST /v1/web/full-application`, `POST /v1/web/deletion-request`
- [ ] Honeypot, süre, IP hız sınırı, CORS, KVKK onayı denetimi
- [ ] Firestore kuralları: `leads`, `full_applications`, `deletion_requests` (istemci yazamaz) + testler
- [ ] Kontrol Merkezi'nde başvuru ve silme talepleri listesi (uygulama deposu)
- [ ] E-posta bildirimi (SMTP)

## Faz 3: Ödeme (PayTR)
- [ ] `POST /v1/paytr/token`, `POST /v1/paytr/callback` (hash doğrulama, idempotent)
- [ ] Full Umre: onaylı başvuruya ödeme bağlantısı → ödeme → `entitlements/{uid}`
- [ ] Web'den Umre/Aile satışı (Google ile giriş → aynı uid)
- [ ] `/yasal/mesafeli-satis`, `/yasal/iade`, ön bilgilendirme formu
- [ ] Fatura süreci (e-arşiv entegrasyonu veya elle)
- [ ] Canlıya geçince Platform Ayarları'nda demo ödemeyi kapat
- (SAHİP) PayTR mağaza no / anahtar / tuz (yalnız Plesk gizli klasörüne), test modu onayı

## Faz 4: Web uygulamaları
- [x] Aile Takibi izleyicisi: `https://www.ALAN/t/#<token>` (TR/EN/AR, Leaflet + OSM, `POST api/v1/track`; yalnız gerçek paylaşım tokenı). Ayrı alt alan (`aile.ALAN`) gerekmedi; sözleşme `/t/` yolunu istiyor. Kalan: gerçek API ile uçtan uca deneme (`umre-api` `/v1/track` bitince), alan adı gelince CSP'de `api.ALAN` zaten tanımlı
- [ ] Acente ve esnaf web panelleri — plan `docs/PANEL_PLAN.md` (sahip kararı 2026-12-12: yönetim paneliyle aynı altyapı, Flutter Web değil)
  - [x] A0 ortak kabuk (`site/src/panel-ortak/`) ve `/acente-paneli/` girişi, rol yönlendirmesi (2026-12-12)
  - [ ] A1 genel bakış, hacılar, katılım, içe aktarma (ön koşul: kural açığı 1, uygulama deposu)
  - [ ] A2 sefer, otel, oda dağılımı, takvim
  - [ ] A2b rehberler: hesap, sefer/hacı atama, takvim (şema: uygulama deposu `tool/REHBER_SEMA.md`)
  - [ ] A3 duyuru, merkez mesajı, SOS
  - [ ] A4 canlı harita, raporlar
  - [x] Yönetim paneli "Konum ve SOS": tüm acentelerin açık SOS uyarıları (gördüm/çözüldü), acente süzgeçli canlı harita, menü sayacı ve yeni SOS bildirimi (2026-12-13; kural değişikliği gerekmedi)
  - [x] Sayfa bazlı web bakım modu, panelden yazılan başlık/metin ve hazır cümleler (2026-12-13)
  - [ ] E1 esnaf paneli `/isletme/` (QR okutma uygulamada kalır)

## Faz 5
- [ ] Tam acente web paneli, white-label

## Sahibin vereceği kararlar (özet)
Alan adı · logo · şirket bilgileri · avukat · SMTP · PayTR bilgileri · acente fiyat gösterimi ·
mağaza linkleri · pilot acente ekran görüntüsü izinleri.

- [ ] Rehber mekân fotoğrafları: 31/40 hazır (Wikimedia Commons + Openverse/Flickr, lisanslar `site/src/data/mekan-foto.json`). Eksik 9: Ebû Kubeys (Wikimedia sınırı, `node ../tool/mekan_foto.mjs` ile tekrar dene), Kuba (uygun lisanslı foto yok), Taif/İbn Abbas (doğrulanmış foto yok), Ci'râne, Harameyn Müzesi, Mescid-i Biat, Mescid-i Cuma, Hudeybiye, Cuhfe.

## Gerçek veri temizliği (11 Aralık 2026)
- [x] Yönetim paneli demo katmanını ve giriş bağlantılarını kaldır; boş koleksiyonları açıkla.
- [x] Salt okunur gerçek acente aktarımını derlemeye bağla; boş listeyi sitede gizle (TR/EN/AR).
- [x] Kaynaksız ziyaretçi sayısı, örnek firma adı, destek süresi ve ödeme iddialarını temizle; aile takibindeki sahte kişi/konum kipini kaldır.
- [x] PHP kurulumu durduruldu: `API_HAZIR=false`; PHP uçlarında çalışma yapılmaz.
- [x] Panel ↔ site veri akışı: bakım modu anında (Firestore'dan), içerik/paket 10 dk'da bir otomatik yayın (2026-12-12)
- [x] Site içeriği düzenleyicisi: sayfa grupları, bölüm bölüm akordeon, okunur etiketler, yapışık kaydet çubuğu (2026-12-12)
