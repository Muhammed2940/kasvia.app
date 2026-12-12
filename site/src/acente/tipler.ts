// Acente paneli veri tipleri. Alan adları uygulamadaki modellerle aynı (lib/features/admin/models,
// user_model.dart, sos_alert.dart); rehber şeması uygulama deposu tool/REHBER_SEMA.md.

export type Sehir = 'Mekke' | 'Medine';
export const SEHIRLER: Sehir[] = ['Mekke', 'Medine'];
export const CINSIYETLER = ['Erkek', 'Kadın'];
export const ODA_CINSIYETLERI = ['Erkek', 'Kadın', 'Karma'];

export type Konaklama = { sefer: string; otel: string; oda: string };

export type Kisi = {
  id: string;
  ad: string;
  tur: 'misafir' | 'rehber' | 'acente_admin' | string;
  loginId: string;
  telefon: string;
  tc: string;
  cinsiyet: string;
  dogum: string;
  bireysel: boolean;
  rehberUid: string;
  mekke: Konaklama;
  medine: Konaklama;
  sonAktif: Date | null;
  /** Kendi hesabıyla katılan kişi konum paylaşımına izin vermediyse false. */
  konumIzni: boolean;
};

export type Konum = { lat: number; lng: number; zaman: Date; dogruluk: number | null };

export type Sefer = { id: string; ad: string; yer: Sehir; not: string; baslangic: Date | null; bitis: Date | null };
export type Otel = { id: string; ad: string; sehir: Sehir; adres: string; telefon: string; kapasite: number; seferId: string; lat: number | null; lng: number | null };
export type Oda = { id: string; otelId: string; no: string; kapasite: number; cinsiyet: string; not: string };
export type Etkinlik = { id: string; baslik: string; aciklama: string; tarih: Date | null; saat: string; sure: number; seferId: string | null };
export type Sos = {
  id: string; uid: string; ad: string; telefon: string; seferAd: string; otelAd: string;
  lat: number | null; lng: number | null; zaman: Date | null; gordu: string;
};
export type Talep = { uid: string; ad: string; eposta: string; telefon: string; cinsiyet: string; zaman: Date | null; kod: string };
export type Atama = { id: string; seferId: string; rehberUid: string };
export type KatilimKodu = { kod: string; not: string; bitis: Date | null };
/** KASVİA'nın acenteye ücreti (yönetim > Acenteler > muhasebe). Tutarlar kuruş. */
export type { AcenteUcreti as Ucret } from '../lib/acente-ucret';
import type { AcenteUcreti as Ucret } from '../lib/acente-ucret';
export type AcenteHareket = { id: string; tur: 'acente_borcu' | 'acente_tahsilati'; tutar: number; tarih: string; aciklama: string };

/** Acentenin tüm canlı verisi; herhangi bir koleksiyon değişince yeniden yayınlanır. */
export type Durum = {
  kisiler: Kisi[];
  seferler: Sefer[];
  oteller: Otel[];
  odalar: Oda[];
  etkinlikler: Etkinlik[];
  sos: Sos[];
  talepler: Talep[];
  atamalar: Atama[];
  kodlar: KatilimKodu[];
  /** undefined: okunamadı (kural henüz yok); null: ücret tanımlanmamış. */
  ucret: Ucret | null | undefined;
  hareketler: AcenteHareket[];
  /** Okunamayan koleksiyonlar (izin/ağ) — ekran ilgili kartta uyarı gösterir. */
  hatalar: string[];
  yuklendi: boolean;
};

export type KisiGirdisi = {
  ad: string; telefon: string; tc: string; cinsiyet: string; dogum: string;
  rehberUid: string; mekke: Konaklama; medine: Konaklama;
};
export type SeferGirdisi = Omit<Sefer, 'id'>;
export type OtelGirdisi = Omit<Otel, 'id'>;
export type OdaGirdisi = Omit<Oda, 'id'>;
export type EtkinlikGirdisi = Omit<Etkinlik, 'id'>;
export type GirisBilgisi = { loginId: string; sifre: string };

export const bosKonaklama = (): Konaklama => ({ sefer: '', otel: '', oda: '' });
export const hacilar = (d: Durum) => d.kisiler.filter((k) => k.tur === 'misafir');
export const rehberler = (d: Durum) => d.kisiler.filter((k) => k.tur === 'rehber');
