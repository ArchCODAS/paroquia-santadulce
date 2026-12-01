import { config, smsConfigured } from '../config.js';

export const ensureSms = () => {
  if (!smsConfigured) { const error = new Error('O serviço de confirmação por telefone ainda não foi configurado.'); error.status = 503; throw error; }
};

async function sendSms(phone, message) {
  ensureSms();
  try {
    const response = await fetch(config.sms.webhookUrl, {
      method: 'POST', redirect: 'error',
      headers: { 'Content-Type': 'application/json', ...(config.sms.token ? { Authorization: `Bearer ${config.sms.token}` } : {}) },
      body: JSON.stringify({ to: phone, message }), signal: AbortSignal.timeout(10_000),
    });
    await response.body?.cancel();
    if (response.ok) return;
  } catch { /* Erros de rede e respostas rejeitadas são reportados da mesma maneira. */ }
  throw Object.assign(new Error('Não foi possível enviar o código para o telefone informado.'), { status: 503 });
}

export const sendVerificationSms = (phone, code) => sendSms(phone, `Seu código de confirmação da Paróquia Santa Dulce é ${code}. Ele expira em 15 minutos.`);
export const sendPasswordResetSms = (phone, code) => sendSms(phone, `Seu código da Paróquia Santa Dulce para redefinir a senha é ${code}. Ele expira em 15 minutos.`);
