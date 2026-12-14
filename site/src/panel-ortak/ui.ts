// Yönetim paneli arayüz yardımcıları (çerçevesiz, düz DOM). Metinler textContent ile girer: HTML enjeksiyonu yok.

type Cocuk = Node | string | number | null | undefined | false | Cocuk[];
type Ozellik = Record<string, unknown>;

export function el<K extends keyof HTMLElementTagNameMap>(etiket: K, oz: Ozellik = {}, ...cocuk: Cocuk[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(etiket);
  for (const [k, v] of Object.entries(oz)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = String(v);
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'value' && 'value' in e) (e as HTMLInputElement).value = String(v);
    else if (k === 'checked' && 'checked' in e) (e as HTMLInputElement).checked = Boolean(v);
    else if (v === true) e.setAttribute(k, '');
    else e.setAttribute(k, String(v));
  }
  ekle(e, cocuk);
  return e;
}
function ekle(e: Node, c: Cocuk) {
  if (c === null || c === undefined || c === false) return;
  if (Array.isArray(c)) c.forEach((x) => ekle(e, x));
  else e.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
}

/** replaceChildren'ın null/false atlayan hâli (replaceChildren(null) ekrana "null" yazar). */
export function doldur(e: Element, ...cocuk: Cocuk[]) {
  e.replaceChildren();
  ekle(e, cocuk);
}

// ---------- ikonlar (inline SVG, 24'lük, stroke) ----------
const IKON: Record<string, string> = {
  pano: 'M3 13h8V3H3zm10 8h8V11h-8zM3 21h8v-6H3zm10-18v6h8V3z',
  gelen: 'M4 4h16v12H4zM4 16l4-4h8l4 4M9 8h6',
  silme: 'M4 7h16M9 7V4h6v3m-8 0 1 13h8l1-13',
  paket: 'M3 7l9-4 9 4-9 4zm0 0v10l9 4 9-4V7M12 11v10',
  para: 'M3 6h18v12H3zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M6 9v.01M18 15v.01',
  metin: 'M4 6h16M4 12h10M4 18h16',
  telefon: 'M5 4h4l2 5-3 2a11 11 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 6a2 2 0 0 1 2-2',
  bakim: 'M14 7l3-3 3 3-3 3M3 21l9-9M12 12l2 2M7 3a4 4 0 1 0 4 4',
  posta: 'M3 6h18v12H3zM3 6l9 7 9-7',
  yayin: 'M12 3v12m0-12 4 4m-4-4-4 4M4 15v5h16v-5',
  cikis: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
  ara: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14m9 16-4-4',
  kapat: 'M6 6l12 12M18 6 6 18',
  arti: 'M12 5v14M5 12h14',
  yukari: 'M12 19V5m-6 6 6-6 6 6',
  asagi: 'M12 5v14m-6-6 6 6 6-6',
  dosya: 'M6 3h8l4 4v14H6zM14 3v4h4',
  disari: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  kullanici: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8m-7 9a7 7 0 0 1 14 0',
  yenile: 'M20 11a8 8 0 1 0-2 5.3M20 4v7h-7',
  yildiz: 'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z',
  menu: 'M4 6h16M4 12h16M4 18h16',
  onay: 'M5 12l5 5L20 7',
  goz: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  gozKapali: 'M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.2 3.9M6.6 6.6A17 17 0 0 0 2 12s4 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2',
  kilit: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4',
  not: 'M6 3h9l4 4v14H6zM9 12h7M9 16h5',
  ileri: 'M9 6l6 6-6 6',
  geri: 'M15 6l-6 6 6 6',
  mesaj: 'M4 5h16v11H9l-5 4z',
  kopya: 'M9 9h11v11H9zM5 15H4V4h11v1',
  yatak: 'M3 19V6M3 14h18v5M21 14v-2a3 3 0 0 0-3-3h-8v5M6.5 11.5h.01',
  takvim: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  bayrak: 'M5 21V4h12l-2 4 2 4H5',
  rehber: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M17 3l4 4-4 4',
  katil: 'M15 3h5v5M20 3l-7 7M10 5H4v15h15v-6',
  anahtar: 'M14 10a4 4 0 1 0-3.5 4L9 15.5V18H6.5V20.5H4V18l6-6M15 7h.01',
  konum: 'M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12zM12 7a2 2 0 1 0 0 4 2 2 0 0 0 0-4',
  uyari: 'M12 4 2 20h20zM12 10v4M12 17v.01',
  sirala: 'M8 5v14m-3-3 3 3 3-3M16 19V5m-3 3 3-3 3 3',
};
/** Sağdan sola düzende aynalanması gereken yön ikonları. */
const YONLU = new Set(['ileri', 'geri', 'cikis', 'disari']);
export function ikon(ad: string, boyut = 20): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', String(boyut));
  s.setAttribute('height', String(boyut));
  s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '1.8');
  s.setAttribute('stroke-linecap', 'round');
  s.setAttribute('stroke-linejoin', 'round');
  s.setAttribute('aria-hidden', 'true');
  if (YONLU.has(ad)) s.classList.add('yn-yon');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', IKON[ad] ?? IKON.metin);
  s.appendChild(p);
  return s;
}

