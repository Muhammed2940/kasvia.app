// Panellerin ortak kabuğu: giriş ekranı, yan menü, üst çubuk, #/<bölüm>[/<ek>] yönlendirmesi, kısayollar,
// hareketsizlikte çıkış. Yönetim ve acente paneli bunu kendi bölüm listesi ve veri katmanıyla kullanır.
import type { GirisHatasi } from './oturum';
import { doldur, el, hataGoster, hataKutu, ikon, kapatHepsi, kaydedilmemisVar, onayla } from './ui';

export type Git<Id extends string> = (id: Id, ek?: string) => void;
export type Bolum<Id extends string, B> = {
  id: Id;
  ad: string;
  ikon: string;
  grup: string;
  ciz: (kok: HTMLElement, b: B, git: Git<Id>, ek?: string) => () => unknown;
};

/** Oturum açabilen her veri katmanının ortak yüzü. */
export interface OturumluVeri<K> {
  oturum(cb: (k: K | null, hata?: GirisHatasi) => void): void;
  girisYap(loginId: string, sifre: string): Promise<void>;
  cikis(): Promise<void>;
}

const OTURUM_SURESI_MS = 60 * 60 * 1000; // 60 dk hareketsizlikte çıkış

export function logo(altYazi: string) {
  return el(
    'div',
    { class: 'yn-logo' },
    el('img', { class: 'yn-logo-isaret', src: new URL('../img/kasvia-simge.png', document.baseURI).pathname, alt: '', width: '40', height: '40' }),
    el('div', {}, el('strong', {}, 'KASVİA'), el('span', {}, altYazi)),
  );
}

type GirisAyar = { altYazi: string; ipucu: string; girisYap: (id: string, sifre: string) => Promise<void> };

export function girisEkrani(kok: HTMLElement, a: GirisAyar, hata?: GirisHatasi) {
  const id = el('input', { type: 'text', inputmode: 'numeric', autocomplete: 'username', required: true, maxlength: '8', id: 'yn-id' });
  const sifre = el('input', { type: 'password', autocomplete: 'current-password', required: true, id: 'yn-sifre' });
  const mesaj = el('div', { class: 'yn-giris-hata', role: 'alert', hidden: !hata });
  const hataYaz = (h: GirisHatasi) => {
    doldur(mesaj, el('span', {}, h.mesaj), h.bag ? el('a', { href: h.bag.href, class: 'yn-bag' }, h.bag.metin, ikon('ileri', 16)) : null);
    mesaj.hidden = false;
  };
  if (hata) hataYaz(hata);
  const gonder = el('button', { class: 'yn-dugme yn-ana yn-tam', type: 'submit' }, 'Giriş yap');
  const form = el(
    'form',
    { class: 'yn-giris-kart', novalidate: true },
    logo(a.altYazi),
    el('label', { class: 'yn-alan' }, el('span', {}, 'Kullanıcı ID'), id),
    el('label', { class: 'yn-alan' }, el('span', {}, 'Şifre'), sifre),
    mesaj,
    gonder,
    el('p', { class: 'yn-ipucu' }, a.ipucu),
  );
  form.onsubmit = async (e) => {
    e.preventDefault();
    mesaj.hidden = true;
    if (!/^([1-9][0-9]{6}|[A-Za-z]{2}[0-9]{6})$/.test(id.value.trim()) || !sifre.value) {
      hataYaz({ mesaj: 'Kullanıcı ID 7 haneli olmalı; şifre boş olamaz.' });
      return;
    }
    gonder.disabled = true;
    gonder.textContent = 'Giriş yapılıyor…';
    try {
      await a.girisYap(id.value, sifre.value);
    } catch (h) {
      hataYaz({ mesaj: (h as Error).message });
      gonder.disabled = false;
      gonder.textContent = 'Giriş yap';
    }
  };
  doldur(kok, el('main', { class: 'yn-giris' }, form));
  id.focus();
}

export type KabukAyar<Id extends string, B> = {
  altYazi: string;
  /** Sekme başlığındaki panel adı ("Yönetim", "Acente paneli"). */
  sekmeAd: string;
  bolumler: Bolum<Id, B>[];
  baglam: B;
  ben: { ad: string; rolAd: string; loginId: string };
  cikis: () => unknown;
  /** Üst çubukta arama düğmesi (Ctrl K, "/"). */
  komut?: { yazi: string; ac: (git: Git<Id>) => void };
  /** Yan menünün altı (ör. site durumu). */
  yanAlt?: HTMLElement;
  /** Menü öğesinin sağındaki sayaç ve sekme başlığı ön eki; `dinle` değişince yeniden çizilir. */
  sayac?: (id: Id) => number;
  baslikSayac?: () => number;
  dinle?: (cb: () => void) => void;
};

