// Yönetim panelinde değişen site içeriğini ve paketleri derleme anında Firestore'dan çeker
// (herkese açık okuma, REST, kimlik gerekmez) → site/src/data/uzak.json ve site/public/bakim.json.
// Sözleşme: docs/YONETIM_SOZLESME.md (site_icerik, paketler).
// Çekilemezse (ağ yok, kurallar henüz yayında değil) mevcut uzak.json AYNEN kalır; derleme durmaz.
//   node tool/firestore_aktar.mjs          (UZAK_CEKME=0 ile atlanır)
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const PROJE = 'umrerehberim-cc99e';
const KOK = `https://firestore.googleapis.com/v1/projects/${PROJE}/databases/(default)/documents`;
const hedef = fileURLToPath(new URL('../site/src/data/uzak.json', import.meta.url));
// Bakım bayrağı: site bunu aynı sunucudan okur (Firestore'a ziyaretçi isteği gitmez, kota harcanmaz).
const bakimHedef = fileURLToPath(new URL('../site/public/bakim.json', import.meta.url));
const PAKETLER = ['ucretsiz', 'umre', 'aile', 'full'];
// Acenteye özel giriş adresleri (rihven.app/<slug>/): yalnız aktif olanlar; ad + logo herkese açık veridir.
const girisHedef = fileURLToPath(new URL('../site/src/data/acente-girisleri.json', import.meta.url));
// Mağaza bağlantıları (platform_settings/app.store_url_*): config.ts okur (küçük dosya; tarayıcı koduna da girer).
const magazaHedef = fileURLToPath(new URL('../site/src/data/magaza.json', import.meta.url));
// Gezilecek yerler: panel değişiklikleri (rehber_mekanlar) → data/rehber-panel.json, görseller → public/img/rehber/panel/.
const rehberHedef = fileURLToPath(new URL('../site/src/data/rehber-panel.json', import.meta.url));
const rehberGorselDizin = fileURLToPath(new URL('../site/public/img/rehber/panel/', import.meta.url));
const MEKAN_ID = /^[a-z][a-z0-9_]{1,58}[a-z0-9]$/;
const GORSEL_ID = /^[A-Za-z0-9_-]{6,64}$/;
const SLUG = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;

/** Firestore REST değeri → düz JS */
export function coz(v) {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return v.booleanValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) return (v.arrayValue.values ?? []).map(coz);
  if ('mapValue' in v) return alanlar(v.mapValue.fields ?? {});
  return null;
}
const alanlar = (f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, coz(v)]));

