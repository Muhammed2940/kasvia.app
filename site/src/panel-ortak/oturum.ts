// Panellerin ortak Firebase girişi: uygulamadaki personel hesabı (Kullanıcı ID + şifre → id<ID>@umrerehberim.app).
// Rol users/{uid}.user_type'tan okunur (custom claim yok; Firestore kuralları da aynı alana bakar).
// Her panel ayrı Firebase uygulama adıyla açılır: oturumlar birbirine karışmaz, sekme kapanınca düşer.
// Uygulamadaki giriş: lib/core/utils/auth_utils.dart (loginIdToAuthEmail). Plan: docs/PANEL_PLAN.md
import { initializeApp, type FirebaseApp } from 'firebase/app';
import { browserSessionPersistence, initializeAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, type Auth, type User } from 'firebase/auth';
import { doc, getDoc, initializeFirestore, type Firestore } from 'firebase/firestore';
import { FIREBASE_WEB } from '../config';

export const KOK_TC = '10000000146';
export const KOK_ID = '1000146';
const ALAN = 'umrerehberim.app';
export const KOK_EPOSTA = `${KOK_TC}@${ALAN}`;

export function girisEpostasi(loginId: string): string {
  const id = loginId.trim().toLowerCase();
  return id === KOK_ID ? KOK_EPOSTA : `id${id}@${ALAN}`;
}

export type PanelTuru = 'yonetim' | 'acente';
/** Panel adresleri (site köküne göre). */
export const PANEL_YOLU: Record<PanelTuru, string> = { yonetim: 'yonetim/', acente: 'acente-paneli/' };
export const PANEL_AD: Record<PanelTuru, string> = { yonetim: 'Yönetim paneli', acente: 'Acente paneli' };
/** Hangi rol hangi panele girer. Rehber ve esnafın ekranları mobil uygulamadadır. */
export const PANEL_ROLLERI: Record<PanelTuru, string[]> = {
  yonetim: ['super_admin', 'yonetici', 'destek', 'muhasebe'],
  acente: ['acente_admin'],
};

/** Giriş ekranında gösterilen hata; yanlış panele girildiyse doğru panelin bağlantısı. */
export type GirisHatasi = { mesaj: string; bag?: { metin: string; href: string } };

export type OturumKisi = { uid: string; ad: string; rol: string; loginId: string; agencyId: string };

const str = (v: unknown) => (typeof v === 'string' ? v : '');

export function panelAdresi(p: PanelTuru) {
  // Paneller site kökünün bir alt klasöründe (/<base>/yonetim/, /<base>/acente-paneli/).
  return new URL(`../${PANEL_YOLU[p]}`, document.baseURI).pathname;
}

export function firebaseKur(ad: PanelTuru): { app: FirebaseApp; auth: Auth; db: Firestore } {
  const app = initializeApp(FIREBASE_WEB, ad);
  // initializeAuth: yalnız oturum kalıcılığı; açılır pencere/iframe çözücüsü yüklenmez (CSP: script-src 'self').
  const auth = initializeAuth(app, { persistence: browserSessionPersistence });
  const db = initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
  return { app, auth, db };
}

class GirisReddi extends Error {
  constructor(readonly hata: GirisHatasi) {
    super(hata.mesaj);
  }
}

/** Acenteye özel giriş sayfasında yalnız o acentenin yetkilisi girebilir. */
export type BeklenenAcente = { id: string; ad: string };

async function kisiCoz(u: User, db: Firestore, panel: PanelTuru, beklenen?: BeklenenAcente): Promise<OturumKisi> {
  const sosyal = u.providerData.some((p) => p.providerId === 'google.com' || p.providerId === 'apple.com');
  if (sosyal) throw new GirisReddi({ mesaj: 'Google/Apple hesabıyla panele girilemez.' });
  const kok = u.email === KOK_EPOSTA;
  const s = await getDoc(doc(db, 'users', u.uid)).catch(() => null);
  const d = s?.exists() ? s.data() : {};
  const rol = kok ? 'super_admin' : str(d.user_type);
  if (d.disabled === true) throw new GirisReddi({ mesaj: 'Bu hesap devre dışı.' });
  if (!PANEL_ROLLERI[panel].includes(rol)) {
    const dogru = (Object.keys(PANEL_ROLLERI) as PanelTuru[]).find((p) => PANEL_ROLLERI[p].includes(rol));
    if (dogru) throw new GirisReddi({ mesaj: `Bu hesap ${PANEL_AD[dogru].toLocaleLowerCase('tr')} hesabı.`, bag: { metin: `${PANEL_AD[dogru]}ne git`, href: panelAdresi(dogru) } });
    if (rol === 'rehber') throw new GirisReddi({ mesaj: 'Rehber ekranları mobil uygulamada. Rıhven uygulamasına aynı ID ve şifreyle girin.' });
    if (rol === 'esnaf') throw new GirisReddi({ mesaj: 'Esnaf ekranları şimdilik mobil uygulamada. Rıhven uygulamasına dükkân kodunuzla girin.' });
    throw new GirisReddi({ mesaj: `Bu hesabın ${PANEL_AD[panel].toLocaleLowerCase('tr')} yetkisi yok.` });
  }
  const agencyId = str(d.agency_id);
  if (panel === 'acente' && !agencyId) throw new GirisReddi({ mesaj: 'Hesabınız bir acenteye bağlı değil. Merkezle iletişime geçin.' });
  if (beklenen && agencyId !== beklenen.id)
    throw new GirisReddi({ mesaj: `Bu giriş sayfası ${beklenen.ad} acentesine ait. Kendi acentenizin giriş bağlantısını kullanın.`, bag: { metin: 'Genel acente girişine git', href: panelAdresi('acente') } });
  const m = (u.email ?? '').match(/^id(.+)@/);
  return { uid: u.uid, ad: str(d.user_name) || (kok ? 'Kök yönetici' : 'Personel'), rol, loginId: kok ? KOK_ID : (m?.[1] ?? ''), agencyId };
}

/** Oturum değişince cb: kişi, ya da null + (varsa) giriş hatası. Reddedilen oturum kapatılır. */
export function oturumDinle(auth: Auth, db: Firestore, panel: PanelTuru, cb: (k: OturumKisi | null, hata?: GirisHatasi) => void, beklenen?: BeklenenAcente) {
  return onAuthStateChanged(auth, async (u) => {
    if (!u) return cb(null);
    try {
      cb(await kisiCoz(u, db, panel, beklenen));
    } catch (e) {
      await signOut(auth);
      cb(null, e instanceof GirisReddi ? e.hata : { mesaj: (e as Error).message });
    }
  });
}

export async function girisYap(auth: Auth, loginId: string, sifre: string) {
  try {
    await signInWithEmailAndPassword(auth, girisEpostasi(loginId), sifre);
  } catch (e) {
    const kod = (e as { code?: string }).code ?? '';
    if (kod === 'auth/too-many-requests') throw new Error('Çok fazla deneme yapıldı; biraz sonra tekrar deneyin.');
    if (kod === 'auth/network-request-failed') throw new Error('İnternet bağlantısı yok.');
    throw new Error('Kullanıcı ID veya şifre hatalı.');
  }
}

export const cikisYap = (auth: Auth) => signOut(auth);
