// Acente paneli canlı veri katmanı: acente admininin oturumu, yalnız kendi acentesi (agency_id).
// Kurallar (uygulama deposu firestore.rules) acente adminine yalnız where('agency_id', '==', <acentem>) içeren liste
// sorgularını açar; yazmalarda agency_id daima kendi acentesi. Rehber şeması: uygulama deposu tool/REHBER_SEMA.md.
// Katılım kodu/talebi uygulamadaki acente_katilim_service.dart ile aynı. Plan: docs/PANEL_PLAN.md
import { ucretOku } from '../lib/acente-ucret';
import { forceWebSockets, getDatabase, onValue, ref, remove, set } from 'firebase/database';
import {
  addDoc, collection, deleteDoc, deleteField, doc, getCountFromServer, getDoc, getDocs, onSnapshot, query,
  runTransaction, serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch, type DocumentData, type Firestore,
} from 'firebase/firestore';
import { RTDB_URL } from '../config';
import { guvenliSayi, idHesabiAc } from '../panel-ortak/hesap';
import { cikisYap, firebaseKur, girisYap, oturumDinle, type BeklenenAcente, type GirisHatasi, type OturumKisi } from '../panel-ortak/oturum';
import type {
  AcenteHareket, Atama, Konum, Durum, EtkinlikGirdisi, GirisBilgisi, KatilimKodu, Kisi, KisiGirdisi, Konaklama, OdaGirdisi, OtelGirdisi,
  SeferGirdisi, Sehir,
} from './tipler';

export type AcenteBilgi = { ad: string; telefon: string; eposta: string; adres: string; logo: string; demo: boolean };
export type AcenteOzet = { haci: number | null; sefer: number | null; otel: number | null };

export interface AcenteVeri {
  oturum(cb: (k: OturumKisi | null, hata?: GirisHatasi) => void): void;
  girisYap(loginId: string, sifre: string): Promise<void>;
  cikis(): Promise<void>;
  acente(): Promise<AcenteBilgi | null>;
  /** Tüm koleksiyonları canlı dinler; dönen işlev dinlemeyi bırakır. */
  dinle(cb: (d: Durum) => void): () => void;
  kisiEkle(tur: 'misafir' | 'rehber', g: KisiGirdisi): Promise<GirisBilgisi>;
  kisiGuncelle(k: Kisi, g: KisiGirdisi): Promise<void>;
  kisiSil(k: Kisi): Promise<void>;
  /** Yeni giriş bilgisi (sunucu yokken: aynı bilgilerle yeni hesap, eski kaldırılır; atamalar taşınır). */
  yeniGiris(k: Kisi): Promise<GirisBilgisi>;
  /** ilk_sifreler: hesap açılırken üretilen şifre (uid → şifre). Kural yoksa / okunamazsa hata fırlatır. */
  ilkSifreler(): Promise<Map<string, string>>;
  /** RTDB locations/{acente}: uid → son konum. */
  konumlariDinle(cb: (m: Map<string, Konum>) => void, hata: (e: Error) => void): () => void;
  seferKaydet(g: SeferGirdisi, id?: string): Promise<string>;
  seferSil(id: string): Promise<void>;
  otelKaydet(g: OtelGirdisi, id?: string): Promise<string>;
  otelSil(id: string): Promise<void>;
  odaKaydet(g: OdaGirdisi, id?: string): Promise<string>;
  odaSil(id: string): Promise<void>;
  odayaYerlestir(kisiId: string, sehir: Sehir, k: Konaklama): Promise<void>;
  etkinlikKaydet(g: EtkinlikGirdisi, id?: string): Promise<void>;
  etkinlikSil(id: string): Promise<void>;
  rehberAta(seferId: string, rehberUid: string, atanmis: boolean): Promise<void>;
  sosGordum(id: string): Promise<void>;
  sosCozuldu(id: string): Promise<void>;
  talepOnayla(uid: string): Promise<void>;
  talepReddet(uid: string): Promise<void>;
  kodUret(sureSaat: number, not: string): Promise<string>;
  kodSil(kod: string): Promise<void>;
}

