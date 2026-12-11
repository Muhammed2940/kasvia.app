// Umre Rehberim web: yerel admin paneli.  Çalıştır: site/ içinde `npm run admin`  →  http://localhost:4400
//
// Yalnız bu bilgisayarda (127.0.0.1) çalışır; internete açılmaz, şifre/anahtar tutmaz.
// Düzenlediği dosyalar (başka hiçbir yere yazmaz):
//   site/src/data/ayarlar.json          alan adı, mağaza, şirket, destek, yasal tarih
//   site/src/i18n/{tr,en,ar}.json       site geneli metinler
//   site/src/i18n/sayfa/*.ts            sayfa metinleri (yalnız metin değerleri; kod yapısına dokunmaz)
//   site/src/content/yasal/{tr,en}/*.md yasal metin gövdeleri
// "Yayınla": yalnız bu yolları commit + push eder → GitHub Actions siteyi derleyip yayınlar.
// Paketler ve rehber uygulama deposundan gelir (tek kaynak); burada düzenlenmez.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sayfaOku, sayfaYaz } from './sayfa-ts.mjs';

const BURASI = path.dirname(fileURLToPath(import.meta.url));
const KOK = path.resolve(BURASI, '../..');
const SITE = path.join(KOK, 'site');
const SRC = path.join(SITE, 'src');
const PORT = Number(process.env.ADMIN_PORT || 4400);
const ONIZLEME_PORT = 4321;
const DILLER = ['tr', 'en', 'ar'];

const YOL = {
  ayarlar: path.join(SRC, 'data', 'ayarlar.json'),
  genel: (d) => path.join(SRC, 'i18n', `${d}.json`),
  sayfaKlasor: path.join(SRC, 'i18n', 'sayfa'),
  yasalKlasor: path.join(SRC, 'content', 'yasal'),
};
/** Yayınla'nın commit'leyeceği yollar (depo köküne göre). */
const YAYIN_YOLLARI = ['site/src/data/ayarlar.json', 'site/src/i18n', 'site/src/content/yasal'];

// ---------- dosya yardımcıları (satır sonu korunur) ----------
function oku(p) {
  return fs.readFileSync(p, 'utf8');
}
function satirSonu(metin) {
  return metin.includes('\r\n') ? '\r\n' : '\n';
}
function yaz(p, metin, eol) {
  const lf = metin.replace(/\r\n/g, '\n');
  fs.writeFileSync(p, eol === '\r\n' ? lf.replace(/\n/g, '\r\n') : lf, 'utf8');
}
function jsonOku(p) {
  const ham = oku(p);
  return { veri: JSON.parse(ham.replace(/^﻿/, '')), eol: satirSonu(ham) };
}
function jsonYaz(p, veri, eol) {
  yaz(p, JSON.stringify(veri, null, 2) + '\n', eol);
}

// ---------- ayarlar ----------
function ayarlarKaydet(yeni) {
  const { veri: eski, eol } = jsonOku(YOL.ayarlar);
  // Şekil korunur: yalnız var olan anahtarlar, yalnız metin.
  const birlestir = (e, y, yolAd) => {
    if (typeof e === 'string') {
      if (typeof y !== 'string') throw new Error(`${yolAd}: metin olmalı`);
      return y.trim();
    }
    const c = {};
    for (const k of Object.keys(e)) c[k] = birlestir(e[k], y?.[k] ?? e[k], `${yolAd}.${k}`);
    return c;
  };
  const sonuc = birlestir(eski, yeni, 'ayarlar');
  if (!/^[a-z0-9.-]+$/i.test(sonuc.ALAN)) throw new Error('Alan adı geçersiz (örn. umrerehberim.com, başında www olmadan)');
  if (sonuc.ALAN.startsWith('www.')) throw new Error('Alan adını "www." olmadan yazın');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(sonuc.YASAL_TARIH)) throw new Error('Yasal tarih YYYY-AA-GG biçiminde olmalı');
  for (const [k, v] of Object.entries(sonuc.MAGAZA)) {
    if (v && !/^https:\/\//.test(v)) throw new Error(`Mağaza bağlantısı (${k}) https:// ile başlamalı`);
  }
  jsonYaz(YOL.ayarlar, sonuc, eol);
  return sonuc;
}

