import fs from 'fs';
import path from 'path';

const langs = ['en', 'hi', 'gu'];
const data = {};

for (const lang of langs) {
  const filePath = path.resolve('src/i18n', `${lang}.json`);
  data[lang] = JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function flatten(obj, prefix = '') {
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === 'object' ? flatten(v, `${prefix}${k}.`) : [`${prefix}${k}`]
  );
}

const allKeys = new Set(langs.flatMap((l) => flatten(data[l])));
let missingCount = 0;

for (const lang of langs) {
  const keys = new Set(flatten(data[lang]));
  for (const k of allKeys) {
    if (!keys.has(k)) {
      console.error(`Missing key "${k}" in ${lang}.json`);
      missingCount += 1;
    }
  }
}

if (missingCount > 0) {
  process.exit(1);
}
console.log(`All ${allKeys.size} i18n keys present in en, hi, and gu.`);
