import { acenteMuhasebesi } from './muhasebe';
import type { Baglam } from './baglam';
import { slugHatasi, slugOner } from '../lib/acente-giris';
import { alan, bildir, doldur, dugme, el, hataGoster, ikon, kopyaSatiri, kopyala, logoKucult, logoSrc, onayla, pencere } from '../panel-ortak/ui';
import { API_HAZIR } from '../config';
import { gonderKutusu } from '../panel-ortak/gonder';
import type { Acente, Kisi } from './uygulama-verisi';

const rozet = (metin: string, tur: string) => el('span', { class: `yn-rozet ${tur}` }, metin);
const bos = (mesaj: string) => el('p', { class: 'yn-bos', role: 'status' }, mesaj);
const hata = (e: Error) => bos(e.message.includes('permission') ? 'Firebase bu kayıtları okumaya izin vermedi. Oturum yetkinizi kontrol edin.' : 'Firebase kayıtları yüklenemedi.');
const roller: Record<string, string> = {
  misafir: 'Misafir', acente_admin: 'Acente yetkilisi', rehber: 'Rehber', super_admin: 'Süper admin',
  yonetici: 'Yönetici', destek: 'Destek', muhasebe: 'Muhasebe', esnaf: 'Esnaf',
};

function tablo(basliklar: string[], satirlar: HTMLTableRowElement[], bosMesaj: string) {
  if (!satirlar.length) return bos(bosMesaj);
  return el('div', { class: 'yn-tablo-kap' }, el('table', { class: 'yn-tablo' },
    el('thead', {}, el('tr', {}, basliklar.map((baslik) => el('th', { scope: 'col' }, baslik)))),
    el('tbody', {}, satirlar),
  ));
}

const kokAdres = () => new URL('../', document.baseURI).href.replace(/^https?:\/\//, '');
const girisUrl = (a: Pick<Acente, 'giris_slug'>) => new URL(a.giris_slug ? `../${a.giris_slug}/` : '../acente-paneli/', document.baseURI).href;
const basHarf = (ad: string) => ad.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]!.toLocaleUpperCase('tr')).join('') || '•';
function acenteLogosu(a: Pick<Acente, 'name' | 'logo_base64'>, boyut: 'kucuk' | 'buyuk' = 'kucuk') {
  const src = logoSrc(a.logo_base64);
  return el('span', { class: `yn-ac-logo yn-ac-logo-${boyut}`, 'aria-hidden': 'true' }, src ? el('img', { src, alt: '' }) : basHarf(a.name));
}
const formBolumu = (baslik: string, aciklama: string | null, ...cocuk: (Node | null)[]) =>
  el('section', { class: 'yn-form-bolum' }, el('header', {}, el('h4', {}, baslik), aciklama ? el('p', {}, aciklama) : null), el('div', { class: 'yn-form-izgara' }, ...cocuk));
const tam = (n: Node) => el('div', { class: 'yn-izgara-tam' }, n);

/** Giriş adresi girişi: addan öneri, canlı denetim ve önizleme. */
function slugAlani(baslangic: string, ad?: HTMLInputElement) {
  const slug = el('input', { maxlength: '40', value: baslangic, placeholder: 'ornek-turizm', spellcheck: 'false', autocapitalize: 'off', 'aria-describedby': 'yn-slug-bilgi' });
  let elleDegisti = !!baslangic;
  const bilgi = el('p', { class: 'yn-ipucu', id: 'yn-slug-bilgi' });
  const ciz = () => {
    const v = slug.value.trim();
    const h = slugHatasi(v);
    slug.setCustomValidity(h);
    bilgi.textContent = h || (v ? `Acentenin giriş sayfası: ${kokAdres()}${v}/ · Kaydettikten sonra en geç 10–15 dakikada açılır.` : 'Boş bırakılırsa acente yetkilileri genel acente girişini kullanır.');
    bilgi.classList.toggle('yn-hata-metin', !!h);
  };
  slug.oninput = () => {
    slug.value = slug.value.toLocaleLowerCase('tr').replace(/\s+/g, '-');
    elleDegisti = true;
    ciz();
  };
  ad?.addEventListener('input', () => {
    if (!elleDegisti) {
      slug.value = slugOner(ad.value);
      ciz();
    }
  });
  ciz();
  return { slug, dugum: el('div', {}, el('div', { class: 'yn-slug' }, el('span', {}, kokAdres()), slug), bilgi) };
}

