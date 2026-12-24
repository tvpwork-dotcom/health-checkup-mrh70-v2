/* ค่าตั้งของหน้าเว็บ (ห้ามใส่ค่าลับ เพราะทุกคนอ่านได้) ใช้ข้อมูลชุดเดียวกับ Dashboard จังหวัด */
window.DASHBOARD_CONFIG = {
  dataUrls: [
    'https://health-checkup-mhs70.datamindsets.net/data/public-summary.json',
    'https://raw.githubusercontent.com/tvpwork-dotcom/health-checkup-2570/main/docs/data/public-summary.json' // สำรอง
  ],
  targetUrl: 'data/target.json',
  // ระบบสมาชิก (backend/): ว่าง = ยังไม่เปิดล็อกอิน · authUrl = เว็บแอปชุด Anyone, adminUrl = ชุดผู้ดูแล (Gmail)
  // ช่วงทดลอง: เปิดล็อกอินเฉพาะ ?login=test (และลิงก์จากอีเมล/หน้าผู้ดูแล) ผู้เข้าชมทั่วไปเห็นเว็บเหมือนเดิม
  authUrl: /[?&]login=test\b/.test(location.search) || /^#(reset|admin)=/.test(location.hash) || !!window.MSEntry
    ? 'https://script.google.com/macros/s/AKfycbwISnVZpvV0HIrbc_ZemSvNsuwbZuTpX1sk-S9Pr34FGaOz9y-j_ptKTs8s0Y7jFEN83Q/exec' : '',
  adminUrl: 'https://script.google.com/macros/s/AKfycbxEAIAFJ9XjuKu3fIDbe6i9Sh7TzqvzLXOKr1HQSVKk_8MEy_irdsQaHIhoRBPHvXqugQ/exec'
};
