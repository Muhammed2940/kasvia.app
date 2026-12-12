// Seferler (trips) ve program (events). Sefere rehber atama rehberler ekranında; burada özet görünür.
import { alan, bildir, doldur, dugme, el, hataGoster, iskelet, onayla, pencere, rozet, sayiYaz, tarihKisa } from '../panel-ortak/ui';
import { bolumBas, kisiAdi, okunamadi, tabloKap, tarihGirdi, tarihOku, yukleniyorMu, type Baglam } from './ortak';
import { SEHIRLER, hacilar, type Durum, type Etkinlik, type Sefer, type Sehir } from './tipler';

function seferFormu(b: Baglam, s?: Sefer) {
  const ad = el('input', { required: true, maxlength: '120', value: s?.ad ?? '', placeholder: 'Şubat 2027 Mekke kafilesi' });
  const yer = el('select', {}, SEHIRLER.map((x) => el('option', { value: x }, x)));
  yer.value = s?.yer ?? 'Mekke';
  const bas = el('input', { type: 'date', value: tarihGirdi(s?.baslangic ?? null) });
  const bit = el('input', { type: 'date', value: tarihGirdi(s?.bitis ?? null) });
  const not = el('textarea', { maxlength: '1000', rows: '2' }, s?.not ?? '');
  const form = el('form', { class: 'yn-acente-form' }, el('div', { class: 'yn-form-izgara' },
    el('div', { class: 'yn-izgara-tam' }, alan('Sefer adı', ad)), alan('Şehir', yer), el('span'), alan('Başlangıç', bas), alan('Bitiş', bit),
    el('div', { class: 'yn-izgara-tam' }, alan('Not', not))));
  form.onsubmit = (e) => e.preventDefault();
  pencere(s ? `${s.ad} · düzenle` : 'Sefer ekle', form, [{ metin: 'Vazgeç' }, {
    metin: 'Kaydet', tur: 'ana', tik: async () => {
      bit.setCustomValidity(bas.value && bit.value && bit.value < bas.value ? 'Bitiş, başlangıçtan önce olamaz.' : '');
      if (!form.reportValidity()) return false;
      await b.veri.seferKaydet({ ad: ad.value.trim(), yer: yer.value as Sehir, not: not.value.trim(), baslangic: tarihOku(bas.value), bitis: tarihOku(bit.value) }, s?.id);
      bildir('Sefer kaydedildi.');
    },
  }]);
}

export function seferler(kok: HTMLElement, b: Baglam) {
  const govde = el('div', {}, iskelet(4));
  doldur(kok, bolumBas('Seferler', 'Mekke ve Medine kafileleriniz; hacılar ve oteller sefere bağlanır, rehber sefere atanınca o seferin hacılarını görür.',
    dugme('Sefer ekle', () => seferFormu(b), 'ana', 'arti')), govde);
  return b.depo.abone((d) => {
    if (yukleniyorMu(d)) return;
    const h = hacilar(d);
    doldur(govde, okunamadi(d, 'seferler'), tabloKap(['Sefer', 'Şehir', 'Tarih', 'Hacı', 'Otel', 'Rehber', ''], d.seferler.map((s) => {
      const say = h.filter((k) => k.mekke.sefer === s.id || k.medine.sefer === s.id).length;
      const rehber = d.atamalar.filter((a) => a.seferId === s.id).map((a) => kisiAdi(d, a.rehberUid)).filter(Boolean);
      return el('tr', {},
        el('td', {}, el('strong', {}, s.ad), s.not ? el('div', { class: 'yn-ipucu' }, s.not) : null),
        el('td', {}, rozet(s.yer, s.yer === 'Mekke' ? 'yn-r-iyi' : 'yn-r-bilgi')),
        el('td', {}, s.baslangic ? `${tarihKisa(s.baslangic)} – ${tarihKisa(s.bitis)}` : '—'),
        el('td', {}, sayiYaz(say)),
        el('td', {}, d.oteller.filter((o) => o.seferId === s.id).map((o) => o.ad).join(', ') || '—'),
        el('td', {}, rehber.join(', ') || el('span', { class: 'yn-alt-metin' }, 'atanmadı')),
        el('td', {}, el('div', { class: 'yn-uygulama-islemler' },
          dugme('Düzenle', () => seferFormu(b, s), 'sade'),
          dugme('Sil', async () => {
            if (!(await onayla(`${s.ad} silinecek.`, 'Seferi sil', true))) return;
            await b.veri.seferSil(s.id).then(() => bildir('Sefer silindi.'), hataGoster);
          }, 'tehlike'))));
    }), 'Henüz sefer yok. "Sefer ekle" ile başlayın.'));
  });
}

