// Ctrl K / "/" arama paleti: bölümler, başvurular (ad, firma, telefon, e-posta) ve sık işler tek kutudan.
import type { Baglam, BolumId } from './baglam';
import { LEAD_TUR_KISA, DURUM_AD } from './tipler';
import { doldur, el, ikon, kimlik, odakTuzagi } from '../panel-ortak/ui';

type Oge = { grup: string; ikon: string; ad: string; alt?: string; calis: () => void };
export type KomutBolum = { id: BolumId; ad: string; ikon: string };

let acik: (() => void) | null = null;
export const komutAcikMi = () => !!acik;

export function komutAc(b: Baglam, bolumler: KomutBolum[], git: (id: BolumId, ek?: string) => void) {
  if (acik) return acik();
  const onceki = document.activeElement as HTMLElement | null;
  const listeId = kimlik('yn-komut-liste');
  const girdi = el('input', {
    type: 'text',
    role: 'combobox',
    'aria-expanded': 'true',
    'aria-controls': listeId,
    'aria-autocomplete': 'list',
    'aria-label': 'Kişi, firma ya da bölüm ara',
    placeholder: 'Kişi, firma, telefon ya da bölüm ara…',
    autocomplete: 'off',
    spellcheck: 'false',
  });
  const liste = el('ul', { class: 'yn-komut-liste', id: listeId, role: 'listbox', 'aria-label': 'Sonuçlar' });
  let ogeler: Oge[] = [];
  let secim = 0;

  const kapat = () => {
    acik = null;
    arka.remove();
    document.removeEventListener('keydown', tus, true);
    if (onceki?.isConnected) onceki.focus();
  };
  const calistir = (o: Oge | undefined) => {
    if (!o) return;
    kapat();
    o.calis();
  };

  const eylemler: Oge[] = [
    b.yetkili('basvurular') ? { grup: 'İşler', ikon: 'gelen', ad: 'Bekleyen başvurular', alt: 'Yeni ve incelenen başvurular', calis: () => git('basvurular', 'hepsi/acik') } : null,
    b.yetkili('eposta') ? { grup: 'İşler', ikon: 'posta', ad: 'Yeni e-posta', alt: 'E-posta bölümü', calis: () => git('eposta') } : null,
    b.yetkili('yayin') ? { grup: 'İşler', ikon: 'yayin', ad: 'Siteyi yayınla', alt: 'Değişiklikleri siteye aktar', calis: () => git('yayin') } : null,
    b.yetkili('icerik') ? { grup: 'İşler', ikon: 'metin', ad: 'Site metni düzenle', calis: () => git('icerik') } : null,
  ].filter(Boolean) as Oge[];

  const ara = () => {
    const q = girdi.value.trim().toLocaleLowerCase('tr');
    const rakam = q.replace(/\D/g, '');
    const uyar = (m: string) => !q || m.toLocaleLowerCase('tr').includes(q);
    const bolumOge: Oge[] = bolumler.filter((x) => uyar(x.ad)).map((x) => ({ grup: 'Bölümler', ikon: x.ikon, ad: x.ad, calis: () => git(x.id) }));
    const kisiler: Oge[] =
      q && b.yetkili('basvurular')
        ? b.leads
            .filter((l) => {
              const metin = [l.ad, l.firma, l.eposta, l.sehir].join(' ').toLocaleLowerCase('tr');
              return metin.includes(q) || (rakam.length >= 3 && l.telefon.replace(/\D/g, '').includes(rakam));
            })
            .slice(0, 8)
            .map((l) => ({
              grup: 'Başvurular',
              ikon: 'kullanici',
              ad: l.ad || l.eposta || '(adsız)',
              alt: [LEAD_TUR_KISA[l.tur], l.firma, l.telefon, DURUM_AD[l.durum]].filter(Boolean).join(' · '),
              calis: () => git('basvurular', `kayit/${l.id}`),
            }))
        : [];
    ogeler = [...kisiler, ...bolumOge, ...eylemler.filter((x) => uyar(`${x.ad} ${x.alt ?? ''}`))];
    secim = 0;
    ciz();
  };
  const ciz = () => {
    let grup = '';
    doldur(
      liste,
      ...(ogeler.length
        ? ogeler.flatMap((o, i) => {
            const parca: Node[] = [];
            if (o.grup !== grup) {
              grup = o.grup;
              parca.push(el('li', { class: 'yn-komut-grup', role: 'presentation' }, grup));
            }
            parca.push(
              el(
                'li',
                {
                  id: `${listeId}-${i}`,
                  class: 'yn-komut-oge',
                  role: 'option',
                  'aria-selected': String(i === secim),
                  onmousemove: () => secim !== i && ((secim = i), isaretle()),
                  onclick: () => calistir(o),
                },
                ikon(o.ikon, 18),
                el('div', {}, el('strong', {}, el('bdi', {}, o.ad)), o.alt ? el('small', {}, el('bdi', {}, o.alt)) : null),
              ),
            );
            return parca;
          })
        : [el('li', { class: 'yn-bos', role: 'presentation' }, 'Sonuç yok.')]),
    );
    isaretle();
  };
  const isaretle = () => {
    liste.querySelectorAll('[role="option"]').forEach((x, i) => x.setAttribute('aria-selected', String(i === secim)));
    const s = liste.querySelector<HTMLElement>(`#${CSS.escape(`${listeId}-${secim}`)}`);
    if (s) {
      girdi.setAttribute('aria-activedescendant', s.id);
      s.scrollIntoView({ block: 'nearest' });
    } else girdi.removeAttribute('aria-activedescendant');
  };
  const tus = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      kapat();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!ogeler.length) return;
      secim = (secim + (e.key === 'ArrowDown' ? 1 : -1) + ogeler.length) % ogeler.length;
      isaretle();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      calistir(ogeler[secim]);
    } else odakTuzagi(kutu, e);
  };
  const kutu = el(
    'div',
    { class: 'yn-komut', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Arama' },
    el('div', { class: 'yn-komut-giris' }, ikon('ara', 20), girdi, el('kbd', {}, 'Esc')),
    liste,
    el('div', { class: 'yn-komut-alt' }, el('span', {}, el('kbd', {}, '↑'), ' ', el('kbd', {}, '↓'), ' gez'), el('span', {}, el('kbd', {}, 'Enter'), ' aç'), el('span', {}, el('kbd', {}, 'Esc'), ' kapat')),
  );
  const arka = el('div', { class: 'yn-arka yn-komut-arka', onmousedown: (e: Event) => e.target === arka && kapat() }, kutu);
  girdi.oninput = ara;
  document.body.append(arka);
  document.addEventListener('keydown', tus, true);
  acik = kapat;
  ara();
  girdi.focus();
}