const str = (v: unknown) => (typeof v === 'string' ? v : '');
const sayi = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const tarih = (v: unknown) => (v instanceof Timestamp ? v.toDate() : null);
const sehir = (v: unknown): Sehir => (str(v).toLocaleLowerCase('tr') === 'medine' ? 'Medine' : 'Mekke');
const konak = (d: DocumentData, s: 'mekke' | 'medine'): Konaklama => ({ sefer: str(d[`${s}_seferi_id`]), otel: str(d[`${s}_otel_id`]), oda: str(d[`${s}_oda_id`]) });
const bosaNull = (v: string) => (v ? v : null);
const KOD_HARFLERI = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const BOS_KONAK = { sefer: '', otel: '', oda: '' };

function kisiOku(id: string, d: DocumentData): Kisi {
  return {
    id, ad: str(d.user_name), tur: str(d.user_type), loginId: str(d.login_id), telefon: str(d.user_tel), tc: str(d.user_tc),
    cinsiyet: str(d.cinsiyet), dogum: str(d.dogum_tarihi), bireysel: d.account_kind === 'bireysel', rehberUid: str(d.rehber_uid),
    mekke: konak(d, 'mekke'), medine: konak(d, 'medine'), sonAktif: tarih(d.last_active_at) ?? tarih(d.updated_at),
    konumIzni: d.account_kind !== 'bireysel' || d.location_consent === true,
  };
}

function konaklamaAlanlari(g: Pick<KisiGirdisi, 'mekke' | 'medine'>) {
  return {
    mekke_seferi_id: bosaNull(g.mekke.sefer), mekke_otel_id: bosaNull(g.mekke.otel), mekke_oda_id: bosaNull(g.mekke.oda),
    medine_seferi_id: bosaNull(g.medine.sefer), medine_otel_id: bosaNull(g.medine.otel), medine_oda_id: bosaNull(g.medine.oda),
  };
}

export class FirebaseAcenteVeri implements AcenteVeri {
  private fb = firebaseKur('acente');
  private ben: OturumKisi | null = null;
  private sonDurum: Durum | null = null;
  private demoAcente = false;
  private acenteAd = '';
  /** Acenteye özel giriş sayfasında o acente (başka acentenin yetkilisi giremez). */
  constructor(private beklenen?: BeklenenAcente) {}

  oturum(cb: (k: OturumKisi | null, hata?: GirisHatasi) => void) {
    oturumDinle(this.fb.auth, this.fb.db, 'acente', (k, hata) => {
      this.ben = k;
      cb(k, hata);
    }, this.beklenen);
  }
  girisYap(loginId: string, sifre: string) {
    return girisYap(this.fb.auth, loginId, sifre);
  }
  cikis() {
    return cikisYap(this.fb.auth);
  }
  private get db(): Firestore {
    return this.fb.db;
  }
  private get acenteId() {
    if (!this.ben?.agencyId) throw new Error('Oturum yok');
    return this.ben.agencyId;
  }
  private rtdb() {
    forceWebSockets();
    return getDatabase(this.fb.app, RTDB_URL);
  }

  async acente() {
    const s = await getDoc(doc(this.db, 'agencies', this.acenteId));
    if (!s.exists()) return null;
    const d = s.data();
    this.demoAcente = d.demo_seed === true;
    this.acenteAd = str(d.name);
    return { ad: str(d.name), telefon: str(d.phone), eposta: str(d.email), adres: str(d.address), logo: str(d.logo_base64), demo: this.demoAcente };
  }

  /** Sayım sorgusu belge okumaz; liste ekranları açılmadan genel bakış için. */
  async ozet(): Promise<AcenteOzet> {
    const say = (kol: string, ...ek: ReturnType<typeof where>[]) =>
      getCountFromServer(query(collection(this.db, kol), where('agency_id', '==', this.acenteId), ...ek)).then((r) => r.data().count).catch(() => null);
    const [haci, sefer, otel] = await Promise.all([say('users', where('user_type', '==', 'misafir')), say('trips'), say('hotels')]);
    return { haci, sefer, otel };
  }

