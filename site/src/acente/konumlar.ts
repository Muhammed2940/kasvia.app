// Konumlar: acentenin hacı ve rehberlerinin uygulamadan gelen son konumu (RTDB locations/{acente}/{uid}).
// Kendi hesabıyla katılıp konum izni vermeyen kişi gösterilmez (uygulamadaki kuralla aynı).
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { doldur, el, ikon, onceYaz } from '../panel-ortak/ui';
import { bolumBas, konaklamaYazi, normal, okunamadi, rehberAdiBul, seferAdi } from './ortak';
import type { Baglam } from './ortak';
import type { Durum, Kisi, Konum } from './tipler';

const KAABE: [number, number] = [21.4225, 39.8262];
const TAZE_MS = 15 * 60 * 1000;

type Durumu = 'taze' | 'eski' | 'yok';
const durumu = (k?: Konum): Durumu => (!k ? 'yok' : Date.now() - k.zaman.getTime() <= TAZE_MS ? 'taze' : 'eski');
const RENK: Record<Durumu, string> = { taze: '#235347', eski: '#9AA9A0', yok: '#9AA9A0' };

export function konumlar(kok: HTMLElement, b: Baglam) {
  const arama = el('input', { type: 'search', placeholder: 'Ad ya da ID ara', 'aria-label': 'Kişi ara' });
  const sefer = el('select', { 'aria-label': 'Sefere göre süz' });
  const tur = el('select', { 'aria-label': 'Kişi türü' },
    el('option', { value: '' }, 'Hacı ve rehberler'), el('option', { value: 'misafir' }, 'Yalnız hacılar'), el('option', { value: 'rehber' }, 'Yalnız rehberler'));
  const ozet = el('div', { class: 'yn-konum-ozet' });
  const liste = el('div', { class: 'yn-konum-liste' });
  const haritaKutu = el('div', { class: 'yn-konum-harita', role: 'region', 'aria-label': 'Konum haritası' });
  const uyari = el('div');
  doldur(kok,
    bolumBas('Konumlar', 'Hacı ve rehberlerin uygulamadan gelen son konumu. Yeşil: son 15 dakika; gri: daha eski.'),
    uyari,
    el('div', { class: 'yn-suzgec-satir' }, arama, sefer, tur),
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
  const isaretler = new Map<string, L.CircleMarker>();
  let ilkSigdir = true;
  let secili = '';

  let d: Durum | null = null;
  let konumlar = new Map<string, Konum>();
  let hata = '';

  const popup = (k: Kisi, kn: Konum) => {
    const kutu = el('div', { class: 'yn-konum-popup' },
      el('strong', {}, k.ad),
      el('span', {}, `${k.tur === 'rehber' ? 'Rehber' : 'Hacı'} · ${onceYaz(kn.zaman)}${kn.dogruluk ? ` · ±${Math.round(kn.dogruluk)} m` : ''}`),
      k.tur === 'misafir' && d ? el('span', {}, konaklamaYazi(d, k.mekke) || konaklamaYazi(d, k.medine) || 'Konaklama atanmadı') : null,
      el('span', { class: 'yn-konum-popup-dugmeler' },
        k.telefon ? el('a', { href: `tel:${k.telefon.replace(/[^\d+]/g, '')}` }, 'Ara') : null,
        el('a', { href: `https://www.google.com/maps?q=${kn.lat},${kn.lng}`, target: '_blank', rel: 'noopener noreferrer' }, 'Google Haritalar')));
    return kutu;
  };

  const sec = (k: Kisi) => {
    const kn = konumlar.get(k.id);
    if (!kn) return;
    secili = k.id;
    harita.flyTo([kn.lat, kn.lng], Math.max(harita.getZoom(), 17), { duration: 0.6 });
    isaretler.get(k.id)?.openPopup();
    ciz();
  };

  const ciz = () => {
    if (!d || !d.yuklendi) return;
    const q = normal(arama.value);
    const kisiler = d.kisiler.filter((k) => (k.tur === 'misafir' || k.tur === 'rehber') && k.konumIzni)
      .filter((k) => !tur.value || k.tur === tur.value)
      .filter((k) => !q || normal(`${k.ad} ${k.loginId} ${k.telefon}`).includes(q))
      .filter((k) => !sefer.value || k.mekke.sefer === sefer.value || k.medine.sefer === sefer.value
        || d!.atamalar.some((a) => a.rehberUid === k.id && a.seferId === sefer.value));
    const say = { taze: 0, eski: 0, yok: 0 };
    for (const k of kisiler) say[durumu(konumlar.get(k.id))]++;
    doldur(ozet,
      el('span', { class: 'yn-konum-etiket yn-k-taze' }, `${say.taze} canlı`),
      el('span', { class: 'yn-konum-etiket' }, `${say.eski} eski konum`),
      el('span', { class: 'yn-konum-etiket' }, `${say.yok} konum yok`));

    // Harita
    katman.clearLayers();
    isaretler.clear();
    const sinir: [number, number][] = [];
    for (const k of kisiler) {
      const kn = konumlar.get(k.id);
      if (!kn) continue;
      const du = durumu(kn);
      const m = L.circleMarker([kn.lat, kn.lng], {
        radius: k.tur === 'rehber' ? 10 : 7, color: '#fff', weight: 2,
        fillColor: k.tur === 'rehber' ? '#B8862B' : RENK[du], fillOpacity: du === 'taze' ? 0.95 : 0.6,
      }).bindPopup(() => popup(k, kn)).bindTooltip(k.ad, { direction: 'top', offset: [0, -6] });
      m.on('click', () => { secili = k.id; });
      m.addTo(katman);
      isaretler.set(k.id, m);
      sinir.push([kn.lat, kn.lng]);
    }
    if (ilkSigdir && sinir.length) {
      ilkSigdir = false;
      harita.fitBounds(sinir, { padding: [40, 40], maxZoom: 17 });
    }

    // Liste: canlı → eski → yok
    const sira: Record<Durumu, number> = { taze: 0, eski: 1, yok: 2 };
    const sirali = [...kisiler].sort((a, c) => sira[durumu(konumlar.get(a.id))] - sira[durumu(konumlar.get(c.id))] || a.ad.localeCompare(c.ad, 'tr'));
    doldur(liste, sirali.length ? sirali.map((k) => {
      const kn = konumlar.get(k.id);
      const du = durumu(kn);
      const seferAd = k.tur === 'misafir' ? seferAdi(d!, k.mekke.sefer || k.medine.sefer) : '';
      return el('button', {
        type: 'button', class: `yn-konum-satir${secili === k.id ? ' secili' : ''}`, disabled: !kn,
        onclick: () => sec(k),
      },
      el('span', { class: `yn-konum-nokta yn-k-${du}${k.tur === 'rehber' ? ' rehber' : ''}` }),
      el('span', { class: 'yn-konum-ad' }, el('strong', {}, k.ad),
        el('small', {}, [k.tur === 'rehber' ? 'Rehber' : (seferAd || 'Hacı'),
          k.tur === 'misafir' ? rehberAdiBul(d!, k) : ''].filter(Boolean).join(' · '))),
      el('span', { class: 'yn-konum-zaman' }, kn ? onceYaz(kn.zaman) : 'konum yok'));
    }) : el('p', { class: 'yn-ipucu' }, 'Süzgece uyan kişi yok.'));
  };

  const yazUyari = () => {
    doldur(uyari,
      hata ? el('div', { class: 'yn-bilgi yn-uyari-kutu' }, ikon('uyari', 18), el('span', {}, hata)) : null,
      d ? okunamadi(d, 'kisiler') : null);
  };

  const seferSecenekleri = () => {
    const once = sefer.value;
    doldur(sefer, el('option', { value: '' }, 'Tüm seferler'), d!.seferler.map((s) => el('option', { value: s.id }, s.ad)));
    sefer.value = d!.seferler.some((s) => s.id === once) ? once : '';
  };

  const birak = b.depo.abone((yeni) => {
    d = yeni;
    seferSecenekleri();
    yazUyari();
    ciz();
  });
  const konumKapat = b.veri.konumlariDinle((m) => {
    konumlar = m;
    hata = '';
    yazUyari();
    ciz();
  }, () => {
    hata = 'Konumlar okunamadı (izin ya da bağlantı). Sayfayı yenileyin; sürerse merkezle iletişime geçin.';
    yazUyari();
  });
  // "x dk önce" yazıları ve canlı/eski ayrımı dakikada bir tazelenir.
  const saat = setInterval(ciz, 60000);
  arama.oninput = ciz;
  sefer.onchange = ciz;
  tur.onchange = ciz;
  // Harita kutusu görünür olunca boyutu yeniden ölçülür.
  requestAnimationFrame(() => harita.invalidateSize());

  // Bölümden çıkınca kabuk bunu çağırır: dinleyiciler ve harita kapanır.
  return () => {
    birak();
    konumKapat();
    clearInterval(saat);
    harita.remove();
  };
}
