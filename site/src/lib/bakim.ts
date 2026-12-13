// Web bakım modu: sayfa listesi, sayfa anahtarı ve hazır bakım cümleleri.
// Firestore platform_settings/app: web_bakim (tüm site), web_bakim_sayfalar (yalnız bu sayfalar; anahtar listesi),
// web_bakim_baslik / web_bakim_mesaj ({tr,en,ar}; boşsa aşağıdaki varsayılan). Okuyan: components/BakimKontrol.astro,
// yazan: yönetim paneli > Destek ve bakım. Panel (/yonetim/, /acente-paneli/) ve Aile Takibi (/t/) etkilenmez.

export type UcDilMetin = { tr: string; en: string; ar: string };

/** Sayfa bazlı bakıma alınabilen sayfalar. Anahtar, dil öneki olmayan yolun ilk parçası (bkz. bakimAnahtari). */
export const BAKIM_SAYFALARI: { id: string; ad: string; yol: string }[] = [
  { id: 'anasayfa', ad: 'Ana sayfa', yol: '/' },
  { id: 'ozellikler', ad: 'Özellikler', yol: '/ozellikler/' },
  { id: 'paketler', ad: 'Paketler', yol: '/paketler/' },
  { id: 'full-umre', ad: 'Full Umre', yol: '/full-umre/' },
  { id: 'acente', ad: 'Acenteler için', yol: '/acente/' },
  { id: 'esnaf', ad: 'Esnaf / işletmeler', yol: '/esnaf/' },
  { id: 'rehber', ad: 'Rehber (gezilecek yerler)', yol: '/rehber/' },
  { id: 'rehber-basvuru', ad: 'Rehber başvurusu', yol: '/rehber/basvuru/' },
  { id: 'destek', ad: 'Destek', yol: '/destek/' },
  { id: 'hakkimizda', ad: 'Hakkımızda', yol: '/hakkimizda/' },
  { id: 'hesap-silme', ad: 'Hesap silme', yol: '/hesap-silme/' },
  { id: 'yasal', ad: 'Yasal metinler', yol: '/yasal/' },
];

/** Dil öneki olmayan yoldan ('/rehber/kuba/') sayfa anahtarı. Rehber başvurusu rehber sayfalarından ayrı yönetilir. */
export function bakimAnahtari(yalin: string): string {
  const p = yalin.split(/[/#?]/).filter(Boolean);
  if (!p.length) return 'anasayfa';
  if (p[0] === 'rehber' && p[1] === 'basvuru') return 'rehber-basvuru';
  return p[0];
}

/** Mesaj boş bırakılırsa gösterilen metin (tüm site / tek sayfa). */
export const BAKIM_VARSAYILAN: Record<'site' | 'sayfa', { baslik: UcDilMetin; mesaj: UcDilMetin }> = {
  site: {
    baslik: { tr: 'Kısa bir bakımdayız', en: 'We are briefly under maintenance', ar: 'الموقع قيد الصيانة' },
    mesaj: {
      tr: 'Sitemiz kısa bir bakımda, birazdan döneceğiz. Uygulama çalışmaya devam ediyor.',
      en: 'Our website is under brief maintenance and will be back shortly. The app keeps working.',
      ar: 'موقعنا في صيانة قصيرة وسيعود قريبًا. التطبيق يعمل كالمعتاد.',
    },
  },
  sayfa: {
    baslik: { tr: 'Bu sayfa bakımda', en: 'This page is under maintenance', ar: 'هذه الصفحة قيد الصيانة' },
    mesaj: {
      tr: 'Bu sayfa kısa bir bakımda, birazdan döneceğiz. Sitenin diğer sayfaları ve uygulama çalışmaya devam ediyor.',
      en: 'This page is under brief maintenance and will be back shortly. The rest of the site and the app keep working.',
      ar: 'هذه الصفحة في صيانة قصيرة وستعود قريبًا. بقية الموقع والتطبيق يعملان كالمعتاد.',
    },
  },
};

/** Paneldeki hazır cümleler: seçilince başlık ve mesaj alanlarını üç dilde doldurur, sonra elle değiştirilebilir. */
export const BAKIM_HAZIR: { ad: string; baslik: UcDilMetin; mesaj: UcDilMetin }[] = [
  { ad: 'Kısa bakım (site)', ...BAKIM_VARSAYILAN.site },
  { ad: 'Kısa bakım (sayfa)', ...BAKIM_VARSAYILAN.sayfa },
  {
    ad: 'Yenileniyor',
    baslik: { tr: 'Yenileniyoruz', en: 'We are renewing', ar: 'نقوم بالتجديد' },
    mesaj: {
      tr: 'Bu bölümü sizin için yeniliyoruz. Kısa süre sonra yeni hâliyle burada olacak.',
      en: 'We are renewing this section for you. It will be back shortly with a fresh look.',
      ar: 'نقوم بتجديد هذا القسم من أجلكم. سيعود قريبًا بحلّة جديدة.',
    },
  },
  {
    ad: 'Planlı bakım',
    baslik: { tr: 'Planlı bakım çalışması', en: 'Scheduled maintenance', ar: 'صيانة مجدولة' },
    mesaj: {
      tr: 'Planlı bir bakım çalışması yapıyoruz. Anlayışınız için teşekkür ederiz; uygulama çalışmaya devam ediyor.',
      en: 'We are carrying out scheduled maintenance. Thank you for your patience; the app keeps working.',
      ar: 'نقوم بأعمال صيانة مجدولة. شكرًا لتفهمكم؛ التطبيق يعمل كالمعتاد.',
    },
  },
  {
    ad: 'Başvurulara ara verildi',
    baslik: { tr: 'Başvurulara kısa bir ara', en: 'Applications briefly paused', ar: 'توقف مؤقت لاستقبال الطلبات' },
    mesaj: {
      tr: 'Başvuru alımına kısa bir süre ara verdik. Lütfen daha sonra tekrar deneyin ya da Destek sayfasından bize ulaşın.',
      en: 'We have briefly paused accepting applications. Please try again later or reach us via the Support page.',
      ar: 'أوقفنا استقبال الطلبات لفترة قصيرة. يرجى المحاولة لاحقًا أو التواصل معنا عبر صفحة الدعم.',
    },
  },
  {
    ad: 'Çok yakında',
    baslik: { tr: 'Çok yakında', en: 'Coming soon', ar: 'قريبًا جدًا' },
    mesaj: {
      tr: 'Bu bölüm çok yakında hizmetinizde.',
      en: 'This section will be available very soon.',
      ar: 'سيكون هذا القسم متاحًا قريبًا جدًا.',
    },
  },
];
