// Demo veri katmanı: /yonetim/#demo. Firebase'e bağlanmaz; örnek veri bellekte, sayfa yenilenince sıfırlanır.
// Kişi adları, e-postalar ve firmalar uydurmadır (example.com).
import type { Eposta, Hak, HakEdis, IcerikBelgesi, Kullanici, Lead, LeadDurum, LeadTur, Olay, Paket, SatinAlma, SilmeTalebi, UygulamaAyarlari, Veri, YayinDurumu } from './tipler';

const ADLAR = ['Ahmet Yılmaz', 'Ayşe Demir', 'Mehmet Kaya', 'Fatma Şahin', 'Mustafa Çelik', 'Zeynep Arslan', 'Hüseyin Koç', 'Elif Aydın', 'İbrahim Öztürk', 'Hatice Kılıç', 'Yusuf Doğan', 'Emine Aslan', 'Ömer Çetin', 'Meryem Kara', 'Hasan Yıldız', 'Rabia Özdemir', 'Abdullah Polat', 'Kübra Erdoğan'];
const FIRMALAR = ['Nur Turizm', 'Safa Seyahat', 'Mavi Kubbe Turizm', 'Bereket Tur', 'Hira Turizm', 'Rahle Seyahat', 'Mina Tur', 'Kevser Turizm'];
const ESNAF = ['Medine Hurma Evi', 'Mekke Parfüm', 'Zemzem Hediyelik', 'Haram Kitabevi', 'Taif Gül Yağı'];
const SEHIR = ['İstanbul', 'Ankara', 'İzmir', 'Konya', 'Bursa', 'Kayseri', 'Mekke', 'Medine'];
const TURLER: LeadTur[] = ['acente', 'acente', 'acente', 'esnaf', 'esnaf', 'rehber', 'destek', 'destek', 'full_umre', 'silme'];
const DURUMLAR: LeadDurum[] = ['yeni', 'yeni', 'yeni', 'inceleniyor', 'iletisimde', 'olumlu', 'olumsuz', 'kapandi'];

let tohum = 7;
const rnd = () => ((tohum = (tohum * 16807) % 2147483647) / 2147483647);
const sec = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
const gunOnce = (g: number) => new Date(Date.now() - g * 86400000 - Math.floor(rnd() * 86400000));
const bekle = (ms = 250) => new Promise((r) => setTimeout(r, ms));
const eposta = (ad: string) =>
  ad.toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/\s+/g, '.') + '@example.com';

function leadUret(i: number): Lead {
  const tur = sec(TURLER);
  const ad = ADLAR[(i * 7 + 3) % ADLAR.length];
  const t = gunOnce(i * 0.7);
  const alanlar: Record<string, string> = {};
  let firma = '';
  let mesaj = '';
  if (tur === 'acente') {
    firma = sec(FIRMALAR);
    alanlar.yillikHaci = sec(['0-100', '100-500', '500-1000', '1000+']);
    mesaj = sec(['Kafile takibini denemek istiyoruz.', 'Ramazan dönemi için demo rica ediyoruz.', 'Telsiz özelliğini merak ediyoruz.', '']);
  } else if (tur === 'esnaf') {
    firma = sec(ESNAF);
    alanlar.isletmeTuru = sec(['Hediyelik', 'Lokanta', 'Parfüm', 'Kitabevi']);
  } else if (tur === 'rehber') {
    alanlar.bolge = sec(['Mekke', 'Medine', 'Mekke ve Medine']);
    alanlar.diller = sec(['Türkçe, Arapça', 'Türkçe, İngilizce', 'Türkçe']);
    mesaj = `${2 + Math.floor(rnd() * 12)} yıldır umre rehberliği yapıyorum.`;
  } else if (tur === 'destek') {
    alanlar.konu = sec(['Ödeme', 'Giriş sorunu', 'Öneri', 'Diğer']);
    mesaj = sec(['Paket satın aldım ama görünmüyor.', 'Şifremi unuttum, Kullanıcı ID ile giremiyorum.', 'Uygulamaya Medine ziyaret yerleri eklenebilir mi?']);
  } else if (tur === 'full_umre') {
    alanlar.kisi = String(1 + Math.floor(rnd() * 5));
    alanlar.ay = sec(['Ocak', 'Şubat', 'Mart', 'Ramazan']);
  } else {
    mesaj = 'Hesabıma artık erişemiyorum, verilerimin silinmesini istiyorum.';
  }
  const durum = i < 5 ? 'yeni' : sec(DURUMLAR);
  return {
    id: `demo${i}`,
    tur,
    durum,
    ad,
    eposta: eposta(ad),
    telefon: `05${30 + Math.floor(rnd() * 30)} ${100 + Math.floor(rnd() * 900)} ${10 + Math.floor(rnd() * 90)} ${10 + Math.floor(rnd() * 90)}`,
    firma,
    sehir: sec(SEHIR),
    mesaj,
    alanlar,
    dil: sec(['tr', 'tr', 'tr', 'en', 'ar']),
    belge: tur === 'rehber' ? { ad: 'rehberlik-belgesi.pdf', boyut: 482113, tur: 'application/pdf', anahtar: 'demo' } : null,
    okundu: durum !== 'yeni',
    atanan_uid: '',
    atanan_ad: '',
    son_islem: durum === 'yeni' ? '' : 'Demo Yönetici: Telefonla arandı',
    created_at: t,
    updated_at: t,
  };
}

