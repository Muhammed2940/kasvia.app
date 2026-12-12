// Yalnız `npm run dev`: /acente-paneli/?demo girişsiz, uydurma veriyle açar. Firestore'a dokunmaz.
import type { GirisHatasi, OturumKisi } from '../panel-ortak/oturum';
import type { AcenteBilgi, AcenteOzet, AcenteVeri } from './veri';

const bekle = <T>(v: T, ms = 300) => new Promise<T>((r) => setTimeout(() => r(v), ms));

export class DemoAcenteVeri implements AcenteVeri {
  oturum(cb: (k: OturumKisi | null, hata?: GirisHatasi) => void) {
    cb({ uid: 'demo', ad: 'Demo Acente Yetkilisi', rol: 'acente_admin', loginId: '2345678', agencyId: 'demo-acente' });
  }
  async girisYap() {}
  async cikis() {
    location.reload();
  }
  acente(): Promise<AcenteBilgi> {
    return bekle({ ad: 'Örnek Turizm', telefon: '0212 000 00 00', eposta: 'bilgi@ornek.test', adres: 'İstanbul', logo: '' });
  }
  ozet(): Promise<AcenteOzet> {
    return bekle({ haci: 128, sefer: 3, otel: 4 });
  }
}
