**En önemli iki bulgu:** devre dışı bırakılan personelin Firestore yetkileri sürüyor; muhasebe rolü, sözleşmede salt okuma verilen hak edişleri değiştirebiliyor.
Yalnız yerel kaynakları inceledim. Dosya değiştirmedim, ağ isteği göndermedim, test çalıştırmadım. Canlıya yayımlanan kurallar, gerçek HTTP başlıkları ve konsoldaki API anahtarı kısıtları doğrulanamadı.
Panelin yaptığı okuma/yazmaların kural karşılaştırması aşağıda. **HQ:** süper admin, yönetici, destek; **Global:** süper admin, yönetici.
| İşlem ve panel kaynağı | Firestore kuralı | Sonuç |
|---|---|---|
| Kendi kullanıcı belgesini okuma — [firebase.ts:122](C:/dev/umrerehberim-web/site/src/yonetim/firebase.ts:122) | [rules:108](C:/dev/umrerehberim/firestore.rules:108): kullanıcı kendisini okuyabilir | Uyumlu |
| Başvuruları dinleme, durum/atama/okundu güncelleme, silme — [firebase.ts:150](C:/dev/umrerehberim-web/site/src/yonetim/firebase.ts:150) | [rules:1166](C:/dev/umrerehberim/firestore.rules:1166): okuma/güncelleme HQ; oluşturma yasak; silme süper admin | Rol ve değiştirilebilir alanlar uyumlu |
| Başvuru olaylarını okuma/oluşturma — [firebase.ts:163](C:/dev/umrerehberim-web/site/src/yonetim/firebase.ts:163) | [rules:1179](C:/dev/umrerehberim/firestore.rules:1179): HQ; yazan UID ve sunucu zamanı zorunlu; güncelleme yasak | Uyumlu |
| E-posta kuyruğu oluşturma/dinleme — [firebase.ts:192](C:/dev/umrerehberim-web/site/src/yonetim/firebase.ts:192) | [rules:1195](C:/dev/umrerehberim/firestore.rules:1195): HQ; sabit alanlar, kullanıcı UID’si ve sunucu zamanı; güncelleme yasak | Uyumlu; hız sınırı yok |
| Hesap silme taleplerini listeleme — [firebase.ts:246](C:/dev/umrerehberim-web/site/src/yonetim/firebase.ts:246) | [rules:692](C:/dev/umrerehberim/firestore.rules:692): Global ve destek | Uyumlu |
| Paketleri okuma/yazma — [firebase.ts:261](C:/dev/umrerehberim-web/site/src/yonetim/firebase.ts:261) | [rules:1236](C:/dev/umrerehberim/firestore.rules:1236): herkese okuma; süper admine yazma | Rol kontrolü uyumlu |
| Site içeriğini okuma/yazma, yayın durumunu okuma/yazma — [firebase.ts:303](C:/dev/umrerehberim-web/site/src/yonetim/firebase.ts:303) | [rules:1218](C:/dev/umrerehberim/firestore.rules:1218): herkese okuma; Global yazma | Rol kontrolü uyumlu; aşağıdaki kayıt bütünlüğü sorunları var |
| Uygulama ayarlarını okuma/yazma — [firebase.ts:353](C:/dev/umrerehberim-web/site/src/yonetim/firebase.ts:353) | [rules:610](C:/dev/umrerehberim/firestore.rules:610): `app` herkese okunabilir; yazma süper admin | Uyumlu |
| Satın almaları okuma — [firebase.ts:375](C:/dev/umrerehberim-web/site/src/yonetim/firebase.ts:375) | [rules:652](C:/dev/umrerehberim/firestore.rules:652): süper admin ve muhasebe; istemci yazması yasak | Uyumlu |
| Paket haklarını okuma — [firebase.ts:383](C:/dev/umrerehberim-web/site/src/yonetim/firebase.ts:383) | [rules:632](C:/dev/umrerehberim/firestore.rules:632): süper admin ve muhasebe; ayrıca kişinin kendi hakkı | Uyumlu |
| Hak edişleri okuma — [firebase.ts:391](C:/dev/umrerehberim-web/site/src/yonetim/firebase.ts:391) | [rules:607](C:/dev/umrerehberim/firestore.rules:607): süper admin ve muhasebeye **okuma ve yazma** | **Sözleşmeden geniş yetki** |
Dolayısıyla rol kontrolü yalnız arayüzde değil; Firestore kurallarında da mevcut. Ancak ortak hesap durumunu denetleyen koruma eksik.
1. **Yüksek — Devre dışı hesapların veri erişimi kesilmiyor.**  
   **Konum:** [firestore.rules:38](C:/dev/umrerehberim/firestore.rules:38), [firebase.ts:126](C:/dev/umrerehberim-web/site/src/yonetim/firebase.ts:126).  
   **Sorun:** `disabled` yalnız panelin başlangıç kontrolünde okunuyor; `role()` ve personel yetki fonksiyonları bu alanı denetlemiyor.  
   **Neden önemli:** Açık oturumu olan veya doğrudan SDK/REST kullanan personel, kullanıcı belgesinde `disabled: true` yapıldıktan sonra da rolünün izin verdiği verilere erişebilir.  
   **Düzeltme:** Firestore personel yetkilerine ortak bir “hesap etkin” koşulu ekleyin; kök hesabı da kapsayın. Hesap kapatırken Auth oturumlarını iptal edin. Devre dışı personelin tüm panel koleksiyonlarından reddedildiğini sınayın.
