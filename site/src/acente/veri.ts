// Acente paneli canlı veri katmanı: acente admininin oturumu, yalnız kendi acentesi (agency_id).
// Kurallar acente adminine yalnız where('agency_id', '==', <acentem>) içeren liste sorgularını açar.
// Plan: docs/PANEL_PLAN.md
import { collection, doc, getCountFromServer, getDoc, query, where } from 'firebase/firestore';
import { cikisYap, firebaseKur, girisYap, oturumDinle, type BeklenenAcente, type GirisHatasi, type OturumKisi } from '../panel-ortak/oturum';

export type AcenteBilgi = { ad: string; telefon: string; eposta: string; adres: string; logo: string };
export type AcenteOzet = { haci: number | null; sefer: number | null; otel: number | null };

export interface AcenteVeri {
  oturum(cb: (k: OturumKisi | null, hata?: GirisHatasi) => void): void;
  girisYap(loginId: string, sifre: string): Promise<void>;
  cikis(): Promise<void>;
  acente(): Promise<AcenteBilgi | null>;
  ozet(): Promise<AcenteOzet>;
}

const str = (v: unknown) => (typeof v === 'string' ? v : '');

export class FirebaseAcenteVeri implements AcenteVeri {
  private fb = firebaseKur('acente');
  private ben: OturumKisi | null = null;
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
  private get acenteId() {
    if (!this.ben?.agencyId) throw new Error('Oturum yok');
    return this.ben.agencyId;
  }

  async acente(): Promise<AcenteBilgi | null> {
    const s = await getDoc(doc(this.fb.db, 'agencies', this.acenteId));
    if (!s.exists()) return null;
    const d = s.data();
    return { ad: str(d.name), telefon: str(d.phone), eposta: str(d.email), adres: str(d.address), logo: str(d.logo_base64) };
  }

  async ozet(): Promise<AcenteOzet> {
    // Sayım sorgusu belge okumaz (Spark kotası); biri izin/ağ hatası verirse yalnız o "—" olur.
    const say = (kol: string, ...ek: ReturnType<typeof where>[]) =>
      getCountFromServer(query(collection(this.fb.db, kol), where('agency_id', '==', this.acenteId), ...ek))
        .then((r) => r.data().count)
        .catch(() => null);
    const [haci, sefer, otel] = await Promise.all([say('users', where('user_type', '==', 'misafir')), say('trips'), say('hotels')]);
    return { haci, sefer, otel };
  }
}