function acenteFormu(b: Baglam, acente?: Acente) {
  const ad = el('input', { required: true, maxlength: '120', value: acente?.name, autocomplete: 'organization' });
  const telefon = el('input', { type: 'tel', maxlength: '40', value: acente?.phone });
  const eposta = el('input', { type: 'email', maxlength: '254', value: acente?.email });
  const adres = el('textarea', { maxlength: '500', rows: '2' }, acente?.address);
  const aciklama = el('textarea', { maxlength: '1200', rows: '3' }, acente?.description);
  const aktif = el('input', { type: 'checkbox', checked: acente?.is_active ?? true });
  // Logo: tarayıcıda küçültülür, agencies.logo_base64'e yazılır (acente giriş sayfasında gösterilir).
  let logo = acente?.logo_base64 ?? '';
  const onizleme = el('span', { class: 'yn-logo-kutu' });
  const logoDosya = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/svg+xml', class: 'yn-gorunmez' });
  const kaldir = el('button', { type: 'button', class: 'yn-bag' }, 'Logoyu kaldır');
  const logoCiz = () => {
    const src = logoSrc(logo);
    doldur(onizleme, src ? el('img', { src, alt: 'Logo önizlemesi' }) : el('span', { class: 'yn-logo-yer' }, ikon('dosya', 22), 'Logo yok'));
    kaldir.hidden = !logo;
  };
  const logoAl = async (f?: File | null) => {
    if (!f) return;
    try {
      logo = await logoKucult(f);
      logoCiz();
    } catch (e) {
      hataGoster(e);
    }
  };
  logoDosya.onchange = () => void logoAl(logoDosya.files?.[0]).then(() => (logoDosya.value = ''));
  kaldir.onclick = () => ((logo = ''), logoCiz());
  logoCiz();
  const surukle = el(
    'label',
    { class: 'yn-logo-alan' },
    onizleme,
    el('span', { class: 'yn-logo-metin' }, el('strong', {}, 'Logo seçin ya da buraya sürükleyin'), el('small', {}, 'PNG, JPG, WebP ya da SVG · şeffaf zeminli PNG en iyisi · 256 px’e küçültülür')),
    logoDosya,
  );
  surukle.ondragover = (e) => (e.preventDefault(), surukle.classList.add('yn-surukleniyor'));
  surukle.ondragleave = () => surukle.classList.remove('yn-surukleniyor');
  surukle.ondrop = (e) => {
    e.preventDefault();
    surukle.classList.remove('yn-surukleniyor');
    void logoAl(e.dataTransfer?.files?.[0]);
  };
  const { slug, dugum: slugDugum } = slugAlani(acente?.giris_slug ?? '', ad);
  const form = el(
    'form',
    { class: 'yn-acente-form' },
    formBolumu('Acente bilgileri', null, tam(alan('Acente adı', ad)), alan('Telefon', telefon), alan('E-posta', eposta), tam(alan('Adres', adres)), tam(alan('Açıklama', aciklama))),
    formBolumu('Marka ve giriş bağlantısı', 'Logo ve bağlantı, acentenin kendi giriş sayfasında KASVİA logosunun yanında görünür.', tam(el('div', {}, surukle, kaldir)), tam(alan('Giriş adresi', slugDugum))),
    formBolumu('Durum', null, tam(el('label', { class: 'yn-anahtar-dugme yn-yesil' }, aktif, el('span', {}, 'Acente aktif'), el('small', { class: 'yn-alt-metin' }, ' · pasif acentenin yetkilileri giremez, giriş bağlantısı kapanır')))),
  );
  form.onsubmit = (e) => e.preventDefault();
  pencere(acente ? `Acenteyi düzenle · ${acente.name}` : 'Yeni acente', form, [{
    metin: 'Kaydet', tur: 'ana', tik: async () => {
      ad.setCustomValidity(ad.value.trim() ? '' : 'Acente adı girin.');
      if (!form.reportValidity()) return false;
      await b.veri.uygulama.acenteKaydet({
        name: ad.value.trim(), phone: telefon.value.trim(), email: eposta.value.trim(),
        address: adres.value.trim(), description: aciklama.value.trim(), is_active: aktif.checked, logo_base64: logo,
        giris_slug: slug.value.trim(),
      }, acente?.id);
      bildir('Acente kaydedildi.');
    },
  }], true);
}

