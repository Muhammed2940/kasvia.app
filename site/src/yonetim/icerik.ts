// Site içeriği düzenleyici: sayfa → bölüm → metin. Her sayfa, metinlerin sitedeki sırasına göre bölümlere
// ayrılır ("...Baslik" anahtarı yeni bölüm başlatır; form alanları ve Google metinleri ayrı bölüm).
// Bölümler açılır kartlardır; aynı anda biri açık, "Sonraki bölüm" ile adım adım ilerlenir.
// Kayıt mantığı: yalnız deponun varsayılanından farklı metinler Firestore site_icerik/{sayfa}'ya yazılır.
import trJson from '../i18n/tr.json';
import enJson from '../i18n/en.json';
import arJson from '../i18n/ar.json';
import type { Baglam, BolumId } from './baglam';
import { YAYIN_ARALIK_DK, type IcerikBelgesi } from './tipler';
import { ayrilmaKontrolu, bildir, bos, boyutla, doldur, dugme, el, hataGoster, hataKutu, ikon, iskelet, kimlik, onayla, tarihSaat } from '../panel-ortak/ui';

type Git = (b: BolumId, ek?: string) => void;
type Dil = 'tr' | 'en' | 'ar';
type Sozluk = Record<Dil, Record<string, string>>;
type Bolum = { baslik: string; anahtarlar: string[] };

const DILLER: Dil[] = ['tr', 'en', 'ar'];
const DIL_AD: Record<Dil, string> = { tr: 'Türkçe', en: 'English', ar: 'العربية' };

const SAYFA_MODUL = import.meta.glob<Record<string, unknown>>('../i18n/sayfa/*.ts', { eager: true });
const SAYFA_GRUP: { grup: string; sayfalar: [string, string][] }[] = [
  { grup: 'Site geneli', sayfalar: [['genel', 'Menü, ana sayfa, alt bilgi']] },
  {
    grup: 'Sayfalar',
    sayfalar: [
      ['hakkimizda', 'Hakkımızda'],
      ['ozellikler', 'Özellikler'],
      ['paketler', 'Paketler'],
      ['rehber', 'Rehber'],
      ['destek', 'Destek'],
      ['acente', 'Acenteler için'],
      ['esnaf', 'Esnaflar için'],
    ],
  },
  {
    grup: 'Başvuru formları',
    sayfalar: [
      ['rehberBasvuru', 'Rehber başvurusu'],
      ['fullUmre', 'Full Umre başvurusu'],
      ['hesap-silme', 'Hesap silme'],
    ],
  },
  {
    grup: 'Diğer',
    sayfalar: [
      ['takip', 'Aile Takibi (/t/)'],
      ['yasal', 'Yasal sayfa şablonu'],
    ],
  },
];
const SAYFA_AD = Object.fromEntries(SAYFA_GRUP.flatMap((g) => g.sayfalar));
/** Site geneli (tr.json) üst anahtarlarının okunur adları. */
const GENEL_BOLUM: Record<string, string> = {
  site: 'Site adı ve tanıtım',
  nav: 'Üst menü',
  giris: 'Ana sayfa girişi',
  ozellik: 'Ana sayfa özellikleri',
  magaza: 'Mağaza düğmeleri',
  indir: 'İndirme',
  hazirlaniyor: 'Hazırlanıyor bildirimi',
  paket: 'Paketler (ortak)',
  destek: 'Destek (ortak)',
  form: 'Formlar (ortak)',
  rehberAra: 'Rehber arama',
  kapi: 'Harem kapıları',
  silme: 'Hesap silme (ortak)',
  yasal: 'Yasal sayfalar',
  sayfa: 'Sayfa ortak metinleri',
  altbilgi: 'Alt bilgi',
  bulunamadi: 'Sayfa bulunamadı (404)',
};

