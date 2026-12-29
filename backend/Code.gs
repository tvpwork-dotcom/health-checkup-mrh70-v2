/**
 * ระบบสมาชิกของ Dashboard แม่สะเรียง Version2 (โปรเจกต์ Apps Script แยกจากหลังบ้านข้อมูล ไม่ถือ GITHUB_TOKEN)
 * ติดตั้ง: รัน setup() หนึ่งครั้งจากตัวแก้ไข แล้ว Deploy เว็บแอป 2 ชุด (Execute as Me ทั้งคู่)
 *   1) สำหรับหน้าเว็บ: Who has access = Anyone
 *   2) สำหรับผู้ดูแล: Who has access = Only myself (ล็อกอินด้วย Gmail)
 * ข้อมูลผู้ใช้อยู่ในชีตส่วนตัวของเจ้าของสคริปต์ ค่าลับอยู่ใน Script Properties ห้ามนำขึ้น repo
 */
var APP_NAME = 'Dashboard HEALTH CHECKUP 2570 อำเภอแม่สะเรียง';
var DEFAULTS = {
  APP_URL: 'https://health-checkup-mrh70-v2.datamindsets.net/',
  SUMMARY_URL: 'https://raw.githubusercontent.com/tvpwork-dotcom/health-checkup-2570/main/docs/data/public-summary.json',
  TARGET_URL: 'https://raw.githubusercontent.com/tvpwork-dotcom/health-checkup-mrh70-v2/main/docs/data/target.json'
};
/* เว็บที่ใช้ระบบสมาชิกชุดนี้ (ลิงก์ผู้ดูแลและลิงก์ตั้งรหัสใหม่ชี้ได้เฉพาะรายการนี้) */
var SITES = {
  v2: { name: 'แม่สะเรียง Version2', url: '' },
  v1: { name: 'แม่สะเรียง Version1', url: 'https://health-checkup-mrh70.datamindsets.net/' },
  province: { name: 'จังหวัดแม่ฮ่องสอน', url: 'https://health-checkup-mhs70.datamindsets.net/' },
  statement: { name: 'ชดเชย-stm-uc-mhs-v1', url: 'https://mishosp-stm-uc-mrh.datamindsets.net/' }
};
function siteUrl_(site) {
  var s = Object.prototype.hasOwnProperty.call(SITES, site) ? SITES[site] : null;
  return (s && s.url) || setting_('APP_URL');
}
var COLS = {
  USERS: ['email', 'first', 'last', 'position', 'org', 'status', 'salt', 'hash', 'created_at', 'approved_at', 'reset_hash', 'reset_expires', 'totp', 'totp_pending', 'totp_last', 'totp_mode', 'sites', 'temp_salt', 'temp_hash', 'temp_expires'],
  SESSIONS: ['token_hash', 'email', 'expires', 'site']
};
var SESSION_MS = 12 * 3600000, RESET_MS = 30 * 60000, TICKET_SECONDS = 600, ROUNDS = 1000;
/* ใส่ผิดได้กี่ครั้งและต้องรอกี่นาที ผู้ดูแลปรับได้ในช่วงนี้เท่านั้น (ปิดการป้องกันไม่ได้) */
var LOCK_MAX = { def: 5, min: 3, max: 10 }, LOCK_MINUTES = { def: 15, min: 3, max: 60 };
var MAX_PENDING = 200, REGISTER_PER_HOUR = 30, RESET_PER_HOUR = 3, MAIL_PER_DAY = 60;
var MSG = {
  login: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง หรือบัญชียังไม่ได้รับอนุมัติ',
  registered: 'รับคำขอแล้ว เมื่อผู้ดูแลอนุมัติ ระบบจะแจ้งทางอีเมล',
  forgot: 'ถ้าอีเมลนี้มีบัญชีที่ใช้งานได้ ระบบส่งลิงก์ตั้งรหัสผ่านใหม่ให้แล้ว ลิงก์ใช้ได้ 30 นาที',
  forgotTemp: 'ถ้าอีเมลนี้มีบัญชีที่ใช้งานได้ ระบบส่งรหัสผ่านชั่วคราวให้แล้ว ใช้ได้ภายใน 30 นาที',
  newPassword: 'กรุณาตั้งรหัสผ่านใหม่ก่อนเข้าใช้ (ถ้าหน้านี้ไม่มีช่องตั้งรหัส ให้เข้าสู่ระบบที่เว็บแม่สะเรียง Version2)',
  badTicket: 'หมดเวลาตั้งรหัสใหม่ กรุณาเข้าสู่ระบบด้วยรหัสชั่วคราวอีกครั้ง',
  badReset: 'ลิงก์ตั้งรหัสผ่านใช้ไม่ได้หรือหมดอายุ กรุณาขอลิงก์ใหม่',
  policy: 'รหัสผ่านต้องยาว 8-64 ตัว ใช้ตัวอักษรอังกฤษและตัวเลขเท่านั้น มีตัวใหญ่อย่างน้อย 1 ตัวเล็กอย่างน้อย 1 และตัวเลขอย่างน้อย 6 ตัว',
  denied: 'บัญชีนี้ไม่ได้รับสิทธิ์ใช้เว็บไซต์นี้ กรุณาติดต่อผู้ดูแลระบบ',
  session: 'กรุณาเข้าสู่ระบบใหม่',
  needCode: 'กรอกรหัส 6 หลักจากแอป Google Authenticator',
  badCode: 'รหัส 6 หลักไม่ถูกต้องหรือหมดอายุ กรุณารอรหัสใหม่แล้วลองอีกครั้ง',
  needSetup: 'ผู้ดูแลกำหนดให้ใช้การยืนยันตัวตน 2 ชั้น เพิ่มบัญชีในแอป Google Authenticator แล้วกรอกรหัส 6 หลัก',
  error: 'ระบบขัดข้อง กรุณาลองใหม่'
};

