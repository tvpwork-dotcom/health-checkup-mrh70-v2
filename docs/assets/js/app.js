/* ส่วนที่แก้ได้ของแม่แบบ dashboard-tabs-template: SITE, loadData, DATE_FILTER, TABS */
var SITE = {
  title:   'Dashboard กำกับติดตาม HEALTH CHECKUP 2570 อำเภอแม่สะเรียง Version2',
  kicker:  'MAE SARIANG | Health Checkup Monitor',
  icon:    'fa-heart-pulse',
  credit:  'พัฒนาโดย กลุ่มงานประกันสุขภาพยุทธศาสตร์ โรงพยาบาลแม่สะเรียง',
  source:  'ยอดลงทะเบียนจริง (หักยกเลิกแล้ว) · แหล่งข้อมูลผลงาน: Doctor Assist กระทรวงสาธารณสุข',
  tagline: 'อำเภอแม่สะเรียง (ฐาน) · หน่วย: คน · ความครอบคลุม = ผลงานลงทะเบียน ÷ เป้าหมาย (30% ของประชากร) · เขตเวลา Asia/Bangkok',
  version: '1.47.0'
};
/* เงื่อนไขมุมขวาบน */
var CONDITIONS = ['อัปเดตข้อมูลอย่างน้อยวันละ 1 ครั้ง เวลาประมาณ 11.30 น.', 'ยืนยันตัวตนแบบ 2 ขั้นตอน (2FA) OTP โดย Google Authenticator',
  'แหล่งข้อมูลผลงาน: Doctor Assist กระทรวงสาธารณสุข', 'แหล่งข้อมูล เป้าหมาย Person: HDC · Type 1, 3 · Nation = 099 · ตัดข้อมูลคนตายออก · ข้อมูล ณ พฤศจิกายน 2569'];
/* บรรทัดอ้างอิง: รูปตาราง/กราฟ Excel CSV และคัดลอก ใช้ครบ 4 บรรทัด
 * อินโฟกราฟิกยกสองบรรทัดแรกไปไว้ที่หัว และท้ายหน้าเว็บเหลือสองบรรทัดหลัง จะได้ไม่ซ้ำกัน */
window.EXPORT_SOURCES = ['แหล่งข้อมูลผลงาน: Doctor Assist กระทรวงสาธารณสุข', 'ยอดลงทะเบียนจริง (หักยกเลิกแล้ว)',
  'แหล่งข้อมูล เป้าหมาย Person: HDC · Type 1, 3 · Nation = 099 · ตัดข้อมูลคนตายออก · ข้อมูล ณ พฤศจิกายน 2569', 'พัฒนาโดย กลุ่มงานประกันสุขภาพยุทธศาสตร์ โรงพยาบาลแม่สะเรียง'];
document.addEventListener('DOMContentLoaded', function () { // โครงกลางเขียนท้ายหน้าเอง จึงเขียนทับหลังโหลดครบ
  var foot = document.getElementById('footer');
  if (foot) foot.innerHTML = window.EXPORT_SOURCES.slice(2).map(function (s) { return '<div' + (/Person:/.test(s) ? ' class="person-src"' : '') + '>' + s + '</div>'; }).join('');
  // หน้าที่ไม่ได้ใช้ข้อมูลประชากรจาก Person: HDC ซ่อนบรรทัดอ้างอิงนั้น ทั้งท้ายหน้าและกล่องเงื่อนไข
  var content = document.getElementById('content');
  if (!content) return;
  var cite = function () { document.documentElement.classList.toggle('no-person', !/เป้าหมาย|ครอบคลุม|ประชากร/.test(content.textContent)); };
  new MutationObserver(cite).observe(content, { childList: true, subtree: true });
  cite();
});
(function () { // โครงกลางห้ามแก้ จึงเติมกล่องใต้กล่องเวอร์ชันจากที่นี่
  var meta = document.getElementById('meta');
  if (!meta) return;
  var side = document.createElement('div'), box = document.createElement('div'), css = document.createElement('style');
  css.textContent = '.no-person .person-src{display:none}.header-side{display:flex;flex-direction:column;gap:6px;flex:0 1 480px}.metabox.condbox{line-height:1.45;font-size:.74rem;padding:6px 14px}.condbox strong{color:var(--text-dark)}.condbox ul{margin:2px 0 0;padding-left:16px}#igShot:not(.ig-export) .ig-foot{display:none}@media(max-width:760px){.header-side{flex:none;width:100%}}';
  side.className = 'header-side';
  box.className = 'metabox condbox';
  box.setAttribute('aria-label', 'เงื่อนไข');
  box.innerHTML = '<strong>เงื่อนไข</strong><ul>' + CONDITIONS.map(function (c) { return '<li' + (/Person:/.test(c) ? ' class="person-src"' : '') + '>' + c + '</li>'; }).join('') + '</ul>';
  document.head.appendChild(css);
  meta.parentNode.insertBefore(side, meta);
  side.appendChild(meta);
  side.appendChild(box);
})();
var DATE_FILTER = true;
var BASE = 'แม่สะเรียง';
var F = { status: 'active', unit: '', utype: '', gender: '', age: -1, ttype: '13', district: '' };
var SEL = { grain: '', week: '', month: '', quarter: '', half: '' };

async function fetchJson(url) {
  var ctl = new AbortController(), timer = setTimeout(function () { ctl.abort(); }, 15000);
  try {
    var res = await fetch(url, { cache: 'no-store', signal: ctl.signal });
    if (!res.ok) throw new Error(res.status + ' ' + url);
    return await res.json();
  } finally { clearTimeout(timer); }
}
/* ปิดทีละแท็บตามหลังบ้าน (site-gate.js ให้ window.MSTabs) ผู้ดูแลเห็นครบ โดยมีป้าย "ปิดอยู่" */
var TABSTATE = { hidden: [], preview: [], has: function () { return false; } };
function closedTo(list, id) { return list.indexOf(id) >= 0 || list.indexOf(id.split('/')[0]) >= 0; }
/* แท็บที่ต้อง log in (login_tabs ในไฟล์สถานะ) คนที่ยังไม่เข้าสู่ระบบเห็นการ์ดนี้แทนเนื้อหา */
function lockedPage(el) {
  var box = add(el, 'state-box', '');
  box.innerHTML = '<i class="fa-solid fa-lock"></i> หน้านี้สำหรับสมาชิก กรุณาเข้าสู่ระบบ<br><button type="button" class="btn btn-soft" id="tab-login"><i class="fa-solid fa-right-to-bracket"></i> เข้าสู่ระบบ</button>';
  box.querySelector('button').onclick = function () { if (window.MSAuth) MSAuth.open(); };
}
function pruneTabs() {
  for (var i = TABS.length - 1; i >= 0; i--) {
    var tab = TABS[i];
    tab.pages = tab.pages.filter(function (p) { return !TABSTATE.has(tab.id + '/' + p.id); });
    if (!tab.pages.length) TABS.splice(i, 1);
  }
  if (!TABS.length) TABS.push({ id: 'none', title: '', sub: '', icon: '', pages: [{ id: 'none', title: '', noDates: true,
    render: function (el) { add(el, 'state-box', 'ยังไม่มีแท็บที่เปิดให้ดู'); } }] });
  TABS.forEach(function (tab) {
    tab.pages.forEach(function (p) {
      if (TABSTATE.needsLogin && TABSTATE.needsLogin(tab.id + '/' + p.id)) { p.render = lockedPage; p.noDates = true; }
    });
  });
  if (TABSTATE.member && window.MSAuth) MSAuth.buttons(TABSTATE.admin, TABSTATE.member.name);
  var h = location.hash.slice(1); // ลิงก์ตรงไปแท็บที่ปิด: โครงกลางแสดงแท็บแรกที่เปิดอยู่ ล้างที่อยู่ให้ตรงกัน
  if (h && TABSTATE.has(h)) history.replaceState(null, '', location.pathname + location.search);
}

/** เวลาเผยแพร่ของชุดข้อมูลในฐานข้อมูลกลาง */
function dataTime(ds) { return Date.parse((ds && (ds.published_at || ds.fetched_at)) || '') || 0; }
/** เวลาที่แสดงทุกจุด = เวลาที่ดึงข้อมูลจากต้นทาง (ส่วน dataTime ใช้ตรวจว่ามีชุดเผยแพร่ใหม่) */
function shownAt(ds) { return ds.fetched_at || ds.published_at; }
/** อ่านทุกแหล่งพร้อมกันแล้วใช้ชุดที่ใหม่ที่สุด (?t= กันสำเนาค้างในแคชของโฮสต์) */
async function latestSummary() {
  var t = '?t=' + Math.floor(Date.now() / 60000);
  var got = await Promise.all(window.DASHBOARD_CONFIG.dataUrls.map(function (u) {
    return fetchJson(u + t).catch(function (e) { console.warn(e.message); return null; });
  }));
  return got.filter(Boolean).sort(function (a, b) { return dataTime(b) - dataTime(a); })[0] || null;
}

/* ฐานข้อมูลกลางเปลี่ยน หน้าที่เปิดค้างไว้อัปเดตเองโดยไม่ต้องกดโหลดใหม่ */
var REFRESH_MS = 60000, refreshing = false;
async function refreshIfNew() {
  if (refreshing || document.hidden || document.getElementById('au') || !window.DATA) return;
  refreshing = true;
  try {
    var seen = await latestSummary();
    if (dataTime(seen) <= dataTime(DATA && DATA.ds)) return;
    var next = await loadData();
    if (!next || dataTime(next.ds) <= dataTime(DATA.ds)) return;
    var y = window.scrollY;
    DATA = next;
    var meta = document.querySelector('#meta b');
    if (meta) meta.textContent = next.updatedAt;
    render();
    window.scrollTo(0, y);
  } catch (e) { console.warn(e.message); } finally { refreshing = false; }
}
setInterval(refreshIfNew, REFRESH_MS);
document.addEventListener('visibilitychange', refreshIfNew);

async function loadData() {
  if (window.MSTabs) { TABSTATE = await window.MSTabs; pruneTabs(); }
  var cfg = window.DASHBOARD_CONFIG, ds = null;
  if (window.MSAuth && await MSAuth.required()) {
    var r = await MSAuth.data();
    return { ds: r.summary, tg: r.target, dates: r.summary.dates, updatedAt: HCCore.thaiDateTime(shownAt(r.summary)), updatedIso: shownAt(r.summary) };
  }
  ds = await latestSummary();
  if (!ds) return null;
  var tg = null;
  try { tg = await fetchJson(cfg.targetUrl); } catch (e) { console.warn(e.message); }
  return { ds: ds, tg: tg, dates: ds.dates, updatedAt: HCCore.thaiDateTime(shownAt(ds)), updatedIso: shownAt(ds) };
}

