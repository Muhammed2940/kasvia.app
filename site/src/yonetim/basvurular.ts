// Başvurular: acente demo talepleri, esnaf, rehber, destek, Full Umre, web hesap silme (leads koleksiyonu).
import type { Baglam } from './baglam';
import { DURUM_AD, DURUMLAR, LEAD_TUR_AD, LEAD_TUR_KISA, type Lead, type LeadDurum, type LeadTur } from './tipler';
import { alan, bildir, bos, boyutla, cekmece, csvIndir, doldur, dugme, el, hataGoster, ikon, onayla, onceYaz, pencere, rozet, tarihSaat, yukleniyor } from './ui';

const DURUM_SINIF: Record<LeadDurum, string> = {
  yeni: 'yn-r-yeni',
  inceleniyor: 'yn-r-bilgi',
  iletisimde: 'yn-r-bilgi',
  olumlu: 'yn-r-iyi',
  olumsuz: 'yn-r-kotu',
  kapandi: 'yn-r-sonuk',
};
const ALAN_AD: Record<string, string> = {
  yillikHaci: 'Yıllık hacı sayısı',
  isletmeTuru: 'İşletme türü',
  bolge: 'Bölge',
  diller: 'Diller',
  konu: 'Konu',
  kisi: 'Kişi sayısı',
  ay: 'Tercih edilen ay',
};
const DIL_AD = { tr: 'Türkçe', en: 'İngilizce', ar: 'Arapça' };

// ---------- e-posta şablonları ({ad}, {firma} yer tutucuları; alıcının diline göre TR/EN) ----------
type Sablon = { ad: string; turler: LeadTur[] | 'hepsi'; tr: [string, string]; en: [string, string] };
const IMZA_TR = '\n\nSaygılarımızla,\nUmre Rehberim ekibi';
const IMZA_EN = '\n\nKind regards,\nThe My Umrah Guide team';
export const SABLONLAR: Sablon[] = [
  {
    ad: 'Demo talebi: teşekkür ve randevu',
    turler: ['acente'],
    tr: ['Umre Rehberim demo talebiniz', 'Merhaba {ad},\n\n{firma} adına ilettiğiniz demo talebi için teşekkür ederiz. Acente panelimizi size canlı olarak göstermek isteriz. Size uygun bir gün ve saati bu e-postaya yanıt vererek bildirebilir misiniz?' + IMZA_TR],
    en: ['Your My Umrah Guide demo request', 'Hello {ad},\n\nThank you for your demo request on behalf of {firma}. We would love to show you our agency panel live. Could you reply with a day and time that suits you?' + IMZA_EN],
  },
  {
    ad: 'Esnaf başvurusu: alındı',
    turler: ['esnaf'],
    tr: ['Esnaf başvurunuz alındı', 'Merhaba {ad},\n\n{firma} için yaptığınız anlaşmalı esnaf başvurusu elimize ulaştı. Ekibimiz başvurunuzu inceleyip kısa süre içinde sizinle iletişime geçecek.' + IMZA_TR],
    en: ['We have received your merchant application', 'Hello {ad},\n\nWe have received your partner merchant application for {firma}. Our team will review it and get back to you shortly.' + IMZA_EN],
  },
  {
    ad: 'Esnaf başvurusu: onaylandı',
    turler: ['esnaf'],
    tr: ['Esnaf başvurunuz onaylandı', 'Merhaba {ad},\n\n{firma} için yaptığınız başvuru onaylandı. Dükkan kodunuz ve giriş bilgileriniz ayrıca iletilecek. Umre Rehberim ailesine hoş geldiniz.' + IMZA_TR],
    en: ['Your merchant application is approved', 'Hello {ad},\n\nYour application for {firma} has been approved. Your shop code and sign-in details will be sent separately. Welcome to My Umrah Guide.' + IMZA_EN],
  },
  {
    ad: 'Rehber başvurusu: alındı',
    turler: ['rehber'],
    tr: ['Rehber başvurunuz alındı', 'Merhaba {ad},\n\nRehberlik başvurunuz ve belgeniz elimize ulaştı. İnceleme tamamlanınca sizinle iletişime geçeceğiz.' + IMZA_TR],
    en: ['We have received your guide application', 'Hello {ad},\n\nWe have received your guide application and document. We will contact you once the review is complete.' + IMZA_EN],
  },
  {
    ad: 'Full Umre: ön görüşme',
    turler: ['full_umre'],
    tr: ['Full Umre Paketi başvurunuz', 'Merhaba {ad},\n\nFull Umre Paketi başvurunuz için teşekkür ederiz. Tarih, kişi sayısı ve konaklama tercihlerinizi netleştirmek için sizi telefonla arayacağız. Dilerseniz bu e-postaya uygun olduğunuz saatleri yazabilirsiniz.' + IMZA_TR],
    en: ['Your Full Umrah Package application', 'Hello {ad},\n\nThank you for applying for the Full Umrah Package. We will call you to confirm dates, number of travellers and accommodation preferences. You may also reply with times that suit you.' + IMZA_EN],
  },
  {
    ad: 'Destek: yanıt',
    turler: ['destek'],
    tr: ['Destek talebiniz hakkında', 'Merhaba {ad},\n\nBize yazdığınız için teşekkür ederiz.\n\n' + IMZA_TR.trim()],
    en: ['About your support request', 'Hello {ad},\n\nThank you for contacting us.\n\n' + IMZA_EN.trim()],
  },
  {
    ad: 'Hesap silme: tamamlandı',
    turler: ['silme'],
    tr: ['Hesap silme talebiniz tamamlandı', 'Merhaba {ad},\n\nHesap silme talebiniz işleme alındı ve hesabınıza bağlı kişisel veriler silindi. Yasal saklama yükümlülüğü olan kayıtlar yasal süre sonunda silinecektir.' + IMZA_TR],
    en: ['Your account deletion request is complete', 'Hello {ad},\n\nYour account deletion request has been processed and the personal data linked to your account has been deleted. Records we are legally required to keep will be deleted at the end of the statutory period.' + IMZA_EN],
  },
  { ad: 'Boş', turler: 'hepsi', tr: ['', 'Merhaba {ad},\n\n' + IMZA_TR.trim()], en: ['', 'Hello {ad},\n\n' + IMZA_EN.trim()] },
];
// Değiştirme işlevle yapılır: addaki $& / $$ gibi diziler özel anlam taşımasın.
const yerTut = (s: string, l: Lead) => s.replace(/\{ad\}/g, () => l.ad.split(' ')[0] || l.ad).replace(/\{firma\}/g, () => l.firma || (l.dil === 'tr' ? 'işletmeniz' : 'your company'));