  dinle(cb: (d: Durum) => void) {
    const A = this.acenteId;
    const d: Durum = {
      kisiler: [], seferler: [], oteller: [], odalar: [], etkinlikler: [], sos: [], talepler: [], atamalar: [], kodlar: [],
      ucret: undefined, hareketler: [], hatalar: [], yuklendi: false,
    };
    const bekleyen = new Set<string>();
    let zamanlayici = 0;
    const yay = () => {
      clearTimeout(zamanlayici);
      zamanlayici = window.setTimeout(() => {
        d.yuklendi = bekleyen.size === 0;
        this.sonDurum = { ...d };
        cb(this.sonDurum);
      }, 40);
    };
    const tamam = (ad: string) => {
      bekleyen.delete(ad);
      d.hatalar = d.hatalar.filter((h) => h !== ad);
      yay();
    };
    const hata = (ad: string) => () => {
      bekleyen.delete(ad);
      if (!d.hatalar.includes(ad)) d.hatalar = [...d.hatalar, ad];
      yay();
    };
    const kaynak = <T,>(ad: string, kol: string, ek: ReturnType<typeof where>[], oku: (id: string, x: DocumentData) => T | null, ata: (l: T[]) => void, alan = 'agency_id') => {
      bekleyen.add(ad);
      return onSnapshot(query(collection(this.db, kol), where(alan, '==', A), ...ek), (s) => {
        ata(s.docs.map((b) => oku(b.id, b.data())).filter((x): x is T => x !== null));
        tamam(ad);
      }, hata(ad));
    };
    bekleyen.add('ucret');
    const bitir = [
      kaynak('kisiler', 'users', [], kisiOku, (l) => (d.kisiler = l.sort((a, b) => a.ad.localeCompare(b.ad, 'tr')))),
      kaynak('seferler', 'trips', [], (id, x) => ({ id, ad: str(x.name), yer: sehir(x.location), not: str(x.note), baslangic: tarih(x.start_date), bitis: tarih(x.end_date) }),
        (l) => (d.seferler = l.sort((a, b) => (a.baslangic?.getTime() ?? 0) - (b.baslangic?.getTime() ?? 0)))),
      kaynak('oteller', 'hotels', [], (id, x) => ({
        id, ad: str(x.name), sehir: sehir(x.city), adres: str(x.address), telefon: str(x.phone), kapasite: sayi(x.capacity), seferId: str(x.trip_id),
        lat: typeof x.lat === 'number' ? x.lat : null, lng: typeof x.lng === 'number' ? x.lng : null,
      }), (l) => (d.oteller = l.sort((a, b) => a.ad.localeCompare(b.ad, 'tr')))),
      kaynak('odalar', 'rooms', [], (id, x) => ({ id, otelId: str(x.hotel_id), no: str(x.room_number), kapasite: sayi(x.capacity), cinsiyet: str(x.gender), not: str(x.note) }),
        (l) => (d.odalar = l.sort((a, b) => a.no.localeCompare(b.no, 'tr', { numeric: true })))),
      kaynak('etkinlikler', 'events', [], (id, x) => ({ id, baslik: str(x.title), aciklama: str(x.description), tarih: tarih(x.date), saat: str(x.time) || '09:00', sure: sayi(x.duration), seferId: str(x.trip_id) || null }),
        (l) => (d.etkinlikler = l.sort((a, b) => (a.tarih?.getTime() ?? 0) - (b.tarih?.getTime() ?? 0) || a.saat.localeCompare(b.saat)))),
      kaynak('sos', 'sos_alerts', [where('status', '==', 'active')], (id, x) => ({
        id, uid: str(x.uid), ad: str(x.user_name), telefon: str(x.user_tel), seferAd: str(x.trip_name), otelAd: str(x.hotel_name),
        lat: typeof x.latitude === 'number' ? x.latitude : null, lng: typeof x.longitude === 'number' ? x.longitude : null, zaman: tarih(x.created_at), gordu: str(x.acked_by_name),
      }), (l) => (d.sos = l.sort((a, b) => (b.zaman?.getTime() ?? 0) - (a.zaman?.getTime() ?? 0)))),
      kaynak('talepler', 'agency_link_requests', [], (id, x) => ({ uid: id, ad: str(x.user_name), eposta: str(x.email), telefon: str(x.phone), cinsiyet: str(x.gender), zaman: tarih(x.created_at), kod: str(x.code) }),
        (l) => (d.talepler = l)),
      kaynak('atamalar', 'trip_managers', [], (id, x): Atama => ({ id, seferId: str(x.trip_id), rehberUid: str(x.user_id) }), (l) => (d.atamalar = l)),
      kaynak('kodlar', 'agency_codes', [], (id, x): KatilimKodu | null => {
        const bitis = tarih(x.expires_at);
        return bitis && bitis.getTime() < Date.now() ? null : { kod: id, not: str(x.note), bitis };
      }, (l) => (d.kodlar = l.sort((a, b) => (b.bitis?.getTime() ?? 0) - (a.bitis?.getTime() ?? 0)))),
      // KASVİA'ya ödenecek: ücret ve tahsilatlar (yönetimdeki acente muhasebesiyle aynı belgeler).
      onSnapshot(doc(this.db, 'acente_ucretleri', A), (s) => {
        const x = s.data();
        d.ucret = ucretOku(x);
        tamam('ucret');
      }, () => {
        d.ucret = undefined;
        hata('ucret')();
      }),
      kaynak('hareketler', 'muhasebe_hareketleri', [where('tur', 'in', ['acente_borcu', 'acente_tahsilati'])],
        (id, x): AcenteHareket => ({ id, tur: x.tur === 'acente_borcu' ? 'acente_borcu' : 'acente_tahsilati', tutar: sayi(x.tutar), tarih: str(x.tarih), aciklama: str(x.aciklama) }),
        (l) => (d.hareketler = l.sort((a, b) => b.tarih.localeCompare(a.tarih))), 'acente_id'),
    ];
    return () => {
      clearTimeout(zamanlayici);
      bitir.forEach((f) => f());
    };
  }

