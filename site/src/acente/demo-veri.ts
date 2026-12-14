// Yalnız `npm run dev`: /acente-paneli/?demo girişsiz, uydurma veriyle açar. Firestore'a dokunmaz; değişiklikler bellekte.
import type { GirisHatasi, OturumKisi } from '../panel-ortak/oturum';
import type { Durum, Kisi, KisiGirdisi, Konum } from './tipler';
import type { AcenteBilgi, AcenteVeri } from './veri';

const bekle = <T>(v: T, ms = 250) => new Promise<T>((r) => setTimeout(() => r(v), ms));
let sayac = 100;
const yeniId = (on: string) => `${on}${++sayac}`;
const gun = (n: number) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return new Date(d.getTime() + n * 86400_000);
};
const bosK = () => ({ sefer: '', otel: '', oda: '' });
const ADLAR = ['Ahmet Yılmaz', 'Ayşe Yılmaz', 'Mehmet Kaya', 'Fatma Kaya', 'Mustafa Çelik', 'Zeynep Arslan', 'Hüseyin Koç', 'Elif Aydın', 'İbrahim Öztürk', 'Hatice Kılıç', 'Yusuf Doğan', 'Emine Yıldız', 'Ali Aksoy', 'Meryem Kara'];

function baslangic(): Durum {
  const seferler = [
    { id: 's1', ad: 'Şubat 2027 Mekke', yer: 'Mekke' as const, not: '', baslangic: gun(10), bitis: gun(20) },
    { id: 's2', ad: 'Şubat 2027 Medine', yer: 'Medine' as const, not: '', baslangic: gun(20), bitis: gun(25) },
  ];
  const oteller = [
    { id: 'o1', ad: 'Hilton Suites Makkah', sehir: 'Mekke' as const, adres: 'Ibrahim Al Khalil', telefon: '', kapasite: 40, seferId: 's1', lat: 21.42, lng: 39.82 },
    { id: 'o2', ad: 'Dar Al Iman InterContinental', sehir: 'Medine' as const, adres: '', telefon: '', kapasite: 30, seferId: 's2', lat: null, lng: null },
  ];
  const odalar = ['101', '102', '103', '104', '105', '106'].map((no, i) => ({ id: `r${i}`, otelId: 'o1', no, kapasite: i < 4 ? 4 : 2, cinsiyet: i % 2 ? 'Kadın' : 'Erkek', not: '' }))
    .concat(['201', '202'].map((no, i) => ({ id: `m${i}`, otelId: 'o2', no, kapasite: 4, cinsiyet: 'Karma', not: '' })));
  const kisiler: Kisi[] = ADLAR.map((ad, i) => ({
    id: `k${i}`, ad, tur: 'misafir', loginId: String(4100000 + i * 731), telefon: `0532 100 ${10 + i} ${20 + i}`, tc: '', cinsiyet: i % 2 ? 'Kadın' : 'Erkek', dogum: '',
    bireysel: i === 13, rehberUid: '',
    mekke: i < 10 ? { sefer: 's1', otel: 'o1', oda: i < 8 ? `r${(i % 2) + (i >= 4 ? 2 : 0)}` : '' } : bosK(),
    medine: i < 6 ? { sefer: 's2', otel: 'o2', oda: 'm0' } : bosK(), sonAktif: null, konumIzni: i !== 13,
  }));
  const rehber = (id: string, ad: string, loginId: string): Kisi => ({ id, ad, tur: 'rehber', loginId, telefon: '', tc: '', cinsiyet: 'Erkek', dogum: '', bireysel: false, rehberUid: '', mekke: bosK(), medine: bosK(), sonAktif: null, konumIzni: true });
  kisiler.push(rehber('g1', 'Ömer Faruk Aydın', '7070701'), rehber('g2', 'Hasan Demir', '7070702'));
  return {
    kisiler, seferler, oteller, odalar,
    etkinlikler: [
      { id: 'e1', baslik: 'Kabe tavafı', aciklama: 'Otel lobisinde toplanma', tarih: gun(1), saat: '05:30', sure: 120, seferId: 's1' },
      { id: 'e2', baslik: 'Sohbet', aciklama: '', tarih: gun(2), saat: '21:00', sure: 60, seferId: null },
    ],
    sos: [{ id: 'x1', uid: 'k3', ad: 'Fatma Kaya', telefon: '0532 100 13 23', seferAd: 'Şubat 2027 Mekke', otelAd: 'Hilton Suites Makkah', lat: 21.4225, lng: 39.8262, zaman: new Date(Date.now() - 4 * 60000), gordu: '' }],
    talepler: [{ uid: 't1', ad: 'Kübra Erdoğan', eposta: 'kubra@example.com', telefon: '0533 000 00 00', cinsiyet: 'Kadın', zaman: new Date(Date.now() - 3600_000), kod: 'K7P2QX' }],
    atamalar: [{ id: 's1_g1', seferId: 's1', rehberUid: 'g1' }],
    kodlar: [{ kod: 'K7P2QX', not: 'Şubat kafilesi', bitis: gun(2) }],
    ucret: { donem: 'aylik', tutar: 500000, kisiBasi: 25000, baslangic: '2026-11-01', not: '' },
    hareketler: [{ id: 'h1', tur: 'acente_tahsilati', tutar: 150000, tarih: gun(-3).toISOString().slice(0, 10), aciklama: 'Havale' }],
    hatalar: [], yuklendi: true,
  };
}

