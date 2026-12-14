// Yönetim > Gezilecek yerler > "Yapay zekâ ile ekle" isteklerini işler.
// Akış: panel rehber_ai_istekleri/{id} yazar (durum 'bekliyor') → bu program (GitHub Actions, 10 dk'da bir)
// isteği alır → Claude web'de araştırır → sonuç mekân biçimine çevrilir → rehber_mekanlar/{id}'ye GİZLİ taslak
// olarak yazılır (+ personel notu, varsa Wikimedia Commons'tan özgür lisanslı görsel). Personel kontrol edip yayınlar.
// Sözleşme: docs/YONETIM_SOZLESME.md (rehber_ai_istekleri).
//
// Gizli bilgiler yalnız ortam değişkeninden (GitHub Secrets): ANTHROPIC_API_KEY, FIREBASE_SERVICE_ACCOUNT (JSON).
// Yerelde deneme (Firestore'a dokunmaz, sonucu ekrana yazar):  node isle.mjs --dene "Cebel-i Nur"
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { readFileSync } from 'node:fs';
import { z } from 'zod';

const MODEL = 'claude-opus-5-5';
const EN_COK_ISTEK = 3; // bir çalıştırmada
const TAKILMA_DK = 45; // 'isleniyor'da bu kadar kalan istek hataya çekilir
const MEKAN_ID = /^[a-z][a-z0-9_]{1,58}[a-z0-9]$/;
const TURLER = ['kabe', 'mescid', 'dag', 'magara', 'mezarlik', 'muze', 'ova', 'savasAlani', 'tarihiSehir'];
const BOLGELER = ['mekke', 'medine', 'diger'];
const YAZAN = { updated_by_uid: 'yapay_zeka', updated_by_ad: 'Yapay zekâ taslağı' };

const client = new Anthropic();

// ---------------------------------------------------------------- 1) Araştırma (web araması)
const ARASTIRMA_SISTEM = `Sen Rıhven adlı umre rehberi uygulamasının içerik araştırmacısısın. Hac ve umre yolcuları için
Hicaz bölgesindeki (Mekke, Medine, Taif, Bedir vb.) ziyaret yerlerini araştırıyorsun.
- Yerin ne olduğunu, tam konumunu (enlem/boylam, ondalık), tarihçesini, ilgili siyer olaylarını (tarihleriyle),
  varsa fazileti hakkındaki rivayetleri (kaynak kitap ve numarasıyla; zayıf/uydurma olanları ayırt et),
  ziyaret adabını, pratik bilgileri (uygun saat, ziyaret süresi, Harem'e uzaklık, ulaşım) araştır.
- Güvenilir kaynakları tercih et: TDV İslâm Ansiklopedisi (islamansiklopedisi.org.tr), Diyanet, akademik yayınlar,
  Suudi resmi kaynakları, hadis külliyatı. Blog ve forumlara dayanma.
- Emin olmadığın bilgiyi uydurma; "kaynaklarda net değil" de. Tartışmalı konularda farklı görüşleri belirt.
- Wikimedia Commons'ta bu yerin özgür lisanslı bir fotoğrafı varsa dosya adını (File:... olmadan) not et.
- Sonunda Türkçe, başlıklı bir araştırma notu yaz; her bilginin yanında kaynağının adresini ver.`;

async function arastir(ad, ipucu) {
  const messages = [{
    role: 'user',
    content: `Araştırılacak yer: ${ad}${ipucu ? `\nPersonelin notu: ${ipucu}` : ''}\n\nBu yeri araştır ve araştırma notunu yaz.`,
  }];
  for (let tur = 0; tur < 6; tur++) {
    const yanit = await client.beta.messages.stream({
      model: MODEL,
      max_tokens: 64000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      thinking: { type: 'adaptive' },
      output_config: { effort: 'high' },
      system: ARASTIRMA_SISTEM,
      tools: [
        { type: 'web_search_20260318', name: 'web_search', max_uses: 10 },
        { type: 'web_fetch_20260318', name: 'web_fetch', max_uses: 8 },
      ],
      messages,
    }).finalMessage();
    messages.push({ role: 'assistant', content: yanit.content });
    if (yanit.stop_reason === 'pause_turn') continue;
    if (yanit.stop_reason === 'refusal') throw new Error('Model bu araştırmayı reddetti.');
    const metin = messages.filter((m) => m.role === 'assistant').flatMap((m) => m.content)
      .filter((b) => b.type === 'text').map((b) => b.text).join('');
    const adresler = new Set();
    for (const b of messages.filter((m) => m.role === 'assistant').flatMap((m) => m.content)) {
      if (b.type === 'text') for (const c of b.citations ?? []) if (c.url) adresler.add(c.url);
    }
    if (metin.trim().length < 200) throw new Error('Araştırma sonucu boş geldi.');
    return { metin, adresler: [...adresler] };
  }
  throw new Error('Araştırma çok uzun sürdü (6 tur).');
}

