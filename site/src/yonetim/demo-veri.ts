// Yalnız geliştirme: `npm run dev` → /yonetim/?demo. Uydurma verilerle paneli girişsiz gösterir (tasarım denetimi).
// main.ts bunu import.meta.env.DEV koşuluyla yükler; yayın derlemesine girmez. Firestore'a hiçbir şey yazılmaz.
import type { Eposta, Kullanici, Lead, LeadDurum, LeadTur, Olay, Veri } from './tipler';

const ADLAR = ['Ayşe Demir', 'Mehmet Kaya', 'Fatma Şahin', 'عبد الله الحربي', 'Mustafa Çelik', 'Zeynep Arslan', 'Hüseyin Koç', 'Elif Aydın', 'İbrahim Öztürk', 'Hatice Kılıç', 'Yusuf Doğan', 'Emine Yıldız', 'Ali Aksoy', 'Meryem Kara', 'Ömer Polat', 'Kübra Erdoğan', 'Abdullah Yılmaz', 'Hasan Kurt', 'Esra Çetin', 'Ahmet Özkan', 'Sümeyye Aslan', 'Murat Bulut', 'Rabia Güneş', 'Osman Tekin', 'Selin Uçar', 'Bilal Şimşek', 'Nur Yavuz', 'Kemal Acar', 'Büşra Ateş', 'Halil Korkmaz', 'Seda Özdemir', 'Eren Kaplan'];
const FIRMALAR = ['Nur Turizm', 'Safa Seyahat', 'Mavi Kubbe Turizm', 'Zemzem Hediyelik', 'Mekke Parfüm', 'بيت التمور', 'Taif Gül Yağı', ''];
const TURLER: LeadTur[] = ['acente', 'esnaf', 'rehber', 'destek', 'full_umre', 'silme'];
const DURUMLAR: LeadDurum[] = ['yeni', 'yeni', 'inceleniyor', 'iletisimde', 'olumlu', 'olumsuz', 'kapandi', 'inceleniyor', 'iletisimde'];
const ISLEMLER = ['Durum: Yeni → İnceleniyor', 'Telefonla arandı', 'E-posta kuyruğa alındı', 'Başvuruyu üzerine aldı', 'Fiyat teklifi gönderildi', ''];

const ben: Kullanici = { uid: 'demo', ad: 'Demo Yönetici', rol: 'super_admin', loginId: '1234567' };
const simdi = Date.now();
const leads: Lead[] = ADLAR.map((ad, i): Lead => {
  const tur = TURLER[i % TURLER.length];
  const durum = DURUMLAR[(i * 7) % DURUMLAR.length];
  const islem = ISLEMLER[i % ISLEMLER.length];
  const arapca = /[؀-ۿ]/.test(ad);
  return {
    id: `demo${String(i).padStart(3, '0')}`,
    tur,
    durum,
    ad,
    eposta: arapca ? 'abdullah@example.com' : `${ad.split(' ')[0].toLocaleLowerCase('tr').replace(/[^a-z]/g, '')}@example.com`,
    telefon: arapca ? '+966 55 410 2287' : `05${30 + (i % 20)} ${100 + i * 7} ${10 + i} ${20 + i}`,
    firma: tur === 'acente' || tur === 'esnaf' ? FIRMALAR[i % FIRMALAR.length] : '',
    sehir: ['Konya', 'İstanbul', 'Ankara', 'Bursa', 'Kayseri'][i % 5],
    mesaj: tur === 'destek' ? 'Ödeme yaptım ama paket hesabımda görünmüyor. Yardımcı olur musunuz?' : arapca ? 'نرغب في الانضمام كمتجر شريك.' : 'Ramazan dönemi için demo rica ediyoruz. Kafile takibi ve telsiz özelliğini görmek istiyoruz.',
    alanlar: (tur === 'full_umre' ? { kisi: String(2 + (i % 4)), ay: 'Ramazan' } : tur === 'rehber' ? { bolge: 'Mekke ve Medine', diller: 'Türkçe, Arapça' } : tur === 'destek' ? { konu: 'Ödeme' } : tur === 'acente' ? { yillikHaci: '500-1000' } : {}) as Record<string, string>,
    dil: arapca ? 'ar' : 'tr',
    okundu: durum !== 'yeni' || i % 3 === 0,
    atanan_uid: i % 4 === 0 ? 'demo' : '',
    atanan_ad: i % 4 === 0 ? 'Demo Yönetici' : i % 5 === 0 ? 'Merve Aksoy' : '',
    son_islem: islem ? `${i % 2 ? 'Merve Aksoy' : 'Demo Yönetici'}: ${islem}` : '',
    created_at: new Date(simdi - (i * i * 37 + 25) * 60000),
    updated_at: new Date(simdi - (i * 53 + 40) * 60000),
  };
});

