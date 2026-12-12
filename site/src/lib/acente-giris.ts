// Acenteye özel giriş adresi: kasvia.app/<slug>/ → acentenin logosuyla acente paneli girişi.
// Veri: Firestore acente_girisleri/{slug} (herkese açık okuma; yazma isGlobal, uygulama deposu kuralları).
// Derlemede tool/firestore_aktar.mjs → src/data/acente-girisleri.json → src/pages/[acente]/index.astro.
// Yönetim > Acenteler formu adresi buradaki kurallarla denetler. Plan: docs/PANEL_PLAN.md
export type AcenteGiris = { agency_id: string; ad: string; logo: string };

export const SLUG_DESENI = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;

/** Sitenin kendi adresleriyle ve sistem yollarıyla çakışamaz. */
export const AYRILMIS = new Set([
  'tr', 'en', 'ar', 't', 'yonetim', 'acente-paneli', 'acente', 'esnaf', 'rehber', 'destek', 'paketler', 'ozellikler',
  'hakkimizda', 'hesap-silme', 'full-umre', 'yasal', 'img', 'api', 'www', 'panel', 'admin', 'giris', 'login', 'kasvia',
  'isletme', 'sitemap', 'robots', 'favicon', 'bakim', 'yayin', 'assets', '404', 'umre', 'hac',
]);

/** Ad → önerilen adres ("Hekzapot Turizm" → "hekzapot-turizm"). */
export function slugOner(ad: string) {
  const tr: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', i: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };
  return ad
    .toLocaleLowerCase('tr')
    .replace(/[çğıiöşüâîû]/g, (h) => tr[h] ?? h)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
}

/** Geçersizse Türkçe açıklama, geçerliyse ''. */
export function slugHatasi(s: string) {
  if (!s) return '';
  if (!SLUG_DESENI.test(s)) return 'Adres 3–40 karakter olmalı; yalnız küçük harf (Türkçe karakter yok), rakam ve tire. Tireyle başlayıp bitemez.';
  if (AYRILMIS.has(s)) return 'Bu adres sitenin kendi sayfalarından biri; başka bir adres seçin.';
  return '';
}
