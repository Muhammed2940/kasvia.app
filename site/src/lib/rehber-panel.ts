// Gezilecek yerler: yönetim panelindeki değişiklikler ve uygulamadan gelen temel verinin birleştirilmesi.
// Temel veri: data/rehber.json (uygulama deposu Dart dosyaları, tool/rehber_aktar.mjs).
// Panel: Firestore rehber_mekanlar/{id} → derlemede tool/firestore_aktar.mjs → data/rehber-panel.json.
// Sözleşme: docs/YONETIM_SOZLESME.md (rehber_mekanlar, rehber_gorseller, rehber_notlari).

export type L10n = { tr: string; en?: string; ar?: string };

/** Panelin düzenlediği alanlar (Mekan ile aynı adlar). */
export interface MekanVerisi {
  bolge: string;
  tur: string;
  ad: L10n;
  arapcaAd: string;
  altBaslik: L10n;
  sehir: L10n;
  konum: { lat: number; lng: number };
  genel: L10n;
  tarihce: L10n;
  olaylar?: { tarih: L10n; metin: L10n }[];
  fazilet?: L10n;
  alintilar?: { arapca: string; meal: L10n; kaynak: L10n }[];
  adab?: L10n[];
  ziyaretNotu?: L10n;
  uygunSaat?: L10n;
  ziyaretSuresi?: L10n;
  uzaklik?: L10n;
  sesliRehber: boolean;
  kaynaklar?: { baslik: string; url: string }[];
}

/** rehber-panel.json kaydı (ve Firestore rehber_mekanlar belgesinin sitede kullanılan kısmı). */
export interface PanelMekan {
  /** Tam mekân verisi; yoksa temel veri aynen kullanılır (yalnız görsel/durum değişmiş). */
  veri?: MekanVerisi;
  durum: 'aktif' | 'gizli';
  /** Uygulama verisinde olmayan, panelde eklenmiş yer. */
  yeni: boolean;
  /** Listedeki konum (1 = en başta); null: temel sıra. */
  sira: number | null;
  /** Yüklenen görsel (site yolu); '' : yok. */
  foto: string;
  /** Uygulamadan gelen fotoğrafı da gösterme. */
  fotoKaldir: boolean;
  fotoYazar: string;
}

export const MEKAN_TURLERI: Record<string, string> = {
  kabe: 'Kâbe', mescid: 'Mescid', dag: 'Dağ', magara: 'Mağara', mezarlik: 'Mezarlık', muze: 'Müze', ova: 'Ova',
  savasAlani: 'Savaş alanı', tarihiSehir: 'Tarihî şehir',
};
export const BOLGELER: Record<string, string> = { mekke: 'Mekke', medine: 'Medine', diger: 'Diğer (Taif, Bedir…)' };

/** Mekân kimliği: küçük harf, rakam, alt çizgi (URL'de alt çizgi → tire). */
export const MEKAN_ID = /^[a-z][a-z0-9_]{1,58}[a-z0-9]$/;

/**
 * Temel liste + panel kayıtları → sitede gösterilecek liste. Gizlenenler çıkar, yeni eklenenler sona eklenir,
 * `sira` verilmişse ona göre dizilir (verilmeyenler temel sırasını korur).
 */
export function birlestir<T extends { id: string } & MekanVerisi>(temel: T[], panel: Record<string, PanelMekan>): T[] {
  const temelIdler = new Set(temel.map((y) => y.id));
  const liste = temel.map((y, i) => ({ y: (panel[y.id]?.veri ? { ...y, ...panel[y.id].veri, id: y.id } : y) as T, i, p: panel[y.id] }));
  Object.entries(panel)
    .filter(([id, p]) => p.yeni && p.veri && !temelIdler.has(id) && MEKAN_ID.test(id))
    .forEach(([id, p], k) => liste.push({ y: { ...(p.veri as MekanVerisi), id } as T, i: temel.length + k, p }));
  const anahtar = (x: { i: number; p?: PanelMekan }) => (x.p?.sira != null ? x.p.sira - 1.5 : x.i);
  return liste
    .filter((x) => x.p?.durum !== 'gizli')
    // sira 1 tabanlı konum: "3" → mevcut 3. yerin hemen önüne.
    .sort((a, b) => anahtar(a) - anahtar(b) || a.i - b.i)
    .map((x) => x.y);
}
