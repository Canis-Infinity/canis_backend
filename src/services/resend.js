const env = require('../config/env');

async function sendEmail({ from, to, key, message }) {
  if (!env.resendApiKey || !from || !to)
    return { status: 'skipped', error: 'Resend 尚未設定' };

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.resendApiKey}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': key,
    },
    signal: AbortSignal.timeout(message.attachments?.length ? 15000 : 5000),
    body: JSON.stringify({
      ...message,
      from,
      to: [to],
    }),
  });
  if (!response.ok)
    throw Object.assign(new Error(`Resend API 回應 ${response.status}`), {
      status: response.status,
    });
  const result = await response.json();
  return { status: 'sent', messageId: result.id || '' };
}

module.exports = { sendEmail };