export function kabukKur<Id extends string, B>(kok: HTMLElement, a: KabukAyar<Id, B>): () => void {
  const izinli = a.bolumler;
  const icerikAlani = el('main', { class: 'yn-icerik', id: 'yn-icerik', tabindex: '-1' });
  const menu = el('nav', { class: 'yn-menu', 'aria-label': 'Bölümler' });
  const yanCubuk = el('aside', { class: 'yn-yan', id: 'yn-yan' }, logo(a.altYazi), menu, a.yanAlt ?? null);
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
  const git: Git<Id> = (id, ek) => {
    location.hash = `#/${id}${ek ? `/${ek}` : ''}`;
  };
  const ustBaslik = el('div', { class: 'yn-ust-baslik' });
  const komut = a.komut ? () => a.komut!.ac(git) : null;
  const ustCubuk = el(
    'header',
    { class: 'yn-ust-cubuk' },
    menuDugme,
    ustBaslik,
    komut
      ? el('button', { class: 'yn-komut-ac', type: 'button', 'aria-label': 'Ara (Ctrl K)', 'aria-keyshortcuts': 'Control+K', onclick: komut }, ikon('ara', 18), el('span', {}, a.komut!.yazi), el('kbd', {}, 'Ctrl K'))
      : el('span', { class: 'yn-sag' }),
    el(
      'div',
      { class: 'yn-ben' },
      el('span', { class: 'yn-avatar', 'aria-hidden': 'true' }, a.ben.ad.split(' ').map((s) => s[0]).slice(0, 2).join('')),
      el('div', {}, el('strong', {}, a.ben.ad), el('small', {}, `${a.ben.rolAd}${a.ben.loginId ? ` · ${a.ben.loginId}` : ''}`)),
      el('button', { class: 'yn-ikon-dugme', type: 'button', 'aria-label': 'Çıkış yap', title: 'Çıkış yap', onclick: () => a.cikis() }, ikon('cikis')),
    ),
  );
  doldur(kok, el('div', { class: 'yn-duzen' }, yanCubuk, el('div', { class: 'yn-menu-arka', onclick: menuKapat }), el('div', { class: 'yn-sag-alan' }, ustCubuk, icerikAlani)));

  let temizle: (() => unknown) | undefined;
  let aktif: Id = izinli[0].id;
  const menuCiz = () => {
    let grup = '-';
    doldur(menu,
      ...izinli.flatMap((x) => {
        const parca: Node[] = [];
        if (x.grup !== grup) {
          grup = x.grup;
          if (grup) parca.push(el('div', { class: 'yn-menu-grup', role: 'presentation' }, grup));
        }
        const n = a.sayac?.(x.id) ?? 0;
        parca.push(
          el(
            'a',
            { href: `#/${x.id}`, class: x.id === aktif ? 'secili' : '', 'aria-current': x.id === aktif ? 'page' : undefined, onclick: menuKapat },
            ikon(x.ikon),
            el('span', {}, x.ad),
            n ? el('span', { class: 'yn-sayac', title: `${n} yeni` }, String(n)) : null,
          ),
        );
        return parca;
      }),
    );
    const ad = izinli.find((x) => x.id === aktif)?.ad ?? '';
    const n = a.baslikSayac?.() ?? 0;
    ustBaslik.textContent = ad;
    document.title = `${n ? `(${n}) ` : ''}${ad} · ${a.sekmeAd} · KASVİA`;
  };
  a.dinle?.(menuCiz);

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
    const [, id, ek] = location.hash.match(/^#\/([a-z]+)(?:\/([A-Za-z0-9_/-]{1,80}))?/) ?? [];
    const bolum = izinli.find((x) => x.id === id) ?? izinli[0];
    aktif = bolum.id;
    temizle?.();
    kapatHepsi();
    menuKapat();
    doldur(icerikAlani);
    try {
      temizle = bolum.ciz(icerikAlani, a.baglam, git, ek);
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
      if (komut && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (!document.querySelector('.yn-arka:not(.yn-komut-arka)')) komut();
      } else if (komut && e.key === '/' && !yaziyor && !document.querySelector('.yn-arka')) {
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
  const sayac = setInterval(() => Date.now() - son > OTURUM_SURESI_MS && a.cikis(), 60000);
  return () => {
    iptal.abort();
    clearInterval(sayac);
    kapatHepsi();
    temizle?.();
    window.onhashchange = null;
  };
}

export type BaslatAyar<V extends OturumluVeri<K>, K> = {
  kok: HTMLElement;
  altYazi: string;
  ipucu: string;
  veriKatmani: () => Promise<V>;
  kabuk: (veri: V, k: K) => () => void;
  /** Oturum açılınca / kapanınca (ör. bakım atlama bayrağı). */
  girdi?: () => void;
  cikti?: () => void;
};

export async function panelBaslat<V extends OturumluVeri<K>, K>(a: BaslatAyar<V, K>) {
  let veri: V;
  try {
    veri = await a.veriKatmani();
  } catch (e) {
    doldur(a.kok, el('main', { class: 'yn-giris' }, el('div', { class: 'yn-giris-kart' }, logo(a.altYazi), hataKutu(e, () => location.reload()))));
    return;
  }
  let kapat: (() => void) | undefined;
  veri.oturum((k, hata) => {
    const oturumVardi = !!kapat;
    kapat?.();
    kapat = undefined;
    if (!k) {
      a.cikti?.();
      // Oturum kapandıysa (çıkış / hareketsizlik) sayfayı baştan yükle: ekranda, bellekte ve
      // Firestore önbelleğinde önceki kullanıcının verisi kalmasın.
      if (oturumVardi && !hata) {
        doldur(a.kok);
        location.replace(location.pathname + location.search);
        return;
      }
      return girisEkrani(a.kok, { altYazi: a.altYazi, ipucu: a.ipucu, girisYap: (i, s) => veri.girisYap(i, s) }, hata);
    }
    a.girdi?.();
    kapat = a.kabuk(veri, k);
  });
}
