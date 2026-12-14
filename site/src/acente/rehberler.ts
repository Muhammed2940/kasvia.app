// Rehberler: hesap ekle/sil, sefere ata (trip_managers), rehbere atanmış hacılar, kişi bazlı hacı ataması (rehber_uid).
// Şema: uygulama deposu tool/REHBER_SEMA.md. Rehber ekranları mobil uygulamada; panel yalnız planlar.
import { bildir, doldur, dugme, el, hataGoster, iskelet, pencere, rozet, sayiYaz } from '../panel-ortak/ui';
import { girisGonder, kisiFormu, kisiSil, yeniSifre } from './hacilar';
import { bolumBas, konaklamaYazi, normal, okunamadi, rehberinHacilari, yukleniyorMu, type Baglam } from './ortak';
import { hacilar, rehberler as rehberleriAl, type Durum, type Kisi } from './tipler';

function seferAtama(b: Baglam, r: Kisi) {
  const d = b.depo.durum!;
  const kutular = d.seferler.map((s) => {
    const c = el('input', { type: 'checkbox', checked: d.atamalar.some((a) => a.seferId === s.id && a.rehberUid === r.id) });
    return { s, c, ilk: c.checked };
  });
  pencere(`${r.ad} · seferler`, el('div', {},
    el('p', { class: 'yn-ipucu' }, 'Rehber, atandığı seferlerin hacılarını, otel/odalarını ve programını uygulamada görür; konumlarını haritada izler.'),
    kutular.length ? el('div', { class: 'yn-secim-liste' }, kutular.map(({ s, c }) => el('label', { class: 'yn-secim' }, c, el('span', {}, s.ad), el('small', {}, s.yer))))
      : el('p', { class: 'yn-alt-metin' }, 'Önce Seferler bölümünden sefer ekleyin.')),
  [{ metin: 'Vazgeç' }, {
    metin: 'Kaydet', tur: 'ana', tik: async () => {
      for (const { s, c, ilk } of kutular) if (c.checked !== ilk) await b.veri.rehberAta(s.id, r.id, c.checked);
      bildir('Sefer atamaları kaydedildi.');
    },
  }]);
}

function kisiAtama(b: Baglam, r: Kisi) {
  const d = b.depo.durum!;
  const arama = el('input', { type: 'search', placeholder: 'Ad ara' });
  const liste = el('div', { class: 'yn-secim-liste' });
  const secim = new Map(hacilar(d).map((k) => [k.id, k.rehberUid === r.id]));
  const ciz = () => {
    const q = normal(arama.value);
    doldur(liste, hacilar(d).filter((k) => !q || normal(k.ad).includes(q)).slice(0, 300).map((k) => {
      const c = el('input', { type: 'checkbox', checked: secim.get(k.id) });
      c.onchange = () => secim.set(k.id, c.checked);
      const baska = k.rehberUid && k.rehberUid !== r.id ? d.kisiler.find((x) => x.id === k.rehberUid)?.ad : '';
      return el('label', { class: 'yn-secim' }, c, el('span', {}, k.ad), el('small', {}, konaklamaYazi(d, k.mekke) || konaklamaYazi(d, k.medine)), baska ? rozet(`Şu an: ${baska}`, 'yn-r-yeni') : null);
    }));
  };
  arama.oninput = ciz;
  ciz();
  pencere(`${r.ad} · kişi bazlı hacılar`, el('div', {},
    el('p', { class: 'yn-ipucu' }, 'Sefer ataması yetmediğinde (ör. bir grubu ayrı rehbere vermek) hacıları tek tek bu rehbere bağlayın.'),
    el('div', { class: 'yn-suzgec-satir' }, arama), liste),
  [{ metin: 'Vazgeç' }, {
    metin: 'Kaydet', tur: 'ana', tik: async () => {
      let n = 0;
      for (const k of hacilar(d)) {
        const isteniyor = secim.get(k.id)!;
        if (isteniyor === (k.rehberUid === r.id)) continue;
        await b.veri.kisiGuncelle(k, { ad: k.ad, telefon: k.telefon, tc: k.tc, cinsiyet: k.cinsiyet, dogum: k.dogum, mekke: k.mekke, medine: k.medine, rehberUid: isteniyor ? r.id : '' });
        n++;
      }
      bildir(n ? `${n} hacının rehberi güncellendi.` : 'Değişiklik yok.');
    },
  }], true);
}

