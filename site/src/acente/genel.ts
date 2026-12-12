// Genel bakış (SOS en üstte, sayılar, bekleyen katılım talepleri, yaklaşan program, KASVİA ödemesi) ve Katılım bölümü.
import { bildir, doldur, dugme, el, hataGoster, ikon, iskelet, kart, kopyaSatiri, onayla, onceYaz, pencere, rozet, sayiYaz, tarihSaat } from '../panel-ortak/ui';
import type { Git } from '../panel-ortak/kabuk';
import { odemeKarti } from './odeme';
import { bolumBas, okunamadi, tabloKap, yukleniyorMu, type Baglam } from './ortak';
import { hacilar, rehberler, type Durum, type Sos } from './tipler';

export type BolumId = 'genel' | 'hacilar' | 'konaklama' | 'seferler' | 'program' | 'konumlar' | 'rehberler' | 'katilim' | 'odeme';

function sosKutusu(b: Baglam, d: Durum) {
  if (!d.sos.length) return null;
  return el('section', { class: 'yn-sos', role: 'alert' },
    el('h3', {}, ikon('uyari', 20), `${d.sos.length} açık SOS uyarısı`),
    el('ul', {}, d.sos.map((s: Sos) => el('li', {},
      el('div', {}, el('strong', {}, s.ad || 'Hacı'), el('div', { class: 'yn-ipucu' },
        [onceYaz(s.zaman), s.seferAd, s.otelAd, s.gordu ? `gördü: ${s.gordu}` : 'henüz kimse görmedi'].filter(Boolean).join(' · '))),
      el('div', { class: 'yn-uygulama-islemler' },
        s.telefon ? el('a', { class: 'yn-dugme yn-ana', href: `tel:${s.telefon.replace(/[^\d+]/g, '')}` }, ikon('telefon', 16), 'Ara') : null,
        s.lat !== null && s.lng !== null ? el('a', { class: 'yn-dugme yn-ikincil', href: `https://www.google.com/maps?q=${s.lat},${s.lng}`, target: '_blank', rel: 'noopener' }, ikon('disari', 16), 'Konum') : null,
        !s.gordu ? dugme('Gördüm', () => b.veri.sosGordum(s.id).catch(hataGoster)) : null,
        dugme('Çözüldü', async () => {
          if (await onayla(`${s.ad || 'Hacı'} için SOS uyarısı kapatılacak.`, 'Çözüldü')) await b.veri.sosCozuldu(s.id).then(() => bildir('SOS kapatıldı.'), hataGoster);
        }, 'sade'))))));
}

export function genel(kok: HTMLElement, b: Baglam, git: Git<BolumId>) {
  const ust = el('div');
  const govde = el('div', {}, iskelet(3, 'kart'));
  doldur(kok, ust, govde);
  let oncekiSos = 0;
  return b.depo.abone((d) => {
    doldur(ust, bolumBas(b.acenteAd() || 'Acenteniz', `Hoş geldiniz, ${b.ben.ad}.`));
    if (yukleniyorMu(d)) return;
    if (d.sos.length > oncekiSos && oncekiSos >= 0) document.title = `(${d.sos.length}) SOS · ${b.acenteAd()}`;
    oncekiSos = d.sos.length;
    const h = hacilar(d);
    const odasiz = h.filter((k) => (k.mekke.otel && !k.mekke.oda) || (k.medine.otel && !k.medine.oda) || (!k.mekke.otel && !k.medine.otel)).length;
    const sefersiz = h.filter((k) => !k.mekke.sefer && !k.medine.sefer).length;
    const kpi = (e: string, v: number, alt: string, hedef: BolumId) =>
      el('button', { type: 'button', class: 'yn-kpi yn-kpi-tik', onclick: () => git(hedef) }, el('span', { class: 'yn-kpi-etiket' }, e), el('strong', { class: 'yn-kpi-deger' }, sayiYaz(v)), el('span', { class: 'yn-kpi-alt' }, alt));
    const bugun = new Date();
    bugun.setHours(0, 0, 0, 0);
    const hafta = new Date(bugun.getTime() + 7 * 86400_000);
    const yakin = d.etkinlikler.filter((e) => e.tarih && e.tarih >= bugun && e.tarih < hafta).slice(0, 8);
    doldur(govde,
      sosKutusu(b, d),
      okunamadi(d, 'kisiler', 'seferler', 'oteller'),
      el('div', { class: 'yn-kpi-satir' },
        kpi('Hacı', h.length, 'acentenize kayıtlı', 'hacilar'),
        kpi('Odası belli değil', odasiz, 'otel/oda ataması bekliyor', 'konaklama'),
        kpi('Seferi yok', sefersiz, 'sefere bağlanmamış', 'hacilar'),
        kpi('Rehber', rehberler(d).length, `${d.seferler.length} sefer · ${d.oteller.length} otel`, 'rehberler')),
      el('div', { class: 'yn-iki-sutun' },
        kart('Bu hafta program', yakin.length ? el('ul', { class: 'yn-durum-liste' }, yakin.map((e) => el('li', {},
          el('div', {}, el('strong', {}, e.baslik), el('div', { class: 'yn-alt-metin' }, e.seferId ? d.seferler.find((s) => s.id === e.seferId)?.ad ?? '' : 'Tüm acente')),
          el('span', {}, `${e.tarih!.toLocaleDateString('tr-TR', { weekday: 'short', day: 'numeric', month: 'short' })} ${e.saat}`))))
          : el('p', { class: 'yn-alt-metin' }, 'Önümüzdeki 7 günde program yok.'),
        el('div', { class: 'yn-kart-alt' }, dugme('Programa git', () => git('program'), 'sade'))),
        kart('Katılım talepleri', d.talepler.length ? el('ul', { class: 'yn-durum-liste' }, d.talepler.slice(0, 5).map((t) => el('li', {},
          el('div', {}, el('strong', {}, t.ad || 'Kullanıcı'), el('div', { class: 'yn-alt-metin' }, onceYaz(t.zaman))), rozet('Onay bekliyor', 'yn-r-yeni'))))
          : el('p', { class: 'yn-alt-metin' }, 'Bekleyen talep yok.'),
        el('div', { class: 'yn-kart-alt' }, dugme('Katılım', () => git('katilim'), 'sade')))),
      kart('KASVİA ödemesi', odemeKarti(d, true), el('div', { class: 'yn-kart-alt' }, dugme('Ayrıntı', () => git('odeme'), 'sade'))),
    );
  });
}

