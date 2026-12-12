import type { Baglam } from './baglam';
import type { GiderTuru, Hareket, HareketTuru, Sozlesme } from './muhasebe-verisi';
import { alan, bildir, doldur, dugme, el, hataGoster, kart, onayla, para as tlYaz, pencere } from '../panel-ortak/ui';
import type { HakEdis, SatinAlma } from './tipler';
import { paketFiyatlari } from './bolumler';
import { DONEM_AD, ucretHesapla } from '../lib/acente-ucret';

const para = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' });
const tl = (kurus: number) => para.format(kurus / 100);
const turAd: Record<HareketTuru, string> = {
  gelir: 'Gelir', gider: 'Gider', borc: 'Borç', acente_borcu: 'Acente borcu', acente_tahsilati: 'Acente tahsilatı',
};
const kategoriAd: Record<GiderTuru, string> = { diger: 'Diğer', vergi: 'Vergi', calisan: 'Çalışan ödemesi' };
const bos = (s: string) => el('p', { class: 'yn-bos', role: 'status' }, s);
const hata = () => bos('Muhasebe kayıtları okunamadı. Firebase izinlerini ve bağlantıyı kontrol edin.');
const gun = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const izinli = (b: Baglam) => b.superMi || b.ben.rol === 'muhasebe';

function kpi(ad: string, tutar: number) {
  return el('div', { class: 'yn-kpi' }, el('span', { class: 'yn-kpi-etiket' }, ad), el('strong', { class: 'yn-kpi-deger' }, tl(tutar)));
}

function tutarGirdisi(kurus?: number, ust?: number) {
  return el('input', {
    type: 'number', inputmode: 'decimal', min: '0.01', max: String((ust ?? 100_000_000_000) / 100),
    step: '0.01', required: true, value: kurus === undefined ? undefined : String(kurus / 100),
  });
}

function tarihGirdisi(gelecekOlabilir = false) {
  const bugun = gun();
  return el('input', { type: 'date', value: bugun, max: gelecekOlabilir ? undefined : bugun, required: true });
}

function formAc(baslik: string, dugmeMetni: string, alanlar: HTMLElement[], kaydet: () => Promise<void>, mesaj: string) {
  const form = el('form', { class: 'yn-uygulama-form' }, alanlar);
  form.onsubmit = (e) => e.preventDefault();
  pencere(baslik, form, [{ metin: 'Vazgeç' }, {
    metin: dugmeMetni, tur: 'ana', tik: async () => {
      for (const girdi of form.querySelectorAll<HTMLInputElement>('input[type="text"]')) {
        girdi.setCustomValidity(girdi.value.trim() ? '' : 'Bu alanı doldurun.');
      }
      if (!form.reportValidity()) return false;
      await kaydet();
      bildir(mesaj);
    },
  }]);
}

function hareketFormu(b: Baglam, tur: Exclude<HareketTuru, 'acente_borcu'>, acenteId = '') {
  const tarih = tarihGirdisi(tur === 'borc');
  const tutar = tutarGirdisi();
  const aciklama = el('input', { type: 'text', maxlength: 240, required: true });
  const kategori = el('select', {}, Object.entries(kategoriAd).map(([id, ad]) => el('option', { value: id }, ad)));
  const etiket = tur === 'borc' ? 'Alacaklı ve borcun konusu' : 'Açıklama';
  const alanlar = [alan(etiket, aciklama), alan('Tutar (TL)', tutar), alan(tur === 'borc' ? 'Vade tarihi' : 'İşlem tarihi', tarih)];
  if (tur === 'gider' || tur === 'borc') alanlar.push(alan('Gider türü', kategori));
  formAc(turAd[tur] + ' ekle', 'Kaydet', alanlar, () => b.veri.muhasebe.hareketEkle({
    tur, acenteId, kategori: kategori.value as GiderTuru, aciklama: aciklama.value.trim(),
    tutar: Math.round(tutar.valueAsNumber * 100), tarih: tarih.value,
  }), 'Hareket kaydedildi.');
}

function borcOde(b: Baglam, h: Hareket) {
  const kalan = h.tutar - h.odenen;
  const tutar = tutarGirdisi(kalan, kalan);
  formAc('Borç ödemesi kaydet', 'Ödemeyi kaydet', [
    alan('Ödenen tutar (TL)', tutar, `Kalan ${tl(kalan)}`),
  ], () => b.veri.muhasebe.borcaOde(h.id, Math.round(tutar.valueAsNumber * 100)), 'Ödeme kaydedildi.');
}