/** Tek ya da çok alıcıya e-posta: kuyruğa yaz (sunucu gönderir); tek alıcıda e-posta uygulamasında açma seçeneği. */
export function epostaPenceresi(b: Baglam, leads: Lead[], bitince?: () => void) {
  const alicilar = leads.filter((l) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(l.eposta));
  if (!alicilar.length) return bildir('Seçilenlerde geçerli e-posta adresi yok.', 'hata');
  const turler = new Set(alicilar.map((l) => l.tur));
  const uygun = SABLONLAR.filter((s) => s.turler === 'hepsi' || s.turler.some((t) => turler.has(t)));
  const sablonSec = el('select', {}, uygun.map((s, i) => el('option', { value: String(i) }, s.ad)));
  const ornek = alicilar[0];
  const ingilizce = ornek.dil !== 'tr';
  const dilSec = el('select', {}, el('option', { value: 'tr' }, 'Türkçe'), el('option', { value: 'en' }, 'English'));
  dilSec.value = ingilizce ? 'en' : 'tr';
  const konu = el('input', { type: 'text', maxlength: '200' });
  const govde = el('textarea', { rows: '12', maxlength: '20000' });
  const uygula = () => {
    const s = uygun[Number(sablonSec.value)];
    const [k, g] = s[dilSec.value as 'tr' | 'en'];
    konu.value = k;
    govde.value = g;
    boyutla(govde);
  };
  sablonSec.onchange = uygula;
  dilSec.onchange = uygula;
  uygula();
  const icerik = el(
    'div',
    { class: 'yn-form' },
    el('div', { class: 'yn-alici' }, ikon('kullanici', 16), alicilar.length === 1 ? `${ornek.ad} <${ornek.eposta}>` : `${alicilar.length} alıcı (her birine ayrı e-posta, {ad} ve {firma} kişiye göre dolar)`),
    leads.length > alicilar.length ? el('p', { class: 'yn-uyari' }, `${leads.length - alicilar.length} kayıtta geçerli e-posta yok, atlandı.`) : null,
    el('div', { class: 'yn-ikili' }, alan('Şablon', sablonSec), alan('Dil', dilSec)),
    alan('Konu', konu),
    alan('İleti', govde, '{ad} alıcının adına, {firma} firma adına dönüşür.'),
    el('p', { class: 'yn-ipucu' }, b.veri.demo ? 'Demo kipi: e-posta gönderilmez.' : 'Kuyruğa alınan e-postaları sunucu (umre-api) dakikada bir gönderir. Sunucu kurulana kadar kuyrukta bekler; tek alıcıda "E-posta uygulamasında aç" ile hemen gönderebilirsiniz.'),
  );
  govde.oninput = () => boyutla(govde);
  const tekSatir = (x: string) => x.replace(/[\r\n\u2028\u2029]+/g, ' ').trim();
  const kisisel = (l: Lead) => ({ kime: tekSatir(l.eposta), kime_ad: tekSatir(l.ad), konu: tekSatir(yerTut(konu.value.trim(), l)), govde: yerTut(govde.value, l), lead_id: l.id });
  const dugmeler: Parameters<typeof pencere>[2] = [{ metin: 'Vazgeç' }];
  if (alicilar.length === 1) {
    dugmeler.push({
      metin: 'E-posta uygulamasında aç',
      tik: async () => {
        const e = kisisel(ornek);
        if (!e.konu) throw new Error('Konu boş olamaz');
        location.href = `mailto:${encodeURIComponent(e.kime)}?subject=${encodeURIComponent(e.konu)}&body=${encodeURIComponent(e.govde)}`;
        if (ornek.id) await b.veri.leadGuncelle(ornek.id, ornek.durum === 'yeni' ? { durum: 'iletisimde', okundu: true } : {}, { tip: 'eposta', metin: `E-posta uygulamasıyla yazıldı: ${e.konu}` });
        bitince?.();
      },
    });
  }
  dugmeler.push({
    metin: alicilar.length === 1 ? 'Kuyruğa al' : `${alicilar.length} e-postayı kuyruğa al`,
    tur: 'ana',
    tik: async () => {
      if (!konu.value.trim() || !govde.value.trim()) throw new Error('Konu ve ileti boş olamaz');
      if (alicilar.length > 1 && !(await onayla(`${alicilar.length} kişiye e-posta kuyruğa alınacak. Devam edilsin mi?`, 'Kuyruğa al'))) return false;
      const n = await b.veri.epostaKuyruga(alicilar.map(kisisel));
      bildir(`${n} e-posta kuyruğa alındı.`);
      bitince?.();
    },
  });
  pencere(alicilar.length === 1 ? 'E-posta gönder' : 'Toplu e-posta', icerik, dugmeler, true);
}

