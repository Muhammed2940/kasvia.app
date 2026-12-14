// Yönetim paneli veri tipleri. Sözleşme: docs/YONETIM_SOZLESME.md
import type { PaketId, UcDil } from '../lib/paket';

export type Rol = 'super_admin' | 'yonetici' | 'destek' | 'muhasebe';
export const ROL_AD: Record<Rol, string> = {
  super_admin: 'Süper admin',
  yonetici: 'Yönetici',
  destek: 'Destek',
  muhasebe: 'Muhasebe',
};

export type Kullanici = { uid: string; ad: string; rol: Rol; loginId: string };

export type LeadTur = 'acente' | 'esnaf' | 'rehber' | 'destek' | 'full_umre' | 'silme';
export const LEAD_TUR_AD: Record<LeadTur, string> = {
  acente: 'Acente demo talebi',
  esnaf: 'Esnaf başvurusu',
  rehber: 'Rehber başvurusu',
  destek: 'Destek / iletişim',
  full_umre: 'Full Umre başvurusu',
  silme: 'Hesap silme (web)',
};
export const LEAD_TUR_KISA: Record<LeadTur, string> = {
  acente: 'Acente',
  esnaf: 'Esnaf',
  rehber: 'Rehber',
  destek: 'Destek',
  full_umre: 'Full Umre',
  silme: 'Silme',
};

export type LeadDurum = 'yeni' | 'inceleniyor' | 'iletisimde' | 'olumlu' | 'olumsuz' | 'kapandi';
export const DURUM_AD: Record<LeadDurum, string> = {
  yeni: 'Yeni',
  inceleniyor: 'İnceleniyor',
  iletisimde: 'İletişimde',
  olumlu: 'Olumlu',
  olumsuz: 'Olumsuz',
  kapandi: 'Kapandı',
};
export const DURUMLAR = Object.keys(DURUM_AD) as LeadDurum[];

export type Lead = {
  id: string;
  tur: LeadTur;
  durum: LeadDurum;
  ad: string;
  eposta: string;
  telefon: string;
  firma: string;
  sehir: string;
  mesaj: string;
  alanlar: Record<string, string>;
  dil: 'tr' | 'en' | 'ar';
  belge?: { ad: string; boyut: number; tur: string; anahtar: string } | null;
  okundu: boolean;
  atanan_uid: string;
  atanan_ad: string;
  son_islem: string;
  created_at: Date | null;
  updated_at: Date | null;
};

export type OlayTip = 'not' | 'durum' | 'eposta' | 'sistem';
export type Olay = { id: string; tip: OlayTip; metin: string; yazan_ad: string; zaman: Date | null };

export type EpostaDurum = 'bekliyor' | 'gonderiliyor' | 'gonderildi' | 'hata';
export type Eposta = {
  id: string;
  kime: string;
  kime_ad: string;
  konu: string;
  govde: string;
  lead_id: string;
  durum: EpostaDurum;
  hata: string;
  olusturan_ad: string;
  created_at: Date | null;
  gonderildi_at: Date | null;
};

export type SilmeTalebi = {
  uid: string;
  user_name: string;
  user_type: string;
  agency_id: string;
  login_id: string;
  created_at: Date | null;
};

export type Paket = {
  id: PaketId;
  sira: number;
  aktif: boolean;
  ad: UcDil;
  rozet: UcDil;
  sure_metni: UcDil;
  fiyat: number;
  para: 'TRY' | 'USD';
  sure_gun: number;
  kisi: number;
  maddeler: UcDil[];
  magaza_urun: { android: string; ios: string };
  updated_at: Date | null;
  updated_by_ad: string;
  /** Firestore'da henüz yok: paketler.json varsayılanı gösteriliyor */
  varsayilan?: boolean;
};

export type SatinAlma = {
  id: string;
  uid: string;
  platform: string;
  product: string;
  paket: string;
  paid_until: Date | null;
  created_at: Date | null;
};
export type Hak = {
  uid: string;
  paket: string;
  status: string;
  source: string;
  paid_until: Date | null;
  updated_at: Date | null;
};
export type HakEdis = {
  id: string;
  shop_name: string;
  period: string;
  tx_count: number;
  gross: number;
  net: number;
  commission_total: number;
  platform_share: number;
  agency_share: number;
  status: string;
  paid_at: Date | null;
};

