// Acente paneli bölümlerinin ortak bağlamı ve küçük yardımcıları.
import { gonderKutusu } from '../panel-ortak/gonder';
import type { OturumKisi } from '../panel-ortak/oturum';
import { alan, bos, dugme, el, kopyala, kopyaSatiri, pencere, ikon } from '../panel-ortak/ui';
import type { Durum, GirisBilgisi, Kisi, Konaklama, Oda, Otel, Sefer, Sehir } from './tipler';
import type { AcenteVeri } from './veri';

/** Tek canlı veri deposu: bölümler abone olur, veri değişince kendi listelerini yeniler. */
export class Depo {
  durum: Durum | null = null;
  private dinleyenler = new Set<(d: Durum) => void>();
  constructor(veri: AcenteVeri) {
    veri.dinle((d) => {
      this.durum = d;
      this.dinleyenler.forEach((f) => f(d));
    });
  }
  abone(f: (d: Durum) => void) {
    this.dinleyenler.add(f);
    if (this.durum) f(this.durum);
    return () => void this.dinleyenler.delete(f);
  }
}

export type Baglam = { veri: AcenteVeri; ben: OturumKisi; depo: Depo; acenteAd: () => string; girisAdresi: () => string };

export const bolumBas = (baslik: string, aciklama: string, ...sag: (Node | null)[]) =>
  el('header', { class: 'yn-bolum-bas' }, el('div', {}, el('h2', {}, baslik), el('p', {}, aciklama)), sag.length ? el('div', { class: 'yn-uygulama-islemler' }, ...sag) : null);

export const normal = (s: string) => s.toLocaleLowerCase('tr').replace(/[^a-zçğıöşü0-9]+/g, ' ').trim();
export const yukleniyorMu = (d: Durum | null) => !d || !d.yuklendi;
export const bosMesaj = (m: string) => bos(m);

export const seferAdi = (d: Durum, id: string) => d.seferler.find((s) => s.id === id)?.ad ?? '';
export const otelAdi = (d: Durum, id: string) => d.oteller.find((s) => s.id === id)?.ad ?? '';
export const odaNo = (d: Durum, id: string) => d.odalar.find((s) => s.id === id)?.no ?? '';
export const kisiAdi = (d: Durum, id: string) => d.kisiler.find((s) => s.id === id)?.ad ?? '';
export const konaklamaYazi = (d: Durum, k: Konaklama) =>
  k.otel ? `${otelAdi(d, k.otel) || 'Otel?'}${k.oda ? ` · Oda ${odaNo(d, k.oda) || '?'}` : ' · oda yok'}` : '';
export const sehirOn = (s: Sehir) => (s === 'Mekke' ? 'mekke' : 'medine') as 'mekke' | 'medine';

/** Odadaki kişi sayısı (her iki şehir alanına bakar; oda kimliği tektir). */
export const odaDolulugu = (d: Durum, odaId: string) => d.kisiler.filter((k) => k.mekke.oda === odaId || k.medine.oda === odaId).length;

/** Sefer → otel → oda seçicileri (birbirine bağlı). */
export function konaklamaSecici(d: Durum, sehir: Sehir, ilk: Konaklama, kisiId?: string) {
  const sefer = el('select', {});
  const otel = el('select', {});
  const oda = el('select', {});
  const secenek = (deger: string, yazi: string) => el('option', { value: deger }, yazi);
  const seferler = (): Sefer[] => d.seferler.filter((s) => s.yer === sehir);
  const oteller = (): Otel[] => d.oteller.filter((o) => o.sehir === sehir && (!sefer.value || !o.seferId || o.seferId === sefer.value));
  const odalar = (): Oda[] => d.odalar.filter((o) => o.otelId === otel.value);
  const doldurSec = (s: HTMLSelectElement, bosYazi: string, l: { id: string; yazi: string }[], deger: string) => {
    s.replaceChildren(secenek('', bosYazi), ...l.map((x) => secenek(x.id, x.yazi)));
    s.value = l.some((x) => x.id === deger) ? deger : '';
  };
  const odaCiz = (deger: string) =>
    doldurSec(oda, odalar().length ? 'Oda seçin' : 'Bu otelde oda yok', odalar().map((o) => {
      const dolu = odaDolulugu(d, o.id) - (kisiId && (ilk.oda === o.id) ? 1 : 0);
      return { id: o.id, yazi: `Oda ${o.no} · ${dolu}/${o.kapasite || '?'}${o.cinsiyet ? ` · ${o.cinsiyet}` : ''}` };
    }), deger);
  const otelCiz = (deger: string) => {
    doldurSec(otel, 'Otel yok', oteller().map((o) => ({ id: o.id, yazi: o.ad })), deger);
    odaCiz(otel.value === ilk.otel ? ilk.oda : '');
  };
  doldurSec(sefer, 'Sefer yok', seferler().map((s) => ({ id: s.id, yazi: s.ad })), ilk.sefer);
  otelCiz(ilk.otel);
  sefer.onchange = () => {
    otelCiz(otel.value);
  };
  otel.onchange = () => {
    const o = d.oteller.find((x) => x.id === otel.value);
    if (o?.seferId && !sefer.value) sefer.value = o.seferId;
    odaCiz('');
  };
  const dugum = el('fieldset', { class: 'yn-konak-secim' }, el('legend', {}, `${sehir} konaklaması`),
    el('div', { class: 'yn-form-izgara yn-uclu' }, alan('Sefer', sefer), alan('Otel', otel), alan('Oda', oda)));
  return { dugum, al: (): Konaklama => ({ sefer: sefer.value, otel: otel.value, oda: oda.value }) };
}

