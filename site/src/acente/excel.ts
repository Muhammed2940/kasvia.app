// Excel ile hacı listesi: yükle (önizleme → onay → işle) ve indir (aynı sütunlar; indir-düzelt-yükle döngüsü).
// Yalnız sistemde karşılığı olan sütunlar okunur (başlık adına göre, sırası önemsiz); diğer sütunlar yok sayılır.
// Kütüphaneler (read/write-excel-file, MIT) yalnız düğmeye basılınca yüklenir.
import { bildir, doldur, dugme, el, hataGoster, ikon, pencere, rozet, sayiYaz } from '../panel-ortak/ui';
import { normal, odaNo, otelAdi, rehberAdiBul, seferAdi, type Baglam } from './ortak';
import { bosKonaklama, hacilar, rehberler, type Durum, type GirisBilgisi, type Kisi, type KisiGirdisi, type Konaklama, type Sehir } from './tipler';

type Anahtar =
  | 'id' | 'ad' | 'tc' | 'telefon' | 'cinsiyet' | 'dogum' | 'rehber'
  | 'mekke_sefer' | 'mekke_otel' | 'mekke_oda' | 'medine_sefer' | 'medine_otel' | 'medine_oda' | 'otel' | 'oda' | 'sefer';

const SUTUNLAR: { a: Anahtar; baslik: string; es: string[]; sablonda?: boolean }[] = [
  { a: 'ad', baslik: 'Ad Soyad', es: ['ad soyad', 'adı soyadı', 'adi soyadi', 'ad', 'isim', 'isim soyisim', 'adı', 'hacı', 'hacı adı', 'yolcu', 'misafir'] },
  { a: 'tc', baslik: 'T.C. Kimlik No', es: ['tc', 't c', 'tc kimlik', 'tc kimlik no', 't c kimlik no', 'tckn', 'kimlik no', 'kimlik numarası', 'tc no'] },
  { a: 'telefon', baslik: 'Telefon', es: ['telefon', 'tel', 'gsm', 'cep', 'cep telefonu', 'telefon no', 'telefon numarası'] },
  { a: 'cinsiyet', baslik: 'Cinsiyet', es: ['cinsiyet', 'cinsiyeti'] },
  { a: 'dogum', baslik: 'Doğum Tarihi', es: ['doğum tarihi', 'dogum tarihi', 'doğum', 'd tarihi'] },
  { a: 'mekke_sefer', baslik: 'Mekke Seferi', es: ['mekke seferi', 'mekke sefer'] },
  { a: 'mekke_otel', baslik: 'Mekke Oteli', es: ['mekke oteli', 'mekke otel', 'mekke otel adı'] },
  { a: 'mekke_oda', baslik: 'Mekke Oda No', es: ['mekke oda no', 'mekke oda', 'mekke odası', 'mekke oda numarası'] },
  { a: 'medine_sefer', baslik: 'Medine Seferi', es: ['medine seferi', 'medine sefer'] },
  { a: 'medine_otel', baslik: 'Medine Oteli', es: ['medine oteli', 'medine otel', 'medine otel adı'] },
  { a: 'medine_oda', baslik: 'Medine Oda No', es: ['medine oda no', 'medine oda', 'medine odası', 'medine oda numarası'] },
  { a: 'rehber', baslik: 'Rehber', es: ['rehber', 'rehberi', 'rehber adı'] },
  { a: 'id', baslik: 'Kullanıcı ID', es: ['kullanıcı id', 'kullanici id', 'id', 'kullanıcı no'], sablonda: false },
  // Şehirsiz otel/oda/sefer sütunları: otelin şehri sistemdeki kaydından bulunur.
  { a: 'otel', baslik: 'Otel', es: ['otel', 'otel adı', 'otel ismi'], sablonda: false },
  { a: 'oda', baslik: 'Oda No', es: ['oda', 'oda no', 'oda numarası', 'odası'], sablonda: false },
  { a: 'sefer', baslik: 'Sefer', es: ['sefer', 'sefer adı', 'grup', 'kafile'], sablonda: false },
];
const ESLER = new Map(SUTUNLAR.flatMap((s) => s.es.map((e) => [normal(e), s.a] as const)));

