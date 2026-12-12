// Firebase kimlik modunda (PHP hizmeti yokken) hesap açma: uygulamadaki AuthAccountService.createIdAccount ile aynı.
// İkincil FirebaseApp'te `id<ID>@umrerehberim.app` + rastgele şifre; `login_ids/{ID}` = {uid}. users ve RTDB roles
// belgelerini çağıran yazar; yazamazsa `geriAl` ile Auth hesabı ve ID kaydı silinir (yarım hesap kalmaz).
import { deleteApp, initializeApp } from 'firebase/app';
import { createUserWithEmailAndPassword, deleteUser, initializeAuth, inMemoryPersistence, type User } from 'firebase/auth';
import { deleteDoc, doc, getDocFromServer, runTransaction, type Firestore } from 'firebase/firestore';
import { FIREBASE_WEB } from '../config';
import { girisEpostasi, KOK_ID } from './oturum';

export function guvenliSayi(sinir: number) {
  const deger = new Uint32Array(1);
  const ust = Math.floor(2 ** 32 / sinir) * sinir;
  do crypto.getRandomValues(deger);
  while (deger[0] >= ust);
  return deger[0] % sinir;
}

/** Harf + rakam, karışan karakterler yok (0/O, 1/l/I). */
export function sifreUret(uzunluk: number) {
  const harfler = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz';
  const rakamlar = '23456789';
  const tumu = harfler + rakamlar;
  const sifre = [harfler[guvenliSayi(harfler.length)], rakamlar[guvenliSayi(rakamlar.length)]];
  while (sifre.length < uzunluk) sifre.push(tumu[guvenliSayi(tumu.length)]);
  for (let i = sifre.length - 1; i > 0; i--) {
    const j = guvenliSayi(i + 1);
    [sifre[i], sifre[j]] = [sifre[j], sifre[i]];
  }
  return sifre.join('');
}

export type AcilanHesap = { uid: string; loginId: string; sifre: string; geriAl: () => Promise<void> };

/** Yeni Kullanıcı ID + şifreli Auth hesabı. Dönen nesnenin `kapat`ı ikincil uygulamayı kapatır (her durumda çağırın). */
export async function idHesabiAc(db: Firestore, sifreUzunlugu: number): Promise<AcilanHesap & { kapat: () => Promise<void> }> {
  const ikincil = initializeApp(FIREBASE_WEB, `hesap-${crypto.randomUUID()}`);
  const kapat = () => deleteApp(ikincil).catch(() => {});
  try {
    const auth = initializeAuth(ikincil, { persistence: inMemoryPersistence });
    const sifre = sifreUret(sifreUzunlugu);
    for (let i = 0; i < 8; i++) {
      const loginId = String(1_000_000 + guvenliSayi(9_000_000));
      if (loginId === KOK_ID) continue;
      const kayit = doc(db, 'login_ids', loginId);
      if ((await getDocFromServer(kayit)).exists()) continue;
      let kullanici: User;
      try {
        kullanici = (await createUserWithEmailAndPassword(auth, girisEpostasi(loginId), sifre)).user;
      } catch (e) {
        if ((e as { code?: string }).code === 'auth/email-already-in-use') continue;
        throw e;
      }
      try {
        await runTransaction(db, async (t) => {
          if ((await t.get(kayit)).exists()) throw new Error('Kullanıcı ID’si ayrılmış. Tekrar deneyin.');
          t.set(kayit, { uid: kullanici.uid });
        });
      } catch (e) {
        await deleteUser(kullanici).catch(() => {});
        throw e;
      }
      const geriAl = async () => {
        await Promise.allSettled([deleteDoc(kayit), deleteUser(kullanici)]);
      };
      return { uid: kullanici.uid, loginId, sifre, geriAl, kapat };
    }
    throw new Error('Kullanıcı ID’si ayrılamadı. Tekrar deneyin.');
  } catch (e) {
    await kapat();
    throw e;
  }
}
