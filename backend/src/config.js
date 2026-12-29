const port = Number(process.env.PORT || 3000);

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) throw new Error('JWT_SECRET deve ter ao menos 32 caracteres.');
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT deve ser um número entre 1 e 65535.');

const smsWebhookUrl = process.env.SMS_WEBHOOK_URL;
if (smsWebhookUrl && process.env.NODE_ENV === 'production') {
  let parsed;
  try { parsed = new URL(smsWebhookUrl); } catch { /* The configuration error below omits the URL. */ }
  if (parsed?.protocol !== 'https:' || parsed.username || parsed.password) {
    throw new Error('SMS_WEBHOOK_URL requer um endereço HTTPS sem credenciais na URL em produção.');
  }
}

export const config = {
  port,
  host: process.env.HOST || '0.0.0.0',
  jwtSecret: process.env.JWT_SECRET,
  throttleSecret: process.env.THROTTLE_SECRET || process.env.JWT_SECRET,
  origins: (process.env.CORS_ORIGIN || 'http://localhost:5173').split(',').map((value) => value.trim()).filter(Boolean),
  trustedProxyIps: (process.env.TRUSTED_PROXY_IPS || '').split(',').map((value) => value.trim()).filter(Boolean),
  smtp: {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER,
    password: process.env.SMTP_PASSWORD,
    from: process.env.SMTP_FROM,
  },
  sms: { webhookUrl: smsWebhookUrl, token: process.env.SMS_WEBHOOK_TOKEN },
};

export const smtpConfigured = Boolean(config.smtp.host && config.smtp.user && config.smtp.password && config.smtp.from);
export const smsConfigured = Boolean(config.sms.webhookUrl);
