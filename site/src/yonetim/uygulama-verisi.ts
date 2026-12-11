import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import { createUserWithEmailAndPassword, deleteUser, initializeAuth, inMemoryPersistence } from 'firebase/auth';
import { forceWebSockets, getDatabase, ref, remove, set } from 'firebase/database';
import {
  addDoc, collection, deleteDoc, doc, getDocFromServer, getDocsFromServer, onSnapshot, query,
  runTransaction, serverTimestamp, setDoc, updateDoc, where, type Firestore,
} from 'firebase/firestore';
import { FIREBASE_WEB, RTDB_URL } from '../config';

export interface AcenteAlanlari {
  name: string;
  description: string;
  phone: string;
  email: string;
  address: string;
  is_active: boolean;
}

export interface Acente extends AcenteAlanlari {
  id: string;
}

export interface Kisi {
  id: string;
  ad: string;
  rol: string;
  agencyId: string;
  loginId: string;
  bireysel: boolean;
  tasinabilir: boolean;
}

const metin = (v: unknown) => typeof v === 'string' ? v : '';
const acenteRolleri = ['misafir', 'acente_admin'];
const guvenliSayi = (sinir: number) => {
  const deger = new Uint32Array(1);
  const ust = Math.floor(2 ** 32 / sinir) * sinir;
  do crypto.getRandomValues(deger); while (deger[0] >= ust);
  return deger[0] % sinir;
};

function sifreUret() {
  const harfler = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz';
  const rakamlar = '23456789';
  const tumu = harfler + rakamlar;
  const sifre = [harfler[guvenliSayi(harfler.length)], rakamlar[guvenliSayi(rakamlar.length)]];
  while (sifre.length < 12) sifre.push(tumu[guvenliSayi(tumu.length)]);
  for (let i = sifre.length - 1; i > 0; i--) {
    const j = guvenliSayi(i + 1);
    [sifre[i], sifre[j]] = [sifre[j], sifre[i]];
  }
  return sifre.join('');
}

export class UygulamaVerisi {
  constructor(private db: Firestore, private app: FirebaseApp, private girisEpostasi: (id: string) => string) {}

  acenteleriDinle(cb: (a: Acente[]) => void, hata: (e: Error) => void) {
    return onSnapshot(collection(this.db, 'agencies'), (s) => cb(s.docs.flatMap((d) => {
      const x = d.data();
      if (x.demo_seed === true) return [];
      return [{
        id: d.id, name: metin(x.name), description: metin(x.description), address: metin(x.address),
        phone: metin(x.phone), email: metin(x.email), is_active: x.is_active === true,
      }];
    }).sort((a, b) => a.name.localeCompare(b.name, 'tr'))), hata);
  }

  kisileriDinle(cb: (k: Kisi[]) => void, hata: (e: Error) => void) {
    return onSnapshot(collection(this.db, 'users'), (s) => cb(s.docs.flatMap((d) => {
      const x = d.data();
      if (x.demo_seed === true) return [];
      const bireysel = x.account_kind === 'bireysel';
      return [{
        id: d.id, ad: metin(x.user_name), rol: metin(x.user_type), agencyId: metin(x.agency_id),
        loginId: metin(x.login_id), bireysel, tasinabilir: acenteRolleri.includes(x.user_type),
      }];
    }).sort((a, b) => a.ad.localeCompare(b.ad, 'tr'))), hata);
  }

  async acenteKaydet(alanlar: AcenteAlanlari, id?: string) {
    const veri = { ...alanlar, updated_at: serverTimestamp() };
    if (id) await updateDoc(doc(this.db, 'agencies', id), veri);
    else await addDoc(collection(this.db, 'agencies'), { ...veri, created_at: serverTimestamp() });
  }

  private async aktifAcente(id: string) {
    const belge = await getDocFromServer(doc(this.db, 'agencies', id));
    if (!belge.exists() || belge.data().demo_seed === true || belge.data().is_active !== true) {
      throw new Error('Aktif bir acente seçin.');
    }
  }

  private rolRef(uid: string) {
    forceWebSockets();
    return ref(getDatabase(this.app, RTDB_URL), `roles/${uid}`);
  }

