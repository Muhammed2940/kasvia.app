// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALAN, SITE_URL } from './src/config.ts';

/** src/htaccess.tpl → dist/.htaccess (içindeki __ALAN__ config.ts'teki ALAN ile değişir). */
function htaccess() {
  return {
    name: 'umre-htaccess',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        const tpl = await readFile(new URL('./src/htaccess.tpl', import.meta.url), 'utf8');
        const hedef = fileURLToPath(new URL('.htaccess', dir));
        // Panel güvenlik başlıkları: yönetim, acente paneli ve acenteye özel giriş adresleri (data/acente-girisleri.json).
        let sluglar = [];
        try {
          sluglar = Object.keys(JSON.parse(await readFile(new URL('./src/data/acente-girisleri.json', import.meta.url), 'utf8'))).filter((s) => /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(s));
        } catch {}
        const yollar = ['yonetim', 'acente-paneli', ...sluglar].join('|');
        await writeFile(hedef, tpl.replaceAll('__ALAN__', ALAN).replaceAll('__PANEL_YOLLARI__', yollar), 'utf8');
      },
    },
  };
}

/**
 * dist/sitemap.xml + robots.txt'e Sitemap satırı. noindex sayfalar (404, /t/, /yonetim/) girmez.
 * Her adres TR/EN/AR karşılıklarıyla (hreflang) yazılır; tarih derleme günüdür.
 */
function siteHaritasi() {
  return {
    name: 'rihven-sitemap',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        const kok = fileURLToPath(dir);
        /** @type {string[]} */
        const yollar = [];
        /** @param {string} d */
        const gez = async (d) => {
          for (const g of await readdir(d, { withFileTypes: true })) {
            const p = join(d, g.name);
            if (g.isDirectory()) await gez(p);
            else if (g.name === 'index.html') {
              const html = await readFile(p, 'utf8');
              if (/<meta name="robots" content="[^"]*noindex/.test(html)) continue;
              const r = relative(kok, d).split(sep).join('/');
              yollar.push(r ? `/${r}/` : '/');
            }
          }
        };
        await gez(kok);
        yollar.sort();
        const tarih = new Date().toISOString().slice(0, 10);
        /** @param {string} y */
        const yalin = (y) => y.replace(/^\/(en|ar)\//, '/');
        /** @param {string} d @param {string} y */
        const dilYolu = (d, y) => (d === 'tr' ? y : `/${d}${y}`);
        const kume = new Set(yollar);
        const xml = [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
          ...yollar.map((y) => {
            const alt = ['tr', 'en', 'ar']
              .map((d) => [d, dilYolu(d, yalin(y))])
              .filter(([, u]) => kume.has(u))
              .map(([d, u]) => `<xhtml:link rel="alternate" hreflang="${d}" href="${SITE_URL}${u}"/>`)
              .join('');
            return `<url><loc>${SITE_URL}${y}</loc><lastmod>${tarih}</lastmod>${alt}</url>`;
          }),
          '</urlset>',
          '',
        ].join('\n');
        await writeFile(join(kok, 'sitemap.xml'), xml, 'utf8');
        const robots = join(kok, 'robots.txt');
        const r = await readFile(robots, 'utf8');
        await writeFile(robots, `${r.trimEnd()}\n\nSitemap: ${SITE_URL}/sitemap.xml\n`, 'utf8');
      },
    },
  };
}

export default defineConfig({
  site: SITE_URL,
  trailingSlash: 'always',
  build: {
    format: 'directory',
    // CSP 'style-src self' için satır içi stil üretme.
    inlineStylesheets: 'never',
  },
  vite: {
    plugins: [tailwindcss()],
    // CSP 'script-src self': küçük betikler de satır içine gömülmesin, ayrı dosya olsun.
    build: { assetsInlineLimit: 0 },
  },
  integrations: [htaccess(), siteHaritasi()],
});
