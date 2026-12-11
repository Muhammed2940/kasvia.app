import type { Baglam } from './baglam';
import { alan, bildir, doldur, dugme, el, onayla, pencere } from './ui';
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
  const form = el('form', { class: 'yn-uygulama-form' }, alan('Acente adı', ad), alan('Telefon', telefon), alan('E-posta', eposta),
    alan('Adres', adres), alan('Açıklama', aciklama), el('label', {}, aktif, ' Aktif'));
  form.onsubmit = (e) => e.preventDefault();
  pencere(acente ? 'Acenteyi düzenle' : 'Acente ekle', form, [{
    metin: 'Kaydet', tur: 'ana', tik: async () => {
      ad.setCustomValidity(ad.value.trim() ? '' : 'Acente adı girin.');
      if (!form.reportValidity()) return false;
      await b.veri.uygulama.acenteKaydet({
        name: ad.value.trim(), phone: telefon.value.trim(), email: eposta.value.trim(),
        address: adres.value.trim(), description: aciklama.value.trim(), is_active: aktif.checked,
      }, acente?.id);
      bildir('Acente kaydedildi.');
    },
  }]);
}

export function acenteler(k: HTMLElement, b: Baglam) {
  const liste = el('div', {}, bos('Acenteler yükleniyor…'));
  doldur(k, el('div', { class: 'yn-bolum-bas' }, el('h2', {}, 'Acenteler'),
    b.superMi ? dugme('Acente ekle', () => acenteFormu(b), 'ana') : null), liste);
  return b.veri.uygulama.acenteleriDinle((acenteler) => {
    doldur(liste, tablo(['Acente', 'Durum', 'İletişim', ...(b.superMi ? ['İşlem'] : [])],
      acenteler.map((a) => el('tr', {},
        el('td', {}, a.name || 'Adsız acente'),
        el('td', {}, a.is_active ? 'Aktif' : 'Pasif'),
        el('td', {}, [a.phone, a.email].filter(Boolean).join(' · ') || '—'),
        b.superMi ? el('td', {}, dugme('Düzenle', () => acenteFormu(b, a))) : null,
      )), 'Henüz gerçek acente kaydı yok.'));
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

function kisiFormu(b: Baglam, acenteler: Acente[]) {
  const ad = el('input', { required: true, maxlength: '60' });
  const tc = el('input', { required: true, inputmode: 'numeric', pattern: '[1-9][0-9]{10}', maxlength: '11' });
  const tel = el('input', { type: 'tel', maxlength: '30' });
  const rol = el('select', {}, el('option', { value: 'misafir' }, roller.misafir),
    el('option', { value: 'acente_admin' }, roller.acente_admin));
  const acente = acenteSec(acenteler);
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
  const secenekler = kisi.bireysel && kisi.agencyId ? acenteler.filter((a) => a.id === kisi.agencyId) : acenteler;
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
      const islemler = yonetebilir && p.tasinabilir && p.id !== b.ben.uid;
      return el('tr', {},
        el('td', {}, p.ad || 'Adsız kişi'),
        el('td', {}, p.loginId || '—'),
        el('td', {}, roller[p.rol] ?? p.rol, p.bireysel ? ' · Bireysel' : ''),
        el('td', {}, !p.agencyId ? 'Acentesiz' : acenteAdlari.get(p.agencyId) || 'Acente adı alınamadı'),
        yonetebilir ? el('td', {}, el('div', { class: 'yn-uygulama-islemler' },
          islemler && acenteler ? dugme('Acente ata', () => atamaFormu(b, p, acenteler!)) : null,
          islemler && !p.bireysel ? dugme('Kaldır', async () => {
            if (!await onayla(`${p.ad} uygulamanın kişi listesinden kaldırılacak ve uygulama profiline erişimi sona erecek. Firebase kimlik kaydı kalır.`, 'Kaldır', true)) return;
            await b.veri.uygulama.kisiKaldir(p);
            bildir('Kişi profili kaldırıldı.');
          }, 'tehlike') : null,
        )) : null,
      );
    });
    doldur(liste, acenteHatasi ? hata(acenteHatasi) : null,
      yonetebilir && acenteler && ekle.disabled ? el('p', { class: 'yn-ipucu' }, 'Kişi eklemek için önce aktif bir acente oluşturun.') : null,
      tablo(['Ad soyad', 'Kullanıcı ID', 'Hesap türü', 'Acente', ...(yonetebilir ? ['İşlemler'] : [])],
        satirlar, terim ? 'Aramaya uyan kişi yok.' : 'Henüz gerçek kişi kaydı yok.'));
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