async function koleksiyon(ad) {
  const belgeler = [];
  let sayfa = '';
  do {
    const u = `${KOK}/${ad}?pageSize=100${sayfa ? `&pageToken=${encodeURIComponent(sayfa)}` : ''}`;
    const r = await fetch(u, { signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error(`${ad}: HTTP ${r.status}`);
    const j = await r.json();
    for (const b of j.documents ?? []) belgeler.push({ id: b.name.split('/').pop(), ...alanlar(b.fields ?? {}) });
    sayfa = j.nextPageToken ?? '';
  } while (sayfa);
  return belgeler;
}

const sadeMetinMap = (o) => {
  // yalnız string yapraklar (iç içe 'genel' için map'ler korunur)
  if (!o || typeof o !== 'object' || Array.isArray(o)) return {};
  const c = {};
  for (const [k, v] of Object.entries(o)) {
    if (typeof v === 'string') c[k] = v;
    else if (v && typeof v === 'object' && !Array.isArray(v)) c[k] = sadeMetinMap(v);
  }
  return c;
};
const ucDil = (o) => ({ tr: String(o?.tr ?? ''), en: String(o?.en ?? ''), ar: String(o?.ar ?? '') });

async function main() {
  if (process.env.UZAK_CEKME === '0') return console.log('[firestore_aktar] UZAK_CEKME=0, atlandı');
  let eski = { icerik: {}, paketler: {} };
  try {
    eski = JSON.parse(await readFile(hedef, 'utf8'));
  } catch {}
  const sonuc = { icerik: eski.icerik ?? {}, paketler: eski.paketler ?? {} };
  let degisti = false;
  try {
    const icerik = {};
    for (const b of await koleksiyon('site_icerik')) {
      if (b.id.startsWith('_') || b.demo_seed === true) continue;
      icerik[b.id] = { tr: sadeMetinMap(b.tr), en: sadeMetinMap(b.en), ar: sadeMetinMap(b.ar) };
    }
    sonuc.icerik = icerik;
    degisti = true;
    console.log(`[firestore_aktar] site_icerik: ${Object.keys(icerik).length} sayfa`);
  } catch (e) {
    console.warn(`[firestore_aktar] site_icerik okunamadı, önceki kopya kullanılıyor: ${e.message}`);
  }
  try {
    const paketler = {};
    for (const b of await koleksiyon('paketler')) {
      if (!PAKETLER.includes(b.id) || b.demo_seed === true) continue;
      paketler[b.id] = {
        sira: Number(b.sira ?? PAKETLER.indexOf(b.id)),
        aktif: b.aktif !== false,
        ad: ucDil(b.ad),
        rozet: ucDil(b.rozet),
        sure_metni: ucDil(b.sure_metni),
        fiyat: Number(b.fiyat ?? 0),
        para: b.para === 'USD' ? 'USD' : 'TRY',
        maddeler: Array.isArray(b.maddeler) ? b.maddeler.map(ucDil).filter((m) => m.tr) : [],
      };
    }
    sonuc.paketler = paketler;
    degisti = true;
    console.log(`[firestore_aktar] paketler: ${Object.keys(paketler).length}`);
  } catch (e) {
    console.warn(`[firestore_aktar] paketler okunamadı, önceki kopya kullanılıyor: ${e.message}`);
  }
  // Acente giriş adresleri. Okunamazsa (ağ yok, kural henüz yayında değil) önceki dosya kalır.
  try {
    const girisler = {};
    for (const b of await koleksiyon('acente_girisleri')) {
      if (!SLUG.test(b.id) || b.aktif !== true || typeof b.agency_id !== 'string' || !b.agency_id) continue;
      const logo = typeof b.logo_base64 === 'string' && /^[A-Za-z0-9+/=]{20,}$/.test(b.logo_base64) ? b.logo_base64 : '';
      girisler[b.id] = { agency_id: b.agency_id, ad: String(b.ad ?? '').slice(0, 120), logo };
    }
    const yeniG = JSON.stringify(girisler, null, 2) + '\n';
    let eskiG = '';
    try {
      eskiG = await readFile(girisHedef, 'utf8');
    } catch {}
    if (yeniG !== eskiG) await writeFile(girisHedef, yeniG, 'utf8');
    console.log(`[firestore_aktar] acente girişleri: ${Object.keys(girisler).length}`);
  } catch (e) {
    console.warn(`[firestore_aktar] acente_girisleri okunamadı, önceki kopya kullanılıyor: ${e.message}`);
  }
  // Gezilecek yerler (yönetim > Rehber). Okunamazsa önceki rehber-panel.json kalır (görseller derlemede yoksa site
  // o görseli kullanmaz: lib/rehber.ts dosya varlığını denetler).
  try {
    await rehberAktar();
  } catch (e) {
    console.warn(`[firestore_aktar] rehber_mekanlar okunamadı, önceki kopya kullanılıyor: ${e.message}`);
  }
  // Bakım modu (platform_settings/app.web_bakim). Okunamazsa önceki bakim.json kalır.
  try {
    const u = `${KOK}/platform_settings/app?${['web_bakim', 'web_bakim_mesaj', 'web_bakim_baslik', 'web_bakim_sayfalar', 'store_url_android', 'store_url_ios'].map((a) => `mask.fieldPaths=${a}`).join('&')}`;
    const r = await fetch(u, { signal: AbortSignal.timeout(10000) });
    // 404: belge henüz yok (kimse ayar kaydetmedi) → bakım kapalı.
    if (!r.ok && r.status !== 404) throw new Error(`HTTP ${r.status}`);
    const f = r.status === 404 ? {} : alanlar((await r.json()).fields ?? {});
    // Mağaza bağlantıları (Yönetim > Destek ve bakım). Yalnız https mağaza adresleri kabul edilir.
    const magazaUrl = (v, desen) => (typeof v === 'string' && desen.test(v.trim()) ? v.trim() : '');
    const magaza = JSON.stringify({
      play: magazaUrl(f.store_url_android, /^https:\/\/play\.google\.com\/\S+$/),
      appStore: magazaUrl(f.store_url_ios, /^https:\/\/(apps|itunes)\.apple\.com\/\S+$/),
    }, null, 2) + '\n';
    let eskiMagaza = '';
    try {
      eskiMagaza = await readFile(magazaHedef, 'utf8');
    } catch {}
    if (magaza !== eskiMagaza) await writeFile(magazaHedef, magaza, 'utf8');
    const sayfalar = Array.isArray(f.web_bakim_sayfalar) ? f.web_bakim_sayfalar.filter((x) => typeof x === 'string') : [];
    const bakim = JSON.stringify({ acik: f.web_bakim === true, sayfalar, baslik: ucDil(f.web_bakim_baslik), mesaj: ucDil(f.web_bakim_mesaj) }) + '\n';
    let eskiBakim = '';
    try {
      eskiBakim = await readFile(bakimHedef, 'utf8');
    } catch {}
    if (bakim !== eskiBakim) await writeFile(bakimHedef, bakim, 'utf8');
    console.log(`[firestore_aktar] bakım: ${f.web_bakim === true ? 'AÇIK' : sayfalar.length ? `${sayfalar.length} sayfa` : 'kapalı'}`);
  } catch (e) {
    console.warn(`[firestore_aktar] bakım bayrağı okunamadı, önceki bakim.json kullanılıyor: ${e.message}`);
  }
  // Yalnız içerik değiştiyse yaz (yerel derlemeler gereksiz git farkı üretmesin).
  const yeni = JSON.stringify(sonuc, null, 2) + '\n';
  if (degisti && yeni !== JSON.stringify(eski, null, 2) + '\n') {
    await writeFile(hedef, yeni, 'utf8');
    console.log('[firestore_aktar] uzak.json güncellendi');
  }
}

/** Panel kaydındaki mekân verisi: zorunlu alanlar yoksa null (temel veri kullanılır). */
function mekanVerisi(v) {
  if (!v || typeof v !== 'object' || typeof v.ad?.tr !== 'string' || !v.ad.tr.trim()) return null;
  const lat = Number(v.konum?.lat), lng = Number(v.konum?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { ...v, konum: { lat, lng }, sesliRehber: v.sesliRehber === true, bolge: ['mekke', 'medine', 'diger'].includes(v.bolge) ? v.bolge : 'diger', tur: String(v.tur || 'tarihiSehir') };
}

async function rehberAktar() {
  const panel = {};
  const gorseller = new Set();
  await mkdir(rehberGorselDizin, { recursive: true });
  for (const b of await koleksiyon('rehber_mekanlar')) {
    if (!MEKAN_ID.test(b.id) || b.demo_seed === true) continue;
    const veri = mekanVerisi(b.veri);
    let foto = '';
    const gid = typeof b.gorsel_id === 'string' && GORSEL_ID.test(b.gorsel_id) ? b.gorsel_id : '';
    if (gid) {
      const dosya = `${gid}.webp`;
      try {
        const yol = rehberGorselDizin + dosya;
        let var_ = false;
        try {
          await readFile(yol);
          var_ = true;
        } catch {}
        if (!var_) {
          const r = await fetch(`${KOK}/rehber_gorseller/${gid}`, { signal: AbortSignal.timeout(20000) });
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          const g = alanlar((await r.json()).fields ?? {});
          if (typeof g.veri !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(g.veri)) throw new Error('görsel verisi geçersiz');
          const bayt = Buffer.from(g.veri, 'base64');
          // WebP imzası: "RIFF....WEBP"
          if (bayt.subarray(0, 4).toString() !== 'RIFF' || bayt.subarray(8, 12).toString() !== 'WEBP') throw new Error('WebP değil');
          await writeFile(yol, bayt);
        }
        gorseller.add(dosya);
        foto = `/img/rehber/panel/${dosya}`;
      } catch (e) {
        console.warn(`[firestore_aktar] ${b.id} görseli alınamadı: ${e.message}`);
      }
    }
    panel[b.id] = {
      ...(veri ? { veri } : {}),
      durum: b.durum === 'gizli' ? 'gizli' : 'aktif',
      yeni: b.yeni === true,
      sira: Number.isInteger(b.sira) && b.sira > 0 ? b.sira : null,
      foto,
      fotoKaldir: b.gorsel_kaldir === true,
      fotoYazar: String(b.gorsel_yazar ?? '').slice(0, 120),
    };
  }
  // Artık kullanılmayan görselleri sil.
  for (const f of await readdir(rehberGorselDizin)) if (f.endsWith('.webp') && !gorseller.has(f)) await rm(rehberGorselDizin + f);
  const yeni = JSON.stringify(panel, null, 2) + '\n';
  let eski = '';
  try {
    eski = await readFile(rehberHedef, 'utf8');
  } catch {}
  if (yeni !== eski) await writeFile(rehberHedef, yeni, 'utf8');
  console.log(`[firestore_aktar] rehber: ${Object.keys(panel).length} panel kaydı, ${gorseller.size} görsel`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
