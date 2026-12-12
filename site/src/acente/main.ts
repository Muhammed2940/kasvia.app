// Acente paneli (/acente-paneli/): acente admini kendi acentesini yönetir. Kabuk ortak (panel-ortak/kabuk.ts).
// Rehber ve esnaf ekranları mobil uygulamada. Plan ve teslim sırası: docs/PANEL_PLAN.md
import { kabukKur, panelBaslat, type Bolum, type OrtakMarka } from '../panel-ortak/kabuk';
import { panelAdresi, type OturumKisi } from '../panel-ortak/oturum';
import { doldur, el, hataKutu, iskelet, kart, rozet, sayiYaz } from '../panel-ortak/ui';
import type { AcenteVeri } from './veri';

type BolumId = 'genel';
type Baglam = { veri: AcenteVeri; ben: OturumKisi };
const ALT_YAZI = 'Acente paneli';
const kok = document.getElementById('acente')!;
// Acenteye özel giriş sayfası (/<slug>/): sayfaya derlemede gömülen acente adı, logosu ve kimliği.
const sayfaMarkasi = (() => {
  try {
    const m = JSON.parse(kok.dataset.marka || 'null') as { agency_id?: string; ad?: string; logo?: string } | null;
    return m?.agency_id && m.ad ? { id: m.agency_id, ad: m.ad, logo: m.logo ?? '' } : null;
  } catch {
    return null;
  }
})();

// Giriş ekranında KASVİA'nın yanında bu cihazda en son giren acentenin adı ve logosu (kişisel veri değil;
// giriş öncesi Firestore okunamadığı için cihazda tutulur). Çıkışta silinmez: aynı acente tekrar girer.
const MARKA_ANAHTAR = 'kasvia-acente-marka';
function markaOku(): OrtakMarka | null {
  try {
    const m = JSON.parse(localStorage.getItem(MARKA_ANAHTAR) || 'null') as OrtakMarka | null;
    return m && typeof m.ad === 'string' && m.ad ? { ad: m.ad.slice(0, 120), logo: typeof m.logo === 'string' ? m.logo : '' } : null;
  } catch {
    return null;
  }
}
function markaYaz(ad: string, logo: string) {
  try {
    localStorage.setItem(MARKA_ANAHTAR, JSON.stringify({ ad, logo }));
  } catch {
    localStorage.setItem(MARKA_ANAHTAR, JSON.stringify({ ad, logo: '' })); // kota dolarsa logosuz
  }
}

const bolumBas = (baslik: string, aciklama: string) => el('header', { class: 'yn-bolum-bas' }, el('div', {}, el('h2', {}, baslik), el('p', {}, aciklama)));
const kpi = (etiket: string, deger: number | null, alt: string) =>
  el('div', { class: 'yn-kpi' }, el('span', { class: 'yn-kpi-etiket' }, etiket), el('strong', {}, deger === null ? '—' : sayiYaz(deger)), el('span', { class: 'yn-kpi-alt' }, alt));

/** Sıradaki teslimler (docs/PANEL_PLAN.md). Bölüm hazır oldukça menüye taşınır. */
const YAKINDA: [string, string][] = [
  ['Hacılar', 'Liste, ekleme, giriş kartı, katılım kodları ve talepleri, Excel’den toplu aktarma'],
  ['Sefer, otel ve oda', 'Seferler, oteller, sürükle-bırak oda dağılımı, gün gün program'],
  ['Rehberler', 'Rehber hesapları, sefere ve hacıya atama, rehberin takvimi'],
  ['Duyuru, mesaj, SOS', 'Hacılara duyuru, merkezle yazışma, SOS uyarılarını görme ve çözme'],
  ['Harita ve raporlar', 'Canlı konum, yazdırılabilir oda ve sefer listeleri'],
];

function genel(alan: HTMLElement, b: Baglam) {
  const ust = el('div', {}, iskelet(1));
  const sayilar = el('div', { class: 'yn-kpi-satir' }, iskelet(3, 'kart'));
  doldur(alan,
    ust,
    sayilar,
    kart('Yakında bu panelde',
      el('ul', { class: 'yn-durum-liste' }, ...YAKINDA.map(([ad, aciklama]) => el('li', {}, el('div', {}, el('strong', {}, ad), el('div', { class: 'yn-alt-metin' }, aciklama)), rozet('Hazırlanıyor', 'yn-r-sonuk')))),
      el('p', { class: 'yn-ipucu' }, 'Bu işlerin hepsini şimdilik mobil uygulamadaki acente ekranlarından yapabilirsiniz; panelde yaptıklarınız uygulamada da görünecek.'),
    ),
  );
  const ciz = async () => {
    const [a, o] = await Promise.all([b.veri.acente().catch(() => null), b.veri.ozet()]);
    if (a?.ad) markaYaz(a.ad, a.logo);
    doldur(ust, bolumBas(a?.ad || 'Acenteniz', `Hoş geldiniz, ${b.ben.ad}. Acentenizin özeti aşağıda.`));
    doldur(sayilar, kpi('Hacı', o.haci, 'acentenize kayıtlı'), kpi('Sefer', o.sefer, 'tanımlı sefer'), kpi('Otel', o.otel, 'tanımlı otel'));
  };
  ciz().catch((e) => doldur(sayilar, hataKutu(e, () => genel(alan, b))));
  return () => {};
}

const BOLUMLER: Bolum<BolumId, Baglam>[] = [{ id: 'genel', ad: 'Genel bakış', ikon: 'pano', grup: '', ciz: (k, b) => genel(k, b) }];

async function veriKatmani(): Promise<AcenteVeri> {
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('demo')) {
    const { DemoAcenteVeri } = await import('./demo-veri');
    return new DemoAcenteVeri();
  }
  const { FirebaseAcenteVeri } = await import('./veri');
  return new FirebaseAcenteVeri(sayfaMarkasi ? { id: sayfaMarkasi.id, ad: sayfaMarkasi.ad } : undefined);
}

void panelBaslat<AcenteVeri, OturumKisi>({
  kok,
  altYazi: ALT_YAZI,
  ipucu: 'Uygulamadaki acente yetkilisi Kullanıcı ID ve şifrenizle girin. Şifrenizi unuttuysanız merkezle iletişime geçin.',
  tanitim: {
    etiket: 'Acente paneli',
    baslik: ['Kafileniz, rehberleriniz ve programınız', 'tek ekranda.'],
    maddeler: ['Hacılar, oda dağılımı ve sefer programı', 'Rehberlerinizin takvimi ve atamaları', 'Canlı konum, duyuru ve SOS uyarıları'],
  },
  ortak: () => (sayfaMarkasi ? { ad: sayfaMarkasi.ad, logo: sayfaMarkasi.logo } : markaOku()),
  digerPanel: { metin: 'Yönetim paneli girişi', href: panelAdresi('yonetim') },
  veriKatmani,
  kabuk: (veri, ben) =>
    kabukKur(kok, {
      altYazi: ALT_YAZI,
      sekmeAd: 'Acente paneli',
      bolumler: BOLUMLER,
      baglam: { veri, ben },
      ben: { ad: ben.ad, rolAd: 'Acente yetkilisi', loginId: ben.loginId },
      cikis: () => veri.cikis(),
    }),
});
