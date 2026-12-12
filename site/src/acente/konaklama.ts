// Oteller ve oda dağılımı: şehir sekmesi → otel kartları → odalar (dolu/kapasite, kalanlar), odaya hacı yerleştir/çıkar.
// Otel ve oda ekle/düzenle/sil de burada. Kayıtlar uygulamadaki hotels/rooms ile aynı.
import { alan, bildir, doldur, dugme, el, hataGoster, ikon, iskelet, onayla, pencere, rozet, sayiYaz } from '../panel-ortak/ui';
import { excelYukle } from './excel';
import { bolumBas, normal, odaDolulugu, okunamadi, sehirOn, yukleniyorMu, type Baglam } from './ortak';
import { ODA_CINSIYETLERI, SEHIRLER, hacilar, type Durum, type Kisi, type Oda, type Otel, type Sehir } from './tipler';

function otelFormu(b: Baglam, sehir: Sehir, o?: Otel) {
  const d = b.depo.durum!;
  const ad = el('input', { required: true, maxlength: '120', value: o?.ad ?? '' });
  const sehirSec = el('select', {}, SEHIRLER.map((s) => el('option', { value: s }, s)));
  sehirSec.value = o?.sehir ?? sehir;
  const sefer = el('select', {});
  const seferCiz = () => {
    const secili = sefer.value || o?.seferId || '';
    sefer.replaceChildren(el('option', { value: '' }, 'Sefere bağlı değil'), ...d.seferler.filter((s) => s.yer === sehirSec.value).map((s) => el('option', { value: s.id }, s.ad)));
    sefer.value = secili;
  };
  sehirSec.onchange = seferCiz;
  seferCiz();
  const adres = el('input', { maxlength: '300', value: o?.adres ?? '' });
  const tel = el('input', { type: 'tel', maxlength: '40', value: o?.telefon ?? '' });
  const kapasite = el('input', { type: 'number', min: '0', max: '5000', value: String(o?.kapasite ?? 0) });
  const konum = el('input', { maxlength: '60', placeholder: '21.4225, 39.8262', value: o?.lat != null && o?.lng != null ? `${o.lat}, ${o.lng}` : '' });
  const form = el('form', { class: 'yn-acente-form' }, el('div', { class: 'yn-form-izgara' },
    el('div', { class: 'yn-izgara-tam' }, alan('Otel adı', ad)), alan('Şehir', sehirSec), alan('Sefer', sefer),
    el('div', { class: 'yn-izgara-tam' }, alan('Adres', adres)), alan('Telefon', tel), alan('Kapasite (kişi)', kapasite),
    el('div', { class: 'yn-izgara-tam' }, alan('Konum (enlem, boylam)', konum, 'İsteğe bağlı; Google Haritalar’da otele sağ tıklayıp koordinatı kopyalayın. Uygulamada "otele dön" için kullanılır.'))));
  form.onsubmit = (e) => e.preventDefault();
  pencere(o ? `${o.ad} · düzenle` : 'Otel ekle', form, [{ metin: 'Vazgeç' }, {
    metin: 'Kaydet', tur: 'ana', tik: async () => {
      const k = konum.value.trim() ? konum.value.split(/[,\s]+/).map(Number) : [];
      konum.setCustomValidity(!k.length || (k.length === 2 && k.every(Number.isFinite) && Math.abs(k[0]) <= 90 && Math.abs(k[1]) <= 180) ? '' : 'Enlem ve boylamı virgülle yazın.');
      if (!form.reportValidity()) return false;
      await b.veri.otelKaydet({
        ad: ad.value.trim(), sehir: sehirSec.value as Sehir, seferId: sefer.value, adres: adres.value.trim(), telefon: tel.value.trim(),
        kapasite: Math.max(0, Math.round(kapasite.valueAsNumber || 0)), lat: k.length ? k[0] : null, lng: k.length ? k[1] : null,
      }, o?.id);
      bildir('Otel kaydedildi.');
    },
  }]);
}