let dinleyici: ((l: Lead[]) => void) | null = null;
const yay = () => dinleyici?.([...leads].map((l) => ({ ...l })));
const bekle = <T>(v: T, ms = 300) => new Promise<T>((r) => setTimeout(() => r(v), ms));

export class DemoVeri {
  muhasebe = (() => {
    let ucret: unknown = { donem: 'aylik', tutar: 500000, kisiBasi: 25000, baslangic: '2026-11-01', not: 'Ödeme her ayın 5\'inde havale ile.' };
    const dinleyen = new Set<(u: unknown) => void>();
    const ozel: Record<string, unknown> = {
      sozlesmeDinle: (_a: string, oku: (u: unknown) => void) => { dinleyen.add(oku); setTimeout(() => oku(ucret), 100); return () => dinleyen.delete(oku); },
      sozlesmeKaydet: async (_a: string, u: unknown) => { ucret = u; dinleyen.forEach((f) => f(ucret)); },
      hareketleriDinle: (oku: (h: unknown[]) => void) => { setTimeout(() => oku([
        { id: 'h1', tur: 'acente_borcu', kategori: 'diger', acenteId: 'a1', aciklama: '2026-11 aylık paket ücreti', tutar: 500000, tarih: '2026-11-01', odenen: 0, ekleyenAd: 'Demo' },
        { id: 'h2', tur: 'acente_tahsilati', kategori: 'diger', acenteId: 'a1', aciklama: 'Havale', tutar: 400000, tarih: '2026-11-06', odenen: 0, ekleyenAd: 'Demo' },
      ]), 100); return () => {}; },
      haciSayisi: async () => 14,
    };
    return new Proxy({}, { get: (_t, k: string) => ozel[k] ?? (() => () => {}) }) as Veri['muhasebe'];
  })();
  uygulama = demoUygulama();
  saha = demoSaha();
  // Demo: panel kaydı yok (uygulamadaki veri aynen); kayıt işlemleri yalnız bellekte.
  rehber = (() => {
    const m = new Map<string, unknown>();
    const dinleyen = new Set<(x: Map<string, unknown>) => void>();
    const yay = () => dinleyen.forEach((f) => f(new Map(m)));
    const ozel: Record<string, unknown> = {
      dinle: (oku: (x: Map<string, unknown>) => void) => (dinleyen.add(oku), setTimeout(() => oku(new Map(m)), 100), () => dinleyen.delete(oku)),
      kaydet: async (id: string, k: object) => (m.set(id, { id, gorselId: '', guncellendi: new Date(), guncelleyen: 'Demo', ...(m.get(id) as object), ...k }), yay()),
      sil: async (k: { id: string }) => (m.delete(k.id), yay()),
      notOku: async () => '',
      gorselAdresi: async () => '',
      aiDinle: (oku: (l: unknown[]) => void) => (setTimeout(() => oku([]), 100), () => {}),
      aiIste: async () => {
        throw new Error('Demo modunda yapay zekâ araştırması çalışmaz.');
      },
    };
    return new Proxy({}, { get: (_t, k: string) => ozel[k] ?? (async () => undefined) }) as Veri['rehber'];
  })();
  oturum(cb: (k: Kullanici | null) => void) {
    setTimeout(() => cb(ben), 50);
  }
  async girisYap() {}
  async cikis() {
    location.reload();
  }
  leadleriDinle(cb: (l: Lead[]) => void, hata: (e: Error) => void) {
    dinleyici = cb;
    // ?demo=hata: yükleme hatası görünümünü dener
    setTimeout(() => (location.search.includes('hata') ? hata(new Error('Ağ bağlantısı kurulamadı (demo).')) : yay()), location.search.includes('yavas') ? 4000 : 500);
    return () => (dinleyici = null);
  }
  async leadGuncelle(id: string, alanlar: Partial<Lead>, olay?: { tip: string; metin: string }) {
    const l = leads.find((x) => x.id === id);
    if (l) Object.assign(l, alanlar, olay ? { son_islem: `${ben.ad}: ${olay.metin}`, updated_at: new Date() } : {});
    setTimeout(yay, 50);
  }
  async olaylar(id: string): Promise<Olay[]> {
    const l = leads.find((x) => x.id === id)!;
    return bekle([
      { id: '1', tip: 'not', metin: 'Perşembe 14.00 için uygun olduklarını söylediler.', yazan_ad: 'Demo Yönetici', zaman: new Date(simdi - 3600000) },
      { id: '2', tip: 'durum', metin: 'Durum: Yeni → İnceleniyor', yazan_ad: 'Merve Aksoy', zaman: new Date(simdi - 7200000) },
      { id: '3', tip: 'sistem', metin: 'Başvuru web sitesinden alındı', yazan_ad: 'Sistem', zaman: l.created_at },
    ]);
  }
  async notEkle() {}
  async leadSil(id: string) {
    leads.splice(leads.findIndex((x) => x.id === id), 1);
    yay();
  }
  async leadDosyasi() {}
  async epostaKuyruga(e: unknown[]) {
    return e.length;
  }
  epostalariDinle(cb: (e: Eposta[]) => void) {
    setTimeout(() => cb([]), 200);
    return () => {};
  }
  async silmeTalepleri() {
    return bekle([]);
  }
  async paketler() {
    return bekle([]);
  }
  async paketKaydet() {}
  async icerik() {
    return bekle(null);
  }
  async icerikKaydet() {}
  async yayinDurumu() {
    return bekle({ istendi_at: new Date(simdi - 2 * 86400000), istendi_by_ad: 'Demo Yönetici', not: '', son_icerik_at: new Date(simdi - 86400000), yayinlandi_at: new Date(simdi - 3 * 86400000) });
  }
  async yayinIste(): Promise<'elle'> {
    return 'elle';
  }
  async ayarlar() {
    return bekle({ support_phone_1: '0555 000 00 00', support_phone_2: '', support_whatsapp: '', support_email_1: 'destek@example.com', support_email_2: '', store_url_android: '', store_url_ios: '', web_bakim: false, web_bakim_sayfalar: ['rehber-basvuru'], web_bakim_baslik: { tr: '', en: '', ar: '' }, web_bakim_mesaj: { tr: '', en: '', ar: '' }, web_bakim_updated_at: null });
  }
  async ayarlarKaydet() {}
  async satinAlmalar() {
    return bekle(Array.from({ length: 12 }, (_, i) => ({ id: `s${i}`, uid: 'u', platform: 'android', product: 'umre_paketi_30g', paket: i % 3 ? 'umre' : 'aile', paid_until: null, created_at: new Date(simdi - i * 86400000) })));
  }
  async haklar() {
    return bekle([{ uid: 'u1', paket: 'full', status: 'pending_approval', source: 'web', paid_until: null, updated_at: new Date() }, { uid: 'u2', paket: 'full', status: 'pending_approval', source: 'web', paid_until: null, updated_at: new Date() }]);
  }
  async hakEdisler() {
    return bekle([]);
  }
}

