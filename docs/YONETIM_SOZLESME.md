# Yönetim paneli: veri ve uç nokta sözleşmesi

Panel, site, PHP servisi (`umre-api`) ve Firestore kuralları bu belgeye uyar. Değişiklik önce burada yapılır.

## Kararlar (sahip, 2026-12-11)
- Ayrı web paneli, bu depoda: `site/src/pages/yonetim/` → `https://www.ALAN/yonetim/` (noindex).
  İleride `yonetim.ALAN` alt alanına taşınabilir; kod aynı.
- Erişim **rollere göre** (mevcut `users/{uid}.user_type`): `super_admin`, `yonetici`, `destek`, `muhasebe`.
- **Paketler Firestore'a taşınır** (`paketler/{id}`); site derlemede okur, uygulama da okuyacak (uygulama oturumu).
  Mağaza (Play/App Store) fiyatı mağaza konsolundan değişir; panel değiştiremez, uyarır.
- **Site içeriği:** panel Firestore'a (`site_icerik/{sayfa}`) yazar; site **derlemede** okur. Derleme
  10 dakikada bir, yalnız panel verisi değiştiyse kendiliğinden yapılır (`main` dalı `site-zamanli.yml`).
- **Yazma yolu:** giriş yapmış yetkili personel Firestore'a **doğrudan** yazar, kurallar korur (uygulamadaki
  Kontrol Merkezi gibi). Herkese açık site formları yine yalnız `umre-api` üzerinden yazar.
  E-posta gönderimi ve "siteyi yeniden derle" PHP servisinde (gizli bilgi gerektirir).

## Giriş
- Şimdi (PHP yokken): Firebase Auth e-posta/şifre, e-posta `id<KullanıcıID>@umrerehberim.app`
  (kök: `10000000146@umrerehberim.app`), uygulamadaki `loginIdToAuthEmail` ile aynı.
- PHP kurulunca: `POST api.ALAN/v1/auth/login` → custom token → `signInWithCustomToken`
  (panel kökeni CORS listesinde olmalı).
- Rol: `users/{uid}.user_type`. Sosyal (Google/Apple) oturum panele giremez. Kök, kuraldaki `isRoot()`.

## Rol → yetki
| Bölüm | super_admin | yonetici | destek | muhasebe |
|---|---|---|---|---|
| Başvurular (`leads`), notlar, e-posta | ✔ | ✔ | ✔ | – |
| Hesap silme talepleri (`deletion_requests`) | ✔ | ✔ | ✔ | – |
| Site içeriği (`site_icerik`), yayın isteği | ✔ | ✔ | – | – |
| Paketler (`paketler`) | ✔ | – | – | – |
| Bakım modu, destek iletişim (`platform_settings/app`) | ✔ | – | – | – |
| Gelir/ödemeler (`purchases`, `entitlements`), hak edişler (`settlements`) | ✔ | – | – | ✔ (okuma) |
| Başvuru silme, e-posta kaydı silme | ✔ | – | – | – |
| Konum ve SOS: tüm acentelerin açık `sos_alerts` (gördüm/çözüldü), RTDB `locations/{acente}` okuma | ✔ | ✔ | – | – |

## Koleksiyonlar

### `leads/{autoId}` (site başvuruları) — YALNIZ sunucu oluşturur
```
tur:        'acente' | 'esnaf' | 'rehber' | 'destek' | 'full_umre' | 'silme'
durum:      'yeni' | 'inceleniyor' | 'iletisimde' | 'olumlu' | 'olumsuz' | 'kapandi'
ad:         string ≤ 120      (adSoyad | yetkili)
eposta:     string ≤ 254
telefon:    string ≤ 40
firma:      string ≤ 160      (kurum | isletmeAdi; yoksa '')
sehir:      string ≤ 80
mesaj:      string ≤ 4000     (not | mesaj | aciklama | deneyim)
alanlar:    map<string,string>  formun izinli tüm alanları (her biri ≤ 4000), ör. yillikHaci, konu, bolge, diller
dil:        'tr' | 'en' | 'ar'
belge:      { ad, boyut, tur, anahtar } | yok   (rehber başvurusu dosyası; sunucunun gizli klasöründe)
okundu:     bool (false)
atanan_uid, atanan_ad: string ('' )
son_islem:  string ≤ 200 ('')      listede gösterilen son olay özeti
created_at, updated_at: timestamp
```
Kurallar: okuma `isHq()` (süper, yönetici, destek). Oluşturma **yok** (servis hesabı yazar).
Güncelleme `isHq()`; yalnız `durum, okundu, atanan_uid, atanan_ad, son_islem, updated_at` değişir,
`updated_at == request.time`, `durum` listede. Silme `isSuper()`.