/* ---------- ขอบเขตข้อมูล ---------- */
var STATUS_OPT = [['active', 'ลงทะเบียนจริง'], ['total', 'ก่อนหักยกเลิก'], ['cancelled', 'ยกเลิก']];
function pctOf(a, b) { var p = HCCore.pct(a, b); return p === null ? null : Math.round(p * 100) / 100; }
function districtNames() { return F.district && F.district !== BASE ? [BASE, F.district] : F.district === BASE ? [BASE] : [BASE].concat(HCCore.DISTRICTS.filter(function (d) { return d !== BASE; })); }
function unitsOf(data, district) {
  return data.ds.units.filter(function (u) { return u.district === district && (!F.utype || u.type === F.utype); });
}
function targetUnits(data, district, code) {
  if (!data.tg) return [];
  return Object.keys(data.tg.units).filter(function (c) {
    var u = data.tg.units[c];
    return (!district || u.district === district) && (!code || c === code) && (!F.utype || u.type === F.utype);
  }).map(function (c) { return data.tg.units[c]; });
}
function pop(list, over) { return MSCalc.target(list, Object.assign({ type: F.ttype, gender: F.gender, age: F.age }, over || {})); }
/** เป้าหมาย 30% ของประชากร ใช้เป็นตัวหารความครอบคลุมทุกจุด */
function tgt(list, over) { return MSCalc.goal(pop(list, over)); }
var GOAL = 'เป้าหมาย ' + MSCalc.GOAL_PCT + '%';
/** หน่วยเดียว หรือผลรวมของอำเภอ พร้อมเป้าหมาย */
function scope(data, district, code) {
  var list = unitsOf(data, district).filter(function (u) { return !code || u.code === code; });
  var e = HCCore.aggregate(district, 'district', 'อำเภอ' + district, list);
  return { name: code ? (list[0] ? list[0].name : code) : 'อำเภอ' + district, e: e, tg: targetUnits(data, district, code) };
}
function msScope(data) { return scope(data, BASE, F.unit); }
function msUnits(data) { return unitsOf(data, BASE).filter(function (u) { return !F.unit || u.code === F.unit; }); }
function filterObj(data, range) {
  var i0 = range ? data.dates.indexOf(range.from) : 0, i1 = range ? data.dates.indexOf(range.to) : data.dates.length - 1;
  return { i0: i0, i1: i1, status: F.status, age: F.age, gender: F.gender };
}
function valueOf(data, e, f) { return HCCore.value(e, data.ds, f); }
function statusLabel() { return STATUS_OPT.filter(function (s) { return s[0] === F.status; })[0][1]; }