export function odaFormu(b: Baglam, otel: Otel, oda?: Oda) {
  const no = el('input', { required: true, maxlength: '20', value: oda?.no ?? '', placeholder: '101' });
  const kapasite = el('input', { type: 'number', min: '1', max: '20', required: true, value: String(oda?.kapasite || 4) });
  const cins = el('select', {}, el('option', { value: '' }, 'Belirtilmedi'), ODA_CINSIYETLERI.map((c) => el('option', { value: c }, c)));
  cins.value = oda?.cinsiyet ?? '';
  const not = el('input', { maxlength: '200', value: oda?.not ?? '' });
  const coklu = el('input', { maxlength: '200', placeholder: '101-110, 201, 202' });
  const form = el('form', { class: 'yn-acente-form' }, el('div', { class: 'yn-form-izgara' },
    alan('Oda numarası', no), alan('Kapasite (kişi)', kapasite), alan('Cinsiyet', cins), alan('Not', not),
    oda ? null : el('div', { class: 'yn-izgara-tam' }, alan('Ya da birden çok oda', coklu, 'Aralık (101-110) ya da virgülle liste; aynı kapasite ve cinsiyetle hepsi eklenir. Doluysa "Oda numarası" yok sayılır.'))));
  form.onsubmit = (e) => e.preventDefault();
  pencere(oda ? `Oda ${oda.no} · düzenle` : `${otel.ad} · oda ekle`, form, [{ metin: 'Vazgeç' }, {
    metin: 'Kaydet', tur: 'ana', tik: async () => {
      const liste = coklu.value.trim() ? odaListesi(coklu.value) : [no.value.trim()];
      no.required = !coklu.value.trim();
      if (!form.reportValidity() || !liste.length) return false;
      if (liste.length > 300) throw new Error('Tek seferde en çok 300 oda eklenebilir.');
      const mevcut = new Set(b.depo.durum!.odalar.filter((x) => x.otelId === otel.id && x.id !== oda?.id).map((x) => normal(x.no)));
      const yeni = liste.filter((n) => !mevcut.has(normal(n)));
      if (!yeni.length) throw new Error('Bu oda numaraları otelde zaten var.');
      for (const n of yeni) {
        await b.veri.odaKaydet({ otelId: otel.id, no: n, kapasite: Math.round(kapasite.valueAsNumber), cinsiyet: cins.value, not: not.value.trim() }, oda?.id);
      }
      bildir(yeni.length > 1 ? `${yeni.length} oda eklendi.` : 'Oda kaydedildi.');
    },
  }]);
}

function odaListesi(s: string) {
  const out: string[] = [];
  for (const p of s.split(/[,;\s]+/).filter(Boolean)) {
    const m = /^(\d+)-(\d+)$/.exec(p);
    if (m) {
      const [a, z] = [Number(m[1]), Number(m[2])];
      if (z >= a && z - a < 300) for (let i = a; i <= z; i++) out.push(String(i));
    } else out.push(p.slice(0, 20));
  }
  return [...new Set(out)];
}

/** Odaya hacı ekle: o şehirde odası olmayan (ya da başka odadaki) hacılardan seç. */
function odayaEkle(b: Baglam, otel: Otel, oda: Oda) {
  const d = b.depo.durum!;
  const on = sehirOn(otel.sehir);
  const arama = el('input', { type: 'search', placeholder: 'Ad ara' });
  const tumu = el('input', { type: 'checkbox' });
  const liste = el('div', { class: 'yn-secim-liste' });
  const secili = new Set<string>();
  const ciz = () => {
    const q = normal(arama.value);
    const aday = hacilar(d).filter((k) => k[on].oda !== oda.id && (!q || normal(k.ad).includes(q)))
      .filter((k) => tumu.checked || !k[on].oda)
      .sort((a, b2) => Number(!!a[on].oda) - Number(!!b2[on].oda) || a.ad.localeCompare(b2.ad, 'tr'));
    doldur(liste, aday.length ? aday.slice(0, 200).map((k) => {
      const c = el('input', { type: 'checkbox', checked: secili.has(k.id) });
      c.onchange = () => (c.checked ? secili.add(k.id) : secili.delete(k.id));
      const uyari = oda.cinsiyet && oda.cinsiyet !== 'Karma' && k.cinsiyet && k.cinsiyet !== oda.cinsiyet;
      return el('label', { class: 'yn-secim' }, c, el('span', {}, k.ad), k.cinsiyet ? el('small', {}, k.cinsiyet) : null,
        k[on].oda ? rozet(`Şu an: ${d.odalar.find((x) => x.id === k[on].oda)?.no ?? '?'}`, 'yn-r-yeni') : null, uyari ? rozet('Cinsiyet farklı', 'yn-r-kotu') : null);
    }) : el('p', { class: 'yn-alt-metin' }, 'Uygun hacı yok.'));
  };
  arama.oninput = ciz;
  tumu.onchange = ciz;
  ciz();
  const dolu = odaDolulugu(d, oda.id);
  pencere(`Oda ${oda.no} · hacı yerleştir`, el('div', {},
    el('p', { class: 'yn-ipucu' }, `${otel.ad} · ${dolu}/${oda.kapasite} dolu${oda.cinsiyet ? ` · ${oda.cinsiyet}` : ''}`),
    el('div', { class: 'yn-suzgec-satir' }, arama, el('label', { class: 'yn-onay' }, tumu, ' Başka odada olanları da göster')), liste), [{ metin: 'Vazgeç' }, {
    metin: 'Yerleştir', tur: 'ana', tik: async () => {
      if (!secili.size) return false;
      if (dolu + secili.size > oda.kapasite && !(await onayla(`Oda kapasitesi ${oda.kapasite}; ${dolu + secili.size} kişi olacak. Yine de yerleştirilsin mi?`, 'Yerleştir'))) return false;
      for (const id of secili) {
        const k = d.kisiler.find((x) => x.id === id)!;
        await b.veri.odayaYerlestir(id, otel.sehir, { sefer: k[on].sefer || otel.seferId, otel: otel.id, oda: oda.id });
      }
      bildir(`${secili.size} hacı odaya yerleştirildi.`);
    },
  }], true);
}

