const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '../docs'), nm = path.join(__dirname, '../node_modules');
const fixture = fs.readFileSync(path.join(__dirname, 'fixtures/public-summary.json'));
const LIBS = { 'chart.umd': 'chart.js/dist/chart.umd.js', 'datalabels': 'chartjs-plugin-datalabels/dist/chartjs-plugin-datalabels.min.js', 'xlsx': 'xlsx/dist/xlsx.full.min.js', 'html2canvas': 'html2canvas/dist/html2canvas.min.js' };
(async () => {
  const server = http.createServer((q, r) => {
    const p = path.join(root, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]);
    if (!fs.existsSync(p)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.css': 'text/css' }[path.extname(p)] || 'text/plain' });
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
      if (url.includes('public-summary.json')) return offline ? route.abort() : route.fulfill({ body, contentType: 'application/json' });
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
  assert.equal(await page.locator('#cats a[href^="#"]').first().getAttribute('href'), '#overview/summary');
  assert.equal(await page.locator('.ig-cum .ig-num b').innerText(), active.toLocaleString('en-US'));
  const stamp = await page.evaluate(() => partialText({ partial_date: '2026-12-24', fetched_at: '2026-12-24T13:56:00Z' }));
  assert.equal(stamp, '24 ธันวาคม 2569 ณ เวลา 20:56 น.');
  console.log('ok หน้าแรกเป็นภาพรวมพร้อมอินโฟกราฟิก');
  for (const width of [1440, 390]) {
    const shotPage = (await open(false, width)).page;
    const [download] = await Promise.all([shotPage.waitForEvent('download'), shotPage.click('.ig-png')]);
    const png = fs.readFileSync(await download.path());
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [3840, 2160], 'รูปที่บันทึกต้องเป็น 16:9');
    assert.equal(await shotPage.locator('.ig-export').count(), 0, 'หน้าเว็บจริงต้องไม่เปลี่ยน');
    if (process.env.SHOTS) fs.writeFileSync(path.join(process.env.SHOTS, 'export-' + width + '.png'), png);
  }
  console.log('ok บันทึกรูปเป็น 16:9 ทั้งจอกว้างและมือถือ');
  for (const width of [1440, 390]) {
    const tp = (await open(false, width)).page;
    const hashes = await tp.evaluate(() => TABS.flatMap((t) => t.pages.map((p) => t.id + '/' + p.id)));
    const seen = {};
    for (const hash of hashes) {
      await tp.evaluate((h) => { location.hash = h; render(); }, hash);
      const bars = await tp.evaluate(() => [...document.querySelectorAll('#content button')].filter((b) => /Excel|CSV|คัดลอก/.test(b.textContent) && !b.closest('.ig-grid')).map((b) => b.parentNode).filter((x, i, a) => a.indexOf(x) === i).length);
      await tp.waitForFunction((n) => document.querySelectorAll('#content .tp-png').length === n, bars);
      const kinds = await tp.evaluate(() => [...document.querySelectorAll('#content .tp-png')].map((b) => b.parentNode.className));
      for (let i = 0; i < kinds.length; i++) {
        const key = hash.replace(/\W+/g, '-') + '-' + i;
        if (seen[kinds[i]] >= 3) continue;
        seen[kinds[i]] = (seen[kinds[i]] || 0) + 1;
        const [download] = await Promise.all([tp.waitForEvent('download'), tp.locator('#content .tp-png').nth(i).click()]);
        const png = fs.readFileSync(await download.path());
        assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [3840, 2160], key);
        if (process.env.SHOTS) fs.writeFileSync(path.join(process.env.SHOTS, 'tp-' + width + '-' + key + '.png'), png);
        await tp.waitForFunction(() => !document.querySelector('.tp-sheet') && !document.querySelector('.tp-png:disabled'));
      }
    }
    assert.ok(seen.tools && seen['heat-tools'], JSON.stringify(seen));
    const long = await tp.evaluate(() => new Promise((done) => {
      const names = []; const click = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () { names.push(this.download); };
      const t = document.createElement('table');
      t.innerHTML = '<thead><tr><th>ก</th><th>ข</th></tr></thead><tbody>' + '<tr><td>แถว</td><td>1</td></tr>'.repeat(300) + '</tbody>';
      document.querySelector('#content').appendChild(t);
      TablePNG.save(t, 'long').then(() => { HTMLAnchorElement.prototype.click = click; t.remove(); done(names); });
    }));
    assert.deepEqual(long, ['long-1.png', 'long-2.png']);
  }
  {
    const ex = (await open(false, 1440)).page;
    await ex.evaluate(() => { location.hash = 'overview/summary'; render(); });
    const want = await ex.evaluate(() => exportStamp());
    assert.match(want, /^อัปเดตล่าสุด ณ วัน\S+ที่ \d{1,2} (ธันวาคม|มกราคม) 25\d\d เวลา \d\d:\d\d น\.$/);
    const sheets = await ex.evaluate(() => { const got = []; const real = XLSX.writeFile; XLSX.writeFile = (wb) => got.push(XLSX.utils.sheet_to_csv(wb.Sheets.data)); document.querySelectorAll('#content button').forEach((b) => { if (/Excel/.test(b.textContent)) b.click(); }); XLSX.writeFile = real; return got; });
    assert.ok(sheets.length > 1);
    const src = ['แหล่งข้อมูลผลงาน: Doctor Assist กระทรวงสาธารณสุข', 'ยอดลงทะเบียนจริง (หักยกเลิกแล้ว)', 'แหล่งข้อมูล เป้าหมาย Person: HDC · Type 1, 3 · Nation = 099 · ตัดข้อมูลคนตายออก · ข้อมูล ณ พฤศจิกายน 2569', 'พัฒนาโดย กลุ่มงานประกันสุขภาพยุทธศาสตร์ โรงพยาบาลแม่สะเรียง'];
    sheets.forEach((csv) => assert.match(csv, /^ยอดลงทะเบียนจริง \(หักยกเลิกแล้ว\),*\nแหล่งข้อมูลผลงาน:/, 'บรรทัดหัวอยู่แถวบน'));
    const person = src.find((s) => s.includes('Person:'));
    const others = src.filter((s) => s !== person);
    sheets.forEach((csv) => [want, ...others].forEach((s) => assert.equal(csv.split(s).length, 2, 'Excel ต้องมีเวลาอัปเดตและแหล่งข้อมูลอย่างละครั้ง')));
    // บรรทัด Person มีเฉพาะชีตที่มีเป้าหมาย/ความครอบคลุม/ประชากร
    sheets.forEach((csv) => assert.equal(csv.split(person).length - 1, /เป้าหมาย|ครอบคลุม|ประชากร|ร้อยละ/.test(csv.split(person).join('')) ? 1 : 0, csv.slice(0, 400)));
    assert.ok(sheets.some((c) => c.includes(person)) && sheets.some((c) => !c.includes(person)));
    await ex.evaluate(() => { location.hash = 'monitor/month'; render(); });
    const [file] = await Promise.all([ex.waitForEvent('download'), ex.locator('.heat-tools button', { hasText: 'CSV' }).click()]);
    assert.ok(fs.readFileSync(await file.path(), 'utf8').includes(want), 'CSV');
    const copied = await ex.evaluate(async () => { let t = ''; Object.defineProperty(navigator, 'clipboard', { value: { writeText: (v) => { t = v; return Promise.resolve(); } }, configurable: true }); [...document.querySelectorAll('.heat-tools button')].find((b) => b.textContent === 'คัดลอก').click(); return t; });
    assert.ok([want, ...others].every((s) => copied.includes(s)), 'คัดลอก');
    assert.ok(!copied.includes(person), 'ปฏิทินยอดลงทะเบียนไม่อ้าง Person');
    await ex.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
    assert.deepEqual(await ex.locator('.tp-print div').allTextContents(), [want, ...src]);
    console.log('ok ทุกการส่งออกมีเวลาอัปเดตล่าสุด');
  }
  {
    const g = (await open(false, 390)).page;
    const hashes = await g.evaluate(() => TABS.flatMap((t) => t.pages.map((p) => t.id + '/' + p.id)));
    let total = 0;
    for (const hash of hashes) {
      await g.evaluate((h) => { location.hash = h; render(); }, hash);
      const charts = await g.locator('#content canvas').count();
      await g.waitForFunction((n) => document.querySelectorAll('#content .tp-chart-png').length === n, charts);
      for (let i = 0; i < charts; i++) {
        const [download] = await Promise.all([g.waitForEvent('download'), g.locator('#content .tp-chart-png').nth(i).click()]);
        const png = fs.readFileSync(await download.path());
        assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [3840, 2160], hash);
        if (process.env.SHOTS) fs.writeFileSync(path.join(process.env.SHOTS, 'chart-' + hash.replace(/\W+/g, '-') + '-' + i + '.png'), png);
        await g.waitForFunction(() => !document.querySelector('.tp-sheet') && !document.querySelector('.tp-chart-png:disabled'));
        total++;
      }
      assert.equal(await g.locator('#content canvas').count(), charts, 'กราฟบนหน้าเว็บต้องไม่เปลี่ยน');
    }
    assert.ok(total > 0);
    console.log('ok กราฟทุกตัวส่งออกเป็น PNG 16:9 ได้', total, 'กราฟ');
  }
  console.log('ok ปุ่ม PNG ครบทุกตาราง ได้รูป 16:9 และตารางยาวแบ่งหลายรูป');
  await page.evaluate(() => { location.hash = 'perf/calendar'; render(); });
  assert.equal(await page.locator('table.heat tfoot td.sumcol').innerText(), active.toLocaleString('th-TH'));
  assert.equal(await page.locator('table.heat tbody tr').count(), 12);
  console.log('ok ปฏิทินยอดรวมตรงกับ JSON');
  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'CSV', exact: true }).click()]);
  assert.ok(csv.suggestedFilename().endsWith('.csv'));
  await page.evaluate(() => { location.hash = 'overview/summary'; render(); });
  const msAll = ds.units.filter((u) => u.district === 'แม่สะเรียง');
  const sumOf = (f) => ms.reduce((s, u) => s + f(u), 0).toLocaleString('en-US');
  assert.equal(await page.locator('#content > div').first().getAttribute('class'), 'ig-grid');
  assert.equal(await page.locator('.ig-cum .ig-num b').innerText(), active.toLocaleString('en-US'));
  assert.equal(await page.locator('.ig-day .ig-num b').innerText(), sumOf((u) => u.d.at(-1) - u.dc.at(-1)));
  assert.deepEqual(await page.locator('.ig-pair b').allInnerTexts(), [sumOf((u) => u.male - u.male_c), sumOf((u) => u.female - u.female_c)]);
  assert.deepEqual(await page.locator('.ig-age p b').allInnerTexts(), [0, 1, 2, 3, 4, 5, 6].map((i) => sumOf((u) => u.age[i] - u.age_c[i])));
  assert.equal(await page.locator('.ig-table tbody tr').count(), msAll.length);
  assert.deepEqual((await page.locator('.ig-table tfoot td').allInnerTexts()).slice(-2), ['12,853', (Math.round(active / 12853 * 10000) / 100).toLocaleString('th-TH') + '%']);
  assert.equal(await page.locator('.condbox li').count(), 4);
  assert.match(await page.locator('.condbox').innerText(), /11\.30 น\.[\s\S]*2FA[\s\S]*Doctor Assist[\s\S]*Nation = 099[\s\S]*พฤศจิกายน 2569/);
  if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, 'header.png') });
  assert.deepEqual((await page.locator('#igShot .ig-lead').innerText()).split('\n'), ['ยอดลงทะเบียนจริง (หักยกเลิกแล้ว)', 'แหล่งข้อมูลผลงาน: Doctor Assist กระทรวงสาธารณสุข']);
  assert.equal(await page.locator('#igShot .ig-foot').isVisible(), false);
  assert.match(await page.locator('#igShot .ig-date').innerText(), /^อัปเดตล่าสุด ณ วัน/);
  assert.equal(await page.locator('#source').innerText(), 'ยอดลงทะเบียนจริง (หักยกเลิกแล้ว) · แหล่งข้อมูลผลงาน: Doctor Assist กระทรวงสาธารณสุข');
  assert.deepEqual((await page.locator('#footer').innerText()).trim().split(/\n+/), ['แหล่งข้อมูล เป้าหมาย Person: HDC · Type 1, 3 · Nation = 099 · ตัดข้อมูลคนตายออก · ข้อมูล ณ พฤศจิกายน 2569', 'พัฒนาโดย กลุ่มงานประกันสุขภาพยุทธศาสตร์ โรงพยาบาลแม่สะเรียง']);
  for (const [sel, ext] of [['.ig-png', '.png'], ['.ig-xlsx', '.xlsx']]) {
    const [file] = await Promise.all([page.waitForEvent('download'), page.click(sel)]);
    assert.ok(file.suggestedFilename().endsWith(ext), file.suggestedFilename());
    if (process.env.SHOTS && ext === '.png') await file.saveAs(path.join(process.env.SHOTS, 'infographic.png'));
  }
  console.log('ok อินโฟกราฟิกอยู่บนสุด ยอดตรงกับ JSON บันทึกรูปและ Excel ได้');
  for (const title of ['ผลงานสะสมรายหน่วยบริการ', 'ความครอบคลุมรายหน่วยบริการ']) {
    const bars = await page.locator('#content .card', { has: page.locator('h3', { hasText: title }) }).locator('canvas').evaluate((c) => Chart.getChart(c).data.datasets[0].data);
    assert.deepEqual(bars.map((v) => v ?? -1), bars.map((v) => v ?? -1).sort((a, b) => b - a), title + ' เรียงจากมากไปน้อย');
  }
  // ทุกกราฟเปรียบเทียบหน่วย/อำเภอ เรียงจากมากไปน้อย
  let sortedCharts = 0;
  for (const hash of await page.evaluate(() => TABS.flatMap((t) => t.pages.map((p) => t.id + '/' + p.id)))) {
    await page.evaluate((h) => { location.hash = h; render(); }, hash);
    const charts = await page.evaluate(() => [...document.querySelectorAll('#content canvas')].map((c) => { const x = Chart.getChart(c); return { labels: x.data.labels, sets: x.data.datasets.map((d) => ({ label: d.label, data: d.data })) }; }));
    for (const c of charts) {
      if (!c.labels.every((l) => /^(รพ|แม่|เมือง|ขุน|ปาง|สบ|ปาย)/.test(l))) continue;
      const sets = c.labels.length && c.sets.some((d) => String(d.label).startsWith('เป้าหมาย')) ? [c.sets[1]] : c.sets;
      const score = c.labels.map((_, i) => { const v = sets.map((d) => d.data[i]).filter((n) => typeof n === 'number'); return v.length ? v.reduce((a, b) => a + b, 0) : -Infinity; });
      assert.deepEqual(score, [...score].sort((a, b) => (a === b ? 0 : b - a)), hash + ' เรียงจากมากไปน้อย ' + c.labels.join(','));
      sortedCharts++;
    }
  }
  assert.ok(sortedCharts > 10, String(sortedCharts));
  console.log('ok กราฟเปรียบเทียบเรียงจากมากไปน้อย', sortedCharts, 'กราฟ');
  await page.evaluate(() => { location.hash = 'overview/summary'; render(); });
  // หัวรูปกราฟไม่มี "ฐานประชากร" ซ้ำกับบรรทัดอ้างอิงท้ายรูป
  const sheetText = await page.evaluate(async () => {
    let seen = ''; const real = window.html2canvas;
    window.html2canvas = (el, o) => { seen = el.innerText; return real(el, o); };
    await TablePNG.saveChart(document.querySelector('#content .card canvas'), 'x');
    window.html2canvas = real; return seen;
  });
  assert.doesNotMatch(sheetText, /ฐานประชากร|สถานะ: ลงทะเบียนจริง|ลงทะเบียนจริง \(คน\)|ข้อมูลวันที่/);
  assert.equal(sheetText.split('ลงทะเบียนจริง').length, 2, 'คำว่าลงทะเบียนจริงในรูปมีครั้งเดียว');
  assert.doesNotMatch(sheetText, /Person: HDC|เป้าหมาย/, 'กราฟที่มีแต่ยอด ไม่อ้าง Person: HDC');
  const covSheet = await page.evaluate(async () => {
    let seen = ''; const real = window.html2canvas;
    window.html2canvas = (el, o) => { seen = el.innerText; return real(el, o); };
    const card = [...document.querySelectorAll('#content .card')].find((c) => c.querySelector('h3')?.textContent.includes('ความครอบคลุมรายหน่วย'));
    await TablePNG.saveChart(card.querySelector('canvas'), 'x');
    window.html2canvas = real; return seen;
  });
  assert.equal(covSheet.split('แหล่งข้อมูล เป้าหมาย Person: HDC').length, 2);
  await page.evaluate(() => { location.hash = 'perf/calendar'; render(); });
  await page.waitForFunction(() => !document.querySelector('#footer').innerText.includes('Person'));
  assert.doesNotMatch(await page.locator('.condbox').innerText(), /Person/);
  assert.doesNotMatch(await page.evaluate(() => JSON.stringify(TablePNG.withStamp([['หน่วยบริการ', 'รวมจริง']], 'calendar-x'))), /Person/);
  assert.match(await page.evaluate(() => JSON.stringify(TablePNG.withStamp([['หน่วยบริการ']], 'coverage-week-calendar'))), /Person/);
  await page.evaluate(() => { location.hash = 'overview/age'; render(); });
  const ageSum = (i) => ms.reduce((s, u) => s + u.age[i] - u.age_c[i], 0).toLocaleString('en-US');
  const foot = await page.locator('.ag-table tfoot tr:first-child td').allInnerTexts();
  assert.deepEqual(foot.slice(0, 9), [0, 1, 2, 3, 4, 5, 6].map(ageSum).concat([active.toLocaleString('en-US'), '12,853']));
  assert.equal(await page.locator('.ag-kpi.k1 b').innerText(), active.toLocaleString('en-US'));
  assert.equal(await page.locator('.ag-table tbody tr').count(), msAll.length);
  assert.match(await page.locator('.ag-table tbody tr').last().innerText(), /N\/A/);
  const covs = (await page.locator('.ag-table tbody tr td:last-child').allInnerTexts()).map((t) => t === 'N/A' ? -1 : parseFloat(t));
  assert.deepEqual(covs, [...covs].sort((a, b) => b - a), 'ตารางเรียงตามความครอบคลุมจากมากไปน้อย');
  assert.equal(await page.locator('.ag-points li').count(), 4);
  assert.equal(await page.locator('#content .tp-png').count(), 0);
  for (const [sel, ext] of [['.ag-png', '.png'], ['.ag-xlsx', '.xlsx']]) {
    const [file] = await Promise.all([page.waitForEvent('download'), page.click(sel)]);
    assert.ok(file.suggestedFilename().endsWith(ext), file.suggestedFilename());
    if (ext === '.png') {
      const png = fs.readFileSync(await file.path());
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [3840, 2160]);
      if (process.env.SHOTS) fs.writeFileSync(path.join(process.env.SHOTS, 'age-export.png'), png);
    }
  }
  if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, 'age-page.png'), fullPage: true });
  console.log('ok ภาพรวมกลุ่มอายุ ยอดตรงกับ JSON บันทึกรูป 16:9 และ Excel ได้');
  await page.evaluate(() => { location.hash = 'overview/agetype'; render(); });
  const byType = (type) => ms.filter((u) => u.type === type).reduce((s, u) => s + u.total - u.cancelled, 0).toLocaleString('en-US');
  assert.deepEqual(await page.locator('.ag-kpi b').allInnerTexts(), [byType('รพ.สต.'), byType('โรงพยาบาล'), active.toLocaleString('en-US')]);
  const typeFoot = await page.locator('.ag-types tfoot td').allInnerTexts();
  assert.deepEqual([typeFoot[0], typeFoot[3], typeFoot[6], typeFoot[7]], [byType('รพ.สต.'), byType('โรงพยาบาล'), active.toLocaleString('en-US'), '12,853']);
  assert.equal(await page.locator('.ag-types tbody tr').count(), 7);
  assert.equal(await page.locator('.ag-points li').count(), 4);
  for (const [sel, ext] of [['.ag-png', '.png'], ['.ag-xlsx', '.xlsx']]) {
    const [file] = await Promise.all([page.waitForEvent('download'), page.click(sel)]);
    assert.ok(file.suggestedFilename().endsWith(ext), file.suggestedFilename());
    if (ext === '.png') {
      const png = fs.readFileSync(await file.path());
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [3840, 2160]);
      if (process.env.SHOTS) fs.writeFileSync(path.join(process.env.SHOTS, 'agetype-export.png'), png);
    }
  }
  console.log('ok ภาพรวมกลุ่มอายุแยกประเภทหน่วยบริการ ยอดตรงกับ JSON ส่งออกได้');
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
  assert.equal(await page.locator('#cats .home').count(), 0);
  assert.equal((await page.locator('.toolbar > :first-child').innerText()).trim(), 'หน้าหลัก');
  await page.locator('.toolbar .home').click();
  await page.waitForFunction(() => document.querySelector('.ig-cum') && !location.hash);
  assert.equal(await page.locator('.ig-cum .ig-num b').innerText(), active.toLocaleString('en-US'));
  console.log('ok เมนูหน้าหลักกลับหน้าแรกและคืนช่วงวันที่');
  await page.evaluate(() => { location.hash = 'overview/summary'; render(); });
  console.log('ok เมนู Dashboard ข้อมูลประชากร');
  // ช่วงเกินหนึ่งเดือน: ข้อมูลสมมุติสำหรับทดสอบเท่านั้น (ต่อวันที่ออกไป 16 วัน หน่วยละ 1 คนต่อวัน)
  const long = JSON.parse(fixture);
  for (let i = 0; i < 16; i++) long.dates.push(new Date(Date.parse(long.dates.at(-1)) + 86400000).toISOString().slice(0, 10));
  long.units.filter((u) => u.in_source).forEach((u) => { for (let i = 0; i < 16; i++) { u.d.push(1); u.dc.push(0); } u.total += 16; });
  const wk = await open(false, 1440, JSON.stringify(long));
  await wk.page.evaluate(() => { location.hash = 'perf/calendar'; render(); });
  // ข้อมูลข้ามปี: มีตัวกรองแค่ปี พ.ศ. กับเดือน เปิดที่เดือนล่าสุดของข้อมูล
  const sel = wk.page.locator('#content .filterbar select');
  assert.equal(await sel.count(), 2);
  assert.equal(await wk.page.locator('#filterbar').isVisible(), false);
  assert.deepEqual(await sel.nth(0).locator('option').allInnerTexts(), ['2569', '2570']);
  const last = long.dates.at(-1);
  assert.equal(await sel.nth(0).inputValue(), last.slice(0, 4));
  assert.equal(await wk.page.locator('table.heat thead .th-link').count(), long.dates.filter((d) => d.startsWith(last.slice(0, 7))).length);
  await sel.nth(0).selectOption('2026');
  assert.deepEqual(await sel.nth(1).locator('option').allInnerTexts(), ['ธันวาคม']);
  assert.equal(await wk.page.locator('table.heat thead .th-link').count(), long.dates.filter((d) => d.startsWith('2026-12')).length);
  assert.match(await wk.page.locator('#content .card h3').first().innerText(), /รายวัน/);
  await wk.page.locator('table.heat thead .th-link').first().click();
  await wk.page.waitForFunction(() => location.hash === '#monitor/week' && document.querySelector('table.heat'));
  assert.equal(await wk.page.locator('table.heat .th-link').count(), 0); // อยู่หน้ารายสัปดาห์แล้ว
  await wk.page.evaluate(() => { location.hash = 'perf/calendar'; render(); });
  await wk.page.getByRole('button', { name: 'รายเดือน', exact: true }).click();
  await wk.page.waitForFunction(() => location.hash === '#monitor/month');
  assert.deepEqual(wk.errors, []);
  // มุมมองผู้ดูแล: แท็บที่ปิดสำหรับคนทั่วไป ไม่ชวนกดจากหน้าปฏิทิน
  await wk.page.evaluate(() => { TABSTATE.preview = ['monitor/week']; location.hash = 'perf/calendar'; render(); });
  assert.equal(await wk.page.locator('table.heat .th-link').count(), 0);
  assert.equal(await wk.page.locator('.period-links button', { hasText: 'รายสัปดาห์' }).count(), 0);
  await wk.page.evaluate(() => { TABSTATE.preview = []; });
  // คำอธิบายแถบอันดับต้องตรงกับสเกลจริง
  for (const hash of ['coverage/unit', 'coverage/age', 'result/district', 'covtrend/range']) {
    await wk.page.evaluate((h) => { location.hash = h; render(); }, hash);
    await wk.page.waitForSelector('ol.rank');
    const bars = await wk.page.locator('ol.rank').evaluateAll((lists) => lists.map((ol) => ({
      sub: ol.closest('.card').innerText, max: Math.max(100, ...[...ol.querySelectorAll('.pc')].map((e) => parseFloat(e.innerText.replace(/,/g, '')) || 0)) })));
    for (const b of bars) assert.match(b.sub, b.max > 100 ? /แถบเต็มเท่ากับ ค่าสูงสุด/ : /แถบเต็มเท่ากับ 100%/);
  }
  console.log('ok Monitor เลือกปี พ.ศ. และเดือน และลิงก์ไปแท็บรายสัปดาห์/รายเดือนได้');
  const closed = await open(false, 390, fixture, { open: false, message: 'ทดสอบ <b>ปิด</b>' });
  assert.match(await closed.page.locator('#sg').innerText(), /อยู่ระหว่างปรับปรุง[\s\S]*ทดสอบ <b>ปิด<\/b>/);
  assert.equal(await closed.page.locator('.app').isVisible(), false);
  if (process.env.SHOTS) await closed.page.screenshot({ path: path.join(process.env.SHOTS, 'closed.png') });
  const opened = await open(false, 1440, fixture, { open: true, message: '' });
  assert.equal(await opened.page.locator('.app').isVisible(), true);
  assert.deepEqual(closed.errors.concat(opened.errors), []);
  console.log('ok ปิดเว็บแสดงหน้าปิดปรับปรุง เปิดแสดงตามปกติ ไม่มีไฟล์สถานะถือว่าเปิด');
  // ระบบสมาชิก: หน้าเว็บคุยกับ backend/Code.gs ตัวจริง (บริการ Google จำลอง)
  const gas = require('./gas-env.js')({ 'public-summary.json': String(fixture), 'target.json': fs.readFileSync(path.join(root, 'data/target.json'), 'utf8') });
  const AUTH = 'https://auth.test/exec';
  const member = async (width, url = base + '?login=test') => {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route(/^https:|config\.js/, (route) => {
      const u = route.request().url();
      if (u.includes('config.js')) return route.fulfill({ body: fs.readFileSync(path.join(root, 'config.js'), 'utf8') + `\nDASHBOARD_CONFIG.authUrl='${AUTH}';`, contentType: 'text/javascript' });
      if (u === AUTH || u.includes('script.google.com/macros')) return route.fulfill({ json: gas.call(route.request().postDataJSON()) });
      const lib = Object.keys(LIBS).find((k) => u.includes(k));
      return lib ? route.fulfill({ path: path.join(nm, LIBS[lib]), contentType: 'text/javascript' }) : route.abort();
    });
    await page.goto(url);
    return { page, errors };
  };
  const fill = async (page, values) => { for (const [k, v] of Object.entries(values)) await page.fill(`#au input[name=${k}]`, v); await page.click('#au .au-go'); };
  const said = (page, re) => page.waitForFunction((s) => new RegExp(s).test(document.querySelector('#au .au-msg')?.textContent || ''), re);
  const shot = async (page, name) => { if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, name + '.png') }); };
  const m = await member(1440);
  await m.page.waitForSelector('#au input[name=email]');
  assert.equal(await m.page.locator('#content .card').count(), 0);
  await shot(m.page, 'login');
  await m.page.click('#au [data-go=register]');
  await shot(m.page, 'register');
  const who = { first: 'ทดสอบ', last: 'ระบบ', position: 'พยาบาล', org: 'รพ.สต.ทดสอบ', email: 'u@test.local', password: 'Ab123456' };
  await fill(m.page, { ...who, again: 'Ab123457' });
  await said(m.page, 'ไม่ตรงกัน');
  await fill(m.page, { ...who, again: who.password });
  await said(m.page, 'อนุมัติ');
  await fill(m.page, { email: who.email, password: who.password });
  await said(m.page, 'ยังไม่ได้รับอนุมัติ');
  gas.ctx.apiUserAction(who.email, 'approve');
  await fill(m.page, { email: who.email, password: who.password });
  await m.page.waitForSelector('.ig-cum');
  assert.equal(await m.page.locator('#au').count(), 0);
  assert.equal(await m.page.locator('.ig-cum .ig-num b').innerText(), active.toLocaleString('en-US'));
  console.log('ok ลงทะเบียน รออนุมัติ แล้วเข้าได้ ยอดตรง');
  await m.page.click('#au-change');
  await fill(m.page, { oldPassword: who.password, password: 'Np123456', again: 'Np123456' });
  await said(m.page, 'เปลี่ยนรหัสผ่านแล้ว');
  await m.page.click('#au [data-go=close]');
  await m.page.click('#au-out');
  await m.page.waitForSelector('#au input[name=email]');
  await m.page.click('#au [data-go=forgot]');
  await fill(m.page, { email: who.email });
  await said(m.page, '30 นาที');
  const temp = gas.state.mails.map((x) => (x.body.match(/รหัสผ่านชั่วคราว: (\w+)/) || [])[1]).filter(Boolean).pop();
  await fill(m.page, { email: who.email, password: temp });
  await m.page.waitForSelector('#au input[name=again]');
  await shot(m.page, 'newpassword');
  await fill(m.page, { password: 'Tm123456', again: 'Tm123456' });
  await m.page.waitForSelector('.ig-cum');
  console.log('ok ลืมรหัส: รับรหัสชั่วคราวทางอีเมล แล้วถูกบังคับตั้งรหัสใหม่ก่อนเข้า');
  gas.call({ action: 'forgot', email: who.email }); // หน้ารุ่นเก่ายังได้ลิงก์
  const reset = gas.state.mails.map((x) => (x.body.match(/#reset=(\w+)/) || [])[1]).filter(Boolean).pop();
  const r = await member(390, base + '#reset=' + reset);
  await r.page.waitForSelector('#au input[name=again]');
  assert.ok(!r.page.url().includes('reset='));
  await shot(r.page, 'reset-mobile');
  await fill(r.page, { password: 'Th123456', again: 'Th123456' });
  await said(r.page, 'ตั้งรหัสผ่านใหม่แล้ว');
  await fill(r.page, { email: who.email, password: 'Th123456' });
  await r.page.waitForSelector('.ig-cum');
  console.log('ok เปลี่ยนรหัส ออกจากระบบ และรีเซ็ตผ่านลิงก์อีเมล');
  const adm = await member(1440, base + '?login=test#admin=' + gas.ctx.apiEnter().split('#admin=')[1]);
  await adm.page.waitForSelector('.ig-cum');
  assert.equal(await adm.page.locator('#au-change').count(), 0);
  assert.deepEqual(m.errors.concat(r.errors, adm.errors), []);
  console.log('ok ผู้ดูแลเข้าจากหน้าผู้ดูแลได้โดยไม่ใช้รหัสผ่าน');
  // ปิดปรับปรุง: ผู้ดูแลเห็นเว็บ สมาชิกและคนทั่วไปไม่เห็น
  const shut = async (hash, session) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
    if (session) await ctx.addInitScript((t) => localStorage.setItem('ms-v2-session', t), session);
    const page = await ctx.newPage();
    await page.route(/^https:/, (route) => {
      const u = route.request().url();
      if (u.includes('site-status-maesariang-v2.json')) return route.fulfill({ json: { open: false, message: '' } });
      if (u.includes('script.google.com/macros')) return route.fulfill({ json: gas.call(route.request().postDataJSON()) });
      if (u.includes('public-summary.json')) return route.fulfill({ body: fixture, contentType: 'application/json' });
      const lib = Object.keys(LIBS).find((k) => u.includes(k));
      return lib ? route.fulfill({ path: path.join(nm, LIBS[lib]), contentType: 'text/javascript' }) : route.abort();
    });
    await page.goto(base + hash);
    await page.waitForSelector('#sg, #sg-badge');
    return page;
  };
  const code = gas.ctx.apiEnter('v2').split('#admin=')[1];
  const boss = await shut('#admin=' + code);
  await boss.waitForSelector('.ig-cum');
  assert.equal(await boss.locator('.app').isVisible(), true);
  assert.ok(!boss.url().includes('admin='));
  await shot(boss, 'closed-admin');
  const staff = gas.call({ action: 'login', email: 'u@test.local', password: 'Th123456' }).session;
  assert.ok(staff);
  for (const s of [staff, null]) {
    const p = await shut('', s);
    assert.equal(await p.locator('#sg').count(), 1);
    assert.equal(await p.locator('.app').isVisible(), false);
  }
  console.log('ok ปิดปรับปรุง: เฉพาะผู้ดูแลที่ล็อกอินเห็นเว็บ');
  // ผลตรวจผู้ดูแลตอบช้ากว่าตัวจับเวลา: ต้องไม่เผยหน้าเว็บก่อนรู้ผล
  const slow = await browser.newContext();
  await slow.addInitScript(() => localStorage.setItem('ms-v2-session', 'x'));
  const sp = await slow.newPage();
  await sp.route(/^https:/, async (route) => {
    const u = route.request().url();
    if (u.includes('site-status-maesariang-v2.json')) return route.fulfill({ json: { open: false, message: '' } });
    if (u.includes('script.google.com/macros')) { await new Promise((ok) => setTimeout(ok, 8000)); return route.fulfill({ json: { ok: false } }); }
    return route.abort();
  });
  await sp.goto(base, { waitUntil: 'domcontentloaded' });
  await sp.waitForTimeout(6500);
  assert.equal(await sp.locator('body').isVisible(), false);
  await sp.waitForSelector('#sg');
  console.log('ok ระหว่างรอตรวจผู้ดูแล ไม่เผยหน้าเว็บที่ปิดอยู่');
  // หลังบ้านตั้งบังคับล็อกอิน: เห็นการ์ดล็อกอิน; ไม่ตั้ง: เข้าสาธารณะ
  const byStatus = async (flag) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.route(/^https:/, (route) => {
      const u = route.request().url();
      if (u.includes('site-status-maesariang-v2.json')) return route.fulfill({ json: flag === null ? { open: true } : { open: true, login_required: flag } });
      if (u.includes('script.google.com/macros')) return route.fulfill({ json: gas.call(route.request().postDataJSON()) });
      if (u.includes('public-summary.json')) return route.fulfill({ body: fixture, contentType: 'application/json' });
      const lib = Object.keys(LIBS).find((k) => u.includes(k));
      return lib ? route.fulfill({ path: path.join(nm, LIBS[lib]), contentType: 'text/javascript' }) : route.abort();
    });
    await page.goto(base);
    await page.waitForSelector(flag ? '#au input[name=email]' : '.ig-cum');
    assert.equal(await page.locator('#au').count(), flag ? 1 : 0);
    return page;
  };
  await byStatus(false); await byStatus(null);
  // เครื่องจำว่า "ปิด" ไว้ แต่ตอนนี้เปิดและบังคับล็อกอิน: ต้องขึ้นหน้าล็อกอินตั้งแต่รอบแรก
  const stale = await (await browser.newContext()).newPage();
  await stale.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1');
    localStorage.setItem('hc-site-gate:https://health-checkup-mhs70.datamindsets.net/data/site-status-maesariang-v2.json', '{"open":false}'); } });
  let loads = 0;
  await stale.route(/^https:/, async (route) => {
    const u = route.request().url();
    if (u.includes('site-status-maesariang-v2.json')) { await new Promise((ok) => setTimeout(ok, 800)); return route.fulfill({ json: { open: true, login_required: true } }); }
    if (u.includes('public-summary.json')) { loads++; return route.fulfill({ body: fixture, contentType: 'application/json' }); }
    const lib = Object.keys(LIBS).find((k) => u.includes(k));
    return lib ? route.fulfill({ path: path.join(nm, LIBS[lib]), contentType: 'text/javascript' }) : route.abort();
  });
  await stale.goto(base);
  await stale.waitForSelector('#au input[name=email]');
  assert.equal(loads, 0);
  const forced = await byStatus(true);
  assert.equal(await forced.locator('.ig-cum').count(), 0);
  await fill(forced, { email: 'u@test.local', password: 'Th123456' });
  await forced.waitForSelector('.ig-cum');
  console.log('ok บังคับล็อกอินตามค่าจากหลังบ้าน');
  // ไฟล์กลางแบบกั้นเอง (data-auto) สำหรับเว็บอื่น: ใช้หน้าทดสอบเปล่า
  const auto = await (await browser.newContext()).newPage();
  await auto.route(/^https:|other\.html/, (route) => {
    const u = route.request().url();
    if (u.includes('other.html')) return route.fulfill({ contentType: 'text/html', body: '<meta charset="utf-8"><body><div class="toolbar"></div><p>เนื้อหา</p><script>window.MSStatus=Promise.resolve({login_required:true})</script><script src="assets/js/auth.js" data-auto data-site="v1" data-auth="https://script.google.com/macros/x" data-title="ระบบทดสอบ"></script>' });
    return route.fulfill({ json: gas.call(route.request().postDataJSON()) });
  });
  await auto.goto(base + 'other.html');
  await auto.waitForSelector('#au input[name=email]');
  assert.match(await auto.locator('#au').innerText(), /ระบบทดสอบ/);
  await fill(auto, { email: 'u@test.local', password: 'Th123456' });
  await auto.waitForSelector('#au', { state: 'detached' });
  await auto.waitForSelector('#au-out');
  assert.equal(await auto.locator('.toolbar button').count(), 2);
  console.log('ok ไฟล์กลางกั้นหน้าเว็บอื่นได้โดยไม่แก้โค้ดเว็บ');
  // ยืนยันตัวตน 2 ชั้นแบบบังคับ: สแกน QR ครั้งแรก ใช้รหัสเข้า ผู้ดูแลรีเซ็ตแล้วตั้งใหม่
  const totpKey = (s) => { let bits = 0, v = 0; const out = []; for (const c of s.replace(/\s/g, '')) { v = ((v << 5) | 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c)) & 0xffff; bits += 5; if (bits >= 8) { out.push((v >>> (bits - 8)) & 255); bits -= 8; } } return out; };
  const codeNow = (secret, step = 0) => gas.ctx.totpAt_(totpKey(secret), Math.floor(Date.now() / 30000) + step);
  gas.state.cache = {};
  gas.ctx.apiTotpPolicy(true);
  const two = await member(390);
  const creds = { email: 'u@test.local', password: 'Th123456' };
  const links = await two.page.locator('#au .au-apps a').evaluateAll((a) => a.map((x) => x.href));
  assert.deepEqual(links, ['https://play.google.com/store/apps/details?id=com.google.android.apps.authenticator2', 'https://apps.apple.com/app/google-authenticator/id388497605']);
  await shot(two.page, 'login-apps');
  await fill(two.page, creds);
  await two.page.waitForSelector('#au .au-qr img');
  assert.equal(await two.page.locator('#au .au-apps a').count(), 2);
  await shot(two.page, 'totp-setup');
  let secret = await two.page.locator('#au .au-secret').innerText();
  await fill(two.page, { code: codeNow(secret, -1) });
  await two.page.waitForSelector('.ig-cum');
  assert.equal(await two.page.locator('#au-2fa').count(), 0);
  await two.page.click('#au-out');
  await two.page.waitForSelector('#au input[name=email]');
  await fill(two.page, creds);
  await two.page.waitForSelector('#au input[name=code]');
  await shot(two.page, 'totp-code');
  await fill(two.page, { code: codeNow(secret) });
  await two.page.waitForSelector('.ig-cum');
  await two.page.click('#au-out');
  gas.ctx.apiUserAction(creds.email, 'reset2fa');
  await two.page.waitForSelector('#au input[name=email]');
  await fill(two.page, creds);
  await two.page.waitForSelector('#au .au-qr img');
  secret = await two.page.locator('#au .au-secret').innerText();
  await fill(two.page, { code: codeNow(secret) });
  await two.page.waitForSelector('.ig-cum');
  assert.deepEqual(two.errors, []);
  gas.ctx.apiTotpPolicy(false);
  console.log('ok ยืนยันตัวตน 2 ชั้น: ลิงก์ดาวน์โหลด สแกน QR ใช้รหัสเข้า และรีเซ็ต');
  {
    const t = await open(false, 1440, fixture, { open: true, hidden_tabs: ['trend', 'result/age', 'monitor/week', 'population'] });
    await t.page.waitForSelector('#cats a[href="#overview/summary"]');
    assert.equal(await t.page.locator('#cats a[href^="#trend/"]').count(), 0);
    assert.equal(await t.page.locator('#cats a.ext').count(), 0);
    await t.page.evaluate(() => { location.hash = 'result/age'; });
    await t.page.waitForSelector('#subs a.active[href="#result/district"]');
    assert.equal(await t.page.locator('#subs a[href="#result/age"]').count(), 0);
    await t.page.evaluate(() => { location.hash = 'trend/week'; });
    await t.page.waitForSelector('.ig-cum');
    await t.page.evaluate(() => { location.hash = 'perf/calendar'; });
    await t.page.waitForSelector('.period-links button');
    assert.equal(await t.page.locator('.period-links button', { hasText: 'รายสัปดาห์' }).count(), 0);
    // ปิดแท็บรายสัปดาห์: หัวคอลัมน์ปฏิทินกดไม่ได้ และไม่มีคำแนะนำให้กด
    assert.ok(await t.page.locator('table.heat thead th').count() > 2);
    assert.equal(await t.page.locator('table.heat .th-link').count(), 0);
    assert.doesNotMatch(await t.page.locator('#content').innerText(), /กดหัวคอลัมน์/);
    assert.deepEqual(t.errors, []);
    const all = await open(false, 390, fixture, { open: true, hidden_tabs: ['overview', 'perf', 'result', 'monitor', 'coverage', 'trend', 'covtrend'] });
    await all.page.waitForSelector('#content .state-box');
    assert.match(await all.page.locator('#content').innerText(), /ยังไม่มีแท็บที่เปิดให้ดู/);
    assert.equal(await all.page.locator('#cats a[href="#none/none"]').count(), 0);
    assert.equal(await all.page.locator('.toolbar .home').count(), 1);
    assert.deepEqual(all.errors, []);
    console.log('ok ปิดทีละแท็บ: ซ่อนเมนู กันลิงก์ตรง และปิดครบทุกแท็บ');
  }
  {
    const t = await open(false, 1440, fixture, { open: true, login_tabs: ['result', 'overview/age'] });
    await t.page.waitForSelector('.ig-cum'); // หน้าสาธารณะดูได้โดยไม่ต้องล็อกอิน
    await t.page.evaluate(() => { location.hash = 'overview/age'; });
    await t.page.waitForSelector('#tab-login');
    assert.equal(await t.page.locator('.ag-kpis').count(), 0);
    await t.page.evaluate(() => { location.hash = 'result/district'; });
    await t.page.waitForSelector('#cats a[href^="#result/"] .tab-off');
    assert.equal(await t.page.locator('#content canvas').count(), 0);
    await t.page.click('#tab-login');
    await t.page.waitForSelector('#au input[name="email"]');
    await t.page.click('#au button[data-go="close"]');
    assert.equal(await t.page.locator('#au').count(), 0);
    // สมาชิกที่เซิร์ฟเวอร์ยืนยันแล้ว เห็นเนื้อหาแท็บนั้น
    await t.page.route('https://script.google.com/**', (route) => route.fulfill({ body: JSON.stringify({ ok: true, admin: false, name: 'ทดสอบ <b>สมาชิก</b>' }), contentType: 'application/json' }));
    await t.page.evaluate(() => localStorage.setItem('ms-v2-session', 'member'));
    await t.page.reload();
    await t.page.waitForSelector('#au-out');
    assert.equal((await t.page.locator('#au-user').innerText()).trim(), 'ทดสอบ <b>สมาชิก</b>');
    await t.page.evaluate(() => { location.hash = 'overview/age'; });
    await t.page.waitForSelector('.ag-kpis');
    assert.equal(await t.page.locator('#tab-login, .tab-off').count(), 0);
    assert.deepEqual(t.errors, []);
    console.log('ok แท็บที่ต้อง log in: กั้นเฉพาะแท็บ เปิดและปิดหน้าล็อกอินได้');
  }
  {
    const live = { ...JSON.parse(fixture), published_at: '2026-12-24T01:00:00Z', fetched_at: '2026-12-24T00:50:00Z' };
    const box = { toString: () => JSON.stringify(live) };
    const u = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await u.route(/^https:/, (route) => {
      const url = route.request().url();
      if (url.includes('public-summary.json')) return route.fulfill({ body: String(box), contentType: 'application/json' });
      const lib = Object.keys(LIBS).find((k) => url.includes(k));
      return lib ? route.fulfill({ path: path.join(nm, LIBS[lib]), contentType: 'text/javascript' }) : route.fulfill({ status: 404, body: '' });
    });
    await u.goto(base + '#result/district');
    await u.waitForSelector('#subs a.active[href="#result/district"]');
    const before = await u.locator('#meta b').first().innerText();
    live.published_at = '2026-12-25T02:15:00Z';
    live.fetched_at = '2026-12-25T02:07:00Z'; // หน้าเว็บแสดงเวลาที่ดึง ไม่ใช่เวลาเผยแพร่
    await u.evaluate(() => refreshIfNew());
    const after = await u.locator('#meta b').first().innerText();
    assert.notEqual(after, before);
    assert.match(after, /25 ธ\.ค\. 2569 09:07/);
    assert.equal(await u.evaluate(() => location.hash), '#result/district');
    assert.match(await u.evaluate(() => exportStamp()), /25 ธันวาคม 2569 เวลา 09:07/);
    live.published_at = '2026-12-20T00:00:00Z'; // ชุดเก่ากว่าต้องไม่ทับของใหม่
    await u.evaluate(() => refreshIfNew());
    assert.equal(await u.locator('#meta b').first().innerText(), after);
    await u.close();
    console.log('ok ฐานข้อมูลกลางเปลี่ยน หน้าที่เปิดค้างอัปเดตเวลาเอง');
  }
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