/** Yalnız giriş bağlantısı oluşturma / değiştirme (diğer alanlar aynen kalır). */
function baglantiFormu(b: Baglam, a: Acente) {
  const { slug, dugum } = slugAlani(a.giris_slug || slugOner(a.name));
  const form = el('form', { class: 'yn-uygulama-form' },
    el('p', {}, `${a.name} için özel giriş adresi. Yetkililer bu adresten acentenin logosuyla giriş yapar.`), alan('Giriş adresi', dugum));
  form.onsubmit = (e) => e.preventDefault();
  pencere(a.giris_slug ? 'Giriş bağlantısını değiştir' : 'Giriş bağlantısı oluştur', form, [{
    metin: 'Kaydet', tur: 'ana', tik: async () => {
      if (!slug.value.trim()) slug.setCustomValidity('Bir adres girin.');
      if (!form.reportValidity()) return false;
      const { id: _id, demo: _demo, ...alanlar } = a;
      await b.veri.uygulama.acenteKaydet({ ...alanlar, giris_slug: slug.value.trim() }, a.id);
      bildir('Giriş bağlantısı kaydedildi; en geç 10–15 dakikada açılır.');
    },
  }]);
}

type GirisSecenek = { telefon?: string; eposta?: string; not?: string; rol?: string; kayitli?: boolean };

/** Giriş bilgileri: kopyala ya da WhatsApp / SMS / e-postayla kişiye gönder. Yetkili: panel adresi; misafir: uygulama. */
function girisBilgileriPenceresi(a: Acente | undefined, ad: string, loginId: string, sifre: string, o: GirisSecenek = {}) {
  const yetkili = (o.rol ?? 'acente_admin') === 'acente_admin';
  const url = a && yetkili ? girisUrl(a) : '';
  const acenteAdi = a?.name ?? '';
  const mesaj = yetkili
    ? `KASVİA Acente Paneli\n${acenteAdi}\n\nSayın ${ad},\nGiriş adresi: ${url}\nKullanıcı ID: ${loginId}\nŞifre: ${sifre}\n\nAynı bilgilerle KASVİA uygulamasına da girebilirsiniz. Şifrenizi kimseyle paylaşmayın.`
    : `KASVİA${acenteAdi ? ` · ${acenteAdi}` : ''}\n\nSayın ${ad},\nKASVİA uygulamasına giriş bilgileriniz:\nKullanıcı ID: ${loginId}\nŞifre: ${sifre}\n\nBu bilgileri kimseyle paylaşmayın.`;
  pencere('Giriş bilgileri', el('div', { class: 'yn-giris-bilgi' },
    el('div', { class: 'yn-giris-bilgi-bas' }, a ? acenteLogosu(a) : el('span', { class: 'yn-avatar' }, basHarf(ad)),
      el('div', {}, el('strong', {}, ad), el('span', {}, `${acenteAdi ? `${acenteAdi} · ` : ''}${roller[o.rol ?? 'acente_admin'] ?? ''}`))),
    url ? kopyaSatiri('Giriş adresi', url) : null,
    kopyaSatiri('Kullanıcı ID', loginId),
    kopyaSatiri('Şifre', sifre, true),
    o.not ? el('p', { class: 'yn-ipucu' }, o.not) : null,
    gonderKutusu({ telefon: o.telefon ?? '', eposta: o.eposta, konu: yetkili ? `KASVİA acente paneli giriş bilgileri` : 'KASVİA giriş bilgileri', mesaj }),
    el('div', { class: 'yn-uyari-kutu' }, ikon('uyari', 18), el('span', {}, o.kayitli
      ? 'Bu, hesap açılırken üretilen ilk şifredir. Kişi şifresini değiştirdiyse geçerli olmayabilir; o durumda yeni şifre verin.'
      : 'İlk şifre kayıtlarda saklanır; yetkili listesindeki "Giriş bilgisi gönder" ile sonradan da gönderebilirsiniz.')),
  ), [{ metin: 'Tümünü kopyala', tik: () => (void kopyala(mesaj, 'Giriş bilgileri kopyalandı'), false) }, { metin: 'Kapat', tur: 'ana' }]);
}

/** Kayıtlı ilk şifreyle giriş bilgisini yeniden göster / gönder. */
async function girisGonder(b: Baglam, a: Acente, k: Kisi) {
  try {
    const sifre = await b.veri.uygulama.ilkSifre(k.id);
    if (!sifre) throw new Error(`${k.ad} için kayıtlı ilk şifre yok (bu özellikten önce açılmış hesap). "Yeni şifre ver" ile yeni giriş bilgisi üretin.`);
    girisBilgileriPenceresi(a, k.ad, k.loginId, sifre, { telefon: k.telefon, eposta: k.eposta, rol: k.rol, kayitli: true });
  } catch (e) {
    hataGoster((e as { code?: string }).code === 'permission-denied' ? new Error('Kayıtlı şifreler okunamadı (Firestore izni henüz tanımlı değil).') : e);
  }
}

