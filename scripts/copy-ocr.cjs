/*
  Copies the photo-reading files (Tesseract) from node_modules into
  public/tesseract/, so the app serves them itself instead of downloading
  them from another website. Runs by itself before `npm run dev` and
  `npm run build` (see "predev" and "prebuild" in package.json).
  public/tesseract/ is in .gitignore: it's rebuilt from node_modules.
*/
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'public', 'tesseract');
fs.mkdirSync(path.join(out, 'lang'), { recursive: true });

const copy = (from, to) => {
  const src = path.join(root, 'node_modules', from);
  const dest = path.join(out, to);
  if (!fs.existsSync(dest) || fs.statSync(dest).size !== fs.statSync(src).size) fs.copyFileSync(src, dest);
};

copy('tesseract.js/dist/worker.min.js', 'worker.min.js');
// The reader itself, in three builds; the browser picks the fastest it supports.
for (const v of ['lstm', 'simd-lstm', 'relaxedsimd-lstm']) {
  copy(`tesseract.js-core/tesseract-core-${v}.wasm.js`, `tesseract-core-${v}.wasm.js`);
}
// What English and Arabic letters look like ("best_int": accurate but small).
copy('@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'lang/eng.traineddata.gz');
copy('@tesseract.js-data/ara/4.0.0_best_int/ara.traineddata.gz', 'lang/ara.traineddata.gz');