/* ---------- ตัวกรองหลายมิติ ---------- */
function select(bar, label, value, options, onChange) {
  var wrap = document.createElement('label');
  wrap.className = 'fx';
  wrap.innerHTML = '<span class="flabel">' + esc(label) + '</span><select>' + options.map(function (o) {
    return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(value) ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
  }).join('') + '</select>';
  wrap.lastChild.onchange = function () { onChange(this.value); render(); };
  bar.appendChild(wrap);
}
function filters(el, data, keys) {
  var bar = add(el, 'filterbar');
  bar.setAttribute('aria-label', 'ตัวกรองหลายมิติ');
  var all = {
    status: function () { select(bar, 'สถานะ', F.status, STATUS_OPT, function (v) { F.status = v; }); },
    utype: function () {
      var types = data.ds.units.map(function (u) { return u.type; }).filter(function (t, i, a) { return a.indexOf(t) === i; }).sort();
      select(bar, 'ประเภทหน่วย', F.utype, [['', 'ทุกประเภท']].concat(types.map(function (t) { return [t, t]; })), function (v) { F.utype = v; F.unit = ''; });
    },
    unit: function () {
      select(bar, 'หน่วยบริการ', F.unit, [['', 'ทั้งอำเภอแม่สะเรียง']].concat(unitsOf(data, BASE).map(function (u) { return [u.code, u.name]; })), function (v) { F.unit = v; });
    },
    district: function () {
      select(bar, 'อำเภอที่เปรียบเทียบ', F.district, [['', 'ทุกอำเภอ']].concat(HCCore.DISTRICTS.map(function (d) { return [d, d]; })), function (v) { F.district = v; });
    },
    ttype: function () { select(bar, 'ฐานประชากร', F.ttype, [['13', 'Type 1 + 3'], ['1', 'Type 1'], ['3', 'Type 3']], function (v) { F.ttype = v; }); },
    gender: function () { select(bar, 'เพศ', F.gender, [['', 'ทุกเพศ'], ['male', 'ชาย'], ['female', 'หญิง']], function (v) { F.gender = v; if (v) F.age = -1; }); },
    age: function () {
      select(bar, 'กลุ่มอายุ', F.age, [[-1, 'ทุกกลุ่มอายุ']].concat(HCCore.AGES.map(function (a, i) { return [i, a + ' ปี']; })), function (v) { F.age = Number(v); if (F.age >= 0) F.gender = ''; });
    }
  };
  keys.forEach(function (k) { all[k](); });
  var b = document.createElement('button');
  b.type = 'button'; b.className = 'btn btn-soft'; b.innerHTML = '<i class="fa-solid fa-rotate-left"></i> คืนค่าตัวกรอง';
  b.onclick = function () { F = { status: 'active', unit: '', utype: '', gender: '', age: -1, ttype: '13', district: '' }; PICK.from = PICK.to = null; render(); };
  bar.appendChild(b);
}
/** ตัวกรองที่หน้านี้ไม่มี ต้องไม่มีผลค้างมาจากหน้าอื่น */
function only(keys) {
  if (keys.indexOf('gender') < 0) F.gender = '';
  if (keys.indexOf('age') < 0) F.age = -1;
  if (keys.indexOf('unit') < 0) F.unit = '';
  if (keys.indexOf('district') < 0) F.district = '';
}
function begin(el, data, keys) { only(keys); filters(el, data, keys); }
function note(el, lines) {
  lines = lines.filter(Boolean);
  if (lines.length) add(el, 'note', lines.map(function (t) { return '<div><i class="fa-solid fa-circle-info"></i> ' + esc(t) + '</div>'; }).join(''));
}
function notes(el, data, f, extra) {
  var lim = HCCore.filterLimits(data.ds, f);
  var missing = msUnits(data).filter(function (u) { return !u.in_source; }).map(function (u) {
    var t = tgt(targetUnits(data, BASE, u.code));
    return u.name + ' ไม่ปรากฏในต้นทาง แสดงผลงานเป็น N/A' + (t === null ? '' : ' (' + GOAL + ' = ' + fmt(t) + ' คน ยังนับรวมในเป้าหมายอำเภอ)');
  });
  note(el, [!data.tg && 'โหลดไฟล์เป้าหมายไม่ได้ ความครอบคลุมแสดง N/A', !lim.ok && 'N/A: ' + lim.reason]
    .concat(missing, extra || []));
}
/* ---------- กราฟสีสัน ---------- */
var VIVID = ['#2563EB', '#F97316', '#10B981', '#E11D74', '#8B5CF6', '#06B6D4', '#EAB308', '#DC2626', '#4F46E5', '#65A30D', '#C026D3', '#0D9488']; // สีสดชุดเดียวกับเว็บจังหวัด
var BASE_COLOR = '#F97316';
/** กราฟของแม่แบบ แล้วแต่งสี: แท่งชุดเดียวใช้สีต่างกันทุกแท่ง ถ้าแกนเป็นอำเภอ แม่สะเรียงเป็นสีส้มเข้มมีขอบ อำเภออื่นสีอ่อน */
function analysisOf(o) {
  var lines = [];
  o.sets.forEach(function (d) {
    var text = d.label + ' ' + (o.name || '');
    var unit = o.unit || (/จุด/.test(d.label) ? 'จุด' : /ร้อยละ|%/.test(d.label) ? '%' : 'คน');
    var found = MSCalc.analyze(o.labels, d.data, { unit: unit, time: o.time, cumulative: o.cumulative, diff: o.diff || /diff/.test(text), base: BASE });
    if (o.sets.length > 2) found = found.slice(0, 1);
    if (d.noSum) found = found.filter(function (t) { return !/^รวม /.test(t); }); // เป้าหมายรายหน่วยปัดเศษแล้ว ผลรวมจะคลาดจากเป้าหมายอำเภอ
    found.forEach(function (t) { lines.push(o.sets.length > 1 ? d.label + ' · ' + t : t); });
  });
  return lines;
}
function analysisBox(el, lines) {
  add(el, 'analysis', '<b>วิเคราะห์ข้อมูล</b><ul>' + lines.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>');
}
/** กราฟเปรียบเทียบ (หน่วยบริการ/อำเภอ) เรียงจากมากไปน้อย ซ้ายสุดคือสูงสุด N/A อยู่ท้าย
 * แกนเวลาและแกนกลุ่มอายุคงลำดับตามธรรมชาติ; หลายชุดเรียงตาม o.key ถ้าไม่ระบุใช้ผลรวมทุกชุด */
function ranked(o) {
  var labels = o.labels || [];
  if (o.time || labels.every(function (l) { return HCCore.AGES.indexOf(String(l).replace(/ ปี$/, '')) >= 0; })) return o;
  var score = labels.map(function (_, i) {
    var values = (o.key === undefined ? o.sets : [o.sets[o.key]]).map(function (d) { return d.data[i]; }).filter(has);
    return values.length ? values.reduce(function (x, y) { return x + y; }, 0) : -Infinity;
  });
  var order = labels.map(function (_, i) { return i; }).sort(function (a, b) { return score[a] === score[b] ? a - b : score[b] - score[a]; });
  var pick = function (list) { return order.map(function (i) { return list[i]; }); };
  return Object.assign({}, o, { labels: pick(labels), sets: o.sets.map(function (d) { return Object.assign({}, d, { data: pick(d.data) }); }) });
}
/** แท่งไล่เฉดจากบนลงล่าง สีเดิมรายแท่งหรือรายชุด (สีโปร่งที่กำหนดไว้แล้วใช้ตามเดิม) */
function shaded(colors) {
  return function (ctx) {
    var i = ctx.dataIndex, hex = Array.isArray(colors) ? colors[(i || 0) % colors.length] : colors, area = ctx.chart.chartArea;
    if (!area || i === undefined || !/^#[0-9a-f]{6}$/i.test(hex)) return hex;
    var g = ctx.chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
    g.addColorStop(0, hex); g.addColorStop(1, hex + 'E6');
    return g;
  };
}
/** กราฟเป้าหมายเทียบผลงาน: แท่งคู่สีสดตัดกันชัด (เป้าหมาย น้ำเงิน / ผลงาน ส้ม) ป้ายผลงานมีร้อยละ */
function targetStyle(c) {
  if (!c) return;
  var goal = c.data.datasets[0], done = c.data.datasets[1];
  var roomy = function (ctx) { return ctx.chart.width > 600 && has(ctx.dataset.data[ctx.dataIndex]); }; // จอแคบดูค่าจากตารางและแถบด้านล่าง
  Object.assign(goal, { backgroundColor: shaded('#2563EB'), datalabels: { display: roomy, anchor: 'end', align: 'top', color: '#1E3A8A', font: { size: 11, weight: '800' } } });
  Object.assign(done, { backgroundColor: shaded('#F97316'), datalabels: { display: roomy, anchor: 'end', align: 'top', color: '#9A3412', textAlign: 'center', font: { size: 11, weight: '800' }, formatter: function (v, ctx) {
    var p = pctOf(v, ctx.chart.data.datasets[0].data[ctx.dataIndex]);
    return fmt(v) + (p === null ? '' : '\n' + fmt(p) + '%');
  } } });
  c.update();
}
/** คำอธิบายความยาวแถบ ต้องตรงกับสเกลที่ rankList ใช้ */
function fullBar(values) {
  var max = Math.max.apply(null, [100].concat(values.filter(has)));
  return 'แถบเต็มเท่ากับ ' + (max > 100 ? 'ค่าสูงสุด ' + fmt(max) + '%' : '100%') + ' ของ' + GOAL;
}
/** อันดับความครอบคลุมรายหน่วย: แถบความยาวเทียบกับ 100% ของเป้าหมาย (เกินเป้าใช้ค่าสูงสุดเป็นเต็มแถบ) */
function rankList(el, rows, keepOrder) {
  var max = Math.max.apply(null, [100].concat(rows.map(function (r) { return r[4] || 0; })));
  add(el, '', '<ol class="rank">' + rows.map(function (r, i) {
    return '<li' + (keepOrder ? ' class="plain"' : '') + '><span class="no">' + (keepOrder ? '●' : i + 1) + '</span><span class="who"><b>' + esc(r[0]) + '</b><small>' + esc(statusLabel()) + ' ' + esc(has(r[3]) ? fmt(r[3]) : 'N/A') + ' จาก' + GOAL + ' ' + esc(has(r[2]) ? fmt(r[2]) : 'N/A') + ' คน</small></span>' +
      '<span class="track"><span class="fill" style="background:' + colorOf(r[0], i) + ';width:' + (has(r[4]) && r[4] > 0 ? Math.max(1, r[4] / max * 100).toFixed(2) : 0) + '%"></span></span><span class="pc">' + (has(r[4]) ? esc(fmt(r[4])) + '%' : 'N/A') + '</span></li>';
  }).join('') + '</ol>');
}
/** สีประจำหน่วยบริการ/อำเภอ ผูกกับตัวตน ไม่เปลี่ยนตามอันดับหรือตัวกรอง; ป้ายอื่นใช้สีตามตำแหน่ง */
function colorOf(label, i) {
  var names = window.DATA && DATA.ds ? DATA.ds.units.filter(function (u) { return u.district === BASE; }).map(function (u) { return u.name; }) : [];
  var k = names.indexOf(label);
  if (k < 0) k = HCCore.DISTRICTS.indexOf(label);
  return VIVID[(k < 0 ? i : k) % VIVID.length];
}
function viz(body, o) {
  o = ranked(o);
  o.analysis = analysisOf(o);
  var before = CHARTS.length;
  chart(body, o);
  if (CHARTS.length === before) return null;
  var c = CHARTS[CHARTS.length - 1], sets = c.data.datasets, labels = c.data.labels;
  var color = labels.map(colorOf);
  var base = labels.indexOf(BASE);
  if (base >= 0) color = color.map(function (x, i) { return i === base ? BASE_COLOR : x; });
  if (c.config.type === 'line') {
    sets.forEach(function (d) {
      var hex = sets.length > 1 ? d.borderColor : '#8B5CF6';
      d.borderColor = hex; d.backgroundColor = hex + '33'; d.fill = sets.length === 1;
      d.pointBackgroundColor = sets.length > 1 ? hex : color; d.pointBorderColor = '#fff'; d.pointBorderWidth = 2; d.pointRadius = 6;
    });
  } else if (sets.length === 1) {
    sets[0].backgroundColor = color;
    if (base >= 0) { sets[0].borderColor = '#7C2D12'; sets[0].borderWidth = labels.map(function (_, i) { return i === base ? 3 : 0; }); }
  }
  if (c.config.type !== 'line') sets.forEach(function (d) { d.backgroundColor = shaded(d.backgroundColor); });
  if (base >= 0) c.options.scales.x = { ticks: {
    callback: function (_, i) { return i === base ? '★ ' + BASE : labels[i]; },
    color: function (t) { return t.index === base ? '#C2410C' : '#475569'; },
    font: function (t) { return { weight: t.index === base ? '800' : '400' }; } } };
  c.update();
  return c;
}
function summaryKpis(el, data, f) {
  var s = msScope(data), v = valueOf(data, s.e, f), t = tgt(s.tg);
  var all = HCCore.parts(s.e, data.ds, f);
  kpis(el, [
    { title: statusLabel() + ' · ' + s.name, value: v, unit: 'คน', icon: 'fa-user-check' },
    { title: 'ประชากรทั้งหมด', value: pop(s.tg), unit: 'คน', icon: 'fa-people-group' },
    { title: GOAL + ' ของประชากร', value: t, unit: 'คน', icon: 'fa-flag-checkered' },
    { title: 'ความครอบคลุม', value: pctOf(v, t), unit: 'ร้อยละ', icon: 'fa-bullseye', pct: pctOf(v, t) },
    { title: 'ยกเลิก', value: all ? all.cancelled : null, unit: 'คน', icon: 'fa-user-xmark' }
  ]);
  var lines = [has(v) && has(t) ? s.name + ' ' + statusLabel() + ' ' + fmt(v) + ' คน จาก' + GOAL + ' ' + fmt(t) + ' คน คิดเป็นร้อยละ ' + fmt(pctOf(v, t)) + (v < t ? ' ยังห่างจากเป้าหมาย ' + fmt(t - v) + ' คน' : ' ถึงเป้าหมายแล้ว') : s.name + ': ไม่มีข้อมูลสำหรับคำนวณความครอบคลุม (N/A)'];
  if (all && has(all.cancelled) && all.total > 0) lines.push('ยกเลิก ' + fmt(all.cancelled) + ' คน จากยอดก่อนหักยกเลิก ' + fmt(all.total) + ' คน คิดเป็นร้อยละ ' + fmt(pctOf(all.cancelled, all.total)));
  analysisBox(add(el, 'card'), lines);
}

/* ---------- ภาพรวม ---------- */
/** อินโฟกราฟิกสรุป: ทั้งอำเภอ ยอดลงทะเบียนจริงสะสมล่าสุด ไม่ขึ้นกับตัวกรอง (อายุ/เพศต้นทางไม่แยกรายวัน) */
function infoCard(el, data) {
  var ds = data.ds, last = ds.dates.length - 1, at = ds.fetched_at || ds.published_at;
  var minus = function (a, b) { return has(a) && has(b) ? a - b : null; };
  var list = ds.units.filter(function (u) { return u.district === BASE; });
  var targets = function (code) {
    if (!data.tg) return [];
    return Object.keys(data.tg.units).filter(function (c) { return data.tg.units[c].district === BASE && (!code || c === code); }).map(function (c) { return data.tg.units[c]; });
  };
  var sum = function (e, code) {
    var x = { cum: null, day: null, male: null, female: null, other: null, goal: MSCalc.goal(MSCalc.target(targets(code), { type: '13', gender: '', age: -1 })) };
    if (e && e.in_source) {
      x.cum = minus(e.total, e.cancelled); x.male = minus(e.male, e.male_c); x.female = minus(e.female, e.female_c);
      x.day = e.d && e.dc ? minus(e.d[last], e.dc[last]) : null;
      x.other = has(x.cum) && has(x.male) && has(x.female) ? x.cum - x.male - x.female : null;
    }
    x.cov = pctOf(x.cum, x.goal);
    return x;
  };
  var base = HCCore.aggregate(BASE, 'district', 'อำเภอ' + BASE, list), t = sum(base);
  var rows = list.map(function (u) { return { u: u, x: sum(u, u.code) }; }).sort(function (a, b) {
    return (has(b.x.cum) ? b.x.cum : -1) - (has(a.x.cum) ? a.x.cum : -1) || (a.u.code < b.u.code ? -1 : 1);
  });
  var ages = HCCore.AGES.map(function (label, i) { return { label: label === '60+' ? '60 ปีขึ้นไป' : label + ' ปี', value: base.age && base.age_c ? minus(base.age[i], base.age_c[i]) : null }; });
  var other = rows.some(function (r) { return r.x.other > 0; });
  var isToday = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10) === ds.dates[last];
  var span = HCCore.thaiDate(ds.dates[0]) + ' – ' + HCCore.thaiDate(ds.dates[last]);
  var columns = ['สะสม (คน)', (isToday ? 'วันนี้' : 'วันล่าสุด') + ' (คน)', 'ชาย (คน)', 'หญิง (คน)'].concat(other ? ['ไม่ระบุเพศ (คน)'] : [], [GOAL + ' (คน)', 'ครอบคลุม (%)']);
  var raw = function (x) { return [x.cum, x.day, x.male, x.female].concat(other ? [x.other] : [], [x.goal, x.cov]); };
  var shown = function (x) { var v = raw(x); v[v.length - 1] = has(x.cov) ? fmt(x.cov) + '%' : null; return v; };
  var wrap = add(el, 'ig-grid');
  el.insertBefore(wrap, el.firstChild); // อยู่บนสุดของแท็บ เหนือแถบช่วงวันที่
  var tools = add(wrap, 'tools', '<button type="button" class="btn btn-soft ig-png"><i class="fa-solid fa-image"></i> บันทึกเป็นรูปภาพ</button> <button type="button" class="btn btn-xlsx ig-xlsx"><i class="fa-solid fa-file-excel"></i> ส่งออกข้อมูลสรุป</button>');
  add(wrap, '', window.HCInfographic.render({
    network: 'เครือข่ายบริการสุขภาพอำเภอแม่สะเรียง', title: 'รายงานความก้าวหน้า', subtitle: 'ลงทะเบียนตรวจสุขภาพ', highlight: 'ของขวัญปีใหม่',
    asOf: window.HCInfographic.asOf(at),
    cum: { label: 'ยอดสะสมทั้งหมด', value: t.cum, note: GOAL + ' ' + fmt(t.goal) + ' คน · ครอบคลุม ' + (has(t.cov) ? fmt(t.cov) + '%' : 'N/A') },
    day: { label: isToday ? 'ยอดวันนี้' : 'ยอดวันล่าสุดของข้อมูล', value: t.day, note: ds.partial_date === ds.dates[last] ? '' : HCCore.thaiDate(ds.dates[last]) }, // เวลาข้อมูลของวันนี้อยู่ที่หัวรายงานแล้ว
    sex: { male: t.male, female: t.female, other: t.other },
    ages: ages,
    table: { title: 'ข้อมูลแยกตามสถานบริการ', columns: columns, rows: rows.map(function (r) { return { name: r.u.name, hospital: r.u.type === 'โรงพยาบาล', cells: shown(r.x) }; }), total: shown(t) },
    lead: [window.EXPORT_SOURCES[1], window.EXPORT_SOURCES[0]], // ขึ้นหัวรายงานแล้ว ท้ายรูปจึงเหลือเฉพาะบรรทัดที่ไม่ซ้ำ
    refs: window.EXPORT_SOURCES.slice(2),
    foot: []
  }));
  tools.querySelector('.ig-png').onclick = function () { window.HCInfographic.savePng('igShot', 'summary-maesariang-' + ds.dates[last] + '.png'); };
  tools.querySelector('.ig-xlsx').onclick = function () {
    xlsx([['สถานบริการ'].concat(columns)].concat(rows.map(function (r) { return [r.u.name].concat(raw(r.x)); }), [['ยอดรวม'].concat(raw(t))], [[]], [['กลุ่มอายุ', 'ลงทะเบียนจริง (คน)']],
      ages.map(function (g) { return [g.label, g.value]; })), 'summary-maesariang-' + ds.dates[last]);
  };
  var lines = [];
  var withAge = ages.filter(function (g) { return has(g.value); });
  if (withAge.length && has(t.cum) && t.cum > 0) {
    var top = withAge.reduce(function (a, b) { return b.value > a.value ? b : a; });
    lines.push('กลุ่มอายุที่ลงทะเบียนมากที่สุดคือ ' + top.label + ' ' + fmt(top.value) + ' คน คิดเป็นร้อยละ ' + fmt(pctOf(top.value, t.cum)) + ' ของยอดสะสม');
    if (has(t.female)) lines.push('เพศหญิงคิดเป็นร้อยละ ' + fmt(pctOf(t.female, t.cum)) + ' ของยอดสะสม');
  }
  var covered = rows.filter(function (r) { return has(r.x.cov); }).sort(function (a, b) { return b.x.cov - a.x.cov; });
  if (covered.length > 1) lines.push('ความครอบคลุมรายหน่วยสูงสุด ' + covered[0].u.name + ' ร้อยละ ' + fmt(covered[0].x.cov) + ' ต่ำสุด ' + covered[covered.length - 1].u.name + ' ร้อยละ ' + fmt(covered[covered.length - 1].x.cov));
  if (lines.length) analysisBox(add(wrap, 'card'), lines);
}
/** ภาพรวมกลุ่มอายุ: ยอดสะสมทั้งหมดของข้อมูล (ต้นทางไม่มีอายุแยกรายวัน จึงไม่กรองช่วงวันที่) เป้าหมาย 30% Type 1 + 3 แยกช่วงอายุเดียวกัน */
function ageModel(data) {
  var goalOf = function (list, age) { return MSCalc.goal(MSCalc.target(list, { type: '13', gender: '', age: age })); };
  F = { status: 'active', unit: '', utype: '', gender: '', age: -1, ttype: '13', district: '' };
  var all = targetUnits(data, BASE);
  return {
    network: 'เครือข่ายบริการสุขภาพอำเภอแม่สะเรียง', system: 'Dashboard กำกับติดตาม HEALTH CHECKUP 2570',
    title: 'ผลการลงทะเบียนตามกลุ่มอายุ', highlight: 'รายหน่วยบริการ',
    lead: [window.EXPORT_SOURCES[1], window.EXPORT_SOURCES[0]], refs: window.EXPORT_SOURCES.slice(2),
    asOf: window.HCInfographic.asOf(shownAt(data.ds)), ages: HCCore.AGES,
    rows: msUnits(data).map(function (u) {
      var list = targetUnits(data, BASE, u.code);
      var counts = u.in_source ? u.age.map(function (v, i) { return v - u.age_c[i]; }) : null;
      return { name: u.name, counts: counts, total: counts && counts.reduce(function (x, y) { return x + y; }, 0),
        goals: HCCore.AGES.map(function (_, i) { return tgt0(list, i, goalOf); }), goal: tgt0(list, -1, goalOf) };
    }),
    goals: HCCore.AGES.map(function (_, i) { return tgt0(all, i, goalOf); }), goal: tgt0(all, -1, goalOf)
  };
}
/** กลุ่มอายุแยกประเภทหน่วยบริการ: รวมจากรายหน่วยชุดเดียวกับหน้ากลุ่มอายุ */
function ageTypeModel(data) {
  var m = ageModel(data), units = msUnits(data);
  var goalOf = function (list, age) { return MSCalc.goal(MSCalc.target(list, { type: '13', gender: '', age: age })); };
  var names = units.map(function (u) { return u.type; }).filter(function (t, i, a) { return a.indexOf(t) === i; })
    .sort(function (a, b) { return (a === 'โรงพยาบาล') - (b === 'โรงพยาบาล'); });
  m.types = names.map(function (type) {
    var mine = units.filter(function (u) { return u.type === type; });
    var known = mine.filter(function (u) { return u.in_source; });
    var list = [].concat.apply([], mine.map(function (u) { return targetUnits(data, BASE, u.code); }));
    var counts = known.length ? HCCore.AGES.map(function (_, i) { return known.reduce(function (x, u) { return x + u.age[i] - u.age_c[i]; }, 0); }) : null;
    return { name: type, units: mine.length, missing: mine.filter(function (u) { return !u.in_source; }).map(function (u) { return u.name; }),
      counts: counts, total: counts && counts.reduce(function (x, y) { return x + y; }, 0),
      goals: HCCore.AGES.map(function (_, i) { return tgt0(list, i, goalOf); }), goal: tgt0(list, -1, goalOf) };
  });
  m.title = 'ผลการลงทะเบียนตามกลุ่มอายุ'; m.highlight = 'แยกประเภทหน่วยบริการ';
  return m;
}
function ageTypeOverview(el, data) {
  var m = ageTypeModel(data);
  var wrap = add(el, 'ig-grid ag-page');
  var tools = add(wrap, 'tools', '<button type="button" class="btn btn-soft ag-png"><i class="fa-solid fa-image"></i> บันทึกเป็นรูปภาพ</button> <button type="button" class="btn btn-xlsx ag-xlsx"><i class="fa-solid fa-file-excel"></i> ส่งออก Excel</button>');
  add(wrap, 'card ag-card', window.MSAge.renderTypes(m));
  var day = data.dates[data.dates.length - 1];
  tools.querySelector('.ag-png').onclick = function () { window.MSAge.savePng('age-unit-types-maesariang-' + day + '.png'); };
  tools.querySelector('.ag-xlsx').onclick = function () {
    var s = window.MSAge.typeSummary(m);
    var rows = [['ประเภทหน่วยบริการ', 'กลุ่มอายุ (ปี)', 'ลงทะเบียนจริง (คน)', GOAL + ' (คน)', 'ความครอบคลุม (%)']];
    m.types.concat([{ name: 'รวมทั้งอำเภอ', counts: s.total === null ? null : s.counts, goals: m.goals, total: s.total, goal: m.goal }]).forEach(function (t) {
      var push = function (age, v, goal) { var c = has(v) && goal > 0 ? pctOf(v, goal) : null; rows.push([HCCore.safeCell(t.name), age, has(v) ? v : 'N/A', has(goal) ? goal : 'N/A', c === null ? 'N/A' : c]); };
      m.ages.forEach(function (a, i) { push(a, t.counts && t.counts[i], t.goals[i]); });
      push('รวม', t.total, t.goal);
    });
    xlsx(rows, 'age-unit-types-maesariang-' + day);
  };
}
function tgt0(list, age, goalOf) { var v = list.length ? goalOf(list, age) : null; return v === undefined ? null : v; }
function ageOverview(el, data) {
  var m = ageModel(data);
  var wrap = add(el, 'ig-grid ag-page');
  var tools = add(wrap, 'tools', '<button type="button" class="btn btn-soft ag-png"><i class="fa-solid fa-image"></i> บันทึกเป็นรูปภาพ</button> <button type="button" class="btn btn-xlsx ag-xlsx"><i class="fa-solid fa-file-excel"></i> ส่งออก Excel</button>');
  add(wrap, 'card ag-card', window.MSAge.render(m));
  var day = data.dates[data.dates.length - 1];
  tools.querySelector('.ag-png').onclick = function () { window.MSAge.savePng('age-groups-maesariang-' + day + '.png'); };
  tools.querySelector('.ag-xlsx').onclick = function () {
    var rows = [['หน่วยบริการ', 'กลุ่มอายุ (ปี)', 'ลงทะเบียนจริง (คน)', GOAL + ' (คน)', 'ความครอบคลุม (%)']];
    var push = function (name, age, v, goal) { var c = has(v) && goal > 0 ? pctOf(v, goal) : null; rows.push([HCCore.safeCell(name), age, has(v) ? v : 'N/A', has(goal) ? goal : 'N/A', c === null ? 'N/A' : c]); };
    window.MSAge.sortRows(m.rows).forEach(function (r) { m.ages.forEach(function (a, i) { push(r.name, a, r.counts && r.counts[i], r.goals[i]); }); push(r.name, 'รวม', r.total, r.goal); });
    var s = window.MSAge.summary(m);
    m.ages.forEach(function (a, i) { push('รวมทั้งอำเภอ', a, s.counts[i], m.goals[i]); });
    push('รวมทั้งอำเภอ', 'รวม', s.total, m.goal);
    xlsx(rows, 'age-groups-maesariang-' + day);
  };
}
function overview(el, data, range) {
  var keys = ['status', 'utype', 'unit', 'ttype', 'gender', 'age'];
  only(keys);
  infoCard(el, data);
  filters(el, data, keys);
  var f = filterObj(data, range);
  notes(el, data, f);
  summaryKpis(el, data, f);
  var g = grid(el), units = msUnits(data), names = units.map(function (u) { return u.name; });
  var values = units.map(function (u) { return valueOf(data, u, f); });
  var cov = units.map(function (u, i) { return pctOf(values[i], tgt(targetUnits(data, BASE, u.code))); });
  viz(card(g, { title: 'ผลงานสะสมรายหน่วยบริการ', sub: statusLabel() + ' (คน)', col: 6, color: 'blue' }),
    { type: 'bar', name: 'overview-units', labels: names, sets: [{ label: statusLabel(), data: values }] });
  viz(card(g, { title: 'ความครอบคลุมรายหน่วยบริการ', sub: 'ร้อยละของ' + GOAL, col: 6, color: 'teal' }),
    { type: 'bar', name: 'overview-coverage', labels: names, sets: [{ label: 'ร้อยละ', data: cov }] });
}

/* ---------- ผลการดำเนินงาน: เทียบอำเภอ ---------- */
function compareDistricts(el, data, range) {
  var keys = ['status', 'utype', 'district', 'ttype', 'gender', 'age'];
  begin(el, data, keys);
  var f = filterObj(data, range);
  notes(el, data, f, ['ฐานเปรียบเทียบคืออำเภอแม่สะเรียง ส่วนต่าง = อำเภอนั้น − แม่สะเรียง']);
  var rows = districtNames().map(function (d) {
    var s = scope(data, d), v = valueOf(data, s.e, f), t = tgt(s.tg);
    return { name: d, v: v, p: pop(s.tg), t: t, c: pctOf(v, t) };
  });
  var base = rows[0], labels = rows.map(function (r) { return r.name; });
  var diff = function (a, b) { return has(a) && has(b) ? Math.round((a - b) * 100) / 100 : null; };
  var g = grid(el);
  viz(card(g, { title: 'ผลงานรายอำเภอ', sub: statusLabel() + ' (คน) · ★ แม่สะเรียง สีส้มเข้ม', col: 6, color: 'blue' }),
    { type: 'bar', name: 'district-count', labels: labels, sets: [{ label: statusLabel(), data: rows.map(function (r) { return r.v; }) }] });
  viz(card(g, { title: 'ความครอบคลุมรายอำเภอ', sub: 'ร้อยละของ' + GOAL + ' · ★ แม่สะเรียง สีส้มเข้ม', col: 6, color: 'teal' }),
    { type: 'bar', name: 'district-coverage', labels: labels, sets: [{ label: 'ร้อยละ', data: rows.map(function (r) { return r.c; }) }] });
  rankList(card(g, { title: 'อันดับความครอบคลุมรายอำเภอ', sub: 'เรียงจากมากไปน้อย · ' + fullBar(rows.map(function (r) { return r.c; })), col: 12, color: 'teal' }),
    rows.slice().sort(function (a, b) { return (has(b.c) ? b.c : -1) - (has(a.c) ? a.c : -1); }).map(function (r) { return [r.name, r.p, r.t, r.v, r.c]; }));
  if (rows.length > 1) {
    viz(card(g, { title: 'ส่วนต่างผลงานจากแม่สะเรียง', sub: 'คน', col: 6, color: 'pink' }),
      { type: 'bar', name: 'district-diff', labels: labels.slice(1), sets: [{ label: 'ส่วนต่าง (คน)', data: rows.slice(1).map(function (r) { return diff(r.v, base.v); }) }] });
    viz(card(g, { title: 'ส่วนต่างความครอบคลุมจากแม่สะเรียง', sub: 'จุด', col: 6, color: 'orange' }),
      { type: 'bar', name: 'district-diff-coverage', labels: labels.slice(1), sets: [{ label: 'ส่วนต่าง (จุด)', data: rows.slice(1).map(function (r) { return diff(r.c, base.c); }) }] });
  }
  table(card(g, { title: 'ตารางเปรียบเทียบกับแม่สะเรียง', col: 12, color: 'purple' }), { name: 'district-compare',
    head: ['อำเภอ', 'ผลงาน', 'ส่วนต่างผลงาน', 'ประชากรทั้งหมด', GOAL, 'ความครอบคลุม (%)', 'ส่วนต่างความครอบคลุม (จุด)'],
    rows: rows.map(function (r) { return [r.name, r.v, diff(r.v, base.v), r.p, r.t, r.c, diff(r.c, base.c)]; }) });
}
function compareAges(el, data, range) {
  var keys = ['status', 'utype', 'district', 'ttype'];
  begin(el, data, keys);
  var f = filterObj(data, range);
  notes(el, data, Object.assign({}, f, { age: 0 }), ['ประชากรอายุเกิน 120 ปี ไม่จัดเข้ากลุ่มอายุใด']);
  var names = districtNames();
  var rows = names.map(function (d) {
    var s = scope(data, d);
    return HCCore.AGES.map(function (_, a) {
      var v = valueOf(data, s.e, Object.assign({}, f, { age: a })), t = tgt(s.tg, { age: a });
      return { v: v, c: pctOf(v, t) };
    });
  });
  var g = grid(el);
  HCCore.AGES.forEach(function (age, a) {
    var cov = rows.map(function (r) { return r[a].c; });
    viz(card(g, { title: 'อายุ ' + age + ' ปี', sub: 'ร้อยละของ' + GOAL + ' · ★ แม่สะเรียง สีส้มเข้ม', col: 6, color: 'teal' }),
      { type: 'bar', name: 'age-' + age, labels: names, sets: [{ label: 'ร้อยละ', data: cov }] });
  });
  var head = ['อำเภอ'].concat(HCCore.AGES.map(function (a) { return a + ' ปี'; }));
  var ageSets = function (list, get) { return list.map(function (a, k) { return { label: a.label, data: get(a, k), color: VIVID[k % VIVID.length] }; }); };
  var stacked = viz(card(g, { title: 'กราฟจำนวนผลงาน แยกกลุ่มอายุ', sub: statusLabel() + ' (คน) · ★ แม่สะเรียง', col: 12, color: 'orange' }),
    { type: 'bar', name: 'age-count-chart', labels: names, sets: ageSets(HCCore.AGES.map(function (a) { return { label: a + ' ปี' }; }), function (_, k) { return rows.map(function (r) { return r[k].v; }); }) });
  if (stacked) { stacked.options.scales.x.stacked = true; stacked.options.scales.y.stacked = true; stacked.options.plugins.datalabels.display = false; stacked.update(); }
  if (names.length > 1) viz(card(g, { title: 'กราฟส่วนต่างจำนวนจากแม่สะเรียง', sub: 'อำเภอนั้น − แม่สะเรียง (คน)', col: 12, color: 'pink' }),
    { type: 'bar', name: 'age-diff-chart', labels: HCCore.AGES.map(function (a) { return a + ' ปี'; }), sets: ageSets(names.slice(1).map(function (n) { return { label: n }; }), function (_, i) {
      return rows[i + 1].map(function (x, k) { return has(x.v) && has(rows[0][k].v) ? x.v - rows[0][k].v : null; });
    }) });
  table(card(g, { title: 'จำนวนผลงานรายกลุ่มอายุ', sub: statusLabel() + ' (คน)', col: 12, color: 'blue' }),
    { name: 'age-count', head: head, rows: names.map(function (n, i) { return [n].concat(rows[i].map(function (x) { return x.v; })); }) });
  table(card(g, { title: 'ส่วนต่างจำนวนจากแม่สะเรียง', sub: 'อำเภอนั้น − แม่สะเรียง (คน)', col: 12, color: 'purple' }),
    { name: 'age-diff', head: head, rows: names.map(function (n, i) { return [n].concat(rows[i].map(function (x, a) { return has(x.v) && has(rows[0][a].v) ? x.v - rows[0][a].v : null; })); }) });
}

/* ---------- ความครอบคลุม ---------- */
function coverageUnits(el, data, range) {
  var keys = ['status', 'utype', 'unit', 'ttype', 'gender', 'age'];
  begin(el, data, keys);
  var f = filterObj(data, range);
  notes(el, data, f, ['หน่วยบริการอาจลงทะเบียนคนนอกประชากรของหน่วย ความครอบคลุมจึงเกินร้อยละ 100 ได้']);
  summaryKpis(el, data, f);
  var units = msUnits(data), names = units.map(function (u) { return u.name; });
  var rows = units.map(function (u) {
    var v = valueOf(data, u, f), t = tgt(targetUnits(data, BASE, u.code));
    return [u.name, pop(targetUnits(data, BASE, u.code)), t, v, pctOf(v, t), has(v) && has(t) ? Math.max(0, t - v) : null];
  });
  var g = grid(el);
  targetStyle(viz(card(g, { title: GOAL + ' เทียบผลงาน', sub: 'คน', col: 12, color: 'blue' }),
    { type: 'bar', name: 'unit-target', key: 1, unit: 'คน', labels: names, sets: [{ label: GOAL, noSum: true, data: rows.map(function (r) { return r[2]; }), color: '#2563EB' }, { label: statusLabel(), data: rows.map(function (r) { return r[3]; }), color: '#F97316' }] }));
  rows.sort(function (a, b) { return (has(b[4]) ? b[4] : -1) - (has(a[4]) ? a[4] : -1); });
  var ranking = card(g, { title: 'ความครอบคลุมรายหน่วยบริการ', sub: 'เรียงจากมากไปน้อย · ' + fullBar(rows.map(function (r) { return r[4]; })), col: 12, color: 'teal' });
  rankList(ranking, rows);
  table(ranking,
    { name: 'unit-coverage', head: ['หน่วยบริการ', 'ประชากรทั้งหมด', GOAL, statusLabel(), 'ความครอบคลุม (%)', 'ยังไม่ครบเป้าหมาย'], rows: rows });
}
function coverageAges(el, data, range) {
  var keys = ['status', 'utype', 'unit', 'ttype'];
  begin(el, data, keys);
  var f = filterObj(data, range);
  notes(el, data, Object.assign({}, f, { age: 0 }), ['ประชากรอายุเกิน 120 ปี ไม่จัดเข้ากลุ่มอายุใด']);
  var s = msScope(data), labels = HCCore.AGES.map(function (a) { return a + ' ปี'; });
  var rows = HCCore.AGES.map(function (_, a) {
    var v = valueOf(data, s.e, Object.assign({}, f, { age: a })), t = tgt(s.tg, { age: a });
    return [labels[a], pop(s.tg, { age: a }), t, v, pctOf(v, t)];
  });
  var g = grid(el), cov = rows.map(function (r) { return r[4]; });
  viz(card(g, { title: 'ความครอบคลุมรายกลุ่มอายุ · ' + s.name, sub: 'ร้อยละของ' + GOAL, col: 12, color: 'teal' }),
    { type: 'bar', name: 'age-coverage', labels: labels, sets: [{ label: 'ร้อยละ', data: cov }] });
  targetStyle(viz(card(g, { title: GOAL + ' เทียบผลงานรายกลุ่มอายุ', sub: 'คน', col: 12, color: 'blue' }),
    { type: 'bar', name: 'age-target-chart', unit: 'คน', labels: labels, sets: [{ label: GOAL, noSum: true, data: rows.map(function (r) { return r[2]; }), color: '#2563EB' }, { label: statusLabel(), data: rows.map(function (r) { return r[3]; }), color: '#F97316' }] }));
  rankList(card(g, { title: 'แถบความครอบคลุมรายกลุ่มอายุ', sub: 'เรียงตามอายุ · ' + fullBar(cov), col: 12, color: 'teal' }), rows, true);
  table(card(g, { title: 'ประชากร เป้าหมาย และผลงานรายกลุ่มอายุ', col: 12, color: 'blue' }), { name: 'age-target', head: ['กลุ่มอายุ', 'ประชากรทั้งหมด', GOAL, statusLabel(), 'ความครอบคลุม (%)'], rows: rows });
  var us = msUnits(data);
  HCCore.AGES.forEach(function (age, k) {
    viz(card(g, { title: 'อายุ ' + age + ' ปี รายหน่วยบริการ', sub: 'ร้อยละของ' + GOAL, col: 6, color: 'pink' }),
      { type: 'bar', name: 'unit-age-' + age, labels: us.map(function (u) { return u.name; }), sets: [{ label: 'ร้อยละ', data: us.map(function (u) {
        return pctOf(valueOf(data, u, Object.assign({}, f, { age: k })), tgt(targetUnits(data, BASE, u.code), { age: k }));
      }) }] });
  });
  table(card(g, { title: 'ความครอบคลุมรายหน่วยบริการ × กลุ่มอายุ', sub: 'ร้อยละของ' + GOAL, col: 12, color: 'purple' }), { name: 'unit-age-coverage',
    head: ['หน่วยบริการ'].concat(labels), rows: msUnits(data).map(function (u) {
      return [u.name].concat(HCCore.AGES.map(function (_, a) {
        return pctOf(valueOf(data, u, Object.assign({}, f, { age: a })), tgt(targetUnits(data, BASE, u.code), { age: a }));
      }));
    }) });
}

/* ---------- Monitor และแนวโน้มตามช่วงเวลา ---------- */
/** วันที่ข้อมูลยังเดินอยู่ บอกเวลาของข้อมูลชุดล่าสุด (เวลาไทย) ไม่ใช่เวลาที่เปิดเว็บ */
function partialText(ds) {
  return new Date(ds.partial_date + 'T00:00:00Z').toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) + ' ณ เวลา ' + HCCore.thaiDateTime(ds.fetched_at).split(' ').slice(-2).join(' ');
}