function yetkiliFormu(b: Baglam, a: Acente) {
  const ad = el('input', { required: true, maxlength: '60', autocomplete: 'off' });
  const tc = el('input', { required: true, inputmode: 'numeric', pattern: '[1-9][0-9]{10}', maxlength: '11', autocomplete: 'off' });
  const tel = el('input', { type: 'tel', maxlength: '30', autocomplete: 'off' });
  const form = el('form', { class: 'yn-uygulama-form', autocomplete: 'off' },
    el('p', { class: 'yn-ipucu' }, `${a.name} için acente paneli ve uygulamaya giriş yapabilen yetkili hesabı açılır. Kullanıcı ID ve şifre otomatik üretilir.`),
    alan('Ad soyad', ad), alan('T.C. kimlik numarası', tc), alan('Telefon', tel));
  form.onsubmit = (e) => e.preventDefault();
  pencere('Yetkili hesabı oluştur', form, [{
    metin: 'Hesabı oluştur', tur: 'ana', tik: async () => {
      ad.setCustomValidity(ad.value.trim() ? '' : 'Ad soyad girin.');
      if (!form.reportValidity()) return false;
      const { loginId, sifre } = await b.veri.uygulama.kisiEkle(ad.value.trim(), tc.value, tel.value.trim(), 'acente_admin', a.id);
      girisBilgileriPenceresi(a, ad.value.trim(), loginId, sifre, { telefon: tel.value.trim() });
    },
  }]);
}

async function yetkiliKaldir(b: Baglam, a: Acente, k: Kisi) {
  if (!(await onayla(`${k.ad} (ID ${k.loginId || '—'}) ${a.name} panel yetkilisi olmaktan çıkarılacak; acente paneline ve uygulamaya bu hesapla giriş kapanır.`, 'Yetkiyi kaldır', true))) return;
  try {
    await b.veri.uygulama.kisiKaldir(k);
    bildir('Yetkili kaldırıldı.');
  } catch (e) {
    hataGoster(e);
  }
}

async function girisYenile(b: Baglam, a: Acente, k: Kisi) {
  const metin = API_HAZIR
    ? `${k.ad} için yeni şifre üretilecek. Kullanıcı ID (${k.loginId}) aynı kalır; eski şifre ve açık oturumlar geçersiz olur.`
    : `${k.ad} için yeni Kullanıcı ID ve şifre üretilecek; eski ID (${k.loginId || '—'}) ile giriş kapanır. (Sunucu hizmeti kurulunca bu işlem ID'yi koruyarak yalnız şifreyi yeniler.)`;
  if (!(await onayla(metin, API_HAZIR ? 'Şifreyi sıfırla' : 'Giriş bilgilerini yenile', true))) return;
  try {
    const r = await b.veri.uygulama.girisBilgisiYenile(k);
    girisBilgileriPenceresi(a, k.ad, r.loginId, r.sifre, {
      telefon: k.telefon, eposta: k.eposta, not: r.yeniHesap ? `Yeni Kullanıcı ID verildi. Eski ID (${k.loginId || '—'}) artık kullanılamaz.` : undefined,
    });
  } catch (e) {
    hataGoster(e);
  }
}

function bilgiListesi(degerler: [string, string][]) {
  return el('dl', { class: 'yn-uygulama-form' },
    degerler.map(([etiket, deger]) => el('div', {}, el('dt', {}, el('strong', {}, etiket)), el('dd', {}, deger || '—'))));
}

function kisiYonetilebilir(b: Baglam, kisi: Kisi) {
  return (b.superMi || b.ben.rol === 'yonetici') && kisi.tasinabilir && kisi.id !== b.ben.uid;
}

async function kisiKaldir(b: Baglam, kisi: Kisi) {
  if (!await onayla(`${kisi.ad} silinecek: uygulama profili, rolü ve giriş ID kaydı veritabanından kaldırılır; bu ID ile uygulamaya giriş kapanır. Bu işlem geri alınamaz.`, 'Sil', true)) return;
  await b.veri.uygulama.kisiKaldir(kisi);
  bildir('Kişi silindi.');
}

