import fs from 'node:fs';
import path from 'node:path';
const dist = 'dist/renderer';
fs.mkdirSync(dist, { recursive: true });
for (const name of ['recorder', 'settings', 'overlay']) {
  fs.copyFileSync(path.join('src/renderer', `${name}.html`), path.join(dist, `${name}.html`));
}
console.log('html copied');