function props_() { return PropertiesService.getScriptProperties(); }
function setting_(k) { return props_().getProperty(k) || DEFAULTS[k] || ''; }
function now_() { return Date.now(); }
function stamp_() { return Utilities.formatDate(new Date(), 'Asia/Bangkok', "yyyy-MM-dd HH:mm:ss"); }

/* ---------- ผู้ดูแล ---------- */
function currentEmail_() {
  try { return String(Session.getActiveUser().getEmail() || '').trim().toLowerCase(); } catch (e) { return ''; }
}
function requireAdmin_() {
  var email = currentEmail_();
  if (!email || admins_().indexOf(email) < 0) throw new Error('ไม่มีสิทธิ์ผู้ดูแลระบบ');
  return email;
}
/** รันจากตัวแก้ไขสคริปต์เท่านั้น (รันซ้ำได้ ไม่ลบข้อมูลเดิม) */
function setup() {
  var me = currentEmail_();
  if (!me || me !== String(Session.getEffectiveUser().getEmail()).toLowerCase()) throw new Error('รันได้เฉพาะเจ้าของสคริปต์');
  var p = props_();
  if (!p.getProperty('PEPPER')) p.setProperty('PEPPER', random_());
  if (!p.getProperty('ADMIN_EMAILS')) p.setProperty('ADMIN_EMAILS', me);
  if (!p.getProperty('SPREADSHEET_ID')) p.setProperty('SPREADSHEET_ID', SpreadsheetApp.create(APP_NAME + ' - สมาชิก (ห้ามแชร์)').getId());
  Object.keys(COLS).forEach(sheet_);
  Logger.log('พร้อมใช้งาน');
}
function doGet() {
  try { requireAdmin_(); } catch (e) {
    return HtmlService.createHtmlOutput('<meta charset="utf-8"><p>หน้านี้สำหรับผู้ดูแลระบบ</p>').setTitle(APP_NAME);
  }
  return HtmlService.createHtmlOutputFromFile('Admin').setTitle('สมาชิก - ' + APP_NAME).addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
/** ผู้ดูแลที่ล็อกอิน Gmail แล้วเข้า Dashboard ได้เลย: ออกรหัสใช้ครั้งเดียว อายุ 2 นาที */
function apiEnter(site) {
  var email = requireAdmin_(), code = random_();
  if (site && !Object.prototype.hasOwnProperty.call(SITES, site)) throw new Error('ไม่รู้จักเว็บไซต์');
  CacheService.getScriptCache().put('enter:' + sha_(code), email, 120);
  return siteUrl_(site || 'v2') + '#admin=' + code;
}
function admins_() { return String(props_().getProperty('ADMIN_EMAILS') || '').toLowerCase().split(/[,;\s]+/).filter(Boolean); }
function apiUsers() {
  requireAdmin_();
  return rows_('USERS').map(function (u) {
    return { blocked: count_('fail:' + sha_(u.email)) >= lockPolicy_().max, email: u.email, first: u.first, last: u.last, position: u.position, org: u.org, status: u.status, created_at: u.created_at, totp: !!u.totp, mode: u.totp_mode || '', sites: u.sites ? u.sites.split(',') : Object.keys(SITES) };
  });
}
function apiUserAction(email, action) {
  requireAdmin_();
  if (['approve', 'disable', 'delete', 'reset2fa', 'unlock', 'temppass'].indexOf(action) < 0) throw new Error('คำสั่งไม่ถูกต้อง');
  return locked_(function () {
    var users = rows_('USERS');
    var u = users.filter(function (x) { return x.email === email; })[0];
    if (!u) throw new Error('ไม่พบผู้ใช้');
    var approving = action === 'approve' && u.status !== 'ACTIVE';
    if (action === 'unlock') { clear_('fail:' + sha_(email)); return true; }
    if (action === 'temppass') { // ผู้ดูแลไม่เห็นรหัส ส่งเข้าอีเมลของบัญชีเท่านั้น
      if (u.status !== 'ACTIVE') throw new Error('ส่งได้เฉพาะบัญชีที่ใช้งานได้');
      if (bump_('reset:' + sha_(email), 3600) > RESET_PER_HOUR) throw new Error('ส่งให้บัญชีนี้ครบจำนวนต่อชั่วโมงแล้ว');
      var site = allowed_(u, 'v2') ? 'v2' : allowed_(u, 'province') ? 'province' : 'v2';
      if (!sendTemp_(users, u, site)) throw new Error('ส่งอีเมลไม่สำเร็จ (อาจครบเพดานรายวัน)');
      // ผู้ดูแลรีเซ็ต: ส่งอีเมลสำเร็จแล้วจึงยกเลิกรหัสเดิมและตัดการเข้าใช้ทุกเครื่อง
      u.hash = ''; u.reset_hash = ''; u.reset_expires = '';
      write_('USERS', users);
      dropSessions_(email);
      clear_('fail:' + sha_(email));
      return true;
    }
    if (action === 'reset2fa') {
      clearTotp_(u);
      write_('USERS', users);
      dropSessions_(email);
      clear_('fail:' + sha_(email));
      mail_(email, 'รีเซ็ตการยืนยันตัวตน 2 ชั้นแล้ว', 'ผู้ดูแลรีเซ็ตให้แล้ว เข้าสู่ระบบด้วยรหัสผ่าน แล้วตั้งค่าแอปใหม่ได้');
      return true;
    }
    if (action === 'delete') users = users.filter(function (x) { return x !== u; });
    else { u.status = action === 'approve' ? 'ACTIVE' : 'DISABLED'; if (approving) u.approved_at = stamp_(); u.reset_hash = ''; u.reset_expires = ''; clearTemp_(u); }
    write_('USERS', users);
    if (action !== 'approve') dropSessions_(email);
    if (approving) mail_(email, 'บัญชีของคุณได้รับอนุมัติแล้ว', 'เข้าสู่ระบบได้ที่ ' + setting_('APP_URL'));
    return true;
  });
}

/** จำนวนครั้งที่ใส่ผิดได้และเวลารอ (นาที): ไม่ส่งค่า = อ่านค่าปัจจุบัน */
function apiLockPolicy(max, minutes) {
  requireAdmin_();
  if (max !== undefined && max !== null) {
    [[max, LOCK_MAX], [minutes, LOCK_MINUTES]].forEach(function (p) {
      if (typeof p[0] !== 'number' || p[0] % 1 !== 0 || p[0] < p[1].min || p[0] > p[1].max) throw new Error('ค่าต้องเป็นจำนวนเต็ม ' + p[1].min + ' ถึง ' + p[1].max);
    });
    props_().setProperty('LOCK_MAX', String(max));
    props_().setProperty('LOCK_MINUTES', String(minutes));
  }
  return lockPolicy_();
}
/** กำหนดเว็บที่ใช้ได้ (ทีละคนหรือหลายคน): เลือกครบทุกเว็บ = ไม่จำกัด; ห้ามใช้ทุกเว็บให้กด "ปิดใช้งาน" แทน */
function apiUserSites(emails, sites) {
  requireAdmin_();
  var all = Object.keys(SITES);
  var list = all.filter(function (k) { return [].concat(sites).indexOf(k) >= 0; });
  if (!list.length || [].concat(sites).some(function (k) { return all.indexOf(k) < 0; })) throw new Error('เลือกเว็บไซต์อย่างน้อยหนึ่งเว็บ');
  return locked_(function () {
    var users = rows_('USERS');
    var wanted = [].concat(emails);
    var picked = users.filter(function (x) { return wanted.indexOf(x.email) >= 0; });
    if (!wanted.length || picked.length !== wanted.length) throw new Error('ไม่พบผู้ใช้');
    picked.forEach(function (u) { u.sites = list.length === all.length ? '' : list.join(','); });
    write_('USERS', users);
    return picked.length;
  });
}
/** ค่ารวมของทุกคน: true = บังคับ, false = ให้เลือกเอง; การตั้งค่ารวมจะล้างค่าที่ตั้งรายคนไว้ */
function apiTotpPolicy(required) {
  requireAdmin_();
  if (required === undefined || required === null) return totpRequired_();
  return locked_(function () {
    props_().setProperty('REQUIRE_TOTP', required === true ? 'TRUE' : 'FALSE');
    var users = rows_('USERS');
    users.forEach(function (u) { u.totp_mode = ''; });
    write_('USERS', users);
    // บังคับแล้ว: สมาชิกที่ยังไม่เปิดต้องเข้าสู่ระบบใหม่เพื่อตั้งค่า
    if (required === true) users.forEach(function (u) { if (!u.totp) dropSessions_(u.email); });
    return totpRequired_();
  });
}
/** ตั้งรายคน: '' = ตามค่ารวม, 'on' = บังคับ, 'off' = ไม่ต้องใช้ (ไม่ถามรหัส 6 หลัก แม้เคยตั้งแอปไว้) */
function apiUserTotp(emails, mode) { // อีเมลเดียวหรือหลายคนพร้อมกัน
  requireAdmin_();
  if (['', 'on', 'off'].indexOf(mode) < 0) throw new Error('คำสั่งไม่ถูกต้อง');
  return locked_(function () {
    var users = rows_('USERS');
    var wanted = [].concat(emails);
    var picked = users.filter(function (x) { return wanted.indexOf(x.email) >= 0; });
    if (!wanted.length || picked.length !== wanted.length) throw new Error('ไม่พบผู้ใช้');
    var changed = picked.filter(function (u) { return u.totp_mode !== mode; });
    picked.forEach(function (u) { u.totp_mode = mode; });
    write_('USERS', users);
    changed.forEach(function (u) {
      if (needsTotp_(u) && !u.totp) dropSessions_(u.email);
      if (mode === 'off') mail_(u.email, 'ผู้ดูแลปิดการยืนยันตัวตน 2 ชั้นของบัญชีคุณ', 'บัญชีของคุณเข้าสู่ระบบด้วยรหัสผ่านอย่างเดียว ถ้าไม่ได้ขอไว้ กรุณาแจ้งผู้ดูแลระบบ');
    });
    return picked.length;
  });
}

/* ---------- ชีต ---------- */
function sheet_(name) {
  var ss = SpreadsheetApp.openById(props_().getProperty('SPREADSHEET_ID'));
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, COLS[name].length).setValues([COLS[name]]);
    sh.setFrozenRows(1);
  }
  return sh;
}
function rows_(name) {
  return sheet_(name).getDataRange().getValues().slice(1).filter(function (r) { return r[0] !== ''; }).map(function (r) {
    var o = {};
    COLS[name].forEach(function (k, i) { o[k] = String(r[i] === undefined ? '' : r[i]); });
    return o;
  });
}
function saveUser_(u) { return rows_('USERS').map(function (x) { return x.email === u.email ? u : x; }); }
function safe_(v) { v = String(v === undefined || v === null ? '' : v); return /^[=+\-@]/.test(v) ? "'" + v : v; }
function write_(name, list) {
  var sh = sheet_(name), h = COLS[name];
  sh.clearContents();
  sh.getRange('A:Z').setNumberFormat('@'); // ทุกค่าเป็นข้อความ รวมคอลัมน์ที่เพิ่มภายหลัง
  sh.getRange(1, 1, 1, h.length).setValues([h]);
  if (list.length) sh.getRange(2, 1, list.length, h.length).setValues(list.map(function (o) { return h.map(function (k) { return safe_(o[k]); }); }));
}
function locked_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw new Error('busy');
  try { return fn(); } finally { lock.releaseLock(); }
}

