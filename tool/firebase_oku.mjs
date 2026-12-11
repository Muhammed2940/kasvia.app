// Firestore'u proje sahibinin Firebase CLI girişiyle (firebase login) SALT OKUNUR okur.
// Anahtar/şifre dosyası yok: ~/.config/configstore/firebase-tools.json içindeki girişten erişim jetonu alınır.
// Kullanım (modül): import { belgeler, koleksiyonlar } from './firebase_oku.mjs'
//   node tool/firebase_oku.mjs envanter   → koleksiyon adları, belge sayıları, acente alan adları (değer yazmaz)
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const PROJE = process.env.FIREBASE_PROJE || 'umrerehberim-cc99e';
const KOK = `https://firestore.googleapis.com/v1/projects/${PROJE}/databases/(default)/documents`;
const ARAC = process.env.FIREBASE_TOOLS_DIZIN || 'C:/dev/umrerehberim/tool/rules-test/node_modules/firebase-tools';

let jeton = null;
async function erisimJetonu() {
  if (jeton) return jeton;
  const giris = JSON.parse(await readFile(join(homedir(), '.config/configstore/firebase-tools.json'), 'utf8'));
  const yenile = giris?.tokens?.refresh_token;
  if (!yenile) throw new Error('Firebase CLI girişi yok: önce "firebase login" yapın');
  // firebase-tools'un kendi istemci kimliği (CLI'nin kullandığıyla aynı)
  const api = await import(pathToFileURL(join(ARAC, 'lib/api.js')).href);
  const id = (api.clientId ?? api.default?.clientId); const gizli = (api.clientSecret ?? api.default?.clientSecret);
  const idDeger = typeof id === 'function' ? id() : id; const gizliDeger = typeof gizli === 'function' ? gizli() : gizli;
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: idDeger, client_secret: gizliDeger, refresh_token: yenile, grant_type: 'refresh_token' }),
  });
  if (!r.ok) throw new Error(`Jeton alınamadı: ${r.status} ${await r.text()}`);
  jeton = (await r.json()).access_token;
  return jeton;
}

async function istek(url, secenek = {}) {
  const r = await fetch(url, { ...secenek, headers: { authorization: `Bearer ${await erisimJetonu()}`, 'content-type': 'application/json', ...(secenek.headers || {}) } });
  if (!r.ok) throw new Error(`${r.status} ${url}: ${(await r.text()).slice(0, 300)}`);
  return r.json();
}

// Firestore REST değerini düz JS değerine çevirir
export function cozumle(v) {
  if (!v || typeof v !== 'object') return v;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('referenceValue' in v) return v.referenceValue;
  if ('geoPointValue' in v) return v.geoPointValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(cozumle);
  if ('mapValue' in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, cozumle(x)]));
  return v;
}

export async function koleksiyonlar() {
  return (await istek(`${KOK}:listCollectionIds`, { method: 'POST', body: JSON.stringify({ pageSize: 300 }) })).collectionIds || [];
}

export async function belgeler(koleksiyon, { alanlar } = {}) {
  const sonuc = []; let sayfa = '';
  do {
    const p = new URLSearchParams({ pageSize: '300' }); if (sayfa) p.set('pageToken', sayfa);
    for (const a of alanlar || []) p.append('mask.fieldPaths', a);
    const j = await istek(`${KOK}/${koleksiyon}?${p}`);
    for (const d of j.documents || []) sonuc.push({ id: d.name.split('/').pop(), ...cozumle({ mapValue: { fields: d.fields || {} } }) });
    sayfa = j.nextPageToken || '';
  } while (sayfa);
  return sonuc;
}

if (process.argv[2] === 'envanter') {
  const adlar = await koleksiyonlar();
  console.log(`Proje: ${PROJE}  ·  ${adlar.length} koleksiyon`);
  for (const k of adlar.sort()) {
    const b = await belgeler(k, { alanlar: ['__name__'] }).catch((e) => ({ hata: e.message }));
    console.log(`  ${k.padEnd(28)} ${Array.isArray(b) ? b.length : 'HATA ' + b.hata.slice(0, 80)}`);
  }
  for (const k of ['agencies', 'paketler', 'site_icerik', 'trips', 'hotels']) {
    if (!adlar.includes(k)) continue;
    const b = await belgeler(k);
    const alan = new Map(); for (const d of b) for (const a of Object.keys(d)) alan.set(a, (alan.get(a) || 0) + 1);
    console.log(`\n${k} alanları (kaç belgede var):`); console.log('  ' + [...alan].map(([a, n]) => `${a}(${n})`).join(', '));
  }
}
