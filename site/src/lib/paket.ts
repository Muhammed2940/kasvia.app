// Paketlerin Firestore biçimi (paketler/{id}) ve site/panel ortak yardımcıları.
// Sözleşme: docs/YONETIM_SOZLESME.md. Bu dosya tarayıcıya da gider (yönetim paneli): veri içe aktarmaz.

export type PaketId = 'ucretsiz' | 'umre' | 'aile' | 'full';
export type UcDil = { tr: string; en: string; ar: string };
export type UzakPaket = {
  sira: number;
  aktif: boolean;
  ad: UcDil;
  rozet: UcDil;
  sure_metni: UcDil;
  fiyat: number;
  para: 'TRY' | 'USD';
  maddeler: UcDil[];
};

export const PAKET_IDLER: PaketId[] = ['ucretsiz', 'umre', 'aile', 'full'];
/** paketler.json anahtar öneki ↔ Firestore belge id'si */
export const PAKET_ONEK: Record<PaketId, string> = { ucretsiz: 'Free', umre: 'Umre', aile: 'Aile', full: 'Full' };
/** paketler.json'daki varsayılan madde sayısı ve rozet anahtarı */
export const PAKET_VARSAYILAN: Record<PaketId, { madde: number; rozet: string; sure: string }> = {
  ucretsiz: { madde: 4, rozet: '', sure: 'paketlerFreeBadge' },
  umre: { madde: 5, rozet: 'paketlerRecommended', sure: 'paketlerUmrePeriod' },
  aile: { madde: 3, rozet: 'paketlerBestValue', sure: 'paketlerAilePeriod' },
  full: { madde: 7, rozet: 'paketlerFullBadge', sure: 'paketlerFullPeriod' },
};

const sayi = (yerel: string, n: number) => {
  const tam = Number.isInteger(n);
  return new Intl.NumberFormat(yerel, { minimumFractionDigits: tam ? 0 : 2, maximumFractionDigits: 2, useGrouping: true }).format(n);
};

/**
 * Fiyat metni, paketler.json'daki biçimle aynı: TRY → "349,99 TL" (TR) / "349.99 TL" (EN, AR);
 * USD → "1.500 $" (TR) / "$1,500" (EN) / "1500 $" (AR). TR metni lib/fiyat.ts tlTutar ile okunabilir.
 */
export function fiyatMetni(dil: 'tr' | 'en' | 'ar', fiyat: number, para: 'TRY' | 'USD'): string {
  if (para === 'TRY') return `${dil === 'tr' ? sayi('tr-TR', fiyat) : sayi('en-US', fiyat).replace(/,/g, '')} TL`;
  if (dil === 'tr') return `${sayi('tr-TR', fiyat)} $`;
  if (dil === 'en') return `$${sayi('en-US', fiyat)}`;
  return `${sayi('en-US', fiyat).replace(/,/g, '')} $`;
}