/* ---------- รหัสผ่านและโทเคน ---------- */
function hex_(bytes) { return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join(''); }
function random_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); }
function sha_(text) { return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8)); }
function hash_(password, salt) {
  var pepper = props_().getProperty('PEPPER');
  if (!pepper) throw new Error('ยังไม่ได้รัน setup()');
  var h = salt;
  for (var i = 0; i < ROUNDS; i++) h = hex_(Utilities.computeHmacSha256Signature(h + '|' + password, pepper, Utilities.Charset.UTF_8));
  return h;
}
function same_(a, b) {
  var d = a.length ^ b.length;
  for (var i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1));
  return d === 0;
}
function goodPassword_(p) {
  return typeof p === 'string' && /^[A-Za-z0-9]{8,64}$/.test(p) && /[A-Z]/.test(p) && /[a-z]/.test(p) && (p.match(/[0-9]/g) || []).length >= 6;
}
function setPassword_(u, password) { u.salt = random_(); u.hash = hash_(password, u.salt); clearTemp_(u); }

/* ---------- รหัสผ่านชั่วคราว ---------- */
function clearTemp_(u) { u.temp_salt = ''; u.temp_hash = ''; u.temp_expires = ''; }
/** 12 ตัว: ตัวใหญ่ 3 ตัวเล็ก 3 ตัวเลข 6 สลับตำแหน่ง ไม่ใช้ตัวที่สับสน (0 O 1 l I) */
function tempPassword_() {
  var r = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, random_() + random_(), Utilities.Charset.UTF_8)
    .concat(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, random_() + random_(), Utilities.Charset.UTF_8))
    .map(function (b) { return b & 255; });
  var n = 0, out = [];
  [['ABCDEFGHJKLMNPQRSTUVWXYZ', 3], ['abcdefghijkmnpqrstuvwxyz', 3], ['23456789', 6]].forEach(function (set) {
    for (var i = 0; i < set[1]; i++) out.push(set[0].charAt(r[n++] % set[0].length));
  });
  for (var i = out.length - 1; i > 0; i--) { var j = r[n++] % (i + 1), t = out[i]; out[i] = out[j]; out[j] = t; }
  return out.join('');
}
/** เก็บเฉพาะ hash แล้วส่งรหัสทางอีเมล รหัสเดิมยังใช้ได้จนกว่าจะตั้งรหัสใหม่ */
function sendTemp_(users, u, site) {
  var password = tempPassword_();
  u.temp_salt = random_(); u.temp_hash = hash_(password, u.temp_salt); u.temp_expires = String(now_() + RESET_MS);
  write_('USERS', users);
  return mail_(u.email, 'รหัสผ่านชั่วคราว', 'รหัสผ่านชั่วคราว: ' + password + '\n\nใช้ได้ภายใน 30 นาที เข้าสู่ระบบแล้วต้องตั้งรหัสผ่านใหม่ทันที\n' + siteUrl_(site) +
    '\n\nถ้าคุณไม่ได้ขอ ไม่ต้องทำอะไร รหัสผ่านเดิมยังใช้ได้ ห้ามส่งรหัสนี้ให้ผู้อื่น');
}