// ---------------------------------------------------------------- 2) Mekân biçimine çevirme (yapılandırılmış çıktı)
const Dil = z.object({ tr: z.string(), en: z.string(), ar: z.string() });
const Sonuc = z.object({
  uygun: z.boolean().describe('Gerçek, Hicaz bölgesinde ziyaret edilebilen bir yer ve araştırma yeterliyse true'),
  red_nedeni: z.string().describe('uygun false ise kısa Türkçe açıklama; değilse boş'),
  id: z.string().describe('Küçük harf, rakam, alt çizgi; Türkçe harfsiz ASCII, örn. cebel_i_nur'),
  bolge: z.enum(BOLGELER),
  tur: z.enum(TURLER),
  ad: Dil,
  arapcaAd: z.string(),
  altBaslik: Dil.describe('Kısa tanım, örn. "Hira Mağarası\'nın bulunduğu dağ"'),
  sehir: Dil,
  lat: z.number(),
  lng: z.number(),
  genel: Dil.describe('2-4 paragraf genel bilgi'),
  tarihce: Dil.describe('Tarihçe, 2-5 paragraf'),
  olaylar: z.array(z.object({ tarih: Dil, metin: Dil })).describe('Siyer olayları; yoksa boş dizi'),
  fazilet: Dil.describe('Sahih kaynaklı fazilet bilgisi; yoksa tr boş'),
  alintilar: z.array(z.object({ arapca: z.string(), meal: Dil, kaynak: Dil })).describe('Ayet/hadis; kaynağı kesin olanlar'),
  adab: z.array(Dil).describe('Ziyaret adabı maddeleri'),
  ziyaretNotu: Dil,
  uygunSaat: Dil,
  ziyaretSuresi: Dil,
  uzaklik: Dil.describe('Mescid-i Haram ya da Mescid-i Nebevi\'ye uzaklık'),
  kaynaklar: z.array(z.object({ baslik: z.string(), url: z.string() })),
  commons_dosyalari: z.array(z.string()).describe('Wikimedia Commons dosya adları (File: öneki olmadan); yoksa boş'),
  personel_notu: z.string().describe('Personelin kontrol etmesi gereken şüpheli/eksik noktalar, Türkçe'),
});

const BICIM_SISTEM = `Araştırma notunu Rıhven rehber sitesinin mekân biçimine çevir.
- Yalnız nottaki bilgiyi kullan; ekleme yapma. Notta olmayan alanı boş bırak (boş metin ya da boş dizi).
- Türkçe metin esastır, akıcı ve saygılı bir dil kullan (Hz. Peygamber (s.a.v.), Hz. Ebû Bekir (r.a.) gibi).
  İngilizce (en) ve Arapça (ar) karşılıklarını da yaz.
- tur: kabe, mescid, dag, magara, mezarlik, muze, ova, savasAlani, tarihiSehir'den biri.
  bolge: mekke, medine ya da diger (Taif, Bedir, Cidde…).
- Koordinatlar ondalık derece. Emin değilsen personel_notu'nda belirt.
- Kaynaklar listesine yalnız notta geçen gerçek adresleri koy.`;

async function bicimle(ad, not, adresler, mevcutIdler) {
  const yanit = await client.messages.parse({
    model: MODEL,
    max_tokens: 32000,
    output_config: { effort: 'medium', format: zodOutputFormat(Sonuc) },
    system: BICIM_SISTEM,
    messages: [{
      role: 'user',
      content: `İstenen yer: ${ad}\nSitede zaten olan yer kimlikleri (aynı yerse uygun=false yap): ${mevcutIdler.join(', ')}\n\n` +
        `Bulunan kaynak adresleri:\n${adresler.join('\n')}\n\n<arastirma_notu>\n${not}\n</arastirma_notu>`,
    }],
  });
  if (yanit.stop_reason === 'refusal') throw new Error('Model biçimlendirmeyi reddetti.');
  if (yanit.stop_reason === 'max_tokens') throw new Error('Yanıt yarıda kesildi (çok uzun).');
  if (!yanit.parsed_output) throw new Error('Model geçerli bir sonuç döndürmedi.');
  return yanit.parsed_output;
}

