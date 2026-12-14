import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import { createUserWithEmailAndPassword, deleteUser, getAuth, initializeAuth, inMemoryPersistence } from 'firebase/auth';
import { forceWebSockets, getDatabase, onValue, ref, remove, set } from 'firebase/database';
import {
  addDoc, collection, deleteDoc, doc, getDocFromServer, getDocsFromServer, limit, onSnapshot, query,
  runTransaction, serverTimestamp, setDoc, updateDoc, where, Timestamp, type Firestore, type FirestoreError,
} from 'firebase/firestore';
import { API_HAZIR, API_URL, FIREBASE_WEB, RTDB_URL } from '../config';
import type { Rol } from './tipler';
import { slugHatasi } from '../lib/acente-giris';

const yonetim: Rol[] = ['super_admin', 'yonetici'];
const personel: Rol[] = [...yonetim, 'destek', 'muhasebe'];
export interface MobilListeTanimi {
  ad: string;
  roller: Rol[];
  basliklar: string[];
  alanlar: string[];
}

export const MOBIL_LISTELER = {
  trips: { ad: 'Seferler', roller: yonetim, basliklar: ['Sefer', 'Konum', 'Başlangıç', 'Bitiş'], alanlar: ['name', 'location', 'start_date', 'end_date'] },
  hotels: { ad: 'Oteller', roller: yonetim, basliklar: ['Otel', 'Şehir', 'Adres', 'Kapasite'], alanlar: ['name', 'city', 'address', 'capacity'] },
  rooms: { ad: 'Odalar', roller: yonetim, basliklar: ['Oda numarası', 'Kapasite'], alanlar: ['room_number', 'capacity'] },
  events: { ad: 'Etkinlikler', roller: yonetim, basliklar: ['Etkinlik', 'Tarih', 'Saat'], alanlar: ['title', 'date', 'time'] },
  notifications: { ad: 'Duyurular', roller: yonetim, basliklar: ['Duyuru', 'Mesaj', 'Tarih'], alanlar: ['title', 'message', 'created_at'] },
  currencies: { ad: 'Kurlar', roller: yonetim, basliklar: ['Para birimi', 'Değer'], alanlar: ['name', 'value'] },
  shops: { ad: 'Anlaşmalı işletmeler', roller: ['super_admin', 'muhasebe'], basliklar: ['İşletme', 'Şehir', 'Kategori', 'Aktif'], alanlar: ['name', 'city', 'category', 'is_active'] },
  mekke_prayer_times: { ad: 'Mekke namaz vakitleri', roller: personel, basliklar: ['Tarih', 'İmsak', 'Güneş', 'Öğle', 'İkindi', 'Akşam', 'Yatsı'], alanlar: ['date', 'imsak', 'gunes', 'ogle', 'ikindi', 'aksam', 'yatsi'] },
  medine_prayer_times: { ad: 'Medine namaz vakitleri', roller: personel, basliklar: ['Tarih', 'İmsak', 'Güneş', 'Öğle', 'İkindi', 'Akşam', 'Yatsı'], alanlar: ['date', 'imsak', 'gunes', 'ogle', 'ikindi', 'aksam', 'yatsi'] },
} satisfies Record<string, MobilListeTanimi>;
export type MobilListe = keyof typeof MOBIL_LISTELER;
const tarihBicimi = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Asia/Riyadh' });

function hucreMetni(deger: unknown) {
  if (deger instanceof Timestamp) return tarihBicimi.format(deger.toDate());
  if (typeof deger === 'boolean') return deger ? 'Evet' : 'Hayır';
  if (typeof deger === 'number' || typeof deger === 'string') return String(deger);
  return '';
}

export interface AcenteAlanlari {
  name: string;
  description: string;
  phone: string;
  email: string;
  address: string;
  is_active: boolean;
  /** Acente logosu, öneksiz PNG base64 (en çok 256 px). Acente paneli girişinde KASVİA'nın yanında. */
  logo_base64: string;
  /** Acenteye özel giriş adresi (kasvia.app/<giris_slug>/); boşsa yok. Herkese açık kopya: acente_girisleri/{slug}. */
  giris_slug: string;
}

export interface Acente extends AcenteAlanlari {
  id: string;
  demo: boolean;
}

export interface Kisi {
  id: string;
  ad: string;
  rol: string;
  agencyId: string;
  loginId: string;
  bireysel: boolean;
  demo: boolean;
  devreDisi: boolean;
  telefon: string;
  eposta: string;
  tasinabilir: boolean;
  /** Kendi Google/Apple hesabıyla katılan kişi konum paylaşımına izin vermediyse false (uygulamadaki kural). */
  konumIzni: boolean;
}