export type IcerikBelgesi = {
  tr: Record<string, unknown>;
  en: Record<string, unknown>;
  ar: Record<string, unknown>;
  updated_at: Date | null;
  updated_by_ad: string;
};

export type UygulamaAyarlari = {
  support_phone_1: string;
  support_phone_2: string;
  support_whatsapp: string;
  support_email_1: string;
  support_email_2: string;
  /** Mağaza bağlantıları (site rozetleri, paketler sayfası). Boşsa sitede "Yakında". */
  store_url_android: string;
  store_url_ios: string;
  /** Tüm site bakımda. */
  web_bakim: boolean;
  /** Yalnız bu sayfalar bakımda (lib/bakim.ts BAKIM_SAYFALARI anahtarları); web_bakim açıkken anlamsız. */
  web_bakim_sayfalar: string[];
  web_bakim_baslik: UcDil;
  web_bakim_mesaj: UcDil;
  web_bakim_updated_at: Date | null;
};

/** yayinlandi_at: yayındaki sitenin derlenme zamanı (sitedeki yayin.json; GitHub iş akışı yazar). */
export type YayinDurumu = { istendi_at: Date | null; istendi_by_ad: string; not: string; son_icerik_at: Date | null; yayinlandi_at: Date | null };
/** Panelde kaydedilmiş ama yayındaki sitede henüz olmayan değişiklik var mı? */
export const yayinBekliyor = (y: YayinDurumu | null | undefined) => {
  if (!y?.son_icerik_at) return false;
  const son = y.yayinlandi_at ?? y.istendi_at;
  return !son || y.son_icerik_at > son;
};
/** Otomatik yayın aralığı (main dalı site-zamanli.yml). */
export const YAYIN_ARALIK_DK = 10;

/** Panelin canlı Firebase veri arayüzü. */
export interface Veri {
  muhasebe: import('./muhasebe-verisi').MuhasebeVerisi;
  uygulama: import('./uygulama-verisi').UygulamaVerisi;
  saha: import('./saha-verisi').SahaVerisi;
  rehber: import('./rehber-verisi').RehberVerisi;
  oturum(cb: (k: Kullanici | null, hata?: import('../panel-ortak/oturum').GirisHatasi) => void): void;
  girisYap(loginId: string, sifre: string): Promise<void>;
  cikis(): Promise<void>;

  leadleriDinle(cb: (l: Lead[]) => void, hata: (e: Error) => void): () => void;
  leadGuncelle(id: string, alanlar: Partial<Pick<Lead, 'durum' | 'okundu' | 'atanan_uid' | 'atanan_ad'>>, olay?: { tip: 'not' | 'durum' | 'eposta'; metin: string }): Promise<void>;
  olaylar(leadId: string): Promise<Olay[]>;
  notEkle(leadId: string, metin: string): Promise<void>;
  leadSil(id: string): Promise<void>;
  leadDosyasi(lead: Lead): Promise<void>;

  epostaKuyruga(e: { kime: string; kime_ad: string; konu: string; govde: string; lead_id: string }[]): Promise<number>;
  epostalariDinle(cb: (e: Eposta[]) => void, hata: (e: Error) => void): () => void;

  silmeTalepleri(): Promise<SilmeTalebi[]>;

  paketler(): Promise<Paket[]>;
  paketKaydet(p: Paket): Promise<void>;

  icerik(sayfa: string): Promise<IcerikBelgesi | null>;
  icerikKaydet(sayfa: string, d: { tr: Record<string, unknown>; en: Record<string, unknown>; ar: Record<string, unknown> }): Promise<void>;
  yayinDurumu(): Promise<YayinDurumu>;
  yayinIste(not: string): Promise<'api' | 'elle'>;

  ayarlar(): Promise<UygulamaAyarlari>;
  ayarlarKaydet(a: Partial<UygulamaAyarlari>): Promise<void>;

  /** baslangic: yalnız bu tarihten sonraki satışlar (genel bakış: ay başı). */
  satinAlmalar(baslangic?: Date): Promise<SatinAlma[]>;
  /** yalnizFullBekleyen: yalnız onay bekleyen Full Umre hakları. */
  haklar(yalnizFullBekleyen?: boolean): Promise<Hak[]>;
  hakEdisler(): Promise<HakEdis[]>;
}