function kisiDetayi(b: Baglam, kisi: Kisi, acenteAdi: string) {
  const konum = el('div');
  const konumuGorebilir = b.superMi || b.ben.rol === 'yonetici';
  const govde = el('div', {}, bilgiListesi([
    ['Kullanıcı ID', kisi.loginId],
    ['Rol', roller[kisi.rol] ?? kisi.rol],
    ['Acente', acenteAdi],
    ['Telefon', kisi.telefon],
    ['E-posta', kisi.eposta],
    ['Kayıt durumu', `${kisi.demo ? 'Deneme' : 'Normal'}${kisi.devreDisi ? ' · Devre dışı' : ''}`],
  ]), konumuGorebilir ? el('h4', {}, 'Uygulamadaki son konum') : null, konum);
  let kapat: (() => void) | undefined;
  if (konumuGorebilir) {
    doldur(konum, bos('Konum kaydı okunuyor…'));
    kapat = b.veri.uygulama.konumuDinle(kisi, (k) => {
      doldur(konum, k ? bilgiListesi([
        ['Kayıt zamanı', k.zaman.toLocaleString('tr-TR')],
        ['Koordinatlar', `${k.enlem.toFixed(6)}, ${k.boylam.toFixed(6)}`],
        ['Doğruluk', k.dogruluk === undefined ? '' : `±${Math.round(k.dogruluk)} metre`],
      ]) : bos('Paylaşılan acente konumu bulunamadı.'));
    }, (e) => doldur(konum, hata(e)));
  }
  pencere(kisi.ad || 'Kişi detayı', govde, [{ metin: 'Kapat' }], false, () => kapat?.());
}