const adSirasi = new Intl.Collator('tr', { numeric: true, sensitivity: 'base' });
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

  mobilListeyiDinle(liste: MobilListe, cb: (satirlar: string[][], onbellekten: boolean) => void, hata: (e: FirestoreError) => void) {
    const { alanlar } = MOBIL_LISTELER[liste];
    return onSnapshot(collection(this.db, liste), { includeMetadataChanges: true }, (s) => {
      const satirlar = s.docs.flatMap((d) => {
        const veri = d.data();
        return [[...alanlar.map((alan) => hucreMetni(veri[alan])), veri.demo_seed === true ? 'Deneme' : 'Normal']];
      });
      satirlar.sort((a, b) => a[0].localeCompare(b[0], 'tr', { numeric: true }));
      cb(satirlar, s.metadata.fromCache);
    }, hata);
  }

  acenteleriDinle(cb: (a: Acente[]) => void, hata: (e: Error) => void) {
    return onSnapshot(collection(this.db, 'agencies'), (s) => cb(s.docs.flatMap((d) => {
      const x = d.data();
      return [{
        id: d.id, demo: x.demo_seed === true, name: metin(x.name), description: metin(x.description), address: metin(x.address),
        phone: metin(x.phone), email: metin(x.email), is_active: x.is_active === true, logo_base64: metin(x.logo_base64), giris_slug: metin(x.giris_slug),
      }];
    }).sort((a, b) => a.name.localeCompare(b.name, 'tr'))), hata);
  }

  kisileriDinle(cb: (k: Kisi[]) => void, hata: (e: Error) => void, acenteId?: string) {
    const kisiler = collection(this.db, 'users');
    const kaynak = acenteId ? query(kisiler, where('agency_id', '==', acenteId)) : kisiler;
    return onSnapshot(kaynak, (s) => cb(s.docs.flatMap((d) => {
      const x = d.data();
      const bireysel = x.account_kind === 'bireysel';
      return [{
        id: d.id, ad: metin(x.user_name).trim(), rol: metin(x.user_type), agencyId: metin(x.agency_id),
        loginId: metin(x.login_id), bireysel, demo: x.demo_seed === true, devreDisi: x.disabled === true, tasinabilir: acenteRolleri.includes(x.user_type),
        telefon: metin(x.user_tel), eposta: metin(x.email), konumIzni: !bireysel || x.location_consent === true,
      }];
    }).sort((a, b) => Number(!a.ad) - Number(!b.ad) || adSirasi.compare(a.ad, b.ad) || a.id.localeCompare(b.id))), hata);
  }

  async acenteKaydet(alanlar: AcenteAlanlari, id?: string) {
    const slug = alanlar.giris_slug.trim();
    const hata = slugHatasi(slug);
    if (hata) throw new Error(hata);
    // Adres başka acentede mi? (acente_girisleri herkese açık okunur; kurallar yazmayı isGlobal ile sınırlar)
    if (slug) {
      const var_ = await getDocFromServer(doc(this.db, 'acente_girisleri', slug));
      if (var_.exists() && var_.data().agency_id !== id) throw new Error(`"${slug}" giriş adresi başka bir acentede kullanılıyor.`);
    }
    const eski = id ? (await getDocFromServer(doc(this.db, 'agencies', id))).data()?.giris_slug : '';
    const veri = { ...alanlar, giris_slug: slug, updated_at: serverTimestamp() };
    let acenteId = id;
    if (id) await updateDoc(doc(this.db, 'agencies', id), veri);
    else acenteId = (await addDoc(collection(this.db, 'agencies'), { ...veri, created_at: serverTimestamp() })).id;
    if (typeof eski === 'string' && eski && eski !== slug) await deleteDoc(doc(this.db, 'acente_girisleri', eski)).catch(() => {});
    if (slug) await this.girisYaz(slug, acenteId!, alanlar.name, alanlar.logo_base64, alanlar.is_active);
  }

  /** Acenteye özel giriş sayfasının herkese açık kopyası (yalnız ad + logo). Site derlemesi /<slug>/ sayfasını buradan üretir. */
  private async girisYaz(slug: string, acenteId: string, ad: string, logo: string, aktif: boolean) {
    await setDoc(doc(this.db, 'acente_girisleri', slug), {
      agency_id: acenteId,
      ad: ad.trim().slice(0, 120),
      logo_base64: logo,
      aktif,
      updated_at: serverTimestamp(),
      updated_by_uid: getAuth(this.app).currentUser?.uid ?? '',
    });
  }

  async acenteDurumuDegistir(id: string, aktif: boolean) {
    await updateDoc(doc(this.db, 'agencies', id), { is_active: aktif, updated_at: serverTimestamp() });
    const d = (await getDocFromServer(doc(this.db, 'agencies', id))).data();
    const slug = typeof d?.giris_slug === 'string' ? d.giris_slug : '';
    if (slug) await this.girisYaz(slug, id, String(d?.name ?? ''), String(d?.logo_base64 ?? ''), aktif);
  }

  async acenteSil(acente: Acente) {
    const belge = doc(this.db, 'agencies', acente.id);
    const guncel = await getDocFromServer(belge);
    if (!guncel.exists()) return;
    if (guncel.data().is_active === true) throw new Error('Silmeden önce acenteyi pasife alın.');
    const koleksiyonlar = [
      'users', 'trips', 'hotels', 'rooms', 'events', 'currencies', 'notifications', 'trip_managers',
      'shops', 'telsiz', 'agency_codes', 'agency_link_requests', 'agency_messages', 'muhasebe_hareketleri',
    ];
    const [ucret, ...baglilar] = await Promise.all([
      getDocFromServer(doc(this.db, 'acente_ucretleri', acente.id)),
      ...koleksiyonlar.map((ad) => getDocsFromServer(query(collection(this.db, ad), where(ad === 'muhasebe_hareketleri' ? 'acente_id' : 'agency_id', '==', acente.id), limit(1)))),
    ]);
    if (ucret.exists() || baglilar.some((sonuc) => !sonuc.empty)) {
      throw new Error('Bu acenteye bağlı kayıt var. Bağlı kayıtları taşımadan veya kaldırmadan acente silinemez.');
    }
    await runTransaction(this.db, async (islem) => {
      const son = await islem.get(belge);
      if (son.data()?.is_active === true) throw new Error('Acente yeniden etkinleştirildi.');
      if (son.exists()) islem.delete(belge);
    });
    if (acente.giris_slug) await deleteDoc(doc(this.db, 'acente_girisleri', acente.giris_slug)).catch(() => {});
  }

  konumuDinle(kisi: Kisi, cb: (koordinat: { enlem: number; boylam: number; zaman: Date; dogruluk?: number } | null) => void, hata: (e: Error) => void) {
    if (!kisi.agencyId) {
      cb(null);
      return () => {};
    }
    forceWebSockets();
    const konum = ref(getDatabase(this.app, RTDB_URL), `locations/${kisi.agencyId}/${kisi.id}`);
    let konumuKapat: (() => void) | undefined;
    const profiliKapat = onSnapshot(doc(this.db, 'users', kisi.id), { includeMetadataChanges: true }, (profil) => {
      const veri = profil.data();
      if (profil.metadata.fromCache || !veri || veri.agency_id !== kisi.agencyId || veri.disabled === true
        || (veri.account_kind === 'bireysel' && veri.location_consent !== true)) {
        konumuKapat?.();
        konumuKapat = undefined;
        cb(null);
        return;
      }
      konumuKapat ??= onValue(konum, (sonuc) => {
        const { latitude, longitude, timestamp, accuracy } = sonuc.val() ?? {};
        if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 || !Number.isFinite(longitude)
          || Math.abs(longitude) > 180 || !Number.isFinite(timestamp) || timestamp <= 0 || timestamp > Date.now() + 300000) {
          cb(null);
          return;
        }
        cb({ enlem: latitude, boylam: longitude, zaman: new Date(timestamp),
          dogruluk: Number.isFinite(accuracy) && accuracy >= 0 ? accuracy : undefined });
      }, hata);
    }, (e) => {
      konumuKapat?.();
      hata(e);
    });
    return () => {
      profiliKapat();
      konumuKapat?.();
    };
  }

  private async aktifAcente(id: string) {
    const belge = await getDocFromServer(doc(this.db, 'agencies', id));
    if (!belge.exists() || belge.data().is_active !== true) {
      throw new Error('Aktif bir acente seçin.');
    }
    return belge.data();
  }

  private rolRef(uid: string) {
    forceWebSockets();
    return ref(getDatabase(this.app, RTDB_URL), `roles/${uid}`);
  }

  /** ilk_sifreler/{uid}: personel giriş bilgisini sonradan gönderebilsin. Kural yoksa sessizce geçilir. */
  private ilkSifreYaz(uid: string, agencyId: string, rol: string, loginId: string, sifre: string) {
    return setDoc(doc(this.db, 'ilk_sifreler', uid), { agency_id: agencyId, user_type: rol, login_id: loginId, sifre, created_at: serverTimestamp() })
      .catch(() => {});
  }

  /** Kayıtlı ilk şifre; yoksa null. İzin yoksa hata fırlatır. */
  async ilkSifre(uid: string): Promise<string | null> {
    const s = await getDocFromServer(doc(this.db, 'ilk_sifreler', uid));
    const v = s.data()?.sifre;
    return typeof v === 'string' ? v : null;
  }

  /** `yerine`: giriş bilgisi yenilenirken değiştirilen eski hesap (aynı T.C. onda kayıtlı olabilir). */
  async kisiEkle(ad: string, tc: string, telefon: string, rol: string, agencyId: string, yerine?: string) {
    if (!acenteRolleri.includes(rol)) throw new Error('Geçerli bir hesap türü seçin.');
    const acente = await this.aktifAcente(agencyId);
    const ayniTc = await getDocsFromServer(query(collection(this.db, 'users'), where('user_tc', '==', tc)));
    if (ayniTc.docs.some((d) => d.id !== yerine)) throw new Error('Bu T.C. kimlik numarasıyla kayıtlı bir profil var.');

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
            ...(acente.demo_seed === true ? { demo_seed: true } : {}),
            created_at: serverTimestamp(), updated_at: serverTimestamp(),
          });
          await this.ilkSifreYaz(uid, agencyId, rol, loginId, sifre);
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
      if (!guncel || (guncel.demo_seed === true) !== kisi.demo || guncel.user_type !== kisi.rol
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

  /**
   * Acente yetkilisine yeni giriş bilgisi. PHP hizmeti (umre-api) hazırsa aynı Kullanıcı ID'ye yeni şifre
   * (/v1/admin/reset-secret). Değilse tarayıcı başka hesabın şifresini değiştiremediği için: aynı ad/T.C./telefonla
   * yeni hesap açılır, eski profil kaldırılır (eski ID ile giriş artık panele/uygulamaya açılmaz).
   */
  async girisBilgisiYenile(kisi: Kisi): Promise<{ loginId: string; sifre: string; yeniHesap: boolean }> {
    if (kisi.rol !== 'acente_admin' || kisi.bireysel) throw new Error('Yalnız acente yetkilisi hesabının giriş bilgisi buradan yenilenir.');
    if (API_HAZIR) {
      const token = await getAuth(this.app).currentUser!.getIdToken();
      const r = await fetch(`${API_URL}/v1/admin/reset-secret`, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ uid: kisi.id }),
      });
      const j = (await r.json().catch(() => ({}))) as { login_id?: string; secret?: string; error?: { message?: string } };
      if (!r.ok || !j.login_id || !j.secret) throw new Error(j.error?.message || 'Şifre sıfırlanamadı.');
      await this.ilkSifreYaz(kisi.id, kisi.agencyId, kisi.rol, j.login_id, j.secret);
      return { loginId: j.login_id, sifre: j.secret, yeniHesap: false };
    }
    const eski = (await getDocFromServer(doc(this.db, 'users', kisi.id))).data();
    if (!eski) throw new Error('Kişi kaydı bulunamadı.');
    const tc = metin(eski.user_tc);
    if (!/^[1-9][0-9]{10}$/.test(tc)) throw new Error('Bu hesabın T.C. kimlik numarası kayıtlı değil; yeni yetkili hesabı oluşturun.');
    const yeni = await this.kisiEkle(metin(eski.user_name).trim() || kisi.ad, tc, metin(eski.user_tel), 'acente_admin', kisi.agencyId, kisi.id);
    await this.kisiKaldir(kisi);
    return { ...yeni, yeniHesap: true };
  }

  async kisiKaldir(kisi: Kisi) {
    if (!kisi.tasinabilir || kisi.bireysel) throw new Error('Bu hesap bu ekrandan kaldırılamaz.');
    const profil = doc(this.db, 'users', kisi.id);
    await remove(this.rolRef(kisi.id));
    await runTransaction(this.db, async (islem) => {
      const guncel = (await islem.get(profil)).data();
      if (!guncel) return;
      if ((guncel.demo_seed === true) !== kisi.demo || guncel.account_kind === 'bireysel' || guncel.user_type !== kisi.rol
        || metin(guncel.agency_id) !== kisi.agencyId) throw new Error('Kişi kaydı değişti. Güncel kayıttan tekrar deneyin.');
      islem.delete(profil);
    });
    // Profil silindikten sonra (kural: kullanıcı belgesi yokken) giriş ID kaydı ve rehber atamaları da silinir.
    if (kisi.loginId) await deleteDoc(doc(this.db, 'login_ids', kisi.loginId)).catch(() => {});
    await deleteDoc(doc(this.db, 'ilk_sifreler', kisi.id)).catch(() => {});
    if (kisi.rol === 'rehber') await remove(ref(getDatabase(this.app, RTDB_URL), `guide_assignments/${kisi.id}`)).catch(() => {});
  }
}