  async kisiEkle(ad: string, tc: string, telefon: string, rol: string, agencyId: string) {
    if (!acenteRolleri.includes(rol)) throw new Error('Geçerli bir hesap türü seçin.');
    await this.aktifAcente(agencyId);
    const ayniTc = await getDocsFromServer(query(collection(this.db, 'users'), where('user_tc', '==', tc)));
    if (!ayniTc.empty) throw new Error('Bu T.C. kimlik numarasıyla kayıtlı bir profil var.');

    const ikincil = initializeApp(FIREBASE_WEB, `yonetim-kisi-${crypto.randomUUID()}`);
    const sifre = sifreUret();
    try {
      const auth = initializeAuth(ikincil, { persistence: inMemoryPersistence });
      for (let i = 0; i < 8; i++) {
        const loginId = String(1_000_000 + guvenliSayi(9_000_000));
        if (loginId === '1000146') continue;
        const rezervasyon = doc(this.db, 'login_ids', loginId);
        if ((await getDocFromServer(rezervasyon)).exists()) continue;

        const hesap = await createUserWithEmailAndPassword(auth, this.girisEpostasi(loginId), sifre).catch((e) => {
          if (e.code === 'auth/email-already-in-use') return null;
          throw e;
        });
        if (!hesap) continue;

        const uid = hesap.user.uid;
        let ayrildi = false;
        let rolYazildi = false;
        try {
          await runTransaction(this.db, async (islem) => {
            if ((await islem.get(rezervasyon)).exists()) throw new Error('Kullanıcı ID’si ayrılmış. Tekrar deneyin.');
            islem.set(rezervasyon, { uid });
          });
          ayrildi = true;
          await set(this.rolRef(uid), { role: rol, agencyId });
          rolYazildi = true;
          await setDoc(doc(this.db, 'users', uid), {
            user_name: ad, user_tc: tc, user_tel: telefon, user_type: rol, agency_id: agencyId, login_id: loginId,
            created_at: serverTimestamp(), updated_at: serverTimestamp(),
          });
          return { loginId, sifre };
        } catch (hata) {
          const temizlik = await Promise.allSettled([
            ...(rolYazildi ? [remove(this.rolRef(uid))] : []),
            ...(ayrildi ? [deleteDoc(rezervasyon)] : []),
            deleteUser(hesap.user),
          ]);
          if (temizlik.some((sonuc) => sonuc.status === 'rejected')) {
            throw new Error(`Hesap tamamlanamadı ve geri alma kesintiye uğradı. Firebase’de ${loginId} numaralı kaydı kontrol edin.`, { cause: hata });
          }
          throw hata;
        }
      }
      throw new Error('Kullanıcı ID’si ayrılamadı. Tekrar deneyin.');
    } finally {
      await deleteApp(ikincil);
    }
  }

  async acenteyeAta(kisi: Kisi, agencyId: string) {
    if (!kisi.tasinabilir || (!agencyId && !kisi.bireysel)) throw new Error('Bu hesap için geçerli bir acente seçin.');
    if (agencyId) await this.aktifAcente(agencyId);
    const profil = doc(this.db, 'users', kisi.id);
    const rol = this.rolRef(kisi.id);
    const katilim = doc(this.db, 'agency_link_requests', kisi.id);
    if (kisi.bireysel && agencyId && agencyId !== kisi.agencyId) {
      if (kisi.agencyId) throw new Error('Bireysel kullanıcı önce mevcut acentesinden ayrılmalıdır.');
      const talep = await getDocFromServer(katilim);
      if (talep.data()?.agency_id !== agencyId) throw new Error('Bu acente için kullanıcının mobil uygulamadan katılım talebi göndermesi gerekir.');
    }
    // Eski acentenin konum erişimini Firestore bağı değişmeden kaldır.
    if (kisi.agencyId) await remove(rol);
    await runTransaction(this.db, async (islem) => {
      const guncel = (await islem.get(profil)).data();
      if (!guncel || guncel.demo_seed === true || guncel.user_type !== kisi.rol
        || metin(guncel.agency_id) !== kisi.agencyId || (guncel.account_kind === 'bireysel') !== kisi.bireysel) {
        throw new Error('Kişi kaydı değişti. Güncel kayıttan tekrar deneyin.');
      }
      if (agencyId === kisi.agencyId) return;
      if (kisi.bireysel && agencyId) {
        const talep = await islem.get(katilim);
        if (talep.data()?.agency_id !== agencyId) throw new Error('Bu acente için geçerli katılım talebi bulunamadı.');
        islem.delete(katilim);
      }
      islem.update(profil, {
        agency_id: agencyId,
        mekke_seferi_id: null, mekke_otel_id: null, mekke_oda_id: null,
        medine_seferi_id: null, medine_otel_id: null, medine_oda_id: null,
        updated_at: serverTimestamp(),
      });
    });
    if (agencyId) {
      try {
        await set(rol, { role: kisi.rol, agencyId });
      } catch (hata) {
        throw new Error('Acente atandı. Konum erişimi güncellenemedi. Aynı acenteyi seçip tekrar kaydedin.', { cause: hata });
      }
    }
  }

  async kisiKaldir(kisi: Kisi) {
    if (!kisi.tasinabilir || kisi.bireysel) throw new Error('Bu hesap bu ekrandan kaldırılamaz.');
    const profil = doc(this.db, 'users', kisi.id);
    await remove(this.rolRef(kisi.id));
    await runTransaction(this.db, async (islem) => {
      const guncel = (await islem.get(profil)).data();
      if (!guncel) return;
      if (guncel.demo_seed === true || guncel.account_kind === 'bireysel' || guncel.user_type !== kisi.rol
        || metin(guncel.agency_id) !== kisi.agencyId) throw new Error('Kişi kaydı değişti. Güncel kayıttan tekrar deneyin.');
      islem.delete(profil);
    });
  }
}