/** ค่าของกลุ่มดัชนีวันที่: cov = ความครอบคลุมสะสม ณ วันสุดท้ายของกลุ่ม */
function measure(s, idx, cov) {
  if (!idx.length) return null;
  return cov ? pctOf(MSCalc.cumAt(s.e, idx[idx.length - 1], F.status), tgt(s.tg)) : MSCalc.sumAt(s.e, idx, F.status);
}
/** อันดับความครอบคลุมรายหน่วย สะสมถึงวันสุดท้ายของช่วงที่แสดง */
function periodRank(g, data, units, list) {
  var shown = [].concat.apply([], list.map(function (b) { return b.idx; }));
  if (!shown.length) return;
  var rows = units.map(function (u) { return [u.name, null, tgt(u.tg), MSCalc.cumAt(u.e, shown[shown.length - 1], F.status), measure(u, shown, true)]; })
    .sort(function (a, b) { return (has(b[4]) ? b[4] : -1) - (has(a[4]) ? a[4] : -1); });
  rankList(card(g, { title: 'อันดับความครอบคลุมรายหน่วยบริการ', sub: 'สะสมถึงวันสุดท้ายของช่วงที่แสดง · ' + fullBar(rows.map(function (r) { return r[4]; })), col: 12, color: 'purple' }), rows);
}
function seriesBlock(g, data, list, cov, graph, name) {
  var s = msScope(data), unit = cov ? '%' : 'คน', what = cov ? 'ความครอบคลุมสะสม (%)' : statusLabel() + ' (คน)';
  var labels = list.map(function (b) { return b.label; }), values = list.map(function (b) { return measure(s, b.idx, cov); });
  var units = msUnits(data).map(function (u) { return { name: u.name, e: u, tg: targetUnits(data, BASE, u.code) }; });
  if (graph) {
    viz(card(g, { title: 'แนวโน้ม · ' + s.name, sub: what, col: 12, color: 'blue' }),
      { type: list.length > 1 ? 'line' : 'bar', name: name, time: true, cumulative: cov, unit: unit, labels: labels, sets: [{ label: what, data: values }] });
    if (!F.unit) units.forEach(function (u) {
      viz(card(g, { title: u.name, sub: what, col: 6, color: 'teal' }),
        { type: list.length > 1 ? 'line' : 'bar', name: name + '-' + u.e.code, time: true, cumulative: cov, unit: unit, labels: labels, sets: [{ label: what, data: list.map(function (b) { return measure(u, b.idx, cov); }) }] });
    });
    if (cov && !F.unit) periodRank(g, data, units, list);
    return;
  }
  viz(card(g, { title: 'สรุปตามช่วง · ' + s.name, sub: what, col: 12, color: 'blue' }),
    { type: 'bar', name: name + '-total', time: true, unit: unit, labels: labels, sets: [{ label: what, data: values }] });
  var shown = [].concat.apply([], list.map(function (b) { return b.idx; }));
  viz(card(g, { title: 'เปรียบเทียบรายหน่วยบริการ', sub: what + ' · รวมทุกช่วงที่แสดง', col: 12, color: 'orange' }),
    { type: 'bar', name: name + '-unit-chart', unit: unit, labels: units.map(function (u) { return u.name; }), sets: [{ label: what, data: units.map(function (u) { return measure(u, shown, cov); }) }] });
  table(card(g, { title: 'รายหน่วยบริการ', sub: what, col: 12, color: 'teal' }),
    { name: name + '-units', head: ['หน่วยบริการ'].concat(labels), rows: units.map(function (u) { return [u.name].concat(list.map(function (b) { return measure(u, b.idx, cov); })); }) });
}
/* ---------- ปฏิทินรายวัน: แถว = หน่วยบริการ คอลัมน์ = วัน (แบบเดียวกับเว็บแม่สะเรียงเดิม) ---------- */
var COUNT_BINS = [[1, '1–4'], [5, '5–19'], [20, '20–49'], [50, '50–99'], [100, '100 ขึ้นไป']];
var COV_BINS = [[0.01, 'ต่ำกว่า 10%'], [10, '10–24%'], [25, '25–49%'], [50, '50–99%'], [100, '100% ขึ้นไป']];
function heatLevel(v, bins) { var l = 0; bins.forEach(function (b, i) { if (v >= b[0]) l = i + 1; }); return l; }
function csvText(aoa, sep) {
  return aoa.map(function (r) {
    return r.map(function (v) {
      var t = HCCore.safeCell(v === null ? 'N/A' : v);
      t = String(t);
      return sep === ',' ? '"' + t.replace(/"/g, '""') + '"' : t;
    }).join(sep);
  }).join('\r\n');
}
/** ปุ่มและคำแนะนำในเนื้อหาอิงแท็บที่คนทั่วไปเห็น ผู้ดูแลจึงเห็นข้อความตรงกัน (ยังเข้าแท็บที่ปิดจากเมนูได้) */
function publicOpen(id) { return !TABSTATE.has(id) && !closedTo(TABSTATE.preview || [], id); }
/** เปิดแท็บ Monitor ตามช่วงเวลา ของช่วงที่มีวันที่ d */
function openPeriod(page, d) {
  if (TABSTATE.has('monitor/' + page)) return;
  if (page !== 'range') SEL[page] = MSCalc.buckets([d], 0, 0, page)[0].key;
  location.hash = 'monitor/' + page;
}
/** o = { title, sub, cov, grain: 'day'|'week' } แสดงเฉพาะวันที่มีข้อมูล หัวคอลัมน์กดไปหน้ารายสัปดาห์ได้เมื่อแท็บนั้นเปิดอยู่ */
function calendar(g, data, days, o) {
  var cov = o.cov, s = msScope(data), bins = cov ? COV_BINS : COUNT_BINS, unit = cov ? '%' : 'คน';
  var idx = days.map(function (d) { return data.dates.indexOf(d); }).filter(function (i) { return i >= 0; });
  var body = card(g, { title: o.title, sub: o.sub, col: 12, color: 'blue' });
  if (!idx.length) { add(body, 'state-box', 'ยังไม่มีข้อมูล (N/A)'); return; }
  var weekly = o.grain === 'week', per = weekly ? 'สัปดาห์' : 'วัน';
  var canWeek = publicOpen('monitor/week') && !/\/week$/.test(location.hash);
  var short = function (d) { return HCCore.thaiDate(d, true) + ' ' + String(Number(d.slice(0, 4)) + 543).slice(2); };
  var cols = (weekly ? MSCalc.buckets(data.dates, idx[0], idx[idx.length - 1], 'week') : idx.map(function (i) { return { idx: [i] }; })).map(function (b) {
    var from = data.dates[b.idx[0]], to = data.dates[b.idx[b.idx.length - 1]], w = new Date(from + 'T00:00:00Z').getUTCDay();
    return { idx: b.idx, from: from, partial: b.idx.some(function (i) { return data.dates[i] === data.ds.partial_date; }),
      weekend: !weekly && (w === 0 || w === 6), label: weekly ? short(from) + ' – ' + short(to) : short(from),
      head: weekly ? Number(from.slice(8)) + '–' + Number(to.slice(8)) : String(Number(from.slice(8))),
      small: (weekly && from.slice(0, 7) !== to.slice(0, 7) ? HCCore.thaiDate(from, true).replace(/^\d+ /, '') + '–' : '') + short(to).replace(/^\d+ /, '') };
  });
  var rows = msUnits(data).map(function (u) {
    var one = { name: u.name, e: u, tg: targetUnits(data, BASE, u.code) };
    return { name: u.name, values: cols.map(function (c) { return measure(one, c.idx, cov); }), total: measure(one, cov ? [idx[idx.length - 1]] : idx, cov) };
  }).sort(function (a, b) { return (b.total === null ? -1 : b.total) - (a.total === null ? -1 : a.total); });
  var day = cols.map(function (c) { return measure(s, c.idx, cov); });
  var total = measure(s, cov ? [idx[idx.length - 1]] : idx, cov);
  var foot = F.unit ? 'รวม' : 'รวมทั้งอำเภอ';
  var sumHead = cov ? 'สะสม' : F.status === 'active' ? 'รวมจริง' : 'รวม';
  var labels = cols.map(function (c) { return c.label; });
  var aoa = [['หน่วยบริการ', sumHead].concat(labels)]
    .concat(rows.map(function (r) { return [r.name, r.total].concat(r.values); }), [[foot, total].concat(day)]);
  var bar = add(body, 'heat-tools');
  add(bar, 'heat-space');
  [['Excel', function () { xlsx(aoa.map(function (r) { return r.map(function (v) { return v === null ? 'N/A' : HCCore.safeCell(v); }); }), o.name); }],
    ['CSV', function () {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(['\ufeff' + csvText(TablePNG.withStamp(aoa, o.name), ',')], { type: 'text/csv' }));
      a.download = o.name + '.csv'; a.click(); URL.revokeObjectURL(a.href);
    }],
    ['คัดลอก', function (b) { navigator.clipboard.writeText(csvText(TablePNG.withStamp(aoa, o.name), '\t')).then(function () { b.textContent = 'คัดลอกแล้ว'; }); }]
  ].forEach(function (x) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'btn ' + (x[0] === 'Excel' ? 'btn-xlsx' : 'btn-soft'); b.textContent = x[0];
    b.onclick = function () { x[1](b); };
    bar.appendChild(b);
  });
  add(body, 'heat-legend', '<span class="lg-title">' + esc(cov ? 'ความครอบคลุมสะสม ณ สิ้น' + per : statusLabel() + 'ต่อ' + per + ' (คน)') + '</span><span><i class="l0"></i>0</span>' +
    bins.map(function (b, i) { return '<span><i class="l' + (i + 1) + '"></i>' + b[1] + '</span>'; }).join('') + '<span><i class="na">–</i>ไม่มีข้อมูล</span>');
  var head = '<tr><th class="name">หน่วยบริการ</th><th class="sumcol">' + sumHead + '<small class="th-my">' + (cov ? 'ล่าสุด' : 'ช่วงที่แสดง') + '</small></th>' + cols.map(function (c) {
    var text = c.head + '<small class="th-my">' + esc(c.small) + (c.partial ? ' *' : '') + '</small>';
    return '<th' + (c.weekend ? ' class="we"' : '') + '>' + (canWeek ? '<button type="button" class="th-link" data-date="' + c.from + '" title="' + esc('ดูรายสัปดาห์ · ' + c.label) + '">' + text + '</button>' : text) + '</th>';
  }).join('') + '</tr>';
  var rowsHtml = rows.map(function (r) {
    return '<tr><th class="name">' + esc(r.name) + '</th><td class="sumcol">' + esc(fmt(r.total)) + '</td>' + r.values.map(function (v, k) {
      if (v === null) return '<td class="na" title="ไม่มีข้อมูล">–</td>';
      return '<td class="l' + heatLevel(v, bins) + '" title="' + esc(r.name + ' · ' + labels[k] + ' · ' + fmt(v) + ' ' + unit) + '">' + (v ? esc(fmt(v)) : '') + '</td>';
    }).join('') + '</tr>';
  }).join('');
  var footHtml = '<tr><th class="name">' + foot + '</th><td class="sumcol">' + esc(fmt(total)) + '</td>' + day.map(function (v) { return '<td>' + (v === null ? '–' : esc(fmt(v))) + '</td>'; }).join('') + '</tr>';
  add(body, 'heat-wrap', '<table class="heat"><thead>' + head + '</thead><tbody>' + rowsHtml + '</tbody><tfoot>' + footHtml + '</tfoot></table>');
  Array.prototype.forEach.call(body.querySelectorAll('.th-link'), function (b) { b.onclick = function () { openPeriod('week', b.getAttribute('data-date')); }; });
  add(body, 'card-sub', (weekly ? 'สัปดาห์เริ่มวันจันทร์ นับเฉพาะวันในช่วงที่เลือก' : 'หัวตารางสีอ่อน = เสาร์–อาทิตย์') + (cols.some(function (c) { return c.partial; }) ? ' · * ข้อมูลวันที่ ' + partialText(data.ds) : '') + (canWeek ? ' · กดหัวคอลัมน์เพื่อดูรายสัปดาห์' : ''));
  analysisBox(body, MSCalc.analyze(labels, day, { unit: unit, time: true, cumulative: cov })
    .concat(MSCalc.analyze(rows.map(function (r) { return r.name; }), rows.map(function (r) { return r.total; }), { unit: unit, cumulative: cov }).map(function (t) { return 'รายหน่วยบริการ · ' + t; })));
}

