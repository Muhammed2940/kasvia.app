// Yönetim panelinde değişen site içeriğini ve paketleri derleme anında Firestore'dan çeker
// (herkese açık okuma, REST, kimlik gerekmez) → site/src/data/uzak.json ve site/public/bakim.json.
// Sözleşme: docs/YONETIM_SOZLESME.md (site_icerik, paketler).
// Çekilemezse (ağ yok, kurallar henüz yayında değil) mevcut uzak.json AYNEN kalır; derleme durmaz.
//   node tool/firestore_aktar.mjs          (UZAK_CEKME=0 ile atlanır)
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const PROJE = 'umrerehberim-cc99e';
const KOK = `https://firestore.googleapis.com/v1/projects/${PROJE}/databases/(default)/documents`;
const hedef = fileURLToPath(new URL('../site/src/data/uzak.json', import.meta.url));
// Bakım bayrağı: site bunu aynı sunucudan okur (Firestore'a ziyaretçi isteği gitmez, kota harcanmaz).
const bakimHedef = fileURLToPath(new URL('../site/public/bakim.json', import.meta.url));
const PAKETLER = ['ucretsiz', 'umre', 'aile', 'full'];
// Acenteye özel giriş adresleri (kasvia.app/<slug>/): yalnız aktif olanlar; ad + logo herkese açık veridir.
const girisHedef = fileURLToPath(new URL('../site/src/data/acente-girisleri.json', import.meta.url));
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
  // Bakım modu (platform_settings/app.web_bakim). Okunamazsa önceki bakim.json kalır.
  try {
    const u = `${KOK}/platform_settings/app?${['web_bakim', 'web_bakim_mesaj', 'web_bakim_baslik', 'web_bakim_sayfalar'].map((a) => `mask.fieldPaths=${a}`).join('&')}`;
    const r = await fetch(u, { signal: AbortSignal.timeout(10000) });
    // 404: belge henüz yok (kimse ayar kaydetmedi) → bakım kapalı.
    if (!r.ok && r.status !== 404) throw new Error(`HTTP ${r.status}`);
    const f = r.status === 404 ? {} : alanlar((await r.json()).fields ?? {});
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
  if (degisti && yeni !== JSON.stringify({ icerik: eski.icerik ?? {}, paketler: eski.paketler ?? {} }, null, 2) + '\n') {
    await writeFile(hedef, yeni, 'utf8');
    console.log('[firestore_aktar] uzak.json güncellendi');
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
