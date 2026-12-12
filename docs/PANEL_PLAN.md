# Acente ve esnaf web panelleri — plan

Durum: plan (2026-12-12). Kaynak: uygulama deposu keşfi (`C:\dev\umrerehberim`, salt okunur) ve sahip kararları.

## Sahip kararları (2026-12-12)
- **Altyapı:** yönetim paneliyle aynı (Astro sayfası + düz TypeScript + Firebase JS SDK, D tasarımı). Flutter Web planı
  bırakıldı. Adresler: acente `/acente-paneli/`, esnaf `/isletme/` (ikisi de `noindex`, site haritası dışı).
- **Sıra:** önce acente paneli, sonra esnaf.
- **Acente ilk sürümü:** hacılar ve oda dağılımı · sefer, otel, takvim · duyuru, merkez mesajı, SOS · canlı harita ve raporlar.
- **Esnaf:** QR okutma (satış/indirim işlemi) uygulamada kalır; web paneli yalnız görüntüleme ve vitrin düzenleme.
- **Rehber ayrı rol** (`rehber`, sahip kararı 2026-12-12): rehberin ekranları **mobil uygulamada**; web'de yalnız
  acente paneli var. Rehber yalnız kendisine atanmış seferleri, hacıları, takvimi görür. Acente, web panelinde
  rehberlerini, onların takvim/planlarını ve rehbere kayıtlı kişileri yönetir. Rol ve kurallar uygulama deposunda
  (uygulama oturumuna iletildi; hacı→rehber alanının adı oradan gelecek).
- **Esnaf kasaya bağlanabilir** (ileride; şimdilik kapsam dışı).
- Telsiz web'e gelmez (ses LiveKit, token Worker'ında CORS yok; masa başında gereği az).

## Neden mümkün
Kurallar rolü `users/{uid}.user_type`, acenteyi `agency_id`, dükkânı `shop_id` alanından okur; custom claim yok.
Aynı oturum web'deki Firebase JS SDK'dan da kurallardan geçer. Uygulamadaki acente/esnaf yazmalarının hemen hepsi
istemciden doğrudan Firestore/RTDB'ye yapılıyor; web paneli bunları aynı alanlarla yeniden yazar.

