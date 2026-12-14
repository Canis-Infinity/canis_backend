const { randomUUID } = require('node:crypto');
const { deliver, taipei } = require('../services/notificationEmail');
const { notificationLayout } = require('../services/notificationLayout');

function reportMessage(pdf) {
  const filename = 'Self-report.pdf';
  const size = pdf.length < 1_000_000
    ? `${Math.ceil(pdf.length / 1000)} KB`
    : `${(pdf.length / 1_000_000).toFixed(1)} MB`;
  const exported = taipei.format(new Date());
  const description = '請開啟 PDF 附件查看完整摘要。';
  const privacy = '附件含個人健康資料，請妥善保管。若需轉寄，請先確認收件人與附件內容。';
  const html = notificationLayout({
    site: 'self',
    title: '回診摘要',
    status: '已匯出',
    positive: true,
    description,
    content: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f6fb;border:1px solid #dce5f1;border-radius:12px">
      <tr><td width="50" style="padding:18px 0 18px 16px"><span style="display:inline-block;background:#ffe2dc;color:#9c3421;padding:12px 8px;border-radius:8px;font-size:13px;font-weight:bold">PDF</span></td>
      <td style="padding:16px 12px;font-size:16px;font-weight:bold;line-height:1.5">${filename}<br><span style="font-size:13px;font-weight:normal;color:#53647c">${size} &nbsp;·&nbsp; 1 份附件</span></td></tr>
    </table>
    <p style="margin:14px 0 24px;font-size:13px;line-height:1.6;color:#53647c">匯出時間（台灣）&nbsp; ${exported}</p>
    <p style="margin:0;border-left:3px solid #5275b1;padding-left:14px;font-size:14px;line-height:1.8;color:#43546b"><strong>隱私提醒</strong><br>${privacy}</p>`,
  });
  return {
    subject: '[Self] 您匯出的 PDF 報表',
    text: [description, `${filename}（${size}）`, `匯出時間（台灣）${exported}`, privacy].join('\n'),
    html,
    attachments: [{ filename, content: pdf.toString('base64') }],
  };
}

// Leave room for Base64, MIME line breaks and headers within the 40 MB message limit.
const maxPdfBytes = 28_000_000;

function oversizedReport() {
  return Object.assign(
    new Error('PDF 附件過大，請縮短日期區間、取消包含圖片或改用下載。'),
    { status: 422 },
  );
}

module.exports = async function sendReport(email, pdf) {
  if (pdf.length > maxPdfBytes) throw oversizedReport();
  const result = await deliver({
    site: 'self',
    event: 'report',
    to: email,
    key: `self-report-${randomUUID()}`,
    message: reportMessage(pdf),
  });
  if (result.code === 413) throw oversizedReport();
  return result.sent;
};
