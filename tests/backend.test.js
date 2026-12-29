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
test('ข้อมูลจากชีตส่วนตัวแทนไฟล์สาธารณะ และอ่านไม่ได้ไม่ย้อนไปใช้ไฟล์สาธารณะ', () => {
  const e = ready();
  const s = login(e).session;
  e.ctx.importTarget();
  assert.deepEqual(e.call({ action: 'data', session: s }).target, { units: {} });
  e.state.props.DATA_SHEET_ID = 'private';
  assert.equal(e.call({ action: 'data', session: s }).ok, false);
  e.sheets.PRIVATE_DATA.data.push(['summary', '1', '"2026-12-27"]}'], ['summary', '0', '{"dates":[']);
  assert.deepEqual(e.call({ action: 'data', session: s }).summary, { dates: ['2026-12-27'] });
  e.state.user = 'x@test.local';
  assert.throws(() => e.ctx.importTarget());
});
test('ผู้ดูแลตั้งจำนวนครั้งและเวลารอได้ในช่วงที่กำหนด และปลดล็อกรายคนได้', () => {
  const e = ready();
  assert.deepEqual(e.ctx.apiLockPolicy(), { max: 5, minutes: 15 });
  [[2, 15], [11, 15], [5, 2], [5, 61], [3.5, 15], ['5', 15]].forEach(([m, t]) => assert.throws(() => e.ctx.apiLockPolicy(m, t)));
  e.ctx.apiLockPolicy(3, 30);
  for (let i = 0; i < 3; i++) login(e, 'Wrong123456');
  assert.match(login(e).message, /รอ 30 นาที/);
  assert.equal(e.ctx.apiUsers()[0].blocked, true);
  e.ctx.apiUserAction('a@test.local', 'unlock');
  assert.equal(e.ctx.apiUsers()[0].blocked, false);
  assert.equal(login(e).ok, true);
  e.state.props.LOCK_MAX = '999';
  assert.equal(e.ctx.apiLockPolicy().max, 5);
  e.state.user = 'x@test.local';
  assert.throws(() => e.ctx.apiLockPolicy(10, 5), /ไม่มีสิทธิ์/);
  assert.throws(() => e.ctx.apiUserAction('a@test.local', 'unlock'), /ไม่มีสิทธิ์/);
});
test('จำกัดเว็บที่สมาชิกใช้ได้: ตรวจตอนล็อกอินและทุกคำขอข้อมูล ค่าเริ่มต้นใช้ได้ทุกเว็บ', () => {
  const e = ready();
  const at = (site) => e.call({ action: 'login', email: 'a@test.local', password: who.password, site });
  assert.deepEqual(e.ctx.apiUsers()[0].sites, ['v2', 'v1', 'province', 'statement']);
  const onV2 = at('v2').session, onProvince = at('province').session, noSite = login(e).session;
  assert.equal(e.call({ action: 'data', session: noSite }).ok, true);
  e.ctx.apiUserSites('a@test.local', ['province']);
  assert.equal(e.call({ action: 'data', session: onV2 }).auth, false);
  assert.equal(e.call({ action: 'data', session: noSite }).auth, false);
  assert.equal(e.call({ action: 'whoami', session: onV2 }).ok, false);
  assert.equal(e.call({ action: 'data', session: onProvince }).ok, true);
  assert.match(at('v2').message, /ไม่ได้รับสิทธิ์/);
  assert.match(at('toString').message, /ไม่ได้รับสิทธิ์/);
  assert.equal(at('province').ok, true);
  assert.equal(e.call({ action: 'login', email: 'a@test.local', password: 'Wrong123456', site: 'v2' }).message, e.call({ action: 'login', email: 'none@test.local', password: 'Wrong123456', site: 'v2' }).message);
  e.ctx.apiUserSites(['a@test.local'], ['v2', 'v1', 'province', 'statement']);
  assert.equal(e.call({ action: 'data', session: onV2 }).ok, true);
  assert.throws(() => e.ctx.apiUserSites('a@test.local', []));
  assert.throws(() => e.ctx.apiUserSites('a@test.local', ['x']));
  e.state.user = 'x@test.local';
  assert.throws(() => e.ctx.apiUserSites('a@test.local', ['v2']), /ไม่มีสิทธิ์/);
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
  assert.match(e.call({ action: 'whoami', session: member }).name, /^สมชาย /);
  const admin = e.call({ action: 'enter', code: e.ctx.apiEnter('v2').split('#admin=')[1] }).session;
  assert.equal(e.call({ action: 'whoami', session: admin }).admin, true);
  assert.equal(e.call({ action: 'whoami', session: 'x' }).ok, false);
});
const base32 = (s) => { let bits = 0, v = 0; const out = []; for (const c of s) { v = ((v << 5) | 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c)) & 0xffff; bits += 5; if (bits >= 8) { out.push((v >>> (bits - 8)) & 255); bits -= 8; } } return out; };
const codeAt = (e, secret, step = 0) => e.ctx.totpAt_(base32(secret), Math.floor(Date.now() / 30000) + step);

