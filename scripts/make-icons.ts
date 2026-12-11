/**
 * Renders public/icons/*.svg to the PNG sizes the manifest needs.
 * Uses Playwright's Chromium (pre-installed in CI images and dev containers).
 * Usage: npm run icons
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { ROOT } from './load';

const require = createRequire(import.meta.url);
// Playwright is not a project dependency (it's pre-installed globally), so keep it untyped here.
interface Page {
  setViewportSize(s: { width: number; height: number }): Promise<void>;
  setContent(html: string): Promise<void>;
  screenshot(o: object): Promise<unknown>;
}
const { chromium } = require('playwright') as {
  chromium: { launch(): Promise<{ newPage(): Promise<Page>; close(): Promise<void> }> };
};

const ICONS = join(ROOT, 'public', 'icons');
const ANDROID_RES = join(ROOT, 'android', 'app', 'src', 'main', 'res', 'drawable-nodpi');

// Android adaptive icon = two 108dp layers: the gradient background is a vector drawable
// (res/drawable/ic_launcher_background.xml); the foreground is maskable.svg's board drawing,
// already inside the adaptive-icon safe zone.
const onlyForeground = (svg: string) => svg.replace(/<rect width="512" height="512"[^>]*\/>/, '');

const jobs: { src: string; out: string; size: number; dir?: string; edit?: (svg: string) => string }[] = [
  { src: 'icon.svg', out: 'icon-192.png', size: 192 },
  { src: 'icon.svg', out: 'icon-512.png', size: 512 },
  { src: 'maskable.svg', out: 'maskable-512.png', size: 512 },
  { src: 'maskable.svg', out: 'apple-touch-icon.png', size: 180 },
  { src: 'maskable.svg', out: 'ic_launcher_foreground.png', size: 432, dir: ANDROID_RES, edit: onlyForeground },
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const j of jobs) {
  const raw = readFileSync(join(ICONS, j.src), 'utf8');
  const svg = j.edit ? j.edit(raw) : raw;
  await page.setViewportSize({ width: j.size, height: j.size });
  await page.setContent(
    `<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${j.size}" height="${j.size}" `)}</body></html>`,
  );
  await page.screenshot({ path: join(j.dir ?? ICONS, j.out), omitBackground: true, clip: { x: 0, y: 0, width: j.size, height: j.size } });
  console.log('✓', j.out);
}
await browser.close();
