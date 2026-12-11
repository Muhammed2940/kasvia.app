// Sayfaya özel metinler: her sayfa kendi dosyasında (src/i18n/sayfa/<ad>.ts) üç dili birlikte tutar.
// Ortak json'lar (tr/en/ar.json) yalnız site genelindeki metinler içindir; böylece sayfalar birbirini ezmez.
//
//   const T = sayfaMetni(dil, ACENTE);  T.baslik  → dile göre metin (eksikse TR)
import { UZAK_ICERIK, VARSAYILAN, type Dil } from './index';

export type SayfaSozluk<K extends string = string> = { tr: Record<K, string> } & Partial<Record<Exclude<Dil, 'tr'>, Partial<Record<K, string>>>>;


// Sayfa sözlüğü nesnesi → dosya adı (Firestore site_icerik/{dosya adı}). Sayfa dosyaları bu modülü
// yalnız `import type` ile aldığı için döngü oluşmaz.
const MODULLER = import.meta.glob<Record<string, unknown>>('./sayfa/*.ts', { eager: true });
let ADLAR: Map<unknown, string> | undefined;
function sayfaAdi(s: object): string | undefined {
  ADLAR ??= new Map(
    Object.entries(MODULLER).flatMap(([yol, m]) => Object.values(m).map((v) => [v, yol.replace(/^.*\/|\.ts$/g, '')] as const)),
  );
  return ADLAR.get(s);
}

/** Sıra: panel(dil) → depo(dil) → panel(TR) → depo(TR) → anahtar. Panel değerleri: data/uzak.json. */
export function sayfaMetni<K extends string>(dil: Dil, s: SayfaSozluk<K>): Record<K, string> {
  const temel = s[VARSAYILAN as 'tr'];
  const ust = (s as Record<string, Partial<Record<K, string>> | undefined>)[dil] ?? {};
  const ad = sayfaAdi(s);
  const uzak = (ad && UZAK_ICERIK[ad]) || {};
  const dolu = (v: unknown) => (typeof v === 'string' && v.trim() ? v : undefined);
  return new Proxy(temel, {
    get: (_, k: string) =>
      dolu(uzak[dil]?.[k]) ??
      dolu((ust as Record<string, string | undefined>)[k]) ??
      dolu(uzak.tr?.[k]) ??
      (temel as Record<string, string>)[k] ??
      k,
  }) as Record<K, string>;
}