// ---------- biçimler ----------
const TR = 'tr-TR';
export const tarihSaat = (d: Date | null) => (d ? d.toLocaleString(TR, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
export const tarihKisa = (d: Date | null) => (d ? d.toLocaleDateString(TR, { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
export function onceYaz(d: Date | null): string {
  if (!d) return '—';
  const s = (Date.now() - d.getTime()) / 1000;
  if (s < 60) return 'az önce';
  if (s < 3600) return `${Math.floor(s / 60)} dk önce`;
  if (s < 86400) return `${Math.floor(s / 3600)} sa önce`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} gün önce`;
  return tarihKisa(d);
}
export const para = (n: number, pb: 'TRY' | 'USD' = 'TRY') =>
  new Intl.NumberFormat(TR, { style: 'currency', currency: pb, maximumFractionDigits: n % 1 ? 2 : 0 }).format(n);
export const sayiYaz = (n: number) => new Intl.NumberFormat(TR).format(n);

// ---------- bildirim ----------
export function bildir(metin: string, tur: 'ok' | 'hata' | 'bilgi' = 'ok') {
  let kutu = document.getElementById('yn-bildirim');
  if (!kutu) {
    kutu = el('div', { id: 'yn-bildirim', 'aria-live': 'polite' });
    document.body.append(kutu);
  }
  const n = el('div', { class: `yn-not yn-not-${tur}` }, metin);
  kutu.append(n);
  setTimeout(() => n.classList.add('yn-git'), tur === 'hata' ? 7000 : 3500);
  setTimeout(() => n.remove(), tur === 'hata' ? 7400 : 3900);
}
export function hataGoster(e: unknown) {
  const m = (e as Error)?.message || String(e);
  const izin = /permission|insufficient/i.test(m);
  bildir(izin ? 'Bu işlem için yetkiniz yok ya da Firestore kuralları henüz yayında değil.' : m, 'hata');
  console.error(e);
}

// Açık pencere ve çekmeceler: bölüm değişince / oturum kapanınca hepsi düzgün kapanır
// (dinleyiciler ve kapaninca geri çağrıları çalışır, kişisel veri ekranda kalmaz).
const acikKatmanlar = new Set<() => void>();

// Kaydedilmemiş değişiklik kontrolü: etkin bölüm kaydeder, yönlendirici başka bölüme geçmeden sorar.
let ayrilmaKontrol: (() => boolean) | null = null;
export const ayrilmaKontrolu = (f: (() => boolean) | null) => void (ayrilmaKontrol = f);
export const kaydedilmemisVar = () => ayrilmaKontrol?.() ?? false;
export function kapatHepsi() {
  for (const k of [...acikKatmanlar].reverse()) k();
  document.getElementById('yn-bildirim')?.replaceChildren();
}

// ---------- odak ----------
const ODAKLANIR = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
/** Tab / Shift+Tab katmanın içinde döner (modal pencerede odak dışarı kaçmaz). */
export function odakTuzagi(kap: HTMLElement, e: KeyboardEvent) {
  if (e.key !== 'Tab') return;
  const l = Array.from(kap.querySelectorAll<HTMLElement>(ODAKLANIR)).filter((x) => x.offsetParent !== null);
  if (!l.length) return;
  const [ilk, son] = [l[0], l[l.length - 1]];
  if (e.shiftKey && (document.activeElement === ilk || !kap.contains(document.activeElement))) {
    e.preventDefault();
    son.focus();
  } else if (!e.shiftKey && document.activeElement === son) {
    e.preventDefault();
    ilk.focus();
  }
}
let kimlikSayac = 0;
export const kimlik = (on: string) => `${on}-${++kimlikSayac}`;

// ---------- pencere (modal) ----------
export function pencere(
  baslik: string,
  govde: Node,
  dugmeler: { metin: string; tur?: 'ana' | 'ikincil' | 'tehlike'; tik?: () => unknown | Promise<unknown> }[] = [],
  genis = false,
  kapaninca?: () => void,
) {
  const onceki = document.activeElement as HTMLElement | null;
  let kapandi = false;
  const kapat = () => {
    if (kapandi) return;
    kapandi = true;
    acikKatmanlar.delete(kapat);
    arka.remove();
    document.removeEventListener('keydown', tus);
    onceki?.focus();
    kapaninca?.();
  };
  acikKatmanlar.add(kapat);
  const tus = (e: KeyboardEvent) => {
    // Yalnız en üstteki pencere tepki verir (onay penceresi başka pencerenin üstünde açılabilir).
    if (arka !== Array.from(document.querySelectorAll('.yn-arka')).at(-1)) return;
    if (e.key === 'Escape') kapat();
    else odakTuzagi(kutu, e);
  };
  const baslikId = kimlik('yn-pencere');
  const alt = el(
    'div',
    { class: 'yn-pencere-alt' },
    dugmeler.map((d) => {
      const b = el('button', { class: `yn-dugme yn-${d.tur ?? 'ikincil'}`, type: 'button' }, d.metin);
      b.onclick = async () => {
        if (!d.tik) return kapat();
        b.disabled = true;
        try {
          const r = await d.tik();
          if (r !== false) kapat();
        } catch (e) {
          hataGoster(e);
        } finally {
          b.disabled = false;
        }
      };
      return b;
    }),
  );
  const kutu = el(
    'div',
    { class: `yn-pencere${genis ? ' yn-genis' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': baslikId },
    el('div', { class: 'yn-pencere-bas' }, el('h3', { id: baslikId }, baslik), el('button', { class: 'yn-ikon-dugme', 'aria-label': 'Kapat', onclick: () => kapat() }, ikon('kapat'))),
    el('div', { class: 'yn-pencere-govde' }, govde),
    dugmeler.length ? alt : null,
  );
  const arka = el('div', { class: 'yn-arka', onmousedown: (e: Event) => e.target === arka && kapat() }, kutu);
  document.body.append(arka);
  document.addEventListener('keydown', tus);
  (kutu.querySelector('input,textarea,select,button.yn-ana') as HTMLElement | null)?.focus();
  if (!kutu.contains(document.activeElement)) (kutu.querySelector(ODAKLANIR) as HTMLElement | null)?.focus();
  return kapat;
}
export function onayla(metin: string, evet = 'Evet', tehlike = false): Promise<boolean> {
  return new Promise((coz) => {
    let sonuc = false;
    pencere(
      'Onay',
      el('p', {}, metin),
      [
        { metin: 'Vazgeç', tik: () => undefined },
        { metin: evet, tur: tehlike ? 'tehlike' : 'ana', tik: () => void (sonuc = true) },
      ],
      false,
      () => coz(sonuc),
    );
  });
}

// ---------- çekmece (sağdan açılan ayrıntı paneli) ----------
let oncekiCekmece: (() => void) | undefined;
export function cekmece(baslik: Node | string, govde: Node, kapaninca?: () => void) {
  oncekiCekmece?.();
  const onceki = document.activeElement as HTMLElement | null;
  let kapandi = false;
  const kapat = () => {
    if (kapandi) return;
    kapandi = true;
    acikKatmanlar.delete(kapat);
    if (oncekiCekmece === kapat) oncekiCekmece = undefined;
    arka.remove();
    document.removeEventListener('keydown', tus);
    if (onceki?.isConnected) onceki.focus();
    kapaninca?.();
  };
  acikKatmanlar.add(kapat);
  oncekiCekmece = kapat;
  const tus = (e: KeyboardEvent) => {
    if (document.querySelector('.yn-arka')) return;
    if (e.key === 'Escape') kapat();
    else odakTuzagi(kutu, e);
  };
  const baslikId = kimlik('yn-cekmece');
  const basDugum = typeof baslik === 'string' ? el('h3', {}, baslik) : baslik;
  (basDugum as HTMLElement).id ||= baslikId;
  const kutu = el(
    'aside',
    { class: 'yn-cekmece', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': (basDugum as HTMLElement).id, tabindex: '-1' },
    el('div', { class: 'yn-cekmece-bas' }, basDugum, el('button', { class: 'yn-ikon-dugme', 'aria-label': 'Kapat', onclick: () => kapat() }, ikon('kapat'))),
    el('div', { class: 'yn-cekmece-govde' }, govde),
  );
  const arka = el('div', { class: 'yn-cekmece-arka', onmousedown: (e: Event) => e.target === arka && kapat() }, kutu);
  document.body.append(arka);
  document.addEventListener('keydown', tus);
  kutu.focus();
  return kapat;
}

// ---------- küçük bileşenler ----------
export const rozet = (metin: string, tur = '') => el('span', { class: `yn-rozet ${tur}` }, metin);
export const kart = (baslik: string | null, ...cocuk: Cocuk[]) => el('section', { class: 'yn-kart' }, baslik ? el('h3', { class: 'yn-kart-bas' }, baslik) : null, ...cocuk);
export const bos = (metin: string) => el('div', { class: 'yn-bos' }, metin);
/** Hata kutusu: boş durumdan ayrı görünür (ikon, renk) ve varsa "Tekrar dene" sunar. */
export function hataKutu(e: unknown, tekrar?: () => unknown) {
  const m = (e as Error)?.message ?? String(e);
  const metin = /permission|insufficient/i.test(m) ? 'Bu veriyi okuma yetkiniz yok ya da Firestore kuralları henüz yayında değil.' : m;
  return el(
    'div',
    { class: 'yn-hata', role: 'alert' },
    ikon('uyari', 20),
    el('div', {}, el('strong', {}, 'Yüklenemedi'), el('p', {}, metin)),
    tekrar ? dugme('Tekrar dene', tekrar, 'sade', 'yenile') : null,
  );
}
/** Yerleşimi zıplatmayan yükleniyor görünümü: gri satırlar. */
export function iskelet(satir = 4, tur: 'satir' | 'kart' = 'satir') {
  return el(
    'div',
    { class: `yn-iskelet yn-iskelet-${tur}`, 'aria-busy': 'true', 'aria-label': 'Yükleniyor' },
    Array.from({ length: satir }, () => el('span', {})),
  );
}
export const yukleniyor = () => iskelet(3);
export function alan(etiket: string, girdi: HTMLElement, ipucu?: string) {
  return el('label', { class: 'yn-alan' }, el('span', {}, etiket), girdi, ipucu ? el('small', {}, ipucu) : null);
}
export function dugme(metin: string, tik: (b: HTMLButtonElement) => unknown, tur: 'ana' | 'ikincil' | 'tehlike' | 'sade' = 'ikincil', ik?: string) {
  const b = el('button', { class: `yn-dugme yn-${tur}`, type: 'button' }, ik ? ikon(ik, 18) : null, metin);
  b.onclick = async () => {
    b.disabled = true;
    try {
      await tik(b);
    } catch (e) {
      hataGoster(e);
    } finally {
      b.disabled = false;
    }
  };
  return b;
}
export function boyutla(t: HTMLTextAreaElement) {
  t.style.height = 'auto';
  t.style.height = Math.min(t.scrollHeight + 2, 360) + 'px';
}
/** CSV indirme (Excel uyumlu: BOM + noktalı virgül) */
export function csvIndir(ad: string, basliklar: string[], satirlar: (string | number)[][]) {
  // Formül enjeksiyonu: = + - @ sekme ya da CR ile başlayan metne ' öneki. Sayılar ve telefon/sayı
  // biçimindeki metinler (+90 555…, -12,5) önek almaz, tablo programında bozulmasın.
  const kac = (v: string | number) => {
    if (typeof v === 'number') return String(v);
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s) && !/^[+\-]?[\d\s().,]+$/.test(s)) s = `'${s}`;
    return /[";\n\r\t]/.test(s) || s.startsWith("'") ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const metin = '﻿' + [basliklar, ...satirlar].map((r) => r.map(kac).join(';')).join('\r\n');
  const a = el('a', { href: URL.createObjectURL(new Blob([metin], { type: 'text/csv;charset=utf-8' })), download: ad });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** Görseli tarayıcıda en çok `max` piksele küçültür → PNG base64 (öneksiz; shops.logo_base64 ile aynı biçim). */
export async function logoKucult(dosya: File, max = 256): Promise<string> {
  if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(dosya.type)) throw new Error('Logo PNG, JPG, WebP ya da SVG olmalı.');
  if (dosya.size > 5 * 1024 * 1024) throw new Error('Logo dosyası 5 MB’tan küçük olmalı.');
  const url = URL.createObjectURL(dosya);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const o = Math.min(1, max / Math.max(img.naturalWidth || max, img.naturalHeight || max));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round((img.naturalWidth || max) * o));
    c.height = Math.max(1, Math.round((img.naturalHeight || max) * o));
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    const b64 = c.toDataURL('image/png').split(',')[1] ?? '';
    if (b64.length > 300_000) throw new Error('Logo küçültüldükten sonra da çok büyük; daha sade bir görsel deneyin.');
    return b64;
  } finally {
    URL.revokeObjectURL(url);
  }
}
/** Öneksiz PNG base64 → img src (yalnız base64 karakterleri kabul edilir). */
export const logoSrc = (b64: string) => (/^[A-Za-z0-9+/=]{20,}$/.test(b64) ? `data:image/png;base64,${b64}` : '');

/** Panoya kopyalar ve kısa bildirim gösterir. */
export async function kopyala(metin: string, ne = 'Kopyalandı') {
  try {
    await navigator.clipboard.writeText(metin);
    bildir(ne);
  } catch {
    hataGoster(new Error('Panoya kopyalanamadı; metni seçip elle kopyalayın.'));
  }
}
/** Değer + kopyala düğmesi (kimlik, bağlantı, şifre için). */
export function kopyaSatiri(etiket: string, deger: string, gizli = false) {
  const kod = el('code', { class: `yn-kopya-deger${gizli ? ' yn-gizli-deger' : ''}` }, deger);
  return el(
    'div',
    { class: 'yn-kopya-satir' },
    el('span', { class: 'yn-kopya-etiket' }, etiket),
    kod,
    el('button', { type: 'button', class: 'yn-ikon-dugme yn-kucuk', 'aria-label': `${etiket} kopyala`, title: 'Kopyala', onclick: () => kopyala(deger, `${etiket} kopyalandı`) }, ikon('kopya', 16)),
  );
}