/* ---------- ยืนยันตัวตน 2 ชั้น (TOTP ตาม RFC 6238: SHA-1, 6 หลัก, 30 วินาที) ---------- */
var B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', TOTP_STEP = 30;
function signed_(b) { b &= 255; return b > 127 ? b - 256 : b; }
function totpRequired_() { return props_().getProperty('REQUIRE_TOTP') === 'TRUE'; }
/** บัญชีนี้ต้องใช้ 2 ชั้นหรือไม่ (ค่ารายคนมาก่อนค่ารวม) */
function needsTotp_(u) { return u.totp_mode === 'on' || (u.totp_mode !== 'off' && totpRequired_()); }
function newSecret_() {
  var h = random_(), out = [];
  var d = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h + random_(), Utilities.Charset.UTF_8);
  for (var i = 0; i < 20; i++) out.push(d[i] & 255);
  return out;
}
function base32_(bytes) {
  var bits = 0, value = 0, out = '';
  for (var i = 0; i < bytes.length; i++) {
    value = ((value << 8) | (bytes[i] & 255)) & 0xfff; bits += 8;
    while (bits >= 5) { out += B32.charAt((value >>> (bits - 5)) & 31); bits -= 5; }
  }
  return bits ? out + B32.charAt((value << (5 - bits)) & 31) : out;
}
/* เก็บรหัสลับในชีตแบบเข้ารหัสด้วยค่าลับใน Script Properties */
function mask_(nonce, bytes) {
  var key = Utilities.computeHmacSha256Signature('totp|' + nonce, props_().getProperty('PEPPER'), Utilities.Charset.UTF_8);
  return bytes.map(function (b, i) { return (b ^ key[i]) & 255; });
}
function seal_(bytes) { var nonce = random_(); return nonce + '.' + hex_(mask_(nonce, bytes)); }
function open_(sealed) {
  var p = String(sealed || '').split('.'), bytes = [];
  if (p.length !== 2) return null;
  for (var i = 0; i < p[1].length; i += 2) bytes.push(parseInt(p[1].substr(i, 2), 16));
  return mask_(p[0], bytes);
}
function totpAt_(secret, counter) {
  var msg = [], c = counter;
  for (var i = 7; i >= 0; i--) { msg[i] = signed_(c % 256); c = Math.floor(c / 256); }
  var h = Utilities.computeHmacSignature(Utilities.MacAlgorithm.HMAC_SHA_1, msg, secret.map(signed_));
  var o = h[h.length - 1] & 15;
  var n = ((h[o] & 127) * 16777216) + ((h[o + 1] & 255) * 65536) + ((h[o + 2] & 255) * 256) + (h[o + 3] & 255);
  return ('00000' + (n % 1000000)).slice(-6);
}
/** ตรวจรหัส (คลาดได้ 1 ช่วง) รหัสที่ใช้แล้วใช้ซ้ำไม่ได้; ผ่านจะบันทึกลง u.totp_last */
function checkCode_(u, sealed, code) {
  var secret = open_(sealed);
  code = String(code || '').replace(/\s/g, '');
  if (!secret || !/^[0-9]{6}$/.test(code)) return false;
  var t = Math.floor(now_() / 1000 / TOTP_STEP), used = Number(u.totp_last || 0);
  for (var d = -1; d <= 1; d++) {
    if (t + d > used && same_(totpAt_(secret, t + d), code)) { u.totp_last = String(t + d); return true; }
  }
  return false;
}
/** รหัสลับรอยืนยัน (คงเดิมจนกว่าจะยืนยันสำเร็จ) พร้อมลิงก์สำหรับ QR */
function pendingSetup_(u) {
  if (!open_(u.totp_pending)) u.totp_pending = seal_(newSecret_());
  var secret = base32_(open_(u.totp_pending)), issuer = 'HealthCheckup-MaeSariang';
  return { secret: secret, uri: 'otpauth://totp/' + issuer + ':' + encodeURIComponent(u.email) + '?secret=' + secret + '&issuer=' + issuer };
}
function enable_(u) { u.totp = u.totp_pending; u.totp_pending = ''; }
function clearTotp_(u) { u.totp = ''; u.totp_pending = ''; u.totp_last = ''; }

