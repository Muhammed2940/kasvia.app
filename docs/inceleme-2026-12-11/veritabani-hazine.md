# Hazine: Yönetim paneli veri katmanı incelemesi

Bu turda hiçbir dosyayı değiştirmedim ve Firebase'e bağlanmadım. Rapor yalnız şu dosyaya yazıldı: `C:\Users\Muhammed Yağız\.claude\plans\sen-hazine-sin-ekibin-veritaba-staged-sunbeam-of-b0c7cee0-4087-49d6-bc3a-dba80ae5b4a7.md`

**En önemli iki sorun:** Panel her açılışta 1000'e kadar başvuru okuyor, Gelir ekranı tek açılışta yaklaşık 5000 okuma yapıyor. Spark'ın günlük 50.000 okuma kotası mobil uygulamayla ortak, yani kota biterse uygulama da durur.

**Bugün kurallar ve indeksler:** Panelin bugünkü tüm sorguları `firestore.rules` ile uyumlu ve hepsi tek alanlı. Şu an eksik bileşik indeks yok; aşağıdaki indeksler önerilen yeni sorgular için. Ek bir maliyet de var: personelin her isteğinde kural `users/{uid}` belgesini okuyor, bu da istek başına +1 okuma demek.

## Bulgular


**K1. Başvuru dinleyicisi kotayı tüketiyor ve eski açık başvuruları gizliyor** (`firebase.ts:150-153`, `baglam.ts:38-45`, `firebase.ts:99`)
- **Sorun:** Her açılışta ve her sayfa yenilemede 1000 belge okunuyor; önbellek yalnız bellekte tutuluyor. 1000'den eski açık başvurular listeden, sayaçlardan ve "Açık" süzgecinden sessizce düşüyor.
- **Neden önemli:** 4 personel günde 10'ar kez açarsa yaklaşık 40.000 okuma eder; kota biterse uygulama da durur.
- **Öneri:** Canlı dinleyici yalnız açık durumları okusun (`yeni, inceleniyor, iletisimde, olumlu`), en yeniden eskiye, en çok 300. Kapalı başvurular "Arşiv" düğmesiyle 50'şer sayfa yüklensin. Sayaçlar `count()` ile alınsın (O9). Gereken indeks O11'de.

**K2. Gelir ve Genel bakış tüm koleksiyonları tarıyor** (`firebase.ts:375-411`, `bolumler.ts:113`, `bolumler.ts:350`)
- **Sorun:** Gelir açılışı en çok 2000 satın alma + 2000 hak + 1000 hak ediş okuyor. Genel bakış her girişte bu ayın tüm satışlarını okuyor. Sınır aşılınca toplamlar eksik kalıyor; ekranda yalnız uyarı çıkıyor.
- **Öneri:**
  - Sayılar `getCountFromServer` / `getAggregateFromServer` ile alınsın (1000 kayıt başına 1 okuma):
    - bu ayın satışı;
    - aylık grafik: 12 ay × paket;
    - aktif hak (`status`, `paid_until`);
    - ödenecek hak ediş: `sum('net')`.
  - Tablolar 100 satırla başlasın, devamı "Daha fazla" ile gelsin; hak edişler son 24 dönem.
  - Uzun vadede PHP, `istatistik/{YYYY-MM}` sayaç belgesi tutabilir.


**Y1. Devre dışı bırakılan personel kurallara göre hâlâ yetkili** (`firestore.rules:38-40`, `firebase.ts:126`)
- **Sorun:** `disabled` alanına yalnız panel (istemci tarafı) bakıyor; kurallar bakmıyor.
- **Neden önemli:** Auth hesabı ayrıca kapatılmadıysa, ayrılan personel başvuruları (kişisel veri) doğrudan okuyabilir ve e-posta kuyruğa yazabilir.
- **Öneri:** Aşağıdaki kural. Uygulamayı da etkilediği için uygulama oturumuna bildirilmeli.
```
function role() {
  return isRoot() ? 'super_admin'
       : (isSocial() ? 'misafir'
       : (me().get('disabled', false) == true ? '' : me().get('user_type', '')));
}
```

