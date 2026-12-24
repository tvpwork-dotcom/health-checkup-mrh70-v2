const test = require('node:test'), assert = require('node:assert');
const env = require('./gas-env.js');
const who = { first: 'สมชาย', last: '=SUM(A1)', position: 'พยาบาล', org: 'รพ.สต.ทดสอบ', email: 'A@Test.local', password: 'Ab123456' };
const login = (e, password = who.password) => e.call({ action: 'login', email: 'a@test.local', password });
function ready() {
  const e = env({ 'public-summary.json': '{"dates":[]}', 'target.json': '{"units":{}}' });
  e.call({ action: 'register', ...who });
  e.ctx.apiUserAction('a@test.local', 'approve');
  return e;
}
const resetToken = (e) => e.state.mails.map((m) => (m.body.match(/#reset=(\w+)/) || [])[1]).filter(Boolean).pop();

test('นโยบายรหัสผ่าน', () => {
  const e = env();
  ['Ab1', 'abcdefg1', 'ABCDEFG1', 'Abcdefgh', 'Abcdef1!', 'Abcdef1 ', 'Abc12345', 'Ab12345'].forEach((password) => assert.equal(e.call({ action: 'register', ...who, password }).ok, false, password));
  assert.equal(e.call({ action: 'register', ...who }).ok, true);
});
test('ลงทะเบียนต้องรออนุมัติ ไม่เก็บรหัสผ่านดิบ กันสูตรในชีต และไม่บอกว่าอีเมลมีบัญชี', () => {
  const e = env();
  const first = e.call({ action: 'register', ...who });
  assert.deepEqual(e.call({ action: 'register', ...who }), first);
  assert.equal(e.sheets.USERS.data.length, 2);
  assert.ok(!JSON.stringify(e.sheets.USERS.data).includes(who.password));
  assert.equal(e.sheets.USERS.data[1][2], "'=SUM(A1)");
  assert.equal(login(e).ok, false);
  assert.equal(login(e).message, e.call({ action: 'login', email: 'none@test.local', password: 'Ab123456' }).message);
});
test('อนุมัติแล้วเข้าได้และได้ข้อมูล ปิดบัญชีแล้วเข้าไม่ได้ทันที', () => {
  const e = ready();
  const s = login(e);
  assert.equal(s.ok, true);
  assert.deepEqual(e.call({ action: 'data', session: s.session }).summary, { dates: [] });
  assert.equal(e.call({ action: 'data', session: 'x' }).auth, false);
  e.ctx.apiUserAction('a@test.local', 'disable');
  assert.equal(e.call({ action: 'data', session: s.session }).auth, false);
  assert.equal(login(e).ok, false);
});
test('คนนอกเรียกคำสั่งผู้ดูแลไม่ได้', () => {
  const e = ready();
  for (const user of ['', 'x@test.local']) {
    e.state.user = user;
    assert.throws(() => e.ctx.apiUsers(), /ไม่มีสิทธิ์/);
    assert.throws(() => e.ctx.apiUserAction('a@test.local', 'delete'), /ไม่มีสิทธิ์/);
    assert.throws(() => e.ctx.setup());
    assert.equal(e.ctx.doGet().file, undefined);
  }
  assert.equal(e.call({ action: 'apiUsers' }).ok, false);
  assert.equal(e.call({ action: 'toString' }).ok, false);
});
test('ผู้ดูแลเข้าด้วย Gmail: รหัสเข้าใช้ครั้งเดียว และคนนอกขอไม่ได้', () => {
  const e = ready();
  const code = e.ctx.apiEnter().split('#admin=')[1];
  const s = e.call({ action: 'enter', code });
  assert.equal(s.ok, true);
  assert.equal(e.call({ action: 'enter', code }).ok, false);
  assert.equal(e.call({ action: 'data', session: s.session }).admin, true);
  assert.equal(e.call({ action: 'change', session: s.session, oldPassword: 'x', password: 'Np123456' }).ok, false);
  e.state.props.ADMIN_EMAILS = 'other@test.local';
  assert.equal(e.call({ action: 'data', session: s.session }).auth, false);
  e.state.user = 'x@test.local';
  assert.throws(() => e.ctx.apiEnter(), /ไม่มีสิทธิ์/);
});
test('ลิงก์ผู้ดูแลแยกตามเว็บ และ whoami ตรวจสิทธิ์ฝั่งเซิร์ฟเวอร์', () => {
  const e = ready();
  assert.match(e.ctx.apiEnter('v1'), /^https:\/\/health-checkup-mrh70\.datamindsets\.net\/#admin=/);
  assert.match(e.ctx.apiEnter('province'), /^https:\/\/health-checkup-mhs70\./);
  assert.throws(() => e.ctx.apiEnter('toString'));
  const member = login(e).session;
  assert.equal(e.call({ action: 'whoami', session: member }).admin, false);
  const admin = e.call({ action: 'enter', code: e.ctx.apiEnter('v2').split('#admin=')[1] }).session;
  assert.equal(e.call({ action: 'whoami', session: admin }).admin, true);
  assert.equal(e.call({ action: 'whoami', session: 'x' }).ok, false);
});
test('ลองผิด 5 ครั้งถูกพัก', () => {
  const e = ready();
  for (let i = 0; i < 5; i++) login(e, 'Wr999999');
  assert.match(login(e).message, /15 นาที/);
});
test('ลืมรหัสผ่าน: ลิงก์ใช้ได้ครั้งเดียว หมดอายุได้ และตัดการเข้าใช้เดิม', () => {
  const e = ready();
  const s = login(e).session;
  const known = e.call({ action: 'forgot', email: 'a@test.local' });
  assert.equal(known.message, e.call({ action: 'forgot', email: 'none@test.local' }).message);
  const token = resetToken(e);
  assert.ok(token && !JSON.stringify(e.sheets.USERS.data).includes(token));
  assert.equal(e.call({ action: 'reset', token, password: 'Np123456' }).ok, true);
  assert.equal(e.call({ action: 'reset', token, password: 'Ot123456' }).ok, false);
  assert.equal(e.call({ action: 'data', session: s }).auth, false);
  assert.equal(login(e, 'Np123456').ok, true);
  e.call({ action: 'forgot', email: 'a@test.local' });
  e.sheets.USERS.data[1][11] = '1';
  assert.equal(e.call({ action: 'reset', token: resetToken(e), password: 'Ot123456' }).ok, false);
});
test('เปลี่ยนรหัสผ่านต้องใช้รหัสเดิม', () => {
  const e = ready();
  const s = login(e).session, other = login(e).session;
  assert.equal(e.call({ action: 'change', session: s, oldPassword: 'Wr999999', password: 'Np123456' }).ok, false);
  assert.equal(e.call({ action: 'change', session: s, oldPassword: who.password, password: 'Np123456' }).ok, true);
  assert.equal(e.call({ action: 'data', session: s }).ok, true);
  assert.equal(e.call({ action: 'data', session: other }).auth, false);
  assert.equal(login(e, 'Np123456').ok, true);
});