/** ตัวกรองของ Monitor ผลการดำเนินงาน: เลือกปี พ.ศ. แล้วเลือกเดือน (มีเฉพาะที่มีข้อมูล) คืนช่วงวันที่ของเดือนนั้น */
function yearMonth(el, data) {
  var months = data.dates.map(function (d) { return d.slice(0, 7); }).filter(function (m, i, a) { return a.indexOf(m) === i; }).sort();
  if (months.indexOf(SEL.pmonth) < 0) SEL.pmonth = months[months.length - 1];
  var year = SEL.pmonth.slice(0, 4);
  var years = months.map(function (m) { return m.slice(0, 4); }).filter(function (y, i, a) { return a.indexOf(y) === i; });
  var inYear = months.filter(function (m) { return m.slice(0, 4) === year; });
  var bar = add(el, 'filterbar');
  bar.setAttribute('aria-label', 'เลือกปีและเดือน');
  select(bar, 'ปี พ.ศ.', year, years.map(function (y) { return [y, String(Number(y) + 543)]; }), function (y) {
    SEL.pmonth = months.filter(function (m) { return m.slice(0, 4) === y; }).pop();
  });
  select(bar, 'เดือน', SEL.pmonth, inYear.map(function (m) { return [m, MONTHS[Number(m.slice(5)) - 1]]; }), function (m) { SEL.pmonth = m; });
  var days = data.dates.filter(function (d) { return d.slice(0, 7) === SEL.pmonth; }).sort();
  return { from: days[0], to: days[days.length - 1] };
}

