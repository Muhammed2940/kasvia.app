// Konum ve SOS: tüm acentelerin açık SOS uyarıları ve hacı/rehberlerin uygulamadan gelen son konumu.
// Acente panelindeki Konumlar ekranının (acente/konumlar.ts) merkez sürümü; acente süzgeciyle tek acenteye iner.
// Yalnız süper admin ve yönetici (baglam.ts YETKI.saha). Kendi hesabıyla katılıp konum izni vermeyen kişi gösterilmez.
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { bildir, doldur, dugme, el, hataGoster, ikon, onayla, onceYaz } from '../panel-ortak/ui';
import type { Baglam } from './baglam';
import type { SahaKonum, SahaSos } from './saha-verisi';
import type { Acente, Kisi } from './uygulama-verisi';

const KAABE: [number, number] = [21.4225, 39.8262];
const TAZE_MS = 15 * 60 * 1000;
const SOS_RENK = '#8C1F2D';

type Durumu = 'taze' | 'eski' | 'yok';
const durumu = (k?: SahaKonum): Durumu => (!k ? 'yok' : Date.now() - k.zaman.getTime() <= TAZE_MS ? 'taze' : 'eski');
const RENK: Record<Durumu, string> = { taze: '#235347', eski: '#9AA9A0', yok: '#9AA9A0' };
const ROL_YAZI: Record<string, string> = { misafir: 'Hacı', rehber: 'Rehber', acente_admin: 'Acente yetkilisi' };
const SAHA_ROLLERI = Object.keys(ROL_YAZI);
const normal = (s: string) => s.toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ]/g, '');
const telBag = (t: string) => `tel:${t.replace(/[^\d+]/g, '')}`;
const haritaBag = (lat: number, lng: number) => `https://www.google.com/maps?q=${lat},${lng}`;