async function hareketSil(b: Baglam, h: Hareket) {
  const ek = h.tur === 'borc' && h.odenen > 0 ? ` Bu borca kaydedilmiş ${tl(h.odenen)} ödeme de kasadan düşer.` : '';
  if (!(await onayla(`"${h.aciklama}" (${turAd[h.tur]}, ${tl(h.tutar)}, ${h.tarih}) kalıcı olarak silinecek.${ek}`, 'Kaydı sil', true))) return;
  try {
    await b.veri.muhasebe.hareketSil(h.id);
    bildir('Kayıt silindi.');
  } catch (e) {
    hataGoster(e);
  }
}

function hareketTablosu(b: Baglam, liste: Hareket[], acenteAdlari?: Map<string, string>) {
  if (!liste.length) return bos('Henüz finans hareketi yok.');
  const basliklar = ['Tarih', 'Tür', 'Açıklama', 'Tutar', 'Borç durumu', 'Kaydı giren', 'Son işlemi yapan', 'İşlem'];
  const satirlar = liste.map((h) => {
    const acente = h.acenteId && acenteAdlari ? acenteAdlari.get(h.acenteId) ?? 'Acente kaydı yok' : '';
    const kalan = h.tutar - h.odenen;
    return el('tr', {},
      el('td', {}, h.tarih),
      el('td', {}, turAd[h.tur], h.kategori !== 'diger' ? ` · ${kategoriAd[h.kategori]}` : ''),
      el('td', {}, h.aciklama, acente ? el('div', { class: 'yn-ipucu' }, acente) : null),
      el('td', {}, tl(h.tutar)),
      el('td', {}, h.tur === 'borc' ? `${tl(h.odenen)} ödendi · ${tl(kalan)} kaldı` : '—'),
      el('td', {}, h.ekleyenAd || '—'),
      el('td', {}, h.guncelleyenAd || '—'),
      el('td', {}, el('div', { class: 'yn-uygulama-islemler' },
        h.tur === 'borc' && kalan > 0 ? dugme('Ödeme kaydet', () => borcOde(b, h)) : null,
        dugme('Sil', () => hareketSil(b, h), 'tehlike'))),
    );
  });
  return el('div', { class: 'yn-tablo-kap' }, el('table', { class: 'yn-tablo' },
    el('thead', {}, el('tr', {}, basliklar.map((s) => el('th', { scope: 'col' }, s)))),
    el('tbody', {}, satirlar)));
}

export function acenteMuhasebesi(b: Baglam, acenteId: string, govde: HTMLElement) {
  if (!izinli(b)) return () => {};
  let sozlesme: Sozlesme | null | undefined;
  let hareketler: Hareket[] | undefined;
  let okunamadi = false;
  const veri = b.veri.muhasebe;

  function ayarla() {
    const donem = el('select', {},
      el('option', { value: 'aylik' }, 'Aylık'),
      el('option', { value: 'yillik' }, 'Yıllık'),
      el('option', { value: 'kisi_basi' }, 'Kişi başı (her hacı için)'),
    );
    donem.value = sozlesme?.donem ?? 'aylik';
    const tutar = tutarGirdisi(sozlesme?.tutar);
    formAc('Acente ücretini düzenle', 'Kaydet', [alan('Ödeme dönemi', donem, 'Kişi başında acentenin borcu, kayıtlı hacı sayısı × ücret olarak kendiliğinden hesaplanır; acente de aynı tutarı panelinde görür.'), alan('Ücret (TL)', tutar)],
      () => veri.sozlesmeKaydet(acenteId, {
        donem: donem.value === 'yillik' || donem.value === 'kisi_basi' ? donem.value : 'aylik', tutar: Math.round(tutar.valueAsNumber * 100),
      }), 'Acente ücreti kaydedildi.');
  }

  function borclandir() {
    const tarih = tarihGirdisi(true);
    formAc('Acente dönem borcu ekle', 'Borcu kaydet', [alan('Dönem ve vade tarihi', tarih)],
      () => veri.donemBorcuEkle(acenteId, tarih.value), 'Dönem borcu kaydedildi.');
  }

  function ciz() {
    if (okunamadi) return doldur(govde, hata());
    if (sozlesme === undefined || !hareketler) return doldur(govde, bos('Acente ödemeleri yükleniyor…'));
    const kisiBasi = sozlesme?.donem === 'kisi_basi';
    const h = ucretHesapla(sozlesme, hareketler, haciSayisi ?? 0);
    doldur(govde,
      el('h4', {}, 'Acente ödemeleri (KASVİA’ya)'),
      el('p', {}, sozlesme ? `${DONEM_AD[sozlesme.donem]} ücret ${tl(sozlesme.tutar)}${kisiBasi ? ` · ${haciSayisi ?? '…'} kayıtlı hacı` : ''}` : 'Ücret henüz tanımlanmadı.'),
      el('div', { class: 'yn-uygulama-islemler' }, b.superMi ? dugme('Ücreti düzenle', ayarla) : null,
        sozlesme && !kisiBasi ? dugme('Dönem borcu ekle', borclandir) : null,
        dugme('Tahsilat kaydet', () => hareketFormu(b, 'acente_tahsilati', acenteId), 'ana')),
      el('div', { class: 'yn-kpi-satir' }, kpi('Toplam tahakkuk', h.tahakkuk), kpi('Toplam tahsilat', h.tahsilat),
        kpi('Kalan acente borcu', h.kalan), h.fazla ? kpi('Fazla ödeme', h.fazla) : null),
      el('p', { class: 'yn-ipucu' }, `${h.aciklama} Acente, panelindeki "KASVİA ödemeleri" bölümünde aynı rakamları görür.`),
      hareketTablosu(b, hareketler),
    );
  }

  let haciSayisi: number | undefined;
  veri.haciSayisi(acenteId).then((n) => { haciSayisi = n; ciz(); }, () => {});
  const basarisiz = () => { okunamadi = true; ciz(); };
  const kapatSozlesme = veri.sozlesmeDinle(acenteId, (s) => { sozlesme = s; ciz(); }, basarisiz);
  const kapatHareket = veri.hareketleriDinle((h) => { hareketler = h; ciz(); }, basarisiz, acenteId);
  ciz();
  return () => { kapatSozlesme(); kapatHareket(); };
}