2. **Yüksek — Muhasebenin salt okuma yetkisi yalnız arayüzde kalıyor.**  
   **Konum:** [firestore.rules:608](C:/dev/umrerehberim/firestore.rules:608), [YONETIM_SOZLESME.md:31](C:/dev/umrerehberim-web/docs/YONETIM_SOZLESME.md:31).  
   **Sorun:** `settlements` için muhasebeye sınırsız `write` verilmiş; oluşturma, güncelleme ve silme kapsamda.  
   **Neden önemli:** Muhasebe hesabı panelde düğme bulunmasa da hak ediş tutarlarını ve ödeme durumlarını değiştirebilir veya kayıtları silebilir.  
   **Düzeltme:** Sözleşmedeki salt okuma politikasını kurallara uygulayın. Mobil uygulamanın muhasebe yazmasına ihtiyacı varsa ortak rol politikasını açıkça kararlaştırın; istemcinin web/mobil olmasına güvenerek ayırmayın.
3. **Yüksek, koşullu — Kök yetki kalıcı UID yerine e-posta adresine bağlı.**  
   **Konum:** [firestore.rules:25](C:/dev/umrerehberim/firestore.rules:25), [firebase.ts:121](C:/dev/umrerehberim-web/site/src/yonetim/firebase.ts:121).  
   **Sorun:** Şifre sağlayıcısı ve belirli e-posta eşleşmesi kök olmak için yeterli; UID sabitlenmemiş.  
   **Neden önemli:** Kök Auth hesabı silinir veya adres serbest kalır ve yeniden kayıt mümkün olursa, farklı UID’deki hesap kök yetki kazanabilir. Mevcut hesabın ele geçirilebildiği doğrulanmış değildir.  
   **Düzeltme:** Bootstrap istisnasını kaldırıp kök kimliğini UID ile sabitleyin; panel ve PHP kimlik çözümünü aynı değere bağlayın.
4. **Orta — “Başvuru ve tüm notları sil” işlemi eksik silme yapıyor.**  
   **Konum:** [basvurular.ts:219](C:/dev/umrerehberim-web/site/src/yonetim/basvurular.ts:219), [firebase.ts:176](C:/dev/umrerehberim-web/site/src/yonetim/firebase.ts:176), [LeadService.php:211](C:/dev/umrerehberim/server/umre-api/src/LeadService.php:211).  
   **Sorun:** Yalnız `leads/{id}` siliniyor. Olay alt koleksiyonu, ilişkili e-postalar ve sunucudaki belge dosyası temizlenmiyor.  
   **Neden önemli:** Kullanıcıya tam silme bildirildiği hâlde kişisel veriler kalıyor. Bekleyen e-posta, başvuru silindikten sonra da gönderilebilir.  
   **Düzeltme:** Yetkili PHP silme işlemiyle ilişkili kayıtları ve dosyayı temizleyin, bekleyen gönderimleri iptal edin; tamamlanınca başarı gösterin.