// ---------- genel metinler (json) ----------
function duzlestir(o, on = '', cikti = {}) {
  for (const [k, v] of Object.entries(o)) {
    const a = on ? `${on}.${k}` : k;
    if (v && typeof v === 'object') duzlestir(v, a, cikti);
    else if (typeof v === 'string') cikti[a] = v;
  }
  return cikti;
}
function genelOku() {
  const sonuc = { anahtarlar: [], diller: {} };
  for (const d of DILLER) sonuc.diller[d] = duzlestir(jsonOku(YOL.genel(d)).veri);
  sonuc.anahtarlar = Object.keys(sonuc.diller.tr);
  return sonuc;
}
function genelKaydet(degisiklikler) {
  const trDuz = duzlestir(jsonOku(YOL.genel('tr')).veri);
  const dosyalar = {};
  for (const { dil, anahtar, deger } of degisiklikler) {
    if (!DILLER.includes(dil)) throw new Error(`Bilinmeyen dil: ${dil}`);
    if (!(anahtar in trDuz)) throw new Error(`Bilinmeyen anahtar: ${anahtar}`);
    if (typeof deger !== 'string') throw new Error(`${anahtar}: metin olmalı`);
    if (dil === 'tr' && !deger.trim()) throw new Error(`${anahtar}: Türkçe metin boş bırakılamaz`);
    dosyalar[dil] ??= jsonOku(YOL.genel(dil));
    const parcalar = anahtar.split('.');
    let o = dosyalar[dil].veri;
    for (const p of parcalar.slice(0, -1)) {
      if (!o[p] || typeof o[p] !== 'object') o[p] = {};
      o = o[p];
    }
    const son = parcalar.at(-1);
    if (dil !== 'tr' && !deger.trim()) delete o[son]; // boş → TR'ye düşer
    else o[son] = deger;
  }
  for (const [d, { veri, eol }] of Object.entries(dosyalar)) jsonYaz(YOL.genel(d), veri, eol);
}

// ---------- sayfa metinleri (ts) ----------
function sayfaListesi() {
  return fs
    .readdirSync(YOL.sayfaKlasor)
    .filter((f) => f.endsWith('.ts'))
    .map((f) => f.slice(0, -3));
}
function sayfaYolu(ad) {
  if (!sayfaListesi().includes(ad)) throw new Error('Bilinmeyen sayfa');
  return path.join(YOL.sayfaKlasor, `${ad}.ts`);
}

// ---------- yasal (md) ----------
function yasalListesi() {
  const liste = [];
  for (const d of fs.readdirSync(YOL.yasalKlasor)) {
    const k = path.join(YOL.yasalKlasor, d);
    if (!fs.statSync(k).isDirectory()) continue;
    for (const f of fs.readdirSync(k)) if (f.endsWith('.md')) liste.push(`${d}/${f}`);
  }
  return liste.sort();
}
function yasalYolu(ad) {
  if (!yasalListesi().includes(ad)) throw new Error('Bilinmeyen belge');
  return path.join(YOL.yasalKlasor, ...ad.split('/'));
}

// ---------- git ----------
function git(args) {
  return new Promise((coz, ret) => {
    execFile('git', args, { cwd: KOK, maxBuffer: 10 * 1024 * 1024 }, (h, out, err) => {
      if (h) ret(new Error((err || h.message).trim()));
      else coz(out);
    });
  });
}
async function durum() {
  const ham = await git(['status', '--porcelain', '--', ...YAYIN_YOLLARI]);
  const dosyalar = ham
    .split('\n')
    .filter(Boolean)
    .map((s) => ({ durum: s.slice(0, 2).trim(), yol: s.slice(3).replace(/^"|"$/g, '') }));
  const fark = dosyalar.length ? await git(['diff', '--no-color', '-U1', 'HEAD', '--', ...YAYIN_YOLLARI]).catch(() => '') : '';
  const dal = (await git(['rev-parse', '--abbrev-ref', 'HEAD'])).trim();
  return { dosyalar, fark: fark.slice(0, 200_000), dal };
}
async function yayinla(mesaj) {
  mesaj = String(mesaj || '').trim() || 'Admin paneli: içerik güncellemesi';
  const { dosyalar } = await durum();
  if (!dosyalar.length) throw new Error('Yayınlanacak değişiklik yok');
  await git(['add', '--', ...YAYIN_YOLLARI]);
  await git(['commit', '-m', mesaj, '--', ...YAYIN_YOLLARI]);
  const hash = (await git(['rev-parse', '--short', 'HEAD'])).trim();
  let push = 'ok';
  try {
    await git(['push']);
  } catch (h) {
    push = h.message;
  }
  return { hash, push };
}

// ---------- önizleme (astro dev) ----------
let onizleme = null;
function onizlemeBaslat() {
  if (onizleme && onizleme.exitCode === null) return;
  onizleme = spawn('npm', ['run', 'dev', '--', '--port', String(ONIZLEME_PORT), '--host', '127.0.0.1'], {
    cwd: SITE,
    shell: process.platform === 'win32',
    stdio: 'ignore',
  });
}
function kapat() {
  if (onizleme && onizleme.exitCode === null) {
    if (process.platform === 'win32') spawn('taskkill', ['/pid', String(onizleme.pid), '/T', '/F']);
    else onizleme.kill();
  }
}
process.on('SIGINT', () => (kapat(), process.exit(0)));
process.on('exit', kapat);

