// KASVİA'nın acente ücreti hesabı: yönetim paneli (Acenteler > muhasebe) ve acente paneli (KASVİA ödemeleri)
// AYNI işlevi kullanır; iki taraf aynı rakamı görür. Tutarlar kuruş.
export type UcretDonemi = 'aylik' | 'yillik' | 'kisi_basi';
export type UcretHesabi = {
  /** Tahakkuk eden toplam (kişi başında hacı sayısı × ücret; dönemde girilen dönem borçlarının toplamı). */
  tahakkuk: number;
  tahsilat: number;
  kalan: number;
  fazla: number;
  aciklama: string;
};

export const DONEM_AD: Record<UcretDonemi, string> = { aylik: 'Aylık', yillik: 'Yıllık', kisi_basi: 'Kişi başı' };

export function ucretHesapla(
  ucret: { donem: UcretDonemi; tutar: number } | null,
  hareketler: { tur: string; tutar: number }[],
  haciSayisi: number,
): UcretHesabi {
  const tahsilat = hareketler.filter((h) => h.tur === 'acente_tahsilati').reduce((t, h) => t + h.tutar, 0);
  const donemBorcu = hareketler.filter((h) => h.tur === 'acente_borcu').reduce((t, h) => t + h.tutar, 0);
  const kisiBasi = ucret?.donem === 'kisi_basi';
  const tahakkuk = kisiBasi ? ucret!.tutar * haciSayisi : donemBorcu;
  const fark = tahakkuk - tahsilat;
  const tl = (k: number) => new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(k / 100);
  return {
    tahakkuk, tahsilat, kalan: Math.max(0, fark), fazla: Math.max(0, -fark),
    aciklama: !ucret ? 'Ücret henüz tanımlanmadı.'
      : kisiBasi ? `${haciSayisi} hacı × ${tl(ucret.tutar)} (kişi başı)`
        : `${DONEM_AD[ucret.donem]} ${tl(ucret.tutar)} · kesilen dönem borçlarının toplamı`,
  };
}
