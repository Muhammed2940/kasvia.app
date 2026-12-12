// Panellerin ortak kabuğu: giriş ekranı, yan menü, üst çubuk, #/<bölüm>[/<ek>] yönlendirmesi, kısayollar,
// hareketsizlikte çıkış. Yönetim ve acente paneli bunu kendi bölüm listesi ve veri katmanıyla kullanır.
import { FIREBASE_PROJE } from '../config';
import type { GirisHatasi } from './oturum';
import { doldur, el, hataGoster, hataKutu, ikon, kapatHepsi, kaydedilmemisVar, logoSrc, onayla } from './ui';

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

/** Giriş ekranının sol (marka) tarafı. `baslik[1]` vurgulanır. */
export type GirisTanitim = { etiket: string; baslik: [string, string]; maddeler: string[] };
/** KASVİA'nın yanında gösterilen kurum (acente). Logo öneksiz PNG base64; yoksa ad baş harfleri. */
export type OrtakMarka = { ad: string; logo: string };

type GirisAyar = {
  altYazi: string;
  ipucu: string;
  girisYap: (id: string, sifre: string) => Promise<void>;
  tanitim: GirisTanitim;
  ortak?: OrtakMarka | null;
  digerPanel?: { metin: string; href: string };
};

const basHarf = (ad: string) =>
  ad.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]!.toLocaleUpperCase('tr')).join('') || '•';

const kokYol = (yol: string) => new URL(`../${yol}`, document.baseURI).pathname;

function markaAlani(ortak?: OrtakMarka | null) {
  const kasvia = el(
    'div',
    { class: 'gr-logo-kart gr-kasvia' },
    // Yalnız ikon (özgün çözünürlük, kayıpsız); marka adı HTML metni → her boyutta keskin.
    el('img', { src: kokYol('img/kasvia-ikon.png'), alt: '', width: '446', height: '506' }),
    el('div', { class: 'gr-kasvia-ad' }, el('strong', {}, 'KASVİA'), el('span', {}, 'Hac & Umre')),
  );
  if (!ortak?.ad) return el('div', { class: 'gr-markalar gr-tek' }, kasvia);
  const src = logoSrc(ortak.logo);
  return el(
    'div',
    { class: 'gr-markalar gr-cift' },
    kasvia,
    el('span', { class: 'gr-carpi', 'aria-hidden': 'true' }, '×'),
    el(
      'div',
      { class: 'gr-logo-kart gr-ortak' },
      src ? el('img', { src, alt: `${ortak.ad} logosu` }) : el('span', { class: 'gr-monogram', 'aria-hidden': 'true' }, basHarf(ortak.ad)),
      el('strong', {}, ortak.ad),
    ),
  );
}

/** Destek iletişimi: platform_settings/app herkese açık okunur (uygulamadaki destek bilgileri; kişisel veri değil). */
type Destek = { tel: string; whatsapp: string; eposta: string };
let destekOnbellek: Promise<Destek | null> | null = null;
function destekBilgisi(): Promise<Destek | null> {
  destekOnbellek ??= (async () => {
    const u = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJE}/databases/(default)/documents/platform_settings/app?mask.fieldPaths=support_phone_1&mask.fieldPaths=support_whatsapp&mask.fieldPaths=support_email_1`;
    const r = await fetch(u, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(6000) });
    if (!r.ok) return null;
    const f = ((await r.json()) as { fields?: Record<string, { stringValue?: string }> }).fields ?? {};
    const d = { tel: f.support_phone_1?.stringValue?.trim() ?? '', whatsapp: f.support_whatsapp?.stringValue?.trim() ?? '', eposta: f.support_email_1?.stringValue?.trim() ?? '' };
    return d.tel || d.whatsapp || d.eposta ? d : null;
  })().catch(() => null);
  return destekOnbellek;
}

function yardimKutusu() {
  const liste = el('div', { class: 'gr-yardim-liste' }, el('a', { href: kokYol('destek/'), class: 'gr-yardim-bag' }, ikon('gelen', 16), 'Destek sayfası'));
  void destekBilgisi().then((d) => {
    if (!d) return;
    const rakam = (t: string) => t.replace(/[^\d+]/g, '');
    doldur(liste,
      d.tel ? el('a', { href: `tel:${rakam(d.tel)}`, class: 'gr-yardim-bag' }, ikon('telefon', 16), d.tel) : null,
      d.whatsapp ? el('a', { href: `https://wa.me/${rakam(d.whatsapp).replace(/^\+/, '')}`, class: 'gr-yardim-bag', target: '_blank', rel: 'noopener' }, ikon('mesaj', 16), 'WhatsApp') : null,
      d.eposta ? el('a', { href: `mailto:${d.eposta}`, class: 'gr-yardim-bag' }, ikon('posta', 16), d.eposta) : null,
    );
  });
  return el('div', { class: 'gr-yardim' }, el('strong', {}, 'Yardım mı gerekiyor?'), el('p', {}, 'Giriş bilgileriniz için KASVİA destek ekibine ulaşın.'), liste);
}