5. **Orta — 60 dakikalık oturum sınırı yalnız mevcut sayfanın sayacına bağlı.**  
   **Konum:** [main.ts:176](C:/dev/umrerehberim-web/site/src/yonetim/main.ts:176), [firebase.ts:98](C:/dev/umrerehberim-web/site/src/yonetim/firebase.ts:98), [Api.php:362](C:/dev/umrerehberim/server/umre-api/src/Api.php:362).  
   **Sorun:** Son etkinlik zamanı bellekte; yenilemede sıfırlanıyor. Firestore’da oturum yaşı denetlenmiyor; yayın uç noktası da mevcut `maxAuthAge` kontrolünü kullanmıyor.  
   **Neden önemli:** Yenileme, askıya alınmış sekme veya doğrudan istemci kullanımı, ilan edilen süre sınırını aşabilir.  
   **Düzeltme:** Son etkinliği oturum boyunca koruyup açılışta/sekme dönüşünde kontrol edin. Hassas işlemlere sunucu tarafında azami kimlik doğrulama yaşı ve yeniden giriş şartı ekleyin.
6. **Orta — Demo ekranından çıkış, önceki canlı oturumu kapatmıyor.**  
   **Konum:** [main.ts:28](C:/dev/umrerehberim-web/site/src/yonetim/main.ts:28), [main.ts:179](C:/dev/umrerehberim-web/site/src/yonetim/main.ts:179), [demo.ts:141](C:/dev/umrerehberim-web/site/src/yonetim/demo.ts:141).  
   **Sorun:** Canlı oturum açılmış sekmede `?demo`ya geçilince canlı oturum kalıcılığı korunuyor; demo hareketsizlik çıkışını çalıştırmıyor. Demo “Çıkış” işlemi yalnız sayfayı yeniliyor.  
   **Neden önemli:** Personel çıkış yaptığını düşünürken aynı sekmeden gerçek panele dönüldüğünde önceki canlı oturum yeniden açılabilir.  
   **Düzeltme:** Demo geçişi ve çıkışında canlı oturumu açıkça sonlandırın veya demoyu ayrı kökende çalıştırın.
7. **Orta — E-posta gönderiminde kullanıcı bazlı kota yok.**  
   **Konum:** [firestore.rules:1197](C:/dev/umrerehberim/firestore.rules:1197), [MailQueue.php:23](C:/dev/umrerehberim/server/umre-api/src/MailQueue.php:23).  
   **Sorun:** HQ personeli doğrudan sınırsız sayıda kuyruk belgesi oluşturabiliyor. İşçi başına 20 kayıt sınırı, kullanıcı başına gönderim kotası değil.  
   **Neden önemli:** Ele geçirilmiş destek hesabı spam kuyruğu oluşturabilir; SMTP itibarını ve ortak Firebase kotasını tüketebilir.  
   **Düzeltme:** Kuyruğa alma işlemini PHP’de kullanıcı/zaman kotasıyla sınırlandırın; günlük gönderim tavanı ve yinelenen gönderim koruması uygulayın.
8. **Orta — İşlem geçmişi zorunlu ve güvenilir bir denetim kaydı değil.**  
   **Konum:** [firestore.rules:1169](C:/dev/umrerehberim/firestore.rules:1169), [firestore.rules:1187](C:/dev/umrerehberim/firestore.rules:1187), [firestore.rules:1226](C:/dev/umrerehberim/firestore.rules:1226), [basvurular.ts:203](C:/dev/umrerehberim-web/site/src/yonetim/basvurular.ts:203).  
   **Sorun:** Başvuru değişikliği olay kaydı olmadan yapılabilir. Görünen yazan adı serbest metindir; içerik kaydında zaman ve yazan UID’si isteğe bağlıdır.  
   **Neden önemli:** Yetkili kullanıcı iz bırakmadan durum değiştirebilir veya arayüzde başka kişinin adıyla kayıt gösterebilir. Olay UID’sinin doğrulanması olumlu, ancak ekranda gösterilmiyor.  
   **Düzeltme:** Kritik değişiklikler için sunucunun ürettiği değiştirilemez denetim kaydı tutun; kimlik/zaman alanlarını zorunlu yapın, adı doğrulanmış UID’den çözün.
9. **Orta — GitHub Pages yayınında panelin güvenlik başlıkları taşınmıyor.**  
   **Konum:** [gh_pages.mjs:15](C:/dev/umrerehberim-web/tool/gh_pages.mjs:15), [site-yayin.yml:51](C:/dev/umrerehberim-web/.github/workflows/site-yayin.yml:51), [htaccess.tpl:55](C:/dev/umrerehberim-web/site/src/htaccess.tpl:55).  
   **Sorun:** Akış paneli de kopyalıyor, fakat `.htaccess` kaldırılıyor. Panel HTML’sinde CSP karşılığı bulunmuyor.  
   **Neden önemli:** Plesk için tanımlanan CSP, çerçeveleme ve önbellek korumalarının Pages yayınında uygulanacağı varsayılamaz.  
   **Düzeltme:** Canlı personel panelini gerekli başlıkları uygulayan kökende yayınlayın. Pages kopyasında yalnız demo sunun veya canlı paneli hariç tutun.
