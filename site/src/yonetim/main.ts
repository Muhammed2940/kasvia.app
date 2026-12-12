// Panel: Firebase Auth + Firestore.
// Yönlendirme: #/<bölüm>[/<ek>]  ör. #/basvurular/acente
import { Baglam, YETKI, type BolumId } from './baglam';
import { muhasebe } from './muhasebe';
import { mobilVeriler } from './mobil-veriler';
import { acenteler, kisiler } from './uygulama';
import { basvurular } from './basvurular';
import { eposta, gelir, genel, iletisim, paketler, silme, yayin } from './bolumler';
import { icerik } from './icerik';
import { ROL_AD, yayinBekliyor, type Kullanici, type Veri } from './tipler';
import { komutAc } from './komut';
import { doldur, el, hataGoster, ikon, kapatHepsi, kaydedilmemisVar, onayla, onceYaz, hataKutu } from './ui';

const BOLUMLER: { id: BolumId; ad: string; ikon: string; grup: string; ciz: (k: HTMLElement, b: Baglam, git: Git, ek?: string) => () => unknown }[] = [
  { id: 'genel', ad: 'Genel bakış', ikon: 'pano', grup: '', ciz: genel },
  { id: 'acenteler', ad: 'Acenteler', ikon: 'paket', grup: 'Uygulama', ciz: acenteler },
  { id: 'kisiler', ad: 'Kişiler', ikon: 'pano', grup: 'Uygulama', ciz: kisiler },
  { id: 'mobilveriler', ad: 'Mobil veriler', ikon: 'pano', grup: 'Uygulama', ciz: mobilVeriler },
  { id: 'basvurular', ad: 'Başvurular', ikon: 'gelen', grup: 'İletişim', ciz: (k, b, _g, ek) => basvurular(k, b, ek) },
  { id: 'eposta', ad: 'E-posta', ikon: 'posta', grup: 'İletişim', ciz: eposta },
  { id: 'silme', ad: 'Hesap silme', ikon: 'silme', grup: 'İletişim', ciz: silme },
  { id: 'paketler', ad: 'Paketler', ikon: 'paket', grup: 'Satış', ciz: paketler },
  { id: 'muhasebe', ad: 'Genel muhasebe', ikon: 'para', grup: 'Satış', ciz: muhasebe },
  { id: 'gelir', ad: 'Gelir ve ödemeler', ikon: 'para', grup: 'Satış', ciz: gelir },
  { id: 'icerik', ad: 'Site içeriği', ikon: 'metin', grup: 'Site', ciz: icerik },
  { id: 'iletisim', ad: 'Destek ve bakım', ikon: 'bakim', grup: 'Site', ciz: iletisim },
  { id: 'yayin', ad: 'Yayın', ikon: 'yayin', grup: 'Site', ciz: yayin },
];
type Git = (b: BolumId, ek?: string) => void;
const OTURUM_SURESI_MS = 60 * 60 * 1000; // 60 dk hareketsizlikte çıkış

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

function girisEkrani(veri: Veri, hata?: string) {
  const id = el('input', { type: 'text', inputmode: 'numeric', autocomplete: 'username', required: true, maxlength: '8', id: 'yn-id' });
  const sifre = el('input', { type: 'password', autocomplete: 'current-password', required: true, id: 'yn-sifre' });
  const mesaj = el('p', { class: 'yn-giris-hata', role: 'alert', hidden: !hata }, hata ?? '');
  const gonder = el('button', { class: 'yn-dugme yn-ana yn-tam', type: 'submit' }, 'Giriş yap');
  const form = el(
    'form',
    { class: 'yn-giris-kart', novalidate: true },
    logo(),
    el('label', { class: 'yn-alan' }, el('span', {}, 'Kullanıcı ID'), id),
    el('label', { class: 'yn-alan' }, el('span', {}, 'Şifre'), sifre),
    mesaj,
    gonder,
    el('p', { class: 'yn-ipucu' }, 'Uygulamadaki personel hesabınızla girin (süper admin, yönetici, destek, muhasebe). Şifrenizi unuttuysanız süper admine başvurun.'),
  );
  form.onsubmit = async (e) => {
    e.preventDefault();
    mesaj.hidden = true;
    if (!/^([1-9][0-9]{6}|[A-Za-z]{2}[0-9]{6})$/.test(id.value.trim()) || !sifre.value) {
      mesaj.textContent = 'Kullanıcı ID 7 haneli olmalı; şifre boş olamaz.';
      mesaj.hidden = false;
      return;
    }
    gonder.disabled = true;
    gonder.textContent = 'Giriş yapılıyor…';
    try {
      await veri.girisYap(id.value, sifre.value);
    } catch (h) {
      mesaj.textContent = (h as Error).message;
      mesaj.hidden = false;
      gonder.disabled = false;
      gonder.textContent = 'Giriş yap';
    }
  };
  doldur(kok, el('main', { class: 'yn-giris' }, form));
  id.focus();
}

