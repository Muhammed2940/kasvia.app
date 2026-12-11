// Yönetim paneli girişi. Canlı: Firebase. Demo: /yonetim/?demo (isteğe bağlı rol: ?demo=destek|yonetici|muhasebe).
// Yönlendirme: #/<bölüm>[/<ek>]  ör. #/basvurular/acente
import { Baglam, YETKI, type BolumId } from './baglam';
import { basvurular } from './basvurular';
import { eposta, gelir, genel, icerik, iletisim, paketler, silme, yayin } from './bolumler';
import { DemoVeri } from './demo';
import { ROL_AD, type Kullanici, type Rol, type Veri } from './tipler';
import { doldur, el, hataGoster, ikon, kapatHepsi, kaydedilmemisVar, onayla } from './ui';

const BOLUMLER: { id: BolumId; ad: string; ikon: string; grup: string; ciz: (k: HTMLElement, b: Baglam, git: Git, ek?: string) => () => unknown }[] = [
  { id: 'genel', ad: 'Genel bakış', ikon: 'pano', grup: '', ciz: genel },
  { id: 'basvurular', ad: 'Başvurular', ikon: 'gelen', grup: 'İletişim', ciz: (k, b, _g, ek) => basvurular(k, b, ek) },
  { id: 'eposta', ad: 'E-posta', ikon: 'posta', grup: 'İletişim', ciz: eposta },
  { id: 'silme', ad: 'Hesap silme', ikon: 'silme', grup: 'İletişim', ciz: silme },
  { id: 'paketler', ad: 'Paketler', ikon: 'paket', grup: 'Satış', ciz: paketler },
  { id: 'gelir', ad: 'Gelir ve ödemeler', ikon: 'para', grup: 'Satış', ciz: gelir },
  { id: 'icerik', ad: 'Site içeriği', ikon: 'metin', grup: 'Site', ciz: icerik },
  { id: 'iletisim', ad: 'Destek ve bakım', ikon: 'bakim', grup: 'Site', ciz: iletisim },
  { id: 'yayin', ad: 'Yayın', ikon: 'yayin', grup: 'Site', ciz: yayin },
];
type Git = (b: BolumId, ek?: string) => void;
const OTURUM_SURESI_MS = 60 * 60 * 1000; // 60 dk hareketsizlikte çıkış

const kok = document.getElementById('yonetim')!;
const demoParam = new URLSearchParams(location.search).get('demo');
const demo = demoParam !== null;

async function veriKatmani(): Promise<Veri> {
  if (demo) {
    const rol = (['super_admin', 'yonetici', 'destek', 'muhasebe'] as Rol[]).find((r) => r === demoParam) ?? 'super_admin';
    return new DemoVeri(rol);
  }
  const { FirebaseVeri } = await import('./firebase'); // Firebase SDK yalnız canlıda yüklenir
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
    el('div', { class: 'yn-logo' }, el('span', { class: 'yn-logo-isaret' }, 'UR'), el('div', {}, el('strong', {}, 'Umre Rehberim'), el('span', {}, 'Yönetim paneli'))),
    el('label', { class: 'yn-alan' }, el('span', {}, 'Kullanıcı ID'), id),
    el('label', { class: 'yn-alan' }, el('span', {}, 'Şifre'), sifre),
    mesaj,
    gonder,
    el('p', { class: 'yn-ipucu' }, 'Uygulamadaki personel hesabınızla girin (süper admin, yönetici, destek, muhasebe). Şifrenizi unuttuysanız süper admine başvurun.'),
    el('a', { class: 'yn-demo-bag', href: '?demo' }, 'Demo verisiyle gezin'),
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
  const yanCubuk = el(
    'aside',
    { class: 'yn-yan' },
    el('div', { class: 'yn-logo' }, el('span', { class: 'yn-logo-isaret' }, 'UR'), el('div', {}, el('strong', {}, 'Umre Rehberim'), el('span', {}, 'Yönetim paneli'))),
    menu,
    el(
      'div',
      { class: 'yn-ben' },
      el('span', { class: 'yn-avatar' }, ben.ad.split(' ').map((s) => s[0]).slice(0, 2).join('')),
      el('div', {}, el('strong', {}, ben.ad), el('span', {}, `${ROL_AD[ben.rol]}${ben.loginId ? ` · ${ben.loginId}` : ''}`)),
      el('button', { class: 'yn-ikon-dugme', type: 'button', 'aria-label': 'Çıkış yap', title: 'Çıkış yap', onclick: () => veri.cikis() }, ikon('cikis')),
    ),
  );
  const menuDugme = el('button', { class: 'yn-ikon-dugme yn-menu-ac', type: 'button', 'aria-label': 'Menü', onclick: () => document.body.classList.toggle('yn-menu-acik') }, ikon('menu'));
  doldur(
    kok,
    el(
      'div',
      { class: 'yn-duzen' },
      yanCubuk,
      el(
        'div',
        { class: 'yn-sag-alan' },
        demo ? el('div', { class: 'yn-demo-serit' }, `Demo kipi (${ROL_AD[ben.rol]}): örnek veri, hiçbir şey kaydedilmez. `, el('a', { href: location.pathname }, 'Gerçek panele dön')) : null,
        el('div', { class: 'yn-ust-cubuk' }, menuDugme),
        icerikAlani,
      ),
    ),
  );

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
          if (grup) parca.push(el('div', { class: 'yn-menu-grup' }, grup));
        }
        parca.push(
          el(
            'a',
            { href: `#/${x.id}`, class: x.id === aktif ? 'secili' : '', 'aria-current': x.id === aktif ? 'page' : undefined, onclick: () => document.body.classList.remove('yn-menu-acik') },
            ikon(x.ikon),
            el('span', {}, x.ad),
            x.id === 'basvurular' && yeni ? el('span', { class: 'yn-sayac', title: `${yeni} yeni başvuru` }, String(yeni)) : null,
          ),
        );
        return parca;
      }),
    );
    document.title = `${yeni ? `(${yeni}) ` : ''}${BOLUMLER.find((x) => x.id === aktif)?.ad ?? ''} · Yönetim · Umre Rehberim`;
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
    const [, id, ek] = location.hash.match(/^#\/([a-z]+)(?:\/([a-z_-]+))?/) ?? [];
    const bolum = izinli.find((x) => x.id === id) ?? izinli[0];
    aktif = bolum.id;
    temizle?.();
    kapatHepsi();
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

  // Hareketsizlikte oturumu kapat (paylaşılan bilgisayarlar için).
  const iptal = new AbortController();
  let sayac: ReturnType<typeof setInterval> | undefined;
  if (!demo) {
    let son = Date.now();
    for (const o of ['mousemove', 'keydown', 'click', 'scroll']) addEventListener(o, () => (son = Date.now()), { passive: true, signal: iptal.signal });
    sayac = setInterval(() => Date.now() - son > OTURUM_SURESI_MS && veri.cikis(), 60000);
  }
  return () => {
    iptal.abort();
    clearInterval(sayac);
    kapatHepsi();
    temizle?.();
    b.durdur();
    window.onhashchange = null;
  };
}

async function baslat() {
  let veri: Veri;
  try {
    veri = await veriKatmani();
  } catch (e) {
    doldur(kok, el('div', { class: 'yn-bos' }, `Panel başlatılamadı: ${(e as Error).message}`));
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
    if (!veri.demo) localStorage.setItem('yn-bakim-gec', '1');
    kapat = kabuk(veri, k);
  });
}
void baslat();