export function girisEkrani(kok: HTMLElement, a: GirisAyar, hata?: GirisHatasi) {
  const id = el('input', { type: 'text', inputmode: 'numeric', autocomplete: 'username', required: true, maxlength: '8', id: 'yn-id', placeholder: '7 haneli ID', spellcheck: 'false' });
  const sifre = el('input', { type: 'password', autocomplete: 'current-password', required: true, id: 'yn-sifre', placeholder: 'Şifreniz' });
  const goster = el('button', { type: 'button', class: 'gr-goster', 'aria-label': 'Şifreyi göster', 'aria-pressed': 'false' }, ikon('goz', 18));
  goster.onclick = () => {
    const acik = sifre.type === 'password';
    sifre.type = acik ? 'text' : 'password';
    goster.setAttribute('aria-pressed', String(acik));
    goster.setAttribute('aria-label', acik ? 'Şifreyi gizle' : 'Şifreyi göster');
    doldur(goster, ikon(acik ? 'gozKapali' : 'goz', 18));
    sifre.focus();
  };
  const capsUyari = el('p', { class: 'gr-caps', hidden: true, 'aria-live': 'polite' }, ikon('uyari', 14), 'Büyük harf kilidi (Caps Lock) açık.');
  sifre.addEventListener('keyup', (e) => (capsUyari.hidden = !e.getModifierState?.('CapsLock')));
  const mesaj = el('div', { class: 'yn-giris-hata', role: 'alert', hidden: !hata });
  const hataYaz = (h: GirisHatasi) => {
    doldur(mesaj, el('span', {}, h.mesaj), h.bag ? el('a', { href: h.bag.href, class: 'yn-bag' }, h.bag.metin, ikon('ileri', 16)) : null);
    mesaj.hidden = false;
  };
  if (hata) hataYaz(hata);
  const gonder = el('button', { class: 'gr-gonder', type: 'submit' }, el('span', {}, 'Giriş yap'), ikon('ileri', 18));
  const t = a.tanitim;
  const sol = el(
    'section',
    { class: 'gr-sol' },
    el('div', { class: 'gr-desen', 'aria-hidden': 'true' }),
    markaAlani(a.ortak),
    el(
      'div',
      { class: 'gr-tanitim' },
      el('span', { class: 'gr-etiket' }, t.etiket),
      el('h1', {}, t.baslik[0], ' ', el('em', {}, t.baslik[1])),
      el('ul', {}, ...t.maddeler.map((m) => el('li', {}, el('span', { class: 'gr-tik' }, ikon('onay', 14)), m))),
    ),
    el('p', { class: 'gr-alt' }, ikon('kilit', 14), `Şifreli bağlantı · © ${new Date().getFullYear()} KASVİA`),
  );
  const form = el(
    'form',
    { class: 'gr-form', novalidate: true, 'aria-labelledby': 'gr-baslik' },
    el('div', { class: 'gr-form-ust' }, el('span', { class: 'gr-guvenli' }, ikon('kilit', 14), 'Güvenli giriş'), el('span', { class: 'gr-panel-ad' }, a.altYazi)),
    el('div', { class: 'gr-form-bas' }, el('h2', { id: 'gr-baslik' }, 'Hoş geldiniz'), el('p', {}, a.ortak?.ad ? `${a.ortak.ad} hesabınızla giriş yapın.` : 'Hesabınızla giriş yapın.')),
    el('label', { class: 'gr-alan', for: 'yn-id' }, 'Kullanıcı ID'),
    el('div', { class: 'gr-girdi' }, ikon('kullanici', 18), id),
    el('label', { class: 'gr-alan', for: 'yn-sifre' }, 'Şifre'),
    el('div', { class: 'gr-girdi' }, ikon('kilit', 18), sifre, goster),
    capsUyari,
    mesaj,
    gonder,
    el('p', { class: 'gr-ipucu' }, a.ipucu),
  );
  form.onsubmit = async (e) => {
    e.preventDefault();
    mesaj.hidden = true;
    if (!/^([1-9][0-9]{6}|[A-Za-z]{2}[0-9]{6})$/.test(id.value.trim()) || !sifre.value) {
      hataYaz({ mesaj: 'Kullanıcı ID 7 haneli olmalı; şifre boş olamaz.' });
      return;
    }
    gonder.disabled = true;
    doldur(gonder, el('span', { class: 'yn-donen' }), el('span', {}, 'Giriş yapılıyor…'));
    try {
      await a.girisYap(id.value, sifre.value);
    } catch (h) {
      hataYaz({ mesaj: (h as Error).message });
      gonder.disabled = false;
      doldur(gonder, el('span', {}, 'Giriş yap'), ikon('ileri', 18));
    }
  };
  const altBaglar = el(
    'nav',
    { class: 'gr-alt-baglar', 'aria-label': 'Diğer bağlantılar' },
    el('a', { href: kokYol('') }, ikon('geri', 14), 'kasvia.app'),
    a.digerPanel ? el('a', { href: a.digerPanel.href }, a.digerPanel.metin) : null,
  );
  doldur(kok, el('main', { class: 'gr' }, sol, el('section', { class: 'gr-sag' }, el('div', { class: 'gr-sag-ic' }, form, yardimKutusu(), altBaglar))));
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
  tanitim: GirisTanitim;
  /** Giriş ekranında KASVİA'nın yanında gösterilecek kurum (ör. bu cihazda son giren acente). */
  ortak?: () => OrtakMarka | null;
  digerPanel?: { metin: string; href: string };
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
      return girisEkrani(a.kok, { altYazi: a.altYazi, ipucu: a.ipucu, tanitim: a.tanitim, ortak: a.ortak?.(), digerPanel: a.digerPanel, girisYap: (i, s) => veri.girisYap(i, s) }, hata);
    }
    a.girdi?.();
    kapat = a.kabuk(veri, k);
  });
}