function acenteDetayi(b: Baglam, a: Acente) {
  const finansYetkisi = b.superMi || b.ben.rol === 'muhasebe';
  const yonetebilir = b.superMi || b.ben.rol === 'yonetici';
  const muhasebe = el('div');
  const kisiler = el('div', {}, bos('Bağlı kişiler yükleniyor…'));
  const yetkililer = el('div', { class: 'yn-yetkili-liste' }, bos('Yükleniyor…'));

  // Giriş bağlantısı: özel adres varsa bağlantı + yayın durumu; yoksa oluşturma çağrısı.
  const durum = el('span', { class: 'yn-rozet yn-r-sonuk' }, 'Denetleniyor…');
  const baglanti = a.giris_slug
    ? el('div', {},
      kopyaSatiri('Bağlantı', girisUrl(a)),
      el('div', { class: 'yn-ac-kart-alt' }, durum,
        el('a', { class: 'yn-dugme yn-sade yn-kucuk', href: girisUrl(a), target: '_blank', rel: 'noopener' }, ikon('disari', 16), 'Aç'),
        b.superMi ? dugme('Değiştir', () => baglantiFormu(b, a), 'sade') : null))
    : el('div', {},
      el('p', { class: 'yn-alt-metin' }, 'Bu acentenin özel giriş bağlantısı yok; yetkililer genel acente girişini kullanır.'),
      kopyaSatiri('Genel giriş', girisUrl(a)),
      b.superMi && a.is_active ? el('div', { class: 'yn-ac-kart-alt' }, dugme('Giriş bağlantısı oluştur', () => baglantiFormu(b, a), 'ana', 'arti')) : null);
  if (a.giris_slug) {
    fetch(girisUrl(a), { method: 'HEAD', cache: 'no-store', credentials: 'omit' })
      .then((r) => {
        durum.className = `yn-rozet ${r.ok ? 'yn-r-iyi' : 'yn-r-yeni'}`;
        durum.textContent = r.ok ? 'Yayında' : a.is_active ? 'Yayına giriyor (10–15 dk)' : 'Kapalı (acente pasif)';
      })
      .catch(() => (durum.textContent = 'Denetlenemedi'));
  }

  const kart = (baslik: string, ikonAd: string, ...cocuk: (Node | null)[]) =>
    el('section', { class: 'yn-ac-kart' }, el('h4', {}, ikon(ikonAd, 18), baslik), ...cocuk);
  const govde = el('div', { class: 'yn-ac-detay' },
    el('header', { class: 'yn-ac-bas' }, acenteLogosu(a, 'buyuk'),
      el('div', {}, el('h3', {}, a.name || 'Adsız acente'),
        el('div', { class: 'yn-ac-rozetler' }, rozet(a.is_active ? 'Aktif' : 'Pasif', a.is_active ? 'yn-r-iyi' : 'yn-r-sonuk'), a.demo ? rozet('Deneme kaydı', 'yn-r-yeni') : null)),
      el('div', { class: 'yn-ac-kimlik' }, kopyaSatiri('Acente kimliği', a.id))),
    el('div', { class: 'yn-ac-izgara' },
      kart('Giriş bağlantısı', 'disari', baglanti),
      kart('Panel yetkilileri', 'anahtar', yetkililer,
        yonetebilir && a.is_active ? el('div', { class: 'yn-ac-kart-alt' }, dugme('Yetkili hesabı oluştur', () => yetkiliFormu(b, a), 'ana', 'arti')) : null),
      kart('İletişim', 'telefon', bilgiListesi([['Telefon', a.phone], ['E-posta', a.email], ['Adres', a.address], ['Açıklama', a.description]]))),
    el('section', { class: 'yn-ac-kart' }, el('h4', {}, ikon('pano', 18), 'Bağlı kişiler'),
      yonetebilir && a.is_active ? el('div', { class: 'yn-ac-kart-alt yn-ust' }, dugme('Bu acenteye kişi ekle', () => kisiFormu(b, [a], a.id), 'sade', 'arti')) : null,
      kisiler),
    finansYetkisi ? muhasebe : null);

  const kapat = b.veri.uygulama.kisileriDinle((liste) => {
    const yetkili = liste.filter((k) => k.rol === 'acente_admin');
    doldur(yetkililer, yetkili.length
      ? el('ul', {}, yetkili.map((k) => el('li', {},
        el('span', { class: 'yn-avatar' }, basHarf(k.ad)),
        el('div', { class: 'yn-yetkili-ad' }, el('strong', {}, k.ad || 'Adsız'), el('span', {}, k.loginId ? `ID ${k.loginId}` : 'ID yok', k.devreDisi ? ' · devre dışı' : '')),
        k.loginId ? el('button', { type: 'button', class: 'yn-ikon-dugme yn-kucuk', title: 'ID kopyala', 'aria-label': `${k.ad} ID kopyala`, onclick: () => kopyala(k.loginId, 'Kullanıcı ID kopyalandı') }, ikon('kopya', 16)) : null,
        yonetebilir && kisiYonetilebilir(b, k) ? el('div', { class: 'yn-yetkili-islem' },
          dugme('Giriş bilgisi gönder', () => girisGonder(b, a, k), 'sade', 'mesaj'),
          dugme(API_HAZIR ? 'Şifre sıfırla' : 'Yeni şifre ver', () => girisYenile(b, a, k), 'sade', 'anahtar'),
          dugme('Yetkiyi kaldır', () => yetkiliKaldir(b, a, k), 'tehlike', 'silme')) : null)))
      : el('p', { class: 'yn-alt-metin' }, 'Henüz yetkili hesabı yok. Acentenin panele girebilmesi için bir yetkili hesabı oluşturun.'),
      yetkili.length ? el('p', { class: 'yn-ipucu' }, 'Hesap açılırken üretilen ilk şifre saklanır; "Giriş bilgisi gönder" ile WhatsApp, SMS ya da e-postayla yeniden gönderebilirsiniz. Şifresini unutan yetkiliye "Yeni şifre ver" ile yeni giriş bilgisi üretin.') : null);
    doldur(kisiler, el('p', { class: 'yn-ipucu' }, `${liste.length} kişi`),
      tablo(['Ad soyad', 'Rol', 'Kullanıcı ID', 'Kayıt türü', ...(yonetebilir ? ['İşlem'] : [])], liste.map((k) => el('tr', {},
        el('td', {}, dugme(k.ad || 'Adsız kişi', () => kisiDetayi(b, k, a.name), 'sade')),
        el('td', {}, roller[k.rol] ?? k.rol),
        el('td', {}, k.loginId || '—'),
        el('td', {}, k.demo ? 'Deneme' : 'Normal'),
        yonetebilir ? el('td', {},
          kisiYonetilebilir(b, k) && !k.bireysel ? dugme('Sil', () => kisiKaldir(b, k), 'tehlike') : null) : null,
      )), 'Bu acenteye bağlı kişi yok.'));
  }, (e) => (doldur(kisiler, hata(e)), doldur(yetkililer, hata(e))), a.id);
  const kapatMuhasebe = finansYetkisi ? acenteMuhasebesi(b, a.id, muhasebe) : undefined;
  const islemler: NonNullable<Parameters<typeof pencere>[2]> = [{ metin: 'Kapat' }];
  if (b.superMi) {
    if (!a.is_active) islemler.unshift({ metin: 'Acenteyi sil', tur: 'tehlike', tik: async () => {
      if (!await onayla(`${a.name} acente kaydı kalıcı olarak silinecek.`, 'Acenteyi sil', true)) return false;
      await b.veri.uygulama.acenteSil(a);
      bildir('Acente silindi.');
    } });
    const durumIslemi = a.is_active ? 'Pasife al' : 'Aktif et';
    islemler.push({ metin: durumIslemi, tik: async () => {
      if (!await onayla(`${a.name} ${a.is_active ? 'pasife alınacak; yetkilileri panele giremez ve giriş bağlantısı kapanır' : 'aktif edilecek'}.`, durumIslemi, a.is_active)) return false;
      await b.veri.uygulama.acenteDurumuDegistir(a.id, !a.is_active);
      bildir(a.is_active ? 'Acente pasife alındı.' : 'Acente aktif edildi.');
    } });
    islemler.push({ metin: 'Düzenle', tur: 'ana', tik: () => { acenteFormu(b, a); return false; } });
  }
  pencere(a.name || 'Acente detayı', govde, islemler, true, () => {
    kapat();
    kapatMuhasebe?.();
  });
}

