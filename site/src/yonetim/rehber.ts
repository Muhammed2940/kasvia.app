// Gezilecek yerler (Site > Rehber): sitenin rehber sayfalarındaki her yer. Temel veri uygulamadan gelir
// (data/rehber.json); panelde yapılan değişiklik Firestore rehber_mekanlar'a yazılır ve en geç birkaç dakikada
// siteye yansır (otomatik yayın). Metin, görsel, konum, sıra, gizleme, yeni yer ekleme, personel notu.
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { BOLGELER, MEKAN_ID, MEKAN_TURLERI, type L10n, type MekanVerisi } from '../lib/rehber-panel';
import { alan, bildir, bos, doldur, dugme, el, hataGoster, hataKutu, ikon, onayla, onceYaz, pencere, rozet, yukleniyor } from '../panel-ortak/ui';
import type { Baglam } from './baglam';
import { gorselHazirla, type AiIstek, type PanelKayit } from './rehber-verisi';
import { YAYIN_ARALIK_DK } from './tipler';

type Temel = MekanVerisi & { id: string };
type Dil = 'tr' | 'en' | 'ar';
const DILLER: Dil[] = ['tr', 'en', 'ar'];
const DIL_ETIKET: Record<Dil, string> = { tr: 'Türkçe', en: 'English', ar: 'العربية' };
const KAABE: [number, number] = [21.4225, 39.8262];

const siteYolu = (yol: string) => new URL(`..${yol}`, document.baseURI).href;
const normal = (s: string) => s.toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ]/g, '');
const l10n = (x?: L10n | null): Record<Dil, string> => ({ tr: x?.tr ?? '', en: x?.en ?? '', ar: x?.ar ?? '' });
const temizL10n = (x: Record<Dil, string>): L10n => ({ tr: x.tr.trim(), ...(x.en.trim() ? { en: x.en.trim() } : {}), ...(x.ar.trim() ? { ar: x.ar.trim() } : {}) });
const bosMu = (x: Record<Dil, string>) => !x.tr.trim() && !x.en.trim() && !x.ar.trim();

/** Üç dilli alan (input ya da textarea). */
function ucDil(etiket: string, deger: L10n | undefined, satir = 0, ipucu?: string) {
  const d = l10n(deger);
  const girdiler = DILLER.map((x) => {
    const g = satir ? el('textarea', { rows: String(satir), dir: x === 'ar' ? 'rtl' : 'ltr', lang: x }) : el('input', { type: 'text', dir: x === 'ar' ? 'rtl' : 'ltr', lang: x });
    g.value = d[x];
    return g;
  });
  return {
    dugum: el('fieldset', { class: 'yn-uc-dil' }, el('legend', {}, etiket), girdiler.map((g, i) => el('label', {}, el('span', {}, DIL_ETIKET[DILLER[i]]), g)),
      ipucu ? el('p', { class: 'yn-ipucu' }, ipucu) : null),
    al: () => ({ tr: girdiler[0].value, en: girdiler[1].value, ar: girdiler[2].value }),
  };
}

/** Eklenip silinebilen satırlardan oluşan liste (olaylar, adab, alıntılar, kaynaklar). */
function listeAlani<T>(baslik: string, ipucu: string, ilk: T[], satirYap: (x?: T) => { dugum: HTMLElement; al: () => T | null }) {
  const kap = el('div', { class: 'yn-rh-liste' });
  type Satir = { kutu: HTMLElement; al: () => T | null };
  const satirlar: Satir[] = [];
  const ekle = (x?: T) => {
    const s = satirYap(x);
    const kutu: HTMLElement = el('div', { class: 'yn-rh-satir' }, s.dugum,
      el('div', { class: 'yn-rh-satir-islem' },
        dugme('Yukarı', () => tasi(kayit, -1), 'sade', 'yukari'),
        dugme('Kaldır', () => {
          satirlar.splice(satirlar.indexOf(kayit), 1);
          kutu.remove();
        }, 'sade', 'silme')));
    const kayit: Satir = { kutu, al: s.al };
    satirlar.push(kayit);
    kap.append(kutu);
  };
  const tasi = (k: Satir, yon: number): void => {
    const i = satirlar.indexOf(k);
    const j = i + yon;
    if (j < 0 || j >= satirlar.length) return;
    [satirlar[i], satirlar[j]] = [satirlar[j], satirlar[i]];
    kap.replaceChildren(...satirlar.map((x) => x.kutu));
  };
  ilk.forEach((x) => ekle(x));
  return {
    dugum: el('section', { class: 'yn-form-bolum' }, el('header', {}, el('h4', {}, baslik), el('p', {}, ipucu)), kap,
      el('div', {}, dugme('Satır ekle', () => ekle(), 'sade', 'arti'))),
    al: () => satirlar.map((s) => s.al()).filter((x): x is T => x !== null),
  };
}

