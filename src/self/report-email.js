const { randomUUID } = require('node:crypto');
const { deliver } = require('../services/notificationEmail');

module.exports = function sendReport(email, pdf) {
  return deliver({
    site: 'self',
    event: 'report',
    to: email,
    key: `self-report-${randomUUID()}`,
    message: {
      subject: '[Self] 您匯出的 PDF 報表',
      text: '附件為您剛才匯出的回診摘要，內含個人資料，請妥善保管。',
      attachments: [{ filename: 'Self-report.pdf', content: pdf.toString('base64') }],
    },
  });
};
