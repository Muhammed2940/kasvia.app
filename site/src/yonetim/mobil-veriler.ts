import type { Baglam } from './baglam';
import { doldur, el } from '../panel-ortak/ui';
import { MOBIL_LISTELER, type MobilListe, type MobilListeTanimi } from './uygulama-verisi';

export function mobilVeriler(kok: HTMLElement, baglam: Baglam) {
  const secenekler = (Object.keys(MOBIL_LISTELER) as MobilListe[]).filter((anahtar) => {
    const liste: MobilListeTanimi = MOBIL_LISTELER[anahtar];
    return liste.roller.includes(baglam.ben.rol);
  });
  const secim = el('select', {}, secenekler.map((anahtar) =>
    el('option', { value: anahtar }, MOBIL_LISTELER[anahtar].ad)));
  const govde = el('div');
  let dinlemeyiBirak: (() => void) | undefined;
  const durum = (mesaj: string) => el('p', { class: 'yn-bos', role: 'status' }, mesaj);

  function yukle() {
    dinlemeyiBirak?.();
    const anahtar = secim.value as MobilListe;
    const { basliklar } = MOBIL_LISTELER[anahtar];
    doldur(govde, durum('Firebase kayıtları yükleniyor…'));
    dinlemeyiBirak = baglam.veri.uygulama.mobilListeyiDinle(anahtar, (satirlar, onbellekten) => {
      if (!satirlar.length) {
        doldur(govde, durum(onbellekten ? 'Firebase sunucusundan yanıt bekleniyor…' : 'Bu koleksiyonda kayıt yok.'));
        return;
      }
      doldur(govde,
        onbellekten ? durum('Önbellekteki kayıtlar gösteriliyor. Firebase bağlantısı bekleniyor…') : null,
        el('div', { class: 'yn-tablo-kap' }, el('table', { class: 'yn-tablo' },
          el('thead', {}, el('tr', {}, [...basliklar, 'Kayıt türü'].map((baslik) => el('th', { scope: 'col' }, baslik)))),
          el('tbody', {}, satirlar.map((satir) => el('tr', {}, satir.map((hucre) => el('td', {}, hucre || '—'))))),
        )),
      );
    }, (hata) => {
      doldur(govde, durum(hata.code === 'permission-denied'
        ? 'Firebase kuralları oturumunuzun bu koleksiyonu okumasına izin vermiyor.'
        : 'Firebase kayıtları yüklenemedi. Bağlantıyı kontrol edip tekrar deneyin.'));
    });
  }

  secim.onchange = yukle;
  doldur(kok, el('div', { class: 'yn-bolum-bas' }, el('h2', {}, 'Mobil uygulama verileri')),
    el('div', { class: 'yn-kart' }, el('label', { class: 'yn-alan' }, 'Veri grubu', secim)), govde);
  yukle();
  return () => dinlemeyiBirak?.();
}