// ---------------------------------------------------------------- 3) Doğrulama ve sitenin biçimi
const kirp = (s, n) => String(s ?? '').trim().slice(0, n);
const dil = (x, n = 6000) => {
  const o = { tr: kirp(x?.tr, n) };
  if (kirp(x?.en, n)) o.en = kirp(x.en, n);
  if (kirp(x?.ar, n)) o.ar = kirp(x.ar, n);
  return o;
};
const doluMu = (x) => !!x?.tr?.trim();

export function mekanVerisi(s) {
  const lat = Number(s.lat), lng = Number(s.lng);
  // Hicaz ve çevresi (Suudi Arabistan batısı); dışındaysa koordinat yanlış kabul edilir.
  if (!(lat > 15 && lat < 32 && lng > 34 && lng < 56)) throw new Error(`Koordinat bölge dışında (${lat}, ${lng}).`);
  if (!doluMu(s.ad)) throw new Error('Yer adı boş geldi.');
  const v = {
    bolge: BOLGELER.includes(s.bolge) ? s.bolge : 'diger',
    tur: TURLER.includes(s.tur) ? s.tur : 'tarihiSehir',
    ad: dil(s.ad, 120),
    arapcaAd: kirp(s.arapcaAd, 120),
    altBaslik: dil(s.altBaslik, 200),
    sehir: dil(s.sehir, 80),
    konum: { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 },
    genel: dil(s.genel),
    tarihce: dil(s.tarihce),
    sesliRehber: false,
  };
  const olaylar = s.olaylar.filter((o) => doluMu(o.metin)).slice(0, 20).map((o) => ({ tarih: dil(o.tarih, 80), metin: dil(o.metin, 2000) }));
  if (olaylar.length) v.olaylar = olaylar;
  if (doluMu(s.fazilet)) v.fazilet = dil(s.fazilet);
  const alintilar = s.alintilar.filter((a) => doluMu(a.meal)).slice(0, 10)
    .map((a) => ({ arapca: kirp(a.arapca, 2000), meal: dil(a.meal, 2000), kaynak: dil(a.kaynak, 200) }));
  if (alintilar.length) v.alintilar = alintilar;
  const adab = s.adab.filter(doluMu).slice(0, 15).map((a) => dil(a, 600));
  if (adab.length) v.adab = adab;
  for (const k of ['ziyaretNotu', 'uygunSaat', 'ziyaretSuresi', 'uzaklik']) if (doluMu(s[k])) v[k] = dil(s[k], 1000);
  const kaynaklar = s.kaynaklar.filter((k) => /^https:\/\/[^\s]+$/.test(k.url)).slice(0, 15).map((k) => ({ baslik: kirp(k.baslik, 200) || k.url, url: kirp(k.url, 500) }));
  if (kaynaklar.length) v.kaynaklar = kaynaklar;
  return v;
}

export function kimlikSec(oneri, ad, dolu) {
  const tr = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };
  const sade = (x) => x.toLocaleLowerCase('tr').replace(/[çğıöşüâîû]/g, (h) => tr[h]).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').replace(/^[^a-z]+/, '').slice(0, 50);
  let kok = MEKAN_ID.test(oneri) ? oneri.slice(0, 50) : sade(oneri) || sade(ad) || 'yeni_yer';
  if (kok.length < 3) kok = `yer_${kok}`;
  let id = kok;
  for (let i = 2; dolu.has(id); i++) id = `${kok}_${i}`;
  return id;
}