function kabuk(veri: Veri, ben: Kullanici) {
  const b = new Baglam(veri, ben);
  b.baslat((e) => hataGoster(e));
  const izinli = BOLUMLER.filter((x) => YETKI[x.id].includes(ben.rol));
  const icerikAlani = el('main', { class: 'yn-icerik', id: 'yn-icerik', tabindex: '-1' });
  const menu = el('nav', { class: 'yn-menu', 'aria-label': 'Bölümler' });
  const siteDurum = el('div', { class: 'yn-yan-alt', 'aria-live': 'polite' });
  const yanCubuk = el(
    'aside',
    { class: 'yn-yan', id: 'yn-yan' },
    logo(),
    menu,
    siteDurum,
  );
  const menuKapat = () => {
    document.body.classList.remove('yn-menu-acik');
    menuDugme.setAttribute('aria-expanded', 'false');
  };
  const menuDugme = el(
    'button',
    {
      class: 'yn-ikon-dugme yn-menu-ac',
      type: 'button',
      'aria-label': 'Menü',
      'aria-expanded': 'false',
      'aria-controls': 'yn-yan',
      onclick: () => {
        const acik = document.body.classList.toggle('yn-menu-acik');
        menuDugme.setAttribute('aria-expanded', String(acik));
        if (acik) (menu.querySelector('a.secili, a') as HTMLElement | null)?.focus();
      },
    },
    ikon('menu'),
  );
  const ustBaslik = el('div', { class: 'yn-ust-baslik' });
  const komut = () => komutAc(b, izinli, git);
  const ustCubuk = el(
    'header',
    { class: 'yn-ust-cubuk' },
    menuDugme,
    ustBaslik,
    el('button', { class: 'yn-komut-ac', type: 'button', 'aria-label': 'Ara (Ctrl K)', 'aria-keyshortcuts': 'Control+K', onclick: komut }, ikon('ara', 18), el('span', {}, 'Kişi, firma ya da bölüm ara…'), el('kbd', {}, 'Ctrl K')),
    el(
      'div',
      { class: 'yn-ben' },
      el('span', { class: 'yn-avatar', 'aria-hidden': 'true' }, ben.ad.split(' ').map((s) => s[0]).slice(0, 2).join('')),
      el('div', {}, el('strong', {}, ben.ad), el('small', {}, `${ROL_AD[ben.rol]}${ben.loginId ? ` · ${ben.loginId}` : ''}`)),
      el('button', { class: 'yn-ikon-dugme', type: 'button', 'aria-label': 'Çıkış yap', title: 'Çıkış yap', onclick: () => veri.cikis() }, ikon('cikis')),
    ),
  );
  doldur(
    kok,
    el(
      'div',
      { class: 'yn-duzen' },
      yanCubuk,
      el('div', { class: 'yn-menu-arka', onclick: menuKapat }),
      el('div', { class: 'yn-sag-alan' }, ustCubuk, icerikAlani),
    ),
  );

  // Site durumu (sol alt): bakım / yayın bekliyor / yayında.
  Promise.all([veri.ayarlar().catch(() => null), YETKI.yayin.includes(ben.rol) ? veri.yayinDurumu().catch(() => null) : null]).then(([a, y]) => {
    const bekleyen = yayinBekliyor(y);
    doldur(
      siteDurum,
      el('span', { class: `yn-durum-nokta${a?.web_bakim ? ' bakim' : bekleyen ? ' bekliyor' : ''}` }),
      a?.web_bakim ? 'Site bakımda' : bekleyen ? 'Değişiklik yayına giriyor…' : y?.yayinlandi_at ? `Site yayında · ${onceYaz(y.yayinlandi_at)}` : a ? 'Site yayında' : 'Site durumu okunamadı',
    );
  });

  let temizle: (() => unknown) | undefined;
  let aktif: BolumId = 'genel';
  const menuCiz = () => {
    const yeni = b.leads.filter((l) => l.durum === 'yeni').length;
    let grup = '-';
    doldur(menu,
      ...izinli.flatMap((x) => {
        const parca: Node[] = [];
        if (x.grup !== grup) {
          grup = x.grup;
          if (grup) parca.push(el('div', { class: 'yn-menu-grup', role: 'presentation' }, grup));
        }
        parca.push(
          el(
            'a',
            { href: `#/${x.id}`, class: x.id === aktif ? 'secili' : '', 'aria-current': x.id === aktif ? 'page' : undefined, onclick: menuKapat },
            ikon(x.ikon),
            el('span', {}, x.ad),
            x.id === 'basvurular' && yeni ? el('span', { class: 'yn-sayac', title: `${yeni} yeni başvuru` }, String(yeni)) : null,
          ),
        );
        return parca;
      }),
    );
    const ad = BOLUMLER.find((x) => x.id === aktif)?.ad ?? '';
    ustBaslik.textContent = ad;
    document.title = `${yeni ? `(${yeni}) ` : ''}${ad} · Yönetim · KASVİA`;
  };
  b.dinle(menuCiz);

  const git: Git = (id, ek) => {
    location.hash = `#/${id}${ek ? `/${ek}` : ''}`;
  };
  let sonHash = location.hash;
  let soruyor = false;
  const yonlendir = async () => {
    // Kaydedilmemiş değişiklik varsa adresi geri al, sor; onaylanırsa geç.
    if (location.hash !== sonHash && kaydedilmemisVar()) {
      if (soruyor) return;
      const hedef = location.hash;
      history.replaceState(null, '', sonHash || location.pathname + location.search);
      soruyor = true;
      const gec = await onayla('Kaydedilmemiş değişiklikler var. Yine de bu bölümden çıkılsın mı?', 'Çık');
      soruyor = false;
      if (!gec) return;
      history.replaceState(null, '', hedef);
    }
    sonHash = location.hash;
    // #/<bölüm>[/<ek>]  ek: başvurularda "<tür>[/<durum>]" ya da "kayit/<id>"
    const [, id, ek] = location.hash.match(/^#\/([a-z]+)(?:\/([A-Za-z0-9_/-]{1,80}))?/) ?? [];
    const bolum = izinli.find((x) => x.id === id) ?? izinli[0];
    aktif = bolum.id;
    temizle?.();
    kapatHepsi();
    menuKapat();
    doldur(icerikAlani);
    try {
      temizle = bolum.ciz(icerikAlani, b, git, ek);
    } catch (e) {
      hataGoster(e);
    }
    menuCiz();
    icerikAlani.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  };
  window.onhashchange = () => void yonlendir();
  void yonlendir();

  const iptal = new AbortController();
  // Kısayollar: Ctrl K ya da "/" arama; Esc açık mobil menüyü kapatır.
  addEventListener(
    'keydown',
    (e) => {
      const yaziyor = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (!document.querySelector('.yn-arka:not(.yn-komut-arka)')) komut();
      } else if (e.key === '/' && !yaziyor && !document.querySelector('.yn-arka')) {
        e.preventDefault();
        komut();
      } else if (e.key === 'Escape' && document.body.classList.contains('yn-menu-acik')) {
        menuKapat();
        menuDugme.focus();
      }
    },
    { signal: iptal.signal },
  );
  // Hareketsizlikte oturumu kapat (paylaşılan bilgisayarlar için).
  let son = Date.now();
  for (const o of ['mousemove', 'keydown', 'click', 'scroll']) addEventListener(o, () => (son = Date.now()), { passive: true, signal: iptal.signal });
  const sayac = setInterval(() => Date.now() - son > OTURUM_SURESI_MS && veri.cikis(), 60000);
  return () => {
    iptal.abort();
    clearInterval(sayac);
    kapatHepsi();
    temizle?.();
    b.durdur();
    window.onhashchange = null;
  };
}