/* ---------- Monitor ผลการดำเนินงาน (ปฏิทินรายวันของเดือนที่เลือก) ---------- */
function perf(el, data) {
  F = { status: 'active', unit: '', utype: '', gender: '', age: -1, ttype: '13', district: '' };
  var range = yearMonth(el, data);
  var f = filterObj(data, range), idx = [];
  for (var i = f.i0; i <= f.i1; i++) idx.push(i);
  var days = idx.map(function (k) { return data.dates[k]; }), grain = MSCalc.autoGrain(range.from, range.to) === 'day' ? 'day' : 'week';
  var s = msScope(data), p = HCCore.parts(s.e, data.ds, { i0: f.i0, i1: f.i1, age: -1, gender: '' });
  var label = HCCore.thaiDate(range.from) + ' ถึง ' + HCCore.thaiDate(range.to);
  var open = PERIODS.filter(function (x) { return publicOpen('monitor/' + x[0]); });
  var links = open.length && add(el, 'period-links', '<span class="flabel">ดูตามช่วงเวลา</span>');
  open.forEach(function (x) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'btn btn-soft'; b.textContent = x[1];
    b.onclick = function () { if (x[0] === 'range') { PICK.from = range.from; PICK.to = range.to; } openPeriod(x[0], range.to); };
    links.appendChild(b);
  });
  var g = grid(el);
  calendar(g, data, days, { cov: false, grain: grain, name: 'calendar-' + range.from + '_' + range.to,
    title: 'ปฏิทินการลงทะเบียนจริง' + (grain === 'day' ? 'รายวัน' : 'รายสัปดาห์') + ' อำเภอแม่สะเรียง',
    sub: label + ' · ตัวเลขในปฏิทินคือยอดลงทะเบียนจริง ไม่รวมยกเลิก · จริง ' + fmt(p && p.total - p.cancelled) + ' คน (ก่อนหักยกเลิก ' + fmt(p && p.total) + ' · ยกเลิก ' + fmt(p && p.cancelled) + ')' });
  viz(card(g, { title: 'ผลงานรายวัน · ' + s.name, sub: statusLabel(), col: 12, color: 'purple' }),
    { type: 'line', name: 'perf-daily-' + range.from + '_' + range.to, time: true, labels: idx.map(function (i) { return HCCore.thaiDate(data.dates[i], true); }),
      sets: [{ label: statusLabel(), data: idx.map(function (i) { return MSCalc.sumAt(s.e, [i], F.status); }) }] });
  var log = [];
  idx.slice().reverse().forEach(function (i) {
    msUnits(data).forEach(function (u) {
      log.push([HCCore.thaiDate(data.dates[i], true), u.name, MSCalc.sumAt(u, [i], 'total'), MSCalc.sumAt(u, [i], 'active'), MSCalc.sumAt(u, [i], 'cancelled')]);
    });
  });
  var body = card(g, { title: 'ตารางข้อมูลแยกรายวัน', sub: 'ทุกหน่วยบริการ · ' + label + ' (คน)', col: 12, color: 'teal' });
  table(body, { name: 'daily-' + range.from + '_' + range.to, head: ['วันที่', 'หน่วยบริการ', 'ก่อนหักยกเลิก', 'ลงทะเบียนจริง', 'ยกเลิก'], rows: log });
  var units = msUnits(data);
  analysisBox(body, MSCalc.analyze(units.map(function (u) { return u.name; }), units.map(function (u) { return MSCalc.sumAt(u, idx, 'cancelled'); }), { unit: 'คน' })
    .map(function (t) { return 'ยอดยกเลิกรายหน่วย · ' + t; }));
}