test('TOTP ตรงกับค่าทดสอบใน RFC 6238', () => {
  const e = env(), key = [...Buffer.from('12345678901234567890')];
  assert.equal(e.ctx.totpAt_(key, 1), '287082');
  assert.equal(e.ctx.totpAt_(key, Math.floor(1111111109 / 30)), '081804');
  assert.deepEqual(base32(e.ctx.base32_(key)), key);
  assert.equal(e.ctx.totpSelfTest(), true);
});
test('2 ชั้นแบบเลือกเอง: เปิด ใช้เข้า ห้ามใช้รหัสซ้ำ และปิดได้', () => {
  const e = ready();
  const s = login(e).session, other = login(e).session;
  assert.equal(e.call({ action: 'totpStart', session: s, password: 'Wr999999' }).ok, false);
  const setup = e.call({ action: 'totpStart', session: s, password: who.password });
  assert.match(setup.uri, /^otpauth:\/\/totp\/.+secret=[A-Z2-7]{32}/);
  assert.ok(!JSON.stringify(e.sheets.USERS.data).includes(setup.secret));
  assert.equal(login(e).ok, true); // ยังไม่ยืนยัน = ยังไม่บังคับ
  assert.equal(e.call({ action: 'totpEnable', session: s, code: '000000' === codeAt(e, setup.secret) ? '000001' : '000000' }).ok, false);
  assert.equal(e.call({ action: 'totpEnable', session: s, code: codeAt(e, setup.secret, -1) }).ok, true);
  assert.equal(e.call({ action: 'data', session: other }).auth, false);
  assert.equal(login(e).need, 'totp');
  assert.equal(login(e).session, undefined);
  const code = codeAt(e, setup.secret);
  assert.equal(e.call({ action: 'login', email: 'a@test.local', password: who.password, code }).ok, true);
  assert.equal(e.call({ action: 'login', email: 'a@test.local', password: who.password, code }).ok, false);
  assert.equal(e.call({ action: 'login', email: 'a@test.local', password: 'Wr999999', code: codeAt(e, setup.secret, 1) }).need, undefined);
  assert.equal(e.call({ action: 'totpDisable', session: s, password: who.password, code: codeAt(e, setup.secret, 1) }).ok, true);
  assert.equal(login(e).ok, true);
});
test('2 ชั้นแบบบังคับ: ตั้งค่าตอนเข้าครั้งแรก ผู้ดูแลรีเซ็ตได้ คนนอกเปลี่ยนนโยบายไม่ได้', () => {
  const e = ready();
  const before = login(e).session;
  assert.equal(e.ctx.apiTotpPolicy(true), true);
  assert.equal(e.call({ action: 'data', session: before }).auth, false);
  const first = login(e);
  assert.equal(first.need, 'setup');
  assert.equal(login(e).secret, first.secret);
  const done = e.call({ action: 'login', email: 'a@test.local', password: who.password, code: codeAt(e, first.secret) });
  assert.equal(done.ok, true);
  assert.equal(e.call({ action: 'totpDisable', session: done.session, password: who.password, code: codeAt(e, first.secret, 1) }).ok, false);
  assert.equal(e.ctx.apiUsers()[0].totp, true);
  assert.ok(!('secret' in e.ctx.apiUsers()[0]));
  e.ctx.apiUserAction('a@test.local', 'reset2fa');
  assert.equal(e.call({ action: 'data', session: done.session }).auth, false);
  assert.notEqual(login(e).secret, first.secret);
  e.state.user = 'x@test.local';
  assert.throws(() => e.ctx.apiTotpPolicy(false), /ไม่มีสิทธิ์/);
  assert.throws(() => e.ctx.apiUserAction('a@test.local', 'reset2fa'), /ไม่มีสิทธิ์/);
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

test('ผู้ดูแลตั้ง 2 ชั้นรายคน และตั้งรวมทุกคนล้างค่ารายคน', () => {
  const e = ready();
  const s = login(e).session;
  assert.throws(() => e.ctx.apiUserTotp('a@test.local', 'x'));
  e.ctx.apiUserTotp('a@test.local', 'on'); // ค่ารวมให้เลือกเอง แต่คนนี้บังคับ
  assert.equal(e.call({ action: 'data', session: s }).auth, false);
  const need = login(e);
  assert.equal(need.need, 'setup');
  const s2 = e.call({ action: 'login', email: 'a@test.local', password: who.password, code: codeAt(e, need.secret) });
  assert.equal(s2.ok, true);
  assert.equal(e.call({ action: 'totpDisable', session: s2.session, password: who.password, code: codeAt(e, need.secret, 1) }).ok, false);
  e.ctx.apiUserTotp('a@test.local', 'off'); // ไม่ถามรหัสแม้ตั้งแอปไว้แล้ว
  assert.equal(login(e).ok, true);
  e.ctx.apiTotpPolicy(true);
  assert.equal(e.ctx.apiUsers()[0].mode, '');
  assert.equal(login(e).need, 'totp');
  e.ctx.apiUserTotp('a@test.local', 'off'); // ยกเว้นรายคนแม้ค่ารวมบังคับ
  assert.equal(login(e).ok, true);
  e.state.user = 'x@test.local';
  assert.throws(() => e.ctx.apiUserTotp('a@test.local', ''), /ไม่มีสิทธิ์/);
});

test('ผู้ดูแลตั้ง 2 ชั้นทีละหลายคน: เปลี่ยนเฉพาะคนที่เลือก อีเมลผิดไม่เปลี่ยนใครเลย', () => {
  const e = ready();
  ['b@test.local', 'c@test.local'].forEach((email) => { e.call({ action: 'register', ...who, email }); e.ctx.apiUserAction(email, 'approve'); });
  const modes = () => e.ctx.apiUsers().map((u) => u.mode);
  const before = e.state.mails.length;
  assert.equal(e.ctx.apiUserTotp(['a@test.local', 'c@test.local'], 'off'), 2);
  assert.deepEqual(modes(), ['off', '', 'off']);
  assert.equal(e.state.mails.length, before + 2);
  assert.throws(() => e.ctx.apiUserTotp(['b@test.local', 'none@test.local'], 'on'), /ไม่พบผู้ใช้/);
  assert.throws(() => e.ctx.apiUserTotp([], 'on'), /ไม่พบผู้ใช้/);
  assert.deepEqual(modes(), ['off', '', 'off']);
  e.state.user = 'x@test.local';
  assert.throws(() => e.ctx.apiUserTotp(['a@test.local'], ''), /ไม่มีสิทธิ์/);
});

const tempOf = (e) => e.state.mails.map((m) => (m.body.match(/รหัสผ่านชั่วคราว: (\w+)/) || [])[1]).filter(Boolean).pop();
const askTemp = (e) => e.call({ action: 'forgot', email: 'a@test.local', mode: 'temp' });

test('รหัสชั่วคราว: ตอบเหมือนกันทุกอีเมล เก็บเฉพาะ hash ต้องตั้งรหัสใหม่ก่อนได้โทเคน ใช้ได้ครั้งเดียว', () => {
  const e = ready();
  const old = login(e).session;
  const known = askTemp(e);
  assert.equal(known.temp, true);
  assert.deepEqual(known, e.call({ action: 'forgot', email: 'none@test.local', mode: 'temp' }));
  const temp = tempOf(e);
  assert.match(temp, /^[A-HJ-NP-Za-km-z2-9]{12}$/);
  assert.equal(e.ctx.goodPassword_(temp), true);
  assert.ok(!JSON.stringify(e.sheets.USERS.data).includes(temp));
  const need = login(e, temp);
  assert.equal(need.need, 'newpassword');
  assert.equal(need.session, undefined);
  assert.equal(e.call({ action: 'newpassword', ticket: need.ticket, password: 'short' }).ok, false);
  const done = e.call({ action: 'newpassword', ticket: need.ticket, password: 'Np123456' });
  assert.equal(done.ok, true);
  assert.equal(e.call({ action: 'whoami', session: done.session }).ok, true);
  assert.equal(e.call({ action: 'whoami', session: old }).ok, false);
  assert.equal(e.call({ action: 'newpassword', ticket: need.ticket, password: 'Ot123456' }).ok, false);
  assert.equal(login(e, temp).ok, false);
  assert.equal(login(e).ok, false);
  assert.equal(login(e, 'Np123456').ok, true);
});
test('รหัสชั่วคราว: หมดอายุ ขอใหม่ หรือจำรหัสเดิมได้ รหัสและตั๋วเก่าใช้ไม่ได้', () => {
  const e = ready();
  askTemp(e);
  const first = tempOf(e), ticket = login(e, first).ticket;
  askTemp(e);
  assert.equal(login(e, first).ok, false);
  assert.equal(e.call({ action: 'newpassword', ticket, password: 'Np123456' }).need, 'login');
  const second = tempOf(e);
  assert.equal(login(e).ok, true); // รหัสเดิมยังใช้ได้ และยกเลิกรหัสชั่วคราว
  assert.equal(login(e, second).ok, false);
  askTemp(e);
  const real = Date.now;
  e.ctx.now_ = () => real() + 31 * 60000;
  assert.equal(login(e, tempOf(e)).ok, false);
});
test('รหัสชั่วคราว: ไม่ข้าม 2 ชั้น และบัญชีปิดใช้งานเข้าไม่ได้', () => {
  const e = ready();
  e.ctx.apiTotpPolicy(true);
  const setup = login(e);
  assert.equal(e.call({ action: 'login', email: 'a@test.local', password: who.password, code: codeAt(e, setup.secret, -1) }).ok, true);
  askTemp(e);
  const temp = tempOf(e);
  assert.equal(login(e, temp).need, 'totp');
  const need = e.call({ action: 'login', email: 'a@test.local', password: temp, code: codeAt(e, setup.secret) });
  assert.equal(need.need, 'newpassword');
  e.ctx.apiUserAction('a@test.local', 'disable');
  assert.equal(e.call({ action: 'newpassword', ticket: need.ticket, password: 'Np123456' }).ok, false);
  assert.equal(login(e, temp).ok, false);
});
test('รหัสชั่วคราว: ผู้ดูแลส่งให้ได้ จำกัด 3 ครั้งต่อชั่วโมง คนอื่นเรียกไม่ได้', () => {
  const e = ready();
  const s = login(e).session;
  e.ctx.apiUserAction('a@test.local', 'temppass');
  assert.equal(e.call({ action: 'whoami', session: s }).ok, false);
  assert.equal(login(e).ok, false); // รหัสเดิมถูกยกเลิก
  assert.equal(login(e, tempOf(e)).need, 'newpassword');
  e.ctx.apiUserAction('a@test.local', 'temppass');
  e.ctx.apiUserAction('a@test.local', 'temppass');
  assert.throws(() => e.ctx.apiUserAction('a@test.local', 'temppass'), /ครบจำนวน/);
  e.state.user = 'other@test.local';
  assert.throws(() => e.ctx.apiUserAction('a@test.local', 'temppass'), /ไม่มีสิทธิ์/);
});
test('รหัสชั่วคราว: ผู้ดูแลรีเซ็ตแต่ส่งอีเมลไม่ได้ รหัสเดิมยังใช้ได้', () => {
  const e = ready();
  e.ctx.MailApp.sendEmail = () => { throw new Error('quota'); };
  assert.throws(() => e.ctx.apiUserAction('a@test.local', 'temppass'), /ส่งอีเมลไม่สำเร็จ/);
  assert.equal(login(e).ok, true);
});
test('whoami ระบุ site: ตรวจสิทธิ์เว็บนั้น ไม่ระบุทำงานเหมือนเดิม', () => {
  const e = ready();
  const session = login(e).session;
  assert.equal(e.call({ action: 'whoami', session, site: 'statement' }).site, 'statement');
  assert.equal(e.call({ action: 'whoami', session, site: 'nope' }).ok, false);
  const onProvince = e.call({ action: 'login', email: 'a@test.local', password: who.password, site: 'province' }).session;
  e.ctx.apiUserSites('a@test.local', ['province']);
  assert.equal(e.call({ action: 'whoami', session: onProvince }).ok, true);
  assert.equal(e.call({ action: 'whoami', session: onProvince, site: 'statement' }).ok, false);
});
