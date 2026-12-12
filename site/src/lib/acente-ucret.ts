// KASVİA'nın acente ücreti: yönetim paneli (Acenteler > muhasebe) ve acente paneli (KASVİA ödemeleri)
// belgeyi AYNI işlevle okur (ucretOku) ve AYNI işlevle hesaplar (ucretHesapla); iki taraf aynı rakamı görür.
// Tutarlar kuruş. Belge: acente_ucretleri/{acenteId} = {donem, tutar, kisi_basi, baslangic, not, duzenleyen_uid, zaman}
//   donem: aylik | yillik | yok  → paket (dönem borcu "Dönem borcu ekle" ile kesilir, tutarı `tutar`)
//   kisi_basi: kayıtlı her hacı için ücret (0 = yok); paketle birlikte de kullanılabilir.
// Eski biçim {donem: 'kisi_basi', tutar} de okunur (paket yok + kişi başı = tutar).
export type PaketDonemi = 'aylik' | 'yillik' | 'yok';
export type AcenteUcreti = { donem: PaketDonemi; tutar: number; kisiBasi: number; baslangic: string; not: string };

export const PAKET_AD: Record<PaketDonemi, string> = { aylik: 'Aylık paket', yillik: 'Yıllık paket', yok: 'Paket yok' };

const kurus = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : 0);
const yazi = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');

export function ucretOku(x: Record<string, unknown> | undefined | null): AcenteUcreti | null {
  if (!x) return null;
  if (x.donem === 'kisi_basi') return { donem: 'yok', tutar: 0, kisiBasi: kurus(x.tutar), baslangic: yazi(x.baslangic, 10), not: yazi(x.not, 240) };
  return {
    donem: x.donem === 'yillik' ? 'yillik' : x.donem === 'yok' ? 'yok' : 'aylik',
    tutar: x.donem === 'yok' ? 0 : kurus(x.tutar),
    kisiBasi: kurus(x.kisi_basi),
    baslangic: yazi(x.baslangic, 10),
    not: yazi(x.not, 240),
  };
}

export type UcretHesabi = {
  /** Toplam tahakkuk = kesilen paket dönem borçları + kişi başı × hacı sayısı. */
  tahakkuk: number;
  paketBorcu: number;
  kisiBasiBorcu: number;
  donemSayisi: number;
  tahsilat: number;
  kalan: number;
  fazla: number;
  aciklama: string;
};

const tl = (k: number) => new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: k % 100 ? 2 : 0 }).format(k / 100);

/** "Aylık paket ₺5.000 + kişi başı ₺250" gibi kısa özet. */
export function ucretOzeti(u: AcenteUcreti | null) {
  if (!u) return 'Ücret henüz tanımlanmadı.';
  const parca = [u.donem !== 'yok' && u.tutar ? `${PAKET_AD[u.donem]} ${tl(u.tutar)}` : '', u.kisiBasi ? `kişi başı ${tl(u.kisiBasi)}` : ''].filter(Boolean);
  return parca.length ? parca.join(' + ') : 'Ücretsiz';
}

export function ucretHesapla(ucret: AcenteUcreti | null, hareketler: { tur: string; tutar: number }[], haciSayisi: number): UcretHesabi {
  const tahsilat = hareketler.filter((h) => h.tur === 'acente_tahsilati').reduce((t, h) => t + h.tutar, 0);
  const borclar = hareketler.filter((h) => h.tur === 'acente_borcu');
  const paketBorcu = borclar.reduce((t, h) => t + h.tutar, 0);
  const kisiBasiBorcu = (ucret?.kisiBasi ?? 0) * haciSayisi;
  const tahakkuk = paketBorcu + kisiBasiBorcu;
  const fark = tahakkuk - tahsilat;
  const parca: string[] = [];
  if (borclar.length || (ucret && ucret.donem !== 'yok')) parca.push(`${borclar.length} dönem borcu ${tl(paketBorcu)}`);
  if (ucret?.kisiBasi) parca.push(`${haciSayisi} hacı × ${tl(ucret.kisiBasi)}`);
  return {
    tahakkuk, paketBorcu, kisiBasiBorcu, donemSayisi: borclar.length, tahsilat,
    kalan: Math.max(0, fark), fazla: Math.max(0, -fark),
    aciklama: !ucret && !borclar.length ? 'Ücret henüz tanımlanmadı.' : parca.join(' + ') || 'Tahakkuk yok',
  };
}