  // ------------------------------------------------------------------ kişiler (hacı, rehber)
  async kisiEkle(tur: 'misafir' | 'rehber', g: KisiGirdisi): Promise<GirisBilgisi> {
    const { loginId, sifre } = await this.hesapAc(tur, g);
    return { loginId, sifre };
  }

  private async hesapAc(tur: 'misafir' | 'rehber', g: KisiGirdisi, yerine?: string): Promise<GirisBilgisi & { uid: string }> {
    const A = this.acenteId;
    if (g.tc) {
      const ayni = await getDocs(query(collection(this.db, 'users'), where('agency_id', '==', A), where('user_tc', '==', g.tc)));
      if (ayni.docs.some((x) => x.id !== yerine)) throw new Error('Bu T.C. kimlik numarasıyla acentenizde kayıtlı bir kişi var.');
    }
    if (!this.acenteAd) await this.acente().catch(() => null);
    const hesap = await idHesabiAc(this.db, tur === 'misafir' ? 8 : 10);
    try {
      try {
        await setDoc(doc(this.db, 'users', hesap.uid), {
          user_name: g.ad, user_tc: g.tc, user_tel: g.telefon, user_type: tur, agency_id: A, login_id: hesap.loginId,
          ...(g.cinsiyet ? { cinsiyet: g.cinsiyet } : {}), ...(g.dogum ? { dogum_tarihi: g.dogum } : {}),
          ...(tur === 'misafir' ? { ...konaklamaAlanlari(g), ...(g.rehberUid ? { rehber_uid: g.rehberUid } : {}) } : {}),
          ...(this.demoAcente ? { demo_seed: true } : {}),
          created_at: serverTimestamp(), updated_at: serverTimestamp(),
        });
      } catch (e) {
        await hesap.geriAl();
        throw e;
      }
      // İlk şifre: personel sonradan gönderebilsin / Excel'e yazabilsin. Kural yoksa hesap yine açılır.
      await setDoc(doc(this.db, 'ilk_sifreler', hesap.uid), {
        agency_id: A, user_type: tur, login_id: hesap.loginId, sifre: hesap.sifre, created_at: serverTimestamp(),
      }).catch(() => {});
      // Rol aynası (konum paylaşımı, rehber yetkisi).
      await set(ref(this.rtdb(), `roles/${hesap.uid}`), { role: tur, agencyId: A }).catch(() => {});
      if (tur === 'misafir') {
        const yeni = { ...g, id: hesap.uid, tur, bireysel: false } as unknown as Kisi;
        await this.rehberYetkisiEsitle([g.rehberUid, ...this.seferRehberleri(g)], this.sonDurum ? { ...this.sonDurum, kisiler: [...this.sonDurum.kisiler, yeni] } : null);
      }
      return { uid: hesap.uid, loginId: hesap.loginId, sifre: hesap.sifre };
    } finally {
      await hesap.kapat();
    }
  }