const VARSAYILAN_PAKET = (id: Paket['id'], sira: number, ad: string, fiyat: number, para: 'TRY' | 'USD', sure: string, maddeler: string[]): Paket => ({
  id,
  sira,
  aktif: true,
  ad: { tr: ad, en: '', ar: '' },
  rozet: { tr: '', en: '', ar: '' },
  sure_metni: { tr: sure, en: '', ar: '' },
  fiyat,
  para,
  sure_gun: 30,
  kisi: 1,
  maddeler: maddeler.map((tr) => ({ tr, en: '', ar: '' })),
  magaza_urun: { android: '', ios: '' },
  updated_at: gunOnce(3),
  updated_by_ad: 'Demo Yönetici',
});

export class DemoVeri implements Veri {
  readonly demo = true;
  private ben: Kullanici = { uid: 'demo', ad: 'Demo Yönetici', rol: 'super_admin', loginId: '1234567' };
  private leads: Lead[] = Array.from({ length: 64 }, (_, i) => leadUret(i));
  private olayMap = new Map<string, Olay[]>();
  private epostalar: Eposta[] = [];
  private leadDinleyici: ((l: Lead[]) => void)[] = [];
  private epostaDinleyici: ((e: Eposta[]) => void)[] = [];
  private icerikMap = new Map<string, IcerikBelgesi>();
  private paketMap = new Map<string, Paket>([
    ['umre', VARSAYILAN_PAKET('umre', 1, 'Umre Paketi', 349.99, 'TRY', '30 gün · tek kişi', ['Sesli rehber', 'Gezilecek yerler', 'Esnaf indirimleri'])],
  ]);
  private ayar: UygulamaAyarlari = {
    support_phone_1: '0555 021 6974',
    support_phone_2: '',
    support_whatsapp: '',
    support_email_1: 'destek@umrerehberim.com',
    support_email_2: '',
    web_bakim: false,
    web_bakim_mesaj: { tr: '', en: '', ar: '' },
    web_bakim_updated_at: null,
  };
  private yayin: YayinDurumu = { istendi_at: gunOnce(2), istendi_by_ad: 'Demo Yönetici', not: '', son_icerik_at: gunOnce(1) };

  constructor(rol: Kullanici['rol'] = 'super_admin') {
    this.ben.rol = rol;
    for (const l of this.leads.slice(5)) {
      this.olayMap.set(l.id, [
        { id: 'o1', tip: 'sistem', metin: 'Başvuru web sitesinden alındı', yazan_ad: 'Sistem', zaman: l.created_at },
        { id: 'o2', tip: 'not', metin: 'Telefonla arandı, e-posta ile bilgi istendi.', yazan_ad: 'Demo Yönetici', zaman: l.updated_at },
      ]);
    }
    for (let i = 0; i < 12; i++) {
      const l = this.leads[i + 5];
      this.epostalar.push({
        id: `e${i}`,
        kime: l.eposta,
        kime_ad: l.ad,
        konu: 'Umre Rehberim demo talebiniz',
        govde: '…',
        lead_id: l.id,
        durum: i === 0 ? 'hata' : i < 3 ? 'bekliyor' : 'gonderildi',
        hata: i === 0 ? 'SMTP: alıcı reddedildi' : '',
        olusturan_ad: 'Demo Yönetici',
        created_at: gunOnce(i),
        gonderildi_at: i >= 3 ? gunOnce(i) : null,
      });
    }
  }