export function muhasebe(kok: HTMLElement, b: Baglam) {
  const govde = el('div');
  const acenteAdlari = new Map<string, string>();
  let hareketler: Hareket[] | undefined;
  let okunamadi = false;
  doldur(kok, el('div', { class: 'yn-bolum-bas' }, el('h2', {}, 'Genel muhasebe'),
    el('div', { class: 'yn-uygulama-islemler' },
      dugme('Gelir ekle', () => hareketFormu(b, 'gelir'), 'ana'),
      dugme('Gider ekle', () => hareketFormu(b, 'gider')),
      dugme('Borç ekle', () => hareketFormu(b, 'borc')))),
    govde);

  function ciz() {
    if (okunamadi) return doldur(govde, hata());
    if (!hareketler) return doldur(govde, bos('Muhasebe kayıtları yükleniyor…'));
    let gelir = 0;
    let gider = 0;
    let borclar = 0;
    let alacaklar = 0;
    const odenen: Record<GiderTuru, number> = { diger: 0, vergi: 0, calisan: 0 };
    const acenteBakiyeleri = new Map<string, number>();
    for (const h of hareketler) {
      if (h.tur === 'gelir' || h.tur === 'acente_tahsilati') gelir += h.tutar;
      if (h.tur === 'gider' || h.tur === 'borc') {
        const nakitCikis = h.tur === 'borc' ? h.odenen : h.tutar;
        gider += nakitCikis;
        odenen[h.kategori] += nakitCikis;
      }
      if (h.tur === 'borc') borclar += h.tutar - h.odenen;
      if (h.tur === 'acente_borcu' || h.tur === 'acente_tahsilati') {
        const fark = h.tur === 'acente_borcu' ? h.tutar : -h.tutar;
        acenteBakiyeleri.set(h.acenteId, (acenteBakiyeleri.get(h.acenteId) ?? 0) + fark);
      }
    }
    for (const bakiye of acenteBakiyeleri.values()) alacaklar += Math.max(0, bakiye);
    const vergi = Math.max(0, Math.round(gelir * 20 / 100) - odenen.vergi);
    const calisan = Math.max(0, Math.round(gelir * 30 / 100) - odenen.calisan);
    doldur(govde,
      el('p', { class: 'yn-ipucu' }, 'Kasa, bu ekrana girilen tahsilat ve gerçekleşen ödemelerden hesaplanır. Yüzdeler toplam gelir üzerinden planlama tahminidir.'),
      el('div', { class: 'yn-kpi-satir' }, kpi('Gerçekleşen gelir', gelir), kpi('Gerçekleşen gider', gider),
        kpi('Kasa bakiyesi', gelir - gider), kpi('Açık borçlar', borclar), kpi('Acente alacakları', alacaklar)),
      el('h3', {}, 'Planlanan gider payları'),
      el('p', { class: 'yn-ipucu' }, 'Vergi ve çalışan kategorisinde gerçekleşen ödemeler, ilgili paydan düşülür.'),
      el('div', { class: 'yn-kpi-satir' }, kpi('Vergi için ayrılacak (%20)', vergi),
        kpi('Çalışanlar için ayrılacak (%30)', calisan), kpi('Paylar ayrıldıktan sonra kalan', gelir - gider - vergi - calisan)),
      otomatikGovde,
      el('h3', {}, 'Hareketler ve borçlar'),
      hareketTablosu(b, hareketler, acenteAdlari),
    );
  }
  // Uygulamadan otomatik gelen (salt okunur): mağaza satışları + esnaf hak edişleri. Kasaya karışmaz,
  // çünkü mağaza tutarı liste fiyatıyla tahmindir; gerçek tahsilatı "Gelir ekle" ile işleyin.
  const otomatikGovde = el('div', {}, el('p', { class: 'yn-ipucu' }, 'Uygulama verileri yükleniyor…'));
  Promise.all([b.veri.satinAlmalar(), b.veri.hakEdisler(), paketFiyatlari(b)])
    .then(([s, he, fiyat]) => doldur(otomatikGovde, otomatikKart(s, he, fiyat)))
    .catch(() => doldur(otomatikGovde, el('p', { class: 'yn-ipucu' }, 'Uygulama satış verileri okunamadı.')));
  ciz();
  const kapatAcente = b.veri.uygulama.acenteleriDinle((acenteler) => {
    acenteAdlari.clear();
    for (const a of acenteler) acenteAdlari.set(a.id, a.name);
    ciz();
  }, () => {});
  const kapatHareket = b.veri.muhasebe.hareketleriDinle((h) => { hareketler = h; ciz(); },
    () => { okunamadi = true; ciz(); });
  return () => { kapatAcente(); kapatHareket(); };
}