  async kisiGuncelle(k: Kisi, g: KisiGirdisi) {
    await updateDoc(doc(this.db, 'users', k.id), {
      user_name: g.ad, user_tel: g.telefon,
      ...(k.bireysel ? {} : { user_tc: g.tc, cinsiyet: g.cinsiyet || deleteField(), dogum_tarihi: g.dogum || deleteField() }),
      ...(k.tur === 'misafir' ? { ...konaklamaAlanlari(g), rehber_uid: g.rehberUid || deleteField() } : {}),
      updated_at: serverTimestamp(),
    });
    if (k.tur === 'misafir' && this.sonDurum) {
      const yeni = { ...k, rehberUid: g.rehberUid, mekke: g.mekke, medine: g.medine };
      await this.rehberYetkisiEsitle([k.rehberUid, g.rehberUid, ...this.seferRehberleri(k), ...this.seferRehberleri(g)],
        { ...this.sonDurum, kisiler: this.sonDurum.kisiler.map((x) => (x.id === k.id ? yeni : x)) });
    }
  }

  async kisiSil(k: Kisi) {
    const profil = doc(this.db, 'users', k.id);
    if (k.bireysel) {
      // Kendi hesabıyla katılmış kullanıcı silinmez, acenteden çıkarılır (kural: unlinkOk).
      await updateDoc(profil, { agency_id: '', ...konaklamaAlanlari({ mekke: BOS_KONAK, medine: BOS_KONAK }), updated_at: serverTimestamp() });
    } else {
      await deleteDoc(profil);
      if (k.loginId) await deleteDoc(doc(this.db, 'login_ids', k.loginId)).catch(() => {});
      await deleteDoc(doc(this.db, 'ilk_sifreler', k.id)).catch(() => {});
    }
    await remove(ref(this.rtdb(), `roles/${k.id}`)).catch(() => {});
    const d = this.sonDurum;
    if (k.tur === 'rehber') {
      const b = writeBatch(this.db);
      for (const a of d?.atamalar.filter((x) => x.rehberUid === k.id) ?? []) b.delete(doc(this.db, 'trip_managers', a.id));
      await b.commit();
      await remove(ref(this.rtdb(), `guide_assignments/${k.id}`)).catch(() => {});
      // Bu rehbere kişi bazlı bağlı hacıların bağını kopar.
      for (const h of d?.kisiler.filter((x) => x.rehberUid === k.id) ?? []) {
        await updateDoc(doc(this.db, 'users', h.id), { rehber_uid: deleteField(), updated_at: serverTimestamp() }).catch(() => {});
      }
    } else if (d) {
      await this.rehberYetkisiEsitle([k.rehberUid, ...this.seferRehberleri(k)], { ...d, kisiler: d.kisiler.filter((x) => x.id !== k.id) });
      for (const R of new Set([k.rehberUid, ...this.seferRehberleri(k)].filter(Boolean))) {
        await remove(ref(this.rtdb(), `guide_assignments/${R}/${k.id}`)).catch(() => {});
      }
    }
  }