type Hucre = string | number | boolean | Date | null | undefined;
const metin = (v: Hucre) => {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return `${String(v.getDate()).padStart(2, '0')}.${String(v.getMonth() + 1).padStart(2, '0')}.${v.getFullYear()}`;
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(v);
  return String(v).trim();
};
const cinsiyetCoz = (s: string) => {
  const n = normal(s);
  if (!n) return '';
  if (['e', 'erkek', 'bay', 'm', 'male', 'adam'].includes(n)) return 'Erkek';
  if (['k', 'kadın', 'kadin', 'bayan', 'f', 'female', 'hanım'].includes(n)) return 'Kadın';
  return '?';
};
const telefonTemiz = (s: string) => s.replace(/[^\d+ ]/g, '').trim().slice(0, 30);

type Islem = 'yeni' | 'guncelle' | 'ayni' | 'hata';
type Plan = {
  satir: number;
  ad: string;
  islem: Islem;
  notlar: string[];
  kisi?: Kisi;
  girdi?: KisiGirdisi;
  /** Oluşturulacak kayıtlar adlarıyla; işlemede kimliğe çevrilir. */
  yerler: { sehir: Sehir; sefer: string; otel: string; oda: string }[];
};

/** Başlık satırını bulur (ilk 10 satırda "Ad Soyad" benzeri sütun içeren ilk satır). */
function basliklariBul(satirlar: Hucre[][]) {
  for (let i = 0; i < Math.min(10, satirlar.length); i++) {
    const harita = new Map<Anahtar, number>();
    satirlar[i].forEach((h, j) => {
      const a = ESLER.get(normal(metin(h)));
      if (a && !harita.has(a)) harita.set(a, j);
    });
    if (harita.has('ad')) return { satir: i, harita };
  }
  return null;
}