export function katilim(kok: HTMLElement, b: Baglam) {
  const govde = el('div', {}, iskelet(3));
  const kodUret = () => {
    const sure = el('select', {}, ...[[1, '1 saat'], [24, '24 saat'], [72, '3 gün'], [168, '7 gün']].map(([v, y]) => el('option', { value: String(v) }, String(y))));
    sure.value = '24';
    const not = el('input', { maxlength: '60', placeholder: 'Şubat kafilesi' });
    pencere('Katılım kodu üret', el('div', { class: 'yn-uygulama-form' },
      el('p', { class: 'yn-ipucu' }, 'Uygulamayı kendi hesabıyla (Google/Apple) kullanan kişi bu kodu girince acentenize katılım talebi gönderir; siz onaylarsınız. Kod tek kullanımlıktır.'),
      el('label', { class: 'yn-alan' }, el('span', {}, 'Geçerlilik'), sure), el('label', { class: 'yn-alan' }, el('span', {}, 'Not (isteğe bağlı)'), not)),
    [{ metin: 'Vazgeç' }, {
      metin: 'Kodu üret', tur: 'ana', tik: async () => {
        const kod = await b.veri.kodUret(Number(sure.value), not.value);
        pencere('Katılım kodu', el('div', {}, kopyaSatiri('Kod', kod, true), el('p', { class: 'yn-ipucu' }, 'Kodu kişiye iletin; uygulamada "Acenteye katıl" ekranına yazar.')), [{ metin: 'Kapat', tur: 'ana' }]);
      },
    }]);
  };
  doldur(kok, bolumBas('Katılım', 'Uygulamayı kendi hesabıyla kullananları acentenize katın: kod üretin, gelen talepleri onaylayın.',
    dugme('Kod üret', kodUret, 'ana', 'arti')), govde);
  return b.depo.abone((d) => {
    if (yukleniyorMu(d)) return;
    doldur(govde, okunamadi(d, 'talepler', 'kodlar'),
      kart('Bekleyen talepler', tabloKap(['Ad', 'İletişim', 'Kod', 'Zaman', ''], d.talepler.map((t) => el('tr', {},
        el('td', {}, el('strong', {}, t.ad || '—'), t.cinsiyet ? el('div', { class: 'yn-ipucu' }, t.cinsiyet) : null),
        el('td', {}, [t.telefon, t.eposta].filter(Boolean).join(' · ') || '—'),
        el('td', {}, t.kod || '—'),
        el('td', {}, tarihSaat(t.zaman)),
        el('td', {}, el('div', { class: 'yn-uygulama-islemler' },
          dugme('Onayla', () => b.veri.talepOnayla(t.uid).then(() => bildir(`${t.ad} acentenize katıldı.`), hataGoster), 'ana'),
          dugme('Reddet', async () => {
            if (await onayla(`${t.ad} talebi reddedilecek.`, 'Reddet', true)) await b.veri.talepReddet(t.uid).catch(hataGoster);
          }, 'tehlike'))))), 'Bekleyen talep yok.')),
      kart('Açık kodlar', tabloKap(['Kod', 'Not', 'Geçerlilik', ''], d.kodlar.map((k) => el('tr', {},
        el('td', {}, el('code', {}, k.kod)), el('td', {}, k.not || '—'), el('td', {}, k.bitis ? `${tarihSaat(k.bitis)}'e kadar` : '—'),
        el('td', {}, dugme('İptal et', () => b.veri.kodSil(k.kod).then(() => bildir('Kod iptal edildi.'), hataGoster), 'sade')))), 'Açık kod yok.')),
    );
  });
}