  async yeniGiris(k: Kisi): Promise<GirisBilgisi> {
    if (k.bireysel) throw new Error('Bu kişi uygulamaya kendi Google/Apple hesabıyla giriyor; şifresi yoktur.');
    if (k.tur !== 'misafir' && k.tur !== 'rehber') throw new Error('Bu hesabın şifresi buradan yenilenemez.');
    const d = this.sonDurum;
    const seferler = d?.atamalar.filter((a) => a.rehberUid === k.id).map((a) => a.seferId) ?? [];
    const bagliHacilar = d?.kisiler.filter((x) => x.rehberUid === k.id).map((x) => x.id) ?? [];
    const g: KisiGirdisi = { ad: k.ad, telefon: k.telefon, tc: k.tc, cinsiyet: k.cinsiyet, dogum: k.dogum, rehberUid: k.rehberUid, mekke: k.mekke, medine: k.medine };
    const yeni = await this.hesapAc(k.tur, g, k.id);
    // Rehber: sefer atamaları yeni hesaba; eski hesap silinince kişi bazlı bağlar yeni hesaba bağlanır.
    for (const s of seferler) await this.rehberAta(s, yeni.uid, true).catch(() => {});
    await this.kisiSil(k);
    for (const h of bagliHacilar) {
      await updateDoc(doc(this.db, 'users', h), { rehber_uid: yeni.uid, updated_at: serverTimestamp() }).catch(() => {});
      await set(ref(this.rtdb(), `guide_assignments/${yeni.uid}/${h}`), true).catch(() => {});
    }
    return { loginId: yeni.loginId, sifre: yeni.sifre };
  }

  async ilkSifreler() {
    const s = await getDocs(query(collection(this.db, 'ilk_sifreler'), where('agency_id', '==', this.acenteId), where('user_type', 'in', ['misafir', 'rehber'])));
    return new Map(s.docs.filter((x) => typeof x.data().sifre === 'string').map((x) => [x.id, x.data().sifre as string]));
  }

  konumlariDinle(cb: (m: Map<string, Konum>) => void, hata: (e: Error) => void) {
    return onValue(ref(this.rtdb(), `locations/${this.acenteId}`), (s) => {
      const m = new Map<string, Konum>();
      const simdi = Date.now();
      for (const [uid, v] of Object.entries((s.val() ?? {}) as Record<string, { latitude?: number; longitude?: number; timestamp?: number; accuracy?: number }>)) {
        const { latitude: lat, longitude: lng, timestamp: t, accuracy } = v ?? {};
        if (typeof lat !== 'number' || typeof lng !== 'number' || Math.abs(lat) > 90 || Math.abs(lng) > 180 || typeof t !== 'number' || t <= 0 || t > simdi + 300000) continue;
        m.set(uid, { lat, lng, zaman: new Date(t), dogruluk: typeof accuracy === 'number' && accuracy >= 0 ? accuracy : null });
      }
      cb(m);
    }, hata);
  }

  private seferRehberleri(k: Pick<Kisi, 'mekke' | 'medine'>) {
    const seferler = [k.mekke.sefer, k.medine.sefer].filter(Boolean);
    return (this.sonDurum?.atamalar ?? []).filter((a) => seferler.includes(a.seferId)).map((a) => a.rehberUid);
  }

  /**
   * RTDB guide_assignments/{rehber}/{hacı} = true: rehberin konum okuma yetkisi (REHBER_SEMA). Hacının sefer
   * (trip_managers) ya da kişi bazlı (rehber_uid) ataması olan rehberler için küme yeniden kurulur. Tek tek yazılır;
   * biri reddedilirse (ör. hacının rol aynası yok) diğerleri sürer.
   */
  private async rehberYetkisiEsitle(rehberUidler: string[], durum: Durum | null = this.sonDurum) {
    if (!durum) return;
    const db = this.rtdb();
    const isler: Promise<unknown>[] = [];
    for (const R of new Set(rehberUidler.filter(Boolean))) {
      const seferler = new Set(durum.atamalar.filter((a) => a.rehberUid === R).map((a) => a.seferId));
      for (const k of durum.kisiler) {
        if (k.tur !== 'misafir') continue;
        const bagli = k.rehberUid === R || seferler.has(k.mekke.sefer) || seferler.has(k.medine.sefer);
        const yol = ref(db, `guide_assignments/${R}/${k.id}`);
        isler.push(bagli ? set(yol, true) : remove(yol));
      }
    }
    await Promise.allSettled(isler);
  }

