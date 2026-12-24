// รวมหน้าเว็บเป็นไฟล์เดียว (preview/) สำหรับเปิดดูจากเครื่องก่อนเผยแพร่: node tools/build-preview.js
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), docs = path.join(root, 'docs');
const read = (f) => fs.readFileSync(path.join(docs, f), 'utf8');
const target = 'data:application/json;base64,' + Buffer.from(read('data/target.json')).toString('base64');
let html = read('index.html');
for (const f of ['config.js', 'assets/js/core.js', 'assets/js/calc.js', 'assets/js/app.js']) {
  let js = read(f);
  if (f === 'config.js') js = js.replace("'data/target.json'", () => `'${target}'`);
  html = html.replace(`<script src="${f}"></script>`, () => `<script>\n${js}</script>`);
}
fs.mkdirSync(path.join(root, 'preview'), { recursive: true });
fs.writeFileSync(path.join(root, 'preview/dashboard-maesariang-v2.html'), html);
