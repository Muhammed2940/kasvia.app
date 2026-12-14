// Ortak form davranışı: istemci doğrulaması, umre-api'ye POST, durum gösterimi.
// Her form api.ALAN/v1/web/... uç noktasına gider (MIMARI.md §6). İstisna (sahip kararı 2026-12-14): PHP servisi
// kurulana dek (API_HAZIR false) destek formu talebi Firestore REST ile doğrudan leads'e yazar; belge PHP
// LeadService'in yazdığıyla aynı biçimde, kurallar alanları ve hızı sınırlar (firestore.rules destekTalebi).
// Kişisel veri yalnız POST gövdesinde gider, URL'ye konmaz.
//
// İşaretleme (Form.astro üretir):
//   <form data-form data-uc="/v1/web/lead" data-tur="acente"> ... </form>
//   alanlar: required / type=email / type=tel; hata kutusu: <p data-hata-icin="alanAdi">
//   durum kutuları: [data-durum="basari"|"hata"], gönder düğmesi: [data-gonder]
import { API_HAZIR, API_URL, FIREBASE_PROJE } from '../config';

const FS = `projects/${FIREBASE_PROJE}/databases/(default)/documents`;
const kimlikUret = () => Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'[b % 62]).join('');

/** Sunucu yokken destek talebi: site_sayac/destek (hız sınırı) + leads/{id}, tek istekte (commit). */
async function destekFirestore(veri: FormData) {
  const al = (k: string) => String(veri.get(k) ?? '').trim();
  const alanlar: Record<string, string> = { adSoyad: al('adSoyad'), eposta: al('eposta'), mesaj: al('mesaj') };
  if (al('konu')) alanlar.konu = al('konu').slice(0, 200);
  if (al('telefon')) alanlar.telefon = al('telefon').slice(0, 40);
  const s = (v: string) => ({ stringValue: v });
  const dil = ['tr', 'en', 'ar'].includes(al('dil')) ? al('dil') : 'tr';
  const fields = {
    tur: s('destek'), durum: s('yeni'), ad: s(alanlar.adSoyad), eposta: s(alanlar.eposta), telefon: s(alanlar.telefon ?? ''),
    firma: s(''), sehir: s(''), mesaj: s(alanlar.mesaj), dil: s(dil), okundu: { booleanValue: false },
    atanan_uid: s(''), atanan_ad: s(''), son_islem: s('Başvuru web sitesinden alındı'),
    alanlar: { mapValue: { fields: Object.fromEntries(Object.entries(alanlar).map(([k, v]) => [k, s(v)])) } },
  };
  const zaman = (...alan: string[]) => alan.map((fieldPath) => ({ fieldPath, setToServerValue: 'REQUEST_TIME' }));
  const r = await fetch(`https://firestore.googleapis.com/v1/${FS}:commit`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    credentials: 'omit',
    body: JSON.stringify({
      writes: [
        { update: { name: `${FS}/site_sayac/destek`, fields: {} }, updateTransforms: zaman('son') },
        { update: { name: `${FS}/leads/${kimlikUret()}`, fields }, currentDocument: { exists: false }, updateTransforms: zaman('created_at', 'updated_at') },
      ],
    }),
  });
  return r;
}

const EN_AZ_SURE_MS = 3000; // botlara karşı: 3 sn'den hızlı doldurulan form reddedilir

type Metinler = { zorunlu: string; eposta: string; telefon: string; kvkk: string; dosya: string };

function hataGoster(form: HTMLFormElement, ad: string, mesaj: string) {
  const kutu = form.querySelector<HTMLElement>(`[data-hata-icin="${ad}"]`);
  const alan = form.elements.namedItem(ad) as HTMLInputElement | null;
  if (kutu) {
    kutu.textContent = mesaj;
    kutu.hidden = !mesaj;
  }
  if (alan && 'setAttribute' in alan) {
    if (mesaj) alan.setAttribute('aria-invalid', 'true');
    else alan.removeAttribute('aria-invalid');
  }
}

function dogrula(form: HTMLFormElement, m: Metinler): HTMLElement | null {
  let ilkHata: HTMLElement | null = null;
  const alanlar = form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input, select, textarea');
  for (const a of alanlar) {
    if (!a.name || a.name === 'hp' || a.type === 'hidden') continue;
    let mesaj = '';
    const deger = a instanceof HTMLInputElement && a.type === 'checkbox' ? (a.checked ? 'x' : '') : a.value.trim();
    if (a.required && !deger) {
      mesaj = a instanceof HTMLInputElement && a.type === 'checkbox' && a.name === 'kvkk' ? m.kvkk : m.zorunlu;
    } else if (deger && a.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(deger)) {
      mesaj = m.eposta;
    } else if (deger && a.type === 'tel' && deger.replace(/\D/g, '').length < 10) {
      mesaj = m.telefon;
    } else if (a instanceof HTMLInputElement && a.type === 'file' && a.files?.[0]) {
      const azami = Number(a.dataset.azamiMb || 10) * 1024 * 1024;
      if (a.files[0].size > azami) mesaj = m.dosya;
    }
    hataGoster(form, a.name, mesaj);
    if (mesaj && !ilkHata) ilkHata = a;
  }
  return ilkHata;
}

export function formlariBaslat() {
  for (const form of document.querySelectorAll<HTMLFormElement>('form[data-form]')) {
    const acilis = Date.now();
    const m: Metinler = JSON.parse(form.dataset.metinler || '{}');
    const gonder = form.querySelector<HTMLButtonElement>('[data-gonder]');
    const basari = form.querySelector<HTMLElement>('[data-durum="basari"]');
    const hata = form.querySelector<HTMLElement>('[data-durum="hata"]');

    // Alan düzeltildikçe hata mesajı kalksın
    form.addEventListener('input', (e) => {
      const a = e.target as HTMLInputElement;
      if (a.name && a.getAttribute('aria-invalid')) hataGoster(form, a.name, '');
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (basari) basari.hidden = true;
      if (hata) hata.hidden = true;

      const ilk = dogrula(form, m);
      if (ilk) {
        ilk.focus();
        return;
      }

      const veri = new FormData(form);
      veri.set('tur', form.dataset.tur || '');
      veri.set('dil', document.documentElement.lang);
      veri.set('sure', String(Date.now() - acilis));
      // Bal tuzağı doluysa ya da çok hızlıysa sessizce "başarılı" göster (bota ipucu verme).
      if (String(veri.get('hp') || '') || Date.now() - acilis < EN_AZ_SURE_MS) {
        if (basari) basari.hidden = false;
        form.reset();
        return;
      }

      const eskiMetin = gonder?.innerHTML;
      if (gonder) {
        gonder.disabled = true;
        gonder.setAttribute('aria-busy', 'true');
        gonder.textContent = form.dataset.gonderiliyor || '…';
      }
      try {
        const yanit = !API_HAZIR && form.dataset.tur === 'destek'
          ? await destekFirestore(veri)
          : await fetch(API_URL + (form.dataset.uc || '/v1/web/lead'), {
            method: 'POST',
            body: veri,
            mode: 'cors',
            credentials: 'omit',
          });
        if (!yanit.ok) throw new Error(String(yanit.status));
        form.reset();
        if (basari) {
          basari.hidden = false;
          basari.focus();
        }
      } catch {
        if (hata) {
          hata.hidden = false;
          hata.focus();
        }
      } finally {
        if (gonder) {
          gonder.disabled = false;
          gonder.removeAttribute('aria-busy');
          if (eskiMetin) gonder.innerHTML = eskiMetin;
        }
      }
    });
  }
}
