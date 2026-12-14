// Hacılar: liste, arama/süzgeç, ekle/düzenle (konaklama + rehber), sil, Excel'den yükle / Excel'e indir.
import { alan, bildir, doldur, dugme, el, hataGoster, iskelet, onayla, pencere, rozet, sayiYaz } from '../panel-ortak/ui';
import { excelIndir, excelYukle } from './excel';
import {
  bolumBas, girisKarti, konaklamaSecici, konaklamaYazi, normal, okunamadi, rehberAdiBul, seferAdi, tabloKap, yukleniyorMu, type Baglam,
} from './ortak';
import { CINSIYETLER, bosKonaklama, hacilar as hacilariAl, rehberler, type Durum, type Kisi, type KisiGirdisi } from './tipler';

export function kisiFormu(b: Baglam, tur: 'misafir' | 'rehber', kisi?: Kisi) {
  const d = b.depo.durum!;
  const ad = el('input', { required: true, maxlength: '60', value: kisi?.ad ?? '', autocomplete: 'off' });
  const telefon = el('input', { type: 'tel', maxlength: '30', value: kisi?.telefon ?? '', autocomplete: 'off' });
  const tc = el('input', { inputmode: 'numeric', pattern: '[1-9][0-9]{10}', maxlength: '11', value: kisi?.tc ?? '', autocomplete: 'off', disabled: kisi?.bireysel });
  const cinsiyet = el('select', { disabled: kisi?.bireysel }, el('option', { value: '' }, 'Belirtilmedi'), CINSIYETLER.map((c) => el('option', { value: c }, c)));
  cinsiyet.value = kisi?.cinsiyet ?? '';
  const dogum = el('input', { maxlength: '30', placeholder: 'GG.AA.YYYY', value: kisi?.dogum ?? '', disabled: kisi?.bireysel });
  const rehber = el('select', {}, el('option', { value: '' }, 'Kişi bazlı rehber yok'), rehberler(d).map((r) => el('option', { value: r.id }, r.ad)));
  rehber.value = kisi?.rehberUid ?? '';
  const mekke = konaklamaSecici(d, 'Mekke', kisi?.mekke ?? bosKonaklama(), kisi?.id);
  const medine = konaklamaSecici(d, 'Medine', kisi?.medine ?? bosKonaklama(), kisi?.id);
  const misafir = tur === 'misafir';
  const form = el('form', { class: 'yn-acente-form', autocomplete: 'off' },
    el('section', { class: 'yn-form-bolum' }, el('header', {}, el('h4', {}, 'Kişi bilgileri')),
      el('div', { class: 'yn-form-izgara' },
        el('div', { class: 'yn-izgara-tam' }, alan('Ad soyad', ad)), alan('Telefon', telefon),
        alan('T.C. kimlik numarası', tc, kisi?.bireysel ? 'Kendi hesabıyla katılan kullanıcının bilgileri değiştirilemez.' : 'İsteğe bağlı; aynı kişinin iki kez eklenmesini önler.'),
        alan('Cinsiyet', cinsiyet), alan('Doğum tarihi', dogum))),
    misafir ? el('section', { class: 'yn-form-bolum' }, el('header', {}, el('h4', {}, 'Konaklama ve rehber'), el('p', {}, 'Otel ve oda, uygulamada hacının "Otelim" ekranında görünür.')),
      mekke.dugum, medine.dugum, el('div', { class: 'yn-form-izgara' }, el('div', { class: 'yn-izgara-tam' }, alan('Rehber (kişi bazlı)', rehber, 'Seferin rehberi hacıyı zaten görür; burası yalnız ayrıca bir rehbere bağlamak için.')))) : null,
  );
  if (kisi && !kisi.bireysel) {
    form.prepend(el('div', { class: 'yn-giris-ozet' }, el('span', {}, 'Uygulama girişi: Kullanıcı ID ', el('strong', {}, kisi.loginId || '—')),
      el('span', { class: 'yn-giris-ozet-islem' },
        dugme('Giriş bilgilerini gönder', () => girisGonder(b, kisi), 'sade', 'mesaj'),
        dugme('Şifreyi sıfırla', () => { (form.closest('.yn-pencere')?.querySelector('.yn-pencere-bas button') as HTMLButtonElement | null)?.click(); void yeniSifre(b, kisi); }, 'sade', 'anahtar'))));
  }
  form.onsubmit = (e) => e.preventDefault();
  const baslik = kisi ? `${kisi.ad} · düzenle` : misafir ? 'Hacı ekle' : 'Rehber ekle';
  pencere(baslik, form, [{ metin: 'Vazgeç' }, {
    metin: kisi ? 'Kaydet' : 'Hesabı oluştur', tur: 'ana', tik: async () => {
      ad.setCustomValidity(ad.value.trim().length >= 2 ? '' : 'Ad soyad girin.');
      if (!form.reportValidity()) return false;
      const g: KisiGirdisi = {
        ad: ad.value.trim(), telefon: telefon.value.trim(), tc: tc.value.trim(), cinsiyet: cinsiyet.value, dogum: dogum.value.trim(),
        rehberUid: misafir ? rehber.value : '', mekke: misafir ? mekke.al() : bosKonaklama(), medine: misafir ? medine.al() : bosKonaklama(),
      };
      if (kisi) {
        await b.veri.kisiGuncelle(kisi, g);
        bildir('Kaydedildi.');
      } else {
        const bilgi = await b.veri.kisiEkle(tur, g);
        girisKarti(b, g.ad, misafir ? 'Hacı' : 'Rehber', bilgi, g.telefon);
      }
    },
  }], true);
}

