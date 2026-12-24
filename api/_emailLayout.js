import { readFileSync } from 'node:fs';

export const APP_URL = 'https://paiisaa.vercel.app';
export const logo = readFileSync(new URL('../public/pwa-192x192.png', import.meta.url));

export const COLORS = { in: '#0f766e', out: '#dc2626', balance: '#4f46e5' };

/** Names and notes are typed by hand, so they must never be read as HTML. */
export function escapeHtml(text) {
  return String(text).replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  );
}

// Email apps ignore most modern CSS, so this uses tables and inline styles
export function emailLayout({ heading, intro, body, button }) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;background:#f4f6fa;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6fa"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:#4f46e5;padding:20px 24px">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td><img src="cid:logo" width="40" height="40" alt="" style="display:block;border-radius:10px"></td>
<td style="padding-left:12px;font-size:20px;font-weight:bold;color:#ffffff">Paisa</td>
</tr></table></td></tr>
<tr><td style="padding:24px">
<h1 style="margin:0;font-size:22px;line-height:1.3">${escapeHtml(heading)}</h1>
<p style="margin:8px 0 20px;font-size:15px;line-height:1.5;color:#475569">${escapeHtml(intro)}</p>
${body}
<a href="${APP_URL}" style="display:inline-block;margin-top:24px;padding:12px 24px;background:#4f46e5;border-radius:10px;color:#ffffff;font-size:15px;font-weight:bold;text-decoration:none">${escapeHtml(button)}</a>
</td></tr></table>
<p style="margin:16px 0 0;font-size:12px;color:#64748b">Sent by your own Paisa app, only to you.</p>
</td></tr></table></body></html>`;
}