function s0(data, cov) { return msScope(data).name + ' · ' + (cov ? 'ความครอบคลุมสะสมร้อยละของ' + GOAL : statusLabel() + ' (คน)'); }
function daysFrom(start, n) { var a = []; for (var i = 0; i < n; i++) a.push(HCCore.addDays(start, i)); return a; }
function indexes(data, test) { var a = []; data.dates.forEach(function (d, i) { if (test(d)) a.push(i); }); return a; }

/** kind = range|week|month|quarter|half, cov = ความครอบคลุม, graph = แสดงกราฟ */
function periodPage(kind, cov, graph) {
  return function (el, data, range) {
    var keys = ['status', 'utype', 'unit'].concat(cov ? ['ttype'] : []);
    begin(el, data, keys);
    var f = filterObj(data, kind === 'range' ? range : null), name = (cov ? 'coverage-' : 'result-') + kind;
    var bar = el.querySelector('.filterbar'), list;
    notes(el, data, f, [cov && 'ความครอบคลุมสะสม (ร้อยละของ' + GOAL + ' ของประชากร) นับตั้งแต่ ' + HCCore.thaiDate(data.dates[0]) + ' ถึงวันสุดท้ายของแต่ละช่วง']);
    if (kind === 'range') {
      var auto = MSCalc.autoGrain(range.from, range.to), grain = SEL.grain || auto;
      select(bar, 'มุมมอง', SEL.grain, [['', 'อัตโนมัติ']].concat(MSCalc.GRAINS), function (v) { SEL.grain = v; });
      list = MSCalc.buckets(data.dates, f.i0, f.i1, grain);
      note(el, [['quarter', 'half', 'y1', 'y3', 'y5'].indexOf(grain) >= 0 && 'ไตรมาส ครึ่งปี และปี นับตามปีงบประมาณ (ต.ค.–ก.ย.)',
        data.dates.length < 32 && 'ข้อมูลปัจจุบันมี ' + data.dates.length + ' วัน ช่วงเกินหนึ่งเดือนจะเห็นผลเมื่อมีข้อมูลสะสมเพิ่ม']);
      if (cov) summaryKpis(el, data, Object.assign({}, f, { i0: 0 }));
      else summaryKpis(el, data, f);
      seriesBlock(grid(el), data, list, cov, graph, name + '-' + grain);
      return;
    }
    var groups = MSCalc.buckets(data.dates, 0, data.dates.length - 1, kind);
    if (!groups.some(function (b) { return b.key === SEL[kind]; })) SEL[kind] = groups[groups.length - 1].key;
    var cur = groups.filter(function (b) { return b.key === SEL[kind]; })[0];
    select(bar, { week: 'สัปดาห์', month: 'เดือน', quarter: 'ไตรมาส', half: 'ครึ่งปี' }[kind], SEL[kind], groups.map(function (b) { return [b.key, b.label]; }), function (v) { SEL[kind] = v; });
    var month = data.dates[cur.idx[0]].slice(0, 7), days, g;
    if (kind === 'week') days = daysFrom(cur.key, 7);
    if (kind === 'month') days = daysFrom(month + '-01', new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate());
    if (days) {
      list = days.map(function (d) { return { label: HCCore.thaiDate(d, true), idx: indexes(data, function (x) { return x === d; }) }; });
      summaryKpis(el, data, Object.assign({}, f, { i0: cov ? 0 : cur.idx[0], i1: cur.idx[cur.idx.length - 1] }));
      g = grid(el);
      calendar(g, data, days, { cov: cov, name: name + '-calendar', title: 'ปฏิทินรายวัน · ' + cur.label, sub: s0(data, cov) });
    } else {
      list = MSCalc.periodMonths(month, kind).map(function (m) {
        return { label: MSCalc.monthLabel(m), idx: indexes(data, function (x) { return x.slice(0, 7) === m; }) };
      });
      summaryKpis(el, data, Object.assign({}, f, { i0: cov ? 0 : cur.idx[0], i1: cur.idx[cur.idx.length - 1] }));
      note(el, ['เทียบรายเดือนในช่วงที่เลือก เดือนที่ไม่มีข้อมูลแสดง N/A · นับตามปีงบประมาณ (ต.ค.–ก.ย.)']);
    }
    seriesBlock(g || grid(el), data, list, cov, graph, name);
  };
}