function planla(d: Durum, satirlar: Hucre[][], olustur: boolean): { planlar: Plan[]; tanınan: Anahtar[]; yok: string[] } | string {
  const bas = basliklariBul(satirlar);
  if (!bas) return 'Dosyada "Ad Soyad" sütunu bulunamadı. İlk satırda sütun başlıkları olmalı (şablonu indirip bakabilirsiniz).';
  const tanınan = [...bas.harita.keys()];
  const yok = satirlar[bas.satir].map(metin).filter((h, j) => h && ![...bas.harita.values()].includes(j));
  const al = (r: Hucre[], a: Anahtar) => (bas.harita.has(a) ? metin(r[bas.harita.get(a)!]) : '');
  const var_ = (a: Anahtar) => bas.harita.has(a);
  const hacis = hacilar(d);
  const gorulen = new Set<string>();
  const planlar: Plan[] = [];

  const seferBul = (ad: string, s: Sehir) => d.seferler.find((x) => x.yer === s && normal(x.ad) === normal(ad));
  const otelBul = (ad: string, s?: Sehir) => d.oteller.filter((x) => (!s || x.sehir === s) && normal(x.ad) === normal(ad));

  for (let i = bas.satir + 1; i < satirlar.length; i++) {
    const r = satirlar[i];
    if (!r || r.every((h) => !metin(h))) continue;
    const p: Plan = { satir: i + 1, ad: al(r, 'ad'), islem: 'yeni', notlar: [], yerler: [] };
    planlar.push(p);
    const hata = (m: string) => {
      p.islem = 'hata';
      p.notlar.push(m);
    };
    if (p.ad.length < 2) {
      hata('Ad soyad boş.');
      continue;
    }
    const tc = al(r, 'tc').replace(/\D/g, '');
    if (tc && !/^[1-9]\d{10}$/.test(tc)) hata('T.C. kimlik numarası 11 hane olmalı.');
    const cins = cinsiyetCoz(al(r, 'cinsiyet'));
    if (cins === '?') hata(`Cinsiyet anlaşılamadı ("${al(r, 'cinsiyet')}"); Erkek ya da Kadın yazın.`);

    // Var olan hacı: Kullanıcı ID → T.C. → ad (tek eşleşme).
    const id = al(r, 'id');
    let kisi = id ? hacis.find((k) => k.loginId === id) : undefined;
    if (!kisi && tc) kisi = hacis.find((k) => k.tc === tc);
    if (!kisi && !id) {
      // T.C. eşleşmediyse: aynı adlı ve T.C.'si boş (ya da Excel'de T.C. yok) kayıt aynı kişidir.
      const ayni = hacis.filter((k) => normal(k.ad) === normal(p.ad) && (!tc || !k.tc));
      if (ayni.length > 1) hata('Bu adla birden çok hacı var; ayırt etmek için T.C. ya da Kullanıcı ID sütunu ekleyin.');
      kisi = ayni.length === 1 ? ayni[0] : undefined;
    }
    const anahtar = kisi?.id ?? (tc || normal(p.ad));
    if (gorulen.has(anahtar)) hata('Bu kişi dosyada birden çok kez geçiyor.');
    gorulen.add(anahtar);
    p.kisi = kisi;

    // Konaklama: şehirli sütunlar, yoksa şehirsiz Otel/Oda/Sefer (otelin şehri kayıttan).
    const konak: Record<'mekke' | 'medine', Konaklama | null> = { mekke: null, medine: null };
    const isle = (s: Sehir, seferAd: string, otelAd: string, odaAd: string) => {
      if (!seferAd && !otelAd && !odaAd) return;
      const k: Konaklama = { ...(kisi?.[s === 'Mekke' ? 'mekke' : 'medine'] ?? bosKonaklama()) };
      const yer = { sehir: s, sefer: '', otel: '', oda: '' };
      if (seferAd) {
        const x = seferBul(seferAd, s);
        if (x) k.sefer = x.id;
        else if (olustur) (yer.sefer = seferAd), (k.sefer = '');
        else hata(`${s} seferi bulunamadı: "${seferAd}".`);
      }
      if (otelAd) {
        const x = otelBul(otelAd, s);
        if (x.length) {
          k.otel = x[0].id;
          if (!k.sefer && !yer.sefer && x[0].seferId) k.sefer = x[0].seferId;
        } else if (olustur) (yer.otel = otelAd), (k.otel = '');
        else hata(`${s} oteli bulunamadı: "${otelAd}".`);
      }
      if (odaAd) {
        if (!otelAd && !k.otel) hata(`${s} oda numarası var ama otel yok.`);
        else {
          const oda = k.otel && !yer.otel ? d.odalar.find((o) => o.otelId === k.otel && normal(o.no) === normal(odaAd)) : undefined;
          if (oda) k.oda = oda.id;
          else if (olustur) (yer.oda = odaAd), (k.oda = '');
          else hata(`${s} otelinde ${odaAd} numaralı oda yok.`);
        }
      } else if (otelAd && k.oda && !d.odalar.some((o) => o.id === k.oda && o.otelId === k.otel)) k.oda = '';
      if (yer.sefer || yer.otel || yer.oda) p.yerler.push(yer);
      konak[s === 'Mekke' ? 'mekke' : 'medine'] = k;
    };
    isle('Mekke', al(r, 'mekke_sefer'), al(r, 'mekke_otel'), al(r, 'mekke_oda'));
    isle('Medine', al(r, 'medine_sefer'), al(r, 'medine_otel'), al(r, 'medine_oda'));
    const genelOtel = al(r, 'otel');
    if (genelOtel || al(r, 'oda') || al(r, 'sefer')) {
      const x = otelBul(genelOtel);
      const s: Sehir | null = x.length ? x[0].sehir : null;
      if (!genelOtel) hata('"Oda No" sütunu için "Otel" sütunu da gerekli.');
      else if (!s) hata(`Otel bulunamadı: "${genelOtel}". Şehri belli olsun diye "Mekke Oteli" ya da "Medine Oteli" sütununu kullanın.`);
      else isle(s, al(r, 'sefer'), genelOtel, al(r, 'oda'));
    }

    let rehberUid = kisi?.rehberUid ?? '';
    const rehberAd = al(r, 'rehber');
    if (rehberAd) {
      const x = rehberler(d).filter((k) => normal(k.ad) === normal(rehberAd));
      if (x.length === 1) rehberUid = x[0].id;
      else p.notlar.push(`Rehber "${rehberAd}" bulunamadı; rehber ataması yapılmadı.`);
    }

    if (p.islem === 'hata') continue;
    const g: KisiGirdisi = {
      ad: kisi?.bireysel ? kisi.ad : p.ad,
      telefon: var_('telefon') && al(r, 'telefon') ? telefonTemiz(al(r, 'telefon')) : kisi?.telefon ?? '',
      tc: tc || kisi?.tc || '',
      cinsiyet: cins || kisi?.cinsiyet || '',
      dogum: al(r, 'dogum') || kisi?.dogum || '',
      rehberUid,
      mekke: konak.mekke ?? kisi?.mekke ?? bosKonaklama(),
      medine: konak.medine ?? kisi?.medine ?? bosKonaklama(),
    };
    p.girdi = g;
    if (kisi) {
      const ayni = g.ad === kisi.ad && g.telefon === kisi.telefon && g.tc === kisi.tc && g.cinsiyet === kisi.cinsiyet && g.dogum === kisi.dogum
        && g.rehberUid === kisi.rehberUid && JSON.stringify([g.mekke, g.medine]) === JSON.stringify([kisi.mekke, kisi.medine]) && !p.yerler.length;
      p.islem = ayni ? 'ayni' : 'guncelle';
    }
  }
  return { planlar, tanınan, yok };
}

