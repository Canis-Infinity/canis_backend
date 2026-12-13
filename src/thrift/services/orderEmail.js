const { ThriftUser } = require('../models');
const { deliver, taipei } = require('../../services/notificationEmail');
const logger = require('../../utils/logger');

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
  return { subject, text };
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