function logo() {
  return el(
    'div',
    { class: 'yn-logo' },
    el('img', { class: 'yn-logo-isaret', src: new URL('../img/kasvia-simge.png', document.baseURI).pathname, alt: '', width: '40', height: '40' }),
    el('div', {}, el('strong', {}, 'KASVİA'), el('span', {}, 'Yönetim paneli')),
  );
}

async function baslat() {
  let veri: Veri;
  try {
    veri = await veriKatmani();
  } catch (e) {
    doldur(kok, el('main', { class: 'yn-giris' }, el('div', { class: 'yn-giris-kart' }, logo(), hataKutu(e, () => location.reload()))));
    return;
  }
  let kapat: (() => void) | undefined;
  veri.oturum((k, hata) => {
    const oturumVardi = !!kapat;
    kapat?.();
    kapat = undefined;
    if (!k) {
      localStorage.removeItem('yn-bakim-gec');
      // Oturum kapandıysa (çıkış / hareketsizlik) sayfayı baştan yükle: ekranda, bellekte ve
      // Firestore önbelleğinde önceki kullanıcının verisi kalmasın.
      if (oturumVardi && !hata) {
        doldur(kok);
        location.replace(location.pathname + location.search);
        return;
      }
      return girisEkrani(veri, hata);
    }
    // Personel site bakımdayken de siteyi görebilsin (components/BakimKontrol.astro).
    localStorage.setItem('yn-bakim-gec', '1');
    kapat = kabuk(veri, k);
  });
}
void baslat();