type Kayitli = 'seferler' | 'oteller' | 'odalar' | 'etkinlikler';

export class DemoAcenteVeri implements AcenteVeri {
  private d = baslangic();
  private cb: ((d: Durum) => void) | null = null;
  private yay() {
    this.d = { ...this.d };
    setTimeout(() => this.cb?.(this.d), 50);
  }
  oturum(cb: (k: OturumKisi | null, hata?: GirisHatasi) => void) {
    cb({ uid: 'demo', ad: 'Demo Acente Yetkilisi', rol: 'acente_admin', loginId: '2345678', agencyId: 'demo-acente' });
  }
  async girisYap() {}
  async cikis() {
    location.reload();
  }
  acente(): Promise<AcenteBilgi> {
    return bekle({ ad: 'Hekzapot Turizm', telefon: '0212 000 00 00', eposta: 'bilgi@ornek.test', adres: 'İstanbul', logo: '', demo: true });
  }
  dinle(cb: (d: Durum) => void) {
    this.cb = cb;
    setTimeout(() => cb(this.d), 200);
    return () => void (this.cb = null);
  }
  async kisiEkle(tur: 'misafir' | 'rehber', g: KisiGirdisi) {
    const loginId = String(5000000 + ++sayac);
    const id = yeniId('k');
    this.d.kisiler = [...this.d.kisiler, { id, tur, loginId, bireysel: false, sonAktif: null, konumIzni: true, ...g }];
    this.sifreler.set(id, `Dm${sayac}xQ7k`);
    this.yay();
    return bekle({ loginId, sifre: `Dm${sayac}xQ7k` });
  }
  async kisiGuncelle(k: Kisi, g: KisiGirdisi) {
    this.d.kisiler = this.d.kisiler.map((x) => (x.id === k.id ? { ...x, ...g } : x));
    this.yay();
  }
  async yeniGiris(k: Kisi) {
    if (k.bireysel) throw new Error('Bu kişi uygulamaya kendi Google/Apple hesabıyla giriyor; şifresi yoktur.');
    const loginId = String(5000000 + ++sayac);
    this.d.kisiler = this.d.kisiler.map((x) => (x.id === k.id ? { ...x, loginId } : x));
    this.sifreler.set(k.id, `Dm${sayac}yN4p`);
    this.yay();
    return bekle({ loginId, sifre: `Dm${sayac}yN4p` });
  }
  /** Demo: ilk şifresi bilinmeyen eski kayıtlar için örnek şifre. */
  private sifreler = new Map<string, string>();
  async ilkSifreler() {
    return bekle(new Map(this.d.kisiler.filter((k) => !k.bireysel).map((k, i) => [k.id, this.sifreler.get(k.id) ?? `Ornek${1000 + i}`])));
  }
  konumlariDinle(cb: (m: Map<string, Konum>) => void) {
    // Kâbe çevresinde örnek konumlar; biri eski (2 saat), biri hiç yok.
    const m = new Map<string, Konum>();
    this.d.kisiler.forEach((k, i) => {
      if (i === 11 || i === 13) return;
      const once = i === 9 ? 2 * 3600e3 : (i % 5) * 60e3;
      m.set(k.id, { lat: 21.4225 + Math.sin(i * 1.7) * 0.004, lng: 39.8262 + Math.cos(i * 1.3) * 0.005, zaman: new Date(Date.now() - once), dogruluk: 12 + i });
    });
    queueMicrotask(() => cb(m));
    return () => {};
  }
  async kisiSil(k: Kisi) {
    this.d.kisiler = this.d.kisiler.filter((x) => x.id !== k.id);
    this.d.atamalar = this.d.atamalar.filter((a) => a.rehberUid !== k.id);
    this.yay();
  }
  private kaydet(alan: Kayitli, g: object, id?: string): Promise<string> {
    const liste = this.d[alan] as { id: string }[];
    const yeni = id ?? yeniId(alan[0]);
    (this.d as Record<Kayitli, unknown>)[alan] = id ? liste.map((x) => (x.id === id ? { ...x, ...g } : x)) : [...liste, { ...g, id: yeni }];
    this.yay();
    return bekle(yeni, 80);
  }
  private sil(alan: Kayitli, id: string) {
    (this.d as Record<Kayitli, unknown>)[alan] = (this.d[alan] as { id: string }[]).filter((x) => x.id !== id);
    this.yay();
    return Promise.resolve();
  }
  seferKaydet(g: object, id?: string) { return this.kaydet('seferler', g, id); }
  seferSil(id: string) { return this.sil('seferler', id); }
  otelKaydet(g: object, id?: string) { return this.kaydet('oteller', g, id); }
  otelSil(id: string) { return this.sil('oteller', id); }
  odaKaydet(g: object, id?: string) { return this.kaydet('odalar', g, id); }
  odaSil(id: string) { return this.sil('odalar', id); }
  async etkinlikKaydet(g: object, id?: string) { await this.kaydet('etkinlikler', g, id); }
  etkinlikSil(id: string) { return this.sil('etkinlikler', id); }
  async odayaYerlestir(kisiId: string, s: 'Mekke' | 'Medine', k: Kisi['mekke']) {
    this.d.kisiler = this.d.kisiler.map((x) => (x.id === kisiId ? { ...x, [s === 'Mekke' ? 'mekke' : 'medine']: k } : x));
    this.yay();
  }
  async rehberAta(seferId: string, rehberUid: string, atanmis: boolean) {
    const id = `${seferId}_${rehberUid}`;
    this.d.atamalar = atanmis ? [...this.d.atamalar.filter((a) => a.id !== id), { id, seferId, rehberUid }] : this.d.atamalar.filter((a) => a.id !== id);
    this.yay();
  }
  async sosGordum(id: string) {
    this.d.sos = this.d.sos.map((s) => (s.id === id ? { ...s, gordu: 'Demo Acente Yetkilisi' } : s));
    this.yay();
  }
  async sosCozuldu(id: string) {
    this.d.sos = this.d.sos.filter((s) => s.id !== id);
    this.yay();
  }
  async talepOnayla(uid: string) {
    this.d.talepler = this.d.talepler.filter((t) => t.uid !== uid);
    this.yay();
  }
  async talepReddet(uid: string) {
    this.d.talepler = this.d.talepler.filter((t) => t.uid !== uid);
    this.yay();
  }
  async kodUret() {
    const kod = `D3M0K${sayac++ % 10}`;
    this.d.kodlar = [{ kod, not: '', bitis: gun(1) }, ...this.d.kodlar];
    this.yay();
    return kod;
  }
  async kodSil(kod: string) {
    this.d.kodlar = this.d.kodlar.filter((k) => k.kod !== kod);
    this.yay();
  }
}
