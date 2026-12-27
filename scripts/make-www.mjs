// Собирает папку www/ из веб-файлов в корне репозитория (так настроен webDir в capacitor.config.json).
// Пути считаются от корня репозитория, а не от текущей папки, чтобы шаг работал из любого места.
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const www = join(root, 'www');

const files = ['index.html', 'manifest.webmanifest', 'sw.js'];
const dirs = ['css', 'js', 'icons'];
const requiredInDirs = {
  css: ['app.css'],
  js: ['core.js', 'icons.js', 'data.js', 'photos.js', 'fx.js', 'ui.js', 'app.js'],
  icons: ['icon-192.png', 'icon-512.png'],
};

const missing = [];
for (const f of files) if (!existsSync(join(root, f))) missing.push(f);
for (const [dir, names] of Object.entries(requiredInDirs)) {
  for (const n of names) if (!existsSync(join(root, dir, n))) missing.push(`${dir}/${n}`);
}

if (missing.length) {
  console.error('Не хватает файлов приложения (похожи на незагруженные при создании репозитория):');
  for (const m of missing) console.error(`  - ${m}`);
  console.error('Дозагрузите недостающие папки css/, js/, icons/ и scripts/ в репозиторий и повторите сборку.');
  process.exit(1);
}

rmSync(www, { recursive: true, force: true });
mkdirSync(www, { recursive: true });
for (const f of files) cpSync(join(root, f), join(www, f));
for (const d of dirs) cpSync(join(root, d), join(www, d), { recursive: true });

console.log(`www/ готов: ${files.join(', ')}, ${dirs.join('/, ')}/`);
