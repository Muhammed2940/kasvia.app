# Yönetim paneli: üç tasarım seçeneği

> **Karar (2026-12-12, sahip):** D seçildi ve panele uygulandı (`site/src/yonetim/`), INCELEME.md bulgularıyla birlikte.

Her seçenekte iki ekran var (`<harf>-genel.html`, `<harf>-basvurular.html`), 1440×900 için. Üçünde de aynı örnek
veri kullanılıyor (kişiler ve firmalar uydurma). Dosyalar çift tıklayınca açılır. Adresin sonuna `#rtl` eklenirse
düzen sağdan sola döner (metinler Türkçe kalır).

Yazı tipi: taslaklar sistemde yüklü Roboto'yu, yoksa Segoe UI'yi kullanır; gerçek panel yerel Roboto'yu zaten yüklüyor.

## A — Sade ve ferah
**Fikir:** Bugünkü panelin olgunlaşmış hâli. Beyaz sol menü, açık yeşil zemin, bol boşluk; ayrıntı çekmece yerine sabit sağ panel.
**Renkler:** zemin `#F3F8F4` · kart `#FFFFFF` · ana `#235347` · metin `#0B2B26` · ikincil `#55706A` · seçili `#DAF1DE` · çizgi `#E1ECE5` · altın nokta `#C6993B`
**Yazı:** 26 başlık / 34 sayı / 16 kart başlığı / 14 gövde / 13 yardımcı / 12 alt satır. Köşe 11 (düğme), 18 (kart).
**Artı:** Mevcut koda en yakın, en az iş ve en az risk. Yeni personel hemen alışır.
**Eksi:** Yoğunluk düşük (listede 11 satır). Marka karakteri zayıf; herhangi bir panele benzeyebilir.

## B — Kurumsal koyu menü
**Fikir:** Antrasitten zümrüte inen menü, krem zemin, altın vurgu, serif başlıklar. Uygulamanın Rıhven renklerini panele taşır.
**Renkler:** menü `#181A18` → `#0B2B26` · zemin `#F6F5F0` · ana `#163832` · altın `#C6993B` · koyu altın (yazı) `#8A6A24` · açık altın `#E2C27F` · uyarı/silme `#6E1823` · çizgi `#E5E1D5`
**Yazı:** serif (Merriweather, yoksa Georgia) 21 başlık / 32 sayı / 14 kart başlığı; gövde Roboto 14 / 12; büyük harf etiket 11. Köşe 7 (düğme), 10 (kart).
**Artı:** Uygulama ve siteyle en güçlü marka bağı; menü ile içerik net ayrışır.
**Eksi:** Koyu bloklar ve altın göz yorabilir. Panele Merriweather ve Arapça başlık için Amiri eklenmeli (depoda var, panel yüklemiyor).

## C — Divan: iş kuyruğu
**Fikir:** Sol menü yok; iki katlı üst gezinme. Genel bakış "sırada ne var" sorusuna cevap verir: durum akışı, satır içi eylemli kuyruk, tür × durum tablosu. Listede durum süzgeci sayılı şerit, Telefon ve Sorumlu sütunları görünür.
**Renkler:** üst `#051F20` · zemin `#F6F5F0` · ana `#235347` · altın `#C6993B` · acil/yeni `#6E1823` · seçili `#DAF1DE` · çizgi `#E3E0D5` · ısı tonları `#EAF5EC` → `#95C5A2`
**Yazı:** 18 başlık / 28 sayı / 14 ad / 13 gövde / 12–11 alt satır. Köşe 8 (düğme), 12 (kart).
**Artı:** Genişliğin tamamı veriye kalır (8 sütun, 12 satır); gün boyu başvuru işleyen destek personeli için en hızlısı.
**Eksi:** En çok geliştirme isteyen seçenek. 13 px yoğunluk herkese uymaz; Arapça harfler bu boyda küçük kalır. 1280 px altında ayrıca tasarlanmalı.

## Önerim
**A'nın iskeleti + C'nin genel bakışındaki iş kuyruğu.** A en düşük riskle hataları (sabit panel, kontrast, seçili satır)
çözer; kuyruk da günlük işi hızlandırır. Marka vurgusu istenirse B'den yalnız altın okunmadı çizgisi ve krem zemin alınabilir.

## Uygulamaya geçerken dikkat
- **"Son işlemler" bugün hazır veri değil:** olaylar her başvurunun altında (`leads/{id}/olaylar`). Ortak akış için `collectionGroup` sorgusu, dizin ve kural değişikliği gerekir (önce `docs/YONETIM_SOZLESME.md`). Paket, içerik ve yayın kayıtları ayrı yerlerden toplanır. İlk sürümde listedeki `son_islem` alanı kullanılabilir.
- **Yeni özellikler:** C'deki `Ctrl K` araması ve klavye kısayolları ile üç seçenekteki sayfalama bugün panelde yok.
- **Roller:** muhasebe yalnız Genel bakış ve Gelir'i görür; destek Satış ve Site bölümlerini görmez. Menü ve hızlı eylemler role göre süzülmeli (taslaklar süper admin görünümü).
- **Boş, yükleniyor, hata ve mobil görünümler** taslaklarda yok; seçilen yön için ayrıca çizilmeli.

## D (A + C) — Ferah iş kuyruğu
**Nereden ne alındı:** A'dan açık renk sol kenar menü, zümrüt yeşili vurgular, 18 px köşeli beyaz kartlar, rahat boşluklar ve sabit sağ ayrıntı paneli; C'den üst çubukta `Ctrl K` arama ve kullanıcı alanı, hızlı eylem düğmeleri, renkli üst çizgili durum sayaçları, `Üzerime al` / `Aç` düğmeli bekleme kuyruğu, tür × durum ısı tablosu ve durum süzgeç şeridi.
**Palet:** zemin `#F3F8F4` · kart/menü/üst `#FFFFFF` · ana `#235347` · koyu `#163832` · metin `#0B2B26` · ikincil `#55706A` · seçili `#DAF1DE` / `#EAF6ED` · çizgi `#E1ECE5` · üst çizgiler `#C6993B`, `#2B6CB0`, `#5B4B9E`, `#235347` · ısı `#EAF5EC` → `#95C5A2`.
**Denge:** 1440×900 görünümde C'nin günlük iş hızı A'nın okunaklı 14 px tipografisiyle birleştirildi; genel bakışta ana odak bekleyen başvurular tutuldu.