const ISLEM_AD: Record<Islem, [string, string]> = {
  yeni: ['Yeni hesap', 'yn-r-iyi'], guncelle: ['Güncellenecek', 'yn-r-bilgi'], ayni: ['Değişiklik yok', 'yn-r-sonuk'], hata: ['İşlenmeyecek', 'yn-r-kotu'],
};

export async function sablonIndir() {
  const { default: yaz } = await import('write-excel-file/browser');
  const basliklar = SUTUNLAR.filter((s) => s.sablonda !== false);
  const ornek = ['Ahmet Yılmaz', '12345678901', '0532 000 00 00', 'Erkek', '01.01.1960', '', '', '', '', '', '', ''];
  await yaz([
    basliklar.map((s) => ({ value: s.baslik, fontWeight: 'bold' as const, backgroundColor: '#DAF1DE' })),
    ornek.map((v) => ({ value: v, textColor: '#8A9A93' })),
  ], { columns: basliklar.map(() => ({ width: 20 })), stickyRowsCount: 1, sheet: 'Hacılar' }).toFile('kasvia-haci-sablonu.xlsx');
}

export async function excelIndir(b: Baglam) {
  const d = b.depo.durum;
  if (!d) return;
  try {
    const { default: yaz } = await import('write-excel-file/browser');
    // İlk şifreler (hesap açılırken saklanan). Okunamazsa liste şifresiz iner, kullanıcı uyarılır.
    let sifreler: Map<string, string> | null = null;
    try {
      sifreler = await b.veri.ilkSifreler();
    } catch {
      bildir('Kayıtlı ilk şifreler okunamadı; liste şifre sütunsuz indirildi.');
    }
    const basliklar = ['Ad Soyad', 'Kullanıcı ID', ...(sifreler ? ['İlk Şifre'] : []), 'T.C. Kimlik No', 'Telefon', 'Cinsiyet', 'Doğum Tarihi', 'Mekke Seferi', 'Mekke Oteli', 'Mekke Oda No', 'Medine Seferi', 'Medine Oteli', 'Medine Oda No', 'Rehber'];
    const satirlar = hacilar(d).map((k) => [k.ad, k.loginId, ...(sifreler ? [k.bireysel ? '(kendi hesabı)' : sifreler.get(k.id) ?? ''] : []), k.tc, k.telefon, k.cinsiyet, k.dogum,
      seferAdi(d, k.mekke.sefer), otelAdi(d, k.mekke.otel), odaNo(d, k.mekke.oda),
      seferAdi(d, k.medine.sefer), otelAdi(d, k.medine.otel), odaNo(d, k.medine.oda), k.rehberUid ? rehberAdiBul(d, { ...k, mekke: bosKonaklama(), medine: bosKonaklama() }) : '']);
    const gun = new Date().toISOString().slice(0, 10);
    await yaz([basliklar.map((v) => ({ value: v, fontWeight: 'bold' as const, backgroundColor: '#DAF1DE' })), ...satirlar],
      { columns: basliklar.map((_, i) => ({ width: i === 0 ? 26 : 16 })), stickyRowsCount: 1, sheet: 'Hacılar' }).toFile(`hacilar-${gun}.xlsx`);
  } catch (e) {
    hataGoster(e);
  }
}

