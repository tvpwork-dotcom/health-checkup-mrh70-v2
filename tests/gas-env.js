// บริการ Google จำลองสำหรับรัน backend/Code.gs ในการทดสอบ (ไม่ใช่การทดสอบกับ Google จริง)
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
module.exports = function env(files = {}) {
  const state = { user: 'owner@test.local', props: {}, cache: {}, mails: [] };
  const sheets = {};
  const sheet = () => ({
    data: [], setFrozenRows() {}, clearContents() { this.data = []; },
    getDataRange() { const s = this; return { getValues: () => (s.data.length ? s.data.map((r) => r.slice()) : [['']]) }; },
    getRange(r) { const s = this; return { setNumberFormat() {}, setValues(v) { v.forEach((row, i) => { s.data[r - 1 + i] = row.slice(); }); } }; }
  });
  const ss = { getId: () => 'SS', getSheetByName: (n) => sheets[n] || null, insertSheet: (n) => (sheets[n] = sheet()) };
  const signed = (buf) => [...buf].map((b) => (b > 127 ? b - 256 : b));
  const ctx = {
    console: { error() {} }, Logger: { log() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => state.props[k] ?? null, setProperty: (k, v) => { state.props[k] = v; } }) },
    CacheService: { getScriptCache: () => ({ get: (k) => state.cache[k] ?? null, put: (k, v) => { state.cache[k] = v; }, remove: (k) => { delete state.cache[k]; } }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    SpreadsheetApp: { create: () => ss, openById: () => ss },
    Session: { getActiveUser: () => ({ getEmail: () => state.user }), getEffectiveUser: () => ({ getEmail: () => 'owner@test.local' }) },
    Utilities: {
      Charset: { UTF_8: 'utf8' }, DigestAlgorithm: { SHA_256: 'sha256' }, getUuid: () => crypto.randomUUID(), formatDate: () => '2026-12-24 10:00:00',
      computeDigest: (a, s) => signed(crypto.createHash('sha256').update(s).digest()),
      MacAlgorithm: { HMAC_SHA_1: 'sha1' },
      computeHmacSignature: (alg, v, k) => signed(crypto.createHmac(alg, Buffer.from(k.map((b) => b & 255))).update(Buffer.from(v.map((b) => b & 255))).digest()),
      computeHmacSha256Signature: (v, k) => signed(crypto.createHmac('sha256', k).update(v).digest())
    },
    MailApp: { sendEmail: (to, subject, body) => state.mails.push({ to, subject, body }) },
    UrlFetchApp: { fetch: (url) => { const f = Object.keys(files).find((k) => url.endsWith(k)); return { getResponseCode: () => (f ? 200 : 404), getContentText: () => files[f] }; } },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ text: t, setMimeType() { return this; } }) },
    HtmlService: { createHtmlOutput: (h) => ({ h, setTitle() { return this; } }), createHtmlOutputFromFile: (n) => ({ file: n, setTitle() { return this; }, addMetaTag() { return this; } }) }
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../backend/Code.gs'), 'utf8'), ctx);
  ctx.setup();
  const call = (q) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(q) } }).text);
  return { ctx, state, sheets, call };
};