function bolum(baslik: string, aciklama: string, ...cocuk: (Node | null)[]) {
  return el('section', { class: 'yn-form-bolum' }, el('header', {}, el('h4', {}, baslik), aciklama ? el('p', {}, aciklama) : null), ...cocuk);
}

export function rehber(kok: HTMLElement, b: Baglam) {
  const govde = el('div', {}, yukleniyor());
  const aiKutu = el('div', {});
  const ara = el('input', { type: 'search', class: 'yn-ara', placeholder: 'Yer adı ara…', 'aria-label': 'Yer ara' });
  const bolgeSec = el('select', { 'aria-label': 'Bölge' }, el('option', { value: '' }, 'Tüm bölgeler'), Object.entries(BOLGELER).map(([k, v]) => el('option', { value: k }, v)));
  doldur(kok,
    el('header', { class: 'yn-bolum-bas' },
      el('div', {}, el('h2', {}, 'Gezilecek yerler'),
        el('p', {}, `Sitedeki Rehber sayfasında görünen yerler. Adını, metinlerini, görselini, konumunu değiştirebilir; yeri gizleyebilir ya da yeni yer ekleyebilirsiniz. Değişiklik en geç ${YAYIN_ARALIK_DK} dakikada siteye yansır.`)),
      el('div', { class: 'yn-bas-sag' },
        dugme('Yapay zekâ ile ekle', () => aiPenceresi(b), 'ikincil', 'yildiz'),
        dugme('Yeni yer ekle', () => duzenle(b, null, null, durum.temel), 'ana', 'arti'))),
    aiKutu,
    el('div', { class: 'yn-suzgec' }, ara, bolgeSec),
    govde);

  const durum: { temel: Temel[]; foto: Record<string, string>; panel: Map<string, PanelKayit> | null; hata: Error | null; ai: AiIstek[] } = { temel: [], foto: {}, panel: null, hata: null, ai: [] };

  // Yapay zekâ istekleri: son 20; bitmiş olanlar 7 gün sonra listeden düşer (kayıt kalır, silinebilir).
  const aiCiz = () => {
    const hafta = Date.now() - 7 * 86400_000;
    const l = durum.ai.filter((x) => x.durum === 'bekliyor' || x.durum === 'isleniyor' || (x.zaman?.getTime() ?? 0) > hafta);
    if (!l.length) return doldur(aiKutu);
    const etiket: Record<AiIstek['durum'], [string, string]> = {
      bekliyor: ['Sırada', 'yn-r-sonuk'], isleniyor: ['Araştırılıyor', 'yn-r-bilgi'], tamam: ['Taslak hazır', 'yn-r-yeni'], hata: ['Olmadı', 'yn-r-kotu'],
    };
    doldur(aiKutu, el('section', { class: 'yn-kart yn-rh-ai' },
      el('header', {}, el('h3', {}, 'Yapay zekâ istekleri'),
        el('p', { class: 'yn-alt-metin' }, `İstekler en geç ${YAYIN_ARALIK_DK} dakika içinde işlenmeye başlar; araştırma birkaç dakika sürer. Hazır olan yer gizli taslak olarak eklenir: kontrol edip "Göster" ile yayınlayın.`)),
      el('ul', {}, l.map((x) => el('li', {},
        el('div', {}, el('strong', {}, x.ad), ' ', rozet(...etiket[x.durum]), x.durum === 'tamam' && !x.gorsel ? ' ' : null,
          x.durum === 'tamam' && !x.gorsel ? rozet('Görsel yok', 'yn-r-sonuk') : null,
          el('span', { class: 'yn-alt-metin' }, ` · ${x.isteyen || 'Personel'} · ${onceYaz(x.zaman)}`),
          x.hata ? el('p', { class: 'yn-alt-metin' }, x.hata) : null),
        el('div', { class: 'yn-rh-islem' },
          x.durum === 'tamam' && x.mekanId && durum.panel?.get(x.mekanId)
            ? dugme('Taslağı aç', () => duzenle(b, null, durum.panel!.get(x.mekanId)!, durum.temel), 'ikincil', 'not') : null,
          x.durum === 'hata' ? dugme('Yeniden dene', async () => {
            await b.veri.rehber.aiIste(x.ad, x.ipucu);
            await b.veri.rehber.aiSil(x.id);
          }, 'sade', 'yenile') : null,
          x.durum !== 'isleniyor' ? dugme('Listeden kaldır', () => b.veri.rehber.aiSil(x.id), 'sade', 'silme') : null))))));
  };
  let kapat = () => {};
  Promise.all([import('../data/rehber.json'), import('../data/mekan-foto.json')]).then(([r, f]) => {
    durum.temel = (r.default as unknown as { mekanlar: Temel[] }).mekanlar;
    durum.foto = {
      ...Object.fromEntries(Object.entries(f.default as Record<string, { dosya: string }>).map(([id, x]) => [id, x.dosya])),
      mescid_i_haram: '/img/rehber/mescid-i-haram.webp', mescid_i_nebevi: '/img/rehber/mescid-i-nebevi.webp',
    };
    const k1 = b.veri.rehber.dinle((m) => ((durum.panel = m), (durum.hata = null), ciz()), (e) => ((durum.hata = e), ciz()));
    const k2 = b.veri.rehber.aiDinle((l) => ((durum.ai = l), aiCiz()), () => doldur(aiKutu));
    kapat = () => (k1(), k2());
  }, (e) => doldur(govde, hataKutu(e)));

  const ciz = () => {
    if (durum.hata) return doldur(govde, hataKutu(durum.hata.message.includes('permission')
      ? new Error('Firebase panel kayıtlarını okumaya izin vermedi (rehber_mekanlar kuralı henüz yayında değil olabilir).') : durum.hata, () => rehber(kok, b)));
    if (!durum.panel) return;
    const panel = durum.panel;
    const temelIdler = new Set(durum.temel.map((y) => y.id));
    const tum: { y: Temel; p?: PanelKayit; yeni: boolean }[] = [
      ...durum.temel.map((y) => ({ y: (panel.get(y.id)?.veri ? { ...y, ...panel.get(y.id)!.veri, id: y.id } : y) as Temel, p: panel.get(y.id), yeni: false })),
      ...[...panel.values()].filter((p) => p.yeni && p.veri && !temelIdler.has(p.id)).map((p) => ({ y: { ...p.veri!, id: p.id } as Temel, p, yeni: true })),
    ];
    const q = normal(ara.value.trim());
    const liste = tum.filter(({ y }) => (!bolgeSec.value || y.bolge === bolgeSec.value) && (!q || normal([y.ad.tr, y.ad.en ?? '', y.arapcaAd].join(' ')).includes(q)));
    if (!liste.length) return doldur(govde, bos(tum.length ? 'Aramaya uyan yer yok.' : 'Henüz yer yok.'));
    doldur(govde, el('div', { class: 'yn-rh-izgara' }, liste.map(({ y, p, yeni }) => {
      const foto = p?.gorselId ? '' : p?.gorselKaldir ? '' : durum.foto[y.id] ?? '';
      const gorsel = el('div', { class: 'yn-rh-gorsel' }, foto ? el('img', { src: siteYolu(foto), alt: '', loading: 'lazy' }) : ikon('konum', 28));
      if (p?.gorselId) b.veri.rehber.gorselAdresi(p.gorselId).then((src) => src && doldur(gorsel, el('img', { src, alt: '' })), () => {});
      return el('article', { class: `yn-rh-kart${p?.durum === 'gizli' ? ' gizli' : ''}` },
        gorsel,
        el('div', { class: 'yn-rh-govde' },
          el('strong', {}, y.ad.tr || y.id),
          el('span', { class: 'yn-alt-metin' }, `${BOLGELER[y.bolge] ?? y.bolge} · ${MEKAN_TURLERI[y.tur] ?? y.tur}`),
          el('div', { class: 'yn-ac-rozetler' },
            p?.durum === 'gizli' ? rozet('Gizli', 'yn-r-sonuk') : null,
            yeni ? rozet('Panelde eklendi', 'yn-r-yeni') : p ? rozet('Düzenlendi', 'yn-r-bilgi') : rozet('Uygulamadaki gibi', 'yn-r-sonuk'),
            p?.sira ? rozet(`Sıra ${p.sira}`, 'yn-r-sonuk') : null),
          p?.guncellendi ? el('span', { class: 'yn-alt-metin' }, `${p.guncelleyen || 'Personel'} · ${onceYaz(p.guncellendi)}`) : null),
        el('div', { class: 'yn-rh-islem' },
          dugme('Düzenle', () => duzenle(b, durum.temel.find((x) => x.id === y.id) ?? null, p ?? null, durum.temel, durum.foto[y.id] ?? ''), 'ikincil', 'not'),
          dugme(p?.durum === 'gizli' ? 'Göster' : 'Gizle', () => durumDegistir(b, y, p, yeni), 'sade', 'goz')));
    })));
  };
  ara.oninput = ciz;
  bolgeSec.onchange = ciz;
  return () => kapat();
}

