/* ค่าตั้งของหน้าเว็บ (ห้ามใส่ค่าลับ เพราะทุกคนอ่านได้) ใช้ข้อมูลชุดเดียวกับ Dashboard จังหวัด */
window.DASHBOARD_CONFIG = {
  dataUrls: [
    'https://health-checkup-mhs70.datamindsets.net/data/public-summary.json',
    'https://raw.githubusercontent.com/tvpwork-dotcom/health-checkup-2570/main/docs/data/public-summary.json' // สำรอง
  ],
  targetUrl: 'data/target.json',
  // ระบบสมาชิก (backend/): ว่าง = ยังไม่เปิดล็อกอิน · authUrl = เว็บแอปชุด Anyone, adminUrl = ชุดผู้ดูแล (Gmail)
  authUrl: '',
  adminUrl: ''
};
