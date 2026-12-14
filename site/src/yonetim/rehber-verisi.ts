// Gezilecek yerler (yönetim > Rehber): Firestore rehber_mekanlar, rehber_gorseller, rehber_notlari.
// Site derlemede okur (tool/firestore_aktar.mjs → data/rehber-panel.json); birleşim kuralı lib/rehber-panel.ts.
// Sözleşme: docs/YONETIM_SOZLESME.md. Görseller Firestore'da (Spark planında Storage yok): WebP, en çok ~700 KB.
import {
  addDoc, deleteDoc, deleteField, doc, getDoc, limit, onSnapshot, orderBy, query, collection, serverTimestamp, setDoc, writeBatch, type Firestore,
} from 'firebase/firestore';
import type { MekanVerisi } from '../lib/rehber-panel';
import type { Kullanici } from './tipler';

export type PanelKayit = {
  id: string;
  veri: MekanVerisi | null;
  durum: 'aktif' | 'gizli';
  yeni: boolean;
  sira: number | null;
  gorselId: string;
  gorselKaldir: boolean;
  gorselYazar: string;
  guncellendi: Date | null;
  guncelleyen: string;
};
/** "Yapay zekâ ile ekle" isteği (rehber_ai_istekleri); işleyen: GitHub Actions (tool/rehber_ai/isle.mjs). */
export type AiIstek = {
  id: string;
  ad: string;
  ipucu: string;
  durum: 'bekliyor' | 'isleniyor' | 'tamam' | 'hata';
  hata: string;
  mekanId: string;
  gorsel: boolean;
  isteyen: string;
  zaman: Date | null;
};
export type KayitGirdisi = Omit<PanelKayit, 'id' | 'gorselId' | 'guncellendi' | 'guncelleyen'>;

/** Firestore belge sınırı 1 MiB: base64 görsel bunun altında kalmalı. */
export const GORSEL_SINIR = 900_000;

export class RehberVerisi {
  constructor(private db: Firestore, private oturum: () => Kullanici) {}

  dinle(oku: (m: Map<string, PanelKayit>) => void, hata: (e: Error) => void) {
    return onSnapshot(collection(this.db, 'rehber_mekanlar'), (s) => {
      const m = new Map<string, PanelKayit>();
      for (const b of s.docs) {
        const x = b.data();
        m.set(b.id, {
          id: b.id, veri: x.veri && typeof x.veri === 'object' ? (x.veri as MekanVerisi) : null,
          durum: x.durum === 'gizli' ? 'gizli' : 'aktif', yeni: x.yeni === true,
          sira: Number.isInteger(x.sira) ? x.sira : null, gorselId: typeof x.gorsel_id === 'string' ? x.gorsel_id : '',
          gorselKaldir: x.gorsel_kaldir === true, gorselYazar: typeof x.gorsel_yazar === 'string' ? x.gorsel_yazar : '',
          guncellendi: x.updated_at?.toDate?.() ?? null, guncelleyen: typeof x.updated_by_ad === 'string' ? x.updated_by_ad : '',
        });
      }
      oku(m);
    }, hata);
  }

  private imza() {
    const ben = this.oturum();
    return { updated_at: serverTimestamp(), updated_by_uid: ben.uid, updated_by_ad: ben.ad.slice(0, 120) };
  }

  /** Kayıt (görsel hariç). `veri` null: metinler uygulamadaki haliyle kalır. */
  async kaydet(id: string, k: KayitGirdisi) {
    await setDoc(doc(this.db, 'rehber_mekanlar', id), {
      veri: k.veri ?? deleteField(), durum: k.durum, yeni: k.yeni, sira: k.sira ?? null,
      gorsel_kaldir: k.gorselKaldir, gorsel_yazar: k.gorselYazar.slice(0, 120), ...this.imza(),
    }, { merge: true });
  }

  /** Yeni görsel: önce görsel belgesi, sonra mekân kaydı ona bağlanır, eski görsel silinir. */
  async gorselYukle(id: string, b64: string, en: number, boy: number, eskiId: string) {
    if (b64.length > GORSEL_SINIR) throw new Error('Görsel çok büyük; daha küçük bir görsel seçin.');
    const gid = `${id.slice(0, 40)}-${Date.now().toString(36)}`;
    await setDoc(doc(this.db, 'rehber_gorseller', gid), { mekan_id: id, veri: b64, en, boy, ...this.imza() });
    await setDoc(doc(this.db, 'rehber_mekanlar', id), { gorsel_id: gid, gorsel_kaldir: false, ...this.imza() }, { merge: true });
    if (eskiId) await deleteDoc(doc(this.db, 'rehber_gorseller', eskiId)).catch(() => {});
    return gid;
  }

