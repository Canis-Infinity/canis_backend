const { setTimeout: delay } = require('node:timers/promises');
const { z } = require('zod');
const env = require('../config/env');
const logger = require('../utils/logger');
const { sendEmail } = require('./resend');

const taipei = new Intl.DateTimeFormat('zh-TW', {
  timeZone: 'Asia/Taipei',
  dateStyle: 'long',
  timeStyle: 'short',
});

async function deliver({ site, event, to, key, message }) {
  if (!to) return { sent: false };
  const from = env.notificationFromEmail[site];
  const context = { site, event };
  if (!z.email().safeParse(to).success) {
    logger.error(context, '通知收件人格式錯誤');
    return { sent: false };
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const result = await sendEmail({
        apiKey: env.notificationResendApiKey,
        from,
        to,
        key,
        message,
      });
      if (result.status === 'skipped')
        logger.warn(context, '通知未設定寄件服務');
      else
        logger.info(
          { ...context, messageId: result.messageId },
          '通知已送交 Resend',
        );
      return { sent: result.status === 'sent' };
    } catch (error) {
      const code = error.status;
      if (attempt === 0 && (!code || code === 429 || code >= 500)) {
        await delay(1000);
        continue;
      }
      logger.error({ ...context, code: code || 'network' }, '通知寄送失敗');
      return { sent: false, code };
    }
  }
}

module.exports = { deliver, taipei };