**Y2. Başvuru silme KVKK açısından eksik** (`firebase.ts:176-178`)
- **Sorun:** Yalnız ana belge siliniyor. Notlar (`olaylar`), e-posta kuyruğundaki alıcı ve gövde, sunucudaki rehber belgesi kalıyor.
- **Öneri:** PHP ucu `DELETE /v1/admin/lead?id=` her şeyi silsin ve denetim kaydı (`audit_logs`) yazsın. PHP gelene kadar panel bunları tek toplu yazmayla silsin. Yeni kural gerekmiyor.

**Y3. Panel denetim kaydı yazmıyor** (`firebase.ts:283-300, 309-316, 367-372`)
- **Sorun:** Fiyat, site metni, bakım modu, başvuru silme ve toplu e-posta için "kim, ne zaman, ne" kaydı yok. Kayıtlar `setDoc` ile yazıldığı için önceki hâl de kayboluyor. Oysa `audit_logs` koleksiyonu, kuralı ve indeksi hazır; panel yalnızca kullanmıyor.
- **Öneri:** Her yazmayla aynı toplu yazmaya bir denetim kaydı eklensin:
  - Alanlar: `actor_uid/name/role`, `action`, `target_type/id/name`, `details{onceki, sonraki, degisen_anahtarlar}`, `kaynak:'web_panel'`, `created_at`.
  - `details` içine kişisel veri konmaz.
  - Paket fiyatında kayıt kuralla zorunlu olsun (D1).

**Y4. Başvuru güncelleme kuralı gevşek** (`firestore.rules:1169-1176`)
- **Sorun:** Destek rolü başvuruyu herhangi birine atayabiliyor. Kimin güncellediği belgede tutulmuyor. Durum, zaman çizelgesine kayıt düşmeden değiştirilebiliyor.
- **Öneri:** Aşağıdaki kural. Panel de `updated_by_uid` ve `son_olay_id` alanlarını, durum olayına `durum_once/durum_sonra` alanlarını eklemeli.
```
match /leads/{id} {
  function olayYolu(oid) { return /databases/$(database)/documents/leads/$(id)/olaylar/$(oid); }
  allow read: if isHq();
  allow create: if false;
  allow update: if isHq()
      && changed().hasOnly(['durum', 'okundu', 'atanan_uid', 'atanan_ad', 'son_islem', 'updated_at',
                            'updated_by_uid', 'durum_at', 'ilk_islem_at', 'kapandi_at', 'son_olay_id'])
      && request.resource.data.durum in ['yeni', 'inceleniyor', 'iletisimde', 'olumlu', 'olumsuz', 'kapandi']
      && (!('okundu' in request.resource.data) || request.resource.data.okundu is bool)
      && ynStrIf(request.resource.data, 'atanan_uid', 128)
      && ynStrIf(request.resource.data, 'atanan_ad', 120)
      && ynStrIf(request.resource.data, 'son_islem', 200)
      && request.resource.data.updated_at == request.time
      && request.resource.data.updated_by_uid == request.auth.uid
      && (!('atanan_uid' in changed()) || isGlobal()
          || request.resource.data.atanan_uid == request.auth.uid
          || (request.resource.data.atanan_uid == '' && resource.data.atanan_uid == request.auth.uid))
      && (!('durum' in changed()) || (
             request.resource.data.durum_at == request.time
          && request.resource.data.son_olay_id is string
          && request.resource.data.son_olay_id.matches('^[A-Za-z0-9]{1,40}$')
          && !exists(olayYolu(request.resource.data.son_olay_id))
          && getAfter(olayYolu(request.resource.data.son_olay_id)).data.tip == 'durum'
          && getAfter(olayYolu(request.resource.data.son_olay_id)).data.durum_sonra == request.resource.data.durum))
      && (!('kapandi_at' in changed()) || request.resource.data.kapandi_at == request.time)
      && (!('ilk_islem_at' in changed())
          || (!('ilk_islem_at' in resource.data) && request.resource.data.ilk_islem_at == request.time));
  allow delete: if isSuper();

  match /olaylar/{oid} {
    allow read: if isHq();
    allow create: if isHq()
        && request.resource.data.keys().hasOnly(['tip', 'metin', 'yazan_uid', 'yazan_ad', 'zaman', 'durum_once', 'durum_sonra'])
        && request.resource.data.keys().hasAll(['tip', 'metin', 'yazan_uid', 'yazan_ad', 'zaman'])
        && request.resource.data.tip in ['not', 'durum', 'eposta']
        && ynStr(request.resource.data, 'metin', 4000) && request.resource.data.metin.size() >= 1
        && request.resource.data.yazan_uid == request.auth.uid
        && ynStr(request.resource.data, 'yazan_ad', 120)
        && request.resource.data.zaman == request.time
        && (request.resource.data.tip != 'durum' || (
               request.resource.data.durum_once == get(/databases/$(database)/documents/leads/$(id)).data.durum
            && request.resource.data.durum_sonra == getAfter(/databases/$(database)/documents/leads/$(id)).data.durum));
    allow update: if false;
    allow delete: if isSuper();
  }
}
```

