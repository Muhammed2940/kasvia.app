# Yönetim paneli tasarım incelemesi (11 Aralık 2026)

Yöntem: kod okuması (`site/src/yonetim/`, `site/src/pages/yonetim/index.astro`) ve klasördeki
`gorseller/mevcut-*.png` ekran görüntüleriyle karşılaştırma. Panel etkileşimli olarak denenmedi (mobil, hata ve RTL
bulguları koddan); kontrast oranları renk kodlarından hesaplandı. Satır numaraları inceleme anındaki dosyalara göredir.
Dosya yolları `site/src/yonetim/` altındadır. Maddeler önem sırasındadır.

**Sağlam olanlar:** renkler CSS değişkeninde, durum rozetleri her zaman etiketli, `:focus-visible` ve
`prefers-reduced-motion` düşünülmüş, kaydedilmemiş değişiklik uyarısı var, metinler tutarlı Türkçe.

## Hatalar ve engeller
1. **Başvurular yüklenemezse dönen simge hiç durmuyor.** `baglam.ts:38-44` hatada `leadsHazir`'ı değiştirmiyor; `basvurular.ts:287-290` ve `bolumler.ts:43` yükleniyor göstermeyi sürdürüyor. Yalnız birkaç saniyelik bir bildirim çıkıyor. Kalıcı hata kutusu ve "Tekrar dene" gerekli.
2. **Hata ile boş durum aynı görünüyor.** `ui.ts:229` `bos()` ikisinde de kullanılıyor (`bolumler.ts:151, 225, 356, 711`). Hata için ikonlu, renkli, yeniden deneme düğmeli ayrı bileşen olmalı.
3. **Soluk metin kontrastı yetersiz.** `yonetim.css:14` `--soluk #6f8a81` beyazda 3,7:1, zeminde 3,5:1 (AA 4,5 ister). 11–13 px tablo başlığı, e-posta alt satırı ve ipuçlarında kullanılıyor (`:170, :181, :143`). Öneri: `#55706a`.
4. **Sağdan sola düzende bozulacak yerler.** Fiziksel yön kullanılmış: zaman çizelgesi dolgusu (`yonetim.css:234`), okunmadı çizgisi (`:177`), mobil menü konumu ve kaydırması (`:328`), çekmece gölgesi ve animasyonu (`:218-219`), anahtar topuzu `translateX(20px)` (`:311`, RTL'de yuvadan taşar).
5. **Arapça kullanan personel için altyapı yok.** `pages/yonetim/index.astro:16` sabit `lang="tr"`, dil/yön seçimi yok. Başvurandan gelen ad, firma ve mesaj `dir="auto"` / `<bdi>` olmadan basılıyor (`basvurular.ts:232, 316-318`); Arapça metinde noktalama ve telefon sırası karışabilir. Arapça yazı tipi yalnız `[dir='rtl']` öğelere uygulanıyor (`yonetim.css:135`).

## Gezinme ve akış
6. **Listeden tıklayınca kayıt açılmıyor.** Genel bakıştaki başvuru satırı yalnız tür sekmesine gidiyor (`bolumler.ts:62`); e-postadaki "Başvuruya git" ise süzgeçsiz listeye (`bolumler.ts:748`). İlgili başvurunun ayrıntısı açılmalı.
7. **"Son başvurular" iş listesi değil.** `bolumler.ts:48` kapanmış ve olumsuz olanlar dahil son 8 kaydı gösteriyor. Bekleyenler (yeni, inceleniyor) öne alınmalı; son işlemler ve hızlı eylemler de yok.
8. **Ayrıntı çekmecesi listeyi örtüyor.** `ui.ts:194-224`: arka plan listeyi kapatıyor, seçili satır işaretlenmiyor, sıradaki kayda geçmek için kapatıp yeniden açmak gerekiyor. Geniş ekranda yan panel daha uygun.
9. **Çekmece ve pencerede odak yönetimi eksik.** Çekmece açılınca odak içeri alınmıyor, kapanınca geri verilmiyor, adlandırılmamış (`ui.ts:211-222`); pencerede odak tuzağı yok (`ui.ts:165-175`).
10. **Mobil menü zor kapanıyor.** Karartma bir `box-shadow` (`yonetim.css:329`), tıklamayı yakalamıyor; Esc ve `aria-expanded` yok (`main.ts:95`). Üst çubukta bölüm adı bulunmuyor (`main.ts:106`).

## Tablo, form, kart
11. **Yapışkan tablo başlığı çalışmıyor.** `yonetim.css:166` yatay kaydırma kabı oluşturuyor, yüksekliği yok; `:170`'teki `sticky` sayfa kayarken başlığı tutmaz (yalnız `.yn-uzun`'da çalışır).
12. **Sıralama ve sayfalama yok.** `basvurular.ts:306-326` bütün kayıtları tek seferde çiziyor; başlıklar tıklanmıyor.
13. **Sekiz sütunlu tablo dar ekranda yalnız yana kayıyor.** `basvurular.ts:379`, `yonetim.css:166`. 960 px altında kart görünümü ya da sütun gizleme gerekli.
14. **Site metni tablosu sıkışık.** Anahtar sütunu + üç dil yan yana (`bolumler.ts:639`, `yonetim.css:295-297`); 1440 px'de dil başına yaklaşık 250 px kalıyor. Dil seçmeli ya da satır açılır görünüm daha rahat.
15. **Tıklanır ve tıklanmaz özet kartları aynı görünüyor.** `bolumler.ts:19`, `yonetim.css:95-96`: fark yalnız fare üstüne gelince.

## Renk ve tutarlılık
16. **İki durum aynı renkte.** `basvurular.ts:8-9` "İnceleniyor" ve "İletişimde" ikisi de mavi; taramada ayrışmıyor. Web silme listesinde rozete renk sınıfı hiç verilmemiş (`bolumler.ts:157`).
17. **Menüde küçük yazı kontrastı sınırda.** `yonetim.css:69` rol satırı (12 px, sage) degradenin açık ucunda (`:47`) yaklaşık 3,9:1.
18. **Köşe ve yazı ölçeği dağınık.** Yarıçap 8/10/12/14/16/18/20/24 px (`yonetim.css:85, 103, 130, 166, 246, 315`), yazı boyu 11'den 30'a on üç farklı değer. Üç yarıçap ve altı boy yeterli.
19. **Marka renkleri uygulamadan ayrışıyor.** `yonetim.css:15` altın `#b8963e` (uygulamada vurgu altını `#C6993B`); krem, antrasit, bordo hiç yok. `:117, :120, :170, :174, :192` gibi yerlerde değişken dışı sabit renkler var.
20. **Yükleniyor durumu yerleşimi zıplatıyor.** Her yerde ortada dönen simge (`ui.ts:230`), özet kartlarında "…" (`bolumler.ts:43-46`). İskelet satır/kart kullanılırsa sayfa sabit kalır.