async function odadanCikar(b: Baglam, k: Kisi, otel: Otel) {
  const on = sehirOn(otel.sehir);
  try {
    await b.veri.odayaYerlestir(k.id, otel.sehir, { ...k[on], oda: '' });
    bildir(`${k.ad} odadan çıkarıldı.`);
  } catch (e) {
    hataGoster(e);
  }
}

function otelKarti(b: Baglam, d: Durum, o: Otel) {
  const on = sehirOn(o.sehir);
  const odalar = d.odalar.filter((x) => x.otelId === o.id);
  const kalanlar = hacilar(d).filter((k) => k[on].otel === o.id);
  const odasiz = kalanlar.filter((k) => !k[on].oda);
  const kap = odalar.reduce((t, x) => t + x.kapasite, 0);
  const sefer = d.seferler.find((s) => s.id === o.seferId);
  return el('section', { class: 'yn-otel-kart' },
    el('header', { class: 'yn-otel-bas' },
      el('div', {}, el('h3', {}, o.ad), el('p', { class: 'yn-alt-metin' }, [sefer?.ad, o.adres].filter(Boolean).join(' · ') || o.sehir)),
      el('div', { class: 'yn-otel-sayi' }, el('strong', {}, `${sayiYaz(kalanlar.length)}`), el('span', {}, kap ? ` / ${sayiYaz(kap)} yatak` : ' kişi')),
      el('div', { class: 'yn-uygulama-islemler' },
        dugme('Oda ekle', () => odaFormu(b, o), 'sade', 'arti'),
        dugme('Düzenle', () => otelFormu(b, o.sehir, o), 'sade'),
        dugme('Sil', async () => {
          if (!(await onayla(`${o.ad} ve ${odalar.length} odası silinecek.`, 'Oteli sil', true))) return;
          await b.veri.otelSil(o.id).then(() => bildir('Otel silindi.'), hataGoster);
        }, 'tehlike'))),
    odasiz.length ? el('div', { class: 'yn-bilgi yn-uyari-kutu' }, ikon('uyari', 18),
      el('span', {}, `${odasiz.length} hacı bu otelde ama odası belli değil: ${odasiz.slice(0, 6).map((k) => k.ad).join(', ')}${odasiz.length > 6 ? '…' : ''}`)) : null,
    odalar.length ? el('div', { class: 'yn-oda-izgara' }, odalar.map((oda) => {
      const icindekiler = kalanlar.filter((k) => k[on].oda === oda.id);
      const dolu = odaDolulugu(d, oda.id);
      const durum = dolu > oda.kapasite ? 'tasti' : dolu === oda.kapasite ? 'dolu' : dolu ? 'kismi' : 'bos';
      return el('div', { class: `yn-oda yn-oda-${durum}` },
        el('div', { class: 'yn-oda-bas' },
          el('button', { type: 'button', class: 'yn-oda-no', title: 'Odayı düzenle', onclick: () => odaFormu(b, o, oda) }, `Oda ${oda.no}`),
          el('span', { class: 'yn-oda-doluluk' }, `${dolu}/${oda.kapasite}`), oda.cinsiyet ? el('small', {}, oda.cinsiyet) : null),
        el('ul', {}, icindekiler.map((k) => el('li', {},
          el('span', {}, k.ad), oda.cinsiyet && oda.cinsiyet !== 'Karma' && k.cinsiyet && k.cinsiyet !== oda.cinsiyet ? el('span', { class: 'yn-oda-uyari', title: 'Cinsiyet oda ile uyuşmuyor' }, '!') : null,
          el('button', { type: 'button', class: 'yn-oda-cikar', title: 'Odadan çıkar', 'aria-label': `${k.ad} odadan çıkar`, onclick: () => odadanCikar(b, k, o) }, '×')))),
        dolu < oda.kapasite ? el('button', { type: 'button', class: 'yn-oda-ekle', onclick: () => odayaEkle(b, o, oda) }, '+ Hacı yerleştir') : el('button', { type: 'button', class: 'yn-oda-ekle', onclick: () => odayaEkle(b, o, oda) }, 'Değiştir'),
        !dolu ? el('button', { type: 'button', class: 'yn-oda-sil', onclick: async () => {
          if (await onayla(`Oda ${oda.no} silinecek.`, 'Sil', true)) await b.veri.odaSil(oda.id).catch(hataGoster);
        } }, 'Odayı sil') : null);
    })) : el('p', { class: 'yn-alt-metin' }, 'Bu otele henüz oda eklenmedi. "Oda ekle" ile tek tek ya da 101-140 gibi aralıkla ekleyin.'),
  );
}