function rehberKarti(b: Baglam, d: Durum, r: Kisi) {
  const seferler = d.atamalar.filter((a) => a.rehberUid === r.id).map((a) => d.seferler.find((s) => s.id === a.seferId)).filter((s): s is NonNullable<typeof s> => !!s);
  const kisiler = rehberinHacilari(d, r.id);
  const goster = el('div', { class: 'yn-rehber-hacilar', hidden: true },
    kisiler.length ? el('ul', {}, kisiler.map((k) => el('li', {}, el('span', {}, k.ad),
      el('small', {}, [k.rehberUid === r.id ? 'kişi bazlı' : 'sefer', konaklamaYazi(d, k.mekke) || konaklamaYazi(d, k.medine)].filter(Boolean).join(' · ')))))
      : el('p', { class: 'yn-alt-metin' }, 'Bu rehbere atanmış hacı yok.'));
  const ac = el('button', { type: 'button', class: 'yn-bag', 'aria-expanded': 'false' }, `${sayiYaz(kisiler.length)} hacı ▾`);
  ac.onclick = () => {
    goster.hidden = !goster.hidden;
    ac.setAttribute('aria-expanded', String(!goster.hidden));
  };
  return el('section', { class: 'yn-ac-kart yn-rehber-kart' },
    el('header', { class: 'yn-rehber-bas' },
      el('span', { class: 'yn-avatar' }, r.ad.split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toLocaleUpperCase('tr')),
      el('div', {}, el('strong', {}, r.ad), el('div', { class: 'yn-ipucu' }, [r.loginId && `ID ${r.loginId}`, r.telefon].filter(Boolean).join(' · ')))),
    el('div', { class: 'yn-rehber-seferler' }, seferler.length ? seferler.map((s) => rozet(`${s.ad}`, s.yer === 'Mekke' ? 'yn-r-iyi' : 'yn-r-bilgi')) : el('span', { class: 'yn-alt-metin' }, 'Sefere atanmadı')),
    ac, goster,
    el('div', { class: 'yn-ac-kart-alt' },
      dugme('Seferler', () => seferAtama(b, r), 'sade'),
      dugme('Hacı ata', () => kisiAtama(b, r), 'sade'),
      dugme('Düzenle', () => kisiFormu(b, 'rehber', r), 'sade'),
      dugme('Giriş bilgisi gönder', () => girisGonder(b, r), 'sade'),
      dugme('Yeni şifre', () => yeniSifre(b, r), 'sade'),
      dugme('Sil', () => kisiSil(b, r), 'tehlike')),
  );
}

export function rehberler(kok: HTMLElement, b: Baglam) {
  const govde = el('div', {}, iskelet(3, 'kart'));
  doldur(kok, bolumBas('Rehberler', 'Rehber hesapları, sefer ve hacı atamaları. Rehber uygulamada yalnız kendisine atanan hacıları görür.',
    dugme('Rehber ekle', () => kisiFormu(b, 'rehber'), 'ana', 'arti')), govde);
  return b.depo.abone((d) => {
    if (yukleniyorMu(d)) return;
    const l = rehberleriAl(d);
    const atanmamis = hacilar(d).filter((k) => !k.rehberUid && !d.atamalar.some((a) => a.seferId === k.mekke.sefer || a.seferId === k.medine.sefer));
    doldur(govde, okunamadi(d, 'kisiler', 'atamalar'),
      atanmamis.length && l.length ? el('p', { class: 'yn-ipucu' }, `${sayiYaz(atanmamis.length)} hacının rehberi yok (ne seferinde ne kişi bazlı).`) : null,
      l.length ? el('div', { class: 'yn-rehber-izgara' }, l.map((r) => rehberKarti(b, d, r)))
        : el('div', { class: 'yn-bos' }, 'Henüz rehber yok. "Rehber ekle" ile hesap açın; rehber uygulamaya kendi Kullanıcı ID ve şifresiyle girer.'));
  });
}

void hataGoster;