/** รันจากตัวแก้ไขเพื่อตรวจว่าการคำนวณรหัสบน Google ตรงกับค่าทดสอบของ RFC 6238 */
function totpSelfTest() {
  var key = '12345678901234567890'.split('').map(function (c) { return c.charCodeAt(0); });
  var ok = totpAt_(key, 1) === '287082' && totpAt_(key, 37037036) === '081804' && open_(seal_(key)).join() === key.join();
  Logger.log(ok ? 'TOTP ถูกต้อง' : 'TOTP ผิดพลาด');
  return ok;
}

/* ---------- จำกัดจำนวนครั้ง ---------- */
function count_(key) { return Number(CacheService.getScriptCache().get(key) || 0); }
function bump_(key, seconds) { var n = count_(key) + 1; CacheService.getScriptCache().put(key, String(n), seconds); return n; }
function clear_(key) { CacheService.getScriptCache().remove(key); }

function lockValue_(name, range) {
  var n = Number(props_().getProperty(name));
  return n % 1 === 0 && n >= range.min && n <= range.max ? n : range.def;
}
function lockPolicy_() { return { max: lockValue_('LOCK_MAX', LOCK_MAX), minutes: lockValue_('LOCK_MINUTES', LOCK_MINUTES) }; }
function fail_(key) { return bump_(key, lockPolicy_().minutes * 60); }
function lockedMessage_() { return 'ลองผิดหลายครั้ง กรุณารอ ' + lockPolicy_().minutes + ' นาทีแล้วลองใหม่'; }

/* ---------- อีเมล ---------- */
function mail_(to, subject, body) {
  var day = 'MAIL_' + stamp_().slice(0, 10), sent = Number(props_().getProperty(day) || 0);
  if (sent >= MAIL_PER_DAY) return false;
  try { MailApp.sendEmail(to, '[' + APP_NAME + '] ' + subject, body); } catch (e) { return false; }
  props_().setProperty(day, String(sent + 1));
  return true;
}

/* ---------- ช่วงเข้าใช้ ---------- */
/** เว็บที่สมาชิกใช้ได้ (sites ว่าง = ทุกเว็บ) ตรวจกับเว็บที่ล็อกอินเข้ามา */
function allowed_(u, site) { return !u.sites || (!!site && u.sites.split(',').indexOf(site) >= 0); }
function siteKey_(v) { return Object.prototype.hasOwnProperty.call(SITES, String(v)) ? String(v) : ''; }
function newSession_(email, site) {
  var token = random_();
  var list = rows_('SESSIONS').filter(function (s) { return Number(s.expires) > now_(); });
  list.push({ token_hash: sha_(token), email: email, expires: String(now_() + SESSION_MS), site: site || '' });
  write_('SESSIONS', list);
  return token;
}
function dropSessions_(email, keepHash) {
  write_('SESSIONS', rows_('SESSIONS').filter(function (s) { return s.email !== email || s.token_hash === keepHash; }));
}
/** คืนผู้ใช้ของโทเคน หรือ null */
function sessionUser_(token) {
  if (typeof token !== 'string' || !token) return null;
  var h = sha_(token);
  var s = rows_('SESSIONS').filter(function (x) { return x.token_hash === h && Number(x.expires) > now_(); })[0];
  if (!s) return null;
  if (s.email.indexOf('admin:') === 0) return admins_().indexOf(s.email.slice(6)) < 0 ? null : { email: s.email, first: 'ผู้ดูแลระบบ', last: '', admin: true };
  return rows_('USERS').filter(function (u) { return u.email === s.email && u.status === 'ACTIVE' && allowed_(u, s.site); })[0] || null;
}