## Giriş
| Kim | Uygulamada | Web'de |
|---|---|---|
| Acente admini (`acente_admin`) | 7 haneli ID + şifre. AUTH_API açıksa PHP `/v1/auth/login` → custom token; ara modda `id<ID>@umrerehberim.app` e-posta/şifre | Ara modda doğrudan çalışır (yönetim paneliyle aynı `girisEpostasi`). AUTH_API modunda PHP'de `/v1/auth/login` için `panel_origins` CORS izni gerekir → **uygulama deposu işi** |
| Esnaf (`esnaf`) | Dükkân kodu + 6 haneli PIN → `esnaf_<kod>@umrerehberim.app` / `esnaf-<pin>` | Doğrudan çalışır, sunucu gerekmez |
Google/Apple oturumları panele giremez (kurallar personel yetkisi vermez); yönetim panelindeki kontrol aynen kullanılır.
Rol uyuşmazsa (ör. acente admini `/isletme/`'ye girerse) doğru panelin bağlantısı gösterilir.

## Giriş ekranı ve acenteye özel adres (2026-12-12)
- Tasarım (`panel-ortak/kabuk.ts` `girisEkrani`, `panel.css` `.gr-*`): solda zümrüt marka alanı — yönetimde büyük
  ana logo (`img/kasvia-logo.webp`, özgün renkleriyle beyaz kartta), acentede KASVİA × acente logosu iki büyük kartta;
  sağda giriş kartı (güvenli giriş etiketi, ikonlu alanlar, şifre göster, Caps Lock uyarısı), yardım kutusu
  (destek telefonu/WhatsApp/e-posta `platform_settings/app`'ten herkese açık okunur) ve alt bağlantılar.
- **Acenteye özel adres** `kasvia.app/<slug>/` (sahip kararı): yönetim > Acenteler formunda "Giriş adresi" + logo.
  Kayıt `agencies.giris_slug` + herkese açık `acente_girisleri/{slug}` = `agency_id, ad, logo_base64, aktif,
  updated_at, updated_by_uid` (kural: okuma herkese, yazma isGlobal; uygulama deposunda, 2026-12-12 yayında).
  Derlemede `tool/firestore_aktar.mjs` → `site/src/data/acente-girisleri.json` → `src/pages/[acente]/index.astro`
  (otomatik yayın imzası bu koleksiyonu da izler; yeni adres en geç 10–15 dk'da açılır). Site sayfalarıyla çakışan
  adresler `src/lib/acente-giris.ts` `AYRILMIS`. Özel sayfadan başka acentenin yetkilisi giremez (oturum kapatılır,
  genel girişe yönlendirilir). Plesk güvenlik başlıkları derlemede bu adreslere de yazılır (`__PANEL_YOLLARI__`).
- Genel `/acente-paneli/` girişinde son giren acentenin adı/logosu cihazda hatırlanır (`kasvia-acente-marka`).

## Ortak kabuk (A0)
`site/src/yonetim/` içindeki kabuk, `ui.ts`, `yonetim.css`, komut paleti ve Firebase başlatma `site/src/panel-ortak/`'a
taşınır; yönetim, acente ve esnaf panelleri bunu paylaşır (her biri kendi bölüm listesi ve veri katmanıyla).
Her panel ayrı giriş noktası (ayrı JS paketi) — acente paneli yönetimin kodunu yüklemez.
Demo kipi (`?demo`, yalnız DEV) her panelde olur. Kişisel veri URL'ye girmez (derin bağlantı yalnız belge kimliğiyle).

## Acente paneli
Kapsam her zaman `agency_id == benim acentem`; sorgular buna göre süzülür, kurallar `sameAgency()` ile korur.

### Teslim durumu (2026-12-12)
Acente panelinde yayında (kod `site/src/acente/`): Genel bakış (açık SOS en üstte: ara/konum/gördüm/çözüldü,
sayılar, bu hafta program, katılım talepleri, KASVİA ödemesi), Hacılar (liste, arama/süzgeç, ekle/düzenle: Mekke ve
Medine sefer/otel/oda + kişi bazlı rehber, sil; **Excel'den yükle** ve **Excel'e indir**), Oteller ve odalar (şehir
sekmesi, oda kartları dolu/kapasite, hacı yerleştir/çıkar, aralıkla oda ekleme), Seferler, Program (events),
Rehberler (hesap ekle/sil, sefere ata = trip_managers sabit kimlik, kişi bazlı hacı ata = rehber_uid, RTDB
guide_assignments eşitlenir), Katılım (kod üret/iptal, talep onay/ret), KASVİA ödemeleri.
- **Excel:** `acente/excel.ts`, read/write-excel-file (MIT, yalnız düğmede yüklenir). Başlık adına göre eşleşir
  (eş anlamlılar), tanınmayan sütunlar yok sayılır; eşleştirme Kullanıcı ID → T.C. → ad; önizleme (yeni/güncellenecek/
  değişiklik yok/işlenmeyecek + neden); boş hücre var olan bilgiyi silmez; isteğe bağlı eksik sefer/otel/oda oluşturur;
  yeni hesapların ID+şifresi bir kez Excel olarak indirilebilir.
- **KASVİA ücreti iki taraflı:** `acente_ucretleri.donem` = aylik | yillik | **kisi_basi**. Hesap tek yerde
  (`lib/acente-ucret.ts`): kişi başında tahakkuk = kayıtlı hacı (misafir) × ücret; kalan = tahakkuk − tahsilat.
  Yönetim (Acenteler > acente > muhasebe) ve acente paneli aynı işlevi kullanır. **Kural bekliyor** (uygulama
  oturumundan istendi): kisi_basi yazımı, acente adminine kendi `acente_ucretleri` ve `muhasebe_hareketleri`
  (acente_borcu/acente_tahsilati) okuma, `muhasebe_hareketleri` silme. Kural gelene kadar acente panelinde "yakında" uyarısı.
- Bilinen eksik: Genel muhasebe "Acente alacakları" toplamı kişi başı acenteleri henüz hesaba katmaz.

### A1 — Genel bakış + hacılar (ilk teslim)
- **Genel bakış:** açık SOS uyarıları (en üstte, kırmızı), bekleyen katılım talepleri, aktif sefer, bugünün programı,
  sayılar (hacı, odası atanmamış, sefersiz).
- **Hacılar** (`users`, `agency_id` = acente, `user_type` = `misafir`): liste, arama (ad, telefon, ID), sefer/otel/oda
  süzgeci, ayrıntı paneli (başvurular ekranındaki gibi sağda). Ekle/düzenle: `user_name, user_tel, cinsiyet,
  dogum_tarihi, user_tc, mekke_/medine_seferi_id, _otel_id, _oda_id`. Hesap açma uygulamadaki ara mod ile aynı
  (ikincil FirebaseApp ile `id<ID>@…` hesabı + `login_ids` + RTDB `roles/{uid}`); açılınca ID ve PIN bir kez gösterilir,
  yazdırılabilir giriş kartı.
- **Katılım:** `agency_codes` üret (en çok 7 gün, tek kullanımlık), `agency_link_requests` onay/ret.
- **Toplu içe aktarma (CSV/Excel):** önizleme → hatalı satırları göster → onaylanınca sırayla hesap aç. Firebase'in
  istemci hesap açma sınırı nedeniyle yavaş ve kesintiye dayanıklı (kaldığı yerden sürer); büyük listelerde AUTH_API
  (PHP `/v1/admin/accounts`) yolu tercih edilir.

### A2 — Sefer, otel, oda, takvim
- `trips` (ad, yer, not, başlangıç/bitiş), `trip_managers` ile rehber atama.
- `hotels` (ad, şehir, adres, telefon, kapasite, konum) ve `rooms` (numara, kapasite, cinsiyet, not).
- **Oda dağılımı ekranı:** odalar kart, hacılar sürükle-bırak (klavyeyle de: seç → oda seç); kapasite ve cinsiyet
  uyarısı; Mekke ve Medine ayrı sekme.
- **Takvim** (`events`): gün gün program, sefer bazında; uygulamadaki hacılar hemen görür.

### A2b — Rehberler (rehber rolü uygulamada gelince)
Şema tek kaynak: uygulama deposu `tool/REHBER_SEMA.md` (uygulama oturumu, 2026-12-12). Özet:
`users.user_type = 'rehber'` + `agency_id`; RTDB `roles/{uid} = {role:'rehber', agencyId}`. Atama iki yolla, ikisi
birlikte geçerli: sefer bazlı `trip_managers/{tripId}_{rehberUid}` (`id, trip_id, user_id, agency_id, created_at`;
belge kimliği bu biçimde sabit) ve kişi bazlı `users/{hacıUid}.rehber_uid`. Her atamada RTDB
`guide_assignments/{rehberUid}/{hacıUid} = true` da yazılır (rehberin konum okuma yetkisi buradan).
Sahip sırası: önce rehber rolü, güvenlik maddeleri en son.
- Rehber listesi, rehber hesabı açma (ID + şifre, giriş kartı), devre dışı bırakma.
- Sefere atama (`trip_managers`), rehbere hacı atama (alan adı uygulama oturumundan), rehber başına hacı sayısı.
- Rehberin takvimi/planı: atandığı seferlerin `events` kayıtları rehber süzgeciyle; çakışma uyarısı.

### A3 — Duyuru, mesaj, SOS
- **Duyuru** (`notifications`: başlık, mesaj, acente, sefer): hacıların telefonu koleksiyonu dinleyip bildirim gösterir
  (sunucu push yok; uygulama kapalıysa açılınca görür — panelde bu açıkça yazılır).
- **Merkez mesajları** (`agency_messages`, `from_side`): gelen kutusu, okundu işaretleri, yanıt.
- **SOS** (`sos_alerts`): canlı dinleme (onSnapshot), sesli/ekran uyarısı, "gördüm" (`acked_*`), "çözüldü"
  (`resolved_*`, `resolution`), haritada konum, hacıyı ara bağlantısı.

### A4 — Canlı harita ve raporlar
- **Harita:** RTDB `locations/{agencyId}/{uid}` (Leaflet + OSM, `/t/` sayfasındaki gibi); sefere/otele göre süz,
  eski konumu soluk göster, hacıya tıklayınca ayrıntı. CSP'ye RTDB adresi zaten tanımlı (`wss://*.firebaseio.com`).
- **Raporlar (yazdırılabilir):** oda listesi (otel → oda → kişiler), sefer listesi, iletişim listesi, programın
  çıktısı; CSV dışa aktarma. Ayrı rapor koleksiyonu yok, istemcide hesaplanır.

### Kapsam dışı (acente)
Telsiz; acente ücretleri/muhasebe (kurallar acenteye kapalı, öyle kalır); `agencies` belgesini düzenleme (acente
okur, yazamaz — profil değişikliği "merkeze mesaj" ile istenir).

## Esnaf paneli (E1)
- **Özet:** bugün/hafta/ay ciro, indirim, işlem sayısı, ödeme türü dağılımı (`shop_transactions`, kendi dükkânı).
- **İşlem geçmişi:** tarih süzgeci, ayrıntı, CSV dışa aktarma. 24 saat içinde iptal **uygulamada** kalır.
- **Vitrin:** yalnız kuralların izin verdiği alanlar: `description, working_hours, phone, whatsapp, logo_base64`
  (logo tarayıcıda küçültülür). Sitedeki/uygulamadaki görünüşün önizlemesi.
- **Yorumlar:** `shop_reviews` (salt okunur).
- **Hak ediş:** şu an `settlements` esnafa kapalı → kural değişikliği istenecek (aşağıda). Gelene kadar özetteki
  komisyon tahmini "tahmini" etiketiyle gösterilir.

## Önce kapanması gereken açıklar (uygulama deposu işi, `firestore.rules` + `tool/rules-test`)
Panel bu yazmaları web'e taşımadan önce uygulama oturumuna bildirilecek:
1. Acente admini, kendisine katılmış bireysel (Google/Apple) kullanıcının belgesini düzenleyebiliyor ve PHP
   `reset-secret` ile yeni ID+PIN üretip hesabı ele geçirebiliyor → acente yalnız kendi açtığı hesaplarda yetkili olmalı. **A1 için şart.**
2. RTDB `roles/{uid}` acenteden ayrılınca temizlenmiyor → eski acente konumu görmeye devam edebilir. **A4 için şart.**
3. `trips`, `hotels`, `rooms`, `events`, `notifications` için alan/boyut doğrulaması yok (genel kural). **A2/A3 öncesi.**
4. Esnaf `amount_net`'i serbest seçebiliyor, `points_available` istemciden şişirilebiliyor (QR akışı; web'e gelmiyor
   ama düzeltilmeli).
5. Yeni izinler: esnafın kendi `settlements/{shopId}_*` belgelerini okuması (E1); AUTH_API modunda PHP
   `/v1/auth/login` için panel kökenine CORS.

## Teslim sırası ve kabul
| Adım | İçerik | Ön koşul | Kabul |
|---|---|---|---|
| A0 | Ortak kabuk, `/acente-paneli/` girişi, rol yönlendirmesi | — | Yönetim paneli aynen çalışır; acente admini girer, boş genel bakış |
| A1 | Genel bakış, hacılar, katılım, içe aktarma | Açık 1 | Hacı ekle → uygulamada o ID/PIN ile giriş; başka acentenin verisi görünmez (kural testi) |
| A2 | Sefer/otel/oda/takvim, oda dağılımı | Açık 3 | Panelde atanan oda/program uygulamada görünür |
| A2b | Rehberler: hesap, sefer/hacı atama, takvim | Rehber rolü (uygulama) | Panelde atanan hacılar rehberin uygulamasında görünür, başkaları görünmez |
| A3 | Duyuru, mesaj, SOS | Açık 3 | Uygulamadan SOS → panelde 5 sn içinde uyarı; çözüldü uygulamaya yansır |
| A4 | Canlı harita, raporlar | Açık 2 | Telefon konumu haritada; oda listesi A4 kâğıda düzgün basılır |
| E1 | Esnaf paneli | Açık 5 (hak ediş için) | Uygulamada yapılan işlem panel özetinde ve CSV'de |

Her adım: demo verisiyle ekran denetimi (masaüstü, 1100px, mobil, RTL değil — paneller yalnız Türkçe), Edge ile
etkileşim denemesi, `tsc`, derleme, commit + `web` dalına gönderim.

## Açık sorular (sahip)
- Acente paneli yalnız Türkçe mi, Arapça/İngilizce de gerekecek mi? (Plan: yalnız Türkçe.)
- White-label (acentenin kendi logosu/alan adı) Faz 5'te kalıyor.
