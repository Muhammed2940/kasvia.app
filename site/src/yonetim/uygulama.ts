import { acenteMuhasebesi } from './muhasebe';
import type { Baglam } from './baglam';
import { slugHatasi, slugOner } from '../lib/acente-giris';
import { alan, bildir, doldur, dugme, el, hataGoster, logoKucult, logoSrc, onayla, pencere } from '../panel-ortak/ui';
import type { Acente, Kisi } from './uygulama-verisi';

const bos = (mesaj: string) => el('p', { class: 'yn-bos', role: 'status' }, mesaj);
const hata = (e: Error) => bos(e.message.includes('permission') ? 'Firebase bu kayıtları okumaya izin vermedi. Oturum yetkinizi kontrol edin.' : 'Firebase kayıtları yüklenemedi.');
const roller: Record<string, string> = {
  misafir: 'Misafir', acente_admin: 'Acente yöneticisi', super_admin: 'Süper admin',
  yonetici: 'Yönetici', destek: 'Destek', muhasebe: 'Muhasebe', esnaf: 'Esnaf',
};

function tablo(basliklar: string[], satirlar: HTMLTableRowElement[], bosMesaj: string) {
  if (!satirlar.length) return bos(bosMesaj);
  return el('div', { class: 'yn-tablo-kap' }, el('table', { class: 'yn-tablo' },
    el('thead', {}, el('tr', {}, basliklar.map((baslik) => el('th', { scope: 'col' }, baslik)))),
    el('tbody', {}, satirlar),
  ));
}

