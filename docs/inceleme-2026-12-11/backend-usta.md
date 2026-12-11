I'm starting the review of the admin panel and backend contract in read-only mode. I will inspect the panel files, contracts/architecture docs, GitHub Actions, data export scripts, Firestore rules/indexes, and PHP API endpoints across both repositories.
İnceleme yalnızca okuma modunda tamamlandı; hiçbir dosya değiştirilmedi ve sunuculara istek atılmadı. Aşağıdaki bulgular doğrudan okunan kod, kural ve sözleşme dosyalarına dayanmaktadır.

---


1. **Web formlarının KVKK değeri PHP doğrulamasıyla uyuşmuyor (tüm formlar 400 döner)**
   - **Konum:** [Form.astro](file:///C:/dev/umrerehberim-web/site/src/components/form/Form.astro#L78) · [LeadService.php](file:///C:/dev/umrerehberim/server/umre-api/src/LeadService.php#L71-L74)
   - **Sorun:** `Form.astro` KVKK onay kutusunu `value="evet"` ile gönderiyor; `LeadService::submit()` ise yalnızca `['on', 'true', '1']` değerlerini kabul edip diğerlerinde `400 invalid_request` fırlatıyor. Birim testleri `'kvkk' => 'on'` gönderdiği için yakalanmamış.
   - **Neden önemli:** Acente, esnaf, rehber, destek, hesap silme ve Full Umre formlarının tamamı canlıda PHP servisinden `400` alır; panele hiçbir web başvurusu düşmez.
   - **Önerilen düzeltme:** `Form.astro`'da `value="on"` yapın veya `LeadService::submit()` içindeki listeye `'evet'` değerini ekleyin (`YONETIM_SOZLESME.md` `kvkk ('on')` dediği için `Form.astro`'yu `'on'` yapmak sözleşmeyle tam hizalanır).

