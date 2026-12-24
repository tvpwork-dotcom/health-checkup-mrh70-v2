// สร้างอัตโนมัติจาก shared/calc.js ด้วย tools/sync-core.js — ห้ามแก้ไขโดยตรง
/* การคำนวณของ Dashboard แม่สะเรียง Version2: เป้าหมาย ความครอบคลุม และการจัดช่วงเวลา
 * แก้ที่ shared/calc.js เท่านั้น แล้วรัน npm run sync */
var MSCalc = (function (core) {
  'use strict';
  var GRAINS = [['day', 'รายวัน'], ['week', 'รายสัปดาห์'], ['month', 'รายเดือน'], ['quarter', 'รายไตรมาส'],
    ['half', 'ราย 6 เดือน'], ['y1', 'ราย 1 ปี'], ['y3', 'ราย 3 ปี'], ['y5', 'ราย 5 ปี']];
  var BASE_FY = 2570;
  var GOAL_PCT = 30;

  /** เป้าหมายรวมของหน่วยที่ส่งมา f = {type:'13'|'1'|'3', gender:''|'male'|'female'|'unknown', age:-1..6} */
  function target(units, f) {
    if (!units.length) return null;
    var types = f.type === '1' ? ['t1'] : f.type === '3' ? ['t3'] : ['t1', 't3'];
    var sexes = f.gender ? [{ male: 'm', female: 'f', unknown: 'u' }[f.gender]] : ['m', 'f', 'u'];
    var s = 0;
    units.forEach(function (u) {
      types.forEach(function (t) {
        sexes.forEach(function (g) { s += f.age >= 0 ? u[t][g][f.age] : core.sum(u[t][g]); });
      });
    });
    return s;
  }
  /** เป้าหมายดำเนินงาน = ร้อยละ GOAL_PCT ของประชากร ปัดเป็นจำนวนคน */
  function goal(pop) { return pop === null ? null : Math.round(pop * GOAL_PCT / 100); }
  /** ปีงบประมาณ (ต.ค.–ก.ย.) ไตรมาส และครึ่งปี */
  function fiscal(month) {
    var y = Number(month.slice(0, 4)), m = Number(month.slice(5, 7));
    var q = Math.floor(((m + 2) % 12) / 3) + 1;
    return { fy: y + 543 + (m >= 10 ? 1 : 0), q: q, half: q <= 2 ? 1 : 2 };
  }
  function monthLabel(month) { return core.thaiDate(month + '-01', true).replace(/^\d+ /, ''); }
  function weekStart(d) { return core.addDays(d, -((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7)); }
  function bucketOf(d, grain) {
    var month = d.slice(0, 7), f = fiscal(month);
    if (grain === 'week') { var w = weekStart(d); return { key: w, label: core.thaiDate(w, true) + ' – ' + core.thaiDate(core.addDays(w, 6), true) }; }
    if (grain === 'month') return { key: month, label: monthLabel(month) };
    if (grain === 'quarter') return { key: f.fy + '-Q' + f.q, label: 'ไตรมาส ' + f.q + '/' + f.fy };
    if (grain === 'half') return { key: f.fy + '-H' + f.half, label: 'ครึ่งปี ' + f.half + '/' + f.fy };
    if (grain === 'y1') return { key: String(f.fy), label: 'ปีงบ ' + f.fy };
    if (grain === 'y3' || grain === 'y5') {
      var n = grain === 'y3' ? 3 : 5, start = BASE_FY + Math.floor((f.fy - BASE_FY) / n) * n;
      return { key: String(start), label: 'ปีงบ ' + start + '–' + (start + n - 1) };
    }
    return { key: d, label: core.thaiDate(d, true) };
  }
  /** จัดดัชนีวันที่ i0..i1 เป็นกลุ่มตามความละเอียด */
  function buckets(dates, i0, i1, grain) {
    var out = [];
    for (var i = i0; i <= i1; i++) {
      var b = bucketOf(dates[i], grain), last = out[out.length - 1];
      if (!last || last.key !== b.key) out.push(last = { key: b.key, label: b.label, idx: [] });
      last.idx.push(i);
    }
    return out;
  }
  /** ไม่เกินเดือน = รายวัน เกินเดือน = รายสัปดาห์ */
  function autoGrain(from, to) { return to < core.addDays(from, 31) ? 'day' : 'week'; }
  /** เดือนทั้งหมดของไตรมาสหรือครึ่งปีที่มี month อยู่ */
  function periodMonths(month, grain) {
    var size = grain === 'quarter' ? 3 : 6;
    var y = Number(month.slice(0, 4)), m = Number(month.slice(5, 7));
    var start = y * 12 + m - 1 - (((m + 2) % 12) % size);
    var out = [];
    for (var k = start; k < start + size; k++) out.push(Math.floor(k / 12) + '-' + String(k % 12 + 1).padStart(2, '0'));
    return out;
  }
  /** ยอดของหน่วย/กลุ่มหน่วย ในวันที่ตามดัชนี คืน null เมื่อไม่มีข้อมูล */
  function sumAt(e, idx, status) {
    if (!e || !e.in_source || !e.d || !idx.length || (status !== 'total' && !e.dc)) return null;
    return idx.reduce(function (s, i) {
      return s + (status === 'active' ? e.d[i] - e.dc[i] : status === 'cancelled' ? e.dc[i] : e.d[i]);
    }, 0);
  }
  /** ยอดสะสมตั้งแต่เริ่มข้อมูลถึงดัชนี i */
  function cumAt(e, i, status) {
    var idx = [];
    for (var k = 0; k <= i; k++) idx.push(k);
    return sumAt(e, idx, status);
  }

  function num(v) { return v.toLocaleString('th-TH', { maximumFractionDigits: 2 }); }
  function signed(v) { return (v > 0 ? '+' : '') + num(v); }
  /** บทวิเคราะห์ตามข้อเท็จจริงของข้อมูลชุดหนึ่ง (ไม่มีข้อเสนอแนะ)
   * o = { unit:'คน'|'%'|'จุด', time: เรียงตามเวลา, cumulative: ค่าสะสม, diff: ส่วนต่างจากฐาน, base: ชื่อฐานในแกน } */
  function analyze(labels, values, o) {
    var unit = ' ' + (o.unit || 'คน'), rows = [], out = [];
    labels.forEach(function (l, i) { if (typeof values[i] === 'number' && isFinite(values[i])) rows.push({ l: l, v: values[i] }); });
    var missing = labels.length - rows.length;
    if (!rows.length) return ['ไม่มีข้อมูล (N/A) ทั้ง ' + num(labels.length) + ' รายการ'];
    var total = rows.reduce(function (s, r) { return s + r.v; }, 0), avg = total / rows.length;
    var sorted = rows.slice().sort(function (a, b) { return b.v - a.v; });
    var max = sorted[0], min = sorted[sorted.length - 1];
    function named(v) {
      var n = rows.filter(function (r) { return r.v === v; });
      return n.length > 2 ? num(n.length) + ' รายการ' : n.map(function (r) { return r.l; }).join(', ');
    }
    if (o.diff) {
      var up = rows.filter(function (r) { return r.v > 0; }), down = rows.filter(function (r) { return r.v < 0; });
      out.push('สูงกว่าฐาน ' + up.length + ' รายการ ต่ำกว่าฐาน ' + down.length + ' รายการ เท่าฐาน ' + (rows.length - up.length - down.length) + ' รายการ');
      if (max.v !== min.v) out.push('ส่วนต่างมากที่สุด: ' + max.l + ' ' + signed(max.v) + unit + ' น้อยที่สุด: ' + min.l + ' ' + signed(min.v) + unit);
    } else if (rows.length === 1) {
      out.push(max.l + ': ' + num(max.v) + unit);
    } else if (max.v === min.v) {
      out.push('ทุกรายการที่มีข้อมูลเท่ากันที่ ' + num(max.v) + unit);
    } else {
      out.push('สูงสุด: ' + named(max.v) + ' ' + num(max.v) + unit + ' ต่ำสุด: ' + named(min.v) + ' ' + num(min.v) + unit);
    }
    if (!o.diff && rows.length > 1) {
      if (o.time) {
        var last = rows[rows.length - 1], prev = rows[rows.length - 2];
        out.push('ล่าสุด ' + last.l + ': ' + num(last.v) + unit + ' เปลี่ยนจาก ' + prev.l + ' ' + signed(Math.round((last.v - prev.v) * 100) / 100) + (o.unit === '%' ? ' จุด' : unit));
      }
      if (o.unit === '%') out.push('ค่าเฉลี่ยของรายการที่แสดง (เฉลี่ยอย่างง่าย) ' + num(avg) + unit);
      else if (!o.cumulative) out.push('รวม ' + num(total) + unit + ' เฉลี่ย ' + num(avg) + unit + (o.time ? ' ต่อช่วง' : ' ต่อรายการ'));
      var zero = rows.filter(function (r) { return r.v === 0; }).length;
      if (zero) out.push('มีค่าเป็น 0 จำนวน ' + zero + ' จาก ' + rows.length + ' รายการที่มีข้อมูล');
    }
    var b = rows.filter(function (r) { return r.l === o.base; })[0];
    if (b && rows.length > 1) {
      var rank = 1 + rows.filter(function (r) { return r.v > b.v; }).length, gap = Math.round((b.v - avg) * 100) / 100;
      out.push(o.base + ' (ฐาน) ' + num(b.v) + unit + ' อันดับ ' + rank + ' จาก ' + rows.length + ' ' +
        (gap === 0 ? 'เท่ากับค่าเฉลี่ย' : (gap > 0 ? 'สูงกว่า' : 'ต่ำกว่า') + 'ค่าเฉลี่ย ' + num(Math.abs(gap)) + (o.unit === '%' ? ' จุด' : unit)));
    }
    if (missing) out.push('ไม่มีข้อมูล (N/A) ' + missing + ' รายการ');
    return out;
  }

  return { analyze: analyze, GRAINS: GRAINS, GOAL_PCT: GOAL_PCT, target: target, goal: goal, fiscal: fiscal, monthLabel: monthLabel, weekStart: weekStart, buckets: buckets,
    autoGrain: autoGrain, periodMonths: periodMonths, sumAt: sumAt, cumAt: cumAt };
})(typeof HCCore !== 'undefined' ? HCCore : require('./core.js'));
if (typeof module !== 'undefined' && module.exports) module.exports = MSCalc;
