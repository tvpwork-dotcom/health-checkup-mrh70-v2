// รวมหน้าเว็บเป็นไฟล์เดียว (preview/) สำหรับเปิดดูจากเครื่องก่อนเผยแพร่: node tools/build-preview.js
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), docs = path.join(root, 'docs');
const read = (f) => fs.readFileSync(path.join(docs, f), 'utf8');
const target = 'data:application/json;base64,' + Buffer.from(read('data/target.json')).toString('base64');
// ไฟล์ตัวอย่างไม่ใส่ประตูปิดปรับปรุง
let html = read('index.html').replace(/<script src="assets\/js\/site-gate\.js[\s\S]*?<\/script>\n/, '');
for (const f of ['config.js', 'assets/js/core.js', 'assets/js/calc.js', 'assets/js/auth.js', 'assets/js/infographic.js', 'assets/js/app.js']) {
  let js = read(f);
  if (f === 'config.js') js = js.replace("'data/target.json'", () => `'${target}'`);
  if (f === 'config.js') js = js.replace(/authUrl: '[^']*'/, "authUrl: ''");
  html = html.replace(new RegExp(`<script src="${f.replace(/\./g, "\\.")}(\\?v=[0-9.]+)?"></script>`), () => `<script>\n${js}</script>`);
}
html = html.replace(/<link rel="stylesheet" href="assets\/css\/infographic\.css[^>]*>/, () => `<style>\n${read('assets/css/infographic.css')}</style>`);
fs.mkdirSync(path.join(root, 'preview'), { recursive: true });
fs.writeFileSync(path.join(root, 'preview/dashboard-maesariang-v2.html'), html);