**Y5. Site içeriği ve paketler herkese listelenebiliyor** (`firestore.rules:1219, 1237`, `firestore_aktar.mjs:31-43, 67`)
- **Sorun:** Yayın notu (`_yayin.not`) ve her belgedeki `updated_by_uid/ad` (personel adı ve kimliği) internete açık. Ayrıca kimliksiz biri listeyi döngüyle çekerek ortak kotayı harcayabilir.
- **Öneri:**
  - Tek belge okuma (`get`) herkese açık kalsın, liste (`list`) yalnız genel yöneticiye açılsın.
  - Derleme betiği bilinen belge kimliklerini tek istekte okusun (REST `:batchGet`).
  - Yayın kaydı (`_yayin`) yeni `panel_meta/yayin` belgesine taşınsın:
```
match /panel_meta/{id} {
  allow read: if isGlobal();
  allow create, update: if isGlobal()
      && id == 'yayin'
      && request.resource.data.keys().hasOnly(['istendi_at', 'istendi_by_uid', 'istendi_by_ad', 'not'])
      && request.resource.data.istendi_at == request.time
      && request.resource.data.istendi_by_uid == request.auth.uid
      && ynStr(request.resource.data, 'istendi_by_ad', 120)
      && ynStrIf(request.resource.data, 'not', 1000);
  allow delete: if false;
}
```


**O1. Site içeriği kuralı: sayfa adı serbest, aynı anda kaydetme yarışı var** (`firestore.rules:1218-1233`, `bolumler.ts:621-628`)
- **Sorun:** Herhangi bir sayfa kimliği yazılabiliyor. "Başkası kaydetti mi" kontrolü önce okuyup sonra yazdığı için iki kayıt arasında kısa bir yarış penceresi kalıyor.
- **Öneri:** Her kayıtta bir artan `surum` sayısı. Kural bunu zorunlu kılar; aynı anda yapılan ikinci kayıt reddedilir.
```
match /site_icerik/{sayfa} {
  allow get: if true;
  allow list: if isGlobal();
  allow create, update: if isGlobal()
      && sayfa.matches('^[A-Za-z][A-Za-z-]{1,39}$')
      && request.resource.data.keys().hasOnly(['tr', 'en', 'ar', 'surum', 'updated_at', 'updated_by_uid', 'updated_by_ad'])
      && request.resource.data.keys().hasAll(['tr', 'en', 'ar', 'surum', 'updated_at', 'updated_by_uid'])
      && request.resource.data.tr is map && request.resource.data.en is map && request.resource.data.ar is map
      && request.resource.data.surum is int
      && request.resource.data.surum == (resource == null ? 1 : resource.data.get('surum', 0) + 1)
      && request.resource.data.updated_by_uid == request.auth.uid
      && ynStrIf(request.resource.data, 'updated_by_ad', 120)
      && request.resource.data.updated_at == request.time;
  allow delete: if isSuper();
}
```