function otomatikKart(s: SatinAlma[], he: HakEdis[], fiyat: (p: string) => number) {
  const simdi = new Date();
  const buAy = s.filter((x) => x.created_at && x.created_at.getMonth() === simdi.getMonth() && x.created_at.getFullYear() === simdi.getFullYear());
  const brut = (l: SatinAlma[]) => l.reduce((t, x) => t + fiyat(x.paket), 0);
  const top = (l: HakEdis[], k: 'net' | 'platform_share') => l.reduce((t, x) => t + (Number(x[k]) || 0), 0);
  const bekleyen = he.filter((x) => x.status !== 'odendi');
  return kart('Uygulamadan otomatik gelen',
    el('p', { class: 'yn-ipucu' }, 'Mağaza satışları (Google Play / App Store) ve esnaf hak edişleri uygulamadan kendiliğinden gelir. Tutarlar liste fiyatıyla tahmindir, kasaya otomatik eklenmez; mağazadan ödeme geldiğinde "Gelir ekle" ile işleyin. Ayrıntı: Gelir ve ödemeler.'),
    el('div', { class: 'yn-kpi-satir yn-kucuk' },
      el('div', { class: 'yn-kpi' }, el('span', { class: 'yn-kpi-etiket' }, `Bu ay mağaza (${buAy.length} satış)`), el('strong', { class: 'yn-kpi-deger' }, tlYaz(brut(buAy)))),
      el('div', { class: 'yn-kpi' }, el('span', { class: 'yn-kpi-etiket' }, `Toplam mağaza (${s.length} satış)`), el('strong', { class: 'yn-kpi-deger' }, tlYaz(brut(s)))),
      el('div', { class: 'yn-kpi' }, el('span', { class: 'yn-kpi-etiket' }, `Esnafa ödenecek (${bekleyen.length})`), el('strong', { class: 'yn-kpi-deger' }, tlYaz(top(bekleyen, 'net')))),
      el('div', { class: 'yn-kpi' }, el('span', { class: 'yn-kpi-etiket' }, 'Esnaftan platform payı'), el('strong', { class: 'yn-kpi-deger' }, tlYaz(top(he, 'platform_share')))),
    ),
    el('div', { class: 'yn-kart-alt' }, el('a', { class: 'yn-dugme yn-sade', href: '#/gelir' }, 'Gelir ve ödemeler')));
}
