// Panelin ortak durumu: veri katmanı, oturumdaki kişi, canlı başvuru listesi, yetki tablosu.
import type { Kullanici, Lead, Rol, Veri } from './tipler';

export type BolumId = 'genel' | 'acenteler' | 'kisiler' | 'mobilveriler' | 'muhasebe' | 'basvurular' | 'silme' | 'paketler' | 'gelir' | 'icerik' | 'iletisim' | 'eposta' | 'yayin';

/** Sözleşmedeki "Rol → yetki" tablosu (docs/YONETIM_SOZLESME.md). Kurallar aynı tabloyu uygular. */
export const YETKI: Record<BolumId, Rol[]> = {
  genel: ['super_admin', 'yonetici', 'destek', 'muhasebe'],
  acenteler: ['super_admin', 'yonetici', 'destek', 'muhasebe'],
  muhasebe: ['super_admin', 'muhasebe'],
  mobilveriler: ['super_admin', 'yonetici', 'destek', 'muhasebe'],
  kisiler: ['super_admin', 'yonetici', 'destek', 'muhasebe'],
  basvurular: ['super_admin', 'yonetici', 'destek'],
  silme: ['super_admin', 'yonetici', 'destek'],
  eposta: ['super_admin', 'yonetici', 'destek'],
  icerik: ['super_admin', 'yonetici'],
  yayin: ['super_admin', 'yonetici'],
  paketler: ['super_admin'],
  iletisim: ['super_admin'],
  gelir: ['super_admin', 'muhasebe'],
};

export class Baglam {
  leads: Lead[] = [];
  leadsHazir = false;
  private dinleyiciler = new Set<() => void>();
  private kapat?: () => void;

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
    if (!this.yetkili('basvurular')) return;
    this.kapat = this.veri.leadleriDinle((l) => {
      this.leads = l;
      this.leadsHazir = true;
      this.dinleyiciler.forEach((f) => f());
    }, hata);
  }
  durdur() {
    this.kapat?.();
  }
  /** Başvuru listesi değişince çağrılır; dönen fonksiyon aboneliği bitirir. */
  dinle(f: () => void) {
    this.dinleyiciler.add(f);
    return () => this.dinleyiciler.delete(f);
  }
}