export function acenteler(k: HTMLElement, b: Baglam) {
  const liste = el('div', {}, bos('Acenteler yükleniyor…'));
  doldur(k, el('div', { class: 'yn-bolum-bas' }, el('h2', {}, 'Acenteler'),
    b.superMi ? dugme('Acente ekle', () => acenteFormu(b), 'ana') : null), liste);
  return b.veri.uygulama.acenteleriDinle((acenteler) => {
    doldur(liste, el('p', { class: 'yn-ipucu' }, `${acenteler.length} acente · ${acenteler.filter((a) => a.demo).length} deneme kaydı`),
      tablo(['Acente', 'Durum', 'Giriş bağlantısı', 'Kayıt türü', 'İletişim', ...(b.superMi ? ['İşlem'] : [])],
      acenteler.map((a) => el('tr', {},
        el('td', {}, el('button', { type: 'button', class: 'yn-ac-satir', onclick: () => acenteDetayi(b, a) }, acenteLogosu(a), el('span', {}, a.name || 'Adsız acente'))),
        el('td', {}, rozet(a.is_active ? 'Aktif' : 'Pasif', a.is_active ? 'yn-r-iyi' : 'yn-r-sonuk')),
        el('td', {}, a.giris_slug ? el('code', { class: 'yn-kisa-kod' }, `/${a.giris_slug}/`) : el('span', { class: 'yn-alt-metin' }, '—')),
        el('td', {}, a.demo ? 'Deneme' : 'Normal'),
        el('td', {}, [a.phone, a.email].filter(Boolean).join(' · ') || '—'),
        b.superMi ? el('td', {}, dugme('Düzenle', () => acenteFormu(b, a))) : null,
      )), 'Henüz acente kaydı yok.'));
  }, (e) => doldur(liste, hata(e)));
}

function acenteSec(acenteler: Acente[], aktifId = '', ayrilabilir = false) {
  const secim = el('select', { required: !ayrilabilir },
    el('option', { value: '' }, ayrilabilir ? 'Acentesiz' : 'Acente seçin'),
    acenteler.filter((a) => a.is_active || a.id === aktifId).map((a) =>
      el('option', { value: a.id, disabled: !a.is_active }, a.name || 'Adsız acente')),
  );
  secim.value = aktifId;
  return secim;
}

function kisiFormu(b: Baglam, acenteler: Acente[], seciliAcente?: string) {
  const ad = el('input', { required: true, maxlength: '60' });
  const tc = el('input', { required: true, inputmode: 'numeric', pattern: '[1-9][0-9]{10}', maxlength: '11' });
  const tel = el('input', { type: 'tel', maxlength: '30' });
  const rol = el('select', {}, el('option', { value: 'misafir' }, roller.misafir),
    el('option', { value: 'acente_admin' }, roller.acente_admin));
  const acente = acenteSec(acenteler, seciliAcente);
  const form = el('form', { class: 'yn-uygulama-form', autocomplete: 'off' }, alan('Ad soyad', ad), alan('T.C. kimlik numarası', tc),
    alan('Telefon', tel), alan('Hesap türü', rol), alan('Acente', acente));
  form.onsubmit = (e) => e.preventDefault();
  pencere('Kişi ekle', form, [{
    metin: 'Hesap oluştur', tur: 'ana', tik: async () => {
      ad.setCustomValidity(ad.value.trim() ? '' : 'Ad soyad girin.');
      if (!form.reportValidity()) return false;
      const { loginId, sifre } = await b.veri.uygulama.kisiEkle(ad.value.trim(), tc.value, tel.value.trim(), rol.value, acente.value);
      if (!form.isConnected) return;
      girisBilgileriPenceresi(acenteler.find((x) => x.id === acente.value), ad.value.trim(), loginId, sifre, { telefon: tel.value.trim(), rol: rol.value });
    },
  }]);
}

