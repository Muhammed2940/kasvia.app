// src/i18n/sayfa/*.ts dosyalarını okur/yazar: `export const X = { tr: {...}, en: {...}, ar: {...} }`.
// Yalnız tırnaklı metin değerlerinin yeri değişir; yorumlar, tipler, sıra ve biçim olduğu gibi kalır.
const DILLER = ['tr', 'en', 'ar'];

function ayristirici(src) {
  let i = 0;
  const hata = (m) => {
    throw new Error(`Sayfa dosyası okunamadı (${m}, konum ${i})`);
  };
  const bosluk = () => {
    for (;;) {
      if (/\s/.test(src[i] ?? '')) i++;
      else if (src.startsWith('//', i)) i = src.indexOf('\n', i) === -1 ? src.length : src.indexOf('\n', i);
      else if (src.startsWith('/*', i)) {
        const k = src.indexOf('*/', i + 2);
        if (k === -1) hata('yorum');
        i = k + 2;
      }
      else return;
    }
  };
  const metin = () => {
    const q = src[i];
    const bas = i++;
    let s = '';
    while (i < src.length && src[i] !== q) {
      if (src[i] === '\n') hata('satır sonu');
      if (src[i] === '\\') {
        const c = src[++i];
        if (c === 'n') s += '\n';
        else if (c === 't') s += '\t';
        else if (c === 'r') s += '\r';
        else if (c === 'u') {
          s += String.fromCharCode(parseInt(src.slice(i + 1, i + 5), 16));
          i += 4;
        } else if (c === '\r' || c === '\n') {
          if (c === '\r' && src[i + 1] === '\n') i++;
        } else s += c;
        i++;
      } else s += src[i++];
    }
    if (src[i] !== q) hata('kapanmayan metin');
    i++;
    return { tip: 'metin', deger: s, bas, son: i };
  };
  const diger = () => {
    // metin/nesne olmayan değer: düzey 0'da , veya } görülene kadar atla
    const bas = i;
    let derin = 0;
    while (i < src.length) {
      const c = src[i];
      if (c === "'" || c === '"' || c === '`') {
        if (c === '`') {
          i = src.indexOf('`', i + 1) + 1 || hata('şablon');
        } else metin();
        continue;
      }
      if ('{[('.includes(c)) derin++;
      else if ('}])'.includes(c)) {
        if (derin === 0) break;
        derin--;
      } else if (c === ',' && derin === 0) break;
      i++;
    }
    return { tip: 'diger', bas, son: i };
  };
  const nesne = () => {
    if (src[i] !== '{') hata('{ bekleniyordu');
    const bas = i++;
    const girdiler = new Map();
    for (;;) {
      bosluk();
      if (src[i] === '}') return { tip: 'nesne', girdiler, bas, kapanis: i++ };
      const anahtarBas = i;
      let anahtar;
      if (src[i] === "'" || src[i] === '"') anahtar = metin().deger;
      else {
        const m = /^[A-Za-z_$][\w$]*/.exec(src.slice(i, i + 200));
        if (!m) hata('anahtar');
        anahtar = m[0];
        i += anahtar.length;
      }
      bosluk();
      if (src[i] !== ':') hata(': bekleniyordu');
      i++;
      bosluk();
      const deger = src[i] === '{' ? nesne() : src[i] === "'" || src[i] === '"' ? metin() : diger();
      deger.anahtarBas = anahtarBas;
      girdiler.set(anahtar, deger);
      bosluk();
      if (src[i] === ',') i++;
    }
  };
  return {
    kok() {
      const m = /export const \w+[^=]*=\s*\{/.exec(src);
      if (!m) hata('export const bulunamadı');
      i = m.index + m[0].length - 1;
      return nesne();
    },
  };
}

function dilBloklari(src) {
  const kok = ayristirici(src).kok();
  const bloklar = {};
  for (const d of DILLER) {
    const b = kok.girdiler.get(d);
    if (b && b.tip === 'nesne') bloklar[d] = b;
  }
  if (!bloklar.tr) throw new Error('Sayfa dosyasında tr bloğu yok');
  return { kok, bloklar };
}

/** { anahtarlar: tr sırasıyla düzenlenebilir anahtarlar, diller: {tr:{}, en:{}, ar:{}} } */
export function sayfaOku(src) {
  const { bloklar } = dilBloklari(src);
  const diller = {};
  for (const d of DILLER) {
    diller[d] = {};
    for (const [k, v] of bloklar[d]?.girdiler ?? []) if (v.tip === 'metin') diller[d][k] = v.deger;
  }
  return { anahtarlar: Object.keys(diller.tr), diller };
}

function literal(s) {
  return "'" + s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r?\n/g, '\\n') + "'";
}
function satirBasi(src, i) {
  return src.lastIndexOf('\n', i - 1) + 1;
}
function girinti(src, i) {
  const b = satirBasi(src, i);
  return /^[ \t]*/.exec(src.slice(b))[0];
}

