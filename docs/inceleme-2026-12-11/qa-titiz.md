# Yönetim paneli inceleme raporu
Build, test veya dosya değişikliği yapılmadı. İnceleme, panel kodu ile sözleşme ve Firestore kuralları karşılaştırılarak yapıldı.
## Bulgular
1. **Yüksek — Toplu durum değişikliği tekrar çalıştırılabilir.** [basvurular.ts:331](C:/dev/umrerehberim-web/site/src/yonetim/basvurular.ts:331)  
   Toplu işlem sürerken durum seçicisi devre dışı bırakılmıyor. Çift tıklama veya kısmi ağ hatasından sonra tekrar deneme, aynı başvuruya birden çok geçmiş olayı yazabilir. İşlem bitene kadar kontrolü kilitleyin; kısmi başarısızlıkta hangi kayıtların güncellendiğini belirtin.
2. **Yüksek — Başvuru durum düğmeleri çift yazıma açık.** [basvurular.ts:177](C:/dev/umrerehberim-web/site/src/yonetim/basvurular.ts:177)  
   Düğmeler `async` işlem sırasında kilitlenmiyor. Hızlı tekrarlı tıklamalar aynı durum olayı için birden fazla geçmiş kaydı oluşturabilir. İstek sürerken durum düğmelerini devre dışı bırakın.
3. **Yüksek — İçerik okuma hatası boş veri gibi ele alınıp kayda izin veriyor.** [bolumler.ts:550](C:/dev/umrerehberim-web/site/src/yonetim/bolumler.ts:550), [bolumler.ts:622](C:/dev/umrerehberim-web/site/src/yonetim/bolumler.ts:622)  
   Okuma başarısız olsa da varsayılan metinlerle düzenleyici kuruluyor; kaydetme öncesi sürüm kontrolü de hatayı `null` kabul ediyor. Ağ hatasında ya da yetki reddinde kullanıcı görmediği mevcut metinlerin üzerine yazabilir. Okuma başarısızlığında düzenlemeyi/kaydetmeyi durdurun; sürüm kontrolü hatasını da kaydetme engeli sayın.
4. **Yüksek — Demo kipinde çıkış yeniden demo oturumu açıyor.** [demo.ts:141](C:/dev/umrerehberim-web/site/src/yonetim/demo.ts:141), [main.ts:25](C:/dev/umrerehberim-web/site/src/yonetim/main.ts:25)  
   Çıkış sayfayı yeniden yüklüyor, ancak `?demo` adresi korunuyor ve panel demo oturumunu otomatik başlatıyor. Demo çıkışında parametreyi kaldırın veya giriş ekranına yönlendirin.
5. **Orta — Listelerde sınır aşımı sessiz ve sayfalama yok.** [firebase.ts:151](C:/dev/umrerehberim-web/site/src/yonetim/firebase.ts:151), [firebase.ts:220](C:/dev/umrerehberim-web/site/src/yonetim/firebase.ts:220), [firebase.ts:247](C:/dev/umrerehberim-web/site/src/yonetim/firebase.ts:247), [bolumler.ts:350](C:/dev/umrerehberim-web/site/src/yonetim/bolumler.ts:350)  
   Başvurular 1000, e-postalar 300, silme talepleri 500, gelir kayıtları 2000 ve hak edişler 1000 kayıtla sınırlı. Gelir ekranı sınıra ulaştığını gösteriyor; diğer listelerde kullanıcı eski kayıtların eksik olduğunu anlayamayabilir. Sayfalama ekleyin veya sınır bilgisini ve daha fazla kayıt olduğunu açıkça gösterin.
6. **Orta — Tarih alanı eksik belgeler canlı listelerden düşebilir.** [firebase.ts:151](C:/dev/umrerehberim-web/site/src/yonetim/firebase.ts:151), [firebase.ts:220](C:/dev/umrerehberim-web/site/src/yonetim/firebase.ts:220)  
   `orderBy('created_at')` kullanan sorgular, bu alanı olmayan belgeleri sonuçlara dahil etmez. Eksik/tarih dönüşümü bozuk kayıtlar panelde görünmez. Eksik tarihli kayıtları ayrıca sorgulama veya veri doğrulama/uyarı yolu ekleyin.
7. **Orta — Hesap silme ekranı başvuru verisi gelmeden “boş” gösterebilir.** [bolumler.ts:153](C:/dev/umrerehberim-web/site/src/yonetim/bolumler.ts:153)  
   Web talepleri `leads` dinleyicisinin verisi hazır olmadan çiziliyor. Dinleyici ağ veya izin hatası verirse ekran “Açık web talebi yok” durumunda kalabilir. `leadsHazir` değilken yükleniyor gösterin; dinleyici hatasını bu bölüme de taşıyın.