#### `leads/{id}/olaylar/{autoId}` (zaman çizelgesi)
```
tip: 'not' | 'durum' | 'eposta' | 'sistem'
metin: string 1..4000
yazan_uid: string, yazan_ad: string ≤ 120
zaman: timestamp
```
Okuma `isHq()`. Oluşturma `isHq()`, `yazan_uid == auth.uid`, `zaman == request.time`, `tip in ['not','durum','eposta']`
(`sistem` yalnız sunucu). Güncelleme yok. Silme `isSuper()`.

### `email_outbox/{autoId}` (giden e-posta kuyruğu)
```
kime: string (e-posta), kime_ad: string ≤ 120
konu: string 1..200, govde: string 1..20000 (düz metin)
lead_id: string ('' olabilir)
durum: 'bekliyor' | 'gonderiliyor' | 'gonderildi' | 'hata'
hata: string ('')
olusturan_uid, olusturan_ad
created_at: timestamp, gonderildi_at: timestamp | yok
```
Panel `durum: 'bekliyor'` ile oluşturur (`isHq()`, `olusturan_uid == auth.uid`, `created_at == request.time`,
alan listesi sabit). Okuma `isHq()`. Güncelleme yok (sunucu). Silme `isSuper()`.
Sunucu (`bin/mail_gonder.php`, Plesk zamanlanmış görev, dakikada bir) gönderir, `durum`'u günceller ve
`lead_id` varsa `olaylar`'a `tip: 'sistem'` kaydı düşer. PHP yokken panel ayrıca "e-posta uygulamasında aç"
(`mailto:`) sunar.

### `site_icerik/{sayfa}` (site metni üzerine yazmaları) — herkese açık okuma
`sayfa`: `genel` (tr/en/ar.json, iç içe map, aynı şekil) ya da `src/i18n/sayfa/<ad>.ts` dosya adı:
`acente, destek, esnaf, hakkimizda, hesap-silme, ozellikler, paketler, rehber, rehberBasvuru, takip, yasal`.
```
tr: map, en: map, ar: map      yalnız deponun varsayılanından FARKLI olan metinler (string)
updated_at: timestamp, updated_by_uid, updated_by_ad
```
Okuma herkes (`allow read: if true`; derleme REST ile okur). Yazma `isGlobal()`, anahtarlar
`hasOnly(['tr','en','ar','updated_at','updated_by_uid','updated_by_ad'])`, `updated_at == request.time`.
`site_icerik/_yayin`: `{ istendi_at, istendi_by_ad, not }` (yayın isteği kaydı; aynı kural).

Derleme: `tool/firestore_aktar.mjs` (prebuild) → `site/src/data/uzak.json`. Site, depo varsayılanının üstüne
uygular. Çekilemezse son başarılı `uzak.json` kullanılır (depoda tutulur).

### `paketler/{id}` — herkese açık okuma
`id`: `ucretsiz | umre | aile | full`
```
sira: int, aktif: bool
ad: {tr,en,ar}, rozet: {tr,en,ar}, sure_metni: {tr,en,ar}
fiyat: number (ondalıklı; ucretsiz 0), para: 'TRY' | 'USD'
sure_gun: int, kisi: int
maddeler: list<{tr,en,ar}>  (1..12)
magaza_urun: { android: string, ios: string }   bilgi amaçlı (ör. umre_paketi_30g)
updated_at: timestamp, updated_by_uid, updated_by_ad
```
Okuma herkes. Yazma `isSuper()`. Belge yoksa site ve uygulama `paketler.json` varsayılanını kullanır.

### `platform_settings/app` (var olan; uygulama okur) — eklenen alanlar
`web_bakim: bool` (tüm site), `web_bakim_sayfalar: string[]` (yalnız bu sayfalar; anahtarlar `site/src/lib/bakim.ts`),
`web_bakim_baslik: {tr,en,ar}`, `web_bakim_mesaj: {tr,en,ar}` (boşsa varsayılan metin), `web_bakim_updated_at`. Var olan destek alanları:
`support_phone_1/2, support_whatsapp, support_email_1/2`. Yazma `isSuper()` (var olan kural); panel
yalnız bu alanları `merge` ile yazar, uygulamanın alanlarına dokunmaz.
Site bakım modu: derlemede `tool/firestore_aktar.mjs` bu iki alanı okuyup `site/public/bakim.json`'a yazar
(belge yoksa kapalı). Site ise bayrağı tarayıcıda doğrudan Firestore'dan okur (en geç 2 dk; sahip kararı 2026-12-12),
`bakim.json` yalnız yedektir. Yeniden derleme gerekmez.