/** Hesap açılırken saklanan ilk şifreyle giriş bilgilerini yeniden gösterir / gönderir. */
export async function girisGonder(b: Baglam, k: Kisi) {
  try {
    const sifre = (await b.veri.ilkSifreler()).get(k.id);
    if (!sifre) throw new Error(`${k.ad} için kayıtlı ilk şifre yok (bu özellikten önce açılmış hesap). "Şifreyi sıfırla" ile yeni giriş bilgisi verin.`);
    girisKarti(b, k.ad, k.tur === 'rehber' ? 'Rehber' : 'Hacı', { loginId: k.loginId, sifre }, k.telefon, true);
  } catch (e) {
    hataGoster((e as { code?: string }).code === 'permission-denied' ? new Error('Kayıtlı şifreler okunamadı (izin henüz tanımlı değil). Merkezle iletişime geçin.') : e);
  }
}

/** Unutulan şifre yerine yeni giriş bilgisi verilir (yeni Kullanıcı ID + şifre). */
export async function yeniSifre(b: Baglam, k: Kisi) {
  if (k.bireysel) {
    hataGoster(new Error(`${k.ad} uygulamaya kendi Google/Apple hesabıyla giriyor; şifresi yoktur. Girişte sorun yaşıyorsa kendi hesabının şifre sıfırlamasını kullanmalı.`));
    return;
  }
  const rol = k.tur === 'rehber' ? 'Rehber' : 'Hacı';
  if (!(await onayla(`${k.ad} için yeni giriş bilgisi oluşturulacak; `
    + `kişi yeni Kullanıcı ID ve şifreyle girer, eski giriş (ID ${k.loginId || '—'}) kapanır. Otel, oda ve rehber atamaları korunur.`, 'Yeni giriş bilgisi ver'))) return;
  try {
    const bilgi = await b.veri.yeniGiris(k);
    girisKarti(b, k.ad, rol, bilgi, k.telefon);
  } catch (e) {
    hataGoster(e);
  }
}

export async function kisiSil(b: Baglam, k: Kisi) {
  const metin = k.bireysel
    ? `${k.ad} kendi hesabıyla acentenize katılmış. Hesabı silinmez; acentenizden çıkarılır, sefer/otel/oda atamaları temizlenir.`
    : `${k.ad} (ID ${k.loginId || '—'}) silinecek; uygulamaya bu hesapla giriş kapanır. Bu işlem geri alınamaz.`;
  if (!(await onayla(metin, k.bireysel ? 'Acenteden çıkar' : 'Sil', true))) return;
  try {
    await b.veri.kisiSil(k);
    bildir(k.bireysel ? 'Kişi acenteden çıkarıldı.' : 'Kişi silindi.');
  } catch (e) {
    hataGoster(e);
  }
}