  // ------------------------------------------------------------------ sefer, otel, oda
  private async kaydet(kol: string, veri: Record<string, unknown>, id?: string): Promise<string> {
    const A = this.acenteId;
    if (id) {
      await updateDoc(doc(this.db, kol, id), { ...veri, agency_id: A, updated_at: serverTimestamp() });
      return id;
    }
    return (await addDoc(collection(this.db, kol), { ...veri, agency_id: A, created_at: serverTimestamp(), updated_at: serverTimestamp() })).id;
  }
  seferKaydet(g: SeferGirdisi, id?: string) {
    return this.kaydet('trips', {
      name: g.ad, location: g.yer, note: g.not,
      start_date: g.baslangic ? Timestamp.fromDate(g.baslangic) : null, end_date: g.bitis ? Timestamp.fromDate(g.bitis) : null,
    }, id);
  }
  async seferSil(id: string) {
    const d = this.sonDurum;
    if (d?.kisiler.some((k) => k.mekke.sefer === id || k.medine.sefer === id)) throw new Error('Bu sefere atanmış hacılar var. Önce hacıları başka sefere alın.');
    if (d?.oteller.some((o) => o.seferId === id)) throw new Error('Bu sefere bağlı oteller var. Önce otelleri silin ya da başka sefere bağlayın.');
    const b = writeBatch(this.db);
    for (const a of d?.atamalar.filter((x) => x.seferId === id) ?? []) b.delete(doc(this.db, 'trip_managers', a.id));
    b.delete(doc(this.db, 'trips', id));
    await b.commit();
  }
  otelKaydet(g: OtelGirdisi, id?: string) {
    return this.kaydet('hotels', { name: g.ad, city: g.sehir, address: g.adres, phone: g.telefon, capacity: g.kapasite, trip_id: g.seferId, lat: g.lat, lng: g.lng }, id);
  }
  async otelSil(id: string) {
    const d = this.sonDurum;
    if (d?.kisiler.some((k) => k.mekke.otel === id || k.medine.otel === id)) throw new Error('Bu otelde kalan hacılar var. Önce hacıları başka otele alın.');
    const b = writeBatch(this.db);
    for (const o of d?.odalar.filter((x) => x.otelId === id) ?? []) b.delete(doc(this.db, 'rooms', o.id));
    b.delete(doc(this.db, 'hotels', id));
    await b.commit();
  }
  odaKaydet(g: OdaGirdisi, id?: string) {
    return this.kaydet('rooms', { hotel_id: g.otelId, room_number: g.no, capacity: g.kapasite, gender: g.cinsiyet || null, note: g.not || null }, id);
  }
  async odaSil(id: string) {
    if (this.sonDurum?.kisiler.some((k) => k.mekke.oda === id || k.medine.oda === id)) throw new Error('Bu odada kalan hacılar var. Önce hacıları başka odaya alın.');
    await deleteDoc(doc(this.db, 'rooms', id));
  }
  async odayaYerlestir(kisiId: string, s: Sehir, k: Konaklama) {
    const on = s === 'Mekke' ? 'mekke' : 'medine';
    const d = this.sonDurum;
    const eski = d?.kisiler.find((x) => x.id === kisiId);
    await updateDoc(doc(this.db, 'users', kisiId), {
      [`${on}_seferi_id`]: bosaNull(k.sefer), [`${on}_otel_id`]: bosaNull(k.otel), [`${on}_oda_id`]: bosaNull(k.oda), updated_at: serverTimestamp(),
    });
    if (eski && d) {
      const yeni = { ...eski, [on]: k };
      await this.rehberYetkisiEsitle([...this.seferRehberleri(eski), ...this.seferRehberleri(yeni)], { ...d, kisiler: d.kisiler.map((x) => (x.id === kisiId ? yeni : x)) });
    }
  }

