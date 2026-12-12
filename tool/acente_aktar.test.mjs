import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { acenteleriSec } from './acente_aktar.mjs';

test('yalnız açıkça aktif olan ve demo olmayan kayıtları seçer', () => {
  const sonuc = acenteleriSec([
    { id: 'aktif', is_active: true },
    { id: 'demo', is_active: true, demo_seed: true },
    { id: 'pasif', is_active: false },
    { id: 'eksik' },
    { id: 'metin', is_active: 'true' },
    { id: 'gercek', is_active: true, demo_seed: false },
  ]);
  assert.deepEqual(sonuc.map((b) => b.id), ['aktif', 'gercek']);
  assert.deepEqual(acenteleriSec([]), []);
});

test('yalnız izin verilen alanları aktarır ve metin dışı değerleri temizler', () => {
  const [b] = acenteleriSec([{
    id: 'alan-denetimi', is_active: true, name: '  ', description: null,
    address: {}, phone: 123, email: [''], owner_uid: 'aktarilmaz',
  }]);
  assert.deepEqual(b, { id: 'alan-denetimi', name: '', description: '', address: '', phone: '', email: '' });
});

test('giriş hatasında mevcut dosya korunur ve işlem başarılı sonlanır', async () => {
  const hedef = new URL('../site/src/data/acenteler.json', import.meta.url);
  const once = await readFile(hedef, 'utf8');
  const sonuc = spawnSync(process.execPath, [fileURLToPath(new URL('./acente_aktar.mjs', import.meta.url))], {
    encoding: 'utf8', timeout: 15000,
    env: { ...process.env, UZAK_CEKME: '1', FIREBASE_TOOLS_DIZIN: fileURLToPath(new URL('./olmayan-firebase-cli', import.meta.url)) },
  });
  assert.equal(sonuc.status, 0);
  assert.match(sonuc.stderr, /mevcut acenteler.json korunuyor/);
  assert.equal(await readFile(hedef, 'utf8'), once);
});