// ---------------------------------------------------------------- 4) Görsel (Wikimedia Commons, özgür lisans)
const UA = { 'user-agent': 'RihvenRehber/1.0 (rehber gorsel aktarimi)' };
const etiketsiz = (s) => String(s ?? '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/\s+/g, ' ').trim();
const ozgur = (l) => /^(cc[ -]by|cc0|public domain|pd)/i.test(l) && !/nc|nd/i.test(l);

async function commonsGorsel(dosyalar, ad) {
  let adaylar = dosyalar.map((d) => d.replace(/^File:/i, '').trim()).filter(Boolean).slice(0, 5);
  if (!adaylar.length) {
    const u = `https://commons.wikimedia.org/w/api.php?action=query&format=json&list=search&srnamespace=6&srlimit=5&srsearch=${encodeURIComponent(`${ad} filetype:bitmap`)}`;
    const j = await (await fetch(u, { headers: UA, signal: AbortSignal.timeout(20000) })).json();
    adaylar = (j.query?.search ?? []).map((x) => x.title.replace(/^File:/, ''));
  }
  if (!adaylar.length) return null;
  const u = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|extmetadata|mime&iiurlwidth=1600&titles=' +
    encodeURIComponent(adaylar.map((d) => `File:${d}`).join('|'));
  const j = await (await fetch(u, { headers: UA, signal: AbortSignal.timeout(20000) })).json();
  for (const p of Object.values(j.query?.pages ?? {})) {
    const ii = p.imageinfo?.[0];
    const md = ii?.extmetadata ?? {};
    const lisans = etiketsiz(md.LicenseShortName?.value);
    if (!ii || !/^image\/(jpeg|png|webp)$/.test(ii.mime) || !ozgur(lisans)) continue;
    const r = await fetch(ii.thumburl ?? ii.url, { headers: UA, signal: AbortSignal.timeout(60000) });
    if (!r.ok) continue;
    const { default: sharp } = await import('sharp');
    const ham = Buffer.from(await r.arrayBuffer());
    for (const [en, kalite] of [[1600, 80], [1280, 72], [1000, 65], [800, 60]]) {
      const { data, info } = await sharp(ham).rotate().resize({ width: en, withoutEnlargement: true }).webp({ quality: kalite }).toBuffer({ resolveWithObject: true });
      const b64 = data.toString('base64');
      if (b64.length <= 900_000) {
        const yazar = etiketsiz(md.Artist?.value) || 'Wikimedia Commons';
        return { b64, en: info.width, boy: info.height, yazar: `${yazar} · ${lisans} · Wikimedia Commons`.slice(0, 120), kaynak: ii.descriptionurl };
      }
    }
  }
  return null;
}

// ---------------------------------------------------------------- 5) Firestore akışı
async function firestore() {
  const { initializeApp, cert } = await import('firebase-admin/app');
  const { getFirestore, FieldValue, Timestamp } = await import('firebase-admin/firestore');
  const hesap = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!hesap) throw new Error('FIREBASE_SERVICE_ACCOUNT tanımlı değil (GitHub Secrets).');
  initializeApp({ credential: cert(JSON.parse(hesap)) });
  return { db: getFirestore(), FieldValue, Timestamp };
}

function temelIdler() {
  try {
    const r = JSON.parse(readFileSync(new URL('../../site/src/data/rehber.json', import.meta.url), 'utf8'));
    return r.mekanlar.map((m) => m.id);
  } catch {
    return [];
  }
}