export function konaklama(kok: HTMLElement, b: Baglam) {
  let sehir: Sehir = 'Mekke';
  const sekmeler = el('div', { class: 'yn-sekmeler', role: 'tablist' });
  const ozet = el('div', { class: 'yn-kpi-satir yn-kucuk' });
  const govde = el('div', {}, iskelet(4));
  doldur(kok,
    bolumBas('Oteller ve odalar', 'Hangi hacı hangi otelde, hangi odada kalıyor; uygulamada hacının "Otelim" ekranına yansır.',
      dugme('Excel’den yükle', () => excelYukle(b), 'ikincil', 'dosya'),
      dugme('Otel ekle', () => otelFormu(b, sehir), 'ana', 'arti')),
    sekmeler, ozet, govde);
  let son: Durum | null = null;
  const ciz = () => {
    const d = son;
    if (yukleniyorMu(d)) return;
    const on = sehirOn(sehir);
    doldur(sekmeler, ...SEHIRLER.map((s) => el('button', {
      type: 'button', role: 'tab', class: `yn-sekme${s === sehir ? ' secili' : ''}`, 'aria-selected': String(s === sehir),
      onclick: () => ((sehir = s), ciz()),
    }, s, el('span', { class: 'yn-sayac' }, String(d!.oteller.filter((o) => o.sehir === s).length)))));
    const h = hacilar(d!);
    const yerlesik = h.filter((k) => k[on].oda).length;
    const otelde = h.filter((k) => k[on].otel).length;
    doldur(ozet,
      el('div', { class: 'yn-kpi' }, el('span', { class: 'yn-kpi-etiket' }, 'Odası belli'), el('strong', { class: 'yn-kpi-deger' }, `${sayiYaz(yerlesik)} / ${sayiYaz(h.length)}`)),
      el('div', { class: 'yn-kpi' }, el('span', { class: 'yn-kpi-etiket' }, 'Oteli belli, odası yok'), el('strong', { class: 'yn-kpi-deger' }, sayiYaz(otelde - yerlesik))),
      el('div', { class: 'yn-kpi' }, el('span', { class: 'yn-kpi-etiket' }, `${sehir} oteli yok`), el('strong', { class: 'yn-kpi-deger' }, sayiYaz(h.length - otelde))));
    const oteller = d!.oteller.filter((o) => o.sehir === sehir);
    doldur(govde, okunamadi(d!, 'oteller', 'odalar'), oteller.length
      ? el('div', { class: 'yn-otel-liste' }, oteller.map((o) => otelKarti(b, d!, o)))
      : el('div', { class: 'yn-bos' }, `${sehir} için otel yok. "Otel ekle" ile başlayın ya da Excel listenizi yükleyin (otel ve odalar kendiliğinden oluşur).`));
  };
  return b.depo.abone((d) => {
    son = d;
    ciz();
  });
}