  async gorselSil(id: string, gorselId: string) {
    await setDoc(doc(this.db, 'rehber_mekanlar', id), { gorsel_id: '', ...this.imza() }, { merge: true });
    if (gorselId) await deleteDoc(doc(this.db, 'rehber_gorseller', gorselId)).catch(() => {});
  }

  /** Önizleme için data: URL; yoksa ''. */
  async gorselAdresi(gorselId: string) {
    if (!gorselId) return '';
    const s = await getDoc(doc(this.db, 'rehber_gorseller', gorselId));
    const v = s.data()?.veri;
    return typeof v === 'string' ? `data:image/webp;base64,${v}` : '';
  }

  /** Panel kaydını tamamen siler: uygulamadan gelen yer ilk haline döner, panelde eklenen yer silinir. */
  async sil(k: PanelKayit) {
    const b = writeBatch(this.db);
    b.delete(doc(this.db, 'rehber_mekanlar', k.id));
    if (k.gorselId) b.delete(doc(this.db, 'rehber_gorseller', k.gorselId));
    b.delete(doc(this.db, 'rehber_notlari', k.id));
    await b.commit();
  }

  /** Personelin iç notu (sitede görünmez). */
  aiDinle(oku: (l: AiIstek[]) => void, hata: (e: Error) => void) {
    return onSnapshot(query(collection(this.db, 'rehber_ai_istekleri'), orderBy('created_at', 'desc'), limit(20)), (s) => {
      oku(s.docs.map((d) => {
        const x = d.data();
        const durum = ['bekliyor', 'isleniyor', 'tamam', 'hata'].includes(x.durum) ? x.durum : 'bekliyor';
        return {
          id: d.id, ad: String(x.ad ?? ''), ipucu: String(x.ipucu ?? ''), durum, hata: String(x.hata ?? ''),
          mekanId: typeof x.mekan_id === 'string' ? x.mekan_id : '', gorsel: x.gorsel === true,
          isteyen: String(x.isteyen_ad ?? ''), zaman: x.guncellendi?.toDate?.() ?? x.created_at?.toDate?.() ?? null,
        };
      }));
    }, hata);
  }

  async aiIste(ad: string, ipucu: string) {
    const ben = this.oturum();
    await addDoc(collection(this.db, 'rehber_ai_istekleri'), {
      ad: ad.trim().slice(0, 120), ipucu: ipucu.trim().slice(0, 500), durum: 'bekliyor', hata: '',
      isteyen_uid: ben.uid, isteyen_ad: ben.ad.slice(0, 120), created_at: serverTimestamp(),
    });
  }

  aiSil(id: string) {
    return deleteDoc(doc(this.db, 'rehber_ai_istekleri', id));
  }

  async notOku(id: string) {
    const s = await getDoc(doc(this.db, 'rehber_notlari', id));
    const v = s.data()?.not;
    return typeof v === 'string' ? v : '';
  }
  async notKaydet(id: string, not: string) {
    if (!not.trim()) return deleteDoc(doc(this.db, 'rehber_notlari', id));
    await setDoc(doc(this.db, 'rehber_notlari', id), { not: not.slice(0, 4000), ...this.imza() });
  }
}

/** Seçilen görseli en çok 1600 px genişlikte WebP'ye çevirir; sınırın altına inene dek kaliteyi düşürür. */
export async function gorselHazirla(dosya: File): Promise<{ b64: string; en: number; boy: number }> {
  if (!/^image\/(png|jpeg|webp|avif|gif)$/.test(dosya.type)) throw new Error('Görsel JPG, PNG, WebP ya da AVIF olmalı.');
  if (dosya.size > 25 * 1024 * 1024) throw new Error('Görsel 25 MB’tan küçük olmalı.');
  const url = URL.createObjectURL(dosya);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    for (const [maks, kalite] of [[1600, 0.82], [1400, 0.75], [1200, 0.7], [1000, 0.65], [800, 0.6]] as const) {
      const o = Math.min(1, maks / (img.naturalWidth || maks));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round((img.naturalWidth || maks) * o));
      c.height = Math.max(1, Math.round((img.naturalHeight || maks) * o));
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      const veri = c.toDataURL('image/webp', kalite);
      if (!veri.startsWith('data:image/webp')) throw new Error('Tarayıcınız WebP üretemiyor; Chrome, Edge ya da Firefox ile deneyin.');
      const b64 = veri.split(',')[1] ?? '';
      if (b64.length <= GORSEL_SINIR) return { b64, en: c.width, boy: c.height };
    }
    throw new Error('Görsel küçültüldükten sonra da çok büyük; başka bir görsel deneyin.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