// ---------- http ----------
function gonder(res, kod, veri) {
  res.writeHead(kod, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(veri));
}
function govdeOku(req) {
  return new Promise((coz, ret) => {
    let n = 0;
    const parca = [];
    req.on('data', (c) => {
      n += c.length;
      if (n > 5 * 1024 * 1024) ret(new Error('Gövde çok büyük'));
      else parca.push(c);
    });
    req.on('end', () => {
      try {
        coz(JSON.parse(Buffer.concat(parca).toString('utf8') || '{}'));
      } catch {
        ret(new Error('Geçersiz JSON'));
      }
    });
  });
}

const sunucu = http.createServer(async (req, res) => {
  // DNS rebinding / başka sitelerden istek koruması: yalnız yerel Host; yazmalar özel başlık ister
  // (özel başlık tarayıcıda CORS ön kontrolü doğurur, biz yanıtlamadığımız için yabancı site yazamaz).
  const host = String(req.headers.host || '');
  if (host !== `localhost:${PORT}` && host !== `127.0.0.1:${PORT}`) return gonder(res, 403, { hata: 'Yasak' });
  const url = new URL(req.url, `http://${host}`);
  try {
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      res.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
        'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
      });
      return res.end(oku(path.join(BURASI, 'panel.html')));
    }
    if (!url.pathname.startsWith('/api/')) return gonder(res, 404, { hata: 'Yok' });
    if (req.method === 'POST' && req.headers['x-panel'] !== '1') return gonder(res, 403, { hata: 'Yasak' });
    const govde = req.method === 'POST' ? await govdeOku(req) : null;
    const r = `${req.method} ${url.pathname}`;

    switch (r) {
      case 'GET /api/ayarlar':
        return gonder(res, 200, jsonOku(YOL.ayarlar).veri);
      case 'POST /api/ayarlar':
        return gonder(res, 200, ayarlarKaydet(govde.veri));
      case 'GET /api/genel':
        return gonder(res, 200, genelOku());
      case 'POST /api/genel':
        genelKaydet(govde.degisiklikler || []);
        return gonder(res, 200, genelOku());
      case 'GET /api/sayfalar':
        return gonder(res, 200, sayfaListesi());
      case 'GET /api/sayfa': {
        const s = sayfaOku(oku(sayfaYolu(url.searchParams.get('ad'))));
        return gonder(res, 200, { anahtarlar: s.anahtarlar, diller: s.diller });
      }
      case 'POST /api/sayfa': {
        const p = sayfaYolu(govde.ad);
        const ham = oku(p);
        const yeni = sayfaYaz(ham, govde.degisiklikler || []);
        yaz(p, yeni, satirSonu(ham));
        const s = sayfaOku(oku(p));
        return gonder(res, 200, { anahtarlar: s.anahtarlar, diller: s.diller });
      }
      case 'GET /api/yasal':
        return gonder(res, 200, yasalListesi());
      case 'GET /api/yasal/belge':
        return gonder(res, 200, { metin: oku(yasalYolu(url.searchParams.get('ad'))).replace(/\r\n/g, '\n') });
      case 'POST /api/yasal/belge': {
        const p = yasalYolu(govde.ad);
        if (typeof govde.metin !== 'string' || !govde.metin.trim()) throw new Error('Belge boş olamaz');
        yaz(p, govde.metin.replace(/\s*$/, '\n'), satirSonu(oku(p)));
        return gonder(res, 200, { tamam: true });
      }
      case 'GET /api/durum':
        return gonder(res, 200, await durum());
      case 'POST /api/yayinla':
        return gonder(res, 200, await yayinla(govde.mesaj));
      case 'POST /api/onizleme':
        onizlemeBaslat();
        return gonder(res, 200, { url: `http://localhost:${ONIZLEME_PORT}/` });
      default:
        return gonder(res, 404, { hata: 'Yok' });
    }
  } catch (h) {
    return gonder(res, 400, { hata: h.message });
  }
});

sunucu.listen(PORT, '127.0.0.1', () => {
  console.log(`\n  Umre Rehberim admin paneli: http://localhost:${PORT}\n  (Kapatmak için Ctrl+C)\n`);
  if (!process.argv.includes('--acma')) {
    const ac = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', `http://localhost:${PORT}`]] : process.platform === 'darwin' ? ['open', [`http://localhost:${PORT}`]] : ['xdg-open', [`http://localhost:${PORT}`]];
    spawn(ac[0], ac[1], { stdio: 'ignore', detached: true }).unref();
  }
});
