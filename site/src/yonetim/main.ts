// Yönetim paneli: Firebase Auth + Firestore. Kabuk ortak (panel-ortak/kabuk.ts).
// Yönlendirme: #/<bölüm>[/<ek>]  ör. #/basvurular/acente
import { Baglam, YETKI, type BolumId } from './baglam';
import { muhasebe } from './muhasebe';
import { mobilVeriler } from './mobil-veriler';
import { acenteler, kisiler } from './uygulama';
import { saha } from './saha';
import { basvurular } from './basvurular';
import { eposta, gelir, genel, iletisim, paketler, silme, yayin } from './bolumler';
import { icerik } from './icerik';
import { rehber } from './rehber';
import { ROL_AD, yayinBekliyor, type Kullanici, type Veri } from './tipler';
import { komutAc } from './komut';
import { kabukKur, panelBaslat, type Bolum } from '../panel-ortak/kabuk';
import { bildir, doldur, el, hataGoster, onceYaz } from '../panel-ortak/ui';
import { panelAdresi } from '../panel-ortak/oturum';

const BOLUMLER: Bolum<BolumId, Baglam>[] = [
  { id: 'genel', ad: 'Genel bakış', ikon: 'pano', grup: '', ciz: genel },
  { id: 'acenteler', ad: 'Acenteler', ikon: 'paket', grup: 'Uygulama', ciz: acenteler },
  { id: 'kisiler', ad: 'Kişiler', ikon: 'pano', grup: 'Uygulama', ciz: kisiler },
  { id: 'saha', ad: 'Konum ve SOS', ikon: 'konum', grup: 'Uygulama', ciz: saha },
  { id: 'mobilveriler', ad: 'Mobil veriler', ikon: 'pano', grup: 'Uygulama', ciz: mobilVeriler },
  { id: 'basvurular', ad: 'Başvurular', ikon: 'gelen', grup: 'İletişim', ciz: (k, b, _g, ek) => basvurular(k, b, ek) },
  { id: 'destek', ad: 'Destek talepleri', ikon: 'mesaj', grup: 'İletişim', ciz: (k, b, _g, ek) => basvurular(k, b, ek, 'destek') },
  { id: 'eposta', ad: 'E-posta', ikon: 'posta', grup: 'İletişim', ciz: eposta },
  { id: 'silme', ad: 'Hesap silme', ikon: 'silme', grup: 'İletişim', ciz: silme },
  { id: 'paketler', ad: 'Paketler', ikon: 'paket', grup: 'Satış', ciz: paketler },
  { id: 'muhasebe', ad: 'Genel muhasebe', ikon: 'para', grup: 'Satış', ciz: muhasebe },
  { id: 'gelir', ad: 'Gelir ve ödemeler', ikon: 'para', grup: 'Satış', ciz: gelir },
  { id: 'icerik', ad: 'Site içeriği', ikon: 'metin', grup: 'Site', ciz: icerik },
  { id: 'rehber', ad: 'Gezilecek yerler', ikon: 'konum', grup: 'Site', ciz: rehber },
  { id: 'iletisim', ad: 'Destek ve bakım', ikon: 'bakim', grup: 'Site', ciz: iletisim },
  { id: 'yayin', ad: 'Yayın', ikon: 'yayin', grup: 'Site', ciz: yayin },
];
const ALT_YAZI = 'Yönetim paneli';
const kok = document.getElementById('yonetim')!;

async function veriKatmani(): Promise<Veri> {
  // Yalnız `npm run dev`: /yonetim/?demo uydurma veriyle girişsiz açar (yayın derlemesinde bu dal silinir).
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('demo')) {
    const { DemoVeri } = await import('./demo-veri');
    return new DemoVeri() as unknown as Veri;
  }
  const { FirebaseVeri } = await import('./firebase');
  return new FirebaseVeri();
}

function kabuk(veri: Veri, ben: Kullanici) {
  const b = new Baglam(veri, ben);
  b.baslat((e) => hataGoster(e));
  const izinli = BOLUMLER.filter((x) => YETKI[x.id].includes(ben.rol));
  const siteDurum = el('div', { class: 'yn-yan-alt', 'aria-live': 'polite' });
  const yeniSay = () => b.leads.filter((l) => l.durum === 'yeni').length;
  // Yeni SOS gelince (ilk yüklemeden sonra) hangi bölümde olunursa olunsun uyarı.
  let oncekiSos = -1;
  b.dinle(() => {
    if (!b.sosHazir) return;
    if (oncekiSos >= 0 && b.sos.length > oncekiSos) bildir(`Yeni SOS uyarısı: ${b.sos[0]?.ad || 'Hacı'}. Konum ve SOS bölümüne bakın.`, 'hata');
    oncekiSos = b.sos.length;
  });
  const kapat = kabukKur(kok, {
    altYazi: ALT_YAZI,
    sekmeAd: 'Yönetim',
    bolumler: izinli,
    baglam: b,
    ben: { ad: ben.ad, rolAd: ROL_AD[ben.rol], loginId: ben.loginId },
    cikis: () => veri.cikis(),
    komut: { yazi: 'Kişi, firma ya da bölüm ara…', ac: (git) => komutAc(b, izinli, git) },
    yanAlt: siteDurum,
    sayac: (id) => (id === 'basvurular' ? yeniSay() : id === 'destek' ? b.leads.filter((l) => l.tur === 'destek' && l.durum === 'yeni').length : id === 'saha' ? b.sos.length : 0),
    baslikSayac: () => yeniSay() + b.sos.length,
    dinle: (cb) => b.dinle(cb),
  });

  // Site durumu (sol alt): bakım / yayın bekliyor / yayında.
  Promise.all([veri.ayarlar().catch(() => null), YETKI.yayin.includes(ben.rol) ? veri.yayinDurumu().catch(() => null) : null]).then(([a, y]) => {
    const bekleyen = yayinBekliyor(y);
    doldur(
      siteDurum,
      el('span', { class: `yn-durum-nokta${a?.web_bakim || a?.web_bakim_sayfalar.length ? ' bakim' : bekleyen ? ' bekliyor' : ''}` }),
      a?.web_bakim ? 'Site bakımda' : a?.web_bakim_sayfalar.length ? `${a.web_bakim_sayfalar.length} sayfa bakımda` : bekleyen ? 'Değişiklik yayına giriyor…' : y?.yayinlandi_at ? `Site yayında · ${onceYaz(y.yayinlandi_at)}` : a ? 'Site yayında' : 'Site durumu okunamadı',
    );
  });
  return () => {
    kapat();
    b.durdur();
  };
}

void panelBaslat<Veri, Kullanici>({
  kok,
  altYazi: ALT_YAZI,
  ipucu: 'Uygulamadaki personel hesabınızla girin (süper admin, yönetici, destek, muhasebe). Şifrenizi unuttuysanız süper admine başvurun.',
  tanitim: {
    etiket: 'Yönetim paneli',
    baslik: ['Başvurular, site ve satışlar', 'tek merkezden.'],
    maddeler: ['Acente, esnaf ve rehber başvuruları', 'Site içeriği, bakım ve yayın', 'Paketler, gelir ve muhasebe'],
  },
  digerPanel: { metin: 'Acente paneli girişi', href: panelAdresi('acente') },
  veriKatmani,
  kabuk,
  // Personel site bakımdayken de siteyi görebilsin (components/BakimKontrol.astro).
  girdi: () => localStorage.setItem('yn-bakim-gec', '1'),
  cikti: () => localStorage.removeItem('yn-bakim-gec'),
});
