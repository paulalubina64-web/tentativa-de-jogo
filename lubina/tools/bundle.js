/* Gera dist/: index.html com CSS e JS embutidos + pastas img/ e fonts/ copiadas. Uso: node tools/bundle.js */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, href) => {
  const css = fs.readFileSync(path.join(ROOT, href), 'utf8').replace(/url\('\.\.\//g, "url('");
  return `<style>\n${css}\n</style>`;
});
html = html.replace(/<script src="([^"]+)"><\/script>/g, (_, src) => {
  const code = fs.readFileSync(path.join(ROOT, src), 'utf8').replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
  return `<script>/* ${src} */\n${code}\n</script>`;
});
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST);
fs.writeFileSync(path.join(DIST, 'index.html'), html);
for (const dir of ['img', 'fonts']) {
  fs.mkdirSync(path.join(DIST, dir));
  for (const f of fs.readdirSync(path.join(ROOT, dir))) {
    if (/\.(webp|png|jpg|woff2)$/.test(f)) fs.copyFileSync(path.join(ROOT, dir, f), path.join(DIST, dir, f));
  }
}
const size = (p) => fs.statSync(p).size;
const total = fs.readdirSync(DIST, { recursive: true }).map((f) => path.join(DIST, f)).filter((p) => fs.statSync(p).isFile()).reduce((x, p) => x + size(p), 0);
console.log(`dist/index.html ${Math.round(html.length / 1024)} KB · total ${Math.round(total / 1024)} KB`);
