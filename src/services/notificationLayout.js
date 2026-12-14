const env = require('../config/env');
const { escapeHtml } = require('../utils/escapeHtml');

function actionButton(site, path, label, color) {
  const domain = env.notificationDomain;
  if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(domain))
    return '';
  return `<a href="https://${site}.${domain}${path}" style="background:${color};color:#fff;font-size:15px;font-weight:bold;line-height:24px;display:inline-block;padding:11px 20px;border-radius:9px;text-decoration:none">${escapeHtml(label)} &nbsp; →</a>`;
}

function notificationLayout({
  site,
  title,
  status,
  description,
  content,
  action,
  path,
  positive = status === '已啟用',
}) {
  const color = site === 'thrift' ? '#0b7065' : '#2452bc';
  const button = action && path && actionButton(site, path, action, color);
  return `<!doctype html>
<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>@media only screen and (max-width:480px){.pad{padding:22px 18px!important}.outer{padding:14px 8px!important}.heading{font-size:24px!important}}</style>
</head>
<body style="margin:0;background:#eef2f6;color:#16243a;font-family:Arial,'PingFang TC','Microsoft JhengHei',sans-serif">
<div style="display:none;max-height:0;overflow:hidden">${escapeHtml(description)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#eef2f6"><tr><td class="outer" align="center" style="padding:36px 14px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fff;text-align:left;border-radius:18px;border:1px solid #dae2eb">
<tr><td class="pad" style="background:#15243b;border-radius:17px 17px 0 0;padding:28px 32px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>
<td style="font-size:13px;font-weight:bold;letter-spacing:2px;color:#fff">CANIS <span style="color:#8da2bf">/</span> ${escapeHtml(site.toUpperCase())}</td>
<td align="right"><span style="display:inline-block;padding:5px 12px;border-radius:20px;background:${positive ? '#ccf5e6;color:#075746' : '#ffedbf;color:#754400'};font-size:13px;font-weight:bold">${escapeHtml(status)}</span></td>
</tr></table>
<h1 class="heading" style="margin:22px 0 0;font-size:28px;line-height:1.35;color:#fff">${escapeHtml(title)}</h1>
<p style="margin:8px 0 0;font-size:15px;line-height:1.7;color:#d5dfef;word-break:break-word">${escapeHtml(description)}</p>
</td></tr>
<tr><td class="pad" style="padding:28px 32px 32px">
${content}
${button ? `<div style="margin-top:26px">${button}</div>` : ''}
</td></tr></table>
<p style="font-size:12px;color:#596a80;line-height:1.7;margin:18px 0 0">此信由系統自動寄出，請勿直接回覆。${path?.startsWith('/admin') ? '<br>信中時間均為台灣時間。' : ''}</p>
</td></tr></table></body></html>`;
}

module.exports = { notificationLayout };