/** degisiklikler: [{dil, anahtar, deger}]  · en/ar'da boş değer → anahtar silinir (TR'ye düşer). */
export function sayfaYaz(src, degisiklikler) {
  const { kok, bloklar } = dilBloklari(src);
  const trAnahtar = new Set([...bloklar.tr.girdiler].filter(([, v]) => v.tip === 'metin').map(([k]) => k));
  const islemler = []; // {bas, son, yeni}
  const yeniBlok = {}; // dil bloğu hiç yoksa: dil → satırlar
  for (const { dil, anahtar, deger } of degisiklikler) {
    if (!DILLER.includes(dil)) throw new Error(`Bilinmeyen dil: ${dil}`);
    if (!trAnahtar.has(anahtar)) throw new Error(`Bilinmeyen anahtar: ${anahtar}`);
    if (typeof deger !== 'string') throw new Error(`${anahtar}: metin olmalı`);
    const bos = !deger.trim();
    if (dil === 'tr' && bos) throw new Error(`${anahtar}: Türkçe metin boş bırakılamaz`);
    const blok = bloklar[dil];
    const mevcut = blok?.girdiler.get(anahtar);
    if (mevcut && mevcut.tip !== 'metin') throw new Error(`${anahtar}: metin değil, düzenlenemez`);
    if (mevcut) {
      if (bos) {
        // satırı (değerin ardından gelen virgül ve satır sonuyla) sil
        let son = mevcut.son;
        while (src[son] === ' ' || src[son] === ',') son++;
        if (src[son] === '\r') son++;
        if (src[son] === '\n') son++;
        islemler.push({ bas: satirBasi(src, mevcut.anahtarBas), son, yeni: '' });
      } else islemler.push({ bas: mevcut.bas, son: mevcut.son, yeni: literal(deger) });
    } else if (!bos) {
      if (blok) {
        // bloğun kapanış satırından önce ekle
        const ilk = [...blok.girdiler.values()][0];
        const gir = ilk ? girinti(src, ilk.anahtarBas) : girinti(src, blok.kapanis) + '  ';
        let k = blok.kapanis - 1;
        while (/\s/.test(src[k])) k--;
        const virgul = src[k] === ',' || src[k] === '{' ? '' : ',';
        if (virgul) islemler.push({ bas: k + 1, son: k + 1, yeni: ',' });
        const kb = satirBasi(src, blok.kapanis);
        const onceki = src.slice(kb, blok.kapanis).trim() === '';
        const nl = src.includes('\r\n') ? '\r\n' : '\n';
        islemler.push({
          bas: onceki ? kb : blok.kapanis,
          son: onceki ? kb : blok.kapanis,
          yeni: onceki ? `${gir}${anahtar}: ${literal(deger)},${nl}` : ` ${anahtar}: ${literal(deger)}, `,
        });
      } else (yeniBlok[dil] ??= []).push([anahtar, deger]);
    }
  }
  const nl = src.includes('\r\n') ? '\r\n' : '\n';
  for (const [dil, satirlar] of Object.entries(yeniBlok)) {
    const gir = girinti(src, bloklar.tr.anahtarBas);
    const ic = satirlar.map(([k, v]) => `${gir}  ${k}: ${literal(v)},${nl}`).join('');
    let k = kok.kapanis - 1;
    while (/\s/.test(src[k])) k--;
    if (src[k] !== ',' && src[k] !== '{') islemler.push({ bas: k + 1, son: k + 1, yeni: ',' });
    const kb = satirBasi(src, kok.kapanis);
    islemler.push({ bas: kb, son: kb, yeni: `${gir}${dil}: {${nl}${ic}${gir}},${nl}` });
  }
  // aynı konuma birden çok ekleme: sonuncudan başla ki sıra korunsun; aynı virgül bir kez
  const goruldu = new Set();
  const temiz = islemler
    .map((x, sira) => ({ ...x, sira }))
    .filter((x) => (x.yeni === ',' && x.bas === x.son ? !goruldu.has(x.bas) && goruldu.add(x.bas) : true));
  temiz.sort((a, b) => b.bas - a.bas || b.son - a.son || b.sira - a.sira);
  let out = src;
  for (const { bas, son, yeni } of temiz) out = out.slice(0, bas) + yeni + out.slice(son);
  sayfaOku(out); // yazmadan önce sonucun hâlâ okunabildiğini doğrula
  return out;
}
