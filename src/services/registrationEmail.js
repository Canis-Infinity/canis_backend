const env = require('../config/env');
const { deliver, taipei } = require('./notificationEmail');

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
  const key = `registration-${site}-${_id}`;
  return deliver({
    site,
    event: 'registration',
    to: env.registrationToEmail,
    key,
    message: { subject, text },
  });
}

module.exports = { notifyRegistration };
