"""สร้าง docs/data/target.json (ยอดรวมประชากรเป้าหมาย) จากไฟล์ Excel
ใช้: python3 -I tools/build-target.py <ไฟล์.xlsx>
อ่านเฉพาะชีต "ประชากรรายอายุ" ไม่อ่านชีตอื่น (มีอีเมลผู้บันทึก) และห้ามนำไฟล์ Excel ขึ้น repo"""
import json, os, sys, openpyxl

GROUPS = [5, 12, 24, 34, 44, 59, 120]  # อายุสูงสุดของแต่ละกลุ่ม ตรงกับ public-summary.json; ช่องที่ 8 = เกิน 120 ปี

def kind(name):
    if name.startswith('โรงพยาบาลส่งเสริมสุขภาพตำบล'): return 'รพ.สต.'
    return 'โรงพยาบาล' if name.startswith('โรงพยาบาล') else 'อื่น'

def main(path):
    ws = openpyxl.load_workbook(path, read_only=True, data_only=True)['ประชากรรายอายุ']
    rows = ws.iter_rows(values_only=True)
    col = {h: i for i, h in enumerate(next(rows))}
    units, rounds = {}, set()
    for r in rows:
        if r[col['รหัสหน่วยบริการ']] is None: continue
        rounds.add(r[col['รอบข้อมูล']])
        code = '%05d' % int(r[col['รหัสหน่วยบริการ']])
        name = r[col['หน่วยบริการ']]
        u = units.setdefault(code, {'name': name, 'district': r[col['อำเภอ']], 'type': kind(name),
                                    **{t: {g: [0] * 8 for g in 'mfu'} for t in ('t1', 't3')}})
        age = int(r[col['อายุ']])
        a = next((i for i, top in enumerate(GROUPS) if age <= top), 7)
        for t, label in (('t1', 'Type1'), ('t3', 'Type3')):
            total = int(r[col[label]] or 0)
            m, f = int(r[col[label + ' ชาย']] or 0), int(r[col[label + ' หญิง']] or 0)
            u[t]['m'][a] += m; u[t]['f'][a] += f; u[t]['u'][a] += total - m - f
    assert len(rounds) == 1, rounds
    out = os.path.join(os.path.dirname(__file__), '..', 'docs', 'data', 'target.json')
    with open(out, 'w', encoding='utf-8') as fh:
        json.dump({'round': rounds.pop(), 'units': units}, fh, ensure_ascii=False, separators=(',', ':'))
    print(len(units), 'หน่วย', sum(sum(sum(u[t].values(), [])) for u in units.values() for t in ('t1', 't3')), 'คน')

main(sys.argv[1])