### Gezilecek yerler (Site > Gezilecek yerler) — sahip isteği 2026-12-14
Temel veri uygulamadan (data/rehber.json); panel üzerine yazar. Birleşim: `site/src/lib/rehber-panel.ts`.
Derlemede `tool/firestore_aktar.mjs` → `site/src/data/rehber-panel.json` + `site/public/img/rehber/panel/*.webp`
(otomatik yayın imzasında `rehber_mekanlar` var; değişiklik en geç ~10 dk'da siteye çıkar).
- `rehber_mekanlar/{mekanId}`: `veri` (mekân alanları; yoksa uygulamadaki metin), `durum: aktif|gizli`, `yeni` (panelde
  eklenen yer), `sira` (1 tabanlı konum | null), `gorsel_id`, `gorsel_kaldir` (uygulama fotoğrafını gösterme),
  `gorsel_yazar`, `updated_at/by_uid/by_ad`. Herkes okur; yazma/silme `isGlobal()`. Belge silinince yer uygulamadaki haline döner.
- `rehber_gorseller/{gorselId}`: `mekan_id, veri` (base64 WebP ≤ 900 000 karakter; Spark'ta Storage yok), `en, boy`, imza.
  Herkes okur; yalnız oluşturulur/silinir (`isGlobal()`), güncellenmez.
- `rehber_notlari/{mekanId}`: personel notu `not` (≤ 4000). Yalnız `isGlobal()`.
- Mobil uygulama bu kayıtları henüz okumuyor (uygulamada yerler Dart verisinden gelir).

### `platform_settings/app` — mağaza bağlantıları (2026-12-14)
`store_url_android` (https://play.google.com/…), `store_url_ios` (https://apps.apple.com/…). Yönetim > Destek ve bakım.
Derlemede `site/src/data/magaza.json` → `config.ts MAGAZA` (boşsa `data/ayarlar.json`, o da boşsa "Yakında").

### Yapay zekâ ile yer ekle (Gezilecek yerler) — sahip isteği 2026-12-14
- Panel `rehber_ai_istekleri/{id}` açar: `{ad, ipucu, durum:'bekliyor', hata:'', isteyen_uid, isteyen_ad, created_at}`
  (yalnız `isGlobal`; panel güncelleyemez, okur ve siler).
- İşleyen: GitHub Actions `rehber-ai.yml` (web dalı), main dalındaki `site-zamanli.yml` 10 dakikada bir çağırır.
  Program `tool/rehber_ai/isle.mjs` (servis hesabıyla, kurallardan muaf):
  1. `bekliyor` → `isleniyor` (işlem içinde sahiplenir; 45 dk takılan `hata` olur), bir çalıştırmada en çok 3 istek.
  2. Claude (`claude-opus-5-5`) web araması + sayfa okuma ile araştırır, sonra yapılandırılmış çıktıyla mekân biçimine çevirir.
  3. Doğrulama: koordinat Hicaz kutusunda, kimlik `MEKAN_ID`, kimlik çakışırsa `_2`…; yalnız https kaynak.
  4. Yazar: `rehber_mekanlar/{id}` (`durum:'gizli'`, `yeni:true`, `updated_by_uid:'yapay_zeka'`), `rehber_notlari/{id}`
     (kontrol edilecekler + kullanılan adresler), varsa Wikimedia Commons özgür lisanslı görsel → `rehber_gorseller`.
  5. İstek: `durum:'tamam'`, `mekan_id`, `gorsel` (bool) ya da `durum:'hata'`, `hata`.
- Gizli anahtarlar yalnız GitHub Secrets'ta: `ANTHROPIC_API_KEY`, `FIREBASE_SERVICE_ACCOUNT`. Yoksa iş atlanır.
- Taslak sitede görünmez; personel kontrol edip "Göster" ile yayınlar.

### Destek talepleri
Site formu → PHP `/v1/web/lead` (tur `destek`) → `leads` + `config.php bildirim_eposta` adresine e-posta.
Yönetim > İletişim > "Destek talepleri" yalnız `tur == 'destek'` kayıtlarını gösterir (Başvurular ekranı, sabit tür).

### `ilk_sifreler/{uid}` (hesap açılırken üretilen ilk şifre) — sahip kararı 2026-12-14
Personel giriş bilgisini sonradan WhatsApp/SMS/e-postayla gönderebilsin ve hacı listesi Excel'inde "İlk Şifre"
sütunu dolsun diye. Alanlar: `agency_id, user_type, login_id, sifre, created_at`. Belge kimliği = `users` uid.
- Okuma/yazma/silme: `isGlobal()` her belge; acente admini yalnız `agency_id == agency()` **ve**
  `user_type in ['misafir','rehber']` (başka yetkilinin şifresini görmez). Başka hiç kimse (hacı, rehber dahil) okuyamaz.
- Yazan: yönetim `kisiEkle` / şifre sıfırlama, acente paneli `hesapAc`. Silen: kişi silme / giriş yenileme.
- Kural yoksa yazma sessizce atlanır (hesap yine açılır); okuma "izin yok" uyarısı verir.
- Gönderme sunucusuz: `wa.me`, `sms:`, `mailto:` bağlantıları personelin cihazında açılır (`site/src/panel-ortak/gonder.ts`).

### Okunan (var olan) koleksiyonlar
- `purchases/{id}`: `uid, platform, product, store_id, paket, paid_until, created_at` — tutar yok; gelir,
  paketin liste fiyatıyla **tahmin** edilir (mağaza komisyonu hariç değil). Okuma: süper + **muhasebe (eklenir)**.
- `entitlements/{uid}`: Full Umre onay bekleyenler (`status: 'pending_approval'`). Okuma süper + **muhasebe (eklenir)**.
- `settlements/{shopId}_{YYYY-MM}`: esnaf hak edişleri (verilen ücretler). Süper + muhasebe.
- `deletion_requests/{uid}`: hesap silme talepleri (uygulamadan). Global + destek.

## PHP uç noktaları (umre-api, uygulama deposu `server/umre-api`)
CORS: `config.php`'de `web_origins` (site; ör. `https://www.ALAN`, `https://ALAN`, GitHub Pages kökeni) ve
`panel_origins` (panelin kökeni). Listede olmayan `Origin` → `403 forbidden_origin` (mevcut davranış).

| Metot | Yol | Kimlik | Gövde | Ne yapar |
|---|---|---|---|---|
| POST | `/v1/web/lead` | yok (web_origins) | `multipart/form-data` | Form → `leads` + `olaylar(sistem)`; bildirim e-postası kuyruğa |
| POST | `/v1/web/deletion-request` | yok (web_origins) | `multipart/form-data` | `tur=silme` ile aynı işleyici |
| POST | `/v1/admin/site/publish` | Bearer, `super_admin|yonetici` | `{not?}` | GitHub `repository_dispatch` (`icerik-guncellendi`) |
| GET | `/v1/admin/lead-file?id=` | Bearer, hq | – | Rehber başvurusu dosyasını indirir |

`/v1/web/lead` form alanları (site `src/lib/form.ts`): ortak `tur, dil, sure (ms), hp (bal tuzağı), kvkk ('on')`.
- `acente`: adSoyad*, kurum*, telefon*, eposta*, yillikHaci, not
- `esnaf`: isletmeAdi*, isletmeTuru*, sehir*, yetkili*, eposta*, telefon*
- `rehber`: adSoyad*, telefon*, eposta*, bolge*, diller, deneyim, belge (dosya: pdf/jpg/png ≤ 10 MB)
- `destek`: adSoyad*, eposta*, konu, telefon, mesaj*
- `silme`: eposta*, adSoyad, aciklama
- `full_umre`: adSoyad*, telefon*, eposta*, kisi, ay, not (sayfa formu sonra)

Koruma: `hp` doluysa ya da `sure < 3000` → `200 {ok:true}` ama kayıt yok; `kvkk` yoksa `400`; IP başına
10 dk'da 5 başvuru (`429`); alan uzunlukları; e-posta biçimi; bilinmeyen alan atılır. IP ham saklanmaz.

Config (gizli klasör `config.php`, depoya girmez): `web_origins`, `panel_origins`, `smtp` (`host, port, secure
(tls|ssl), user, pass, from, from_name`), `bildirim_eposta` (yeni başvuru bildirimi; boş = yok),
`github_dispatch` (`token, repo`; ince taneli PAT, yalnız Actions/contents: dispatch), `uploads_dir`.

## Panel bölümleri
Genel bakış · Başvurular (tür sekmeleri, durum, notlar, e-posta) · Hesap silme · Paketler · Gelir ve ödemeler ·
Site içeriği · Destek ve iletişim · Bakım modu · E-posta kuyruğu · Yayın. Yalnız canlı Firebase personel girişiyle çalışır; demo kipi kaldırıldı.