2. **PHP kimlik geçişi sonrası panele giriş tamamen kilitleniyor**
   - **Konum:** [firebase.ts](file:///C:/dev/umrerehberim-web/site/src/yonetim/firebase.ts#L131-L140) · [Api.php](file:///C:/dev/umrerehberim/server/umre-api/src/Api.php#L76-L78) · [Api.php](file:///C:/dev/umrerehberim/server/umre-api/src/Api.php#L127-L138)
   - **Sorun:** Paneldeki `FirebaseVeri.girisYap()` `API_HAZIR` doğru olsa bile her zaman `signInWithEmailAndPassword` çağırıyor; [YONETIM_SOZLESME.md](file:///C:/dev/umrerehberim-web/docs/YONETIM_SOZLESME.md#L19-L20) belgesindeki `POST /v1/auth/login` → `signInWithCustomToken` akışı hiç yazılmamış. Öte yandan `Api::corsSpec()` `/v1/auth/login` yolunu içermediği için PHP tarafı `Origin` başlığı taşıyan tarayıcı isteklerini `403 forbidden_origin` ile reddediyor.
   - **Neden önemli:** `umre-api` kurulup hesaplar taşındığında (`migrate` / `resetSecret`) personelin Firebase Auth şifreleri 40 karakterlik rastgele dizgiye çevrilir, yeni hesaplar ise e-postasız/şifresiz açılır. Bu iki eksik yüzünden kök yönetici dışında hiçbir personel panele giremez.
   - **Önerilen düzeltme:** `Api::corsSpec()` içinde `/v1/auth/login` için `panel_origins` CORS kuralı açın; `firebase.ts`'de `API_HAZIR` iken `POST ${API_URL}/v1/auth/login` ile custom token alıp `signInWithCustomToken` uygulayın.

3. **`site_icerik` ("Site geneli") sayfası panelden hiçbir zaman kaydedilemiyor**
   - **Konum:** [bolumler.ts](file:///C:/dev/umrerehberim-web/site/src/yonetim/bolumler.ts#L617) · [tr.json](file:///C:/dev/umrerehberim-web/site/src/i18n/tr.json#L79) · [tr.json](file:///C:/dev/umrerehberim-web/site/src/i18n/tr.json#L175)
   - **Sorun:** `icerik()` içinde `kaydetB.onclick`, sayfadaki tüm `hucre` öğelerini dolaşarak `if (h.d === 'tr' && !deger.trim())` kontrolü yapıyor. Ancak `tr.json`'da `yasal.dilNotu` (`""`) ve `form.kvkkOnay1` (`""`) bilerek boş bırakılmış alanlardır.
   - **Neden önemli:** Yönetici "Site geneli (`genel`)" bölümünde herhangi bir metni değiştirip Kaydet'e bastığında `"yasal.dilNotu: Türkçe metin boş bırakılamaz"` hatası alır ve kayıt hiç gerçekleşmez.
   - **Önerilen düzeltme:** Boşluk kontrolünü yalnızca varsayılan değeri boş olmayan (`v.tr[h.k]?.trim()` dolu olan) anahtarlara uygulayın veya bu iki anahtar için boş TR değerine izin verin.

4. **Yayın tetiği (`site-yayin.yml`) Plesk'e değil yalnızca GitHub Pages test deposuna basıyor**
   - **Konum:** [site-yayin.yml](file:///C:/dev/umrerehberim-web/.github/workflows/site-yayin.yml#L20-L21) · [site-yayin.yml](file:///C:/dev/umrerehberim-web/.github/workflows/site-yayin.yml#L51-L63)
   - **Sorun:** `POST /v1/admin/site/publish` (`icerik-guncellendi`) ile tetiklenen `site-yayin.yml`, `BASE: /umrerehberim-site` önekiyle derleyip yalnızca `Muhammed2940/umrerehberim-site` GitHub Pages deposuna `git push -f` yapıyor; `www.ALAN` (Plesk) sunucusuna herhangi bir aktarım (SFTP/FTP/SSH/artifact) adımı yok.
   - **Neden önemli:** Canlı site Plesk'te barındırılacağı için panelden "Yayınla"ya basılması veya bakım modunun açılması canlı `www.ALAN` sitesini güncellemeyecek; yönetici paneli "derleme başlatıldı / birkaç dakika içinde geçerli olacak" dese de canlı site eski hâlinde kalacaktır.
   - **Önerilen düzeltme:** Plesk için ayrı bir derleme/dağıtım adımı (ör. SFTP/SSH ile `site/dist` aktarımı veya canlıda statik içerik için PHP uçlu alternatif) ekleyin ya da sözleşme ve panel metinlerini gerçek dağıtım hedefine göre netleştirin.

---


5. **Rehber başvurusundaki çoklu dil seçimi (`diller`) PHP'de veri kaybediyor**
   - **Konum:** [basvuru.astro](file:///C:/dev/umrerehberim-web/site/src/pages/[...dil]/rehber/basvuru.astro#L88) · [Alan.astro](file:///C:/dev/umrerehberim-web/site/src/components/form/Alan.astro#L86-L88) · [LeadService.php](file:///C:/dev/umrerehberim/server/umre-api/src/LeadService.php#L78-L81)
   - **Sorun:** `<select name="diller" multiple>` birden fazla seçenek seçildiğinde aynı `diller` anahtarıyla birden çok form parçası gönderir. PHP `$_POST['diller']` üzerinde yalnızca **son** seçilen değeri tutar (öncekiler ezilir). Alan adı `diller[]` yapılsa bile `LeadService.php:79` `if (!is_string($raw)) $raw = '';` ile diziyi tamamen çöpe atar.
   - **Neden önemli:** Birden fazla dil bilen rehber adaylarının seçtiği diller kaybolur ve panele eksik düşer.
   - **Önerilen düzeltme:** `form.ts` içinde aynı `name` için `FormData.getAll()` ile değerleri `', '` birleştirip tek string'e çevirin veya `LeadService.php`'de dizi girdisini (ör. `diller[]`) temizleyip birleştirerek kabul edin.

6. **Bakım modu GitHub Pages önizlemesinde (`gh_pages.mjs`) çalışmıyor**
   - **Konum:** [BakimKontrol.astro](file:///C:/dev/umrerehberim-web/site/src/components/BakimKontrol.astro#L18-L21) · [gh_pages.mjs](file:///C:/dev/umrerehberim-web/tool/gh_pages.mjs#L22)
   - **Sorun:** Derleme sırasında `BASE_URL` `'/'` olduğu için `BakimKontrol.astro` öğeye `data-url="/bakim.json"` yazar. `gh_pages.mjs` ise yalnızca `href|src|action|poster` özniteliklerine `BASE` (`/umrerehberim-site`) ekler; `data-url` özniteliğini değiştirmez.
   - **Neden önemli:** GitHub Pages ortamında tarayıcı `/bakim.json` adresine gidip 404 alır ve `.catch(() => {})` ile yutulduğu için bakım modu hiç görünmez.
   - **Önerilen düzeltme:** `gh_pages.mjs` regex'ine `data-url` özniteliğini ekleyin (veya `BakimKontrol.astro`'da göreceli/meta tabanlı çözüm kullanın).

7. **Ara mod ile PHP geçişi arasında `API_HAZIR` kilitlemesi ve başarısız yayında yanlış bildirim**
   - **Konum:** [config.ts](file:///C:/dev/umrerehberim-web/site/src/config.ts#L77) · [firebase.ts](file:///C:/dev/umrerehberim-web/site/src/yonetim/firebase.ts#L331-L350) · [bolumler.ts](file:///C:/dev/umrerehberim-web/site/src/yonetim/bolumler.ts#L697-L706) · [bolumler.ts](file:///C:/dev/umrerehberim-web/site/src/yonetim/bolumler.ts#L793-L801)
   - **Sorun:** `API_HAZIR = ALAN !== 'ALAN'` olarak tanımlı. Alan adı yazıldığı anda (`umre-api` henüz kurulmamışsa veya `github_dispatch` eksikse / 502-503-429 dönerse) `yayinIste()` hata fırlatır ve `YAYIN_ELLE_URL` penceresini hiç göstermez. Ayrıca `iletisim()` içindeki bakım kaydı `yayinIste` hata fırlatsa bile `yol` `'elle'` kaldığı için hem hata bildirimi hem de `"Kaydedildi. Yayın bölümünden..."` başarı bildirimi çıkarır.
   - **Neden önemli:** Gerçek alan adıyla statik site yayına alınıp `umre-api` daha sonra kurulmak istendiğinde paneldeki "Yayınla" düğmesi çalışmaz ve GitHub Actions elle tetikleme bağlantısı da erişilemez hâle gelir.
   - **Önerilen düzeltme:** PHP için ayrı bir bayrak/sağlık kontrolü veya `yayinIste` API hatasında (ör. ağ/503) yedek olarak `YAYIN_ELLE_URL` bağlantısını sunan bir akış ekleyin; `iletisim()` içinde `try/catch` başarı bildirimini ayrı ele alın.

8. **`email_outbox` kuyruğunda `'gonderiliyor'` kilitlenmesi, atomik olmayan son durum yazımı ve sessiz SMTP hatası**
   - **Konum:** [MailQueue.php](file:///C:/dev/umrerehberim/server/umre-api/src/MailQueue.php#L24-L41) · [bin/mail_gonder.php](file:///C:/dev/umrerehberim/server/umre-api/bin/mail_gonder.php#L28-L35) · [firestore.rules](file:///C:/dev/umrerehberim/firestore.rules#L1213)
   - **Sorun:** (a) Gönderim öncesi `durum = 'gonderiliyor'` yapılır; SMTP zaman aşımı/PHP çökmesi olursa zaman damgası tutulmadığı için kayıt sonsuza dek `'gonderiliyor'` durumunda takılı kalır. (b) `MailQueue.php:38` (`gonderildi` patch'i) `try/catch` dışındadır; Firestore geçici hata verirse e-posta gitmiş olmasına rağmen kayıt `'gonderiliyor'` kalır ve döngü kırılır. (c) Gönderim `hata` aldığında `leads/{id}/olaylar` veya `son_islem` güncellenmez. (d) `firestore.rules` `email_outbox` üzerinde `allow update: if false;` dediğinden panelden takılan/hatalı e-posta yeniden kuyruğa alınamaz.
   - **Neden önemli:** Başvuru sahibi yanıt e-postasını alamazken personel başvuru çekmecesinde yalnızca `"E-posta kuyruğa alındı"` görür ve gönderimin başarısız olduğunu fark edemez; takılı kayıtlar hiç temizlenemez.
   - **Önerilen düzeltme:** `gonderiliyor_at` zaman damgası ekleyip belirli süre (ör. 5 dk) aşımında yeniden denenebilir veya `hata`ya düşürülebilir yapın; `gonderildi` yazımını `try/catch` içine alın; `hata` durumunda `lead_id` varsa `olaylar`a `sistem` olayı düşün.

9. **Yayın akışı asenkron olduğu hâlde panel hemen "Güncel" gösteriyor; `firestore_aktar.mjs` hataları sessizce yutuyor**
   - **Konum:** [firebase.ts](file:///C:/dev/umrerehberim-web/site/src/yonetim/firebase.ts#L342-L349) · [firestore_aktar.mjs](file:///C:/dev/umrerehberim-web/tool/firestore_aktar.mjs#L74-L76) · [site-yayin.yml](file:///C:/dev/umrerehberim-web/.github/workflows/site-yayin.yml#L14-L16)
   - **Sorun:** `yayinIste()` yalnızca GitHub `dispatches` kuyruğa alındıktan (204) sonra `_yayin.istendi_at`'ı yazar. GitHub Actions derlemesi başarısız olursa, `concurrency: cancel-in-progress` nedeniyle iptal edilirse veya `firestore_aktar.mjs` ağ hatasında uyarı basıp çıkış kodu `0` ile eski `uzak.json`/`bakim.json` ile derlerse, panel yine de **"Güncel"** görünür.
   - **Neden önemli:** Yönetici fiyat veya bakım modu değişikliğinin yayına girdiğini sanırken site eski içerik veya eski bakım durumuyla derlenmiş/bozulmuş olabilir.
   - **Önerilen düzeltme:** CI ortamında (ör. `CI=true` iken) `firestore_aktar.mjs` Firestore'a ulaşamazsa derlemeyi durdurun; ideal olarak workflow sonunda son derleme durumunu/zamanını belirten bir çıktı veya ayrı bir durum kaydı üretin.

10. **Paketler sayfasında (`paketler.astro`) `aktif: false`, sıralama (`sira`) ve karşılaştırma tablosu tutarsız**
    - **Konum:** [paketler.astro](file:///C:/dev/umrerehberim-web/site/src/pages/[...dil]/paketler.astro#L63-L83) · [paketler.astro](file:///C:/dev/umrerehberim-web/site/src/pages/[...dil]/paketler.astro#L196) · [Paketler.astro](file:///C:/dev/umrerehberim-web/site/src/components/Paketler.astro#L20-L75)
    - **Sorun:** Panel `full` dahil tüm paketlerde `aktif` (Sitede göster) ve `sira` alanlarını düzenlemeye izin verir. Ancak `paketler.astro:196` `paketAktif('full')` kontrolünü hiç yapmaz (`full` gizlense bile sayfanın Full Umre bölümü ve tablo sütunu görünür). Ayrıca dijital paketlerden biri gizlenirse `sutunlar` 3 sütuna düşer ama `satirlar[k].d` dizisi hâlâ 4 hücre üretir ve tablo kayar. İki bileşen de `sira` değerine göre sıralama yapmaz.
    - **Neden önemli:** Süper admin panelden bir paketi gizlediğinde veya sırasını değiştirdiğinde `/paketler/` sayfasında bozuk HTML tablo ve gizlenmemiş Full Umre kartı oluşur.
    - **Önerilen düzeltme:** `paketler.astro`'da `paketAktif('full')` kontrolünü hem Full Umre paneline hem karşılaştırma tablosuna uygulayın, `satirlar` hücrelerini etkin `sutunlar`a göre filtreleyin ve her iki bileşende kartları `UZAK_PAKET[id]?.sira` değerine göre sıralayın.

11. **`/v1/admin/site/publish` `not` alanı uzunluğu PHP ile Panel/Kurallar arasında uyumsuz**
    - **Konum:** [Api.php](file:///C:/dev/umrerehberim/server/umre-api/src/Api.php#L366) · [bolumler.ts](file:///C:/dev/umrerehberim-web/site/src/yonetim/bolumler.ts#L774) · [firebase.ts](file:///C:/dev/umrerehberim-web/site/src/yonetim/firebase.ts#L347) · [firestore.rules](file:///C:/dev/umrerehberim/firestore.rules#L1229)
    - **Sorun:** Panel (`maxlength="1000"`), `firebase.ts` (`slice(0, 1000)`) ve Firestore kuralları (`ynStrIf(..., 1000)`) 1000 karaktere kadar yayın notu kabul ederken PHP `Api::sitePublish()` `mb_strlen($note) > 200` ile reddediyor (`400 invalid_request`).
    - **Neden önemli:** Yönetici 201+ karakterli bir yayın notu yazarsa anlamsız `Yayın tetiklenemedi (400)` hatası alır.
    - **Önerilen düzeltme:** Sınırı sözleşmede tek değere sabitleyip her katmanda (ör. `1000` veya `200`) eşitleyin.

12. **`full-application` uç noktası ve `full_applications` koleksiyonu belgelerde var, kodda yok**
    - **Konum:** [MIMARI.md](file:///C:/dev/umrerehberim-web/docs/MIMARI.md#L19) · [MIMARI.md](file:///C:/dev/umrerehberim-web/docs/MIMARI.md#L87) · [YAPILACAKLAR.md](file:///C:/dev/umrerehberim-web/docs/YAPILACAKLAR.md#L67-L69) · [full-umre.astro](file:///C:/dev/umrerehberim-web/site/src/pages/[...dil]/full-umre.astro#L42) · [Api.php](file:///C:/dev/umrerehberim/server/umre-api/src/Api.php#L87-L99)
    - **Sorun:** `MIMARI.md` ve `YAPILACAKLAR.md` hâlâ `POST /v1/web/full-application` → `full_applications/{id}` akışını tarif ederken `YONETIM_SOZLESME.md`, `full-umre.astro` ve `LeadService.php` bunu `POST /v1/web/lead` (`tur='full_umre'`) → `leads/{id}` olarak birleştirmiş. `Api.php`'de `/v1/web/full-application` rotası ve `firestore.rules`'da `full_applications` koleksiyonu yok; öte yandan paneldeki `gelir` bölümü (`bolumler.ts:449`) uygulama içi `entitlements/{uid}` (`pending_approval`) kayıtlarıyla web `leads` kayıtlarını ayrı dünyalar gibi tutuyor.
    - **Neden önemli:** Mimari belgeyi okuyup `full-application` veya `full_applications` bekleyen PayTR (Faz 3) ve uygulama entegrasyonları kırık sözleşme üzerine kurulur.
    - **Önerilen düzeltme:** `MIMARI.md` ve `YAPILACAKLAR.md`'yi `YONETIM_SOZLESME.md` ile uyumlu hâle getirin (Faz 3 PayTR aşamasında `leads` mı yoksa `full_applications` mı kullanılacağını kesinleştirin).

---


13. **`LeadService` tüm form alanlarını `alanlar` içine yazdığı için panelde çekmece verisi çift görünüyor**
    - **Konum:** [LeadService.php](file:///C:/dev/umrerehberim/server/umre-api/src/LeadService.php#L115) · [basvurular.ts](file:///C:/dev/umrerehberim-web/site/src/yonetim/basvurular.ts#L14-L22) · [basvurular.ts](file:///C:/dev/umrerehberim-web/site/src/yonetim/basvurular.ts#L165-L167)
    - **Sorun:** `LeadService` üst düzey `ad`, `eposta`, `telefon`, `firma`, `sehir`, `mesaj` alanlarına çıkardığı `adSoyad`, `kurum`, `isletmeAdi`, `yetkili`, `eposta`, `telefon`, `sehir`, `not`, `mesaj`, `aciklama`, `deneyim` değerlerini ayrıca `'alanlar' => $v` içinde de saklıyor. Paneldeki `demo.ts` ise `alanlar`a yalnızca ek alanları koyuyor; `basvurular.ts` `alanlar`daki her anahtarı `<dl>` içine basıyor (`ALAN_AD` yalnızca 7 ek anahtarı tanıyor).
    - **Neden önemli:** Canlı başvuruda personel ayrıntı çekmecesini açtığında aynı kişi/firma/mesaj bilgilerini ham camelCase anahtar adlarıyla (`adSoyad`, `isletmeAdi`, `deneyim`, `not` vb.) ikinci kez görür.
    - **Önerilen düzeltme:** `basvurular.ts`'de üst düzeyde zaten gösterilen anahtarları `ALAN_AD` dışında tutup filtreleyin veya `LeadService`'te `alanlar`'a yalnızca üst düzey dışı alanları yazın (`YONETIM_SOZLESME.md:46`'ya göre filtreleme panelde daha güvenli).

14. **Rehber başvurusu silindiğinde sunucudaki belge dosyası diskte sahipsiz kalıyor**
    - **Konum:** [firebase.ts](file:///C:/dev/umrerehberim-web/site/src/yonetim/firebase.ts#L176-L178) · [LeadService.php](file:///C:/dev/umrerehberim/server/umre-api/src/LeadService.php#L211-L216) · [cleanup.php](file:///C:/dev/umrerehberim/server/umre-api/bin/cleanup.php#L27-L32)
    - **Sorun:** Süper admin panelden belgeli bir rehber başvurusunu sildiğinde `deleteDoc(doc(this.db, 'leads', id))` doğrudan Firestore belgesini siler; `uploads_dir` altındaki PDF/JPG/PNG dosyasını silen ne bir PHP ucu ne de `cleanup.php` temizlik görevi vardır.
    - **Neden önemli:** KVKK kapsamında silinen başvuru sahibinin kimlik/sertifika belgesi sunucu diskinde süresiz kalır.
    - **Önerilen düzeltme:** `DELETE /v1/admin/lead` veya `POST /v1/admin/lead-delete` PHP ucuyla hem dosyayı hem belgeyi silin ya da `cleanup.php` içine `leads` kontrolüyle sahipsiz dosya temizliği ekleyin (yalnızca Firestore'da referansı kalmamış eski dosyalar için).

15. **Bakım modu ve destek iletişim değişikliği "Yayın bekliyor" durumunu tetiklemiyor**
    - **Konum:** [firebase.ts](file:///C:/dev/umrerehberim-web/site/src/yonetim/firebase.ts#L317-L330) · [bolumler.ts](file:///C:/dev/umrerehberim-web/site/src/yonetim/bolumler.ts#L97) · [bolumler.ts](file:///C:/dev/umrerehberim-web/site/src/yonetim/bolumler.ts#L773)
    - **Sorun:** `yayinDurumu()` yalnızca `site_icerik` ve `paketler` koleksiyonlarındaki `updated_at` değerlerine bakar; `platform_settings/app.web_bakim_updated_at` (veya destek iletişim güncellemesi) hesaba katılmaz.
    - **Neden önemli:** Ara modda (veya yayın isteği başarısız olduğunda) bakım modu ya da destek telefonu değiştirilse bile Genel bakış ve Yayın ekranı `"Güncel"` gösterir; süper admin sitenin yeniden derlenmesi gerektiğini fark etmeyebilir.
    - **Önerilen düzeltme:** `yayinDurumu()` içinde `platform_settings/app.web_bakim_updated_at` değerini de `son_icerik_at` karşılaştırmasına dahil edin.

16. **`sitePublish` hız sınırı GitHub çağrısından önce tüketiliyor; başarısız istek ve bakım geçişi bloklanıyor**
    - **Konum:** [Api.php](file:///C:/dev/umrerehberim/server/umre-api/src/Api.php#L375-L395) · [Config.php](file:///C:/dev/umrerehberim/server/umre-api/src/Config.php#L81-L82)
    - **Sorun:** `publish_limit = 1` / `60 sn` sınırı `http->request(...)` öncesinde uygulanıyor. GitHub geçici ağ/502 hatası verirse kullanıcı 60 sn yeniden deneyemiyor. Ayrıca içerik yayınlandıktan hemen sonra acil bakım modunu açan süper admin de 429'a takılıyor.
    - **Neden önemli:** Acil durumda bakım modunu açıp yayınlamak isteyen süper admin son 1 dakika içinde yayın yaptıysa engellenir.
    - **Önerilen düzeltme:** Başarısız GitHub dispatch sonrası denemeyi cezalandırmamak veya dakikalık sınırı ör. 2–3 isteğe çıkarıp hızlı ardışık tekrarı önlemek daha sağlıklı olur.

17. **`site_icerik/_yayin` belgesi herkese açık (`allow read: if true`) — personel adı, UID ve iç not sızıyor**
    - **Konum:** [firestore.rules](file:///C:/dev/umrerehberim/firestore.rules#L1218-L1231) · [firebase.ts](file:///C:/dev/umrerehberim-web/site/src/yonetim/firebase.ts#L343-L348) · [YONETIM_SOZLESME.md](file:///C:/dev/umrerehberim-web/docs/YONETIM_SOZLESME.md#L93)
    - **Sorun:** `site_icerik/{sayfa}` kuralı `allow read: if true;` olduğu için `site_icerik/_yayin` (ve tüm `site_icerik` belgelerindeki `updated_by_uid`, `updated_by_ad`, `istendi_by_ad`, `not`) kimlik doğrulaması olmadan REST üzerinden okunabiliyor. Ayrıca `firebase.ts:346` `_yayin`'a `updated_by_uid` yazıyor ancak `YONETIM_SOZLESME.md:93` bunu belgelemiyor.
    - **Neden önemli:** Dahili personel adları, Auth UID'leri ve iç yayın notları herkese açık hâle gelir.
    - **Önerilen düzeltme:** `_yayin` belgesini ayrı bir kural (`match /site_icerik/_yayin { allow read: if isGlobal(); ... }`) veya ayrı koleksiyonla yalnızca personele açın ve sözleşmeyi güncelleyin.

18. **Toplu e-postada yer tutucu (`{ad}`) boşsa tüm batch Firestore kuralına takılıyor; IDN e-posta doğrulaması uyuşmuyor**
    - **Konum:** [basvurular.ts](file:///C:/dev/umrerehberim-web/site/src/yonetim/basvurular.ts#L75) · [basvurular.ts](file:///C:/dev/umrerehberim-web/site/src/yonetim/basvurular.ts#L112) · [basvurular.ts](file:///C:/dev/umrerehberim-web/site/src/yonetim/basvurular.ts#L130) · [firestore.rules](file:///C:/dev/umrerehberim/firestore.rules#L1203-L1206) · [SmtpMailer.php](file:///C:/dev/umrerehberim/server/umre-api/src/SmtpMailer.php#L66-L73)
    - **Sorun:** (a) Silme talebi gibi `ad` alanı boş olabilen bir başvuruya konu/gövde olarak yalnızca `{ad}` (veya yer tutucu sonrası boş kalan metin) yazılırsa `basvurular.ts:130` kontrolü geçer ama `firestore.rules` `konu.size() >= 1` / `govde.size() >= 1` yüzünden 150 kişilik tüm `writeBatch` iptal olur. (b) İstemci regex'i (`/^[^@\s]+@[^@\s]+\.[^@\s]+$/`) non-ASCII (IDN) e-postaları kabul ederken PHP `SmtpMailer::addr()` (`FILTER_VALIDATE_EMAIL`) bunları reddeder.
    - **Neden önemli:** Toplu e-posta gönderiminde tek bir ad-boş kayıt tüm partiyi düşürebilir.
    - **Önerilen düzeltme:** `kisisel(l)` dönüşümünden sonra da her alıcı için `konu` ve `govde` boş değil kontrolü yapın; `yerTut` boş `l.ad` için uygun yedek metin kullanın.

19. **Full Umre fiyatında `KurGuncelle` desteği yok; sayfa metni editöründe mevcut EN/AR çevirisi temizlenemiyor**
    - **Konum:** [full-umre.astro](file:///C:/dev/umrerehberim-web/site/src/pages/[...dil]/full-umre.astro#L32) · [paketler.astro](file:///C:/dev/umrerehberim-web/site/src/pages/[...dil]/paketler.astro#L221) · [bolumler.ts](file:///C:/dev/umrerehberim-web/site/src/yonetim/bolumler.ts#L618)
    - **Sorun:** (a) Panelden Full Umre para birimi `USD`'den `TRY`'ye çevrilirse `paket(dil, 'paketlerFullPrice')` derleme anında çeviri yapar ama `full-umre.astro` ve `paketler.astro` Full paneli `data-tl`/`data-pb` özniteliklerini basmadığı için tarayıcıda canlı kur güncellenmez. (b) `bolumler.ts:618` boş bırakılan EN/AR hücrelerini kaydetmediği için depoda zaten EN/AR çevirisi varsa temizlenip TR'ye düşürülemez.
    - **Neden önemli:** Full Umre TL'ye çevrilirse kur güncelleyici tutarsız çalışır; editörde EN/AR silme beklentisi farklı davranır.
    - **Önerilen düzeltme:** Full fiyat öğelerine de `paketFiyat(...).oznitelik` ekleyin; `icerik()` içinde boş bırakmanın davranışı (depo değerini koru vs TR'ye düş) kullanıcıya açıkça belirtilmeli.

20. **`entitlements` onay bekleyenler sorgusu için `firestore.indexes.json` bileşik indeksi eksik**
    - **Konum:** [firebase.ts](file:///C:/dev/umrerehberim-web/site/src/yonetim/firebase.ts#L384-L385) · [firestore.indexes.json](file:///C:/dev/umrerehberim/firestore.indexes.json)
    - **Sorun:** `haklar(true)` iki eşitlik koşulu (`where('paket', '==', 'full'), where('status', '==', 'pending_approval')`) kullanıyor ancak `firestore.indexes.json` içinde `entitlements` için tanımlı bir bileşik indeks yok.
    - **Neden önemli:** Firestore iki eşitlikte indeks birleştirme (zig-zag merge) kullanabilse de veri yapısına veya ortam farkına göre bileşik indeks gerekmesi durumunda Genel bakış kartı hata verebilir.
    - **Önerilen düzeltme:** `firestore.indexes.json` dosyasına `entitlements` (`paket` ASC, `status` ASC) indeksini ekleyin.

---


21. **Paneldeki `kimlik()` kök ve `disabled` kontrolleri PHP/Kurallar ile birebir değil**
    - **Konum:** [firebase.ts](file:///C:/dev/umrerehberim-web/site/src/yonetim/firebase.ts#L121-L127) · [firestore.rules](file:///C:/dev/umrerehberim/firestore.rules#L25-L31) · [Api.php](file:///C:/dev/umrerehberim/server/umre-api/src/Api.php#L208-L211)
    - **Sorun:** `firebase.ts:121` kök tespiti için yalnızca `u.email === KOK_EPOSTA` kontrolü yapıyor (sağlayıcının `password` olup olmadığına bakmıyor), ayrıca `d.disabled === true` katı eşitliği kullanıyor (PHP `"true"` ve `1`'i de devre dışı sayıyor).
    - **Neden önemli:** Kurallar zaten yazma/okumada `provider() == 'password'` şartını zorladığı için güvenlik açığı doğmaz; ancak ara yüzde yanlış rol ekranı açılıp yetkisiz hata yağmasına yol açabilir.
    - **Önerilen düzeltme:** `kok` kontrolünde `u.providerData.some(p => p.providerId === 'password')` şartını ve `disabled` için PHP'deki esnek kontrolü ekleyin.

22. **`basvurular.ts` tablosu ve çekmecesi `alanlar` içindeki kod değerlerini ham gösteriyor**
    - **Konum:** [basvurular.ts](file:///C:/dev/umrerehberim-web/site/src/yonetim/basvurular.ts#L14-L22) · [basvurular.ts](file:///C:/dev/umrerehberim-web/site/src/yonetim/basvurular.ts#L318) · [destek.astro](file:///C:/dev/umrerehberim-web/site/src/pages/[...dil]/destek.astro#L50-L57) · [rehber/basvuru.astro](file:///C:/dev/umrerehberim-web/site/src/pages/[...dil]/rehber/basvuru.astro#L22-L32)
    - **Sorun:** `destek` (`paket-odeme`, `hesap-giris`), `rehber` (`ikisi`, `tr`, `ar`), `full_umre` (`fark_etmez`, `1..12`) formları sunucuya makine kodları gönderir; panel bunları Türkçe etikete çevirmeden ham kod olarak gösterir.
    - **Neden önemli:** Personel listede ve çekmecede `"paket-odeme"` veya `"fark_etmez"` gibi teknik kodlar görür.
    - **Önerilen düzeltme:** `basvurular.ts`'de bilinen seçenek kodları için kısa bir etiket eşleme tablosu ekleyin.

23. **E-posta ve Başvurular ekranlarındaki "PHP yok" uyarı metinleri `API_HAZIR` durumunu gözetmiyor**
    - **Konum:** [bolumler.ts](file:///C:/dev/umrerehberim-web/site/src/yonetim/bolumler.ts#L738) · [basvurular.ts](file:///C:/dev/umrerehberim-web/site/src/yonetim/basvurular.ts#L108) · [basvurular.ts](file:///C:/dev/umrerehberim-web/site/src/yonetim/basvurular.ts#L325)
    - **Sorun:** `API_HAZIR` `true` olduğunda bile E-posta ve Başvurular ekranları `"PHP servisi ve SMTP kurulana kadar..."` uyarılarını göstermeye devam ediyor.
    - **Neden önemli:** Canlıda PHP ve SMTP kurulduktan sonra personelde sistemin hâlâ eksik kurulu olduğu izlenimi yaratır.
    - **Önerilen düzeltme:** İlgili bilgi kutularını `!API_HAZIR` koşuluna bağlayın.

24. **`YONETIM_SOZLESME.md` ve `YAPILACAKLAR.md` güncel dosya listesiyle küçük tutarsızlıklar taşıyor**
    - **Konum:** [YONETIM_SOZLESME.md](file:///C:/dev/umrerehberim-web/docs/YONETIM_SOZLESME.md#L86) · [YAPILACAKLAR.md](file:///C:/dev/umrerehberim-web/docs/YAPILACAKLAR.md#L28) · [bolumler.ts](file:///C:/dev/umrerehberim-web/site/src/yonetim/bolumler.ts#L495)
    - **Sorun:** `YONETIM_SOZLESME.md:86` `site_icerik` sayfa adları listesinde `fullUmre` yok; `YAPILACAKLAR.md:28` `/full-umre` maddesi hâlâ `[ ]` bekliyor görünüyor (`full-umre.astro` yazılmış durumda). Ayrıca `bolumler.ts:748`'deki `"Başvuruya git"` düğmesi doğrudan başvuru çekmecesini açmak yerine `#/basvurular` listesine gidiyor.
    - **Neden önemli:** Sözleşme ve iş takibi belgeleri geliştirme durumunu geriden takip ederse yeni oturumlarda yanlış karar alınabilir.
    - **Önerilen düzeltme:** Sözleşmeye `fullUmre` sayfasını ve `_yayin` `updated_by_uid` alanını ekleyin; `YAPILACAKLAR.md` maddelerini güncelleyin.

25. **Türkçe olmayan yasal/sayfa tutarlılığı: `paketler.ts` karşılaştırma tablosu sabit indeks dilimlemesi kullanıyor**
    - **Konum:** [paketler.astro](file:///C:/dev/umrerehberim-web/site/src/pages/[...dil]/paketler.astro#L79-L82)
    - **Sorun:** Tablo satırları `aile.slice(1)` ve `fullMaddeler.slice(0, 6)` varsayımına dayanıyor. Panelden Aile veya Full maddelerinin sırası/sayısı değiştirilirse tablo yanlış özellikleri gizler veya gösterir.
    - **Neden önemli:** Süper admin panelden paket maddelerini düzenlediğinde `/paketler/` karşılaştırma tablosunda anlamsız satırlar oluşabilir.
    - **Önerilen düzeltme:** Karşılaştırma tablosunda tam listeyi veya `paket.ts` üzerinde karşılaştırma ayrımını veri tabanlı hâle getirin.

---

1. **KVKK değerini düzeltin ([Form.astro](file:///C:/dev/umrerehberim-web/site/src/components/form/Form.astro#L78) / [LeadService.php](file:///C:/dev/umrerehberim/server/umre-api/src/LeadService.php#L72)):** `value="on"` (veya PHP tarafında `'evet'` desteği) olmadan sitedeki hiçbir form PHP servisine geçemez.
2. **Panel custom token girişini tamamlayın ([firebase.ts](file:///C:/dev/umrerehberim-web/site/src/yonetim/firebase.ts#L131-L140), [Api.php](file:///C:/dev/umrerehberim/server/umre-api/src/Api.php#L127-L138)):** `/v1/auth/login` için `panel_origins` CORS'unu açıp panelde `POST /v1/auth/login` + `signInWithCustomToken` yolunu bağlayın; aksi hâlde API geçişinden sonra personel panele giremez.
3. **"Site geneli" boş TR alan hatasını çözün ([bolumler.ts](file:///C:/dev/umrerehberim-web/site/src/yonetim/bolumler.ts#L617)):** `yasal.dilNotu` ve `form.kvkkOnay1` gibi doğası gereği boş TR anahtarları yüzünden `genel` sayfasının kaydedilememesi engelini kaldırın.
4. **Rehber çoklu dil (`diller`) ve yayın tetiği dağıtım yolunu düzeltin ([basvuru.astro](file:///C:/dev/umrerehberim-web/site/src/pages/[...dil]/rehber/basvuru.astro#L88), [site-yayin.yml](file:///C:/dev/umrerehberim-web/.github/workflows/site-yayin.yml)):** Çoklu dil seçiminin tek dile düşmesini önleyin ve `site-yayin.yml` / `gh_pages.mjs` + Plesk dağıtım mekanizmasını (bakım modu `data-url` dahil) netleştirip düzeltin.
5. **`MailQueue` takılma ve hata raporlamasını sertleştirin ([MailQueue.php](file:///C:/dev/umrerehberim/server/umre-api/src/MailQueue.php#L24-L41)):** `'gonderiliyor'` kilitlenmesini zaman aşımıyla kurtarın, `gonderildi` yazımını `try/catch` içine alın ve SMTP hatalarını `leads/{id}/olaylar`'a işleyin.