  oturum(cb: (k: Kullanici | null) => void) {
    setTimeout(() => cb(this.ben), 50);
  }
  async girisYap() {}
  async cikis() {
    location.hash = '';
    location.reload();
  }

  private yayinla() {
    const l = [...this.leads];
    this.leadDinleyici.forEach((f) => f(l));
  }
  leadleriDinle(cb: (l: Lead[]) => void) {
    this.leadDinleyici.push(cb);
    setTimeout(() => cb([...this.leads]), 150);
    // canlılık: 40 sn'de bir yeni başvuru
    const z = setInterval(() => {
      const yeni = leadUret(this.leads.length + 100);
      yeni.id = `demo-y${Date.now()}`;
      yeni.created_at = yeni.updated_at = new Date();
      yeni.durum = 'yeni';
      yeni.okundu = false;
      this.leads.unshift(yeni);
      this.yayinla();
    }, 40000);
    return () => {
      clearInterval(z);
      this.leadDinleyici = this.leadDinleyici.filter((f) => f !== cb);
    };
  }
  async leadGuncelle(id: string, alanlar: Partial<Lead>, olay?: { tip: 'not' | 'durum' | 'eposta'; metin: string }) {
    await bekle();
    const l = this.leads.find((x) => x.id === id);
    if (!l) throw new Error('Bulunamadı');
    Object.assign(l, alanlar, { updated_at: new Date() });
    if (olay) {
      l.son_islem = `${this.ben.ad}: ${olay.metin}`.slice(0, 200);
      this.olayMap.set(id, [{ id: String(Date.now()), tip: olay.tip, metin: olay.metin, yazan_ad: this.ben.ad, zaman: new Date() }, ...(this.olayMap.get(id) ?? [])]);
    }
    this.yayinla();
  }
  async olaylar(id: string) {
    await bekle(150);
    return this.olayMap.get(id) ?? [{ id: 's', tip: 'sistem' as const, metin: 'Başvuru web sitesinden alındı', yazan_ad: 'Sistem', zaman: this.leads.find((l) => l.id === id)?.created_at ?? null }];
  }
  notEkle(id: string, metin: string) {
    return this.leadGuncelle(id, {}, { tip: 'not', metin });
  }
  async leadSil(id: string) {
    this.leads = this.leads.filter((l) => l.id !== id);
    this.yayinla();
  }
  async leadDosyasi() {
    throw new Error('Demo kipinde dosya indirilemez.');
  }
  async epostaKuyruga(liste: { kime: string; kime_ad: string; konu: string; govde: string; lead_id: string }[]) {
    await bekle();
    for (const e of liste) {
      const yeni: Eposta = { id: String(Math.random()), ...e, durum: 'bekliyor', hata: '', olusturan_ad: this.ben.ad, created_at: new Date(), gonderildi_at: null };
      this.epostalar.unshift(yeni);
      if (e.lead_id) await this.leadGuncelle(e.lead_id, {}, { tip: 'eposta', metin: `E-posta kuyruğa alındı: ${e.konu}` });
      setTimeout(() => {
        yeni.durum = 'gonderildi';
        yeni.gonderildi_at = new Date();
        this.epostaDinleyici.forEach((f) => f([...this.epostalar]));
      }, 4000);
    }
    this.epostaDinleyici.forEach((f) => f([...this.epostalar]));
    return liste.length;
  }
  epostalariDinle(cb: (e: Eposta[]) => void) {
    this.epostaDinleyici.push(cb);
    setTimeout(() => cb([...this.epostalar]), 100);
    return () => (this.epostaDinleyici = this.epostaDinleyici.filter((f) => f !== cb));
  }
  async silmeTalepleri(): Promise<SilmeTalebi[]> {
    await bekle();
    return [
      { uid: 'u1', user_name: 'Hasan Yıldız', user_type: 'misafir', agency_id: 'nur-turizm', login_id: '4821937', created_at: gunOnce(1) },
      { uid: 'u2', user_name: 'Rabia Özdemir', user_type: 'misafir', agency_id: 'safa', login_id: '7310284', created_at: gunOnce(6) },
    ];
  }
  async paketler() {
    await bekle();
    return [...this.paketMap.values()].map((p) => structuredClone(p));
  }
  async paketKaydet(p: Paket) {
    await bekle();
    this.paketMap.set(p.id, { ...structuredClone(p), updated_at: new Date(), updated_by_ad: this.ben.ad, varsayilan: false });
    this.yayin.son_icerik_at = new Date();
  }
  async icerik(sayfa: string) {
    await bekle(150);
    return this.icerikMap.get(sayfa) ?? null;
  }
  async icerikKaydet(sayfa: string, d: { tr: Record<string, unknown>; en: Record<string, unknown>; ar: Record<string, unknown> }) {
    await bekle();
    this.icerikMap.set(sayfa, { ...structuredClone(d), updated_at: new Date(), updated_by_ad: this.ben.ad });
    this.yayin.son_icerik_at = new Date();
  }
  async yayinDurumu() {
    await bekle(100);
    return { ...this.yayin };
  }
  async yayinIste(not: string): Promise<'elle'> {
    await bekle();
    this.yayin = { ...this.yayin, istendi_at: new Date(), istendi_by_ad: this.ben.ad, not };
    return 'elle';
  }
  async ayarlar() {
    await bekle(100);
    return structuredClone(this.ayar);
  }
  async ayarlarKaydet(a: Partial<UygulamaAyarlari>) {
    await bekle();
    Object.assign(this.ayar, a);
    if ('web_bakim' in a) this.ayar.web_bakim_updated_at = new Date();
  }
  async satinAlmalar(baslangic?: Date): Promise<SatinAlma[]> {
    await bekle();
    const hepsi: SatinAlma[] = Array.from({ length: 140 }, (_, i) => {
      const paket = rnd() < 0.72 ? 'umre' : 'aile';
      return {
        id: `p${i}`,
        uid: `u${i}`,
        platform: rnd() < 0.68 ? 'android' : 'ios',
        product: paket === 'umre' ? 'umre_paketi_30g' : 'aile_paketi_30g',
        paket,
        paid_until: null,
        created_at: gunOnce(i * 1.3),
      };
    });
    return baslangic ? hepsi.filter((x) => x.created_at && x.created_at >= baslangic) : hepsi;
  }
  async haklar(yalnizFullBekleyen = false): Promise<Hak[]> {
    await bekle();
    const hepsi: Hak[] = [
      { uid: 'f1', paket: 'full', status: 'pending_approval', source: 'request', paid_until: gunOnce(-20), updated_at: gunOnce(1) },
      { uid: 'f2', paket: 'full', status: 'pending_approval', source: 'request', paid_until: gunOnce(-25), updated_at: gunOnce(3) },
      { uid: 'f3', paket: 'full', status: 'active', source: 'admin', paid_until: gunOnce(-8), updated_at: gunOnce(9) },
      ...Array.from({ length: 58 }, (_, i) => ({ uid: `a${i}`, paket: rnd() < 0.7 ? 'umre' : 'aile', status: 'active', source: 'store', paid_until: gunOnce(-(i % 30)), updated_at: gunOnce(i) })),
    ];
    return yalnizFullBekleyen ? hepsi.filter((x) => x.paket === 'full' && x.status === 'pending_approval') : hepsi;
  }
  async hakEdisler(): Promise<HakEdis[]> {
    await bekle();
    const donem = (g: number) => gunOnce(g).toISOString().slice(0, 7);
    return ESNAF.flatMap((ad, i) =>
      [0, 31].map((g, j) => {
        const gross = 8000 + Math.round(rnd() * 20000);
        const komisyon = Math.round(gross * 0.08);
        return {
          id: `${i}${j}`,
          shop_name: ad,
          period: donem(g),
          tx_count: 20 + Math.floor(rnd() * 80),
          gross,
          net: gross - komisyon,
          commission_total: komisyon,
          platform_share: Math.round(komisyon * 0.6),
          agency_share: Math.round(komisyon * 0.4),
          status: j === 0 ? 'bekliyor' : 'odendi',
          paid_at: j === 0 ? null : gunOnce(5),
        };
      }),
    );
  }
}