/** Giriş bilgileri: kopyala ya da WhatsApp / SMS / e-postayla kişiye gönder. `kayitli`: sonradan açıldı (ilk şifre kaydından). */
export function girisKarti(b: Baglam, ad: string, rolAd: string, g: GirisBilgisi, telefon = '', kayitli = false) {
  const mesaj = `${b.acenteAd()} · Rıhven\nSayın ${ad},\n\nRıhven uygulamasına giriş bilgileriniz:\nKullanıcı ID: ${g.loginId}\nŞifre: ${g.sifre}\n\nBu bilgileri kimseyle paylaşmayın.`;
  pencere('Giriş bilgileri', el('div', { class: 'yn-giris-bilgi' },
    el('div', { class: 'yn-giris-bilgi-bas' }, el('span', { class: 'yn-avatar' }, ad.slice(0, 2).toLocaleUpperCase('tr')), el('div', {}, el('strong', {}, ad), el('span', {}, `${rolAd} · mobil uygulama girişi`))),
    kopyaSatiri('Kullanıcı ID', g.loginId),
    kopyaSatiri('Şifre', g.sifre, true),
    el('p', { class: 'yn-ipucu' }, `${ad} bu bilgilerle Rıhven mobil uygulamasına girer.`),
    gonderKutusu({ telefon, konu: `${b.acenteAd()} · Rıhven giriş bilgileri`, mesaj }),
    el('div', { class: 'yn-uyari-kutu' }, ikon('uyari', 18), el('span', {}, kayitli
      ? 'Bu, hesap açılırken üretilen ilk şifredir. Kişi şifresini değiştirdiyse geçerli olmayabilir; o durumda "Şifreyi sıfırla" kullanın.'
      : 'İlk şifre acentenizin kayıtlarında saklanır; kişi düzenleme penceresindeki "Giriş bilgilerini gönder" ve "Excel’e indir" ile sonradan da ulaşabilirsiniz.')),
  ), [{ metin: 'Tümünü kopyala', tik: () => (void kopyala(mesaj, 'Giriş bilgileri kopyalandı'), false) }, { metin: 'Kapat', tur: 'ana' }]);
}

export const tabloKap = (basliklar: string[], satirlar: HTMLTableRowElement[], bosYazi: string) =>
  satirlar.length
    ? el('div', { class: 'yn-tablo-kap' }, el('table', { class: 'yn-tablo' },
      el('thead', {}, el('tr', {}, basliklar.map((b) => el('th', { scope: 'col' }, b)))), el('tbody', {}, satirlar)))
    : bos(bosYazi);

export const okunamadi = (d: Durum, ...adlar: string[]) =>
  adlar.some((a) => d.hatalar.includes(a))
    ? el('div', { class: 'yn-bilgi yn-uyari-kutu' }, ikon('uyari', 18), el('span', {}, 'Bazı kayıtlar okunamadı (izin ya da bağlantı). Sayfayı yenileyin; sürerse merkezle iletişime geçin.'))
    : null;

export const kucukDugme = (metin: string, tik: () => unknown, tur: 'ana' | 'ikincil' | 'tehlike' | 'sade' = 'sade', ik?: string) => {
  const d = dugme(metin, tik, tur, ik);
  d.classList.add('yn-dugme-kucuk');
  return d;
};

export const tarihGirdi = (d: Date | null) => (d ? new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10) : '');
export const tarihOku = (s: string) => (s ? new Date(`${s}T00:00:00`) : null);
export const kisiyeGore = (l: Kisi[]) => [...l].sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));

/** Hacının rehber(ler)i: kişi bazlı + seferlerine atanmış rehberler. */
export function rehberAdiBul(d: Durum, k: Kisi) {
  const seferler = [k.mekke.sefer, k.medine.sefer].filter(Boolean);
  const idler = new Set([k.rehberUid, ...d.atamalar.filter((a) => seferler.includes(a.seferId)).map((a) => a.rehberUid)].filter(Boolean));
  return [...idler].map((id) => kisiAdi(d, id)).filter(Boolean).join(', ');
}
/** Rehberin gördüğü hacılar (sefer bazlı + kişi bazlı). */
export function rehberinHacilari(d: Durum, rehberUid: string) {
  const seferler = new Set(d.atamalar.filter((a) => a.rehberUid === rehberUid).map((a) => a.seferId));
  return d.kisiler.filter((k) => k.tur === 'misafir' && (k.rehberUid === rehberUid || seferler.has(k.mekke.sefer) || seferler.has(k.medine.sefer)));
}
