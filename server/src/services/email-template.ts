const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  })[character] || character);

const textToHtml = (value: string): string =>
  escapeHtml(value)
    .split(/\n{2,}/)
    .map(block => `<p style="margin:0 0 16px;color:#3f5148;font-size:15px;line-height:1.7;">${block.replace(/\n/g, '<br>')}</p>`)
    .join('');

export function renderEmailTemplate({
  heading,
  body,
  preheader = '',
  includeTicketQrCode = false
}: {
  heading: string;
  body: string;
  preheader?: string;
  includeTicketQrCode?: boolean;
}): string {
  const safeHeading = escapeHtml(heading);
  const safePreheader = escapeHtml(preheader);
  const fontUrl = `${(process.env.CLIENT_URL || 'https://lecgroupsummits.vercel.app').replace(/\/$/, '')}/fonts/chinese-rocks-rg.otf`;
  const logoUrl = `${(process.env.CLIENT_URL || 'https://lecgroupsummits.vercel.app').replace(/\/$/, '')}/images/success-africa-logo.svg`;

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width">
    <title>${safeHeading}</title>
    <style>
      @font-face {
        font-family: "Chinese Rocks Rg";
        src: url("${fontUrl}") format("opentype");
        font-style: normal;
        font-weight: normal;
      }
      h1 { font-family: "Chinese Rocks Rg", Arial, sans-serif !important; }
    </style>
  </head>
  <body style="margin:0;background:#f4f1e8;padding:24px 12px;font-family:Arial,sans-serif;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${safePreheader}</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;margin:0 auto;background:#ffffff;border-radius:18px;overflow:hidden;">
      <tr>
        <td style="background:#12372a;padding:28px 32px;text-align:center;">
          <img src="${logoUrl}" width="190" alt="Success Africa Summit" style="display:block;width:190px;max-width:100%;height:auto;margin:0 auto;border-radius:8px;background:#ffffff;padding:8px;">
        </td>
      </tr>
      <tr>
        <td style="height:5px;background:#f2c94c;font-size:0;line-height:0;">&nbsp;</td>
      </tr>
      <tr>
        <td style="padding:34px 32px 20px;">
          <h1 style="margin:0;color:#12372a;font-family:'Chinese Rocks Rg',Arial,sans-serif;font-size:34px;line-height:1.1;letter-spacing:-0.02em;">${safeHeading}</h1>
        </td>
      </tr>
      <tr>
        <td style="padding:0 32px 34px;">
          ${textToHtml(body)}
          ${includeTicketQrCode ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:24px;border:1px solid #dde3dc;border-radius:12px;">
            <tr>
              <td style="padding:20px;text-align:center;">
                <p style="margin:0 0 12px;color:#12372a;font-size:16px;font-weight:bold;">Your check-in QR code</p>
                <img src="cid:ticket-qr" width="220" height="220" alt="Registration ticket QR code" style="display:block;width:220px;height:220px;max-width:100%;margin:0 auto;">
                <p style="margin:12px 0 0;color:#718078;font-size:13px;line-height:1.6;">Present this code at check-in.</p>
              </td>
            </tr>
          </table>` : ''}
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:28px;border-top:1px solid #dde3dc;">
            <tr>
              <td style="padding-top:22px;color:#718078;font-size:12px;line-height:1.6;">
                Success Africa Summit &amp; LEC Masterclasses<br>
                Inspiring greatness across Africa.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}
