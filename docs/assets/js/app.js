/* ส่วนที่แก้ได้ของแม่แบบ dashboard-tabs-template: SITE, loadData, DATE_FILTER, TABS */
var SITE = {
  title:   'Dashboard กำกับติดตาม HEALTH CHECKUP 2570 อำเภอแม่สะเรียง Version2',
  kicker:  'MAE SARIANG | Health Checkup Monitor',
  icon:    'fa-heart-pulse',
  credit:  'พัฒนาโดย กลุ่มงานประกันสุขภาพและยุทธศาสตร์ โรงพยาบาลแม่สะเรียง',
  source:  'แหล่งข้อมูล: Doctor Assist กระทรวงสาธารณสุข',
  tagline: 'อำเภอแม่สะเรียง (ฐาน) · หน่วย: คน · ความครอบคลุม = ผลงานลงทะเบียน ÷ เป้าหมาย (30% ของประชากร) · เขตเวลา Asia/Bangkok',
  version: '1.2.0'
};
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
async function loadData() {
  var cfg = window.DASHBOARD_CONFIG, ds = null;
  for (var i = 0; i < cfg.dataUrls.length && !ds; i++) {
    try { ds = await fetchJson(cfg.dataUrls[i]); } catch (e) { console.warn(e.message); }
  }
  if (!ds) return null;
  var tg = null;
  try { tg = await fetchJson(cfg.targetUrl); } catch (e) { console.warn(e.message); }
  return { ds: ds, tg: tg, dates: ds.dates, updatedAt: HCCore.thaiDateTime(ds.published_at || ds.fetched_at) };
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
  note(el, [!data.tg && 'โหลดไฟล์เป้าหมายไม่ได้ ความครอบคลุมแสดง N/A', !lim.ok && 'N/A: ' + lim.reason,
    data.ds.partial_date && f.i1 === data.dates.indexOf(data.ds.partial_date) && 'ข้อมูลวันที่ ' + HCCore.thaiDate(data.ds.partial_date) + ' ยังไม่ครบวัน']
    .concat(missing, extra || []));
}
/* ---------- กราฟสีสัน ---------- */
var VIVID = ['#3B82F6', '#14B8A6', '#8B5CF6', '#EC4899', '#F59E0B', '#10B981', '#EF4444', '#0EA5E9', '#6366F1', '#84CC16', '#D946EF', '#F97316'];
var BASE_COLOR = '#F97316';
/** กราฟของแม่แบบ แล้วแต่งสี: แท่งชุดเดียวใช้สีต่างกันทุกแท่ง ถ้าแกนเป็นอำเภอ แม่สะเรียงเป็นสีส้มเข้มมีขอบ อำเภออื่นสีอ่อน */
function analysisOf(o) {
  var lines = [];
  o.sets.forEach(function (d) {
    var text = d.label + ' ' + (o.name || '');
    var unit = o.unit || (/จุด/.test(d.label) ? 'จุด' : /ร้อยละ|%/.test(d.label) ? '%' : 'คน');
    var found = MSCalc.analyze(o.labels, d.data, { unit: unit, time: o.time, cumulative: o.cumulative, diff: o.diff || /diff/.test(text), base: BASE });
    if (o.sets.length > 2) found = found.slice(0, 1);
    found.forEach(function (t) { lines.push(o.sets.length > 1 ? d.label + ' · ' + t : t); });
  });
  return lines;
}
function analysisBox(el, lines) {
  add(el, 'analysis', '<b>วิเคราะห์ข้อมูล</b><ul>' + lines.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>');
}
function viz(body, o) {
  o.analysis = analysisOf(o);
  var before = CHARTS.length;
  chart(body, o);
  if (CHARTS.length === before) return null;
  var c = CHARTS[CHARTS.length - 1], sets = c.data.datasets, labels = c.data.labels;
  var color = labels.map(function (_, i) { return VIVID[i % VIVID.length]; });
  var base = labels.indexOf(BASE);
  if (base >= 0) color = color.map(function (x, i) { return i === base ? BASE_COLOR : (x === BASE_COLOR ? VIVID[0] : x) + '80'; });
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
    { title: GOAL + ' ของประชากร', value: t, unit: 'คน', icon: 'fa-users' },
    { title: 'ความครอบคลุม', value: pctOf(v, t), unit: 'ร้อยละ', icon: 'fa-bullseye', pct: pctOf(v, t) },
    { title: 'ยกเลิก', value: all ? all.cancelled : null, unit: 'คน', icon: 'fa-user-xmark' }
  ]);
  var lines = [has(v) && has(t) ? s.name + ' ' + statusLabel() + ' ' + fmt(v) + ' คน จาก' + GOAL + ' ' + fmt(t) + ' คน คิดเป็นร้อยละ ' + fmt(pctOf(v, t)) + (v < t ? ' ยังห่างจากเป้าหมาย ' + fmt(t - v) + ' คน' : ' ถึงเป้าหมายแล้ว') : s.name + ': ไม่มีข้อมูลสำหรับคำนวณความครอบคลุม (N/A)'];
  if (all && has(all.cancelled) && all.total > 0) lines.push('ยกเลิก ' + fmt(all.cancelled) + ' คน จากยอดก่อนหักยกเลิก ' + fmt(all.total) + ' คน คิดเป็นร้อยละ ' + fmt(pctOf(all.cancelled, all.total)));
  analysisBox(add(el, 'card'), lines);
}