  // ------------------------------------------------------------------ program
  async etkinlikKaydet(g: EtkinlikGirdisi, id?: string) {
    await this.kaydet('events', {
      title: g.baslik, description: g.aciklama, date: g.tarih ? Timestamp.fromDate(g.tarih) : null, time: g.saat, duration: g.sure, trip_id: g.seferId,
    }, id);
  }
  etkinlikSil(id: string) {
    return deleteDoc(doc(this.db, 'events', id));
  }

  // ------------------------------------------------------------------ rehber ataması (sefer bazlı)
  async rehberAta(seferId: string, rehberUid: string, atanmis: boolean) {
    const id = `${seferId}_${rehberUid}`; // REHBER_SEMA: belge kimliği sabit biçimde
    const belge = doc(this.db, 'trip_managers', id);
    if (atanmis) await setDoc(belge, { id, trip_id: seferId, user_id: rehberUid, agency_id: this.acenteId, created_at: serverTimestamp() });
    else await deleteDoc(belge);
    const d = this.sonDurum;
    if (d) {
      const atamalar = atanmis ? [...d.atamalar.filter((a) => a.id !== id), { id, seferId, rehberUid }] : d.atamalar.filter((a) => a.id !== id);
      await this.rehberYetkisiEsitle([rehberUid], { ...d, atamalar });
    }
  }

  // ------------------------------------------------------------------ SOS
  async sosGordum(id: string) {
    const ben = this.ben!;
    await updateDoc(doc(this.db, 'sos_alerts', id), { status: 'active', acked_by: ben.uid, acked_by_name: ben.ad.slice(0, 100), acked_at: serverTimestamp(), updated_at: serverTimestamp() });
  }
  async sosCozuldu(id: string) {
    const ben = this.ben!;
    await updateDoc(doc(this.db, 'sos_alerts', id), {
      status: 'resolved', resolution: 'resolved', resolved_by: ben.uid, resolved_by_name: ben.ad.slice(0, 100), resolved_at: serverTimestamp(), updated_at: serverTimestamp(),
    });
  }

  // ------------------------------------------------------------------ katılım
  async talepOnayla(uid: string) {
    const A = this.acenteId;
    const b = writeBatch(this.db);
    b.update(doc(this.db, 'users', uid), { agency_id: A, updated_at: serverTimestamp() });
    b.delete(doc(this.db, 'agency_link_requests', uid));
    await b.commit();
    await set(ref(this.rtdb(), `roles/${uid}`), { role: 'misafir', agencyId: A }).catch(() => {});
  }
  talepReddet(uid: string) {
    return deleteDoc(doc(this.db, 'agency_link_requests', uid));
  }
  async kodUret(sureSaat: number, not: string) {
    const A = this.acenteId;
    if (!this.acenteAd) await this.acente().catch(() => null);
    // Cihaz saati ileride olabilir; kural "sunucu zamanı + 7 gün"ü aşmayı reddeder, payı bırak.
    const bitis = new Date(Date.now() + Math.min(sureSaat * 3600_000, 7 * 86400_000 - 600_000));
    for (let i = 0; i < 8; i++) {
      const kod = Array.from({ length: 6 }, () => KOD_HARFLERI[guvenliSayi(KOD_HARFLERI.length)]).join('');
      const belge = doc(this.db, 'agency_codes', kod);
      try {
        await runTransaction(this.db, async (t) => {
          if ((await t.get(belge)).exists()) throw new Error('kullanımda');
          t.set(belge, {
            agency_id: A, agency_name: this.acenteAd.slice(0, 80), created_at: serverTimestamp(), expires_at: Timestamp.fromDate(bitis),
            ...(not.trim() ? { note: not.trim().slice(0, 60) } : {}),
          });
        });
        return kod;
      } catch (e) {
        const m = String((e as { code?: string }).code ?? '') + String((e as Error).message ?? '');
        if (m.includes('kullanımda') || m.includes('permission')) continue;
        throw e;
      }
    }
    throw new Error('Kod üretilemedi. Tekrar deneyin.');
  }
  kodSil(kod: string) {
    return deleteDoc(doc(this.db, 'agency_codes', kod));
  }
}
