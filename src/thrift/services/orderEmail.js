const { ThriftUser } = require('../models');
const { deliver, taipei } = require('../../services/notificationEmail');
const logger = require('../../utils/logger');

const { notificationLayout } = require('../../services/notificationLayout');
const { escapeHtml } = require('../../utils/escapeHtml');

const money = (value) => 'NT$ ' + value.toLocaleString('zh-TW');

function orderMessage(order, items) {
  const subject = `[Thrift] 新訂單 ${order.number}`;
  const subtotal = items.reduce(
    (sum, item) => sum + item.quantity * item.price,
    0,
  );
  const text = [
    subject,
    `下單時間：${taipei.format(new Date(order.createdAt))}（台灣時間）`,
    '',
    ...items.map(
      (item) =>
        `${item.name.replace(/\s+/g, ' ')} × ${item.quantity}　NT$ ${item.price * item.quantity}`,
    ),
    '',
    `你的商品小計：NT$ ${subtotal}`,
    '請登入 Thrift 的訂單管理查看詳情。',
  ].join('\n');
  const html = notificationLayout({
    site: 'thrift',
    title: '收到新訂單',
    status: '待確認',
    description: `訂單編號　${order.number}`,
    action: '前往訂單管理',
    path: '/admin/orders',
    content: `<p style="margin:0 0 22px;font-size:14px;color:#58697f">下單時間　${escapeHtml(taipei.format(new Date(order.createdAt)))}</p>
    <table width="100%" cellpadding="0" cellspacing="0" style="table-layout:fixed;font-size:14px;line-height:1.6">
    <thead><tr style="color:#58697f">
      <th scope="col" align="left" style="padding-bottom:10px">商品</th>
      <th scope="col" width="44" align="center" style="padding-bottom:10px">數量</th>
      <th scope="col" width="108" align="right" style="padding-bottom:10px">金額</th>
    </tr></thead>
    <tbody>${items
      .map(
        (item) => `<tr>
      <td style="border-top:1px solid #e4eaf1;padding:14px 6px 14px 0;word-break:break-word;font-weight:bold">${escapeHtml(item.name)}</td>
      <td align="center" style="border-top:1px solid #e4eaf1;padding:14px 0">${escapeHtml(item.quantity)}</td>
      <td align="right" style="border-top:1px solid #e4eaf1;padding:14px 0;overflow-wrap:anywhere">${money(item.price * item.quantity)}</td>
    </tr>`,
      )
      .join('')}</tbody></table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:10px;background:#e5f6f1;color:#075c51;border-radius:10px">
    <tr><td style="padding:17px 0 17px 14px;font-size:14px;font-weight:bold">你的商品小計</td>
    <td align="right" style="padding:17px 14px 17px 4px;font-size:20px;font-weight:bold;overflow-wrap:anywhere">${money(subtotal)}</td></tr></table>`,
  });
  return { subject, text, html };
}

async function notifyOwners(order, creators) {
  try {
    const groups = new Map();
    for (const item of order.items) {
      const id = creators.get(item.product);
      if (!id) continue;
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id).push(item);
    }
    const users = await ThriftUser.find({
      _id: { $in: [...groups.keys()] },
      role: 'admin',
      status: 'active',
    })
      .select('email')
      .lean();
    if (
      users.length !== groups.size ||
      order.items.some((item) => !creators.get(item.product))
    )
      logger.warn({ orderId: order.id }, '部分商品缺少可通知的建立者');
    for (const user of users) {
      const id = String(user._id);
      await deliver({
        site: 'thrift',
        event: 'order',
        to: user.email,
        key: `order-${order.id}-${id}`,
        message: orderMessage(order, groups.get(id)),
      });
    }
  } catch {
    logger.error({ orderId: order.id }, '無法處理商品建立者通知');
  }
}

module.exports = { notifyOwners };
