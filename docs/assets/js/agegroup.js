/* ภาพรวมกลุ่มอายุ: การ์ดอินโฟกราฟิกจากข้อมูลจริง + บันทึกเป็นรูป 16:9
 * MSAge.render(m) คืน HTML (#agShot), MSAge.savePng(filename)
 * m = { network, system, title, highlight, lead: [], asOf, refs: [], ages: ['0-5',...],
 *       rows: [{ name, counts: [7] | null, goals: [7], total, goal }], goals: [7], goal }  (ไม่มีข้อมูล = null) */
(function () {
  'use strict';
  function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function has(v) { return v !== null && v !== undefined && v === v; }
  function num(v) { return has(v) ? v.toLocaleString('en-US') : 'N/A'; }
  function pct(a, b) { return has(a) && b > 0 ? a / b * 100 : null; }
  function p1(v) { return has(v) ? (Math.round(v * 10) / 10).toLocaleString('en-US') + '%' : 'N/A'; }
  function level(v) { return !has(v) ? 'na' : v >= 100 ? 'c4' : v >= 50 ? 'c3' : v >= 20 ? 'c2' : 'c1'; }
  function sum(list) { return list.reduce(function (a, b) { return a + (b || 0); }, 0); }
  function ageName(a) { return a.replace('-', '–') + ' ปี'; }

  /** ค่ารวมทั้งอำเภอและข้อความประเด็นสำคัญ คำนวณจากข้อมูลชุดที่ส่งมาเท่านั้น */
  function summary(m) {
    var known = m.rows.filter(function (r) { return r.counts; });
    var counts = m.ages.map(function (_, i) { return known.length ? sum(known.map(function (r) { return r.counts[i]; })) : null; });
    var total = known.length ? sum(counts) : null;
    var cov = counts.map(function (v, i) { return pct(v, m.goals[i]); });
    var points = [];
    if (total > 0) {
      var older = counts[5] + counts[6];
      points.push('อายุ 45 ปีขึ้นไป ' + num(older) + ' คน คิดเป็น ' + p1(pct(older, total)) + ' ของผู้ลงทะเบียนทั้งหมด');
      var top = known.reduce(function (a, b) { return b.total > a.total ? b : a; });
      var lead = m.ages.filter(function (_, i) { return top.counts[i] > 0 && known.every(function (r) { return r.counts[i] <= top.counts[i]; }); });
      points.push(top.name + ' ลงทะเบียนสูงสุด ' + num(top.total) + ' คน' + (lead.length === m.ages.length ? ' และสูงสุดทุกกลุ่มอายุ' : lead.length ? ' และสูงสุดในกลุ่ม ' + lead.map(ageName).join(', ') : ''));
      var idx = cov.map(function (v, i) { return i; }).filter(function (i) { return has(cov[i]); }).sort(function (a, b) { return cov[b] - cov[a]; });
      if (idx.length > 1) points.push('ครอบคลุมเป้าหมายสูงสุดในกลุ่ม ' + ageName(m.ages[idx[0]]) + ' ' + p1(cov[idx[0]]) + ' ต่ำสุดในกลุ่ม ' + ageName(m.ages[idx[idx.length - 1]]) + ' ' + p1(cov[idx[idx.length - 1]]));
      var units = known.filter(function (r) { return r.goal > 0; }).sort(function (a, b) { return pct(b.total, b.goal) - pct(a.total, a.goal); });
      if (units.length > 1) {
        var low = pct(units[units.length - 1].total, units[units.length - 1].goal);
        var ties = units.filter(function (r) { return pct(r.total, r.goal) === low; });
        points.push('ครอบคลุมรายหน่วยสูงสุด ' + units[0].name + ' ' + p1(pct(units[0].total, units[0].goal)) + ' ต่ำสุด ' + (ties.length > 1 ? ties.length + ' หน่วย ที่ ' : ties[0].name + ' ') + p1(low));
      }
    }
    return { counts: counts, total: total, cov: cov, points: points };
  }

  function kpi(cls, label, value, share, note) {
    return '<div class="ag-kpi ' + cls + '"><h4>' + esc(label) + '</h4><p><b>' + num(value) + '</b><small>คน</small>' + (share ? '<em>(' + share + ')</em>' : '') + '</p><span>' + esc(note) + '</span></div>';
  }
  function cell(v, goal) { var c = pct(v, goal); return '<td class="' + level(c) + '" title="' + esc('เป้าหมาย ' + num(goal) + ' คน') + '"><b>' + num(v) + '</b>' + (has(c) ? '<i>' + p1(c) + '</i>' : '') + '</td>'; }

  function sortRows(list) {
    var key = function (r) { var c = pct(r.total, r.goal); return has(c) ? c : -1; };
    return list.slice().sort(function (a, b) { return key(b) - key(a) || (b.total || 0) - (a.total || 0); });
  }
  function render(m) {
    var s = summary(m), max = Math.max.apply(null, s.counts.concat([0]));
    var covAll = pct(s.total, m.goal);
    var older = has(s.total) ? sum(s.counts.slice(4)) : null, olderGoal = sum(m.goals.slice(4));
    var best = max > 0 ? s.counts.indexOf(max) : -1;
    var bars = m.ages.map(function (a, i) {
      var w = max > 0 ? Math.max(s.counts[i] > 0 ? 2 : 0, s.counts[i] / max * 100) : 0;
      return '<div class="ag-bar' + (i === best ? ' top' : '') + '"><span class="ag-age">' + esc(ageName(a)) + '</span><div><div class="ag-track"><span class="ag-fill a' + i + '" style="width:' + w.toFixed(1) + '%"></span></div>' +
        '<p><b>' + num(s.counts[i]) + '</b> คน (' + p1(pct(s.counts[i], s.total)) + ') · เป้าหมาย ' + num(m.goals[i]) + ' · ครอบคลุม <b>' + p1(s.cov[i]) + '</b></p></div></div>';
    }).join('');
    // เรียงตามความครอบคลุมรวมของหน่วยจากมากไปน้อย (คำนวณใหม่ตามข้อมูลทุกครั้ง) เท่ากันดูจำนวนคน ไม่มีข้อมูลอยู่ท้าย
    var rows = sortRows(m.rows);
    var table = '<table class="ag-table"><thead><tr><th>หน่วยบริการ</th>' + m.ages.map(function (a) { return '<th>' + esc(a.replace('-', '–')) + '</th>'; }).join('') + '<th>รวม</th><th>เป้าหมาย</th><th>ครอบคลุม</th></tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr><th>' + esc(r.name) + '</th>' + m.ages.map(function (_, i) { return cell(r.counts ? r.counts[i] : null, r.goals[i]); }).join('') +
          '<td class="ag-sum">' + num(r.total) + '</td><td>' + num(r.goal) + '</td><td class="' + level(pct(r.total, r.goal)) + '"><b>' + p1(pct(r.total, r.goal)) + '</b></td></tr>';
      }).join('') +
      '</tbody><tfoot><tr><th>รวมทั้งอำเภอ</th>' + s.counts.map(function (v) { return '<td>' + num(v) + '</td>'; }).join('') + '<td>' + num(s.total) + '</td><td>' + num(m.goal) + '</td><td>' + p1(covAll) + '</td></tr>' +
      '<tr class="ag-goal"><th>เป้าหมาย 30%</th>' + m.goals.map(function (v) { return '<td>' + num(v) + '</td>'; }).join('') + '<td colspan="3"></td></tr></tfoot></table>';
    return head(m) +
      '<div class="ag-kpis">' +
        kpi('k1', 'ลงทะเบียนจริง', s.total, '', 'เป้าหมาย 30% ' + num(m.goal) + ' คน · ครอบคลุม ' + p1(covAll)) +
        kpi('k2', 'อายุ 35 ปีขึ้นไป', older, p1(pct(older, s.total)), 'เป้าหมายกลุ่มนี้ ' + num(olderGoal) + ' คน · ครอบคลุม ' + p1(pct(older, olderGoal))) +
        kpi('k3', best < 0 ? 'กลุ่มอายุที่ลงทะเบียนมากที่สุด' : 'มากที่สุด อายุ ' + ageName(m.ages[best]), best < 0 ? null : max, best < 0 ? '' : p1(pct(max, s.total)), best < 0 ? 'ยังไม่มีข้อมูล' : 'ครอบคลุมเป้าหมายกลุ่มนี้ ' + p1(s.cov[best])) +
      '</div>' +
      '<div class="ag-body"><section class="ag-box"><h3>ผู้ลงทะเบียนตามกลุ่มอายุ (คน)</h3>' + bars + '</section>' +
        '<section class="ag-box"><h3>จำนวนและความครอบคลุมตามกลุ่มอายุ รายหน่วยบริการ (เรียงตามความครอบคลุม)</h3><div class="ag-scroll">' + table + '</div>' +
        '<p class="ag-legend">ตัวเลขเล็กคือความครอบคลุมเป้าหมายของช่องนั้น <span class="c1">ต่ำกว่า 20%</span><span class="c2">20–49%</span><span class="c3">50–99%</span><span class="c4">100% ขึ้นไป</span><span class="na">ไม่มีข้อมูล</span></p></section></div>' +
      tail(m, s.points);
  }
  function head(m) {
    return '<div class="ag" id="agShot">' +
      '<header class="ag-head"><p class="ag-net">' + esc(m.network) + '</p><p class="ag-sys">' + esc(m.system) + '</p><h2>' + esc(m.title) + ' <em>' + esc(m.highlight) + '</em></h2>' +
      '<p class="ag-lead">' + m.lead.map(esc).join(' · ') + '</p><p class="ag-date">' + esc(m.asOf) + '</p></header>';
  }
  function tail(m, points) {
    return (points.length ? '<div class="ag-points"><h3>ประเด็นสำคัญ</h3><ol>' + points.map(function (t, i) { return '<li><b>' + (i + 1) + '</b><span>' + esc(t) + '</span></li>'; }).join('') + '</ol></div>' : '') +
      '<footer class="ag-foot">' + m.refs.map(esc).join('<br>') + '</footer></div>';
  }

  /* ---------- แยกประเภทหน่วยบริการ: m.types = [{ name, units, missing: [ชื่อ], counts: [7] | null, goals: [7], total, goal }] ---------- */
  function typeSummary(m) {
    var known = m.types.filter(function (t) { return t.counts; });
    var counts = m.ages.map(function (_, i) { return known.length ? sum(known.map(function (t) { return t.counts[i]; })) : null; });
    var total = known.length ? sum(counts) : null;
    var points = [];
    if (total > 0) {
      points.push('สัดส่วนผู้ลงทะเบียน: ' + known.map(function (t) { return t.name + ' ' + num(t.total) + ' คน (' + p1(pct(t.total, total)) + ')'; }).join(' · '));
      var byCov = known.filter(function (t) { return t.goal > 0; }).sort(function (a, b) { return pct(b.total, b.goal) - pct(a.total, a.goal); });
      if (byCov.length > 1) {
        var hi = byCov[0], lo = byCov[byCov.length - 1];
        points.push('ความครอบคลุม ' + hi.name + ' ' + p1(pct(hi.total, hi.goal)) + ' เทียบ ' + lo.name + ' ' + p1(pct(lo.total, lo.goal)) + ' ต่างกัน ' + p1(pct(hi.total, hi.goal) - pct(lo.total, lo.goal)).replace('%', ' จุดร้อยละ'));
      }
      points.push('กลุ่มอายุที่ลงทะเบียนมากที่สุด: ' + known.filter(function (t) { return t.total > 0; }).map(function (t) {
        var i = t.counts.indexOf(Math.max.apply(null, t.counts));
        return t.name + ' ' + ageName(m.ages[i]) + ' ' + num(t.counts[i]) + ' คน';
      }).join(' · '));
      if (byCov.length > 1) {
        var gaps = m.ages.map(function (_, i) { var a = pct(byCov[0].counts[i], byCov[0].goals[i]), b = pct(byCov[1].counts[i], byCov[1].goals[i]); return has(a) && has(b) ? { i: i, a: a, b: b, d: Math.abs(a - b) } : null; }).filter(Boolean).sort(function (x, y) { return y.d - x.d; });
        if (gaps.length) points.push('กลุ่มอายุที่ความครอบคลุมต่างกันมากที่สุด ' + ageName(m.ages[gaps[0].i]) + ': ' + byCov[0].name + ' ' + p1(gaps[0].a) + ' · ' + byCov[1].name + ' ' + p1(gaps[0].b));
      }
    }
    return { counts: counts, total: total, points: points };
  }
  function renderTypes(m) {
    var s = typeSummary(m);
    var max = Math.max.apply(null, [0].concat.apply([0], m.types.map(function (t) { return t.counts || []; })));
    var cards = m.types.map(function (t, n) {
      return kpi('t' + n, t.name + ' (' + t.units + ' แห่ง)', t.total, has(pct(t.total, s.total)) ? p1(pct(t.total, s.total)) : '', 'เป้าหมาย 30% ' + num(t.goal) + ' คน · ครอบคลุม ' + p1(pct(t.total, t.goal)));
    }).join('') + kpi('k3', 'รวมทั้งอำเภอ', s.total, '', 'เป้าหมาย 30% ' + num(m.goal) + ' คน · ครอบคลุม ' + p1(pct(s.total, m.goal)));
    var bars = m.ages.map(function (a, i) {
      return '<div class="ag-bar"><span class="ag-age">' + esc(ageName(a)) + '</span><div>' + m.types.map(function (t, n) {
        var v = t.counts ? t.counts[i] : null, w = max > 0 && v > 0 ? Math.max(2, v / max * 100) : 0;
        return '<div class="ag-pair"><div class="ag-track"><span class="ag-fill t' + n + '" style="width:' + w.toFixed(1) + '%"></span></div><p><b>' + num(v) + '</b> · ' + p1(pct(v, t.goals[i])) + '</p></div>';
      }).join('') + '</div></div>';
    }).join('');
    var legend = '<p class="ag-legend ag-key">' + m.types.map(function (t, n) { return '<span class="t' + n + '"></span>' + esc(t.name); }).join('') + ' · ตัวเลข: คน · ครอบคลุม</p>';
    var groups = m.types.concat([{ name: 'รวมทั้งอำเภอ', counts: s.total === null ? null : s.counts, goals: m.goals, total: s.total, goal: m.goal }]);
    var trio = function (v, g) { var c = pct(v, g); return '<td class="ag-n">' + num(v) + '</td><td>' + num(g) + '</td><td class="' + level(c) + '"><b>' + p1(c) + '</b></td>'; };
    var table = '<table class="ag-table ag-types"><thead><tr><th rowspan="2">กลุ่มอายุ</th>' + groups.map(function (g) { return '<th colspan="3">' + esc(g.name) + '</th>'; }).join('') + '</tr><tr>' +
      groups.map(function () { return '<th>ลงทะเบียน</th><th>เป้าหมาย</th><th>ครอบคลุม</th>'; }).join('') + '</tr></thead><tbody>' +
      m.ages.map(function (a, i) { return '<tr><th>' + esc(ageName(a)) + '</th>' + groups.map(function (g) { return trio(g.counts ? g.counts[i] : null, g.goals[i]); }).join('') + '</tr>'; }).join('') +
      '</tbody><tfoot><tr><th>รวม</th>' + groups.map(function (g) { return '<td>' + num(g.total) + '</td><td>' + num(g.goal) + '</td><td>' + p1(pct(g.total, g.goal)) + '</td>'; }).join('') + '</tr></tfoot></table>';
    var missing = [].concat.apply([], m.types.map(function (t) { return t.missing; }));
    return head(m) + '<div class="ag-kpis">' + cards + '</div>' +
      '<div class="ag-body"><section class="ag-box"><h3>เปรียบเทียบตามกลุ่มอายุ</h3>' + bars + legend + '</section>' +
      '<section class="ag-box"><h3>ผลงาน เป้าหมาย และความครอบคลุม แยกประเภทหน่วยบริการ</h3><div class="ag-scroll">' + table + '</div>' +
      (missing.length ? '<p class="ag-legend">' + esc(missing.join(', ')) + ' ไม่ปรากฏในต้นทาง ไม่มีผลงาน แต่ยังนับรวมในเป้าหมาย</p>' : '') + '</section></div>' +
      tail(m, s.points);
  }

  var OUT_W = 3840, OUT_H = 2160;
  function savePng(filename) {
    var el = document.getElementById('agShot');
    if (!el || !window.html2canvas) { alert('โหลดส่วนส่งออกภาพไม่ได้'); return; }
    window.html2canvas(el, {
      scale: 2, backgroundColor: '#F0FAFD', windowWidth: 2400, windowHeight: 1600,
      onclone: function (doc, copy) { copy.classList.add('ag-export'); }
    }).then(function (cv) {
      var out = document.createElement('canvas'); out.width = OUT_W; out.height = OUT_H;
      var g = out.getContext('2d'), k = Math.min(OUT_W / cv.width, OUT_H / cv.height);
      g.fillStyle = '#F0FAFD'; g.fillRect(0, 0, OUT_W, OUT_H);
      g.imageSmoothingQuality = 'high';
      g.drawImage(cv, (OUT_W - cv.width * k) / 2, (OUT_H - cv.height * k) / 2, cv.width * k, cv.height * k);
      var a = document.createElement('a'); a.href = out.toDataURL('image/png'); a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    }).catch(function (e) { console.error(e); alert('สร้างรูปไม่สำเร็จ'); });
  }
  window.MSAge = { sortRows: sortRows, render: render, summary: summary, renderTypes: renderTypes, typeSummary: typeSummary, savePng: savePng };
})();
