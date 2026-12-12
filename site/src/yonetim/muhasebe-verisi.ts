import { ucretOku, type AcenteUcreti } from '../lib/acente-ucret';
import {
  addDoc, collection, deleteDoc, doc, getCountFromServer, onSnapshot, query, runTransaction,
  serverTimestamp, setDoc, where, type DocumentData, type Firestore,
} from 'firebase/firestore';
import type { Kullanici } from './tipler';

export type HareketTuru = 'gelir' | 'gider' | 'borc' | 'acente_borcu' | 'acente_tahsilati';
export type GiderTuru = 'diger' | 'vergi' | 'calisan';
export type Sozlesme = AcenteUcreti;
export type HareketGirdisi = {
  tur: HareketTuru;
  kategori: GiderTuru;
  acenteId: string;
  aciklama: string;
  tutar: number;
  tarih: string;
};
export type Hareket = HareketGirdisi & {
  id: string;
  odenen: number;
  ekleyenAd: string;
  guncelleyenAd: string;
};

function hareketOku(id: string, veri: DocumentData): Hareket {
  return {
    id, tur: veri.tur, kategori: veri.kategori, acenteId: veri.acente_id,
    aciklama: veri.aciklama, tutar: veri.tutar, tarih: veri.tarih,
    odenen: veri.odenen, ekleyenAd: veri.ekleyen_ad, guncelleyenAd: veri.guncelleyen_ad,
  };
}

export class MuhasebeVerisi {
  constructor(private db: Firestore, private oturum: () => Kullanici) {}

  sozlesmeDinle(acenteId: string, oku: (s: Sozlesme | null) => void, hata: (e: Error) => void) {
    return onSnapshot(doc(this.db, 'acente_ucretleri', acenteId), (b) => {
      const v = b.data();
      oku(ucretOku(v));
    }, hata);
  }

  async sozlesmeKaydet(acenteId: string, s: Sozlesme) {
    await setDoc(doc(this.db, 'acente_ucretleri', acenteId), {
      donem: s.donem, tutar: s.donem === 'yok' ? 0 : s.tutar, kisi_basi: s.kisiBasi, baslangic: s.baslangic, not: s.not,
      duzenleyen_uid: this.oturum().uid, zaman: serverTimestamp(),
    }).catch((e) => {
      if (String(e?.code ?? e).includes('permission')) throw new Error('Yeni ücret alanları için Firestore kuralı henüz açılmadı (bekleniyor).');
      throw e;
    });
  }

  hareketleriDinle(oku: (h: Hareket[]) => void, hata: (e: Error) => void, acenteId?: string) {
    const ana = collection(this.db, 'muhasebe_hareketleri');
    const kaynak = acenteId ? query(ana, where('acente_id', '==', acenteId)) : ana;
    return onSnapshot(kaynak, (s) => oku(s.docs.map((d) => hareketOku(d.id, d.data())).sort((a, b) => b.tarih.localeCompare(a.tarih))), hata);
  }

  private kayit(h: HareketGirdisi) {
    const ben = this.oturum();
    return {
      tur: h.tur, kategori: h.kategori, acente_id: h.acenteId, aciklama: h.aciklama, tutar: h.tutar, tarih: h.tarih,
      odenen: 0, ekleyen_uid: ben.uid, ekleyen_ad: ben.ad.slice(0, 120), olusturuldu: serverTimestamp(),
    };
  }

  async hareketEkle(h: HareketGirdisi) {
    await addDoc(collection(this.db, 'muhasebe_hareketleri'), this.kayit(h));
  }

  async donemBorcuEkle(acenteId: string, tarih: string) {
    const sozlesme = doc(this.db, 'acente_ucretleri', acenteId);
    await runTransaction(this.db, async (islem) => {
      const ucret = (await islem.get(sozlesme)).data();
      const u = ucretOku(ucret);
      if (!u || u.donem === 'yok' || !u.tutar) throw new Error('Önce aylık ya da yıllık paket ücretini kaydedin.');
      const donem = u.donem === 'yillik' ? tarih.slice(0, 4) : tarih.slice(0, 7);
      const hareket = doc(this.db, 'muhasebe_hareketleri', `acente_${acenteId}_${donem}`);
      if ((await islem.get(hareket)).exists()) throw new Error('Bu dönemin borcu daha önce kaydedilmiş.');
      islem.set(hareket, this.kayit({
        tur: 'acente_borcu', kategori: 'diger', acenteId,
        aciklama: `${donem} ${u.donem === 'yillik' ? 'yıllık' : 'aylık'} paket ücreti`, tutar: u.tutar, tarih,
      }));
    });
  }

  /** Kişi başı ücret için acentenin hacı (misafir) sayısı; acente panelindeki hesapla aynı kaynak. */
  async haciSayisi(acenteId: string) {
    const r = await getCountFromServer(query(collection(this.db, 'users'), where('agency_id', '==', acenteId), where('user_type', '==', 'misafir')));
    return r.data().count;
  }

  async hareketSil(id: string) {
    await deleteDoc(doc(this.db, 'muhasebe_hareketleri', id)).catch((e) => {
      if (String(e?.code ?? e).includes('permission')) throw new Error('Silme izni henüz açılmadı (Firestore kuralı bekleniyor).');
      throw e;
    });
  }

  async borcaOde(id: string, tutar: number) {
    const hareket = doc(this.db, 'muhasebe_hareketleri', id);
    const ben = this.oturum();
    await runTransaction(this.db, async (islem) => {
      const kayit = (await islem.get(hareket)).data();
      if (!kayit || kayit.tur !== 'borc') throw new Error('Borç kaydı bulunamadı.');
      if (tutar > kayit.tutar - kayit.odenen) throw new Error('Ödeme, kalan borcu aşamaz.');
      islem.update(hareket, {
        odenen: kayit.odenen + tutar, guncelleyen_uid: ben.uid, guncelleyen_ad: ben.ad.slice(0, 120), guncellendi: serverTimestamp(),
      });
    });
  }

}
