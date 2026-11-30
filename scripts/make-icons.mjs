// Genera todos los íconos (PWA, Electron, Android adaptativo y splash) desde un único diseño.
// Uso: npm run icons
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = (p) => path.join(root, p);
for (const d of ['assets', 'build', 'public/icons']) fs.mkdirSync(out(d), { recursive: true });

const defs = `
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0E1C17"/><stop offset="1" stop-color="#050807"/>
    </linearGradient>
    <linearGradient id="ink" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#34D399"/><stop offset="1" stop-color="#38BDF8"/>
    </linearGradient>
  </defs>`;

// La "A" es una cumbre (apex) y su travesaño es un pulso cardíaco.
const mark = `
  <g fill="none" stroke="url(#ink)" stroke-width="76" stroke-linecap="round" stroke-linejoin="round">
    <path d="M236 782 L512 240 L788 782"/>
    <path d="M334 604 H440 L486 514 L548 700 L592 604 H690"/>
  </g>`;

const svg = (inner, rounded) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${defs}
      ${rounded ? '<rect width="1024" height="1024" rx="228" fill="url(#bg)"/>' : '<rect width="1024" height="1024" fill="url(#bg)"/>'}
      ${inner}</svg>`
  );

// Primer plano adaptativo de Android: el símbolo en la zona segura (~62%), sin fondo.
const foreground = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${defs}
    <g transform="translate(512 512) scale(0.64) translate(-512 -512)">${mark}</g></svg>`
);
const background = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${defs}
    <rect width="1024" height="1024" fill="url(#bg)"/></svg>`
);
const splash = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2732 2732">${defs}
    <rect width="2732" height="2732" fill="#000000"/>
    <g transform="translate(1366 1366) scale(0.9) translate(-512 -512)">${mark}</g></svg>`
);

const png = (buf, size, file) => sharp(buf).resize(size, size).png().toFile(out(file));

await png(svg(mark, true), 1024, 'assets/icon-only.png');
await png(foreground, 1024, 'assets/icon-foreground.png');
await png(background, 1024, 'assets/icon-background.png');
await sharp(splash).resize(2732, 2732).png().toFile(out('assets/splash.png'));
await sharp(splash).resize(2732, 2732).png().toFile(out('assets/splash-dark.png'));
await png(svg(mark, true), 512, 'build/icon.png');
await png(svg(mark, true), 512, 'public/icons/icon-512.png');
await png(svg(mark, true), 192, 'public/icons/icon-192.png');
console.log('Íconos generados.');