**O2. Durum geçmişi yapısal değil** (`basvurular.ts:186, 336`)
- **Sorun:** Durum değişikliği yalnız serbest metin olarak tutuluyor ("Durum: A → B"). `durum_at`, `ilk_islem_at`, `kapandi_at` yok. Bu yüzden ilk yanıt süresi ve dönüşüm oranı raporlanamıyor.
- **Öneri:** Y4'teki alanlar.

**O3. Başvuru ayrıntısı her çizimde yeniden okunuyor** (`basvurular.ts:144, 199`)
- **Sorun:** Ayrıntı açılınca "okundu" yazılıyor, bu dinleyiciyi tetikliyor ve notlar (en çok 200) ikinci kez okunuyor.
- **Öneri:** Ayrıntı açıkken notlar canlı dinlensin (en çok 50), kapanınca dinleme bırakılsın. Böylece yalnız değişen notlar okunur.

**O4. Toplu işlemler yarıda kalabiliyor** (`basvurular.ts:336`, `firebase.ts:192-217`)
- **Sorun:** Toplu durum değişikliği her başvuru için ayrı yazma yapıyor; hata çıkarsa bir kısmı değişip bir kısmı değişmiyor.
- **Ek sınır:** Y4/O7 kuralları eklenince Firestore'un toplu yazma başına 20 belge erişimi sınırı aşılır.
- **Öneri:** Hem toplu durum hem toplu e-posta 6'şar başvuruluk toplu yazmalarla yapılsın.

