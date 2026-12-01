import nodemailer from 'nodemailer';
import { smtpConfigured, config } from '../config.js';

const secure = config.smtp.port === 465;
const transport = smtpConfigured ? nodemailer.createTransport({
  host: config.smtp.host, port: config.smtp.port, secure,
  requireTLS: process.env.NODE_ENV === 'production' && !secure,
  auth: { user: config.smtp.user, pass: config.smtp.password },
  connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000,
}) : null;
export const ensureMailer = () => { if (!transport) { const error = new Error('O serviço de e-mail ainda não foi configurado.'); error.status = 503; throw error; } };
const send = async (to, subject, text) => {
  ensureMailer();
  try { await transport.sendMail({ from: config.smtp.from, to, subject, text }); }
  catch { throw Object.assign(new Error('Não foi possível enviar o código por e-mail. Tente novamente.'), { status: 503 }); }
};
export const sendVerificationCode = (email, code) => send(email, 'Confirme seu cadastro — Paróquia Santa Dulce', `Seu código de confirmação é ${code}. Ele expira em 15 minutos.`);
export const sendPasswordResetCode = (email, code) => send(email, 'Redefinição de senha — Paróquia Santa Dulce', `Seu código para redefinir a senha é ${code}. Ele expira em 15 minutos.`);