/* ---------- ภาพรวม ---------- */
function overview(el, data, range) {
  var keys = ['status', 'utype', 'unit', 'ttype', 'gender', 'age'];
  begin(el, data, keys);
  var f = filterObj(data, range);
  notes(el, data, f);
  summaryKpis(el, data, f);
  var g = grid(el), units = msUnits(data), names = units.map(function (u) { return u.name; });
  var values = units.map(function (u) { return valueOf(data, u, f); });
  var cov = units.map(function (u, i) { return pctOf(values[i], tgt(targetUnits(data, BASE, u.code))); });
  viz(card(g, { title: 'ผลงานรายหน่วยบริการ', sub: statusLabel() + ' (คน)', col: 6, color: 'blue' }),
    { type: 'bar', name: 'overview-units', labels: names, sets: [{ label: statusLabel(), data: values }] });
  viz(card(g, { title: 'ความครอบคลุมรายหน่วยบริการ', sub: 'ร้อยละของ' + GOAL, col: 6, color: 'teal' }),
    { type: 'bar', name: 'overview-coverage', labels: names, sets: [{ label: 'ร้อยละ', data: cov }] });
  var s = msScope(data), days = [];
  for (var i = f.i0; i <= f.i1; i++) days.push(i);
  viz(card(g, { title: 'ผลงานรายวัน · ' + s.name, sub: F.gender || F.age >= 0 ? 'ต้นทางไม่มีข้อมูลอายุ/เพศแยกรายวัน' : statusLabel(), col: 12, color: 'purple' }),
    { type: 'line', name: 'overview-daily', time: true, labels: days.map(function (i) { return HCCore.thaiDate(data.dates[i], true); }),
      sets: [{ label: statusLabel(), data: days.map(function (i) { return F.gender || F.age >= 0 ? null : MSCalc.sumAt(s.e, [i], F.status); }) }] });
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
  viz(card(g, { title: GOAL + ' เทียบผลงาน', sub: 'คน', col: 12, color: 'blue' }),
    { type: 'bar', name: 'unit-target', labels: names, sets: [{ label: GOAL, data: rows.map(function (r) { return r[2]; }), color: '#C7D2FE' }, { label: statusLabel(), data: rows.map(function (r) { return r[3]; }), color: '#EC4899' }] });
  table(card(g, { title: 'ความครอบคลุมรายหน่วยบริการ', col: 12, color: 'teal' }),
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
/** ค่าของกลุ่มดัชนีวันที่: cov = ความครอบคลุมสะสม ณ วันสุดท้ายของกลุ่ม */
function measure(s, idx, cov) {
  if (!idx.length) return null;
  return cov ? pctOf(MSCalc.cumAt(s.e, idx[idx.length - 1], F.status), tgt(s.tg)) : MSCalc.sumAt(s.e, idx, F.status);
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
function calendar(g, data, days, cov, title) {
  var s = msScope(data), body = card(g, { title: title, sub: s.name + ' · ' + (cov ? 'ความครอบคลุมสะสม ณ สิ้นวัน (%)' : statusLabel() + ' รายวัน (คน)'), col: 12, color: 'purple' });
  var values = days.map(function (d) { var i = data.dates.indexOf(d); return i < 0 ? null : measure(s, [i], cov); });
  var max = Math.max.apply(null, values.filter(has).concat([0]));
  var html = ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'].map(function (n) { return '<div class="cal-dow">' + n + '</div>'; }).join('');
  for (var k = (new Date(days[0] + 'T00:00:00Z').getUTCDay() + 6) % 7; k > 0; k--) html += '<div></div>';
  days.forEach(function (d, i) {
    var v = values[i], a = has(v) && max > 0 ? 0.08 + 0.42 * v / max : 0;
    html += '<div class="cal-day' + (has(v) ? '' : ' na') + '" style="background:rgba(59,130,246,' + a.toFixed(2) + ')"><small>' + Number(d.slice(8)) + (d === data.ds.partial_date ? ' *' : '') + '</small><b>' + esc(fmt(v)) + '</b></div>';
  });
  add(body, 'cal-wrap', '<div class="cal">' + html + '</div>');
  analysisBox(body, MSCalc.analyze(days.map(function (d) { return HCCore.thaiDate(d, true); }), values, { unit: cov ? '%' : 'คน', time: true, cumulative: cov }));
  if (data.ds.partial_date && days.indexOf(data.ds.partial_date) >= 0) add(body, 'card-sub', '* ข้อมูลยังไม่ครบวัน');
}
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
      calendar(g, data, days, cov, 'ปฏิทินรายวัน · ' + cur.label);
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
  { id: 'overview', title: 'ภาพรวม', sub: 'อำเภอแม่สะเรียง', icon: 'fa-chart-pie', pages: [{ id: 'summary', title: 'สรุปภาพรวม', render: overview }] },
  { id: 'result', title: 'ผลการดำเนินงาน', sub: 'เทียบอำเภอในจังหวัด', icon: 'fa-scale-balanced', pages: [
    { id: 'district', title: 'เปรียบเทียบอำเภอ', render: compareDistricts },
    { id: 'age', title: 'กลุ่มอายุ เปรียบเทียบอำเภอ', render: compareAges }] },
  { id: 'monitor', title: 'Monitor ผลการดำเนินงาน', sub: 'ตารางและปฏิทิน', icon: 'fa-calendar-check', pages: periodPages(false, false) },
  { id: 'coverage', title: 'Monitor ความครอบคลุม', sub: 'เทียบเป้าหมาย', icon: 'fa-bullseye', pages: [
    { id: 'unit', title: 'รายหน่วยบริการ', render: coverageUnits },
    { id: 'age', title: 'รายกลุ่มอายุ', render: coverageAges }] },
  { id: 'trend', title: 'แนวโน้มผลการดำเนินงาน', sub: 'กราฟ', icon: 'fa-chart-line', pages: periodPages(false, true) },
  { id: 'covtrend', title: 'แนวโน้มความครอบคลุม', sub: 'กราฟ', icon: 'fa-arrow-trend-up', pages: periodPages(true, true) }
];

/* เมนูลิงก์ภายนอก: เติมท้ายแถวเมนูหลักทุกครั้งที่โครงกลางวาดเมนูใหม่ (ไม่แก้โครงกลาง) */
var LINKS = [{ title: 'Dashboard ข้อมูลประชากร', sub: 'เปิดในแท็บใหม่', icon: 'fa-people-group', url: 'https://person-hdc-mhs1.datamindsets.net/' }];
(function () {
  var cats = document.getElementById('cats');
  new MutationObserver(function () {
    if (cats.querySelector('.ext')) return;
    LINKS.forEach(function (l) {
      var a = document.createElement('a');
      a.className = 'cat-btn ext'; a.href = l.url; a.target = '_blank'; a.rel = 'noopener';
      a.innerHTML = '<i class="fa-solid ' + l.icon + '"></i><span><b>' + l.title + '</b><small>' + l.sub + '</small></span>';
      cats.appendChild(a);
    });
  }).observe(cats, { childList: true });
})();
