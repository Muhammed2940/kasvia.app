// KASVİA ödemeleri: acentenin KASVİA'ya borcu ve yaptığı ödemeler. Yönetim panelindeki acente muhasebesiyle aynı
// belgeler (acente_ucretleri, muhasebe_hareketleri) ve aynı hesap (lib/acente-ucret.ts) → iki taraf aynı rakamı görür.
import { doldur, el, ikon, iskelet, kart, para, sayiYaz } from '../panel-ortak/ui';
import { PAKET_AD, ucretHesapla, ucretOzeti } from '../lib/acente-ucret';
import { bolumBas, tabloKap, yukleniyorMu, type Baglam } from './ortak';
import { hacilar, type Durum } from './tipler';

const tl = (k: number) => para(k / 100);

export function odemeKarti(d: Durum, kisa = false) {
  if (d.ucret === undefined) {
    return el('div', { class: 'yn-bilgi yn-uyari-kutu' }, ikon('bakim', 18),
      el('span', {}, 'KASVİA ödeme bilgileri bu panelde yakında görünecek (erişim izni hazırlanıyor). Şimdilik merkezle iletişime geçin.'));
  }
  const h = ucretHesapla(d.ucret, d.hareketler, hacilar(d).length);
  const kpi = (e: string, v: string, alt?: string, vurgu = false) =>
    el('div', { class: `yn-kpi${vurgu ? ' yn-kpi-vurgu' : ''}` }, el('span', { class: 'yn-kpi-etiket' }, e), el('strong', { class: 'yn-kpi-deger' }, v), alt ? el('span', { class: 'yn-kpi-alt' }, alt) : null);
  return el('div', {},
    el('div', { class: 'yn-kpi-satir' },
      kpi('KASVİA’ya ödenecek', tl(h.kalan), h.fazla ? `${tl(h.fazla)} fazla ödeme` : 'kalan borç', true),
      kpi('Toplam tahakkuk', tl(h.tahakkuk), h.aciklama),
      kpi('Ödenen', tl(h.tahsilat), `${d.hareketler.filter((x) => x.tur === 'acente_tahsilati').length} ödeme`),
      kisa ? null : kpi('Anlaşma', d.ucret ? (d.ucret.donem === 'yok' ? 'Paket yok' : tl(d.ucret.tutar)) : '—',
        d.ucret ? [d.ucret.donem === 'yok' ? '' : PAKET_AD[d.ucret.donem], d.ucret.kisiBasi ? `+ kişi başı ${tl(d.ucret.kisiBasi)}` : ''].filter(Boolean).join(' ') || 'ücretsiz' : 'tanımlanmadı')),
  );
}

export function odeme(kok: HTMLElement, b: Baglam) {
  const govde = el('div', {}, iskelet(3, 'kart'));
  doldur(kok, bolumBas('KASVİA ödemeleri', 'KASVİA’ya ödeyeceğiniz tutar ve yaptığınız ödemeler. Aynı kayıtları KASVİA da görür; bir yanlışlık görürseniz merkeze bildirin.'), govde);
  return b.depo.abone((d) => {
    if (yukleniyorMu(d)) return;
    doldur(govde,
      odemeKarti(d),
      d.ucret ? el('p', { class: 'yn-ipucu' }, `Anlaşmanız: ${ucretOzeti(d.ucret)}${d.ucret.baslangic ? ` · başlangıç ${d.ucret.baslangic}` : ''}.`
        + (d.ucret.kisiBasi ? ` Kişi başı tutar, acentenize kayıtlı hacı sayısıyla (${sayiYaz(hacilar(d).length)}) kendiliğinden hesaplanır; hacı ekledikçe artar.` : '')
        + (d.ucret.donem !== 'yok' ? ' Paket ücreti her dönem başında borç olarak işlenir.' : '')) : null,
      d.ucret?.not ? el('p', { class: 'yn-ipucu' }, `Not: ${d.ucret.not}`) : null,
      d.ucret !== undefined ? kart('Hareketler', tabloKap(['Tarih', 'Tür', 'Açıklama', 'Tutar'], d.hareketler.map((x) => el('tr', {},
        el('td', {}, x.tarih), el('td', {}, x.tur === 'acente_tahsilati' ? 'Ödeme' : 'Dönem borcu'), el('td', {}, x.aciklama),
        el('td', {}, x.tur === 'acente_tahsilati' ? `− ${tl(x.tutar)}` : tl(x.tutar)))), 'Henüz hareket yok.')) : null,
    );
  });
}
