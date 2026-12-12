// Acente paneli (/acente-paneli/): acente admini kendi acentesini yönetir. Kabuk ortak (panel-ortak/kabuk.ts).
// Rehber ve esnaf ekranları mobil uygulamada. Plan ve teslim sırası: docs/PANEL_PLAN.md
import { kabukKur, panelBaslat, type Bolum, type OrtakMarka } from '../panel-ortak/kabuk';
import { panelAdresi, type OturumKisi } from '../panel-ortak/oturum';
import type { AcenteVeri } from './veri';
import { genel, katilim, type BolumId } from './genel';
import { konumlar } from './konumlar';
import { hacilar } from './hacilar';
import { konaklama } from './konaklama';
import { odeme } from './odeme';
import { Depo, type Baglam } from './ortak';
import { rehberler } from './rehberler';
import { program, seferler } from './seferler';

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

const BOLUMLER: Bolum<BolumId, Baglam>[] = [
  { id: 'genel', ad: 'Genel bakış', ikon: 'pano', grup: '', ciz: (k, b, git) => genel(k, b, git) },
  { id: 'hacilar', ad: 'Hacılar', ikon: 'kullanici', grup: 'Kafile', ciz: (k, b) => hacilar(k, b) },
  { id: 'konaklama', ad: 'Oteller ve odalar', ikon: 'yatak', grup: 'Kafile', ciz: (k, b) => konaklama(k, b) },
  { id: 'seferler', ad: 'Seferler', ikon: 'bayrak', grup: 'Kafile', ciz: (k, b) => seferler(k, b) },
  { id: 'program', ad: 'Program', ikon: 'takvim', grup: 'Kafile', ciz: (k, b) => program(k, b) },
  { id: 'konumlar', ad: 'Konumlar', ikon: 'konum', grup: 'Kafile', ciz: (k, b) => konumlar(k, b) },
  { id: 'rehberler', ad: 'Rehberler', ikon: 'rehber', grup: 'Ekip', ciz: (k, b) => rehberler(k, b) },
  { id: 'katilim', ad: 'Katılım', ikon: 'katil', grup: 'Ekip', ciz: (k, b) => katilim(k, b) },
  { id: 'odeme', ad: 'KASVİA ödemeleri', ikon: 'para', grup: 'Hesap', ciz: (k, b) => odeme(k, b) },
];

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
  kabuk: (veri, ben) => {
    const depo = new Depo(veri);
    let acenteAd = sayfaMarkasi?.ad ?? markaOku()?.ad ?? '';
    veri.acente().then((a) => {
      if (a?.ad) {
        acenteAd = a.ad;
        markaYaz(a.ad, a.logo);
      }
    }).catch(() => {});
    return kabukKur(kok, {
      altYazi: ALT_YAZI,
      sekmeAd: 'Acente paneli',
      bolumler: BOLUMLER,
      baglam: { veri, ben, depo, acenteAd: () => acenteAd, girisAdresi: () => location.href.split('#')[0] },
      ben: { ad: ben.ad, rolAd: 'Acente yetkilisi', loginId: ben.loginId },
      cikis: () => veri.cikis(),
      // Menüde: açık SOS (genel bakış), bekleyen katılım talebi.
      sayac: (id) => (id === 'genel' ? depo.durum?.sos.length ?? 0 : id === 'katilim' ? depo.durum?.talepler.length ?? 0 : 0),
      baslikSayac: () => depo.durum?.sos.length ?? 0,
      dinle: (cb) => void depo.abone(cb),
    });
  },
});