async function durumDegistir(b: Baglam, y: Temel, p: PanelKayit | undefined, yeni: boolean) {
  const gizle = p?.durum !== 'gizli';
  if (gizle && !(await onayla(`"${y.ad.tr}" sitede gizlenecek (silinmez; istediğinizde yeniden gösterebilirsiniz).`, 'Gizle'))) return;
  try {
    await b.veri.rehber.kaydet(y.id, {
      veri: p?.veri ?? null, durum: gizle ? 'gizli' : 'aktif', yeni, sira: p?.sira ?? null,
      gorselKaldir: p?.gorselKaldir ?? false, gorselYazar: p?.gorselYazar ?? '',
    });
    bildir(gizle ? 'Yer gizlendi.' : 'Yer yeniden gösteriliyor.');
  } catch (e) {
    hataGoster(e);
  }
}

/** Düzenleme penceresi. `temel` null + `p` null: yeni yer. */
function duzenle(b: Baglam, temel: Temel | null, p: PanelKayit | null, hepsi: Temel[], temelFoto = '') {
  const yeni = !temel;
  const v: Partial<Temel> = { ...(temel ?? {}), ...(p?.veri ?? {}) };
  const idGirdi = el('input', { type: 'text', maxlength: '60', placeholder: 'ör. cebel_i_rahme', value: p?.id ?? '', autocomplete: 'off', pattern: MEKAN_ID.source, disabled: !yeni || !!p });

  // Genel
  const ad = ucDil('Yer adı', v.ad);
  const arapcaAd = el('input', { type: 'text', dir: 'rtl', lang: 'ar', value: v.arapcaAd ?? '' });
  const altBaslik = ucDil('Alt başlık (kartta adın altında)', v.altBaslik);
  const sehir = ucDil('Şehir / semt', v.sehir);
  const bolgeSec = el('select', {}, Object.entries(BOLGELER).map(([k, x]) => el('option', { value: k }, x)));
  bolgeSec.value = v.bolge ?? 'mekke';
  const turSec = el('select', {}, Object.entries(MEKAN_TURLERI).map(([k, x]) => el('option', { value: k }, x)));
  turSec.value = v.tur ?? 'mescid';
  const sira = el('input', { type: 'number', min: '1', step: '1', value: p?.sira ? String(p.sira) : '', placeholder: 'Varsayılan' });
  const sesli = el('input', { type: 'checkbox', checked: v.sesliRehber === true });

  // Konum
  const lat = el('input', { type: 'number', step: 'any', min: '-90', max: '90', value: v.konum ? String(v.konum.lat) : '' });
  const lng = el('input', { type: 'number', step: 'any', min: '-180', max: '180', value: v.konum ? String(v.konum.lng) : '' });
  const harita = el('div', { class: 'yn-rh-harita', role: 'application', 'aria-label': 'Konum seçim haritası' });
  const haritaBag = el('a', { target: '_blank', rel: 'noopener', class: 'yn-baglanti' }, 'Google Haritalar’da aç');
  const bagGuncelle = () => haritaBag.setAttribute('href', `https://www.google.com/maps?q=${lat.value},${lng.value}`);
  bagGuncelle();

  // Görsel
  const onizleme = el('div', { class: 'yn-rh-onizleme' });
  let gorselId = p?.gorselId ?? '';
  const gorselKaldir = el('input', { type: 'checkbox', checked: p?.gorselKaldir === true });
  const yazar = el('input', { type: 'text', maxlength: '120', value: p?.gorselYazar ?? '', placeholder: 'ör. © Surre / fotoğrafçı adı' });
  const onizle = async () => {
    const src = gorselId ? await b.veri.rehber.gorselAdresi(gorselId).catch(() => '') : !gorselKaldir.checked && temelFoto ? siteYolu(temelFoto) : '';
    doldur(onizleme, src ? el('img', { src, alt: 'Önizleme' }) : el('span', { class: 'yn-alt-metin' }, 'Görsel yok: sitede türüne göre ikonlu yer tutucu görünür.'));
  };
  void onizle();
  gorselKaldir.onchange = () => void onizle();
  const dosya = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,image/avif', class: 'yn-gorunmez' });
  const kimlik = () => (yeni ? idGirdi.value.trim() : temel!.id);
  dosya.onchange = async () => {
    const f = dosya.files?.[0];
    dosya.value = '';
    if (!f) return;
    try {
      if (!MEKAN_ID.test(kimlik())) throw new Error('Görsel yüklemeden önce geçerli bir yer kimliği yazın.');
      if (yeni && !p) throw new Error('Yeni yeri önce kaydedin, sonra görsel ekleyin.');
      bildir('Görsel hazırlanıyor…', 'bilgi');
      const g = await gorselHazirla(f);
      gorselId = await b.veri.rehber.gorselYukle(kimlik(), g.b64, g.en, g.boy, gorselId);
      bildir(`Görsel yüklendi (${g.en}×${g.boy}, ${Math.round((g.b64.length * 3) / 4 / 1024)} KB).`);
      void onizle();
    } catch (e) {
      hataGoster(e);
    }
  };
  const gorselSil = dugme('Yüklenen görseli sil', async () => {
    if (!gorselId) return bildir('Panelden yüklenmiş görsel yok.', 'bilgi');
    if (!(await onayla('Yüklenen görsel silinecek.', 'Sil', true))) return;
    await b.veri.rehber.gorselSil(kimlik(), gorselId);
    gorselId = '';
    void onizle();
    bildir('Görsel silindi.');
  }, 'sade', 'silme');

  // Metinler
  const genel = ucDil('Genel bilgi', v.genel, 5, 'Paragrafları boş satırla ayırın.');
  const tarihce = ucDil('Tarihçe', v.tarihce, 6, 'Paragrafları boş satırla ayırın.');
  const fazilet = ucDil('Fazileti', v.fazilet, 4);
  const ziyaretNotu = ucDil('Ziyaret notu (ziyaretçiye not)', v.ziyaretNotu, 3);
  const uygunSaat = ucDil('Uygun ziyaret saati', v.uygunSaat);
  const ziyaretSuresi = ucDil('Ziyaret süresi', v.ziyaretSuresi);
  const uzaklik = ucDil('Uzaklık (ör. Harem’e 5 km)', v.uzaklik);

  // Listeler
  const olaylar = listeAlani('Tarihî olaylar', 'Zaman çizelgesi: tarih ve olay.', v.olaylar ?? [], (x) => {
    const t = ucDil('Tarih', x?.tarih);
    const m = ucDil('Olay', x?.metin, 2);
    return { dugum: el('div', {}, t.dugum, m.dugum), al: () => (bosMu(m.al()) ? null : { tarih: temizL10n(t.al()), metin: temizL10n(m.al()) }) };
  });
  const adab = listeAlani('Ziyaret adabı', 'Her satır bir madde.', v.adab ?? [], (x) => {
    const m = ucDil('Madde', x, 2);
    return { dugum: m.dugum, al: () => (bosMu(m.al()) ? null : temizL10n(m.al())) };
  });
  const alintilar = listeAlani('Ayet / hadis alıntıları', 'Arapça metin, meali ve kaynağı.', v.alintilar ?? [], (x) => {
    const ar = el('textarea', { rows: '2', dir: 'rtl', lang: 'ar' });
    ar.value = x?.arapca ?? '';
    const meal = ucDil('Meal', x?.meal, 2);
    const kaynak = ucDil('Kaynak (ör. Bakara 2/125)', x?.kaynak);
    return { dugum: el('div', {}, alan('Arapça', ar), meal.dugum, kaynak.dugum), al: () => (!ar.value.trim() && bosMu(meal.al()) ? null : { arapca: ar.value.trim(), meal: temizL10n(meal.al()), kaynak: temizL10n(kaynak.al()) }) };
  });
  const kaynaklar = listeAlani('Kaynaklar', 'Bilginin alındığı yerler (başlık ve bağlantı).', v.kaynaklar ?? [], (x) => {
    const bas = el('input', { type: 'text', maxlength: '200', value: x?.baslik ?? '' });
    const url = el('input', { type: 'url', maxlength: '500', value: x?.url ?? '', placeholder: 'https://…' });
    return { dugum: el('div', { class: 'yn-form-izgara' }, alan('Başlık', bas), alan('Bağlantı', url)), al: () => (bas.value.trim() ? { baslik: bas.value.trim(), url: url.value.trim() } : null) };
  });

  // İç not
  const icNot = el('textarea', { rows: '3', maxlength: '4000', placeholder: 'Yalnız personel görür: doğrulanacak bilgiler, fotoğraf izni, yapılacaklar…' });
  if (p || temel) b.veri.rehber.notOku(kimlik()).then((n) => (icNot.value = n), () => {});

  const form = el('form', { class: 'yn-acente-form yn-rh-form', autocomplete: 'off' },
    yeni ? alan('Yer kimliği', idGirdi, 'Küçük harf, rakam ve alt çizgi; sitede adres olur (cebel_i_rahme → /rehber/cebel-i-rahme/). Sonradan değişmez.') : null,
    bolum('Genel', '', ad.dugum, alan('Arapça adı', arapcaAd), altBaslik.dugum, sehir.dugum,
      el('div', { class: 'yn-form-izgara yn-uclu' }, alan('Bölge', bolgeSec), alan('Tür (ikon)', turSec), alan('Listede sıra', sira, '1 = en başta; boş: varsayılan sıra.')),
      el('label', { class: 'yn-onay-satir' }, sesli, el('span', {}, 'Sesli rehberi var'))),
    bolum('Konum', 'Haritaya tıklayarak ya da koordinat yazarak belirleyin.', el('div', { class: 'yn-form-izgara' }, alan('Enlem', lat), alan('Boylam', lng)), harita, haritaBag),
    bolum('Görsel', 'Yüklenen görsel uygulamadan gelen fotoğrafın yerine geçer. Otomatik küçültülür (WebP).', onizleme,
      el('div', { class: 'yn-uygulama-islemler' }, dugme('Görsel yükle', () => dosya.click(), 'ikincil', 'dosya'), gorselSil, dosya),
      el('label', { class: 'yn-onay-satir' }, gorselKaldir, el('span', {}, 'Uygulamadan gelen fotoğrafı gösterme')),
      alan('Fotoğraf sahibi / kaynak (isteğe bağlı)', yazar)),
    bolum('Metinler', 'İngilizce ya da Arapça boşsa sitede Türkçesi gösterilir.', genel.dugum, tarihce.dugum, fazilet.dugum, ziyaretNotu.dugum,
      el('div', { class: 'yn-form-izgara yn-uclu' }, uygunSaat.dugum, ziyaretSuresi.dugum, uzaklik.dugum)),
    olaylar.dugum, adab.dugum, alintilar.dugum, kaynaklar.dugum,
    bolum('Personel notu', 'Sitede görünmez.', icNot),
  );
  form.onsubmit = (e) => e.preventDefault();

  const kaydet = async () => {
    const id = kimlik();
    idGirdi.setCustomValidity(MEKAN_ID.test(id) ? (yeni && !p && hepsi.some((x) => x.id === id) ? 'Bu kimlik uygulamadaki bir yere ait.' : '') : 'Geçersiz kimlik.');
    const enlem = Number(lat.value), boylam = Number(lng.value);
    lat.setCustomValidity(lat.value !== '' && Math.abs(enlem) <= 90 ? '' : 'Enlem girin (haritaya tıklayın).');
    lng.setCustomValidity(lng.value !== '' && Math.abs(boylam) <= 180 ? '' : 'Boylam girin.');
    if (!form.reportValidity()) return false;
    if (!ad.al().tr.trim()) throw new Error('Yer adını Türkçe yazın.');
    const veri: MekanVerisi = {
      bolge: bolgeSec.value, tur: turSec.value, ad: temizL10n(ad.al()), arapcaAd: arapcaAd.value.trim(),
      altBaslik: temizL10n(altBaslik.al()), sehir: temizL10n(sehir.al()), konum: { lat: enlem, lng: boylam },
      genel: temizL10n(genel.al()), tarihce: temizL10n(tarihce.al()), sesliRehber: sesli.checked,
      ...(bosMu(fazilet.al()) ? {} : { fazilet: temizL10n(fazilet.al()) }),
      ...(bosMu(ziyaretNotu.al()) ? {} : { ziyaretNotu: temizL10n(ziyaretNotu.al()) }),
      ...(bosMu(uygunSaat.al()) ? {} : { uygunSaat: temizL10n(uygunSaat.al()) }),
      ...(bosMu(ziyaretSuresi.al()) ? {} : { ziyaretSuresi: temizL10n(ziyaretSuresi.al()) }),
      ...(bosMu(uzaklik.al()) ? {} : { uzaklik: temizL10n(uzaklik.al()) }),
      olaylar: olaylar.al(), adab: adab.al(), alintilar: alintilar.al(), kaynaklar: kaynaklar.al(),
    };
    const siraNo = sira.value ? Math.max(1, Math.round(Number(sira.value))) : null;
    await b.veri.rehber.kaydet(id, { veri, durum: p?.durum ?? 'aktif', yeni, sira: siraNo, gorselKaldir: gorselKaldir.checked, gorselYazar: yazar.value.trim() });
    await b.veri.rehber.notKaydet(id, icNot.value).catch(() => {});
    bildir(`Kaydedildi. En geç ${YAYIN_ARALIK_DK} dakikada sitede.${yeni && !p ? ' Şimdi görsel ekleyebilirsiniz.' : ''}`);
    if (yeni && !p) {
      // Yeni yer: kayıttan sonra görsel eklenebilsin diye pencere kayıtla yeniden açılır.
      setTimeout(() => duzenle(b, null, { id, veri, durum: 'aktif', yeni: true, sira: siraNo, gorselId: '', gorselKaldir: false, gorselYazar: '', guncellendi: null, guncelleyen: '' }, hepsi), 50);
    }
  };
  const dugmeler: { metin: string; tur?: 'ana' | 'ikincil' | 'tehlike'; tik?: () => unknown }[] = [{ metin: 'Vazgeç' }];
  if (p && !yeni) dugmeler.push({ metin: 'Uygulamadaki haline döndür', tur: 'tehlike', tik: async () => {
    if (!(await onayla('Paneldeki tüm değişiklikler (metin, görsel, konum, sıra, gizleme, not) silinir; yer uygulamadaki haline döner.', 'Geri döndür', true))) return false;
    await b.veri.rehber.sil(p);
    bildir('Yer uygulamadaki haline döndürüldü.');
  } });
  if (p && yeni) dugmeler.push({ metin: 'Yeri sil', tur: 'tehlike', tik: async () => {
    if (!(await onayla(`"${p.veri?.ad.tr ?? p.id}" ve görseli kalıcı olarak silinecek.`, 'Sil', true))) return false;
    await b.veri.rehber.sil(p);
    bildir('Yer silindi.');
  } });
  dugmeler.push({ metin: yeni && !p ? 'Kaydet ve devam et' : 'Kaydet', tur: 'ana', tik: kaydet });
  pencere(yeni ? (p ? `${p.veri?.ad.tr ?? p.id} · düzenle` : 'Yeni yer ekle') : `${temel!.ad.tr} · düzenle`, form, dugmeler, true);

  // Harita (pencere DOM'a girdikten sonra).
  requestAnimationFrame(() => {
    try {
      const nokta: [number, number] = lat.value && lng.value ? [Number(lat.value), Number(lng.value)] : KAABE;
      const m = L.map(harita, { attributionControl: true }).setView(nokta, lat.value ? 15 : 12);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
      const isaret = L.circleMarker(nokta, { radius: 9, color: '#163832', fillColor: '#235347', fillOpacity: 0.9 }).addTo(m);
      if (!lat.value) isaret.setStyle({ opacity: 0, fillOpacity: 0 });
      m.on('click', (e: { latlng: { lat: number; lng: number } }) => {
        lat.value = e.latlng.lat.toFixed(6);
        lng.value = e.latlng.lng.toFixed(6);
        isaret.setLatLng(e.latlng).setStyle({ opacity: 1, fillOpacity: 0.9 });
        bagGuncelle();
      });
      const elle = () => {
        const a = Number(lat.value), o = Number(lng.value);
        if (lat.value && lng.value && Math.abs(a) <= 90 && Math.abs(o) <= 180) {
          isaret.setLatLng([a, o]).setStyle({ opacity: 1, fillOpacity: 0.9 });
          m.setView([a, o]);
        }
        bagGuncelle();
      };
      lat.onchange = elle;
      lng.onchange = elle;
      setTimeout(() => m.invalidateSize(), 200);
    } catch {
      doldur(harita, el('p', { class: 'yn-alt-metin' }, 'Harita yüklenemedi; koordinatları elle yazın.'));
    }
  });
}