export function excelYukle(b: Baglam) {
  const dosya = el('input', { type: 'file', accept: '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', class: 'yn-gorunmez' });
  const olustur = el('input', { type: 'checkbox', checked: true });
  const alanKutu = el('label', { class: 'yn-logo-alan' },
    el('span', { class: 'yn-logo-kutu' }, ikon('dosya', 28)),
    el('span', { class: 'yn-logo-metin' }, el('strong', {}, 'Excel dosyası seçin ya da buraya sürükleyin'), el('small', {}, '.xlsx · ilk sayfa okunur · ilk satır sütun başlıkları')),
    dosya);
  const sonuc = el('div');
  const govde = el('div', { class: 'yn-excel' },
    el('p', {}, 'Excel listenizi yükleyin; yalnız aşağıdaki sütunlar okunur, diğer sütunlar (ödeme, not, pasaport vb.) yok sayılır. Sütun sırası önemli değil.'),
    el('div', { class: 'yn-excel-sutunlar' }, SUTUNLAR.filter((s) => s.sablonda !== false).map((s) => el('span', { class: 'yn-rozet' }, s.baslik)),
      el('span', { class: 'yn-rozet' }, 'Kullanıcı ID (varsa eşleştirir)')),
    el('ul', { class: 'yn-excel-kural' },
      el('li', {}, 'Listede zaten olan hacı (Kullanıcı ID, T.C. ya da ad ile) güncellenir; olmayan için yeni hesap açılır.'),
      el('li', {}, 'Boş bırakılan hücre var olan bilgiyi silmez.'),
      el('li', {}, 'Otel ve sefer adları sistemdekiyle aynı yazılmalı; büyük/küçük harf önemsiz.')),
    el('label', { class: 'yn-anahtar-dugme yn-yesil' }, olustur, el('span', {}, 'Sistemde olmayan sefer, otel ve odaları oluştur')),
    el('div', { class: 'yn-uygulama-islemler' }, dugme('Boş şablonu indir', () => sablonIndir().catch(hataGoster), 'sade', 'asagi')),
    alanKutu, sonuc);

  let planlar: Plan[] = [];
  let satirlar: Hucre[][] = [];
  const onizle = () => {
    const d = b.depo.durum!;
    const r = planla(d, satirlar, olustur.checked);
    if (typeof r === 'string') {
      planlar = [];
      return doldur(sonuc, el('div', { class: 'yn-bilgi yn-uyari-kutu' }, ikon('uyari', 18), el('span', {}, r)));
    }
    planlar = r.planlar;
    const say = (i: Islem) => planlar.filter((p) => p.islem === i).length;
    const yeniYer = new Set(planlar.flatMap((p) => p.yerler.flatMap((y) => [y.sefer && `S:${y.sehir}:${y.sefer}`, y.otel && `O:${y.sehir}:${y.otel}`].filter(Boolean)))).size;
    doldur(sonuc,
      el('div', { class: 'yn-kpi-satir yn-kucuk' },
        ...(['yeni', 'guncelle', 'ayni', 'hata'] as Islem[]).map((i) => el('div', { class: 'yn-kpi' }, el('span', { class: 'yn-kpi-etiket' }, ISLEM_AD[i][0]), el('strong', { class: 'yn-kpi-deger' }, sayiYaz(say(i)))))),
      r.yok.length ? el('p', { class: 'yn-ipucu' }, `Yok sayılan sütunlar: ${r.yok.join(', ')}`) : null,
      yeniYer ? el('p', { class: 'yn-ipucu' }, `${yeniYer} yeni sefer/otel oluşturulacak (oda numaraları da otelin altına eklenir).`) : null,
      el('div', { class: 'yn-tablo-kap yn-excel-onizleme' }, el('table', { class: 'yn-tablo' },
        el('thead', {}, el('tr', {}, ['Satır', 'Ad soyad', 'Durum', 'Mekke', 'Medine', 'Not'].map((x) => el('th', {}, x)))),
        el('tbody', {}, planlar.map((p) => el('tr', { class: p.islem === 'hata' ? 'yn-satir-hata' : '' },
          el('td', {}, String(p.satir)), el('td', {}, p.ad || '—'), el('td', {}, rozet(...ISLEM_AD[p.islem])),
          el('td', {}, konakYazi(d, p, 'Mekke')), el('td', {}, konakYazi(d, p, 'Medine')),
          el('td', { class: 'yn-alt-metin' }, p.notlar.join(' '))))))),
    );
  };
  olustur.onchange = () => satirlar.length && onizle();
  const oku = async (f?: File | null) => {
    if (!f) return;
    try {
      doldur(sonuc, el('p', { class: 'yn-ipucu' }, 'Dosya okunuyor…'));
      const { readSheet } = await import('read-excel-file/browser');
      satirlar = (await readSheet(f)) as Hucre[][];
      onizle();
    } catch (e) {
      doldur(sonuc, el('div', { class: 'yn-bilgi yn-uyari-kutu' }, ikon('uyari', 18), el('span', {}, 'Dosya okunamadı. .xlsx biçiminde kaydedilmiş bir Excel dosyası seçin (.xls ya da .csv ise Excel’de "Farklı kaydet → .xlsx").')));
      console.warn(e);
    }
  };
  dosya.onchange = () => void oku(dosya.files?.[0]).then(() => (dosya.value = ''));
  alanKutu.ondragover = (e) => (e.preventDefault(), alanKutu.classList.add('yn-surukleniyor'));
  alanKutu.ondragleave = () => alanKutu.classList.remove('yn-surukleniyor');
  alanKutu.ondrop = (e) => {
    e.preventDefault();
    alanKutu.classList.remove('yn-surukleniyor');
    void oku(e.dataTransfer?.files?.[0]);
  };

  pencere('Excel’den hacı yükle', govde, [{ metin: 'Vazgeç' }, {
    metin: 'Listeyi işle', tur: 'ana', tik: async () => {
      const islenecek = planlar.filter((p) => p.islem === 'yeni' || p.islem === 'guncelle');
      if (!islenecek.length) {
        bildir(planlar.length ? 'İşlenecek satır yok.' : 'Önce bir Excel dosyası seçin.', 'bilgi');
        return false;
      }
      await isle(b, islenecek);
    },
  }], true);
}

