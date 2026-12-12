import tr from './tr.json';
import en from './en.json';
import ar from './ar.json';
import paketler from '../data/paketler.json';
import kur from '../data/kur.json';
import { KUR } from '../config';
import uzak from '../data/uzak.json';
import { cevir, dovizMetni, tlTutar, type Kurlar } from '../lib/fiyat';
import { fiyatMetni, PAKET_IDLER, PAKET_ONEK, PAKET_VARSAYILAN, type PaketId, type UzakPaket } from '../lib/paket';

export const DILLER = ['tr', 'en', 'ar'] as const;
export type Dil = (typeof DILLER)[number];
export const VARSAYILAN: Dil = 'tr';

export const DIL_ADI: Record<Dil, string> = { tr: 'Türkçe', en: 'English', ar: 'العربية' };
export const YON: Record<Dil, 'ltr' | 'rtl'> = { tr: 'ltr', en: 'ltr', ar: 'rtl' };
/** Open Graph yerel kodları */
export const OG_YEREL: Record<Dil, string> = { tr: 'tr_TR', en: 'en_US', ar: 'ar_SA' };

const sozluk = { tr, en, ar } as const;

/** Yönetim panelinde değiştirilen metinler (derlemede Firestore'dan: tool/firestore_aktar.mjs). */
type UzakIcerik = Record<string, Partial<Record<Dil, Record<string, unknown>>>>;
export const UZAK_ICERIK = (uzak as { icerik?: UzakIcerik }).icerik ?? {};
const UZAK_PAKET = (uzak as { paketler?: Partial<Record<PaketId, UzakPaket>> }).paketler ?? {};

/** Nokta yollu anahtarla metin: t('nav.destek'). Sıra: panel(dil) → depo(dil) → panel(TR) → depo(TR) → anahtar. */
export function cevirmen(dil: Dil) {
  const genel = UZAK_ICERIK.genel ?? {};
  return (anahtar: string): string => {
    const bul = (kaynak: unknown) =>
      anahtar.split('.').reduce<any>((o, k) => (o == null ? undefined : o[k]), kaynak);
    const dolu = (v: unknown) => (typeof v === 'string' && v.trim() ? v : undefined);
    const v = dolu(bul(genel[dil])) ?? dolu(bul(sozluk[dil])) ?? dolu(bul(genel.tr)) ?? bul(sozluk[VARSAYILAN]);
    return typeof v === 'string' ? v : anahtar;
  };
}

type PaketAnahtar = keyof typeof paketler;
/** Uygulamanın paketler.json metni (tek kaynak). */
export function paket(dil: Dil, anahtar: PaketAnahtar): string {
  if (String(anahtar).endsWith('Price')) return paketFiyat(dil, anahtar).metin;
  return paketHam(dil, anahtar);
}

function paketHam(dil: Dil, anahtar: PaketAnahtar): string {
  const u = uzakPaketAlani(dil, String(anahtar));
  if (u) return u;
  const v = paketler[anahtar] as Record<Dil, string> | undefined;
  return v?.[dil] ?? v?.tr ?? String(anahtar);
}

/** paketler{Free|Umre|Aile|Full}{Name|Price|Period|Badge} → panelde düzenlenen değer (yoksa undefined). */
function uzakPaketAlani(dil: Dil, anahtar: string): string | undefined {
  const m = anahtar.match(/^paketler(Free|Umre|Aile|Full)(Name|Price|Period|Badge)$/);
  if (!m) return undefined;
  const id = PAKET_IDLER.find((i) => PAKET_ONEK[i] === m[1])!;
  const p = UZAK_PAKET[id];
  if (!p) return undefined;
  const sec = (o: { tr: string; en: string; ar: string }) => (o[dil]?.trim() ? o[dil] : o.tr) || undefined;
  if (m[2] === 'Name') return sec(p.ad);
  if (m[2] === 'Price') return fiyatMetni(dil, p.fiyat, p.para);
  // Ücretsiz paketin süre satırı "Badge" anahtarında; Full'ün rozeti "Badge"de.
  if (m[2] === 'Period' || (m[2] === 'Badge' && id === 'ucretsiz')) return sec(p.sure_metni);
  if (m[2] === 'Badge') return sec(p.rozet);
  return undefined;
}