function atamaFormu(b: Baglam, kisi: Kisi, acenteler: Acente[]) {
  const secenekler = acenteler.filter((a) => !kisi.bireysel || !kisi.agencyId || a.id === kisi.agencyId);
  const secim = acenteSec(secenekler, kisi.agencyId, kisi.bireysel);
  const form = el('form', { class: 'yn-uygulama-form' }, alan('Acente', secim),
    el('p', { class: 'yn-ipucu' }, 'Acente değişince önceki sefer, otel ve oda atamaları temizlenir.'),
    kisi.bireysel && !kisi.agencyId ? el('p', { class: 'yn-ipucu' }, 'Bireysel kullanıcı, önce uygulamadan bu acenteye katılım talebi göndermelidir.') : null);
  form.onsubmit = (e) => e.preventDefault();
  pencere(`Acente ataması · ${kisi.ad}`, form, [{
    metin: 'Kaydet', tur: 'ana', tik: async () => {
      if (!form.reportValidity() || secim.selectedIndex < 0) return false;
      await b.veri.uygulama.acenteyeAta(kisi, secim.value);
      bildir('Acente ataması kaydedildi.');
    },
  }]);
}

export function kisiler(k: HTMLElement, b: Baglam) {
  const liste = el('div', {}, bos('Kişiler yükleniyor…'));
  const arama = el('input', { type: 'search', placeholder: 'Ad veya kullanıcı ID', 'aria-label': 'Kişi ara' });
  const yonetebilir = b.superMi || b.ben.rol === 'yonetici';
  let acenteler: Acente[] | undefined;
  let kisiler: Kisi[] | undefined;
  let acenteHatasi: Error | undefined;
  let kisiHatasi: Error | undefined;
  const ekle = dugme('Kişi ekle', () => acenteler && kisiFormu(b, acenteler), 'ana');
  ekle.disabled = true;

  const ciz = () => {
    ekle.disabled = !acenteler?.some((a) => a.is_active);
    if (kisiHatasi) return doldur(liste, hata(kisiHatasi));
    if (!kisiler) return;
    const acenteAdlari = new Map(acenteler?.map((a) => [a.id, a.name]));
    const terim = arama.value.trim().toLocaleLowerCase('tr');
    const sonuc = kisiler.filter((p) => p.ad.toLocaleLowerCase('tr').includes(terim) || p.loginId.toLowerCase().includes(terim));
    const satirlar = sonuc.map((p) => {
      const islemler = kisiYonetilebilir(b, p);
      const acenteAdi = !p.agencyId ? 'Acentesiz' : acenteAdlari.get(p.agencyId) || 'Acente adı alınamadı';
      return el('tr', {},
        el('td', {}, dugme(p.ad || 'Adsız kişi', () => kisiDetayi(b, p, acenteAdi), 'sade')),
        el('td', {}, p.loginId || '—'),
        el('td', {}, roller[p.rol] ?? p.rol, p.bireysel ? ' · Bireysel' : ''),
        el('td', {}, p.demo ? 'Deneme' : 'Normal', p.devreDisi ? ' · Devre dışı' : ''),
        el('td', {}, acenteAdi),
        yonetebilir ? el('td', {}, el('div', { class: 'yn-uygulama-islemler' },
          islemler && !p.devreDisi && acenteler ? dugme('Acente ata', () => atamaFormu(b, p, acenteler!)) : null,
          islemler && !p.bireysel ? dugme('Sil', () => kisiKaldir(b, p), 'tehlike') : null,
        )) : null,
      );
    });
    doldur(liste, acenteHatasi ? hata(acenteHatasi) : null,
      yonetebilir && acenteler && ekle.disabled ? el('p', { class: 'yn-ipucu' }, 'Kişi eklemek için önce aktif bir acente oluşturun.') : null,
      el('p', { class: 'yn-ipucu' }, `${sonuc.length} / ${kisiler.length} kişi · ${sonuc.filter((p) => p.demo).length} deneme kaydı`),
      tablo(['Ad soyad (A–Z)', 'Kullanıcı ID', 'Hesap türü', 'Kayıt durumu', 'Acente', ...(yonetebilir ? ['İşlemler'] : [])],
        satirlar, terim ? 'Aramaya uyan kişi yok.' : 'Henüz kişi kaydı yok.'));
  };

  arama.oninput = ciz;
  doldur(k, el('div', { class: 'yn-bolum-bas' }, el('h2', {}, 'Kişiler'), yonetebilir ? ekle : null),
    el('div', { class: 'yn-kart' }, el('label', { class: 'yn-alan' }, 'Kişi ara', arama)), liste);
  const acenteKapat = b.veri.uygulama.acenteleriDinle((a) => { acenteler = a; ciz(); },
    (e) => { acenteler = undefined; acenteHatasi = e; ciz(); });
  const kisiKapat = b.veri.uygulama.kisileriDinle((p) => { kisiler = p; ciz(); },
    (e) => { kisiler = undefined; kisiHatasi = e; ciz(); });
  return () => { acenteKapat(); kisiKapat(); };
}