/** Acenteler/kişiler bölümünün demo verisi (yalnız tasarım denetimi; yazma işlemleri bellekte). */
function demoUygulama(): Veri['uygulama'] {
  type U = Veri['uygulama'];
  type Ac = Parameters<Parameters<U['acenteleriDinle']>[0]>[0][number];
  type Ki = Parameters<Parameters<U['kisileriDinle']>[0]>[0][number];
  const logo = '';
  const acenteler: Ac[] = [
    { id: 'demo_agency_hekzapot', demo: true, name: 'Hekzapot Turizm', phone: '0332 555 12 12', email: 'bilgi@hekzapot.example', address: 'Selçuklu / Konya', description: 'Ramazan ve sömestr umre kafileleri.', is_active: true, logo_base64: logo, giris_slug: 'hekzapot' },
    { id: 'ag2', demo: false, name: 'Safa Seyahat', phone: '0212 444 00 00', email: '', address: 'Fatih / İstanbul', description: '', is_active: true, logo_base64: '', giris_slug: '' },
    { id: 'ag3', demo: false, name: 'Mavi Kubbe Turizm', phone: '', email: 'iletisim@mavikubbe.example', address: '', description: '', is_active: false, logo_base64: '', giris_slug: 'mavi-kubbe' },
  ] as Ac[];
  const kisiler: Ki[] = [
    { id: 'k1', ad: 'Ahmet Yılmaz', rol: 'acente_admin', agencyId: 'demo_agency_hekzapot', loginId: '4821937', bireysel: false, demo: true, devreDisi: false, tasinabilir: true },
    { id: 'k2', ad: 'Zeynep Kara', rol: 'acente_admin', agencyId: 'demo_agency_hekzapot', loginId: '5390214', bireysel: false, demo: true, devreDisi: false, tasinabilir: true },
    { id: 'k3', ad: 'Ömer Faruk Aydın', rol: 'rehber', agencyId: 'demo_agency_hekzapot', loginId: '7070701', bireysel: false, demo: true, devreDisi: false, tasinabilir: false },
    { id: 'k4', ad: 'Fatma Şahin', rol: 'misafir', agencyId: 'demo_agency_hekzapot', loginId: '6120458', bireysel: false, demo: true, devreDisi: false, tasinabilir: true },
    ...['Hasan Kurt', 'Emine Yıldız', 'Yusuf Doğan', 'Rabia Güneş', 'Osman Tekin', 'Kübra Erdoğan'].map((ad, i) => ({
      id: `h${i}`, ad, rol: 'misafir', agencyId: i < 4 ? 'demo_agency_hekzapot' : 'ag2', loginId: String(6200000 + i), bireysel: i === 5, demo: true,
      devreDisi: false, tasinabilir: true, telefon: `0532 100 20 ${10 + i}`, konumIzni: i !== 5,
    })),
  ].map((k) => ({ konumIzni: true, telefon: '', ...k })) as Ki[];
  const yeniSifre = () => Math.random().toString(36).slice(2, 8) + 'Xk7';
  return new Proxy({
    acenteleriDinle: (cb: (a: Ac[]) => void) => (setTimeout(() => cb(acenteler), 200), () => {}),
    kisileriDinle: (cb: (k: Ki[]) => void, _h: unknown, id?: string) => (setTimeout(() => cb(kisiler.filter((k) => !id || k.agencyId === id)), 200), () => {}),
    konumuDinle: (_k: unknown, cb: (x: null) => void) => (cb(null), () => {}),
    acenteKaydet: async () => bekle(undefined),
    kisiEkle: async () => bekle({ loginId: '8364102', sifre: yeniSifre() }),
    girisBilgisiYenile: async () => bekle({ loginId: '9102745', sifre: yeniSifre(), yeniHesap: true }),
    ilkSifre: async () => bekle('Ornek4821'),
  } as Record<string, unknown>, {
    get: (h, k) => (k in h ? h[k as string] : async () => undefined),
  }) as unknown as U;
}