8. **Orta — Genel bakışta ayar/yayın okuma hataları gerçek durum gibi görünebilir.** [bolumler.ts:96](C:/dev/umrerehberim-web/site/src/yonetim/bolumler.ts:96), [bolumler.ts:103](C:/dev/umrerehberim-web/site/src/yonetim/bolumler.ts:103)  
   Hatalar `null` değerine çevrildiği için ayarlara erişilemediğinde site “Yayında”, yayın bilgisi okunamadığında ise yayın satırı yokmuş gibi gösterilebilir. “Durum alınamadı” mesajı gösterin ve yeniden deneme sunun.
9. **Orta — Tarihler cihaz saat dilimine göre değişiyor.** [ui.ts:77](C:/dev/umrerehberim-web/site/src/yonetim/ui.ts:77), [bolumler.ts:113](C:/dev/umrerehberim-web/site/src/yonetim/bolumler.ts:113), [firebase.ts:376](C:/dev/umrerehberim-web/site/src/yonetim/firebase.ts:376)  
   `tr-TR` biçimi tarih gösterimini Türkçeleştiriyor ama saat dilimini sabitlemiyor; ay başı gelir sorgusu da tarayıcının yerel ayını kullanıyor. Türkiye dışındaki cihazlarda sınır günler farklı sonuç verebilir. Panel raporlarında `Europe/Istanbul` kullanın ve ay sınırlarını aynı saat dilimiyle hesaplayın.
10. **Düşük — Demo adresi sözleşmeyle uygulama arasında farklı.** [YONETIM_SOZLESME.md:153](C:/dev/umrerehberim-web/docs/YONETIM_SOZLESME.md:153), [main.ts:25](C:/dev/umrerehberim-web/site/src/yonetim/main.ts:25)  
    Sözleşme `/#demo` derken panel `?demo` parametresini arıyor. Belgelenen adres canlı Firebase girişini açabilir. Sözleşmeyi ve demo bağlantısını aynı biçime getirin.
## Demo verisiyle bölüm kontrolü
Demo, başvurular, e-posta kuyruğu, silme talepleri, paketler, satışlar ve hak edişler için örnek kayıt sağlıyor; içerik düzenleyicisi varsayılan metinlerle açılıyor. Normal dolu ekranları incelemek için yeterli. Ancak boş liste, ağ hatası ve `permission-denied` durumlarını üretmiyor; ayrıca kısa/normal uzunlukta metinler ağırlıkta. Bu nedenle hata ve sınır durumları demoyla doğrulanamıyor. Arapça metin alanları `rtl` olarak ayarlanmış; yönetim arayüzünün kendisi sözleşmeye uygun biçimde Türkçe.
320 px genişlikte paket kartları için kullanılan 300 px asgari sütun genişliği yatay taşmaya yol açabilir: [yonetim.css:262](C:/dev/umrerehberim-web/site/src/yonetim/yonetim.css:262). Mobilde daha dar bir asgari genişlik veya tek sütun kuralı kullanın.
## Bu panel için test senaryoları
1. `super_admin`, `yonetici`, `destek` ve `muhasebe` rolleriyle menü görünürlüğü ve doğrudan bölüm bağlantısı.
2. Girişte yanlış parola, ağ hatası, çok deneme ve yetkisiz rol yanıtları.
3. Başvurular yüklenirken boş liste, dinleyici hatası ve izin reddi.
4. `created_at` eksik veya bozuk başvurunun listelenmesi/uyarılması.
5. Durum güncellemesinde çift tıklama ve başarısız isteği yeniden deneme.
6. Toplu durum güncellemesinde çift tıklama ve işlem ortasında kısmi hata.
7. 1000’den fazla başvuru, 300’den fazla e-posta ve 500’den fazla silme talebinde kayıtların tamamlığının bildirilmesi.
8. Hesap silme ekranında başvurular henüz yüklenmemişken doğru yükleniyor durumu.
9. İçerik yükleme hatası veya izin reddinde kaydetmenin engellenmesi.
10. İçerik sürüm çakışması ve sürüm kontrolü ağ hatasının kaydı durdurması.
11. TR/EN/AR içerik alanları, boş çeviri, uzun metin ve Arapça RTL düzeni.
12. Gelir ekranında 2000 kayıt sınırı ve eksik paket fiyatı durumu.
13. Türkiye saat dilimi dışında ay başı/sonu gelir sorgusu ve CSV tarih adı.
14. 320 px mobil görünümde paket kartı, üç dil alanı, tablo kaydırma ve menü aç/kapat.
15. Demo kipinde tüm bölümler, örnek kayıtlarla düzenleme akışı ve çıkış davranışı.
## İlk yapılacaklar
1. İçerik okuma veya sürüm kontrolü başarısızsa kaydı engelleyin.
2. Tekli ve toplu başvuru durum değişikliklerine işlem kilidi ekleyin.
3. Demo çıkışının `?demo` adresinde tekrar oturum açmasını düzeltin.
4. Liste sınırlarını görünür kılın ve sayfalama planlayın.
5. Hesap silme ekranında yükleniyor, boş ve hata durumlarını ayırın.