10. **Orta — Ayrı ve kısıtlı web API anahtarı hazırlığı tamamlanmış görünmüyor.**  
    **Konum:** [config.ts:66](C:/dev/umrerehberim-web/site/src/config.ts:66).  
    **Sorun:** Web anahtarı mobil uygulamanın Firebase seçeneklerinde de bulunuyor; ayrı web anahtarı ve referrer kısıtı yorumda yapılacak iş olarak belirtilmiş. Konsoldaki gerçek kısıtlar doğrulanamadı.  
    **Neden önemli:** Ortak anahtar, platform bazında kısıtlama ve bağımsız değiştirmeyi zorlaştırır. Anahtarın açık olması tek başına veri erişim açığı değildir.  
    **Düzeltme:** Ayrı web anahtarı oluşturup gereken API ve uygulama kısıtlarını doğrulayın. Panelin `no-referrer` politikasıyla referrer kısıtının birlikte çalışmasını da sınayın.
11. **Düşük — Dahili yayın notları herkese açık okunabiliyor.**  
    **Konum:** [firestore.rules:1219](C:/dev/umrerehberim/firestore.rules:1219), [firebase.ts:343](C:/dev/umrerehberim-web/site/src/yonetim/firebase.ts:343).  
    **Sorun:** Herkese açık içerik kuralı `_yayin` belgesini de kapsıyor; serbest yayın notu, personel adı ve UID’si dışarıdan okunabilir.  
    **Neden önemli:** Yayın notuna yazılan dahili bilgi veya kişisel veri istemeden açıklanabilir.  
    **Düzeltme:** Yayın kayıtlarını özel koleksiyona taşıyın; halka açık belgelerde yalnız yayımlanacak içerik bulunsun.
İncelenen XSS ve yerel panel yollarında şu korumalar mevcut:
- **Başvuru, e-posta ve içerik ekranları:** [ui.ts:24](C:/dev/umrerehberim-web/site/src/yonetim/ui.ts:24) metin düğümü oluşturuyor; değerler `value` ile atanıyor. Dış verinin çalıştırılabilir HTML’ye dönüştüğü yol saptamadım. E-posta gövdesi de [SmtpMailer.php:129](C:/dev/umrerehberim/server/umre-api/src/SmtpMailer.php:129) üzerinden düz metin gönderiliyor.
- **Yerel Markdown önizlemesi:** [panel.html:292](C:/dev/umrerehberim-web/tool/admin/panel.html:292) HTML karakterlerini kaçırdıktan sonra sabit etiketler üretiyor. Mevcut `innerHTML` kullanımında doğrudan XSS saptamadım.
- **Demo:** `?demo` canlı veri katmanını başlatmıyor; canlı Firestore yetkisini aşan yol saptamadım. Yukarıdaki oturum karışıklığı bundan ayrı.
- **Yerel ağ ve yol geçişi:** [sunucu.mjs:289](C:/dev/umrerehberim-web/tool/admin/sunucu.mjs:289) yalnız loopback dinliyor; [Host/başlık denetimleri](C:/dev/umrerehberim-web/tool/admin/sunucu.mjs:220) ve [dosya izin listeleri](C:/dev/umrerehberim-web/tool/admin/sunucu.mjs:122) doğrudan LAN erişimini ve kullanıcı girdisiyle dizin dışına çıkmayı engelliyor.
- **Plesk şablonu:** CSP’de `unsafe-inline`/`unsafe-eval` yok; HSTS, `nosniff`, çerçeveleme yasağı ve panel için `no-store` tanımlı. Sunucuda gerçekten uygulanmaları ayrıca doğrulanmalı.
## İlk yapılacaklar
1. Firestore’da devre dışı hesapların bütün personel yetkilerini kesin.
2. Muhasebenin `settlements` yazma/silme yetkisini sözleşmeyle uyumlu hâle getirin.
3. Kök hesabı e-posta yerine UID ile sabitleyin.
4. Başvuru silmeyi dosya, olaylar ve e-posta kuyruğunu kapsayan PHP işlemi yapın.
5. Canlı panelin yayın kökenini, güvenlik başlıklarını ve ayrı web anahtarını birlikte doğrulayın.
