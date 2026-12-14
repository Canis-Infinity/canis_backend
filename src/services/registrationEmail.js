const env = require('../config/env');
const { deliver, taipei } = require('./notificationEmail');

const { notificationLayout } = require('./notificationLayout');
const { escapeHtml } = require('../utils/escapeHtml');

const sites = { self: 'Self', debt: 'Debt', thrift: 'Thrift' };

function notifyRegistration(site, { _id, name, email, createdAt, status }) {
  const state = status === 'pending' ? '待核准' : '已啟用';
  const subject = `[${sites[site]}] 新帳號註冊（${state}）`;
  const text = [
    subject,
    '',
    `名稱：${name.replace(/\s+/g, ' ')}`,
    `信箱：${email}`,
    `註冊時間：${taipei.format(createdAt)}（台灣時間）`,
  ].join('\n');
  const pending = status === 'pending';
  const fields = [
    ['名稱', name],
    ['電子信箱', email],
    ['註冊時間', taipei.format(createdAt)],
  ];
  const html = notificationLayout({
    site,
    title: '新帳號註冊',
    status: state,
    description: pending
      ? '收到一筆註冊申請，請前往使用者管理審核。'
      : '新會員已完成註冊，可直接登入商店。',
    action: pending ? '前往審核' : '查看使用者',
    path: site === 'thrift' ? '/admin/users' : '/admin',
    content: `<table width="100%" cellpadding="0" cellspacing="0" style="table-layout:fixed;font-size:15px;line-height:1.6;text-align:left">
    ${fields
      .map(
        ([label, value]) => `<tr>
      <th scope="row" width="82" style="width:82px;text-align:left;padding:14px 0;border-bottom:1px solid #e4eaf1;color:#58697f;font-weight:normal;vertical-align:top">${label}</th>
      <td style="padding:14px 0;border-bottom:1px solid #e4eaf1;font-weight:bold;word-break:break-all">${escapeHtml(value)}</td>
    </tr>`,
      )
      .join('')}</table>`,
  });
  const key = `registration-${site}-${_id}`;
  return deliver({
    site,
    event: 'registration',
    to: env.registrationToEmail,
    key,
    message: { subject, text, html },
  });
}

function notifyApproval(site, { _id, email, __v }) {
  const subject = `[${sites[site]}] 帳號審核已通過`;
  const description = `歡迎使用 ${sites[site]}，您的帳號已啟用。`;
  const instructions = '請使用註冊時的電子信箱和密碼登入。';
  const text = [subject, description, instructions].join('\n');
  const html = notificationLayout({
    site,
    title: '帳號審核已通過',
    status: '已啟用',
    description,
    content: `<p style="margin:0;font-size:16px;line-height:1.8">${instructions}</p>`,
    action: `登入 ${sites[site]}`,
    path: '/login',
  });
  return deliver({
    site,
    event: 'approval',
    to: email,
    key: `approval-${site}-${_id}-${__v}`,
    message: { subject, text, html },
  });
}

module.exports = { notifyRegistration, notifyApproval };