export function saha(kok: HTMLElement, b: Baglam) {
  const sosKutu = el('div');
  const uyari = el('div');
  const arama = el('input', { type: 'search', placeholder: 'Ad, ID ya da telefon ara', 'aria-label': 'Kişi ara' });
  const acenteSec = el('select', { 'aria-label': 'Acenteye göre süz' }, el('option', { value: '' }, 'Tüm acenteler'));
  const tur = el('select', { 'aria-label': 'Kişi türü' },
    el('option', { value: '' }, 'Hacı ve rehberler'), el('option', { value: 'misafir' }, 'Yalnız hacılar'),
    el('option', { value: 'rehber' }, 'Yalnız rehberler'), el('option', { value: 'acente_admin' }, 'Acente yetkilileri'));
  const ozet = el('div', { class: 'yn-konum-ozet' });
  const liste = el('div', { class: 'yn-konum-liste' });
  const haritaKutu = el('div', { class: 'yn-konum-harita', role: 'region', 'aria-label': 'Konum haritası' });
  doldur(kok,
    el('header', { class: 'yn-bolum-bas' }, el('div', {}, el('h2', {}, 'Konum ve SOS'),
      el('p', {}, 'Tüm acentelerin açık SOS uyarıları ve hacı/rehberlerin uygulamadan gelen son konumu. Yeşil: son 15 dakika; gri: daha eski; kırmızı: SOS.'))),
    sosKutu,
    uyari,
    el('div', { class: 'yn-suzgec-satir' }, arama, acenteSec, tur),
    ozet,
    el('div', { class: 'yn-konum-izgara' }, liste, haritaKutu));

  const harita = L.map(haritaKutu, { center: KAABE, zoom: 15, zoomControl: true, attributionControl: true });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
    referrerPolicy: 'origin',
  } as L.TileLayerOptions).addTo(harita);
  harita.attributionControl.setPrefix(false);
  const katman = L.layerGroup().addTo(harita);
  const sosKatman = L.layerGroup().addTo(harita);
  const isaretler = new Map<string, L.CircleMarker>();
  const sosIsaretleri = new Map<string, L.CircleMarker>();
  let sigdir = true;
  let secili = '';

  let acenteler: Acente[] = [];
  let kisiler: Kisi[] = [];
  let kisilerHazir = false;
  let konumlar = new Map<string, SahaKonum>();
  const hatalar = new Map<string, string>();
  const acenteAd = (id: string) => acenteler.find((a) => a.id === id)?.name || (id ? 'Bilinmeyen acente' : 'Acentesiz');
  const anahtar = (k: Kisi) => `${k.agencyId}/${k.id}`;

  // ---------------------------------------------------------------- SOS
  const sosuGoster = (s: SahaSos) => {
    if (s.lat === null || s.lng === null) return;
    harita.flyTo([s.lat, s.lng], Math.max(harita.getZoom(), 17), { duration: 0.6 });
    sosIsaretleri.get(s.id)?.openPopup();
    haritaKutu.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const sosPopup = (s: SahaSos) => el('div', { class: 'yn-konum-popup' },
    el('strong', {}, `SOS · ${s.ad || 'Hacı'}`),
    el('span', {}, [acenteAd(s.acenteId), onceYaz(s.zaman)].join(' · ')),
    s.konumZaman || s.dogruluk ? el('span', {}, [s.konumZaman ? `konum ${onceYaz(s.konumZaman)}` : '', s.dogruluk ? `±${Math.round(s.dogruluk)} m` : ''].filter(Boolean).join(' · ')) : null,
    el('span', { class: 'yn-konum-popup-dugmeler' },
      s.telefon ? el('a', { href: telBag(s.telefon) }, 'Ara') : null,
      s.lat !== null && s.lng !== null ? el('a', { href: haritaBag(s.lat, s.lng), target: '_blank', rel: 'noopener noreferrer' }, 'Google Haritalar') : null));

  const sosCiz = () => {
    sosKatman.clearLayers();
    sosIsaretleri.clear();
    for (const s of b.sos) {
      if (s.lat === null || s.lng === null) continue;
      const m = L.circleMarker([s.lat, s.lng], { radius: 13, color: '#fff', weight: 3, fillColor: SOS_RENK, fillOpacity: 0.95 })
        .bindPopup(() => sosPopup(s)).bindTooltip(`SOS · ${s.ad || 'Hacı'}`, { direction: 'top', offset: [0, -8], permanent: false });
      m.addTo(sosKatman);
      sosIsaretleri.set(s.id, m);
    }
    if (b.sosHata) {
      doldur(sosKutu, el('div', { class: 'yn-bilgi yn-uyari-kutu' }, ikon('uyari', 18), el('span', {}, b.sosHata)));
      return;
    }
    if (!b.sosHazir) return doldur(sosKutu);
    if (!b.sos.length) {
      doldur(sosKutu, el('div', { class: 'yn-bilgi' }, ikon('onay', 18), el('span', {}, 'Açık SOS uyarısı yok.')));
      return;
    }
    doldur(sosKutu, el('section', { class: 'yn-sos', role: 'alert' },
      el('h3', {}, ikon('uyari', 20), `${b.sos.length} açık SOS uyarısı`),
      el('ul', {}, b.sos.map((s) => el('li', {},
        el('div', {}, el('strong', {}, s.ad || 'Hacı'), el('div', { class: 'yn-ipucu' },
          [acenteAd(s.acenteId), onceYaz(s.zaman), s.seferAd, s.otelAd, s.gordu ? `gördü: ${s.gordu}` : 'henüz kimse görmedi'].filter(Boolean).join(' · '))),
        el('div', { class: 'yn-uygulama-islemler' },
          s.telefon ? el('a', { class: 'yn-dugme yn-ana', href: telBag(s.telefon) }, ikon('telefon', 16), 'Ara') : null,
          s.lat !== null && s.lng !== null ? dugme('Haritada göster', () => sosuGoster(s), 'ikincil') : null,
          s.lat !== null && s.lng !== null ? el('a', { class: 'yn-dugme yn-ikincil', href: haritaBag(s.lat, s.lng), target: '_blank', rel: 'noopener noreferrer' }, ikon('disari', 16), 'Google Haritalar') : null,
          !s.gordu ? dugme('Gördüm', () => b.veri.saha.sosGordum(s.id).catch(hataGoster)) : null,
          dugme('Çözüldü', async () => {
            if (await onayla(`${s.ad || 'Hacı'} (${acenteAd(s.acenteId)}) için SOS uyarısı kapatılacak.`, 'Çözüldü')) {
              await b.veri.saha.sosCozuldu(s.id).then(() => bildir('SOS kapatıldı.'), hataGoster);
            }
          }, 'sade')))))));
  };

  // ---------------------------------------------------------------- konumlar
  const popup = (k: Kisi, kn: SahaKonum) => el('div', { class: 'yn-konum-popup' },
    el('strong', {}, k.ad || 'Adsız'),
    el('span', {}, `${ROL_YAZI[k.rol] ?? k.rol} · ${acenteAd(k.agencyId)}`),
    el('span', {}, `${onceYaz(kn.zaman)}${kn.dogruluk ? ` · ±${Math.round(kn.dogruluk)} m` : ''}`),
    el('span', { class: 'yn-konum-popup-dugmeler' },
      k.telefon ? el('a', { href: telBag(k.telefon) }, 'Ara') : null,
      el('a', { href: haritaBag(kn.lat, kn.lng), target: '_blank', rel: 'noopener noreferrer' }, 'Google Haritalar')));

  const sec = (k: Kisi) => {
    const kn = konumlar.get(anahtar(k));
    if (!kn) return;
    secili = anahtar(k);
    harita.flyTo([kn.lat, kn.lng], Math.max(harita.getZoom(), 17), { duration: 0.6 });
    isaretler.get(secili)?.openPopup();
    ciz();
  };

  const ciz = () => {
    if (!kisilerHazir) {
      doldur(liste, el('p', { class: 'yn-ipucu' }, 'Kişiler yükleniyor…'));
      return;
    }
    const q = normal(arama.value.trim());
    const gorunen = kisiler
      .filter((k) => k.agencyId && SAHA_ROLLERI.includes(k.rol) && k.konumIzni && !k.devreDisi)
      .filter((k) => (tur.value ? k.rol === tur.value : k.rol !== 'acente_admin'))
      .filter((k) => !acenteSec.value || k.agencyId === acenteSec.value)
      .filter((k) => !q || normal(`${k.ad} ${k.loginId} ${k.telefon} ${acenteAd(k.agencyId)}`).includes(q));
    const say = { taze: 0, eski: 0, yok: 0 };
    for (const k of gorunen) say[durumu(konumlar.get(anahtar(k)))]++;
    doldur(ozet,
      b.sos.length ? el('span', { class: 'yn-konum-etiket yn-k-sos' }, `${b.sos.length} SOS`) : null,
      el('span', { class: 'yn-konum-etiket yn-k-taze' }, `${say.taze} canlı`),
      el('span', { class: 'yn-konum-etiket' }, `${say.eski} eski konum`),
      el('span', { class: 'yn-konum-etiket' }, `${say.yok} konum yok`));

    katman.clearLayers();
    isaretler.clear();
    const sinir: [number, number][] = [];
    for (const k of gorunen) {
      const kn = konumlar.get(anahtar(k));
      if (!kn) continue;
      const du = durumu(kn);
      const m = L.circleMarker([kn.lat, kn.lng], {
        radius: k.rol === 'misafir' ? 7 : 10, color: '#fff', weight: 2,
        fillColor: k.rol === 'misafir' ? RENK[du] : '#B8862B', fillOpacity: du === 'taze' ? 0.95 : 0.6,
      }).bindPopup(() => popup(k, kn)).bindTooltip(k.ad || 'Adsız', { direction: 'top', offset: [0, -6] });
      m.on('click', () => { secili = anahtar(k); });
      m.addTo(katman);
      isaretler.set(anahtar(k), m);
      sinir.push([kn.lat, kn.lng]);
    }
    for (const s of b.sos) if (s.lat !== null && s.lng !== null && (!acenteSec.value || s.acenteId === acenteSec.value)) sinir.push([s.lat, s.lng]);
    if (sigdir && sinir.length) {
      sigdir = false;
      harita.fitBounds(sinir, { padding: [40, 40], maxZoom: 17 });
    }

    const sira: Record<Durumu, number> = { taze: 0, eski: 1, yok: 2 };
    const sirali = [...gorunen].sort((a, c) => sira[durumu(konumlar.get(anahtar(a)))] - sira[durumu(konumlar.get(anahtar(c)))] || a.ad.localeCompare(c.ad, 'tr'));
    const gosterilen = sirali.slice(0, 500);
    doldur(liste, gosterilen.length ? [
      ...gosterilen.map((k) => {
        const kn = konumlar.get(anahtar(k));
        const du = durumu(kn);
        return el('button', {
          type: 'button', class: `yn-konum-satir${secili === anahtar(k) ? ' secili' : ''}`, disabled: !kn, onclick: () => sec(k),
        },
        el('span', { class: `yn-konum-nokta yn-k-${du}${k.rol !== 'misafir' ? ' rehber' : ''}` }),
        el('span', { class: 'yn-konum-ad' }, el('strong', {}, k.ad || 'Adsız'),
          el('small', {}, [ROL_YAZI[k.rol] ?? k.rol, acenteSec.value ? '' : acenteAd(k.agencyId)].filter(Boolean).join(' · '))),
        el('span', { class: 'yn-konum-zaman' }, kn ? onceYaz(kn.zaman) : 'konum yok'));
      }),
      sirali.length > gosterilen.length ? el('p', { class: 'yn-ipucu' }, `İlk ${gosterilen.length} kişi gösteriliyor; aramayla ya da acente seçerek daraltın.`) : null,
    ] : el('p', { class: 'yn-ipucu' }, 'Süzgece uyan kişi yok.'));
  };

  const yazUyari = () => {
    const l = [...hatalar.entries()];
    doldur(uyari, l.length ? el('div', { class: 'yn-bilgi yn-uyari-kutu' }, ikon('uyari', 18),
      el('span', {}, l.length === 1 && l[0][0] === 'kisiler' ? l[0][1]
        : `Okunamayan: ${l.map(([a]) => (a === 'kisiler' ? 'kişiler' : acenteAd(a))).join(', ')}. ${l[0][1]}`)) : null);
  };

  // ---------------------------------------------------------------- dinleyiciler
  let kisiKapat: (() => void) | undefined;
  let konumKapat: (() => void) | undefined;
  let dinlenenAcenteler = '';
  const kisileriDinle = () => {
    kisiKapat?.();
    kisilerHazir = false;
    kisiKapat = b.veri.uygulama.kisileriDinle((l) => {
      kisiler = l;
      kisilerHazir = true;
      hatalar.delete('kisiler');
      yazUyari();
      ciz();
    }, (e) => {
      hatalar.set('kisiler', /permission|insufficient/i.test(e.message) ? 'Kişileri okuma yetkiniz yok.' : `Kişiler okunamadı: ${e.message}`);
      yazUyari();
    }, acenteSec.value || undefined);
  };
  const konumlariDinle = () => {
    const idler = acenteSec.value ? [acenteSec.value] : acenteler.map((a) => a.id);
    const imza = idler.join(',');
    if (imza === dinlenenAcenteler && konumKapat) return;
    dinlenenAcenteler = imza;
    konumKapat?.();
    for (const a of [...hatalar.keys()]) if (a !== 'kisiler') hatalar.delete(a);
    konumKapat = b.veri.saha.konumlariDinle(idler, (m) => {
      konumlar = m;
      ciz();
    }, (a) => {
      hatalar.set(a, 'Konumlar okunamadı (izin ya da bağlantı). Sayfayı yenileyin.');
      yazUyari();
    });
  };

  const acenteKapat = b.veri.uygulama.acenteleriDinle((l) => {
    acenteler = l;
    const once = acenteSec.value;
    doldur(acenteSec, el('option', { value: '' }, 'Tüm acenteler'),
      l.map((a) => el('option', { value: a.id }, `${a.name || 'Adsız acente'}${a.demo ? ' (deneme)' : ''}${a.is_active ? '' : ' · pasif'}`)));
    acenteSec.value = l.some((a) => a.id === once) ? once : '';
    konumlariDinle();
    sosCiz();
    ciz();
  }, (e) => {
    hatalar.set('kisiler', `Acenteler okunamadı: ${e.message}`);
    yazUyari();
  });
  kisileriDinle();

  const bagKapat = b.dinle(() => {
    sosCiz();
    ciz();
  });
  sosCiz();

  // "x dk önce" yazıları ve canlı/eski ayrımı dakikada bir tazelenir.
  const saat = setInterval(() => {
    sosCiz();
    ciz();
  }, 60000);
  arama.oninput = ciz;
  tur.onchange = ciz;
  acenteSec.onchange = () => {
    sigdir = true;
    secili = '';
    kisileriDinle();
    konumlariDinle();
    ciz();
  };
  requestAnimationFrame(() => harita.invalidateSize());

  return () => {
    acenteKapat();
    kisiKapat?.();
    konumKapat?.();
    bagKapat();
    clearInterval(saat);
    harita.remove();
  };
}
