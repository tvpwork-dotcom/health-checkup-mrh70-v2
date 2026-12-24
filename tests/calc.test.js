const test = require('node:test'), assert = require('node:assert');
const core = require('../shared/core.js'), calc = require('../shared/calc.js');
const ds = require('./fixtures/public-summary.json'), tg = require('../docs/data/target.json');
const ms = ds.units.filter((u) => u.district === 'แม่สะเรียง');
const msT = Object.values(tg.units).filter((u) => u.district === 'แม่สะเรียง');
const F = { type: '13', gender: '', age: -1 };

test('เป้าหมาย: หน่วยตรงกับข้อมูล และผลรวมแยกมิติเท่ายอดรวม', () => {
  ds.units.forEach((u) => assert.ok(tg.units[u.code], u.code));
  const all = calc.target(msT, F);
  assert.equal(calc.target(msT, { ...F, type: '1' }) + calc.target(msT, { ...F, type: '3' }), all);
  assert.equal(['male', 'female', 'unknown'].reduce((s, g) => s + calc.target(msT, { ...F, gender: g }), 0), all);
  const over120 = msT.reduce((s, u) => s + ['t1', 't3'].reduce((a, t) => a + u[t].m[7] + u[t].f[7] + u[t].u[7], 0), 0);
  assert.equal(core.AGES.reduce((s, _, i) => s + calc.target(msT, { ...F, age: i }), over120), all);
  assert.equal(calc.target([], F), null);
});
test('ผลรวมรายช่วงเวลาตรงกับยอดรวมในไฟล์ JSON', () => {
  const e = core.aggregate('x', 'district', 'x', ms), last = ds.dates.length - 1;
  calc.GRAINS.forEach(([g]) => {
    const total = calc.buckets(ds.dates, 0, last, g).reduce((s, b) => s + calc.sumAt(e, b.idx, 'total'), 0);
    assert.equal(total, e.total, g);
  });
  assert.equal(calc.cumAt(e, last, 'active'), e.total - e.cancelled);
});
test('หน่วยที่ไม่มีในต้นทางได้ null ไม่ใช่ 0', () => {
  const u = ms.find((x) => !x.in_source);
  assert.equal(calc.sumAt(u, [0], 'total'), null);
});
test('เป้าหมายดำเนินงาน 30% ของประชากร', () => {
  assert.equal(calc.goal(42843), 12853);
  assert.equal(calc.goal(0), 0);
  assert.equal(calc.goal(null), null);
});
test('บทวิเคราะห์ตามข้อเท็จจริง และไม่นับ N/A เป็นศูนย์', () => {
  const t = calc.analyze(['แม่สะเรียง', 'ปาย', 'สบเมย'], [10, 30, null], { unit: 'คน', base: 'แม่สะเรียง' }).join('\n');
  assert.match(t, /สูงสุด: ปาย 30 คน ต่ำสุด: แม่สะเรียง 10 คน/);
  assert.match(t, /รวม 40 คน เฉลี่ย 20 คน/);
  assert.match(t, /อันดับ 2 จาก 2 ต่ำกว่าค่าเฉลี่ย 10 คน/);
  assert.match(t, /N\/A\) 1 รายการ/);
  assert.deepEqual(calc.analyze(['a'], [null], {}), ['ไม่มีข้อมูล (N/A) ทั้ง 1 รายการ']);
});
test('ปีงบประมาณ ไตรมาส และการเลือกความละเอียด', () => {
  assert.deepEqual(calc.fiscal('2026-10'), { fy: 2570, q: 1, half: 1 });
  assert.deepEqual(calc.fiscal('2027-09'), { fy: 2570, q: 4, half: 2 });
  assert.deepEqual(calc.periodMonths('2027-02', 'quarter'), ['2027-01', '2027-02', '2027-03']);
  assert.deepEqual(calc.periodMonths('2026-12', 'half'), ['2026-10', '2026-11', '2026-12', '2027-01', '2027-02', '2027-03']);
  assert.equal(calc.autoGrain('2026-12-01', '2026-12-31'), 'day');
  assert.equal(calc.autoGrain('2026-12-01', '2027-01-01'), 'week');
});
