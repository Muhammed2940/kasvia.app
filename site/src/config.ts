// Sitenin TEK ayar dosyası. Alan adı belli olunca yalnız ALAN değişir.
// Gizli bilgi (anahtar, şifre, servis hesabı) buraya GİRMEZ: bu dosya tarayıcıya giden koda da girer.
// Elle değişen değerler (alan adı, mağaza, şirket, destek, yasal tarih) data/ayarlar.json'da:
// admin panelinden (npm run admin) düzenlenir.
import ayarlar from './data/ayarlar.json';
import magazaVeri from './data/magaza.json';

const panelMagaza = magazaVeri as { play?: string; appStore?: string };

/** Alan adı yer tutucusu. Örn. 'umrerehberim.com' */
export const ALAN: string = ayarlar.ALAN;

export const SITE_URL = `https://www.${ALAN}`;
export const API_URL = `https://api.${ALAN}`;

/**
 * Aile Takibi veri kaynağı. 'firebase' (ara mod): tarayıcı konumu doğrudan Realtime Database'den okur (PHP yok).
 * 'api': PHP servisi (API_URL/v1/track). Sözleşme: uygulama deposu docs/plan/AILE_TAKIBI_SOZLESME.md
 */
export const TAKIP_KAYNAK: 'firebase' | 'api' = 'firebase';
export const RTDB_URL = 'https://umrerehberim-cc99e-default-rtdb.firebaseio.com';

export const SITE_ADI = 'SURRE';

/** Firebase projesi (yalnız herkese açık platform_settings/app okuması için, derleme anında). */
export const FIREBASE_PROJE = 'umrerehberim-cc99e';

/**
 * Mağaza bağlantıları: Yönetim > Destek ve bakım'da girilir (platform_settings/app → derlemede data/magaza.json).
 * Panelde boşsa data/ayarlar.json'daki değer; o da boşsa rozet "Yakında" görünür.
 */
export const MAGAZA: { play: string; appStore: string } = {
  play: panelMagaza.play || ayarlar.MAGAZA.play,
  appStore: panelMagaza.appStore || ayarlar.MAGAZA.appStore,
};

/**
 * Şirket bilgileri (SAHİP). Köşeli parantezli değerler yer tutucudur;
 * yasal sayfalarda ve altbilgide aynen görünür, doldurulunca her yerde güncellenir.
 */
export const SIRKET: {
  unvan: string;
  adres: string;
  vergiDairesiNo: string;
  mersis: string;
  kvkkEposta: string;
} = ayarlar.SIRKET;

/**
 * Destek bilgileri: derlemede Firestore `platform_settings/app` belgesinden çekilir
 * (src/lib/destek.ts). Çekilemezse bu yedek değerler kullanılır.
 */
export const DESTEK_YEDEK: {
  telefon1: string;
  telefon2: string;
  whatsapp: string;
  eposta1: string;
  eposta2: string;
} = ayarlar.DESTEK_YEDEK;

/** Yasal metinlerin son güncelleme tarihi (avukat onayından sonra güncellenir). */
export const YASAL_TARIH: string = ayarlar.YASAL_TARIH;

/**
 * Döviz gösterimi. Paket fiyatlarının aslı TL'dir (paketler.json'un TR metni; ödeme PayTR ile TL alınır).
 * EN/AR sayfalarında tutar günlük kurla çevrilir: derlemede tool/kur_aktar.mjs → data/kur.json,
 * sayfa açılınca da tarayıcı aynı kaynaktan güncel kuru çeker (çerez/kişisel veri yok).
 * canliUrl boş bırakılırsa yalnız derleme anındaki kur kullanılır.
 */
export const KUR = {
  canliUrl: 'https://api.frankfurter.dev/v1/latest?base=TRY&symbols=EUR,USD',
  paraBirimi: { en: 'EUR', ar: 'EUR' } as Record<'en' | 'ar', 'EUR' | 'USD'>,
};

/**
 * Yönetim paneli (/yonetim/). Firebase web yapılandırması gizli DEĞİLDİR (istemci tanımlayıcısı; erişimi
 * Firestore kuralları korur). (SAHİP) Firebase konsolunda ayrı bir Web uygulaması kaydedilip anahtar alan adına
 * (HTTP referrer) kısıtlanınca buradaki apiKey onunla değiştirilmeli. Sözleşme: docs/YONETIM_SOZLESME.md
 */
export const FIREBASE_WEB = {
  apiKey: 'AIzaSyA8X1JQfgxHrhtnEgfqVVK8Lktw9ga7AHI',
  authDomain: `${FIREBASE_PROJE}.firebaseapp.com`,
  projectId: FIREBASE_PROJE,
};
/** PHP servisi (api.ALAN) kurulu mu? Kurulum durduruldu; panel e-posta/yayın/dosya için kullanır. */
export const API_HAZIR = false; // PHP kurulumu durduruldu; alan adı değişse de uçlar açılmaz.
/** PHP yokken: site 10 dakikada bir kendiliğinden güncellenir (main dalı site-zamanli.yml); hemen yayın için bu sayfada "Run workflow". */
export const YAYIN_ELLE_URL = 'https://github.com/Muhammed2940/surre.app/actions/workflows/site-zamanli.yml';