/** Paketin madde listesi: panelde düzenlendiyse oradan, değilse paketler.json F1..Fn. */
export function paketMaddeleri(dil: Dil, id: PaketId): string[] {
  const p = UZAK_PAKET[id];
  if (p?.maddeler?.length) return p.maddeler.map((m) => (m[dil]?.trim() ? m[dil] : m.tr));
  const onek = PAKET_ONEK[id];
  return Array.from({ length: PAKET_VARSAYILAN[id].madde }, (_, i) => paketHam(dil, `paketler${onek}F${i + 1}` as PaketAnahtar));
}

/** Kart rozeti (Umre: "Önerilen", Aile: "Kişi başı en uygun", Full: "Her şey dahil"). */
export function paketRozet(dil: Dil, id: PaketId): string {
  const p = UZAK_PAKET[id];
  if (p && id !== 'ucretsiz') return (p.rozet[dil]?.trim() ? p.rozet[dil] : p.rozet.tr) ?? '';
  const k = PAKET_VARSAYILAN[id].rozet;
  return k ? paketHam(dil, k as PaketAnahtar) : '';
}

/** Panelde "yayında değil" yapılan paket sitede gösterilmez. */
export function paketAktif(id: PaketId): boolean {
  return UZAK_PAKET[id]?.aktif !== false;
}

/**
 * Paket fiyatı. TL fiyat EN/AR'da derleme anındaki kurla çevrilir (lib/fiyat.ts).
 * `oznitelik` fiyat öğesine konur; KurGuncelle.astro sayfa açılınca güncel kurla yeniden yazar.
 * Kur yoksa veya fiyat TL değilse paketler.json metni aynen döner.
 */
export function paketFiyat(dil: Dil, anahtar: PaketAnahtar): { metin: string; oznitelik: Record<string, string> } {
  const id = PAKET_IDLER.find((p) => anahtar === `paketler${PAKET_ONEK[p]}Price`);
  const kaynak: Record<string, string> = id ? { 'data-paket-fiyat': id } : {};
  const sabit = { metin: paketHam(dil, anahtar), oznitelik: kaynak };
  if (dil === 'tr') return sabit;
  const tl = tlTutar(paketHam('tr', anahtar));
  if (tl === null) return sabit;
  const pb = KUR.paraBirimi[dil];
  const tutar = cevir(tl, pb, kur.kurlar as Kurlar);
  if (tutar === null) return sabit;
  return { metin: dovizMetni(dil, tutar, pb), oznitelik: { ...kaynak, 'data-tl': String(tl), 'data-pb': pb } };
}

/** Dil öneki olmayan yol ('/yasal/gizlilik') → dile göre yol ('/en/yasal/gizlilik'). */
export function yol(dil: Dil, yalin = '/'): string {
  let p = yalin.startsWith('/') ? yalin : `/${yalin}`;
  // trailingSlash: 'always' (Apache dizin yapısıyla aynı); çapalı yollara dokunma.
  if (!p.includes('#') && !p.endsWith('/')) p += '/';
  if (dil === VARSAYILAN) return p;
  return p === '/' ? `/${dil}/` : `/${dil}${p}`;
}

/** Geçerli URL yolundan dil önekini ayıklar: '/ar/destek/' → { dil: 'ar', yalin: '/destek/' } */
export function cozumle(pathname: string): { dil: Dil; yalin: string } {
  const m = pathname.match(/^\/(en|ar)(\/.*)?$/);
  if (m) return { dil: m[1] as Dil, yalin: m[2] || '/' };
  return { dil: VARSAYILAN, yalin: pathname || '/' };
}

/** [...dil] dinamik rotaları için getStaticPaths: TR kökte (undefined), EN /en, AR /ar */
export function dilYollari() {
  return DILLER.map((d) => ({ params: { dil: d === VARSAYILAN ? undefined : d }, props: { dil: d } }));
}
