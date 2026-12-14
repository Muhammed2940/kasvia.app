// Panelin ortak durumu: veri katmanı, oturumdaki kişi, canlı başvuru listesi, yetki tablosu.
import type { SahaSos } from './saha-verisi';
import type { Kullanici, Lead, Rol, Veri } from './tipler';

export type BolumId = 'genel' | 'acenteler' | 'kisiler' | 'saha' | 'mobilveriler' | 'muhasebe' | 'basvurular' | 'destek' | 'silme' | 'paketler' | 'gelir' | 'icerik' | 'rehber' | 'iletisim' | 'eposta' | 'yayin';

/** Sözleşmedeki "Rol → yetki" tablosu (docs/YONETIM_SOZLESME.md). Kurallar aynı tabloyu uygular. */
export const YETKI: Record<BolumId, Rol[]> = {
  genel: ['super_admin', 'yonetici', 'destek', 'muhasebe'],
  acenteler: ['super_admin', 'yonetici', 'destek', 'muhasebe'],
  muhasebe: ['super_admin', 'muhasebe'],
  mobilveriler: ['super_admin', 'yonetici', 'destek', 'muhasebe'],
  kisiler: ['super_admin', 'yonetici', 'destek', 'muhasebe'],
  // Kurallar: sos_alerts okuma/güncelleme isGlobal(); RTDB locations/{acente} okuması super_admin | yonetici.
  saha: ['super_admin', 'yonetici'],
  basvurular: ['super_admin', 'yonetici', 'destek'],
  destek: ['super_admin', 'yonetici', 'destek'],
  silme: ['super_admin', 'yonetici', 'destek'],
  eposta: ['super_admin', 'yonetici', 'destek'],
  icerik: ['super_admin', 'yonetici'],
  rehber: ['super_admin', 'yonetici'],
  yayin: ['super_admin', 'yonetici'],
  paketler: ['super_admin'],
  iletisim: ['super_admin'],
  gelir: ['super_admin', 'muhasebe'],
};

export class Baglam {
  leads: Lead[] = [];
  leadsHazir = false;
  /** Canlı dinleme hata verdiyse mesajı (yükleniyor göstergesi sonsuza dek dönmesin; "Tekrar dene" ile yeniden abone olunur). */
  leadsHata: string | null = null;
  /** Tüm acentelerin açık SOS uyarıları (yalnız saha yetkisinde dinlenir; menü sayacı ve genel bakış için). */
  sos: SahaSos[] = [];
  sosHazir = false;
  sosHata: string | null = null;
  private dinleyiciler = new Set<() => void>();
  private kapat?: () => void;
  private sosKapat?: () => void;

  constructor(
    readonly veri: Veri,
    readonly ben: Kullanici,
  ) {}

  yetkili(b: BolumId) {
    return YETKI[b].includes(this.ben.rol);
  }
  get superMi() {
    return this.ben.rol === 'super_admin';
  }

  /** Başvurular canlı dinlenir (yeni başvuru anında listeye düşer). Yalnız yetkili rollerde. */
  baslat(hata: (e: Error) => void) {
    this.sosBaslat();
    if (!this.yetkili('basvurular')) return;
    this.kapat?.();
    this.leadsHata = null;
    this.kapat = this.veri.leadleriDinle(
      (l) => {
        this.leads = l;
        this.leadsHazir = true;
        this.leadsHata = null;
        this.haber();
      },
      (e) => {
        this.leadsHata = /permission|insufficient/i.test(e.message)
          ? 'Başvuruları okuma yetkiniz yok ya da Firestore kuralları henüz yayında değil.'
          : `Başvurular yüklenemedi: ${e.message}`;
        this.haber();
        hata(e);
      },
    );
  }
  /** Hata sonrası yeniden abone ol. */
  yenidenDene() {
    this.leadsHata = null;
    this.haber();
    this.baslat(() => {});
  }
  private sosBaslat() {
    if (!this.yetkili('saha') || this.sosKapat) return;
    this.sosKapat = this.veri.saha.sosDinle(
      (l) => {
        this.sos = l;
        this.sosHazir = true;
        this.sosHata = null;
        this.haber();
      },
      (e) => {
        this.sosHata = /permission|insufficient/i.test(e.message)
          ? 'SOS uyarılarını okuma yetkiniz yok ya da Firestore kuralları henüz yayında değil.'
          : `SOS uyarıları okunamadı: ${e.message}`;
        this.sosKapat = undefined;
        this.haber();
      },
    );
  }
  private haber() {
    this.dinleyiciler.forEach((f) => f());
  }
  durdur() {
    this.kapat?.();
    this.sosKapat?.();
    this.sosKapat = undefined;
  }
  /** Başvuru listesi değişince çağrılır; dönen fonksiyon aboneliği bitirir. */
  dinle(f: () => void) {
    this.dinleyiciler.add(f);
    return () => this.dinleyiciler.delete(f);
  }
}