// ---------- ayrıntı çekmecesi ----------
function ayrinti(b: Baglam, id: string) {
  const l0 = b.leads.find((x) => x.id === id);
  if (!l0) return;
  if (!l0.okundu) b.veri.leadGuncelle(id, { okundu: true }).catch(() => {});
  const govde = el('div', { class: 'yn-ayrinti' });
  const baslik = el('div', {});
  // Not alanı yeniden çizimlerde korunur: yazarken yeni başvuru düşerse metin kaybolmaz.
  const notAlan = el('textarea', { rows: '3', placeholder: 'Not ekle (ör. "Telefonla arandı, fiyat teklifi istendi")', maxlength: '4000' });
  let sonHal = '';
  const ciz = async () => {
    const l = b.leads.find((x) => x.id === id) ?? l0;
    sonHal = JSON.stringify(l);
    doldur(baslik, 
      el('h3', {}, l.ad || '(adsız)'),
      el('div', { class: 'yn-satir-alt' }, rozet(LEAD_TUR_AD[l.tur]), rozet(DURUM_AD[l.durum], DURUM_SINIF[l.durum]), el('span', {}, tarihSaat(l.created_at))),
    );
    const bilgi = el(
      'dl',
      { class: 'yn-dl' },
      [
        ['E-posta', l.eposta ? el('a', { href: `mailto:${encodeURIComponent(l.eposta)}` }, l.eposta) : '—'],
        ['Telefon', l.telefon ? el('a', { href: `tel:${l.telefon.replace(/[^\d+]/g, '')}` }, l.telefon) : '—'],
        l.firma ? ['Firma / işletme', l.firma] : null,
        l.sehir ? ['Şehir', l.sehir] : null,
        ...Object.entries(l.alanlar ?? {})
          .filter(([, v]) => v)
          .map(([k, v]) => [ALAN_AD[k] ?? k, v] as [string, string]),
        ['Site dili', DIL_AD[l.dil] ?? l.dil],
        l.atanan_ad ? ['Sorumlu', l.atanan_ad] : null,
      ]
        .filter(Boolean)
        .map((s) => [el('dt', {}, (s as [string, unknown])[0]), el('dd', {}, (s as [string, Node | string])[1])]),
    );
    const durumlar = el(
      'div',
      { class: 'yn-durumlar', role: 'group', 'aria-label': 'Durum' },
      DURUMLAR.map((d) =>
        el(
          'button',
          {
            class: `yn-durum-dugme ${l.durum === d ? 'secili' : ''}`,
            'aria-pressed': String(l.durum === d),
            onclick: async () => {
              if (l.durum === d) return;
              try {
                await b.veri.leadGuncelle(l.id, { durum: d, okundu: true }, { tip: 'durum', metin: `Durum: ${DURUM_AD[l.durum]} → ${DURUM_AD[d]}` });
                bildir(`Durum: ${DURUM_AD[d]}`);
              } catch (e) {
                hataGoster(e);
              }
            },
          },
          DURUM_AD[d],
        ),
      ),
    );
    notAlan.oninput = () => boyutla(notAlan);
    const zaman = el('ol', { class: 'yn-zaman' }, el('li', {}, yukleniyor()));
    b.veri.olaylar(l.id).then(
      (o) =>
        doldur(zaman, 
          ...(o.length
            ? o.map((x) => el('li', { class: `yn-olay-${x.tip}` }, el('div', { class: 'yn-olay-bas' }, el('strong', {}, x.yazan_ad || 'Sistem'), el('span', {}, onceYaz(x.zaman))), el('p', {}, x.metin)))
            : [el('li', {}, 'Henüz kayıt yok.')]),
        ),
      (e) => doldur(zaman, el('li', {}, (e as Error).message)),
    );
    doldur(govde, 
      el(
        'div',
        { class: 'yn-arac' },
        dugme('E-posta gönder', () => epostaPenceresi(b, [l], ciz), 'ana', 'posta'),
        l.atanan_uid !== b.ben.uid ? dugme('Üzerime al', () => b.veri.leadGuncelle(l.id, { atanan_uid: b.ben.uid, atanan_ad: b.ben.ad }, { tip: 'not', metin: 'Başvuruyu üzerine aldı' }), 'ikincil', 'kullanici') : null,
        l.belge ? dugme(`Belgeyi indir (${Math.round(l.belge.boyut / 1024)} KB)`, () => b.veri.leadDosyasi(l), 'ikincil', 'dosya') : null,
        b.superMi
          ? dugme(
              'Sil',
              async () => {
                if (!(await onayla('Bu başvuru ve tüm notları kalıcı olarak silinecek. KVKK silme talebi değilse "Kapandı" durumu yeterlidir.', 'Sil', true))) return;
                await b.veri.leadSil(l.id);
                kapat();
                bildir('Başvuru silindi.');
              },
              'tehlike',
            )
          : null,
      ),
      el('h4', {}, 'Durum'),
      durumlar,
      el('h4', {}, 'Bilgiler'),
      bilgi,
      l.mesaj ? el('div', {}, el('h4', {}, 'Mesaj'), el('p', { class: 'yn-mesaj' }, l.mesaj)) : null,
      el('h4', {}, 'Not ve geçmiş'),
      el(
        'div',
        { class: 'yn-not-ekle' },
        notAlan,
        dugme('Notu kaydet', async () => {
          const m = notAlan.value.trim();
          if (!m) return;
          await b.veri.notEkle(l.id, m);
          notAlan.value = '';
          bildir('Not eklendi.');
        }, 'ana'),
      ),
      zaman,
    );
  };
  // Yalnız bu başvuru değişince yeniden çiz (başka kayıtların anlık görüntüleri atlanır).
  const durdur = b.dinle(() => {
    const l = b.leads.find((x) => x.id === id);
    if (l && JSON.stringify(l) !== sonHal) void ciz();
  });
  const kapat = cekmece(baslik, govde, () => durdur());
  void ciz();
}