**O5. E-posta bölümü her girişte 300 okuyor** (`firebase.ts:219-244`)
- **Öneri:** 50 kayıtla başlasın, devamı "Daha fazla" ile gelsin; duruma göre sekme (indeks O11'de).

**O6. E-posta kuyruğu takılabiliyor** (`MailQueue.php:23-41`)
- **Sorun:**
  - Kuyruk sırası garanti değil.
  - "Gönderiliyor" durumunda çöken iş sonsuza dek orada kalıyor.
  - Hata alan e-posta yeniden denenmiyor.
- **Öneri:** `deneme` ve `kilit_at` alanları; 10 dakikadır takılı kalanlar kuyruğa geri alınsın. Panelde "Yeniden dene" için (`allow update: if false` yerine):
```
allow update: if isHq()
    && resource.data.durum == 'hata'
    && changed().hasOnly(['durum', 'hata', 'yeniden_by_uid', 'yeniden_at'])
    && request.resource.data.durum == 'bekliyor'
    && request.resource.data.hata == ''
    && request.resource.data.yeniden_by_uid == request.auth.uid
    && request.resource.data.yeniden_at == request.time;
```

**O7. Destek rolü herhangi bir adrese sınırsız e-posta gönderebiliyor** (`firestore.rules:1197-1212`, `bolumler.ts:734`)
- **Neden önemli:** Ele geçirilen tek bir destek hesabı alan adını spam listesine sokabilir.
- **Öneri:**
  - Destek rolü yalnız başvuru sahibinin adresine yazabilsin. E-posta kuyruğu oluşturma kuralına:
```
&& request.resource.data.lead_id.matches('^[A-Za-z0-9]{0,40}$')
&& (isGlobal()
    || (request.resource.data.lead_id != ''
        && get(/databases/$(database)/documents/leads/$(request.resource.data.lead_id)).data.eposta
           == request.resource.data.kime))
```
  - `MailQueue` içinde gönderen başına günlük sınır olsun.
  - Destek rolünde "Yeni e-posta" düğmesi gizlensin.

**O8. Uygulama ayarları (`platform_settings/app`) doğrulamasız; bakımı kimin açtığı tutulmuyor** (`firestore.rules:610-615`)
```
match /platform_settings/{id} {
  function psDegisen() {
    return resource == null ? request.resource.data.keys().toSet()
                            : request.resource.data.diff(resource.data).affectedKeys();
  }
  allow read: if id == 'app' || isSuper() || isFinance();
  allow create, update: if isSuper()
      && (id != 'app' || (
            (!('web_bakim' in psDegisen()) || (request.resource.data.web_bakim is bool
                 && request.resource.data.web_bakim_updated_at == request.time
                 && request.resource.data.web_bakim_updated_by_uid == request.auth.uid))
         && (!('web_bakim_mesaj' in psDegisen()) || ynTrMap(request.resource.data.web_bakim_mesaj))
         && (!('support_email_1' in psDegisen()) || ynStr(request.resource.data, 'support_email_1', 254))
         && (!('support_email_2' in psDegisen()) || ynStr(request.resource.data, 'support_email_2', 254))));
  allow delete: if isSuper();
}
```
Uygulama da bu belgeye yazıyor; uygulama oturumuna bildirilmeli.

**O9. Sayaçlar kısıtlı listeden hesaplanıyor** (`bolumler.ts:38-41, 80-84`, `basvurular.ts:291`)
- **Öneri:** "Yeni", "son 7 gün", "türe göre yeni" ve "üzerimdekiler" sayıları `count()` ile alınsın (her biri yaklaşık 1 okuma), 5 dakika önbellekte tutulsun.

**O10. Önbellek yalnız bellekte** (`firebase.ts:99`)
- **Öneri:** Tarayıcıda kalıcı önbellek (`persistentLocalCache`). 30 dakika içinde yeniden açılışta yalnız değişenler okunur.
- **Karşılığı:** Kişisel veri tarayıcının IndexedDB deposunda kalır, bu yüzden çıkışta önbellek temizlenmeli. KVKK ile kota arasında bir tercih; karar sizin.

**O11. Önerilen sorgular için gereken bileşik indeksler** (`firestore.indexes.json`)
```json
{ "collectionGroup": "leads", "queryScope": "COLLECTION", "fields": [
  { "fieldPath": "durum", "order": "ASCENDING" }, { "fieldPath": "created_at", "order": "DESCENDING" } ] },
{ "collectionGroup": "leads", "queryScope": "COLLECTION", "fields": [
  { "fieldPath": "tur", "order": "ASCENDING" }, { "fieldPath": "durum", "order": "ASCENDING" },
  { "fieldPath": "created_at", "order": "DESCENDING" } ] },
{ "collectionGroup": "leads", "queryScope": "COLLECTION", "fields": [
  { "fieldPath": "atanan_uid", "order": "ASCENDING" }, { "fieldPath": "durum", "order": "ASCENDING" },
  { "fieldPath": "created_at", "order": "DESCENDING" } ] },
{ "collectionGroup": "email_outbox", "queryScope": "COLLECTION", "fields": [
  { "fieldPath": "durum", "order": "ASCENDING" }, { "fieldPath": "created_at", "order": "ASCENDING" } ] },
{ "collectionGroup": "email_outbox", "queryScope": "COLLECTION", "fields": [
  { "fieldPath": "durum", "order": "ASCENDING" }, { "fieldPath": "created_at", "order": "DESCENDING" } ] },
{ "collectionGroup": "email_outbox", "queryScope": "COLLECTION", "fields": [
  { "fieldPath": "durum", "order": "ASCENDING" }, { "fieldPath": "kilit_at", "order": "ASCENDING" } ] },
{ "collectionGroup": "email_outbox", "queryScope": "COLLECTION", "fields": [
  { "fieldPath": "lead_id", "order": "ASCENDING" }, { "fieldPath": "created_at", "order": "DESCENDING" } ] },
{ "collectionGroup": "purchases", "queryScope": "COLLECTION", "fields": [
  { "fieldPath": "paket", "order": "ASCENDING" }, { "fieldPath": "created_at", "order": "ASCENDING" } ] },
{ "collectionGroup": "entitlements", "queryScope": "COLLECTION", "fields": [
  { "fieldPath": "status", "order": "ASCENDING" }, { "fieldPath": "paid_until", "order": "ASCENDING" } ] },
{ "collectionGroup": "settlements", "queryScope": "COLLECTION", "fields": [
  { "fieldPath": "status", "order": "ASCENDING" }, { "fieldPath": "period", "order": "DESCENDING" } ] },
{ "collectionGroup": "audit_logs", "queryScope": "COLLECTION", "fields": [
  { "fieldPath": "target_type", "order": "ASCENDING" }, { "fieldPath": "target_id", "order": "ASCENDING" },
  { "fieldPath": "created_at", "order": "DESCENDING" } ] }
```

**O12. E-posta kuyruğu süresiz saklanıyor** (e-posta gövdesi kişisel veri içeriyor)
- **Öneri:** Gönderilmiş e-postalar 180 gün sonra silinsin: PHP `bin/cleanup.php` ile ya da Firestore'un süre dolunca silme (TTL) özelliğiyle. TTL'nin Spark planda olup olmadığını konsoldan doğrulamak gerekir. Saklama süresi aydınlatma metnine de yazılmalı.


**D1. Paket kuralı** (`firestore.rules:1236-1260`)
- **Sorun:** Madde öğeleri, mağaza kimliği ve fiyat üst sınırı denetlenmiyor; aynı anda kaydetmeye karşı kilit yok; denetim kaydı zorunlu değil.
- **Öneri:** Aşağıdaki koşullar eklensin; izinli alan listesine (`hasOnly`) `'surum', 'audit_id'` girsin.
```
function pkMadde(l, i) { return l.size() <= i || ynTrMap(l[i]); }
...
&& request.resource.data.fiyat <= 1000000
&& request.resource.data.sira >= 0 && request.resource.data.sira <= 99
&& pkMadde(request.resource.data.maddeler, 0) && pkMadde(request.resource.data.maddeler, 1)
&& pkMadde(request.resource.data.maddeler, 2) && pkMadde(request.resource.data.maddeler, 3)
&& pkMadde(request.resource.data.maddeler, 4) && pkMadde(request.resource.data.maddeler, 5)
&& pkMadde(request.resource.data.maddeler, 6) && pkMadde(request.resource.data.maddeler, 7)
&& pkMadde(request.resource.data.maddeler, 8) && pkMadde(request.resource.data.maddeler, 9)
&& pkMadde(request.resource.data.maddeler, 10) && pkMadde(request.resource.data.maddeler, 11)
&& (!('magaza_urun' in request.resource.data)
    || (request.resource.data.magaza_urun.keys().hasOnly(['android', 'ios'])
        && ynStrIf(request.resource.data.magaza_urun, 'android', 100)
        && ynStrIf(request.resource.data.magaza_urun, 'ios', 100)))
&& request.resource.data.surum == (resource == null ? 1 : resource.data.get('surum', 0) + 1)
&& request.resource.data.updated_by_uid == request.auth.uid
&& request.resource.data.audit_id is string
&& request.resource.data.audit_id.matches('^[A-Za-z0-9]{1,40}$')
&& !exists(/databases/$(database)/documents/audit_logs/$(request.resource.data.audit_id))
&& getAfter(/databases/$(database)/documents/audit_logs/$(request.resource.data.audit_id)).data.action == 'paket_kaydet'
&& getAfter(/databases/$(database)/documents/audit_logs/$(request.resource.data.audit_id)).data.target_id == id
```

**D2. Yayın durumu iki koleksiyonu baştan sona okuyor** (`firebase.ts:317-330`)
- **Öneri:** Her koleksiyondan yalnız en son güncellenen belge + `panel_meta/yayin` okunsun; toplam 3 okuma.

**D3. Silme talepleri sırasız 500 kayıt olarak okunuyor** (`firebase.ts:246-258`)
- **Öneri:** En yeniden eskiye, en çok 100.

**D4. Büyük metin alanları gereksiz yere indeksleniyor** (`firestore.indexes.json:228`)
- Örneğin site içeriğinin "genel" belgesinde yüzlerce anahtar × 3 dil tek tek indeksleniyor. Öneri:
```json
"fieldOverrides": [
  { "collectionGroup": "leads", "fieldPath": "mesaj", "indexes": [] },
  { "collectionGroup": "leads", "fieldPath": "alanlar", "indexes": [] },
  { "collectionGroup": "leads", "fieldPath": "belge", "indexes": [] },
  { "collectionGroup": "olaylar", "fieldPath": "metin", "indexes": [] },
  { "collectionGroup": "email_outbox", "fieldPath": "govde", "indexes": [] },
  { "collectionGroup": "email_outbox", "fieldPath": "hata", "indexes": [] },
  { "collectionGroup": "site_icerik", "fieldPath": "tr", "indexes": [] },
  { "collectionGroup": "site_icerik", "fieldPath": "en", "indexes": [] },
  { "collectionGroup": "site_icerik", "fieldPath": "ar", "indexes": [] },
  { "collectionGroup": "paketler", "fieldPath": "maddeler", "indexes": [] }
]
```

**D5. Kural testleri** (`tool/rules-test/firestore.rules` ayrı bir kopya)
- Kopya her kural değişikliğinde eşitlenmeli. Yeni testler eklenmeli:
  - devre dışı personel reddedilir;
  - destek rolü başkasına atama yapamaz;
  - zaman çizelgesi kaydı olmadan durum değişmez;
  - `surum` çakışması reddedilir;
  - destek rolü başvuru dışı adrese e-posta gönderemez;
  - kimliksiz kullanıcı site içeriğini listeleyemez;
  - denetim kaydı olmadan paket kaydedilemez.

**D6. Sözleşme ile kod arasında tutarsızlıklar** (`docs/YONETIM_SOZLESME.md:55, 86, 93`)
- Sayfa listesinde `fullUmre` yok; `_yayin` için yazılan kural metni gerçek kuralla eşleşmiyor.

## Okuma maliyeti: bugün ve öneriler sonrası (açılış başına, yaklaşık)

| Ekran | Bugün | Sonrası |
|---|---|---|
| Panel girişi | ~1020 | açık başvuru sayısı (≤300) + ~8 |
| Genel bakış (süper / muhasebe) | ≤2000+ | ~10 |
| Gelir | ≤5000 | ~40 + 100'lük tablo |
| E-posta | ≤300 | 50 |
| Başvuru ayrıntısı | ≤400 | ≤50 + değişenler |

## İlk yapılacaklar
1. **K1 + O9:** Başvuru dinleyicisini açık durumlarla sınırla, kapalılara sayfalama ekle, sayaçları `count()` yap; (durum, created_at) indeksini ekle.
2. **K2:** Gelir ve Genel bakışı `count()/sum()` ve 100'lük sayfalamaya çevir; satın alma, hak ve hak ediş indekslerini ekle.
3. **Y1:** `role()` içine `disabled` kontrolü ekle; uygulama oturumuyla birlikte yap ve `tool/rules-test` ile test et.
4. **Y2:** Başvuru silindiğinde notlar, e-posta kuyruğu, belge dosyası da silinsin ve denetim kaydı düşsün.
5. **Y3 + Y4:** Panel yazmalarına denetim kaydı ekle (paket fiyatında kuralla zorunlu); başvuru ve not kurallarını sıkılaştır (atama, `updated_by_uid`, durum ile zaman çizelgesi bağı).

Kural ve indeks değişiklikleri uygulama deposunda (`C:\dev\umrerehberim`) yapılmalı, `tool/rules-test` ile test edilmeli ve uygulama oturumuna bildirilmeli. Panel dosyalarındaki değişiklikler, o dosyalar üzerinde çalışan diğer oturumla eşgüdümlü yapılmalı.