function acenteFormu(b: Baglam, acente?: Acente) {
  const ad = el('input', { required: true, maxlength: '120', value: acente?.name });
  const telefon = el('input', { type: 'tel', maxlength: '40', value: acente?.phone });
  const eposta = el('input', { type: 'email', maxlength: '254', value: acente?.email });
  const adres = el('textarea', { maxlength: '500' }, acente?.address);
  const aciklama = el('textarea', { maxlength: '1200' }, acente?.description);
  const aktif = el('input', { type: 'checkbox', checked: acente?.is_active ?? true });
  // Logo: tarayıcıda küçültülür, agencies.logo_base64'e yazılır (acente paneli girişinde gösterilir).
  let logo = acente?.logo_base64 ?? '';
  const onizleme = el('img', { class: 'yn-logo-onizleme', alt: 'Acente logosu önizlemesi' });
  const logoDosya = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/svg+xml' });
  const kaldir = el('button', { type: 'button', class: 'yn-bag' }, 'Logoyu kaldır');
  const logoCiz = () => {
    onizleme.src = logoSrc(logo);
    onizleme.hidden = !logo;
    kaldir.hidden = !logo;
  };
  logoDosya.onchange = async () => {
    const f = logoDosya.files?.[0];
    if (!f) return;
    try {
      logo = await logoKucult(f);
      logoCiz();
    } catch (e) {
      hataGoster(e);
    }
    logoDosya.value = '';
  };
  kaldir.onclick = () => ((logo = ''), logoCiz());
  logoCiz();
  // Acenteye özel giriş adresi: kasvia.app/<slug>/ (acente_girisleri; site 10 dk içinde sayfayı üretir).
  const kokAdres = new URL('../', document.baseURI).href.replace(/^https?:\/\//, '');
  const slug = el('input', { maxlength: '40', value: acente?.giris_slug ?? '', placeholder: 'ornek-turizm', spellcheck: 'false', autocapitalize: 'off', pattern: '[a-z0-9][a-z0-9-]{1,38}[a-z0-9]' });
  let elleDegisti = !!acente?.giris_slug;
  const slugBilgi = el('p', { class: 'yn-ipucu' });
  const slugCiz = () => {
    const h = slugHatasi(slug.value.trim());
    slug.setCustomValidity(h);
    slugBilgi.textContent = h || (slug.value.trim() ? `Acentenin giriş adresi: ${kokAdres}${slug.value.trim()}/ (kaydettikten sonra en geç 10–15 dakikada açılır)` : 'Boş bırakılırsa acente genel girişi kullanır.');
    slugBilgi.classList.toggle('yn-hata-metin', !!h);
  };
  slug.oninput = () => {
    slug.value = slug.value.toLocaleLowerCase('tr').replace(/\s+/g, '-');
    elleDegisti = true;
    slugCiz();
  };
  ad.addEventListener('input', () => {
    if (!elleDegisti) {
      slug.value = slugOner(ad.value);
      slugCiz();
    }
  });
  slugCiz();
  const form = el('form', { class: 'yn-uygulama-form' }, alan('Acente adı', ad), alan('Telefon', telefon), alan('E-posta', eposta),
    alan('Adres', adres), alan('Açıklama', aciklama),
    alan('Logo (acente paneli girişinde görünür)', el('div', { class: 'yn-logo-yukle' }, onizleme, logoDosya, kaldir)),
    alan('Giriş adresi', el('div', { class: 'yn-slug' }, el('span', {}, kokAdres), slug)), slugBilgi,
    el('label', {}, aktif, ' Aktif'));
  form.onsubmit = (e) => e.preventDefault();
  pencere(acente ? 'Acenteyi düzenle' : 'Acente ekle', form, [{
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
  }]);
}

function bilgiListesi(degerler: [string, string][]) {
  return el('dl', { class: 'yn-uygulama-form' },
    degerler.map(([etiket, deger]) => el('div', {}, el('dt', {}, el('strong', {}, etiket)), el('dd', {}, deger || '—'))));
}

function kisiYonetilebilir(b: Baglam, kisi: Kisi) {
  return (b.superMi || b.ben.rol === 'yonetici') && kisi.tasinabilir && kisi.id !== b.ben.uid;
}

async function kisiKaldir(b: Baglam, kisi: Kisi) {
  if (!await onayla(`${kisi.ad} uygulamanın kişi listesinden kaldırılacak ve uygulama profiline erişimi sona erecek. Firebase kimlik kaydı kalır.`, 'Kaldır', true)) return;
  await b.veri.uygulama.kisiKaldir(kisi);
  bildir('Kişi profili kaldırıldı.');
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
  const muhasebe = el('div');
  const kisiler = el('div', {}, bos('Bağlı kişiler yükleniyor…'));
  const degerler: [string, string][] = [
    ['Durum', a.is_active ? 'Aktif' : 'Pasif'],
    ['Kayıt türü', a.demo ? 'Deneme' : 'Normal'],
    ['Telefon', a.phone],
    ['E-posta', a.email],
    ['Adres', a.address],
    ['Açıklama', a.description],
    ['Giriş adresi', a.giris_slug ? `${new URL(`../${a.giris_slug}/`, document.baseURI).href}` : ''],
  ];
  const yonetebilir = b.superMi || b.ben.rol === 'yonetici';
  const govde = el('div', {}, bilgiListesi(degerler), el('h4', {}, 'Bağlı kişiler'),
    yonetebilir && a.is_active ? dugme('Bu acenteye kişi ekle', () => kisiFormu(b, [a], a.id), 'ana') : null,
    kisiler, finansYetkisi ? muhasebe : null);
  const kapat = b.veri.uygulama.kisileriDinle((liste) => {
    doldur(kisiler, el('p', { class: 'yn-ipucu' }, `${liste.length} kişi`),
      tablo(['Ad soyad', 'Rol', 'Kayıt türü', ...(yonetebilir ? ['İşlem'] : [])], liste.map((k) => el('tr', {},
        el('td', {}, dugme(k.ad || 'Adsız kişi', () => kisiDetayi(b, k, a.name), 'sade')),
        el('td', {}, roller[k.rol] ?? k.rol),
        el('td', {}, k.demo ? 'Deneme' : 'Normal'),
        yonetebilir ? el('td', {},
          kisiYonetilebilir(b, k) && !k.bireysel ? dugme('Kaldır', () => kisiKaldir(b, k), 'tehlike') : null) : null,
      )), 'Bu acenteye bağlı kişi yok.'));
  }, (e) => doldur(kisiler, hata(e)), a.id);
  const kapatMuhasebe = finansYetkisi ? acenteMuhasebesi(b, a.id, muhasebe) : undefined;
  const islemler: NonNullable<Parameters<typeof pencere>[2]> = [{ metin: 'Kapat' }];
  if (b.superMi) {
    const durumIslemi = a.is_active ? 'Pasife al' : 'Aktif et';
    islemler.push({ metin: durumIslemi, tik: async () => {
      if (!await onayla(`${a.name} ${a.is_active ? 'pasife alınacak' : 'aktif edilecek'}.`, durumIslemi)) return false;
      await b.veri.uygulama.acenteDurumuDegistir(a.id, !a.is_active);
      bildir(a.is_active ? 'Acente pasife alındı.' : 'Acente aktif edildi.');
    } });
    islemler.push({ metin: 'Düzenle', tik: () => { acenteFormu(b, a); return false; } });
    if (!a.is_active) islemler.push({ metin: 'Acenteyi sil', tur: 'tehlike', tik: async () => {
      if (!await onayla(`${a.name} acente kaydı kalıcı olarak silinecek.`, 'Acenteyi sil', true)) return false;
      await b.veri.uygulama.acenteSil(a);
      bildir('Acente silindi.');
    } });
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
      tablo(['Acente', 'Durum', 'Kayıt türü', 'İletişim', ...(b.superMi ? ['İşlem'] : [])],
      acenteler.map((a) => el('tr', {},
        el('td', {}, dugme(a.name || 'Adsız acente', () => acenteDetayi(b, a), 'sade')),
        el('td', {}, a.is_active ? 'Aktif' : 'Pasif'),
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
      pencere('Giriş bilgileri', el('div', {},
        el('p', {}, 'Bu bilgileri kişiye güvenli bir kanaldan iletin. Şifre bu ekranda bir kez gösterilir.'),
        el('p', {}, 'Kullanıcı ID ', el('code', {}, loginId)),
        el('p', {}, 'Geçici şifre ', el('code', {}, sifre)),
      ), [{ metin: 'Kapat', tur: 'ana' }]);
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
          islemler && !p.bireysel ? dugme('Kaldır', () => kisiKaldir(b, p), 'tehlike') : null,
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