// ------------------------------------------------------------------ program (events)
function etkinlikFormu(b: Baglam, e?: Etkinlik, varsayilanSefer = '') {
  const d = b.depo.durum!;
  const baslik = el('input', { required: true, maxlength: '120', value: e?.baslik ?? '', placeholder: 'Mescid-i Nebevi ziyareti' });
  const tarih = el('input', { type: 'date', required: true, value: tarihGirdi(e?.tarih ?? null) });
  const saat = el('input', { type: 'time', required: true, value: e?.saat ?? '09:00' });
  const sure = el('input', { type: 'number', min: '0', max: '1440', step: '15', value: String(e?.sure ?? 60) });
  const sefer = el('select', {}, el('option', { value: '' }, 'Tüm acente (her sefer)'), d.seferler.map((s) => el('option', { value: s.id }, `${s.ad} (${s.yer})`)));
  sefer.value = e ? e.seferId ?? '' : varsayilanSefer;
  const aciklama = el('textarea', { maxlength: '1000', rows: '3' }, e?.aciklama ?? '');
  const form = el('form', { class: 'yn-acente-form' }, el('div', { class: 'yn-form-izgara' },
    el('div', { class: 'yn-izgara-tam' }, alan('Başlık', baslik)), alan('Tarih', tarih), alan('Saat', saat), alan('Süre (dakika)', sure), alan('Sefer', sefer),
    el('div', { class: 'yn-izgara-tam' }, alan('Açıklama', aciklama))));
  form.onsubmit = (x) => x.preventDefault();
  pencere(e ? 'Program kaydını düzenle' : 'Programa ekle', form, [{ metin: 'Vazgeç' }, {
    metin: 'Kaydet', tur: 'ana', tik: async () => {
      if (!form.reportValidity()) return false;
      await b.veri.etkinlikKaydet({ baslik: baslik.value.trim(), aciklama: aciklama.value.trim(), tarih: tarihOku(tarih.value), saat: saat.value, sure: Math.max(0, Math.round(sure.valueAsNumber || 0)), seferId: sefer.value || null }, e?.id);
      bildir('Programa kaydedildi; hacılar uygulamada hemen görür.');
    },
  }]);
}

export function program(kok: HTMLElement, b: Baglam) {
  const sefer = el('select', { 'aria-label': 'Sefer' });
  const gecmis = el('input', { type: 'checkbox' });
  const govde = el('div', {}, iskelet(4));
  doldur(kok, bolumBas('Program', 'Gün gün kafile programı; hacılar ve seferin rehberi uygulamada görür.',
    dugme('Programa ekle', () => etkinlikFormu(b, undefined, sefer.value), 'ana', 'arti')),
  el('div', { class: 'yn-suzgec-satir' }, sefer, el('label', { class: 'yn-onay' }, gecmis, ' Geçmiş günleri de göster')), govde);
  let son: Durum | null = null;
  const ciz = () => {
    const d = son;
    if (yukleniyorMu(d)) return;
    const bugun = new Date();
    bugun.setHours(0, 0, 0, 0);
    const l = d!.etkinlikler.filter((e) => (!sefer.value || e.seferId === sefer.value || e.seferId === null) && (gecmis.checked || !e.tarih || e.tarih >= bugun));
    const gunler = new Map<string, Etkinlik[]>();
    for (const e of l) {
      const k = e.tarih ? tarihGirdi(e.tarih) : 'tarihsiz';
      gunler.set(k, [...(gunler.get(k) ?? []), e]);
    }
    doldur(govde, okunamadi(d!, 'etkinlikler'), gunler.size ? el('div', { class: 'yn-program' }, [...gunler].map(([gun, olaylar]) => el('section', { class: 'yn-program-gun' },
      el('h3', {}, gun === 'tarihsiz' ? 'Tarihsiz' : new Date(`${gun}T00:00:00`).toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' })),
      el('ul', {}, olaylar.map((e) => el('li', {},
        el('span', { class: 'yn-program-saat' }, e.saat),
        el('div', { class: 'yn-program-govde' }, el('strong', {}, e.baslik), el('div', { class: 'yn-ipucu' },
          [e.seferId ? d!.seferler.find((s) => s.id === e.seferId)?.ad : 'Tüm acente', e.sure ? `${e.sure} dk` : '', e.aciklama].filter(Boolean).join(' · '))),
        el('div', { class: 'yn-uygulama-islemler' },
          dugme('Düzenle', () => etkinlikFormu(b, e), 'sade'),
          dugme('Sil', async () => {
            if (await onayla(`"${e.baslik}" programdan silinecek.`, 'Sil', true)) await b.veri.etkinlikSil(e.id).then(() => bildir('Silindi.'), hataGoster);
          }, 'tehlike')))))))) : el('div', { class: 'yn-bos' }, 'Bu süzgeçte program kaydı yok.'));
  };
  sefer.onchange = ciz;
  gecmis.onchange = ciz;
  return b.depo.abone((d) => {
    son = d;
    const secili = sefer.value;
    sefer.replaceChildren(el('option', { value: '' }, 'Tüm seferler'), ...d.seferler.map((s) => el('option', { value: s.id }, `${s.ad} (${s.yer})`)));
    sefer.value = d.seferler.some((s) => s.id === secili) ? secili : '';
    ciz();
  });
}