function konakYazi(d: Durum, p: Plan, s: Sehir) {
  const k = p.girdi?.[s === 'Mekke' ? 'mekke' : 'medine'];
  const yeni = p.yerler.find((y) => y.sehir === s);
  if (!k) return '—';
  const otel = yeni?.otel ? `${yeni.otel} (yeni)` : otelAdi(d, k.otel);
  const oda = yeni?.oda ? `${yeni.oda} (yeni)` : odaNo(d, k.oda);
  return otel ? `${otel}${oda ? ` · ${oda}` : ''}` : seferAdi(d, k.sefer) || '—';
}

/** Onaylanan planı sırayla işler: önce eksik sefer/otel/oda, sonra kişiler. İlerleme penceresinde gösterilir. */
async function isle(b: Baglam, planlar: Plan[]) {
  const durumYazi = el('p', {}, 'Hazırlanıyor…');
  const cubuk = el('progress', { max: String(planlar.length), value: '0', class: 'yn-ilerleme' });
  const hatalar = el('ul', { class: 'yn-excel-kural' });
  const govde = el('div', {}, durumYazi, cubuk, hatalar);
  let durdur = false;
  pencere('Liste işleniyor', govde, [{ metin: 'Durdur', tik: () => ((durdur = true), false) }], false);
  const pen = govde.closest('.yn-pencere');
  const seferIdler = new Map<string, string>();
  const otelIdler = new Map<string, string>();
  const odaIdler = new Map<string, string>();
  const yeniBilgiler: { ad: string; tel: string; g: GirisBilgisi }[] = [];
  let tamam = 0;
  for (const p of planlar) {
    if (durdur) break;
    durumYazi.textContent = `${tamam + 1}/${planlar.length} · ${p.ad}`;
    try {
      const g = structuredClone(p.girdi!);
      for (const y of p.yerler) {
        const on = y.sehir === 'Mekke' ? 'mekke' : 'medine';
        const k = g[on];
        if (y.sefer) {
          const anahtar = `${y.sehir}:${normal(y.sefer)}`;
          if (!seferIdler.has(anahtar)) seferIdler.set(anahtar, await b.veri.seferKaydet({ ad: y.sefer, yer: y.sehir, not: '', baslangic: null, bitis: null }));
          k.sefer = seferIdler.get(anahtar)!;
        }
        if (y.otel) {
          const anahtar = `${y.sehir}:${normal(y.otel)}`;
          if (!otelIdler.has(anahtar)) otelIdler.set(anahtar, await b.veri.otelKaydet({ ad: y.otel, sehir: y.sehir, adres: '', telefon: '', kapasite: 0, seferId: k.sefer, lat: null, lng: null }));
          k.otel = otelIdler.get(anahtar)!;
        }
        if (y.oda && k.otel) {
          const anahtar = `${k.otel}:${normal(y.oda)}`;
          const kapasite = planlar.filter((x) => x.yerler.some((z) => z.sehir === y.sehir && normal(z.oda) === normal(y.oda) && normal(z.otel || '') === normal(y.otel || ''))).length;
          if (!odaIdler.has(anahtar)) odaIdler.set(anahtar, await b.veri.odaKaydet({ otelId: k.otel, no: y.oda, kapasite: Math.max(kapasite, 1), cinsiyet: '', not: '' }));
          k.oda = odaIdler.get(anahtar)!;
        }
      }
      if (p.kisi) await b.veri.kisiGuncelle(p.kisi, g);
      else yeniBilgiler.push({ ad: g.ad, tel: g.telefon, g: await b.veri.kisiEkle('misafir', g) });
    } catch (e) {
      hatalar.append(el('li', {}, `Satır ${p.satir} (${p.ad}): ${(e as Error).message || 'işlenemedi'}`));
    }
    tamam++;
    cubuk.value = tamam;
  }
  durumYazi.textContent = `${tamam}/${planlar.length} satır işlendi${durdur ? ' (durduruldu)' : ''}. ${yeniBilgiler.length} yeni hesap açıldı.`;
  const alt = el('div', { class: 'yn-uygulama-islemler' });
  if (yeniBilgiler.length) {
    alt.append(dugme('Yeni hesapların giriş bilgilerini Excel’e indir', async () => {
      const { default: yaz } = await import('write-excel-file/browser');
      await yaz([['Ad Soyad', 'Telefon', 'Kullanıcı ID', 'Şifre'].map((v) => ({ value: v, fontWeight: 'bold' as const })), ...yeniBilgiler.map((x) => [x.ad, x.tel, x.g.loginId, x.g.sifre])],
        { columns: [{ width: 28 }, { width: 18 }, { width: 14 }, { width: 14 }], sheet: 'Giriş bilgileri' }).toFile(`giris-bilgileri-${new Date().toISOString().slice(0, 10)}.xlsx`);
    }, 'ana', 'asagi'));
    govde.append(el('div', { class: 'yn-uyari-kutu' }, ikon('uyari', 18), el('span', {}, 'İlk şifreler kayıtlıdır: hacı listesindeki "Excel’e indir" dosyasında da yer alır, hacı düzenleme penceresinden WhatsApp / SMS / e-postayla gönderilebilir. İndirilen dosyayı paylaşmayın, işiniz bitince silin.')));
  }
  govde.append(alt);
  // "Durdur" düğmesi artık "Kapat": pencerenin kapatma düğmesine basar.
  const alttaki = pen?.querySelector<HTMLButtonElement>('.yn-pencere-alt button');
  if (alttaki) {
    alttaki.textContent = 'Kapat';
    alttaki.onclick = () => pen?.querySelector<HTMLButtonElement>('.yn-pencere-bas button')?.click();
  }
  bildir(`${tamam} satır işlendi.`);
}