async function isle() {
  const { db, FieldValue, Timestamp } = await firestore();
  const kuyruk = db.collection('rehber_ai_istekleri');

  // Takılı kalanlar (çalışma yarıda kesildiyse)
  const esik = Timestamp.fromMillis(Date.now() - TAKILMA_DK * 60_000);
  for (const d of (await kuyruk.where('durum', '==', 'isleniyor').get()).docs) {
    if ((d.get('guncellendi')?.toMillis?.() ?? 0) < esik.toMillis()) {
      await d.ref.update({ durum: 'hata', hata: 'İşlem yarıda kaldı; yeniden deneyin.', guncellendi: FieldValue.serverTimestamp() });
    }
  }

  const bekleyen = (await kuyruk.where('durum', '==', 'bekliyor').get()).docs
    .sort((a, b) => (a.get('created_at')?.toMillis?.() ?? 0) - (b.get('created_at')?.toMillis?.() ?? 0))
    .slice(0, EN_COK_ISTEK);
  if (!bekleyen.length) return console.log('Bekleyen istek yok.');
  if (!process.env.ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY tanımlı değil (GitHub Secrets).');

  for (const d of bekleyen) {
    // Sahiplen: aynı isteği iki çalışma birden işlemesin.
    const aldim = await db.runTransaction(async (t) => {
      const s = await t.get(d.ref);
      if (s.get('durum') !== 'bekliyor') return false;
      t.update(d.ref, { durum: 'isleniyor', hata: '', guncellendi: FieldValue.serverTimestamp() });
      return true;
    });
    if (!aldim) continue;
    const ad = kirp(d.get('ad'), 120);
    const ipucu = kirp(d.get('ipucu'), 500);
    console.log(`İşleniyor: ${d.id} · ${ad}`);
    try {
      const panelIdler = (await db.collection('rehber_mekanlar').select().get()).docs.map((x) => x.id);
      const dolu = new Set([...temelIdler(), ...panelIdler]);
      const { metin, adresler } = await arastir(ad, ipucu);
      const s = await bicimle(ad, metin, adresler, [...dolu]);
      if (!s.uygun) throw new Error(s.red_nedeni || 'Yer bulunamadı ya da sitede zaten var.');
      const veri = mekanVerisi(s);
      const id = kimlikSec(s.id, s.ad.tr || ad, dolu);

      let gorsel = null;
      try {
        gorsel = await commonsGorsel(s.commons_dosyalari, s.ad.en || s.ad.tr || ad);
      } catch (e) {
        console.warn(`Görsel alınamadı: ${e.message}`);
      }

      const zaman = FieldValue.serverTimestamp();
      const b = db.batch();
      let gid = '';
      if (gorsel) {
        gid = `${id.slice(0, 40)}-${Date.now().toString(36)}`;
        b.set(db.collection('rehber_gorseller').doc(gid), { mekan_id: id, veri: gorsel.b64, en: gorsel.en, boy: gorsel.boy, updated_at: zaman, ...YAZAN });
      }
      b.set(db.collection('rehber_mekanlar').doc(id), {
        veri, durum: 'gizli', yeni: true, sira: null, gorsel_id: gid, gorsel_kaldir: false, gorsel_yazar: gorsel?.yazar ?? '',
        updated_at: zaman, ...YAZAN,
      });
      const not = [
        `Yapay zekâ taslağı (${new Date().toISOString().slice(0, 10)}), isteyen: ${kirp(d.get('isteyen_ad'), 120) || 'personel'}.`,
        'Yayına almadan önce metinleri, koordinatı ve rivayetlerin kaynaklarını kontrol edin; sonra "Göster" ile yayınlayın.',
        s.personel_notu ? `\nKontrol edilecekler:\n${kirp(s.personel_notu, 1500)}` : '',
        gorsel ? `\nGörsel kaynağı: ${gorsel.kaynak}` : '\nGörsel bulunamadı; elle yükleyin.',
        adresler.length ? `\nAraştırmada kullanılan adresler:\n${adresler.slice(0, 20).join('\n')}` : '',
      ].join('\n').slice(0, 4000);
      b.set(db.collection('rehber_notlari').doc(id), { not, updated_at: zaman, ...YAZAN });
      b.update(d.ref, { durum: 'tamam', mekan_id: id, hata: '', gorsel: !!gorsel, guncellendi: zaman });
      await b.commit();
      console.log(`Tamam: ${id}${gorsel ? ' (görselli)' : ''}`);
    } catch (e) {
      console.error(`Hata (${d.id}): ${e.message}`);
      await d.ref.update({ durum: 'hata', hata: kirp(e.message, 300), guncellendi: FieldValue.serverTimestamp() });
    }
  }
}

async function dene(ad) {
  const { metin, adresler } = await arastir(ad, '');
  console.log(metin, '\n\nKaynaklar:', adresler);
  const s = await bicimle(ad, metin, adresler, temelIdler());
  console.log(JSON.stringify({ id: kimlikSec(s.id, s.ad.tr || ad, new Set(temelIdler())), uygun: s.uygun, red: s.red_nedeni, veri: s.uygun ? mekanVerisi(s) : null, not: s.personel_notu }, null, 2));
  console.log('Görsel:', (await commonsGorsel(s.commons_dosyalari, s.ad.en || ad))?.yazar ?? 'yok');
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const i = process.argv.indexOf('--dene');
  (i > 0 ? dene(process.argv[i + 1] || 'Cebel-i Nur') : isle()).catch((e) => {
    if (e instanceof Anthropic.AuthenticationError) console.error('Anthropic anahtarı geçersiz.');
    else if (e instanceof Anthropic.RateLimitError) console.error('Anthropic istek sınırı; sonraki çalışmada yeniden denenecek.');
    else if (e instanceof Anthropic.APIError) console.error(`Anthropic API hatası ${e.status}: ${e.message}`);
    else console.error(e);
    process.exitCode = 1;
  });
}