/* ---------- คำสั่งจากหน้าเว็บ ---------- */
function text_(v) { return String(v === undefined || v === null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim(); }
function emailOf_(v) {
  var e = text_(v).toLowerCase();
  return e.length <= 254 && /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/.test(e) ? e : '';
}
function ok_(extra) { var o = { ok: true }; Object.keys(extra || {}).forEach(function (k) { o[k] = extra[k]; }); return o; }
function no_(message, extra) { var o = ok_(extra); o.ok = false; o.message = message; return o; }

/** คำสั่งของสมาชิกที่ต้องยืนยันรหัสผ่านซ้ำ (skipPassword = ยืนยันด้วยรหัส 6 หลักแทน) แล้วบันทึกผู้ใช้ */
function secured_(q, fn, skipPassword) {
  var me = sessionUser_(q.session);
  if (!me) return no_(MSG.session, { auth: false });
  if (me.admin) return no_('บัญชีผู้ดูแลเข้าด้วย Gmail ไม่ต้องตั้งค่านี้');
  var key = 'fail:' + sha_(me.email);
  if (count_(key) >= lockPolicy_().max) return no_(lockedMessage_());
  return locked_(function () {
    var u = rows_('USERS').filter(function (x) { return x.email === me.email; })[0];
    if (!skipPassword && !same_(hash_(String(q.password || '').slice(0, 64), u.salt), u.hash)) { fail_(key); return no_('รหัสผ่านไม่ถูกต้อง'); }
    var out = fn(u, key);
    write_('USERS', saveUser_(u));
    return out;
  });
}
/* ข้อมูลแบบส่วนตัว: แท็บ PRIVATE_DATA คอลัมน์ name, seq, text (JSON ตัดเป็นท่อน) ในชีตที่ไม่แชร์ */
var PRIVATE_TAB = 'PRIVATE_DATA', CHUNK = 45000;
/** อ่านชุดข้อมูลตามชื่อ ไม่มีหรืออ่านไม่ครบ = null */
function private_(id, name) {
  var sh = SpreadsheetApp.openById(id).getSheetByName(PRIVATE_TAB);
  if (!sh) return null;
  var parts = sh.getDataRange().getValues().filter(function (r) { return r[0] === name; })
    .sort(function (a, b) { return Number(a[1]) - Number(b[1]); }).map(function (r) { return r[2]; });
  if (!parts.length) return null;
  try { return JSON.parse(parts.join('')); } catch (e) { return null; }
}
/** รันจากตัวแก้ไข: เก็บเป้าหมายรายหน่วยบริการเข้าชีตส่วนตัว ก่อนเลิกเผยแพร่ไฟล์ target.json */
function importTarget() {
  var me = currentEmail_();
  if (!me || me !== String(Session.getEffectiveUser().getEmail()).toLowerCase()) throw new Error('รันได้เฉพาะเจ้าของสคริปต์');
  var res = UrlFetchApp.fetch(setting_('TARGET_URL'), { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('อ่านไฟล์เป้าหมายไม่ได้');
  var text = JSON.stringify(JSON.parse(res.getContentText())), rows = [['name', 'seq', 'text']];
  for (var i = 0; i * CHUNK < text.length; i++) rows.push(['target', String(i), text.substr(i * CHUNK, CHUNK)]);
  var ss = SpreadsheetApp.openById(props_().getProperty('SPREADSHEET_ID'));
  var sh = ss.getSheetByName(PRIVATE_TAB) || ss.insertSheet(PRIVATE_TAB);
  sh.clearContents();
  sh.getRange('A:Z').setNumberFormat('@');
  sh.getRange(1, 1, rows.length, 3).setValues(rows);
  Logger.log('เก็บเป้าหมายแล้ว ' + (rows.length - 1) + ' ท่อน');
}
var ACTIONS = {
  register: function (q) {
    var email = emailOf_(q.email), u = { first: text_(q.first), last: text_(q.last), position: text_(q.position), org: text_(q.org) };
    if (!email || Object.keys(u).some(function (k) { return !u[k] || u[k].length > 100; })) return no_('กรุณากรอกข้อมูลให้ครบและถูกต้อง');
    if (!goodPassword_(q.password)) return no_(MSG.policy);
    if (bump_('register', 3600) > REGISTER_PER_HOUR) return no_('มีคำขอจำนวนมาก กรุณาลองใหม่ภายหลัง');
    return locked_(function () {
      var users = rows_('USERS');
      u.email = email; u.status = 'PENDING'; u.created_at = stamp_();
      setPassword_(u, q.password); // คำนวณเสมอ เพื่อไม่ให้เวลาตอบบอกว่าอีเมลมีบัญชีหรือไม่
      var exists = users.some(function (x) { return x.email === email; });
      if (!exists && users.filter(function (x) { return x.status === 'PENDING'; }).length < MAX_PENDING) {
        users.push(u);
        write_('USERS', users);
        if (bump_('notify', 3600) <= 5) admins_().forEach(function (a) {
          mail_(a, 'มีคำขอลงทะเบียนใหม่', 'มีผู้ลงทะเบียนรออนุมัติ เปิดหน้าสมาชิกเพื่อตรวจสอบ');
        });
      }
      return ok_({ message: MSG.registered });
    });
  },
  login: function (q) {
    var email = emailOf_(q.email), key = 'fail:' + sha_(email);
    if (count_(key) >= lockPolicy_().max) return no_(lockedMessage_());
    return locked_(function () {
      var u = rows_('USERS').filter(function (x) { return x.email === email; })[0];
      var good = same_(hash_(String(q.password || '').slice(0, 64), u ? u.salt : 'none'), u ? u.hash : '-');
      // รหัสหลักผิดคำนวณรหัสชั่วคราวเสมอ เพื่อให้เวลาตอบไม่บอกว่าบัญชีไหนขอรีเซ็ตไว้
      var temp = false;
      if (!good) {
        var live = !!u && !!u.temp_hash && Number(u.temp_expires) > now_();
        temp = same_(hash_(String(q.password || '').slice(0, 64), live ? u.temp_salt : 'none'), live ? u.temp_hash : '-');
      }
      if (!(good || temp) || !u || u.status !== 'ACTIVE') { fail_(key); return no_(MSG.login); }
      if (u.totp && u.totp_mode !== 'off') {
        if (!q.code) return no_(MSG.needCode, { need: 'totp' });
        if (!checkCode_(u, u.totp, q.code)) { fail_(key); return no_(MSG.badCode, { need: 'totp' }); }
        write_('USERS', saveUser_(u));
      } else if (needsTotp_(u)) {
        var setup = pendingSetup_(u);
        if (!q.code || !checkCode_(u, u.totp_pending, q.code)) {
          if (q.code) fail_(key);
          write_('USERS', saveUser_(u));
          return no_(q.code ? MSG.badCode : MSG.needSetup, { need: 'setup', secret: setup.secret, uri: setup.uri });
        }
        enable_(u);
        write_('USERS', saveUser_(u));
        mail_(email, 'เปิดการยืนยันตัวตน 2 ชั้นแล้ว', 'บัญชีของคุณใช้รหัสจาก Google Authenticator แล้ว ถ้าไม่ใช่คุณ กรุณาแจ้งผู้ดูแลระบบ');
      }
      clear_(key);
      if (temp) { // ยังไม่ออกโทเคนเข้าใช้จนกว่าจะตั้งรหัสใหม่
        var ticket = random_();
        CacheService.getScriptCache().put('change:' + sha_(ticket), JSON.stringify([email, u.temp_hash]), TICKET_SECONDS);
        return no_(MSG.newPassword, { need: 'newpassword', ticket: ticket });
      }
      if (u.temp_hash) { // จำรหัสเดิมได้ = ยกเลิกรหัสชั่วคราว
        clearTemp_(u);
        write_('USERS', saveUser_(u));
      }
      // บอกเรื่องสิทธิ์หลังยืนยันตัวตนครบแล้วเท่านั้น
      var site = siteKey_(q.site);
      if (!allowed_(u, site)) return no_(MSG.denied);
      return ok_({ session: newSession_(email, site), name: u.first + ' ' + u.last });
    });
  },
  newpassword: function (q) {
    if (!goodPassword_(q.password)) return no_(MSG.policy);
    var key = 'change:' + sha_(String(q.ticket || ''));
    return locked_(function () {
      var saved = JSON.parse(CacheService.getScriptCache().get(key) || 'null');
      var users = rows_('USERS');
      var u = saved && users.filter(function (x) { return x.email === saved[0] && x.status === 'ACTIVE' && x.temp_hash === saved[1] && Number(x.temp_expires) > now_(); })[0];
      if (!u) return no_(MSG.badTicket, { need: 'login' });
      clear_(key);
      setPassword_(u, q.password); u.reset_hash = ''; u.reset_expires = '';
      write_('USERS', users);
      dropSessions_(u.email);
      mail_(u.email, 'เปลี่ยนรหัสผ่านแล้ว', 'รหัสผ่านของคุณถูกเปลี่ยน ถ้าไม่ใช่คุณ กรุณาแจ้งผู้ดูแลระบบ');
      var site = siteKey_(q.site);
      if (!allowed_(u, site)) return no_(MSG.denied, { need: 'login' });
      return ok_({ session: newSession_(u.email, site), name: u.first + ' ' + u.last });
    });
  },
  enter: function (q) {
    var key = 'enter:' + sha_(String(q.code || ''));
    return locked_(function () {
      var email = CacheService.getScriptCache().get(key);
      clear_(key);
      return email ? ok_({ session: newSession_('admin:' + email) }) : no_(MSG.session, { auth: false });
    });
  },
  logout: function (q) {
    var h = sha_(String(q.session || ''));
    return locked_(function () { write_('SESSIONS', rows_('SESSIONS').filter(function (s) { return s.token_hash !== h; })); return ok_(); });
  },
  data: function (q) {
    var u = sessionUser_(q.session);
    if (!u) return no_(MSG.session, { auth: false });
    function get(url) {
      var res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
      return res.getResponseCode() === 200 ? JSON.parse(res.getContentText()) : null;
    }
    var summary = setting_('DATA_SHEET_ID') ? private_(setting_('DATA_SHEET_ID'), 'summary') : get(setting_('SUMMARY_URL'));
    if (!summary) return no_(MSG.error);
    var target = private_(setting_('SPREADSHEET_ID'), 'target') || get(setting_('TARGET_URL'));
    return ok_({ summary: summary, target: target, name: (u.first + ' ' + u.last).trim(), admin: !!u.admin, totp: !!u.totp });
  },
  /** ให้หน้าเว็บถามว่าโทเคนนี้ยังใช้ได้และเป็นผู้ดูแลหรือไม่ (ตรวจฝั่งเซิร์ฟเวอร์) */
  whoami: function (q) {
    var u = sessionUser_(q.session);
    if (!u) return no_(MSG.session, { auth: false });
    // ระบุ site มา (หลังบ้านข้อมูลของเว็บอื่น): ตรวจสิทธิ์เว็บนั้นด้วย ไม่ระบุ = ทำงานเหมือนเดิม
    var site = q.site ? siteKey_(q.site) : '';
    if (q.site && (!site || !allowed_(u, site))) return no_(MSG.denied);
    return ok_({ admin: !!u.admin, totp: !!u.totp, name: (u.first + ' ' + u.last).trim(), site: site });
  },
  forgot: function (q) {
    var email = emailOf_(q.email);
    if (!email) return no_('กรุณากรอกอีเมลให้ถูกต้อง');
    // หน้าเว็บรุ่นใหม่ส่ง mode=temp (รหัสชั่วคราว) หน้ารุ่นเก่าที่ยังตั้งรหัสจากรหัสชั่วคราวไม่ได้รับลิงก์เหมือนเดิม
    var temp = q.mode === 'temp', done = temp ? { message: MSG.forgotTemp, temp: true } : { message: MSG.forgot };
    if (bump_('reset:' + sha_(email), 3600) > RESET_PER_HOUR) return ok_(done);
    return locked_(function () {
      var users = rows_('USERS');
      var u = users.filter(function (x) { return x.email === email && x.status === 'ACTIVE'; })[0];
      if (u && temp) sendTemp_(users, u, q.site);
      else if (u) {
        var token = random_();
        u.reset_hash = sha_(token); u.reset_expires = String(now_() + RESET_MS);
        write_('USERS', users);
        mail_(email, 'ตั้งรหัสผ่านใหม่', 'เปิดลิงก์นี้ภายใน 30 นาทีเพื่อตั้งรหัสผ่านใหม่ (ใช้ได้ครั้งเดียว)\n' + siteUrl_(q.site) + '#reset=' + token + '\n\nถ้าคุณไม่ได้ขอ ไม่ต้องทำอะไร');
      }
      return ok_(done);
    });
  },
  reset: function (q) {
    if (!goodPassword_(q.password)) return no_(MSG.policy);
    var h = sha_(String(q.token || ''));
    return locked_(function () {
      var users = rows_('USERS');
      var u = users.filter(function (x) { return x.reset_hash === h && Number(x.reset_expires) > now_() && x.status === 'ACTIVE'; })[0];
      if (!u) return no_(MSG.badReset);
      setPassword_(u, q.password); u.reset_hash = ''; u.reset_expires = '';
      write_('USERS', users);
      dropSessions_(u.email);
      clear_('fail:' + sha_(u.email));
      mail_(u.email, 'เปลี่ยนรหัสผ่านแล้ว', 'รหัสผ่านของคุณถูกเปลี่ยน ถ้าไม่ใช่คุณ กรุณาแจ้งผู้ดูแลระบบ');
      return ok_({ message: 'ตั้งรหัสผ่านใหม่แล้ว กรุณาเข้าสู่ระบบ' });
    });
  },
  totpStart: function (q) {
    return secured_(q, function (u) {
      if (u.totp) return no_('เปิดการยืนยันตัวตน 2 ชั้นอยู่แล้ว');
      u.totp_pending = '';
      return ok_(pendingSetup_(u));
    });
  },
  totpEnable: function (q) {
    return secured_(q, function (u, key) {
      if (u.totp || !u.totp_pending) return no_('กรุณาเริ่มตั้งค่าใหม่');
      if (!checkCode_(u, u.totp_pending, q.code)) { fail_(key); return no_(MSG.badCode); }
      enable_(u);
      dropSessions_(u.email, sha_(q.session));
      mail_(u.email, 'เปิดการยืนยันตัวตน 2 ชั้นแล้ว', 'บัญชีของคุณใช้รหัสจาก Google Authenticator แล้ว ถ้าไม่ใช่คุณ กรุณาแจ้งผู้ดูแลระบบ');
      return ok_({ message: 'เปิดการยืนยันตัวตน 2 ชั้นแล้ว' });
    }, true);
  },
  totpDisable: function (q) {
    return secured_(q, function (u, key) {
      if (needsTotp_(u)) return no_('ผู้ดูแลกำหนดให้ใช้การยืนยันตัวตน 2 ชั้น ปิดเองไม่ได้');
      if (!u.totp || !checkCode_(u, u.totp, q.code)) { fail_(key); return no_(MSG.badCode); }
      clearTotp_(u);
      mail_(u.email, 'ปิดการยืนยันตัวตน 2 ชั้นแล้ว', 'บัญชีของคุณไม่ใช้รหัส 6 หลักแล้ว ถ้าไม่ใช่คุณ กรุณาเปลี่ยนรหัสผ่านและแจ้งผู้ดูแลระบบ');
      return ok_({ message: 'ปิดการยืนยันตัวตน 2 ชั้นแล้ว' });
    });
  },
  change: function (q) {
    var me = sessionUser_(q.session);
    if (!me) return no_(MSG.session, { auth: false });
    if (me.admin) return no_('บัญชีผู้ดูแลเข้าด้วย Gmail ไม่มีรหัสผ่านให้เปลี่ยน');
    if (!goodPassword_(q.password)) return no_(MSG.policy);
    var key = 'fail:' + sha_(me.email);
    if (count_(key) >= lockPolicy_().max) return no_(lockedMessage_());
    return locked_(function () {
      var users = rows_('USERS');
      var u = users.filter(function (x) { return x.email === me.email; })[0];
      if (!same_(hash_(String(q.oldPassword || '').slice(0, 64), u.salt), u.hash)) { fail_(key); return no_('รหัสผ่านเดิมไม่ถูกต้อง'); }
      setPassword_(u, q.password); u.reset_hash = ''; u.reset_expires = '';
      write_('USERS', users);
      dropSessions_(u.email, sha_(q.session));
      mail_(u.email, 'เปลี่ยนรหัสผ่านแล้ว', 'รหัสผ่านของคุณถูกเปลี่ยน ถ้าไม่ใช่คุณ กรุณาแจ้งผู้ดูแลระบบ');
      return ok_({ message: 'เปลี่ยนรหัสผ่านแล้ว' });
    });
  }
};
function doPost(e) {
  var out;
  try {
    var body = e && e.postData && e.postData.contents;
    if (!body || body.length > 4000) throw new Error('bad request');
    var q = JSON.parse(body);
    if (!Object.prototype.hasOwnProperty.call(ACTIONS, q.action)) throw new Error('bad action');
    out = ACTIONS[q.action](q);
  } catch (err) {
    console.error(err && err.message);
    out = no_(MSG.error);
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
