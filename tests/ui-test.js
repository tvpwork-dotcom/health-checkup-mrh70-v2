const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '../docs'), nm = path.join(__dirname, '../node_modules');
const fixture = fs.readFileSync(path.join(__dirname, 'fixtures/public-summary.json'));
const LIBS = { 'chart.umd': 'chart.js/dist/chart.umd.js', 'datalabels': 'chartjs-plugin-datalabels/dist/chartjs-plugin-datalabels.min.js', 'xlsx': 'xlsx/dist/xlsx.full.min.js' };
(async () => {
  const server = http.createServer((q, r) => {
    const p = path.join(root, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]);
    if (!fs.existsSync(p)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json' }[path.extname(p)] || 'text/plain' });
    r.end(fs.readFileSync(p));
  });
  await new Promise((ok) => server.listen(0, ok));
  const base = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch();
  const open = async (offline, width, body = fixture, status = null) => {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route(/^https:/, (route) => {
      const url = route.request().url();
      if (url.includes('site-status-maesariang-v2.json')) return status ? route.fulfill({ json: status }) : route.fulfill({ status: 404, body: '' });
      if (url.endsWith('public-summary.json')) return offline ? route.abort() : route.fulfill({ body, contentType: 'application/json' });
      const lib = Object.keys(LIBS).find((k) => url.includes(k));
      return lib ? route.fulfill({ path: path.join(nm, LIBS[lib]), contentType: 'text/javascript' }) : route.abort();
    });
    await page.goto(base);
    await page.waitForSelector(status && status.open === false ? '#sg' : '#cats a', { state: 'attached' });
    return { page, errors };
  };
  for (const width of [1440, 390]) {
    const { page, errors } = await open(false, width);
    const tabs = await page.evaluate(() => TABS.flatMap((t) => t.pages.map((p) => t.id + '/' + p.id)));
    for (const tab of tabs) {
      await page.evaluate((h) => { location.hash = h; render(); }, tab);
      assert.ok(await page.locator('#content .card').count(), tab);
      assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#content canvas')].filter((c) => !c.closest('.card').querySelector('.analysis')).length), 0, 'กราฟไม่มีบทวิเคราะห์ ' + tab);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'ล้นจอ ' + width + ' ' + tab);
    }
    assert.deepEqual(errors, []);
    console.log('ok ทุกแท็บ', tabs.length, 'หน้า ที่ความกว้าง', width);
  }
  const { page } = await open(false, 1440);
  const ds = JSON.parse(fixture), ms = ds.units.filter((u) => u.district === 'แม่สะเรียง' && u.in_source);
  const active = ms.reduce((s, u) => s + u.total - u.cancelled, 0);
  assert.equal(await page.locator('table.heat tfoot td.sumcol').innerText(), active.toLocaleString('th-TH'));
  assert.equal(await page.locator('table.heat tbody tr').count(), 12);
  console.log('ok หน้าแรกเป็นปฏิทิน ยอดรวมตรงกับ JSON');
  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'CSV', exact: true }).click()]);
  assert.ok(csv.suggestedFilename().endsWith('.csv'));
  await page.evaluate(() => { location.hash = 'overview/summary'; render(); });
  const first = () => page.locator('.kpi-value').first().innerText();
  assert.equal(await first(), active.toLocaleString('th-TH'));
  const kpi = await page.locator('.kpi-value').allInnerTexts();
  assert.deepEqual(kpi.slice(1, 3), ['42,843', '12,853']);
  assert.equal(kpi[3], (Math.round(active / 12853 * 10000) / 100).toLocaleString('th-TH'));
  await page.locator('.fx select').nth(2).selectOption('06863');
  assert.equal(await first(), 'N/A');
  console.log('ok ยอดแม่สะเรียงตรงกับ JSON และหน่วยไม่มีข้อมูลเป็น N/A', active);
  await page.locator('.fx select').nth(2).selectOption('');
  await page.getByRole('button', { name: 'วันล่าสุด', exact: true }).click();
  const day = ms.reduce((s, u) => s + u.d.at(-1) - u.dc.at(-1), 0);
  assert.equal(await first(), day.toLocaleString('th-TH'));
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('.btn-xlsx').first().click()]);
  assert.ok(download.suggestedFilename().endsWith('.xlsx'));
  console.log('ok ตัวกรองวันที่และส่งออก Excel');
  assert.equal(await page.locator('#cats a.ext').getAttribute('href'), 'https://person-hdc-mhs1.datamindsets.net/');
  assert.equal(await page.locator('#cats a.ext').count(), 1);
  await page.locator('#cats a.home').click();
  await page.waitForFunction(() => document.querySelector('table.heat') && !location.hash);
  assert.equal(await page.locator('table.heat tfoot td.sumcol').innerText(), active.toLocaleString('th-TH'));
  console.log('ok เมนูหน้าหลักกลับหน้าแรกและคืนช่วงวันที่');
  await page.evaluate(() => { location.hash = 'overview/summary'; render(); });
  console.log('ok เมนู Dashboard ข้อมูลประชากร');
  // ช่วงเกินหนึ่งเดือน: ข้อมูลสมมุติสำหรับทดสอบเท่านั้น (ต่อวันที่ออกไป 16 วัน หน่วยละ 1 คนต่อวัน)
  const long = JSON.parse(fixture);
  for (let i = 0; i < 16; i++) long.dates.push(new Date(Date.parse(long.dates.at(-1)) + 86400000).toISOString().slice(0, 10));
  long.units.filter((u) => u.in_source).forEach((u) => { for (let i = 0; i < 16; i++) { u.d.push(1); u.dc.push(0); } u.total += 16; });
  const wk = await open(false, 1440, JSON.stringify(long));
  assert.match(await wk.page.locator('#content .card h3').first().innerText(), /รายสัปดาห์/);
  assert.ok(await wk.page.locator('table.heat thead .th-link').count() <= 7);
  assert.equal(await wk.page.locator('table.heat tfoot td.sumcol').innerText(), (active + 16 * ms.length).toLocaleString('th-TH'));
  await wk.page.locator('table.heat thead .th-link').first().click();
  await wk.page.waitForFunction(() => location.hash === '#monitor/week' && document.querySelector('table.heat'));
  await wk.page.evaluate(() => { location.hash = 'perf/calendar'; render(); });
  await wk.page.getByRole('button', { name: 'รายเดือน', exact: true }).click();
  await wk.page.waitForFunction(() => location.hash === '#monitor/month');
  assert.deepEqual(wk.errors, []);
  console.log('ok เกินหนึ่งเดือนแสดงรายสัปดาห์ และลิงก์ไปแท็บรายสัปดาห์/รายเดือนได้');
  const closed = await open(false, 390, fixture, { open: false, message: 'ทดสอบ <b>ปิด</b>' });
  assert.match(await closed.page.locator('#sg').innerText(), /อยู่ระหว่างปรับปรุง[\s\S]*ทดสอบ <b>ปิด<\/b>/);
  assert.equal(await closed.page.locator('.app').isVisible(), false);
  if (process.env.SHOTS) await closed.page.screenshot({ path: path.join(process.env.SHOTS, 'closed.png') });
  const opened = await open(false, 1440, fixture, { open: true, message: '' });
  assert.equal(await opened.page.locator('.app').isVisible(), true);
  assert.deepEqual(closed.errors.concat(opened.errors), []);
  console.log('ok ปิดเว็บแสดงหน้าปิดปรับปรุง เปิดแสดงตามปกติ ไม่มีไฟล์สถานะถือว่าเปิด');
  const off = await open(true, 1440);
  assert.match(await off.page.locator('#content').innerText(), /N\/A/);
  console.log('ok แหล่งข้อมูลล่มขึ้น N/A');
  if (process.env.SHOTS) for (const [tab, file] of [['perf/calendar', 'perf'], ['monitor/week', 'week'], ['covtrend/month', 'covmonth'], ['overview/summary', 'overview'], ['result/district', 'district'], ['result/age', 'age'], ['monitor/range', 'range']]) {
    await page.evaluate((h) => { PICK.from = null; location.hash = h; render(); }, tab);
    await page.waitForTimeout(1200);
    await page.locator('#content .card canvas, #content table.heat').first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(process.env.SHOTS, file + '.png') });
  }
  await browser.close(); server.close();
})().catch((e) => { console.error(e); process.exit(1); });
