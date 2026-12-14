# surre.app

Surre web sitesinin deposu.

- `web` dalı: site kaynağı (Astro). Push edilince `site-yayin.yml` derleyip `gh-pages`'e yayınlar.
- `gh-pages` dalı: derlenmiş site → https://muhammed2940.github.io/surre.app/
- `main` dalı: yalnız zamanlanmış yayın iş akışı (`.github/workflows/site-zamanli.yml`); GitHub zamanlı
  iş akışlarını yalnız varsayılan dalda çalıştırdığı için burada durur.

Mobil uygulama ayrı depoda: https://github.com/Muhammed2940/surre
Bu dalda daha önce uygulamanın eski bir kopyası vardı; geçmişte duruyor.
