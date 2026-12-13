// Saha: tüm acentelerin açık SOS uyarıları (Firestore sos_alerts) ve kişilerin son konumu (RTDB locations/{acente}/{uid}).
// Yalnız genel adminler (süper admin, yönetici): firestore.rules sos_alerts okuma/"gördüm/çözüldü" için isGlobal(),
// database.rules.json locations/{acente} okuması için super_admin | yonetici ister. Alan adları acente paneliyle aynı
// (site/src/acente/veri.ts; uygulamada sos_alert.dart).
import type { FirebaseApp } from 'firebase/app';
import { forceWebSockets, getDatabase, onValue, ref } from 'firebase/database';
import { collection, doc, onSnapshot, query, serverTimestamp, Timestamp, updateDoc, where, type Firestore } from 'firebase/firestore';
import { RTDB_URL } from '../config';

export type SahaSos = {
  id: string; uid: string; acenteId: string; ad: string; telefon: string; seferAd: string; otelAd: string;
  lat: number | null; lng: number | null; dogruluk: number | null; konumZaman: Date | null; zaman: Date | null; gordu: string;
};
export type SahaKonum = { lat: number; lng: number; zaman: Date; dogruluk: number | null };

const str = (v: unknown) => (typeof v === 'string' ? v : '');
const tarih = (v: unknown) => (v instanceof Timestamp ? v.toDate() : null);
const kesir = (v: unknown, sinir: number) => (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= sinir ? v : null);

export class SahaVerisi {
  constructor(private db: Firestore, private app: FirebaseApp, private ben: () => { uid: string; ad: string }) {}

  /** Tüm acentelerin açık (status == active) SOS uyarıları, en yenisi önde. */
  sosDinle(cb: (l: SahaSos[]) => void, hata: (e: Error) => void) {
    return onSnapshot(query(collection(this.db, 'sos_alerts'), where('status', '==', 'active')), (s) => {
      const l = s.docs.map((b): SahaSos => {
        const x = b.data();
        const lat = kesir(x.latitude, 90);
        const lng = kesir(x.longitude, 180);
        const varMi = lat !== null && lng !== null;
        return {
          id: b.id, uid: str(x.uid), acenteId: str(x.agency_id), ad: str(x.user_name), telefon: str(x.user_tel),
          seferAd: str(x.trip_name), otelAd: str(x.hotel_name), lat: varMi ? lat : null, lng: varMi ? lng : null,
          dogruluk: typeof x.accuracy === 'number' && x.accuracy >= 0 ? x.accuracy : null,
          konumZaman: tarih(x.location_at), zaman: tarih(x.created_at), gordu: str(x.acked_by_name),
        };
      });
      cb(l.sort((a, b) => (b.zaman?.getTime() ?? 0) - (a.zaman?.getTime() ?? 0)));
    }, hata);
  }

  async sosGordum(id: string) {
    const ben = this.ben();
    await updateDoc(doc(this.db, 'sos_alerts', id), {
      status: 'active', acked_by: ben.uid, acked_by_name: ben.ad.slice(0, 100), acked_at: serverTimestamp(), updated_at: serverTimestamp(),
    });
  }

  async sosCozuldu(id: string) {
    const ben = this.ben();
    await updateDoc(doc(this.db, 'sos_alerts', id), {
      status: 'resolved', resolution: 'resolved', resolved_by: ben.uid, resolved_by_name: ben.ad.slice(0, 100),
      resolved_at: serverTimestamp(), updated_at: serverTimestamp(),
    });
  }

  /**
   * Verilen acentelerin konumları (RTDB'de kök okunamaz; acente başına bir dinleyici).
   * cb'ye anahtar `${acenteId}/${uid}` olan birleşik harita gelir. Bir acente okunamazsa hata çağrılır, diğerleri sürer.
   */
  konumlariDinle(acenteIdler: string[], cb: (m: Map<string, SahaKonum>) => void, hata: (acenteId: string, e: Error) => void) {
    forceWebSockets();
    const rtdb = getDatabase(this.app, RTDB_URL);
    const parcalar = new Map<string, Map<string, SahaKonum>>();
    const yay = () => {
      const m = new Map<string, SahaKonum>();
      for (const [a, p] of parcalar) for (const [uid, k] of p) m.set(`${a}/${uid}`, k);
      cb(m);
    };
    const kapat = acenteIdler.map((a) => onValue(ref(rtdb, `locations/${a}`), (s) => {
      const p = new Map<string, SahaKonum>();
      const simdi = Date.now();
      for (const [uid, v] of Object.entries((s.val() ?? {}) as Record<string, { latitude?: number; longitude?: number; timestamp?: number; accuracy?: number }>)) {
        const { latitude: lat, longitude: lng, timestamp: t, accuracy } = v ?? {};
        if (typeof lat !== 'number' || typeof lng !== 'number' || Math.abs(lat) > 90 || Math.abs(lng) > 180 || typeof t !== 'number' || t <= 0 || t > simdi + 300000) continue;
        p.set(uid, { lat, lng, zaman: new Date(t), dogruluk: typeof accuracy === 'number' && accuracy >= 0 ? accuracy : null });
      }
      parcalar.set(a, p);
      yay();
    }, (e) => {
      parcalar.delete(a);
      yay();
      hata(a, e);
    }));
    if (!acenteIdler.length) queueMicrotask(() => cb(new Map()));
    return () => kapat.forEach((f) => f());
  }
}