export function hacilar(kok: HTMLElement, b: Baglam) {
  const arama = el('input', { type: 'search', placeholder: 'Ad, telefon ya da ID ara', 'aria-label': 'Hacı ara' });
  const sefer = el('select', { 'aria-label': 'Sefere göre süz' });
  const durumSec = el('select', { 'aria-label': 'Duruma göre süz' },
    el('option', { value: '' }, 'Tümü'), el('option', { value: 'odasiz' }, 'Odası atanmamış'), el('option', { value: 'sefersiz' }, 'Seferi yok'));
  const sayac = el('p', { class: 'yn-ipucu' });
  const liste = el('div', {}, iskelet(5));
  doldur(kok,
    bolumBas('Hacılar', 'Acentenize kayıtlı hacılar; otel ve oda bilgisi uygulamada hacının ekranına yansır.',
      dugme('Excel’den yükle', () => excelYukle(b), 'ikincil', 'dosya'),
      dugme('Excel’e indir', () => excelIndir(b), 'sade', 'asagi'),
      dugme('Hacı ekle', () => kisiFormu(b, 'misafir'), 'ana', 'arti')),
    el('div', { class: 'yn-suzgec-satir' }, arama, sefer, durumSec), sayac, liste);

  let son: Durum | null = null;
  const ciz = () => {
    const d = son;
    if (yukleniyorMu(d)) return;
    const q = normal(arama.value);
    const tum = hacilariAl(d!);
    const l = tum.filter((k) => {
      if (q && !normal(`${k.ad} ${k.telefon} ${k.loginId}`).includes(q)) return false;
      if (sefer.value && k.mekke.sefer !== sefer.value && k.medine.sefer !== sefer.value) return false;
      if (durumSec.value === 'odasiz' && (k.mekke.oda || k.medine.oda)) return false;
      if (durumSec.value === 'sefersiz' && (k.mekke.sefer || k.medine.sefer)) return false;
      return true;
    });
    sayac.textContent = `${sayiYaz(l.length)} / ${sayiYaz(tum.length)} hacı`;
    doldur(liste, okunamadi(d!, 'kisiler'), tabloKap(['Ad soyad', 'Kullanıcı ID', 'Telefon', 'Mekke', 'Medine', 'Rehber', ''], l.map((k) => el('tr', {},
      el('td', {}, el('button', { type: 'button', class: 'yn-ac-satir', onclick: () => kisiFormu(b, 'misafir', k) }, el('span', {}, k.ad || 'Adsız')),
        k.bireysel ? el('div', {}, rozet('Kendi hesabı', 'yn-r-bilgi')) : null),
      el('td', {}, k.loginId || '—'),
      el('td', {}, k.telefon || '—'),
      el('td', {}, konaklamaHucre(d!, k, 'mekke')),
      el('td', {}, konaklamaHucre(d!, k, 'medine')),
      el('td', {}, rehberAdiBul(d!, k) || '—'),
      el('td', {}, el('div', { class: 'yn-uygulama-islemler' }, dugme('Düzenle', () => kisiFormu(b, 'misafir', k), 'sade'), dugme('Sil', () => kisiSil(b, k), 'tehlike'))),
    )), tum.length ? 'Süzgece uyan hacı yok.' : 'Henüz hacı yok. "Hacı ekle" ya da "Excel’den yükle" ile başlayın.'));
  };
  arama.oninput = ciz;
  sefer.onchange = ciz;
  durumSec.onchange = ciz;
  return b.depo.abone((d) => {
    son = d;
    const secili = sefer.value;
    sefer.replaceChildren(el('option', { value: '' }, 'Tüm seferler'), ...d.seferler.map((s) => el('option', { value: s.id }, `${s.ad} (${s.yer})`)));
    sefer.value = d.seferler.some((s) => s.id === secili) ? secili : '';
    ciz();
  });
}

function konaklamaHucre(d: Durum, k: Kisi, s: 'mekke' | 'medine') {
  const x = k[s];
  if (!x.sefer && !x.otel) return el('span', { class: 'yn-alt-metin' }, '—');
  return el('div', {}, el('div', {}, konaklamaYazi(d, x) || el('span', { class: 'yn-alt-metin' }, 'otel yok')), x.sefer ? el('div', { class: 'yn-ipucu' }, seferAdi(d, x.sefer)) : null);
}