/** Konum ve SOS demo verisi: Kâbe çevresinde örnek konumlar (biri eski, biri yok) ve bir açık SOS. */
function demoSaha(): Veri['saha'] {
  type S = Veri['saha'];
  type Sos = Parameters<Parameters<S['sosDinle']>[0]>[0][number];
  type Kn = Parameters<Parameters<S['konumlariDinle']>[1]>[0] extends Map<string, infer V> ? V : never;
  let sos: Sos[] = [{
    id: 'x1', uid: 'h1', acenteId: 'demo_agency_hekzapot', ad: 'Emine Yıldız', telefon: '0532 100 20 11', seferAd: 'Şubat 2027 Mekke', otelAd: 'Hilton Suites Makkah',
    lat: 21.4241, lng: 39.8249, dogruluk: 18, konumZaman: new Date(simdi - 2 * 60000), zaman: new Date(simdi - 4 * 60000), gordu: '',
  }];
  const dinleyen = new Set<(l: Sos[]) => void>();
  const yaySos = () => dinleyen.forEach((f) => f([...sos]));
  const ornek: Record<string, string[]> = { demo_agency_hekzapot: ['k1', 'k3', 'k4', 'h0', 'h1', 'h2'], ag2: ['h4'] };
  return {
    sosDinle: (cb: (l: Sos[]) => void) => { dinleyen.add(cb); setTimeout(() => cb([...sos]), 150); return () => dinleyen.delete(cb); },
    sosGordum: async (id: string) => { sos = sos.map((x) => (x.id === id ? { ...x, gordu: ben.ad } : x)); yaySos(); },
    sosCozuldu: async (id: string) => { sos = sos.filter((x) => x.id !== id); yaySos(); },
    konumlariDinle: (idler: string[], cb: (m: Map<string, Kn>) => void) => {
      const m = new Map<string, Kn>();
      let i = 0;
      for (const a of idler) for (const uid of ornek[a] ?? []) {
        i++;
        const once = uid === 'h2' ? 2 * 3600e3 : (i % 5) * 60e3;
        m.set(`${a}/${uid}`, { lat: 21.4225 + Math.sin(i * 1.7) * 0.004, lng: 39.8262 + Math.cos(i * 1.3) * 0.005, zaman: new Date(simdi - once), dogruluk: 10 + i });
      }
      setTimeout(() => cb(m), 200);
      return () => {};
    },
  } as unknown as S;
}