// ---------- liste ----------
export function basvurular(kok: HTMLElement, b: Baglam, baslangicTur?: string) {
  let tur: LeadTur | 'hepsi' = baslangicTur && Object.hasOwn(LEAD_TUR_AD, baslangicTur) ? (baslangicTur as LeadTur) : 'hepsi';
  let durumSuz: LeadDurum | 'acik' | 'hepsi' = 'acik';
  const secili = new Set<string>();
  const ara = el('input', { type: 'search', class: 'yn-ara', placeholder: 'Ad, e-posta, telefon, firma, mesaj…', 'aria-label': 'Ara' });
  const durumSec = el(
    'select',
    { 'aria-label': 'Durum süzgeci' },
    el('option', { value: 'acik' }, 'Açık olanlar'),
    el('option', { value: 'hepsi' }, 'Tüm durumlar'),
    DURUMLAR.map((d) => el('option', { value: d }, DURUM_AD[d])),
  );
  const sekmeler = el('div', { class: 'yn-sekmeler', role: 'tablist' });
  const tablo = el('tbody');
  const ust = el('div', { class: 'yn-toplu' });
  const hepsiKutu = el('input', { type: 'checkbox', 'aria-label': 'Tümünü seç' });

  const suzulmus = () => {
    const q = ara.value.trim().toLocaleLowerCase('tr');
    return b.leads.filter(
      (l) =>
        (tur === 'hepsi' || l.tur === tur) &&
        (durumSuz === 'hepsi' || (durumSuz === 'acik' ? !['olumsuz', 'kapandi'].includes(l.durum) : l.durum === durumSuz)) &&
        (!q || [l.ad, l.eposta, l.telefon, l.firma, l.sehir, l.mesaj, ...Object.values(l.alanlar ?? {})].join(' ').toLocaleLowerCase('tr').includes(q)),
    );
  };

  const ciz = () => {
    if (!b.leadsHazir) {
      doldur(tablo, el('tr', {}, el('td', { colspan: '8' }, yukleniyor())));
      return;
    }
    const sayac = (t: LeadTur | 'hepsi') => b.leads.filter((l) => (t === 'hepsi' || l.tur === t) && l.durum === 'yeni').length;
    doldur(sekmeler, 
      ...(['hepsi', ...Object.keys(LEAD_TUR_AD)] as (LeadTur | 'hepsi')[]).map((t) => {
        const n = sayac(t);
        return el(
          'button',
          { role: 'tab', 'aria-selected': String(tur === t), class: tur === t ? 'secili' : '', onclick: () => ((tur = t), secili.clear(), ciz()) },
          t === 'hepsi' ? 'Tümü' : LEAD_TUR_KISA[t],
          n ? el('span', { class: 'yn-sayac', title: `${n} yeni` }, String(n)) : null,
        );
      }),
    );
    const liste = suzulmus();
    for (const id of [...secili]) if (!liste.some((l) => l.id === id)) secili.delete(id);
    hepsiKutu.checked = liste.length > 0 && secili.size === liste.length;
    doldur(tablo, 
      ...(liste.length
        ? liste.map((l) => {
            const kutu = el('input', { type: 'checkbox', 'aria-label': `${l.ad} seç`, checked: secili.has(l.id) });
            kutu.onclick = (e) => e.stopPropagation();
            kutu.onchange = () => (kutu.checked ? secili.add(l.id) : secili.delete(l.id), topluCiz(), (hepsiKutu.checked = secili.size === liste.length));
            return el(
              'tr',
              { class: l.okundu ? '' : 'yn-okunmadi', tabindex: '0', onclick: () => ayrinti(b, l.id), onkeydown: (e: KeyboardEvent) => e.key === 'Enter' && ayrinti(b, l.id) },
              el('td', { class: 'yn-kutu' }, kutu),
              el('td', {}, el('div', { class: 'yn-ad' }, l.ad || '(adsız)'), el('div', { class: 'yn-alt' }, l.eposta)),
              el('td', {}, rozet(LEAD_TUR_KISA[l.tur], 'yn-r-tur')),
              el('td', {}, l.firma || l.alanlar?.konu || l.alanlar?.bolge || '—'),
              el('td', { class: 'yn-alt-metin' }, l.telefon || '—'),
              el('td', {}, rozet(DURUM_AD[l.durum], DURUM_SINIF[l.durum])),
              el('td', { class: 'yn-alt-metin yn-son-islem', title: l.son_islem }, l.son_islem || '—'),
              el('td', { class: 'yn-alt-metin', title: tarihSaat(l.created_at) }, onceYaz(l.created_at)),
            );
          })
        : [el('tr', {}, el('td', { colspan: '8' }, bos(b.leads.length ? 'Süzgece uyan başvuru yok.' : 'Henüz başvuru yok. Site formları PHP servisi kurulunca buraya düşer.')))]),
    );
    topluCiz();
  };
  const topluCiz = () => {
    const sec = b.leads.filter((l) => secili.has(l.id));
    const durumDegis = el('select', { 'aria-label': 'Seçilenlerin durumu' }, el('option', { value: '' }, 'Durumu değiştir…'), DURUMLAR.map((d) => el('option', { value: d }, DURUM_AD[d])));
    durumDegis.onchange = async () => {
      const d = durumDegis.value as LeadDurum;
      if (!d) return;
      try {
        for (const l of sec) await b.veri.leadGuncelle(l.id, { durum: d, okundu: true }, { tip: 'durum', metin: `Durum: ${DURUM_AD[l.durum]} → ${DURUM_AD[d]}` });
        bildir(`${sec.length} başvuru: ${DURUM_AD[d]}`);
        secili.clear();
      } catch (e) {
        hataGoster(e);
      }
    };
    const liste = suzulmus();
    doldur(ust, 
      sec.length
        ? el('div', { class: 'yn-toplu-ic' }, el('strong', {}, `${sec.length} seçili`), dugme('E-posta gönder', () => epostaPenceresi(b, sec, () => secili.clear()), 'ana', 'posta'), durumDegis, dugme('Seçimi kaldır', () => (secili.clear(), ciz()), 'sade'))
        : el(
            'div',
            { class: 'yn-toplu-ic' },
            el('span', { class: 'yn-alt-metin' }, `${liste.length} başvuru`),
            dugme('CSV indir', () =>
              csvIndir(
                `basvurular-${new Date().toISOString().slice(0, 10)}.csv`,
                ['Tarih', 'Tür', 'Durum', 'Ad', 'E-posta', 'Telefon', 'Firma', 'Şehir', 'Mesaj', 'Ek alanlar', 'Son işlem'],
                liste.map((l) => [tarihSaat(l.created_at), LEAD_TUR_KISA[l.tur], DURUM_AD[l.durum], l.ad, l.eposta, l.telefon, l.firma, l.sehir, l.mesaj, Object.entries(l.alanlar ?? {}).map(([k, v]) => `${ALAN_AD[k] ?? k}: ${v}`).join(' | '), l.son_islem]),
              ),
            'sade', 'asagi'),
          ),
    );
  };
  hepsiKutu.onchange = () => {
    secili.clear();
    if (hepsiKutu.checked) suzulmus().forEach((l) => secili.add(l.id));
    ciz();
  };
  ara.oninput = ciz;
  durumSec.onchange = () => ((durumSuz = durumSec.value as typeof durumSuz), ciz());

  doldur(kok, 
    el('header', { class: 'yn-bolum-bas' }, el('div', {}, el('h2', {}, 'Başvurular'), el('p', {}, 'Siteden gelen demo talepleri, esnaf/rehber başvuruları, destek ve Full Umre talepleri. Yeni başvurular anında düşer.'))),
    sekmeler,
    el('div', { class: 'yn-suzgec' }, ara, durumSec, ust),
    el(
      'div',
      { class: 'yn-tablo-kap' },
      el(
        'table',
        { class: 'yn-tablo yn-tiklanir' },
        el('thead', {}, el('tr', {}, el('th', { class: 'yn-kutu' }, hepsiKutu), el('th', {}, 'Başvuran'), el('th', {}, 'Tür'), el('th', {}, 'Firma / konu'), el('th', {}, 'Telefon'), el('th', {}, 'Durum'), el('th', {}, 'Son işlem'), el('th', {}, 'Geliş'))),
        tablo,
      ),
    ),
  );
  ciz();
  return b.dinle(ciz);
}