function duzlestir(o: unknown, on = '', c: Record<string, string> = {}) {
  for (const [k, v] of Object.entries((o ?? {}) as Record<string, unknown>)) {
    const a = on ? `${on}.${k}` : k;
    if (v && typeof v === 'object') duzlestir(v, a, c);
    else if (typeof v === 'string') c[a] = v;
  }
  return c;
}
function icIce(d: Record<string, string>) {
  const o: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(d)) {
    const p = k.split('.');
    let x = o;
    for (const s of p.slice(0, -1)) x = (x[s] ??= {}) as Record<string, unknown>;
    x[p.at(-1)!] = v;
  }
  return o;
}
function varsayilanSozluk(sayfa: string): Sozluk {
  if (sayfa === 'genel') return { tr: duzlestir(trJson), en: duzlestir(enJson), ar: duzlestir(arJson) };
  const m = SAYFA_MODUL[`../i18n/sayfa/${sayfa}.ts`];
  const s = Object.values(m ?? {}).find((v) => v && typeof v === 'object' && 'tr' in (v as object)) as Partial<Sozluk> | undefined;
  return { tr: s?.tr ?? {}, en: s?.en ?? {}, ar: s?.ar ?? {} };
}

const kisa = (m: string, n = 48) => {
  const t = m.replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

/** Metinleri sitedeki sırasıyla bölümlere ayırır. */
export function bolumle(sayfa: string, anahtarlar: string[], tr: Record<string, string>): Bolum[] {
  if (sayfa === 'genel') {
    const gruplar = new Map<string, string[]>();
    for (const k of anahtarlar) {
      const g = k.split('.')[0];
      if (!gruplar.has(g)) gruplar.set(g, []);
      gruplar.get(g)!.push(k);
    }
    const sira = Object.keys(GENEL_BOLUM);
    const yer = (g: string) => (sira.includes(g) ? sira.indexOf(g) : sira.length);
    return [...gruplar].sort((a, c) => yer(a[0]) - yer(c[0])).map(([g, l]) => ({ baslik: GENEL_BOLUM[g] ?? g, anahtarlar: l }));
  }
  const meta = anahtarlar.filter((k) => /^meta[A-Z]/.test(k));
  const form = anahtarlar.filter((k) => /^f[A-Z]/.test(k) || /^form[A-Z]/.test(k));
  const ayri = new Set([...meta, ...form]);
  const bolumler: Bolum[] = [];
  let simdiki: Bolum = { baslik: 'Sayfa başı', anahtarlar: [] };
  for (const k of anahtarlar) {
    if (ayri.has(k)) continue;
    // Yeni bölüm: "amacBaslik" gibi bölüm başlığı. Numaralı madde başlıkları (d1Baslik) bulunduğu bölümde kalır.
    if (/^[a-zA-Z]+Baslik$/.test(k) && !/\d/.test(k) && simdiki.anahtarlar.length) {
      bolumler.push(simdiki);
      simdiki = { baslik: kisa(tr[k] || k, 40), anahtarlar: [] };
    }
    simdiki.anahtarlar.push(k);
  }
  if (simdiki.anahtarlar.length) bolumler.push(simdiki);
  // Çok küçük bölümleri (tek metin) bir öncekiyle birleştir: ekran parçalanmasın.
  const birlesik: Bolum[] = [];
  for (const b of bolumler) {
    const once = birlesik.at(-1);
    if (once && b.anahtarlar.length === 1 && once.anahtarlar.length < 12) once.anahtarlar.push(...b.anahtarlar);
    else birlesik.push(b);
  }
  if (form.length) birlesik.push({ baslik: 'Form', anahtarlar: form });
  if (meta.length) birlesik.push({ baslik: 'Google’da görünüm', anahtarlar: meta });
  return birlesik;
}

/** Anahtardan personelin anlayacağı kısa etiket. */
export function etiket(k: string): string {
  const s = k.split('.').at(-1)!;
  if (s === 'metaBaslik') return 'Google’da sayfa başlığı';
  if (s === 'metaAciklama') return 'Google’da sayfa açıklaması';
  if (s === 'etiket' || s === 'rozet') return 'Başlığın üstündeki küçük etiket';
  if (/^[a-z]+\d+Baslik$/.test(s)) return `Madde ${s.match(/\d+/)![0]} başlığı`;
  if (/Yer$/.test(s)) return 'Kutu içindeki örnek yazı';
  if (/^(baslik|.+Baslik)$/.test(s)) return 'Başlık';
  if (/^(alt|.+Alt)$/.test(s)) return 'Alt yazı';
  if (/(^|[a-z])(Dugme|Gonder)$|^(dugme|gonder)$/.test(s)) return 'Düğme yazısı';
  if (/Basari$|^basari$/.test(s)) return 'Gönderince çıkan mesaj';
  if (/Gorsel$|gorselAlt/.test(s)) return 'Görsel açıklaması (ekran okuyucu)';
  if (/Not$|^not$/.test(s)) return 'Not';
  if (/Sec$/.test(s)) return 'Seçim kutusu yazısı';
  if (/^(giris|metin|aciklama)$|Metin$/.test(s)) return 'Metin';
  if (/^[a-z]+\d+$/.test(s)) return `Madde ${s.match(/\d+$/)![0]}`;
  return 'Metin';
}

export function icerik(kok: HTMLElement, b: Baglam, git: Git) {
  const tumSayfalar = SAYFA_GRUP.flatMap((g) => g.sayfalar.map(([id]) => id)).filter((id) => id === 'genel' || SAYFA_MODUL[`../i18n/sayfa/${id}.ts`]);
  const kayitli = sessionStorage.getItem('yn-sayfa');
  let sayfa = kayitli && tumSayfalar.includes(kayitli) ? kayitli : 'hakkimizda';
  let dil: 'en' | 'ar' | 'yok' = (sessionStorage.getItem('yn-icerik-dil') as 'en' | 'ar' | 'yok') || 'en';
  const liste = el('nav', { class: 'yn-sayfa-liste', 'aria-label': 'Sayfalar' });
  const govde = el('div', { class: 'yn-icerik-govde' });
  doldur(kok,
    el(
      'header',
      { class: 'yn-bolum-bas' },
      el('div', {}, el('h2', {}, 'Site içeriği'), el('p', {}, `Bir sayfa seçin, sonra bölüm bölüm ilerleyin. Kaydettiğiniz metinler ${YAYIN_ARALIK_DK} dakika içinde sitede görünür.`)),
      el('div', { class: 'yn-bas-sag' }, dugme('Yayın durumu', () => git('yayin'), 'sade', 'yayin')),
    ),
    el('div', { class: 'yn-icerik-duzen' }, liste, govde),
  );
  let degisen = 0;
  const listeCiz = () =>
    doldur(liste,
      ...SAYFA_GRUP.map((g) => {
        const l = g.sayfalar.filter(([id]) => tumSayfalar.includes(id));
        if (!l.length) return null;
        return el(
          'div',
          { class: 'yn-sayfa-grup' },
          el('div', { class: 'yn-sayfa-grup-ad' }, g.grup),
          ...l.map(([id, ad]) =>
            el(
              'button',
              {
                type: 'button',
                class: id === sayfa ? 'secili' : '',
                'aria-current': id === sayfa ? 'page' : undefined,
                onclick: async () => {
                  if (id === sayfa) return;
                  if (degisen && !(await onayla('Kaydedilmemiş değişiklikler var. Yine de başka sayfaya geçilsin mi?', 'Geç'))) return;
                  sayfa = id;
                  sessionStorage.setItem('yn-sayfa', id);
                  listeCiz();
                  void ac();
                },
              },
              ad,
            ),
          ),
        );
      }),
    );

  const ac = async () => {
    // Yanıt gelene kadar başka sayfaya geçildiyse sonuç atılır (yoksa A'nın alanları ekranda, kayıt B'ye giderdi).
    const bu = sayfa;
    doldur(govde, el('div', { class: 'yn-kart' }, iskelet(6)));
    degisen = 0;
    const v = varsayilanSozluk(bu);
    let uzakB: IcerikBelgesi | null = null;
    try {
      uzakB = await b.veri.icerik(bu);
    } catch (e) {
      if (bu !== sayfa) return;
      doldur(govde, hataKutu(e, () => ac()));
      return;
    }
    if (bu !== sayfa) return;
    const u: Sozluk = { tr: duzlestir(uzakB?.tr), en: duzlestir(uzakB?.en), ar: duzlestir(uzakB?.ar) };
    const anahtarlar = Object.keys(v.tr);
    const hucre: { k: string; d: Dil; t: HTMLTextAreaElement; ilk: string; varsay: string }[] = [];

    const kaydetB = el('button', { class: 'yn-dugme yn-ana', type: 'button' }, ikon('onay', 18), 'Kaydet');
    const vazgecB = el('button', { class: 'yn-dugme yn-sade', type: 'button' }, 'Değişiklikleri geri al');
    const kaydetMetin = el('span', {});
    const kaydetCubuk = el('div', { class: 'yn-kaydet-cubuk', hidden: true, role: 'region', 'aria-label': 'Kaydedilmemiş değişiklikler' }, kaydetMetin, el('span', { class: 'yn-sag' }), vazgecB, kaydetB);
    const durumGuncelle = () => {
      degisen = hucre.filter((h) => h.t.value !== h.ilk).length;
      kaydetCubuk.hidden = !degisen;
      kaydetMetin.textContent = `${degisen} metin değişti, henüz kaydedilmedi.`;
      for (const kart of bolumKartlari) {
        const n = kart.hucreler.filter((h) => h.t.value !== h.ilk).length;
        kart.degisti.hidden = !n;
        kart.degisti.textContent = `${n} değişiklik`;
      }
    };

    // ---------- alanlar ----------
    const alanCiz = (k: string) => {
      const kutu = el('div', { class: 'yn-metin-alan', 'data-k': k });
      const benim: typeof hucre = [];
      let eksik = false;
      let ozel = false;
      const diller = el('div', { class: 'yn-metin-diller' });
      for (const d of DILLER) {
        const varsay = v[d][k] ?? '';
        const deger = u[d][k] ?? varsay;
        if (u[d][k] !== undefined && u[d][k] !== varsay) ozel = true;
        if (d !== 'tr' && !deger) eksik = true;
        const id = kimlik('yn-metin');
        const t = el('textarea', { id, rows: '1', dir: d === 'ar' ? 'rtl' : 'ltr', lang: d, placeholder: d === 'tr' ? '' : 'Boş bırakılırsa Türkçesi görünür' });
        t.value = deger;
        const h = { k, d, t, ilk: deger, varsay };
        hucre.push(h);
        benim.push(h);
        const geri = el('button', { type: 'button', class: 'yn-geri', title: `Varsayılan: ${varsay || '(boş)'}`, hidden: deger === varsay, onclick: () => ((t.value = varsay), t.dispatchEvent(new Event('input'))) }, 'Varsayılana dön');
        t.oninput = () => {
          t.classList.toggle('yn-degisti', t.value !== h.ilk);
          geri.hidden = t.value === varsay;
          boyutla(t);
          durumGuncelle();
        };
        diller.append(el('div', { class: `yn-metin-dil${d !== 'tr' && !deger ? ' yn-eksik' : ''}`, 'data-dil': d }, el('label', { for: id }, DIL_AD[d]), t, geri));
      }
      kutu.dataset.eksik = eksik ? '1' : '';
      kutu.dataset.ozel = ozel ? '1' : '';
      kutu.append(
        el(
          'div',
          { class: 'yn-metin-ust' },
          el('strong', {}, etiket(k)),
          ozel ? el('span', { class: 'yn-rozet yn-r-iyi' }, 'Panelde değiştirildi') : null,
          eksik ? el('span', { class: 'yn-rozet yn-r-yeni' }, 'Çeviri eksik') : null,
          el('code', { title: 'Teknik anahtar' }, k),
        ),
        diller,
      );
      return { kutu, benim };
    };

    // ---------- bölüm kartları ----------
    const bolumler = bolumle(bu, anahtarlar, v.tr);
    const bolumKartlari: { d: HTMLDetailsElement; hucreler: typeof hucre; degisti: HTMLElement; alanlar: HTMLElement[] }[] = [];
    bolumler.forEach((bl, i) => {
      const alanlar = bl.anahtarlar.map(alanCiz);
      const hucreler = alanlar.flatMap((a) => a.benim);
      const eksikSay = alanlar.filter((a) => a.kutu.dataset.eksik).length;
      const degisti = el('span', { class: 'yn-rozet yn-r-yeni', hidden: true });
      const sonraki = i < bolumler.length - 1
        ? dugme(`Sonraki bölüm: ${bolumler[i + 1].baslik}`, () => {
            const s = bolumKartlari[i + 1].d;
            d.open = false;
            s.open = true;
            s.scrollIntoView({ block: 'start', behavior: 'smooth' });
            (s.querySelector('summary') as HTMLElement).focus({ preventScroll: true });
          }, 'sade', 'ileri')
        : null;
      const d = el(
        'details',
        { class: 'yn-bolum-kart', open: i === 0 },
        el(
          'summary',
          {},
          el('span', { class: 'yn-bolum-no' }, String(i + 1)),
          el('span', { class: 'yn-bolum-ad' }, bl.baslik),
          el('span', { class: 'yn-alt' }, `${bl.anahtarlar.length} metin`),
          eksikSay && dil !== 'yok' ? el('span', { class: 'yn-rozet yn-r-yeni' }, `${eksikSay} çeviri eksik`) : null,
          degisti,
          ikon('asagi', 18),
        ),
        el('div', { class: 'yn-bolum-govde' }, ...alanlar.map((a) => a.kutu), sonraki ? el('div', { class: 'yn-bolum-alt' }, sonraki) : null),
      );
      // Akordeon: biri açılınca diğerleri kapanır (arama sırasında hepsi açık kalabilir).
      d.addEventListener('toggle', () => {
        if (d.open && !ara.value.trim()) bolumKartlari.forEach((x) => x.d !== d && (x.d.open = false));
        if (d.open) requestAnimationFrame(() => hucreler.forEach((h) => boyutla(h.t)));
      });
      bolumKartlari.push({ d, hucreler, degisti, alanlar: alanlar.map((a) => a.kutu) });
    });

    // ---------- araç çubuğu ----------
    const ara = el('input', { type: 'search', class: 'yn-ara', placeholder: 'Bu sayfanın metinlerinde ara…', 'aria-label': 'Metinlerde ara' });
    const dilSec = el('select', { 'aria-label': 'Türkçenin yanında gösterilecek dil' }, el('option', { value: 'en' }, 'Türkçe + English'), el('option', { value: 'ar' }, 'Türkçe + العربية'), el('option', { value: 'yok' }, 'Yalnız Türkçe'));
    dilSec.value = dil;
    const goster = el('select', { 'aria-label': 'Hangi metinler gösterilsin' }, el('option', { value: 'hepsi' }, 'Tüm metinler'), el('option', { value: 'eksik' }, 'Çevirisi eksik olanlar'), el('option', { value: 'ozel' }, 'Panelde değiştirilenler'));
    const sayac = el('span', { class: 'yn-alt-metin', 'aria-live': 'polite' });
    const kartlar = el('div', { class: 'yn-bolum-liste', 'data-goster': dil }, bolumKartlari.map((x) => x.d));
    const suz = () => {
      const q = ara.value.trim().toLocaleLowerCase('tr');
      const g = goster.value;
      let n = 0;
      for (const kart of bolumKartlari) {
        let m = 0;
        for (const a of kart.alanlar) {
          const metin = (a.dataset.k + ' ' + Array.from(a.querySelectorAll('textarea')).map((t) => t.value).join(' ')).toLocaleLowerCase('tr');
          const gor = (!q || metin.includes(q)) && (g === 'hepsi' || (g === 'eksik' ? !!a.dataset.eksik : !!a.dataset.ozel));
          a.hidden = !gor;
          if (gor) m++;
        }
        kart.d.hidden = !m;
        if (q || g !== 'hepsi') kart.d.open = m > 0;
        n += m;
      }
      sayac.textContent = q || g !== 'hepsi' ? `${n} metin bulundu` : `${anahtarlar.length} metin, ${bolumler.length} bölüm`;
      if (!q && g === 'hepsi' && !bolumKartlari.some((x) => x.d.open) && bolumKartlari[0]) bolumKartlari[0].d.open = true;
    };
    ara.oninput = suz;
    goster.onchange = suz;
    dilSec.onchange = () => {
      dil = dilSec.value as typeof dil;
      kartlar.dataset.goster = dil;
      sessionStorage.setItem('yn-icerik-dil', dil);
      requestAnimationFrame(() => hucre.forEach((h) => boyutla(h.t)));
    };

    vazgecB.onclick = async () => {
      if (!(await onayla(`${degisen} değişiklik geri alınacak. Emin misiniz?`, 'Geri al', true))) return;
      for (const h of hucre) if (h.t.value !== h.ilk) {
        h.t.value = h.ilk;
        h.t.dispatchEvent(new Event('input'));
      }
    };
    kaydetB.onclick = async () => {
      kaydetB.disabled = true;
      try {
        // Yalnız varsayılandan farklı olanlar saklanır (boş en/ar → kaydedilmez, Türkçe görünür).
        const fark: Sozluk = { tr: {}, en: {}, ar: {} };
        for (const h of hucre) {
          const deger = h.t.value;
          if (h.d === 'tr' && !deger.trim()) throw new Error(`"${etiket(h.k)}" (${h.k}): Türkçe metin boş bırakılamaz`);
          if (deger !== h.varsay && (deger.trim() || h.d === 'tr')) fark[h.d][h.k] = deger;
        }
        const veri = bu === 'genel' ? { tr: icIce(fark.tr), en: icIce(fark.en), ar: icIce(fark.ar) } : fark;
        // Bu sayfa açıldıktan sonra başka biri kaydettiyse üstüne yazmadan önce sor.
        const simdi = await b.veri.icerik(bu).catch(() => null);
        const once = uzakB?.updated_at?.getTime() ?? 0;
        if ((simdi?.updated_at?.getTime() ?? 0) !== once && !(await onayla(`Bu sayfayı siz açtıktan sonra ${simdi?.updated_by_ad || 'başka biri'} kaydetti. Sizin kaydınız onun değişikliklerinin üstüne yazılacak. Devam edilsin mi?`, 'Üstüne yaz', true))) return;
        await b.veri.icerikKaydet(bu, veri);
        bildir(`Kaydedildi. Site ${YAYIN_ARALIK_DK} dakika içinde kendiliğinden güncellenir.`);
        await ac();
      } catch (e) {
        hataGoster(e);
      } finally {
        kaydetB.disabled = false;
      }
    };

    doldur(govde,
      el(
        'div',
        { class: 'yn-icerik-ust' },
        el('div', {}, el('h3', {}, SAYFA_AD[bu] ?? bu), el('p', { class: 'yn-alt-metin' }, uzakB?.updated_at ? `Son değişiklik: ${uzakB.updated_by_ad} · ${tarihSaat(uzakB.updated_at)}` : 'Bu sayfada panelden henüz değişiklik yapılmadı; sitedeki metinler gösteriliyor.')),
        el('div', { class: 'yn-icerik-arac' }, ara, dilSec, goster, sayac),
      ),
      anahtarlar.length ? kartlar : bos('Bu sayfada düzenlenebilir metin yok.'),
      kaydetCubuk,
    );
    suz();
    requestAnimationFrame(() => bolumKartlari[0]?.hucreler.forEach((h) => boyutla(h.t)));
  };
  listeCiz();
  void ac();
  const ayril = (e: BeforeUnloadEvent) => degisen && e.preventDefault();
  window.addEventListener('beforeunload', ayril);
  ayrilmaKontrolu(() => degisen > 0); // menüden başka bölüme geçerken de sorulur (main.ts)
  return () => {
    window.removeEventListener('beforeunload', ayril);
    ayrilmaKontrolu(null);
  };
}