var PERIODS = [['range', 'ตามช่วงเวลาที่เลือก'], ['week', 'รายสัปดาห์'], ['month', 'รายเดือน'], ['quarter', 'รายไตรมาส'], ['half', 'ราย 6 เดือน']];
function periodPages(cov, graph) {
  return PERIODS.map(function (p) { return { id: p[0], title: p[1], noDates: p[0] !== 'range', render: periodPage(p[0], cov, graph) }; });
}
var TABS = [
  { id: 'overview', title: 'ภาพรวม', sub: 'อำเภอแม่สะเรียง', icon: 'fa-chart-pie', pages: [{ id: 'summary', title: 'สรุปภาพรวม', render: overview }, { id: 'age', title: 'ภาพรวมกลุ่มอายุ', noDates: true, render: ageOverview }, { id: 'agetype', title: 'ภาพรวมกลุ่มอายุแยกประเภทหน่วยบริการ', noDates: true, render: ageTypeOverview }] },
  { id: 'perf', title: 'Monitor ผลการดำเนินงาน', sub: 'ปฏิทินรายเดือน', icon: 'fa-calendar-days', pages: [{ id: 'calendar', title: 'ปฏิทิน', noDates: true, render: perf }] },
  { id: 'result', title: 'ผลการดำเนินงาน', sub: 'เทียบอำเภอในจังหวัด', icon: 'fa-scale-balanced', pages: [
    { id: 'district', title: 'เปรียบเทียบอำเภอ', render: compareDistricts },
    { id: 'age', title: 'กลุ่มอายุ เปรียบเทียบอำเภอ', render: compareAges }] },
  { id: 'monitor', title: 'Monitor ตามช่วงเวลา', sub: 'กราฟ ตาราง ปฏิทิน', icon: 'fa-calendar-check', pages: periodPages(false, false) },
  { id: 'coverage', title: 'Monitor ความครอบคลุม', sub: 'เทียบเป้าหมาย', icon: 'fa-bullseye', pages: [
    { id: 'unit', title: 'รายหน่วยบริการ', render: coverageUnits },
    { id: 'age', title: 'รายกลุ่มอายุ', render: coverageAges }] },
  { id: 'trend', title: 'แนวโน้มผลการดำเนินงาน', sub: 'กราฟ', icon: 'fa-chart-line', pages: periodPages(false, true) },
  { id: 'covtrend', title: 'แนวโน้มความครอบคลุม', sub: 'กราฟ', icon: 'fa-arrow-trend-up', pages: periodPages(true, true) }
];

/* ปุ่มหน้าหลักอยู่แถวปุ่มด้านบน หน้าปุ่มระบบผู้ดูแล */
(function () {
  var bar = document.querySelector('.toolbar');
  if (!bar) return;
  var home = document.createElement('button');
  home.type = 'button'; home.className = 'btn btn-soft home';
  home.innerHTML = '<i class="fa-solid fa-house"></i> หน้าหลัก';
  home.onclick = function () {
    // กลับหน้าแรกพร้อมคืนตัวกรองและช่วงวันที่
    F = { status: 'active', unit: '', utype: '', gender: '', age: -1, ttype: '13', district: '' };
    SEL = { grain: '', week: '', month: '', quarter: '', half: '' };
    PICK.from = PICK.to = null;
    if (location.hash) location.hash = ''; else render();
    window.scrollTo(0, 0);
  };
  bar.insertBefore(home, bar.firstChild);
})();

/* เมนูลิงก์ภายนอก: เติมท้ายแถวเมนูหลักทุกครั้งที่โครงกลางวาดเมนูใหม่ (ไม่แก้โครงกลาง) */
var LINKS = [{ id: 'population', title: 'Dashboard ข้อมูลประชากร', sub: 'เปิดในแท็บใหม่', icon: 'fa-people-group', url: 'https://person-hdc-mhs1.datamindsets.net/' }];
(function () {
  var cats = document.getElementById('cats');
  /** ผู้ดูแล: ติดป้ายเมนูที่คนทั่วไปไม่เห็น */
  function mark(row) {
    Array.prototype.forEach.call(row.querySelectorAll('a[href^="#"]'), function (a) {
      var id = a.getAttribute('href').slice(1);
      var key = row.id === 'cats' ? id.split('/')[0] : id;
      if (!id || a.querySelector('.tab-off')) return;
      var closed = closedTo(TABSTATE.preview, key);
      if (!closed && !closedTo(TABSTATE.locked || [], key) && !closedTo(TABSTATE.loginPreview || [], key)) return;
      var tag = document.createElement('em'); tag.className = 'tab-off'; tag.textContent = closed ? ' (ปิดอยู่)' : ' (ต้อง log in)';
      (a.querySelector('small') || a).appendChild(tag);
    });
  }
  var subs = document.getElementById('subs');
  new MutationObserver(function () { mark(subs); }).observe(subs, { childList: true });
  new MutationObserver(function () {
    if (cats.querySelector('.ext')) return; // เติมลิงก์ภายนอกแล้ว
    if (cats.querySelector('a[href="#none/none"]')) cats.innerHTML = '';
    mark(cats);
    LINKS.filter(function (l) { return !TABSTATE.has(l.id) && !(TABSTATE.needsLogin && TABSTATE.needsLogin(l.id)); }).forEach(function (l) {
      var a = document.createElement('a');
      a.className = 'cat-btn ext'; a.href = l.url; if (closedTo(TABSTATE.preview, l.id)) a.title = 'ปิดอยู่สำหรับคนทั่วไป'; a.target = '_blank'; a.rel = 'noopener';
      a.innerHTML = '<i class="fa-solid ' + l.icon + '"></i><span><b>' + l.title + '</b><small>' + l.sub + (closedTo(TABSTATE.preview, l.id) ? ' (ปิดอยู่)' : '') + '</small></span>';
      cats.appendChild(a);
    });
  }).observe(cats, { childList: true });
})();