/** Yeni yer adını alır; araştırmayı GitHub Actions'taki program yapar (tool/rehber_ai/isle.mjs). */
function aiPenceresi(b: Baglam) {
  const ad = el('input', { type: 'text', maxlength: '120', placeholder: 'Örn. Cebel-i Sevr, Mescid-i Cin, Mîkat Zülhuleyfe' });
  const ipucu = el('textarea', { rows: '3', maxlength: '500', placeholder: 'İsteğe bağlı: şehir, başka adı, hangi bilgilere ağırlık verilsin…' });
  const form = el('div', { class: 'yn-form' },
    el('p', {}, 'Yapay zekâ yeri web\'de araştırır (TDV İslâm Ansiklopedisi, Diyanet ve benzeri güvenilir kaynaklar): konum, tarihçe, siyer olayları, fazilet, ziyaret adabı, pratik bilgiler ve kaynaklar. Wikimedia Commons\'ta özgür lisanslı fotoğraf varsa görsel de eklenir.'),
    el('p', { class: 'yn-ipucu' }, 'Sonuç sitede hemen görünmez: gizli taslak olarak eklenir, personel notunda kontrol edilecek noktalar yazar. Metinleri ve rivayetlerin kaynaklarını kontrol edip "Göster" ile yayınlayın.'),
    alan('Yerin adı', ad), alan('Not', ipucu));
  pencere('Yapay zekâ ile yer ekle', form, [{ metin: 'Vazgeç' }, { metin: 'Araştır ve ekle', tur: 'ana', tik: async () => {
    if (ad.value.trim().length < 2) {
      bildir('Yerin adını yazın.');
      ad.focus();
      return false;
    }
    await b.veri.rehber.aiIste(ad.value, ipucu.value);
    bildir('İstek alındı. Taslak hazır olunca bu sayfadaki "Yapay zekâ istekleri" listesinde görünür.');
  } }]);
  requestAnimationFrame(() => ad.focus());
}
